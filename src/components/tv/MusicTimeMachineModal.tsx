import React, { useState } from 'react';
import { Globe2, Sparkles, X } from 'lucide-react';

export interface TimeMachineSelection {
  countryCode: string;
  countryLabel: string;
  flag: string;
  decade: string;
  query: string;
  signalTitle: string;
}

const COUNTRIES: Array<{ code: string; label: string; flag: string; hint: string }> = [
  { code: 'AR', label: 'Argentina', flag: '🇦🇷', hint: 'rock nacional tango folklore' },
  { code: 'BR', label: 'Brasil', flag: '🇧🇷', hint: 'MPB bossa nova samba soul' },
  { code: 'JP', label: 'Japón', flag: '🇯🇵', hint: 'city pop jazz ambient' },
  { code: 'ET', label: 'Etiopía', flag: '🇪🇹', hint: 'ethio jazz groove' },
  { code: 'FR', label: 'Francia', flag: '🇫🇷', hint: 'chanson jazz funk groove' },
  { code: 'IT', label: 'Italia', flag: '🇮🇹', hint: 'cine italiano jazz soul' },
  { code: 'CU', label: 'Cuba', flag: '🇨🇺', hint: 'son cubano bolero salsa' },
  { code: 'US', label: 'EE.UU.', flag: '🇺🇸', hint: 'soul jazz blues funk' },
  { code: 'UK', label: 'Reino Unido', flag: '🇬🇧', hint: 'rock soul rare groove jazz' },
  { code: 'TR', label: 'Turquía', flag: '🇹🇷', hint: 'anatolian rock psicodelia' },
  { code: 'PE', label: 'Perú', flag: '🇵🇪', hint: 'chicha peruana cumbia psicodelica' },
  { code: 'UY', label: 'Uruguay', flag: '🇺🇾', hint: 'candombe beat musica uruguaya' }
];

const DECADES = ['1950s', '1960s', '1970s', '1980s', '1990s', '2000s'];

interface MusicTimeMachineModalProps {
  open: boolean;
  loading?: boolean;
  onClose: () => void;
  onLaunch: (sel: TimeMachineSelection) => void;
}

export const MusicTimeMachineModal: React.FC<MusicTimeMachineModalProps> = ({
  open,
  loading = false,
  onClose,
  onLaunch
}) => {
  const [selectedCountry, setSelectedCountry] = useState(COUNTRIES[0]);
  const [selectedDecade, setSelectedDecade] = useState('1970s');

  if (!open) return null;

  const handleGo = () => {
    const decadeClean = selectedDecade.replace('s', '');
    onLaunch({
      countryCode: selectedCountry.code,
      countryLabel: selectedCountry.label,
      flag: selectedCountry.flag,
      decade: selectedDecade,
      query: `musica ${selectedCountry.label} ${selectedDecade} ${decadeClean} ${selectedCountry.hint}`,
      signalTitle: `${selectedCountry.flag} ${selectedCountry.label} · ${selectedDecade}`
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Máquina del Tiempo Musical · País y Década"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9990,
        background: 'rgba(10, 12, 18, 0.72)',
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
          maxWidth: 500,
          borderRadius: 24,
          background: 'linear-gradient(160deg, rgba(24, 26, 34, 0.96), rgba(14, 16, 22, 0.98))',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55)',
          color: '#f5f5f7',
          padding: 22
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Globe2 size={20} color="#34d399" />
            <div>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, letterSpacing: '-0.02em' }}>
                Máquina del Tiempo Musical
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'rgba(245, 245, 247, 0.65)' }}>
                Elegí un país y una década — ATLAS arma tu señal al instante
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            style={{
              width: 30,
              height: 30,
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.14)',
              background: 'rgba(255,255,255,0.08)',
              color: '#f5f5f7',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={15} />
          </button>
        </div>

        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'rgba(255,255,255,0.55)', marginBottom: 8 }}>
            1. País
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 7 }}>
            {COUNTRIES.map((c) => {
              const active = c.code === selectedCountry.code;
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => setSelectedCountry(c)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 12,
                    border: active ? '1px solid #34d399' : '1px solid rgba(255,255,255,0.1)',
                    background: active ? 'rgba(52, 211, 153, 0.18)' : 'rgba(255,255,255,0.05)',
                    color: '#f5f5f7',
                    fontSize: 12.5,
                    fontWeight: active ? 700 : 500,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    cursor: 'pointer'
                  }}
                >
                  <span>{c.flag}</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'rgba(255,255,255,0.55)', marginBottom: 8 }}>
            2. Década
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 6 }}>
            {DECADES.map((d) => {
              const active = d === selectedDecade;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDecade(d)}
                  style={{
                    padding: '8px 4px',
                    borderRadius: 10,
                    border: active ? '1px solid #60a5fa' : '1px solid rgba(255,255,255,0.1)',
                    background: active ? 'rgba(0, 113, 227, 0.28)' : 'rgba(255,255,255,0.05)',
                    color: '#f5f5f7',
                    fontSize: 12,
                    fontWeight: active ? 700 : 500,
                    cursor: 'pointer'
                  }}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGo}
          style={{
            width: '100%',
            padding: '12px 16px',
            borderRadius: 14,
            border: 'none',
            background: 'linear-gradient(135deg, #0071e3, #10b981)',
            color: '#fff',
            fontSize: 14,
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            cursor: loading ? 'wait' : 'pointer',
            opacity: loading ? 0.7 : 1
          }}
        >
          <Sparkles size={16} />
          <span>
            {loading
              ? 'Viajando en el tiempo…'
              : `Sintonizar ${selectedCountry.flag} ${selectedCountry.label} · ${selectedDecade}`}
          </span>
        </button>
      </div>
    </div>
  );
};
