/**
 * ATLAS ROLLING 3-DAY NO-REPEAT TRACKER V2 (US$ 0 · localStorage + Cloud sync)
 *
 * LEY UNIVERSAL DE NO-REPETICIÓN (3 DÍAS / 72 HORAS):
 * Ningún tema, video, película o podcast servido o reproducido en los últimos 3 días
 * vuelve a repetirse en Música (Joyas/Oro/Platino/Diamante), Cine, Resonancia,
 * Podcasts 12+1 ni señales ATLAS — sincronizado entre celular y PC.
 *
 * Mantiene compatibilidad 100 % con los nombres exportados V1 (`getTodayServedMusicState`,
 * `isTrackServedToday`, `recordTodayServedTracks`, `syncTodayServedMusicFromCloud`).
 */

import { supabase } from '../supabase';
import { reclaimSafeLocalStorageSpace } from './watchContinuityStore';

const DAILY_SERVED_MUSIC_KEY = 'youapp_daily_served_tracks_v1';
export const DAILY_SERVED_SIGNAL_ID = '__youapp_daily_music_seen__';
const ROLLING_SIGNAL_NAME = 'rolling_3d';
export const NO_REPEAT_MIN_TRACKS = 500;
export const NO_REPEAT_WINDOW_DAYS = 30;
const NO_REPEAT_WINDOW_MS = NO_REPEAT_WINDOW_DAYS * 24 * 60 * 60 * 1000; // Retención hasta cumplir 500 temas
const MAX_WINDOW_VIDEO_IDS = 516; // 500 + colchón de 1 onda completa para garantizar 0 repeticiones < 500
const MAX_WINDOW_TRACK_KEYS = 2400;

let lastCloudHydrateAtMs = 0;
let cloudPushTimer: number | null = null;
let inMemoryRollingState: RollingServedStorage | null = null;

function persistRollingStateSafe(next: RollingServedStorage): void {
  inMemoryRollingState = next;
  if (typeof window === 'undefined') return;
  const serialized = JSON.stringify(next);
  try {
    window.localStorage.setItem(DAILY_SERVED_MUSIC_KEY, serialized);
  } catch {
    // Si localStorage estaba lleno (común en Chrome móvil), liberar cachés descartables y reintentar
    try {
      reclaimSafeLocalStorageSpace();
      window.localStorage.setItem(DAILY_SERVED_MUSIC_KEY, serialized);
    } catch {
      // inMemoryRollingState sigue garantizando 0 repeticiones durante toda la sesión
    }
  }
}

interface RollingServedStorage {
  version: 2;
  date?: string; // compatibilidad con lectores legacy
  updatedAt: number;
  videoSeenAt: Record<string, number>;
  trackKeySeenAt: Record<string, number>;
}

const TRACK_NOISE_RE =
  /\b(official|oficial|video|audio|lyric|lyrics|letra|hd|hq|4k|remastered|remasterizado|remaster|live|en vivo|vivo|acustico|acoustic|unplugged|mtv|session|sesion|version|original|full|completo|completa|topic|vevo|vinyl|vinilo|rip|album|track|feat|ft|with|con|y|and|the|el|la|los|las|de|del|music|musica|19\d\d|20\d\d)\b/g;

export function getLocalDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const CHANNEL_SUFFIX_RE =
  /\s*(?:-\s*topic|\bvevo\b|\bofficial\b|\boficial\b|\bmusic\b|\bm[uú]sica\b|\bchannel\b|\bcanal\b|\brecords\b|\bhd\b|\btv\b)\s*$/gi;

function normalizeSongPart(raw: string): string {
  return String(raw || '')
    .replace(/&quot;|&#39;|&apos;|&amp;/gi, ' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)|\[[^\]]*\]|\{[^}]*\}/g, ' ')
    .replace(/[""''«»"']/g, ' ')
    .replace(TRACK_NOISE_RE, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeChannelArtist(rawChannel?: string | null): string {
  let ch = String(rawChannel || '').trim();
  if (!ch) return '';
  for (let i = 0; i < 3; i++) {
    const next = ch.replace(CHANNEL_SUFFIX_RE, '').trim();
    if (next === ch) break;
    ch = next;
  }
  return normalizeSongPart(ch);
}

export function extractDailyTrackKeys(rawTitle?: string | null, rawChannel?: string | null): string[] {
  const titleStr = String(rawTitle || '').trim();
  const base = titleStr
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)|\[[^\]]*\]|\{[^}]*\}/g, ' ')
    .replace(/[""''«»"']/g, ' ');

  const cleanSeg = (seg: string): string =>
    seg
      .replace(TRACK_NOISE_RE, ' ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const keys = new Set<string>();
  const full = cleanSeg(base);
  if (full.length >= 5) {
    keys.add(full);
    // Clave agnóstica al orden ("Artista - Tema" === "Tema - Artista")
    // Nunca agregar mitades sueltas (ej. "leon gieco"), porque bloquearían todas las canciones del mismo artista.
    const sortedWords = full
      .split(' ')
      .filter((w) => w.length >= 3)
      .sort()
      .join(' ');
    if (sortedWords.length >= 6) keys.add(`bag:${sortedWords}`);
  }

  // Firma canónica artista::canción que unifica subidas "Chet Baker - Almost Blue" con Topic "Almost Blue" (canal "Chet Baker - Topic")
  const splitMatch = titleStr.split(/\s+[-–—|]\s+/);
  let artistNorm = '';
  let songNorm = '';
  if (splitMatch.length >= 2) {
    artistNorm = normalizeSongPart(splitMatch[0]);
    songNorm = normalizeSongPart(splitMatch.slice(1).join(' '));
  } else {
    artistNorm = normalizeChannelArtist(rawChannel);
    songNorm = normalizeSongPart(titleStr);
  }
  if (artistNorm.length >= 2 && songNorm.length >= 3) {
    keys.add(`sig:${artistNorm}::${songNorm}`);
    const combinedWords = `${artistNorm} ${songNorm}`
      .split(' ')
      .filter((w) => w.length >= 3)
      .sort()
      .join(' ');
    if (combinedWords.length >= 6) keys.add(`bag:${combinedWords}`);
  }
  return Array.from(keys);
}

function pruneMap(
  map: Record<string, number>,
  cutoffMs: number,
  maxEntries: number
): Record<string, number> {
  const fresh: Array<[string, number]> = [];
  for (const [k, ts] of Object.entries(map || {})) {
    if (k && typeof ts === 'number' && ts >= cutoffMs) {
      fresh.push([k, ts]);
    }
  }
  if (fresh.length > maxEntries) {
    fresh.sort((a, b) => b[1] - a[1]);
    fresh.length = maxEntries;
  }
  const out: Record<string, number> = {};
  for (const [k, ts] of fresh) out[k] = ts;
  return out;
}

function parseStoredPayload(rawObj: any, nowMs: number): RollingServedStorage {
  const cutoff = nowMs - NO_REPEAT_WINDOW_MS;
  const videoSeenAt: Record<string, number> = {};
  const trackKeySeenAt: Record<string, number> = {};

  if (rawObj && typeof rawObj === 'object') {
    if (rawObj.version === 2 && rawObj.videoSeenAt && typeof rawObj.videoSeenAt === 'object') {
      Object.assign(videoSeenAt, rawObj.videoSeenAt);
      if (rawObj.trackKeySeenAt && typeof rawObj.trackKeySeenAt === 'object') {
        Object.assign(trackKeySeenAt, rawObj.trackKeySeenAt);
      }
    } else if (Array.isArray(rawObj.videoIds) || Array.isArray(rawObj.trackKeys)) {
      // Migración automática desde formato V1 (1 día) al nuevo formato V2 (3 días)
      const legacyTs =
        typeof rawObj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawObj.date)
          ? Math.min(nowMs, Date.parse(`${rawObj.date}T12:00:00`) || nowMs)
          : nowMs;
      if (legacyTs >= cutoff) {
        for (const v of Array.isArray(rawObj.videoIds) ? rawObj.videoIds : []) {
          if (v) videoSeenAt[String(v)] = legacyTs;
        }
        for (const k of Array.isArray(rawObj.trackKeys) ? rawObj.trackKeys : []) {
          if (k) trackKeySeenAt[String(k)] = legacyTs;
        }
      }
    }
  }

  return {
    version: 2,
    date: getLocalDateKey(new Date(nowMs)),
    updatedAt: nowMs,
    videoSeenAt: pruneMap(videoSeenAt, cutoff, MAX_WINDOW_VIDEO_IDS),
    trackKeySeenAt: pruneMap(trackKeySeenAt, cutoff, MAX_WINDOW_TRACK_KEYS)
  };
}

function readRawRollingState(nowMs: number = Date.now()): RollingServedStorage {
  if (typeof window === 'undefined') {
    return inMemoryRollingState || {
      version: 2,
      date: getLocalDateKey(new Date(nowMs)),
      updatedAt: nowMs,
      videoSeenAt: {},
      trackKeySeenAt: {}
    };
  }
  let stored: RollingServedStorage;
  try {
    const raw = window.localStorage.getItem(DAILY_SERVED_MUSIC_KEY);
    stored = raw ? parseStoredPayload(JSON.parse(raw), nowMs) : parseStoredPayload(null, nowMs);
  } catch {
    stored = parseStoredPayload(null, nowMs);
  }
  if (inMemoryRollingState) {
    return mergeRollingStates(stored, inMemoryRollingState, nowMs);
  }
  return stored;
}

function mergeRollingStates(
  a: RollingServedStorage,
  b: RollingServedStorage,
  nowMs: number
): RollingServedStorage {
  const cutoff = nowMs - NO_REPEAT_WINDOW_MS;
  const videoSeenAt: Record<string, number> = { ...a.videoSeenAt };
  for (const [k, ts] of Object.entries(b.videoSeenAt)) {
    if (ts >= cutoff && (!videoSeenAt[k] || ts > videoSeenAt[k])) {
      videoSeenAt[k] = ts;
    }
  }
  const trackKeySeenAt: Record<string, number> = { ...a.trackKeySeenAt };
  for (const [k, ts] of Object.entries(b.trackKeySeenAt)) {
    if (ts >= cutoff && (!trackKeySeenAt[k] || ts > trackKeySeenAt[k])) {
      trackKeySeenAt[k] = ts;
    }
  }
  return {
    version: 2,
    date: getLocalDateKey(new Date(nowMs)),
    updatedAt: nowMs,
    videoSeenAt: pruneMap(videoSeenAt, cutoff, MAX_WINDOW_VIDEO_IDS),
    trackKeySeenAt: pruneMap(trackKeySeenAt, cutoff, MAX_WINDOW_TRACK_KEYS)
  };
}

export function getTodayServedMusicState(now?: Date): {
  date: string;
  videoIds: Set<string>;
  trackKeys: Set<string>;
} {
  const nowMs = now ? now.getTime() : Date.now();
  const state = readRawRollingState(nowMs);
  return {
    date: getLocalDateKey(new Date(nowMs)),
    videoIds: new Set(Object.keys(state.videoSeenAt)),
    trackKeys: new Set(Object.keys(state.trackKeySeenAt))
  };
}

export function isTrackServedToday(
  videoId?: string | null,
  title?: string | null,
  cachedState?: { videoIds: Set<string>; trackKeys: Set<string> },
  channelName?: string | null
): boolean {
  const state = cachedState || getTodayServedMusicState();
  const vid = String(videoId || '').trim();
  if (vid && state.videoIds.has(vid)) return true;
  if (title) {
    const keys = extractDailyTrackKeys(title, channelName);
    for (const k of keys) {
      if (state.trackKeys.has(k)) return true;
    }
  }
  return false;
}

export function recordTodayServedTracks(
  tracks: Array<{
    videoId?: string | null;
    video_id?: string | null;
    title?: string | null;
    channelName?: string | null;
    channelTitle?: string | null;
    creator_name?: string | null;
  }>,
  now?: Date
): void {
  if (typeof window === 'undefined' || !Array.isArray(tracks) || tracks.length === 0) return;
  try {
    const nowMs = now ? now.getTime() : Date.now();
    const current = readRawRollingState(nowMs);
    const cutoff = nowMs - NO_REPEAT_WINDOW_MS;

    for (const t of tracks) {
      const vid = String(t?.videoId || t?.video_id || '').trim();
      if (vid) current.videoSeenAt[vid] = nowMs;
      if (t?.title) {
        const ch = t?.channelName || t?.channelTitle || t?.creator_name || null;
        for (const k of extractDailyTrackKeys(t.title, ch)) {
          current.trackKeySeenAt[k] = nowMs;
        }
      }
    }

    const next: RollingServedStorage = {
      version: 2,
      date: getLocalDateKey(new Date(nowMs)),
      updatedAt: nowMs,
      videoSeenAt: pruneMap(current.videoSeenAt, cutoff, MAX_WINDOW_VIDEO_IDS),
      trackKeySeenAt: pruneMap(current.trackKeySeenAt, cutoff, MAX_WINDOW_TRACK_KEYS)
    };
    persistRollingStateSafe(next);
    schedulePushDailyServedToCloud();
  } catch {
    // ignore storage quota errors
  }
}

async function pushDailyServedToCloud(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user?.id || user.is_anonymous || !user.email) return;

    const nowMs = Date.now();
    const local = readRawRollingState(nowMs);
    const { data: existingRows } = await supabase
      .from('signal_stories')
      .select('id, signal_name, caption')
      .eq('author_user_id', user.id)
      .eq('signal_id', DAILY_SERVED_SIGNAL_ID)
      .order('created_at', { ascending: false })
      .limit(4);

    let merged = local;
    let rollingRowId: string | null = null;
    for (const row of Array.isArray(existingRows) ? existingRows : []) {
      if (row?.signal_name === ROLLING_SIGNAL_NAME && !rollingRowId) {
        rollingRowId = String(row.id);
      }
      if (row?.caption) {
        try {
          const remote = parseStoredPayload(JSON.parse(String(row.caption)), nowMs);
          merged = mergeRollingStates(merged, remote, nowMs);
        } catch {
          // ignore malformed json
        }
      }
    }

    if (
      Object.keys(merged.videoSeenAt).length === 0 &&
      Object.keys(merged.trackKeySeenAt).length === 0
    ) {
      return;
    }

    persistRollingStateSafe(merged);

    const serialized = JSON.stringify(merged);
    const expiresAt = new Date(nowMs + 96 * 60 * 60 * 1000).toISOString();
    if (rollingRowId) {
      await supabase
        .from('signal_stories')
        .update({ caption: serialized, expires_at: expiresAt })
        .eq('id', rollingRowId)
        .eq('author_user_id', user.id);
    } else {
      await supabase.from('signal_stories').insert({
        author_user_id: user.id,
        author_name: 'ATLAS 3-Day Music',
        signal_id: DAILY_SERVED_SIGNAL_ID,
        signal_name: ROLLING_SIGNAL_NAME,
        media_type: 'text',
        caption: serialized,
        is_permanent: true,
        expires_at: expiresAt
      });
    }
  } catch {
    // non-fatal background sync
  }
}

function schedulePushDailyServedToCloud(): void {
  if (typeof window === 'undefined') return;
  if (cloudPushTimer !== null) {
    window.clearTimeout(cloudPushTimer);
  }
  cloudPushTimer = window.setTimeout(() => {
    cloudPushTimer = null;
    void pushDailyServedToCloud();
  }, 150);
}

/**
 * Descarga y fusiona el historial de los últimos 3 días (72 h) desde la nube
 * para evitar repeticiones en todos los dispositivos (celular + PC).
 */
export async function syncTodayServedMusicFromCloud(force = false): Promise<void> {
  if (typeof window === 'undefined') return;
  const nowMs = Date.now();
  if (!force && nowMs - lastCloudHydrateAtMs < 4000) return;
  lastCloudHydrateAtMs = nowMs;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user?.id || user.is_anonymous || !user.email) return;

    const { data: rows } = await supabase
      .from('signal_stories')
      .select('caption')
      .eq('author_user_id', user.id)
      .eq('signal_id', DAILY_SERVED_SIGNAL_ID)
      .order('created_at', { ascending: false })
      .limit(4);

    if (!Array.isArray(rows) || rows.length === 0) return;

    let merged = readRawRollingState(nowMs);
    for (const row of rows) {
      if (!row?.caption) continue;
      try {
        const remote = parseStoredPayload(JSON.parse(String(row.caption)), nowMs);
        merged = mergeRollingStates(merged, remote, nowMs);
      } catch {
        // ignore malformed json
      }
    }
    window.localStorage.setItem(DAILY_SERVED_MUSIC_KEY, JSON.stringify(merged));
  } catch {
    // non-fatal
  }
}
