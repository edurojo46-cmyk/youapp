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
  const gestureRef = useRef<{
    x: number;
    y: number;
    lastX: number;
    lastY: number;
    t: number;
    axis: 'none' | 'h' | 'v';
    source: 'touch' | 'mouse';
  } | null>(null);

  const canSwipe = Boolean(enabled && (onNext || onPrevious));

  const triggerTurn = (dir: 'next' | 'prev') => {
    if (dir === 'next' && onNext) {
      setTurnAnim((prev) => ({ dir: 'next', nonce: (prev?.nonce || 0) + 1 }));
      onNext();
      setIndicator('next');
      window.setTimeout(() => setIndicator(null), 820);
      window.setTimeout(() => setTurnAnim(null), 380);
    } else if (dir === 'prev' && onPrevious) {
      setTurnAnim((prev) => ({ dir: 'prev', nonce: (prev?.nonce || 0) + 1 }));
      onPrevious();
      setIndicator('prev');
      window.setTimeout(() => setIndicator(null), 820);
      window.setTimeout(() => setTurnAnim(null), 380);
    }
  };

  const finishGesture = (endX: number, endY: number) => {
    const g = gestureRef.current;
    gestureRef.current = null;
    setDragX(0);
    if (!g) return;

    const dx = endX - g.x;
    const dy = endY - g.y;
    const dt = Math.max(1, Date.now() - g.t);
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    // Respuesta liviana: flick rápido (>= 22px) o arrastre suave (>= 32px)
    const isQuickFlick = absX >= 22 && dt < 280 && absX >= absY * 0.85;
    const isGentleDrag = absX >= 32 && absX >= absY * 0.9;

    if (g.axis !== 'v' && (isQuickFlick || isGentleDrag)) {
      triggerTurn(dx < 0 ? 'next' : 'prev');
    } else if (absX < 12 && absY < 12 && dt < 340 && onTapPlayPause) {
      onTapPlayPause();
    }
  };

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
              ? `perspective(1000px) translateX(${(dragX * 0.72).toFixed(1)}px) rotateY(${(-dragX * 0.16).toFixed(1)}deg) scale(${(1 - Math.min(0.06, Math.abs(dragX) / 1200)).toFixed(3)})`
              : undefined,
          transition: dragX !== 0 ? 'none' : undefined
        }}
      >
        {children}

        {canSwipe && (
          <div
            className="yapp-spts-layer"
            aria-hidden="true"
            onTouchStart={(e) => {
              const t = e.touches[0];
              if (!t) return;
              gestureRef.current = {
                x: t.clientX,
                y: t.clientY,
                lastX: t.clientX,
                lastY: t.clientY,
                t: Date.now(),
                axis: 'none',
                source: 'touch'
              };
              setDragX(0);
            }}
            onTouchMove={(e) => {
              const g = gestureRef.current;
              const t = e.touches[0];
              if (!g || g.source !== 'touch' || !t) return;
              g.lastX = t.clientX;
              g.lastY = t.clientY;
              const dx = t.clientX - g.x;
              const dy = t.clientY - g.y;
              if (g.axis === 'none' && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
                g.axis = Math.abs(dx) >= Math.abs(dy) * 0.85 ? 'h' : 'v';
              }
              if (g.axis === 'h') {
                setDragX(Math.max(-165, Math.min(165, dx)));
              }
            }}
            onTouchEnd={(e) => {
              const g = gestureRef.current;
              if (!g || g.source !== 'touch') return;
              const t = e.changedTouches[0];
              finishGesture(t ? t.clientX : g.lastX, t ? t.clientY : g.lastY);
            }}
            onTouchCancel={() => {
              const g = gestureRef.current;
              if (!g || g.source !== 'touch') return;
              // Incluso si el navegador cancela al final del gesto, respetamos si ya hubo swipe horizontal claro
              finishGesture(g.lastX, g.lastY);
            }}
            onMouseDown={(e) => {
              if (e.button !== 0) return;
              gestureRef.current = {
                x: e.clientX,
                y: e.clientY,
                lastX: e.clientX,
                lastY: e.clientY,
                t: Date.now(),
                axis: 'none',
                source: 'mouse'
              };
              setDragX(0);
            }}
            onMouseMove={(e) => {
              const g = gestureRef.current;
              if (!g || g.source !== 'mouse') return;
              g.lastX = e.clientX;
              g.lastY = e.clientY;
              const dx = e.clientX - g.x;
              const dy = e.clientY - g.y;
              if (g.axis === 'none' && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
                g.axis = Math.abs(dx) >= Math.abs(dy) * 0.85 ? 'h' : 'v';
              }
              if (g.axis === 'h') {
                setDragX(Math.max(-165, Math.min(165, dx)));
              }
            }}
            onMouseUp={(e) => {
              const g = gestureRef.current;
              if (!g || g.source !== 'mouse') return;
              finishGesture(e.clientX, e.clientY);
            }}
            onMouseLeave={() => {
              const g = gestureRef.current;
              if (!g || g.source !== 'mouse') return;
              finishGesture(g.lastX, g.lastY);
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
          transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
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
          animation: yappSptsNext 0.36s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .yapp-spts-inner.is-turn-prev {
          transform-origin: right center;
          animation: yappSptsPrev 0.36s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        @keyframes yappSptsNext {
          0% { opacity: 0.42; transform: perspective(1000px) translateX(28%) rotateY(-20deg) scale(0.95); }
          100% { opacity: 1; transform: perspective(1000px) translateX(0) rotateY(0deg) scale(1); }
        }
        @keyframes yappSptsPrev {
          0% { opacity: 0.42; transform: perspective(1000px) translateX(-28%) rotateY(20deg) scale(0.95); }
          100% { opacity: 1; transform: perspective(1000px) translateX(0) rotateY(0deg) scale(1); }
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
          user-select: none;
          -webkit-user-select: none;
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
            rgba(255, 255, 255, 0.24) 45%,
            rgba(0, 0, 0, 0.28) 55%,
            transparent 100%
          );
        }
        .yapp-spts-sheen.is-next { animation: yappSptsSheenNext 0.36s ease-out forwards; }
        .yapp-spts-sheen.is-prev { animation: yappSptsSheenPrev 0.36s ease-out forwards; }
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
