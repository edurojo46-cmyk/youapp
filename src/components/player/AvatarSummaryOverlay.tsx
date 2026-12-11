import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, SkipForward, Volume2, VolumeX, X } from 'lucide-react';
import { supabase, supabaseAnonKey, supabaseUrl } from '../../lib/supabase';
import { getMomentsForVideo } from '../../lib/moments/momentEngine';
import { usePlayerStore } from '../../store/usePlayerStore';
import {
  ensurePiperVoiceReady,
  getPiperTtsStatus,
  normalizeSpanishForSpeech,
  subscribePiperTtsStatus,
  synthesizePiperBlobUrl,
  type PiperTtsStatus
} from '../../lib/audio/piperBrowserTts';
import {
  attachAtlasStudioMastering,
  getStudioSpeechPlaybackRate
} from '../../lib/audio/atlasVoiceStudioDsp';

const AVATAR_EVENT = 'youapp:avatar-summary-toggle';
const AVATAR_STATE_EVENT = 'youapp:avatar-summary-state';

export interface AvatarSummaryPayload {
  videoId?: string;
  title?: string;
  channelName?: string;
  durationSec?: number;
}

interface SummaryBeat {
  label: string;
  text: string;
  seekSec: number;
}

let avatarIsActive = false;
const SMART_SUMMARY_RAM_CACHE = new Map<string, SummaryBeat[]>();

async function fetchPermanentAtlasSummary(vid: string, timeoutMs = 2500): Promise<SummaryBeat[] | null> {
  if (!vid || !/^[A-Za-z0-9_-]{11}$/.test(vid)) return null;
  try {
    const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
    const r = await fetch(
      `${base}/rest/v1/atlas_video_summaries?select=beats&video_id=eq.${encodeURIComponent(vid)}&limit=1`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          Accept: 'application/json'
        },
        signal: AbortSignal.timeout(timeoutMs)
      }
    );
    if (!r.ok) return null;
    const rows = await r.json().catch(() => []);
    const beats = Array.isArray(rows) && Array.isArray(rows[0]?.beats) ? rows[0].beats : null;
    if (beats && beats.length >= 1 && beats.every((b: any) => typeof b?.text === 'string' && b.text.length >= 15)) {
      return beats as SummaryBeat[];
    }
    return null;
  } catch {
    return null;
  }
}

function parseArtistAndWork(rawTitle: string, rawChannel: string): { artist: string; work: string } {
  const cleaned = String(rawTitle || '')
    .replace(/\([^)]*(official|oficial|remaster|audio|video|hd|4k|lyric|live|vivo|pel[ií]cula completa|full movie|subtitulada|espa[ñn]ol|latino)[^)]*\)/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\b(pel[ií]cula completa|full movie|subtitulada al espa[ñn]ol|en espa[ñn]ol latino|audio latino|official music video|official lyric video|official audio|official video)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Quitar prefijos de ciclo tipo "Jazz Està Morto: Arthur Verocai - Sylvia"
  const afterColon = cleaned.includes(':') ? cleaned.split(':').slice(1).join(':').trim() : cleaned;
  const candidate = afterColon.length >= 4 ? afterColon : cleaned;

  const dashParts = candidate.split(/\s+[-–—]\s+/);
  if (dashParts.length >= 2) {
    const left = dashParts[0].trim();
    const right = dashParts.slice(1).join(' - ').trim();
    if (left.length >= 2 && left.length <= 50 && right.length >= 2) {
      return { artist: left, work: right };
    }
  }

  const cleanChannel = String(rawChannel || '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .trim();
  const isGenericUploader = /^(artdontsleep|music|mouse|cine|peliculas|películas|clasicos|clásicos|movies|archive|youtube|channel|tv|radio)/i.test(cleanChannel);
  return {
    artist: isGenericUploader ? '' : cleanChannel,
    work: candidate || cleaned
  };
}

async function fetchWikipediaEsExtract(query: string, timeoutMs = 2600): Promise<{ title: string; extract: string } | null> {
  const q = query.trim();
  if (q.length < 3) return null;
  try {
    const searchUrl = `https://es.wikipedia.org/w/api.php?origin=*&action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=3&utf8=1&format=json`;
    const sr = await fetch(searchUrl, { signal: AbortSignal.timeout(timeoutMs) });
    if (!sr.ok) return null;
    const sData = await sr.json().catch(() => null);
    const hits: Array<{ title?: string; snippet?: string }> = sData?.query?.search || [];
    const pick = hits.find(
      (h) => h?.title && !/desambiguaci[oó]n|anexo:|categor[ií]a:/i.test(h.title)
    );
    if (!pick?.title) return null;

    const sumUrl = `https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(pick.title)}`;
    const sumRes = await fetch(sumUrl, { signal: AbortSignal.timeout(timeoutMs) });
    if (!sumRes.ok) return null;
    const sum = await sumRes.json().catch(() => null);
    if (!sum || sum.type === 'disambiguation') return null;
    const extract = String(sum.extract || '').replace(/\s+/g, ' ').trim();
    if (extract.length < 95) return null;
    return { title: String(sum.title || pick.title), extract };
  } catch {
    return null;
  }
}

function takeCleanSentences(text: string, maxChars: number): string {
  const sentences = text
    .replace(/\([^)]{1,80}\)/g, '')
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25);
  let out = '';
  for (const s of sentences) {
    if ((out + ' ' + s).trim().length > maxChars) break;
    out = (out ? out + ' ' : '') + s;
  }
  return out || text.slice(0, maxChars).trim();
}

async function fetchAtlasEncyclopedicBeats(
  vid: string,
  rawTitle: string,
  rawChannel: string,
  dur: number,
  timeoutMs = 3800
): Promise<SummaryBeat[] | null> {
  if (!vid || !/^[A-Za-z0-9_-]{11}$/.test(vid)) return null;
  try {
    const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
    const { artist, work } = parseArtistAndWork(rawTitle, rawChannel);

    // Detectar si es podcast/entrevista (esos NO están en Wikipedia → dejarlos para video-smart-summary)
    if (/\b(podcast|entrevista|charla|episodio|ep\.\s*\d|conferencia|programa completo)\b/i.test(rawTitle)) {
      return null;
    }

    const idxPromise = fetch(
      `${base}/rest/v1/youapp_index?select=title,creator_name,tags,duration_seconds,published_at&provider=eq.youtube&provider_content_id=eq.${encodeURIComponent(vid)}&limit=1`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          Accept: 'application/json'
        },
        signal: AbortSignal.timeout(Math.min(timeoutMs, 2600))
      }
    )
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => []);

    // Nunca consultar Wikipedia "canción" para señales de TV en vivo / noticias 24/7
    const isLiveBroadcast =
      dur > 43200 ||
      /\b(24\/7|en\s+vivo|todo\s+noticias|c5n|ln\+|cr[oó]nica\s+tv|a24|canal\s+26|telefe\s+noticias|urbana\s+play|gelatina|luzu\s+tv|olga\s+en\s+vivo)\b/i.test(
        rawTitle
      );
    if (isLiveBroadcast) {
      return null;
    }

    const isLikelyMovie = dur >= 2700 || /\b(pel[ií]cula|film|movie|cinema)\b/i.test(rawTitle);
    const wikiWorkQuery = isLikelyMovie
      ? `${work} película`
      : artist
        ? `${work} ${artist} canción`
        : `${work} canción`;

    const [rows, wikiWork, wikiArtist] = await Promise.all([
      idxPromise,
      fetchWikipediaEsExtract(wikiWorkQuery, 2600),
      !isLikelyMovie && artist && artist.length >= 3
        ? fetchWikipediaEsExtract(`${artist} músico`, 2600)
        : Promise.resolve(null)
    ]);

    const row = Array.isArray(rows) && rows[0] ? rows[0] : null;
    const tags: string[] = Array.isArray(row?.tags) ? row.tags.map(String) : [];
    if (tags.includes('podcast-oro') || tags.includes('repetidora-podcast')) {
      return null;
    }

    // Verificar que el resultado de Wikipedia realmente corresponda a la obra o al artista
    const norm = (s: string) =>
      s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const workTokens = norm(work).split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
    const artistTokens = norm(artist).split(/[^a-z0-9]+/).filter((w) => w.length >= 4);

    const workMatches =
      wikiWork &&
      (workTokens.some((t) => norm(wikiWork.title + ' ' + wikiWork.extract).includes(t)) &&
        (artistTokens.length === 0 || artistTokens.some((t) => norm(wikiWork.title + ' ' + wikiWork.extract).includes(t))));

    const artistMatches =
      wikiArtist &&
      artistTokens.length > 0 &&
      artistTokens.some((t) => norm(wikiArtist.title).includes(t));

    if (!workMatches && !artistMatches) {
      return null; // No inventar ni dar ficha pobre → dejar pasar a `video-smart-summary` (Gemini)
    }

    const vaultLabel = tags.includes('cine-diamante')
      ? 'Cine Diamante'
      : tags.includes('cine-oro')
        ? 'Cine Oro'
        : tags.includes('indice:diamante')
          ? 'Diamante'
          : tags.includes('musica-platino')
            ? 'Platino'
            : tags.includes('musica-oro')
              ? 'Música Oro'
              : tags.includes('joya-oculta')
                ? 'Joyas Ocultas'
                : 'YOUAPP';

    let narrative = '';
    if (isLikelyMovie && workMatches && wikiWork) {
      const synopsis = takeCleanSentences(wikiWork.extract, 460);
      narrative = `Estás viendo ${wikiWork.title}${vaultLabel !== 'YOUAPP' ? `, parte de ${vaultLabel}` : ''}. ${synopsis} Tocá Ver completo para seguir disfrutándola en YOUAPP.`;
    } else if (workMatches && wikiWork) {
      const story = takeCleanSentences(wikiWork.extract, 440);
      narrative = `Estás escuchando ${work}${artist ? ` de ${artist}` : ''}${vaultLabel !== 'YOUAPP' ? `, joya de la bóveda ${vaultLabel}` : ''}. ${story}`;
    } else if (artistMatches && wikiArtist) {
      const bio = takeCleanSentences(wikiArtist.extract, 430);
      narrative = `Estás escuchando ${work}, interpretada por ${wikiArtist.title}${vaultLabel !== 'YOUAPP' ? ` en la bóveda ${vaultLabel}` : ''}. ${bio}`;
    }

    narrative = narrative.replace(/\s+/g, ' ').trim().slice(0, 620);
    if (narrative.length < 110) return null;

    return [{ label: `ATLAS · ${vaultLabel}`, text: narrative, seekSec: 0 }];
  } catch {
    return null;
  }
}

export function isAvatarSummaryActive(): boolean {
  return avatarIsActive;
}

export function subscribeAvatarSummary(cb: (active: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb(avatarIsActive);
  window.addEventListener(AVATAR_STATE_EVENT, handler);
  return () => window.removeEventListener(AVATAR_STATE_EVENT, handler);
}

function wrapBeatsWithHostWarmth(
  rawBeats: SummaryBeat[],
  vid: string,
  durSec: number
): SummaryBeat[] {
  if (!Array.isArray(rawBeats) || rawBeats.length === 0) return rawBeats;
  const cloned = rawBeats.map((b) => ({ ...b }));
  const hour = new Date().getHours();
  const greeting =
    hour >= 5 && hour < 12
      ? 'Hola, buen día.'
      : hour >= 12 && hour < 20
        ? 'Hola, buenas tardes.'
        : 'Hola, buenas noches.';

  const firstText = String(cloned[0]?.text || '').trim();
  if (firstText && !/^(hola\b|buen\s+d[ií]a|buenas\s+tardes|buenas\s+noches|bienvenid)/i.test(firstText)) {
    cloned[0].text = `${greeting} ${firstText}`;
  }

  const lastIdx = cloned.length - 1;
  const lastText = String(cloned[lastIdx]?.text || '').trim();
  const labelHint = `${cloned[0]?.label || ''} ${cloned[lastIdx]?.label || ''}`;
  const isCine = durSec >= 1800 || /\b(cine|pel[ií]cula)\b/i.test(labelHint);
  const closings = isCine
    ? [
        'Ponete cómodo y disfrutá de esta película en tu señal.',
        'Disfrutá de esta joya del cine.',
        'Subí el volumen y disfrutá de esta gran obra.'
      ]
    : [
        'Disfrutá de esta joya.',
        'Subí el volumen y disfrutá de este clásico.',
        'Que disfrutes de esta joya en tu señal.',
        'Dejate llevar y disfrutá de esta obra.'
      ];
  let hash = 0;
  for (let i = 0; i < vid.length; i++) hash = (hash * 31 + vid.charCodeAt(i)) | 0;
  const closing = closings[Math.abs(hash) % closings.length];

  if (lastText && !/(disfrut[aá]|que la disfrutes|que lo disfrutes)[.!]?$/i.test(lastText)) {
    const sep = /[.!?]$/.test(lastText) ? ' ' : '. ';
    cloned[lastIdx].text = `${lastText}${sep}${closing}`;
  }

  return cloned;
}

export function toggleAvatarSummary(payload?: AvatarSummaryPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(AVATAR_EVENT, { detail: payload || {} }));
}

function setAvatarActiveFlag(next: boolean) {
  avatarIsActive = next;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AVATAR_STATE_EVENT));
  }
}

function cleanDescriptionForSpeech(raw?: string | null): string[] {
  if (!raw) return [];
  const cleaned = String(raw)
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/#\S+/g, ' ')
    .replace(/@\S+/g, ' ')
    .replace(/[•►▶🔥👇👉✅⭐🎬📺🎵🔔]+/g, ' ')
    .replace(/\b(suscrib[ií]te|dale like|seguinos en|redes sociales|instagram|tiktok|twitter|facebook|patre[oó]n|mercadopago|cafecito|contacto comercial)[^.\n]*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];
  return cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25 && s.length <= 210)
    .slice(0, 4);
}

function formatDurationSpoken(sec: number): string {
  if (!sec || sec < 60) return 'menos de un minuto';
  const mins = Math.round(sec / 60);
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h} hora${h > 1 ? 's' : ''} y ${m} minutos` : `${h} hora${h > 1 ? 's' : ''}`;
  }
  return `${mins} minutos`;
}

function pickBestSpanishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const esVoices = voices.filter((v) => /^es\b/i.test(v.lang));
  if (esVoices.length === 0) return null;
  // Priorizar voces naturales/neuronales en español (AR / MX / US / ES)
  const natural = esVoices.find((v) => /natural|neural|google|elena|tomas|paulina|monica|dalia/i.test(v.name));
  if (natural) return natural;
  const arOrLatam = esVoices.find((v) => /es-(AR|MX|419|US|UY|CO)/i.test(v.lang));
  return arOrLatam || esVoices[0];
}

export const AvatarSummaryOverlay: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState('');
  const [beats, setBeats] = useState<SummaryBeat[]>([]);
  const [beatIdx, setBeatIdx] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [piperStatus, setPiperStatus] = useState<PiperTtsStatus>(() => getPiperTtsStatus());

  const beatsRef = useRef<SummaryBeat[]>([]);
  const voiceMutedRef = useRef(false);
  const openRef = useRef(false);
  const fallbackTimerRef = useRef<number | null>(null);
  const wasVideoMutedRef = useRef(false);
  const piperAudioRef = useRef<HTMLAudioElement | null>(null);
  const sharedSummaryAudioRef = useRef<HTMLAudioElement | null>(null);
  const summaryDspAttachedRef = useRef(false);
  const piperAudioUrlRef = useRef<string | null>(null);
  const playNonceRef = useRef(0);
  const piperPrefetchRef = useRef<Map<number, Promise<string | null>>>(new Map());

  const SILENT_UNLOCK_WAV =
    'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

  const getOrUnlockSummaryAudio = (): HTMLAudioElement => {
    if (!sharedSummaryAudioRef.current) {
      const el = new Audio();
      el.preload = 'auto';
      (el as any).playsInline = true;
      sharedSummaryAudioRef.current = el;
    }
    return sharedSummaryAudioRef.current;
  };

  const unlockSummaryAudioInGesture = () => {
    try {
      const el = getOrUnlockSummaryAudio();
      el.src = SILENT_UNLOCK_WAV;
      el.volume = 0.01;
      const p = el.play();
      if (p && typeof p.then === 'function') {
        void p
          .then(() => {
            el.pause();
            el.volume = 1;
          })
          .catch(() => {
            el.volume = 1;
          });
      }
    } catch {
      // ignore
    }
  };

  const currentPlayingBlock = usePlayerStore((s) => s.currentBlock);

  useEffect(() => {
    return subscribePiperTtsStatus(setPiperStatus);
  }, []);

  // Pre-calentamiento silencioso en segundo plano (0 IA · US$ 0):
  // Apenas empieza a reproducirse un video, precargamos su ficha curada de `youapp_index` en RAM
  // para que al tocar «Resumen» arranque sin espera de base de datos.
  useEffect(() => {
    const blkAny = currentPlayingBlock as any;
    const vid = String(
      currentPlayingBlock?.providerContentId ||
        blkAny?.contentItem?.providerId ||
        blkAny?.contentItem?.id ||
        ''
    );
    if (!vid || !/^[A-Za-z0-9_-]{11}$/.test(vid) || SMART_SUMMARY_RAM_CACHE.has(vid)) return;
    const rawTitle = String(currentPlayingBlock?.title || blkAny?.contentItem?.title || '');
    const rawChannel = String(blkAny?.contentItem?.channelTitle || '');
    const dur = Number(currentPlayingBlock?.durationSec || blkAny?.contentItem?.durationSec || 0);
    const timer = window.setTimeout(() => {
      if (SMART_SUMMARY_RAM_CACHE.has(vid)) return;
      void (async () => {
        const perm = await fetchPermanentAtlasSummary(vid, 2200);
        if (perm && perm.length > 0) {
          SMART_SUMMARY_RAM_CACHE.set(vid, perm);
          return;
        }
        const wikiBeats = await fetchAtlasEncyclopedicBeats(vid, rawTitle, rawChannel, dur, 3200);
        if (wikiBeats && wikiBeats.length > 0) {
          SMART_SUMMARY_RAM_CACHE.set(vid, wikiBeats);
        }
      })();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [currentPlayingBlock]);

  useEffect(() => {
    beatsRef.current = beats;
  }, [beats]);

  useEffect(() => {
    voiceMutedRef.current = voiceMuted;
  }, [voiceMuted]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const stopSpeechAndTimers = () => {
    playNonceRef.current += 1;
    if (fallbackTimerRef.current) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (piperAudioRef.current) {
      try {
        piperAudioRef.current.onended = null;
        piperAudioRef.current.onerror = null;
        piperAudioRef.current.pause();
        piperAudioRef.current.src = '';
      } catch {
        // ignore
      }
      piperAudioRef.current = null;
    }
    if (piperAudioUrlRef.current) {
      try {
        URL.revokeObjectURL(piperAudioUrlRef.current);
      } catch {
        // ignore
      }
      piperAudioUrlRef.current = null;
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
    setIsSpeaking(false);
  };

  const restoreVideoAudio = () => {
    try {
      if (!wasVideoMutedRef.current) {
        const api = usePlayerStore.getState().playerApi;
        api?.unmute?.();
      }
    } catch {
      // ignore
    }
  };

  const closeOverlay = () => {
    stopSpeechAndTimers();
    restoreVideoAudio();
    setOpen(false);
    setAvatarActiveFlag(false);
  };

  const playBeat = (idx: number) => {
    const list = beatsRef.current;
    if (!openRef.current || idx < 0 || idx >= list.length) {
      setIsSpeaking(false);
      return;
    }
    stopSpeechAndTimers();
    const myNonce = playNonceRef.current;
    // Si la voz está silenciada, mostrar el texto de inmediato; si habla Antonia,
    // sincronizar el cambio de texto con el milisegundo exacto de audio.onplaying (0 desfase).
    if (voiceMutedRef.current) {
      setBeatIdx(idx);
      setLoading(false);
    }
    setIsPaused(false);
    const beat = list[idx];

    // Silenciar la música/video recién en el instante exacto en que empieza a hablar la presentadora
    // (evita la pausa de silencio mientras se descarga/prepara el audio de voz).
    let bgMutedForBeat = false;
    const muteAndSyncVideoOnSpeechStart = () => {
      if (bgMutedForBeat) return;
      bgMutedForBeat = true;
      try {
        const api = usePlayerStore.getState().playerApi as any;
        api?.mute?.();
        if (beat.seekSec > 0) {
          if (typeof api?.seek === 'function') void api.seek(beat.seekSec);
          else if (typeof api?.seekTo === 'function') void api.seekTo(beat.seekSec);
        }
        api?.play?.();
      } catch {
        // ignore
      }
    };

    const advanceNext = () => {
      if (!openRef.current || playNonceRef.current !== myNonce) return;
      if (idx + 1 < beatsRef.current.length) {
        playBeat(idx + 1);
      } else {
        setIsSpeaking(false);
      }
    };

    const speakWithBrowserFallback = () => {
      if (!openRef.current || playNonceRef.current !== myNonce) return;
      setBeatIdx(idx);
      setLoading(false);
      const canSpeak =
        !voiceMutedRef.current &&
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        typeof SpeechSynthesisUtterance !== 'undefined';

      if (canSpeak) {
        try {
          const voice = pickBestSpanishVoice();
          const utter = new SpeechSynthesisUtterance(normalizeSpanishForSpeech(beat.text));
          utter.lang = voice?.lang || 'es-AR';
          utter.rate = 1.0;
          utter.pitch = 1.0;
          if (voice) utter.voice = voice;
          utter.onstart = () => {
            muteAndSyncVideoOnSpeechStart();
            setIsSpeaking(true);
          };
          utter.onend = () => {
            setIsSpeaking(false);
            fallbackTimerRef.current = window.setTimeout(advanceNext, 450);
          };
          utter.onerror = () => {
            setIsSpeaking(false);
            fallbackTimerRef.current = window.setTimeout(advanceNext, 7500);
          };
          window.speechSynthesis.speak(utter);
          setIsSpeaking(true);
          return;
        } catch {
          // fallback visual cronometrado
        }
      }

      // Si la voz está silenciada o el dispositivo no tiene TTS, silencia al mostrar subtítulos (11 s por acto)
      muteAndSyncVideoOnSpeechStart();
      setIsSpeaking(true);
      fallbackTimerRef.current = window.setTimeout(advanceNext, 11000);
    };

    if (!voiceMutedRef.current) {
      // Precalentar Piper en segundo plano; mientras tanto usar MP3 español en la nube (instantáneo en celular y PC)
      if (getPiperTtsStatus() === 'idle') {
        void ensurePiperVoiceReady();
      }
      const prefetchAudioBlob = async (text: string): Promise<string | null> => {
        // Voz oficial de Antonia (Deepgram Aura-2 es-AR) siempre en el Resumen
        const url = await synthesizePiperBlobUrl(text, 'Antonia');
        if (!url) return null;
        if (url.startsWith('blob:')) return url;
        try {
          const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
          if (r.ok) {
            const b = await r.blob();
            if (b.size > 400) return URL.createObjectURL(b);
          }
        } catch {
          // fallback a la URL directa
        }
        return url;
      };

      const cachedPromise = piperPrefetchRef.current.get(idx) || prefetchAudioBlob(beat.text);
      piperPrefetchRef.current.delete(idx);

      // Prefetch REAL del MP3 en RAM del siguiente bloque mientras suena este (0 ms de silencio entre partes)
      const nextBeat = list[idx + 1];
      if (nextBeat && !piperPrefetchRef.current.has(idx + 1)) {
        piperPrefetchRef.current.set(idx + 1, prefetchAudioBlob(nextBeat.text));
      }

      void cachedPromise.then((audioUrl) => {
        if (!openRef.current || playNonceRef.current !== myNonce) {
          if (audioUrl && audioUrl.startsWith('blob:')) URL.revokeObjectURL(audioUrl);
          return;
        }
        if (!audioUrl) {
          speakWithBrowserFallback();
          return;
        }
        piperAudioUrlRef.current = audioUrl.startsWith('blob:') ? audioUrl : null;
        const audio = getOrUnlockSummaryAudio();
        audio.onplaying = null;
        audio.onended = null;
        audio.onerror = null;
        try {
          audio.pause();
        } catch {
          // ignore
        }
        audio.volume = 1;
        audio.src = audioUrl;
        audio.playbackRate = getStudioSpeechPlaybackRate();
        if (!summaryDspAttachedRef.current && audioUrl.startsWith('blob:')) {
          attachAtlasStudioMastering(audio, audioUrl);
          summaryDspAttachedRef.current = true;
        }
        piperAudioRef.current = audio;
        audio.onplaying = () => {
          if (!openRef.current || playNonceRef.current !== myNonce) return;
          setBeatIdx(idx);
          setLoading(false);
          muteAndSyncVideoOnSpeechStart();
          setIsSpeaking(true);
        };
        audio.onended = () => {
          setIsSpeaking(false);
          advanceNext();
        };
        audio.onerror = () => {
          speakWithBrowserFallback();
        };
        void audio.play().catch(() => {
          speakWithBrowserFallback();
        });
      });
      return;
    }

    speakWithBrowserFallback();
  };

  const buildAndLaunch = async (payload: AvatarSummaryPayload) => {
    const st = usePlayerStore.getState();
    const blkAny = st.currentBlock as any;
    const vid =
      payload.videoId ||
      st.currentBlock?.providerContentId ||
      blkAny?.contentItem?.providerId ||
      blkAny?.contentItem?.id ||
      '';
    const rawTitle =
      payload.title ||
      st.currentBlock?.title ||
      blkAny?.contentItem?.title ||
      'este video';
    const rawChannel =
      payload.channelName ||
      blkAny?.contentItem?.channelTitle ||
      '';
    const dur =
      payload.durationSec && payload.durationSec > 30
        ? payload.durationSec
        : st.duration && st.duration > 30
          ? st.duration
          : st.currentBlock?.durationSec && st.currentBlock.durationSec > 30
            ? st.currentBlock.durationSec
            : 480;

    wasVideoMutedRef.current = Boolean(st.isMuted);
    piperPrefetchRef.current.clear();
    void ensurePiperVoiceReady();
    setTitle(rawTitle);
    setOpen(true);
    openRef.current = true;
    setAvatarActiveFlag(true);
    setLoading(true);

    let dbDescription = '';
    let dbCreator = rawChannel;
    let dbTags: string[] = [];
    let semanticMoments: Array<{ startSec: number; title: string; summary?: string }> = [];

    // 0-cache. Si ya se generó el resumen inteligente para este video en esta sesión, abrirlo en 0 ms
    if (vid && SMART_SUMMARY_RAM_CACHE.has(vid)) {
      const cachedBeats = wrapBeatsWithHostWarmth(SMART_SUMMARY_RAM_CACHE.get(vid)!, vid, dur);
      setBeats(cachedBeats);
      beatsRef.current = cachedBeats;
      setLoading(false);
      playBeat(0);
      return;
    }

    // 1. Biblioteca permanente de ATLAS (`atlas_video_summaries`, ~0,2 s · 0 IA · calidad 10/10)
    // Funciona para Música, Películas y Podcasts ya guardados en la base.
    if (vid && /^[A-Za-z0-9_-]{11}$/.test(vid)) {
      const permBeats = await fetchPermanentAtlasSummary(vid, 2600);
      if (permBeats && permBeats.length > 0) {
        const warmBeats = wrapBeatsWithHostWarmth(permBeats, vid, dur);
        SMART_SUMMARY_RAM_CACHE.set(vid, warmBeats);
        setBeats(warmBeats);
        beatsRef.current = warmBeats;
        if (voiceMutedRef.current) setLoading(false);
        playBeat(0);
        return;
      }
    }

    // 2. ATLAS Enciclopédico en vivo (0 IA · ~0,5 s · US$ 0):
    // Extrae artista/obra real + historia o sinopsis real en Wikipedia ES (para Música y Películas).
    // Si no encuentra historia real (o es un Podcast), continúa directo a `video-smart-summary`.
    if (vid && /^[A-Za-z0-9_-]{11}$/.test(vid)) {
      const wikiBeats = await fetchAtlasEncyclopedicBeats(vid, rawTitle, rawChannel, dur, 3800);
      if (wikiBeats && wikiBeats.length > 0) {
        const warmBeats = wrapBeatsWithHostWarmth(wikiBeats, vid, dur);
        SMART_SUMMARY_RAM_CACHE.set(vid, warmBeats);
        setBeats(warmBeats);
        beatsRef.current = warmBeats;
        if (voiceMutedRef.current) setLoading(false);
        playBeat(0);
        return;
      }
    }

    // 1. Consultar primero nuestra Edge Function `video-smart-summary` (transcripción real + capítulos + descripción + Wikipedia ES)
    // Damos 22 s y 1 reintento automático ante arranque en frío (500/502/503/504) para que el PRIMER toque
    // siempre entregue el resumen inteligente real en lugar de caer al texto genérico.
    if (vid && /^[A-Za-z0-9_-]{11}$/.test(vid)) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const smartRes = await fetch(`${supabaseUrl}/functions/v1/video-smart-summary`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              apikey: supabaseAnonKey,
              Authorization: `Bearer ${supabaseAnonKey}`
            },
            body: JSON.stringify({ videoId: vid, title: rawTitle, durationSec: dur }),
            signal: AbortSignal.timeout(22000)
          });
          if (smartRes.ok) {
            const smart = await smartRes.json().catch(() => null);
            if (smart?.ok && Array.isArray(smart.beats) && smart.beats.length >= 2) {
              SMART_SUMMARY_RAM_CACHE.set(vid, smart.beats);
              setBeats(smart.beats);
              beatsRef.current = smart.beats;
              setLoading(false);
              playBeat(0);
              return;
            }
            break; // respondió ok=false limpiamente, no reintentar
          }
          if (smartRes.status < 500) break;
        } catch {
          if (attempt === 1) break;
        }
      }
    }

    if (vid) {
      try {
        const [idxRes, momRes] = await Promise.all([
          supabase
            .from('youapp_index')
            .select('title,description,creator_name,tags,duration_seconds')
            .eq('provider', 'youtube')
            .eq('provider_content_id', vid)
            .maybeSingle(),
          getMomentsForVideo({
            blockId: `avatar-${vid}`,
            provider: 'youtube',
            providerContentId: vid,
            title: rawTitle,
            durationSec: dur,
            autoplay: false
          })
        ]);
        if (idxRes.data) {
          dbDescription = String((idxRes.data as any).description || '');
          if (!dbCreator && (idxRes.data as any).creator_name) {
            dbCreator = String((idxRes.data as any).creator_name);
          }
          if (Array.isArray((idxRes.data as any).tags)) {
            dbTags = (idxRes.data as any).tags.map(String);
          }
        }
        if (momRes && !momRes.isFallback && momRes.moments.length > 0) {
          semanticMoments = momRes.moments;
        }
      } catch {
        // continuar con datos del reproductor
      }
    }

    const descSentences = cleanDescriptionForSpeech(dbDescription);
    const cleanTags = dbTags
      .filter(
        (t) =>
          !/^(es-curado|en-curado|canal-oro|edad-|30-50|atlas-|sin-anuncios|vimeo-|archive-)/i.test(t)
      )
      .slice(0, 3);
    const topicHint = cleanTags.length > 0 ? ` dentro de ${cleanTags.join(', ')}` : '';
    const byLine = dbCreator ? ` de ${dbCreator}` : '';

    const generated: SummaryBeat[] = [
      {
        label: '1 · Presentación',
        seekSec: Math.min(18, Math.floor(dur * 0.04)),
        text: `Hola, te resumo en un minuto «${rawTitle}»${byLine}${topicHint}. El video completo dura ${formatDurationSpoken(dur)}.`
      },
      {
        label: '2 · De qué trata',
        seekSec: semanticMoments[0]?.startSec ?? Math.floor(dur * 0.28),
        text:
          descSentences[0] ||
          (semanticMoments[0]?.summary
            ? `En la primera parte aborda: ${semanticMoments[0].summary}.`
            : `En esta primera etapa se plantea el eje principal de «${rawTitle}» y el contexto clave para entender lo que viene.`)
      },
      {
        label: '3 · Punto clave',
        seekSec: semanticMoments[1]?.startSec ?? Math.floor(dur * 0.56),
        text:
          descSentences[1] ||
          (semanticMoments[1]?.title
            ? `El momento central del video gira alrededor de: ${semanticMoments[1].title}.`
            : `Hacia la mitad llega el tramo más intenso y decisivo de la propuesta, que es el que estás viendo pasar ahora en pantalla.`)
      },
      {
        label: '4 · Cierre',
        seekSec: semanticMoments[2]?.startSec ?? Math.floor(dur * 0.82),
        text:
          descSentences[2]
            ? `${descSentences[2]} Si te enganchó, tocá Ver completo para disfrutarlo con su audio original.`
            : `Con esto ya tenés el panorama esencial en un minuto. Si te atrapó, tocá Ver completo para seguir mirando con el audio original.`
      }
    ];

    setBeats(generated);
    beatsRef.current = generated;
    setLoading(false);
    playBeat(0);
  };

  useEffect(() => {
    const handler = (ev: Event) => {
      if (openRef.current) {
        closeOverlay();
        return;
      }
      const detail = (ev as CustomEvent<AvatarSummaryPayload>).detail || {};
      unlockSummaryAudioInGesture();
      void buildAndLaunch(detail);
    };
    window.addEventListener(AVATAR_EVENT, handler);
    return () => {
      window.removeEventListener(AVATAR_EVENT, handler);
      stopSpeechAndTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!open) return null;

  const currentBeat = beats[beatIdx];

  return (
    <div className="yapp-av-wrap" role="region" aria-label="Avatar presentador YOUAPP · Resumen en 1 minuto">
      <div className="yapp-av-card">
        {/* PROGRESO 4 ACTOS */}
        <div className="yapp-av-bars">
          {[0, 1, 2, 3].map((i) => (
            <button
              key={i}
              type="button"
              className={`yapp-av-bar ${i < beatIdx ? 'is-done' : i === beatIdx ? 'is-now' : ''}`}
              onClick={() => beats[i] && playBeat(i)}
              aria-label={`Ir al bloque ${i + 1}`}
            />
          ))}
        </div>

        <div className="yapp-av-main">
          {/* AVATAR PRESENTADOR ANIMADO */}
          <div className={`yapp-av-face ${isSpeaking && !isPaused ? 'is-talking' : ''}`} aria-hidden="true">
            <div className="yapp-av-ring" />
            <div className="yapp-av-core">
              <span className="yapp-av-eyes">
                <i />
                <i />
              </span>
              <span className="yapp-av-waves">
                <b />
                <b />
                <b />
                <b />
              </span>
            </div>
            <span className="yapp-av-live-tag">ATLAS</span>
          </div>

          {/* SUBTÍTULO CINEMATOGRÁFICO EN VIVO */}
          <div className="yapp-av-copy">
            <div className="yapp-av-meta">
              <span className="yapp-av-pill">
                🔴 RESUMEN 1 MIN{piperStatus === 'ready' ? ' · PIPER' : piperStatus === 'downloading' ? ' · CARGANDO PIPER…' : ''}
              </span>
              <span className="yapp-av-step">{currentBeat?.label || 'Preparando…'}</span>
            </div>
            <p className="yapp-av-subtitle">
              {loading ? `Preparando resumen de «${title}»…` : currentBeat?.text || ''}
            </p>
          </div>
        </div>

        {/* CONTROLES LIMPIOS */}
        <div className="yapp-av-actions">
          <button
            type="button"
            className="yapp-av-btn"
            onClick={() => {
              if (isPaused) {
                setIsPaused(false);
                try {
                  if (piperAudioRef.current) {
                    void piperAudioRef.current.play();
                  } else {
                    window.speechSynthesis?.resume?.();
                  }
                } catch {
                  playBeat(beatIdx);
                }
              } else {
                setIsPaused(true);
                try {
                  if (piperAudioRef.current) {
                    piperAudioRef.current.pause();
                  } else {
                    window.speechSynthesis?.pause?.();
                  }
                } catch {
                  // ignore
                }
              }
            }}
            title={isPaused ? 'Reanudar narración' : 'Pausar narración'}
          >
            {isPaused ? <Play size={13} fill="#fff" /> : <Pause size={13} fill="#fff" />}
          </button>

          <button
            type="button"
            className="yapp-av-btn"
            onClick={() => playBeat((beatIdx + 1) % Math.max(1, beats.length))}
            title="Siguiente bloque"
          >
            <SkipForward size={13} />
          </button>

          <button
            type="button"
            className="yapp-av-btn"
            onClick={() => {
              const nextMuted = !voiceMuted;
              setVoiceMuted(nextMuted);
              voiceMutedRef.current = nextMuted;
              if (nextMuted) {
                try {
                  window.speechSynthesis?.cancel?.();
                } catch {
                  // ignore
                }
              } else {
                playBeat(beatIdx);
              }
            }}
            title={voiceMuted ? 'Activar voz del presentador' : 'Solo subtítulos (silenciar voz)'}
          >
            {voiceMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>

          <button type="button" className="yapp-av-full-btn" onClick={closeOverlay}>
            <span>▶ Ver completo</span>
          </button>

          <button type="button" className="yapp-av-btn is-close" onClick={closeOverlay} aria-label="Cerrar Avatar">
            <X size={13} />
          </button>
        </div>
      </div>

      <style>{`
        .yapp-av-wrap {
          position: fixed;
          left: 12px;
          right: 12px;
          bottom: 58px;
          z-index: 988;
          max-width: 500px;
          margin: 0 auto;
          pointer-events: auto;
        }
        .yapp-av-card {
          display: flex;
          flex-direction: column;
          gap: 9px;
          padding: 11px 13px;
          border-radius: 20px;
          background: rgba(8, 10, 18, 0.94);
          border: 1px solid rgba(255, 59, 48, 0.55);
          box-shadow: 0 14px 36px rgba(0, 0, 0, 0.62), 0 0 0 1px rgba(255, 59, 48, 0.16);
          backdrop-filter: blur(22px) saturate(180%);
          -webkit-backdrop-filter: blur(22px) saturate(180%);
          color: #f8fafc;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif;
        }
        .yapp-av-bars {
          display: flex;
          gap: 5px;
        }
        .yapp-av-bar {
          flex: 1;
          height: 4px;
          border: 0;
          padding: 0;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.18);
          cursor: pointer;
        }
        .yapp-av-bar.is-done {
          background: #ff3b30;
        }
        .yapp-av-bar.is-now {
          background: linear-gradient(90deg, #ff3b30, #ff9f0a);
        }
        .yapp-av-main {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .yapp-av-face {
          position: relative;
          width: 56px;
          height: 56px;
          border-radius: 999px;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          background: radial-gradient(circle at 30% 30%, #1e293b, #020617);
          border: 2px solid rgba(255, 59, 48, 0.75);
        }
        .yapp-av-face.is-talking .yapp-av-ring {
          position: absolute;
          inset: -5px;
          border-radius: 999px;
          border: 2px solid rgba(255, 59, 48, 0.55);
          animation: yappAvPulse 1.1s ease-out infinite;
        }
        @keyframes yappAvPulse {
          0% { transform: scale(0.95); opacity: 0.85; }
          100% { transform: scale(1.22); opacity: 0; }
        }
        .yapp-av-core {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
        }
        .yapp-av-eyes {
          display: flex;
          gap: 10px;
        }
        .yapp-av-eyes i {
          width: 5px;
          height: 5px;
          border-radius: 999px;
          background: #38bdf8;
          box-shadow: 0 0 6px #38bdf8;
        }
        .yapp-av-waves {
          display: flex;
          align-items: flex-end;
          gap: 2.5px;
          height: 12px;
        }
        .yapp-av-waves b {
          width: 3px;
          height: 4px;
          border-radius: 999px;
          background: #ff453a;
        }
        .yapp-av-face.is-talking .yapp-av-waves b:nth-child(1) { animation: yappWave 0.55s ease-in-out infinite alternate; }
        .yapp-av-face.is-talking .yapp-av-waves b:nth-child(2) { animation: yappWave 0.42s ease-in-out 0.1s infinite alternate; }
        .yapp-av-face.is-talking .yapp-av-waves b:nth-child(3) { animation: yappWave 0.6s ease-in-out 0.2s infinite alternate; }
        .yapp-av-face.is-talking .yapp-av-waves b:nth-child(4) { animation: yappWave 0.48s ease-in-out 0.05s infinite alternate; }
        @keyframes yappWave {
          0% { height: 3px; }
          100% { height: 12px; }
        }
        .yapp-av-live-tag {
          position: absolute;
          bottom: -6px;
          padding: 1px 6px;
          border-radius: 999px;
          background: #ff3b30;
          color: #ffffff;
          font-size: 8.5px;
          font-weight: 850;
          letter-spacing: 0.06em;
        }
        .yapp-av-copy {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .yapp-av-meta {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .yapp-av-pill {
          font-size: 10px;
          font-weight: 800;
          color: #fca5a5;
          letter-spacing: 0.03em;
        }
        .yapp-av-step {
          font-size: 10.5px;
          color: rgba(226, 232, 240, 0.72);
          font-weight: 650;
        }
        .yapp-av-subtitle {
          margin: 0;
          font-size: 12.5px;
          line-height: 1.38;
          color: #ffffff;
          font-weight: 600;
        }
        .yapp-av-actions {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .yapp-av-btn {
          width: 28px;
          height: 28px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .yapp-av-btn.is-close:hover {
          background: rgba(239, 68, 68, 0.35);
        }
        .yapp-av-full-btn {
          margin-left: auto;
          padding: 5px 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }
      `}</style>
    </div>
  );
};
