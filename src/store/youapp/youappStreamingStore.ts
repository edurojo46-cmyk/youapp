import { create } from 'zustand';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { reclaimSafeLocalStorageSpace } from '../../lib/tv/watchContinuityStore';
import {
  clearOfflineSyncTask,
  enqueueOfflineSync,
  idbGet,
  idbSet,
  listOfflineSyncTasks
} from '../../lib/offline/offlineStorage';

// Helper de sincronización a la nube para YOUAPP
const syncToCloud = async (table: string, payload: any) => {
  if (!isSupabaseConfigured()) return;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      await supabase.from(table).upsert({ 
        user_id: session.user.id,
        ...payload
      });
    }
  } catch (e) {
    console.error(`Sync error for ${table}:`, e);
  }
};

export interface AlgorithmWeights {
  afinidad: number;
  creadores: number;
  actualidad: number;
  diversidad: number;
  nuevosCreadores: number;
  popularidad: number;
  recomendacionesHumanas: number;
  profundidad: number;
  contenidoLocal: number;
}

export interface AlgorithmRules {
  max30Min: boolean;
  creadoresNuevos20: boolean;
  prioridadArgentina: boolean;
  noRepetido: boolean;
  noPolitica: boolean;
  menosNoticias24h: boolean;
  masDocumentalesNoche: boolean;
}

export type AlgorithmTopicKey =
  | 'noticias'
  | 'deportes'
  | 'musica'
  | 'cine'
  | 'documentales'
  | 'historia'
  | 'religioso'
  | 'streaming'
  | 'ia_ciencia'
  | 'autoayuda';

export type AlgorithmTopicMix = Record<AlgorithmTopicKey, number>;

export const ALL_ALGORITHM_TOPICS: AlgorithmTopicKey[] = [
  'religioso',
  'noticias',
  'deportes',
  'musica',
  'cine',
  'documentales',
  'historia',
  'streaming',
  'ia_ciencia',
  'autoayuda'
];

export const defaultTopicMix: AlgorithmTopicMix = {
  religioso: 10,
  noticias: 10,
  deportes: 10,
  musica: 10,
  cine: 10,
  documentales: 10,
  historia: 10,
  streaming: 10,
  ia_ciencia: 10,
  autoayuda: 10
};

function distributeIntegerTotal(
  keys: AlgorithmTopicKey[],
  weights: Record<string, number>,
  total: number
): Record<string, number> {
  const result: Record<string, number> = {};
  if (keys.length === 0) return result;
  const clampedTotal = Math.max(0, Math.round(total));
  const weightSum = keys.reduce((acc, k) => acc + Math.max(0, weights[k] || 0), 0);
  const rawShares = keys.map((k) => {
    const share =
      weightSum > 0 ? (Math.max(0, weights[k] || 0) / weightSum) * clampedTotal : clampedTotal / keys.length;
    const floor = Math.floor(share);
    return { key: k, floor, frac: share - floor };
  });
  let used = 0;
  for (const r of rawShares) {
    result[r.key] = r.floor;
    used += r.floor;
  }
  let rem = clampedTotal - used;
  rawShares.sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < rawShares.length && rem > 0; i += 1) {
    result[rawShares[i].key] += 1;
    rem -= 1;
  }
  return result;
}

/**
 * Normaliza cualquier mezcla de temas para que la suma sea siempre exactamente 100 %.
 */
export function normalizeTopicMixTo100(mix?: Partial<AlgorithmTopicMix>): AlgorithmTopicMix {
  const base: Record<string, number> = {};
  for (const k of ALL_ALGORITHM_TOPICS) {
    base[k] = Math.max(0, Number(mix?.[k] ?? defaultTopicMix[k] ?? 10));
  }
  const sum = ALL_ALGORITHM_TOPICS.reduce((a, k) => a + base[k], 0);
  if (sum === 100) return base as AlgorithmTopicMix;
  const dist = distributeIntegerTotal(ALL_ALGORITHM_TOPICS, base, 100);
  return dist as AlgorithmTopicMix;
}

/**
 * Rebalancea automáticamente los temas para que SIEMPRE sumen 100 % exacto:
 * - Fija el tema que acaba de mover el usuario en `nextValue`.
 * - Respeta los temas previamente fijados (`lockedKeys`) mientras quepan en el 100 %.
 * - Reparte el porcentaje restante entre los demás temas no fijados.
 */
export function rebalanceTopicMix(
  current: AlgorithmTopicMix,
  changedKey: AlgorithmTopicKey,
  nextValue: number,
  lockedKeys: AlgorithmTopicKey[]
): AlgorithmTopicMix {
  const norm = normalizeTopicMixTo100(current);
  const targetVal = Math.max(0, Math.min(100, Math.round(nextValue)));
  const out: Record<string, number> = { ...norm, [changedKey]: targetVal };

  const otherLocked = lockedKeys.filter((k) => k !== changedKey);
  const unlocked = ALL_ALGORITHM_TOPICS.filter((k) => k !== changedKey && !otherLocked.includes(k));

  const otherLockedSum = otherLocked.reduce((acc, k) => acc + (norm[k] || 0), 0);
  const remainingAfterChanged = 100 - targetVal;

  if (otherLockedSum <= remainingAfterChanged) {
    // Los temas ya fijados se respetan exactos y lo que sobra se reparte entre los no fijados
    for (const k of otherLocked) out[k] = norm[k];
    const remainingForUnlocked = remainingAfterChanged - otherLockedSum;
    if (unlocked.length > 0) {
      const dist = distributeIntegerTotal(unlocked, norm, remainingForUnlocked);
      for (const k of unlocked) out[k] = dist[k];
    } else if (otherLocked.length > 0 && remainingForUnlocked !== 0) {
      // Todos estaban fijados: ajustar proporcionalmente los otros fijados
      const dist = distributeIntegerTotal(otherLocked, norm, remainingAfterChanged);
      for (const k of otherLocked) out[k] = dist[k];
    }
  } else {
    // Si el nuevo valor supera el espacio libre, los no fijados pasan a 0 y los otros fijados se escalan al remanente
    for (const k of unlocked) out[k] = 0;
    const dist = distributeIntegerTotal(otherLocked, norm, remainingAfterChanged);
    for (const k of otherLocked) out[k] = dist[k];
  }

  return out as AlgorithmTopicMix;
}

export interface AlgorithmProfile {
  id: string;
  name: string;
  description: string;
  icon: string; 
  color: string;
  weights: AlgorithmWeights;
  rules: AlgorithmRules;
  topicMix?: AlgorithmTopicMix;
  aiControl: number; 
  lastUsed: string;
}

export type FollowedCreator = {
  creatorId: string;
  creatorName: string;
  provider: string;
};

export type SavedContent = {
  id: string;
  type: 'video' | 'channel' | 'playlist' | 'signal' | 'you4';
  title: string;
  provider: string;
  savedAt: string;
};

export interface SavedMoment {
  id: string;
  videoId: string;
  videoTitle: string;
  thumbnailUrl?: string;
  speaker?: string;
  startConceptualTime: number;
  momentTime: number;
  endConceptualTime: number;
  aiTitle: string;
  aiSummary: string;
  tags: string[];
  createdAt: string;
}

export const defaultRules: AlgorithmRules = {
  max30Min: false,
  creadoresNuevos20: true,
  prioridadArgentina: false,
  noRepetido: true,
  noPolitica: false,
  menosNoticias24h: false,
  masDocumentalesNoche: false
};

export const defaultAlgorithms: AlgorithmProfile[] = [
  {
    id: 'algo-default-1',
    name: 'Equilibrado',
    description: 'La combinación perfecta de descubrimiento y creadores favoritos.',
    icon: 'Brain',
    color: '#a78bfa',
    weights: { afinidad: 80, creadores: 70, actualidad: 60, diversidad: 80, nuevosCreadores: 40, popularidad: 30, recomendacionesHumanas: 60, profundidad: 50, contenidoLocal: 50 },
    rules: { ...defaultRules },
    aiControl: 50,
    lastUsed: 'Activo ahora'
  },
  {
    id: 'algo-default-2',
    name: 'Informarme',
    description: 'Prioriza actualidad, política y contenido local.',
    icon: 'BookOpen',
    color: '#3b82f6',
    weights: { afinidad: 50, creadores: 80, actualidad: 100, diversidad: 90, nuevosCreadores: 20, popularidad: 60, recomendacionesHumanas: 40, profundidad: 80, contenidoLocal: 90 },
    rules: { ...defaultRules, max30Min: true },
    aiControl: 70,
    lastUsed: 'Ayer'
  }
];

export const defaultMoments: SavedMoment[] = [
  {
    id: 'm1',
    videoId: 'v1',
    videoTitle: 'Entrevista con Juan',
    thumbnailUrl: 'https://images.unsplash.com/photo-1573164713988-8665fc963095?w=400&q=80',
    speaker: 'Invitado',
    momentTime: 2297,
    startConceptualTime: 2284,
    endConceptualTime: 2348,
    aiTitle: 'IA y empleo',
    aiSummary: 'El invitado explica cómo la inteligencia artificial transformará el mercado laboral.',
    tags: ['IA', 'Trabajo', 'Economía', 'Futuro'],
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString()
  }
];

export interface YouAppStreamingState {
  savedAlgorithms: AlgorithmProfile[];
  activeAlgorithmId: string;
  setActiveAlgorithmId: (id: string) => void;
  updateAlgorithm: (id: string, updates: Partial<AlgorithmProfile>) => void;
  addAlgorithm: (profile: AlgorithmProfile) => void;

  savedMoments: SavedMoment[];
  addMoment: (moment: SavedMoment) => void;
  removeMoment: (id: string) => void;

  savedContent: SavedContent[];
  saveContent: (content: SavedContent) => void;
  unsaveContent: (id: string) => void;
  isSaved: (id: string) => boolean;

  followedCreators: FollowedCreator[];
  followCreator: (creator: FollowedCreator) => void;
  unfollowCreator: (creatorId: string) => void;
  isFollowing: (creatorId: string) => boolean;
}

const SAVED_CONTENT_STORAGE_KEY = 'youapp_saved_content_v1';
const SAVED_CONTENT_CLOUD_SIGNAL_ID = '__youapp_saved_content__';
let cloudHydratedUserId: string | null = null;
const sessionUnsavedIds = new Set<string>();

function compactSavedItems(items: SavedContent[]): SavedContent[] {
  return items.slice(0, 150).map((it) => {
    const anyIt = it as any;
    const vid = String(anyIt.providerId || it.id || '').trim();
    const thumb =
      anyIt.thumbnail ||
      it.thumbnailUrl ||
      (/^[A-Za-z0-9_-]{11}$/.test(vid) ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : undefined);
    return {
      id: it.id,
      providerId: vid || it.id,
      type: it.type || 'video',
      title: String(it.title || 'Video guardado').slice(0, 130),
      channelTitle: String(anyIt.channelTitle || 'YouTube').slice(0, 80),
      provider: it.provider || 'youtube',
      thumbnail: thumb,
      thumbnailUrl: thumb,
      savedAt: anyIt.savedAt || new Date().toISOString()
    } as SavedContent;
  });
}

async function readCloudSavedListFromStories(userId: string): Promise<SavedContent[]> {
  try {
    const { data, error } = await supabase
      .from('signal_stories')
      .select('id, caption, created_at')
      .eq('author_user_id', userId)
      .eq('signal_id', SAVED_CONTENT_CLOUD_SIGNAL_ID)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error || !Array.isArray(data) || !data[0]?.caption) return [];
    const parsed = JSON.parse(String(data[0].caption));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeCloudSavedListToStories(userId: string, compact: SavedContent[]): Promise<boolean> {
  try {
    const payloadStr = JSON.stringify(compact.slice(0, 120));
    const { data: existing } = await supabase
      .from('signal_stories')
      .select('id')
      .eq('author_user_id', userId)
      .eq('signal_id', SAVED_CONTENT_CLOUD_SIGNAL_ID)
      .order('created_at', { ascending: false })
      .limit(1);
    const existingId = Array.isArray(existing) && existing[0]?.id ? existing[0].id : null;
    if (existingId) {
      const { error } = await supabase
        .from('signal_stories')
        .update({ caption: payloadStr })
        .eq('id', existingId)
        .eq('author_user_id', userId);
      return !error;
    }
    const { error } = await supabase.from('signal_stories').insert({
      author_user_id: userId,
      author_name: 'YOUAPP',
      signal_id: SAVED_CONTENT_CLOUD_SIGNAL_ID,
      signal_name: 'Mis Listas',
      media_type: 'text',
      caption: payloadStr,
      is_permanent: true
    });
    return !error;
  } catch {
    return false;
  }
}

async function syncSavedContentToCloud(items: SavedContent[]): Promise<void> {
  const compact = compactSavedItems(items);
  // Siempre espejar en IndexedDB (cientos de MB, sin tope de 5 MB de localStorage)
  void idbSet(SAVED_CONTENT_STORAGE_KEY, compact);
  if (!isSupabaseConfigured()) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await enqueueOfflineSync('saved_content', compact.slice(0, 120));
    return;
  }
  try {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user || user.is_anonymous) return;

    // PROTECCIÓN RAÍZ ANTI-BORRADO: si todavía no hidratamos la nube en esta sesión,
    // fusionar primero con la nube para que guardar 1 video en una sesión limpia NUNCA borre los anteriores.
    let finalToWrite = compact;
    if (cloudHydratedUserId !== user.id) {
      const [storiesList, metaList] = await Promise.all([
        readCloudSavedListFromStories(user.id),
        Promise.resolve(
          Array.isArray((user.user_metadata as any)?.youapp_saved_content_v1)
            ? ((user.user_metadata as any).youapp_saved_content_v1 as SavedContent[])
            : []
        )
      ]);
      const byId = new Map<string, SavedContent>();
      for (const item of [...metaList, ...storiesList]) {
        if (item?.id && !sessionUnsavedIds.has(String(item.id))) {
          byId.set(String(item.id), item);
        }
      }
      for (const item of compact) {
        if (item?.id) byId.set(String(item.id), item);
      }
      finalToWrite = compactSavedItems(
        Array.from(byId.values()).sort(
          (a, b) => (Date.parse((b as any).savedAt || '') || 0) - (Date.parse((a as any).savedAt || '') || 0)
        )
      );
      cloudHydratedUserId = user.id;
      try {
        localStorage.setItem(SAVED_CONTENT_STORAGE_KEY, JSON.stringify(finalToWrite));
      } catch {
        // ignore quota
      }
      useYouAppStreamingStore.setState({ savedContent: finalToWrite });
    }

    const okStories = await writeCloudSavedListToStories(user.id, finalToWrite);
    // Espejo compacto liviano (últimos 25) en user_metadata para compatibilidad sin inflar el JWT
    const { error: metaErr } = await supabase.auth.updateUser({
      data: { youapp_saved_content_v1: finalToWrite.slice(0, 25) }
    });
    if (!okStories && metaErr) {
      await enqueueOfflineSync('saved_content', finalToWrite.slice(0, 120));
    }
  } catch {
    await enqueueOfflineSync('saved_content', compact.slice(0, 120));
  }
}

export async function flushSavedContentOfflineOutbox(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  try {
    const tasks = await listOfflineSyncTasks();
    const savedTask = tasks.find((t) => t.kind === 'saved_content');
    if (!savedTask || !Array.isArray(savedTask.payload)) return;
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user || user.is_anonymous) return;
    const okStories = await writeCloudSavedListToStories(user.id, savedTask.payload as SavedContent[]);
    if (okStories) {
      await clearOfflineSyncTask(savedTask.id);
    }
  } catch {
    // reintentará en la próxima reconexión
  }
}

/** Hidrata SIEMPRE desde IndexedDB aunque no haya sesión o localStorage haya sido borrado por el navegador */
export async function hydrateSavedContentFromIdb(): Promise<SavedContent[]> {
  try {
    const idbList = await idbGet<SavedContent[]>(SAVED_CONTENT_STORAGE_KEY).catch(() => null);
    const current = useYouAppStreamingStore.getState().savedContent || [];
    if (!Array.isArray(idbList) || idbList.length === 0) return current;
    const byId = new Map<string, SavedContent>();
    for (const item of idbList) {
      if (item?.id && !sessionUnsavedIds.has(String(item.id))) byId.set(String(item.id), item);
    }
    for (const item of current) {
      if (item?.id && !sessionUnsavedIds.has(String(item.id))) byId.set(String(item.id), item);
    }
    const merged = compactSavedItems(
      Array.from(byId.values()).sort(
        (a, b) => (Date.parse((b as any).savedAt || '') || 0) - (Date.parse((a as any).savedAt || '') || 0)
      )
    );
    if (merged.length > current.length) {
      try {
        localStorage.setItem(SAVED_CONTENT_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        reclaimSafeLocalStorageSpace(false);
        try {
          localStorage.setItem(SAVED_CONTENT_STORAGE_KEY, JSON.stringify(merged));
        } catch {
          // ignore quota
        }
      }
      useYouAppStreamingStore.setState({ savedContent: merged });
    }
    return merged;
  } catch {
    return useYouAppStreamingStore.getState().savedContent || [];
  }
}

export async function loadSavedContentFromCloud(): Promise<SavedContent[] | null> {
  // 1) SIEMPRE hidratar IndexedDB primero (protege invitados, offline y sesiones lentas)
  const localHydrated = await hydrateSavedContentFromIdb();
  if (!isSupabaseConfigured()) return localHydrated;
  try {
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user || user.is_anonymous) return localHydrated;
    const storiesList = await readCloudSavedListFromStories(user.id);
    const metaRaw = (user.user_metadata as any)?.youapp_saved_content_v1;
    const metaList: SavedContent[] = Array.isArray(metaRaw) ? metaRaw : [];
    const cloudList: SavedContent[] = [...metaList, ...storiesList];

    const localList: SavedContent[] = localHydrated;

    cloudHydratedUserId = user.id;
    if (cloudList.length === 0 && localList.length === 0) return [];

    const byId = new Map<string, SavedContent>();
    for (const item of cloudList) {
      if (item?.id && !sessionUnsavedIds.has(String(item.id))) {
        byId.set(String(item.id), item);
      }
    }
    let localHadNewer = false;
    for (const item of localList) {
      if (!item?.id || sessionUnsavedIds.has(String(item.id))) continue;
      const key = String(item.id);
      const existing = byId.get(key);
      if (!existing) {
        byId.set(key, item);
        localHadNewer = true;
      } else {
        const localTs = Date.parse((item as any).savedAt || '') || 0;
        const cloudTs = Date.parse((existing as any).savedAt || '') || 0;
        if (localTs >= cloudTs) {
          byId.set(key, item);
          if (localTs > cloudTs) localHadNewer = true;
        }
      }
    }

    const merged = compactSavedItems(
      Array.from(byId.values()).sort((a, b) => {
        const ta = Date.parse((a as any).savedAt || '') || 0;
        const tb = Date.parse((b as any).savedAt || '') || 0;
        return tb - ta;
      })
    );

    try {
      localStorage.setItem(SAVED_CONTENT_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      reclaimSafeLocalStorageSpace(false);
      try {
        localStorage.setItem(SAVED_CONTENT_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // ignore quota
      }
    }
    useYouAppStreamingStore.setState({ savedContent: merged });

    if (localHadNewer || (metaList.length > 0 && storiesList.length === 0)) {
      void writeCloudSavedListToStories(user.id, merged);
    }
    return merged;
  } catch {
    return null;
  }
}

export const useYouAppStreamingStore = create<YouAppStreamingState>((set, get) => {
  let initialAlgos = defaultAlgorithms;
  let initialActiveAlgo = defaultAlgorithms[0].id;
  let initialMoments = defaultMoments;
  let initialSavedContent: SavedContent[] = [];

  try {
    const storedAlgos = localStorage.getItem('youapp_saved_algorithms');
    if (storedAlgos) {
      const parsed = JSON.parse(storedAlgos);
      if (Array.isArray(parsed)) initialAlgos = parsed;
    }
    
    const storedActiveAlgo = localStorage.getItem('youapp_active_algorithm_id');
    if (storedActiveAlgo) initialActiveAlgo = storedActiveAlgo;
    
    const storedMoments = localStorage.getItem('youapp_saved_moments');
    if (storedMoments) {
      const parsed = JSON.parse(storedMoments);
      if (Array.isArray(parsed)) initialMoments = parsed;
    }

    const storedSavedContent = localStorage.getItem('youapp_saved_content_v1');
    if (storedSavedContent) {
      const parsed = JSON.parse(storedSavedContent);
      if (Array.isArray(parsed)) initialSavedContent = parsed;
    }
  } catch (e) {
    console.warn("Failed to load state from localStorage");
  }

  return {
    savedAlgorithms: initialAlgos,
    activeAlgorithmId: initialActiveAlgo,
    savedMoments: initialMoments,
    savedContent: initialSavedContent,
    followedCreators: [],

    setActiveAlgorithmId: (id) => set(() => {
      localStorage.setItem('youapp_active_algorithm_id', id);
      return { activeAlgorithmId: id };
    }),

    updateAlgorithm: (id, updates) => set((state) => {
      const next = state.savedAlgorithms.map(algo => 
        algo.id === id ? { ...algo, ...updates } : algo
      );
      localStorage.setItem('youapp_saved_algorithms', JSON.stringify(next));
      syncToCloud('user_preferences', { search_history: next });
      return { savedAlgorithms: next };
    }),

    addAlgorithm: (profile) => set((state) => {
      const next = [...state.savedAlgorithms, profile];
      localStorage.setItem('youapp_saved_algorithms', JSON.stringify(next));
      syncToCloud('user_preferences', { search_history: next });
      return { savedAlgorithms: next };
    }),
    
    addMoment: (moment) => set(state => {
      const next = [moment, ...state.savedMoments];
      localStorage.setItem('youapp_saved_moments', JSON.stringify(next));
      syncToCloud('user_moments', { moment_data: moment });
      return { savedMoments: next };
    }),

    removeMoment: (id) => set(state => {
      const next = state.savedMoments.filter(m => m.id !== id);
      localStorage.setItem('youapp_saved_moments', JSON.stringify(next));
      return { savedMoments: next };
    }),

    saveContent: (content) => set(state => {
      sessionUnsavedIds.delete(String(content.id));
      const stamped: SavedContent = {
        ...content,
        savedAt: (content as any).savedAt || new Date().toISOString()
      } as SavedContent;
      const next = [stamped, ...state.savedContent.filter(c => c.id !== content.id)].slice(0, 150);
      try {
        localStorage.setItem(SAVED_CONTENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Liberar solo cachés descartables y reintentar antes de recortar
        reclaimSafeLocalStorageSpace(false);
        try {
          localStorage.setItem(SAVED_CONTENT_STORAGE_KEY, JSON.stringify(next));
        } catch {
          try {
            localStorage.setItem(SAVED_CONTENT_STORAGE_KEY, JSON.stringify(next.slice(0, 60)));
          } catch {
            // ignore quota errors
          }
        }
      }
      void syncSavedContentToCloud(next);
      return { savedContent: next };
    }),

    unsaveContent: (id) => set(state => {
      sessionUnsavedIds.add(String(id));
      const next = state.savedContent.filter(c => c.id !== id);
      try {
        localStorage.setItem(SAVED_CONTENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      void syncSavedContentToCloud(next);
      return { savedContent: next };
    }),

    isSaved: (id: string): boolean => {
      return get().savedContent.some((c: any) => c.id === id);
    },

    followCreator: (creator) => set(state => {
      const next = [creator, ...state.followedCreators.filter(c => c.creatorId !== creator.creatorId)];
      return { followedCreators: next };
    }),

    unfollowCreator: (creatorId) => set(state => ({
      followedCreators: state.followedCreators.filter(c => c.creatorId !== creatorId)
    })),

    isFollowing: (creatorId: string): boolean => {
      return get().followedCreators.some((c: any) => c.creatorId === creatorId);
    }
  };
});

// Hidratación automática desde IndexedDB al iniciar el cliente (protege contra purga de localStorage)
if (typeof window !== 'undefined') {
  void hydrateSavedContentFromIdb();
}
