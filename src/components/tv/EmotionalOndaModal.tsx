import React, { useState } from 'react';
import { Compass, Heart, Sparkles, Sun, Clock, X } from 'lucide-react';
import {
  loadPiperProfileConfig,
  savePiperProfileConfig,
  type PiperAgeRange
} from '../../lib/audio/piperProfileConfig';
import type {
  CulturalScopeId,
  EmotionalAgeBandId,
  EmotionalIntentId,
  EmotionalOndaDesign
} from '../../lib/tv/atlasEmotionalDjEngine';

export interface EmotionalOndaModalProps {
  open: boolean;
  busy?: boolean;
  onClose: () => void;
  onLaunch: (design: EmotionalOndaDesign) => void;
}

const EMOTIONS: Array<{
  id: EmotionalIntentId;
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  { id: 'emocionar', label: 'Quiero emocionar', desc: 'Intimidad y piel de gallina', icon: <Heart size={16} /> },
  { id: 'alegria', label: 'Transmitir alegría', desc: 'Ritmo luminoso y pulso arriba', icon: <Sun size={16} /> },
  { id: 'descubrir', label: 'Descubrir talentos', desc: 'Joyas ocultas y sorpresas', icon: <Compass size={16} /> },
  { id: 'recuerdos', label: 'Despertar recuerdos', desc: 'Clásicos cálidos con historia', icon: <Clock size={16} /> }
];

const SCOPES: Array<{ id: CulturalScopeId; label: string }> = [
  { id: 'cercano', label: 'Mi país y cercanos' },
  { id: 'latam', label: 'Toda Latinoamérica' },
  { id: 'mundo', label: 'Todo el mundo' }
];

const AGE_BANDS: Array<{ id: EmotionalAgeBandId; label: string; piperRange: PiperAgeRange }> = [
  { id: '', label: 'Todas', piperRange: '' },
  { id: '16-20', label: '16–20', piperRange: '13-17' },
  { id: '21-30', label: '21–30', piperRange: '18-29' },
  { id: '31-40', label: '31–40', piperRange: '30-44' },
  { id: '41-50', label: '41–50', piperRange: '45-59' },
  { id: '51-60', label: '51–60', piperRange: '45-59' },
  { id: '61+', label: '61+', piperRange: '60+' }
];

function inferInitialAgeBand(): EmotionalAgeBandId {
  try {
    const saved = loadPiperProfileConfig().ageRange;
    if (saved === '13-17') return '16-20';
    if (saved === '18-29') return '21-30';
    if (saved === '30-44') return '31-40';
    if (saved === '45-59') return '51-60';
    if (saved === '60+') return '61+';
  } catch {
    // silent
  }
  return '';
}

export const EmotionalOndaModal: React.FC<EmotionalOndaModalProps> = ({
  open,
  busy = false,
  onClose,
  onLaunch
}) => {
  const [emotion, setEmotion] = useState<EmotionalIntentId>('emocionar');
  const [discoveryRatio, setDiscoveryRatio] = useState<number>(35);
  const [scope, setScope] = useState<CulturalScopeId>('latam');
  const [ageBand, setAgeBand] = useState<EmotionalAgeBandId>(() => inferInitialAgeBand());
  const [includeStoryCard, setIncludeStoryCard] = useState<boolean>(true);

  const handleSelectAgeBand = (band: (typeof AGE_BANDS)[number]) => {
    setAgeBand(band.id);
    if (band.piperRange) {
      try {
        const cfg = loadPiperProfileConfig();
        savePiperProfileConfig({ ...cfg, ageRange: band.piperRange });
      } catch {
        // silent
      }
    }
  };

  if (!open) return null;

  return (
    <div
      className="eom-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Diseñá tu Onda Emocional con ATLAS DJ"
      onClick={onClose}
    >
      <div className="eom-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="eom-head">
          <div>
            <div className="eom-kicker">
              <Sparkles size={13} /> ATLAS EMOTIONAL DJ · 6 ACTOS
            </div>
            <h2 className="eom-title">¿Qué querés transmitir con tu Onda?</h2>
          </div>
          <button type="button" className="eom-close" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="eom-grid">
          {EMOTIONS.map((item) => {
            const active = emotion === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`eom-card ${active ? 'is-active' : ''}`}
                onClick={() => setEmotion(item.id)}
              >
                <span className="eom-card-icon">{item.icon}</span>
                <span className="eom-card-label">{item.label}</span>
                <span className="eom-card-desc">{item.desc}</span>
              </button>
            );
          })}
        </div>

        <div className="eom-section">
          <div className="eom-row-between">
            <span className="eom-label">Exploración musical</span>
            <span className="eom-badge">{discoveryRatio}% joyas nuevas</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={discoveryRatio}
            onChange={(e) => setDiscoveryRatio(Number(e.target.value))}
            className="eom-range"
            aria-label="Nivel de exploración musical"
          />
          <div className="eom-scale-hints">
            <span>Clásicos conocidos</span>
            <span>Equilibrado</span>
            <span>Descubrimiento puro</span>
          </div>
        </div>

        <div className="eom-section">
          <span className="eom-label">Alcance cultural</span>
          <div className="eom-pills">
            {SCOPES.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`eom-pill ${scope === s.id ? 'is-active' : ''}`}
                onClick={() => setScope(s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="eom-section">
          <div className="eom-row-between">
            <span className="eom-label">Tu generación (opcional)</span>
            <span className="eom-badge" style={{ opacity: 0.85 }}>
              {ageBand ? 'ATLAS la recuerda' : 'Sin filtro de época'}
            </span>
          </div>
          <div className="eom-pills">
            {AGE_BANDS.map((b) => (
              <button
                key={b.id || 'all'}
                type="button"
                className={`eom-pill ${ageBand === b.id ? 'is-active' : ''}`}
                onClick={() => handleSelectAgeBand(b)}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        <label className="eom-toggle-row">
          <input
            type="checkbox"
            checked={includeStoryCard}
            onChange={(e) => setIncludeStoryCard(e.target.checked)}
          />
          <span>Incluir 1 pausa poética breve (Onda Escrita) en la mitad del viaje</span>
        </label>

        <button
          type="button"
          className="eom-submit"
          disabled={busy}
          onClick={() =>
            onLaunch({
              emotion,
              discoveryRatio,
              scope,
              ageBand,
              includeStoryCard
            })
          }
        >
          <Sparkles size={16} />
          <span>{busy ? 'Diseñando tu Onda en 6 actos…' : 'Diseñar mi Onda emocional'}</span>
        </button>
      </div>

      <style>{`
        .eom-backdrop {
          position: fixed;
          inset: 0;
          z-index: 9990;
          background: rgba(3, 6, 14, 0.72);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
        }
        .eom-sheet {
          width: 100%;
          max-width: 440px;
          border-radius: 24px;
          padding: 20px;
          background: linear-gradient(160deg, rgba(16, 23, 40, 0.96) 0%, rgba(9, 13, 24, 0.98) 100%);
          border: 1px solid rgba(125, 211, 252, 0.24);
          box-shadow: 0 28px 64px rgba(0, 0, 0, 0.72);
          color: #f8fafc;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .eom-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 12px;
        }
        .eom-kicker {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 10.5px;
          font-weight: 800;
          letter-spacing: 0.1em;
          color: #7dd3fc;
          margin-bottom: 4px;
        }
        .eom-title {
          margin: 0;
          font-size: 18px;
          font-weight: 800;
          line-height: 1.25;
        }
        .eom-close {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: #e2e8f0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .eom-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 8px;
        }
        .eom-card {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 4px;
          padding: 11px 12px;
          border-radius: 16px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(255, 255, 255, 0.04);
          color: #e2e8f0;
          text-align: left;
          cursor: pointer;
          transition: transform 140ms ease, border-color 160ms ease, background 160ms ease;
        }
        .eom-card.is-active {
          border-color: rgba(56, 189, 248, 0.8);
          background: rgba(14, 165, 233, 0.18);
          box-shadow: 0 0 18px rgba(56, 189, 248, 0.22);
        }
        .eom-card-icon {
          color: #7dd3fc;
          display: inline-flex;
        }
        .eom-card-label {
          font-size: 12.5px;
          font-weight: 800;
          color: #ffffff;
        }
        .eom-card-desc {
          font-size: 11px;
          color: rgba(203, 213, 225, 0.76);
          line-height: 1.25;
        }
        .eom-section {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .eom-row-between {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .eom-label {
          font-size: 12px;
          font-weight: 700;
          color: #cbd5e1;
        }
        .eom-badge {
          font-size: 11.5px;
          font-weight: 800;
          color: #7dd3fc;
        }
        .eom-range {
          width: 100%;
          accent-color: #38bdf8;
          cursor: pointer;
        }
        .eom-scale-hints {
          display: flex;
          justify-content: space-between;
          font-size: 10.5px;
          color: rgba(148, 163, 184, 0.75);
        }
        .eom-pills {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .eom-pill {
          padding: 7px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          color: #e2e8f0;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }
        .eom-pill.is-active {
          border-color: #38bdf8;
          background: rgba(14, 165, 233, 0.26);
          color: #ffffff;
        }
        .eom-toggle-row {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          color: rgba(226, 232, 240, 0.86);
          cursor: pointer;
        }
        .eom-toggle-row input {
          accent-color: #38bdf8;
          width: 15px;
          height: 15px;
        }
        .eom-submit {
          width: 100%;
          padding: 12px 16px;
          border-radius: 14px;
          border: none;
          background: linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%);
          color: #ffffff;
          font-size: 14px;
          font-weight: 800;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          cursor: pointer;
          box-shadow: 0 10px 26px rgba(14, 165, 233, 0.35);
        }
        .eom-submit:disabled {
          opacity: 0.65;
          cursor: wait;
        }
      `}</style>
    </div>
  );
};
