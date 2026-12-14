import React from 'react';
import { Mic, Play } from 'lucide-react';

export interface HomeVinylHeroDeckProps {
  listening: boolean;
  busy: boolean;
  launchingWave: boolean;
  voiceLevel: number;
  onToggleMic: () => void;
  onLaunchWave: () => void;
}

/**
 * Hero protagonista 100 % aislado para Inicio (`/`):
 * - Disco de vinilo interactivo grande (33⅓ RPM) con surcos realistas y brillo diagonal.
 * - Tocar el disco exterior lanza al instante una Onda nueva en Mi Señal.
 * - En el centro del vinilo vive el micrófono azul de ATLAS (voz reactiva).
 * - Cero dependencias externas; totalmente reversible sin tocar lógica de Home.
 */
export const HomeVinylHeroDeck: React.FC<HomeVinylHeroDeckProps> = ({
  listening,
  busy,
  launchingWave,
  voiceLevel,
  onToggleMic,
  onLaunchWave
}) => {
  const isActiveSpin = listening || busy || launchingWave;

  return (
    <div className="hvh-stage" aria-label="Disco interactivo YOUAPP y micrófono ATLAS">
      {/* Resplandor ambiental suave detrás del vinilo */}
      <div
        className={`hvh-aura ${listening ? 'is-listening' : ''} ${busy || launchingWave ? 'is-busy' : ''}`}
        aria-hidden="true"
      />

      {/* Disco de vinilo grande interactivo (tocar el anillo negro lanza una Onda) */}
      <div
        role="button"
        tabIndex={0}
        className={`hvh-vinyl-disc ${isActiveSpin ? 'is-active' : ''}`}
        onClick={() => {
          if (busy || launchingWave) return;
          onLaunchWave();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (!busy && !launchingWave) onLaunchWave();
          }
        }}
        aria-label="Tocá el disco de vinilo para lanzar una onda nueva"
        title="Tocá el disco para lanzar una Onda · Tocá el centro azul para hablar con ATLAS"
      >
        {/* Surcos realistas + reflejo satinado giratorio */}
        <span className="hvh-grooves" aria-hidden="true" />
        <span className="hvh-sheen" aria-hidden="true" />

        {/* Etiqueta sutil en el borde superior/inferior del disco */}
        <span className="hvh-rim-hint is-top" aria-hidden="true">
          YOUAPP · 33⅓ RPM
        </span>
        <span className="hvh-rim-hint is-bottom" aria-hidden="true">
          <Play size={9} fill="currentColor" />
          <span>{launchingWave ? 'LANZANDO ONDA…' : 'TOCÁ EL DISCO · ONDA'}</span>
        </span>

        {/* CENTRO DEL VINILO: MICRÓFONO AZUL DE ATLAS */}
        <button
          type="button"
          className={`hvh-center-mic ${listening ? 'is-listening' : ''} ${busy ? 'is-busy' : ''}`}
          style={{ ['--voice-level' as any]: listening ? voiceLevel.toFixed(3) : '0' }}
          onClick={(e) => {
            e.stopPropagation();
            onToggleMic();
          }}
          aria-label={
            listening
              ? 'Dejar de escuchar a ATLAS'
              : 'Hablar con ATLAS por el micrófono azul'
          }
          title="Tocá el micrófono azul para pedirle a ATLAS una onda, artista, cine o noticias"
        >
          <span className="hvh-mic-ring" aria-hidden="true" />
          <svg
            className="hvh-mic-arcs"
            viewBox="0 0 96 96"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M24 30 C14 40 14 56 24 66"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              opacity="0.95"
            />
            <path
              d="M14 21 C2 35 2 61 14 75"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              opacity="0.45"
            />
            <path
              d="M72 30 C82 40 82 56 72 66"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              opacity="0.95"
            />
            <path
              d="M82 21 C94 35 94 61 82 75"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              opacity="0.45"
            />
          </svg>
          <span className="hvh-mic-core">
            <Mic size={26} strokeWidth={2.2} />
          </span>
        </button>
      </div>

      {/* Brazo metálico minimalista decorativo */}
      <div className={`hvh-tonearm ${isActiveSpin ? 'is-engaged' : ''}`} aria-hidden="true">
        <span className="hvh-tonearm-base" />
        <span className="hvh-tonearm-arm">
          <span className="hvh-tonearm-head" />
        </span>
      </div>

      <style>{`
        .hvh-stage {
          position: relative;
          width: 268px;
          height: 268px;
          margin: 4px auto 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          user-select: none;
        }
        .hvh-aura {
          position: absolute;
          inset: -14px;
          border-radius: 50%;
          background: radial-gradient(
            circle at 50% 50%,
            rgba(56, 189, 248, 0.24) 0%,
            rgba(14, 165, 233, 0.08) 46%,
            transparent 72%
          );
          filter: blur(16px);
          pointer-events: none;
          transition: transform 280ms ease, opacity 280ms ease;
        }
        .hvh-aura.is-listening {
          background: radial-gradient(
            circle at 50% 50%,
            rgba(56, 189, 248, 0.46) 0%,
            rgba(99, 102, 241, 0.18) 50%,
            transparent 74%
          );
          transform: scale(1.08);
        }
        .hvh-aura.is-busy {
          background: radial-gradient(
            circle at 50% 50%,
            rgba(251, 191, 36, 0.34) 0%,
            rgba(56, 189, 248, 0.16) 50%,
            transparent 74%
          );
        }
        .hvh-vinyl-disc {
          position: relative;
          width: 256px;
          height: 256px;
          border-radius: 50%;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          background:
            radial-gradient(circle at center, #080b12 0%, #0d111a 40%, #05070c 100%);
          border: 1.5px solid rgba(255, 255, 255, 0.16);
          box-shadow:
            0 24px 48px rgba(0, 0, 0, 0.68),
            inset 0 0 0 6px rgba(255, 255, 255, 0.03),
            inset 0 2px 14px rgba(255, 255, 255, 0.12);
          transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1), border-color 220ms ease;
        }
        .hvh-vinyl-disc:hover {
          transform: scale(1.024);
          border-color: rgba(125, 211, 252, 0.42);
        }
        .hvh-vinyl-disc:active {
          transform: scale(0.985);
        }
        .hvh-grooves {
          position: absolute;
          inset: 6px;
          border-radius: 50%;
          pointer-events: none;
          background: repeating-radial-gradient(
            circle at center,
            rgba(255, 255, 255, 0.055) 0px,
            rgba(255, 255, 255, 0.055) 1px,
            rgba(0, 0, 0, 0.42) 1px,
            rgba(0, 0, 0, 0.42) 3.5px
          );
          animation: hvhSpin 18s linear infinite;
        }
        .hvh-vinyl-disc.is-active .hvh-grooves {
          animation-duration: 5.5s;
        }
        .hvh-sheen {
          position: absolute;
          inset: 2px;
          border-radius: 50%;
          pointer-events: none;
          background: conic-gradient(
            from 25deg,
            transparent 0deg,
            rgba(255, 255, 255, 0.14) 24deg,
            transparent 58deg,
            transparent 180deg,
            rgba(56, 189, 248, 0.12) 210deg,
            transparent 245deg
          );
          animation: hvhSpin 18s linear infinite;
        }
        .hvh-vinyl-disc.is-active .hvh-sheen {
          animation-duration: 5.5s;
        }
        .hvh-rim-hint {
          position: absolute;
          left: 50%;
          transform: translateX(-50%);
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 9.5px;
          font-weight: 800;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          color: rgba(226, 232, 240, 0.62);
          pointer-events: none;
          white-space: nowrap;
          text-shadow: 0 1px 6px rgba(0, 0, 0, 0.9);
        }
        .hvh-rim-hint.is-top {
          top: 20px;
          color: rgba(148, 163, 184, 0.65);
        }
        .hvh-rim-hint.is-bottom {
          bottom: 20px;
          color: rgba(253, 230, 138, 0.88);
          padding: 2px 8px;
          border-radius: 999px;
          background: rgba(5, 7, 12, 0.68);
          border: 1px solid rgba(251, 191, 36, 0.3);
        }
        .hvh-center-mic {
          position: relative;
          z-index: 4;
          width: 100px;
          height: 100px;
          border-radius: 50%;
          border: 2px solid rgba(125, 211, 252, 0.72);
          background: radial-gradient(
            circle at 32% 28%,
            #38bdf8 0%,
            #0284c7 52%,
            #0369a1 100%
          );
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          box-shadow:
            0 0 0 6px rgba(7, 10, 17, 0.94),
            0 0 0 8px rgba(56, 189, 248, 0.28),
            0 12px 28px rgba(2, 132, 199, 0.55);
          transition: transform 180ms ease, box-shadow 200ms ease;
        }
        .hvh-center-mic:hover {
          transform: scale(1.06);
          box-shadow:
            0 0 0 6px rgba(7, 10, 17, 0.94),
            0 0 0 10px rgba(56, 189, 248, 0.45),
            0 14px 32px rgba(14, 165, 233, 0.75);
        }
        .hvh-center-mic:active {
          transform: scale(0.95);
        }
        .hvh-center-mic.is-listening {
          border-color: #e0f2fe;
          box-shadow:
            0 0 0 6px rgba(7, 10, 17, 0.94),
            0 0 0 calc(10px + var(--voice-level, 0) * 18px) rgba(56, 189, 248, 0.42),
            0 0 36px rgba(56, 189, 248, 0.9);
        }
        .hvh-center-mic.is-busy {
          border-color: #fde68a;
          animation: hvhPulse 1.2s ease-in-out infinite;
        }
        .hvh-mic-ring {
          position: absolute;
          inset: -6px;
          border-radius: 50%;
          border: 1px dashed rgba(186, 230, 253, 0.45);
          pointer-events: none;
        }
        .hvh-mic-arcs {
          position: absolute;
          inset: 2px;
          width: calc(100% - 4px);
          height: calc(100% - 4px);
          color: rgba(224, 242, 254, 0.85);
          pointer-events: none;
        }
        .hvh-mic-core {
          position: relative;
          z-index: 2;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.35));
        }
        .hvh-tonearm {
          position: absolute;
          top: 10px;
          right: -12px;
          width: 46px;
          height: 118px;
          pointer-events: none;
          transform-origin: 32px 16px;
          transform: rotate(-16deg);
          transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .hvh-tonearm.is-engaged {
          transform: rotate(8deg);
        }
        .hvh-tonearm-base {
          position: absolute;
          top: 4px;
          right: 2px;
          width: 24px;
          height: 24px;
          border-radius: 50%;
          background: radial-gradient(circle at 35% 30%, #94a3b8 0%, #334155 60%, #0f172a 100%);
          border: 1px solid rgba(255, 255, 255, 0.25);
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.6);
        }
        .hvh-tonearm-arm {
          position: absolute;
          top: 22px;
          right: 12px;
          width: 3.5px;
          height: 82px;
          border-radius: 99px;
          background: linear-gradient(180deg, #cbd5e1 0%, #64748b 100%);
          box-shadow: 0 3px 8px rgba(0, 0, 0, 0.55);
          transform: rotate(10deg);
          transform-origin: top center;
        }
        .hvh-tonearm-head {
          position: absolute;
          bottom: -6px;
          left: -4px;
          width: 11px;
          height: 15px;
          border-radius: 3px;
          background: linear-gradient(180deg, #fbbf24 0%, #b45309 100%);
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.6);
        }
        @keyframes hvhSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes hvhPulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.05); }
        }
        @media (max-width: 480px) {
          .hvh-stage {
            width: 246px;
            height: 246px;
          }
          .hvh-vinyl-disc {
            width: 236px;
            height: 236px;
          }
          .hvh-center-mic {
            width: 92px;
            height: 92px;
          }
          .hvh-tonearm {
            right: -6px;
            transform: rotate(-16deg) scale(0.95);
          }
          .hvh-tonearm.is-engaged {
            transform: rotate(8deg) scale(0.95);
          }
        }
      `}</style>
    </div>
  );
};
