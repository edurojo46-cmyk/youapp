import React, { useEffect, useRef, useState } from 'react';
import { ChevronUp, Disc3, Sparkles, X } from 'lucide-react';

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
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const touchStartYRef = useRef<number | null>(null);
  const touchModeRef = useRef<'open' | 'close' | null>(null);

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

  // Gesto táctil en la pestaña inferior: deslizar hacia arriba abre la Rokola
  const handlePillTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
    touchModeRef.current = 'open';
  };

  const handlePillTouchEnd = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null || touchModeRef.current !== 'open') return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
    const deltaY = touchStartYRef.current - endY;
    touchStartYRef.current = null;
    touchModeRef.current = null;
    if (deltaY > 24) {
      setOpen(true);
    }
  };

  // Gesto táctil en el cabezal del cajón: deslizar hacia abajo cierra la Rokola
  const handleSheetTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
    touchModeRef.current = 'close';
    setDragOffsetY(0);
  };

  const handleSheetTouchMove = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null || touchModeRef.current !== 'close') return;
    const curY = e.touches[0]?.clientY ?? touchStartYRef.current;
    const dy = curY - touchStartYRef.current;
    if (dy > 0) {
      setDragOffsetY(Math.min(dy, 260));
    }
  };

  const handleSheetTouchEnd = () => {
    if (touchModeRef.current !== 'close') return;
    const shouldClose = dragOffsetY > 72;
    touchStartYRef.current = null;
    touchModeRef.current = null;
    setDragOffsetY(0);
    if (shouldClose) setOpen(false);
  };

  const handlePick = (genre: RokolaGenreOption) => {
    if (loading) return;
    setActiveKey(genre.themeKey);
    setOpen(false);
    onSelectGenre(genre);
  };

  return (
    <>
      {/* Pestaña deslizante inferior estilo Lark Player (cerrada) */}
      {!open && (
        <div
          className="rokola-pull-dock"
          onTouchStart={handlePillTouchStart}
          onTouchEnd={handlePillTouchEnd}
        >
          <button
            type="button"
            className="rokola-pull-tab"
            onClick={() => setOpen(true)}
            aria-expanded={open}
            aria-label="Abrir Rokola de géneros musicales"
            title="Deslizá hacia arriba o tocá para abrir la Rokola"
          >
            <span className="rokola-pull-grip" aria-hidden="true" />
            <span className="rokola-pull-row">
              <Disc3 size={15} className="rokola-pull-disc" />
              <span className="rokola-pull-title">Rokola</span>
              <span className="rokola-pull-hint">Elegí tu género</span>
              <ChevronUp size={15} className="rokola-pull-chevron" />
            </span>
          </button>
        </div>
      )}

      {/* Backdrop translúcido */}
      {open && (
        <div
          className="rokola-backdrop"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Cajón deslizante de abajo hacia arriba */}
      <section
        className={`rokola-sheet ${open ? 'is-open' : ''}`}
        role="dialog"
        aria-modal={open}
        aria-label="Rokola de géneros musicales"
        aria-hidden={!open}
        style={
          open && dragOffsetY > 0
            ? { transform: `translate3d(0, ${dragOffsetY}px, 0)`, transition: 'none' }
            : undefined
        }
      >
        <div
          className="rokola-sheet-head"
          onTouchStart={handleSheetTouchStart}
          onTouchMove={handleSheetTouchMove}
          onTouchEnd={handleSheetTouchEnd}
        >
          <div className="rokola-sheet-handle" aria-hidden="true" />
          <div className="rokola-sheet-titlebar">
            <div className="rokola-sheet-titlewrap">
              <span className="rokola-sheet-badge" aria-hidden="true">
                <Disc3 size={16} />
              </span>
              <div>
                <h2 className="rokola-sheet-title">Rokola YOUAPP</h2>
                <p className="rokola-sheet-sub">
                  Tocá un género y armamos tu Onda al instante
                </p>
              </div>
            </div>
            <button
              type="button"
              className="rokola-sheet-close"
              onClick={() => setOpen(false)}
              aria-label="Cerrar Rokola"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="rokola-genre-grid">
          {ROKOLA_GENRES.map((genre) => {
            const isBusy = loading && activeKey === genre.themeKey;
            const isCyan = genre.accent === 'cyan';
            return (
              <button
                key={genre.themeKey}
                type="button"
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
      </section>

      <style>{`
        .rokola-pull-dock {
          position: fixed;
          left: 0;
          right: 0;
          bottom: 0;
          width: 100%;
          z-index: 42;
          pointer-events: auto;
        }
        .rokola-pull-tab {
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 9px 20px calc(12px + env(safe-area-inset-bottom, 0px));
          border-radius: 20px 20px 0 0;
          border: none;
          border-top: 1px solid rgba(255, 255, 255, 0.16);
          background: linear-gradient(180deg, rgba(16, 22, 36, 0.92) 0%, rgba(8, 12, 22, 0.98) 100%);
          backdrop-filter: blur(22px);
          -webkit-backdrop-filter: blur(22px);
          color: #f1f5f9;
          cursor: pointer;
          box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.52), 0 1px 0 rgba(56, 189, 248, 0.16) inset;
          transition: background 0.2s ease, border-color 0.2s ease;
          touch-action: pan-y;
        }
        .rokola-pull-tab:hover {
          border-top-color: rgba(56, 189, 248, 0.45);
          background: linear-gradient(180deg, rgba(20, 30, 48, 0.96) 0%, rgba(10, 15, 28, 0.99) 100%);
        }
        .rokola-pull-grip {
          width: 42px;
          height: 4px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.36);
        }
        .rokola-pull-row {
          width: 100%;
          max-width: 720px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          font-size: 0.84rem;
          line-height: 1;
        }
        .rokola-pull-disc {
          color: #38bdf8;
        }
        .rokola-pull-title {
          font-weight: 700;
          letter-spacing: 0.02em;
          color: #ffffff;
        }
        .rokola-pull-hint {
          color: rgba(226, 232, 240, 0.62);
          font-size: 0.72rem;
          font-weight: 500;
        }
        .rokola-pull-chevron {
          color: rgba(56, 189, 248, 0.9);
        }

        .rokola-backdrop {
          position: fixed;
          inset: 0;
          z-index: 64;
          background: rgba(3, 7, 16, 0.64);
          backdrop-filter: blur(6px);
          -webkit-backdrop-filter: blur(6px);
          animation: rokolaFadeIn 0.2s ease;
        }
        @keyframes rokolaFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        .rokola-sheet {
          position: fixed;
          left: 0;
          right: 0;
          bottom: 0;
          z-index: 65;
          width: 100%;
          max-height: 78vh;
          display: flex;
          flex-direction: column;
          border-radius: 24px 24px 0 0;
          border: none;
          border-top: 1px solid rgba(255, 255, 255, 0.16);
          background: linear-gradient(180deg, rgba(14, 19, 32, 0.98) 0%, rgba(8, 11, 20, 0.995) 100%);
          backdrop-filter: blur(24px);
          -webkit-backdrop-filter: blur(24px);
          box-shadow: 0 -18px 50px rgba(0, 0, 0, 0.65);
          transform: translate3d(0, 105%, 0);
          opacity: 0;
          pointer-events: none;
          transition: transform 0.34s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease;
          padding-bottom: calc(16px + env(safe-area-inset-bottom, 0px));
        }
        .rokola-sheet.is-open {
          transform: translate3d(0, 0, 0);
          opacity: 1;
          pointer-events: auto;
        }

        .rokola-sheet-head {
          padding: 10px 18px 12px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          touch-action: none;
          cursor: grab;
        }
        .rokola-sheet-handle {
          width: 40px;
          height: 4px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.28);
          margin: 0 auto 12px;
        }
        .rokola-sheet-titlebar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
        .rokola-sheet-titlewrap {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .rokola-sheet-badge {
          width: 34px;
          height: 34px;
          border-radius: 12px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: rgba(56, 189, 248, 0.14);
          border: 1px solid rgba(56, 189, 248, 0.32);
          color: #7dd3fc;
          flex-shrink: 0;
        }
        .rokola-sheet-title {
          margin: 0;
          font-size: 0.98rem;
          font-weight: 700;
          color: #f8fafc;
          letter-spacing: -0.01em;
        }
        .rokola-sheet-sub {
          margin: 2px 0 0;
          font-size: 0.74rem;
          color: rgba(203, 213, 225, 0.68);
        }
        .rokola-sheet-close {
          width: 34px;
          height: 34px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(255, 255, 255, 0.06);
          color: #e2e8f0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .rokola-sheet-close:hover {
          background: rgba(255, 255, 255, 0.14);
        }

        .rokola-genre-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
          padding: 14px 18px 8px;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
        }
        @media (max-width: 640px) {
          .rokola-genre-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 9px;
            padding: 12px 14px 8px;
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
};
