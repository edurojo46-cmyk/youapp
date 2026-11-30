import React, { useRef, useState } from 'react';

export interface SwipePageTurnStageProps {
  children: React.ReactNode;
  enabled?: boolean;
  onNext?: () => void;
  onPrevious?: () => void;
  onTapPlayPause?: () => void;
  nextLabel?: string;
  prevLabel?: string;
  className?: string;
}

export const SwipePageTurnStage: React.FC<SwipePageTurnStageProps> = ({
  children,
  enabled = true,
  onNext,
  onPrevious,
  onTapPlayPause,
  nextLabel = '⏭ Siguiente',
  prevLabel = '⏮ Anterior',
  className = ''
}) => {
  const [dragX, setDragX] = useState(0);
  const [turnAnim, setTurnAnim] = useState<{ dir: 'next' | 'prev'; nonce: number } | null>(null);
  const [indicator, setIndicator] = useState<'next' | 'prev' | null>(null);
  const startRef = useRef<{ x: number; y: number; t: number } | null>(null);

  const canSwipe = Boolean(enabled && (onNext || onPrevious));

  return (
    <div className={`yapp-spts-root ${className}`}>
      <div
        key={`spts-${turnAnim?.nonce || 0}`}
        className={`yapp-spts-inner ${
          turnAnim?.dir === 'next'
            ? 'is-turn-next'
            : turnAnim?.dir === 'prev'
              ? 'is-turn-prev'
              : ''
        }`}
        style={{
          transform:
            dragX !== 0
              ? `perspective(1100px) translateX(${(dragX * 0.42).toFixed(1)}px) rotateY(${(-dragX * 0.14).toFixed(1)}deg) scale(${(1 - Math.min(0.05, Math.abs(dragX) / 1400)).toFixed(3)})`
              : undefined,
          transition: dragX !== 0 ? 'none' : undefined
        }}
      >
        {children}

        {canSwipe && (
          <div
            className="yapp-spts-layer"
            aria-hidden="true"
            onPointerDown={(e) => {
              if (e.button !== 0 && e.pointerType === 'mouse') return;
              startRef.current = { x: e.clientX, y: e.clientY, t: Date.now() };
              setDragX(0);
            }}
            onPointerMove={(e) => {
              const start = startRef.current;
              if (!start) return;
              const dx = e.clientX - start.x;
              const dy = e.clientY - start.y;
              if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
                setDragX(Math.max(-90, Math.min(90, dx)));
              }
            }}
            onPointerUp={(e) => {
              const start = startRef.current;
              startRef.current = null;
              setDragX(0);
              if (!start) return;
              const dx = e.clientX - start.x;
              const dy = e.clientY - start.y;
              const dt = Date.now() - start.t;
              if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.25) {
                const dir: 'next' | 'prev' = dx < 0 ? 'next' : 'prev';
                if (dir === 'next' && onNext) {
                  setTurnAnim((prev) => ({ dir: 'next', nonce: (prev?.nonce || 0) + 1 }));
                  onNext();
                  setIndicator('next');
                  window.setTimeout(() => setIndicator(null), 900);
                  window.setTimeout(() => setTurnAnim(null), 480);
                } else if (dir === 'prev' && onPrevious) {
                  setTurnAnim((prev) => ({ dir: 'prev', nonce: (prev?.nonce || 0) + 1 }));
                  onPrevious();
                  setIndicator('prev');
                  window.setTimeout(() => setIndicator(null), 900);
                  window.setTimeout(() => setTurnAnim(null), 480);
                }
              } else if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && dt < 360 && onTapPlayPause) {
                onTapPlayPause();
              }
            }}
            onPointerCancel={() => {
              startRef.current = null;
              setDragX(0);
            }}
          />
        )}

        {turnAnim && (
          <div
            key={`spts-sheen-${turnAnim.nonce}`}
            className={`yapp-spts-sheen is-${turnAnim.dir}`}
            aria-hidden="true"
          />
        )}

        {indicator && (
          <div className="yapp-spts-toast" aria-live="polite">
            {indicator === 'next' ? nextLabel : prevLabel}
          </div>
        )}
      </div>

      <style>{`
        .yapp-spts-root {
          position: relative;
          width: 100%;
          height: 100%;
          overflow: hidden;
        }
        .yapp-spts-inner {
          position: relative;
          width: 100%;
          height: 100%;
          transform-style: preserve-3d;
          will-change: transform, opacity;
          transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .yapp-spts-inner > iframe,
        .yapp-spts-inner > video {
          width: 100%;
          height: 100%;
          border: 0;
          display: block;
        }
        .yapp-spts-inner.is-turn-next {
          transform-origin: left center;
          animation: yappSptsNext 0.44s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .yapp-spts-inner.is-turn-prev {
          transform-origin: right center;
          animation: yappSptsPrev 0.44s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        @keyframes yappSptsNext {
          0% { opacity: 0.38; transform: perspective(1100px) translateX(26%) rotateY(-22deg) scale(0.94); }
          100% { opacity: 1; transform: perspective(1100px) translateX(0) rotateY(0deg) scale(1); }
        }
        @keyframes yappSptsPrev {
          0% { opacity: 0.38; transform: perspective(1100px) translateX(-26%) rotateY(22deg) scale(0.94); }
          100% { opacity: 1; transform: perspective(1100px) translateX(0) rotateY(0deg) scale(1); }
        }
        .yapp-spts-layer {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          bottom: 52px;
          z-index: 6;
          background: transparent;
          touch-action: pan-y;
          cursor: grab;
        }
        .yapp-spts-layer:active { cursor: grabbing; }
        .yapp-spts-sheen {
          position: absolute;
          inset: 0;
          z-index: 14;
          pointer-events: none;
          background: linear-gradient(
            90deg,
            transparent 0%,
            rgba(255, 255, 255, 0.22) 45%,
            rgba(0, 0, 0, 0.32) 55%,
            transparent 100%
          );
        }
        .yapp-spts-sheen.is-next { animation: yappSptsSheenNext 0.44s ease-out forwards; }
        .yapp-spts-sheen.is-prev { animation: yappSptsSheenPrev 0.44s ease-out forwards; }
        @keyframes yappSptsSheenNext {
          0% { transform: translateX(100%); opacity: 0.9; }
          100% { transform: translateX(-100%); opacity: 0; }
        }
        @keyframes yappSptsSheenPrev {
          0% { transform: translateX(-100%); opacity: 0.9; }
          100% { transform: translateX(100%); opacity: 0; }
        }
        .yapp-spts-toast {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          z-index: 18;
          padding: 8px 16px;
          border-radius: 999px;
          background: rgba(10, 14, 24, 0.84);
          border: 1px solid rgba(100, 210, 255, 0.55);
          color: #ffffff;
          font-size: 13px;
          font-weight: 760;
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          pointer-events: none;
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
        }
      `}</style>
    </div>
  );
};
