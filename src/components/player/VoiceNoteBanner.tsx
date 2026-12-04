import React, { useEffect, useRef, useState } from 'react';
import { Bookmark, MessageSquareQuote, Mic, Pause, Play, Sparkles, X } from 'lucide-react';
import {
  getBackgroundAudioState,
  setBackgroundAudioVolume
} from './BackgroundAudioPlayer';
import { openRemixEditor } from './RemixEditorDrawer';
import { usePlayerStore } from '../../store/usePlayerStore';

const VOICE_ID_RE = /^v_[a-f0-9]{12}\.(webm|m4a|ogg|mp3|wav)$/i;
const DEFAULT_SUPABASE_URL = 'https://jtnurafmngaxdwlzpvxv.supabase.co';

export interface PendingShareVoiceNote {
  fileName: string;
  previewUrl: string;
  seconds: number;
  atSec?: number;
  videoKey?: string;
}

let pendingShareVoiceNote: PendingShareVoiceNote | null = null;
const pendingVoiceListeners = new Set<(note: PendingShareVoiceNote | null) => void>();

export function getPendingShareVoiceNote(): PendingShareVoiceNote | null {
  return pendingShareVoiceNote;
}

export function setPendingShareVoiceNote(note: PendingShareVoiceNote | null): void {
  if (
    pendingShareVoiceNote?.previewUrl &&
    pendingShareVoiceNote.previewUrl !== note?.previewUrl &&
    pendingShareVoiceNote.previewUrl.startsWith('blob:')
  ) {
    try {
      URL.revokeObjectURL(pendingShareVoiceNote.previewUrl);
    } catch {
      // ignore
    }
  }
  pendingShareVoiceNote = note;
  pendingVoiceListeners.forEach((cb) => cb(note));
}

export function clearPendingShareVoiceNote(): void {
  setPendingShareVoiceNote(null);
}

export function subscribePendingShareVoiceNote(
  cb: (note: PendingShareVoiceNote | null) => void
): () => void {
  pendingVoiceListeners.add(cb);
  return () => {
    pendingVoiceListeners.delete(cb);
  };
}

export interface SharedMarker {
  sec: number;
  label: string;
}

interface SharedPoll {
  question: string;
  optA: string;
  optB: string;
}

interface SharedRemixState {
  voiceId: string;
  voiceAtSec: number | null;
  msg: string;
  marks: SharedMarker[];
  cuts: Array<{ start: number; end: number }>;
  isTrailer: boolean;
  poll: SharedPoll | null;
  startSec: number | null;
  endSec: number | null;
  hasBgVid: boolean;
}

function getVoicePublicUrl(voiceId: string): string {
  const base = String(
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SUPABASE_URL ||
      DEFAULT_SUPABASE_URL
  )
    .trim()
    .replace(/\/+$/, '');
  return `${base}/storage/v1/object/public/youapp-voice-notes/${encodeURIComponent(voiceId)}`;
}

function parseMarksParam(raw: string): SharedMarker[] {
  if (!raw) return [];
  const out: SharedMarker[] = [];
  for (const part of raw.split('|').slice(0, 4)) {
    const idx = part.indexOf(':');
    if (idx <= 0) continue;
    const sec = Number(part.slice(0, idx));
    const label = part.slice(idx + 1).trim().slice(0, 42);
    if (Number.isFinite(sec) && sec >= 0 && label) {
      out.push({ sec: Math.floor(sec), label });
    }
  }
  return out;
}

function readRemixFromUrl(): SharedRemixState {
  if (typeof window === 'undefined') {
    return { voiceId: '', voiceAtSec: null, msg: '', marks: [], cuts: [], isTrailer: false, poll: null, startSec: null, endSec: null, hasBgVid: false };
  }
  try {
    const sp = new URLSearchParams(window.location.search);
    const rawVoice = (sp.get('voice') || '').trim();
    const voiceId = VOICE_ID_RE.test(rawVoice) ? rawVoice : '';
    const voiceAtRaw = Number(sp.get('voiceAt'));
    const voiceAtSec = Number.isFinite(voiceAtRaw) && voiceAtRaw > 2 ? Math.floor(voiceAtRaw) : null;
    const msg = (sp.get('msg') || '').trim().slice(0, 100);
    const marks = parseMarksParam((sp.get('marks') || '').trim());
    const cuts: Array<{ start: number; end: number }> = [];
    const rawCuts = (sp.get('cuts') || '').trim();
    if (rawCuts) {
      for (const part of rawCuts.split(',').slice(0, 5)) {
        const [sStr, eStr] = part.split('-');
        const s = Number(sStr);
        const e = Number(eStr);
        if (Number.isFinite(s) && Number.isFinite(e) && s >= 0 && e > s) {
          cuts.push({ start: Math.floor(s), end: Math.ceil(e) });
        }
      }
    }
    const isTrailer = sp.get('trailer') === '1';
    let poll: SharedPoll | null = null;
    const rawPoll = (sp.get('poll') || '').trim();
    if (rawPoll) {
      const [q, a, b] = rawPoll.split('|');
      if (q && q.trim()) {
        poll = {
          question: q.trim().slice(0, 70),
          optA: (a || 'Sí').trim().slice(0, 26),
          optB: (b || 'No').trim().slice(0, 26)
        };
      }
    }
    const tRaw = Number(sp.get('t'));
    const endRaw = Number(sp.get('end'));
    const startSec = Number.isFinite(tRaw) && tRaw > 0 ? Math.floor(tRaw) : null;
    const endSec = Number.isFinite(endRaw) && endRaw > 0 ? Math.floor(endRaw) : null;
    const hasBgVid = /^[A-Za-z0-9_-]{11}$/.test((sp.get('bgVid') || '').trim());
    return { voiceId, voiceAtSec, msg, marks, cuts, isTrailer, poll, startSec, endSec, hasBgVid };
  } catch {
    return { voiceId: '', voiceAtSec: null, msg: '', marks: [], cuts: [], isTrailer: false, poll: null, startSec: null, endSec: null, hasBgVid: false };
  }
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export const VoiceNoteBanner: React.FC = () => {
  const [remix, setRemix] = useState<SharedRemixState>(() => readRemixFromUrl());
  const [dismissed, setDismissed] = useState(false);
  const [pollVote, setPollVote] = useState<'A' | 'B' | null>(() => {
    try {
      const q = readRemixFromUrl().poll?.question;
      if (!q) return null;
      const saved = localStorage.getItem(`youapp_clip_poll_v1_${q}`);
      return saved === 'A' || saved === 'B' ? saved : null;
    } catch {
      return null;
    }
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [waitingForCue, setWaitingForCue] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const savedBgVolRef = useRef<number | null>(null);
  const cueTriggeredRef = useRef(false);
  const videoCurrentTime = usePlayerStore((s) => s.currentTime);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => {
      const next = readRemixFromUrl();
      setRemix((prev) => {
        const changed =
          prev.voiceId !== next.voiceId ||
          prev.voiceAtSec !== next.voiceAtSec ||
          prev.msg !== next.msg ||
          prev.marks.length !== next.marks.length ||
          prev.endSec !== next.endSec;
        if (changed) setDismissed(false);
        return changed ? next : prev;
      });
    };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const restoreBgVolume = () => {
    if (savedBgVolRef.current !== null) {
      setBackgroundAudioVolume(savedBgVolRef.current);
      savedBgVolRef.current = null;
    }
  };

  const duckBgVolume = () => {
    const bg = getBackgroundAudioState();
    if (bg.track && bg.volume > 8 && savedBgVolRef.current === null) {
      savedBgVolRef.current = bg.volume;
      setBackgroundAudioVolume(Math.max(5, Math.round(bg.volume * 0.25)));
    }
  };

  useEffect(() => {
    cueTriggeredRef.current = false;
    if (!remix.voiceId || dismissed) {
      setWaitingForCue(false);
      return;
    }
    // Si tiene momento exacto (?voiceAt=SEG), NO suena al principio: espera al segundo exacto del video
    if (remix.voiceAtSec && remix.voiceAtSec > 2) {
      setWaitingForCue(true);
      return () => {
        restoreBgVolume();
      };
    }
    setWaitingForCue(false);
    const audio = audioRef.current;
    if (!audio) return;

    const tryPlay = () => {
      void audio
        .play()
        .then(() => {
          setIsPlaying(true);
          duckBgVolume();
        })
        .catch(() => {
          // Queda listo para iniciar al tocar la burbuja si el navegador bloqueó autoplay
        });
    };
    const timer = window.setTimeout(tryPlay, 450);
    return () => {
      window.clearTimeout(timer);
      restoreBgVolume();
    };
  }, [remix.voiceId, remix.voiceAtSec, dismissed]);

  // Disparo sincronizado al segundo exacto del video donde se activó el micrófono (?voiceAt=)
  useEffect(() => {
    if (!remix.voiceId || !remix.voiceAtSec || dismissed || cueTriggeredRef.current) return;
    if (videoCurrentTime >= remix.voiceAtSec - 0.35 && videoCurrentTime <= remix.voiceAtSec + 12) {
      cueTriggeredRef.current = true;
      setWaitingForCue(false);
      const audio = audioRef.current;
      if (!audio) return;
      try {
        audio.currentTime = 0;
        void audio
          .play()
          .then(() => {
            setIsPlaying(true);
            duckBgVolume();
          })
          .catch(() => {
            // Queda listo para tocar si el navegador bloqueó autoplay
          });
      } catch {
        // ignore
      }
    }
  }, [videoCurrentTime, remix.voiceId, remix.voiceAtSec, dismissed]);

  const hasContent = Boolean(
    remix.voiceId || remix.msg || remix.marks.length > 0 || remix.cuts.length > 0 || remix.poll || remix.endSec
  );
  if (!hasContent || dismissed) return null;

  const src = remix.voiceId ? getVoicePublicUrl(remix.voiceId) : '';
  const pct = duration > 0 ? Math.min(100, Math.round((currentTime / duration) * 100)) : 0;

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      restoreBgVolume();
    } else {
      void audio
        .play()
        .then(() => {
          setIsPlaying(true);
          duckBgVolume();
        })
        .catch(() => {});
    }
  };

  const jumpToMarker = (sec: number) => {
    try {
      const api = usePlayerStore.getState().playerApi;
      if (api?.seekTo) {
        api.seekTo(sec);
        api.play?.();
      }
    } catch {
      // ignore
    }
  };

  const handleOpenRemixVersion = () => {
    if (typeof window === 'undefined') return;
    try {
      const u = new URL(window.location.href);
      u.searchParams.delete('voice');
      u.searchParams.delete('msg');
      const curBlock = usePlayerStore.getState().currentBlock;
      const curVid = curBlock?.contentItem?.providerId || curBlock?.contentItem?.id || '';
      const thumb =
        /^[A-Za-z0-9_-]{11}$/.test(curVid)
          ? `https://i.ytimg.com/vi/${curVid}/hqdefault.jpg`
          : curBlock?.contentItem?.thumbnail || undefined;
      openRemixEditor({
        videoId: curVid,
        title:
          curBlock?.contentItem?.title ||
          document.title.replace(/\s*[·|-]\s*YOUAPP.*$/i, '').trim() ||
          'YOUAPP TV',
        thumbnailUrl: thumb,
        url: u.toString()
      });
    } catch {
      // ignore
    }
  };

  return (
    <div className="yapp-vn-wrap" role="region" aria-label="Experiencia compartida de YOUAPP">
      {src && (
        <audio
          ref={audioRef}
          src={src}
          preload="auto"
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(0);
            restoreBgVolume();
          }}
          onPause={() => {
            setIsPlaying(false);
            restoreBgVolume();
          }}
        />
      )}

      <div className="yapp-vn-card">
        {/* DEDICATORIA / TITULAR PROPIO */}
        {remix.msg && (
          <div className="yapp-vn-msg-row">
            <MessageSquareQuote size={14} color="#38bdf8" style={{ flexShrink: 0 }} />
            <span className="yapp-vn-msg-text">«{remix.msg}»</span>
            {!remix.voiceId && (
              <button
                type="button"
                className="yapp-vn-close"
                onClick={() => setDismissed(true)}
                aria-label="Cerrar aviso"
              >
                <X size={13} />
              </button>
            )}
          </div>
        )}

        {/* MENSAJE DE AUDIO (solo aparece al llegar al momento exacto si tiene ?voiceAt=, con aviso sutil mientras espera) */}
        {remix.voiceId && waitingForCue && remix.voiceAtSec && !isPlaying ? (
          <div className="yapp-vn-audio-row">
            <button
              type="button"
              className="yapp-vn-play"
              onClick={() => {
                try {
                  const api = usePlayerStore.getState().playerApi as any;
                  if (typeof api?.seek === 'function') void api.seek(remix.voiceAtSec!);
                  else if (typeof api?.seekTo === 'function') void api.seekTo(remix.voiceAtSec!);
                } catch {
                  // ignore
                }
              }}
              title={`Ir al minuto ${formatClock(remix.voiceAtSec)} donde está el mensaje de voz`}
            >
              <Mic size={13} />
            </button>
            <div className="yapp-vn-mid">
              <span className="yapp-vn-label">
                Audio en <strong>{formatClock(remix.voiceAtSec)}</strong> · sonará ahí automáticamente
              </span>
            </div>
            <button
              type="button"
              className="yapp-vn-close"
              onClick={() => setDismissed(true)}
              aria-label="Cerrar aviso"
            >
              <X size={13} />
            </button>
          </div>
        ) : remix.voiceId && (
          <div className="yapp-vn-audio-row">
            <button
              type="button"
              className={`yapp-vn-play ${isPlaying ? 'is-playing' : ''}`}
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pausar mensaje de audio' : 'Escuchar mensaje de audio'}
              title={isPlaying ? 'Pausar mensaje de audio' : 'Escuchar mensaje de audio'}
            >
              {isPlaying ? <Pause size={14} fill="#ffffff" /> : <Play size={14} fill="#ffffff" />}
            </button>

            <div className="yapp-vn-body" onClick={togglePlay}>
              <div className="yapp-vn-head">
                <Mic size={12} color="#34d399" />
                <span>{isPlaying ? 'Escuchando mensaje de audio…' : 'Te dejaron un mensaje de audio'}</span>
                <span className="yapp-vn-time">
                  {formatClock(currentTime)}
                  {duration > 0 ? ` / ${formatClock(duration)}` : ''}
                </span>
              </div>
              <div className="yapp-vn-track">
                <div className="yapp-vn-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>

            <button
              type="button"
              className="yapp-vn-close"
              onClick={() => {
                audioRef.current?.pause();
                restoreBgVolume();
                setDismissed(true);
              }}
              aria-label="Cerrar mensaje de audio"
              title="Cerrar"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* ENCUESTA / REACCIÓN RÁPIDA PEGADA AL CLIP */}
        {remix.poll && (
          <div className="yapp-vn-poll-box">
            <div className="yapp-vn-poll-q">📊 {remix.poll.question}</div>
            <div className="yapp-vn-poll-opts">
              <button
                type="button"
                className={`yapp-vn-poll-btn ${pollVote === 'A' ? 'is-picked' : ''}`}
                onClick={() => {
                  setPollVote('A');
                  try {
                    localStorage.setItem(`youapp_clip_poll_v1_${remix.poll!.question}`, 'A');
                  } catch {
                    // ignore
                  }
                }}
              >
                {pollVote === 'A' ? '✓ ' : ''}
                {remix.poll.optA}
              </button>
              <button
                type="button"
                className={`yapp-vn-poll-btn ${pollVote === 'B' ? 'is-picked' : ''}`}
                onClick={() => {
                  setPollVote('B');
                  try {
                    localStorage.setItem(`youapp_clip_poll_v1_${remix.poll!.question}`, 'B');
                  } catch {
                    // ignore
                  }
                }}
              >
                {pollVote === 'B' ? '✓ ' : ''}
                {remix.poll.optB}
              </button>
              {pollVote && (
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `📊 Mi voto en «${remix.poll.question}»: ✅ ${
                      pollVote === 'A' ? remix.poll.optA : remix.poll.optB
                    }\n${typeof window !== 'undefined' ? window.location.href : ''}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="yapp-vn-poll-wa"
                >
                  Enviar voto a WhatsApp
                </a>
              )}
            </div>
          </div>
        )}

        {/* MARCADORES CLICKEABLES + YOU TRAILER / MULTI-ESCENA + CTA VIRAL «HACÉ TU VERSIÓN» */}
        <div className="yapp-vn-footer">
          {remix.isTrailer && remix.cuts.length >= 2 && (
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 800,
                padding: '3px 9px',
                borderRadius: 999,
                background: 'linear-gradient(135deg, #f59e0b, #ea580c)',
                color: '#ffffff'
              }}
            >
              🎬 YOU TRAILER · {formatClock(remix.cuts.reduce((a, c) => a + Math.max(0, c.end - c.start), 0))}
            </span>
          )}
          {remix.cuts.length >= 2 ? (
            remix.cuts.map((c, idx) => (
              <button
                key={`${c.start}-${c.end}-${idx}`}
                type="button"
                className="yapp-vn-clip-tag"
                onClick={() => jumpToMarker(c.start)}
                style={{ cursor: 'pointer' }}
                title={`Ver escena #${idx + 1}`}
              >
                🎬 #{idx + 1} {formatClock(c.start)}→{formatClock(c.end)}
              </button>
            ))
          ) : (
            remix.endSec && (
              <span className="yapp-vn-clip-tag">
                ✂️ Clip {formatClock(remix.startSec || 0)} → {formatClock(remix.endSec)}
              </span>
            )
          )}
          {(remix.isTrailer || remix.cuts.length >= 2 || remix.endSec) && (
            <button
              type="button"
              className="yapp-vn-mark-pill"
              onClick={() => {
                if (typeof window === 'undefined') return;
                const u = new URL(window.location.href);
                u.searchParams.delete('cuts');
                u.searchParams.delete('t');
                u.searchParams.delete('end');
                u.searchParams.delete('trailer');
                window.location.assign(u.toString());
              }}
              title="Salir del recorte y ver el video completo"
            >
              ▶ Ver completo
            </button>
          )}
          {remix.marks.map((m, i) => (
            <button
              key={`${m.sec}-${i}`}
              type="button"
              className="yapp-vn-mark-pill"
              onClick={() => jumpToMarker(m.sec)}
              title={`Saltar al ${formatClock(m.sec)}`}
            >
              <Bookmark size={11} />
              <strong>{formatClock(m.sec)}</strong>
              <span>{m.label}</span>
            </button>
          ))}
          <button
            type="button"
            className="yapp-vn-remix-btn"
            onClick={handleOpenRemixVersion}
            title="Cambiá la música, grabá tu audio o recortá otra escena y reenvialo"
          >
            <Sparkles size={11} />
            <span>Hacé tu versión</span>
          </button>
          {!remix.voiceId && !remix.msg && (
            <button
              type="button"
              className="yapp-vn-close"
              onClick={() => setDismissed(true)}
              aria-label="Cerrar"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      <style>{`
        .yapp-vn-wrap {
          position: fixed;
          top: 10px;
          left: 10px;
          right: 10px;
          z-index: 980;
          max-width: 460px;
          margin: 0 auto;
          pointer-events: auto;
        }
        .yapp-vn-card {
          display: flex;
          flex-direction: column;
          gap: 7px;
          padding: 9px 12px;
          border-radius: 18px;
          background: rgba(8, 12, 22, 0.94);
          border: 1px solid rgba(56, 189, 248, 0.42);
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.52);
          backdrop-filter: blur(20px) saturate(180%);
          -webkit-backdrop-filter: blur(20px) saturate(180%);
          color: #f8fafc;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif;
        }
        .yapp-vn-msg-row {
          display: flex;
          align-items: center;
          gap: 7px;
        }
        .yapp-vn-msg-text {
          flex: 1;
          font-size: 12.5px;
          font-weight: 700;
          color: #f0f9ff;
          line-height: 1.3;
        }
        .yapp-vn-audio-row {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .yapp-vn-play {
          width: 34px;
          height: 34px;
          border-radius: 999px;
          border: 0;
          background: linear-gradient(135deg, #10b981, #059669);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .yapp-vn-play.is-playing {
          background: linear-gradient(135deg, #0ea5e9, #0284c7);
        }
        .yapp-vn-body {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 5px;
          cursor: pointer;
        }
        .yapp-vn-head {
          display: flex;
          align-items: center;
          gap: 5px;
          font-size: 11.5px;
          font-weight: 700;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .yapp-vn-time {
          margin-left: auto;
          font-size: 10.5px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
          color: rgba(226, 232, 240, 0.76);
        }
        .yapp-vn-track {
          height: 4px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.16);
          overflow: hidden;
        }
        .yapp-vn-fill {
          height: 100%;
          border-radius: 999px;
          background: linear-gradient(90deg, #34d399, #38bdf8);
          transition: width 0.15s linear;
        }
        .yapp-vn-poll-box {
          display: flex;
          flex-direction: column;
          gap: 6px;
          padding: 7px 9px;
          border-radius: 12px;
          background: rgba(16, 185, 129, 0.1);
          border: 1px solid rgba(52, 211, 153, 0.32);
        }
        .yapp-vn-poll-q {
          font-size: 12px;
          font-weight: 750;
          color: #ecfdf5;
        }
        .yapp-vn-poll-opts {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .yapp-vn-poll-btn {
          flex: 1;
          min-width: 90px;
          padding: 6px 10px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
        }
        .yapp-vn-poll-btn.is-picked {
          background: linear-gradient(135deg, #10b981, #059669);
          border-color: #34d399;
        }
        .yapp-vn-poll-wa {
          width: 100%;
          text-align: center;
          padding: 5px 10px;
          border-radius: 10px;
          background: rgba(34, 197, 94, 0.22);
          border: 1px solid rgba(74, 222, 128, 0.45);
          color: #bbf7d0;
          font-size: 11px;
          font-weight: 750;
          text-decoration: none;
        }
        .yapp-vn-footer {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .yapp-vn-clip-tag {
          font-size: 10.5px;
          font-weight: 700;
          padding: 3px 8px;
          border-radius: 999px;
          background: rgba(251, 191, 36, 0.16);
          border: 1px solid rgba(251, 191, 36, 0.4);
          color: #fde68a;
        }
        .yapp-vn-mark-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 8px;
          border-radius: 999px;
          border: 1px solid rgba(56, 189, 248, 0.4);
          background: rgba(56, 189, 248, 0.14);
          color: #e0f2fe;
          font-size: 10.5px;
          cursor: pointer;
        }
        .yapp-vn-mark-pill:hover {
          background: rgba(56, 189, 248, 0.28);
        }
        .yapp-vn-remix-btn {
          margin-left: auto;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px 10px;
          border-radius: 999px;
          border: 0;
          background: linear-gradient(135deg, #38bdf8, #818cf8);
          color: #ffffff;
          font-size: 10.5px;
          font-weight: 750;
          cursor: pointer;
        }
        .yapp-vn-close {
          width: 24px;
          height: 24px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #e2e8f0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
      `}</style>
    </div>
  );
};
