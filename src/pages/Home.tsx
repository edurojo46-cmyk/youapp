import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Tv,
  Radio,
  Film,
  ChevronLeft,
  ChevronRight,
  Music,
  BookOpen,
  Bookmark,
  Clock,
  Play,
  Sparkles,
  Star,
  User
} from 'lucide-react';
import { TvUserSessionMenu } from '../components/tv/TvUserSessionMenu';
import { YouAppOfficialLogo } from '../components/ui/YouAppOfficialLogo';
import { AtlasBuildSignalBox } from '../components/tv/AtlasBuildSignalBox';
import {
  FAVORITE_SIGNALS_CHANGED_EVENT,
  SIGNALS_100_CATALOG,
  findSignal100ById,
  loadFavoriteSignalIds
} from '../lib/tv/signals100Catalog';
import { useWatchContinuityStore } from '../lib/tv/watchContinuityStore';
import { useAtlasAuthStore } from '../store/atlas/atlasAuthStore';

type HomeThemeFilter = 'all' | 'cultura' | 'musica' | 'mundo';

const THEME_TABS: Array<{ id: HomeThemeFilter; label: string }> = [
  { id: 'all', label: 'Destacadas' },
  { id: 'cultura', label: 'Cultura & Saber' },
  { id: 'musica', label: 'Música & Escena' },
  { id: 'mundo', label: 'Deportes & Mundo' }
];

const BASE_FEATURED_SIGNALS = [
  ...SIGNALS_100_CATALOG.filter((s) => s.theme === 'cultura').slice(0, 5),
  ...SIGNALS_100_CATALOG.filter((s) => s.theme === 'musica').slice(0, 5),
  ...SIGNALS_100_CATALOG.filter((s) => s.theme === 'mundo').slice(0, 5)
];

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export default function Home() {
  const navigate = useNavigate();
  const { user } = useAtlasAuthStore();
  const entriesByScope = useWatchContinuityStore((s) => s.entriesByScope);
  const getLatestForUser = useWatchContinuityStore((s) => s.getLatestForUser);
  void entriesByScope;
  const recentCheckpoints = getLatestForUser(user?.id, 6);

  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteSignalIds());
  const [activeTheme, setActiveTheme] = useState<HomeThemeFilter>('all');
  const signalsTrackRef = useRef<HTMLDivElement | null>(null);

  const scrollSignalsTrack = (dir: -1 | 1) => {
    const track = signalsTrackRef.current;
    if (!track) return;
    const step = Math.max(260, Math.round(track.clientWidth * 0.78));
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollBy({
      left: dir * step,
      behavior: reduceMotion ? 'auto' : 'smooth'
    });
  };

  useEffect(() => {
    const syncFavs = () => setFavoriteIds(loadFavoriteSignalIds());
    window.addEventListener(FAVORITE_SIGNALS_CHANGED_EVENT, syncFavs);
    return () => window.removeEventListener(FAVORITE_SIGNALS_CHANGED_EVENT, syncFavs);
  }, []);

  const featuredSignals = useMemo(() => {
    const out: Array<(typeof SIGNALS_100_CATALOG)[number] & { isFav?: boolean }> = [];
    const seen = new Set<string>();
    const favSet = new Set(favoriteIds);

    if (activeTheme === 'all') {
      for (const fid of favoriteIds) {
        const found = findSignal100ById(fid);
        if (found && !seen.has(found.id)) {
          seen.add(found.id);
          out.push({ ...found, isFav: true });
        }
      }
      for (const sig of BASE_FEATURED_SIGNALS) {
        if (!seen.has(sig.id)) {
          seen.add(sig.id);
          out.push({ ...sig, isFav: favSet.has(sig.id) });
        }
      }
      return out.slice(0, 14);
    }

    return SIGNALS_100_CATALOG.filter((s) => s.theme === activeTheme)
      .slice(0, 14)
      .map((s) => ({ ...s, isFav: favSet.has(s.id) }));
  }, [favoriteIds, activeTheme]);

  const orbAmbientThumb = '/home-keynote-stage-bg.jpg';

  return (
    <div className="home-layout">
      <div
        className="home-ambient-bg"
        aria-hidden="true"
        style={{ backgroundImage: `url(${orbAmbientThumb})` }}
      />
      <div className="home-ambient-veil" aria-hidden="true" />
      <div className="home-spotlight-glow" aria-hidden="true" />

      {/* ── TOP NAV (Desktop) ── */}
      <nav className="home-navbar">
        <YouAppOfficialLogo theme="dark" />

        <div className="nav-links">
          <button
            type="button"
            className="nav-link nav-icon-only"
            onClick={() => navigate('/senales')}
            title="SEÑALES"
            aria-label="SEÑALES"
          >
            <Radio size={17} />
          </button>
          <button
            type="button"
            className="nav-link nav-icon-only"
            onClick={() => navigate('/mitv')}
            title="MITV"
            aria-label="MITV"
          >
            <Tv size={17} />
          </button>
          <button
            type="button"
            className="nav-link nav-icon-only"
            onClick={() => navigate('/youmusic')}
            title="YOU MUSIC"
            aria-label="YOU MUSIC"
          >
            <Music size={17} />
          </button>
          <button
            type="button"
            className="nav-link nav-icon-only"
            onClick={() => navigate('/reels')}
            title="REELS"
            aria-label="REELS"
          >
            <Film size={17} />
          </button>
          <button
            type="button"
            className="nav-link nav-icon-only"
            onClick={() => navigate('/lecturas')}
            title="LECTURAS"
            aria-label="LECTURAS"
          >
            <BookOpen size={17} />
          </button>
          <button
            type="button"
            className="nav-link nav-icon-only"
            onClick={() => navigate('/my-lists')}
            title="MIS LISTAS"
            aria-label="MIS LISTAS"
          >
            <Bookmark size={17} />
          </button>
          <button
            type="button"
            className="nav-link nav-icon-only"
            onClick={() => navigate('/search')}
            title="BUSCAR"
            aria-label="BUSCAR"
          >
            <Search size={17} />
          </button>
        </div>

        <div className="user-area">
          <TvUserSessionMenu variant="glass" />
        </div>
      </nav>

      <main className="home-main">
        {/* ── 1. HERO SPOTLIGHT OLED + LIQUID GLASS ── */}
        <section className="home-hero" aria-label="Armá tu propio canal de TV">
          <div className="home-hero-copy">
            <span className="home-hero-eyebrow">
              <Sparkles size={12} color="#64d2ff" />
              <span>YOUAPP TV · MOTOR ATLAS</span>
            </span>
            <h1>¿Qué canal querés ver hoy?</h1>
            <p>
              Escribí un tema y ATLAS arma tu propia señal de 10 videos — los 3 más actuales primero, lista para ver y compartir.
            </p>
          </div>

          <div className="home-hero-spotlight">
            <AtlasBuildSignalBox />
          </div>
        </section>

        {/* ── 2. SEGUIR VIENDO (solo si hay historial real) ── */}
        {recentCheckpoints.length > 0 && (
          <section className="home-section" aria-label="Seguir viendo">
            <div className="home-sec-head">
              <div className="home-sec-title">
                <Clock size={16} color="#64d2ff" />
                <h2>Seguir viendo</h2>
              </div>
              <button
                type="button"
                className="home-sec-link"
                onClick={() => navigate('/perfil')}
              >
                <span>Ver historial</span>
                <ChevronRight size={14} />
              </button>
            </div>

            <div className="home-hscroll">
              {recentCheckpoints.map((cp) => {
                const pct =
                  cp.durationSec > 0
                    ? Math.min(100, Math.max(4, Math.round((cp.positionSec / cp.durationSec) * 100)))
                    : 15;
                return (
                  <button
                    key={`${cp.signalId}-${cp.blockId}`}
                    type="button"
                    className="home-cw-card"
                    onClick={() => navigate(cp.route || '/misenal1')}
                  >
                    <div className="home-cw-thumb">
                      {cp.thumbnailUrl ? (
                        <img src={cp.thumbnailUrl} alt={cp.blockTitle} loading="lazy" referrerPolicy="no-referrer" />
                      ) : (
                        <div className="home-cw-fallback">
                          <Play size={18} color="#7dd3fc" />
                        </div>
                      )}
                      <span className="home-cw-time">{formatTime(cp.positionSec)}</span>
                      <div className="home-cw-bar">
                        <span style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                    <strong className="home-cw-title">{cp.blockTitle}</strong>
                    <span className="home-cw-sub">{cp.signalName}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* ── 3. SEÑALES LISTAS PARA SINTONIZAR (con filtro rápido de categoría) ── */}
        <section
          className="home-section"
          aria-roledescription="carousel"
          aria-label="Señales listas para sintonizar"
        >
          <div className="home-sec-head">
            <div className="home-sec-head-left">
              <div className="home-sec-title">
                <Radio size={16} color="#64d2ff" />
                <h2>Señales listas para sintonizar</h2>
              </div>
              <div className="home-theme-pills" role="tablist" aria-label="Filtrar señales por temática">
                {THEME_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTheme === tab.id}
                    className={`home-theme-pill ${activeTheme === tab.id ? 'active' : ''}`}
                    onClick={() => {
                      setActiveTheme(tab.id);
                      if (signalsTrackRef.current) signalsTrackRef.current.scrollLeft = 0;
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="home-sec-controls">
              <div className="home-carousel-nav">
                <button
                  type="button"
                  className="home-carousel-btn"
                  onClick={() => scrollSignalsTrack(-1)}
                  aria-label="Ver señales anteriores"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  className="home-carousel-btn"
                  onClick={() => scrollSignalsTrack(1)}
                  aria-label="Ver señales siguientes"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
              <button
                type="button"
                className="home-sig-all-btn"
                onClick={() => navigate('/senales')}
              >
                <span>Las 100 señales</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          <div
            ref={signalsTrackRef}
            className="home-hscroll"
            role="group"
            aria-label="Lista de señales destacadas"
          >
            {featuredSignals.map((sig, idx) => (
              <button
                key={sig.id}
                type="button"
                className="home-sig-card"
                aria-label={`${sig.title} (${idx + 1} de ${featuredSignals.length})`}
                onClick={() => navigate(`/misenal1?signal=${encodeURIComponent(sig.id)}`)}
              >
                <img
                  src={`https://i.ytimg.com/vi/${sig.coverVideoId}/hqdefault.jpg`}
                  alt={sig.title}
                  width={480}
                  height={270}
                  loading={idx >= 4 ? 'lazy' : undefined}
                  {...({
                    fetchPriority: idx < 2 ? 'high' : idx >= 4 ? 'low' : undefined
                  } as any)}
                  referrerPolicy="no-referrer"
                />
                <div className="home-sig-scrim" />
                <span className="home-sig-pill" style={{ borderColor: sig.accent }}>
                  {sig.isFav ? (
                    <Star size={10} fill="#fbbf24" color="#fbbf24" />
                  ) : (
                    <Radio size={10} color="#64d2ff" />
                  )}
                  <span>{sig.isFav ? 'Favorita' : `${sig.videos.length} videos`}</span>
                </span>
                <span className="home-sig-play-orb" aria-hidden="true">
                  <Play size={13} fill="#ffffff" color="#ffffff" />
                </span>
                <div className="home-sig-info">
                  <strong>{sig.title}</strong>
                  <span>{sig.subtitle}</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* ── 4. BENTO GRID SHOWCASE: TU ECOSISTEMA YOUAPP ── */}
        <section className="home-section" aria-label="Tu ecosistema YOUAPP">
          <div className="home-sec-head">
            <div className="home-sec-title">
              <h2>Tu ecosistema</h2>
            </div>
          </div>

          <div className="home-bento-grid">
            <button type="button" className="home-bento-card is-featured is-tv" onClick={() => navigate('/mitv')}>
              <div className="home-bento-top">
                <span className="home-eco-ico is-tv">
                  <Tv size={20} />
                </span>
                <span className="home-bento-tag is-live">EN VIVO</span>
              </div>
              <div className="home-bento-body">
                <strong>MiTV</strong>
                <span>Tu programación diaria, enlaces propios y canales de TV en vivo en una sola grilla.</span>
              </div>
              <span className="home-bento-cta">
                Abrir MiTV <ChevronRight size={14} />
              </span>
            </button>

            <button type="button" className="home-bento-card is-featured is-music" onClick={() => navigate('/youmusic')}>
              <div className="home-bento-top">
                <span className="home-eco-ico is-music">
                  <Music size={20} />
                </span>
                <span className="home-bento-tag">+40.000 RADIOS</span>
              </div>
              <div className="home-bento-body">
                <strong>YouMusic</strong>
                <span>Tus listas musicales, Mi Señal Musical y radios online de todo el mundo sin cortes.</span>
              </div>
              <span className="home-bento-cta">
                Abrir YouMusic <ChevronRight size={14} />
              </span>
            </button>

            <div className="home-bento-card is-compact is-read">
              <button
                type="button"
                className="home-bento-hit"
                onClick={() => navigate('/lecturas')}
              >
                <span className="home-eco-ico is-read">
                  <BookOpen size={19} />
                </span>
                <div className="home-bento-body">
                  <strong>Lecturas y Reels</strong>
                  <span>Noticias, artículos y videos cortos en formato ágil.</span>
                </div>
              </button>
              <button
                type="button"
                className="home-eco-mini-pill"
                onClick={() => navigate('/reels')}
                title="Abrir Reels"
              >
                <Film size={12} />
                <span>Ir a Reels</span>
              </button>
            </div>

            <button type="button" className="home-bento-card is-compact is-profile" onClick={() => navigate('/perfil')}>
              <span className="home-eco-ico is-profile">
                <User size={19} />
              </span>
              <div className="home-bento-body">
                <strong>Mi Perfil</strong>
                <span>Tu portada, señales por categoría, Me gusta y comentarios del creador.</span>
              </div>
              <ChevronRight size={16} className="home-eco-arrow" />
            </button>
          </div>
        </section>
      </main>

      <style>{`
        /* UI UX Pro Max: OLED Dark Cinema (#05070D) + Liquid Glass + Bento Grid Showcase */
        .home-layout {
          position: relative;
          isolation: isolate;
          min-height: 100dvh;
          background-color: #05070d;
          color: #f8fafc;
          display: flex;
          flex-direction: column;
          font-family: var(--you-font-sans, 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif);
          -webkit-font-smoothing: antialiased;
          overflow-x: hidden;
          padding-bottom: 64px;
        }
        .home-ambient-bg {
          position: fixed;
          inset: -14px;
          z-index: 0;
          background-color: #05070d;
          background-size: cover;
          background-position: center;
          opacity: 0.34;
          filter: brightness(0.6) saturate(1.15) contrast(1.12);
          transform: scale(1.03) translateZ(0);
          contain: strict;
          pointer-events: none;
          overflow: hidden;
        }
        .home-ambient-veil {
          position: fixed;
          inset: 0;
          z-index: 1;
          background:
            radial-gradient(ellipse 80% 55% at 50% 0%, rgba(14, 165, 233, 0.16) 0%, rgba(5, 7, 13, 0) 65%),
            linear-gradient(180deg, rgba(5, 7, 13, 0.58) 0%, rgba(5, 7, 13, 0.84) 48%, #05070d 100%);
          pointer-events: none;
        }
        .home-spotlight-glow {
          position: fixed;
          top: -120px;
          left: 50%;
          transform: translateX(-50%);
          width: min(920px, 95vw);
          height: 420px;
          z-index: 1;
          background: radial-gradient(circle, rgba(0, 113, 227, 0.24) 0%, rgba(56, 189, 248, 0.08) 42%, transparent 72%);
          pointer-events: none;
        }
        .home-layout > *:not(.home-ambient-bg):not(.home-ambient-veil):not(.home-spotlight-glow) {
          position: relative;
          z-index: 2;
        }

        /* ── TOP NAVBAR ── */
        .home-navbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 16px;
          padding: 12px 28px;
          background: rgba(5, 7, 13, 0.72);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          position: sticky;
          top: 0;
          z-index: 60;
        }
        .nav-links {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
        }
        .nav-link.nav-icon-only {
          width: 36px;
          height: 36px;
          padding: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.12);
          color: rgba(248, 250, 252, 0.84);
          cursor: pointer;
          transition: background 150ms ease-out, color 150ms ease-out, border-color 150ms ease-out, scale 150ms ease-out;
        }
        .nav-link.nav-icon-only:hover {
          color: #ffffff;
          background: rgba(255, 255, 255, 0.15);
          border-color: rgba(100, 210, 255, 0.55);
        }
        .nav-link.nav-icon-only:active {
          scale: 0.94;
        }
        .user-area {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        /* ── MAIN CONTAINER ── */
        .home-main {
          width: 100%;
          max-width: 1120px;
          margin: 0 auto;
          padding: 34px 22px 0;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          gap: 36px;
        }

        /* ── 1. HERO SPOTLIGHT ── */
        .home-hero {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 22px;
          padding: 10px 0 4px;
        }
        .home-hero-copy {
          text-align: center;
          max-width: 720px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 10px;
        }
        .home-hero-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 5px 13px;
          border-radius: 999px;
          background: rgba(14, 165, 233, 0.14);
          border: 1px solid rgba(56, 189, 248, 0.38);
          color: #bae6fd;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.08em;
        }
        .home-hero-copy h1 {
          margin: 0;
          font-size: clamp(30px, 5vw, 50px);
          font-weight: 850;
          letter-spacing: -0.03em;
          line-height: 1.08;
          background: linear-gradient(180deg, #ffffff 0%, #dbeafe 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          color: #ffffff;
        }
        .home-hero-copy p {
          margin: 0;
          font-size: 15px;
          line-height: 1.5;
          color: rgba(226, 232, 240, 0.78);
        }
        .home-hero-spotlight {
          width: 100%;
          max-width: 880px;
          padding: 4px;
          border-radius: 24px;
          background: linear-gradient(145deg, rgba(100, 210, 255, 0.32), rgba(255, 255, 255, 0.06) 45%, rgba(0, 113, 227, 0.25));
          box-shadow:
            0 24px 64px rgba(0, 0, 0, 0.65),
            0 0 0 1px rgba(255, 255, 255, 0.08);
        }

        /* ── SECCIONES ── */
        .home-section {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .home-sec-head {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
        }
        .home-sec-head-left {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .home-sec-title {
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }
        .home-sec-title h2 {
          margin: 0;
          font-size: 18px;
          font-weight: 800;
          letter-spacing: -0.015em;
          color: #ffffff;
        }
        .home-theme-pills {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .home-theme-pill {
          padding: 5px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          color: rgba(226, 232, 240, 0.78);
          font-size: 12px;
          font-weight: 680;
          cursor: pointer;
          touch-action: manipulation;
          transition: background 150ms ease-out, color 150ms ease-out, border-color 150ms ease-out, scale 150ms ease-out;
        }
        .home-theme-pill:hover {
          background: rgba(255, 255, 255, 0.12);
          color: #ffffff;
        }
        .home-theme-pill.active {
          background: #0071e3;
          border-color: #64d2ff;
          color: #ffffff;
          box-shadow: 0 4px 16px rgba(0, 113, 227, 0.42);
        }
        .home-theme-pill:active {
          scale: 0.96;
        }
        .home-sec-link {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          border: 0;
          background: transparent;
          color: #7dd3fc;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          padding: 4px 6px;
        }
        .home-sec-link:hover {
          color: #ffffff;
        }
        .home-sec-controls {
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }
        .home-carousel-nav {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .home-carousel-btn {
          width: 34px;
          height: 34px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.06);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          touch-action: manipulation;
          transition: background 150ms ease-out, border-color 150ms ease-out, scale 150ms ease-out;
        }
        .home-carousel-btn:hover {
          background: rgba(255, 255, 255, 0.16);
          border-color: rgba(100, 210, 255, 0.55);
        }
        .home-carousel-btn:active {
          scale: 0.94;
        }
        .home-sig-all-btn {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 8px 15px;
          border-radius: 999px;
          border: 1px solid rgba(100, 210, 255, 0.42);
          background: rgba(0, 113, 227, 0.24);
          color: #e0f2fe;
          font-size: 12px;
          font-weight: 720;
          cursor: pointer;
          white-space: nowrap;
          touch-action: manipulation;
          transition: background 150ms ease-out, scale 150ms ease-out;
        }
        .home-sig-all-btn:hover {
          background: #0071e3;
          color: #ffffff;
        }
        .home-sig-all-btn:active {
          scale: 0.97;
        }

        /* ── CARRUSELES HORIZONTALES (Scroll Snap + Overscroll-X Contain) ── */
        .home-hscroll {
          display: flex;
          flex-wrap: nowrap;
          gap: 14px;
          overflow-x: auto;
          scroll-snap-type: x mandatory;
          overscroll-behavior-x: contain;
          touch-action: manipulation;
          scrollbar-width: none;
          -webkit-overflow-scrolling: touch;
          padding: 4px 2px 6px;
        }
        @media (prefers-reduced-motion: no-preference) {
          .home-hscroll {
            scroll-behavior: smooth;
          }
        }
        .home-hscroll::-webkit-scrollbar {
          display: none;
        }
        .home-hscroll > * {
          scroll-snap-align: start;
        }
        .home-layout :where(button, a, [tabindex]):focus-visible {
          outline: 2px solid #64d2ff;
          outline-offset: 3px;
        }

        /* ── 2. TARJETAS SEGUIR VIENDO ── */
        .home-cw-card {
          width: 224px;
          flex-shrink: 0;
          padding: 9px;
          border-radius: 16px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(15, 20, 32, 0.82);
          color: #ffffff;
          text-align: left;
          display: flex;
          flex-direction: column;
          gap: 7px;
          cursor: pointer;
          transition: transform 160ms ease-out, border-color 160ms ease-out, scale 150ms ease-out;
        }
        .home-cw-card:hover {
          transform: translateY(-2px);
          border-color: rgba(100, 210, 255, 0.55);
        }
        .home-cw-card:active {
          scale: 0.98;
        }
        .home-cw-thumb {
          position: relative;
          width: 100%;
          aspect-ratio: 16 / 9;
          border-radius: 11px;
          overflow: hidden;
          background: #000000;
        }
        .home-cw-thumb img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .home-cw-fallback {
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, #111827, #1d4ed8);
        }
        .home-cw-time {
          position: absolute;
          right: 6px;
          bottom: 8px;
          padding: 2px 6px;
          border-radius: 6px;
          background: rgba(0, 0, 0, 0.84);
          font-size: 10px;
          font-weight: 700;
        }
        .home-cw-bar {
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          height: 3px;
          background: rgba(255, 255, 255, 0.22);
        }
        .home-cw-bar span {
          display: block;
          height: 100%;
          background: #0a84ff;
        }
        .home-cw-title {
          font-size: 12.5px;
          font-weight: 730;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .home-cw-sub {
          font-size: 11px;
          color: rgba(226, 232, 240, 0.65);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        /* ── 3. TARJETAS DE SEÑALES CINEMA 16:9 ── */
        .home-sig-card {
          position: relative;
          width: 268px;
          aspect-ratio: 16 / 9;
          flex-shrink: 0;
          padding: 0;
          border-radius: 18px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          overflow: hidden;
          background: #0a0f1c;
          cursor: pointer;
          text-align: left;
          box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
          transition: transform 180ms ease-out, border-color 180ms ease-out, box-shadow 180ms ease-out, scale 150ms ease-out;
        }
        .home-sig-card:hover {
          transform: translateY(-3px);
          border-color: rgba(100, 210, 255, 0.65);
          box-shadow: 0 18px 38px rgba(0, 113, 227, 0.24);
        }
        .home-sig-card:active {
          scale: 0.98;
        }
        .home-sig-card img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
          transition: transform 280ms ease-out;
        }
        .home-sig-card:hover img {
          transform: scale(1.04);
        }
        .home-sig-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(5, 7, 13, 0.36) 0%, rgba(5, 7, 13, 0.08) 40%, rgba(5, 7, 13, 0.92) 100%);
        }
        .home-sig-pill {
          position: absolute;
          top: 9px;
          left: 9px;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 9px;
          border-radius: 999px;
          background: rgba(5, 7, 13, 0.82);
          border: 1px solid rgba(100, 210, 255, 0.5);
          color: #ffffff;
          font-size: 10.5px;
          font-weight: 740;
        }
        .home-sig-play-orb {
          position: absolute;
          top: 9px;
          right: 9px;
          width: 30px;
          height: 30px;
          border-radius: 999px;
          background: rgba(0, 113, 227, 0.92);
          border: 1px solid rgba(255, 255, 255, 0.45);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          opacity: 0.92;
          box-shadow: 0 4px 14px rgba(0, 113, 227, 0.45);
        }
        .home-sig-info {
          position: absolute;
          left: 12px;
          right: 12px;
          bottom: 11px;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .home-sig-info strong {
          font-size: 14px;
          font-weight: 780;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .home-sig-info span {
          font-size: 11px;
          color: rgba(226, 232, 240, 0.78);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        /* ── 4. BENTO GRID SHOWCASE (UI UX Pro Max) ── */
        .home-bento-grid {
          display: grid;
          grid-template-columns: repeat(12, minmax(0, 1fr));
          gap: 14px;
        }
        .home-bento-card {
          position: relative;
          overflow: hidden;
          border-radius: 20px;
          border: 1px solid rgba(255, 255, 255, 0.13);
          background: linear-gradient(160deg, rgba(18, 24, 38, 0.88) 0%, rgba(10, 14, 24, 0.94) 100%);
          color: #ffffff;
          text-align: left;
          cursor: pointer;
          transition: transform 180ms ease-out, border-color 180ms ease-out, box-shadow 180ms ease-out, scale 150ms ease-out;
        }
        .home-bento-card:hover {
          transform: translateY(-2px);
          border-color: rgba(100, 210, 255, 0.52);
          box-shadow: 0 16px 36px rgba(0, 0, 0, 0.48);
        }
        .home-bento-card:active {
          scale: 0.99;
        }
        .home-bento-card.is-featured {
          grid-column: span 6;
          padding: 20px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 14px;
          min-height: 158px;
        }
        .home-bento-card.is-featured.is-tv {
          background:
            radial-gradient(circle at 90% 10%, rgba(10, 132, 255, 0.24), transparent 55%),
            linear-gradient(160deg, rgba(16, 24, 42, 0.92), rgba(9, 13, 24, 0.96));
        }
        .home-bento-card.is-featured.is-music {
          background:
            radial-gradient(circle at 90% 10%, rgba(236, 72, 153, 0.22), transparent 55%),
            linear-gradient(160deg, rgba(24, 18, 38, 0.92), rgba(10, 12, 24, 0.96));
        }
        .home-bento-card.is-compact {
          grid-column: span 6;
          padding: 16px 18px;
          display: flex;
          align-items: center;
          gap: 14px;
        }
        .home-bento-card.is-read {
          cursor: default;
        }
        .home-bento-hit {
          display: flex;
          align-items: center;
          gap: 14px;
          flex: 1;
          min-width: 0;
          border: 0;
          background: transparent;
          color: inherit;
          text-align: left;
          padding: 0;
          cursor: pointer;
        }
        .home-bento-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        .home-bento-tag {
          padding: 3px 9px;
          border-radius: 999px;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.05em;
          background: rgba(255, 255, 255, 0.1);
          border: 1px solid rgba(255, 255, 255, 0.18);
          color: #e2e8f0;
        }
        .home-bento-tag.is-live {
          background: rgba(239, 68, 68, 0.2);
          border-color: rgba(248, 113, 113, 0.55);
          color: #fecaca;
        }
        .home-bento-body {
          min-width: 0;
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .home-bento-body strong {
          font-size: 16px;
          font-weight: 800;
          color: #ffffff;
        }
        .home-bento-card.is-compact .home-bento-body strong {
          font-size: 14.5px;
        }
        .home-bento-body span {
          font-size: 12.5px;
          line-height: 1.4;
          color: rgba(226, 232, 240, 0.74);
        }
        .home-bento-cta {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 12.5px;
          font-weight: 760;
          color: #7dd3fc;
        }
        .home-eco-ico {
          width: 42px;
          height: 42px;
          border-radius: 13px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .home-eco-ico.is-tv {
          background: rgba(10, 132, 255, 0.22);
          color: #64d2ff;
        }
        .home-eco-ico.is-music {
          background: rgba(236, 72, 153, 0.22);
          color: #f9a8d4;
        }
        .home-eco-ico.is-read {
          background: rgba(245, 158, 11, 0.22);
          color: #fcd34d;
        }
        .home-eco-ico.is-profile {
          background: rgba(52, 211, 153, 0.22);
          color: #6ee7b7;
        }
        .home-eco-arrow {
          color: rgba(226, 232, 240, 0.55);
          flex-shrink: 0;
        }
        .home-eco-mini-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 7px 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          font-size: 11.5px;
          font-weight: 720;
          cursor: pointer;
          flex-shrink: 0;
        }
        .home-eco-mini-pill:hover {
          background: rgba(100, 210, 255, 0.24);
          border-color: rgba(100, 210, 255, 0.55);
        }

        @media (max-width: 960px) {
          .home-navbar {
            display: none;
          }
        }
        @media (max-width: 720px) {
          .home-bento-card.is-featured,
          .home-bento-card.is-compact {
            grid-column: span 12;
          }
        }
        @media (max-width: 640px) {
          .home-main {
            padding: 16px 12px 0;
            gap: 24px;
          }
          .home-hero {
            padding: 4px 0 0;
            gap: 14px;
          }
          .home-hero-copy p {
            font-size: 13.5px;
          }
          .home-sig-card {
            width: 226px;
          }
          .home-cw-card {
            width: 192px;
          }
          .home-bento-card.is-featured {
            min-height: auto;
            padding: 16px;
          }
        }
      `}</style>
    </div>
  );
}
