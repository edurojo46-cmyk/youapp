/**
 * ATLAS ROUTE NAVIGATOR V1 — Ubicación y rutas paso a paso por voz (100 % US$ 0)
 *
 * Stack gratuito sin API key:
 * - GPS del navegador (`navigator.geolocation`) o lugar de origen nombrado por voz.
 * - Geocodificación Argentina: Photon (Komoot / OpenStreetMap) + fallback Nominatim.
 * - Cálculo de ruta real con calles y maniobras: OSRM (`router.project-osrm.org`).
 * - Enlaces directos gratuitos a Google Maps (Auto / Caminando / Colectivos y Subte).
 */

import { supabaseAnonKey, supabaseUrl } from '../supabase';

export type AtlasTravelMode = 'driving' | 'walking' | 'cycling' | 'transit';

export interface ParsedRouteRequest {
  originText: string | null;
  destinationText: string;
  mode: AtlasTravelMode;
}

export interface AtlasRouteResult {
  ok: boolean;
  originLabel: string;
  destinationLabel: string;
  mode: AtlasTravelMode;
  distanceText: string;
  durationText: string;
  stepsSummary: string[];
  transitLinesHint?: string;
  spokenReply: string;
  mapsRouteUrl: string;
  mapsTransitUrl: string;
  embedDrivingUrl?: string;
  embedTransitUrl?: string;
  embedWalkingUrl?: string;
}

interface GeoPoint {
  lat: number;
  lon: number;
  label: string;
}

const CABA_CENTER = { lat: -34.6037, lon: -58.3816 };

const BARRIO_ALIASES: Record<string, string> = {
  once: 'Estación Once, Balvanera, Buenos Aires, Argentina',
  'barrio once': 'Estación Once, Balvanera, Buenos Aires, Argentina',
  constitucion: 'Estación Constitución, Buenos Aires, Argentina',
  barracas: 'Barracas, Buenos Aires, Argentina',
  palermo: 'Palermo, Buenos Aires, Argentina',
  recoleta: 'Recoleta, Buenos Aires, Argentina',
  belgrano: 'Belgrano, Buenos Aires, Argentina',
  caballito: 'Caballito, Buenos Aires, Argentina',
  flores: 'Flores, Buenos Aires, Argentina',
  almagro: 'Almagro, Buenos Aires, Argentina',
  boedo: 'Boedo, Buenos Aires, Argentina',
  'san telmo': 'San Telmo, Buenos Aires, Argentina',
  'la boca': 'La Boca, Buenos Aires, Argentina',
  'puerto madero': 'Puerto Madero, Buenos Aires, Argentina',
  retiro: 'Retiro, Buenos Aires, Argentina',
  microcentro: 'Obelisco, Microcentro, Buenos Aires, Argentina',
  obelisco: 'Obelisco, Buenos Aires, Argentina',
  avellaneda: 'Avellaneda, Buenos Aires, Argentina',
  lanus: 'Lanús, Buenos Aires, Argentina',
  quilmes: 'Quilmes, Buenos Aires, Argentina',
  'lomas de zamora': 'Lomas de Zamora, Buenos Aires, Argentina',
  moron: 'Morón, Buenos Aires, Argentina',
  'san isidro': 'San Isidro, Buenos Aires, Argentina',
  tigre: 'Tigre, Buenos Aires, Argentina',
  'la plata': 'La Plata, Buenos Aires, Argentina'
};

function normText(s: string): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!,.;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanPlaceFragment(raw: string): string {
  return String(raw || '')
    .replace(
      /\b(en auto|en coche|manejando|caminando|a pie|en bici|en bicicleta|en colectivo|en bondi|en subte|en tren|transporte publico|por favor|ahora|hoy|rapido)\b/gi,
      ' '
    )
    .replace(/^(el |la |los |las |al |a la |a lo |a |hasta |hacia |para |barrio\s+de\s+)/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Detecta si el pedido hablado es una consulta de ruta / cómo llegar / cómo salir.
 */
export function parseVoiceRouteRequest(rawQuery: string): ParsedRouteRequest | null {
  const low = normText(rawQuery);
  if (!low || low.length < 7) return null;

  // No confundir con pedidos de música/videos/documentales
  if (/\b(musica|cancion|video|videos|pelicula|documental|poneme|escuchar|noticias)\b/.test(low)) {
    return null;
  }

  const hasRouteTrigger =
    /\b(como salgo|como salir|como llego|como llegar|como voy|como ir|como hago para ir|como hago para llegar|como hago para salir|quiero ir|necesito ir|indicaciones|ruta a|ruta hasta|ruta para|camino a|camino para|llevame a|llevame hasta|donde queda|que colectivo me deja|como viajar)\b/.test(
      low
    );
  if (!hasRouteTrigger) return null;

  let mode: AtlasTravelMode = 'driving';
  if (/\b(caminando|a pie)\b/.test(low)) mode = 'walking';
  else if (/\b(en bici|en bicicleta)\b/.test(low)) mode = 'cycling';
  else if (/\b(colectivo|bondi|subte|tren|transporte publico)\b/.test(low)) mode = 'transit';

  let originText: string | null = null;
  let destinationText = '';

  // Patrón 1: "estoy (acá) en <origen> (y) cómo salgo/voy/llego/quiero ir a/hasta/para <destino>"
  const mEstoy = low.match(
    /\bestoy(?:\s+aca|\s+aqui)?\s+en\s+(.+?)\s+(?:y\s+)?(?:como\s+(?:salgo|salir|llego|llegar|voy|ir|hago\s+para\s+(?:ir|llegar|salir))|quiero\s+ir|necesito\s+ir|para\s+ir|hacia|hasta|a)\s+(?:a\s+|al\s+|a\s+la\s+|hasta\s+|hacia\s+|para\s+)?(.+)$/
  );
  if (mEstoy) {
    originText = cleanPlaceFragment(mEstoy[1]);
    destinationText = cleanPlaceFragment(mEstoy[2]);
  }

  // Patrón 2: "cómo salgo/voy/llego de/desde <origen> a/hasta/para <destino>"
  if (!destinationText) {
    const mFromTo = low.match(
      /\b(?:como\s+(?:salgo|salir|llego|llegar|voy|ir|hago\s+para\s+(?:ir|llegar|salir))|quiero\s+ir|necesito\s+ir|ruta|camino|indicaciones)\s+(?:de|desde)\s+(.+?)\s+(?:a|al|a\s+la|hasta|hacia|para)\s+(.+)$/
    );
    if (mFromTo) {
      const candOrigin = cleanPlaceFragment(mFromTo[1]);
      if (!/^(aca|aqui|mi ubicacion|donde estoy)$/.test(candOrigin)) {
        originText = candOrigin;
      }
      destinationText = cleanPlaceFragment(mFromTo[2]);
    }
  }

  // Patrón 2B: "cómo salgo/voy/llego a <destino> desde <origen>"
  if (!destinationText) {
    const mToFrom = low.match(
      /\b(?:como\s+(?:salgo|salir|llego|llegar|voy|ir|hago\s+para\s+(?:ir|llegar|salir))|quiero\s+ir|necesito\s+ir|ruta|camino|indicaciones)\s+(?:a|al|a\s+la|hasta|hacia|para)\s+(.+?)\s+(?:desde|de)\s+(.+)$/
    );
    if (mToFrom) {
      destinationText = cleanPlaceFragment(mToFrom[1]);
      const candOrigin = cleanPlaceFragment(mToFrom[2]);
      if (!/^(aca|aqui|mi ubicacion|donde estoy)$/.test(candOrigin)) {
        originText = candOrigin;
      }
    }
  }

  // Patrón 3: "cómo salgo/llego/voy/quiero ir (de acá) a <destino>" / "llevame a <destino>"
  if (!destinationText) {
    const mToOnly = low.match(
      /\b(?:como\s+(?:salgo|salir|llego|llegar|voy|ir|hago\s+para\s+(?:ir|llegar|salir))|quiero\s+ir|necesito\s+ir|ruta|camino|indicaciones|llevame|que\s+colectivo\s+me\s+deja)\s+(?:de\s+aca\s+|desde\s+aca\s+|de\s+aqui\s+|desde\s+aqui\s+)?(?:a|al|a\s+la|hasta|hacia|para|en)\s+(.+)$/
    );
    if (mToOnly) {
      destinationText = cleanPlaceFragment(mToOnly[1]);
    }
  }

  if (!destinationText || destinationText.length < 2) return null;
  if (originText && /^(aca|aqui|mi ubicacion|donde estoy)$/.test(originText)) {
    originText = null;
  }

  return { originText, destinationText, mode };
}

function getBrowserGpsCoords(): Promise<GeoPoint | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          label: 'Tu ubicación actual'
        });
      },
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 180000 }
    );
  });
}

async function geocodeArgentinaPlace(
  rawPlace: string,
  near?: { lat: number; lon: number } | null
): Promise<GeoPoint | null> {
  const low = normText(rawPlace);
  const query =
    BARRIO_ALIASES[low] ||
    (/\b(argentina|buenos aires|caba|cordoba|rosario|mendoza|tucuman|la plata)\b/.test(low)
      ? rawPlace
      : `${rawPlace}, Buenos Aires, Argentina`);

  const bias = near || CABA_CENTER;

  // 1) Photon (Komoot / OpenStreetMap) — muy rápido y amigable con navegadores
  try {
    const url =
      `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}` +
      `&limit=3&lat=${bias.lat}&lon=${bias.lon}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (res.ok) {
      const json = await res.json();
      const features = Array.isArray(json?.features) ? json.features : [];
      const best =
        features.find((f: any) =>
          String(f?.properties?.country || '').toLowerCase().includes('argentin')
        ) || features[0];
      const coords = best?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length >= 2) {
        const props = best?.properties || {};
        const capRaw = rawPlace.charAt(0).toUpperCase() + rawPlace.slice(1);
        const niceLabel = BARRIO_ALIASES[low]
          ? capRaw
          : [props.name || props.street, props.housenumber, props.city || props.district]
              .filter(Boolean)
              .join(' ')
              .trim() || capRaw;
        return { lat: Number(coords[1]), lon: Number(coords[0]), label: niceLabel };
      }
    }
  } catch {
    // fallback a Nominatim
  }

  // 2) Fallback Nominatim (OpenStreetMap)
  try {
    const url =
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ar&q=${encodeURIComponent(
        query
      )}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (res.ok) {
      const arr = await res.json();
      if (Array.isArray(arr) && arr[0]?.lat && arr[0]?.lon) {
        return {
          lat: Number(arr[0].lat),
          lon: Number(arr[0].lon),
          label: String(arr[0].display_name || rawPlace).split(',')[0].trim()
        };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function translateManeuver(type?: string, modifier?: string, street?: string): string | null {
  const st = String(street || '').trim();
  if (!st && type !== 'arrive') return null;

  if (type === 'depart') {
    return st ? `Salí por ${st}` : null;
  }
  if (type === 'arrive') {
    return 'Llegás a destino';
  }
  if (type === 'roundabout' || type === 'rotary') {
    return st ? `En la rotonda tomá ${st}` : null;
  }
  if (type === 'continue' || type === 'new name' || type === 'merge') {
    return st ? `Seguí por ${st}` : null;
  }

  const modMap: Record<string, string> = {
    left: 'doblá a la izquierda en',
    'slight left': 'mantenete a la izquierda hacia',
    'sharp left': 'doblá cerrado a la izquierda en',
    right: 'doblá a la derecha en',
    'slight right': 'mantenete a la derecha hacia',
    'sharp right': 'doblá cerrado a la derecha en',
    straight: 'seguí derecho por',
    uturn: 'retomá por'
  };
  const verb = (modifier && modMap[modifier]) || 'tomá';
  return st ? `${verb.charAt(0).toUpperCase()}${verb.slice(1)} ${st}` : null;
}

function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '';
  if (meters < 1000) return `${Math.round(meters / 10) * 10} metros`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} minutos`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${h} h ${rem} min` : `${h} h`;
}

export async function buildAtlasVoiceRoute(req: ParsedRouteRequest): Promise<AtlasRouteResult | null> {
  // 1) Resolver origen (texto dicho por el usuario o GPS real)
  let origin: GeoPoint | null = null;
  if (req.originText) {
    origin = await geocodeArgentinaPlace(req.originText);
  } else {
    origin = await getBrowserGpsCoords();
  }

  if (!origin) {
    return {
      ok: false,
      originLabel: 'Sin ubicación',
      destinationLabel: req.destinationText,
      mode: req.mode,
      distanceText: '',
      durationText: '',
      stepsSummary: [],
      spokenReply:
        'Para decirte cómo salir necesito tu ubicación del celular o que me digas desde dónde salís, por ejemplo: "estoy en Barracas, cómo salgo a Constitución".',
      mapsRouteUrl: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
        `${req.destinationText}, Argentina`
      )}`,
      mapsTransitUrl: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
        `${req.destinationText}, Argentina`
      )}&travelmode=transit`
    };
  }

  // 2) Resolver destino cerca del origen
  const destination = await geocodeArgentinaPlace(req.destinationText, origin);
  if (!destination) {
    return {
      ok: false,
      originLabel: origin.label,
      destinationLabel: req.destinationText,
      mode: req.mode,
      distanceText: '',
      durationText: '',
      stepsSummary: [],
      spokenReply: `No encontré la dirección "${req.destinationText}". Probá nombrando la calle y el barrio o la ciudad.`,
      mapsRouteUrl: `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lon}&destination=${encodeURIComponent(
        `${req.destinationText}, Argentina`
      )}`,
      mapsTransitUrl: `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lon}&destination=${encodeURIComponent(
        `${req.destinationText}, Argentina`
      )}&travelmode=transit`
    };
  }

  const osrmProfile =
    req.mode === 'walking' ? 'foot' : req.mode === 'cycling' ? 'bike' : 'driving';
  const gmapsMode =
    req.mode === 'walking'
      ? 'walking'
      : req.mode === 'cycling'
        ? 'bicycling'
        : req.mode === 'transit'
          ? 'transit'
          : 'driving';

  const mapsRouteUrl = `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lon}&destination=${destination.lat},${destination.lon}&travelmode=${gmapsMode}`;
  const mapsTransitUrl = `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lon}&destination=${destination.lat},${destination.lon}&travelmode=transit`;
  const embedDrivingUrl = `https://maps.google.com/maps?saddr=${origin.lat},${origin.lon}&daddr=${destination.lat},${destination.lon}&dirflg=d&hl=es&output=embed`;
  const embedTransitUrl = `https://maps.google.com/maps?saddr=${origin.lat},${origin.lon}&daddr=${destination.lat},${destination.lon}&dirflg=r&hl=es&output=embed`;
  const embedWalkingUrl = `https://maps.google.com/maps?saddr=${origin.lat},${origin.lon}&daddr=${destination.lat},${destination.lon}&dirflg=w&hl=es&output=embed`;

  // Consultar en paralelo qué colectivos / subtes conectan ambos puntos (vía atlas-chat con Google Search, US$ 0)
  const fetchTransitHint = async (): Promise<string> => {
    if (!supabaseUrl) return '';
    try {
      const base = String(supabaseUrl).trim().replace(/\/+$/, '');
      const r = await fetch(`${base}/functions/v1/lecturas-rss?mode=atlas-chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {})
        },
        body: JSON.stringify({
          prompt: `Decime en 1 sola frase corta y concreta qué líneas de colectivo, subte o tren te dejan de ${origin.label} a ${destination.label} en Argentina.`,
          context: 'home',
          localHour: new Date().getHours()
        }),
        signal: AbortSignal.timeout(4800)
      });
      if (!r.ok) return '';
      const j = await r.json().catch(() => null);
      return j?.ok && j?.reply ? String(j.reply).trim() : '';
    } catch {
      return '';
    }
  };

  // 3) Calcular ruta real en OSRM + líneas de colectivo/subte en paralelo (US$ 0)
  try {
    const osrmUrl =
      `https://router.project-osrm.org/route/v1/${osrmProfile}/` +
      `${origin.lon},${origin.lat};${destination.lon},${destination.lat}` +
      `?overview=false&steps=true`;
    const [res, transitLinesHint] = await Promise.all([
      fetch(osrmUrl, { signal: AbortSignal.timeout(5500) }),
      fetchTransitHint()
    ]);
    if (!res.ok) throw new Error(`osrm ${res.status}`);
    const json = await res.json();
    const route = json?.routes?.[0];
    if (!route) throw new Error('no route');

    const distanceText = formatDistance(Number(route.distance || 0));
    const durationText = formatDuration(Number(route.duration || 0));
    const rawSteps = Array.isArray(route?.legs?.[0]?.steps) ? route.legs[0].steps : [];

    // Extraer hasta 5 calles / maniobras principales sin repetir la misma calle seguida
    const stepsSummary: string[] = [];
    let lastStreet = '';
    for (const s of rawSteps) {
      const street = String(s?.name || '').trim();
      const type = String(s?.maneuver?.type || '');
      if (type !== 'depart' && type !== 'arrive' && Number(s?.distance || 0) < 90) continue;
      if (street && street.toLowerCase() === lastStreet.toLowerCase()) continue;
      const line = translateManeuver(type, s?.maneuver?.modifier, street);
      if (line) {
        stepsSummary.push(line);
        if (street) lastStreet = street;
      }
      if (stepsSummary.length >= 5) break;
    }

    const modeLabel =
      req.mode === 'walking'
        ? 'caminando'
        : req.mode === 'cycling'
          ? 'en bici'
          : 'en auto';

    const directionsSpoken =
      stepsSummary.length > 0 ? ` ${stepsSummary.slice(0, 4).join(', ')}.` : '';
    const transitSpoken = transitLinesHint ? ` ${transitLinesHint}` : '';

    const spokenReply = `De ${origin.label} a ${destination.label} son ${distanceText}, unos ${durationText} ${modeLabel}.${directionsSpoken}${transitSpoken}`;

    return {
      ok: true,
      originLabel: origin.label,
      destinationLabel: destination.label,
      mode: req.mode,
      distanceText,
      durationText,
      stepsSummary,
      transitLinesHint,
      spokenReply,
      mapsRouteUrl,
      mapsTransitUrl,
      embedDrivingUrl,
      embedTransitUrl,
      embedWalkingUrl
    };
  } catch {
    return {
      ok: true,
      originLabel: origin.label,
      destinationLabel: destination.label,
      mode: req.mode,
      distanceText: '',
      durationText: '',
      stepsSummary: [],
      spokenReply: `Ubiqué ${origin.label} y ${destination.label}. Ya te abrí el mapa interactivo con el recorrido y los colectivos abajo.`,
      mapsRouteUrl,
      mapsTransitUrl,
      embedDrivingUrl,
      embedTransitUrl,
      embedWalkingUrl
    };
  }
}
