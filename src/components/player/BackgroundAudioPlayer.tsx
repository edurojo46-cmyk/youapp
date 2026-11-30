import React, { useEffect, useRef, useState } from 'react';
import { Music2, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';

export interface BackgroundAudioTrack {
  videoId: string;
  title: string;
  author?: string;
}

const BG_AUDIO_EVENT = 'youapp:bg-audio-change';
let currentBgTrack: BackgroundAudioTrack | null = null;

function notifyBgAudioListeners() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(BG_AUDIO_EVENT));
  }
}

export function getBackgroundAudioTrack(): BackgroundAudioTrack | null {
  return currentBgTrack;
}

export function setBackgroundAudioTrack(track: BackgroundAudioTrack | null): void {
  currentBgTrack = track && /^[A-Za-z0-9_-]{11}$/.test(track.videoId) ? track : null;
  notifyBgAudioListeners();
}

export function stopBackgroundAudio(): void {
  currentBgTrack = null;
  notifyBgAudioListeners();
}

export function subscribeBackgroundAudio(
  cb: (track: BackgroundAudioTrack | null) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb(currentBgTrack);
  window.addEventListener(BG_AUDIO_EVENT, handler);
  return () => window.removeEventListener(BG_AUDIO_EVENT, handler);
}

export const BackgroundAudioPlayer: React.FC = () => {
  const [track, setTrack] = useState<BackgroundAudioTrack | null>(() => getBackgroundAudioTrack());
  const [volume, setVolume] = useState<number>(22);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const volumeRef = useRef<number>(22);
  const mutedRef = useRef<boolean>(false);

  useEffect(() => {
    volumeRef.current = volume;
    mutedRef.current = isMuted;
  }, [volume, isMuted]);

  useEffect(() => {
    return subscribeBackgroundAudio((next) => {
      setTrack(next);
      if (next) {
        setIsPlaying(true);
        setIsMuted(false);
      }
    });
  }, []);

  const postYtCommand = (func: string, args: unknown[] = []) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        'https://www.youtube.com'
      );
    } catch {
      // ignore cross-origin postMessage errors
    }
  };

  const trackVideoId = track?.videoId || '';

  // Aplica el volumen suave inicial apenas carga el iframe de YouTube
  useEffect(() => {
    if (!trackVideoId) return;
    const applyInitialVolume = () => {
      postYtCommand('unMute');
      postYtCommand('setVolume', [mutedRef.current ? 0 : volumeRef.current]);
      postYtCommand('playVideo');
    };
    const t1 = window.setTimeout(applyInitialVolume, 900);
    const t2 = window.setTimeout(applyInitialVolume, 2200);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [trackVideoId]);

  useEffect(() => {
    if (!trackVideoId) return;
    postYtCommand('setVolume', [isMuted ? 0 : volume]);
  }, [volume, isMuted, trackVideoId]);

  if (!track) return null;

  const originParam =
    typeof window !== 'undefined' ? `&origin=${encodeURIComponent(window.location.origin)}` : '';
  const iframeSrc = `https://www.youtube.com/embed/${track.videoId}?autoplay=1&enablejsapi=1&controls=0&rel=0&playsinline=1&loop=1&playlist=${track.videoId}${originParam}`;

  const handleTogglePlay = () => {
    if (isPlaying) {
      postYtCommand('pauseVideo');
      setIsPlaying(false);
    } else {
      postYtCommand('playVideo');
      postYtCommand('setVolume', [isMuted ? 0 : volume]);
      setIsPlaying(true);
    }
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    postYtCommand('setVolume', [next ? 0 : volume]);
  };

  return (
    <div className="yapp-bga-wrap" role="region" aria-label="Música en segundo plano">
      <iframe
        ref={iframeRef}
        key={track.videoId}
        src={iframeSrc}
        title={`Música en segundo plano: ${track.title}`}
        allow="autoplay; encrypted-media"
        className="yapp-bga-iframe"
      />

      <div className="yapp-bga-pill">
        <span className={`yapp-bga-dot ${isPlaying && !isMuted ? 'is-live' : ''}`} aria-hidden="true" />
        <Music2 size={14} color="#64d2ff" style={{ flexShrink: 0 }} />

        <button
          type="button"
          className="yapp-bga-btn"
          onClick={handleTogglePlay}
          title={isPlaying ? 'Pausar música en segundo plano' : 'Reanudar música en segundo plano'}
          aria-label={isPlaying ? 'Pausar música en segundo plano' : 'Reanudar música en segundo plano'}
        >
          {isPlaying ? <Pause size={13} /> : <Play size={13} />}
        </button>

        <button
          type="button"
          className="yapp-bga-btn"
          onClick={handleToggleMute}
          title={isMuted ? 'Activar música en segundo plano' : 'Silenciar música en segundo plano'}
          aria-label={isMuted ? 'Activar música en segundo plano' : 'Silenciar música en segundo plano'}
        >
          {isMuted || volume === 0 ? <VolumeX size={13} /> : <Volume2 size={13} />}
        </button>

        <input
          type="range"
          min={0}
          max={100}
          value={isMuted ? 0 : volume}
          onChange={(e) => {
            const val = Number(e.target.value);
            setVolume(val);
            if (val > 0 && isMuted) setIsMuted(false);
          }}
          className="yapp-bga-slider"
          aria-label="Volumen de música en segundo plano"
          title={`Volumen de música en segundo plano: ${volume}%`}
        />

        <span className="yapp-bga-pct" aria-hidden="true">
          {isMuted ? '0%' : `${volume}%`}
        </span>

        <button
          type="button"
          className="yapp-bga-btn yapp-bga-close"
          onClick={() => stopBackgroundAudio()}
          title="Quitar música en segundo plano"
          aria-label="Quitar música en segundo plano"
        >
          <X size={13} />
        </button>
      </div>

      <style>{`
        .yapp-bga-wrap {
          position: fixed;
          left: 12px;
          bottom: 74px;
          z-index: 950;
          width: 310px;
          max-width: calc(100vw - 24px);
          pointer-events: auto;
        }
        .yapp-bga-iframe {
          position: fixed;
          width: 2px;
          height: 2px;
          left: -9999px;
          top: -9999px;
          opacity: 0.001;
          pointer-events: none;
          border: 0;
        }
        .yapp-bga-pill {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          box-sizing: border-box;
          padding: 8px 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.24);
          background: rgba(8, 10, 16, 0.9);
          backdrop-filter: blur(20px) saturate(180%);
          -webkit-backdrop-filter: blur(20px) saturate(180%);
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
          color: #f5f5f7;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif;
        }
        .yapp-bga-dot {
          width: 9px;
          height: 9px;
          border-radius: 999px;
          background: #0b0d12;
          border: 1.5px solid rgba(255, 255, 255, 0.72);
          flex-shrink: 0;
        }
        .yapp-bga-dot.is-live {
          box-shadow: 0 0 0 2px rgba(100, 210, 255, 0.35), 0 0 8px rgba(100, 210, 255, 0.8);
        }
        .yapp-bga-btn {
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
        .yapp-bga-btn:hover {
          background: rgba(255, 255, 255, 0.18);
        }
        .yapp-bga-close:hover {
          background: rgba(239, 68, 68, 0.3);
          border-color: rgba(239, 68, 68, 0.6);
        }
        .yapp-bga-slider {
          flex: 1;
          min-width: 120px;
          height: 6px;
          accent-color: #64d2ff;
          cursor: pointer;
        }
        .yapp-bga-pct {
          font-size: 11px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          color: rgba(226, 232, 240, 0.85);
          min-width: 28px;
          text-align: right;
          flex-shrink: 0;
        }
        @media (max-width: 640px) {
          .yapp-bga-wrap {
            left: 10px;
            right: 10px;
            width: auto;
            max-width: none;
            bottom: 66px;
          }
          .yapp-bga-slider {
            min-width: 150px;
            height: 8px;
          }
        }
      `}</style>
    </div>
  );
};
