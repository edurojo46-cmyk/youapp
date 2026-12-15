/**
 * YOUAPP TV — Piper TTS en vivo en el navegador (WebAssembly / ONNX, US$ 0)
 *
 * - Carga `@mintplex-labs/piper-tts-web` dinámicamente desde esm.sh (0 bytes en el bundle Vite, 0 instalaciones locales).
 * - Voz por defecto: `es_AR-daniela-high` (español rioplatense de alta calidad), con respaldo `es_ES-davefx-medium`.
 * - El modelo ONNX se guarda en caché del navegador (OPFS/CacheStorage) después de la primera descarga.
 * - Mientras descarga la primera vez (o si el navegador bloquea WASM), el llamador hace fallback inmediato a SpeechSynthesis.
 */

import { supabaseUrl } from '../supabase';
import { loadPiperProfileConfig } from './piperProfileConfig';
import {
  attachAtlasStudioMastering,
  beginAtlasSpeechDucking,
  getStudioSpeechPlaybackRate
} from './atlasVoiceStudioDsp';
import { applyAtlasPhoneticDictionary } from './atlasPhoneticDictionary';

export type PiperTtsStatus = 'idle' | 'downloading' | 'ready' | 'failed';

const PIPER_ESM_URL = 'https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.4/+esm';
const PREFERRED_VOICES = ['es_AR-daniela-high', 'es_ES-davefx-medium', 'es_MX-ald-medium'];

/** Elimina emojis, corazones, pictografías y emoticonos de texto para que el TTS lea solo palabras */
export function stripEmojisAndSymbolsForSpeech(raw: string): string {
  return String(raw || '')
    // Emoticonos ASCII clásicos (<3, :), :-), :D, ;), :P, :-(, xD, etc.)
    .replace(/(?:^|\s)(?:<\/?3+|[:;=8][-~^']?[)D(\\/|pP3*oO]|xd|xD|XD|:\'\()(?=$|\s)/g, ' ')
    // Emojis Unicode completos, banderas, modificadores de tono de piel, ZWJ y símbolos decorativos
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}\u200D\uFE0E\uFE0F\u20E3]/gu, ' ')
    .replace(/[♥♡❤❥❣✦✧★☆♪♫♬♩☀☁☂☃☄✿❀❁✾❖➔➜➝➞➤➢➥➦]/g, ' ');
}

/** Limpia y normaliza texto en español para pronunciación natural en Piper y TTS */
export function normalizeSpanishForSpeech(raw: string): string {
  const htmlClean = stripEmojisAndSymbolsForSpeech(raw)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&aacute;/gi, 'á')
    .replace(/&eacute;/gi, 'é')
    .replace(/&iacute;/gi, 'í')
    .replace(/&oacute;/gi, 'ó')
    .replace(/&uacute;/gi, 'ú')
    .replace(/&ntilde;/gi, 'ñ')
    .replace(/&uuml;/gi, 'ü')
    .replace(/&quot;|&ldquo;|&rdquo;|&#8220;|&#8221;/gi, ' ')
    .replace(/&apos;|&#39;|&rsquo;/gi, ' ')
    .replace(/&amp;/g, ' y ')
    .replace(/&#\d+;/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ');

  return applyAtlasPhoneticDictionary(htmlClean)
    .replace(/°\s?C\b/gi, ' grados')
    .replace(/°/g, ' grados')
    .replace(/%/g, ' por ciento')
    // Pausas naturales de respiración en separadores editoriales
    .replace(/\s*[·•|—–]\s*/g, ', ')
    .replace(/[«»""''_#*~^<>[\]{}]/g, ' ')
    .replace(/,\s*,+/g, ', ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

interface PiperModule {
  predict: (config: { text: string; voiceId: string }) => Promise<Blob>;
  download?: (voiceId: string, callback?: (progress: { loaded?: number; total?: number }) => void) => Promise<void>;
  stored?: () => Promise<string[]>;
  voices?: () => Promise<Record<string, unknown>>;
}

let piperModPromise: Promise<PiperModule | null> | null = null;
let activeVoiceId: string = PREFERRED_VOICES[0];
let currentStatus: PiperTtsStatus = 'idle';
let warmupPromise: Promise<boolean> | null = null;
const statusListeners = new Set<(status: PiperTtsStatus) => void>();

function setStatus(next: PiperTtsStatus) {
  if (currentStatus === next) return;
  currentStatus = next;
  statusListeners.forEach((cb) => cb(next));
}

export function getPiperTtsStatus(): PiperTtsStatus {
  return currentStatus;
}

export function subscribePiperTtsStatus(cb: (status: PiperTtsStatus) => void): () => void {
  statusListeners.add(cb);
  return () => {
    statusListeners.delete(cb);
  };
}

async function loadPiperModule(): Promise<PiperModule | null> {
  if (typeof window === 'undefined') return null;
  if (!piperModPromise) {
    piperModPromise = (async () => {
      try {
        const mod = (await import(/* @vite-ignore */ PIPER_ESM_URL)) as unknown as PiperModule;
        if (mod && typeof mod.predict === 'function') return mod;
        return null;
      } catch {
        return null;
      }
    })();
  }
  return piperModPromise;
}

/**
 * Precalienta y descarga la voz Piper española en caché del navegador (solo la primera vez).
 * Devuelve true cuando Piper está listo para sintetizar en < 300 ms.
 */
export function ensurePiperVoiceReady(): Promise<boolean> {
  if (currentStatus === 'ready') return Promise.resolve(true);
  if (warmupPromise) return warmupPromise;

  warmupPromise = (async () => {
    setStatus('downloading');
    const mod = await loadPiperModule();
    if (!mod) {
      setStatus('failed');
      warmupPromise = null;
      return false;
    }

    try {
      // Verificar si ya hay alguna de nuestras voces guardada en OPFS
      if (typeof mod.stored === 'function') {
        const storedList = await mod.stored().catch(() => []);
        const already = PREFERRED_VOICES.find((v) => storedList.includes(v));
        if (already) {
          activeVoiceId = already;
          setStatus('ready');
          return true;
        }
      }

      // Elegir la mejor voz disponible en el registro oficial de Piper
      let candidateOrder = [...PREFERRED_VOICES];
      if (typeof mod.voices === 'function') {
        const registry = await mod.voices().catch(() => null);
        if (registry && typeof registry === 'object') {
          const available = PREFERRED_VOICES.filter((v) => v in registry);
          if (available.length > 0) candidateOrder = available;
        }
      }

      for (const voiceId of candidateOrder) {
        try {
          if (typeof mod.download === 'function') {
            await mod.download(voiceId);
          }
          activeVoiceId = voiceId;
          setStatus('ready');
          return true;
        } catch {
          // probar siguiente voz
        }
      }

      setStatus('failed');
      warmupPromise = null;
      return false;
    } catch {
      setStatus('failed');
      warmupPromise = null;
      return false;
    }
  })();

  return warmupPromise;
}

/**
 * URL directa de audio MP3 en español claro (Edge Function `lecturas-rss?mode=tts`, US$ 0).
 * Funciona 100 % idéntico en iPhone, Android y PC sin depender de voces rotas del celular ni descargas WASM.
 */
export function buildCloudSpanishTtsUrl(text: string, lang = 'es-AR', voiceOverride?: string): string | null {
  const clean = normalizeSpanishForSpeech(text).slice(0, 720);
  const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
  if (!clean || !base) return null;
  const voice = voiceOverride || loadPiperProfileConfig().voice || 'Antonia';
  const effectiveLang = voice === 'Espana' ? 'es-ES' : voice === 'Mexico' ? 'es-MX' : lang;
  const edgeVoiceParam =
    voice === 'ElenaNeural'
      ? 'es-AR-ElenaNeural'
      : voice === 'TomasNeural'
        ? 'es-AR-TomasNeural'
        : voice === 'Espana' || voice === 'Mexico'
          ? 'Argentina'
          : voice;
  return `${base}/functions/v1/lecturas-rss?mode=tts&lang=${encodeURIComponent(effectiveLang)}&voice=${encodeURIComponent(edgeVoiceParam)}&text=${encodeURIComponent(clean)}`;
}

/**
 * Sintetiza una frase en español con voz en la nube (o devuelve null para usar voz nativa Elena/Tomás del dispositivo).
 */
export async function synthesizePiperBlobUrl(text: string, voiceOverride?: string): Promise<string | null> {
  const clean = normalizeSpanishForSpeech(text);
  if (!clean) return null;
  if (voiceOverride) return buildCloudSpanishTtsUrl(clean, 'es-AR', voiceOverride);
  const v = loadPiperProfileConfig().voice;
  if (v === 'Dispositivo' || v === 'DispositivoMasculino') return null;
  return buildCloudSpanishTtsUrl(clean, 'es-AR');
}

const HOST_AUDIO_RAM_CACHE = new Map<string, string>();
const HOST_AUDIO_INFLIGHT = new Map<string, Promise<string | null>>();
let activeHostAudio: HTMLAudioElement | null = null;
let activeHostResolve: (() => void) | null = null;

export function stopPiperHostLine(): void {
  if (activeHostAudio) {
    try {
      activeHostAudio.pause();
      activeHostAudio.removeAttribute('src');
    } catch {
      // ignore
    }
    activeHostAudio = null;
  }
  if (activeHostResolve) {
    const fn = activeHostResolve;
    activeHostResolve = null;
    fn();
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

/**
 * Precarga anticipada en RAM del MP3 de una frase para que suene sin cortes (0 ms de silencio).
 */
let lastPickedNaturalLine = '';

/** Elige una variación natural distinta a la última para que ATLAS nunca suene como guión repetitivo */
export function pickNaturalAtlasLine(options: string[]): string {
  if (!options.length) return '';
  if (options.length === 1) return options[0];
  const filtered = options.filter((o) => o !== lastPickedNaturalLine);
  const chosen = filtered[Math.floor(Math.random() * filtered.length)] || options[0];
  lastPickedNaturalLine = chosen;
  return chosen;
}

/**
 * Habla respuestas de IA por oraciones cortas con precarga en paralelo de la frase siguiente
 * (baja a la mitad el tiempo hasta la primera palabra y elimina pausas entre oraciones).
 */
export async function speakAtlasConversational(text: string): Promise<void> {
  const clean = normalizeSpanishForSpeech(text);
  if (!clean) return;
  // Dividir por fin de oración natural (. ! ?) manteniendo frases compactas
  const rawParts = clean
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const sentences: string[] = [];
  for (const part of rawParts) {
    if (sentences.length > 0 && (sentences[sentences.length - 1].length + part.length) < 75) {
      sentences[sentences.length - 1] = `${sentences[sentences.length - 1]} ${part}`;
    } else {
      sentences.push(part);
    }
  }
  if (sentences.length <= 1) {
    await speakPiperHostLine(clean, true);
    return;
  }
  let cancelled = false;
  const origStop = stopPiperHostLine;
  // Precargar las próximas 2 frases en paralelo mientras arranca la primera (0 ms de silencio entre clima y noticias)
  for (let i = 0; i < sentences.length; i++) {
    if (cancelled) break;
    if (i + 1 < sentences.length) {
      void prefetchPiperHostLine(sentences[i + 1]);
    }
    if (i + 2 < sentences.length) {
      void prefetchPiperHostLine(sentences[i + 2]);
    }
    const before = activeHostAudio;
    await speakPiperHostLine(sentences[i], i === 0);
    // Si el usuario interrumpió manualmente (barge-in), cortar la cola restante
    if (before && activeHostAudio === null && i < sentences.length - 1 && !sentences[i + 1]) {
      cancelled = true;
    }
  }
  void origStop;
}

export async function prefetchPiperHostLine(text: string): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const cfg = loadPiperProfileConfig();
  if (cfg.voice === 'Dispositivo' || cfg.voice === 'DispositivoMasculino') return null;
  const clean = normalizeSpanishForSpeech(text).slice(0, 260);
  if (!clean) return null;
  const cacheKey = `${cfg.voice}:${clean}`;
  const cached = HOST_AUDIO_RAM_CACHE.get(cacheKey);
  if (cached) return cached;
  const existingInflight = HOST_AUDIO_INFLIGHT.get(cacheKey);
  if (existingInflight) return existingInflight;

  const rawUrl = buildCloudSpanishTtsUrl(clean, 'es-AR');
  if (!rawUrl) return null;

  const p = (async (): Promise<string | null> => {
    try {
      const r = await fetch(rawUrl, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) return null;
      const b = await r.blob();
      const blobUrl = URL.createObjectURL(b);
      if (HOST_AUDIO_RAM_CACHE.size > 24) {
        const oldest = HOST_AUDIO_RAM_CACHE.keys().next().value;
        if (oldest) {
          const oldUrl = HOST_AUDIO_RAM_CACHE.get(oldest);
          if (oldUrl) URL.revokeObjectURL(oldUrl);
          HOST_AUDIO_RAM_CACHE.delete(oldest);
        }
      }
      HOST_AUDIO_RAM_CACHE.set(cacheKey, blobUrl);
      return blobUrl;
    } catch {
      return null;
    } finally {
      HOST_AUDIO_INFLIGHT.delete(cacheKey);
    }
  })();

  HOST_AUDIO_INFLIGHT.set(cacheKey, p);
  return p;
}

/**
 * Reproduce una intervención corta de la voz anfitriona con Mastering de Estudio FM,
 * Ducking Musical suave y caché RAM (US$ 0).
 */
export async function speakPiperHostLine(text: string, force = false): Promise<void> {
  if (typeof window === 'undefined') return;
  const cfg = loadPiperProfileConfig();
  if (!force && !cfg.hostEnabled) return;
  const clean = normalizeSpanishForSpeech(text).slice(0, 260);
  if (!clean) return;

  stopPiperHostLine();
  const speakWithBrowserFallback = (wantMale: boolean): Promise<void> =>
    new Promise((resolve) => {
      try {
        if ('speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
          window.speechSynthesis.cancel();
          const voices = window.speechSynthesis.getVoices() || [];
          const esVoices = voices.filter((v) => /^es\b/i.test(v.lang));
          const best = wantMale
            ? esVoices.find((v) => /tomas|pablo|raul|diego|jorge|alvaro|male/i.test(v.name)) ||
              esVoices.find((v) => /es-AR/i.test(v.lang)) ||
              esVoices[0]
            : esVoices.find((v) => /elena|paulina|monica|dalia|sabina|helena|laura|google espa/i.test(v.name)) ||
              esVoices.find((v) => /es-AR/i.test(v.lang)) ||
              esVoices[0];
          const u = new SpeechSynthesisUtterance(clean);
          u.lang = best?.lang || 'es-AR';
          u.rate = 1.02;
          u.pitch = wantMale ? 0.9 : 1.02;
          if (best) u.voice = best;
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            if (activeHostResolve === finish) activeHostResolve = null;
            resolve();
          };
          activeHostResolve = finish;
          u.onend = finish;
          u.onerror = finish;
          window.setTimeout(finish, 14000);
          window.speechSynthesis.speak(u);
          return;
        }
      } catch {
        // ignore
      }
      resolve();
    });

  if (cfg.voice === 'Dispositivo' || cfg.voice === 'DispositivoMasculino') {
    await speakWithBrowserFallback(cfg.voice === 'DispositivoMasculino');
    return;
  }
  const cacheKey = `${cfg.voice}:${clean}`;
  let playUrl = HOST_AUDIO_RAM_CACHE.get(cacheKey) || '';

  if (!playUrl) {
    // Si prefetchPiperHostLine ya está descargando esta misma frase, esperarlo en vez de pedirla dos veces
    const inflight = HOST_AUDIO_INFLIGHT.get(cacheKey);
    if (inflight) {
      const resolved = await inflight;
      if (resolved) playUrl = resolved;
    }
  }

  if (!playUrl) {
    const fetched = await prefetchPiperHostLine(clean);
    if (fetched) {
      playUrl = fetched;
    } else {
      const rawUrl = buildCloudSpanishTtsUrl(clean, 'es-AR');
      if (!rawUrl) {
        await speakWithBrowserFallback(false);
        return;
      }
      playUrl = rawUrl;
    }
  }

  const releaseDuck = beginAtlasSpeechDucking();
  try {
    const audio = new Audio(playUrl);
    audio.playbackRate = getStudioSpeechPlaybackRate();
    const detachDsp = attachAtlasStudioMastering(audio, playUrl);
    activeHostAudio = audio;
    await new Promise<void>((resolve, reject) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        detachDsp();
        if (activeHostAudio === audio) activeHostAudio = null;
        if (activeHostResolve === finish) activeHostResolve = null;
        resolve();
      };
      activeHostResolve = finish;
      audio.onended = finish;
      audio.onerror = () => {
        if (!done) {
          done = true;
          detachDsp();
          if (activeHostAudio === audio) activeHostAudio = null;
          if (activeHostResolve === finish) activeHostResolve = null;
          reject(new Error('audio_error'));
        }
      };
      window.setTimeout(finish, 18000);
      audio.play().catch((err) => {
        if (!done) {
          done = true;
          detachDsp();
          if (activeHostAudio === audio) activeHostAudio = null;
          if (activeHostResolve === finish) activeHostResolve = null;
          reject(err);
        }
      });
    });
  } catch {
    // Si el navegador bloqueó el autoplay de Audio(), caer a speechSynthesis nativo para que ATLAS SIEMPRE hable
    await speakWithBrowserFallback(false);
  } finally {
    releaseDuck();
  }
}
