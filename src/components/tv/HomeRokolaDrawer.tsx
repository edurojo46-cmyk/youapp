import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronUp, Disc3, Sparkles } from 'lucide-react';

export interface RokolaGenreOption {
  themeKey: string;
  label: string;
  subtitle: string;
  accent?: 'cyan' | 'warm' | 'default';
}

export const ROKOLA_GENRES: RokolaGenreOption[] = [
  { themeKey: 'rock nacional', label: 'Rock Nacional', subtitle: 'Clásicos & en español' },
  { themeKey: 'tango', label: 'Tango', subtitle: 'Orquestas, voces & Piazzolla' },
  { themeKey: 'folklore', label: 'Folklore', subtitle: 'Raíz argentina & latinoamericana' },
  { themeKey: 'cumbia', label: 'Cumbia', subtitle: 'Clásicos, santafesina & fiesta' },
  { themeKey: 'salsa', label: 'Salsa', subtitle: 'Brava, Fania & clásica' },
  { themeKey: 'bolero', label: 'Boleros', subtitle: 'Oro & románticos eternos' },
  { themeKey: 'baladas', label: 'Baladas', subtitle: 'Inolvidables en español' },
  { themeKey: 'jazz', label: 'Jazz', subtitle: 'Spiritual, UK & leyendas' },
  { themeKey: 'blues', label: 'Blues', subtitle: 'Guitarras & archivo puro' },
  { themeKey: 'soul', label: 'Soul & Funk', subtitle: 'Rare soul, Motown & groove' },
  { themeKey: 'bossa nova', label: 'Brasil & Bossa', subtitle: 'MPB, samba & Río' },
  { themeKey: 'reggae', label: 'Reggae & Dub', subtitle: 'Roots & Jamaica' },
  { themeKey: 'urbano', label: 'Urbano', subtitle: 'Latam & ritmo actual' },
  { themeKey: 'ambient', label: 'Chill & Noche', subtitle: 'Downtempo & calma' },
  { themeKey: 'estrenos del mes', label: 'Estrenos del Mes', subtitle: 'Nuevos +700k vistas', accent: 'cyan' },
  { themeKey: 'especialistas 4', label: 'Especialistas 4', subtitle: 'Joyas +700k alto impacto', accent: 'cyan' }
];

interface HomeRokolaDrawerProps {
  loading?: boolean;
  onSelectGenre: (genre: RokolaGenreOption) => void;
}

export const HomeRokolaDrawer: React.FC<HomeRokolaDrawerProps> = ({
  loading = false,
  onSelectGenre
}) => {
  const [open, setOpen] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const swipeHandledRef = useRef(false);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!loading) setActiveKey(null);
  }, [loading]);

  // Bloquear scroll del fondo mientras el cajón está desplegado
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const handleBarTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
    swipeHandledRef.current = false;
  };

  const handleBarTouchMove = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null || swipeHandledRef.current) return;
    const curY = e.touches[0]?.clientY ?? touchStartYRef.current;
    const swipeUpPx = touchStartYRef.current - curY;
    if (!open && swipeUpPx >= 10) {
      swipeHandledRef.current = true;
      touchStartYRef.current = null;
      setOpen(true);
    } else if (open && swipeUpPx <= -14) {
      swipeHandledRef.current = true;
      touchStartYRef.current = null;
      setOpen(false);
    }
  };

  const handleBarTouchEnd = () => {
    touchStartYRef.current = null;
  };

  const handleBarClick = () => {
    if (swipeHandledRef.current) {
      swipeHandledRef.current = false;
      return;
    }
    setOpen((v) => !v);
  };

  // Permitir cerrar deslizando hacia abajo también desde la parte superior de la grilla de géneros
  const handleBodyTouchStart = (e: React.TouchEvent) => {
    if (!open) return;
    const el = bodyScrollRef.current;
    if (el && el.scrollTop <= 2) {
      touchStartYRef.current = e.touches[0]?.clientY ?? null;
      swipeHandledRef.current = false;
    } else {
      touchStartYRef.current = null;
    }
  };

  const handleBodyTouchMove = (e: React.TouchEvent) => {
    if (!open || touchStartYRef.current === null || swipeHandledRef.current) return;
    const curY = e.touches[0]?.clientY ?? touchStartYRef.current;
    const pullDownPx = curY - touchStartYRef.current;
    if (pullDownPx >= 22) {
      swipeHandledRef.current = true;
      touchStartYRef.current = null;
      setOpen(false);
    }
  };

  const handlePick = (genre: RokolaGenreOption) => {
    if (loading) return;
    setActiveKey(genre.themeKey);
    setOpen(false);
    onSelectGenre(genre);
  };

  const drawerUi = (
    <>
      {open && (
        <div
          className="rokola-backdrop"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Barra fija al borde inferior (100 % ancho) que crece SIEMPRE hacia arriba estilo Lark Player */}
      <section
        className={`rokola-dock-sheet ${open ? 'is-open' : ''}`}
        role={open ? 'dialog' : 'region'}
        aria-modal={open ? true : undefined}
        aria-label="Rokola de géneros musicales"
      >
        <button
          type="button"
          className="rokola-bar-head"
          onClick={handleBarClick}
          onTouchStart={handleBarTouchStart}
          onTouchMove={handleBarTouchMove}
          onTouchEnd={handleBarTouchEnd}
          aria-expanded={open}
          aria-label={open ? 'Cerrar Rokola de géneros' : 'Desplegar Rokola de géneros hacia arriba'}
        >
          <span className="rokola-bar-grip" aria-hidden="true" />
          <span className="rokola-bar-row">
            <span className="rokola-bar-left">
              <span className="rokola-bar-icon" aria-hidden="true">
                <Disc3 size={16} />
              </span>
              <span className="rokola-bar-texts">
                <span className="rokola-bar-title">Rokola</span>
                <span className="rokola-bar-sub">
                  {open ? 'Tocá un género para armar tu Onda' : 'Deslizá hacia arriba · Elegí tu género'}
                </span>
              </span>
            </span>
            <span className="rokola-bar-chevron" aria-hidden="true">
              {open ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
            </span>
          </span>
        </button>

        {/* Cuerpo desplegable: crece HACIA ARRIBA desde bottom: 0 */}
        <div
          ref={bodyScrollRef}
          className="rokola-body"
          aria-hidden={!open}
          onTouchStart={handleBodyTouchStart}
          onTouchMove={handleBodyTouchMove}
          onTouchEnd={handleBarTouchEnd}
        >
          <div className="rokola-genre-grid">
            {ROKOLA_GENRES.map((genre) => {
              const isBusy = loading && activeKey === genre.themeKey;
              const isCyan = genre.accent === 'cyan';
              return (
                <button
                  key={genre.themeKey}
                  type="button"
                  tabIndex={open ? 0 : -1}
                  className={`rokola-genre-card ${isCyan ? 'is-cyan' : ''} ${isBusy ? 'is-busy' : ''}`}
                  disabled={loading}
                  onClick={() => handlePick(genre)}
                >
                  <span className="rokola-genre-name">
                    {isCyan && <Sparkles size={13} className="rokola-genre-spark" />}
                    {isBusy ? 'Armando…' : genre.label}
                  </span>
                  <span className="rokola-genre-sub">{genre.subtitle}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <style>{`
        .rokola-backdrop {
          position: fixed;
          inset: 0;
          z-index: 998;
          background: rgba(3, 7, 16, 0.68);
          backdrop-filter: blur(6px);
          -webkit-backdrop-filter: blur(6px);
        }

        .rokola-dock-sheet {
          position: fixed;
          left: 0;
          right: 0;
          bottom: 0;
          width: 100%;
          z-index: 999;
          display: flex;
          flex-direction: column;
          border-radius: 22px 22px 0 0;
          border-top: 1px solid rgba(255, 255, 255, 0.16);
          background: linear-gradient(180deg, rgba(16, 22, 36, 0.96) 0%, rgba(8, 11, 20, 0.995) 100%);
          backdrop-filter: blur(24px);
          -webkit-backdrop-filter: blur(24px);
          box-shadow: 0 -12px 38px rgba(0, 0, 0, 0.62), 0 1px 0 rgba(56, 189, 248, 0.18) inset;
          padding-bottom: env(safe-area-inset-bottom, 0px);
          box-sizing: border-box;
        }
        .rokola-dock-sheet.is-open {
          border-top-color: rgba(56, 189, 248, 0.42);
        }

        .rokola-bar-head {
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 7px;
          padding: 9px 18px 12px;
          border: none;
          background: transparent;
          color: #f8fafc;
          cursor: pointer;
          touch-action: none;
          box-sizing: border-box;
        }
        .rokola-bar-grip {
          width: 42px;
          height: 4px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.34);
        }
        .rokola-bar-row {
          width: 100%;
          max-width: 820px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
        .rokola-bar-left {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
          text-align: left;
        }
        .rokola-bar-icon {
          width: 34px;
          height: 34px;
          border-radius: 11px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: rgba(56, 189, 248, 0.14);
          border: 1px solid rgba(56, 189, 248, 0.34);
          color: #7dd3fc;
          flex-shrink: 0;
        }
        .rokola-bar-texts {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
        }
        .rokola-bar-title {
          font-size: 0.92rem;
          font-weight: 700;
          color: #ffffff;
          line-height: 1.1;
          letter-spacing: 0.01em;
        }
        .rokola-bar-sub {
          font-size: 0.72rem;
          color: rgba(203, 213, 225, 0.68);
          line-height: 1.15;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .rokola-bar-chevron {
          width: 32px;
          height: 32px;
          border-radius: 999px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: rgba(255, 255, 255, 0.07);
          color: #7dd3fc;
          flex-shrink: 0;
        }

        .rokola-body {
          width: 100%;
          max-height: 0;
          overflow: hidden;
          opacity: 0;
          will-change: max-height, opacity;
          transition: max-height 0.18s cubic-bezier(0.2, 0.9, 0.2, 1), opacity 0.12s ease;
        }
        .rokola-dock-sheet.is-open .rokola-body {
          max-height: 68dvh;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
          opacity: 1;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
        }

        .rokola-genre-grid {
          width: 100%;
          max-width: 820px;
          margin: 0 auto;
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
          padding: 14px 16px 18px;
          box-sizing: border-box;
        }
        @media (max-width: 640px) {
          .rokola-genre-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 9px;
            padding: 12px 14px 16px;
          }
        }

        .rokola-genre-card {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          justify-content: center;
          gap: 3px;
          min-height: 60px;
          padding: 11px 13px;
          border-radius: 15px;
          border: 1px solid rgba(255, 255, 255, 0.1);
          background: rgba(255, 255, 255, 0.045);
          color: #f8fafc;
          text-align: left;
          cursor: pointer;
          transition: transform 0.16s ease, border-color 0.16s ease, background 0.16s ease;
        }
        .rokola-genre-card:hover:not(:disabled) {
          transform: translateY(-2px);
          border-color: rgba(56, 189, 248, 0.42);
          background: rgba(56, 189, 248, 0.1);
        }
        .rokola-genre-card:active:not(:disabled) {
          transform: scale(0.98);
        }
        .rokola-genre-card:disabled {
          opacity: 0.55;
          cursor: wait;
        }
        .rokola-genre-card.is-cyan {
          border-color: rgba(56, 189, 248, 0.34);
          background: rgba(56, 189, 248, 0.09);
        }
        .rokola-genre-card.is-busy {
          border-color: rgba(56, 189, 248, 0.75);
          background: rgba(56, 189, 248, 0.18);
        }
        .rokola-genre-name {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 0.84rem;
          font-weight: 700;
          color: #ffffff;
          line-height: 1.2;
        }
        .rokola-genre-spark {
          color: #38bdf8;
          flex-shrink: 0;
        }
        .rokola-genre-sub {
          font-size: 0.69rem;
          color: rgba(203, 213, 225, 0.64);
          line-height: 1.25;
        }
      `}</style>
    </>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(drawerUi, document.body);
};
