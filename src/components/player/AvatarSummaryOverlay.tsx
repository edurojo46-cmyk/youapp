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

async function fetchCuratedMusicRadioBeats(
  vid: string,
  rawTitle: string,
  rawChannel: string,
  dur: number,
  timeoutMs = 4500
): Promise<SummaryBeat[] | null> {
  if (!vid || !/^[A-Za-z0-9_-]{11}$/.test(vid)) return null;
  try {
    const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
    const idxRes = await fetch(
      `${base}/rest/v1/youapp_index?select=title,description,creator_name,tags,duration_seconds,views,published_at&provider=eq.youtube&provider_content_id=eq.${encodeURIComponent(vid)}&limit=1`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          Accept: 'application/json'
        },
        signal: AbortSignal.timeout(timeoutMs)
      }
    );
    const rows = idxRes.ok ? await idxRes.json() : [];
    const row = Array.isArray(rows) && rows[0] ? rows[0] : null;
    const tags: string[] = Array.isArray(row?.tags) ? row.tags.map(String) : [];
    const isCuratedMusic =
      tags.some((t) => t === 'joya-oculta' || t === 'musica-oro' || t === 'musica-platino' || t === 'indice:diamante') &&
      !tags.some((t) => t === 'cine-oro' || t === 'documental' || t === 'formato:documental' || t === 'formato:pelicula');

    if (!row || !isCuratedMusic) return null;

    const cleanArtist = String(row.creator_name || rawChannel || '')
      .replace(/\s*-\s*Topic$/i, '')
      .replace(/VEVO$/i, '')
      .trim();
    const cleanTrackTitle = String(row.title || rawTitle || 'este tema')
      .replace(/\([^)]*(official|oficial|remaster|audio|video|hd|4k|lyric)[^)]*\)/gi, '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const vaultLabel = tags.includes('indice:diamante')
      ? 'Diamante'
      : tags.includes('musica-platino')
        ? 'Platino'
        : tags.includes('musica-oro')
          ? 'Música Oro'
          : 'Joyas Ocultas';

    const SCENE_LABELS: Array<[string, string]> = [
      ['brasil-culto', 'la música popular y bossa nova de Brasil'],
      ['oro-argentina', 'la música argentina y rioplatense'],
      ['rioplatense-culto', 'el culto rioplatense'],
      ['folklore-culto', 'el folklore de raíz'],
      ['tango-culto', 'el tango de oro'],
      ['oro-soul', 'el soul clásico y el groove analógico'],
      ['rare-soul', 'el rare soul de archivo'],
      ['neo-soul', 'el neo-soul moderno'],
      ['oro-jazz', 'el jazz de colección'],
      ['spiritual-jazz', 'el jazz espiritual'],
      ['blues-archivo', 'el blues de archivo'],
      ['chanson-cine', 'la canción francesa y el cine europeo'],
      ['city-pop', 'el city pop japonés'],
      ['afrobeat', 'el afrobeat y el pulso africano'],
      ['latam-cumbia', 'la cumbia clásica y festiva'],
      ['latam-salsa', 'la salsa brava'],
      ['latam-rock-es', 'el rock en español'],
      ['flamenco-culto', 'el flamenco de raíz'],
      ['clasica-intima', 'la música clásica íntima'],
      ['voces-femeninas', 'las grandes voces femeninas']
    ];
    const matchedScenes = SCENE_LABELS.filter(([k]) => tags.includes(k)).map(([, lbl]) => lbl).slice(0, 2);
    const pubYear =
      typeof row.published_at === 'string' && /^\d{4}/.test(row.published_at)
        ? row.published_at.slice(0, 4)
        : '';
    const viewsNum = Number(row.views || 0);
    const viewsText =
      viewsNum >= 1_000_000
        ? `más de ${(viewsNum / 1_000_000).toFixed(1).replace('.0', '')} millones de reproducciones`
        : viewsNum >= 100_000
          ? `más de ${Math.round(viewsNum / 1000)} mil reproducciones`
          : '';

    const effectiveDur = Number(row.duration_seconds || dur || 0);
    const isLongSession = effectiveDur >= 1200;
    const beat1Text = cleanArtist
      ? `Estás escuchando ${cleanTrackTitle}, de ${cleanArtist}, seleccionada en la bóveda ${vaultLabel} de YOUAPP${isLongSession ? ` (${formatDurationSpoken(effectiveDur)})` : ''}.`
      : `Estás escuchando ${cleanTrackTitle}, parte de la bóveda ${vaultLabel} de YOUAPP${isLongSession ? ` (${formatDurationSpoken(effectiveDur)})` : ''}.`;

    const sceneParts: string[] = [];
    if (matchedScenes.length > 0) {
      sceneParts.push(`Pertenece al universo de ${matchedScenes.join(' y ')}.`);
    }
    if (viewsText) {
      sceneParts.push(`En YouTube suma ${viewsText}${pubYear ? ` desde ${pubYear}` : ''}.`);
    } else if (pubYear) {
      sceneParts.push(`Publicada en ${pubYear} y verificada en calidad limpia por ATLAS.`);
    }
    const beat2Text =
      sceneParts.join(' ') ||
      `Una pieza elegida por su textura sonora y afinidad dentro de tu sesión de ${vaultLabel}.`;

    const extraCredit = cleanDescriptionForSpeech(String(row.description || ''))
      .find((s) => !/provided to youtube|auto-generated|released on|℗|©/i.test(s));
    const beat3Text = extraCredit
      ? `${extraCredit}. Seguí disfrutando este tema en YOUAPP.`
      : `Curada por ATLAS para sonar con continuidad y sin cortes. Seguí disfrutándola.`;

    const fullRadioText = [beat1Text, beat2Text, beat3Text]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 620);

    return [{ label: `Ficha ${vaultLabel}`, text: fullRadioText, seekSec: 0 }];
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
  const piperAudioUrlRef = useRef<string | null>(null);
  const playNonceRef = useRef(0);
  const piperPrefetchRef = useRef<Map<number, Promise<string | null>>>(new Map());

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
      void fetchCuratedMusicRadioBeats(vid, rawTitle, rawChannel, dur, 3500).then((musicBeats) => {
        if (musicBeats && musicBeats.length > 0) {
          SMART_SUMMARY_RAM_CACHE.set(vid, musicBeats);
        }
      });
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
    setBeatIdx(idx);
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
        const url = await synthesizePiperBlobUrl(text);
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

      const cachedPromise = piperPrefetchRef.current.get(idx) || synthesizePiperBlobUrl(beat.text);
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
        const audio = new Audio(audioUrl);
        audio.playbackRate = 1.02;
        piperAudioRef.current = audio;
        audio.onplaying = () => {
          if (!openRef.current || playNonceRef.current !== myNonce) return;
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
      const cachedBeats = SMART_SUMMARY_RAM_CACHE.get(vid)!;
      setBeats(cachedBeats);
      beatsRef.current = cachedBeats;
      setLoading(false);
      playBeat(0);
      return;
    }

    // 0. Modo Locutor ATLAS (US$ 0 · 0 IA): si es música curada de Joyas/Oro/Platino/Diamante
    // (tema suelto, recital o álbum completo de cualquier duración), presentar la ficha radial
    // real en < 0,3 s usando los metadatos curados de `youapp_index`.
    if (vid && /^[A-Za-z0-9_-]{11}$/.test(vid)) {
      const musicBeats = await fetchCuratedMusicRadioBeats(vid, rawTitle, rawChannel, dur, 4500);
      if (musicBeats && musicBeats.length > 0) {
        SMART_SUMMARY_RAM_CACHE.set(vid, musicBeats);
        setBeats(musicBeats);
        beatsRef.current = musicBeats;
        setLoading(false);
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
