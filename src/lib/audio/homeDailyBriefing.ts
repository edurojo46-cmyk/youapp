/**
 * YOUAPP TV — Resumen de Inicio en Vivo con Voz Piper (Clima + Noticias de Hoy + Agenda)
 *
 * - 100 % US$ 0: Open-Meteo (clima en vivo) + Edge Function `lecturas-rss` (titulares del día) + Agenda local.
 * - Usa Piper TTS en navegador (`es_AR-daniela-high`) con respaldo inmediato a SpeechSynthesis mientras descarga.
 */
import { supabaseAnonKey, supabaseUrl } from '../supabase';
import {
  fetchArgentinaLiveData,
  getPreferredUserCity,
  listUpcomingAgendaItems
} from '../tv/signalStationExtrasStore';
import {
  ensurePiperVoiceReady,
  getPiperTtsStatus,
  normalizeSpanishForSpeech,
  synthesizePiperBlobUrl
} from './piperBrowserTts';

export interface HomeBriefingState {
  active: boolean;
  loading: boolean;
  label: string;
  usingPiper: boolean;
}

const RSS_NEWS_FEEDS = [
  'https://www.clarin.com/rss/lo-ultimo/',
  'https://www.lanacion.com.ar/arc/outboundfeeds/rss/?outputType=xml',
  'https://tn.com.ar/arc/outboundfeeds/rss/'
];

const SILENT_WAV_DATA_URL =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

let activeNonce = 0;
let sharedAudioEl: HTMLAudioElement | null = null;
let currentBlobUrl: string | null = null;
let currentTimer: number | null = null;
let isBriefingActive = false;

function getOrCreateAudioEl(): HTMLAudioElement {
  if (!sharedAudioEl) {
    sharedAudioEl = new Audio();
    sharedAudioEl.preload = 'auto';
    (sharedAudioEl as any).playsInline = true;
  }
  return sharedAudioEl;
}

function cleanHeadline(raw: string): string {
  return normalizeSpanishForSpeech(raw).slice(0, 145);
}

const NOISY_HEADLINE_RE = /\b(hor[oó]scopo|signo del zod[ií]aco|quiniela|loter[ií]a|gran hermano|wanda|icardi|china su[aá]rez|far[aá]ndula|receta de|truco casero)\b/i;

async function fetchTodayNewsHeadlines(): Promise<string[]> {
  const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
  if (!base) return [];
  for (const rssUrl of RSS_NEWS_FEEDS) {
    try {
      const res = await fetch(
        `${base}/functions/v1/lecturas-rss?url=${encodeURIComponent(rssUrl)}`,
        {
          headers: supabaseAnonKey ? { apikey: supabaseAnonKey } : undefined,
          signal: AbortSignal.timeout(3500)
        }
      );
      if (!res.ok) continue;
      const json = await res.json().catch(() => null);
      if (Array.isArray(json?.items) && json.items.length > 0) {
        const titles = json.items
          .map((it: any) => cleanHeadline(it?.title || ''))
          .filter((t: string) => t.length >= 22 && !NOISY_HEADLINE_RE.test(t))
          .slice(0, 3);
        if (titles.length > 0) return titles;
      }
    } catch {
      // probar siguiente medio
    }
  }
  return [];
}

function getGreetingEs(): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return '¡Hola! Buenos días.';
  if (h >= 12 && h < 20) return '¡Hola! Buenas tardes.';
  return '¡Hola! Buenas noches.';
}

async function pickBestSpanishVoiceAsync(): Promise<SpeechSynthesisVoice | null> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  let voices = window.speechSynthesis.getVoices() || [];
  if (voices.length === 0) {
    await new Promise<void>((resolve) => {
      const done = () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', done);
        resolve();
      };
      window.speechSynthesis.addEventListener?.('voiceschanged', done);
      window.setTimeout(done, 450);
    });
    voices = window.speechSynthesis.getVoices() || [];
  }
  const esVoices = voices.filter((v) => /^es\b/i.test(v.lang));
  if (esVoices.length === 0) return null;
  const natural = esVoices.find((v) =>
    /elena|tomas|natural|neural|google espa|paulina|monica|dalia|sabina|helena|laura/i.test(v.name)
  );
  if (natural) return natural;
  return esVoices.find((v) => /es-(AR|MX|419|US|UY|ES)/i.test(v.lang)) || esVoices[0];
}

export function stopHomeDailyBriefing(onState?: (s: HomeBriefingState) => void): void {
  activeNonce += 1;
  isBriefingActive = false;
  if (currentTimer) {
    window.clearTimeout(currentTimer);
    currentTimer = null;
  }
  if (sharedAudioEl) {
    try {
      sharedAudioEl.onended = null;
      sharedAudioEl.onerror = null;
      sharedAudioEl.pause();
      sharedAudioEl.removeAttribute('src');
    } catch {
      // ignore
    }
  }
  if (currentBlobUrl) {
    try {
      URL.revokeObjectURL(currentBlobUrl);
    } catch {
      // ignore
    }
    currentBlobUrl = null;
  }
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
  onState?.({ active: false, loading: false, label: '', usingPiper: false });
}

export async function toggleHomeDailyBriefing(onState: (s: HomeBriefingState) => void): Promise<void> {
  if (isBriefingActive) {
    stopHomeDailyBriefing(onState);
    return;
  }

  const myNonce = ++activeNonce;
  isBriefingActive = true;

  // Desbloquear <audio> sincrónicamente dentro del toque del usuario (clave en iPhone y Android)
  try {
    const el = getOrCreateAudioEl();
    el.src = SILENT_WAV_DATA_URL;
    void el.play().catch(() => {});
  } catch {
    // ignore
  }

  void ensurePiperVoiceReady();
  onState({ active: true, loading: true, label: 'Preparando clima, noticias y agenda…', usingPiper: true });

  const cityKey = getPreferredUserCity();
  const [liveWeather, headlines] = await Promise.all([
    fetchArgentinaLiveData(cityKey).catch(() => null),
    fetchTodayNewsHeadlines().catch(() => [] as string[])
  ]);

  if (!isBriefingActive || activeNonce !== myNonce) return;

  const agenda = listUpcomingAgendaItems();
  const todayIso = new Date().toISOString().slice(0, 10);

  const blocks: Array<{ label: string; text: string }> = [];

  // 1. Saludo + Clima
  if (liveWeather && liveWeather.tempC !== null) {
    blocks.push({
      label: `Clima · ${liveWeather.cityLabel} (${Math.round(liveWeather.tempC)}°C)`,
      text: `${getGreetingEs()} En ${liveWeather.cityLabel} hace ${Math.round(liveWeather.tempC)} grados, con cielo ${liveWeather.weatherLabel.toLowerCase()}.`
    });
  } else {
    blocks.push({
      label: 'Resumen del día',
      text: `${getGreetingEs()} Te traigo tu resumen actualizado de hoy en YOUAPP.`
    });
  }

  // 2. Noticias actualizadas de hoy
  if (headlines.length > 0) {
    const joined =
      headlines.length === 1
        ? headlines[0]
        : headlines.length === 2
          ? `${headlines[0]}. Además, ${headlines[1]}`
          : `${headlines[0]}. También, ${headlines[1]}. Y por último, ${headlines[2]}`;
    blocks.push({
      label: 'Noticias de hoy',
      text: `En las noticias actualizadas de hoy: ${joined}.`
    });
  } else {
    blocks.push({
      label: 'Noticias de hoy',
      text: 'Podés explorar todas las noticias de último momento escribiendo cualquier tema en el armador.'
    });
  }

  // 3. Agenda personal
  if (agenda.length > 0) {
    const todayItems = agenda.filter((a) => a.date === todayIso);
    if (todayItems.length > 0) {
      const desc = todayItems
        .slice(0, 3)
        .map((a) => `${a.time ? `a las ${a.time}, ` : ''}${a.title}`)
        .join('; y ');
      blocks.push({
        label: `Tu agenda de hoy (${todayItems.length})`,
        text: `En tu agenda de hoy tenés: ${desc}.`
      });
    } else {
      const next = agenda[0];
      blocks.push({
        label: 'Tu próxima agenda',
        text: `Para hoy no tenés compromisos cargados. Tu próximo evento en agenda es ${next.title}${next.date ? ` el ${next.date}` : ''}${next.time ? ` a las ${next.time}` : ''}.`
      });
    }
  } else {
    blocks.push({
      label: 'Tu agenda',
      text: 'Por ahora no tenés compromisos agendados para hoy. ¡Que tengas una excelente jornada!'
    });
  }

  const prefetchMap = new Map<number, Promise<string | null>>();

  const speakBlock = (idx: number) => {
    if (!isBriefingActive || activeNonce !== myNonce) return;
    if (idx >= blocks.length) {
      stopHomeDailyBriefing(onState);
      return;
    }

    const blk = blocks[idx];
    onState({ active: true, loading: false, label: blk.label, usingPiper: true });

    const next = () => {
      if (!isBriefingActive || activeNonce !== myNonce) return;
      currentTimer = window.setTimeout(() => speakBlock(idx + 1), 350);
    };

    const runBrowserFallback = () => {
      if (!isBriefingActive || activeNonce !== myNonce) return;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
        void pickBestSpanishVoiceAsync().then((v) => {
          if (!isBriefingActive || activeNonce !== myNonce) return;
          try {
            window.speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(normalizeSpanishForSpeech(blk.text));
            u.lang = v?.lang || 'es-AR';
            u.rate = 1.0;
            if (v) u.voice = v;
            u.onend = next;
            u.onerror = next;
            window.speechSynthesis.speak(u);
          } catch {
            currentTimer = window.setTimeout(next, 5000);
          }
        });
        return;
      }
      currentTimer = window.setTimeout(next, 5000);
    };

    const p = prefetchMap.get(idx) || synthesizePiperBlobUrl(blk.text);
    prefetchMap.delete(idx);
    if (blocks[idx + 1] && !prefetchMap.has(idx + 1)) {
      prefetchMap.set(idx + 1, synthesizePiperBlobUrl(blocks[idx + 1].text));
    }
    void p.then((audioUrl) => {
      if (!isBriefingActive || activeNonce !== myNonce) {
        if (audioUrl && audioUrl.startsWith('blob:')) URL.revokeObjectURL(audioUrl);
        return;
      }
      if (!audioUrl) {
        runBrowserFallback();
        return;
      }
      if (currentBlobUrl && currentBlobUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(currentBlobUrl);
        } catch {
          // ignore
        }
      }
      currentBlobUrl = audioUrl.startsWith('blob:') ? audioUrl : null;
      const el = getOrCreateAudioEl();
      el.onended = next;
      el.onerror = runBrowserFallback;
      el.src = audioUrl;
      void el.play().catch(runBrowserFallback);
    });
  };

  speakBlock(0);
}
