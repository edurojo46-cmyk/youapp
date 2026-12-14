// ============================================================================
// YOU MUSIC V1 — Punteros de YouTube en Playlists Personales (0 Cuota API)
// - No descarga MP4 ni extrae MP3: guarda únicamente el puntero (videoId + URL).
// - Resuelve título y canal mediante YouTube oEmbed público (0 unidades de API).
// - Reproduce mediante el reproductor oficial visible de YouTube (IFrame API).
// ============================================================================

import { supabase } from '../supabase';
import { reclaimSafeLocalStorageSpace } from './watchContinuityStore';
import { idbGet, idbSet } from '../offline/offlineStorage';

const STORAGE_KEY = 'youapp_youmusic_playlists_v1';

export interface YouMusicPointerItem {
  id: string;
  videoId: string;
  title: string;
  author: string;
  thumbnailUrl: string;
  sourceUrl: string;
  addedAt: string;
}

export interface YouMusicPlaylist {
  id: string;
  name: string;
  items: YouMusicPointerItem[];
  savedInMusicalSignal?: boolean;
  updatedAt: string;
}

export interface YouMusicWorkspace {
  playlists: YouMusicPlaylist[];
  activePlaylistId: string;
}

const DEFAULT_PLAYLIST_ID = 'pl-mi-playlist';

function defaultWorkspace(): YouMusicWorkspace {
  return {
    activePlaylistId: DEFAULT_PLAYLIST_ID,
    playlists: [
      {
        id: DEFAULT_PLAYLIST_ID,
        name: 'Mi playlist',
        items: [],
        updatedAt: new Date().toISOString()
      }
    ]
  };
}

/** Extrae el ID de 11 caracteres de cualquier URL de YouTube o YouTube Music */
export function extractYouTubeVideoId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(
    /(?:youtu\.be\/|(?:music\.|www\.|m\.)?youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([A-Za-z0-9_-]{11})/i
  );
  return match?.[1] || null;
}

/** Resuelve título y autor vía oEmbed público de YouTube (0 cuota de Data API v3) */
export async function resolveYouTubePointer(
  rawUrl: string
): Promise<{ ok: true; item: YouMusicPointerItem } | { ok: false; error: string }> {
  const videoId = extractYouTubeVideoId(rawUrl);
  if (!videoId) {
    return {
      ok: false,
      error: 'Pegá un enlace válido de YouTube (por ejemplo https://www.youtube.com/watch?v=... o https://youtu.be/...).'
    };
  }

  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  let title = `Canción de YouTube (${videoId})`;
  let author = 'YouTube Oficial';

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
      { signal: controller.signal }
    );
    window.clearTimeout(timer);
    if (res.ok) {
      const meta = await res.json();
      if (typeof meta?.title === 'string' && meta.title.trim()) {
        title = meta.title.trim();
      }
      if (typeof meta?.author_name === 'string' && meta.author_name.trim()) {
        author = meta.author_name.trim();
      }
    }
  } catch {
    // Fallback silencioso si falla oEmbed: igual guardamos el puntero válido
  }

  return {
    ok: true,
    item: {
      id: `ytp-${videoId}-${Date.now().toString(36)}`,
      videoId,
      title,
      author,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      sourceUrl: watchUrl,
      addedAt: new Date().toISOString()
    }
  };
}

function sanitizePointerItem(raw: unknown): YouMusicPointerItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const videoId = typeof obj.videoId === 'string' ? obj.videoId.trim() : '';
  if (!videoId) return null;
  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : `ytp-${videoId}`,
    videoId,
    title: typeof obj.title === 'string' && obj.title.trim() ? obj.title : `Canción (${videoId})`,
    author: typeof obj.author === 'string' && obj.author.trim() ? obj.author : 'YouTube Oficial',
    thumbnailUrl:
      typeof obj.thumbnailUrl === 'string' && obj.thumbnailUrl.trim()
        ? obj.thumbnailUrl
        : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    sourceUrl:
      typeof obj.sourceUrl === 'string' && obj.sourceUrl.trim()
        ? obj.sourceUrl
        : `https://www.youtube.com/watch?v=${videoId}`,
    addedAt: typeof obj.addedAt === 'string' && obj.addedAt ? obj.addedAt : new Date().toISOString()
  };
}

function sanitizePlaylist(raw: unknown): YouMusicPlaylist | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
  if (!id) return null;
  const items = Array.isArray(obj.items)
    ? obj.items.map(sanitizePointerItem).filter((it): it is YouMusicPointerItem => Boolean(it))
    : [];
  return {
    id,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Mi playlist',
    items,
    savedInMusicalSignal: Boolean(obj.savedInMusicalSignal),
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : new Date().toISOString()
  };
}

export function loadYouMusicWorkspace(): YouMusicWorkspace {
  if (typeof window === 'undefined') return defaultWorkspace();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultWorkspace();
    const parsed = JSON.parse(raw);
    const sanitized = Array.isArray(parsed?.playlists)
      ? parsed.playlists.map(sanitizePlaylist).filter((p: YouMusicPlaylist | null): p is YouMusicPlaylist => Boolean(p))
      : [];
    const playlists: YouMusicPlaylist[] =
      sanitized.length > 0 ? sanitized : defaultWorkspace().playlists;
    const activePlaylistId =
      typeof parsed?.activePlaylistId === 'string' &&
      playlists.some((p) => p.id === parsed.activePlaylistId)
        ? parsed.activePlaylistId
        : playlists[0].id;
    return { playlists, activePlaylistId };
  } catch {
    return defaultWorkspace();
  }
}

export function saveYouMusicWorkspace(ws: YouMusicWorkspace): YouMusicWorkspace {
  if (typeof window !== 'undefined') {
    const serialized = JSON.stringify(ws);
    try {
      localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      reclaimSafeLocalStorageSpace(false);
      try {
        localStorage.setItem(STORAGE_KEY, serialized);
      } catch {
        // IndexedDB abaixo guarda la copia completa sin tope de 5 MB
      }
    }
    void idbSet(STORAGE_KEY, ws);
  }
  void syncYouMusicWorkspaceToCloud(ws);
  return ws;
}

/** Fusiona dos workspaces por unión de playlists e ítems (nunca borra guardados nuevos) */
function mergeWorkspacesByUnion(base: YouMusicWorkspace, incoming: YouMusicWorkspace | null): YouMusicWorkspace {
  if (!incoming || !Array.isArray(incoming.playlists) || incoming.playlists.length === 0) return base;
  const byId = new Map<string, YouMusicPlaylist>();
  for (const pl of base.playlists) byId.set(pl.id, pl);
  for (const rawPl of incoming.playlists) {
    const cpl = sanitizePlaylist(rawPl);
    if (!cpl) continue;
    const existing = byId.get(cpl.id);
    if (!existing) {
      byId.set(cpl.id, cpl);
      continue;
    }
    // Unión de ítems por videoId (conservando el más reciente)
    const itemByVid = new Map<string, YouMusicPointerItem>();
    for (const it of [...cpl.items, ...existing.items]) {
      const prev = itemByVid.get(it.videoId);
      if (!prev || (Date.parse(it.addedAt || '') || 0) >= (Date.parse(prev.addedAt || '') || 0)) {
        itemByVid.set(it.videoId, it);
      }
    }
    const mergedItems = Array.from(itemByVid.values()).sort(
      (a, b) => (Date.parse(b.addedAt || '') || 0) - (Date.parse(a.addedAt || '') || 0)
    );
    const tsA = Date.parse(existing.updatedAt || '') || 0;
    const tsB = Date.parse(cpl.updatedAt || '') || 0;
    byId.set(cpl.id, {
      ...existing,
      name: existing.name || cpl.name,
      items: mergedItems,
      updatedAt: tsB > tsA ? cpl.updatedAt : existing.updatedAt
    });
  }
  return {
    playlists: Array.from(byId.values()),
    activePlaylistId: base.activePlaylistId || incoming.activePlaylistId || DEFAULT_PLAYLIST_ID
  };
}

/** Sincroniza punteros de playlists con Supabase auth metadata (compacto para no superar límite JWT) */
async function syncYouMusicWorkspaceToCloud(ws: YouMusicWorkspace): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user || user.is_anonymous) return;
    // Compacto seguro (hasta 6 playlists × 45 canciones recientes) para no rebasar límite de user_metadata
    const compact = ws.playlists.slice(0, 6).map((pl) => ({
      id: pl.id,
      name: pl.name.slice(0, 48),
      savedInMusicalSignal: Boolean(pl.savedInMusicalSignal),
      updatedAt: pl.updatedAt,
      items: [...pl.items]
        .sort((a, b) => (Date.parse(b.addedAt || '') || 0) - (Date.parse(a.addedAt || '') || 0))
        .slice(0, 45)
        .map((it) => ({
          id: it.id,
          videoId: it.videoId,
          title: it.title.slice(0, 80),
          author: it.author.slice(0, 48),
          addedAt: it.addedAt
        }))
    }));
    await supabase.auth.updateUser({
      data: { youapp_music_playlists_v1: compact }
    });
  } catch {
    // fallback silencioso a IndexedDB + localStorage
  }
}

/** Recupera el workspace desde IndexedDB + Nube (siempre recupera IndexedDB incluso sin sesión) */
export async function loadYouMusicWorkspaceFromCloud(): Promise<YouMusicWorkspace | null> {
  try {
    const local = loadYouMusicWorkspace();
    const idbRaw = await idbGet<YouMusicWorkspace>(STORAGE_KEY).catch(() => null);
    let merged = mergeWorkspacesByUnion(local, idbRaw);

    try {
      const { data } = await supabase.auth.getUser();
      const user = data.user;
      if (user && !user.is_anonymous) {
        const cloudPlaylists = (user.user_metadata as any)?.youapp_music_playlists_v1;
        if (Array.isArray(cloudPlaylists) && cloudPlaylists.length > 0) {
          merged = mergeWorkspacesByUnion(merged, {
            playlists: cloudPlaylists,
            activePlaylistId: merged.activePlaylistId
          });
        }
      }
    } catch {
      // si falla la red o Auth, igual devolvemos la fusión local + IndexedDB
    }

    if (typeof window !== 'undefined') {
      const serialized = JSON.stringify(merged);
      try {
        localStorage.setItem(STORAGE_KEY, serialized);
      } catch {
        reclaimSafeLocalStorageSpace(false);
        try {
          localStorage.setItem(STORAGE_KEY, serialized);
        } catch {
          // ignore quota
        }
      }
      void idbSet(STORAGE_KEY, merged);
    }
    return merged;
  } catch {
    return null;
  }
}

export function buildPlaylistShareUrl(playlist: YouMusicPlaylist): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://youapp.tv';
  const ids = playlist.items
    .map((i) => i.videoId)
    .filter(Boolean)
    .slice(0, 30)
    .join(',');
  const params = new URLSearchParams();
  params.set('pl', playlist.name);
  if (ids) params.set('ids', ids);
  return `${origin}/youmusic?${params.toString()}`;
}

export function buildSingleSongShareUrl(item: YouMusicPointerItem): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://youapp.tv';
  const params = new URLSearchParams();
  params.set('v', item.videoId);
  params.set('t', item.title);
  params.set('a', item.author);
  return `${origin}/youmusic?${params.toString()}`;
}
