import {
  SIGNALS_100_CATALOG,
  type Signal100Definition,
  type Signal100ThemeId
} from './signals100Catalog';
import { getActiveCountryProfile, type CountryProfile } from '../geo/userCountry';
import { loadYouMusicWorkspace } from './youMusicPlaylistStore';
import { loadLecturasWorkspace } from './youLecturasStore';
import { YOUBOOKS_CURATED_CLASSICS } from './freeEbooksStore';

export type UniverseInterestId =
  | 'historia'
  | 'musica'
  | 'deportes'
  | 'cine'
  | 'ciencia'
  | 'actualidad'
  | 'filosofia'
  | 'naturaleza'
  | 'gastronomia'
  | 'rock_folklore'
  | 'sociedad'
  | 'bienestar';

export interface UniverseInterestDef {
  id: UniverseInterestId;
  label: string;
  theme: Signal100ThemeId;
  keywords: string[];
}

export const UNIVERSE_369_INTERESTS: UniverseInterestDef[] = [
  {
    id: 'historia',
    label: 'Historia y Documentales',
    theme: 'cultura',
    keywords: ['historia', 'documental', 'biograf', 'antigu', 'guerra', 'civiliz', 'archivo', 'imperio', 'cronica']
  },
  {
    id: 'musica',
    label: 'Música y Conciertos',
    theme: 'musica',
    keywords: ['musica', 'concierto', 'recital', 'sinfon', 'jazz', 'clasic', 'acustic', 'vivo', 'piano', 'opera']
  },
  {
    id: 'deportes',
    label: 'Deportes y Pasión',
    theme: 'mundo',
    keywords: ['deporte', 'futbol', 'tenis', 'basquet', 'automovil', 'olimp', 'mundial', 'boxeo', 'cancha', 'gol']
  },
  {
    id: 'cine',
    label: 'Cine, Arte y Teatro',
    theme: 'cultura',
    keywords: ['cine', 'arte', 'teatro', 'pintura', 'arquitectura', 'fotograf', 'literatura', 'museo', 'pelicula']
  },
  {
    id: 'ciencia',
    label: 'Ciencia y Tecnología',
    theme: 'cultura',
    keywords: ['ciencia', 'tecnolog', 'espacio', 'universo', 'ia', 'inteligencia', 'fisica', 'astronom', 'innovac']
  },
  {
    id: 'actualidad',
    label: 'Noticias y Actualidad',
    theme: 'mundo',
    keywords: ['noticia', 'actualidad', 'mundo', 'geopolit', 'economia', 'periodis', 'analisis', 'entrevista', 'debate']
  },
  {
    id: 'filosofia',
    label: 'Filosofía y Pensamiento',
    theme: 'cultura',
    keywords: ['filosof', 'pensamiento', 'psicolog', 'ideas', 'etica', 'sabiduria', 'libros', 'charla', 'lectura']
  },
  {
    id: 'naturaleza',
    label: 'Viajes y Naturaleza',
    theme: 'mundo',
    keywords: ['viaje', 'naturaleza', 'planeta', 'fauna', 'montana', 'oceano', 'aventura', 'paisaje', 'geograf']
  },
  {
    id: 'gastronomia',
    label: 'Cocina y Cultura Popular',
    theme: 'mundo',
    keywords: ['cocina', 'gastronom', 'receta', 'cafe', 'vino', 'cultura', 'ciudad', 'calle', 'tradicion']
  },
  {
    id: 'rock_folklore',
    label: 'Rock, Tango y Folklore',
    theme: 'musica',
    keywords: ['rock', 'tango', 'folklore', 'nacional', 'latino', 'cumbia', 'salsa', 'guitarra', 'canto', 'blues']
  },
  {
    id: 'sociedad',
    label: 'Sociedad y Comunidad',
    theme: 'mundo',
    keywords: ['sociedad', 'educacion', 'comunidad', 'trabajo', 'ciudad', 'derechos', 'justicia', 'solidar']
  },
  {
    id: 'bienestar',
    label: 'Salud y Bienestar',
    theme: 'cultura',
    keywords: ['salud', 'bienestar', 'meditacion', 'calma', 'mente', 'cuerpo', 'entrenamiento', 'vida', 'habito']
  }
];

export type UniverseSignalRole = 'tematica' | 'territorial' | 'puente';

export interface UniverseRecommendedSignal {
  signal: Signal100Definition;
  role: UniverseSignalRole;
  roleLabel: string;
  reason: string;
  thumb: string;
  route: string;
}

export type UniverseContentKind = 'video' | 'musica' | 'lectura' | 'libro';

export interface UniverseContentItem {
  id: string;
  kind: UniverseContentKind;
  kindLabel: string;
  title: string;
  source: string;
  thumb: string;
  route: string;
  externalUrl?: string;
  signalId?: string;
}

export interface Universe369Metrics {
  signalOpens: number;
  contentPlays: number;
  bridgeExplorations: number;
  boostBySignalId: Record<string, number>;
  lastUpdatedAt: string;
}

const INTERESTS_KEY = 'youapp_universe_369_interests_v1';
const METRICS_KEY = 'youapp_universe_369_metrics_v1';
const DEFAULT_INTERESTS: UniverseInterestId[] = ['historia', 'musica', 'actualidad'];

function normalizeText(value: string): string {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function loadUniverse369Interests(): UniverseInterestId[] {
  try {
    const raw = localStorage.getItem(INTERESTS_KEY);
    if (!raw) return DEFAULT_INTERESTS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_INTERESTS;
    const validIds = new Set(UNIVERSE_369_INTERESTS.map((i) => i.id));
    const filtered = parsed.filter(
      (id): id is UniverseInterestId => typeof id === 'string' && validIds.has(id as UniverseInterestId)
    );
    const unique = Array.from(new Set(filtered)).slice(0, 3);
    return unique.length === 3 ? unique : DEFAULT_INTERESTS;
  } catch {
    return DEFAULT_INTERESTS;
  }
}

export function saveUniverse369Interests(ids: UniverseInterestId[]): void {
  try {
    localStorage.setItem(INTERESTS_KEY, JSON.stringify(ids.slice(0, 3)));
  } catch {
    // ignore
  }
}

export function loadUniverse369Metrics(): Universe369Metrics {
  try {
    const raw = localStorage.getItem(METRICS_KEY);
    if (!raw) {
      return {
        signalOpens: 0,
        contentPlays: 0,
        bridgeExplorations: 0,
        boostBySignalId: {},
        lastUpdatedAt: new Date().toISOString()
      };
    }
    const parsed = JSON.parse(raw);
    return {
      signalOpens: Number(parsed?.signalOpens || 0),
      contentPlays: Number(parsed?.contentPlays || 0),
      bridgeExplorations: Number(parsed?.bridgeExplorations || 0),
      boostBySignalId:
        parsed?.boostBySignalId && typeof parsed.boostBySignalId === 'object'
          ? parsed.boostBySignalId
          : {},
      lastUpdatedAt: typeof parsed?.lastUpdatedAt === 'string' ? parsed.lastUpdatedAt : new Date().toISOString()
    };
  } catch {
    return {
      signalOpens: 0,
      contentPlays: 0,
      bridgeExplorations: 0,
      boostBySignalId: {},
      lastUpdatedAt: new Date().toISOString()
    };
  }
}

export function recordUniverse369Event(
  eventType: 'signal_open' | 'content_play' | 'bridge_open',
  signalId?: string
): Universe369Metrics {
  const curr = loadUniverse369Metrics();
  const next: Universe369Metrics = {
    signalOpens: curr.signalOpens + (eventType === 'signal_open' || eventType === 'bridge_open' ? 1 : 0),
    contentPlays: curr.contentPlays + (eventType === 'content_play' ? 1 : 0),
    bridgeExplorations: curr.bridgeExplorations + (eventType === 'bridge_open' ? 1 : 0),
    boostBySignalId: { ...curr.boostBySignalId },
    lastUpdatedAt: new Date().toISOString()
  };
  if (signalId) {
    next.boostBySignalId[signalId] = Math.min(20, (next.boostBySignalId[signalId] || 0) + 1);
  }
  try {
    localStorage.setItem(METRICS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

function scoreSignalForInterest(
  sig: Signal100Definition,
  interest: UniverseInterestDef,
  metrics: Universe369Metrics,
  favoriteIds: string[]
): number {
  const haystack = normalizeText(
    `${sig.title} ${sig.subtitle} ${(sig.videos || []).slice(0, 4).map((v) => `${v.title} ${v.channel}`).join(' ')}`
  );
  let score = sig.theme === interest.theme ? 4 : 0;
  for (const kw of interest.keywords) {
    if (haystack.includes(kw)) score += 3;
  }
  if (favoriteIds.includes(sig.id)) score += 1.5;
  score += Math.min(3, (metrics.boostBySignalId[sig.id] || 0) * 0.6);
  return score;
}

function scoreSignalForCountry(sig: Signal100Definition, country: CountryProfile): number {
  const haystack = normalizeText(
    `${sig.title} ${sig.subtitle} ${(sig.videos || []).slice(0, 5).map((v) => `${v.title} ${v.channel}`).join(' ')}`
  );
  let score = 0;
  const terms = [
    country.name,
    ...country.countryTerms.slice(0, 8),
    ...country.newsKeywords.slice(0, 6),
    ...country.musicKeywords.slice(0, 6),
    ...country.sportsKeywords.slice(0, 5)
  ];
  for (const rawTerm of terms) {
    const t = normalizeText(rawTerm);
    if (t.length >= 3 && haystack.includes(t)) score += 3;
  }
  if (country.regionGroup === 'latam' && /latin|sur|argentin|hispan|america/i.test(haystack)) {
    score += 1.5;
  }
  return score;
}

function toThumb(videoId?: string): string {
  return videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '';
}

export function computeUniverse6Signals(params: {
  interestIds: UniverseInterestId[];
  favoriteIds?: string[];
  metrics?: Universe369Metrics;
  rotationSeed?: number;
}): UniverseRecommendedSignal[] {
  const country = getActiveCountryProfile();
  const favoriteIds = params.favoriteIds || [];
  const metrics = params.metrics || loadUniverse369Metrics();
  const seed = Math.max(0, params.rotationSeed || 0);
  const chosenInterests = params.interestIds
    .map((id) => UNIVERSE_369_INTERESTS.find((item) => item.id === id))
    .filter((x): x is UniverseInterestDef => Boolean(x))
    .slice(0, 3);

  const used = new Set<string>();
  const result: UniverseRecommendedSignal[] = [];

  // 1) 3 señales temáticas (una por cada interés elegido)
  for (const interest of chosenInterests) {
    const ranked = SIGNALS_100_CATALOG.filter((s) => !used.has(s.id))
      .map((sig) => ({ sig, score: scoreSignalForInterest(sig, interest, metrics, favoriteIds) }))
      .sort((a, b) => b.score - a.score);
    const pool = ranked.slice(0, Math.min(4, ranked.length));
    const pick = pool[seed % Math.max(1, pool.length)]?.sig || ranked[0]?.sig;
    if (pick) {
      used.add(pick.id);
      result.push({
        signal: pick,
        role: 'tematica',
        roleLabel: 'Temática',
        reason: `Por tu interés en ${interest.label}`,
        thumb: toThumb(pick.coverVideoId || pick.videos?.[0]?.id),
        route: `/misenal1?signal=${encodeURIComponent(pick.id)}`
      });
    }
  }

  // 2) 2 señales territoriales (según país detectado automáticamente)
  const territorialRanked = SIGNALS_100_CATALOG.filter((s) => !used.has(s.id))
    .map((sig) => ({ sig, score: scoreSignalForCountry(sig, country) }))
    .sort((a, b) => b.score - a.score);

  for (let i = 0; i < 2; i++) {
    const offsetPool = territorialRanked.filter((x) => !used.has(x.sig.id)).slice(0, 6);
    const pick = offsetPool[(seed + i) % Math.max(1, offsetPool.length)]?.sig;
    if (pick) {
      used.add(pick.id);
      result.push({
        signal: pick,
        role: 'territorial',
        roleLabel: `Territorial · ${country.flag}`,
        reason: `Afinidad con ${country.name}`,
        thumb: toThumb(pick.coverVideoId || pick.videos?.[0]?.id),
        route: `/misenal1?signal=${encodeURIComponent(pick.id)}`
      });
    }
  }

  // 3) 1 señal puente (conecta con otra comunidad fuera de tus 3 intereses)
  const chosenThemes = new Set(chosenInterests.map((i) => i.theme));
  const bridgeCandidates = SIGNALS_100_CATALOG.filter((s) => !used.has(s.id)).sort((a, b) => {
    const aOutside = chosenThemes.has(a.theme) ? 0 : 1;
    const bOutside = chosenThemes.has(b.theme) ? 0 : 1;
    if (aOutside !== bOutside) return bOutside - aOutside;
    return (b.videos?.length || 0) - (a.videos?.length || 0);
  });
  const bridgePool = bridgeCandidates.slice(0, Math.min(8, bridgeCandidates.length));
  const bridgePick = bridgePool[seed % Math.max(1, bridgePool.length)] || bridgeCandidates[0];
  if (bridgePick) {
    used.add(bridgePick.id);
    result.push({
      signal: bridgePick,
      role: 'puente',
      roleLabel: 'Puente',
      reason: 'Conecta con otra comunidad de YOUAPP',
      thumb: toThumb(bridgePick.coverVideoId || bridgePick.videos?.[0]?.id),
      route: `/misenal1?signal=${encodeURIComponent(bridgePick.id)}`
    });
  }

  return result.slice(0, 6);
}

export function computeUniverse9Contents(
  sixSignals: UniverseRecommendedSignal[],
  rotationSeed = 0
): UniverseContentItem[] {
  const items: UniverseContentItem[] = [];
  const seen = new Set<string>();
  const seed = Math.max(0, rotationSeed);

  const pushUnique = (item: UniverseContentItem) => {
    if (items.length >= 9 || seen.has(item.id)) return;
    seen.add(item.id);
    items.push(item);
  };

  // 1) 1 contenido principal de cada una de las 6 señales recomendadas (6 items)
  for (const rec of sixSignals) {
    const vids = rec.signal.videos || [];
    if (vids.length === 0) continue;
    const v = vids[seed % vids.length] || vids[0];
    const isMusic = rec.signal.theme === 'musica';
    pushUnique({
      id: `yt-${v.id}`,
      kind: isMusic ? 'musica' : 'video',
      kindLabel: isMusic ? 'Música' : 'Video',
      title: v.title,
      source: `${v.channel} · ${rec.signal.title}`,
      thumb: toThumb(v.id),
      route: `/mitv?add=${encodeURIComponent(`https://www.youtube.com/watch?v=${v.id}`)}`,
      signalId: rec.signal.id
    });
  }

  // 2) 1 canción real de YouMusic (si el usuario tiene playlists)
  const musicWs = loadYouMusicWorkspace();
  const tracks = (musicWs.playlists || []).flatMap((pl) =>
    (pl.items || []).map((t) => ({ track: t, playlistName: pl.name }))
  );
  if (tracks.length > 0 && items.length < 9) {
    const picked = tracks[seed % tracks.length];
    if (picked?.track?.videoId) {
      pushUnique({
        id: `ym-${picked.track.videoId}`,
        kind: 'musica',
        kindLabel: 'Música',
        title: picked.track.title || 'Música en YouMusic',
        source: picked.playlistName || 'YouMusic',
        thumb: picked.track.thumbnailUrl || toThumb(picked.track.videoId),
        route: '/youmusic'
      });
    }
  }

  // 3) 1 lectura guardada o libro clásico libre de YouBooks
  const lectWs = loadLecturasWorkspace();
  const lecturas = lectWs.items || [];
  if (lecturas.length > 0 && items.length < 9) {
    const lec = lecturas[seed % lecturas.length];
    pushUnique({
      id: `lec-${lec.id}`,
      kind: 'lectura',
      kindLabel: 'Lectura',
      title: lec.title || lec.sourceName || 'Lectura guardada',
      source: lec.sourceName || lec.domain || 'Lecturas',
      thumb: lec.thumbnailUrl || lec.faviconUrl || '',
      route: '/lecturas',
      externalUrl: lec.url
    });
  }

  if (YOUBOOKS_CURATED_CLASSICS.length > 0 && items.length < 9) {
    const book = YOUBOOKS_CURATED_CLASSICS[seed % YOUBOOKS_CURATED_CLASSICS.length];
    pushUnique({
      id: `book-${book.id}`,
      kind: 'libro',
      kindLabel: 'Libro',
      title: book.title,
      source: book.author || 'YouBooks',
      thumb: book.coverUrl || '',
      route: '/lecturas'
    });
  }

  // 4) Completar exactamente hasta 9 con segundos videos de las 6 señales
  for (const rec of sixSignals) {
    if (items.length >= 9) break;
    const vids = rec.signal.videos || [];
    for (let offset = 1; offset < vids.length && items.length < 9; offset++) {
      const v = vids[(seed + offset) % vids.length];
      if (!v) continue;
      const isMusic = rec.signal.theme === 'musica';
      pushUnique({
        id: `yt-${v.id}`,
        kind: isMusic ? 'musica' : 'video',
        kindLabel: isMusic ? 'Música' : 'Video',
        title: v.title,
        source: `${v.channel} · ${rec.signal.title}`,
        thumb: toThumb(v.id),
        route: `/mitv?add=${encodeURIComponent(`https://www.youtube.com/watch?v=${v.id}`)}`,
        signalId: rec.signal.id
      });
    }
  }

  return items.slice(0, 9);
}
