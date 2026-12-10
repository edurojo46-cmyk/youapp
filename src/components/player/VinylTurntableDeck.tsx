import React, { useEffect, useRef, useState } from 'react';
import { Disc3, Pause, Play, RotateCcw, RotateCw, SkipBack, SkipForward, Volume2, VolumeX, X } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';

export interface VinylTurntableDeckProps {
  title: string;
  artist?: string;
  thumbnailUrl?: string;
  vaultLabel?: string;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  headerSlot?: React.ReactNode;
  footerSlot?: React.ReactNode;
}

/**
 * Componente 100 % aislado: Bandeja Tocadiscos Vinilo (33⅓ RPM) para YOUAPP TV.
 * - No modifica el reproductor de YouTube ni el store de señales.
 * - Solo lee `isPlaying`, `currentTime`, `duration` y llama a `playerApi.play()/pause()`.
 * - Incluye generador opcional de crujido suave analógico (Web Audio, US$ 0) con limpieza total al cerrar.
 */
export const VinylTurntableDeck: React.FC<VinylTurntableDeckProps> = ({
  title,
  artist,
  thumbnailUrl,
  vaultLabel,
  onPrev,
  onNext,
  onClose,
  headerSlot,
  footerSlot
}) => {
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const playerApi = usePlayerStore((s) => s.playerApi);

  const [crackleOn, setCrackleOn] = useState(false);
  const [scrubPreviewSec, setScrubPreviewSec] = useState<number | null>(null);
  const [scrubDeltaSec, setScrubDeltaSec] = useState<number>(0);

  const discElRef = useRef<HTMLDivElement | null>(null);
  const discAngleRef = useRef<number>(0);
  const draggingRef = useRef<boolean>(false);
  const movedDegRef = useRef<number>(0);
  const lastPointerAngleRef = useRef<number>(0);
  const scrubStartTimeRef = useRef<number>(0);
  const scrubTargetSecRef = useRef<number>(0);
  const lastSeekSentAtRef = useRef<number>(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const crackleGainRef = useRef<GainNode | null>(null);
  const crackleTimerRef = useRef<number | null>(null);

  const stopCrackleEngine = () => {
    if (crackleTimerRef.current !== null) {
      window.clearInterval(crackleTimerRef.current);
      crackleTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // ignore
      }
      audioCtxRef.current = null;
      crackleGainRef.current = null;
    }
  };

  useEffect(() => {
    if (!crackleOn || !isPlaying) {
      stopCrackleEngine();
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.035; // crujido sutil de vinilo, nunca invasivo
      masterGain.connect(ctx.destination);
      crackleGainRef.current = masterGain;

      // Suave piso analógico filtrado (bandpass cálido)
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const out = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        const rand = Math.random();
        // Mezcla de piso analógico ultra suave + micro-pops espaciados
        out[i] = rand > 0.99935 ? (Math.random() * 2 - 1) * 0.75 : (Math.random() * 2 - 1) * 0.04;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 2600;
      filter.Q.value = 0.7;

      noise.connect(filter);
      filter.connect(masterGain);
      noise.start();
    } catch {
      // ignore if audio context blocked
    }
    return () => {
      stopCrackleEngine();
    };
  }, [crackleOn, isPlaying]);

  useEffect(() => {
    return () => stopCrackleEngine();
  }, []);

  const handleTogglePlay = () => {
    try {
      if (isPlaying) {
        playerApi?.pause?.();
      } else {
        playerApi?.play?.();
      }
    } catch {
      // ignore
    }
  };

  const handleSeekTo = (targetSec: number) => {
    try {
      const safeSec = Math.max(0, duration > 0 ? Math.min(duration - 1, targetSec) : targetSec);
      const api = playerApi as unknown as { seek?: (t: number) => void; seekTo?: (t: number) => void } | null;
      if (typeof api?.seek === 'function') api.seek(safeSec);
      else if (typeof api?.seekTo === 'function') api.seekTo(safeSec);
    } catch {
      // ignore
    }
  };

  // Giro suave real a 33⅓ RPM (200°/s) controlado por rAF para permitir frenar y girar con el dedo 1:1
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      if (isPlaying && !draggingRef.current) {
        discAngleRef.current = (discAngleRef.current + 150 * dt) % 360;
        if (discElRef.current) {
          discElRef.current.style.transform = `rotate(${discAngleRef.current.toFixed(2)}deg)`;
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const getPointerAngleDeg = (clientX: number, clientY: number): number => {
    const el = discElRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
  };

  const handleDiscPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    draggingRef.current = true;
    movedDegRef.current = 0;
    lastPointerAngleRef.current = getPointerAngleDeg(e.clientX, e.clientY);
    scrubStartTimeRef.current = currentTime || 0;
    scrubTargetSecRef.current = currentTime || 0;
    setScrubDeltaSec(0);
  };

  const handleDiscPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const nextAngle = getPointerAngleDeg(e.clientX, e.clientY);
    let delta = nextAngle - lastPointerAngleRef.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    lastPointerAngleRef.current = nextAngle;

    movedDegRef.current += Math.abs(delta);
    discAngleRef.current = (discAngleRef.current + delta) % 360;
    if (discElRef.current) {
      discElRef.current.style.transform = `rotate(${discAngleRef.current.toFixed(2)}deg)`;
    }

    // 1 vuelta completa (360°) = 24 s (horario adelanta, antihorario retrocede)
    const secPerDeg = duration > 1800 ? 60 / 360 : 24 / 360;
    const rawTarget = scrubTargetSecRef.current + delta * secPerDeg;
    const clampedTarget = Math.max(0, duration > 0 ? Math.min(duration - 1, rawTarget) : rawTarget);
    scrubTargetSecRef.current = clampedTarget;

    if (movedDegRef.current >= 8) {
      setScrubPreviewSec(clampedTarget);
      setScrubDeltaSec(Math.round(clampedTarget - scrubStartTimeRef.current));
      const now = performance.now();
      if (now - lastSeekSentAtRef.current > 240) {
        lastSeekSentAtRef.current = now;
        handleSeekTo(clampedTarget);
      }
    }
  };

  const handleDiscPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (movedDegRef.current < 8) {
      // Toque corto sin girar → Play / Pausa
      handleTogglePlay();
    } else {
      // Al soltar tras girar el disco → aplicar seek final exacto
      handleSeekTo(scrubTargetSecRef.current);
    }
    setScrubPreviewSec(null);
    setScrubDeltaSec(0);
  };

  const displayTime = scrubPreviewSec !== null ? scrubPreviewSec : currentTime;
  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (displayTime / duration) * 100)) : 0;

  const tonearmDeg = isPlaying || scrubPreviewSec !== null ? 22 + (progressPct / 100) * 14 : 0;

  const fmtTime = (sec: number) => {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  };

  return (
    <section className="yv-deck-shell" aria-label="Modo Vinilo · Tocadiscos YOUAPP">
      <div className="yv-deck-top">
        <span className="yv-deck-pill">
          <Disc3 size={12} color="#7dd3fc" />
          <span>{vaultLabel ? `${vaultLabel} · Modo Vinilo` : 'Modo Vinilo · 33⅓ RPM'}</span>
        </span>
        <div className="yv-deck-top-actions">
          <button
            type="button"
            className={`yv-deck-chip ${crackleOn ? 'is-on' : ''}`}
            onClick={() => setCrackleOn((v) => !v)}
            title={crackleOn ? 'Apagar sonido suave de púa' : 'Activar crujido analógico suave de vinilo'}
            aria-pressed={crackleOn}
          >
            {crackleOn ? <Volume2 size={12} /> : <VolumeX size={12} />}
            <span>Púa</span>
          </button>
          <button
            type="button"
            className="yv-deck-close"
            onClick={onClose}
            aria-label="Cerrar Modo Vinilo"
            title="Cerrar Modo Vinilo"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {headerSlot && (
        <div style={{ marginBottom: 10 }}>
          {headerSlot}
        </div>
      )}

      {/* BANDEJA TOCADISCOS — GIRÁ EL DISCO CON EL DEDO O MOUSE PARA ADELANTAR / RETROCEDER */}
      <div className="yv-platter-stage">
        <div
          ref={discElRef}
          role="slider"
          tabIndex={0}
          aria-label="Girar disco de vinilo para adelantar o retroceder"
          aria-valuemin={0}
          aria-valuemax={Math.max(1, Math.floor(duration || 100))}
          aria-valuenow={Math.floor(displayTime || 0)}
          className={`yv-vinyl-disc ${scrubPreviewSec !== null ? 'is-scrubbing' : ''}`}
          onPointerDown={handleDiscPointerDown}
          onPointerMove={handleDiscPointerMove}
          onPointerUp={handleDiscPointerUp}
          onPointerCancel={handleDiscPointerUp}
          title="Girá el disco en círculo para adelantar o retroceder · Tocá para pausar"
        >
          {/* Surcos realistas + brillo diagonal */}
          <span className="yv-vinyl-grooves" aria-hidden="true" />
          <span className="yv-vinyl-sheen" aria-hidden="true" />

          {/* Etiqueta central con portada del tema */}
          <span className="yv-vinyl-label">
            {thumbnailUrl ? (
              <img src={thumbnailUrl} alt="" className="yv-vinyl-label-img" draggable={false} />
            ) : (
              <span className="yv-vinyl-label-fallback">YOUAPP</span>
            )}
            <span className="yv-vinyl-spindle" aria-hidden="true" />
          </span>
        </div>

        {scrubPreviewSec !== null && (
          <div className="yv-scrub-hud" aria-live="polite">
            {scrubDeltaSec >= 0 ? `+${scrubDeltaSec}s` : `${scrubDeltaSec}s`} · {fmtTime(scrubPreviewSec)}
          </div>
        )}

        {/* Brazo / púa metálica sincronizada con Play / Pausa y avance del disco */}
        <div
          className={`yv-tonearm ${isPlaying ? 'is-engaged' : 'is-parked'}`}
          style={{ transform: `rotate(${tonearmDeg.toFixed(1)}deg)` }}
          aria-hidden="true"
        >
          <div className="yv-tonearm-base" />
          <div className="yv-tonearm-rod">
            <div className="yv-tonearm-head" />
          </div>
        </div>
      </div>

      {/* BARRA DE INFO + PROGRESO INTERACTIVO + CONTROLES */}
      <div className="yv-deck-footer">
        <div className="yv-track-meta">
          <strong className="yv-track-title">{title || 'Reproduciendo en YOUAPP'}</strong>
          {artist ? <span className="yv-track-artist">{artist}</span> : null}
        </div>

        <div className="yv-progress-row">
          <span className="yv-time-mono">{fmtTime(displayTime)}</span>
          <div className="yv-progress-wrap">
            <div className="yv-progress-track" aria-hidden="true">
              <div className="yv-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
            <input
              type="range"
              className="yv-progress-range"
              min={0}
              max={duration > 0 ? Math.floor(duration) : 100}
              step={1}
              value={duration > 0 ? Math.min(Math.floor(duration), Math.floor(displayTime || 0)) : 0}
              disabled={duration <= 0}
              onChange={(e) => handleSeekTo(Number(e.target.value))}
              aria-label="Adelantar o retroceder en el tema"
            />
          </div>
          <span className="yv-time-mono">{duration > 0 ? fmtTime(duration) : '--:--'}</span>
        </div>

        <div className="yv-controls-row">
          <button
            type="button"
            className="yv-ctrl-btn"
            onClick={onPrev}
            aria-label="Tema anterior"
            title="Tema anterior"
          >
            <SkipBack size={16} />
          </button>
          <button
            type="button"
            className="yv-ctrl-btn yv-seek-btn"
            onClick={() => handleSeekTo((currentTime || 0) - 10)}
            aria-label="Retroceder 10 segundos"
            title="Retroceder 10 s"
          >
            <RotateCcw size={14} />
            <span>10</span>
          </button>
          <button
            type="button"
            className="yv-ctrl-btn is-primary"
            onClick={handleTogglePlay}
            aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
            title={isPlaying ? 'Pausar' : 'Reproducir'}
          >
            {isPlaying ? <Pause size={18} /> : <Play size={18} style={{ marginLeft: 2 }} />}
          </button>
          <button
            type="button"
            className="yv-ctrl-btn yv-seek-btn"
            onClick={() => handleSeekTo((currentTime || 0) + 10)}
            aria-label="Adelantar 10 segundos"
            title="Adelantar 10 s"
          >
            <RotateCw size={14} />
            <span>10</span>
          </button>
          <button
            type="button"
            className="yv-ctrl-btn"
            onClick={onNext}
            aria-label="Siguiente tema"
            title="Siguiente tema"
          >
            <SkipForward size={16} />
          </button>
        </div>

        {footerSlot && (
          <div
            style={{
              marginTop: 12,
              paddingTop: 10,
              borderTop: '1px solid rgba(255, 255, 255, 0.1)'
            }}
          >
            {footerSlot}
          </div>
        )}
      </div>

      <style>{`
        .yv-deck-shell {
          margin: 10px 0 12px;
          padding: 14px 16px 16px;
          border-radius: 22px;
          background:
            radial-gradient(circle at 50% 24%, rgba(56, 189, 248, 0.12), transparent 58%),
            linear-gradient(160deg, rgba(12, 16, 26, 0.94) 0%, rgba(18, 22, 34, 0.92) 100%);
          border: 1px solid rgba(255, 255, 255, 0.13);
          box-shadow:
            0 16px 38px rgba(0, 0, 0, 0.48),
            inset 0 1px 0 rgba(255, 255, 255, 0.16);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          color: #f8fafc;
        }
        .yv-deck-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 12px;
        }
        .yv-deck-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 4px 10px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(125, 211, 252, 0.25);
          font-size: 11px;
          font-weight: 700;
          color: #e0f2fe;
          letter-spacing: 0.01em;
        }
        .yv-deck-top-actions {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .yv-deck-chip {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 26px;
          padding: 0 10px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.06);
          color: rgba(226, 232, 240, 0.85);
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }
        .yv-deck-chip.is-on {
          border-color: rgba(251, 191, 36, 0.6);
          background: rgba(251, 191, 36, 0.18);
          color: #fde68a;
        }
        .yv-deck-close {
          width: 26px;
          height: 26px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: rgba(226, 232, 240, 0.82);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .yv-platter-stage {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 10px 0 14px;
          min-height: 218px;
        }
        .yv-vinyl-disc {
          position: relative;
          width: 196px;
          height: 196px;
          border-radius: 50%;
          border: 2px solid rgba(255, 255, 255, 0.12);
          padding: 0;
          cursor: grab;
          touch-action: none;
          user-select: none;
          -webkit-user-select: none;
          background:
            radial-gradient(circle at center, #090b10 0%, #11141c 38%, #07090d 100%);
          box-shadow:
            0 18px 34px rgba(0, 0, 0, 0.65),
            0 0 0 6px rgba(255, 255, 255, 0.03),
            inset 0 0 24px rgba(0, 0, 0, 0.9);
          display: flex;
          align-items: center;
          justify-content: center;
          will-change: transform;
        }
        .yv-vinyl-disc.is-scrubbing {
          cursor: grabbing;
          box-shadow:
            0 18px 36px rgba(0, 0, 0, 0.72),
            0 0 0 4px rgba(56, 189, 248, 0.35),
            inset 0 0 24px rgba(0, 0, 0, 0.9);
        }
        .yv-scrub-hud {
          position: absolute;
          bottom: 4px;
          left: 50%;
          transform: translateX(-50%);
          padding: 3px 10px;
          border-radius: 999px;
          background: rgba(2, 6, 23, 0.88);
          border: 1px solid rgba(56, 189, 248, 0.5);
          color: #e0f2fe;
          font-size: 11px;
          font-weight: 800;
          font-variant-numeric: tabular-nums;
          pointer-events: none;
          z-index: 6;
          white-space: nowrap;
        }
        .yv-vinyl-grooves {
          position: absolute;
          inset: 6px;
          border-radius: 50%;
          background: repeating-radial-gradient(
            circle at center,
            rgba(255, 255, 255, 0.055) 0px,
            rgba(255, 255, 255, 0.055) 1px,
            transparent 1px,
            transparent 3.5px
          );
          pointer-events: none;
        }
        .yv-vinyl-sheen {
          position: absolute;
          inset: 0;
          border-radius: 50%;
          background: conic-gradient(
            from 25deg,
            transparent 0deg,
            rgba(255, 255, 255, 0.14) 24deg,
            transparent 58deg,
            transparent 185deg,
            rgba(125, 211, 252, 0.12) 210deg,
            transparent 245deg
          );
          pointer-events: none;
        }
        .yv-vinyl-label {
          position: relative;
          width: 72px;
          height: 72px;
          border-radius: 50%;
          overflow: hidden;
          border: 2px solid rgba(251, 191, 36, 0.55);
          background: linear-gradient(135deg, #f59e0b, #0284c7);
          box-shadow: 0 0 0 3px rgba(0, 0, 0, 0.75);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 2;
        }
        .yv-vinyl-label-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .yv-vinyl-label-fallback {
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 0.08em;
          color: #ffffff;
        }
        .yv-vinyl-spindle {
          position: absolute;
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: radial-gradient(circle at 35% 35%, #f8fafc, #64748b);
          border: 1px solid rgba(0, 0, 0, 0.7);
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.8);
        }
        .yv-tonearm {
          position: absolute;
          top: 14px;
          right: calc(50% - 122px);
          width: 34px;
          height: 132px;
          pointer-events: none;
          transform-origin: 17px 17px;
          transition: transform 0.65s cubic-bezier(0.22, 1, 0.36, 1);
          z-index: 4;
        }
        .yv-tonearm.is-parked {
          transform: rotate(0deg);
        }
        .yv-tonearm.is-engaged {
          transform: rotate(23deg);
        }
        .yv-tonearm-base {
          width: 30px;
          height: 30px;
          border-radius: 50%;
          margin: 2px auto 0;
          background: radial-gradient(circle at 35% 35%, #e2e8f0, #475569 70%, #1e293b);
          border: 1px solid rgba(255, 255, 255, 0.32);
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.6);
        }
        .yv-tonearm-rod {
          position: relative;
          width: 4px;
          height: 92px;
          margin: -4px auto 0;
          border-radius: 999px;
          background: linear-gradient(90deg, #94a3b8, #f8fafc 50%, #64748b);
          box-shadow: 0 3px 8px rgba(0, 0, 0, 0.55);
        }
        .yv-tonearm-head {
          position: absolute;
          bottom: -8px;
          left: -5px;
          width: 14px;
          height: 22px;
          border-radius: 4px;
          background: linear-gradient(160deg, #334155, #0f172a);
          border: 1px solid rgba(226, 232, 240, 0.45);
          transform: rotate(16deg);
        }
        .yv-deck-footer {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .yv-track-meta {
          text-align: center;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .yv-track-title {
          font-size: 13.5px;
          font-weight: 700;
          color: #f8fafc;
          display: -webkit-box;
          -webkit-line-clamp: 1;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .yv-track-artist {
          font-size: 11.5px;
          color: rgba(148, 163, 184, 0.92);
        }
        .yv-progress-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .yv-time-mono {
          font-size: 10.5px;
          font-variant-numeric: tabular-nums;
          color: rgba(148, 163, 184, 0.85);
          min-width: 34px;
          text-align: center;
        }
        .yv-progress-wrap {
          position: relative;
          flex: 1;
          height: 22px;
          display: flex;
          align-items: center;
        }
        .yv-progress-track {
          width: 100%;
          height: 5px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.14);
          overflow: hidden;
        }
        .yv-progress-range {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          margin: 0;
          opacity: 0;
          cursor: pointer;
        }
        .yv-progress-fill {
          height: 100%;
          border-radius: 999px;
          background: linear-gradient(90deg, #38bdf8 0%, #f59e0b 100%);
          transition: width 0.25s linear;
        }
        .yv-controls-row {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
        }
        .yv-seek-btn {
          width: auto;
          padding: 0 10px;
          border-radius: 999px;
          gap: 3px;
          font-size: 11px;
          font-weight: 700;
        }
        .yv-ctrl-btn {
          width: 38px;
          height: 38px;
          border-radius: 50%;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.07);
          color: #f8fafc;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: transform 0.14s ease, background 0.16s ease;
        }
        .yv-ctrl-btn:active {
          transform: scale(0.94);
        }
        .yv-ctrl-btn.is-primary {
          width: 44px;
          height: 44px;
          border-color: rgba(125, 211, 252, 0.55);
          background: linear-gradient(135deg, rgba(14, 165, 233, 0.88), rgba(2, 132, 199, 0.88));
          box-shadow: 0 6px 18px rgba(14, 165, 233, 0.35);
        }
        @keyframes yvSpin33 {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </section>
  );
};
