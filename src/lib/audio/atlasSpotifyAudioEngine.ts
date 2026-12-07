/**
 * ATLAS SPOTIFY AUDIO ENGINE V1 — Audio Directo en Segundo Plano (Pantalla Apagada OK · 100 % Legal · US$ 0)
 *
 * Usa un elemento `<audio>` HTML5 real + Media Session API (`navigator.mediaSession`)
 * para reproducir música continua con la pantalla del celular apagada y controles
 * nativos en la pantalla de bloqueo / auriculares Bluetooth.
 *
 * Fuentes 100 % legales con streams HTTPS directos (MP3/AAC):
 * - Radio Browser API pública (miles de radios musicales HD verificadas con `lastcheckok=1`).
 */

import { attachEqualizerToMediaElement } from './atlasAudioEqualizer';

export interface DirectAudioStation {
  id: string;
  name: string;
  genre: string;
  country?: string;
  streamUrl: string;
  favicon?: string;
  bitrate?: number;
  codec?: string;
  isLocalOffline?: boolean;
}

export interface SpotifyAudioMood {
  id: string;
  label: string;
  emoji: string;
  tag: string;
  countryCode?: string;
  fallbackTag?: string;
}

export interface SpotifyAudioState {
  current: DirectAudioStation | null;
  queue: DirectAudioStation[];
  queueIndex: number;
  activeMoodId: string | null;
  isPlaying: boolean;
  isLoading: boolean;
  volume: number; // 0..100
  error: string | null;
}

export const SPOTIFY_AUDIO_MOODS: SpotifyAudioMood[] = [
  { id: 'jazz-bossa', label: 'Jazz & Bossa', emoji: '🎷', tag: 'jazz', fallbackTag: 'bossa nova' },
  { id: 'lofi-chill', label: 'Lo-Fi & Chill', emoji: '☕', tag: 'lofi', fallbackTag: 'chillout' },
  { id: 'rock-classic', label: 'Rock Clásico', emoji: '🎸', tag: 'classic rock', fallbackTag: 'rock' },
  { id: 'tango-ba', label: 'Tango Buenos Aires', emoji: '💃', tag: 'tango' },
  { id: 'hits-80s', label: '80s & 90s', emoji: '🕺', tag: '80s', fallbackTag: '90s' },
  { id: 'classical', label: 'Música Clásica', emoji: '🎻', tag: 'classical' },
  { id: 'deep-house', label: 'Deep House', emoji: '🎧', tag: 'deep house', fallbackTag: 'electronic' },
  { id: 'running-energy', label: 'Running / Energía', emoji: '🏃', tag: 'workout', fallbackTag: 'dance' },
  { id: 'indie', label: 'Indie & Acústico', emoji: '🌿', tag: 'indie', fallbackTag: 'acoustic' }
];

const RADIO_BROWSER_MIRRORS = [
  'https://de1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info'
];

const FALLBACK_STATIONS_BY_MOOD: Record<string, DirectAudioStation[]> = {
  'tango-ba': [
    {
      id: 'fb-tango-1',
      name: 'Argentine Tango Radio',
      genre: 'Tango Buenos Aires',
      country: 'AR',
      streamUrl: 'https://ais-edge94-nyc04.cdnstream.com/2202_128.mp3',
      bitrate: 128
    },
    {
      id: 'fb-tango-2',
      name: 'Radio Tango Uno',
      genre: 'Tango Buenos Aires',
      country: 'AR',
      streamUrl: 'https://radiotangouno-online.pl/radio/8000/radio.mp3',
      bitrate: 128
    }
  ]
};

const AUDIO_STATE_EVENT = 'youapp:spotify-audio-change';

let audioEl: HTMLAudioElement | null = null;
let localEqAudioEl: HTMLAudioElement | null = null;
let activeLocalObjectUrls: string[] = [];
let retryCount = 0;

let state: SpotifyAudioState = {
  current: null,
  queue: [],
  queueIndex: -1,
  activeMoodId: null,
  isPlaying: false,
  isLoading: false,
  volume: 85,
  error: null
};

function notify() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUDIO_STATE_EVENT));
  }
}

function updateMediaSession(station: DirectAudioStation | null, isPlaying: boolean) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    if (!station) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
      return;
    }
    const artwork: MediaImage[] = station.favicon
      ? [{ src: station.favicon, sizes: '256x256', type: 'image/png' }]
      : [{ src: 'https://youapptv.com/favicon.svg', sizes: '256x256', type: 'image/svg+xml' }];

    if (typeof MediaMetadata !== 'undefined') {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: station.name,
        artist: `${station.genre}${station.country ? ` · ${station.country}` : ''}`,
        album: 'YOUAPP TV · Audio 24/7',
        artwork
      });
    }
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

    navigator.mediaSession.setActionHandler('play', () => {
      void resumeSpotifyAudio();
    });
    navigator.mediaSession.setActionHandler('pause', () => {
      pauseSpotifyAudio();
    });
    navigator.mediaSession.setActionHandler('nexttrack', () => {
      void nextSpotifyAudioStation();
    });
    navigator.mediaSession.setActionHandler('previoustrack', () => {
      void prevSpotifyAudioStation();
    });
    navigator.mediaSession.setActionHandler('stop', () => {
      stopSpotifyAudio();
    });
  } catch {
    // non-blocking on unsupported browsers
  }
}

function ensureAudioElement(): HTMLAudioElement {
  if (audioEl) return audioEl;
  const el = new Audio();
  el.preload = 'none';
  el.crossOrigin = 'anonymous';
  el.volume = Math.max(0, Math.min(1, state.volume / 100));

  let stallTimer: number | null = null;
  const clearStallTimer = () => {
    if (stallTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(stallTimer);
      stallTimer = null;
    }
  };

  el.addEventListener('playing', () => {
    clearStallTimer();
    retryCount = 0;
    state = { ...state, isPlaying: true, isLoading: false, error: null };
    updateMediaSession(state.current, true);
    notify();
  });

  el.addEventListener('pause', () => {
    clearStallTimer();
    state = { ...state, isPlaying: false, isLoading: false };
    updateMediaSession(state.current, false);
    notify();
  });

  el.addEventListener('waiting', () => {
    if (state.current) {
      state = { ...state, isLoading: true };
      notify();
    }
  });

  // Si un tema o stream termina con la pantalla apagada, pasar automáticamente al siguiente
  el.addEventListener('ended', () => {
    clearStallTimer();
    if (!state.current) return;
    if (state.queue.length > 1) {
      void nextSpotifyAudioStation();
    } else {
      void resumeSpotifyAudio();
    }
  });

  // Recuperación automática si el stream se congela en segundo plano (pantalla bloqueada)
  el.addEventListener('stalled', () => {
    if (!state.current || el.paused || typeof window === 'undefined') return;
    clearStallTimer();
    stallTimer = window.setTimeout(() => {
      if (!state.current || el.paused) return;
      if (state.queue.length > 1 && retryCount < 3) {
        retryCount += 1;
        void nextSpotifyAudioStation();
      } else {
        void resumeSpotifyAudio();
      }
    }, 8500);
  });

  el.addEventListener('error', () => {
    clearStallTimer();
    if (!state.current) return;
    // Auto-failover limpio a la siguiente estación verificada de la cola (hasta 3 intentos)
    if (state.queue.length > 1 && retryCount < 3) {
      retryCount += 1;
      void nextSpotifyAudioStation();
      return;
    }
    state = {
      ...state,
      isPlaying: false,
      isLoading: false,
      error: 'Esta radio no respondió. Probá otra estación.'
    };
    updateMediaSession(state.current, false);
    notify();
  });

  audioEl = el;
  return el;
}

async function fetchRadioBrowserJson(pathWithQuery: string): Promise<any[]> {
  for (const base of RADIO_BROWSER_MIRRORS) {
    try {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 5500);
      const res = await fetch(`${base}${pathWithQuery}`, { signal: ctrl.signal });
      window.clearTimeout(timer);
      if (!res.ok) continue;
      const json = await res.json();
      if (Array.isArray(json)) return json;
    } catch {
      // try next mirror
    }
  }
  return [];
}

function mapRawStations(rawList: any[], fallbackGenre: string): DirectAudioStation[] {
  const seen = new Set<string>();
  const out: DirectAudioStation[] = [];
  for (const r of rawList) {
    const url = String(r?.url_resolved || r?.url || '').trim();
    // Solo streams HTTPS (evita mixed-content bloqueado en youapptv.com) y evitar playlists .m3u/.pls crudas
    if (!url.startsWith('https://') || /\.(m3u|m3u8|pls)(\?|$)/i.test(url)) continue;
    if (seen.has(url)) continue;
    seen.add(url);
    const name = String(r?.name || '').trim().replace(/\s+/g, ' ');
    if (!name) continue;
    out.push({
      id: String(r?.stationuuid || url),
      name: name.slice(0, 64),
      genre: fallbackGenre,
      country: String(r?.countrycode || '').toUpperCase() || undefined,
      streamUrl: url,
      favicon:
        typeof r?.favicon === 'string' && r.favicon.startsWith('https://')
          ? r.favicon
          : undefined,
      bitrate: Number(r?.bitrate || 0) || undefined,
      codec: String(r?.codec || '').toUpperCase() || undefined
    });
    if (out.length >= 16) break;
  }
  return out;
}

export async function fetchStationsForMood(mood: SpotifyAudioMood): Promise<DirectAudioStation[]> {
  const q1 = `/json/stations/bytag/${encodeURIComponent(mood.tag)}?limit=24&hidebroken=true&order=clickcount&reverse=true`;
  let list = mapRawStations(await fetchRadioBrowserJson(q1), mood.label);
  if (list.length < 4 && mood.fallbackTag) {
    const q2 = `/json/stations/bytag/${encodeURIComponent(mood.fallbackTag)}?limit=20&hidebroken=true&order=clickcount&reverse=true`;
    const extra = mapRawStations(await fetchRadioBrowserJson(q2), mood.label);
    const seen = new Set(list.map((s) => s.streamUrl));
    for (const s of extra) {
      if (!seen.has(s.streamUrl)) list.push(s);
    }
  }
  if (list.length === 0 && FALLBACK_STATIONS_BY_MOOD[mood.id]) {
    list = FALLBACK_STATIONS_BY_MOOD[mood.id];
  }
  return list;
}

export async function searchDirectAudioStations(query: string): Promise<DirectAudioStation[]> {
  const clean = query.trim();
  if (!clean) return [];
  const qName = `/json/stations/search?name=${encodeURIComponent(clean)}&limit=18&hidebroken=true&order=clickcount&reverse=true`;
  const qTag = `/json/stations/bytag/${encodeURIComponent(clean.toLowerCase())}?limit=18&hidebroken=true&order=clickcount&reverse=true`;
  const [byTag, byName] = await Promise.all([
    fetchRadioBrowserJson(qTag),
    fetchRadioBrowserJson(qName)
  ]);
  const combined = [...mapRawStations(byTag, clean), ...mapRawStations(byName, clean)];
  const seen = new Set<string>();
  return combined.filter((s) => {
    if (seen.has(s.streamUrl)) return false;
    seen.add(s.streamUrl);
    return true;
  });
}

export function getSpotifyAudioState(): SpotifyAudioState {
  return state;
}

export function subscribeSpotifyAudio(cb: (s: SpotifyAudioState) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb({ ...state });
  window.addEventListener(AUDIO_STATE_EVENT, handler);
  return () => window.removeEventListener(AUDIO_STATE_EVENT, handler);
}

export async function playDirectAudioStation(
  station: DirectAudioStation,
  queue?: DirectAudioStation[],
  moodId?: string | null
): Promise<void> {
  const el = ensureAudioElement();
  const nextQueue = queue && queue.length > 0 ? queue : state.queue.length > 0 ? state.queue : [station];
  const idx = Math.max(
    0,
    nextQueue.findIndex((s) => s.streamUrl === station.streamUrl)
  );
  retryCount = 0;
  state = {
    ...state,
    current: station,
    queue: nextQueue,
    queueIndex: idx,
    activeMoodId: moodId !== undefined ? moodId : state.activeMoodId,
    isLoading: true,
    isPlaying: false,
    error: null
  };
  updateMediaSession(station, false);
  notify();

  try {
    const isLocal = Boolean(station.isLocalOffline || station.streamUrl.startsWith('blob:'));
    if (isLocal) {
      el.pause();
      if (!localEqAudioEl) {
        localEqAudioEl = new Audio();
        localEqAudioEl.preload = 'auto';
        localEqAudioEl.addEventListener('playing', () => {
          state = { ...state, isPlaying: true, isLoading: false, error: null };
          updateMediaSession(state.current, true);
          notify();
        });
        localEqAudioEl.addEventListener('pause', () => {
          state = { ...state, isPlaying: false, isLoading: false };
          updateMediaSession(state.current, false);
          notify();
        });
        localEqAudioEl.addEventListener('ended', () => {
          if (state.queue.length > 1) {
            void nextSpotifyAudioStation();
          } else {
            state = { ...state, isPlaying: false, isLoading: false };
            notify();
          }
        });
      }
      localEqAudioEl.volume = Math.max(0, Math.min(1, state.volume / 100));
      attachEqualizerToMediaElement(localEqAudioEl);
      localEqAudioEl.pause();
      localEqAudioEl.src = station.streamUrl;
      localEqAudioEl.load();
      await localEqAudioEl.play();
    } else {
      if (localEqAudioEl) localEqAudioEl.pause();
      el.pause();
      el.src = station.streamUrl;
      el.load();
      await el.play();
    }
  } catch {
    // El evento 'error' maneja el failover automático si el stream falló
  }
}

export async function playOfflineLocalFiles(files: FileList | File[]): Promise<DirectAudioStation[]> {
  const list = Array.from(files || []).filter(
    (f) =>
      f &&
      (f.type.startsWith('audio/') ||
        f.type.startsWith('video/') ||
        /\.(mp3|m4a|wav|flac|ogg|aac|opus|mp4|webm|mkv)$/i.test(f.name))
  );
  if (list.length === 0) return [];

  for (const oldUrl of activeLocalObjectUrls) {
    try {
      URL.revokeObjectURL(oldUrl);
    } catch {
      // ignore
    }
  }
  activeLocalObjectUrls = [];

  const stations: DirectAudioStation[] = list.map((file, idx) => {
    const blobUrl = URL.createObjectURL(file);
    activeLocalObjectUrls.push(blobUrl);
    const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim() || `Archivo ${idx + 1}`;
    return {
      id: `offline-${Date.now()}-${idx}`,
      name: cleanName,
      genre: '100 % Offline · Local',
      country: 'LOCAL',
      streamUrl: blobUrl,
      isLocalOffline: true
    };
  });

  await playDirectAudioStation(stations[0], stations, 'offline-local');
  return stations;
}

export async function playSpotifyAudioMood(moodId: string): Promise<DirectAudioStation[]> {
  const mood = SPOTIFY_AUDIO_MOODS.find((m) => m.id === moodId) || SPOTIFY_AUDIO_MOODS[0];
  state = { ...state, activeMoodId: mood.id, isLoading: true, error: null };
  notify();
  const stations = await fetchStationsForMood(mood);
  if (stations.length === 0) {
    state = {
      ...state,
      isLoading: false,
      error: 'No se encontraron radios disponibles ahora para ese género.'
    };
    notify();
    return [];
  }
  await playDirectAudioStation(stations[0], stations, mood.id);
  return stations;
}

export async function resumeSpotifyAudio(): Promise<void> {
  if (!state.current) return;
  const isLocal = Boolean(state.current.isLocalOffline || state.current.streamUrl.startsWith('blob:'));
  const el = isLocal && localEqAudioEl ? localEqAudioEl : ensureAudioElement();
  try {
    if (!el.src) el.src = state.current.streamUrl;
    if (isLocal && localEqAudioEl) attachEqualizerToMediaElement(localEqAudioEl);
    await el.play();
  } catch {
    state = { ...state, isPlaying: false, isLoading: false };
    notify();
  }
}

export function pauseSpotifyAudio(): void {
  if (audioEl) audioEl.pause();
  if (localEqAudioEl) localEqAudioEl.pause();
}

export function toggleSpotifyAudioPlay(): void {
  if (!state.current) return;
  if (state.isPlaying) {
    pauseSpotifyAudio();
  } else {
    void resumeSpotifyAudio();
  }
}

export async function nextSpotifyAudioStation(): Promise<void> {
  if (state.queue.length === 0) return;
  const nextIdx = (state.queueIndex + 1) % state.queue.length;
  await playDirectAudioStation(state.queue[nextIdx], state.queue, state.activeMoodId);
}

export async function prevSpotifyAudioStation(): Promise<void> {
  if (state.queue.length === 0) return;
  const prevIdx = (state.queueIndex - 1 + state.queue.length) % state.queue.length;
  await playDirectAudioStation(state.queue[prevIdx], state.queue, state.activeMoodId);
}

export function setSpotifyAudioVolume(volume: number): void {
  const clamped = Math.max(0, Math.min(100, Math.round(volume)));
  state = { ...state, volume: clamped };
  if (audioEl) {
    audioEl.volume = clamped / 100;
  }
  if (localEqAudioEl) {
    localEqAudioEl.volume = clamped / 100;
  }
  notify();
}

export function stopSpotifyAudio(): void {
  if (audioEl) {
    audioEl.pause();
    audioEl.removeAttribute('src');
    audioEl.load();
  }
  if (localEqAudioEl) {
    localEqAudioEl.pause();
    localEqAudioEl.removeAttribute('src');
    localEqAudioEl.load();
  }
  state = {
    ...state,
    current: null,
    isPlaying: false,
    isLoading: false,
    error: null
  };
  updateMediaSession(null, false);
  notify();
}
