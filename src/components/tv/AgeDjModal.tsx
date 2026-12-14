import React from 'react';
import type { PiperAgeRange } from '../../lib/voice/piperProfileConfig';

export interface AgeDjBandOption {
  themeKey: string;
  label: string;
  subtitle: string;
  ageRange: PiperAgeRange;
}

export const AGE_DJ_BANDS: AgeDjBandOption[] = [
  { themeKey: 'edad-16-20', label: '16 – 20', subtitle: 'Trap · Urbano · Pop · Estrenos', ageRange: '13-17' },
  { themeKey: 'edad-21-30', label: '21 – 30', subtitle: 'Urbano · Cumbia · Funk · Estrenos', ageRange: '18-29' },
  { themeKey: 'edad-31-40', label: '31 – 40', subtitle: 'Rock Latino · Salsa · Soul · Brasil', ageRange: '30-44' },
  { themeKey: 'edad-41-50', label: '41 – 50', subtitle: 'Rock Nacional · Folklore · Diamante', ageRange: '45-59' },
  { themeKey: 'edad-51-60', label: '51 – 60', subtitle: 'Rock Fundacional · Baladas · MPB · Soul', ageRange: '45-59' },
  { themeKey: 'edad-61-70', label: '61 +', subtitle: 'Boleros · Tango · Folklore · Maestros', ageRange: '60+' }
];

interface AgeDjModalProps {
  open: boolean;
  onClose: () => void;
  onSelectBand: (band: AgeDjBandOption) => void;
}

export const AgeDjModal: React.FC<AgeDjModalProps> = ({ open, onClose, onSelectBand }) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="DJ Edad · Elegí tu franja"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 120,
        background: 'rgba(6, 10, 18, 0.78)',
        backdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 420,
          borderRadius: 22,
          background: 'linear-gradient(160deg, rgba(22, 29, 44, 0.96), rgba(12, 16, 26, 0.98))',
          border: '1px solid rgba(148, 163, 184, 0.22)',
          boxShadow: '0 24px 60px rgba(0,0,0,0.6)',
          padding: '20px 18px 18px',
          color: '#f8fafc'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
          <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: '-0.01em' }}>
            🎧 DJ Edad · Tu generación
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: 'none',
              color: '#cbd5e1',
              width: 30,
              height: 30,
              borderRadius: 999,
              cursor: 'pointer',
              fontSize: 15
            }}
          >
            ✕
          </button>
        </div>
        <p style={{ margin: '0 0 14px', fontSize: 12.5, color: 'rgba(203, 213, 225, 0.8)', lineHeight: 1.4 }}>
          Elegí una franja en 1 toque. ATLAS arma tu Onda al instante y recuerda tu edad para futuras Ondas.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
          {AGE_DJ_BANDS.map((band) => (
            <button
              key={band.themeKey}
              type="button"
              onClick={() => onSelectBand(band)}
              style={{
                textAlign: 'left',
                padding: '12px 12px',
                borderRadius: 14,
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.12)',
                color: '#f8fafc',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: 3
              }}
            >
              <span style={{ fontSize: 15, fontWeight: 700, color: '#fde68a' }}>{band.label} años</span>
              <span style={{ fontSize: 11, color: 'rgba(203, 213, 225, 0.78)', lineHeight: 1.25 }}>
                {band.subtitle}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
