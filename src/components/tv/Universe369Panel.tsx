import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Compass,
  MapPin,
  Music,
  Play,
  Radio,
  RefreshCw,
  Sparkles,
  Star,
  Tv
} from 'lucide-react';
import {
  UNIVERSE_369_INTERESTS,
  computeUniverse6Signals,
  computeUniverse9Contents,
  loadUniverse369Interests,
  loadUniverse369Metrics,
  recordUniverse369Event,
  saveUniverse369Interests,
  type Universe369Metrics,
  type UniverseContentItem,
  type UniverseInterestId,
  type UniverseRecommendedSignal
} from '../../lib/tv/universe369Engine';
import {
  loadFavoriteSignalIds,
  toggleFavoriteSignalId
} from '../../lib/tv/signals100Catalog';

interface Universe369PanelProps {
  isOwner?: boolean;
}

export function Universe369Panel({ isOwner = true }: Universe369PanelProps) {
  const navigate = useNavigate();
  const [selectedInterests, setSelectedInterests] = useState<UniverseInterestId[]>(() =>
    loadUniverse369Interests()
  );
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteSignalIds());
  const [metrics, setMetrics] = useState<Universe369Metrics>(() => loadUniverse369Metrics());
  const [rotationSeed, setRotationSeed] = useState(0);

  const sixSignals = useMemo(
    () =>
      computeUniverse6Signals({
        interestIds: selectedInterests,
        favoriteIds,
        metrics,
        rotationSeed
      }),
    [selectedInterests, favoriteIds, metrics, rotationSeed]
  );

  const nineContents = useMemo(
    () => computeUniverse9Contents(sixSignals, rotationSeed),
    [sixSignals, rotationSeed]
  );

  const handleToggleInterest = (id: UniverseInterestId) => {
    if (!isOwner) return;
    setSelectedInterests((prev) => {
      if (prev.includes(id)) {
        // Mantener siempre 3 intereses; si toca uno ya elegido, solo dejarlo marcado
        return prev;
      }
      const next = [...prev.slice(1), id].slice(0, 3);
      saveUniverse369Interests(next);
      return next;
    });
  };

  const handleOpenSignal = (rec: UniverseRecommendedSignal) => {
    const updated = recordUniverse369Event(
      rec.role === 'puente' ? 'bridge_open' : 'signal_open',
      rec.signal.id
    );
    setMetrics(updated);
    navigate(rec.route);
  };

  const handleOpenContent = (item: UniverseContentItem) => {
    const updated = recordUniverse369Event('content_play', item.signalId);
    setMetrics(updated);
    navigate(item.route);
  };

  const handleToggleFav = (signalId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const nextFavs = toggleFavoriteSignalId(signalId);
    setFavoriteIds(nextFavs);
  };

  return (
    <section className="u369-wrap" aria-label="Mi Universo 3-6-9">
      <div className="u369-hero">
        <div>
          <div className="u369-hero-badge">
            <Sparkles size={11} color="#64d2ff" />
            <span>YOUAPP 3-6-9 · ATLAS Red Viva</span>
          </div>
          <h2>Mi Universo 3-6-9</h2>
          <p>
            3 intereses elegidos por vos → 6 señales curadas (3 temáticas, 2 territoriales, 1 puente) → 9 contenidos listos para disfrutar.
          </p>
        </div>
        <button
          type="button"
          className="u369-refresh-btn"
          onClick={() => setRotationSeed((s) => s + 1)}
          title="Renovar sugerencias manteniendo tus 3 intereses"
        >
          <RefreshCw size={13} />
          <span>Renovar</span>
        </button>
      </div>

      {/* ETAPA 2: EL 3 — 3 INTERESES PRINCIPALES */}
      <div className="u369-block">
        <div className="u369-block-head">
          <span className="u369-num">3</span>
          <div>
            <h3>Tus 3 intereses principales</h3>
            <span>
              {isOwner
                ? 'Tocá cualquier interés para rotar tu trío principal'
                : 'Los 3 ejes culturales elegidos en este perfil'}
            </span>
          </div>
        </div>

        <div className="u369-interests-grid">
          {UNIVERSE_369_INTERESTS.map((interest) => {
            const active = selectedInterests.includes(interest.id);
            return (
              <button
                key={interest.id}
                type="button"
                className={`u369-interest-chip ${active ? 'is-active' : ''}`}
                onClick={() => handleToggleInterest(interest.id)}
                disabled={!isOwner && !active}
                aria-pressed={active}
              >
                <span>{interest.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ETAPA 3: EL 6 — 6 SEÑALES RECOMENDADAS */}
      <div className="u369-block">
        <div className="u369-block-head">
          <span className="u369-num">6</span>
          <div>
            <h3>6 señales recomendadas por ATLAS</h3>
            <span>3 temáticas · 2 de tu territorio · 1 puente hacia otra comunidad</span>
          </div>
        </div>

        <div className="u369-signals-grid">
          {sixSignals.map((rec) => {
            const isFav = favoriteIds.includes(rec.signal.id);
            return (
              <article
                key={rec.signal.id}
                className={`u369-sig-card is-${rec.role}`}
                role="button"
                tabIndex={0}
                onClick={() => handleOpenSignal(rec)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenSignal(rec);
                  }
                }}
              >
                <div className="u369-sig-media">
                  {rec.thumb ? (
                    <img src={rec.thumb} alt={rec.signal.title} loading="lazy" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="u369-sig-fallback">
                      <Radio size={22} color="#7dd3fc" />
                    </div>
                  )}
                  <div className="u369-sig-scrim" />
                  <span className={`u369-role-pill is-${rec.role}`}>
                    {rec.role === 'territorial' ? (
                      <MapPin size={10} />
                    ) : rec.role === 'puente' ? (
                      <Compass size={10} />
                    ) : (
                      <Radio size={10} />
                    )}
                    <span>{rec.roleLabel}</span>
                  </span>
                  <button
                    type="button"
                    className={`u369-fav-btn ${isFav ? 'is-fav' : ''}`}
                    onClick={(e) => handleToggleFav(rec.signal.id, e)}
                    title={isFav ? 'Quitar de favoritas' : 'Guardar señal en favoritas'}
                    aria-label={isFav ? 'Quitar de favoritas' : 'Guardar señal en favoritas'}
                  >
                    <Star size={12} fill={isFav ? '#fbbf24' : 'none'} color={isFav ? '#fbbf24' : '#ffffff'} />
                  </button>
                  <div className="u369-sig-bottom">
                    <div>
                      <strong>{rec.signal.title}</strong>
                      <span>{rec.reason}</span>
                    </div>
                    <span className="u369-play-dot">
                      <Play size={12} fill="#fff" color="#fff" />
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* ETAPA 4: EL 9 — 9 CONTENIDOS RELEVANTES */}
      <div className="u369-block">
        <div className="u369-block-head">
          <span className="u369-num">9</span>
          <div>
            <h3>9 contenidos para vos hoy</h3>
            <span>Videos, música y lecturas elegidos desde tus 6 señales</span>
          </div>
        </div>

        <div className="u369-contents-grid">
          {nineContents.map((item) => (
            <button
              key={item.id}
              type="button"
              className="u369-content-card"
              onClick={() => handleOpenContent(item)}
            >
              <div className="u369-content-thumb">
                {item.thumb ? (
                  <img src={item.thumb} alt={item.title} loading="lazy" referrerPolicy="no-referrer" />
                ) : (
                  <div className="u369-sig-fallback">
                    {item.kind === 'musica' ? (
                      <Music size={20} color="#7dd3fc" />
                    ) : item.kind === 'libro' || item.kind === 'lectura' ? (
                      <BookOpen size={20} color="#7dd3fc" />
                    ) : (
                      <Tv size={20} color="#7dd3fc" />
                    )}
                  </div>
                )}
                <span className={`u369-kind-badge is-${item.kind}`}>{item.kindLabel}</span>
              </div>
              <div className="u369-content-meta">
                <strong>{item.title}</strong>
                <span>{item.source}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* ETAPA 5: MEDICIÓN REAL DE ELECCIONES */}
      <footer className="u369-metrics-bar" aria-label="Aprendizaje real de ATLAS">
        <span className="u369-metrics-label">
          <Sparkles size={12} color="#64d2ff" />
          <span>ATLAS aprende de tus elecciones reales</span>
        </span>
        <div className="u369-metrics-nums">
          <span>
            <strong>{metrics.signalOpens}</strong> señales abiertas
          </span>
          <em>·</em>
          <span>
            <strong>{metrics.contentPlays}</strong> contenidos reproducidos
          </span>
          <em>·</em>
          <span>
            <strong>{metrics.bridgeExplorations}</strong> puentes explorados
          </span>
        </div>
      </footer>

      <style>{`
        .u369-wrap {
          display: flex;
          flex-direction: column;
          gap: 18px;
          padding: 18px;
          border-radius: 22px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: linear-gradient(160deg, rgba(16, 24, 42, 0.78), rgba(9, 13, 24, 0.88));
          backdrop-filter: blur(22px);
        }
        .u369-hero {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 14px;
          flex-wrap: wrap;
        }
        .u369-hero-badge {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 4px 10px;
          border-radius: 999px;
          background: rgba(10, 132, 255, 0.18);
          border: 1px solid rgba(100, 210, 255, 0.34);
          color: #bae6fd;
          font-size: 11px;
          font-weight: 740;
          margin-bottom: 6px;
        }
        .u369-hero h2 {
          margin: 0 0 4px;
          font-size: 20px;
          font-weight: 820;
          color: #ffffff;
          letter-spacing: -0.02em;
        }
        .u369-hero p {
          margin: 0;
          font-size: 12.5px;
          line-height: 1.45;
          color: rgba(226, 232, 240, 0.78);
          max-width: 640px;
        }
        .u369-refresh-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 14px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.16s ease, transform 0.16s ease;
        }
        .u369-refresh-btn:hover {
          background: rgba(10, 132, 255, 0.28);
          border-color: rgba(100, 210, 255, 0.5);
          transform: translateY(-1px);
        }

        .u369-block {
          display: flex;
          flex-direction: column;
          gap: 12px;
          padding-top: 14px;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
        }
        .u369-block-head {
          display: flex;
          align-items: center;
          gap: 11px;
        }
        .u369-num {
          width: 32px;
          height: 32px;
          border-radius: 11px;
          background: linear-gradient(135deg, #0a84ff, #38bdf8);
          color: #ffffff;
          font-size: 16px;
          font-weight: 860;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          box-shadow: 0 4px 14px rgba(10, 132, 255, 0.35);
        }
        .u369-block-head h3 {
          margin: 0;
          font-size: 15px;
          font-weight: 780;
          color: #ffffff;
        }
        .u369-block-head span {
          font-size: 12px;
          color: rgba(203, 213, 225, 0.74);
        }

        .u369-interests-grid {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }
        .u369-interest-chip {
          padding: 7px 13px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          color: rgba(226, 232, 240, 0.84);
          font-size: 12px;
          font-weight: 660;
          cursor: pointer;
          transition: all 0.16s ease;
        }
        .u369-interest-chip:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.12);
          color: #ffffff;
        }
        .u369-interest-chip.is-active {
          border-color: rgba(100, 210, 255, 0.7);
          background: linear-gradient(135deg, rgba(10, 132, 255, 0.38), rgba(56, 189, 248, 0.24));
          color: #ffffff;
          box-shadow: 0 4px 14px rgba(10, 132, 255, 0.24);
        }
        .u369-interest-chip:disabled {
          opacity: 0.45;
          cursor: default;
        }

        .u369-signals-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
        }
        .u369-sig-card {
          border-radius: 16px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(12, 18, 32, 0.8);
          cursor: pointer;
          transition: transform 0.18s ease, border-color 0.18s ease;
        }
        .u369-sig-card:hover {
          transform: translateY(-2px);
          border-color: rgba(100, 210, 255, 0.5);
        }
        .u369-sig-card.is-puente {
          border-color: rgba(192, 132, 252, 0.42);
        }
        .u369-sig-media {
          position: relative;
          aspect-ratio: 16 / 9;
          background: #0b1120;
          overflow: hidden;
        }
        .u369-sig-media img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .u369-sig-fallback {
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          background: radial-gradient(circle at 30% 20%, rgba(14, 165, 233, 0.24), rgba(15, 23, 42, 0.92));
        }
        .u369-sig-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(7, 10, 19, 0.24) 0%, rgba(7, 10, 19, 0.9) 100%);
        }
        .u369-role-pill {
          position: absolute;
          top: 8px;
          left: 8px;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 8px;
          border-radius: 999px;
          font-size: 10px;
          font-weight: 760;
          backdrop-filter: blur(8px);
          color: #ffffff;
          background: rgba(10, 132, 255, 0.78);
        }
        .u369-role-pill.is-territorial {
          background: rgba(16, 185, 129, 0.78);
        }
        .u369-role-pill.is-puente {
          background: rgba(168, 85, 247, 0.82);
        }
        .u369-fav-btn {
          position: absolute;
          top: 8px;
          right: 8px;
          width: 26px;
          height: 26px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(7, 10, 19, 0.62);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .u369-sig-bottom {
          position: absolute;
          left: 10px;
          right: 10px;
          bottom: 9px;
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 8px;
        }
        .u369-sig-bottom strong {
          display: block;
          font-size: 13px;
          font-weight: 780;
          color: #ffffff;
          line-height: 1.2;
        }
        .u369-sig-bottom span {
          display: block;
          font-size: 10.5px;
          color: rgba(226, 232, 240, 0.8);
          margin-top: 2px;
        }
        .u369-play-dot {
          width: 28px;
          height: 28px;
          border-radius: 999px;
          background: rgba(10, 132, 255, 0.9);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .u369-contents-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
        }
        .u369-content-card {
          display: flex;
          flex-direction: column;
          padding: 0;
          border-radius: 14px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.1);
          background: rgba(255, 255, 255, 0.04);
          text-align: left;
          cursor: pointer;
          transition: transform 0.16s ease, border-color 0.16s ease, background 0.16s ease;
        }
        .u369-content-card:hover {
          transform: translateY(-2px);
          border-color: rgba(100, 210, 255, 0.45);
          background: rgba(255, 255, 255, 0.07);
        }
        .u369-content-thumb {
          position: relative;
          width: 100%;
          aspect-ratio: 16 / 9;
          background: #0b1120;
          overflow: hidden;
        }
        .u369-content-thumb img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .u369-kind-badge {
          position: absolute;
          bottom: 6px;
          left: 6px;
          padding: 2px 7px;
          border-radius: 999px;
          font-size: 9.5px;
          font-weight: 760;
          color: #ffffff;
          background: rgba(15, 23, 42, 0.84);
          border: 1px solid rgba(255, 255, 255, 0.16);
        }
        .u369-kind-badge.is-musica {
          background: rgba(217, 70, 239, 0.78);
        }
        .u369-kind-badge.is-libro,
        .u369-kind-badge.is-lectura {
          background: rgba(245, 158, 11, 0.82);
        }
        .u369-content-meta {
          padding: 9px 10px 11px;
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .u369-content-meta strong {
          font-size: 12.2px;
          font-weight: 720;
          color: #f8fafc;
          line-height: 1.3;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .u369-content-meta span {
          font-size: 10.5px;
          color: rgba(186, 230, 253, 0.74);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .u369-metrics-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
          padding: 10px 14px;
          border-radius: 14px;
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.09);
          font-size: 12px;
          color: rgba(226, 232, 240, 0.82);
        }
        .u369-metrics-label {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-weight: 700;
          color: #bae6fd;
        }
        .u369-metrics-nums {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .u369-metrics-nums strong {
          color: #ffffff;
        }
        .u369-metrics-nums em {
          font-style: normal;
          opacity: 0.45;
        }

        @media (max-width: 820px) {
          .u369-signals-grid,
          .u369-contents-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 520px) {
          .u369-signals-grid,
          .u369-contents-grid {
            grid-template-columns: minmax(0, 1fr);
          }
        }
      `}</style>
    </section>
  );
}
