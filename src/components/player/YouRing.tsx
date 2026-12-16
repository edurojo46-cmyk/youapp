import React from 'react';
import { Play, Pause, SkipForward, SkipBack } from 'lucide-react';

interface YouRingProps {
  playing: boolean;
  signalProgress: number; // 0 to 100
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSurprise: () => void;
  onDirector: () => void;
  isMosaic?: boolean;
  onExitMosaic?: () => void;
}

export function YouRing({
  playing,
  onPlayPause,
  onNext,
  onPrevious,
  isMosaic = false,
  onExitMosaic
}: YouRingProps) {
  return (
    <div className="you-silver-overlay" aria-label="Controles de reproducción">
      <div className="you-silver-row">
        <button
          type="button"
          className="you-silver-side-btn"
          onClick={(e) => {
            e.stopPropagation();
            onPrevious();
          }}
          aria-label="Anterior"
          title="Anterior"
        >
          <SkipBack size={18} strokeWidth={2.2} fill="currentColor" />
        </button>

        <button
          type="button"
          className="you-silver-play-btn"
          onClick={(e) => {
            e.stopPropagation();
            onPlayPause();
          }}
          aria-label={playing ? 'Pausar' : 'Reproducir'}
          title={playing ? 'Pausar' : 'Reproducir'}
        >
          {playing ? (
            <Pause size={26} strokeWidth={2.2} color="#0f172a" fill="#0f172a" />
          ) : (
            <Play size={26} strokeWidth={2.2} color="#0f172a" fill="#0f172a" style={{ marginLeft: 3 }} />
          )}
        </button>

        <button
          type="button"
          className="you-silver-side-btn"
          onClick={(e) => {
            e.stopPropagation();
            onNext();
          }}
          aria-label="Siguiente"
          title="Siguiente"
        >
          <SkipForward size={18} strokeWidth={2.2} fill="currentColor" />
        </button>
      </div>

      {isMosaic && onExitMosaic && (
        <button
          type="button"
          className="you-silver-exit-mosaic"
          onClick={(e) => {
            e.stopPropagation();
            onExitMosaic();
          }}
        >
          Salir Mosaico
        </button>
      )}

      <style>{`
        .you-silver-overlay {
          position: absolute;
          inset: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 14px;
          pointer-events: none;
          z-index: 20;
        }

        .you-silver-row {
          display: inline-flex;
          align-items: center;
          gap: 20px;
          pointer-events: auto;
        }

        .you-silver-play-btn {
          width: 62px;
          height: 62px;
          border-radius: 50%;
          border: 1.5px solid rgba(255, 255, 255, 0.85);
          background: linear-gradient(145deg, #ffffff 0%, #e2e8f0 46%, #94a3b8 100%);
          box-shadow:
            inset 0 2px 3px rgba(255, 255, 255, 0.9),
            inset 0 -3px 6px rgba(15, 23, 42, 0.28),
            0 10px 28px rgba(0, 0, 0, 0.48),
            0 0 18px rgba(226, 232, 240, 0.35);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: transform 0.16s ease, box-shadow 0.18s ease, filter 0.16s ease;
        }

        .you-silver-play-btn:hover {
          transform: scale(1.06);
          filter: brightness(1.04);
          box-shadow:
            inset 0 2px 3px rgba(255, 255, 255, 0.95),
            inset 0 -3px 6px rgba(15, 23, 42, 0.25),
            0 12px 32px rgba(0, 0, 0, 0.54),
            0 0 24px rgba(241, 245, 249, 0.5);
        }

        .you-silver-play-btn:active {
          transform: scale(0.94);
        }

        .you-silver-side-btn {
          width: 42px;
          height: 42px;
          border-radius: 50%;
          border: 1px solid rgba(226, 232, 240, 0.42);
          background: rgba(15, 23, 42, 0.56);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          color: #f1f5f9;
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.28),
            0 6px 18px rgba(0, 0, 0, 0.42);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: transform 0.15s ease, background 0.16s ease, border-color 0.16s ease;
        }

        .you-silver-side-btn:hover {
          transform: scale(1.08);
          background: rgba(30, 41, 59, 0.78);
          border-color: rgba(248, 250, 252, 0.75);
        }

        .you-silver-side-btn:active {
          transform: scale(0.94);
        }

        .you-silver-exit-mosaic {
          pointer-events: auto;
          padding: 5px 12px;
          border-radius: 999px;
          border: 1px solid rgba(226, 232, 240, 0.4);
          background: rgba(15, 23, 42, 0.74);
          backdrop-filter: blur(10px);
          color: #f8fafc;
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
        }
      `}</style>
    </div>
  );
}
