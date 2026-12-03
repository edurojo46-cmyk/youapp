import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  MessageSquareQuote,
  Mic,
  Music2,
  Play,
  Scissors,
  Share2,
  Sparkles,
  Square,
  Trash2,
  X
} from 'lucide-react';
import {
  getBackgroundAudioState,
  setBackgroundAudioTrack,
  setBackgroundAudioVolume
} from './BackgroundAudioPlayer';
import { shareContentUniversal, YOUAPP_TV_SHORT_DESC } from '../ui/GlobalShareSheet';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useSignalStore } from '../../lib/tv/signalStore';
import { supabase } from '../../lib/supabase';
import { generateYouTrailerScenes } from '../../lib/player/youTrailerEngine';

const OPEN_REMIX_EDITOR_EVENT = 'youapp:open-remix-editor';

export interface OpenRemixEditorPayload {
  videoId?: string;
  title?: string;
  thumbnailUrl?: string;
  url?: string;
  autoTrailer?: boolean;
}

export function openRemixEditor(payload?: OpenRemixEditorPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_REMIX_EDITOR_EVENT, { detail: payload || {} }));
}

function formatMmSs(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

function parseClock(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  if (/^\d+$/.test(s)) return Math.max(0, Number(s));
  const parts = s.split(':').map((p) => Number(p.trim()));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function extractYtId(raw: string): string {
  const s = raw.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(/(?:[?&]v=|youtu\.be\/|shorts\/|embed\/)([A-Za-z0-9_-]{11})/);
  return m?.[1] || '';
}

export const RemixEditorDrawer: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [seedPayload, setSeedPayload] = useState<OpenRemixEditorPayload>({});
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const currentBlock = usePlayerStore((s) => s.currentBlock);
  const playerApi = usePlayerStore((s) => s.playerApi);

  // Estado de edición en vivo ANTES de compartir
  const [startSec, setStartSec] = useState<number | null>(null);
  const [endSec, setEndSec] = useState<number | null>(null);
  const [startInput, setStartInput] = useState('');
  const [endInput, setEndInput] = useState('');
  const [chainedCuts, setChainedCuts] = useState<Array<{ start: number; end: number; label?: string }>>([]);
  const [isTrailerMode, setIsTrailerMode] = useState(false);
  const [trailerBusy, setTrailerBusy] = useState(false);
  const [bgInput, setBgInput] = useState('');
  const [bgVol, setBgVol] = useState(22);
  const [msg, setMsg] = useState('');
  const [marks, setMarks] = useState<Array<{ sec: number; label: string }>>([]);
  const [markLabel, setMarkLabel] = useState('');
  const [capsuleIds, setCapsuleIds] = useState<string[]>([]);
  const [capsuleInput, setCapsuleInput] = useState('');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptA, setPollOptA] = useState('Sí');
  const [pollOptB, setPollOptB] = useState('No');

  // Nota de voz en vivo
  const [voiceNoteId, setVoiceNoteId] = useState('');
  const [voicePreviewUrl, setVoicePreviewUrl] = useState('');
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceUploading, setVoiceUploading] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopTimerAndStream = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const clearVoice = () => {
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    stopTimerAndStream();
    if (voicePreviewUrl) URL.revokeObjectURL(voicePreviewUrl);
    setVoiceRecording(false);
    setVoiceUploading(false);
    setVoiceNoteId('');
    setVoicePreviewUrl('');
    setVoiceSeconds(0);
    setVoiceError(null);
  };

  const runAutoYouTrailer = async (overrideVid?: string, overrideTitle?: string) => {
    setTrailerBusy(true);
    try {
      const st = usePlayerStore.getState();
      const vid =
        overrideVid ||
        seedPayload.videoId ||
        st.currentBlock?.contentItem?.providerId ||
        st.currentBlock?.contentItem?.id ||
        '';
      const dur =
        st.duration && st.duration > 30
          ? st.duration
          : st.currentBlock?.durationSec && st.currentBlock.durationSec > 30
            ? st.currentBlock.durationSec
            : 600;
      const res = await generateYouTrailerScenes({
        videoId: vid,
        durationSec: dur,
        title: overrideTitle || seedPayload.title || st.currentBlock?.contentItem?.title || 'Video'
      });
      setChainedCuts(res.scenes);
      setIsTrailerMode(true);
      setStartInput('');
      setEndInput('');
      setStartSec(null);
      setEndSec(null);
    } finally {
      setTrailerBusy(false);
    }
  };

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<OpenRemixEditorPayload>).detail || {};
      setSeedPayload(detail);
      const activeBg = getBackgroundAudioState();
      setBgInput(activeBg.track?.videoId || '');
      setBgVol(activeBg.volume || 22);
      setIsTrailerMode(false);
      setOpen(true);
      if (detail.autoTrailer) {
        void runAutoYouTrailer(detail.videoId, detail.title);
      }
    };
    window.addEventListener(OPEN_REMIX_EDITOR_EVENT, handler);
    return () => window.removeEventListener(OPEN_REMIX_EDITOR_EVENT, handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!open) return null;

  const activeVideoId =
    seedPayload.videoId ||
    currentBlock?.contentItem?.providerId ||
    currentBlock?.contentItem?.id ||
    '';
  const activeTitle =
    seedPayload.title ||
    currentBlock?.contentItem?.title ||
    useSignalStore.getState().activeSignal?.name ||
    'YOUAPP TV';

  const handleMarkStartNow = () => {
    const sec = Math.floor(currentTime || 0);
    setStartSec(sec);
    setStartInput(formatMmSs(sec));
    if (endSec !== null && endSec <= sec) {
      setEndSec(sec + 30);
      setEndInput(formatMmSs(sec + 30));
    }
  };

  const handleMarkEndNow = () => {
    const sec = Math.max((startSec || 0) + 5, Math.floor(currentTime || 0));
    setEndSec(sec);
    setEndInput(formatMmSs(sec));
  };

  const handlePreviewClip = () => {
    const s = parseClock(startInput) ?? startSec ?? 0;
    try {
      playerApi?.seekTo?.(s);
      playerApi?.play?.();
    } catch {
      // ignore
    }
  };

  const handleApplyBgSong = () => {
    const vid = extractYtId(bgInput);
    if (!vid) return;
    setBackgroundAudioVolume(bgVol);
    setBackgroundAudioTrack({
      videoId: vid,
      title: 'Música en segundo plano'
    });
  };

  const startVoice = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('Tu navegador no permite grabar audio.');
      return;
    }
    clearVoice();
    setVoiceError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : '';
      const rec = mime
        ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 32000 })
        : new MediaRecorder(stream);
      recorderRef.current = rec;
      chunksRef.current = [];

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stopTimerAndStream();
        setVoiceRecording(false);
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || mime || 'audio/webm' });
        if (blob.size < 300) {
          setVoiceError('Audio muy corto, intentá de nuevo.');
          return;
        }
        const preview = URL.createObjectURL(blob);
        setVoicePreviewUrl(preview);
        setVoiceUploading(true);
        try {
          const cleanMime = String(blob.type || 'audio/webm')
            .split(';')[0]
            .trim()
            .toLowerCase();
          const ext =
            cleanMime.includes('mp4') || cleanMime.includes('m4a') || cleanMime.includes('aac')
              ? 'm4a'
              : cleanMime.includes('ogg')
                ? 'ogg'
                : cleanMime.includes('mpeg') || cleanMime.includes('mp3')
                  ? 'mp3'
                  : cleanMime.includes('wav')
                    ? 'wav'
                    : 'webm';
          const bytes = new Uint8Array(6);
          crypto.getRandomValues(bytes);
          const hex = Array.from(bytes)
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('');
          const fileName = `v_${hex}.${ext}`;
          const { error } = await supabase.storage
            .from('youapp-voice-notes')
            .upload(fileName, blob, {
              contentType: cleanMime.startsWith('audio/') ? cleanMime : 'audio/webm',
              upsert: false
            });
          if (error) throw new Error(error.message || 'No se pudo subir el audio');
          setVoiceNoteId(fileName);
        } catch (err: unknown) {
          setVoiceError(err instanceof Error ? err.message : 'No se pudo subir el audio');
          URL.revokeObjectURL(preview);
          setVoicePreviewUrl('');
        } finally {
          setVoiceUploading(false);
        }
      };

      rec.start(250);
      setVoiceRecording(true);
      setVoiceSeconds(0);
      const t0 = Date.now();
      timerRef.current = window.setInterval(() => {
        const el = Math.floor((Date.now() - t0) / 1000);
        setVoiceSeconds(el);
        if (el >= 30 && recorderRef.current?.state === 'recording') {
          recorderRef.current.stop();
        }
      }, 250);
    } catch {
      stopTimerAndStream();
      setVoiceError('Permití el micrófono para grabar tu audio.');
    }
  };

  const stopVoice = () => {
    try {
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    } catch {
      stopTimerAndStream();
      setVoiceRecording(false);
    }
  };

  const handleShareEdited = () => {
    if (typeof window === 'undefined') return;
    try {
      const baseUrl = seedPayload.url || window.location.href;
      const u = new URL(baseUrl, window.location.origin);

      // Si armó una Mini-Cápsula de 2-3 videos
      if (capsuleIds.length > 0 && /^[A-Za-z0-9_-]{11}$/.test(activeVideoId)) {
        const allIds = Array.from(new Set([activeVideoId, ...capsuleIds])).slice(0, 3);
        u.pathname = '/mitv';
        u.searchParams.delete('v');
        u.searchParams.set('ids', allIds.join(','));
        u.searchParams.set('ch', (msg.trim() || activeTitle).slice(0, 40));
      } else if (/^[A-Za-z0-9_-]{11}$/.test(activeVideoId) && !u.searchParams.has('signal')) {
        u.searchParams.set('v', activeVideoId);
      }

      const finalStart = parseClock(startInput) ?? startSec;
      const finalEnd = parseClock(endInput) ?? endSec;
      const allCuts = [...chainedCuts];
      if (
        finalStart !== null &&
        finalEnd !== null &&
        finalEnd > finalStart &&
        !allCuts.some((c) => c.start === finalStart && c.end === finalEnd)
      ) {
        allCuts.push({ start: finalStart, end: finalEnd });
      }
      if (allCuts.length >= 2) {
        const sliced = allCuts.slice(0, 5);
        u.searchParams.set('cuts', sliced.map((c) => `${c.start}-${c.end}`).join(','));
        u.searchParams.set('t', String(sliced[0].start));
        u.searchParams.set('end', String(sliced[0].end));
        if (isTrailerMode) u.searchParams.set('trailer', '1');
      } else {
        if (finalStart !== null && finalStart > 0) u.searchParams.set('t', String(finalStart));
        if (finalEnd !== null && finalEnd > (finalStart || 0)) u.searchParams.set('end', String(finalEnd));
      }

      if (pollQuestion.trim()) {
        const cleanQ = pollQuestion.trim().replace(/\|/g, ' ').slice(0, 70);
        const cleanA = (pollOptA.trim() || 'Sí').replace(/\|/g, ' ').slice(0, 26);
        const cleanB = (pollOptB.trim() || 'No').replace(/\|/g, ' ').slice(0, 26);
        u.searchParams.set('poll', `${cleanQ}|${cleanA}|${cleanB}`);
      }

      const bgVid = extractYtId(bgInput) || getBackgroundAudioState().track?.videoId || '';
      if (/^[A-Za-z0-9_-]{11}$/.test(bgVid) && bgVid !== activeVideoId) {
        u.searchParams.set('bgVid', bgVid);
        u.searchParams.set('bgVol', String(bgVol));
      }
      if (voiceNoteId) u.searchParams.set('voice', voiceNoteId);
      if (msg.trim()) u.searchParams.set('msg', msg.trim().slice(0, 90));
      if (marks.length > 0) {
        u.searchParams.set(
          'marks',
          marks
            .slice(0, 3)
            .map((m) => `${m.sec}:${m.label.replace(/[|:]/g, ' ').trim().slice(0, 36)}`)
            .join('|')
        );
      }

      const activeSignal = useSignalStore.getState().activeSignal;
      const isSignal = /\/misenal1/i.test(u.pathname) || u.searchParams.has('signal');
      const railThumbs: string[] = [];
      const primaryThumb =
        seedPayload.thumbnailUrl ||
        (/^[A-Za-z0-9_-]{11}$/.test(activeVideoId)
          ? `https://i.ytimg.com/vi/${activeVideoId}/hqdefault.jpg`
          : currentBlock?.contentItem?.thumbnail || '');
      if (primaryThumb) railThumbs.push(primaryThumb);
      if (isSignal && activeSignal?.schedule?.length) {
        for (const blk of activeSignal.schedule) {
          if (railThumbs.length >= 4) break;
          const bId = blk?.contentItem?.providerId || blk?.contentItem?.id || '';
          const t = /^[A-Za-z0-9_-]{11}$/.test(bId)
            ? `https://i.ytimg.com/vi/${bId}/hqdefault.jpg`
            : blk?.contentItem?.thumbnail || '';
          if (t && !railThumbs.includes(t)) railThumbs.push(t);
        }
      }

      setOpen(false);
      void shareContentUniversal({
        title: activeTitle,
        text: YOUAPP_TV_SHORT_DESC,
        url: u.toString(),
        thumbnailUrl: railThumbs[0] || undefined,
        railThumbnails: isSignal && railThumbs.length > 1 ? railThumbs : undefined,
        badge: 'Editado en YOUAPP TV'
      });
    } catch {
      // ignore
    }
  };

  return (
    <div className="yapp-rmx-backdrop" role="dialog" aria-modal="true" aria-label="Editar antes de compartir">
      <div className="yapp-rmx-sheet">
        <div className="yapp-rmx-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
            <Scissors size={16} color="#38bdf8" />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 800, color: '#ffffff' }}>
                Editar antes de compartir
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: 'rgba(226,232,240,0.68)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                {activeTitle} · Ahora en {formatMmSs(currentTime || 0)}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="yapp-rmx-icon-btn"
            onClick={() => setOpen(false)}
            aria-label="Cerrar editor"
          >
            <X size={15} />
          </button>
        </div>

        {/* 1. YOU TRAILER (2 MIN) + RECORTE EN VIVO */}
        <div className="yapp-rmx-block">
          <div className="yapp-rmx-label">
            <Scissors size={13} color="#fde68a" />
            <span>1. YOU Trailer (2 min) o recorte manual</span>
          </div>
          <div className="yapp-rmx-row">
            <button
              type="button"
              className="yapp-rmx-chip is-accent"
              onClick={() => void runAutoYouTrailer()}
              disabled={trailerBusy}
              title="Genera automáticamente un resumen de 2 minutos con las 5 escenas esenciales del video"
            >
              <span>🎬</span>
              <span>
                {trailerBusy
                  ? 'Armando YOU Trailer…'
                  : isTrailerMode
                    ? `YOU Trailer listo (${formatMmSs(
                        chainedCuts.reduce((a, c) => a + Math.max(0, c.end - c.start), 0)
                      )})`
                    : `Generar YOU Trailer (2 min${duration > 60 ? ` de ${formatMmSs(duration)}` : ''})`}
              </span>
            </button>
            {chainedCuts.length > 0 && (
              <button
                type="button"
                className="yapp-rmx-chip is-green"
                onClick={() => {
                  try {
                    playerApi?.seekTo?.(chainedCuts[0].start);
                    playerApi?.play?.();
                  } catch {
                    // ignore
                  }
                }}
              >
                <Play size={11} fill="#a7f3d0" /> Probar escena 1
              </button>
            )}
          </div>
          <div className="yapp-rmx-row">
            <button type="button" className="yapp-rmx-chip" onClick={handleMarkStartNow}>
              Marcar inicio ({formatMmSs(currentTime || 0)})
            </button>
            <button type="button" className="yapp-rmx-chip" onClick={handleMarkEndNow}>
              Marcar fin ({formatMmSs(currentTime || 0)})
            </button>
            {(startInput || endInput) && (
              <button type="button" className="yapp-rmx-chip is-accent" onClick={handlePreviewClip}>
                <Play size={11} fill="#fff" /> Probar
              </button>
            )}
          </div>
          <div className="yapp-rmx-row">
            <input
              type="text"
              className="yapp-rmx-input"
              style={{ width: 92, flex: 'none' }}
              value={startInput}
              onChange={(e) => {
                setStartInput(e.target.value);
                setStartSec(parseClock(e.target.value));
              }}
              placeholder="Desde 0:00"
            />
            <span style={{ color: 'rgba(226,232,240,0.55)', fontSize: 12 }}>→</span>
            <input
              type="text"
              className="yapp-rmx-input"
              style={{ width: 92, flex: 'none' }}
              value={endInput}
              onChange={(e) => {
                setEndInput(e.target.value);
                setEndSec(parseClock(e.target.value));
              }}
              placeholder="Hasta 1:30"
            />
            <button
              type="button"
              className="yapp-rmx-chip"
              onClick={() => {
                if (chainedCuts.length >= 5) return;
                const s = parseClock(startInput) ?? startSec;
                const e = parseClock(endInput) ?? endSec;
                if (s === null || e === null || e <= s) return;
                setChainedCuts((prev) => [...prev, { start: s, end: e }].slice(0, 5));
                setStartInput('');
                setEndInput('');
                setStartSec(null);
                setEndSec(null);
              }}
              title="Sumar esta escena para encadenar hasta 5 recortes seguidos"
            >
              + Escena ({chainedCuts.length}/5)
            </button>
          </div>
          {chainedCuts.length > 0 && (
            <div className="yapp-rmx-row">
              {chainedCuts.map((c, idx) => (
                <span key={`${c.start}-${c.end}-${idx}`} className="yapp-rmx-tag">
                  🎬 {c.label || `#${idx + 1}`} {formatMmSs(c.start)}→{formatMmSs(c.end)}
                  <button
                    type="button"
                    onClick={() => setChainedCuts((p) => p.filter((_, i) => i !== idx))}
                    style={{ background: 'none', border: 0, color: '#fca5a5', cursor: 'pointer', padding: 0 }}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 2. MÚSICA EN SEGUNDO PLANO */}
        <div className="yapp-rmx-block">
          <div className="yapp-rmx-label">
            <Music2 size={13} color="#64d2ff" />
            <span>2. Tema en segundo plano (punto negro)</span>
          </div>
          <div className="yapp-rmx-row">
            <input
              type="text"
              className="yapp-rmx-input"
              value={bgInput}
              onChange={(e) => setBgInput(e.target.value)}
              placeholder="Pegá link de YouTube o dejá el tema del punto negro…"
            />
            <button type="button" className="yapp-rmx-chip is-accent" onClick={handleApplyBgSong}>
              Escuchar
            </button>
          </div>
          <div className="yapp-rmx-row" style={{ gap: 8 }}>
            <span style={{ fontSize: 11, color: 'rgba(226,232,240,0.72)' }}>Volumen fondo: {bgVol}%</span>
            <input
              type="range"
              min={5}
              max={80}
              value={bgVol}
              onChange={(e) => {
                const v = Number(e.target.value);
                setBgVol(v);
                setBackgroundAudioVolume(v);
              }}
              style={{ flex: 1, accentColor: '#64d2ff' }}
            />
          </div>
        </div>

        {/* 3. MENSAJE DE AUDIO */}
        <div className="yapp-rmx-block">
          <div className="yapp-rmx-label">
            <Mic size={13} color="#34d399" />
            <span>3. Tu mensaje de audio (hasta 30 s)</span>
          </div>
          <div className="yapp-rmx-row">
            {!voiceRecording && !voiceUploading && !voiceNoteId && (
              <button type="button" className="yapp-rmx-chip is-green" onClick={() => void startVoice()}>
                <Mic size={12} /> Grabar audio ahora
              </button>
            )}
            {voiceRecording && (
              <>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#fecaca', flex: 1 }}>
                  ● Grabando 0:{voiceSeconds < 10 ? `0${voiceSeconds}` : voiceSeconds} / 0:30
                </span>
                <button type="button" className="yapp-rmx-chip is-red" onClick={stopVoice}>
                  <Square size={10} fill="#fff" /> Detener
                </button>
              </>
            )}
            {voiceUploading && <span style={{ fontSize: 12, color: '#bae6fd' }}>Subiendo audio…</span>}
            {voiceNoteId && !voiceUploading && (
              <>
                <audio src={voicePreviewUrl} controls style={{ height: 30, flex: 1 }} />
                <button type="button" className="yapp-rmx-icon-btn" onClick={clearVoice} title="Quitar audio">
                  <Trash2 size={13} color="#fca5a5" />
                </button>
              </>
            )}
          </div>
          {voiceError && <div style={{ fontSize: 11, color: '#fca5a5' }}>{voiceError}</div>}
        </div>

        {/* 4. DEDICATORIA + MARCADORES + CÁPSULA */}
        <div className="yapp-rmx-block">
          <div className="yapp-rmx-label">
            <MessageSquareQuote size={13} color="#38bdf8" />
            <span>4. Dedicatoria, momentos clave y mini-cápsula</span>
          </div>
          <input
            type="text"
            maxLength={90}
            className="yapp-rmx-input"
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            placeholder="💬 Frase o dedicatoria que verá arriba del video…"
          />
          <div className="yapp-rmx-row">
            <input
              type="text"
              maxLength={36}
              className="yapp-rmx-input"
              value={markLabel}
              onChange={(e) => setMarkLabel(e.target.value)}
              placeholder={`📌 Nota para el minuto ${formatMmSs(currentTime || 0)}…`}
            />
            <button
              type="button"
              className="yapp-rmx-chip"
              onClick={() => {
                if (marks.length >= 3) return;
                setMarks((prev) => [
                  ...prev,
                  { sec: Math.floor(currentTime || 0), label: markLabel.trim() || 'Momento clave' }
                ]);
                setMarkLabel('');
              }}
            >
              <Bookmark size={11} /> + Marcar
            </button>
          </div>
          {marks.length > 0 && (
            <div className="yapp-rmx-row">
              {marks.map((m, idx) => (
                <span key={`${m.sec}-${idx}`} className="yapp-rmx-tag">
                  📌 {formatMmSs(m.sec)} {m.label}
                  <button
                    type="button"
                    onClick={() => setMarks((p) => p.filter((_, i) => i !== idx))}
                    style={{ background: 'none', border: 0, color: '#fca5a5', cursor: 'pointer', padding: 0 }}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="yapp-rmx-row">
            <input
              type="text"
              className="yapp-rmx-input"
              value={capsuleInput}
              onChange={(e) => setCapsuleInput(e.target.value)}
              placeholder="🎁 Sumar otro link de YouTube a la cápsula (opcional)…"
            />
            <button
              type="button"
              className="yapp-rmx-chip"
              onClick={() => {
                if (capsuleIds.length >= 2) return;
                const vid = extractYtId(capsuleInput);
                if (!vid) return;
                setCapsuleIds((p) => Array.from(new Set([...p, vid])).slice(0, 2));
                setCapsuleInput('');
              }}
            >
              + Sumar
            </button>
          </div>
          {capsuleIds.length > 0 && (
            <div className="yapp-rmx-row">
              {capsuleIds.map((vid, idx) => (
                <span key={vid} className="yapp-rmx-tag">
                  🎬 Video #{idx + 2} ({vid.slice(0, 6)}…)
                  <button
                    type="button"
                    onClick={() => setCapsuleIds((p) => p.filter((x) => x !== vid))}
                    style={{ background: 'none', border: 0, color: '#fca5a5', cursor: 'pointer', padding: 0 }}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 5. PREGUNTA / ENCUESTA RÁPIDA PEGADA AL CLIP */}
        <div className="yapp-rmx-block">
          <div className="yapp-rmx-label">
            <span>📊</span>
            <span>5. Pregunta / Encuesta rápida (opcional)</span>
          </div>
          <input
            type="text"
            maxLength={70}
            className="yapp-rmx-input"
            value={pollQuestion}
            onChange={(e) => setPollQuestion(e.target.value)}
            placeholder="Ej: ¿Fue penal? · ¿Te gustó este tema?"
          />
          {pollQuestion.trim() && (
            <div className="yapp-rmx-row">
              <input
                type="text"
                maxLength={26}
                className="yapp-rmx-input"
                value={pollOptA}
                onChange={(e) => setPollOptA(e.target.value)}
                placeholder="Opción A (ej: Sí, obvio)"
              />
              <input
                type="text"
                maxLength={26}
                className="yapp-rmx-input"
                value={pollOptB}
                onChange={(e) => setPollOptB(e.target.value)}
                placeholder="Opción B (ej: Ni loco)"
              />
            </div>
          )}
        </div>

        {/* BOTÓN FINAL: COMPARTIR TODO YA EDITADO */}
        <button type="button" className="yapp-rmx-share-btn" onClick={handleShareEdited}>
          <Share2 size={15} />
          <span>Compartir todo editado por WhatsApp</span>
          <Sparkles size={14} />
        </button>
      </div>

      <style>{`
        .yapp-rmx-backdrop {
          position: fixed;
          inset: 0;
          z-index: 990;
          background: rgba(2, 6, 16, 0.62);
          display: flex;
          align-items: flex-end;
          justify-content: center;
          padding: 12px;
          pointer-events: auto;
        }
        .yapp-rmx-sheet {
          width: 100%;
          max-width: 480px;
          max-height: 82vh;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding: 14px;
          border-radius: 22px;
          background: rgba(9, 13, 24, 0.96);
          border: 1px solid rgba(56, 189, 248, 0.36);
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.65);
          backdrop-filter: blur(22px) saturate(180%);
          -webkit-backdrop-filter: blur(22px) saturate(180%);
          color: #f8fafc;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif;
        }
        .yapp-rmx-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .yapp-rmx-block {
          display: flex;
          flex-direction: column;
          gap: 7px;
          padding: 9px 11px;
          border-radius: 14px;
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.09);
        }
        .yapp-rmx-label {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 11.5px;
          font-weight: 750;
          color: #e2e8f0;
        }
        .yapp-rmx-row {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .yapp-rmx-input {
          flex: 1;
          min-width: 120px;
          padding: 6px 10px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(0, 0, 0, 0.36);
          color: #ffffff;
          font-size: 12px;
          outline: none;
        }
        .yapp-rmx-chip {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 6px 10px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #f8fafc;
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }
        .yapp-rmx-chip.is-accent {
          background: rgba(14, 165, 233, 0.28);
          border-color: rgba(56, 189, 248, 0.55);
          color: #e0f2fe;
        }
        .yapp-rmx-chip.is-green {
          background: rgba(16, 185, 129, 0.24);
          border-color: rgba(52, 211, 153, 0.55);
          color: #a7f3d0;
        }
        .yapp-rmx-chip.is-red {
          background: #ef4444;
          border-color: #ef4444;
          color: #ffffff;
        }
        .yapp-rmx-tag {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 3px 8px;
          border-radius: 999px;
          background: rgba(56, 189, 248, 0.16);
          color: #e0f2fe;
          font-size: 11px;
        }
        .yapp-rmx-icon-btn {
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
        .yapp-rmx-share-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          width: 100%;
          padding: 12px 16px;
          border-radius: 14px;
          border: 0;
          background: linear-gradient(135deg, #10b981, #059669);
          color: #ffffff;
          font-size: 13.5px;
          font-weight: 800;
          cursor: pointer;
          box-shadow: 0 8px 24px rgba(16, 185, 129, 0.35);
        }
      `}</style>
    </div>
  );
};
