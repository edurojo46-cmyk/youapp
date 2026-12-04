/**
 * YOUAPP TV — Resumen de Inicio en Vivo con Voz Piper (Clima + Noticias de Hoy + Agenda)
 *
 * - 100 % US$ 0: Open-Meteo (clima en vivo) + Edge Function `lecturas-rss` (titulares del día) + Agenda local.
 * - Usa Piper TTS en navegador (`es_AR-daniela-high`) con respaldo inmediato a SpeechSynthesis mientras descarga.
 */
import { supabaseAnonKey, supabaseUrl } from '../supabase';
import {
  fetchArgentinaLiveData,
  listUpcomingAgendaItems
} from '../tv/signalStationExtrasStore';
import { loadPiperProfileConfig } from './piperProfileConfig';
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
  offerSurprise?: boolean;
}

export interface SurpriseSignalIdea {
  topic: string;
  style: 'noticias' | 'documental' | 'pelicula' | 'musica' | 'general';
  label: string;
  categoryHint?: string;
}

let lastSurpriseTopic = '';

export function pickSurpriseSignalIdea(): SurpriseSignalIdea {
  const cfg = loadPiperProfileConfig();
  if (cfg.specialTopic && cfg.specialTopic !== lastSurpriseTopic && Math.random() < 0.45) {
    lastSurpriseTopic = cfg.specialTopic;
    return {
      topic: cfg.specialTopic,
      style: 'general',
      label: cfg.specialTopic
    };
  }
  const h = new Date().getHours();
  const morningPool: SurpriseSignalIdea[] = [
    { topic: 'rock nacional argentino recitales', style: 'musica', label: 'Rock Nacional en Vivo', categoryHint: 'musica' },
    { topic: 'noticias argentina hoy', style: 'noticias', label: 'Actualidad Argentina Hoy', categoryHint: 'noticias' },
    { topic: 'documentales historia argentina', style: 'documental', label: 'Historia Argentina', categoryHint: 'documentales' }
  ];
  const afternoonPool: SurpriseSignalIdea[] = [
    { topic: 'documentales ciencia y universo', style: 'documental', label: 'Ciencia y Universo', categoryHint: 'documentales' },
    { topic: 'documentales historia mundial', style: 'documental', label: 'Documentales Épicos', categoryHint: 'documentales' },
    { topic: 'peliculas completas en español', style: 'pelicula', label: 'Cine Verificado', categoryHint: 'pelicula-verificada' }
  ];
  const nightPool: SurpriseSignalIdea[] = [
    { topic: 'peliculas completas en español', style: 'pelicula', label: 'Cine Completo Verificado', categoryHint: 'pelicula-verificada' },
    { topic: 'peliculas suspenso thriller español', style: 'pelicula', label: 'Cine de Suspenso', categoryHint: 'pelicula-verificada' },
    { topic: 'documentales misterio e historia', style: 'documental', label: 'Documentales de Misterio', categoryHint: 'documentales' }
  ];
  const pool = h >= 6 && h < 13 ? morningPool : h >= 13 && h < 20 ? afternoonPool : nightPool;
  const freshPool = pool.filter((p) => p.topic !== lastSurpriseTopic);
  const picked = (freshPool.length > 0 ? freshPool : pool)[
    Math.floor(Math.random() * (freshPool.length > 0 ? freshPool.length : pool.length))
  ];
  lastSurpriseTopic = picked.topic;
  return picked;
}

const RSS_NEWS_FEEDS = [
  'https://www.clarin.com/rss/politica/',
  'https://www.clarin.com/rss/economia/',
  'https://www.clarin.com/rss/sociedad/',
  'https://www.lanacion.com.ar/arc/outboundfeeds/rss/category/politica/?outputType=xml',
  'https://www.lanacion.com.ar/arc/outboundfeeds/rss/category/economia/?outputType=xml'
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
const FOREIGN_HEADLINE_RE = /\b(trump|biden|ee\.?\s?uu\.?|estados unidos|washington|nueva york|ucrania|zelenski|rusia|putin|gaza|israel|netanyahu|ir[aá]n|china|xi jinping|espa[ñn]a|madrid|barcelona|francia|par[ií]s|londres|reino unido|alemania|italia|roma|brasil|lula|bolsonaro|m[eé]xico|sheinbaum|colombia|petro|chile|boric|per[úu]|venezuela|maduro|cuba|ecuador|bolivia|paraguay|uruguay|vaticano|otan|onu|europa|medio oriente|corea|jap[oó]n|siria|l[ií]bano)\b/i;
const FOREIGN_URL_RE = /\/(mundo|el-mundo|internacional|internacionales|estados-unidos|espana|europa|latinoamerica)\//i;
const ARGENTINA_MARKER_RE = /\b(argentin[ao]s?|milei|buenos aires|caba|porte[ñn][ao]|conurbano|bcra|banco central|d[oó]lar|peso|congreso|senado|diputados|kicillof|macri|kirchner|villarruel|caputo|bullrich|boca|river|racing|independiente|selecci[oó]n|afa|rosario|c[oó]rdoba|mendoza|tucum[aá]n|mar del plata|patagonia|anses|arca|afip|ypf|indec|inflaci[oó]n|paritarias|jubilados|subte|colectivos|trenes)\b/i;

async function fetchTodayNewsHeadlines(limit: number, specialTopic = ''): Promise<string[]> {
  if (limit <= 0) return [];
  const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
  if (!base) return [];
  const allTitles: string[] = [];
  const seen = new Set<string>();

  for (const rssUrl of RSS_NEWS_FEEDS) {
    try {
      const res = await fetch(
        `${base}/functions/v1/lecturas-rss?url=${encodeURIComponent(rssUrl)}&limit=16`,
        {
          headers: supabaseAnonKey ? { apikey: supabaseAnonKey } : undefined,
          signal: AbortSignal.timeout(3500)
        }
      );
      if (!res.ok) continue;
      const json = await res.json().catch(() => null);
      if (Array.isArray(json?.items)) {
        for (const it of json.items) {
          const link = String(it?.link || '');
          if (FOREIGN_URL_RE.test(link)) continue;
          const t = cleanHeadline(it?.title || '');
          if (FOREIGN_HEADLINE_RE.test(t) && !ARGENTINA_MARKER_RE.test(t)) continue;
          const key = t.toLowerCase().slice(0, 40);
          if (t.length >= 22 && !NOISY_HEADLINE_RE.test(t) && !seen.has(key)) {
            seen.add(key);
            allTitles.push(t);
          }
        }
      }
      if (allTitles.length >= limit + 6) break;
    } catch {
      // probar siguiente medio
    }
  }

  const topicClean = specialTopic.trim().toLowerCase();
  if (topicClean) {
    const topicWords = topicClean.split(/\s+/).filter((w) => w.length >= 3);
    const matching = allTitles.filter((t) => topicWords.some((w) => t.toLowerCase().includes(w)));
    const rest = allTitles.filter((t) => !matching.includes(t));
    return [...matching, ...rest].slice(0, limit);
  }
  return allTitles.slice(0, limit);
}

function getGreetingEs(userName = ''): string {
  const h = new Date().getHours();
  const who = userName.trim() ? ` ${userName.trim()}` : '';
  if (h >= 5 && h < 12) return `¡Hola${who}! Buenos días.`;
  if (h >= 12 && h < 20) return `¡Hola${who}! Buenas tardes.`;
  return `¡Hola${who}! Buenas noches.`;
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
  const activeVoice = loadPiperProfileConfig().voice;
  const wantMale =
    activeVoice === 'DispositivoMasculino' ||
    activeVoice === 'Elite' ||
    activeVoice === 'Leon' ||
    activeVoice === 'Valerio' ||
    activeVoice === 'Javier' ||
    activeVoice === 'Sirio' ||
    activeVoice === 'Nestor' ||
    activeVoice === 'TomasNeural';
  if (wantMale) {
    const male = esVoices.find((v) => /tomas|pablo|raul|diego|jorge|alvaro|male/i.test(v.name));
    if (male) return male;
  }
  const natural = esVoices.find((v) =>
    /elena|natural|neural|google espa|paulina|monica|dalia|sabina|helena|laura/i.test(v.name)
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

export async function toggleHomeDailyBriefing(
  onState: (s: HomeBriefingState) => void,
  onAutoLaunchSurprise?: () => void
): Promise<void> {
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

  const cfg = loadPiperProfileConfig();
  const [liveWeather, headlines] = await Promise.all([
    cfg.includeWeather || cfg.includeDollar
      ? fetchArgentinaLiveData(cfg.city).catch(() => null)
      : Promise.resolve(null),
    fetchTodayNewsHeadlines(cfg.newsCount, cfg.specialTopic).catch(() => [] as string[])
  ]);

  if (!isBriefingActive || activeNonce !== myNonce) return;

  const todayIso = new Date().toISOString().slice(0, 10);
  const combinedAgenda = [
    ...cfg.agenda.filter((a) => !a.date || a.date >= todayIso),
    ...listUpcomingAgendaItems()
  ].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  const blocks: Array<{ label: string; text: string }> = [];

  // 1. Saludo + Hora exacta (estilo asistente cinematográfico) + Clima + Dólar opcional
  const now = new Date();
  const hh = now.getHours();
  const mm = now.getMinutes();
  const exactTimeLine =
    hh === 1
      ? mm === 0
        ? 'Es la una en punto.'
        : `Es la una y ${mm}.`
      : hh === 0
        ? mm === 0
          ? 'Es medianoche en punto.'
          : `Son las doce y ${mm} de la noche.`
        : mm === 0
          ? `Son las ${hh} en punto.`
          : `Son las ${hh} y ${mm}.`;
  const baseGreeting = getGreetingEs(cfg.userName);
  const partsIntro: string[] = [
    cfg.voice === 'Elite'
      ? `${baseGreeting} ${exactTimeLine} Los sistemas de YouApp TV están en línea.`
      : `${baseGreeting} ${exactTimeLine}`
  ];
  if (cfg.includeWeather && liveWeather && liveWeather.tempC !== null) {
    partsIntro.push(
      `En ${liveWeather.cityLabel} hace ${Math.round(liveWeather.tempC)} grados, con cielo ${liveWeather.weatherLabel.toLowerCase()}.`
    );
  }
  if (cfg.includeDollar && liveWeather?.dollars?.length) {
    const oficial = liveWeather.dollars.find((d) => /oficial/i.test(d.casa));
    const blue = liveWeather.dollars.find((d) => /blue/i.test(d.casa));
    const dParts: string[] = [];
    if (oficial?.venta) dParts.push(`el dólar oficial está a ${Math.round(oficial.venta)} pesos`);
    if (blue?.venta) dParts.push(`el blue a ${Math.round(blue.venta)} pesos`);
    if (dParts.length > 0) partsIntro.push(`En cotizaciones, ${dParts.join(' y ')}.`);
  }
  blocks.push({
    label:
      cfg.includeWeather && liveWeather && liveWeather.tempC !== null
        ? `Clima · ${liveWeather.cityLabel} (${Math.round(liveWeather.tempC)}°C)`
        : 'Resumen del día',
    text: partsIntro.join(' ')
  });

  // 2. Noticias actualizadas de hoy (según newsCount y tema especial)
  if (cfg.newsCount > 0 && headlines.length > 0) {
    for (let i = 0; i < headlines.length; i += 2) {
      const pair = headlines.slice(i, i + 2);
      const prefix =
        i === 0
          ? cfg.specialTopic
            ? `En las noticias de hoy sobre ${cfg.specialTopic} y actualidad: `
            : 'En las noticias actualizadas de hoy: '
          : 'Más noticias de hoy: ';
      blocks.push({
        label: `Noticias de hoy (${Math.min(i + pair.length, headlines.length)}/${headlines.length})`,
        text: `${prefix}${pair.join('. Además, ')}.`
      });
    }
  }

  // 3. Agenda personal + Alarmas activas
  if (combinedAgenda.length > 0) {
    const todayItems = combinedAgenda.filter((a) => a.date === todayIso);
    if (todayItems.length > 0) {
      const desc = todayItems
        .slice(0, 4)
        .map((a) => `${a.time ? `a las ${a.time}, ` : ''}${a.title}`)
        .join('; y ');
      blocks.push({
        label: `Tu agenda de hoy (${todayItems.length})`,
        text: `En tu agenda de hoy tenés: ${desc}.`
      });
    } else {
      const next = combinedAgenda[0];
      blocks.push({
        label: 'Tu próxima agenda',
        text: `Para hoy no tenés compromisos cargados. Tu próximo evento en agenda es ${next.title}${next.date ? ` el ${next.date}` : ''}${next.time ? ` a las ${next.time}` : ''}.`
      });
    }
  } else {
    blocks.push({
      label: 'Tu agenda',
      text: 'Por ahora no tenés compromisos agendados para hoy.'
    });
  }

  const activeAlarms = cfg.alarms.filter((a) => a.enabled);
  if (activeAlarms.length > 0) {
    const alDesc = activeAlarms
      .slice(0, 3)
      .map((a) => `a las ${a.time}, ${a.label}`)
      .join('; y ');
    blocks.push({
      label: `Alarmas activas (${activeAlarms.length})`,
      text: `Tenés ${activeAlarms.length === 1 ? 'una alarma activa' : `${activeAlarms.length} alarmas activas`}: ${alDesc}.`
    });
  }

  // 4. Recordatorio o mensaje especial fijo
  if (cfg.customNote) {
    blocks.push({
      label: 'Tu recordatorio',
      text: `Y recordá tu nota personal: ${cfg.customNote}.`
    });
  }

  // 5. Anuncio automático de señal sorpresa (Música + Documentales + Películas)
  if (cfg.hostEnabled) {
    blocks.push({
      label: 'Armando señal sorpresa automática…',
      text: onAutoLaunchSurprise
        ? 'Ahora te armo automáticamente tu señal sorpresa con los mejores videos de música, documentales y cine. En segundos estamos al aire.'
        : '¿Querés que te sorprenda y te arme una señal de música, documentales y cine? Tocá Sorprendeme y arrancamos.'
    });
  }

  const prefetchMap = new Map<number, Promise<string | null>>();

  const prefetchAudioBlob = async (text: string): Promise<string | null> => {
    const rawUrl = await synthesizePiperBlobUrl(text);
    if (!rawUrl) return null;
    if (rawUrl.startsWith('blob:')) return rawUrl;
    try {
      const r = await fetch(rawUrl);
      if (!r.ok) return rawUrl;
      const b = await r.blob();
      return URL.createObjectURL(b);
    } catch {
      return rawUrl;
    }
  };

  const speakBlock = (idx: number) => {
    if (!isBriefingActive || activeNonce !== myNonce) return;
    if (idx >= blocks.length) {
      const shouldAutoLaunch = Boolean(cfg.hostEnabled && onAutoLaunchSurprise);
      const keepSurprise = cfg.hostEnabled && !shouldAutoLaunch;
      stopHomeDailyBriefing();
      onState({ active: false, loading: false, label: '', usingPiper: false, offerSurprise: keepSurprise });
      if (shouldAutoLaunch && onAutoLaunchSurprise) {
        onAutoLaunchSurprise();
      }
      return;
    }

    const blk = blocks[idx];
    onState({
      active: true,
      loading: false,
      label: blk.label,
      usingPiper: true,
      offerSurprise: cfg.hostEnabled && idx >= blocks.length - 2
    });

    const next = () => {
      if (!isBriefingActive || activeNonce !== myNonce) return;
      currentTimer = window.setTimeout(() => speakBlock(idx + 1), 100);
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

    const p = prefetchMap.get(idx) || prefetchAudioBlob(blk.text);
    prefetchMap.delete(idx);
    if (blocks[idx + 1] && !prefetchMap.has(idx + 1)) {
      prefetchMap.set(idx + 1, prefetchAudioBlob(blocks[idx + 1].text));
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
      el.playbackRate = 1.02;
      void el.play().catch(runBrowserFallback);
    });
  };

  speakBlock(0);
}
