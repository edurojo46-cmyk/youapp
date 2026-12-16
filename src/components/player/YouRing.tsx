import React, { useId } from 'react';
import { SkipForward, SkipBack } from 'lucide-react';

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
  const uid = useId().replace(/:/g, '');
  const metalId = `you-to-metal-${uid}`;
  const ringId = `you-to-ring-${uid}`;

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
          className="you-orbital-play-btn"
          onClick={(e) => {
            e.stopPropagation();
            onPlayPause();
          }}
          aria-label={playing ? 'Pausar' : 'Reproducir'}
          title={playing ? 'Pausar' : 'Reproducir'}
        >
          <svg
            className="you-orbital-svg"
            viewBox="0 0 144 100"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={metalId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#3b475c" />
                <stop offset="45%" stopColor="#1b2330" />
                <stop offset="76%" stopColor="#0f1520" />
                <stop offset="100%" stopColor="#283447" />
              </linearGradient>
              <linearGradient id={ringId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.95" />
                <stop offset="50%" stopColor="#ffffff" stopOpacity="1" />
                <stop offset="100%" stopColor="#7dd3fc" stopOpacity="0.72" />
              </linearGradient>
            </defs>

            {/* Aro orbital trasero */}
            <g transform="rotate(-26 72 50)">
              <path
                d="M 14 50 A 58 21 0 0 1 130 50"
                fill="none"
                stroke={`url(#${ringId})`}
                strokeWidth="2.2"
                strokeOpacity="0.72"
                strokeLinecap="round"
              />
              <path
                d="M 18 50 A 54 18 0 0 1 126 50"
                fill="none"
                stroke="#bae6fd"
                strokeWidth="0.9"
                strokeOpacity="0.45"
              />
            </g>

            {playing ? (
              <>
                <rect
                  x="46"
                  y="18"
                  width="19"
                  height="64"
                  rx="6"
                  fill={`url(#${metalId})`}
                  stroke="#93c5fd"
                  strokeWidth="2.2"
                />
                <rect
                  x="79"
                  y="18"
                  width="19"
                  height="64"
                  rx="6"
                  fill={`url(#${metalId})`}
                  stroke="#93c5fd"
                  strokeWidth="2.2"
                />
                <line
                  x1="51"
                  y1="26"
                  x2="51"
                  y2="74"
                  stroke="#e0f2fe"
                  strokeOpacity="0.58"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                <line
                  x1="84"
                  y1="26"
                  x2="84"
                  y2="74"
                  stroke="#e0f2fe"
                  strokeOpacity="0.58"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </>
            ) : (
              <>
                <path
                  d="M47 16 C47 11 52 8 56 11 L106 44 C110 47 110 53 106 56 L56 89 C52 92 47 89 47 84 Z"
                  fill={`url(#${metalId})`}
                  stroke="#bae6fd"
                  strokeWidth="2.3"
                  strokeLinejoin="round"
                />
                <path
                  d="M53 26 L53 74 M62 21 L92 41 M62 79 L92 59"
                  stroke="#7dd3fc"
                  strokeOpacity="0.68"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  fill="none"
                />
              </>
            )}

            {/* Aro orbital delantero (efecto 3D) */}
            <g transform="rotate(-26 72 50)">
              <path
                d="M 130 50 A 58 21 0 0 1 14 50"
                fill="none"
                stroke={`url(#${ringId})`}
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M 122 54 A 52 17 0 0 1 26 55"
                fill="none"
                stroke="#ffffff"
                strokeWidth="1.1"
                strokeOpacity="0.65"
                strokeLinecap="round"
              />
            </g>
          </svg>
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
          gap: 14px;
          pointer-events: auto;
        }

        .you-orbital-play-btn {
          background: transparent;
          border: none;
          padding: 0;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          transition: transform 0.16s ease, filter 0.18s ease;
        }

        .you-orbital-svg {
          width: 104px;
          height: 72px;
          overflow: visible;
          filter:
            drop-shadow(0 0 10px rgba(125, 211, 252, 0.56))
            drop-shadow(0 10px 20px rgba(0, 0, 0, 0.68));
          transition: filter 0.18s ease;
        }

        .you-orbital-play-btn:hover {
          transform: scale(1.06);
        }

        .you-orbital-play-btn:hover .you-orbital-svg {
          filter:
            drop-shadow(0 0 14px rgba(186, 230, 253, 0.78))
            drop-shadow(0 12px 24px rgba(0, 0, 0, 0.72));
        }

        .you-orbital-play-btn:active {
          transform: scale(0.93);
        }

        .you-silver-side-btn {
          width: 42px;
          height: 42px;
          border-radius: 50%;
          border: 1px solid rgba(125, 211, 252, 0.36);
          background: rgba(8, 15, 30, 0.58);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          color: #e0f2fe;
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.24),
            0 6px 18px rgba(0, 0, 0, 0.45);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: transform 0.15s ease, background 0.16s ease, border-color 0.16s ease;
        }

        .you-silver-side-btn:hover {
          transform: scale(1.08);
          background: rgba(15, 23, 42, 0.8);
          border-color: rgba(186, 230, 253, 0.78);
        }

        .you-silver-side-btn:active {
          transform: scale(0.94);
        }

        @media (max-width: 480px) {
          .you-silver-row {
            gap: 10px;
          }
          .you-orbital-svg {
            width: 90px;
            height: 62px;
          }
          .you-silver-side-btn {
            width: 38px;
            height: 38px;
          }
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
