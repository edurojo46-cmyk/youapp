import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePlayerStore } from '../../store/usePlayerStore';
import { Compass, Handshake, MapPin, Radio, Sparkles, Trash2 } from 'lucide-react';
import {
  ATLAS_GEO_CHANGED_EVENT,
  GEO_SCOPE_OPTIONS,
  GEO_THEME_OPTIONS,
  QUICK_GEO_ZONES,
  addGeoOfferZone,
  addGeoTargetZone,
  findLocalRepeaterMatches,
  loadGeoOffers,
  loadGeoTargets,
  removeGeoOfferZone,
  removeGeoTargetZone,
  resolveGeoHierarchy,
  type GeoOfferZone,
  type GeoRelationType,
  type GeoScope,
  type GeoTargetZone
} from '../../lib/tv/atlasGeoStore';

interface AtlasGeoPanelProps {
  signalId?: string;
  variant?: 'light' | 'dark';
  onNavigateAway?: () => void;
}

export const AtlasGeoPanel: React.FC<AtlasGeoPanelProps> = ({
  signalId,
  variant = 'light',
  onNavigateAway
}) => {
  const navigate = useNavigate();
  const effectiveSignalId = signalId || 'default-signal';
  const [geoScope, setGeoScope] = useState<GeoScope>('barrio');
  const [geoZoneInput, setGeoZoneInput] = useState<string>('Caballito, CABA');
  const [geoTheme, setGeoTheme] = useState<string>('all');
  const [geoRelation, setGeoRelation] = useState<GeoRelationType>('editorial');
  const [geoMode, setGeoMode] = useState<'distribute' | 'offer' | 'discover'>('distribute');
  const [savedTargets, setSavedTargets] = useState<GeoTargetZone[]>(() =>
    loadGeoTargets(signalId)
  );
  const [savedOffers, setSavedOffers] = useState<GeoOfferZone[]>(() =>
    loadGeoOffers(signalId)
  );
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  useEffect(() => {
    setSavedTargets(loadGeoTargets(signalId));
    setSavedOffers(loadGeoOffers(signalId));
    const syncGeo = () => {
      setSavedTargets(loadGeoTargets(signalId));
      setSavedOffers(loadGeoOffers(signalId));
    };
    window.addEventListener(ATLAS_GEO_CHANGED_EVENT, syncGeo);
    return () => window.removeEventListener(ATLAS_GEO_CHANGED_EVENT, syncGeo);
  }, [signalId]);

  const cleanZone = geoZoneInput.trim() || 'Argentina';
  const hierarchy = resolveGeoHierarchy(geoScope, cleanZone);
  const matches = findLocalRepeaterMatches({
    zoneLabel: cleanZone,
    scope: geoScope,
    themePreference: geoTheme,
    limit: 6
  });

  const isLight = variant === 'light';

  return (
    <section
      className={`agp-root ${isLight ? 'is-light' : 'is-dark'}`}
      aria-label="ATLAS GEO · Repetidoras Locales"
    >
      {isLight && (
        <div className="agp-head">
          <div className="agp-head-left">
            <span className="agp-ico-badge" aria-hidden="true">
              <Compass size={16} />
            </span>
            <div>
              <h3>¿Dónde querés repetirte? · ATLAS GEO</h3>
              <span>Elegí barrio, ciudad, provincia o país para distribuir tu señal o descubrir señales locales</span>
            </div>
          </div>
          {savedTargets.length > 0 && (
            <span className="agp-count-pill">
              {savedTargets.length} {savedTargets.length === 1 ? 'zona activa' : 'zonas activas'}
            </span>
          )}
        </div>
      )}

      <div className="agp-scopes" role="group" aria-label="Alcance geográfico">
        {GEO_SCOPE_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={`agp-scope-btn ${geoScope === opt.id ? 'active' : ''}`}
            onClick={() => setGeoScope(opt.id)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="agp-inputs">
        <input
          type="text"
          value={geoZoneInput}
          onChange={(e) => setGeoZoneInput(e.target.value)}
          placeholder="Ej: Caballito, CABA · Rosario · Córdoba · Argentina"
          className="agp-input"
          aria-label="Zona elegida"
        />
        <select
          value={geoTheme}
          onChange={(e) => setGeoTheme(e.target.value)}
          className="agp-select"
          aria-label="Preferencia temática"
        >
          {GEO_THEME_OPTIONS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <div className="agp-chips">
        {QUICK_GEO_ZONES.map((z) => (
          <button
            key={z.label}
            type="button"
            className={`agp-chip ${geoZoneInput.toLowerCase() === z.label.toLowerCase() ? 'active' : ''}`}
            onClick={() => {
              setGeoScope(z.scope);
              setGeoZoneInput(z.label);
            }}
          >
            {z.label}
          </button>
        ))}
      </div>

      <div className="agp-hierarchy">
        <span>Jerarquía multinivel:</span>
        <strong>{hierarchy.join(' → ')}</strong>
        <span className="agp-rel-switch" role="group" aria-label="Tipo de vínculo geográfico">
          <button
            type="button"
            className={geoRelation === 'origin' ? 'active' : ''}
            onClick={() => setGeoRelation('origin')}
          >
            Origen declarado
          </button>
          <button
            type="button"
            className={geoRelation === 'editorial' ? 'active' : ''}
            onClick={() => setGeoRelation('editorial')}
          >
            Cobertura editorial
          </button>
        </span>
      </div>

      <div className="agp-actions is-three">
        <button
          type="button"
          className={`agp-cta ${geoMode === 'distribute' ? 'primary' : ''}`}
          onClick={() => {
            setGeoMode('distribute');
            addGeoTargetZone({
              signalId: effectiveSignalId,
              scope: geoScope,
              zoneLabel: cleanZone,
              themePreference: geoTheme
            });
            setSavedTargets(loadGeoTargets(signalId));
            setGeoNotice(`Demanda guardada: buscás repetidoras locales en «${cleanZone}».`);
          }}
        >
          <Radio size={13} />
          <span>Quiero repetidoras en {cleanZone}</span>
        </button>
        <button
          type="button"
          className={`agp-cta ${geoMode === 'offer' ? 'primary' : ''}`}
          onClick={() => {
            setGeoMode('offer');
            addGeoOfferZone({
              signalId: effectiveSignalId,
              scope: geoScope,
              zoneLabel: cleanZone,
              relationType: geoRelation,
              themePreference: geoTheme
            });
            setSavedOffers(loadGeoOffers(signalId));
            setGeoNotice(
              `Pasaporte geográfico activo: ofrecés repetición (7d) en «${cleanZone}» como ${
                geoRelation === 'origin' ? 'Origen declarado' : 'Cobertura editorial'
              }.`
            );
          }}
        >
          <Handshake size={13} />
          <span>Ofrezco repetición en {cleanZone}</span>
        </button>
        <button
          type="button"
          className={`agp-cta ${geoMode === 'discover' ? 'primary' : ''}`}
          onClick={() => {
            setGeoMode('discover');
            setGeoNotice(`Mostrando señales compatibles para descubrir en ${cleanZone}.`);
          }}
        >
          <Sparkles size={13} />
          <span>Descubrir señales de {cleanZone}</span>
        </button>
      </div>

      {geoNotice && <div className="agp-notice">{geoNotice}</div>}

      {savedTargets.length > 0 && (
        <div className="agp-targets">
          <span className="agp-sec-lbl">Busco repetidoras en · Demanda ({savedTargets.length}):</span>
          <div className="agp-target-chips">
            {savedTargets.map((t) => (
              <span key={t.id} className="agp-target-chip">
                <MapPin size={11} />
                <span>{t.hierarchy.join(' → ')}</span>
                <button
                  type="button"
                  onClick={() => {
                    removeGeoTargetZone(t.id, signalId);
                    setSavedTargets(loadGeoTargets(signalId));
                  }}
                  aria-label={`Quitar ${t.zoneLabel}`}
                >
                  <Trash2 size={11} />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {savedOffers.length > 0 && (
        <div className="agp-targets">
          <span className="agp-sec-lbl">Ofrezco repetición · Pasaporte geográfico 7d ({savedOffers.length}):</span>
          <div className="agp-target-chips">
            {savedOffers.map((o) => (
              <span key={o.id} className="agp-target-chip is-offer">
                <Handshake size={11} />
                <span>
                  {o.zoneLabel} · {o.relationType === 'origin' ? 'Origen declarado' : 'Cobertura editorial'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    removeGeoOfferZone(o.id, signalId);
                    setSavedOffers(loadGeoOffers(signalId));
                  }}
                  aria-label={`Quitar oferta ${o.zoneLabel}`}
                >
                  <Trash2 size={11} />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="agp-results">
        <div className="agp-res-head">
          <span className="agp-sec-lbl">
            {geoMode === 'distribute'
              ? `Repetidoras compatibles (${matches.length})`
              : `Señales para descubrir en ${cleanZone}`}
          </span>
          <button
            type="button"
            className="agp-build-link"
            onClick={() => {
              onNavigateAway?.();
              navigate(`/senales?q=${encodeURIComponent(cleanZone)}`);
            }}
          >
            Armar señal viva de {cleanZone} →
          </button>
        </div>
        <div className="agp-grid">
          {matches.map((m) => (
            <button
              key={m.signal.id}
              type="button"
              className="agp-card"
              onClick={() => {
                usePlayerStore.getState().setIsMuted(false, true);
                onNavigateAway?.();
                navigate(
                  `/misenal1?signal=${encodeURIComponent(m.signal.id)}&src=repetidora&from_signal=${encodeURIComponent(
                    effectiveSignalId
                  )}`
                );
              }}
            >
              <img
                src={`https://i.ytimg.com/vi/${m.signal.coverVideoId}/hqdefault.jpg`}
                alt={m.signal.title}
                loading="lazy"
                referrerPolicy="no-referrer"
              />
              <div className="agp-card-meta">
                <small>{m.matchBadge}</small>
                <strong>{m.signal.title}</strong>
              </div>
            </button>
          ))}
        </div>
      </div>

      <style>{`
        .agp-root {
          display: flex;
          flex-direction: column;
          gap: 11px;
        }
        .agp-root.is-light {
          margin-bottom: 18px;
          padding: 16px 18px;
          border-radius: 20px;
          background: rgba(255, 255, 255, 0.94);
          border: 1px solid rgba(0, 113, 227, 0.18);
          box-shadow: 0 8px 24px rgba(15, 23, 42, 0.05);
          color: #1d1d1f;
        }
        .agp-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
        }
        .agp-head-left {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .agp-ico-badge {
          width: 34px;
          height: 34px;
          border-radius: 11px;
          background: rgba(0, 113, 227, 0.12);
          color: #0071e3;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .agp-head h3 {
          margin: 0;
          font-size: 14.5px;
          font-weight: 800;
          color: #1d1d1f;
        }
        .agp-head span {
          display: block;
          font-size: 11.5px;
          color: #6e6e73;
        }
        .agp-count-pill {
          padding: 4px 10px;
          border-radius: 999px;
          background: rgba(0, 113, 227, 0.12);
          color: #0071e3;
          font-size: 11.5px;
          font-weight: 800;
        }
        .agp-scopes,
        .agp-chips,
        .agp-target-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .agp-scope-btn,
        .agp-chip {
          padding: 5px 12px;
          border-radius: 999px;
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
        }
        .agp-root.is-dark .agp-scope-btn,
        .agp-root.is-dark .agp-chip {
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.07);
          color: rgba(245, 245, 247, 0.88);
        }
        .agp-root.is-light .agp-scope-btn,
        .agp-root.is-light .agp-chip {
          border: 1px solid rgba(15, 23, 42, 0.12);
          background: #f5f5f7;
          color: #1d1d1f;
        }
        .agp-scope-btn.active,
        .agp-chip.active,
        .agp-chip:hover {
          background: #0071e3 !important;
          border-color: #0071e3 !important;
          color: #ffffff !important;
        }
        .agp-inputs {
          display: grid;
          grid-template-columns: 1.3fr 1fr;
          gap: 8px;
        }
        .agp-input,
        .agp-select {
          height: 38px;
          padding: 0 12px;
          border-radius: 10px;
          font-size: 12.5px;
          outline: none;
        }
        .agp-root.is-dark .agp-input,
        .agp-root.is-dark .agp-select {
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
        }
        .agp-root.is-dark .agp-select option {
          background: #0f172a;
          color: #ffffff;
        }
        .agp-root.is-light .agp-input,
        .agp-root.is-light .agp-select {
          border: 1px solid rgba(15, 23, 42, 0.16);
          background: #ffffff;
          color: #1d1d1f;
        }
        .agp-hierarchy {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
          font-size: 11.5px;
        }
        .agp-root.is-dark .agp-hierarchy {
          color: rgba(226, 232, 240, 0.72);
        }
        .agp-root.is-dark .agp-hierarchy strong {
          color: #7dd3fc;
        }
        .agp-root.is-light .agp-hierarchy {
          color: #6e6e73;
        }
        .agp-root.is-light .agp-hierarchy strong {
          color: #0071e3;
        }
        .agp-actions {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
        }
        .agp-actions.is-three {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
        .agp-rel-switch {
          margin-left: auto;
          display: inline-flex;
          gap: 4px;
        }
        .agp-rel-switch button {
          padding: 3px 9px;
          border-radius: 999px;
          border: 1px solid rgba(15, 23, 42, 0.14);
          background: transparent;
          color: inherit;
          font-size: 10.5px;
          font-weight: 700;
          cursor: pointer;
        }
        .agp-root.is-dark .agp-rel-switch button {
          border-color: rgba(255, 255, 255, 0.2);
        }
        .agp-rel-switch button.active {
          background: #0071e3;
          border-color: #0071e3;
          color: #ffffff;
        }
        .agp-target-chip.is-offer {
          background: rgba(16, 185, 129, 0.14) !important;
          border-color: rgba(16, 185, 129, 0.38) !important;
          color: #047857 !important;
        }
        .agp-root.is-dark .agp-target-chip.is-offer {
          color: #a7f3d0 !important;
        }
        .agp-cta {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 9px 12px;
          border-radius: 11px;
          font-size: 12px;
          font-weight: 740;
          cursor: pointer;
        }
        .agp-root.is-dark .agp-cta {
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
        }
        .agp-root.is-light .agp-cta {
          border: 1px solid rgba(15, 23, 42, 0.14);
          background: #f5f5f7;
          color: #1d1d1f;
        }
        .agp-cta.primary {
          background: linear-gradient(135deg, #0071e3, #2563eb) !important;
          border-color: #38bdf8 !important;
          color: #ffffff !important;
        }
        .agp-notice {
          padding: 8px 11px;
          border-radius: 10px;
          font-size: 11.5px;
          font-weight: 650;
        }
        .agp-root.is-dark .agp-notice {
          background: rgba(16, 185, 129, 0.16);
          border: 1px solid rgba(52, 211, 153, 0.45);
          color: #a7f3d0;
        }
        .agp-root.is-light .agp-notice {
          background: #ecfdf5;
          border: 1px solid rgba(16, 185, 129, 0.35);
          color: #047857;
        }
        .agp-targets,
        .agp-results {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }
        .agp-sec-lbl {
          font-size: 11.5px;
          font-weight: 760;
        }
        .agp-root.is-dark .agp-sec-lbl {
          color: rgba(245, 245, 247, 0.85);
        }
        .agp-root.is-light .agp-sec-lbl {
          color: #1d1d1f;
        }
        .agp-target-chip {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 700;
        }
        .agp-root.is-dark .agp-target-chip {
          background: rgba(10, 132, 255, 0.2);
          border: 1px solid rgba(100, 210, 255, 0.45);
          color: #e0f2fe;
        }
        .agp-root.is-light .agp-target-chip {
          background: rgba(0, 113, 227, 0.1);
          border: 1px solid rgba(0, 113, 227, 0.28);
          color: #0051a3;
        }
        .agp-target-chip button {
          border: 0;
          background: transparent;
          color: inherit;
          cursor: pointer;
          padding: 0;
          display: inline-flex;
          opacity: 0.78;
        }
        .agp-res-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
        }
        .agp-build-link {
          border: 0;
          background: transparent;
          color: #0071e3;
          font-size: 11.5px;
          font-weight: 740;
          cursor: pointer;
          padding: 0;
        }
        .agp-root.is-dark .agp-build-link {
          color: #64d2ff;
        }
        .agp-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
        }
        .agp-card {
          display: flex;
          flex-direction: column;
          padding: 0;
          border-radius: 12px;
          overflow: hidden;
          text-align: left;
          cursor: pointer;
          transition: transform 0.15s ease, border-color 0.15s ease;
        }
        .agp-root.is-dark .agp-card {
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: #ffffff;
        }
        .agp-root.is-light .agp-card {
          border: 1px solid rgba(15, 23, 42, 0.1);
          background: #ffffff;
          color: #1d1d1f;
        }
        .agp-card:hover {
          transform: translateY(-2px);
          border-color: #0071e3 !important;
        }
        .agp-card img {
          width: 100%;
          aspect-ratio: 16 / 9;
          object-fit: cover;
          display: block;
        }
        .agp-card-meta {
          padding: 7px 9px 9px;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .agp-card-meta small {
          font-size: 9.5px;
          font-weight: 740;
          color: #0071e3;
        }
        .agp-root.is-dark .agp-card-meta small {
          color: #7dd3fc;
        }
        .agp-card-meta strong {
          font-size: 12px;
          font-weight: 740;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        @media (max-width: 700px) {
          .agp-inputs,
          .agp-actions,
          .agp-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </section>
  );
};
