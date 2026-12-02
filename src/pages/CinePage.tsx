import { useNavigate } from 'react-router-dom';
import { Clapperboard, Radio, Search, Tv } from 'lucide-react';
import { YouAppOfficialLogo } from '../components/ui/YouAppOfficialLogo';
import { TvUserSessionMenu } from '../components/tv/TvUserSessionMenu';
import { SpanishMoviesCatalogSection } from '../components/tv/SpanishMoviesCatalogSection';

export default function CinePage() {
  const navigate = useNavigate();

  return (
    <div className="cine-page">
      <div className="cine-bg" aria-hidden="true" />
      <header className="cine-topbar">
        <div className="cine-topbar-left">
          <button
            type="button"
            className="cine-logo-btn"
            onClick={() => navigate('/')}
            aria-label="Ir al inicio de YOUAPP"
          >
            <YouAppOfficialLogo size="sm" theme="dark" />
          </button>
          <span className="cine-brand-pill">
            <Clapperboard size={13} />
            <span>CINE</span>
          </span>
        </div>

        <nav className="cine-nav" aria-label="Navegación principal">
          <button type="button" className="cine-nav-btn" onClick={() => navigate('/senales')}>
            <Radio size={13} />
            <span>Señales</span>
          </button>
          <button type="button" className="cine-nav-btn" onClick={() => navigate('/mitv')}>
            <Tv size={13} />
            <span>MiTV</span>
          </button>
          <button type="button" className="cine-nav-btn active" onClick={() => navigate('/cine')}>
            <Clapperboard size={13} />
            <span>Cine</span>
          </button>
          <button type="button" className="cine-nav-btn" onClick={() => navigate('/search')}>
            <Search size={13} />
            <span>Buscar</span>
          </button>
        </nav>

        <div className="cine-topbar-right">
          <TvUserSessionMenu />
        </div>
      </header>

      <main className="cine-main">
        <SpanishMoviesCatalogSection />
      </main>

      <style>{`
        .cine-page {
          min-height: 100dvh;
          position: relative;
          background: #070a12;
          color: #f8fafc;
          overflow-x: hidden;
        }
        .cine-bg {
          position: fixed;
          inset: 0;
          background:
            radial-gradient(circle at 18% 12%, rgba(56, 189, 248, 0.14), transparent 44%),
            radial-gradient(circle at 82% 18%, rgba(251, 191, 36, 0.1), transparent 40%),
            linear-gradient(180deg, #090d18 0%, #05070e 100%);
          pointer-events: none;
          z-index: 0;
        }
        .cine-topbar {
          position: sticky;
          top: 0;
          z-index: 40;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 20px;
          background: rgba(9, 13, 24, 0.82);
          backdrop-filter: blur(22px);
          -webkit-backdrop-filter: blur(22px);
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        }
        .cine-topbar-left {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .cine-logo-btn {
          background: transparent;
          border: 0;
          padding: 0;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
        }
        .cine-brand-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.08em;
          color: #fde68a;
          background: rgba(251, 191, 36, 0.14);
          border: 1px solid rgba(251, 191, 36, 0.34);
        }
        .cine-nav {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .cine-nav-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(255, 255, 255, 0.06);
          color: rgba(248, 250, 252, 0.86);
          font-size: 12px;
          font-weight: 650;
          cursor: pointer;
        }
        .cine-nav-btn.active {
          background: rgba(251, 191, 36, 0.22);
          border-color: rgba(251, 191, 36, 0.52);
          color: #ffffff;
        }
        .cine-topbar-right {
          display: flex;
          align-items: center;
        }
        .cine-main {
          position: relative;
          z-index: 1;
          max-width: 1320px;
          margin: 0 auto;
          padding: 18px 18px 64px;
        }
        @media (max-width: 768px) {
          .cine-topbar {
            display: none;
          }
          .cine-main {
            padding: 12px 12px 56px;
          }
        }
      `}</style>
    </div>
  );
}
