import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Compass, Globe2, MapPin, Radio, Sparkles, Trash2, X } from 'lucide-react';
import {
  QUICK_LIVE_CITIES,
  type LiveParticipant
} from '../../lib/tv/signalLivePresence';
import {
  GEO_SCOPE_OPTIONS,
  GEO_THEME_OPTIONS,
  QUICK_GEO_ZONES,
  addGeoTargetZone,
  findLocalRepeaterMatches,
  loadGeoTargets,
  removeGeoTargetZone,
  resolveGeoHierarchy,
  type GeoScope,
  type GeoTargetZone
} from '../../lib/tv/atlasGeoStore';

interface SignalLiveMapModalProps {
  isOpen: boolean;
  onClose: () => void;
  signalId?: string;
  signalName: string;
  currentVideoTitle?: string;
  participants: LiveParticipant[];
  isLiveVisible: boolean;
  liveCity: string;
  onJoinWithCity: (city: string) => void;
  onJoinApproxZone: () => void;
  onGreetCity: (city: string) => void;
}

/** Coordenadas reales a nivel ciudad/región (nunca GPS ni ubicación exacta) */
const CITY_COORDS: Record<string, { lat: number; lon: number }> = {
  'buenos aires': { lat: -34.6037, lon: -58.3816 },
  'cordoba': { lat: -31.4201, lon: -64.1888 },
  'córdoba': { lat: -31.4201, lon: -64.1888 },
  'rosario': { lat: -32.9442, lon: -60.6505 },
  'mendoza': { lat: -32.8895, lon: -68.8458 },
  'mar del plata': { lat: -38.0055, lon: -57.5426 },
  'tucuman': { lat: -26.8083, lon: -65.2176 },
  'tucumán': { lat: -26.8083, lon: -65.2176 },
  'salta': { lat: -24.7821, lon: -65.4232 },
  'neuquen': { lat: -38.9516, lon: -68.0591 },
  'neuquén': { lat: -38.9516, lon: -68.0591 },
  'argentina': { lat: -34.6037, lon: -63.6167 },
  'montevideo': { lat: -34.9011, lon: -56.1645 },
  'uruguay': { lat: -32.5228, lon: -55.7658 },
  'santiago': { lat: -33.4489, lon: -70.6693 },
  'chile': { lat: -33.4489, lon: -70.6693 },
  'asuncion': { lat: -25.2637, lon: -57.5759 },
  'asunción': { lat: -25.2637, lon: -57.5759 },
  'sao paulo': { lat: -23.5505, lon: -46.6333 },
  'são paulo': { lat: -23.5505, lon: -46.6333 },
  'rio de janeiro': { lat: -22.9068, lon: -43.1729 },
  'lima': { lat: -12.0464, lon: -77.0428 },
  'bogota': { lat: 4.711, lon: -74.0721 },
  'bogotá': { lat: 4.711, lon: -74.0721 },
  'ciudad de mexico': { lat: 19.4326, lon: -99.1332 },
  'ciudad de méxico': { lat: 19.4326, lon: -99.1332 },
  'mexico': { lat: 19.4326, lon: -99.1332 },
  'méxico': { lat: 19.4326, lon: -99.1332 },
  'miami': { lat: 25.7617, lon: -80.1918 },
  'nueva york': { lat: 40.7128, lon: -74.006 },
  'madrid': { lat: 40.4168, lon: -3.7038 },
  'barcelona': { lat: 41.3874, lon: 2.1686 },
  'roma': { lat: 41.9028, lon: 12.4964 },
  'paris': { lat: 48.8566, lon: 2.3522 },
  'parís': { lat: 48.8566, lon: 2.3522 },
  'londres': { lat: 51.5072, lon: -0.1276 }
};

function resolveCityCoords(city: string): { lat: number; lon: number } {
  const norm = city.trim().toLowerCase();
  if (CITY_COORDS[norm]) return CITY_COORDS[norm];
  const partial = Object.keys(CITY_COORDS).find((k) => norm.includes(k) || k.includes(norm));
  if (partial) return CITY_COORDS[partial];
  return CITY_COORDS['buenos aires'];
}

let leafletPromise: Promise<any> | null = null;

function ensureLeafletLoaded(): Promise<any> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if ((window as any).L) return Promise.resolve((window as any).L);
  if (leafletPromise) return leafletPromise;

  leafletPromise = new Promise((resolve, reject) => {
    if (!document.getElementById('youapp-leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'youapp-leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    const script = document.createElement('script');
    script.id = 'youapp-leaflet-js';
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => resolve((window as any).L || null);
    script.onerror = () => reject(new Error('No se pudo cargar el mapa interactivo.'));
    document.head.appendChild(script);
  });

  return leafletPromise;
}

export const SignalLiveMapModal: React.FC<SignalLiveMapModalProps> = ({
  isOpen,
  onClose,
  signalId,
  signalName,
  currentVideoTitle,
  participants,
  isLiveVisible,
  liveCity,
  onJoinWithCity,
  onJoinApproxZone,
  onGreetCity
}) => {
  const navigate = useNavigate();
  const effectiveSignalId = signalId || signalName || 'default-signal';
  const [activeTab, setActiveTab] = useState<'live' | 'geo'>('live');
  const [geoScope, setGeoScope] = useState<GeoScope>('barrio');
  const [geoZoneInput, setGeoZoneInput] = useState<string>('Caballito, CABA');
  const [geoTheme, setGeoTheme] = useState<string>('all');
  const [geoMode, setGeoMode] = useState<'distribute' | 'discover'>('distribute');
  const [savedTargets, setSavedTargets] = useState<GeoTargetZone[]>(() =>
    loadGeoTargets(effectiveSignalId)
  );
  const [geoNotice, setGeoNotice] = useState<string | null>(null);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [mapStyle, setMapStyle] = useState<'street' | 'satellite'>('street');
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const mapHostRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const tileLayerRef = useRef<any>(null);
  const markersLayerRef = useRef<any>(null);

  const cityClusters = useMemo(() => {
    const map = new Map<
      string,
      { city: string; lat: number; lon: number; radiusKm: number; people: LiveParticipant[] }
    >();
    for (const p of participants) {
      const hasApprox = typeof p.approxLat === 'number' && typeof p.approxLon === 'number';
      const label = p.city?.trim() || (hasApprox ? 'Zona ~7 km' : 'Buenos Aires');
      const key = hasApprox ? `z:${p.approxLat!.toFixed(2)},${p.approxLon!.toFixed(2)}` : label.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.people.push(p);
      } else {
        const coords = hasApprox
          ? { lat: p.approxLat!, lon: p.approxLon! }
          : resolveCityCoords(label);
        map.set(key, {
          city: label,
          lat: coords.lat,
          lon: coords.lon,
          radiusKm: p.radiusKm || 7,
          people: [p]
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.people.length - a.people.length);
  }, [participants]);

  // Inicializa el mapa real Leaflet + CARTO Dark Matter (OpenStreetMap) solo cuando el modal está abierto
  useEffect(() => {
    if (!isOpen || activeTab !== 'live') return;
    let cancelled = false;
    setMapError(null);

    ensureLeafletLoaded()
      .then((L) => {
        if (cancelled || !L || !mapHostRef.current) return;
        if (mapInstanceRef.current) {
          mapInstanceRef.current.remove();
          mapInstanceRef.current = null;
        }
        const map = L.map(mapHostRef.current, {
          center: [-34.6, -58.4],
          zoom: 4,
          minZoom: 2,
          maxZoom: 12,
          zoomControl: true,
          attributionControl: true
        });

        tileLayerRef.current = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 18
        }).addTo(map);

        markersLayerRef.current = L.layerGroup().addTo(map);
        mapInstanceRef.current = map;
        setMapReady(true);
        window.setTimeout(() => map.invalidateSize(), 120);
      })
      .catch(() => {
        if (!cancelled) setMapError('No se pudo cargar el mapa interactivo. Revisá tu conexión.');
      });

    return () => {
      cancelled = true;
      setMapReady(false);
      if (mapInstanceRef.current) {
        try {
          mapInstanceRef.current.remove();
        } catch {
          // ignore
        }
        mapInstanceRef.current = null;
        tileLayerRef.current = null;
        markersLayerRef.current = null;
      }
    };
  }, [isOpen, activeTab]);

  // Cambia entre estilo Mapa (parecido a Google Maps) y Satélite real sin recargar el modal
  useEffect(() => {
    const L = (window as any).L;
    const map = mapInstanceRef.current;
    if (!isOpen || !mapReady || !L || !map) return;
    if (tileLayerRef.current) {
      try {
        map.removeLayer(tileLayerRef.current);
      } catch {
        // ignore
      }
    }
    tileLayerRef.current =
      mapStyle === 'satellite'
        ? L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            { attribution: '&copy; Esri World Imagery', maxZoom: 18 }
          ).addTo(map)
        : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors',
            maxZoom: 18
          }).addTo(map);
  }, [isOpen, mapReady, mapStyle]);

  // Actualiza los marcadores reales en vivo cuando cambian las ciudades sintonizando
  useEffect(() => {
    const L = (window as any).L;
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!isOpen || !mapReady || !L || !map || !layer) return;

    layer.clearLayers();
    const bounds: Array<[number, number]> = [];

    for (const cl of cityClusters) {
      bounds.push([cl.lat, cl.lon]);
      // Círculo aproximado de 7 km a la redonda (nunca ubicación exacta)
      L.circle([cl.lat, cl.lon], {
        radius: (cl.radiusKm || 7) * 1000,
        color: '#ea4335',
        weight: 1.5,
        fillColor: '#ea4335',
        fillOpacity: 0.16
      }).addTo(layer);

      const watchingSnippet = cl.people[0]?.watchingTitle
        ? ` · ${cl.people[0].watchingTitle.slice(0, 22)}`
        : '';
      const icon = L.divIcon({
        className: 'slm-live-marker-wrap',
        html: `<div class="slm-live-pin"><span class="slm-live-pin-dot"></span><span class="slm-live-pin-lbl">${cl.city} (${cl.people.length})${watchingSnippet}</span></div>`,
        iconSize: [180, 28],
        iconAnchor: [14, 14]
      });
      const marker = L.marker([cl.lat, cl.lon], { icon }).addTo(layer);
      marker.on('click', () => {
        setSelectedCity(cl.city);
      });
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], 11, { animate: true });
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [44, 44], maxZoom: 11 });
    }
  }, [isOpen, mapReady, cityClusters]);

  if (!isOpen) return null;

  const activeCluster =
    cityClusters.find((c) => c.city.toLowerCase() === (selectedCity || '').toLowerCase()) ||
    cityClusters[0] ||
    null;

  return (
    <div className="slm-backdrop" role="dialog" aria-modal="true" aria-label="Mapa de Señal Viva" onClick={onClose}>
      <div className="slm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="slm-head">
          <div className="slm-head-title">
            <Globe2 size={18} color="#34d399" />
            <div>
              <h3>Mapa en vivo · {signalName}</h3>
              <span>
                {participants.length > 0
                  ? `${participants.length} ${participants.length === 1 ? 'persona visible' : 'personas visibles'} en ${cityClusters.length} ${cityClusters.length === 1 ? 'ciudad' : 'ciudades'}`
                  : 'Activá «Estoy aquí» para aparecer en tu ciudad aproximada'}
              </span>
            </div>
          </div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <div className="slm-style-toggle" role="group" aria-label="Tipo de mapa">
              <button
                type="button"
                className={mapStyle === 'street' ? 'active' : ''}
                onClick={() => setMapStyle('street')}
              >
                Mapa
              </button>
              <button
                type="button"
                className={mapStyle === 'satellite' ? 'active' : ''}
                onClick={() => setMapStyle('satellite')}
              >
                Satélite
              </button>
            </div>
            <button type="button" className="slm-close" onClick={onClose} aria-label="Cerrar mapa">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* SELECTOR DE MODO: MAPA EN VIVO vs ATLAS GEO (REPETIDORAS LOCALES) */}
        <div className="slm-tab-bar" role="tablist" aria-label="Modos de YouMapa">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'live'}
            className={`slm-tab-btn ${activeTab === 'live' ? 'active' : ''}`}
            onClick={() => setActiveTab('live')}
          >
            <Globe2 size={14} />
            <span>Mapa en vivo</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'geo'}
            className={`slm-tab-btn ${activeTab === 'geo' ? 'active' : ''}`}
            onClick={() => {
              setSavedTargets(loadGeoTargets(effectiveSignalId));
              setActiveTab('geo');
            }}
          >
            <Compass size={14} />
            <span>ATLAS GEO · Repetidoras Locales</span>
          </button>
        </div>

        {activeTab === 'geo' ? (() => {
          const cleanZone = geoZoneInput.trim() || 'Argentina';
          const hierarchy = resolveGeoHierarchy(geoScope, cleanZone);
          const matches = findLocalRepeaterMatches({
            zoneLabel: cleanZone,
            scope: geoScope,
            themePreference: geoTheme,
            limit: 6
          });
          return (
            <div className="slm-geo-panel">
              <div className="slm-geo-scopes" role="group" aria-label="Alcance geográfico">
                {GEO_SCOPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`slm-geo-scope-btn ${geoScope === opt.id ? 'active' : ''}`}
                    onClick={() => setGeoScope(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="slm-geo-inputs">
                <input
                  type="text"
                  value={geoZoneInput}
                  onChange={(e) => setGeoZoneInput(e.target.value)}
                  placeholder="Ej: Caballito, CABA · Rosario · Córdoba · Argentina"
                  className="slm-geo-input"
                  aria-label="Zona elegida"
                />
                <select
                  value={geoTheme}
                  onChange={(e) => setGeoTheme(e.target.value)}
                  className="slm-geo-select"
                  aria-label="Preferencia temática"
                >
                  {GEO_THEME_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="slm-city-chips">
                {QUICK_GEO_ZONES.map((z) => (
                  <button
                    key={z.label}
                    type="button"
                    className={`slm-city-chip ${geoZoneInput.toLowerCase() === z.label.toLowerCase() ? 'active' : ''}`}
                    onClick={() => {
                      setGeoScope(z.scope);
                      setGeoZoneInput(z.label);
                    }}
                  >
                    {z.label}
                  </button>
                ))}
              </div>

              <div className="slm-geo-hierarchy">
                <span>Jerarquía multinivel:</span>
                <strong>{hierarchy.join(' → ')}</strong>
              </div>

              <div className="slm-geo-actions">
                <button
                  type="button"
                  className={`slm-geo-cta ${geoMode === 'distribute' ? 'primary' : ''}`}
                  onClick={() => {
                    setGeoMode('distribute');
                    const updated = addGeoTargetZone({
                      signalId: effectiveSignalId,
                      scope: geoScope,
                      zoneLabel: cleanZone,
                      themePreference: geoTheme
                    });
                    setSavedTargets(updated);
                    setGeoNotice(`Zona «${cleanZone}» guardada como objetivo de repetidoras para tu señal.`);
                  }}
                >
                  <Radio size={13} />
                  <span>Quiero repetidoras en {cleanZone}</span>
                </button>
                <button
                  type="button"
                  className={`slm-geo-cta ${geoMode === 'discover' ? 'primary' : ''}`}
                  onClick={() => {
                    setGeoMode('discover');
                    setGeoNotice(`Mostrando señales compatibles para descubrir en ${cleanZone}.`);
                  }}
                >
                  <Sparkles size={13} />
                  <span>Descubrir señales de {cleanZone}</span>
                </button>
              </div>

              {geoNotice && <div className="slm-geo-notice">{geoNotice}</div>}

              {savedTargets.length > 0 && (
                <div className="slm-geo-targets">
                  <span className="slm-geo-sec-lbl">Tus zonas objetivo activas ({savedTargets.length}):</span>
                  <div className="slm-geo-target-chips">
                    {savedTargets.map((t) => (
                      <span key={t.id} className="slm-geo-target-chip">
                        <MapPin size={11} />
                        <span>{t.zoneLabel}</span>
                        <button
                          type="button"
                          onClick={() => setSavedTargets(removeGeoTargetZone(t.id, effectiveSignalId))}
                          aria-label={`Quitar ${t.zoneLabel}`}
                        >
                          <Trash2 size={11} />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="slm-geo-results">
                <div className="slm-geo-res-head">
                  <span className="slm-geo-sec-lbl">
                    {geoMode === 'distribute'
                      ? `Repetidoras compatibles (${matches.length})`
                      : `Señales para descubrir en ${cleanZone}`}
                  </span>
                  <button
                    type="button"
                    className="slm-geo-build-link"
                    onClick={() => {
                      onClose();
                      navigate(`/senales?q=${encodeURIComponent(cleanZone)}`);
                    }}
                  >
                    Armar señal viva de {cleanZone} →
                  </button>
                </div>
                <div className="slm-geo-grid">
                  {matches.map((m) => (
                    <button
                      key={m.signal.id}
                      type="button"
                      className="slm-geo-card"
                      onClick={() => {
                        onClose();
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
                      <div className="slm-geo-card-meta">
                        <small>{m.matchBadge}</small>
                        <strong>{m.signal.title}</strong>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })() : (
          <>
        {/* MAPA REAL INTERACTIVO (OpenStreetMap / CARTO Dark Matter · zoom y arrastre real) */}
        <div className="slm-map-wrap">
          {mapError ? (
            <div className="slm-map-loading">{mapError}</div>
          ) : (
            <div ref={mapHostRef} className="slm-leaflet-host" />
          )}
        </div>

        {activeCluster ? (
          <div className="slm-region-box">
            <div className="slm-region-left">
              <MapPin size={15} color="#34d399" />
              <div>
                <strong>
                  {activeCluster.city} ({activeCluster.people.length}) · Radio ~{activeCluster.radiusKm} km
                </strong>
                <span>
                  {activeCluster.people
                    .slice(0, 3)
                    .map((p) => (p.watchingTitle ? `${p.name} viendo «${p.watchingTitle.slice(0, 34)}»` : p.name))
                    .join(' · ')}
                </span>
              </div>
            </div>
            <button
              type="button"
              className="slm-greet-btn"
              onClick={() => onGreetCity(activeCluster.city)}
            >
              👋 Saludar
            </button>
          </div>
        ) : (
          <div className="slm-empty-box">
            <strong>Todavía no hay ciudades visibles en esta señal.</strong>
            <span>Elegí tu ciudad aproximada abajo para encender el primer punto real en el mapa:</span>
          </div>
        )}

        {!isLiveVisible && (
          <div className="slm-join-row">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <span className="slm-join-label">
                Sumarme al mapa{currentVideoTitle ? ` viendo «${currentVideoTitle.slice(0, 28)}»` : ''}:
              </span>
              <button
                type="button"
                className="slm-greet-btn"
                onClick={onJoinApproxZone}
                title="Usa tu zona aproximada con un radio de privacidad de 7 km (nunca ubicación exacta)"
              >
                📍 Mi zona (~7 km)
              </button>
            </div>
            <div className="slm-city-chips">
              {QUICK_LIVE_CITIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`slm-city-chip ${liveCity === c ? 'active' : ''}`}
                  onClick={() => onJoinWithCity(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}

        <p className="slm-privacy-note">
          Privacidad: mapa geográfico real (OpenStreetMap / CARTO) que solo muestra ciudades aproximadas o zonas declaradas. Nunca GPS exacto ni audiencias inventadas.
        </p>
          </>
        )}
      </div>

      <style>{`
        .slm-backdrop {
          position: fixed;
          inset: 0;
          z-index: 99995;
          background: rgba(6, 9, 16, 0.78);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 14px;
        }
        .slm-modal {
          width: 100%;
          max-width: 660px;
          max-height: 90dvh;
          overflow-y: auto;
          border-radius: 22px;
          padding: 16px;
          background: rgba(14, 18, 28, 0.96);
          border: 1px solid rgba(100, 210, 255, 0.28);
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
          color: #f5f5f7;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .slm-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        .slm-head-title {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }
        .slm-head-title h3 {
          margin: 0;
          font-size: 15px;
          font-weight: 750;
          color: #ffffff;
        }
        .slm-head-title span {
          font-size: 11.5px;
          color: rgba(245, 245, 247, 0.68);
        }
        .slm-close {
          width: 32px;
          height: 32px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .slm-style-toggle {
          display: inline-flex;
          padding: 2px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.1);
          border: 1px solid rgba(255, 255, 255, 0.16);
        }
        .slm-style-toggle button {
          padding: 4px 9px;
          border-radius: 999px;
          border: 0;
          background: transparent;
          color: rgba(245, 245, 247, 0.78);
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }
        .slm-style-toggle button.active {
          background: #0071e3;
          color: #ffffff;
        }
        .slm-map-wrap {
          width: 100%;
          height: 320px;
          border-radius: 16px;
          overflow: hidden;
          border: 1px solid rgba(100, 210, 255, 0.24);
          background: #aad3df;
        }
        .slm-leaflet-host {
          width: 100%;
          height: 100%;
          z-index: 1;
          background: #aad3df;
        }
        .slm-map-loading {
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 13px;
          color: rgba(245, 245, 247, 0.72);
          padding: 16px;
          text-align: center;
        }
        .slm-live-marker-wrap {
          background: transparent;
          border: none;
        }
        .slm-live-pin {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 4px 10px;
          border-radius: 999px;
          background: #ffffff;
          border: 2px solid #ea4335;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
          white-space: nowrap;
        }
        .slm-live-pin-dot {
          width: 8px;
          height: 8px;
          border-radius: 999px;
          background: #ea4335;
          flex-shrink: 0;
        }
        .slm-live-pin-lbl {
          color: #1f2937;
          font-size: 11px;
          font-weight: 800;
        }
        .slm-region-box {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 10px 12px;
          border-radius: 14px;
          background: rgba(16, 185, 129, 0.14);
          border: 1px solid rgba(52, 211, 153, 0.35);
        }
        .slm-region-left {
          display: flex;
          align-items: center;
          gap: 9px;
          min-width: 0;
        }
        .slm-region-left strong {
          display: block;
          font-size: 13px;
          color: #ffffff;
        }
        .slm-region-left span {
          display: block;
          font-size: 11.5px;
          color: rgba(235, 250, 245, 0.78);
        }
        .slm-greet-btn {
          padding: 7px 13px;
          border-radius: 999px;
          border: 1px solid rgba(52, 211, 153, 0.65);
          background: rgba(16, 185, 129, 0.32);
          color: #ffffff;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          flex-shrink: 0;
        }
        .slm-empty-box {
          padding: 10px 12px;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.12);
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .slm-empty-box strong {
          font-size: 12.5px;
          color: #ffffff;
        }
        .slm-empty-box span {
          font-size: 11.5px;
          color: rgba(245, 245, 247, 0.68);
        }
        .slm-join-row {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .slm-join-label {
          font-size: 11.5px;
          font-weight: 700;
          color: #a7f3d0;
        }
        .slm-city-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .slm-city-chip {
          padding: 5px 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.08);
          color: #f5f5f7;
          font-size: 11.5px;
          font-weight: 650;
          cursor: pointer;
        }
        .slm-city-chip.active,
        .slm-city-chip:hover {
          background: #0071e3;
          border-color: #64d2ff;
          color: #ffffff;
        }
        .slm-privacy-note {
          margin: 0;
          font-size: 10.5px;
          color: rgba(245, 245, 247, 0.55);
          line-height: 1.4;
        }
        /* --- Pestañas Mapa en vivo / ATLAS GEO --- */
        .slm-tab-bar {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 4px;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.12);
          align-self: flex-start;
        }
        .slm-tab-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          border-radius: 9px;
          border: 0;
          background: transparent;
          color: rgba(245, 245, 247, 0.72);
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.14s ease, color 0.14s ease;
        }
        .slm-tab-btn.active {
          background: #0a84ff;
          color: #ffffff;
        }
        .slm-geo-panel {
          display: flex;
          flex-direction: column;
          gap: 11px;
        }
        .slm-geo-scopes {
          display: inline-flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .slm-geo-scope-btn {
          padding: 5px 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.06);
          color: rgba(245, 245, 247, 0.85);
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
        }
        .slm-geo-scope-btn.active {
          background: rgba(10, 132, 255, 0.28);
          border-color: #64d2ff;
          color: #ffffff;
        }
        .slm-geo-inputs {
          display: grid;
          grid-template-columns: 1.3fr 1fr;
          gap: 8px;
        }
        .slm-geo-input,
        .slm-geo-select {
          height: 36px;
          padding: 0 12px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          font-size: 12.5px;
          outline: none;
        }
        .slm-geo-select option {
          background: #0f172a;
          color: #ffffff;
        }
        .slm-geo-hierarchy {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
          font-size: 11.5px;
          color: rgba(226, 232, 240, 0.72);
        }
        .slm-geo-hierarchy strong {
          color: #7dd3fc;
          font-weight: 700;
        }
        .slm-geo-actions {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
        }
        .slm-geo-cta {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 9px 12px;
          border-radius: 11px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          font-size: 12px;
          font-weight: 740;
          cursor: pointer;
        }
        .slm-geo-cta.primary {
          background: linear-gradient(135deg, #0a84ff, #2563eb);
          border-color: #64d2ff;
        }
        .slm-geo-notice {
          padding: 8px 11px;
          border-radius: 10px;
          background: rgba(16, 185, 129, 0.16);
          border: 1px solid rgba(52, 211, 153, 0.45);
          color: #a7f3d0;
          font-size: 11.5px;
        }
        .slm-geo-targets,
        .slm-geo-results {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }
        .slm-geo-sec-lbl {
          font-size: 11.5px;
          font-weight: 740;
          color: rgba(245, 245, 247, 0.82);
        }
        .slm-geo-target-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .slm-geo-target-chip {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 9px;
          border-radius: 999px;
          background: rgba(10, 132, 255, 0.2);
          border: 1px solid rgba(100, 210, 255, 0.45);
          color: #e0f2fe;
          font-size: 11px;
          font-weight: 700;
        }
        .slm-geo-target-chip button {
          border: 0;
          background: transparent;
          color: rgba(255, 255, 255, 0.72);
          cursor: pointer;
          padding: 0;
          display: inline-flex;
        }
        .slm-geo-res-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
        }
        .slm-geo-build-link {
          border: 0;
          background: transparent;
          color: #64d2ff;
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
          padding: 0;
        }
        .slm-geo-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 8px;
        }
        .slm-geo-card {
          display: flex;
          flex-direction: column;
          padding: 0;
          border-radius: 11px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: #ffffff;
          text-align: left;
          cursor: pointer;
        }
        .slm-geo-card:hover {
          border-color: #64d2ff;
        }
        .slm-geo-card img {
          width: 100%;
          aspect-ratio: 16 / 9;
          object-fit: cover;
          display: block;
        }
        .slm-geo-card-meta {
          padding: 6px 8px 8px;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .slm-geo-card-meta small {
          font-size: 9.5px;
          font-weight: 700;
          color: #7dd3fc;
        }
        .slm-geo-card-meta strong {
          font-size: 11.5px;
          font-weight: 740;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        @media (max-width: 640px) {
          .slm-geo-inputs,
          .slm-geo-actions,
          .slm-geo-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
};
