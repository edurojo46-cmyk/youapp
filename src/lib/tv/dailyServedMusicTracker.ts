/**
 * ATLAS DAILY SERVED MUSIC TRACKER V1 (US$ 0 · 100 % localStorage)
 *
 * Garantiza anti-repetición estricta EN EL MISMO DÍA calendario (YYYY-MM-DD local):
 * si el usuario pide "Música Oro" (o cualquier señal musical) 5, 10 o 30 veces en el día,
 * NUNCA se repite un videoId ni una versión duplicada del mismo tema hasta agotar
 * por completo la bóveda disponible del día. Al cambiar de día (00:00 local), se renueva solo.
 */

import { supabase } from '../supabase';

const DAILY_SERVED_MUSIC_KEY = 'youapp_daily_served_tracks_v1';
export const DAILY_SERVED_SIGNAL_ID = '__youapp_daily_music_seen__';
const MAX_DAILY_VIDEO_IDS = 1500;
const MAX_DAILY_TRACK_KEYS = 2000;

let lastCloudHydrateAtMs = 0;
let cloudPushTimer: number | null = null;

interface DailyServedStorage {
  date: string;
  videoIds: string[];
  trackKeys: string[];
}

const TRACK_NOISE_RE =
  /\b(official|oficial|video|audio|lyric|lyrics|letra|hd|hq|4k|remastered|remaster|live|en vivo|vivo|session|sesion|version|original|full|completo|completa|topic|vevo|vinyl|vinilo|rip|album|track|feat|ft|with|con|y|and|the|el|la|los|las|de|del|music|musica)\b/g;

export function getLocalDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function extractDailyTrackKeys(rawTitle?: string | null): string[] {
  const base = String(rawTitle || '')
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
  if (full.length >= 5) keys.add(full);

  const parts = base.split(/\s[-–—|:/•]\s|\s+[-–—|]\s*/).map(cleanSeg).filter(Boolean);
  if (parts.length >= 2) {
    // Usar el segmento más específico del tema (usualmente el lado derecho "Artista - Tema")
    const right = parts[parts.length - 1];
    if (right && right.length >= 5) keys.add(right);
  }
  return Array.from(keys);
}

function readRawDailyState(today: string): DailyServedStorage {
  if (typeof window === 'undefined') {
    return { date: today, videoIds: [], trackKeys: [] };
  }
  try {
    const raw = window.localStorage.getItem(DAILY_SERVED_MUSIC_KEY);
    if (!raw) return { date: today, videoIds: [], trackKeys: [] };
    const parsed = JSON.parse(raw) as Partial<DailyServedStorage> | null;
    if (!parsed || parsed.date !== today) {
      // Nuevo día calendario: reiniciar historial diario automáticamente
      return { date: today, videoIds: [], trackKeys: [] };
    }
    return {
      date: today,
      videoIds: Array.isArray(parsed.videoIds) ? parsed.videoIds.map(String).filter(Boolean) : [],
      trackKeys: Array.isArray(parsed.trackKeys) ? parsed.trackKeys.map(String).filter(Boolean) : []
    };
  } catch {
    return { date: today, videoIds: [], trackKeys: [] };
  }
}

export function getTodayServedMusicState(now?: Date): {
  date: string;
  videoIds: Set<string>;
  trackKeys: Set<string>;
} {
  const today = getLocalDateKey(now);
  const state = readRawDailyState(today);
  return {
    date: state.date,
    videoIds: new Set(state.videoIds),
    trackKeys: new Set(state.trackKeys)
  };
}

export function isTrackServedToday(
  videoId?: string | null,
  title?: string | null,
  cachedState?: { videoIds: Set<string>; trackKeys: Set<string> }
): boolean {
  const state = cachedState || getTodayServedMusicState();
  const vid = String(videoId || '').trim();
  if (vid && state.videoIds.has(vid)) return true;
  if (title) {
    const keys = extractDailyTrackKeys(title);
    for (const k of keys) {
      if (state.trackKeys.has(k)) return true;
    }
  }
  return false;
}

export function recordTodayServedTracks(
  tracks: Array<{ videoId?: string | null; video_id?: string | null; title?: string | null }>,
  now?: Date
): void {
  if (typeof window === 'undefined' || !Array.isArray(tracks) || tracks.length === 0) return;
  try {
    const today = getLocalDateKey(now);
    const current = readRawDailyState(today);
    const vidSet = new Set(current.videoIds);
    const keySet = new Set(current.trackKeys);

    for (const t of tracks) {
      const vid = String(t?.videoId || t?.video_id || '').trim();
      if (vid) vidSet.add(vid);
      if (t?.title) {
        for (const k of extractDailyTrackKeys(t.title)) {
          keySet.add(k);
        }
      }
    }

    const next: DailyServedStorage = {
      date: today,
      videoIds: Array.from(vidSet).slice(-MAX_DAILY_VIDEO_IDS),
      trackKeys: Array.from(keySet).slice(-MAX_DAILY_TRACK_KEYS)
    };
    window.localStorage.setItem(DAILY_SERVED_MUSIC_KEY, JSON.stringify(next));
    schedulePushDailyServedToCloud(today);
  } catch {
    // ignore storage quota errors
  }
}

async function pushDailyServedToCloud(today: string): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user?.id || user.is_anonymous || !user.email) return;

    const local = readRawDailyState(today);
    const { data: existingRows } = await supabase
      .from('signal_stories')
      .select('id, caption')
      .eq('author_user_id', user.id)
      .eq('signal_id', DAILY_SERVED_SIGNAL_ID)
      .eq('signal_name', today)
      .order('created_at', { ascending: false })
      .limit(1);

    const existing = Array.isArray(existingRows) && existingRows[0] ? existingRows[0] : null;
    const vidSet = new Set<string>(local.videoIds);
    const keySet = new Set<string>(local.trackKeys);
    if (existing?.caption) {
      try {
        const remote = JSON.parse(String(existing.caption)) as Partial<DailyServedStorage>;
        if (remote?.date === today) {
          for (const v of Array.isArray(remote.videoIds) ? remote.videoIds : []) {
            if (v) vidSet.add(String(v));
          }
          for (const k of Array.isArray(remote.trackKeys) ? remote.trackKeys : []) {
            if (k) keySet.add(String(k));
          }
        }
      } catch {
        // ignore malformed json
      }
    }

    const merged: DailyServedStorage = {
      date: today,
      videoIds: Array.from(vidSet).slice(-MAX_DAILY_VIDEO_IDS),
      trackKeys: Array.from(keySet).slice(-MAX_DAILY_TRACK_KEYS)
    };
    try {
      window.localStorage.setItem(DAILY_SERVED_MUSIC_KEY, JSON.stringify(merged));
    } catch {
      // ignore
    }

    const serialized = JSON.stringify(merged);
    if (existing?.id) {
      await supabase
        .from('signal_stories')
        .update({ caption: serialized })
        .eq('id', existing.id)
        .eq('author_user_id', user.id);
    } else {
      const expiresAt = new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString();
      await supabase.from('signal_stories').insert({
        author_user_id: user.id,
        author_name: 'ATLAS Daily Music',
        signal_id: DAILY_SERVED_SIGNAL_ID,
        signal_name: today,
        media_type: 'text',
        caption: serialized,
        is_permanent: false,
        expires_at: expiresAt
      });
    }
  } catch {
    // non-fatal background sync
  }
}

function schedulePushDailyServedToCloud(today: string): void {
  if (typeof window === 'undefined') return;
  if (cloudPushTimer !== null) {
    window.clearTimeout(cloudPushTimer);
  }
  cloudPushTimer = window.setTimeout(() => {
    cloudPushTimer = null;
    void pushDailyServedToCloud(today);
  }, 650);
}

/**
 * Descarga y fusiona el historial diario de canciones servidas hoy desde la nube
 * para evitar repeticiones incluso cuando el usuario cambia entre celular y PC.
 */
export async function syncTodayServedMusicFromCloud(force = false): Promise<void> {
  if (typeof window === 'undefined') return;
  const nowMs = Date.now();
  if (!force && nowMs - lastCloudHydrateAtMs < 15000) return;
  lastCloudHydrateAtMs = nowMs;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user?.id || user.is_anonymous || !user.email) return;

    const today = getLocalDateKey();
    const { data: rows } = await supabase
      .from('signal_stories')
      .select('caption')
      .eq('author_user_id', user.id)
      .eq('signal_id', DAILY_SERVED_SIGNAL_ID)
      .eq('signal_name', today)
      .order('created_at', { ascending: false })
      .limit(1);

    const row = Array.isArray(rows) && rows[0] ? rows[0] : null;
    if (!row?.caption) return;
    const remote = JSON.parse(String(row.caption)) as Partial<DailyServedStorage>;
    if (!remote || remote.date !== today) return;

    const local = readRawDailyState(today);
    const vidSet = new Set<string>(local.videoIds);
    const keySet = new Set<string>(local.trackKeys);
    for (const v of Array.isArray(remote.videoIds) ? remote.videoIds : []) {
      if (v) vidSet.add(String(v));
    }
    for (const k of Array.isArray(remote.trackKeys) ? remote.trackKeys : []) {
      if (k) keySet.add(String(k));
    }
    const merged: DailyServedStorage = {
      date: today,
      videoIds: Array.from(vidSet).slice(-MAX_DAILY_VIDEO_IDS),
      trackKeys: Array.from(keySet).slice(-MAX_DAILY_TRACK_KEYS)
    };
    window.localStorage.setItem(DAILY_SERVED_MUSIC_KEY, JSON.stringify(merged));
  } catch {
    // non-fatal
  }
}
