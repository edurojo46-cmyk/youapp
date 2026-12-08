import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Loader2, Radio } from 'lucide-react';
import { useSignalStore } from '../../lib/tv/signalStore';
import { buildExquisiteHiddenGemsSignal } from '../../lib/tv/atlasMusicDjEngine';
import { buildCineOroSignal } from '../../lib/tv/atlasCineOroEngine';
import { buildCuratedNewsSignal } from '../../lib/tv/atlasNewsCuratorEngine';
import { getActiveCountryProfile } from '../../lib/geo/userCountry';

interface LiveSignalCard {
  id: string;
  label: string;
  sublabel: string;
  dotColor: string;
  dotGlow: string;
  run: () => Promise<void>;
}

export const CuratedSignalsDiscoverSection: React.FC = () => {
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState<string | null>(null);

  const launchSignal = (signal: any) => {
    useSignalStore.getState().setSignal(signal, { saveToOwn: false });
    navigate(`/misenal1?signal=${encodeURIComponent(signal.id)}&autoplay=1`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cards: LiveSignalCard[] = [
    {
      id: 'musica-oro',
      label: 'Música Oro',
      sublabel: 'Obras maestras · 0 repeticiones',
      dotColor: '#fbbf24',
      dotGlow: 'rgba(251, 191, 36, 0.9)',
      run: async () => {
        const res = await buildExquisiteHiddenGemsSignal(12, 'musica oro');
        if (res?.signal) launchSignal(res.signal);
      }
    },
    {
      id: 'cine-oro',
      label: 'Cine Oro',
      sublabel: 'Películas completas verificadas',
      dotColor: '#a78bfa',
      dotGlow: 'rgba(167, 139, 250, 0.9)',
      run: async () => {
        const res = await buildCineOroSignal(10);
        if (res?.signal) launchSignal(res.signal);
      }
    },
    {
      id: 'disqueria',
      label: 'Disquería',
      sublabel: '20.800+ joyas · 32 países',
      dotColor: '#2dd4bf',
      dotGlow: 'rgba(45, 212, 191, 0.9)',
      run: async () => {
        navigate('/disqueria');
      }
    },
    {
      id: 'conciertos',
      label: 'Conciertos & Sets',
      sublabel: 'Recitales completos en vivo',
      dotColor: '#f472b6',
      dotGlow: 'rgba(244, 114, 182, 0.9)',
      run: async () => {
        const res = await buildExquisiteHiddenGemsSignal(12, 'concierto-vivo');
        if (res?.signal) launchSignal(res.signal);
      }
    },
    {
      id: 'expertos',
      label: 'Sesiones Expertos',
      sublabel: 'Tiny Desk · KEXP · COLORS',
      dotColor: '#38bdf8',
      dotGlow: 'rgba(56, 189, 248, 0.9)',
      run: async () => {
        const res = await buildExquisiteHiddenGemsSignal(12, 'sesiones-expertos');
        if (res?.signal) launchSignal(res.signal);
      }
    },
    {
      id: 'noticias',
      label: 'Últimas Noticias',
      sublabel: 'Noticiero en vivo de hoy',
      dotColor: '#ef4444',
      dotGlow: 'rgba(239, 68, 68, 0.95)',
      run: async () => {
        const country = getActiveCountryProfile();
        const curated = await buildCuratedNewsSignal({
          countryCode: country?.code || 'AR',
          countryName: country?.name || 'Argentina',
          countryKeywords: country?.newsKeywords,
          section: 'all',
          targetCount: 12
        });
        if (curated?.signal) launchSignal(curated.signal);
      }
    }
  ];

  const handleTap = async (card: LiveSignalCard) => {
    if (busyId) return;
    setBusyId(card.id);
    try {
      await card.run();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      className="ya-live-signals-strip"
      aria-label="Señales vivas de YOUAPP"
      style={{
        width: '100%',
        maxWidth: 1120,
        margin: '18px auto 28px',
        padding: '0 14px',
        boxSizing: 'border-box'
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 10,
          gap: 10
        }}
      >
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <Radio size={13} color="#38bdf8" />
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              color: 'rgba(226, 232, 240, 0.82)'
            }}
          >
            Señales vivas para seguir explorando
          </span>
        </div>
        <button
          type="button"
          onClick={() => navigate('/disqueria')}
          style={{
            border: 'none',
            background: 'transparent',
            color: '#5eead4',
            fontSize: 12,
            fontWeight: 650,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 2,
            padding: 0
          }}
        >
          Ver Disquería <ChevronRight size={14} />
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          gap: 10,
          overflowX: 'auto',
          paddingBottom: 6,
          scrollSnapType: 'x mandatory',
          WebkitOverflowScrolling: 'touch',
          scrollbarWidth: 'none'
        }}
      >
        {cards.map((card) => {
          const isBusy = busyId === card.id;
          return (
            <button
              key={card.id}
              type="button"
              disabled={Boolean(busyId)}
              onClick={() => void handleTap(card)}
              style={{
                flex: '0 0 auto',
                minWidth: 164,
                scrollSnapAlign: 'start',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '11px 13px',
                borderRadius: 16,
                border: '1px solid rgba(255, 255, 255, 0.14)',
                background:
                  'linear-gradient(155deg, rgba(255, 255, 255, 0.10) 0%, rgba(15, 23, 42, 0.55) 100%)',
                backdropFilter: 'blur(14px)',
                WebkitBackdropFilter: 'blur(14px)',
                color: '#f8fafc',
                textAlign: 'left',
                cursor: busyId ? 'wait' : 'pointer',
                boxShadow: '0 6px 18px rgba(0, 0, 0, 0.22)',
                transition: 'transform 0.16s ease, border-color 0.16s ease'
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}
              >
                {isBusy ? (
                  <Loader2 size={12} color={card.dotColor} className="animate-spin" />
                ) : (
                  <span
                    style={{
                      width: 9,
                      height: 9,
                      borderRadius: '50%',
                      background: card.dotColor,
                      boxShadow: `0 0 11px ${card.dotGlow}`
                    }}
                  />
                )}
              </span>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: '#f8fafc', whiteSpace: 'nowrap' }}>
                  {isBusy ? 'Abriendo…' : card.label}
                </span>
                <span
                  style={{
                    fontSize: 10.5,
                    color: 'rgba(203, 213, 225, 0.78)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  {card.sublabel}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
