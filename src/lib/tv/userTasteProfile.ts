/**
 * YOUAPP TV — Perfil de Gustos Vivo de ATLAS (`userTasteProfile.ts`)
 *
 * Aprende silenciosamente de las interacciones reales del usuario (sin formularios):
 * - Canales que mira, guarda o estrena en señales (+afinidad)
 * - Canales que cambia (↻), quita (×) o salta rápido (-afinidad)
 * - Canales silenciados explícitamente por el usuario (bloqueo total)
 * - Ritmo de duración habitual (corto < 10m, medio 10-25m, largo > 25m)
 * - Integración con historial visto (`youapp_watch_continuity_v1`) para evitar repetidos
 */

export type DurationPreferenceBucket = 'auto' | 'short' | 'medium' | 'long';

export interface ChannelAffinityEntry {
  name: string;
  score: number; // -5 a +10
  updatedAt: number;
}

export interface UserTasteProfileState {
  version: number;
  channelAffinity: Record<string, ChannelAffinityEntry>;
  mutedChannels: string[];
  topicAffinity: Record<string, number>;
  durationSamples: number[]; // últimos 25 videos vistos/guardados (en segundos)
  preferredDuration: DurationPreferenceBucket;
  avoidAlreadyWatched: boolean;
  updatedAt: number;
}

const TASTE_STORAGE_KEY = 'youapp_atlas_user_taste_v1';
const WATCH_CONTINUITY_KEY = 'youapp_watch_continuity_v1';

function normKey(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function defaultState(): UserTasteProfileState {
  return {
    version: 1,
    channelAffinity: {},
    mutedChannels: [],
    topicAffinity: {},
    durationSamples: [],
    preferredDuration: 'auto',
    avoidAlreadyWatched: true,
    updatedAt: Date.now()
  };
}

export function loadUserTasteProfile(): UserTasteProfileState {
  if (typeof window === 'undefined') return defaultState();
  try {
    const raw = window.localStorage.getItem(TASTE_STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaultState();
    return {
      version: 1,
      channelAffinity: parsed.channelAffinity && typeof parsed.channelAffinity === 'object' ? parsed.channelAffinity : {},
      mutedChannels: Array.isArray(parsed.mutedChannels) ? parsed.mutedChannels.map(String) : [],
      topicAffinity: parsed.topicAffinity && typeof parsed.topicAffinity === 'object' ? parsed.topicAffinity : {},
      durationSamples: Array.isArray(parsed.durationSamples)
        ? parsed.durationSamples.map(Number).filter((n: number) => Number.isFinite(n) && n > 30)
        : [],
      preferredDuration:
        parsed.preferredDuration === 'short' ||
        parsed.preferredDuration === 'medium' ||
        parsed.preferredDuration === 'long'
          ? parsed.preferredDuration
          : 'auto',
      avoidAlreadyWatched: parsed.avoidAlreadyWatched !== false,
      updatedAt: Number(parsed.updatedAt) || Date.now()
    };
  } catch {
    return defaultState();
  }
}

function saveUserTasteProfile(state: UserTasteProfileState): void {
  if (typeof window === 'undefined') return;
  try {
    state.updatedAt = Date.now();
    // Mantener tamaño acotado para nunca presionar cuota de localStorage en móviles
    const chEntries = Object.entries(state.channelAffinity)
      .sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0))
      .slice(0, 120);
    state.channelAffinity = Object.fromEntries(chEntries);

    const topicEntries = Object.entries(state.topicAffinity)
      .sort((a, b) => (b[1] || 0) - (a[1] || 0))
      .slice(0, 60);
    state.topicAffinity = Object.fromEntries(topicEntries);
    state.durationSamples = state.durationSamples.slice(-25);

    window.localStorage.setItem(TASTE_STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent('youapp:taste-updated'));
  } catch {
    // never throw on storage quota
  }
}

export function getWatchedVideoIdSet(): Set<string> {
  const out = new Set<string>();
  if (typeof window === 'undefined') return out;
  try {
    const raw = window.localStorage.getItem(WATCH_CONTINUITY_KEY);
    if (!raw) return out;
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.items)
        ? parsed.items
        : parsed && typeof parsed === 'object'
          ? Object.values(parsed)
          : [];
    for (const it of items as any[]) {
      const vid = String(it?.videoId || it?.providerId || it?.id || '').trim();
      const progress = Number(it?.progress || it?.ratio || 0);
      const seconds = Number(it?.currentTime || it?.positionSec || 0);
      if (/^[A-Za-z0-9_-]{11}$/.test(vid) && (progress >= 0.45 || seconds >= 90 || it?.completed)) {
        out.add(vid);
      }
    }
  } catch {
    // ignore
  }
  return out;
}

export function inferLearnedDurationBucket(state: UserTasteProfileState): 'short' | 'medium' | 'long' | null {
  if (state.preferredDuration !== 'auto') return state.preferredDuration;
  if (state.durationSamples.length < 3) return null;
  const sorted = [...state.durationSamples].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  if (median <= 600) return 'short';
  if (median >= 1500) return 'long';
  return 'medium';
}

export type TasteEventType =
  | 'watch_complete'
  | 'save_video'
  | 'launch_signal'
  | 'swap_reject'
  | 'quick_skip'
  | 'mute_channel'
  | 'unmute_channel';

export function recordUserTasteEvent(event: {
  type: TasteEventType;
  channelName?: string;
  topic?: string;
  durationSec?: number;
}): void {
  const state = loadUserTasteProfile();
  const chKey = event.channelName ? normKey(event.channelName) : '';
  const validCh = Boolean(chKey && chKey !== 'youtube' && chKey.length >= 2);

  if (validCh) {
    if (event.type === 'mute_channel') {
      if (!state.mutedChannels.includes(chKey)) {
        state.mutedChannels.push(chKey);
      }
      state.channelAffinity[chKey] = {
        name: String(event.channelName).trim().slice(0, 60),
        score: -5,
        updatedAt: Date.now()
      };
    } else if (event.type === 'unmute_channel') {
      state.mutedChannels = state.mutedChannels.filter((c) => c !== chKey);
      if (state.channelAffinity[chKey] && state.channelAffinity[chKey].score < 0) {
        delete state.channelAffinity[chKey];
      }
    } else {
      const delta =
        event.type === 'watch_complete'
          ? 2
          : event.type === 'save_video'
            ? 2
            : event.type === 'launch_signal'
              ? 1
              : event.type === 'swap_reject'
                ? -1.5
                : -1;
      const prev = state.channelAffinity[chKey]?.score || 0;
      const nextScore = Math.max(-5, Math.min(10, Number((prev + delta).toFixed(1))));
      state.channelAffinity[chKey] = {
        name: String(event.channelName).trim().slice(0, 60),
        score: nextScore,
        updatedAt: Date.now()
      };
    }
  }

  if (event.topic) {
    const tKey = normKey(event.topic);
    if (tKey.length >= 2) {
      const tDelta =
        event.type === 'watch_complete' || event.type === 'save_video' || event.type === 'launch_signal' ? 1 : 0;
      if (tDelta > 0) {
        state.topicAffinity[tKey] = Math.min(20, (state.topicAffinity[tKey] || 0) + tDelta);
      }
    }
  }

  if (
    typeof event.durationSec === 'number' &&
    Number.isFinite(event.durationSec) &&
    event.durationSec >= 60 &&
    event.durationSec <= 14400 &&
    (event.type === 'watch_complete' || event.type === 'save_video' || event.type === 'launch_signal')
  ) {
    state.durationSamples.push(Math.round(event.durationSec));
  }

  saveUserTasteProfile(state);
}

export function setUserPreferredDuration(bucket: DurationPreferenceBucket): void {
  const state = loadUserTasteProfile();
  state.preferredDuration = bucket;
  saveUserTasteProfile(state);
}

export function setUserAvoidAlreadyWatched(enabled: boolean): void {
  const state = loadUserTasteProfile();
  state.avoidAlreadyWatched = enabled;
  saveUserTasteProfile(state);
}

export function resetUserTasteProfile(): void {
  saveUserTasteProfile(defaultState());
}

export function isChannelMutedByUser(channelName: string): boolean {
  const chKey = normKey(channelName);
  if (!chKey) return false;
  const state = loadUserTasteProfile();
  return state.mutedChannels.includes(chKey);
}

/**
 * Puntúa un video candidato según el Perfil de Gustos Vivo del usuario.
 * - Devuelve `-999` si el canal fue silenciado explícitamente.
 * - Penaliza videos ya vistos si `avoidAlreadyWatched` está activo (sin eliminarlos por completo si no hay otros).
 * - Suma afinidad de canal, coincidencia de duración aprendida y temas favoritos.
 */
export function scoreCandidateForUserTaste(
  candidate: {
    videoId?: string;
    channelName?: string;
    title?: string;
    durationSec?: number;
  },
  cachedState?: UserTasteProfileState,
  cachedWatchedIds?: Set<string>
): number {
  const state = cachedState || loadUserTasteProfile();
  const chKey = normKey(candidate.channelName || '');
  if (chKey && state.mutedChannels.includes(chKey)) {
    return -999;
  }

  let score = 0;

  // 1. Afinidad de canal aprendida (-100 a +120)
  if (chKey && state.channelAffinity[chKey]) {
    score += Math.round(state.channelAffinity[chKey].score * 14);
  }

  // 2. Evitar repetir videos ya vistos
  if (state.avoidAlreadyWatched && candidate.videoId) {
    const watched = cachedWatchedIds || getWatchedVideoIdSet();
    if (watched.has(candidate.videoId)) {
      score -= 110;
    }
  }

  // 3. Ritmo de duración preferido del usuario
  const dur = candidate.durationSec || 0;
  const prefDur = inferLearnedDurationBucket(state);
  if (prefDur && dur > 0) {
    if (prefDur === 'short') {
      if (dur <= 660) score += 28;
      else if (dur >= 1800) score -= 24;
    } else if (prefDur === 'medium') {
      if (dur >= 480 && dur <= 1620) score += 24;
    } else if (prefDur === 'long') {
      if (dur >= 1200) score += 32;
      else if (dur < 300) score -= 24;
    }
  }

  // 4. Temas favoritos históricos
  if (candidate.title) {
    const titleNorm = normKey(candidate.title);
    for (const [tKey, weight] of Object.entries(state.topicAffinity)) {
      if (weight >= 2 && tKey.length >= 3 && titleNorm.includes(tKey)) {
        score += Math.min(25, weight * 5);
        break;
      }
    }
  }

  return score;
}

export interface UserTasteSummary {
  favoriteChannels: Array<{ key: string; name: string; score: number }>;
  mutedChannels: Array<{ key: string; name: string }>;
  preferredDuration: DurationPreferenceBucket;
  inferredDuration: 'short' | 'medium' | 'long' | null;
  avoidAlreadyWatched: boolean;
  watchedCount: number;
}

export function getUserTasteSummary(): UserTasteSummary {
  const state = loadUserTasteProfile();
  const watched = getWatchedVideoIdSet();
  const favoriteChannels = Object.entries(state.channelAffinity)
    .filter(([k, v]) => (v?.score || 0) >= 1.5 && !state.mutedChannels.includes(k))
    .sort((a, b) => (b[1]?.score || 0) - (a[1]?.score || 0))
    .slice(0, 8)
    .map(([key, v]) => ({ key, name: v.name, score: v.score }));

  const mutedChannels = state.mutedChannels.map((key) => ({
    key,
    name: state.channelAffinity[key]?.name || key
  }));

  return {
    favoriteChannels,
    mutedChannels,
    preferredDuration: state.preferredDuration,
    inferredDuration: inferLearnedDurationBucket(state),
    avoidAlreadyWatched: state.avoidAlreadyWatched,
    watchedCount: watched.size
  };
}
