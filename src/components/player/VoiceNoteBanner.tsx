import React, { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play, X } from 'lucide-react';
import {
  getBackgroundAudioState,
  setBackgroundAudioVolume
} from './BackgroundAudioPlayer';

const VOICE_ID_RE = /^v_[a-f0-9]{12}\.(webm|m4a|ogg|mp3|wav)$/i;
const DEFAULT_SUPABASE_URL = 'https://jtnurafmngaxdwlzpvxv.supabase.co';

function getVoicePublicUrl(voiceId: string): string {
  const base = String(
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SUPABASE_URL ||
      DEFAULT_SUPABASE_URL
  )
    .trim()
    .replace(/\/+$/, '');
  return `${base}/storage/v1/object/public/youapp-voice-notes/${encodeURIComponent(voiceId)}`;
}

function readVoiceParamFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = (new URLSearchParams(window.location.search).get('voice') || '').trim();
    return VOICE_ID_RE.test(raw) ? raw : '';
  } catch {
    return '';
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
  const [voiceId, setVoiceId] = useState<string>(() => readVoiceParamFromUrl());
  const [dismissed, setDismissed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const savedBgVolRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => {
      const next = readVoiceParamFromUrl();
      if (next && next !== voiceId) {
        setVoiceId(next);
        setDismissed(false);
      }
    };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, [voiceId]);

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
    if (!voiceId || dismissed) return;
    const audio = audioRef.current;
    if (!audio) return;

    // Intentar autoplay al abrir el enlace compartido
    const tryPlay = () => {
      void audio
        .play()
        .then(() => {
          setIsPlaying(true);
          duckBgVolume();
        })
        .catch(() => {
          // Si el navegador exige gesto del usuario, queda listo para reproducir al tocar la burbuja
        });
    };
    const timer = window.setTimeout(tryPlay, 450);
    return () => {
      window.clearTimeout(timer);
      restoreBgVolume();
    };
  }, [voiceId, dismissed]);

  if (!voiceId || dismissed) return null;

  const src = getVoicePublicUrl(voiceId);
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

  return (
    <div className="yapp-vn-wrap" role="region" aria-label="Mensaje de audio compartido">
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

      <div className="yapp-vn-pill">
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

      <style>{`
        .yapp-vn-wrap {
          position: fixed;
          top: 12px;
          left: 12px;
          right: 12px;
          z-index: 980;
          max-width: 420px;
          margin: 0 auto;
          pointer-events: auto;
        }
        .yapp-vn-pill {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 8px 11px;
          border-radius: 999px;
          background: rgba(8, 12, 22, 0.94);
          border: 1px solid rgba(52, 211, 153, 0.5);
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.48), 0 0 0 1px rgba(52, 211, 153, 0.14);
          backdrop-filter: blur(20px) saturate(180%);
          -webkit-backdrop-filter: blur(20px) saturate(180%);
          color: #f8fafc;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif;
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
        .yapp-vn-close {
          width: 26px;
          height: 26px;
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
