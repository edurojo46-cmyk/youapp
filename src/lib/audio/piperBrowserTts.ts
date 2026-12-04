/**
 * YOUAPP TV — Piper TTS en vivo en el navegador (WebAssembly / ONNX, US$ 0)
 *
 * - Carga `@mintplex-labs/piper-tts-web` dinámicamente desde esm.sh (0 bytes en el bundle Vite, 0 instalaciones locales).
 * - Voz por defecto: `es_AR-daniela-high` (español rioplatense de alta calidad), con respaldo `es_ES-davefx-medium`.
 * - El modelo ONNX se guarda en caché del navegador (OPFS/CacheStorage) después de la primera descarga.
 * - Mientras descarga la primera vez (o si el navegador bloquea WASM), el llamador hace fallback inmediato a SpeechSynthesis.
 */

import { supabaseUrl } from '../supabase';

export type PiperTtsStatus = 'idle' | 'downloading' | 'ready' | 'failed';

const PIPER_ESM_URL = 'https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.4/+esm';
const PREFERRED_VOICES = ['es_AR-daniela-high', 'es_ES-davefx-medium', 'es_MX-ald-medium'];

/** Limpia y normaliza texto en español para pronunciación natural en Piper y TTS */
export function normalizeSpanishForSpeech(raw: string): string {
  return String(raw || '')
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
    .replace(/&amp;/gi, ' y ')
    .replace(/&#\d+;/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\bCABA\b/g, 'Ciudad de Buenos Aires')
    .replace(/\bEE\.?\s?UU\.?\b/gi, 'Estados Unidos')
    .replace(/\bBCRA\b/g, 'Banco Central')
    .replace(/\bARCA\b/g, 'Arca')
    .replace(/\bANSES\b/g, 'Anses')
    .replace(/\bAFA\b/g, 'Afa')
    .replace(/\bYPF\b/g, 'Y P F')
    .replace(/°\s?C\b/gi, ' grados')
    .replace(/°/g, ' grados')
    .replace(/%/g, ' por ciento')
    .replace(/[«»""''•·|—–_#*~^<>[\]{}]/g, ' ')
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
export function buildCloudSpanishTtsUrl(text: string, lang = 'es-AR'): string | null {
  const clean = normalizeSpanishForSpeech(text).slice(0, 480);
  const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
  if (!clean || !base) return null;
  return `${base}/functions/v1/lecturas-rss?mode=tts&lang=${encodeURIComponent(lang)}&text=${encodeURIComponent(clean)}`;
}

/**
 * Sintetiza una frase en español con Piper TTS (si está listo) o con audio MP3 español en la nube (instantáneo en móvil).
 */
export async function synthesizePiperBlobUrl(text: string): Promise<string | null> {
  const clean = normalizeSpanishForSpeech(text);
  if (!clean) return null;

  if (currentStatus === 'ready') {
    const mod = await loadPiperModule();
    if (mod) {
      try {
        const wavBlob = await mod.predict({
          text: clean,
          voiceId: activeVoiceId
        });
        if (wavBlob && wavBlob.size >= 200) {
          return URL.createObjectURL(wavBlob);
        }
      } catch {
        // continuar al MP3 cloud
      }
    }
  } else if (currentStatus === 'idle') {
    void ensurePiperVoiceReady();
  }

  return buildCloudSpanishTtsUrl(clean, 'es-AR');
}
