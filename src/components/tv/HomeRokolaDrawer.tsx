import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Dices,
  Disc3,
  Layers,
  Play,
  Search,
  Sparkles
} from 'lucide-react';

export interface RokolaGenreOption {
  code: string;
  themeKey: string;
  label: string;
  subtitle: string;
  accent?: 'cyan' | 'default';
  tone: string;
  glow: string;
  thumbVideoId: string;
}

export const ROKOLA_GENRES: RokolaGenreOption[] = [
  { code: 'A1', themeKey: 'rock nacional', label: 'Rock Nacional', subtitle: 'Clásicos & en español', tone: '#38bdf8', glow: 'rgba(56, 189, 248, 0.24)', thumbVideoId: 'kHPja5eLZdU' },
  { code: 'A2', themeKey: 'tango', label: 'Tango', subtitle: 'Orquestas, voces & Piazzolla', tone: '#f43f5e', glow: 'rgba(244, 63, 94, 0.24)', thumbVideoId: '4CVPiNorbMo' },
  { code: 'A3', themeKey: 'folklore', label: 'Folklore', subtitle: 'Raíz argentina & latam', tone: '#f59e0b', glow: 'rgba(245, 158, 11, 0.22)', thumbVideoId: 'ed9n6WjB_Es' },
  { code: 'A4', themeKey: 'cumbia', label: 'Cumbia', subtitle: 'Clásicos, santafesina & fiesta', tone: '#10b981', glow: 'rgba(16, 185, 129, 0.24)', thumbVideoId: 'wRbKBJg1QFU' },
  { code: 'B1', themeKey: 'salsa', label: 'Salsa', subtitle: 'Brava, Fania & clásica', tone: '#fb7185', glow: 'rgba(251, 113, 133, 0.24)', thumbVideoId: 'khB6DUHpR4o' },
  { code: 'B2', themeKey: 'bolero', label: 'Boleros', subtitle: 'Oro & románticos eternos', tone: '#fbbf24', glow: 'rgba(251, 191, 36, 0.22)', thumbVideoId: 'QQ5NplqmCrM' },
  { code: 'B3', themeKey: 'baladas', label: 'Baladas', subtitle: 'Inolvidables en español', tone: '#e879f9', glow: 'rgba(232, 121, 249, 0.22)', thumbVideoId: 'Z81hsLIY1sQ' },
  { code: 'B4', themeKey: 'jazz', label: 'Jazz', subtitle: 'Spiritual, UK & leyendas', tone: '#818cf8', glow: 'rgba(129, 140, 248, 0.24)', thumbVideoId: 'QUMuDWDVd20' },
  { code: 'C1', themeKey: 'blues', label: 'Blues', subtitle: 'Guitarras & archivo puro', tone: '#60a5fa', glow: 'rgba(96, 165, 250, 0.24)', thumbVideoId: 'r7imYeuAfkg' },
  { code: 'C2', themeKey: 'soul', label: 'Soul & Funk', subtitle: 'Rare soul, Motown & groove', tone: '#a855f7', glow: 'rgba(168, 85, 247, 0.24)', thumbVideoId: 'fOZ-MySzAac' },
  { code: 'C3', themeKey: 'bossa nova', label: 'Brasil & Bossa', subtitle: 'MPB, samba & Río', tone: '#34d399', glow: 'rgba(52, 211, 153, 0.24)', thumbVideoId: 'cxSzri346W0' },
  { code: 'C4', themeKey: 'reggae', label: 'Reggae & Dub', subtitle: 'Roots & Jamaica', tone: '#84cc16', glow: 'rgba(132, 204, 22, 0.22)', thumbVideoId: 'HNBCVM4KbUM' },
  { code: 'D1', themeKey: 'urbano', label: 'Urbano', subtitle: 'Latam & ritmo actual', tone: '#f472b6', glow: 'rgba(244, 114, 182, 0.24)', thumbVideoId: 'tbneQDc2H3I' },
  { code: 'D2', themeKey: 'ambient', label: 'Chill & Noche', subtitle: 'Downtempo & calma', tone: '#22d3ee', glow: 'rgba(34, 211, 238, 0.22)', thumbVideoId: 'oRIgjKn2v9s' },
  { code: 'D3', themeKey: 'estrenos del mes', label: 'Estrenos del Mes', subtitle: 'Nuevos +700k vistas', accent: 'cyan', tone: '#38bdf8', glow: 'rgba(56, 189, 248, 0.32)', thumbVideoId: 'Upwv_9hJbAs' },
  { code: 'D4', themeKey: 'especialistas 4', label: 'Especialistas 4', subtitle: 'Joyas +700k alto impacto', accent: 'cyan', tone: '#67e8f9', glow: 'rgba(103, 232, 249, 0.30)', thumbVideoId: 'HB9Y2LHIT24' }
];

// Sonido mecánico cálido de ficha/selector de rokola (Web Audio API · 0 KB · US$ 0)
let sharedAudioCtx: AudioContext | null = null;
function playRokolaSound(kind: 'tick' | 'select' | 'launch'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtor();
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => undefined);
    }
    const ctx = sharedAudioCtx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'tick') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.032);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
      osc.start(now);
      osc.stop(now + 0.038);
      return;
    }

    if (kind === 'select') {
      // Clic mecánico de botón de rokola + eco cálido
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(990, now + 0.07);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.start(now);
      osc.stop(now + 0.12);
      return;
    }

    // 'launch': acorde breve de moneda cayendo en rokola (2 tonos)
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(587.33, now); // D5
    osc.frequency.setValueAtTime(880, now + 0.065); // A5
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.start(now);
    osc.stop(now + 0.23);
  } catch {
    // silencioso si el navegador bloquea audio antes del gesto
  }
}

interface HomeRokolaDrawerProps {
  loading?: boolean;
  onSelectGenre: (genre: RokolaGenreOption) => void;
  onLaunchMix?: (genres: RokolaGenreOption[]) => void;
  onSearchArtist?: (query: string) => void;
}

export const HomeRokolaDrawer: React.FC<HomeRokolaDrawerProps> = ({
  loading = false,
  onSelectGenre,
  onLaunchMix,
  onSearchArtist
}) => {
  const [open, setOpen] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [mixMode, setMixMode] = useState(false);
  const [selectedMixKeys, setSelectedMixKeys] = useState<string[]>([]);
  const [rouletteIdx, setRouletteIdx] = useState<number | null>(null);
  const [artistQuery, setArtistQuery] = useState('');

  const sheetRef = useRef<HTMLElement | null>(null);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const rouletteTimerRef = useRef<number | null>(null);

  // Estado de arrastre 1:1 directo sobre el DOM (0 re-renders por frame = 60/120fps nativo tipo Lark Player)
  const dragRef = useRef<{
    active: boolean;
    fromBody: boolean;
    startY: number;
    lastY: number;
    lastT: number;
    velocityY: number;
    closedOffsetPx: number;
    currentOffsetPx: number;
    moved: boolean;
  }>({
    active: false,
    fromBody: false,
    startY: 0,
    lastY: 0,
    lastT: 0,
    velocityY: 0,
    closedOffsetPx: 320,
    currentOffsetPx: 320,
    moved: false
  });
  const suppressClickRef = useRef(false);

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

  useEffect(() => {
    return () => {
      if (rouletteTimerRef.current !== null) {
        window.clearTimeout(rouletteTimerRef.current);
      }
    };
  }, []);

  // Bloquear scroll del fondo mientras el cajón está desplegado
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const BAR_PEEK_PX = 64;

  const getClosedOffsetPx = (): number => {
    const el = sheetRef.current;
    if (!el) return 320;
    return Math.max(120, el.offsetHeight - BAR_PEEK_PX);
  };

  const applySheetTransform = (offsetPx: number, animate: boolean) => {
    const el = sheetRef.current;
    if (!el) return;
    el.style.transition = animate
      ? 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)'
      : 'none';
    el.style.transform = `translate3d(0, ${Math.round(offsetPx)}px, 0)`;
  };

  // Sincronizar posición visual cuando cambia `open` o al redimensionar pantalla
  useEffect(() => {
    const sync = () => {
      const closedPx = getClosedOffsetPx();
      dragRef.current.closedOffsetPx = closedPx;
      dragRef.current.currentOffsetPx = open ? 0 : closedPx;
      applySheetTransform(open ? 0 : closedPx, true);
    };
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [open]);

  const startDrag = (clientY: number, fromBody: boolean) => {
    const closedPx = getClosedOffsetPx();
    const startOffset = open ? 0 : closedPx;
    dragRef.current = {
      active: true,
      fromBody,
      startY: clientY,
      lastY: clientY,
      lastT: performance.now(),
      velocityY: 0,
      closedOffsetPx: closedPx,
      currentOffsetPx: startOffset,
      moved: false
    };
  };

  const moveDrag = (clientY: number) => {
    const d = dragRef.current;
    if (!d.active) return;
    const now = performance.now();
    const dt = Math.max(1, now - d.lastT);
    d.velocityY = (clientY - d.lastY) / dt; // px/ms (<0 sube, >0 baja)
    d.lastY = clientY;
    d.lastT = now;

    const deltaY = clientY - d.startY;
    if (d.fromBody && deltaY <= 0) return; // dejar scrollear la lista hacia abajo normalmente
    if (Math.abs(deltaY) > 4) d.moved = true;

    const baseOffset = open ? 0 : d.closedOffsetPx;
    const nextOffset = Math.max(0, Math.min(d.closedOffsetPx, baseOffset + deltaY));
    d.currentOffsetPx = nextOffset;
    applySheetTransform(nextOffset, false);
  };

  const endDrag = () => {
    const d = dragRef.current;
    if (!d.active) return;
    d.active = false;
    if (!d.moved) return;

    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 260);

    // Física ligera tipo Lark Player: un flick rápido (>= 0.22 px/ms) o cruzar 20 % decide al instante
    let shouldOpen = open;
    if (d.velocityY <= -0.22) {
      shouldOpen = true;
    } else if (d.velocityY >= 0.22) {
      shouldOpen = false;
    } else if (!open) {
      shouldOpen = d.currentOffsetPx < d.closedOffsetPx * 0.82;
    } else {
      shouldOpen = d.currentOffsetPx < d.closedOffsetPx * 0.22;
    }

    if (shouldOpen !== open) {
      if (shouldOpen) playRokolaSound('tick');
      setOpen(shouldOpen);
    } else {
      applySheetTransform(open ? 0 : d.closedOffsetPx, true);
    }
  };

  const handleBarTouchStart = (e: React.TouchEvent) => {
    const y = e.touches[0]?.clientY;
    if (typeof y === 'number') startDrag(y, false);
  };

  const handleBarTouchMove = (e: React.TouchEvent) => {
    const y = e.touches[0]?.clientY;
    if (typeof y === 'number') moveDrag(y);
  };

  const handleBarTouchEnd = () => {
    endDrag();
  };

  const handleBarClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (!open) playRokolaSound('tick');
    setOpen((v) => !v);
  };

  // Permitir arrastrar hacia abajo para cerrar cuando el scroll de géneros está arriba de todo
  const handleBodyTouchStart = (e: React.TouchEvent) => {
    if (!open) return;
    const el = bodyScrollRef.current;
    const y = e.touches[0]?.clientY;
    if (el && el.scrollTop <= 2 && typeof y === 'number') {
      startDrag(y, true);
    }
  };

  const handleBodyTouchMove = (e: React.TouchEvent) => {
    if (!dragRef.current.active || !dragRef.current.fromBody) return;
    const y = e.touches[0]?.clientY;
    if (typeof y === 'number') moveDrag(y);
  };

  const handlePick = (genre: RokolaGenreOption) => {
    if (loading || rouletteIdx !== null) return;
    if (mixMode) {
      playRokolaSound('select');
      setSelectedMixKeys((prev) => {
        if (prev.includes(genre.themeKey)) {
          return prev.filter((k) => k !== genre.themeKey);
        }
        if (prev.length >= 3) {
          return [...prev.slice(1), genre.themeKey];
        }
        return [...prev, genre.themeKey];
      });
      return;
    }
    playRokolaSound('launch');
    setActiveKey(genre.themeKey);
    setOpen(false);
    onSelectGenre(genre);
  };

  const handleTriggerMix = () => {
    if (loading || selectedMixKeys.length === 0) return;
    const picked = ROKOLA_GENRES.filter((g) => selectedMixKeys.includes(g.themeKey));
    if (picked.length === 0) return;
    playRokolaSound('launch');
    setOpen(false);
    setSelectedMixKeys([]);
    setMixMode(false);
    if (picked.length === 1 || !onLaunchMix) {
      onSelectGenre(picked[0]);
      return;
    }
    onLaunchMix(picked);
  };

  const handleRoulette = () => {
    if (loading || rouletteIdx !== null) return;
    setMixMode(false);
    setSelectedMixKeys([]);
    const totalSteps = 9;
    let step = 0;
    const finalIdx = Math.floor(Math.random() * ROKOLA_GENRES.length);

    const runStep = () => {
      if (step < totalSteps) {
        const idx = (finalIdx + step * 3 + Math.floor(Math.random() * 4)) % ROKOLA_GENRES.length;
        setRouletteIdx(idx);
        playRokolaSound('tick');
        step++;
        const delay = 55 + step * 14;
        rouletteTimerRef.current = window.setTimeout(runStep, delay);
      } else {
        setRouletteIdx(finalIdx);
        playRokolaSound('launch');
        const winner = ROKOLA_GENRES[finalIdx];
        rouletteTimerRef.current = window.setTimeout(() => {
          setRouletteIdx(null);
          setActiveKey(winner.themeKey);
          setOpen(false);
          onSelectGenre(winner);
        }, 240);
      }
    };
    runStep();
  };

  const handleArtistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = artistQuery.trim();
    if (!clean || loading) return;
    playRokolaSound('launch');
    setArtistQuery('');
    setOpen(false);
    onSearchArtist?.(clean);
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

      {/* Barra fija al borde inferior (100 % ancho) con arrastre 1:1 en GPU (translate3d) tipo Lark Player */}
      <section
        ref={sheetRef}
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
                <Disc3 size={17} className="rokola-vinyl-spin" />
              </span>
              <span className="rokola-bar-texts">
                <span className="rokola-bar-title">Rokola</span>
                <span className="rokola-bar-sub">
                  {open
                    ? mixMode
                      ? 'Elegí 2 o 3 fichas para mezclar tu Onda'
                      : 'Elegí tu ficha, tirá azar o buscá un artista'
                    : 'Deslizá hacia arriba · Elegí tu género'}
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
          {/* Barra superior de herramientas de Rokola: Buscador + Mezclar + Azar */}
          <div className="rokola-toolbar">
            {onSearchArtist && (
              <form className="rokola-search-form" onSubmit={handleArtistSubmit}>
                <Search size={14} className="rokola-search-ic" aria-hidden="true" />
                <input
                  type="text"
                  className="rokola-search-input"
                  value={artistQuery}
                  onChange={(e) => setArtistQuery(e.target.value)}
                  placeholder="O escribí un artista (Charly, Sade, Piazzolla…)"
                  tabIndex={open ? 0 : -1}
                  disabled={loading}
                />
                {artistQuery.trim().length > 0 && (
                  <button
                    type="submit"
                    className="rokola-search-go"
                    aria-label="Armar onda con este artista"
                  >
                    <Play size={12} fill="currentColor" />
                  </button>
                )}
              </form>
            )}

            <div className="rokola-tool-actions">
              <button
                type="button"
                className={`rokola-tool-btn ${mixMode ? 'is-active' : ''}`}
                tabIndex={open ? 0 : -1}
                disabled={loading || rouletteIdx !== null}
                onClick={() => {
                  playRokolaSound('tick');
                  setMixMode((v) => {
                    if (v) setSelectedMixKeys([]);
                    return !v;
                  });
                }}
                title="Combinar 2 o 3 géneros en una misma Onda"
              >
                <Layers size={13} />
                <span>{mixMode ? 'Mezclando' : 'Mezclar'}</span>
              </button>

              <button
                type="button"
                className={`rokola-tool-btn ${rouletteIdx !== null ? 'is-active' : ''}`}
                tabIndex={open ? 0 : -1}
                disabled={loading || rouletteIdx !== null}
                onClick={handleRoulette}
                title="Tirar ficha al azar en la Rokola"
              >
                <Dices size={13} />
                <span>Azar</span>
              </button>
            </div>
          </div>

          <div className="rokola-genre-grid">
            {ROKOLA_GENRES.map((genre, idx) => {
              const isBusy = loading && activeKey === genre.themeKey;
              const isCyan = genre.accent === 'cyan';
              const isSelectedMix = mixMode && selectedMixKeys.includes(genre.themeKey);
              const isRouletteLit = rouletteIdx === idx;
              return (
                <button
                  key={genre.themeKey}
                  type="button"
                  tabIndex={open ? 0 : -1}
                  className={[
                    'rokola-genre-card',
                    isCyan ? 'is-cyan' : '',
                    isBusy ? 'is-busy' : '',
                    isSelectedMix ? 'is-mix-picked' : '',
                    isRouletteLit ? 'is-roulette' : ''
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={
                    {
                      '--rokola-tone': genre.tone,
                      '--rokola-glow': genre.glow
                    } as React.CSSProperties
                  }
                  disabled={loading}
                  onClick={() => handlePick(genre)}
                >
                  <img
                    src={`https://i.ytimg.com/vi/${genre.thumbVideoId}/hqdefault.jpg`}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="rokola-card-thumb"
                    aria-hidden="true"
                  />
                  <span className="rokola-card-scrim" aria-hidden="true" />
                  <span className="rokola-card-vinyl" aria-hidden="true" />
                  <span className="rokola-card-top">
                    <span className="rokola-code-pill">{genre.code}</span>
                    {isSelectedMix && (
                      <span className="rokola-mix-check" aria-hidden="true">
                        <Check size={11} strokeWidth={3} />
                      </span>
                    )}
                    {!isSelectedMix && isCyan && (
                      <Sparkles size={12} className="rokola-genre-spark" aria-hidden="true" />
                    )}
                  </span>
                  <span className="rokola-genre-name">
                    {isBusy ? 'Armando…' : genre.label}
                  </span>
                  <span className="rokola-genre-sub">{genre.subtitle}</span>
                </button>
              );
            })}
          </div>

          {/* Barra flotante para lanzar la mezcla cuando hay fichas seleccionadas */}
          {mixMode && selectedMixKeys.length > 0 && (
            <div className="rokola-mix-footer">
              <button
                type="button"
                className="rokola-mix-launch-btn"
                disabled={loading}
                onClick={handleTriggerMix}
              >
                <Play size={14} fill="currentColor" />
                <span>
                  Lanzar mezcla ({selectedMixKeys.length}/3):{' '}
                  {ROKOLA_GENRES.filter((g) => selectedMixKeys.includes(g.themeKey))
                    .map((g) => g.label)
                    .join(' + ')}
                </span>
              </button>
            </div>
          )}
        </div>
      </section>

      <style>{`
        @keyframes rokolaVinylSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .rokola-vinyl-spin {
          animation: rokolaVinylSpin 9s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .rokola-vinyl-spin { animation: none; }
        }

        .rokola-backdrop {
          position: fixed;
          inset: 0;
          z-index: 998;
          background: linear-gradient(180deg, rgba(3, 7, 16, 0.04) 0%, rgba(3, 7, 16, 0.34) 100%);
        }

        .rokola-dock-sheet {
          position: fixed;
          left: 0;
          right: 0;
          bottom: 0;
          width: 100%;
          height: 68dvh;
          min-height: 430px;
          max-height: 640px;
          z-index: 999;
          display: flex;
          flex-direction: column;
          border-radius: 22px 22px 0 0;
          border-top: 1px solid rgba(255, 255, 255, 0.18);
          background: linear-gradient(180deg, rgba(12, 18, 32, 0.74) 0%, rgba(6, 10, 20, 0.88) 100%);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          box-shadow: 0 -12px 38px rgba(0, 0, 0, 0.48), 0 1px 0 rgba(56, 189, 248, 0.22) inset;
          padding-bottom: env(safe-area-inset-bottom, 0px);
          box-sizing: border-box;
          will-change: transform;
          transform: translate3d(0, calc(100% - 64px), 0);
        }
        .rokola-dock-sheet.is-open {
          border-top-color: rgba(56, 189, 248, 0.44);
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
          border-radius: 999px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: radial-gradient(circle, rgba(56, 189, 248, 0.22) 0%, rgba(15, 23, 42, 0.85) 75%);
          border: 1px solid rgba(56, 189, 248, 0.42);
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
          flex: 1;
          min-height: 0;
          width: 100%;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
          overscroll-behavior: contain;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
        }

        .rokola-toolbar {
          width: 100%;
          max-width: 820px;
          margin: 0 auto;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 12px 16px 2px;
          box-sizing: border-box;
        }
        @media (max-width: 640px) {
          .rokola-toolbar {
            flex-direction: column;
            align-items: stretch;
            padding: 10px 14px 2px;
          }
        }
        .rokola-search-form {
          flex: 1;
          display: flex;
          align-items: center;
          gap: 8px;
          height: 38px;
          padding: 0 8px 0 12px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(255, 255, 255, 0.05);
        }
        .rokola-search-form:focus-within {
          border-color: rgba(56, 189, 248, 0.5);
          background: rgba(56, 189, 248, 0.08);
        }
        .rokola-search-ic {
          color: rgba(148, 163, 184, 0.8);
          flex-shrink: 0;
        }
        .rokola-search-input {
          flex: 1;
          min-width: 0;
          border: none;
          background: transparent;
          color: #f8fafc;
          font-size: 0.8rem;
          outline: none;
        }
        .rokola-search-input::placeholder {
          color: rgba(148, 163, 184, 0.65);
        }
        .rokola-search-go {
          width: 26px;
          height: 26px;
          border-radius: 8px;
          border: none;
          background: #38bdf8;
          color: #06101f;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .rokola-tool-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }
        .rokola-tool-btn {
          flex: 1;
          height: 38px;
          padding: 0 12px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.13);
          background: rgba(255, 255, 255, 0.06);
          color: #e2e8f0;
          font-size: 0.77rem;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          cursor: pointer;
          white-space: nowrap;
          transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
        }
        .rokola-tool-btn:hover:not(:disabled) {
          border-color: rgba(56, 189, 248, 0.45);
          background: rgba(56, 189, 248, 0.12);
          color: #ffffff;
        }
        .rokola-tool-btn.is-active {
          border-color: rgba(56, 189, 248, 0.75);
          background: rgba(56, 189, 248, 0.2);
          color: #7dd3fc;
        }

        .rokola-genre-grid {
          width: 100%;
          max-width: 820px;
          margin: 0 auto;
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 9px;
          padding: 12px 16px 18px;
          box-sizing: border-box;
        }
        @media (max-width: 640px) {
          .rokola-genre-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;
            padding: 10px 14px 16px;
          }
        }

        .rokola-genre-card {
          position: relative;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          justify-content: center;
          gap: 3px;
          min-height: 76px;
          padding: 11px 13px;
          border-radius: 16px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background:
            radial-gradient(circle at 92% 18%, var(--rokola-glow, rgba(56, 189, 248, 0.2)), transparent 62%),
            linear-gradient(155deg, rgba(22, 30, 48, 0.88) 0%, rgba(10, 14, 24, 0.94) 100%);
          color: #f8fafc;
          text-align: left;
          cursor: pointer;
          box-shadow: 0 6px 18px rgba(0, 0, 0, 0.28);
          transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease, box-shadow 0.14s ease;
        }
        .rokola-card-thumb {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center;
          opacity: 0.68;
          filter: saturate(1.18) contrast(1.06);
          transform: scale(1.03);
          pointer-events: none;
          transition: opacity 0.2s ease, transform 0.26s ease;
        }
        .rokola-genre-card:hover:not(:disabled) .rokola-card-thumb {
          opacity: 0.84;
          transform: scale(1.08);
        }
        .rokola-card-scrim {
          position: absolute;
          inset: 0;
          background:
            radial-gradient(circle at 92% 18%, var(--rokola-glow, rgba(56, 189, 248, 0.22)), transparent 60%),
            linear-gradient(100deg, rgba(7, 10, 18, 0.82) 10%, rgba(7, 10, 18, 0.44) 55%, rgba(7, 10, 18, 0.14) 100%);
          pointer-events: none;
        }
        .rokola-card-vinyl {
          position: absolute;
          right: -18px;
          bottom: -18px;
          width: 60px;
          height: 60px;
          border-radius: 999px;
          background:
            radial-gradient(circle, var(--rokola-tone, #38bdf8) 0 7px, #0b101d 7px 11px, transparent 11px),
            repeating-radial-gradient(circle, rgba(255, 255, 255, 0.14) 0 1px, rgba(10, 14, 24, 0.55) 1px 4px);
          opacity: 0.42;
          pointer-events: none;
          transition: transform 0.25s ease, opacity 0.2s ease;
        }
        .rokola-genre-card:hover:not(:disabled) .rokola-card-vinyl {
          transform: translate(-3px, -3px) rotate(35deg);
          opacity: 0.72;
        }
        .rokola-genre-card:hover:not(:disabled) {
          transform: translateY(-2px);
          border-color: var(--rokola-tone, #38bdf8);
          box-shadow: 0 10px 24px rgba(0, 0, 0, 0.4), 0 0 16px var(--rokola-glow, rgba(56, 189, 248, 0.24));
        }
        .rokola-genre-card:active:not(:disabled) {
          transform: scale(0.97);
        }
        .rokola-genre-card:disabled {
          opacity: 0.55;
          cursor: wait;
        }
        .rokola-genre-card.is-cyan {
          border-color: rgba(56, 189, 248, 0.36);
        }
        .rokola-genre-card.is-mix-picked {
          border-color: var(--rokola-tone, #38bdf8);
          box-shadow: 0 0 20px var(--rokola-glow, rgba(56, 189, 248, 0.35));
        }
        .rokola-genre-card.is-roulette {
          border-color: #38bdf8;
          background:
            radial-gradient(circle at 80% 20%, rgba(56, 189, 248, 0.42), transparent 65%),
            linear-gradient(155deg, rgba(26, 44, 72, 0.95) 0%, rgba(12, 20, 36, 0.98) 100%);
          box-shadow: 0 0 24px rgba(56, 189, 248, 0.5);
          transform: scale(1.03);
        }
        .rokola-genre-card.is-busy {
          border-color: rgba(56, 189, 248, 0.8);
        }

        .rokola-card-top {
          position: relative;
          z-index: 1;
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 2px;
        }
        .rokola-code-pill {
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.64rem;
          font-weight: 800;
          letter-spacing: 0.08em;
          padding: 2px 6px;
          border-radius: 6px;
          background: rgba(6, 10, 18, 0.65);
          border: 1px solid rgba(255, 255, 255, 0.12);
          color: var(--rokola-tone, #7dd3fc);
        }
        .rokola-mix-check {
          width: 18px;
          height: 18px;
          border-radius: 999px;
          background: var(--rokola-tone, #38bdf8);
          color: #06101f;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .rokola-genre-name {
          position: relative;
          z-index: 1;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 0.87rem;
          font-weight: 800;
          color: #ffffff;
          line-height: 1.2;
          padding-right: 18px;
          text-shadow: 0 1px 8px rgba(0, 0, 0, 0.95);
        }
        .rokola-genre-spark {
          color: #38bdf8;
          flex-shrink: 0;
        }
        .rokola-genre-sub {
          position: relative;
          z-index: 1;
          font-size: 0.7rem;
          font-weight: 500;
          color: rgba(241, 245, 249, 0.88);
          line-height: 1.22;
          padding-right: 22px;
          text-shadow: 0 1px 6px rgba(0, 0, 0, 0.95);
        }

        .rokola-mix-footer {
          position: sticky;
          bottom: 0;
          width: 100%;
          max-width: 820px;
          margin: 0 auto;
          padding: 8px 14px 14px;
          background: linear-gradient(180deg, rgba(8, 11, 20, 0) 0%, rgba(8, 11, 20, 0.98) 32%);
          box-sizing: border-box;
        }
        .rokola-mix-launch-btn {
          width: 100%;
          height: 44px;
          padding: 0 16px;
          border-radius: 14px;
          border: 1px solid rgba(125, 211, 252, 0.6);
          background: linear-gradient(90deg, #0284c7, #38bdf8);
          color: #04101f;
          font-size: 0.84rem;
          font-weight: 800;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          cursor: pointer;
          box-shadow: 0 10px 26px rgba(56, 189, 248, 0.32);
        }
      `}</style>
    </>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(drawerUi, document.body);
};
