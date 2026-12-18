import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Film, Play, Sparkles, X } from 'lucide-react';
import {
  CINE_EPOCAS,
  CINE_GENEROS,
  type CineEpocaId,
  type CineGeneroId,
  type CineOroFilterOptions
} from '../../lib/tv/atlasCineOroEngine';

export interface CineOroSelectorModalProps {
  open: boolean;
  busy?: boolean;
  onClose: () => void;
  onLaunch: (opts: CineOroFilterOptions) => void;
}

export const CineOroSelectorModal: React.FC<CineOroSelectorModalProps> = ({
  open,
  busy = false,
  onClose,
  onLaunch
}) => {
  const [epoca, setEpoca] = useState<CineEpocaId>('all');
  const [genero, setGenero] = useState<CineGeneroId>('all');

  if (!open) return null;

  const epocaLabel = CINE_EPOCAS.find((e) => e.id === epoca)?.label || 'Todas';
  const generoLabel = CINE_GENEROS.find((g) => g.id === genero)?.label || 'Todos';
  const summaryParts = [
    genero !== 'all' ? generoLabel : null,
    epoca !== 'all' ? epocaLabel : null
  ].filter(Boolean);
  const ctaLabel = busy
    ? 'Preparando Cine Oro…'
    : summaryParts.length > 0
      ? `Ver ${summaryParts.join(' · ')}`
      : 'Ver Cine Oro ahora';

  const modalContent = (
    <div
      className="cine18-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Selector Cine Oro 18D"
      onClick={onClose}
    >
      <div className="cine18-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="cine18-head">
          <div>
            <div className="cine18-kicker">
              <Sparkles size={13} /> CINEMATECA ATLAS · INTELIGENCIA 18D
            </div>
            <h2 className="cine18-title">¿Qué tipo de película querés ver?</h2>
          </div>
          <button type="button" className="cine18-close" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="cine18-section">
          <div className="cine18-label">ÉPOCA REAL DE ESTRENO</div>
          <div className="cine18-epoca-grid">
            {CINE_EPOCAS.map((item) => {
              const active = epoca === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`cine18-epoca-btn ${active ? 'is-active' : ''}`}
                  onClick={() => setEpoca(item.id)}
                >
                  <span className="cine18-epoca-top">
                    <span>{item.emoji}</span>
                    <strong>{item.label}</strong>
                  </span>
                  <small>{item.years}</small>
                </button>
              );
            })}
          </div>
        </div>

        <div className="cine18-section">
          <div className="cine18-label">GÉNERO CINÉFILO</div>
          <div className="cine18-genre-pills">
            {CINE_GENEROS.map((item) => {
              const active = genero === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`cine18-pill ${active ? 'is-active' : ''}`}
                  onClick={() => setGenero(item.id)}
                >
                  <span>{item.emoji}</span> {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          className="cine18-cta"
          disabled={busy}
          onClick={() => onLaunch({ targetCount: 10, epoca, genero })}
        >
          {busy ? <Film size={17} /> : <Play size={17} fill="currentColor" />}
          <span>{ctaLabel}</span>
        </button>

        <style>{`
          .cine18-backdrop {
            position: fixed;
            inset: 0;
            z-index: 99999;
            background: rgba(5, 8, 18, 0.78);
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            display: flex;
            align-items: flex-start;
            justify-content: center;
            padding: 18px 14px;
            overflow-y: auto;
          }
          .cine18-sheet {
            width: 100%;
            max-width: 520px;
            margin-top: min(6vh, 42px);
            border-radius: 22px;
            padding: 20px 18px 18px;
            background: linear-gradient(155deg, rgba(19, 22, 38, 0.97), rgba(10, 13, 25, 0.98));
            border: 1px solid rgba(245, 198, 92, 0.32);
            box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65), 0 0 38px rgba(245, 198, 92, 0.14);
            color: #f8fafc;
            animation: cine18Pop 0.2s cubic-bezier(0.22, 1, 0.36, 1);
          }
          @keyframes cine18Pop {
            from { opacity: 0; transform: translateY(-10px) scale(0.97); }
            to { opacity: 1; transform: translateY(0) scale(1); }
          }
          .cine18-head {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 12px;
            margin-bottom: 14px;
          }
          .cine18-kicker {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            font-size: 11px;
            font-weight: 800;
            letter-spacing: 0.08em;
            color: #facc15;
            margin-bottom: 4px;
          }
          .cine18-title {
            margin: 0;
            font-size: 19px;
            line-height: 1.2;
            font-weight: 800;
            color: #ffffff;
          }
          .cine18-close {
            width: 34px;
            height: 34px;
            border-radius: 999px;
            border: 1px solid rgba(255, 255, 255, 0.16);
            background: rgba(255, 255, 255, 0.06);
            color: #e2e8f0;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
          }
          .cine18-section {
            margin-bottom: 14px;
          }
          .cine18-label {
            font-size: 11px;
            font-weight: 800;
            letter-spacing: 0.08em;
            color: rgba(226, 232, 240, 0.72);
            margin-bottom: 8px;
          }
          .cine18-epoca-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;
          }
          .cine18-epoca-btn {
            text-align: left;
            padding: 10px 11px;
            border-radius: 13px;
            border: 1px solid rgba(255, 255, 255, 0.12);
            background: rgba(255, 255, 255, 0.04);
            color: #f1f5f9;
            cursor: pointer;
            display: flex;
            flex-direction: column;
            gap: 2px;
            transition: all 0.15s ease;
          }
          .cine18-epoca-btn:first-child {
            grid-column: span 2;
          }
          .cine18-epoca-btn.is-active {
            border-color: rgba(250, 204, 21, 0.78);
            background: linear-gradient(135deg, rgba(250, 204, 21, 0.2), rgba(245, 158, 11, 0.1));
            box-shadow: 0 0 0 1px rgba(250, 204, 21, 0.35);
          }
          .cine18-epoca-top {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            font-size: 13.5px;
          }
          .cine18-epoca-btn small {
            font-size: 11px;
            color: rgba(226, 232, 240, 0.68);
          }
          .cine18-genre-pills {
            display: flex;
            flex-wrap: wrap;
            gap: 7px;
          }
          .cine18-pill {
            padding: 7px 11px;
            border-radius: 999px;
            border: 1px solid rgba(255, 255, 255, 0.13);
            background: rgba(255, 255, 255, 0.05);
            color: #e2e8f0;
            font-size: 12.5px;
            font-weight: 700;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 5px;
            transition: all 0.15s ease;
          }
          .cine18-pill.is-active {
            border-color: rgba(250, 204, 21, 0.8);
            background: rgba(250, 204, 21, 0.22);
            color: #fef08a;
          }
          .cine18-cta {
            width: 100%;
            margin-top: 4px;
            padding: 13px 16px;
            border-radius: 14px;
            border: none;
            background: linear-gradient(135deg, #facc15 0%, #f59e0b 100%);
            color: #0f172a;
            font-size: 14.5px;
            font-weight: 900;
            letter-spacing: 0.01em;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            box-shadow: 0 10px 26px rgba(245, 158, 11, 0.34);
          }
          .cine18-cta:disabled {
            opacity: 0.65;
            cursor: wait;
          }
        `}</style>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};
