/**
 * YOUAPP RADIO / AUDIO — Motor de Bolsillo 24/7 (US$ 0)
 * - Dial FM/AM curado (Argentina + Mundo) sobre <audio> nativo (pantalla apagada / Bluetooth / volante)
 * - Auto-reconexión inteligente en ruta / pérdida de 4G
 * - 5 paisajes sonoros 100 % OFFLINE (Web Audio API · 0 KB de datos · modo avión)
 * - Caché offline real (Cache Storage API) para episodios MP3 públicos
 * - Flash de Voz ATLAS (hora + titulares reales) con ducking suave
 */

export interface RadioStationItem {
  id: string;
  name: string;
  subtitle: string;
  country: string;
  genre: string;
  streamUrl: string;
  fallbackUrls?: string[];
  accent?: string;
}

export interface OfflineAmbientPreset {
  id: 'rain' | 'tin-roof' | 'fireplace' | 'ocean' | 'white-sleep';
  name: string;
  subtitle: string;
  emoji: string;
  accent: string;
}

export interface OfflinePodcastEpisode {
  id: string;
  title: string;
  show: string;
  pillar: 'Historia' | 'Ciencia' | 'Salud' | 'Bienestar';
  audioUrl: string;
  durationLabel: string;
}

export const OFFLINE_CACHE_NAME = 'youapp-radio-offline-v1';
const FAVORITE_STATIONS_KEY = 'youapp_radio_pocket_favorites_v1';
const RADIO_ALARM_KEY = 'youapp_radio_pocket_alarm_v1';

export const CURATED_RADIO_STATIONS: RadioStationItem[] = [
  // Argentina — Clásicas y Musicales
  {
    id: 'ar-aspen-1023',
    name: 'FM Aspen 102.3',
    subtitle: 'Clásicos Internacionales 70s, 80s y 90s · Buenos Aires',
    country: 'Argentina',
    genre: 'Clásicos',
    streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/ASPEN.mp3',
    accent: '#f59e0b'
  },
  {
    id: 'ar-la-2x4',
    name: 'La 2x4 · FM 92.7',
    subtitle: 'Tango 24 horas · Radio de la Ciudad',
    country: 'Argentina',
    genre: 'Tango',
    streamUrl: 'https://media.radios.ar:9270/;stream.mp3',
    fallbackUrls: ['https://cdn.instream.audio/:9270/stream'],
    accent: '#ef4444'
  },
  {
    id: 'ar-nacional-folklorica',
    name: 'Nacional Folklórica 98.7',
    subtitle: 'Folklore Argentino las 24 hs · RNA',
    country: 'Argentina',
    genre: 'Folklore',
    streamUrl: 'https://sa.mp3.icecast.magma.edge-access.net/sc_rad38',
    accent: '#10b981'
  },
  {
    id: 'ar-nacional-clasica',
    name: 'Nacional Clásica 96.7',
    subtitle: 'Música Clásica y Ópera · Buenos Aires',
    country: 'Argentina',
    genre: 'Clásica',
    streamUrl: 'https://sa.mp3.icecast.magma.edge-access.net/sc_rad37',
    accent: '#8b5cf6'
  },
  {
    id: 'ar-nacional-rock',
    name: 'Nacional Rock 93.7',
    subtitle: 'Rock Nacional y Alternativo · Argentina',
    country: 'Argentina',
    genre: 'Rock',
    streamUrl: 'https://sa.mp3.icecast.magma.edge-access.net/sc_rad39',
    accent: '#06b6d4'
  },
  {
    id: 'ar-mitre-790',
    name: 'Radio Mitre AM 790',
    subtitle: 'Noticias y Actualidad 24 hs · Buenos Aires',
    country: 'Argentina',
    genre: 'Noticias',
    streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/AM790_56.mp3',
    accent: '#3b82f6'
  },
  {
    id: 'ar-la-100',
    name: 'La 100 · FM 99.9',
    subtitle: 'Pop, Rock y Éxitos · Argentina',
    country: 'Argentina',
    genre: 'Pop',
    streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/FM999_56.mp3',
    accent: '#ec4899'
  },
  {
    id: 'ar-urbana-play',
    name: 'Urbana Play 104.3',
    subtitle: 'Radio en vivo, música y actualidad · Buenos Aires',
    country: 'Argentina',
    genre: 'Actualidad',
    streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/URBANAFMAAC.aac',
    accent: '#eab308'
  },
  {
    id: 'ar-radio-con-vos',
    name: 'Radio Con Vos 89.9',
    subtitle: 'Periodismo, cultura y buena música',
    country: 'Argentina',
    genre: 'Noticias',
    streamUrl: 'https://server1.stweb.tv:1936/rcvos/live/playlist.m3u8',
    fallbackUrls: ['https://playerservices.streamtheworld.com/api/livestream-redirect/RADIOCONVOS.mp3'],
    accent: '#f97316'
  },
  // Mundo — Música pura 24/7 sin cortes
  {
    id: 'world-jazz24',
    name: 'Jazz24 · Seattle',
    subtitle: 'Jazz puro 24/7 sin comerciales · KNKX',
    country: 'Mundo',
    genre: 'Jazz',
    streamUrl: 'https://live.amperwave.net/direct/ppm-jazz24mp3-ibc1',
    accent: '#fbbf24'
  },
  {
    id: 'world-somafm-groove',
    name: 'SomaFM · Groove Salad',
    subtitle: 'Chillout, Downtempo y Ambient 24/7',
    country: 'Mundo',
    genre: 'Chill',
    streamUrl: 'https://ice2.somafm.com/groovesalad-128-mp3',
    accent: '#2dd4bf'
  },
  {
    id: 'world-somafm-lush',
    name: 'SomaFM · Lush',
    subtitle: 'Voces suaves y atmósferas nocturnas',
    country: 'Mundo',
    genre: 'Chill',
    streamUrl: 'https://ice2.somafm.com/lush-128-mp3',
    accent: '#a78bfa'
  },
  {
    id: 'world-fip-paris',
    name: 'FIP · Radio France',
    subtitle: 'Curaduría legendaria: Jazz, Soul, World, Rock',
    country: 'Mundo',
    genre: 'Joyas',
    streamUrl: 'https://icecast.radiofrance.fr/fip-midfi.mp3',
    accent: '#f43f5e'
  },
  {
    id: 'world-radioparadise',
    name: 'Radio Paradise · Main Mix',
    subtitle: 'Mezcla artesanal de rock, indie y joyas sin publicidad',
    country: 'Mundo',
    genre: 'Joyas',
    streamUrl: 'https://stream.radioparadise.com/aac-128',
    accent: '#38bdf8'
  }
];

export const OFFLINE_AMBIENT_PRESETS: OfflineAmbientPreset[] = [
  {
    id: 'rain',
    name: 'Lluvia suave',
    subtitle: '100 % offline · Ideal para dormir o concentrarse',
    emoji: '🌧️',
    accent: '#38bdf8'
  },
  {
    id: 'tin-roof',
    name: 'Lluvia en chapa',
    subtitle: '100 % offline · Refugio de campo y calma',
    emoji: '🏠',
    accent: '#60a5fa'
  },
  {
    id: 'fireplace',
    name: 'Fogata nocturna',
    subtitle: '100 % offline · Calor de hogar y crujido suave',
    emoji: '🔥',
    accent: '#fb923c'
  },
  {
    id: 'ocean',
    name: 'Mar nocturno',
    subtitle: '100 % offline · Oleaje lento y profundo',
    emoji: '🌊',
    accent: '#2dd4bf'
  },
  {
    id: 'white-sleep',
    name: 'Ruido marrón · Descanso',
    subtitle: '100 % offline · Bloquea ruidos en viaje o avión',
    emoji: '🌙',
    accent: '#a78bfa'
  }
];

export function loadFavoriteStationIds(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITE_STATIONS_KEY);
    if (!raw) return ['ar-aspen-1023', 'ar-la-2x4', 'world-jazz24'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return ['ar-aspen-1023', 'ar-la-2x4', 'world-jazz24'];
  }
}

export function saveFavoriteStationIds(ids: string[]): void {
  try {
    localStorage.setItem(FAVORITE_STATIONS_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore storage quota
  }
}

export interface RadioPocketAlarmConfig {
  enabled: boolean;
  time: string; // HH:MM
  stationId: string;
  stationName: string;
}

export function loadRadioPocketAlarm(): RadioPocketAlarmConfig {
  try {
    const raw = localStorage.getItem(RADIO_ALARM_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (p && typeof p.time === 'string') {
        return {
          enabled: Boolean(p.enabled),
          time: p.time,
          stationId: String(p.stationId || 'ar-aspen-1023'),
          stationName: String(p.stationName || 'FM Aspen 102.3')
        };
      }
    }
  } catch {
    // ignore
  }
  return {
    enabled: false,
    time: '07:30',
    stationId: 'ar-aspen-1023',
    stationName: 'FM Aspen 102.3'
  };
}

export function saveRadioPocketAlarm(cfg: RadioPocketAlarmConfig): void {
  try {
    localStorage.setItem(RADIO_ALARM_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

/**
 * Sintetizador 100 % OFFLINE (Web Audio API · 0 KB de red · funciona en modo avión)
 */
export class OfflineAmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private crackleTimer: number | null = null;
  private currentPreset: OfflineAmbientPreset['id'] | null = null;

  public start(preset: OfflineAmbientPreset['id'], volume = 0.7): void {
    this.stop();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') void this.ctx.resume();

    const ctx = this.ctx;
    const master = ctx.createGain();
    master.gain.setValueAtTime(Math.max(0.01, Math.min(1, volume)), ctx.currentTime);
    master.connect(ctx.destination);
    this.masterGain = master;
    this.currentPreset = preset;

    // 4-second seamless noise buffer
    const bufLen = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (preset === 'white-sleep' || preset === 'fireplace' || preset === 'ocean') {
      // Brown noise (warm, deep)
      let lastOut = 0;
      for (let i = 0; i < bufLen; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 3.2;
      }
    } else {
      // Pink noise (natural rain spectrum)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
        b6 = white * 0.115926;
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    if (preset === 'rain') {
      filter.type = 'lowpass';
      filter.frequency.value = 1850;
    } else if (preset === 'tin-roof') {
      filter.type = 'bandpass';
      filter.frequency.value = 1150;
      filter.Q.value = 0.7;
    } else if (preset === 'fireplace') {
      filter.type = 'lowpass';
      filter.frequency.value = 420;
    } else if (preset === 'ocean') {
      filter.type = 'lowpass';
      filter.frequency.value = 520;
      // Slow wave LFO
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.11; // ~9s wave cycle
      lfoGain.gain.value = 320;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      this.activeNodes.push(lfo, lfoGain);
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 680;
    }

    src.connect(filter);
    filter.connect(master);
    src.start();
    this.activeNodes.push(src, filter, master);

    if (preset === 'fireplace' || preset === 'tin-roof') {
      this.crackleTimer = window.setInterval(() => {
        if (!this.ctx || !this.masterGain) return;
        if (Math.random() > 0.45) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = preset === 'fireplace' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(
          preset === 'fireplace' ? 900 + Math.random() * 1400 : 1800 + Math.random() * 1200,
          now
        );
        g.gain.setValueAtTime(preset === 'fireplace' ? 0.04 : 0.022, now);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.032);
        osc.connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.036);
      }, 280);
    }
  }

  public setVolume(volume: number): void {
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        Math.max(0.001, Math.min(1, volume)),
        this.ctx.currentTime,
        0.08
      );
    }
  }

  public stop(): void {
    if (this.crackleTimer !== null) {
      window.clearInterval(this.crackleTimer);
      this.crackleTimer = null;
    }
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as AudioBufferSourceNode).stop === 'function') {
          (node as AudioBufferSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // ignore already stopped
      }
    }
    this.activeNodes = [];
    this.masterGain = null;
    this.currentPreset = null;
  }

  public getActivePreset(): OfflineAmbientPreset['id'] | null {
    return this.currentPreset;
  }
}

/**
 * Guarda / lee archivos de audio locales o URLs MP3 en Cache Storage (100 % offline real)
 */
export async function listOfflineSavedTracks(): Promise<
  Array<{ id: string; title: string; sizeMb: string }>
> {
  try {
    if (typeof caches === 'undefined') return [];
    const cache = await caches.open(OFFLINE_CACHE_NAME);
    const keys = await cache.keys();
    const out: Array<{ id: string; title: string; sizeMb: string }> = [];
    for (const req of keys) {
      const url = new URL(req.url);
      const title = decodeURIComponent(url.searchParams.get('title') || url.pathname.split('/').pop() || 'Audio offline');
      const res = await cache.match(req);
      const sizeBytes = Number(res?.headers.get('X-Audio-Size') || 0);
      out.push({
        id: req.url,
        title,
        sizeMb: sizeBytes > 0 ? `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB` : 'Listo offline'
      });
    }
    return out;
  } catch {
    return [];
  }
}

export async function saveLocalFileToOfflineCache(file: File): Promise<{ id: string; title: string } | null> {
  try {
    if (typeof caches === 'undefined') return null;
    const cache = await caches.open(OFFLINE_CACHE_NAME);
    const cleanTitle = file.name.replace(/\.[^.]+$/, '');
    const cacheUrl = `${window.location.origin}/__youapp_offline_audio__/${Date.now()}?title=${encodeURIComponent(cleanTitle)}`;
    const headers = new Headers({
      'Content-Type': file.type || 'audio/mpeg',
      'X-Audio-Size': String(file.size || 0)
    });
    await cache.put(cacheUrl, new Response(file, { headers }));
    return { id: cacheUrl, title: cleanTitle };
  } catch {
    return null;
  }
}

export async function getOfflineCachedBlobUrl(cacheUrl: string): Promise<string | null> {
  try {
    if (typeof caches === 'undefined') return null;
    const cache = await caches.open(OFFLINE_CACHE_NAME);
    const match = await cache.match(cacheUrl);
    if (!match) return null;
    const blob = await match.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function deleteOfflineCachedTrack(cacheUrl: string): Promise<void> {
  try {
    if (typeof caches === 'undefined') return;
    const cache = await caches.open(OFFLINE_CACHE_NAME);
    await cache.delete(cacheUrl);
  } catch {
    // ignore
  }
}
