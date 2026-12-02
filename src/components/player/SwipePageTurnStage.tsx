import React, { useEffect, useRef, useState } from 'react';
import { usePlayerStore } from '../../store/usePlayerStore';
import {
  getActiveSubtitleEntry,
  VIDEO_SUBTITLE_CHANGED_EVENT,
  type VideoSubtitleEntry
} from '../../lib/tv/videoSubtitleStore';

export interface SwipePageTurnStageProps {
  children: React.ReactNode;
  enabled?: boolean;
  onNext?: () => void;
  onPrevious?: () => void;
  onTapPlayPause?: () => void;
  nextLabel?: string;
  prevLabel?: string;
  className?: string;
  showSpeedRail?: boolean;
}

type SpeedRate = 1 | 2 | 4 | 16;
const SPEED_OPTIONS: Array<{ rate: 2 | 4 | 16; label: string }> = [
  { rate: 2, label: 'x2' },
  { rate: 4, label: 'x4' },
  { rate: 16, label: 'x16' }
];

export const SwipePageTurnStage: React.FC<SwipePageTurnStageProps> = ({
  children,
  enabled = true,
  onNext,
  onPrevious,
  onTapPlayPause,
  nextLabel = '⏭ Siguiente',
  prevLabel = '⏮ Anterior',
  className = '',
  showSpeedRail = false
}) => {
  const [dragX, setDragX] = useState(0);
  const [turnAnim, setTurnAnim] = useState<{ dir: 'next' | 'prev'; nonce: number } | null>(null);
  const [indicator, setIndicator] = useState<string | null>(null);
  const [speedRate, setSpeedRate] = useState<SpeedRate>(1);
  const [subtitleEntry, setSubtitleEntry] = useState<VideoSubtitleEntry | null>(() =>
    getActiveSubtitleEntry()
  );

  useEffect(() => {
    const syncSub = () => setSubtitleEntry(getActiveSubtitleEntry());
    syncSub();
    window.addEventListener(VIDEO_SUBTITLE_CHANGED_EVENT, syncSub);
    return () => window.removeEventListener(VIDEO_SUBTITLE_CHANGED_EVENT, syncSub);
  }, []);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const turboTimerRef = useRef<number | null>(null);
  const turboCursorRef = useRef<number | null>(null);
  const lastTouchEndAtRef = useRef<number>(0);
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
  const hasOverlayInteraction = canSwipe || Boolean(onTapPlayPause);

  const postYtToChildIframes = (func: string, args: unknown[] = []) => {
    const root = rootRef.current;
    if (!root) return;
    const iframes = root.querySelectorAll('iframe');
    const payload = JSON.stringify({ event: 'command', func, args });
    iframes.forEach((ifr) => {
      try {
        ifr.contentWindow?.postMessage(payload, '*');
      } catch {
        // ignore cross-origin postMessage errors
      }
    });
  };

  const applySpeedToMedia = (rate: SpeedRate) => {
    if (turboTimerRef.current) {
      window.clearInterval(turboTimerRef.current);
      turboTimerRef.current = null;
    }
    turboCursorRef.current = null;

    const root = rootRef.current;
    const nativeVideos = root ? Array.from(root.querySelectorAll('video')) : [];
    for (const v of nativeVideos) {
      try {
        v.playbackRate = rate;
      } catch {
        // ignore unsupported rate
      }
    }

    // YouTube soporta nativamente hasta 2x; para 4x y 16x combinamos 2x + salto turbo fluido
    const ytNativeRate = rate === 1 ? 1 : 2;
    postYtToChildIframes('setPlaybackRate', [ytNativeRate]);

    if (nativeVideos.length === 0 && (rate === 4 || rate === 16)) {
      const extraJumpPerHalfSec = rate === 4 ? 1 : 7;
      turboTimerRef.current = window.setInterval(() => {
        const st = usePlayerStore.getState();
        const baseTime =
          turboCursorRef.current !== null && Math.abs(turboCursorRef.current - st.currentTime) < 12
            ? Math.max(turboCursorRef.current, st.currentTime)
            : st.currentTime;
        const nextSec = baseTime + extraJumpPerHalfSec + 1;
        if (st.duration > 0 && nextSec >= st.duration - 1) {
          setSpeedRate(1);
          return;
        }
        turboCursorRef.current = nextSec;
        if (st.playerApi?.seek) {
          void st.playerApi.seek(nextSec);
        } else {
          postYtToChildIframes('seekTo', [nextSec, true]);
        }
      }, 500);
    }
  };

  useEffect(() => {
    applySpeedToMedia(speedRate);
    return () => {
      if (turboTimerRef.current) {
        window.clearInterval(turboTimerRef.current);
        turboTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speedRate]);

  const handleToggleSpeed = (target: 2 | 4 | 16) => {
    const next: SpeedRate = speedRate === target ? 1 : target;
    setSpeedRate(next);
    setIndicator(next === 1 ? '▶ Velocidad normal (1x)' : `⚡ Velocidad x${next}`);
    window.setTimeout(() => setIndicator(null), 850);
  };

  const triggerTurn = (dir: 'next' | 'prev') => {
    if (speedRate !== 1) setSpeedRate(1);
    if (dir === 'next' && onNext) {
      setTurnAnim((prev) => ({ dir: 'next', nonce: (prev?.nonce || 0) + 1 }));
      onNext();
      setIndicator(nextLabel);
      window.setTimeout(() => setIndicator(null), 820);
      window.setTimeout(() => setTurnAnim(null), 380);
    } else if (dir === 'prev' && onPrevious) {
      setTurnAnim((prev) => ({ dir: 'prev', nonce: (prev?.nonce || 0) + 1 }));
      onPrevious();
      setIndicator(prevLabel);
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

    const isQuickFlick = absX >= 22 && dt < 280 && absX >= absY * 0.85;
    const isGentleDrag = absX >= 32 && absX >= absY * 0.9;

    if (canSwipe && g.axis !== 'v' && (isQuickFlick || isGentleDrag)) {
      triggerTurn(dx < 0 ? 'next' : 'prev');
    } else if (absX < 16 && absY < 16 && dt < 380 && onTapPlayPause) {
      onTapPlayPause();
    }
  };

  return (
    <div ref={rootRef} className={`yapp-spts-root ${className}`}>
      <div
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

        {hasOverlayInteraction && (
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
              if (!canSwipe) return;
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
              lastTouchEndAtRef.current = Date.now();
              const t = e.changedTouches[0];
              finishGesture(t ? t.clientX : g.lastX, t ? t.clientY : g.lastY);
            }}
            onTouchCancel={() => {
              const g = gestureRef.current;
              if (!g || g.source !== 'touch') return;
              lastTouchEndAtRef.current = Date.now();
              finishGesture(g.lastX, g.lastY);
            }}
            onMouseDown={(e) => {
              if (e.button !== 0) return;
              // Ignorar eventos sintéticos de mouse que disparan los celulares tras un tap táctil
              if (Date.now() - lastTouchEndAtRef.current < 750) return;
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
              if (Date.now() - lastTouchEndAtRef.current < 750) return;
              const g = gestureRef.current;
              if (!g || g.source !== 'mouse') return;
              g.lastX = e.clientX;
              g.lastY = e.clientY;
              if (!canSwipe) return;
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
              if (Date.now() - lastTouchEndAtRef.current < 750) return;
              const g = gestureRef.current;
              if (!g || g.source !== 'mouse') return;
              finishGesture(e.clientX, e.clientY);
            }}
            onMouseLeave={() => {
              if (Date.now() - lastTouchEndAtRef.current < 750) return;
              const g = gestureRef.current;
              if (!g || g.source !== 'mouse') return;
              finishGesture(g.lastX, g.lastY);
            }}
          />
        )}

        {/* CONTROLES DE VELOCIDAD A LA DERECHA (x2 · x4 · x16) */}
        {showSpeedRail && (
          <div
            className="yapp-spts-speed-rail"
            role="group"
            aria-label="Velocidad del video"
            onTouchStart={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {SPEED_OPTIONS.map((opt) => {
              const isActive = speedRate === opt.rate;
              return (
                <button
                  key={opt.rate}
                  type="button"
                  className={`yapp-spts-speed-btn ${isActive ? 'active' : ''}`}
                  aria-pressed={isActive}
                  title={isActive ? 'Volver a velocidad normal (1x)' : `Acelerar video a ${opt.label}`}
                  onClick={() => handleToggleSpeed(opt.rate)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        {turnAnim && (
          <div
            key={`spts-sheen-${turnAnim.nonce}`}
            className={`yapp-spts-sheen is-${turnAnim.dir}`}
            aria-hidden="true"
          />
        )}

        {subtitleEntry && (
          <div className="yapp-spts-subtitle" aria-live="polite">
            {subtitleEntry.url ? (
              <a
                href={subtitleEntry.url}
                target="_blank"
                rel="noopener noreferrer"
                className="yapp-spts-subtitle-link"
                onClick={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <span>{subtitleEntry.text}</span>
                <em aria-hidden="true">↗</em>
              </a>
            ) : (
              <span>{subtitleEntry.text}</span>
            )}
          </div>
        )}

        {indicator && (
          <div className="yapp-spts-toast" aria-live="polite">
            {indicator}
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
        .yapp-spts-speed-rail {
          position: absolute;
          right: 8px;
          top: 50%;
          transform: translateY(-50%);
          z-index: 12;
          display: flex;
          flex-direction: column;
          gap: 5px;
        }
        .yapp-spts-speed-btn {
          min-width: 34px;
          height: 24px;
          padding: 0 7px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.28);
          background: rgba(10, 14, 24, 0.56);
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          color: rgba(255, 255, 255, 0.9);
          font-size: 10.5px;
          font-weight: 800;
          letter-spacing: -0.02em;
          cursor: pointer;
          transition: transform 0.14s ease, background 0.14s ease, border-color 0.14s ease;
        }
        .yapp-spts-speed-btn:hover {
          background: rgba(10, 132, 255, 0.36);
          border-color: rgba(100, 210, 255, 0.72);
          transform: scale(1.06);
        }
        .yapp-spts-speed-btn.active {
          background: linear-gradient(135deg, #0071e3, #0a84ff);
          border-color: #ffffff;
          color: #ffffff;
          box-shadow: 0 2px 12px rgba(10, 132, 255, 0.7);
        }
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
        .yapp-spts-subtitle {
          position: absolute;
          left: 14px;
          right: 14px;
          bottom: 54px;
          z-index: 15;
          display: flex;
          justify-content: center;
          pointer-events: none;
        }
        .yapp-spts-subtitle span,
        .yapp-spts-subtitle-link {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          max-width: 92%;
          padding: 5px 13px;
          border-radius: 8px;
          background: rgba(6, 10, 18, 0.74);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          color: #ffffff;
          font-size: clamp(13px, 2.2vw, 17px);
          font-weight: 700;
          line-height: 1.35;
          text-align: center;
          letter-spacing: 0.01em;
          text-shadow: 0 2px 6px rgba(0, 0, 0, 0.85);
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
          text-decoration: none;
        }
        .yapp-spts-subtitle-link {
          pointer-events: auto;
          cursor: pointer;
          border: 1px solid rgba(100, 210, 255, 0.5);
          transition: background 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
        }
        .yapp-spts-subtitle-link:hover {
          background: rgba(10, 132, 255, 0.72);
          border-color: rgba(186, 230, 253, 0.9);
          transform: translateY(-1px);
        }
        .yapp-spts-subtitle-link em {
          font-style: normal;
          font-size: 0.88em;
          color: #7dd3fc;
        }
        .yapp-spts-subtitle-link span {
          display: inline;
          padding: 0;
          background: transparent;
          backdrop-filter: none;
          -webkit-backdrop-filter: none;
          box-shadow: none;
          border-radius: 0;
          max-width: none;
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
