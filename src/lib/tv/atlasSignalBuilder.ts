// ============================================================================
// ATLAS SIGNAL BUILDER (US$ 0 · 0 Cuota API)
// - A partir de cualquier tema escrito por el usuario, busca videos reales
//   embebibles en Supabase `youapp_index` y complementa con búsqueda pública
//   (`searchYouTubeVideos`) si hace falta.
// - Ordena 10 videos en secuencia editorial (Apertura -> Contexto -> Desarrollo
//   -> Profundidad -> Cierre) y conserva un pool de reserva para intercambiar
//   cualquier bloque en 1 toque.
// ============================================================================

import { supabase, supabaseAnonKey, supabaseUrl } from '../supabase';
import { searchYouTubeVideos } from '../youtubeChannelSearch';
import { computeTrackEmotionProfile, curateAndSequenceEditorialSignal } from './atlasEditorialRanker';
import { runAtlasCrateDigger, shouldUseCrateDigger } from './atlasCrateDigger';
import {
  extractDailyTrackKeys,
  getTodayServedMusicState,
  isTrackServedToday,
  recordTodayServedTracks,
  syncTodayServedMusicFromCloud
} from './dailyServedMusicTracker';
import { getActiveCountryProfile } from '../geo/userCountry';
import {
  isChannelMutedByUser,
  recordUserTasteEvent,
  scoreCandidateForUserTaste
} from './userTasteProfile';
import { isVideoMarkedUnplayable } from '../player/videoResilience';
import {
  buildWaveThoughtBlock,
  compactWavePhotoRef,
  expandWavePhotoRef,
  getWaveThoughtData,
  isWaveThoughtBlock,
  type WaveThoughtTemplateId
} from './waveThoughtTemplates';
import type { CustomSignal, ScheduleBlock } from './signalTypes';

// Memoria viva de reputación de canales aprendida por ATLAS (`public.atlas_channel_reputation`)
const LEARNED_CHANNEL_TIERS = new Map<string, 'oro' | 'normal' | 'spam'>();
let learnedReputationLoaded = false;
let learnedReputationPromise: Promise<void> | null = null;

function normChannelKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function ensureLearnedChannelReputation(): Promise<void> {
  if (learnedReputationLoaded) return Promise.resolve();
  if (learnedReputationPromise) return learnedReputationPromise;
  learnedReputationPromise = (async () => {
    try {
      const { data, error } = await supabase
        .from('atlas_channel_reputation')
        .select('channel_key,tier')
        .in('tier', ['oro', 'spam'])
        .limit(3000);
      if (!error && Array.isArray(data)) {
        for (const r of data) {
          const k = String((r as any).channel_key || '').trim();
          const t = (r as any).tier;
          if (k && (t === 'oro' || t === 'spam')) {
            LEARNED_CHANNEL_TIERS.set(k, t);
          }
        }
      }
      learnedReputationLoaded = true;
    } catch {
      // non-blocking
    }
  })();
  return learnedReputationPromise;
}

export function getLearnedChannelTier(channelName: string): 'oro' | 'normal' | 'spam' | null {
  const k = normChannelKey(channelName);
  if (!k) return null;
  return LEARNED_CHANNEL_TIERS.get(k) || null;
}

export type AtlasSignalStyle =
  | 'general'
  | 'noticias'
  | 'documental'
  | 'pelicula'
  | 'tutorial'
  | 'musica';

export interface AtlasDraftVideo {
  videoId: string;
  provider?: 'youtube' | 'vimeo' | 'archive';
  watchUrl?: string;
  embedUrl?: string;
  title: string;
  channelName: string;
  thumbnailUrl: string;
  durationSec: number;
  viewsCount?: number;
  isVerified?: boolean;
  publishedTs?: number;
  publishedLabel?: string;
  role: 'opening' | 'context' | 'explainer' | 'deep_dive' | 'close';
}

export interface AtlasDraftSignal {
  id: string;
  title: string;
  subtitle: string;
  topic: string;
  style: AtlasSignalStyle;
  coverVideoId: string;
  videos: AtlasDraftVideo[];
  reservePool: AtlasDraftVideo[];
}

const STOPWORDS = new Set([
  'de',
  'del',
  'la',
  'el',
  'los',
  'las',
  'un',
  'una',
  'unos',
  'unas',
  'y',
  'o',
  'en',
  'con',
  'para',
  'por',
  'sobre',
  'mi',
  'tu',
  'su',
  'que',
  'como',
  'mas',
  'muy',
  'senal',
  'señal',
  'canal',
  'videos',
  'video'
]);

const EDITORIAL_ROLES: Array<'opening' | 'context' | 'explainer' | 'deep_dive' | 'close'> = [
  'opening',
  'context',
  'explainer',
  'deep_dive',
  'explainer',
  'context',
  'deep_dive',
  'explainer',
  'context',
  'close'
];

export const EDITORIAL_ROLE_LABELS: Record<AtlasDraftVideo['role'], string> = {
  opening: 'Apertura',
  context: 'Contexto',
  explainer: 'Desarrollo',
  deep_dive: 'Profundidad',
  close: 'Cierre'
};

function sanitizeTerm(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[,%()✦·•"'`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractKeywords(topic: string): string[] {
  const clean = sanitizeTerm(topic)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const words = clean
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
  return Array.from(new Set(words)).slice(0, 4);
}

function titleCaseTopic(raw: string): string {
  const cleaned = sanitizeTerm(raw);
  if (!cleaned) return 'Mi Señal Temática';
  return cleaned
    .split(/\s+/)
    .map((w, idx) => {
      const lower = w.toLowerCase();
      if (idx > 0 && STOPWORDS.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function isCleanCandidate(videoId?: string, title?: string): boolean {
  const vid = String(videoId || '').trim();
  if (!/^[A-Za-z0-9_-]{11}$/.test(vid)) return false;
  if (isVideoMarkedUnplayable(vid)) return false;
  const t = String(title || '').trim();
  if (t.length < 4) return false;
  if (/#shorts?\b|\bshorts\b/i.test(t)) return false;
  return true;
}

export function formatShortDuration(sec?: number): string {
  const s = Math.max(0, Math.round(sec || 0));
  if (!s) return '';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function formatRelativePublishedEs(ts?: number): string {
  if (!ts || ts <= 0) return '';
  const diffMs = Math.max(0, Date.now() - ts);
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours < 1) return 'ahora';
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'ayer';
  if (days < 7) return `hace ${days} d`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `hace ${weeks} sem`;
  const months = Math.floor(days / 30);
  if (months < 12) return `hace ${months} mes${months === 1 ? '' : 'es'}`;
  const years = Math.floor(days / 365);
  return `hace ${years} año${years === 1 ? '' : 's'}`;
}

function titleTokenSet(title: string): Set<string> {
  const norm = normSemantic(title);
  return new Set(norm.split(' ').filter((w) => w.length >= 3 && !STOPWORDS.has(w)));
}

/**
 * Detecta títulos casi idénticos (misma nota o video resubido en otro canal)
 * para evitar repeticiones visuales en la grilla.
 */
function deduplicateNearIdenticalTitles(videos: AtlasDraftVideo[]): AtlasDraftVideo[] {
  const accepted: AtlasDraftVideo[] = [];
  const acceptedSets: Set<string>[] = [];
  for (const v of videos) {
    const tokens = titleTokenSet(v.title);
    let isDup = false;
    if (tokens.size >= 3) {
      for (const prev of acceptedSets) {
        let inter = 0;
        for (const t of tokens) {
          if (prev.has(t)) inter += 1;
        }
        const union = tokens.size + prev.size - inter;
        if (union > 0 && inter / union >= 0.72) {
          isDup = true;
          break;
        }
      }
    }
    if (!isDup) {
      accepted.push(v);
      acceptedSets.push(tokens);
    }
  }
  return accepted;
}

function parseDurationString(raw?: string | number | null): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 30) {
    return Math.min(7200, Math.round(raw));
  }
  if (typeof raw === 'string' && raw.includes(':')) {
    const parts = raw.split(':').map((n) => Number(n));
    if (parts.every((n) => Number.isFinite(n))) {
      if (parts.length === 2) return Math.max(60, parts[0] * 60 + parts[1]);
      if (parts.length === 3) return Math.max(60, parts[0] * 3600 + parts[1] * 60 + parts[2]);
    }
  }
  return 480;
}

function parseViewsCount(raw?: string | number | null): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.round(raw);
  const s = String(raw || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return 0;
  // Formatos: "450M views", "1.2B views", "1,5 M de vistas", "320K views", "120.450 visualizaciones"
  const m = s.match(/(\d+(?:[.,]\d+)?)\s*(b|m|k|mil|millones|millon)?/i);
  if (!m) return 0;
  const suffix = (m[2] || '').toLowerCase();
  let numStr = m[1];
  if (suffix) {
    numStr = numStr.replace(',', '.');
  } else {
    // Sin sufijo: puntos/comas suelen ser separadores de miles ("120.450" o "120,450")
    numStr = numStr.replace(/[.,]/g, '');
  }
  const base = Number(numStr);
  if (!Number.isFinite(base) || base <= 0) return 0;
  if (suffix === 'b') return Math.round(base * 1_000_000_000);
  if (suffix === 'm' || suffix === 'millon' || suffix === 'millones') return Math.round(base * 1_000_000);
  if (suffix === 'k' || suffix === 'mil') return Math.round(base * 1_000);
  return Math.round(base);
}

/**
 * Convierte fechas ISO o textos relativos de YouTube ("2 days ago", "hace 3 horas", "1 month ago")
 * a un timestamp en ms para poder priorizar los videos más actuales.
 */
function parsePublishedTimestamp(raw?: string | null): number {
  const s = String(raw || '').trim();
  if (!s) return 0;

  // 1. Intentar fecha ISO o estándar directa
  const direct = Date.parse(s);
  if (Number.isFinite(direct) && direct > 946684800000) {
    return direct;
  }

  // 2. Parsear textos relativos en español o inglés
  const norm = s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const m = norm.match(
    /(\d+)\s*(second|sec|segundo|minute|min|minuto|hour|hr|hora|day|dia|week|semana|month|mes|year|ano)s?/i
  );
  if (!m) {
    if (/\b(ahora|just now|today|hoy|live|en vivo)\b/i.test(norm)) return Date.now();
    if (/\b(yesterday|ayer)\b/i.test(norm)) return Date.now() - 86_400_000;
    return 0;
  }
  const n = Math.max(1, Number(m[1]));
  const unit = m[2].toLowerCase();
  const now = Date.now();
  if (unit.startsWith('sec') || unit.startsWith('seg')) return now - n * 1_000;
  if (unit.startsWith('min')) return now - n * 60_000;
  if (unit.startsWith('hour') || unit.startsWith('hr') || unit.startsWith('hora')) return now - n * 3_600_000;
  if (unit.startsWith('day') || unit.startsWith('dia')) return now - n * 86_400_000;
  if (unit.startsWith('week') || unit.startsWith('semana')) return now - n * 7 * 86_400_000;
  if (unit.startsWith('month') || unit.startsWith('mes')) return now - n * 30 * 86_400_000;
  if (unit.startsWith('year') || unit.startsWith('ano')) return now - n * 365 * 86_400_000;
  return 0;
}

function normSemantic(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Distancia de Levenshtein acotada (O(n*m) con corte temprano) para corrección
 * difusa controlada en palabras largas (>= 5 letras) sin abrir falsos positivos.
 */
function levenshteinWithin(a: string, b: string, maxDist: number): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > maxDist) return false;
  if (a[0] !== b[0]) return false; // Misma inicial obligatoria para evitar cruces falsos
  const lenA = a.length;
  const lenB = b.length;
  let prev = new Array<number>(lenB + 1);
  let curr = new Array<number>(lenB + 1);
  for (let j = 0; j <= lenB; j++) prev[j] = j;
  for (let i = 1; i <= lenA; i++) {
    curr[0] = i;
    let rowMin = i;
    for (let j = 1; j <= lenB; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return false;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[lenB] <= maxDist;
}

interface SemanticEntityProfile {
  /** Frases normalizadas que activan esta entidad */
  triggers: string[];
  /** Término canónico óptimo para consultar en YouTube/índice */
  canonicalQuery: string;
  /** Variantes válidas para la compuerta semántica (si matchea cualquiera, el video es del tema) */
  aliases: string[];
  /** Canales oficiales / archivos documentales propios de la entidad */
  officialChannels?: string[];
  /** Términos negativos para desambiguar homónimos */
  negativeRe?: RegExp;
  /** Si aplica solo en ciertos modos o países */
  countryOnly?: string;
  styleOnly?: AtlasSignalStyle[];
}

const SEMANTIC_ENTITIES: SemanticEntityProfile[] = [
  {
    triggers: ['cgt', 'la cgt', 'cgt argentina', 'confederacion general del trabajo'],
    canonicalQuery: 'CGT Argentina',
    aliases: [
      'cgt',
      'confederacion general del trabajo',
      'sindicalismo argentino',
      'movimiento obrero argentino',
      'azopardo',
      '80 anos de lealtad',
      'saul ubaldini',
      'augusto vandor',
      'jose ignacio rucci',
      'cgt de los argentinos'
    ],
    officialChannels: ['Azopardo'],
    negativeRe: /\b(cgtn|ccgt1?|cgtc|koenigsegg|li[eé]vin|france|fran[cç]ais|china|capital gains tax|australia|georgia technical)\b/i
  },
  {
    triggers: ['los redondos', 'redondos', 'redonditos'],
    canonicalQuery: 'Patricio Rey y sus Redonditos de Ricota',
    aliases: ['patricio rey', 'redonditos de ricota', 'los redondos', 'indio solari']
  },
  {
    triggers: ['el indio', 'indio solari'],
    canonicalQuery: 'Indio Solari',
    aliases: ['indio solari', 'fundamentalistas del aire acondicionado']
  },
  {
    triggers: ['soda', 'soda stereo'],
    canonicalQuery: 'Soda Stereo',
    aliases: ['soda stereo', 'gustavo cerati'],
    negativeRe: /\b(bicarbonato|receta|baking soda|soda water|limonada)\b/i
  },
  {
    triggers: ['charly', 'charly garcia'],
    canonicalQuery: 'Charly Garcia',
    aliases: ['charly garcia', 'seru giran', 'sui generis']
  },
  {
    triggers: ['el flaco', 'spinetta'],
    canonicalQuery: 'Luis Alberto Spinetta',
    aliases: ['spinetta', 'pescado rabioso', 'almendra', 'invisible']
  },
  {
    triggers: ['el diego', 'diego maradona', 'maradona'],
    canonicalQuery: 'Diego Maradona',
    aliases: ['maradona', 'diego maradona']
  },
  {
    triggers: ['la scaloneta', 'scaloneta'],
    canonicalQuery: 'Seleccion Argentina futbol',
    aliases: ['seleccion argentina', 'scaloneta', 'lionel scaloni']
  },
  {
    triggers: ['river', 'river plat', 'river plate'],
    canonicalQuery: 'River Plate',
    aliases: ['river plate', 'millonario', 'monumental'],
    negativeRe: /\b(fishing|kayak|waterfall|creek|amazon river|nile river|river cruise|camping)\b/i,
    countryOnly: 'AR'
  },
  {
    triggers: ['boca', 'boca juniors'],
    canonicalQuery: 'Boca Juniors',
    aliases: ['boca juniors', 'bombonera', 'xeneize'],
    negativeRe: /\b(dentista|odontologia|llagas|ulcera|mal aliento|salud bucal|mouth)\b/i,
    countryOnly: 'AR'
  },
  {
    triggers: ['queen'],
    canonicalQuery: 'Queen Freddie Mercury',
    aliases: ['queen', 'freddie mercury'],
    negativeRe: /\b(queen elizabeth|buckingham|coronation|chess queen|reina isabel|royal family)\b/i,
    styleOnly: ['musica']
  },
  {
    triggers: ['papa leon xiv', 'papa leon 14', 'leon xiv', 'leon 14', 'robert prevost'],
    canonicalQuery: 'Papa Leon XIV',
    aliases: ['papa leon xiv', 'papa leon 14', 'leon xiv', 'robert prevost', 'vaticano'],
    negativeRe: /\b(papas fritas|pure de papa|receta|cocina|patata|horno|ingredientes)\b/i
  },
  {
    triggers: ['papa francisco', 'papa'],
    canonicalQuery: 'Papa Francisco',
    aliases: ['papa francisco', 'vaticano', 'bergoglio'],
    negativeRe: /\b(papas fritas|pure de papa|receta|cocina|patata|horno|ingredientes)\b/i
  },
  {
    triggers: ['ia', 'inteligencia artificial'],
    canonicalQuery: 'Inteligencia Artificial',
    aliases: ['inteligencia artificial', 'artificial intelligence', 'chatgpt', 'gemini', 'openai']
  },
  {
    triggers: ['f1', 'formula 1'],
    canonicalQuery: 'Formula 1',
    aliases: ['formula 1', 'f1', 'colapinto', 'verstappen', 'ferrari']
  },
  {
    triggers: ['la scaloneta', 'scaloneta'],
    canonicalQuery: 'Seleccion Argentina futbol',
    aliases: ['seleccion argentina', 'scaloneta', 'messi', 'scaloni', 'afa']
  },
  {
    triggers: ['los redondos', 'redondos', 'patricio rey', 'el indio', 'indio solari'],
    canonicalQuery: 'Patricio Rey y sus Redonditos de Ricota',
    aliases: ['redondos', 'patricio rey', 'indio solari', 'ricota']
  },
  {
    triggers: ['el diez', 'pelusa', 'dieguito'],
    canonicalQuery: 'Diego Maradona',
    aliases: ['maradona', 'diego maradona', 'pelusa', 'el diez']
  },
  {
    triggers: ['la pulga', 'lio messi'],
    canonicalQuery: 'Lionel Messi',
    aliases: ['messi', 'lionel messi', 'la pulga']
  },
  {
    triggers: ['el flaco spinetta', 'flaco spinetta', 'spinetta'],
    canonicalQuery: 'Luis Alberto Spinetta',
    aliases: ['spinetta', 'luis alberto spinetta', 'almendra', 'pescado rabioso', 'invisible']
  },
  {
    triggers: ['pelado cordera', 'el pelado cordera', 'cordera', 'gustavo cordera'],
    canonicalQuery: 'Gustavo Cordera',
    aliases: ['gustavo cordera', 'pelado cordera', 'cordera', 'la caravana magica', 'bersuit vergarabat', 'bersuit']
  },
  {
    triggers: ['el indio', 'indio solari', 'los redondos'],
    canonicalQuery: 'Indio Solari',
    aliases: ['indio solari', 'patricio rey', 'redonditos de ricota', 'los redondos', 'fundamentalistas']
  },
  {
    triggers: ['carpo', 'pappo'],
    canonicalQuery: 'Pappo',
    aliases: ['pappo', 'pappos blues', 'riff', 'norberto napolitano']
  },
  {
    triggers: ['pity', 'pity alvarez', 'el pity'],
    canonicalQuery: 'Pity Álvarez',
    aliases: ['pity alvarez', 'intoxicados', 'viejas locas']
  },
  {
    triggers: ['charly', 'charly garcia'],
    canonicalQuery: 'Charly García',
    aliases: ['charly garcia', 'seru giran', 'sui generis', 'la maquina de hacer pajaros']
  },
  {
    triggers: ['soda', 'cerati', 'soda stereo'],
    canonicalQuery: 'Soda Stereo Gustavo Cerati',
    aliases: ['soda stereo', 'gustavo cerati', 'cerati']
  },
  {
    triggers: ['el millo', 'millonario'],
    canonicalQuery: 'River Plate',
    aliases: ['river plate', 'river', 'monumental']
  },
  {
    triggers: ['el xeneize', 'xeneize'],
    canonicalQuery: 'Boca Juniors',
    aliases: ['boca juniors', 'boca', 'bombonera']
  },
  {
    triggers: ['la academia'],
    canonicalQuery: 'Racing Club',
    aliases: ['racing club', 'racing', 'avellaneda'],
    negativeRe: /\b(academia de|real academia|academia militar)\b/i
  },
  {
    triggers: ['el rojo'],
    canonicalQuery: 'Club Atletico Independiente',
    aliases: ['independiente', 'el rojo', 'avellaneda']
  },
  {
    triggers: ['el ciclon'],
    canonicalQuery: 'San Lorenzo de Almagro',
    aliases: ['san lorenzo', 'boedo', 'ciclon']
  },
  {
    triggers: ['cine argento', 'peliculas argentinas'],
    canonicalQuery: 'Cine Argentino pelicula completa',
    aliases: ['cine argentino', 'pelicula argentina', 'pelicula completa']
  },
  {
    triggers: ['rock argento', 'rock nacional'],
    canonicalQuery: 'Rock Nacional Argentino',
    aliases: ['rock nacional', 'rock argentino', 'charly garcia', 'soda stereo', 'spinetta']
  },
  {
    triggers: ['afa', 'la afa'],
    canonicalQuery: 'AFA Asociación del Fútbol Argentino',
    aliases: ['afa', 'asociacion del futbol argentino', 'seleccion argentina', 'liga profesional'],
    negativeRe: /\b(rafa|gafa|estafa|alafa|afan|afaq)\b/i
  },
  {
    triggers: ['ypf'],
    canonicalQuery: 'YPF Argentina energía petróleo Vaca Muerta',
    aliases: ['ypf', 'vaca muerta', 'petroleo argentina', 'energia argentina'],
    negativeRe: /\b(ypfc|typeform)\b/i
  },
  {
    triggers: ['uba', 'la uba'],
    canonicalQuery: 'UBA Universidad de Buenos Aires',
    aliases: ['uba', 'universidad de buenos aires', 'cbc'],
    negativeRe: /\b(cuba|scuba|aruba|tuba|yuba|buba|zuba)\b/i
  },
  {
    triggers: ['fmi', 'el fmi'],
    canonicalQuery: 'FMI Fondo Monetario Internacional Argentina economía',
    aliases: ['fmi', 'fondo monetario internacional', 'economia argentina'],
    negativeRe: /\b(fmil|sfmi)\b/i
  },
  {
    triggers: ['tc', 'turismo carretera', 'el tc'],
    canonicalQuery: 'Turismo Carretera TC automovilismo Argentina',
    aliases: ['turismo carretera', 'actc', 'tc', 'automovilismo argentino', 'chevrolet ford torino dodge'],
    negativeRe: /\b(tcg|btc|etc|utc|htc|ptc|otc|mtc|tiktok)\b/i
  },
  {
    triggers: ['colon', 'colon de santa fe'],
    canonicalQuery: 'Colón de Santa Fe fútbol Argentina',
    aliases: ['colon', 'sabalero', 'santa fe'],
    negativeRe: /\b(cristobal colon|colonia|colonoscopia|panama)\b/i
  },
  {
    triggers: ['malvinas', 'islas malvinas'],
    canonicalQuery: 'Guerra de Malvinas historia documental Argentina',
    aliases: ['malvinas', 'islas malvinas', 'ex combatientes', '1982'],
    negativeRe: /\b(malvinas argentinas partido municipio)\b/i
  },
  {
    triggers: ['peron', 'juan domingo peron'],
    canonicalQuery: 'Juan Domingo Perón historia documental Argentina',
    aliases: ['peron', 'juan domingo peron', 'peronismo', 'evita'],
    negativeRe: /\b(peronista meme|parodia)\b/i
  },
  {
    triggers: ['evita', 'eva peron'],
    canonicalQuery: 'Eva Perón Evita historia documental Argentina',
    aliases: ['evita', 'eva peron', 'eva duarte']
  },
  {
    triggers: ['virgen de lujan', 'lujan'],
    canonicalQuery: 'Virgen de Luján Basílica peregrinación fe Argentina',
    aliases: ['virgen de lujan', 'basilica de lujan', 'peregrinacion lujan']
  }
];

export interface SemanticAxes {
  era: 'fresh' | 'retro' | 'any';
  explicitFormat: 'pelicula' | 'documental' | 'recital' | 'entrevista' | 'resumen' | 'clase' | 'noticias' | 'general';
  durationHint: 'short' | 'long' | 'any';
  decadeHint: string | null;
  exclusions: string[];
}

export function extractSemanticAxes(rawTopic: string, effectiveStyle: AtlasSignalStyle): SemanticAxes {
  const clean = rawTopic.trim();
  const decadeMatch = clean.match(/\b(?:a[nñ]os\s*|de\s+los\s*|los\s+)(50|60|70|80|90|2000)s?\b/i);
  const decadeHint = decadeMatch ? decadeMatch[1] : null;

  const isRetro =
    Boolean(decadeHint) ||
    /\b(a[nñ]os\s*[56789]0|19[56789][0-9]|hist[oó]ric[oa]s?|cl[aá]sic[oa]s?|retro|antigu[oa]s?|vintage|viej[oa]s?|archivo)\b/i.test(
      clean
    );
  const isFresh =
    !isRetro &&
    /\b(hoy|actual|actualidad|[uú]ltim[oa]s?|reciente|esta\s+semana|202[56]|en\s+vivo|nuevo)\b/i.test(
      clean
    );
  const era: SemanticAxes['era'] = isRetro ? 'retro' : isFresh ? 'fresh' : 'any';

  let explicitFormat: SemanticAxes['explicitFormat'] = 'general';
  if (effectiveStyle === 'pelicula' || /\b(pel[ií]culas?|largometrajes?|cine completo)\b/i.test(clean)) {
    explicitFormat = 'pelicula';
  } else if (/\b(recital(?:es)?|conciertos?|en vivo|show completo|mtv unplugged)\b/i.test(clean)) {
    explicitFormat = 'recital';
  } else if (/\b(entrevistas?|reportajes?|charlas?|mano a mano|podcasts?)\b/i.test(clean)) {
    explicitFormat = 'entrevista';
  } else if (/\b(res[uú]men(?:es)?|goles|highlights|compactos?)\b/i.test(clean)) {
    explicitFormat = 'resumen';
  } else if (effectiveStyle === 'tutorial' || /\b(clases?|cursos?|tutoriales?|aprender)\b/i.test(clean)) {
    explicitFormat = 'clase';
  } else if (effectiveStyle === 'documental' || /\b(documentales?|biograf[ií]as?)\b/i.test(clean)) {
    explicitFormat = 'documental';
  } else if (effectiveStyle === 'noticias') {
    explicitFormat = 'noticias';
  }

  // Detectar preferencia de duración en lenguaje natural ("cortas", "para la mañana", "largos", "enteros", "completos")
  let durationHint: SemanticAxes['durationHint'] = 'any';
  if (/\b(cort[oa]s?|breves?|r[aá]pid[oa]s?|express|5\s*min|10\s*min|para\s+la\s+ma[nñ]ana)\b/i.test(clean)) {
    durationHint = 'short';
  } else if (
    /\b(larg[oa]s?|complet[oa]s?|enter[oa]s?|extendid[oa]s?|marat[oó]n|full|para\s+dormir|de\s+noche)\b/i.test(
      clean
    )
  ) {
    durationHint = 'long';
  }

  // Extraer exclusiones explícitas ("sin spoilers", "sin shorts", "sin política")
  const exclusions: string[] = [];
  const sinMatches = clean.matchAll(/\bsin\s+([a-záéíóúñ0-9]{3,24})/gi);
  for (const m of sinMatches) {
    if (m[1]) exclusions.push(normSemantic(m[1]));
  }

  return { era, explicitFormat, durationHint, decadeHint, exclusions };
}

/**
 * Guardián estricto de siglas cortas (2-4 letras):
 * Evita que "cgt" matchee "cgtn"/"ccgt1", o "uba" matchee "cuba"/"scuba", etc.
 */
export function isShortAcronymFalsePositive(text: string, rawQuery: string): boolean {
  const qNorm = normSemantic(rawQuery);
  if (!/^[a-z0-9]{2,4}$/.test(qNorm)) return false;
  const hay = normSemantic(text);
  // Si aparece como palabra completa real ("\bcgt\b"), es válido
  if (new RegExp(`(?:^|\\s)${escapeRegExp(qNorm)}(?:\\s|$)`).test(hay)) return false;
  // Si NO aparece como palabra completa pero sí incrustada en otra palabra ("cgtn", "cuba", "rafa"), rechazar
  if (hay.includes(qNorm)) return true;
  return false;
}

/**
 * API pública compartida entre el Armador de Señales y /search para desambiguación semántica V2.
 */
export function resolveSemanticDisambiguation(
  rawQuery: string,
  style: AtlasSignalStyle = 'general'
): {
  displayTopic: string;
  searchTopic: string;
  aliases: string[];
  negativeRe?: RegExp;
  axes: SemanticAxes;
  isBlockedCandidate: (title: string, channelName?: string) => boolean;
} {
  const country = getActiveCountryProfile();
  const intent = parseSemanticQuery(rawQuery, style, country.code);
  const axes = extractSemanticAxes(rawQuery, intent.effectiveStyle);

  const isBlockedCandidate = (title: string, channelName = ''): boolean => {
    const combined = `${title} ${channelName}`;
    if (intent.negativeRe && intent.negativeRe.test(combined)) return true;
    if (isShortAcronymFalsePositive(combined, rawQuery)) return true;
    if (axes.exclusions.length > 0) {
      const combNorm = normSemantic(combined);
      if (axes.exclusions.some((ex) => combNorm.includes(ex))) return true;
    }
    return false;
  };

  return {
    displayTopic: intent.displayTopic,
    searchTopic: intent.searchTopic,
    aliases: intent.aliases,
    negativeRe: intent.negativeRe,
    axes,
    isBlockedCandidate
  };
}

function scoreEditorialDurationFit(
  durationSec: number,
  effectiveStyle: AtlasSignalStyle,
  axes: SemanticAxes,
  isFreshFootball: boolean
): number {
  if (!durationSec || durationSec <= 0) return 0;
  if (axes.durationHint === 'short') {
    if (durationSec >= 90 && durationSec <= 900) return 45; // 1.5 a 15 min
    if (durationSec > 1800) return -75; // demasiado largo si pidió "cortas"
    return 0;
  }
  if (axes.durationHint === 'long') {
    if (durationSec >= 1200) return 45; // >= 20 min
    if (durationSec < 360) return -80; // < 6 min no es "largo/completo"
    return 0;
  }
  if (axes.explicitFormat === 'pelicula' || effectiveStyle === 'pelicula') {
    if (durationSec >= 3900) return 55; // >= 65 min
    if (durationSec < 2400) return -140; // < 40 min no es película
    return 0;
  }
  if (axes.explicitFormat === 'documental' || axes.explicitFormat === 'recital') {
    if (durationSec >= 1080) return 35; // >= 18 min
    if (durationSec < 240) return -65; // < 4 min
    return 0;
  }
  if (effectiveStyle === 'noticias' || isFreshFootball) {
    if (durationSec >= 150 && durationSec <= 2100) return 28; // 2.5 a 35 min
    if (durationSec < 60) return -80; // evitar Shorts de 15s en señal de TV
    if (durationSec > 10800) return -55; // evitar vivos eternos de +3h
    return 0;
  }
  if (axes.explicitFormat === 'entrevista' || axes.explicitFormat === 'clase') {
    if (durationSec >= 480 && durationSec <= 5400) return 25;
    if (durationSec < 120) return -45;
  }
  return 0;
}

/**
 * Diversidad editorial obligatoria de canales:
 * Máximo `maxPerChannel` videos del mismo canal en la grilla principal para que
 * se sienta como una señal de TV curada y no la lista de un solo creador.
 */
function enforceChannelDiversity(
  videos: AtlasDraftVideo[],
  maxPerChannel: number,
  targetCount: number
): AtlasDraftVideo[] {
  const counts = new Map<string, number>();
  const primary: AtlasDraftVideo[] = [];
  const overflow: AtlasDraftVideo[] = [];

  for (const v of videos) {
    const chKey = normSemantic(v.channelName || 'canal');
    const used = counts.get(chKey) || 0;
    if (used < maxPerChannel) {
      counts.set(chKey, used + 1);
      primary.push(v);
    } else {
      overflow.push(v);
    }
  }
  // Si la diversidad estricta dejó suficientes para cubrir targetCount, poner el resto en reserva
  if (primary.length >= targetCount) {
    return [...primary, ...overflow];
  }
  return [...primary, ...overflow];
}

async function queryAtlasSemanticRpc(
  query: string,
  limit = 36,
  minSec: number | null = null,
  maxSec: number | null = null,
  requireSpanish = false,
  onlyMusic = false
): Promise<AtlasDraftVideo[]> {
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/atlas_semantic_search_v1`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`
      },
      body: JSON.stringify({
        p_query: query,
        p_limit: limit,
        p_min_sec: minSec,
        p_max_sec: maxSec,
        p_require_spanish: requireSpanish
      })
    });
    if (!res.ok) return [];
    const rows = await res.json();
    if (!Array.isArray(rows)) return [];
    const NON_MUSIC_BLOCK_TAGS = new Set([
      'economia',
      'economia-curada',
      'deportes',
      'deportes-curado',
      'politica',
      'noticias',
      'cocina',
      'salud',
      'salud-curado',
      'tutorial-curado',
      'doc-curado',
      'documentales',
      'pensamiento-curado',
      'cine-oro',
      'gemini-rechazado-v1',
      'hablado-excluido'
    ]);
    return rows
      .filter((r: any) => {
        if (typeof r?.video_id !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(r.video_id)) return false;
        if (onlyMusic) {
          const tags: string[] = Array.isArray(r?.tags) ? r.tags : [];
          const hasMusicTag = tags.includes('musica') || tags.includes('musica-curada') || tags.includes('joya-oculta');
          if (!hasMusicTag && tags.some((t) => NON_MUSIC_BLOCK_TAGS.has(t))) return false;
          if (tags.length > 0 && !hasMusicTag) return false;
          if (isNonMusicTalkOrInterview(String(r.title || ''), String(r.creator_name || ''))) return false;
        }
        return true;
      })
      .map((r: any): AtlasDraftVideo => {
        const ts = parsePublishedTimestamp(r.published_at);
        return {
          videoId: r.video_id,
          title: String(r.title || 'Video').trim().slice(0, 115),
          channelName: String(r.creator_name || 'YouTube').trim().slice(0, 60),
          thumbnailUrl: r.thumbnail_url || `https://i.ytimg.com/vi/${r.video_id}/hqdefault.jpg`,
          durationSec: Number(r.duration_seconds) || parseDurationString(r.duration_text),
          viewsCount: Number(r.views) || 0,
          isVerified: true,
          publishedTs: ts,
          publishedLabel: formatRelativePublishedEs(ts),
          role: 'explainer'
        };
      });
  } catch {
    return [];
  }
}

const INTENT_NOISE_WORDS = new Set([
  'quiero',
  'ver',
  'poneme',
  'poner',
  'armame',
  'armar',
  'buscar',
  'dame',
  'traeme',
  'mejores',
  'mejor',
  'buenos',
  'buenas',
  'ultimas',
  'ultimos',
  'ultimo',
  'ultima',
  'actuales',
  'actualidad',
  'nuevos',
  'nuevas',
  'hoy',
  'ahora',
  'videos',
  'video',
  'canal',
  'senal',
  'señal',
  'onda',
  'ondas',
  'onde',
  'tirame',
  'tira',
  'tirar',
  'haceme',
  'hazme',
  'lanzame',
  'lanza',
  'creame',
  'crea'
]);

interface ParsedSemanticQuery {
  displayTopic: string;
  searchTopic: string;
  coreTopic: string;
  effectiveStyle: AtlasSignalStyle;
  aliases: string[];
  officialChannels?: string[];
  negativeRe?: RegExp;
}

interface NamedNewsOutlet {
  label: string;
  queryTerm: string;
  matchRe: RegExp;
  stripRe: RegExp;
}

const NAMED_NEWS_OUTLETS: NamedNewsOutlet[] = [
  { label: 'El Destape', queryTerm: 'El Destape', matchRe: /\b(el\s+)?destape\b/i, stripRe: /\b(el\s+)?destape\b/gi },
  { label: 'C5N', queryTerm: 'C5N', matchRe: /\bc5n\b/i, stripRe: /\bc5n\b/gi },
  { label: 'TN', queryTerm: 'TN', matchRe: /\b(tn|todo noticias)\b/i, stripRe: /\b(tn|todo noticias)\b/gi },
  { label: 'LN+', queryTerm: 'LN+', matchRe: /\b(ln\+|la nacion\s*\+?|lanacion)\b/i, stripRe: /\b(ln\+|la nacion\s*\+?|lanacion)\b/gi },
  { label: 'A24', queryTerm: 'A24', matchRe: /\ba24\b/i, stripRe: /\ba24\b/gi },
  { label: 'Infobae', queryTerm: 'Infobae', matchRe: /\binfobae\b/i, stripRe: /\binfobae\b/gi },
  { label: 'Clarín', queryTerm: 'Clarin', matchRe: /\bclar[ií]n\b/i, stripRe: /\bclar[ií]n\b/gi },
  { label: 'Crónica', queryTerm: 'Cronica TV', matchRe: /\bcr[oó]nica(\s+tv)?\b/i, stripRe: /\bcr[oó]nica(\s+tv)?\b/gi },
  { label: 'Telefe Noticias', queryTerm: 'Telefe Noticias', matchRe: /\btelefe(\s+noticias)?\b/i, stripRe: /\btelefe(\s+noticias)?\b/gi },
  { label: 'DW Español', queryTerm: 'DW Español', matchRe: /\bdw(\s+espa[nñ]ol)?\b/i, stripRe: /\bdw(\s+espa[nñ]ol)?\b/gi },
  { label: 'BBC Mundo', queryTerm: 'BBC Mundo', matchRe: /\bbbc(\s+mundo)?\b/i, stripRe: /\bbbc(\s+mundo)?\b/gi },
  { label: 'CNN en Español', queryTerm: 'CNN en Español', matchRe: /\bcnn(\s+en\s+espa[nñ]ol)?\b/i, stripRe: /\bcnn(\s+en\s+espa[nñ]ol)?\b/gi }
];

function extractRequestedOutlets(raw: string): { outlets: NamedNewsOutlet[]; remainingTopic: string } {
  const matched: NamedNewsOutlet[] = [];
  let rest = String(raw || '');
  for (const outlet of NAMED_NEWS_OUTLETS) {
    if (outlet.matchRe.test(rest)) {
      matched.push(outlet);
      rest = rest.replace(outlet.stripRe, ' ');
    }
  }
  const remainingTopic = rest
    .replace(/\b(y|e|o|con|en|de|del|la|el|los|las|noticias?)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { outlets: matched, remainingTopic };
}

const AR_NEWS_TOPIC_AUTO_RE =
  /\b(peronismo|kirchnerismo|interna|milei|kicillof|cristina|macri|congreso|senado|diputados|d[oó]lar|inflaci[oó]n|gobierno|elecciones|paro|c5n|destape|todo noticias|ln\+|a24|infobae|clar[ií]n|cr[oó]nica)\b/i;

const FUTBOL_TOPIC_AUTO_RE =
  /\b(f[uú]tbol|futbol|river plate|boca juniors|racing club|independiente|san lorenzo|selecci[oó]n argentina|libertadores|sudamericana|liga profesional|copa argentina|champions league|laliga|premier league|serie a|bundesliga|supercl[aá]sico|eliminatorias|copa am[eé]rica|tyc sports|espn f90|tnt sports|messi|scaloni|maradona|goles|partido)\b/i;

const TOP_SPORTS_OUTLETS_RE =
  /\b(tyc sports|espn|tnt sports|dsports|directv sports|liga profesional|copa argentina|conmebol|libertadores|afa estudio|fifa|laliga|serie a|river plate|boca juniors|el canal de boca|racing club|independiente|real madrid|fc barcelona|chiringuito|azz|flavio azzaro|deportv|fox sports|tudn|marca|diario as)\b/i;

const GAMING_FOOTBALL_NOISE_RE =
  /\b(ea\s*fc|fc\s*2[4-9]|fifa\s*2[0-9]|efootball|pes\s*20[12][0-9]|dream\s*league|dls\s*2[0-9]|football\s*manager|gameplay|modo\s*carrera|ultimate\s*team|pack\s*opening|ps5|xbox|simulaci[oó]n)\b/i;

function parseSemanticQuery(
  rawTopic: string,
  requestedStyle: AtlasSignalStyle,
  countryCode: string
): ParsedSemanticQuery {
  const cleaned = sanitizeTerm(rawTopic);
  const norm = normSemantic(cleaned);

  // 1. Inferir estilo automáticamente si el usuario dejó "general" pero expresó intención explícita o tema de actualidad/medios
  let effectiveStyle: AtlasSignalStyle = requestedStyle;
  if (requestedStyle === 'general') {
    if (
      /\b(noticias?|noticiero|ultimo momento|último momento|actualidad|lo ultimo|lo último|ultimas novedades|últimas novedades|hoy en|de hoy)\b/i.test(cleaned) ||
      AR_NEWS_TOPIC_AUTO_RE.test(cleaned)
    ) {
      effectiveStyle = 'noticias';
    } else if (/\b(documentales?|documental|biografia|biografía)\b/i.test(cleaned)) {
      effectiveStyle = 'documental';
    } else if (/\b(tutoriales?|tutorial|como hacer|cómo hacer|paso a paso|curso de)\b/i.test(cleaned)) {
      effectiveStyle = 'tutorial';
  } else if (/\b(pel[ií]culas?|largometrajes?|full movie|cine completo)\b/i.test(cleaned)) {
      effectiveStyle = 'pelicula';
    } else if (
      /\b(m[uú]sica|canciones|grandes\s+[eé]xitos|discograf[ií]a|recitales?|recital|conciertos?|concierto|en vivo|album completo|álbum completo)\b/i.test(
        cleaned
      )
    ) {
      effectiveStyle = 'musica';
    }
  }

  // 2. Separar palabras de intención del núcleo temático (solo si quedan >= 1 palabras reales)
  const strippedTokens = cleaned
    .split(/\s+/)
    .filter((w) => {
      const wn = normSemantic(w);
      if (!wn) return false;
      if (INTENT_NOISE_WORDS.has(wn)) return false;
      if (
        effectiveStyle !== requestedStyle &&
        /^(noticias?|documentales?|tutoriales?|recitales?|conciertos?)$/i.test(wn)
      ) {
        return false;
      }
      return true;
    })
    .filter((w, idx, arr) => {
      const wn = normSemantic(w);
      if (idx === 0 && STOPWORDS.has(wn) && arr.length > 1) return false;
      return true;
    });
  const coreTopic = strippedTokens.join(' ').trim() || cleaned;
  const coreNorm = normSemantic(coreTopic);

  // 3. Resolver entidad canónica + alias + desambiguación de homónimos
  const matchedEntity = SEMANTIC_ENTITIES.find((ent) => {
    if (ent.countryOnly && ent.countryOnly !== countryCode) return false;
    if (ent.styleOnly && !ent.styleOnly.includes(effectiveStyle)) return false;
    return ent.triggers.some((tr) => coreNorm === tr || norm === tr);
  });

  if (matchedEntity) {
    return {
      displayTopic: coreTopic,
      searchTopic: matchedEntity.canonicalQuery,
      coreTopic: matchedEntity.canonicalQuery,
      effectiveStyle,
      aliases: Array.from(new Set([coreNorm, normSemantic(matchedEntity.canonicalQuery), ...matchedEntity.aliases])),
      officialChannels: matchedEntity.officialChannels,
      negativeRe: matchedEntity.negativeRe
    };
  }

  // 3b. Si la frase contiene "papa leon 14 ..." (con contexto extra como "en peru", "discurso", etc.),
  // consultar con "Papa Leon XIV ..." que es como titulan los medios, aceptando ambas formas en aliases.
  if (/\b(?:papa\s+)?leon\s+14\b/i.test(coreNorm)) {
    const romanTopic = coreTopic.replace(/\ble[oó]n\s+14\b/gi, 'León XIV');
    return {
      displayTopic: coreTopic,
      searchTopic: romanTopic,
      coreTopic: romanTopic,
      effectiveStyle,
      aliases: Array.from(new Set([coreNorm, normSemantic(romanTopic), 'papa leon xiv', 'robert prevost'])),
      negativeRe: /\b(papas fritas|pure de papa|receta|cocina|patata|horno|ingredientes)\b/i
    };
  }

  return {
    displayTopic: coreTopic,
    searchTopic: coreTopic,
    coreTopic,
    effectiveStyle,
    aliases: [coreNorm]
  };
}

const ROMAN_ARABIC_EQUIV: Record<string, string> = {
  '1': 'i', i: '1',
  '2': 'ii', ii: '2',
  '3': 'iii', iii: '3',
  '4': 'iv', iv: '4',
  '5': 'v', v: '5',
  '6': 'vi', vi: '6',
  '7': 'vii', vii: '7',
  '8': 'viii', viii: '8',
  '9': 'ix', ix: '9',
  '10': 'x', x: '10',
  '11': 'xi', xi: '11',
  '12': 'xii', xii: '12',
  '13': 'xiii', xiii: '13',
  '14': 'xiv', xiv: '14',
  '15': 'xv', xv: '15',
  '16': 'xvi', xvi: '16',
  '17': 'xvii', xvii: '17',
  '18': 'xviii', xviii: '18',
  '19': 'xix', xix: '19',
  '20': 'xx', xx: '20',
  '21': 'xxi', xxi: '21',
  '22': 'xxii', xxii: '22',
  '23': 'xxiii', xxiii: '23'
};

function hasWholeWord(hayNorm: string, word: string, allowOneCharTypo = false): boolean {
  if (!word) return false;
  if (new RegExp(`(?:^|\\s)${escapeRegExp(word)}(?:\\s|$)`).test(hayNorm)) return true;
  // Equivalencia automática arábigo <-> romano (ej. "14" <-> "xiv", "13" <-> "xiii", "2" <-> "ii", "20" <-> "xx")
  const romanEquiv = ROMAN_ARABIC_EQUIV[word];
  if (romanEquiv && new RegExp(`(?:^|\\s)${escapeRegExp(romanEquiv)}(?:\\s|$)`).test(hayNorm)) {
    return true;
  }
  // Tolerancia de plural/singular natural para palabras >= 5 letras (ej. "stone" <-> "stones", "beatle" <-> "beatles")
  // sin afectar palabras cortas ambiguas de 4 letras como "papa" vs "papas".
  if (word.length >= 5) {
    if (new RegExp(`(?:^|\\s)${escapeRegExp(word)}e?s(?:\\s|$)`).test(hayNorm)) return true;
    if (word.endsWith('s') && word.length >= 6) {
      const singular = word.replace(/es$|s$/, '');
      if (singular.length >= 4 && new RegExp(`(?:^|\\s)${escapeRegExp(singular)}(?:\\s|$)`).test(hayNorm)) {
        return true;
      }
    }
    // Corrección difusa controlada (Levenshtein <= 1 en >= 5 letras, <= 2 en >= 8 letras)
    // para errores de tipeo naturales ("fransisco", "beattles", "maradonna", "millei", "rooling")
    const maxDist = word.length >= 8 ? 2 : 1;
    const hayWords = hayNorm.split(' ');
    for (const hw of hayWords) {
      if (hw.length >= 4 && levenshteinWithin(word, hw, maxDist)) {
        return true;
      }
    }
  }
  // Tolerancia de 1 letra faltante al final en temas compuestos (ej. "river plat" -> "river plate"),
  // excluyendo palabras ambiguas como "papa".
  if (allowOneCharTypo && word.length >= 4 && word !== 'papa') {
    if (new RegExp(`(?:^|\\s)${escapeRegExp(word)}[a-z](?:\\s|$)`).test(hayNorm)) return true;
  }
  return false;
}

const CLICKBAIT_NOISE_RE =
  /\b(reacciono a|mi reaccion|mi reacción|reacts to|no vas a creer|te quedaras sin palabras|compilado random|compilation random|top 100 random)\b/i;

const NON_LATIN_SCRIPT_RE = /[\u0400-\u04FF\u0600-\u06FF\u0900-\u097F\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/;
const FOREIGN_LATIN_NOISE_RE =
  /\b(ao vivo|not[ií]cias|entrevista com|saiba|voc[eê]|hoje em|jornal nacional|globo news|cnn brasil|uol|notizie|intervista|oggi|perch[eé]|chiesa|actualit[eé]s|aujourd'hui|pourquoi|nachrichten|breaking news)\b/i;
const SPANISH_POSITIVE_RE =
  /[áéíóúñ¿¡]|\b(el|la|los|las|del|con|para|por|sobre|hoy|argentina|espa[nñ]ol|historia|documental|noticias|entrevista|completo|cap[ií]tulo)\b/i;

function scoreLanguageFit(video: AtlasDraftVideo, style: AtlasSignalStyle): number {
  const hay = `${video.title} ${video.channelName}`;
  if (NON_LATIN_SCRIPT_RE.test(hay)) return -220;
  if (style === 'musica') return 0; // En música el inglés oficial de la banda es válido
  if (FOREIGN_LATIN_NOISE_RE.test(hay)) return -90;
  if (SPANISH_POSITIVE_RE.test(hay)) return 25;
  return 0;
}

const CHANNEL_FEEDBACK_KEY = 'youapp_atlas_channel_feedback_v1';
const DRAFT_CACHE_KEY = 'youapp_atlas_draft_cache_v1';

function loadChannelFeedbackMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CHANNEL_FEEDBACK_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function recordBuilderChannelFeedback(channelName: string, delta: 1 | -1): void {
  if (typeof window === 'undefined') return;
  const key = normSemantic(channelName);
  if (!key || key === 'youtube') return;
  recordUserTasteEvent({
    type: delta > 0 ? 'launch_signal' : 'swap_reject',
    channelName
  });
  try {
    const map = loadChannelFeedbackMap();
    const nextVal = Math.max(-3, Math.min(3, (map[key] || 0) + delta));
    map[key] = nextVal;
    const entries = Object.entries(map).slice(-120);
    window.localStorage.setItem(CHANNEL_FEEDBACK_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage errors
  }
}

function getChannelFeedbackScore(channelName: string): number {
  const key = normSemantic(channelName);
  if (!key) return 0;
  const map = loadChannelFeedbackMap();
  return (map[key] || 0) * 35;
}

interface CachedDraftEntry {
  savedAt: number;
  draft: AtlasDraftSignal;
}

function readCachedDraft(cacheKey: string, style: AtlasSignalStyle): AtlasDraftSignal | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_CACHE_KEY);
    if (!raw) return null;
    const store = JSON.parse(raw) as Record<string, CachedDraftEntry>;
    const entry = store?.[cacheKey];
    if (!entry || !entry.draft || !Array.isArray(entry.draft.videos) || entry.draft.videos.length === 0) {
      return null;
    }
    const ttlMs = style === 'noticias' ? 2 * 60_000 : 12 * 60 * 60_000;
    if (Date.now() - entry.savedAt > ttlMs) return null;
    // Filtrar videos que hayan sido marcados como no reproducibles desde que se guardó la caché
    const cleanVideos = entry.draft.videos.filter((v) => !isVideoMarkedUnplayable(v.videoId));
    if (cleanVideos.length < Math.min(3, entry.draft.videos.length)) return null;
    // En señales de música: NUNCA devolver un borrador cacheado cuyos temas ya se sirvieron hoy
    if (style === 'musica') {
      const todayServed = getTodayServedMusicState();
      if (cleanVideos.some((v) => isTrackServedToday(v.videoId, v.title, todayServed))) {
        return null;
      }
    }
    return { ...entry.draft, videos: cleanVideos, coverVideoId: cleanVideos[0].videoId };
  } catch {
    return null;
  }
}

function writeCachedDraft(cacheKey: string, draft: AtlasDraftSignal): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(DRAFT_CACHE_KEY);
    const store: Record<string, CachedDraftEntry> = raw ? JSON.parse(raw) : {};
    store[cacheKey] = { savedAt: Date.now(), draft };
    const pruned = Object.entries(store)
      .sort((a, b) => (b[1]?.savedAt || 0) - (a[1]?.savedAt || 0))
      .slice(0, 12);
    window.localStorage.setItem(DRAFT_CACHE_KEY, JSON.stringify(Object.fromEntries(pruned)));
  } catch {
    // ignore storage errors
  }
}

/**
 * Compuerta semántica estricta con expansión de alias, desambiguación de homónimos,
 * peso por posición en el título (Title-First) y corrección difusa controlada.
 */
function scoreTopicMatch(
  title: string,
  channelName: string,
  topic: string,
  aliases: string[] = [],
  negativeRe?: RegExp
): number {
  const titleNorm = normSemantic(title);
  const hay = normSemantic(`${title} ${channelName}`);
  const qNorm = normSemantic(topic);
  if (!hay || !qNorm) return 0;

  // Rechazo inmediato de homónimos fuera de dominio (ej. "papas fritas" para Papa, "fishing river" para River Plate)
  if (negativeRe && negativeRe.test(`${title} ${channelName}`)) {
    return 0;
  }

  const candidatePhrases = Array.from(new Set([qNorm, ...aliases.map((a) => normSemantic(a)).filter(Boolean)]));
  let bestScore = 0;

  for (const phrase of candidatePhrases) {
    let score = 0;
    const exactPhraseRe = new RegExp(`(?:^|\\s)${escapeRegExp(phrase)}(?:\\s|$)`);
    if (exactPhraseRe.test(hay)) {
      score += 120;
      // Bonus Title-First: si el tema aparece al comienzo del título (primeros 42 caracteres)
      if (exactPhraseRe.test(titleNorm.slice(0, 42))) {
        score += 45;
      }
    }

    const tokens = extractKeywords(phrase);
    if (tokens.length > 0) {
      const allowTypo = tokens.length >= 2;
      let hits = 0;
      for (const tok of tokens) {
        if (hasWholeWord(hay, tok, allowTypo)) {
          hits += 1;
          score += 40;
          if (hasWholeWord(titleNorm.slice(0, 42), tok, allowTypo)) {
            score += 15;
          }
        } else if (tok.length >= 6 && hay.includes(tok)) {
          hits += 1;
          score += 30;
        }
      }
      const minRatio = tokens.length <= 3 ? 1 : 0.75;
      if (hits / tokens.length < minRatio) {
        score = 0;
      }
    }

    if (score > bestScore) bestScore = score;
  }

  return bestScore;
}

async function queryYouAppIndexStrict(
  phrase: string,
  tokens: string[],
  limit = 35,
  requiredTag?: string,
  maxAgeDays?: number,
  preferredLang: 'es' | 'en' | 'any' = 'any'
): Promise<AtlasDraftVideo[]> {
  const cleanPhrase = sanitizeTerm(phrase);
  if (cleanPhrase.length < 2) return [];
  const runOnce = async (langFilter: 'es' | 'en' | null): Promise<AtlasDraftVideo[]> => {
    try {
      let req = supabase
        .from('youapp_index')
        .select('video_id,title,creator_name,thumbnail_url,duration_seconds,embeddable,published_at')
        .eq('provider', 'youtube');

      if (langFilter) {
        req = req.eq('language', langFilter);
      }
      if (requiredTag) {
        req = req.contains('tags', [requiredTag]);
      }
      if (maxAgeDays && maxAgeDays > 0) {
        const cutoffIso = new Date(Date.now() - maxAgeDays * 86_400_000).toISOString();
        req = req.gte('published_at', cutoffIso);
      }

      if (tokens.length >= 2) {
        for (const tok of tokens.slice(0, 3)) {
          const safe = sanitizeTerm(tok);
          if (safe.length >= 2) {
            req = req.or(`title.ilike.%${safe}%,creator_name.ilike.%${safe}%`);
          }
        }
      } else {
        req = req.or(`title.ilike.%${cleanPhrase}%,creator_name.ilike.%${cleanPhrase}%`);
      }

      const { data, error } = await req
        .order('published_at', { ascending: false, nullsFirst: false })
        .limit(limit);
      if (error || !Array.isArray(data)) return [];

      return data
        .filter((r) => r?.embeddable !== false && isCleanCandidate(r?.video_id, r?.title))
        .map((r) => {
          const vid = String(r.video_id).trim();
          const ts = parsePublishedTimestamp((r as any).published_at);
          return {
            videoId: vid,
            title: String(r.title).trim().slice(0, 115),
            channelName: String(r.creator_name || 'YouTube').trim().slice(0, 60),
            thumbnailUrl:
              String(r.thumbnail_url || '') || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
            durationSec: parseDurationString(r.duration_seconds),
            publishedTs: ts,
            publishedLabel: formatRelativePublishedEs(ts),
            role: 'explainer' as const
          };
        });
    } catch {
      return [];
    }
  };

  if (preferredLang === 'any') return runOnce(null);
  const langHits = await runOnce(preferredLang);
  if (langHits.length >= 10) return langHits;
  const globalHits = await runOnce(null);
  const seenIds = new Set(langHits.map((v) => v.videoId));
  return [...langHits, ...globalHits.filter((v) => !seenIds.has(v.videoId))].slice(0, limit);
}

/**
 * Busca hasta 2 videos rápidos y embebibles de Vimeo + Archive.org (0 anuncios)
 * relevantes al tema para dar presencia multiplataforma real dentro de los primeros 15 videos.
 */
async function queryFastMultiPlatformPicks(
  phrase: string,
  tokens: string[],
  preferredLang: 'es' | 'en' | 'any' = 'es',
  styleHint?: AtlasSignalStyle
): Promise<AtlasDraftVideo[]> {
  const cleanPhrase = sanitizeTerm(phrase);
  if (cleanPhrase.length < 2) return [];

  const styleTagMap: Partial<Record<AtlasSignalStyle, string>> = {
    pelicula: 'cine',
    documental: 'documentales',
    musica: 'musica'
  };
  const mappedStyleTag = styleHint ? styleTagMap[styleHint] : undefined;

  const fetchProvider = async (prov: 'vimeo' | 'archive'): Promise<AtlasDraftVideo | null> => {
    try {
      const runFor = async (lang: 'es' | 'en' | null) => {
        let req = supabase
          .from('youapp_index')
          .select('video_id,title,creator_name,thumbnail_url,duration_seconds,views,embed_url,url,embeddable,published_at')
          .eq('provider', prov)
          .eq('embeddable', true)
          .gte('duration_seconds', 90)
          .lte('duration_seconds', 7200);

        if (lang) req = req.eq('language', lang);

        // Si coincide con una categoría/estilo con índice GIN (`tags`), usarlo directo (< 60 ms)
        if (mappedStyleTag && tokens.length <= 2) {
          req = req.contains('tags', [mappedStyleTag]);
        } else {
          const usableTokens = tokens.map(sanitizeTerm).filter((t) => t.length >= 3).slice(0, 2);
          if (usableTokens.length > 0) {
            const orParts = usableTokens
              .map((t) => `title.ilike.%${t}%,creator_name.ilike.%${t}%`)
              .join(',');
            req = req.or(orParts);
          } else {
            req = req.or(`title.ilike.%${cleanPhrase}%,creator_name.ilike.%${cleanPhrase}%`);
          }
        }

        const { data, error } = await req
          .order('views', { ascending: false, nullsFirst: false })
          .limit(4);
        if (error || !Array.isArray(data) || data.length === 0) return null;
        return data[0];
      };

      const row =
        (preferredLang !== 'any' ? await runFor(preferredLang) : null) ||
        (await runFor(null));
      if (!row || !row.video_id || !row.title) return null;

      const vid = String(row.video_id).trim();
      const thumb =
        String(row.thumbnail_url || '').trim() ||
        (prov === 'archive' ? `https://archive.org/services/img/${encodeURIComponent(vid)}` : '');
      const watchUrl =
        String((row as any).url || '').trim() ||
        (prov === 'vimeo' ? `https://vimeo.com/${vid}` : `https://archive.org/details/${encodeURIComponent(vid)}`);
      const embedUrl =
        String((row as any).embed_url || '').trim() ||
        (prov === 'vimeo'
          ? `https://player.vimeo.com/video/${vid}`
          : `https://archive.org/embed/${encodeURIComponent(vid)}`);

      return {
        videoId: vid,
        provider: prov,
        watchUrl,
        embedUrl,
        title: String(row.title).trim().slice(0, 115),
        channelName: `${String(row.creator_name || (prov === 'vimeo' ? 'Vimeo' : 'Archive.org')).trim().slice(0, 42)} · ${prov === 'vimeo' ? 'Vimeo' : 'Archive'}`,
        thumbnailUrl: thumb,
        durationSec: parseDurationString(row.duration_seconds) || 480,
        viewsCount: Number(row.views || 0),
        isVerified: true,
        publishedLabel: '0 anuncios',
        role: 'explainer' as const
      };
    } catch {
      return null;
    }
  };

  // Timeout duro de 1.6 s para que NUNCA frene el armado de la señal
  const raceTimeout = new Promise<AtlasDraftVideo[]>((resolve) =>
    setTimeout(() => resolve([]), 1600)
  );
  const work = Promise.all([fetchProvider('vimeo'), fetchProvider('archive')]).then(([v, a]) =>
    [v, a].filter((x): x is AtlasDraftVideo => Boolean(x))
  );
  return Promise.race([work, raceTimeout]);
}

function logAtlasSearchGap(query: string, style: AtlasSignalStyle, localHits: number, countryCode: string): void {
  if (typeof window === 'undefined') return;
  if (!query || query.length < 2) return;
  void fetch(`${supabaseUrl}/rest/v1/rpc/log_atlas_search_gap_v1`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${supabaseAnonKey}`
    },
    body: JSON.stringify({
      p_query: query.slice(0, 80),
      p_style: style,
      p_local_hits: localHits,
      p_country: countryCode || 'AR'
    })
  }).catch(() => {});
}

const DOCUMENTARY_POSITIVE_RE =
  /\b(documental|documentary|biografia|biografía|historia completa|especial|pelicula|película|archivo|dw documental|national geographic|natgeo|history|bbc|rtve|canal encuentro|encuentro|vida y obra|retrato)\b/i;

const NEWS_NOTE_NOISE_RE =
  /\b(nota|entrevista|noticiero|ultimo momento|último momento|urgente|movil|móvil|en vivo|live|debate|panel|opinion|opinión|reaccion|reacción|resumen del dia|resumen del día|telenoche|telefe noticias|tn en vivo|c5n|a24|ln\+|canal 26|cronica tv|crónica tv|america tv|américa tv|diario|editorial|columnista|hablo|habló|dijo|respondio|respondió|cruzo|cruzó|polemica|polémica)\b/i;

const MUSIC_POSITIVE_RE =
  /\b(official music video|official video|official audio|remastered|vevo|musica|música|concierto|recital|unplugged|acoustic|acustico|acústico|live session|live at|live from|album|álbum|full album|greatest hits|song|cancion|canción|symphony|sinfonia|sinfonía)\b/i;

const MUSIC_AMATEUR_NOISE_RE =
  /\b(cover|karaoke|reaction|reaccion|reacción|guitar lesson|drum cover|piano cover|bass cover|vocal coach|reacts to|lyrics only|instrumental version)\b/i;

const MUSIC_TV_STUDIO_TALK_RE =
  /\b(entrevista|entrevistado|reportaje|charla|mano\s+a\s+mano|podcast|confes[oó]|cont[oó]\s+(?:por\s+qu[eé]|c[oó]mo|todo|sobre)|revel[oó]|declar[oó]|se\s+quebr[oó]|rompi[oó]\s+el\s+silencio|fuerte\s+descargo|cruce\s+con|todo noticias|^tn$|tn\b|c5n|el destape|eldestape|destape|infobae|clarin|clarín|ln\+|la nacion|la nación|a24|telefe|telenoche|eltrece|el trece|cronica|crónica|america tv|américa tv|canal 26|radio mitre|radio 10|radio rivadavia|urbana play|vorterix|metro\s*95|rock\s*&\s*pop|pergolin[ií]|fantino|feinmann|majul|mirtha|susana|juana\s+viale|podemos\s+hablar|animales\s+sueltos|intratables|olga|luzu|blender|gelatina|lam\b|intrusos|bendita|a la tarde|socios del espect[aá]culo|duro de domar|nadie dice nada|perros de la calle|habl[oó]\s+(?:de|sobre|con)|opin[oó]\s+(?:de|sobre)|pol[eé]mica|esc[aá]ndalo|salud de|internado|cumplea[nñ]os de|estudios? de televisi[oó]n|panel|noticiero|programa completo)\b/i;

const TUTORIAL_POSITIVE_RE =
  /\b(tutorial|curso|paso a paso|como hacer|cómo hacer|guia|guía|aprender|explicado|clase|clases|tips|trucos|desde cero|principiantes|receta|manual|taller|leccion|lección)\b/i;

const AR_NEWS_SIGNAL_RE =
  /\b(argentina|buenos aires|caba|rosario|cordoba|córdoba|mendoza|tn|todo noticias|c5n|el destape|eldestape|destape|a24|ln\+|la nacion|la nación|telefe|telenoche|eltrece|el trece|cronica|crónica|america tv|américa tv|canal 26|tv publica|tv pública|infobae|clarin|clarín|radio mitre|radio 10|radio rivadavia|urbana play|perfil|ambito|ámbito|tyc sports|espn argentina|milei|afa|congreso argentino)\b/i;

const TOP_AR_OUTLETS_RE =
  /\b(todo noticias|^tn$|tn\b|c5n|el destape|eldestape|destape|infobae|clarin|clarín|ln\+|la nacion|la nación|a24|telefe noticias|telefe|telenoche|eltrece|el trece|cronica tv|crónica tv|cronica|crónica|america tv|américa tv|canal 26|canal 9|telenueve|radio mitre|radio 10|radio rivadavia|cnn radio|urbana play|tv publica|tv pública|perfil|minutouno|ambito|ámbito)\b/i;

const TOP_INTL_OUTLETS_RE =
  /\b(dw español|dw noticias|dw news|dw documentary|bbc news mundo|bbc mundo|bbc news|bbc|cnn en español|cnn|reuters|associated press|ap archive|pbs newshour|frontline pbs|bloomberg|cnbc|nbc news|abc news|cbs news|sky news|the economist|wall street journal|new york times|france 24|france 24 español|rtve noticias|rtve|euronews|euronews español|el pais|el país|telemundo noticias|telemundo|univision|ntn24|vatican news)\b/i;

const NEWS_FAKE_AI_CLICKBAIT_RE =
  /\b(bombazo\s+total|no\s+vas\s+a\s+creer|se\s+termin[oó]\s+todo|renuncia\s+inminente|terrible\s+noticia\s+hoy|lo\s+que\s+nadie\s+te\s+cuenta|mir[aá]\s+lo\s+que\s+pas[oó]|todo\s+explot[oó]|noticias?\s+ia\b|voz\s+ia\b|ai\s+news|breaking\s+news\s+ai|reacci[oó]n\s+a\s+noticias|resumen\s+ia\b|impactante\s+revelaci[oó]n|tiembla\s+todo|cay[oó]\s+el\s+gobierno\s+hoy)\b/i;

/**
 * Compuerta de calidad y frescura para Modo Noticias:
 * - Protege siempre a medios verificados (AR e Internacionales).
 * - Bloquea canales truchos / clickbait / IA de noticias.
 * - Bloquea notas viejas (> 120 días) para que nunca se mezclen con actualidad.
 */
export function isBlockedNewsCandidate(
  title: string,
  channelName: string,
  publishedTs?: number,
  nowMs = Date.now(),
  maxAgeDays = 120
): boolean {
  const isTrustedOutlet = TOP_AR_OUTLETS_RE.test(channelName) || TOP_INTL_OUTLETS_RE.test(channelName);
  if (publishedTs && publishedTs > 0) {
    const ageDays = (nowMs - publishedTs) / 86_400_000;
    if (ageDays > maxAgeDays) return true;
  }
  if (isTrustedOutlet) return false;
  const hay = `${title} ${channelName}`;
  if (NEWS_FAKE_AI_CLICKBAIT_RE.test(hay)) return true;
  return false;
}

const INTL_NEWS_SIGNAL_RE =
  /\b(internacional|mundo|world|global|dw español|dw noticias|bbc mundo|bbc news|cnn en español|cnn|france 24|rtve|euronews|el pais|el país|telemundo|univision|ntn24|vatican news|europa|estados unidos|eeuu|china|rusia|ucrania|medio oriente|latinoamerica|latinoamérica|espana|españa|mexico|méxico)\b/i;

const TRUSTED_ES_AUTHORITY_CHANNELS_RE =
  /\b(dw documental|dw documentary|canal encuentro|rtve|bbc news mundo|bbc mundo|bbc documentary|frontline pbs|nova pbs|timeline|real stories|fall of civilizations|the great war|veritasium|lemmino|coldfusion|kurzgesagt|vox|bloomberg originals|the economist|smithsonian channel|free documentary|archivo prisma|tv p[uú]blica|azopardo|pero eso es otra historia|un mundo inmenso|academia play|memorias de pez|quantumfracture|date un vlog|el robot de plat[oó]n|felipe pigna|paulina cocina|marcos di cesare|locos x el asado|cocineros argentinos|guitarraviva|jaime altozano|francisco ochoa|mouredev|holamundo|dot csv|xuan lan|fausto murillo|la huertina de toni|cosas del jard[ií]n|tyc sports|espn|tnt sports|afa|conmebol|actc|turismo carretera|vatican news|ewtn|padre luis toro|daniel habif|national geographic|history latinoam[eé]rica|history)\b/i;

function scorePopularityAndAuthority(video: AtlasDraftVideo, topic: string): number {
  let bonus = 0;
  const views = video.viewsCount || 0;
  if (views >= 1000) {
    // Escala logarítmica: 10K -> +40, 100K -> +55, 1M -> +70, 10M -> +85, 100M -> +100
    bonus += Math.min(115, Math.round((Math.log10(views) - 2) * 16));
  }
  const chNorm = normSemantic(video.channelName);
  const qNorm = normSemantic(topic);
  if (video.isVerified) bonus += 28;
  if (TRUSTED_ES_AUTHORITY_CHANNELS_RE.test(video.channelName)) bonus += 65;
  if (/\b(vevo|official|oficial)\b| - topic$/i.test(video.channelName)) bonus += 35;
  if (qNorm && chNorm && (chNorm === qNorm || chNorm === `${qNorm}vevo` || chNorm === `${qNorm} official` || chNorm === `${qNorm} topic`)) {
    bonus += 75;
  }
  return bonus;
}

function scoreStyleFit(video: AtlasDraftVideo, style: AtlasSignalStyle, topic: string): number {
  const hay = `${video.title} ${video.channelName}`;
  const clickbaitPenalty = CLICKBAIT_NOISE_RE.test(hay) ? -75 : 0;
  const langBonus = scoreLanguageFit(video, style);
  const feedbackBonus = getChannelFeedbackScore(video.channelName);
  const tasteBonus = scoreCandidateForUserTaste({
    videoId: video.videoId,
    channelName: video.channelName,
    title: video.title,
    durationSec: video.durationSec
  });
  const popBonus = scorePopularityAndAuthority(video, topic) + clickbaitPenalty + langBonus + feedbackBonus + tasteBonus;
  if (style === 'noticias') {
    let bonus = popBonus;
    if (TOP_AR_OUTLETS_RE.test(video.channelName)) bonus += 140;
    else if (TOP_INTL_OUTLETS_RE.test(video.channelName)) bonus += 120;
    else bonus -= 20;
    if (NEWS_NOTE_NOISE_RE.test(hay)) bonus += 75;
    const ageMs = video.publishedTs ? Date.now() - video.publishedTs : Infinity;
    if (ageMs <= 1 * 86_400_000) bonus += 260;
    else if (ageMs <= 2 * 86_400_000) bonus += 210;
    else if (ageMs <= 4 * 86_400_000) bonus += 150;
    else if (ageMs <= 7 * 86_400_000) bonus += 95;
    else if (ageMs <= 14 * 86_400_000) bonus += 20;
    else if (ageMs > 21 * 86_400_000 && Number.isFinite(ageMs)) bonus -= 180;
    return bonus;
  }
  if (style === 'documental') {
    let bonus = popBonus;
    if (DOCUMENTARY_POSITIVE_RE.test(hay)) bonus += 95;
    if (video.durationSec >= 1200) bonus += 55; // >= 20 min: formato documental real
    else if (video.durationSec >= 720) bonus += 30; // >= 12 min
    else if (video.durationSec < 360) bonus -= 45; // < 6 min: suele ser nota o clip corto
    if (NEWS_NOTE_NOISE_RE.test(hay)) bonus -= 110; // Penalizar notas periodísticas / noticieros
    return bonus;
  }
  if (style === 'tutorial') {
    let bonus = popBonus;
    if (TUTORIAL_POSITIVE_RE.test(hay)) bonus += 90;
    if (video.durationSec >= 240 && video.durationSec <= 1800) bonus += 25;
    if (NEWS_NOTE_NOISE_RE.test(hay)) bonus -= 80;
    return bonus;
  }
  if (style === 'musica') {
    let bonus = popBonus;
    if (MUSIC_POSITIVE_RE.test(hay)) bonus += 95;
    if (/\b(vevo|official|oficial)\b| - topic$/i.test(video.channelName)) bonus += 85;
    if (MUSIC_TV_STUDIO_TALK_RE.test(hay)) bonus -= 260;
    if (NEWS_NOTE_NOISE_RE.test(hay)) bonus -= 140;
    if (MUSIC_AMATEUR_NOISE_RE.test(hay)) bonus -= 120;
    return bonus;
  }
  if (style === 'pelicula') {
    let bonus = popBonus;
    const MOVIE_POS_RE =
      /\b(pel[ií]cula completa|full movie|largometraje|cine cl[aá]sico|espa[nñ]ol latino|subtitulada|film completo|cine gratis|movie)\b/i;
    const MOVIE_NOISE_RE = /\b(tr[aá]iler|trailer|teaser|resumen en \d+|curiosidades|escena eliminada|reacci[oó]n)\b/i;
    if (MOVIE_POS_RE.test(hay)) bonus += 95;
    if (video.durationSec >= 2400) bonus += 85;
    else if (video.durationSec >= 1200) bonus += 35;
    else if (video.durationSec > 0 && video.durationSec < 420) bonus -= 90;
    if (MOVIE_NOISE_RE.test(hay)) bonus -= 110;
    return bonus;
  }
  return popBonus;
}

const KNOWN_MULTI_ARTISTS_FOR_VOICE: string[] = [
  'Luis Alberto Spinetta',
  'Los Fabulosos Cadillacs',
  'Los Auténticos Decadentes',
  'Patricio Rey y sus Redonditos de Ricota',
  'Joan Manuel Serrat',
  'Atahualpa Yupanqui',
  'Soledad Pastorutti',
  'La Mona Jiménez',
  'Mercedes Sosa',
  'Charly García',
  'Gustavo Cerati',
  'Andrés Calamaro',
  'Joaquín Sabina',
  'Astor Piazzolla',
  'Osvaldo Pugliese',
  'Aníbal Troilo',
  'Horacio Guarany',
  'Silvio Rodríguez',
  'Caetano Veloso',
  'Chico Buarque',
  'Jorge Drexler',
  'Carlos Gardel',
  'Indio Solari',
  'Los Redondos',
  'Los Palmeras',
  'Damas Gratis',
  'Soda Stereo',
  'León Gieco',
  'Fito Páez',
  'Abel Pintos',
  'Serú Girán',
  'Sui Generis',
  'Pescado Rabioso',
  'Elis Regina',
  'The Rolling Stones',
  'Los Rolling Stones',
  'Rolling Stones',
  'Rolling Stone',
  'The Beatles',
  'Los Beatles',
  'Pink Floyd',
  'Led Zeppelin',
  'Deep Purple',
  'Dire Straits',
  'Red Hot Chili Peppers',
  'Guns N Roses',
  'Foo Fighters',
  'Depeche Mode',
  'David Bowie',
  'Bob Dylan',
  'Bob Marley',
  'Frank Sinatra',
  'Elvis Presley',
  'Miles Davis',
  'Nina Simone',
  'Stevie Wonder',
  'Michael Jackson',
  'Whitney Houston',
  'Amy Winehouse',
  'Elton John',
  'Billy Joel',
  'Fleetwood Mac',
  'The Police',
  'The Cure',
  'Bon Jovi',
  'Aerosmith',
  'Radiohead',
  'Luis Miguel',
  'Ricardo Arjona',
  'Los Enanitos Verdes',
  'Enanitos Verdes',
  'Los Abuelos de la Nada',
  'Los Nocheros',
  'Chaqueño Palavecino',
  'Luciano Pereyra',
  'Los Chalchaleros',
  'No Te Va Gustar',
  'Cuarteto de Nos',
  'La Vela Puerca',
  'Natalia Lafourcade',
  'Mon Laferte',
  'Alejandro Sanz',
  'Julio Iglesias',
  'Roberto Carlos',
  'Andrea Bocelli',
  'Babasónicos',
  'Divididos',
  'La Renga',
  'Los Piojos',
  'Las Pelotas',
  'Rata Blanca',
  'Fabiana Cantilo',
  'Pedro Aznar',
  'David Lebón',
  'Miguel Mateos',
  'La Konga',
  'Ke Personajes',
  'Chayanne',
  'Vicentico',
  'Sandro',
  'Arjona',
  'Oasis',
  'Adele',
  'Shakira',
  'Juanes',
  'Maná',
  'Spinetta',
  'Piazzolla',
  'Pugliese',
  'Calamaro',
  'Cerati',
  'Charly',
  'Sabina',
  'Serrat',
  'Drexler',
  'Gardel',
  'Troilo',
  'Gieco',
  'Soda',
  'Fito',
  'Sumo',
  'Virus',
  'Almendra',
  'Rodrigo',
  'Gilda',
  'Beatles',
  'Queen',
  'Madonna',
  'Coldplay',
  'Nirvana',
  'Metallica',
  'Eagles',
  'Sting',
  'AC/DC',
  'U2',
  'bossa nova',
  'rock nacional',
  'folklore',
  'folclore',
  'cuarteto',
  'chamamé',
  'bolero',
  'cumbia',
  'reggae',
  'tango',
  'salsa',
  'blues',
  'jazz',
  'rock',
  'soul',
  'funk',
  'pop'
];

const NON_MUSIC_MULTI_TAGS = new Set([
  'cine',
  'cine-oro',
  'cine-diamante',
  'pelicula',
  'pelicula-espanol',
  'pelicula-verificada',
  'documental',
  'charla-musica',
  'formato:pelicula',
  'formato:documental',
  'formato:noticia',
  'formato:charla',
  'formato:entrevista',
  'yt-unplayable',
  'gemini-rechazado-v1',
  'hablado-excluido'
]);

function splitUnpunctuatedArtistsChunk(chunk: string): string[] {
  const words = chunk.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return [chunk.trim()];

  const normChunk = chunk
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // Buscar coincidencia de artista/género conocido al inicio del fragmento sin coma
  // (ej: "Charly García Spinetta" -> ["Charly García", "Spinetta"], "Soda Stereo Fito Páez" -> ["Soda Stereo", "Fito Páez"])
  for (const known of KNOWN_MULTI_ARTISTS_FOR_VOICE) {
    const normKnown = known
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (normChunk === normKnown) return [chunk.trim()];
    if (normChunk.startsWith(`${normKnown} `)) {
      const knownWordCount = known.trim().split(/\s+/).length;
      const head = words.slice(0, knownWordCount).join(' ');
      const tail = words.slice(knownWordCount).join(' ').trim();
      if (tail.length >= 2) {
        return [head, ...splitUnpunctuatedArtistsChunk(tail)];
      }
    }
  }
  return [chunk.trim()];
}

/**
 * Extrae 2 a 5 artistas/géneros pedidos juntos por voz o texto,
 * incluso cuando SpeechRecognition omite comas (ej. "poneme Charly García Spinetta y León Gieco").
 */
export function extractRequestedMultiArtists(rawInput: string): string[] {
  const cleaned = String(rawInput || '')
    .replace(
      /^(?:hola\s+atlas\s+|che\s+atlas\s+|atlas\s+)?(?:por\s+favor\s+)?(?:haceme|hazme|armame|arm[aá]|creame|cre[aá]|tirame|poneme|ponme|pon[eé]|quiero|dame|buscame|busc[aá]|traeme|pasame|mandame|pon)\s+/i,
      ''
    )
    .replace(
      /^(?:(?:una?|unos?|unas?|\d+|dos|tres|cuatro|cinco|seis|diez)\s+)?(?:onda|se[ñn]al|lista|playlist|mezcla|mix|m[uú]sica|temas?|canciones?|videos?)\s+(?:de|con|sobre)\s+/i,
      ''
    )
    .replace(/^(?:de|con)\s+/i, '')
    .replace(/[.!?]+$/g, '')
    .trim();
  const hasExplicitSep = /(?:,|\s+\by\b\s+|\s+\be\b\s+|\s+\bcon\b\s+|\s+\bm[aá]s\b\s+|\s+\btambi[eé]n\b\s+|\s*[&+/]\s*)/i.test(
    cleaned
  );
  // No activar en noticias, cine, deportes o recetas
  if (
    !cleaned ||
    /\b(noticias|diario|resumen|clima|d[oó]lar|econom[ií]a|pel[ií]cula|documental|receta|tutorial|partido|f[uú]tbol)\b/i.test(
      cleaned
    )
  ) {
    return [];
  }
  // Si no tiene coma ni "y" (ej: "Fito Páez Charly García Rolling Stone"),
  // intentar separar artistas conocidos pegados; solo activar si resultan >= 2 artistas reconocidos.
  if (!hasExplicitSep) {
    const noSepParts = splitUnpunctuatedArtistsChunk(cleaned);
    if (noSepParts.length < 2) return [];
  }
  // Proteger dúos/bandas con "y" o "&" en su nombre
  const protectedPairs: Array<[RegExp, string]> = [
    [/\bGuns\s+N['’]?\s*Roses\b/gi, '__GUNSNROSES__'],
    [/\bSimon\s*(?:&|y|and)\s*Garfunkel\b/gi, '__SIMONGARFUNKEL__'],
    [/\bEarth[\s,]+Wind\s*(?:&|y|and)\s*Fire\b/gi, '__EWF__'],
    [/\bWisin\s+y\s+Yandel\b/gi, '__WISINYANDEL__'],
    [/\bChino\s+y\s+Nacho\b/gi, '__CHINONACHO__'],
    [/\bMau\s+y\s+Ricky\b/gi, '__MAURICKY__'],
    [/\bCali\s+y\s+El\s+Dandee\b/gi, '__CALIDANDEE__'],
    [/\bRock\s*(?:&|and|y)\s*Roll\b/gi, '__ROCKROLL__'],
    [/\bR\s*&\s*B\b/gi, '__RNB__']
  ];
  let safe = cleaned;
  for (const [re, tok] of protectedPairs) safe = safe.replace(re, tok);

  const restore = (s: string) =>
    s
      .replace(/__GUNSNROSES__/g, "Guns N' Roses")
      .replace(/__SIMONGARFUNKEL__/g, 'Simon & Garfunkel')
      .replace(/__EWF__/g, 'Earth Wind & Fire')
      .replace(/__WISINYANDEL__/g, 'Wisin y Yandel')
      .replace(/__CHINONACHO__/g, 'Chino y Nacho')
      .replace(/__MAURICKY__/g, 'Mau y Ricky')
      .replace(/__CALIDANDEE__/g, 'Cali y El Dandee')
      .replace(/__ROCKROLL__/g, 'Rock and Roll')
      .replace(/__RNB__/g, 'R&B');

  const rawParts = safe
    .split(/(?:\s*,\s*(?:y\s+|e\s+|con\s+|tambi[eé]n\s+)?|\s+\by\b\s+(?:tambi[eé]n\s+)?|\s+\be\b\s+|\s+\bcon\b\s+|\s+\bm[aá]s\b\s+|\s+\btambi[eé]n\b\s+|\s*[&+/]\s*)/i)
    .map((p) => restore(p).trim())
    .filter(Boolean);

  // Si SpeechRecognition omitió comas antes de la "y", separar artistas conocidos pegados
  const expandedParts = rawParts.flatMap((part) => splitUnpunctuatedArtistsChunk(part));

  const parts = expandedParts
    .map((p) =>
      p
        .replace(/^(?:de|con|a|los|las|el|la)\s+(?=[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{3,})/i, '')
        .replace(/^(?:algo\s+de|temas\s+de|canciones\s+de|m[uú]sica\s+de)\s+/i, '')
        .trim()
    )
    .filter((p) => {
      if (p.length < 2 || p.length > 42) return false;
      const wc = p.split(/\s+/).filter(Boolean).length;
      if (wc < 1 || wc > 4) return false;
      if (/^(?:en\s+vivo|oficial|musica|m[uú]sica|canciones|temas|artistas|bandas|tambien|tambi[eé]n|mas|m[aá]s|por\s+favor|gracias)$/i.test(p)) {
        return false;
      }
      return true;
    });

  const unique: string[] = [];
  const seenArt = new Set<string>();
  for (const p of parts) {
    const k = normSemantic(p);
    if (!k || seenArt.has(k)) continue;
    seenArt.add(k);
    unique.push(p);
  }
  return unique.length >= 2 && unique.length <= 5 ? unique : [];
}

export async function buildAtlasDraftSignal(opts: {
  topic: string;
  style: AtlasSignalStyle;
  count?: number;
  bypassCache?: boolean;
  onProgress?: (stepIndex: number, label: string) => void;
}): Promise<AtlasDraftSignal | null> {
  const rawClean = sanitizeTerm(opts.topic)
    .replace(
      /^(?:los\s+)?(?:grandes\s+[eé]xitos|mejores\s+(?:temas|canciones|[eé]xitos|videos)|lo\s+mejor|cl[aá]sicos|[eé]xitos|hits|top\s*\d+)\s+(?:de\s+|del\s+)?/i,
      ''
    )
    .trim();
  if (rawClean.length < 2) return null;

  const activeCountry = getActiveCountryProfile();
  const parsed = parseSemanticQuery(rawClean, opts.style, activeCountry.code);
  const cleanTopic = parsed.searchTopic;
  const effectiveStyle = parsed.effectiveStyle;

  const targetCount = opts.count ?? 10;
  const isEnglishMarket = activeCountry.regionGroup === 'us';
  const draftCacheKey = `v11|${activeCountry.code}|${effectiveStyle}|${targetCount}|${normSemantic(cleanTopic)}`;
  if (!opts.bypassCache) {
    const cached = readCachedDraft(draftCacheKey, effectiveStyle);
    if (cached) {
      return cached;
    }
  }
  const keywords = extractKeywords(cleanTopic);

  // 0.2 Traductor de Intención Cultural a Artistas Reales (ej. "blues solista negra", "trompeta jazz triste")
  // Evita búsquedas literales que devuelven 0 resultados porque ningún título dice "solista negra".
  const culturalPreset = (() => {
    const q = normSemantic(rawClean);
    const asksMaleVoice = /\b(hombre|hombres|masculin[ao]s?|negro|negros|cantor|crooner|varon|varones)\b/i.test(q);
    const asksFemaleVoice =
      !asksMaleVoice &&
      /\b(solista|mujer|mujeres|femenin[ao]s?|cantante|negra|negras|diva|divas|voz femenina)\b/i.test(q);
    if (/\bjazz\b/i.test(q) && asksMaleVoice) {
      return {
        label: 'Jazz · Grandes Voces Masculinas',
        artists: [
          'Nat King Cole',
          'Louis Armstrong',
          'Johnny Hartman',
          'Lou Rawls',
          'Gregory Porter',
          'Ray Charles',
          'Al Jarreau',
          'Gil Scott-Heron',
          'Billy Eckstine',
          'Joe Williams'
        ]
      };
    }
    if (/\bblues\b/i.test(q) && asksMaleVoice) {
      return {
        label: 'Blues · Voces y Maestros Masculinos',
        artists: [
          'B.B. King',
          'Muddy Waters',
          'Howlin Wolf',
          'John Lee Hooker',
          'Albert King',
          'Freddie King',
          'Buddy Guy',
          'Lightnin Hopkins',
          'Taj Mahal',
          'Otis Rush'
        ]
      };
    }
    if (/\bsoul\b/i.test(q) && asksMaleVoice) {
      return {
        label: 'Soul · Grandes Voces Masculinas',
        artists: [
          'Marvin Gaye',
          'Otis Redding',
          'Sam Cooke',
          'Al Green',
          'Stevie Wonder',
          'Bill Withers',
          'Donny Hathaway',
          'Curtis Mayfield',
          'Isaac Hayes',
          'James Brown'
        ]
      };
    }
    if (/\bblues\b/i.test(q) && asksFemaleVoice) {
      return {
        label: 'Blues · Voces Femeninas Negras',
        artists: [
          'Etta James',
          'Bessie Smith',
          'Big Mama Thornton',
          'Koko Taylor',
          'Nina Simone',
          'Sister Rosetta Tharpe',
          'Billie Holiday',
          'Ruth Brown',
          'Ma Rainey',
          'Irma Thomas',
          'Bettye LaVette',
          'Aretha Franklin'
        ]
      };
    }
    if (/\bsoul\b/i.test(q) && asksFemaleVoice) {
      return {
        label: 'Soul · Grandes Voces Femeninas',
        artists: [
          'Aretha Franklin',
          'Etta James',
          'Sharon Jones',
          'Mavis Staples',
          'Irma Thomas',
          'Roberta Flack',
          'Minnie Riperton',
          'Patti LaBelle',
          'Gladys Knight',
          'Nina Simone'
        ]
      };
    }
    if (/\bjazz\b/i.test(q) && asksFemaleVoice) {
      return {
        label: 'Jazz · Grandes Voces Femeninas',
        artists: [
          'Billie Holiday',
          'Ella Fitzgerald',
          'Sarah Vaughan',
          'Nina Simone',
          'Dinah Washington',
          'Carmen McRae',
          'Abbey Lincoln',
          'Betty Carter'
        ]
      };
    }
    if (/\bblues\b/i.test(q) && /\b(guitarra|guitarrista|electrico|clasico)\b/i.test(q)) {
      return {
        label: 'Blues · Maestros de la Guitarra',
        artists: [
          'B.B. King',
          'Albert King',
          'Freddie King',
          'Stevie Ray Vaughan',
          'Muddy Waters',
          'John Lee Hooker',
          'Buddy Guy',
          'T-Bone Walker'
        ]
      };
    }
    if (/\bjazz\b/i.test(q) && /\b(trompeta|trompetista|triste|nocturn)\b/i.test(q)) {
      return {
        label: 'Jazz · Trompeta Nocturna',
        artists: ['Chet Baker', 'Miles Davis', 'Lee Morgan', 'Clifford Brown', 'Freddie Hubbard', 'Roy Hargrove']
      };
    }
    if (/\bjazz\b/i.test(q) && /\b(piano|pianista)\b/i.test(q)) {
      return {
        label: 'Jazz · Maestros del Piano',
        artists: ['Bill Evans', 'Ahmad Jamal', 'Thelonious Monk', 'Oscar Peterson', 'Keith Jarrett', 'McCoy Tyner']
      };
    }
    if (/\b(francesa|francia|chanson)\b/i.test(q) && asksFemaleVoice) {
      return {
        label: 'Chanson · Voces Femeninas de Francia',
        artists: ['Françoise Hardy', 'Édith Piaf', 'Jane Birkin', 'France Gall', 'Brigitte Bardot', 'Carla Bruni']
      };
    }
    if (/\b(folklore|folclore)\b/i.test(q) && asksFemaleVoice) {
      return {
        label: 'Folklore · Grandes Voces Femeninas',
        artists: ['Mercedes Sosa', 'Teresa Parodi', 'Liliana Herrero', 'Chabuca Granda', 'Violeta Parra', 'Soledad Pastorutti']
      };
    }
    return null;
  })();

  if (culturalPreset && supabaseUrl && supabaseAnonKey) {
    opts.onProgress?.(1, `Buscando ${culturalPreset.label} en tu bóveda ATLAS…`);
    try {
      const base = String(supabaseUrl).trim().replace(/\/+$/, '');
      const orClause = culturalPreset.artists
        .map((a) => {
          const cleanA = encodeURIComponent(a.replace(/[,()*]/g, '').trim());
          return `title.ilike.*${cleanA}*,creator_name.ilike.*${cleanA}*`;
        })
        .join(',');
      const res = await fetch(
        `${base}/rest/v1/youapp_index?select=video_id,title,creator_name,thumbnail_url,duration_seconds,views,likes,tags&provider=eq.youtube&embeddable=eq.true&tags=cs.%7Bjoya-oculta%7D&or=(${orClause})&limit=120`,
        {
          headers: {
            apikey: supabaseAnonKey,
            Authorization: `Bearer ${supabaseAnonKey}`
          }
        }
      );
      let rows: any[] = res.ok ? await res.json() : [];
      rows = rows.filter(
        (r) =>
          r?.video_id &&
          isCleanCandidate(r.video_id, r.title) &&
          (!r.duration_seconds || (r.duration_seconds >= 90 && r.duration_seconds <= 3600))
      );

      // Diversificar por artista (máximo 2 temas por artista para no repetir 10 veces a Nina Simone)
      const byArtistCount = new Map<string, number>();
      const diverseRows: any[] = [];
      for (const r of rows) {
        const hay = `${r.title || ''} ${r.creator_name || ''}`.toLowerCase();
        const matchedArtist = culturalPreset.artists.find((a) => hay.includes(a.toLowerCase())) || 'other';
        const cnt = byArtistCount.get(matchedArtist) || 0;
        if (cnt >= 2) continue;
        byArtistCount.set(matchedArtist, cnt + 1);
        diverseRows.push(r);
      }
      rows = diverseRows;

      // Si en youapp_index hay pocos, complementar con YouTube para los primeros artistas reales
      if (rows.length < targetCount) {
        const extra = await Promise.all(
          culturalPreset.artists.slice(0, 4).map((artist) =>
            searchYouTubeVideos(`${artist} live blues soul`, 4).catch(() => [])
          )
        );
        const seen = new Set(rows.map((r) => r.video_id));
        for (const group of extra) {
          for (const v of group) {
            if (!v?.videoId || seen.has(v.videoId) || !isCleanCandidate(v.videoId, v.title)) continue;
            seen.add(v.videoId);
            rows.push({
              video_id: v.videoId,
              title: v.title,
              creator_name: v.channelTitle,
              thumbnail_url: v.thumbnail,
              duration_seconds: parseDurationString(v.durationText),
              views: parseViewsCount(v.viewsText)
            });
          }
        }
      }

      if (rows.length >= 4) {
        const mapped: AtlasDraftVideo[] = rows.map((r) => ({
          videoId: r.video_id,
          title: String(r.title || 'Tema').trim().slice(0, 115),
          channelName: String(r.creator_name || culturalPreset.label).trim().slice(0, 60),
          thumbnailUrl: r.thumbnail_url || `https://i.ytimg.com/vi/${r.video_id}/hqdefault.jpg`,
          durationSec: Number(r.duration_seconds || 240),
          viewsCount: Number(r.views || 0),
          likesCount: Number(r.likes || 0),
          tags: Array.isArray(r.tags) ? r.tags : [],
          isVerified: true,
          role: 'explainer'
        }));
        const sequenced = await curateAndSequenceEditorialSignal(mapped, {
          topic: culturalPreset.label,
          style: 'musica',
          targetCount,
          maxPerChannel: 2
        });
        const finalVideos = sequenced.slice(0, targetCount);
        const reservePool = sequenced.slice(targetCount, targetCount + 12);
        const draftCultural: AtlasDraftSignal = {
          id: `atlas-cult-${Date.now().toString(36)}`,
          title: culturalPreset.label,
          subtitle: `Curaduría cultural ATLAS (${finalVideos.length} joyas verificadas)`,
          topic: cleanTopic,
          style: 'musica',
          coverVideoId: finalVideos[0]?.videoId || '',
          videos: finalVideos,
          reservePool
        };
        writeCachedDraft(draftCacheKey, draftCultural);
        opts.onProgress?.(3, `¡${culturalPreset.label} lista al aire!`);
        return draftCultural;
      }
    } catch {
      // continuar con pipeline estándar
    }
  }

  // 0. Detección multi-canal (ej. "destape c5n", "tn y c5n", "destape c5n peronismo"):
  // buscar cada medio por separado ordenado por fecha de subida e intercalarlos en la grilla.
  const multiOutletReq = extractRequestedOutlets(rawClean);
  if (multiOutletReq.outlets.length >= 2) {
    opts.onProgress?.(
      1,
      `Buscando lo más reciente en ${multiOutletReq.outlets.map((o) => o.label).join(' + ')}…`
    );
    const perOutletLimit = Math.max(8, Math.ceil((targetCount + 6) / multiOutletReq.outlets.length));
    const topicPart = multiOutletReq.remainingTopic;
    const outletGroups = await Promise.all(
      multiOutletReq.outlets.map(async (outlet) => {
        const q = topicPart ? `${topicPart} ${outlet.queryTerm}` : `${outlet.queryTerm} hoy`;
        const rawList = await searchYouTubeVideos(q, perOutletLimit + 6, { sortByDate: true });
        return rawList
          .filter((v) => isCleanCandidate(v.videoId, v.title))
          .map((v): AtlasDraftVideo => {
            const ts = parsePublishedTimestamp(v.publishedAt);
            return {
              videoId: v.videoId,
              title: String(v.title || 'Video').trim().slice(0, 115),
              channelName: String(v.channelTitle || outlet.label).trim().slice(0, 60),
              thumbnailUrl: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
              durationSec: parseDurationString(v.durationText),
              viewsCount: parseViewsCount(v.viewsText),
              isVerified: Boolean(v.isVerified),
              publishedTs: ts,
              publishedLabel: formatRelativePublishedEs(ts),
              role: 'explainer'
            };
          })
          .filter((v) => outlet.matchRe.test(`${v.channelName} ${v.title}`))
          .sort((a, b) => (b.publishedTs || 0) - (a.publishedTs || 0));
      })
    );

    const interleaved: AtlasDraftVideo[] = [];
    const seenMulti = new Set<string>();
    const maxLen = Math.max(0, ...outletGroups.map((g) => g.length));
    for (let i = 0; i < maxLen; i++) {
      for (const grp of outletGroups) {
        const cand = grp[i];
        if (!cand || seenMulti.has(cand.videoId)) continue;
        seenMulti.add(cand.videoId);
        interleaved.push(cand);
      }
    }

    if (interleaved.length > 0) {
      const roles: Array<AtlasDraftVideo['role']> = [
        'opening', 'context', 'explainer', 'deep_dive', 'explainer',
        'context', 'deep_dive', 'explainer', 'context', 'close'
      ];
      const finalVideos = interleaved.slice(0, targetCount).map((v, idx, arr) => ({
        ...v,
        role: idx === arr.length - 1 ? 'close' : roles[idx % roles.length]
      }));
      const reservePool = interleaved.slice(targetCount, targetCount + 12);
      const titleOutlets = multiOutletReq.outlets.map((o) => o.label).join(' + ');
      const draftMulti: AtlasDraftSignal = {
        id: `atlas-${Date.now().toString(36)}`,
        title: topicPart ? `${topicPart} · ${titleOutlets}` : `${titleOutlets} · Hoy`,
        subtitle: `Señal multi-medio (${finalVideos.length} videos más recientes)`,
        topic: cleanTopic,
        style: 'noticias',
        coverVideoId: finalVideos[0]?.videoId || '',
        videos: finalVideos,
        reservePool
      };
      writeCachedDraft(draftCacheKey, draftMulti);
      opts.onProgress?.(3, '¡Señal multi-medio lista para revisar y lanzar!');
      return draftMulti;
    }
  }

  // 0B. Detección multi-artista (ej. "hazme una onda de leon gieco, mercedes sosa y fito paez"
  // o sin comas por voz: "poneme charly garcia spinetta y leon gieco"):
  // buscar cada artista por separado (bóveda ATLAS + YouTube) e intercalarlos en round-robin equilibrado.
  const requestedMultiArtists =
    effectiveStyle !== 'noticias' && effectiveStyle !== 'documental' && effectiveStyle !== 'pelicula'
      ? extractRequestedMultiArtists(rawClean)
      : [];

  if (requestedMultiArtists.length >= 2) {
    const prettyArtist = (s: string) =>
      s
        .split(/\s+/)
        .map((w) => (w.length <= 2 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1)))
        .join(' ');
    const prettyLabels = requestedMultiArtists.map(prettyArtist);
    opts.onProgress?.(1, `Armando onda equilibrada de ${prettyLabels.join(', ')}…`);

    const perArtistTarget = Math.max(4, Math.ceil((targetCount + 4) / requestedMultiArtists.length));
    const artistGroups = await Promise.all(
      requestedMultiArtists.map(async (artist) => {
        const artistOut: AtlasDraftVideo[] = [];
        const localSeen = new Set<string>();
        const artistNoAccent = artist.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const cleanQueryTerm = artist.replace(/[(),*]/g, ' ').replace(/\s+/g, ' ').trim();
        const cleanNoAccent = artistNoAccent.replace(/[(),*]/g, ' ').replace(/\s+/g, ' ').trim();

        // 1. Buscar en bóveda ATLAS (Supabase youapp_index) priorizando joyas musicales curadas por vistas
        // (evita clips de radio hablada como Urbana Play / Rolling Stone Magazine)
        if (supabaseUrl && supabaseAnonKey && cleanQueryTerm.length >= 2) {
          try {
            const orParts = [
              `title.ilike.*${cleanQueryTerm}*`,
              `creator_name.ilike.*${cleanQueryTerm}*`
            ];
            if (cleanNoAccent.toLowerCase() !== cleanQueryTerm.toLowerCase()) {
              orParts.push(`title.ilike.*${cleanNoAccent}*`, `creator_name.ilike.*${cleanNoAccent}*`);
            }
            const qs = new URLSearchParams({
              select: 'video_id,title,creator_name,thumbnail_url,duration_seconds,views,likes,tags',
              provider: 'eq.youtube',
              embeddable: 'eq.true',
              tags: 'ov.{musica-oro,joya-oculta,musica-platino}',
              or: `(${orParts.join(',')})`,
              order: 'views.desc.nullslast',
              limit: String(perArtistTarget * 5)
            });
            const r = await fetch(`${supabaseUrl}/rest/v1/youapp_index?${qs.toString()}`, {
              headers: {
                apikey: supabaseAnonKey,
                Authorization: `Bearer ${supabaseAnonKey}`,
                Accept: 'application/json'
              },
              signal: AbortSignal.timeout(5500)
            });
            if (r.ok) {
              const rows = (await r.json().catch(() => [])) as any[];
              for (const row of Array.isArray(rows) ? rows : []) {
                const vid = String(row?.video_id || '').trim();
                const title = String(row?.title || '').trim();
                const ch = String(row?.creator_name || artist).trim();
                const rowTags: string[] = Array.isArray(row?.tags)
                  ? row.tags.map((t: unknown) => String(t).toLowerCase())
                  : [];
                const dur = Number(row?.duration_seconds || 240);
                if (!vid || localSeen.has(vid)) continue;
                if (rowTags.some((t) => NON_MUSIC_MULTI_TAGS.has(t))) continue;
                if (dur > 1000 || (dur > 0 && dur < 60)) continue;
                if (!isCleanCandidate(vid, title)) continue;
                if (MUSIC_TV_STUDIO_TALK_RE.test(`${title} ${ch}`) || NEWS_NOTE_NOISE_RE.test(`${title} ${ch}`)) {
                  continue;
                }
                localSeen.add(vid);
                artistOut.push({
                  videoId: vid,
                  title: title.slice(0, 115),
                  channelName: ch.slice(0, 60),
                  thumbnailUrl: row?.thumbnail_url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
                  durationSec: dur,
                  viewsCount: Number(row?.views || 0),
                  likesCount: Number(row?.likes || 0),
                  tags: Array.isArray(row?.tags) ? row.tags : [],
                  isVerified: true,
                  role: 'explainer'
                });
              }
            }
          } catch {
            // continuar con YouTube gratis
          }
        }

        // 2. Completar con YouTube gratis si faltan temas de este artista (con 2do intento limpio si hizo falta)
        if (artistOut.length < perArtistTarget + 2) {
          try {
            let ytRows = await searchYouTubeVideos(`${cleanQueryTerm} canciones oficial`, perArtistTarget + 6);
            if (ytRows.length < 3) {
              const ytBackup = await searchYouTubeVideos(`${cleanQueryTerm} musica`, perArtistTarget + 6).catch(() => []);
              ytRows = [...ytRows, ...ytBackup];
            }
            for (const v of ytRows) {
              if (!v.videoId || localSeen.has(v.videoId)) continue;
              if (!isCleanCandidate(v.videoId, v.title)) continue;
              const hay = `${v.title} ${v.channelTitle || ''}`;
              if (MUSIC_TV_STUDIO_TALK_RE.test(hay) || NEWS_NOTE_NOISE_RE.test(hay)) continue;
              localSeen.add(v.videoId);
              artistOut.push({
                videoId: v.videoId,
                title: String(v.title || 'Video').trim().slice(0, 115),
                channelName: String(v.channelTitle || artist).trim().slice(0, 60),
                thumbnailUrl: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
                durationSec: parseDurationString(v.durationText),
                viewsCount: parseViewsCount(v.viewsText),
                isVerified: Boolean(v.isVerified),
                role: 'explainer'
              });
            }
          } catch {
            // ignorar error de red puntual
          }
        }

        // Priorizar temas no servidos en 3 días + Calidad Técnica & Piel de Gallina por artista
        const servedToday = getTodayServedMusicState();
        const byQuality = (a: AtlasDraftVideo, b: AtlasDraftVideo) =>
          computeTrackEmotionProfile(b as any).emotionScore - computeTrackEmotionProfile(a as any).emotionScore;
        const fresh = artistOut
          .filter((v) => !isTrackServedToday(v.videoId, v.title, servedToday))
          .sort(byQuality);
        const rest = artistOut
          .filter((v) => isTrackServedToday(v.videoId, v.title, servedToday))
          .sort(byQuality);
        return [...fresh, ...rest];
      })
    );

    const nonEmptyGroups = artistGroups.filter((g) => g.length > 0);
    if (nonEmptyGroups.length >= 2) {
      const interleaved: AtlasDraftVideo[] = [];
      const seenMultiArt = new Set<string>();
      const maxLen = Math.max(0, ...artistGroups.map((g) => g.length));
      for (let i = 0; i < maxLen; i++) {
        for (const grp of artistGroups) {
          const cand = grp[i];
          if (!cand || seenMultiArt.has(cand.videoId)) continue;
          seenMultiArt.add(cand.videoId);
          interleaved.push(cand);
        }
      }

      if (interleaved.length >= 3) {
        const finalVideos = interleaved.slice(0, targetCount);
        const reservePool = interleaved.slice(targetCount, targetCount + 12);
        const titleMulti = prettyLabels.join(' · ');
        const draftMultiArt: AtlasDraftSignal = {
          id: `atlas-multiart-${Date.now().toString(36)}`,
          title: titleMulti,
          subtitle: `Onda multi-artista ATLAS (${finalVideos.length} temas · ${prettyLabels.join(', ')})`,
          topic: cleanTopic,
          style: 'musica',
          coverVideoId: finalVideos[0]?.videoId || '',
          videos: finalVideos,
          reservePool
        };
        writeCachedDraft(draftCacheKey, draftMultiArt);
        opts.onProgress?.(3, `¡Onda de ${prettyLabels.join(', ')} lista al aire!`);
        return draftMultiArt;
      }
    }
  }

  opts.onProgress?.(0, `Buscando videos reales sobre «${parsed.displayTopic}» en ATLAS…`);
  void ensureLearnedChannelReputation();

  const axes = extractSemanticAxes(rawClean, effectiveStyle);
  const isArgentinaNews = effectiveStyle === 'noticias' && activeCountry.code === 'AR';
  const isFreshFootballTopic =
    FUTBOL_TOPIC_AUTO_RE.test(cleanTopic) &&
    effectiveStyle !== 'documental' &&
    effectiveStyle !== 'pelicula' &&
    axes.era !== 'retro';

  const scoredPool: Array<{ video: AtlasDraftVideo; score: number; styleScore: number }> = [];
  const seen = new Set<string>();
  const pushSemanticUnique = (items: AtlasDraftVideo[]) => {
    for (const it of items) {
      if (seen.has(it.videoId)) continue;
      if (isChannelMutedByUser(it.channelName)) continue;
      const learnedTier = getLearnedChannelTier(it.channelName);
      if (learnedTier === 'spam' && !normSemantic(rawClean).includes(normChannelKey(it.channelName))) {
        continue;
      }
      if (isShortAcronymFalsePositive(`${it.title} ${it.channelName}`, rawClean)) continue;
      if (effectiveStyle === 'musica' && axes.explicitFormat !== 'entrevista') {
        const musicHay = `${it.title} ${it.channelName}`;
        const isOfficialMusic =
          /\b(vevo|official|oficial)\b| - topic$/i.test(it.channelName) || MUSIC_POSITIVE_RE.test(musicHay);
        if ((MUSIC_TV_STUDIO_TALK_RE.test(musicHay) || NEWS_NOTE_NOISE_RE.test(musicHay)) && !isOfficialMusic) {
          continue;
        }
      }
      if (effectiveStyle === 'documental') {
        const docHay = `${it.title} ${it.channelName}`;
        const isRealDoc = DOCUMENTARY_POSITIVE_RE.test(docHay) || (it.durationSec || 0) >= 1200;
        if (NEWS_NOTE_NOISE_RE.test(docHay) && !isRealDoc) {
          continue;
        }
      }
      if (effectiveStyle === 'noticias' && axes.era !== 'retro') {
        const isSpecificTopicEarly =
          cleanTopic.trim().length >= 3 &&
          !/^(noticias?|actualidad|hoy|argentina|ultimo momento|último momento|noticias? de hoy|noticias? argentina)$/i.test(
            cleanTopic.trim()
          );
        if (
          isBlockedNewsCandidate(
            it.title,
            it.channelName,
            isSpecificTopicEarly ? undefined : it.publishedTs,
            Date.now(),
            isSpecificTopicEarly ? 120 : 1.5
          )
        ) {
          continue;
        }
      }
      if (axes.exclusions.length > 0) {
        const hayExcl = normSemantic(`${it.title} ${it.channelName}`);
        if (axes.exclusions.some((ex) => hayExcl.includes(ex))) continue;
      }
      const rel = scoreTopicMatch(it.title, it.channelName, cleanTopic, parsed.aliases, parsed.negativeRe);
      if (rel <= 0) continue; // Compuerta semántica estricta + alias + desambiguación
      const officialChBonus =
        parsed.officialChannels &&
        parsed.officialChannels.some((ch) => normSemantic(it.channelName).includes(normSemantic(ch)))
          ? 120
          : 0;
      const decadeBonus =
        axes.decadeHint && new RegExp(`\\b(19${axes.decadeHint}|${axes.decadeHint}s?|a[nñ]os\\s*${axes.decadeHint})\\b`, 'i').test(it.title)
          ? 45
          : 0;
      const learnedOroBonus = learnedTier === 'oro' ? 55 : 0;
      const durBonus = scoreEditorialDurationFit(it.durationSec, effectiveStyle, axes, isFreshFootballTopic);
      const styleScore = scoreStyleFit(it, effectiveStyle, cleanTopic) + durBonus + decadeBonus + officialChBonus + learnedOroBonus;
      seen.add(it.videoId);
      scoredPool.push({ video: it, score: rel, styleScore });
    }
  };

  const mapWebVideo = (v: any): AtlasDraftVideo => {
    const ts = parsePublishedTimestamp(v.publishedAt);
    return {
      videoId: v.videoId,
      title: String(v.title || 'Video').trim().slice(0, 115),
      channelName: String(v.channelTitle || v.channelName || 'YouTube').trim().slice(0, 60),
      thumbnailUrl: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
      durationSec: parseDurationString(v.durationText || v.duration),
      viewsCount: parseViewsCount(v.viewsText || v.views),
      isVerified: Boolean(v.isVerified),
      publishedTs: ts,
      publishedLabel: formatRelativePublishedEs(ts),
      role: 'explainer' as const
    };
  };

  // 1. Consulta semántica estricta en `youapp_index` (US$ 0) + RPC Full-Text Search español (1M+ videos)
  const rpcMinSec =
    effectiveStyle === 'pelicula'
      ? 3600
      : axes.explicitFormat === 'documental' || axes.explicitFormat === 'recital'
        ? 900
        : null;
  const rpcMaxSec = effectiveStyle === 'noticias' || isFreshFootballTopic ? 3600 : null;

  const isSpecificNewsTopic =
    effectiveStyle === 'noticias' &&
    cleanTopic.trim().length >= 3 &&
    !/^(noticias?|actualidad|hoy|argentina|ultimo momento|último momento|noticias? de hoy|noticias? argentina)$/i.test(
      cleanTopic.trim()
    );
  const newsMaxAgeDays =
    effectiveStyle === 'noticias' && axes.era !== 'retro' ? 1 : undefined;
  const preferredIndexLang: 'es' | 'en' | 'any' =
    effectiveStyle === 'musica' ? 'any' : isEnglishMarket ? 'en' : 'es';
  const docCuratedTag = isEnglishMarket ? 'doc-curado-en' : 'doc-curado';
  const cleanTopicNoAccent = cleanTopic
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const isGenericMovieQuery =
    effectiveStyle === 'pelicula' &&
    /^(peliculas?|cine|peliculas? completas?|movies?|full movies?)$/i.test(cleanTopicNoAccent);
  const mpTokensEarly = cleanTopic
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3);
  const mpLangEarly: 'es' | 'en' = activeCountry.language === 'en' ? 'en' : 'es';
  const mpPromiseEarly =
    effectiveStyle !== 'noticias' &&
    effectiveStyle !== 'pelicula' &&
    multiOutletReq.outlets.length !== 1 &&
    targetCount >= 6
      ? queryFastMultiPlatformPicks(cleanTopic, mpTokensEarly, mpLangEarly, effectiveStyle).catch(
          () => [] as AtlasDraftVideo[]
        )
      : Promise.resolve([] as AtlasDraftVideo[]);

  const NON_MOVIE_TITLE_OR_CHANNEL_RE =
    /\b(documental|documentary|nat\s*geo|national geographic|discovery|dw\s+documental|bbc\s+mundo|history\s+channel|tr[aá]iler|teaser|resumen|te\s+la\s+resumo|explicado|explicaci[oó]n|an[aá]lisis|cr[ií]tica|review|reacci[oó]n|entrevista|podcast|charla|gameplay|cap[ií]tulo\s+\d+|episodio\s+\d+|temporada\s+\d+|novela|telenovela|audiolibro|top\s+\d+|mejores\s+pel[ií]culas|escena|escenas|detr[aá]s\s+de\s+c[aá]maras|making\s+of|soundtrack|banda\s+sonora)\b/i;

  const fastMoviesQuery = async (): Promise<AtlasDraftVideo[]> => {
    try {
      const off = Math.floor(Math.random() * 400);
      const { data, error } = await supabase
        .from('youapp_index')
        .select('video_id,title,creator_name,thumbnail_url,duration_seconds,embeddable,published_at')
        .eq('provider', 'youtube')
        .contains('tags', ['pelicula-verificada'])
        .gte('duration_seconds', 3300)
        .order('created_at', { ascending: false })
        .range(off, off + 59);
      if (error || !Array.isArray(data)) return [];
      return data
        .filter((r) => {
          if (r?.embeddable === false || !isCleanCandidate(r?.video_id, r?.title)) return false;
          const hay = `${String(r.title || '')} ${String(r.creator_name || '')}`;
          if (NON_MOVIE_TITLE_OR_CHANNEL_RE.test(hay)) return false;
          const dur = parseDurationString(r.duration_seconds);
          return dur >= 3300 && dur <= 14400;
        })
        .map((r) => {
          const vid = String(r.video_id).trim();
          const ts = parsePublishedTimestamp((r as any).published_at);
          return {
            videoId: vid,
            title: String(r.title).trim().slice(0, 115),
            channelName: String(r.creator_name || 'YouTube').trim().slice(0, 60),
            thumbnailUrl: String(r.thumbnail_url || '') || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
            durationSec: parseDurationString(r.duration_seconds) || 5400,
            publishedTs: ts,
            publishedLabel: formatRelativePublishedEs(ts),
            role: 'explainer' as const
          };
        });
    } catch {
      return [];
    }
  };

  const [rpcSemanticRows, curatedDocRows, officialChRows, styleIndexRows, baseIndexRows] = await Promise.all([
    isGenericMovieQuery || (effectiveStyle === 'noticias' && axes.era !== 'retro')
      ? Promise.resolve([])
      : queryAtlasSemanticRpc(
          cleanTopic,
          40,
          rpcMinSec,
          rpcMaxSec,
          preferredIndexLang === 'es',
          effectiveStyle === 'musica'
        ),
    isGenericMovieQuery
      ? fastMoviesQuery()
      : effectiveStyle === 'documental'
        ? queryYouAppIndexStrict(cleanTopic, keywords, 40, docCuratedTag, undefined, preferredIndexLang)
        : effectiveStyle === 'musica'
          ? queryYouAppIndexStrict(cleanTopic, keywords, 40, 'musica-curada')
          : effectiveStyle === 'tutorial'
            ? queryYouAppIndexStrict(cleanTopic, keywords, 40, isEnglishMarket ? undefined : 'tutorial-curado', undefined, preferredIndexLang)
            : isFreshFootballTopic
              ? queryYouAppIndexStrict(cleanTopic, keywords, 40, 'deportes-curado', undefined, preferredIndexLang)
              : Promise.resolve([]),
    parsed.officialChannels?.length
      ? queryYouAppIndexStrict(parsed.officialChannels[0], [parsed.officialChannels[0]], 20)
      : Promise.resolve([]),
    effectiveStyle === 'documental'
      ? queryYouAppIndexStrict(
          `${cleanTopic} ${isEnglishMarket ? 'documentary' : 'documental'}`,
          [...keywords, isEnglishMarket ? 'documentary' : 'documental'],
          35,
          undefined,
          undefined,
          preferredIndexLang
        )
      : effectiveStyle === 'tutorial'
        ? queryYouAppIndexStrict(`${cleanTopic} tutorial`, [...keywords, 'tutorial'], 35, undefined, undefined, preferredIndexLang)
        : Promise.resolve([]),
    isGenericMovieQuery
      ? Promise.resolve([])
      : queryYouAppIndexStrict(
          cleanTopic,
          keywords,
          45,
          effectiveStyle === 'musica' ? 'musica' : undefined,
          newsMaxAgeDays,
          preferredIndexLang
        )
  ]);
  pushSemanticUnique(curatedDocRows);
  pushSemanticUnique(officialChRows);
  pushSemanticUnique(rpcSemanticRows);
  pushSemanticUnique(styleIndexRows);
  pushSemanticUnique(baseIndexRows);

  // Radar de cobertura: si la base devolvió < 5 videos buenos, registrar el tema para futuras olas curadas (0 PII)
  if (scoredPool.length < 5) {
    logAtlasSearchGap(parsed.displayTopic, effectiveStyle, scoredPool.length, activeCountry.code);
  }

  // Contar cuántos candidatos realmente encajan con el estilo (en Documental/Tutorial/Música, priorizar calidad)
  const strongStyleCount = scoredPool.filter((x) =>
    effectiveStyle === 'documental' || effectiveStyle === 'tutorial' || effectiveStyle === 'musica'
      ? x.styleScore >= 40
      : true
  ).length;
  const arLocalIds = new Set<string>();
  const intlNewsIds = new Set<string>();
  const musicHitsIds = new Set<string>();
  const musicRecentIds = new Set<string>();
  const musicConcertIds = new Set<string>();
  const musicPopularIds = new Set<string>();

  // 2. Búsqueda pública YouTube (0 cuota): SIEMPRE traer actualidad ("hoy") para garantizar
  // que los 3 primeros videos sean realmente lo más reciente, más los populares del estilo elegido.
  const styleQuerySuffix =
    effectiveStyle === 'noticias'
      ? isEnglishMarket
        ? 'news today'
        : isArgentinaNews
          ? 'noticias argentina hoy'
          : 'noticias hoy'
      : effectiveStyle === 'documental'
        ? isEnglishMarket
          ? 'full documentary'
          : 'documental'
        : effectiveStyle === 'pelicula'
          ? isEnglishMarket
            ? 'full movie'
            : 'pelicula completa español'
          : effectiveStyle === 'tutorial'
            ? isEnglishMarket
              ? 'tutorial step by step'
              : 'tutorial paso a paso'
            : effectiveStyle === 'musica'
              ? 'official music video'
              : '';
  opts.onProgress?.(
    1,
    isArgentinaNews
      ? 'Buscando 8 noticias de Argentina de hoy + 2 internacionales…'
      : effectiveStyle === 'noticias'
        ? 'Buscando noticias de hoy y últimas novedades verificadas…'
        : effectiveStyle === 'documental'
          ? 'Buscando lo más actual y documentales verificados…'
          : effectiveStyle === 'pelicula'
            ? 'Buscando películas completas y cine sobre tu tema…'
            : effectiveStyle === 'tutorial'
              ? 'Buscando tutoriales recientes y guías paso a paso…'
              : effectiveStyle === 'musica'
                ? 'Buscando lo último y los videos oficiales más populares…'
                : 'Buscando lo más actual y relevante para tu señal…'
  );
  if (!(isGenericMovieQuery && scoredPool.length >= targetCount)) try {
    const isMusicMode = effectiveStyle === 'musica';
    const isNewsMode = effectiveStyle === 'noticias';
    const isDocMode = effectiveStyle === 'documental';
    const recentQuery = isMusicMode
      ? `${cleanTopic} canciones mas escuchadas`
      : isDocMode
        ? `${cleanTopic} ${isEnglishMarket ? 'full documentary' : 'documental completo'}`
        : isFreshFootballTopic
          ? `${cleanTopic} goles resumen hoy`
          : isNewsMode
            ? isSpecificNewsTopic
              ? cleanTopic
              : `${cleanTopic} ${activeCountry.name}`
            : cleanTopic;
    const liveDuration =
      isDocMode ||
      effectiveStyle === 'pelicula' ||
      axes.durationHint === 'long'
        ? 'long'
        : axes.durationHint === 'short'
          ? 'medium'
          : undefined;
    // MODO CURADOR DJ EXPERTO (Crate-Digger): para nichos exquisitos de música
    // (ej. "jazz japonés de los setenta", "soul brasileño", "rock progresivo italiano", "tango olvidado", "música africana")
    if (shouldUseCrateDigger(cleanTopic, effectiveStyle)) {
      const crateRes = await runAtlasCrateDigger(cleanTopic, targetCount);
      if (crateRes && crateRes.videos.length >= 4) {
        const formattedTopic = titleCaseTopic(cleanTopic);
        const slug = cleanTopic
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 28);
        const pickedCrate: AtlasDraftVideo[] = crateRes.videos.slice(0, targetCount).map((v, idx) => ({
          videoId: v.videoId,
          title: v.title,
          channelTitle: v.channelTitle,
          thumbnail: v.thumbnail,
          durationSec: v.durationSec,
          viewsCount: v.viewsCount,
          publishedAt: v.publishedAt,
          reason: v.reason,
          role: EDITORIAL_ROLES[idx % EDITORIAL_ROLES.length]
        }));
        const crateDraft: AtlasDraftSignal = {
          id: `atlas-custom-${slug || 'joyas'}-${Date.now().toString(36)}`,
          title: `💿 ${formattedTopic}`,
          subtitle: crateRes.curatorSubtitle,
          topic: cleanTopic,
          style: 'musica',
          coverVideoId: pickedCrate[0].videoId,
          videos: pickedCrate,
          reservePool: []
        };
        writeCachedDraft(draftCacheKey, crateDraft);
        return crateDraft;
      }
    }

    // En Noticias/General/Fútbol traer actualidad (order=date); en Música/Documental priorizar popularidad y formato largo
    const recentPromise = searchYouTubeVideos(recentQuery, 24, {
      sortByDate: !isMusicMode && !isDocMode,
      duration: isDocMode ? 'long' : undefined,
      gl: activeCountry.code
    });
    const shouldFetchMain =
      strongStyleCount < targetCount + 4 || isMusicMode || isNewsMode || isDocMode || isFreshFootballTopic;
    const ytQuery = isMusicMode
      ? `${cleanTopic} grandes exitos official video`
      : isDocMode
        ? `${cleanTopic} historia documental`
        : isFreshFootballTopic
          ? `${cleanTopic} resumen goles analisis hoy`
          : styleQuerySuffix
            ? `${cleanTopic} ${styleQuerySuffix}`
            : cleanTopic;
    const primaryPromise = shouldFetchMain
      ? searchYouTubeVideos(ytQuery, 30, {
          sortByDate: isNewsMode || isFreshFootballTopic,
          duration: liveDuration,
          gl: activeCountry.code
        })
      : Promise.resolve([]);
    const secondaryPromise = isMusicMode
      ? searchYouTubeVideos(`${cleanTopic} concierto en vivo recital completo`, 20)
      : isDocMode
        ? searchYouTubeVideos(
            parsed.officialChannels?.[0]
              ? `${parsed.officialChannels[0]} ${parsed.displayTopic} documental`
              : `${cleanTopic} historia especial archivo`,
            20,
            { duration: 'long', gl: activeCountry.code }
          )
        : isFreshFootballTopic
          ? searchYouTubeVideos(`${cleanTopic} TyC Sports ESPN TNT Sports`, 18, { sortByDate: true })
          : isNewsMode
            ? searchYouTubeVideos(
                isSpecificNewsTopic
                  ? `${cleanTopic} ${isEnglishMarket ? 'today' : 'hoy'}`
                  : isEnglishMarket
                    ? `${cleanTopic} world news today`
                    : `${cleanTopic} noticias internacionales mundo hoy`,
                22,
                { sortByDate: true, gl: activeCountry.code }
              )
            : Promise.resolve([]);
    const outletsPromise = isMusicMode
      ? searchYouTubeVideos(`${cleanTopic} lo mas visto greatest hits`, 20)
      : isDocMode && parsed.officialChannels?.length
        ? Promise.all(
            parsed.officialChannels.slice(0, 2).map((ch) =>
              searchYouTubeVideos(`${ch} documental`, 16, { gl: activeCountry.code })
            )
          ).then((groups) => groups.flat())
        : isArgentinaNews && isSpecificNewsTopic
          ? Promise.all([
              searchYouTubeVideos(`${cleanTopic} TN C5N LN+`, 16, { sortByDate: true, gl: 'AR' }),
              searchYouTubeVideos(`${cleanTopic} Infobae A24 Clarin El Destape`, 16, { sortByDate: true, gl: 'AR' })
            ]).then((groups) => groups.flat())
          : isArgentinaNews
          ? Promise.all([
              searchYouTubeVideos(`${cleanTopic} TN`, 8, { sortByDate: true, gl: 'AR' }),
              searchYouTubeVideos(`${cleanTopic} C5N`, 8, { sortByDate: true, gl: 'AR' }),
              searchYouTubeVideos(`${cleanTopic} Clarin`, 8, { sortByDate: true, gl: 'AR' }),
              searchYouTubeVideos(`${cleanTopic} Infobae`, 8, { sortByDate: true, gl: 'AR' }),
              searchYouTubeVideos(`${cleanTopic} El Destape`, 8, { sortByDate: true, gl: 'AR' })
            ]).then((groups) => groups.flat())
          : isNewsMode && activeCountry.newsKeywords.length > 0
            ? Promise.all(
                activeCountry.newsKeywords.slice(0, 4).map((outlet) =>
                  searchYouTubeVideos(`${cleanTopic} ${outlet}`, 8, {
                    sortByDate: true,
                    gl: activeCountry.code
                  })
                )
              ).then((groups) => groups.flat())
            : Promise.resolve([]);
    const [recentItems, webItems, secondaryItems, outletItems] = await Promise.all([
      recentPromise,
      primaryPromise,
      secondaryPromise,
      outletsPromise
    ]);

    if (isMusicMode) {
      for (const v of webItems) if (v?.videoId) musicHitsIds.add(v.videoId);
      for (const v of recentItems) if (v?.videoId) musicRecentIds.add(v.videoId);
      for (const v of secondaryItems) if (v?.videoId) musicConcertIds.add(v.videoId);
      for (const v of outletItems) if (v?.videoId) musicPopularIds.add(v.videoId);
    }

    if (isArgentinaNews) {
      for (const v of [...recentItems, ...webItems, ...outletItems]) {
        if (v?.videoId) arLocalIds.add(v.videoId);
      }
      for (const v of secondaryItems) {
        if (v?.videoId && !arLocalIds.has(v.videoId)) intlNewsIds.add(v.videoId);
      }
    }

    pushSemanticUnique(
      [...outletItems, ...recentItems, ...webItems, ...secondaryItems]
        .filter((v) => isCleanCandidate(v.videoId, v.title))
        .map(mapWebVideo)
    );
    // En Noticias Argentina genéricas (sin persona/tema puntual): complementar con noticias internacionales del día
    if (isArgentinaNews && !isSpecificNewsTopic) {
      const intlMatchedCount = scoredPool.filter(
        (e) => intlNewsIds.has(e.video.videoId) || INTL_NEWS_SIGNAL_RE.test(`${e.video.title} ${e.video.channelName}`)
      ).length;
      if (intlMatchedCount < 2) {
        const worldNewsItems = await searchYouTubeVideos('noticias internacionales hoy mundo', 14, { sortByDate: true });
        for (const v of worldNewsItems) {
          if (!isCleanCandidate(v.videoId, v.title)) continue;
          if (seen.has(v.videoId)) continue;
          const mapped = mapWebVideo(v);
          seen.add(mapped.videoId);
          intlNewsIds.add(mapped.videoId);
          scoredPool.push({ video: mapped, score: 60, styleScore: scoreStyleFit(mapped, 'noticias', cleanTopic) });
        }
      }
    }
    // Si con sufijo de estilo todavía faltan videos para 10 + reserva, ampliar con el tema limpio
    if (scoredPool.length < targetCount + 2 && styleQuerySuffix) {
      const plainItems = await searchYouTubeVideos(cleanTopic, 30);
      pushSemanticUnique(
        plainItems
          .filter((v) => isCleanCandidate(v.videoId, v.title))
          .map(mapWebVideo)
      );
    }
    // Si aún faltan para completar exactamente la cantidad elegida (3, 6, 9, 12, 18), hacer búsquedas complementarias sin cuota
    if (scoredPool.length < targetCount) {
      const coreShort = keywords.slice(0, 2).join(' ');
      const extraQueries =
        effectiveStyle === 'musica'
          ? [`${cleanTopic} greatest hits`, `${cleanTopic} songs`, ...(coreShort && coreShort !== normSemantic(cleanTopic) ? [coreShort] : [])]
          : effectiveStyle === 'documental'
            ? [`${cleanTopic} historia`, `${cleanTopic} especial`, ...(coreShort && coreShort !== normSemantic(cleanTopic) ? [coreShort] : [])]
            : effectiveStyle === 'tutorial'
              ? [`${cleanTopic} guia`, `${cleanTopic} curso`, ...(coreShort && coreShort !== normSemantic(cleanTopic) ? [coreShort] : [])]
              : [`${cleanTopic} completo`, `${cleanTopic} especial`, ...(coreShort && coreShort !== normSemantic(cleanTopic) ? [coreShort] : [])];
      for (const extraQ of extraQueries) {
        if (scoredPool.length >= targetCount + 2) break;
        const extraItems = await searchYouTubeVideos(extraQ, 28);
        pushSemanticUnique(
          extraItems
            .filter((v) => isCleanCandidate(v.videoId, v.title))
            .map(mapWebVideo)
        );
      }
      // Último respaldo semántico si el tema era muy específico (ej. 4 palabras) y aún faltan 1-2 videos para completar targetCount:
      // aceptar candidatos que coincidan con al menos 2 palabras clave núcleo del tema (sin falsos positivos de homónimos).
      if (scoredPool.length < targetCount && keywords.length >= 3) {
        const relaxedItems = await searchYouTubeVideos(keywords.slice(0, 3).join(' '), 28);
        for (const raw of relaxedItems) {
          if (scoredPool.length >= targetCount) break;
          if (!isCleanCandidate(raw.videoId, raw.title) || seen.has(raw.videoId)) continue;
          const mapped = mapWebVideo(raw);
          if (parsed.negativeRe && parsed.negativeRe.test(`${mapped.title} ${mapped.channelName}`)) continue;
          const hay = normSemantic(`${mapped.title} ${mapped.channelName}`);
          let hits = 0;
          for (const kw of keywords) {
            if (hasWholeWord(hay, kw, true)) hits += 1;
          }
          if (hits >= 2) {
            seen.add(mapped.videoId);
            scoredPool.push({
              video: mapped,
              score: hits * 25,
              styleScore: scoreStyleFit(mapped, effectiveStyle, cleanTopic)
            });
          }
        }
      }
    }
  } catch {
    // silent fallback
  }

  if (scoredPool.length === 0) return null;

  opts.onProgress?.(2, 'Ordenando grilla editorial (Apertura → Desarrollo → Cierre)…');

  const sortScored = (list: typeof scoredPool) =>
    [...list].sort((a, b) => {
      const totalA = a.score + a.styleScore;
      const totalB = b.score + b.styleScore;
      if (totalB !== totalA) return totalB - totalA;
      if (effectiveStyle === 'tutorial') return a.video.durationSec - b.video.durationSec;
      if (effectiveStyle === 'documental') return b.video.durationSec - a.video.durationSec;
      return 0;
    });

  // 3. En modo Documental: priorizar siempre los sin ruido de noticiero, pero si son menos de 10,
  // completar los huecos hasta llegar a 10 con los mejores restantes de scoredPool (nunca cortar en 6-8 si hay 10).
  let sortedScored: typeof scoredPool;
  if (effectiveStyle === 'documental') {
    const cleanDocs = sortScored(
      scoredPool.filter((e) => !NEWS_NOTE_NOISE_RE.test(`${e.video.title} ${e.video.channelName}`))
    );
    if (cleanDocs.length >= targetCount) {
      sortedScored = cleanDocs;
    } else {
      const cleanIds = new Set(cleanDocs.map((e) => e.video.videoId));
      const fallbackRest = sortScored(scoredPool.filter((e) => !cleanIds.has(e.video.videoId)));
      sortedScored = [...cleanDocs, ...fallbackRest];
    }
  } else {
    sortedScored = sortScored(scoredPool);
  }

  // 4. Regla editorial estricta:
  // - En Noticias desde Argentina (AR): 8 noticias argentinas más actuales primero + 2 internacionales al final.
  // - En Noticias (otros países): ordenar priorizando lo más actual en toda la grilla.
  // - En los demás modos: los 3 primeros videos SIEMPRE son los más actuales de todo el pool
  //   relevante, y los 7 siguientes completan por popularidad.
  const sortByNewest = (list: typeof sortedScored) =>
    [...list].sort((a, b) => {
      const diffTs = (b.video.publishedTs || 0) - (a.video.publishedTs || 0);
      if (diffTs !== 0) return diffTs;
      return b.score + b.styleScore - (a.score + a.styleScore);
    });

  let orderedFinal: AtlasDraftVideo[];
  if (effectiveStyle === 'noticias' && isSpecificNewsTopic && axes.era !== 'retro') {
    // NOTICIAS / ACTUALIDAD DE UNA PERSONA O TEMA PUNTUAL (ej: "últimas noticias de Santiago Cúneo"):
    // 100 % estrictamente lo último de lo último (hoy -> 48h -> 7 días -> 14 días), cero videos viejos de hace 1 mes si hay material reciente.
    const nowMs = Date.now();
    const newestAll = sortByNewest(sortedScored);
    const within7 = newestAll.filter((e) => (e.video.publishedTs || 0) >= nowMs - 7 * 86_400_000);
    const within14 = newestAll.filter((e) => (e.video.publishedTs || 0) >= nowMs - 14 * 86_400_000);
    const freshPool =
      within7.length >= Math.min(4, targetCount)
        ? within7
        : within14.length >= Math.min(4, targetCount)
          ? within14
          : newestAll;
    orderedFinal = freshPool.slice(0, targetCount).map((e) => e.video);
  } else if (isArgentinaNews && targetCount >= 3) {
    const intlTarget = targetCount >= 18 ? 3 : targetCount >= 9 ? 2 : 1;
    const arTarget = Math.max(1, targetCount - intlTarget);
    const newestAll = sortByNewest(sortedScored);
    const arPool = newestAll.filter(
      (e) =>
        (arLocalIds.has(e.video.videoId) || AR_NEWS_SIGNAL_RE.test(`${e.video.title} ${e.video.channelName}`)) &&
        !intlNewsIds.has(e.video.videoId)
    );
    const intlPool = newestAll.filter(
      (e) =>
        intlNewsIds.has(e.video.videoId) ||
        (INTL_NEWS_SIGNAL_RE.test(`${e.video.title} ${e.video.channelName}`) &&
          !AR_NEWS_SIGNAL_RE.test(`${e.video.title} ${e.video.channelName}`))
    );

    // Priorizar SIEMPRE frescura real (últimos 7 días > últimos 30 días > anteriores)
    // y dentro del mismo rango de actualidad priorizar medios argentinos líderes (TN, C5N, Infobae, Clarín, El Destape, LN+, A24, Telefe, Crónica, Mitre).
    const nowMs = Date.now();
    const freshnessBucket = (ts?: number) => {
      if (!ts || ts <= 0) return 0;
      const ageDays = (nowMs - ts) / 86_400_000;
      if (ageDays <= 3) return 4;
      if (ageDays <= 7) return 3;
      if (ageDays <= 30) return 2;
      if (ageDays <= 180) return 1;
      return 0;
    };
    const arRecent7Count = arPool.filter((x) => (x.video.publishedTs || 0) >= nowMs - 7 * 86_400_000).length;
    const arRecent30Count = arPool.filter((x) => (x.video.publishedTs || 0) >= nowMs - 30 * 86_400_000).length;
    const arSorted = [...arPool]
      .filter((e) => {
        if (arRecent7Count >= Math.min(arTarget, 4)) {
          return (e.video.publishedTs || 0) >= nowMs - 7 * 86_400_000;
        }
        if (arRecent30Count >= Math.min(arTarget, 4)) {
          return (e.video.publishedTs || 0) >= nowMs - 30 * 86_400_000;
        }
        return true;
      })
      .sort((a, b) => {
      const freshA = freshnessBucket(a.video.publishedTs);
      const freshB = freshnessBucket(b.video.publishedTs);
      if (freshB !== freshA) return freshB - freshA;
      const diffTs = (b.video.publishedTs || 0) - (a.video.publishedTs || 0);
      if (isSpecificNewsTopic && diffTs !== 0) return diffTs;
      const topA = TOP_AR_OUTLETS_RE.test(a.video.channelName) ? 1 : 0;
      const topB = TOP_AR_OUTLETS_RE.test(b.video.channelName) ? 1 : 0;
      if (topB !== topA) return topB - topA;
      if (diffTs !== 0) return diffTs;
      return b.score + b.styleScore - (a.score + a.styleScore);
    });

    const pickedAr: AtlasDraftVideo[] = [];
    const pickedIds = new Set<string>();
    const channelCounts = new Map<string, number>();
    const maxPerOutlet = arTarget >= 12 ? 3 : 2;
    for (const e of arSorted) {
      if (pickedAr.length >= arTarget) break;
      const chKey = normSemantic(e.video.channelName) || e.video.videoId;
      if ((channelCounts.get(chKey) || 0) >= maxPerOutlet) continue;
      pickedAr.push(e.video);
      pickedIds.add(e.video.videoId);
      channelCounts.set(chKey, (channelCounts.get(chKey) || 0) + 1);
    }
    for (const e of arSorted) {
      if (pickedAr.length >= arTarget) break;
      if (pickedIds.has(e.video.videoId)) continue;
      pickedAr.push(e.video);
      pickedIds.add(e.video.videoId);
    }

    // Completar hasta arTarget locales si faltara alguno
    for (const e of newestAll) {
      if (pickedAr.length >= arTarget) break;
      if (pickedIds.has(e.video.videoId) || intlNewsIds.has(e.video.videoId)) continue;
      pickedAr.push(e.video);
      pickedIds.add(e.video.videoId);
    }

    // Noticias internacionales finales (100 % actualidad primero, luego medios líderes: DW, BBC, CNN, France 24, RTVE)
    const intlRecent7Count = intlPool.filter((x) => (x.video.publishedTs || 0) >= nowMs - 7 * 86_400_000).length;
    const intlSorted = [...intlPool]
      .filter((e) => (intlRecent7Count >= intlTarget ? (e.video.publishedTs || 0) >= nowMs - 7 * 86_400_000 : true))
      .sort((a, b) => {
      const freshA = freshnessBucket(a.video.publishedTs);
      const freshB = freshnessBucket(b.video.publishedTs);
      if (freshB !== freshA) return freshB - freshA;
      const topA = TOP_INTL_OUTLETS_RE.test(a.video.channelName) ? 1 : 0;
      const topB = TOP_INTL_OUTLETS_RE.test(b.video.channelName) ? 1 : 0;
      if (topB !== topA) return topB - topA;
      const diffTs = (b.video.publishedTs || 0) - (a.video.publishedTs || 0);
      if (diffTs !== 0) return diffTs;
      return b.score + b.styleScore - (a.score + a.styleScore);
    });
    const pickedIntl: AtlasDraftVideo[] = [];
    for (const e of intlSorted) {
      if (pickedIntl.length >= intlTarget) break;
      if (pickedIds.has(e.video.videoId)) continue;
      pickedIntl.push(e.video);
      pickedIds.add(e.video.videoId);
    }
    for (const e of newestAll) {
      if (pickedIntl.length >= intlTarget) break;
      if (pickedIds.has(e.video.videoId)) continue;
      pickedIntl.push(e.video);
      pickedIds.add(e.video.videoId);
    }

    const restReserve = newestAll
      .map((e) => e.video)
      .filter((v) => !pickedIds.has(v.videoId));
    orderedFinal = [...pickedAr, ...pickedIntl, ...restReserve];
  } else if (effectiveStyle === 'musica') {
    // Fórmula musical editorial pura (0 % entrevistas / paneles de TV):
    // 50 % Grandes éxitos oficiales + 35 % Conciertos / recitales en vivo + 15 % Lo más visto
    const hitsTarget = Math.max(1, Math.round(targetCount * 0.5));
    const concertTarget = targetCount >= 2 ? Math.max(1, Math.round(targetCount * 0.35)) : 0;
    const popularTarget = Math.max(0, targetCount - hitsTarget - concertTarget);

    const CONCERT_RE = /\b(concierto|recital|en vivo|live at|live in|live from|unplugged|ac[uú]stico|mtv|festival|teatro|estadio|show completo)\b/i;
    const TALK_NOISE_RE = /\b(actualidad|noticia|entrevista|reportaje|charla|mano a mano|podcast|nota|panel|habl[oó]|cont[oó]|pol[eé]mica)\b/i;

    const pickedIds = new Set<string>();
    const pickFrom = (
      candidates: typeof sortedScored,
      limit: number,
      sortFn: (a: (typeof sortedScored)[number], b: (typeof sortedScored)[number]) => number
    ): AtlasDraftVideo[] => {
      const out: AtlasDraftVideo[] = [];
      const ranked = [...candidates]
        .filter((e) => !pickedIds.has(e.video.videoId))
        .sort(sortFn);
      for (const e of ranked) {
        if (out.length >= limit) break;
        pickedIds.add(e.video.videoId);
        out.push(e.video);
      }
      return out;
    };

    const byHitsRank = (a: (typeof sortedScored)[number], b: (typeof sortedScored)[number]) => {
      const aTv = MUSIC_TV_STUDIO_TALK_RE.test(`${a.video.title} ${a.video.channelName}`) ? 1 : 0;
      const bTv = MUSIC_TV_STUDIO_TALK_RE.test(`${b.video.title} ${b.video.channelName}`) ? 1 : 0;
      if (aTv !== bTv) return aTv - bTv;
      const aOfficial = /\b(vevo|official|oficial)\b| - topic$/i.test(a.video.channelName) ? 1 : 0;
      const bOfficial = /\b(vevo|official|oficial)\b| - topic$/i.test(b.video.channelName) ? 1 : 0;
      if (aOfficial !== bOfficial) return bOfficial - aOfficial;
      return (
        (b.video.viewsCount || 0) - (a.video.viewsCount || 0) ||
        b.score + b.styleScore - (a.score + a.styleScore)
      );
    };

    const nonTvMusicPool = sortedScored.filter(
      (e) =>
        !isNonMusicTalkOrInterview(e.video.title, e.video.channelName) &&
        !MUSIC_TV_STUDIO_TALK_RE.test(`${e.video.title} ${e.video.channelName}`) &&
        !TALK_NOISE_RE.test(e.video.title) &&
        !MUSIC_AMATEUR_NOISE_RE.test(`${e.video.title} ${e.video.channelName}`)
    );
    const nonTvIds = new Set(nonTvMusicPool.map((e) => e.video.videoId));
    const nonInterviewFallback = sortedScored.filter(
      (e) => !nonTvIds.has(e.video.videoId) && !isNonMusicTalkOrInterview(e.video.title, e.video.channelName)
    );
    const safeMusicPool =
      nonTvMusicPool.length >= targetCount
        ? nonTvMusicPool
        : nonTvMusicPool.length + nonInterviewFallback.length >= targetCount
          ? [...nonTvMusicPool, ...nonInterviewFallback]
          : [...nonTvMusicPool, ...nonInterviewFallback, ...sortedScored.filter((e) => !nonTvIds.has(e.video.videoId))];

    // 1) 50 % Grandes éxitos (solo música real del artista, ordenado por más vistos / canales oficiales)
    const hitsCandidates = safeMusicPool.filter(
      (e) =>
        (musicHitsIds.has(e.video.videoId) ||
          musicRecentIds.has(e.video.videoId) ||
          MUSIC_POSITIVE_RE.test(`${e.video.title} ${e.video.channelName}`) ||
          /\b(vevo|official|oficial)\b| - topic$/i.test(e.video.channelName)) &&
        !TALK_NOISE_RE.test(e.video.title)
    );
    const pickedHits = pickFrom(hitsCandidates.length > 0 ? hitsCandidates : safeMusicPool, hitsTarget, byHitsRank);

    // 2) 35 % Conciertos y recitales en vivo (cero entrevistas ni paneles de TV)
    const concertCandidates = safeMusicPool.filter(
      (e) => musicConcertIds.has(e.video.videoId) || CONCERT_RE.test(e.video.title)
    );
    const pickedConcerts = pickFrom(
      concertCandidates.length > 0 ? concertCandidates : safeMusicPool,
      concertTarget,
      byHitsRank
    );

    // 3) 15 % Lo más visto del artista (cero entrevistas ni paneles de TV)
    const popularCandidates = safeMusicPool.filter(
      (e) => musicPopularIds.has(e.video.videoId) || (e.video.viewsCount || 0) > 0
    );
    const pickedPopular = pickFrom(
      popularCandidates.length > 0 ? popularCandidates : safeMusicPool,
      popularTarget,
      byHitsRank
    );

    const restReserve = safeMusicPool.map((e) => e.video).filter((v) => !pickedIds.has(v.videoId));
    orderedFinal = [...pickedHits, ...pickedConcerts, ...pickedPopular, ...restReserve];
  } else if (effectiveStyle === 'documental') {
    // Modo Documental Puro (0 % "3 más nuevos" que cuelan notas de noticiero):
    // Priorizar documentales reales (>= 15 min), canales documentales/oficiales y relevancia histórica.
    const longDocs = sortedScored.filter(
      (e) =>
        (e.video.durationSec >= 900 ||
          DOCUMENTARY_POSITIVE_RE.test(`${e.video.title} ${e.video.channelName}`)) &&
        !NEWS_NOTE_NOISE_RE.test(`${e.video.title} ${e.video.channelName}`)
    );
    const longDocIds = new Set(longDocs.map((e) => e.video.videoId));
    const restDocs = sortedScored.filter((e) => !longDocIds.has(e.video.videoId));
    orderedFinal = [...longDocs, ...restDocs].map((e) => e.video);
  } else {
    const workingScored = isFreshFootballTopic
      ? sortedScored.filter(
          (e) => !GAMING_FOOTBALL_NOISE_RE.test(`${e.video.title} ${e.video.channelName}`)
        )
      : sortedScored;
    const effectiveScored = workingScored.length >= Math.min(4, targetCount) ? workingScored : sortedScored;
    const recentCount =
      effectiveStyle === 'noticias' || isFreshFootballTopic ? targetCount : Math.min(3, targetCount);
    // En General/Documental/Tutorial/Música/Fútbol: priorizar canales reconocidos o deportivos oficiales
    const credibleRecent = effectiveScored.filter(
      (e) =>
        (e.video.publishedTs || 0) > 0 &&
        (TOP_AR_OUTLETS_RE.test(e.video.channelName) ||
          TOP_INTL_OUTLETS_RE.test(e.video.channelName) ||
          (isFreshFootballTopic && TOP_SPORTS_OUTLETS_RE.test(e.video.channelName)) ||
          e.video.isVerified ||
          (e.video.viewsCount || 0) >= 5000)
    );
    const recentSource =
      credibleRecent.length >= recentCount
        ? credibleRecent
        : effectiveScored.filter((e) => (e.video.publishedTs || 0) > 0);
    const topRecent = sortByNewest(recentSource)
      .slice(0, recentCount)
      .map((e) => e.video);
    const topRecentIds = new Set(topRecent.map((v) => v.videoId));
    orderedFinal = [
      ...topRecent,
      ...effectiveScored.map((e) => e.video).filter((v) => !topRecentIds.has(v.videoId))
    ];
  }

  // Si es música, filtrar entrevistas/charlas ANTES de armar los 12 finales (para que no recorten la grilla después)
  const musicCleanBase =
    effectiveStyle === 'musica'
      ? orderedFinal.filter((v) => !isNonMusicTalkOrInterview(v.title, v.channelName))
      : orderedFinal;
  const effectiveFinal = deduplicateNearIdenticalTitles(
    musicCleanBase.length >= targetCount ? musicCleanBase : orderedFinal
  );

  // Diversidad editorial de canales: para música o artista/creador puntual permitir hasta 8 temas del canal oficial
  // (así una onda de 12 temas de un artista siempre llega a 12); en noticias/TV multi-medio mantener 2 por canal.
  const isSingleExplicitChannel = multiOutletReq.outlets.length === 1;
  const looksLikeSpecificArtistOrCreator =
    effectiveStyle === 'musica' ||
    (effectiveStyle === 'general' && cleanTopic.trim().split(/\s+/).filter(Boolean).length <= 4);
  const baseMaxPerChannel = effectiveStyle === 'musica' ? 8 : looksLikeSpecificArtistOrCreator ? 6 : 2;
  let diverseFinal = isSingleExplicitChannel
    ? effectiveFinal
    : enforceChannelDiversity(effectiveFinal, baseMaxPerChannel, targetCount);

  // Presencia multiplataforma real (1 Vimeo + 1 Archive.org de rápida reproducción — ya resuelta en paralelo)
  if (effectiveStyle !== 'noticias' && !isSingleExplicitChannel && targetCount >= 6) {
    const mpPicks = await mpPromiseEarly;
    if (mpPicks.length > 0) {
      const existingSet = new Set(diverseFinal.map((v) => v.videoId));
      const freshMp = mpPicks.filter((v) => !existingSet.has(v.videoId));
      if (freshMp.length > 0) {
        const merged = [...diverseFinal];
        if (freshMp[0]) merged.splice(Math.min(3, merged.length), 0, freshMp[0]);
        if (freshMp[1]) merged.splice(Math.min(8, merged.length), 0, freshMp[1]);
        diverseFinal = merged;
      }
    }
  }

  // En música o artista/creador puntual permitir hasta 8 por canal para no recortar la onda de 12 temas
  const effectiveMaxPerChannel = effectiveStyle === 'musica' ? 8 : looksLikeSpecificArtistOrCreator ? 6 : 2;
  // Aplicar Dirección Editorial ATLAS (cero Error 150 conocidos + anti-clickbait + Ritmo de Director)
  const editoriallyCurated = await curateAndSequenceEditorialSignal(diverseFinal, {
    targetCount,
    topic: cleanTopic,
    style: effectiveStyle,
    maxPerChannel: effectiveMaxPerChannel
  });
  const directorFinal = editoriallyCurated.length > 0 ? editoriallyCurated : diverseFinal;

  // Ley Universal de No-Repetición (3 días / 72 h) + cero temas duplicados dentro de la misma onda
  // Si directorFinal quedó corto (< targetCount), también incluir reserva de effectiveFinal/orderedFinal sin duplicar
  const directorIds = new Set(directorFinal.map((v) => v.videoId));
  const fullCandidatePool = [
    ...directorFinal,
    ...effectiveFinal.filter((v) => !directorIds.has(v.videoId))
  ];
  // Sincronizar historial 3 días desde la nube antes de filtrar (máx 700 ms para no frenar)
  await Promise.race([
    syncTodayServedMusicFromCloud().catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, 700))
  ]);
  const served3d = getTodayServedMusicState();
  const unseen3d = fullCandidatePool.filter(
    (v) => !isTrackServedToday(v.videoId, v.title, served3d, v.channelName)
  );
  const seen3dFallback = fullCandidatePool.filter(
    (v) => isTrackServedToday(v.videoId, v.title, served3d, v.channelName)
  );
  const orderedWithNoRepeat = [...unseen3d, ...seen3dFallback];
  const uniquePickedRaw: typeof directorFinal = [];
  const waveIds = new Set<string>();
  const waveTrackKeys = new Set<string>();
  for (const v of orderedWithNoRepeat) {
    if (uniquePickedRaw.length >= targetCount) break;
    if (!v.videoId || waveIds.has(v.videoId)) continue;
    const keys = extractDailyTrackKeys(v.title, v.channelName);
    if (keys.some((k) => waveTrackKeys.has(k))) continue;
    waveIds.add(v.videoId);
    for (const k of keys) waveTrackKeys.add(k);
    uniquePickedRaw.push(v);
  }

  // Armar los bloques con roles editoriales y guardar reserva para el botón "Cambiar"
  const picked = uniquePickedRaw.map((v, idx) => ({
    ...v,
    role: EDITORIAL_ROLES[idx % EDITORIAL_ROLES.length]
  }));
  if (picked.length > 0) {
    recordTodayServedTracks(picked);
  }
  const reservePool = directorFinal.slice(targetCount, targetCount + 20);

  const formattedTopic = titleCaseTopic(cleanTopic);
  const styleSubtitle =
    isArgentinaNews
      ? `Noticias de Argentina de hoy + internacionales sobre ${formattedTopic}, curada por ATLAS.`
      : effectiveStyle === 'noticias'
        ? `Noticias, actualidad y últimas novedades sobre ${formattedTopic}, curada por ATLAS.`
        : effectiveStyle === 'general'
          ? `Selección general de videos, notas y especiales sobre ${formattedTopic}, curada por ATLAS.`
          : effectiveStyle === 'musica'
            ? `Grandes éxitos, conciertos en vivo y lo más visto de ${formattedTopic}, curada por ATLAS.`
            : effectiveStyle === 'pelicula'
              ? `Películas completas y cine sobre ${formattedTopic}, curada por ATLAS.`
              : effectiveStyle === 'tutorial'
                ? `Tutoriales, guías paso a paso y clases prácticas sobre ${formattedTopic}, curada por ATLAS.`
              : `Documentales, análisis y miradas en profundidad sobre ${formattedTopic}, curada por ATLAS.`;

  const slug = cleanTopic
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 28);

  const builtDraft: AtlasDraftSignal = {
    id: `atlas-custom-${slug || 'senal'}-${Date.now().toString(36)}`,
    title: formattedTopic,
    subtitle: styleSubtitle,
    topic: cleanTopic,
    style: effectiveStyle,
    coverVideoId: picked[0].videoId,
    videos: picked,
    reservePool
  };
  writeCachedDraft(draftCacheKey, builtDraft);
  return builtDraft;
}

export function formatTotalDuration(videos: Array<{ durationSec?: number }>): string {
  const totalSec = videos.reduce((acc, v) => acc + Math.max(0, Number(v.durationSec || 420)), 0);
  const totalMin = Math.max(1, Math.round(totalSec / 60));
  const hrs = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hrs <= 0) return `${mins} min`;
  return mins > 0 ? `${hrs} h ${mins} min` : `${hrs} h`;
}

export interface AtlasMultiTopicBlock {
  topic: string;
  percent: number;
  style?: AtlasSignalStyle;
}

/**
 * Construye una señal combinando 2 o 3 bloques temáticos con porcentajes exactos
 * e intercalado proporcional ponderado (weighted round-robin).
 */
export async function buildAtlasMultiTopicDraftSignal(params: {
  blocks: AtlasMultiTopicBlock[];
  totalCount: number;
  defaultStyle?: AtlasSignalStyle;
  onProgress?: (idx: number, label: string) => void;
}): Promise<AtlasDraftSignal | null> {
  const validBlocks = params.blocks
    .map((b) => ({
      topic: b.topic.trim(),
      percent: Math.max(0, Math.round(b.percent)),
      style: b.style || params.defaultStyle || 'general'
    }))
    .filter((b) => b.topic.length >= 2 && b.percent > 0);

  if (validBlocks.length === 0) return null;
  if (validBlocks.length === 1) {
    return buildAtlasDraftSignal({
      topic: validBlocks[0].topic,
      style: validBlocks[0].style,
      count: params.totalCount,
      onProgress: params.onProgress
    });
  }

  const pctSum = validBlocks.reduce((acc, b) => acc + b.percent, 0);
  const totalCount = Math.max(3, Math.min(24, params.totalCount || 9));
  params.onProgress?.(
    0,
    `ATLAS está combinando ${validBlocks.map((b) => `${b.topic} (${Math.round((b.percent / pctSum) * 100)}%)`).join(' + ')}…`
  );

  const drafts = await Promise.all(
    validBlocks.map((b) => {
      const share = b.percent / pctSum;
      const quota = Math.max(2, Math.ceil(share * totalCount) + 2);
      return buildAtlasDraftSignal({
        topic: b.topic,
        style: b.style,
        count: Math.min(18, quota),
        bypassCache: true
      }).catch(() => null);
    })
  );

  const seenIds = new Set<string>();
  const perBlockVideos = drafts.map((d) =>
    (d?.videos || []).filter((v) => {
      if (!v?.videoId || seenIds.has(v.videoId)) return false;
      seenIds.add(v.videoId);
      return true;
    })
  );

  // Intercalado ponderado (weighted round-robin) respetando las proporciones exactas
  const cursors = validBlocks.map(() => 0);
  const accum = validBlocks.map(() => 0);
  const mixed: AtlasDraftVideo[] = [];

  for (let step = 0; step < totalCount; step += 1) {
    let bestIdx = -1;
    let bestVal = -1;
    for (let i = 0; i < validBlocks.length; i += 1) {
      if (cursors[i] >= perBlockVideos[i].length) continue;
      accum[i] += (validBlocks[i].percent / pctSum) * 100;
      if (accum[i] > bestVal) {
        bestVal = accum[i];
        bestIdx = i;
      }
    }
    if (bestIdx < 0) break;
    const picked = perBlockVideos[bestIdx][cursors[bestIdx]];
    cursors[bestIdx] += 1;
    accum[bestIdx] -= 100;
    mixed.push({
      ...picked,
      role: EDITORIAL_ROLES[mixed.length % EDITORIAL_ROLES.length]
    });
  }

  if (mixed.length === 0) return null;

  const combinedTitle = validBlocks.map((b) => b.topic).join(' + ');
  const combinedSubtitle = validBlocks
    .map((b) => `${Math.round((b.percent / pctSum) * 100)}% ${b.topic}`)
    .join(' · ');

  return {
    id: `atlas-mix-${Date.now().toString(36)}`,
    title: combinedTitle,
    subtitle: combinedSubtitle,
    topic: combinedTitle,
    style: validBlocks[0].style,
    coverVideoId: mixed[0].videoId,
    videos: mixed,
    reservePool: [],
    createdAt: new Date().toISOString()
  };
}

/**
 * Busca 1 video de reemplazo verificado para el mismo tema sin repetir ninguno de `excludeVideoIds`.
 */
export async function findReplacementVideoForDraft(params: {
  topic: string;
  style: AtlasSignalStyle;
  excludeVideoIds: string[];
}): Promise<AtlasDraftVideo | null> {
  const excluded = new Set(params.excludeVideoIds);
  const draft = await buildAtlasDraftSignal({
    topic: params.topic,
    style: params.style,
    count: Math.min(18, Math.max(9, params.excludeVideoIds.length + 5)),
    bypassCache: true
  });
  if (!draft || draft.videos.length === 0) return null;
  const fresh = draft.videos.find((v) => !excluded.has(v.videoId));
  return fresh || null;
}

const NON_MUSIC_TALK_OR_INTERVIEW_RE =
  /\b(entrevista|interview|entretien|entrevue|reportaje|charla|mano\s+a\s+mano|podcast|noticiero|informativo|bolet[ií]n|telediario|reacci[oó]n|reaccionando|reaction|reacts?\s+to|escuchando\s+por\s+primera\s+vez|first\s+time\s+hearing|karaoke|tutorial|how\s+to\s+play|guitar\s+lesson|drum\s+lesson|piano\s+lesson|vocal\s+coach|clase\s+de\s+|aprende\s+a\s+|talks?\s+(?:about|with|to|on)|in\s+conversation|conversation\s+with|q\s*&\s*a|documental|documentary|biograf[ií]a|biography|behind\s+the\s+scenes|making\s+of|la\s+historia\s+detr[aá]s|historia\s+del?\s+(?:rock|disco|[aá]lbum|krautrock|jazz|soul|tango|punk|metal|pop)|untold\s+story|story\s+of\b|explained\b|rese[nñ]as?\b|review\b|reviews\b|cr[ií]tica\s+(?:de|del|al)|an[aá]lisis\s+(?:de|del)|opini[oó]n\s+(?:de|sobre)|hablemos\s+de|discograf[ií]a\s+comentada|tier\s+list|ranking\s+de|top\s+\d+\s+(?:discos|[aá]lbumes|bandas|canciones)|curiosidades|theneedledrop|unboxing|programa\s+completo|programa\s+de\s+radio|programa\s+la\s+p[uú]a|especial\s+de\b|habla\s+(?:de|sobre)|cuenta\s+(?:su|la|c[oó]mo)|nota\s+con\b|di[aá]logo\s+con\b|conversaci[oó]n\s+con\b|rtve|radio\s+nacional\s+de\s+espa[ñn]a|rne\b|televisi[oó]n\s+espa[ñn]ola|canal\s+24\s+horas|emisi[oó]n\s+en\s+directo|todo\s+noticias|^tn$|c5n|a24|ln\+|cr[oó]nica|infobae|olga|luzu|vorterix|lam\b|intrusos|bendita|pol[eé]mica|esc[aá]ndalo|black\s+friday\s+.*preview)\b/i;

/**
 * REGLA GLOBAL SOLO MÚSICA: bloquea entrevistas, charlas, podcasts, documentales,
 * reseñas de discos y programas hablados dentro de cualquier señal musical.
 */
export function isNonMusicTalkOrInterview(rawTitle: string, rawChannel = ''): boolean {
  const combined = `${String(rawTitle || '')} ${String(rawChannel || '')}`;
  if (
    /\b(trading|tradings|padel|p[aá]del|world\s+padel\s+tour|mejora\s+tu\s+padel|nutricionista|finanzas|cripto|compuestos\s+podcast|el\s+podcast\s+de|vivir\s+del\s+trading)\b/i.test(
      combined
    )
  ) {
    return true;
  }
  return NON_MUSIC_TALK_OR_INTERVIEW_RE.test(combined);
}

const TRACK_NOISE_RE =
  /\b(official\s*music\s*video|official\s*video|video\s*oficial|official\s*audio|audio\s*oficial|music\s*video|lyric\s*video|lyrics|con\s*letra|letra|remaster(?:ed|izado)?|en\s*vivo|live\s*(?:at|in|from|session|concert|performance)?|hd|4k|hq|full\s*(?:hd|version|song)?|original\s*version|version\s*original|subtitulado|sub\s*espanol|feat\.?|ft\.?|topic|19\d\d|20\d\d)\b/gi;

const GENERIC_TRACK_SEGMENTS = new Set([
  'en vivo',
  'live',
  'live session',
  'full album',
  'album completo',
  'concierto completo',
  'official video',
  'video oficial',
  'tango',
  'tango argentino',
  'musica',
  'session',
  'vinyl',
  'vinilo',
  'remastered'
]);

/**
 * Extrae las claves canónicas de un tema/canción para impedir que dos versiones
 * distintas (en vivo, remasterizada, otro canal u otro videoId) se repitan en la misma señal.
 */
export function extractTrackDedupeKeys(rawTitle: string): string[] {
  const base = String(rawTitle || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)|\[[^\]]*\]|\{[^}]*\}/g, ' ')
    .replace(/[""''«»"']/g, ' ');

  const cleanSegment = (seg: string): string =>
    seg
      .replace(TRACK_NOISE_RE, ' ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const keys = new Set<string>();
  const full = cleanSegment(base);
  if (full.length >= 4 && !GENERIC_TRACK_SEGMENTS.has(full)) {
    keys.add(full);
    // Clave agnóstica al orden ("Artista - Tema" === "Tema - Artista")
    // Nunca agregar segmentos sueltos del artista ("leon gieco", "rolling stones", "fito paez"),
    // porque eliminarían las otras 11 canciones de una onda del mismo artista.
    const sortedBag = full
      .split(' ')
      .filter((w) => w.length >= 3)
      .sort()
      .join(' ');
    if (sortedBag.length >= 6) {
      keys.add(`bag:${sortedBag}`);
    }
  }
  return Array.from(keys);
}

/**
 * REGLA GENERAL YOUAPP TV: nunca se repite el mismo videoId ni el mismo tema/canción
 * (aunque sean distintas versiones, en vivo, remasterizadas o de otro canal) dentro de una señal.
 */
export function dedupeSignalVideosByTrack<T extends { videoId?: string; title?: string }>(
  videos: T[]
): T[] {
  const seenIds = new Set<string>();
  const seenTrackKeys = new Set<string>();
  const seenTokenSets: Array<Set<string>> = [];
  const out: T[] = [];

  for (const v of videos) {
    const vid = String(v.videoId || '').trim();
    if (vid && seenIds.has(vid)) continue;

    const keys = extractTrackDedupeKeys(String(v.title || ''));
    let isDuplicateTrack = false;

    for (const k of keys) {
      if (seenTrackKeys.has(k)) {
        isDuplicateTrack = true;
        break;
      }
    }

    const primaryKey = keys[0] || '';
    const tokens = primaryKey
      .split(' ')
      .filter((w) => w.length >= 3 && !/^(the|and|for|con|por|del|las|los|una|uno|para)$/.test(w));

    if (!isDuplicateTrack && tokens.length >= 3) {
      const tokSet = new Set(tokens);
      for (const prev of seenTokenSets) {
        let overlap = 0;
        for (const t of tokSet) if (prev.has(t)) overlap += 1;
        const ratio = overlap / Math.min(tokSet.size, prev.size);
        if (ratio >= 0.8) {
          isDuplicateTrack = true;
          break;
        }
      }
      if (!isDuplicateTrack) seenTokenSets.push(tokSet);
    }

    if (isDuplicateTrack) continue;

    if (vid) seenIds.add(vid);
    for (const k of keys) seenTrackKeys.add(k);
    out.push(v);
  }

  return out;
}

export function convertAtlasDraftToCustomSignal(
  draft: AtlasDraftSignal,
  customTitle?: string,
  options?: {
    subtitle?: string;
    visibility?: 'public' | 'private';
    autoRefreshLive?: boolean;
    bgMood?: string;
    bgVolume?: number;
    bgVideoId?: string;
  }
): CustomSignal {
  const nowIso = new Date().toISOString();
  const finalTitle = (customTitle || draft.title).trim() || draft.title;
  let offset = 0;

  // Regla general obligatoria: cero videos ni temas repetidos dentro de la misma señal
  // y si es señal de música, 100 % solo música (cero entrevistas, charlas, documentales ni reseñas)
  const rawVideos = draft.videos || [];
  const musicSafeVideos =
    draft.style === 'musica'
      ? rawVideos.filter((v) => !isNonMusicTalkOrInterview(v.title, v.channelName))
      : rawVideos;
  const uniqueVideos = dedupeSignalVideosByTrack(musicSafeVideos.length > 0 ? musicSafeVideos : rawVideos);

  const schedule: ScheduleBlock[] = uniqueVideos.map((v, idx) => {
    const dur = Math.max(60, v.durationSec || 420);
    const prov = v.provider || 'youtube';
    const resolvedVideoUrl =
      prov === 'vimeo'
        ? v.embedUrl || v.watchUrl || `https://player.vimeo.com/video/${v.videoId}`
        : prov === 'archive'
          ? v.embedUrl || v.watchUrl || `https://archive.org/embed/${encodeURIComponent(v.videoId)}`
          : `https://www.youtube.com/watch?v=${v.videoId}`;
    const block: ScheduleBlock = {
      id: `${draft.id}-blk-${idx + 1}`,
      position: idx,
      startOffsetSec: offset,
      durationSec: dur,
      topic: `${finalTitle} · ${EDITORIAL_ROLE_LABELS[v.role] || (idx === 0 ? 'Apertura' : idx === uniqueVideos.length - 1 ? 'Cierre' : 'Selección')}`,
      role: v.role,
      contentItem: {
        id: v.videoId,
        providerId: v.videoId,
        type: 'video',
        provider: prov,
        title: v.title,
        thumbnailUrl: v.thumbnailUrl,
        thumbnail: v.thumbnailUrl,
        videoUrl: resolvedVideoUrl,
        channelName: v.channelName,
        channelTitle: v.channelName,
        channelId: `${prov}-${v.videoId}`,
        durationSec: dur,
        viewCount: v.viewsCount && v.viewsCount > 0 ? v.viewsCount : undefined,
        publishedAt: v.publishedTs && v.publishedTs > 0 ? new Date(v.publishedTs).toISOString() : undefined,
        publishedLabel: v.publishedLabel || undefined,
        djReason: (v as any).djReason || undefined,
        isLive: false,
        isVerified: true
      } as any
    };
    offset += dur;
    return block;
  });

  return {
    id: draft.id,
    name: finalTitle,
    seedVersion: 5,
    prompt: options?.subtitle?.trim() || draft.subtitle,
    visibility: options?.visibility || 'public',
    autoRefreshLive: Boolean(options?.autoRefreshLive),
    lastAutoRefreshAt: options?.autoRefreshLive ? nowIso : undefined,
    bgMood: options?.bgMood && options.bgMood !== 'none' ? options.bgMood : undefined,
    bgVolume: typeof options?.bgVolume === 'number' ? options.bgVolume : 22,
    bgVideoId: options?.bgVideoId && /^[A-Za-z0-9_-]{11}$/.test(options.bgVideoId) ? options.bgVideoId : undefined,
    created_at: nowIso,
    updated_at: nowIso,
    schedule
  } as unknown as CustomSignal;
}

/**
 * Genera una URL pública autocontenida (?sharedSignal=1&t=...&ids=...)
 * para que cualquier amigo que reciba la señal por WhatsApp pueda abrir
 * los 10 videos al instante sin necesitar login ni el localStorage del creador.
 */
function extractCleanYouTubeIdFromBlock(b: ScheduleBlock | null | undefined): string {
  const ci: any = b?.contentItem || {};
  const directCandidates = [ci.providerId, ci.providerContentId, ci.videoId, ci.id];
  for (const raw of directCandidates) {
    const s = String(raw || '').trim().replace(/^yt[-_:]/i, '');
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  }
  const urlCandidates = [ci.videoUrl, ci.playbackUrl, ci.url, ci.thumbnailUrl, ci.thumbnail];
  for (const rawUrl of urlCandidates) {
    const u = String(rawUrl || '').trim();
    if (!u) continue;
    const m = u.match(/(?:[?&]v=|youtu\.be\/|embed\/|shorts\/|\/vi\/)([A-Za-z0-9_-]{11})/);
    if (m?.[1]) return m[1];
  }
  return '';
}

function encodeWaveThoughtsParam(schedule: ScheduleBlock[] = []): string {
  const items: Array<{ p: number; t: string; k: WaveThoughtTemplateId; a: string; s: 0 | 1; d?: string; i?: string }> = [];
  let ytPos = 0;
  for (const blk of schedule) {
    if (isWaveThoughtBlock(blk)) {
      const d = getWaveThoughtData(blk);
      if (d && (d.text || d.photoUrl)) {
        const photoRef = compactWavePhotoRef(d.photoUrl);
        items.push({
          p: ytPos,
          t: (d.text || '').slice(0, 140),
          k: d.template.id,
          a: d.authorName.slice(0, 32),
          s: d.speakWithAntonia ? 1 : 0,
          ...(d.dedicatedTo ? { d: d.dedicatedTo.slice(0, 32) } : {}),
          ...(photoRef ? { i: photoRef } : {})
        });
        if (items.length >= 3) break;
      }
    } else {
      const id = extractCleanYouTubeIdFromBlock(blk);
      if (/^[A-Za-z0-9_-]{11}$/.test(id)) ytPos++;
    }
  }
  if (items.length === 0) return '';
  try {
    const json = JSON.stringify(items);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  } catch {
    return '';
  }
}

function decodeWaveThoughtsParam(
  raw: string | null
): Array<{ p: number; t: string; k: WaveThoughtTemplateId; a: string; s: 0 | 1; d?: string; i?: string }> {
  const clean = String(raw || '').trim();
  if (!clean) return [];
  try {
    const b64 = clean.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
    const bin = atob(b64 + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x) =>
          x &&
          ((typeof x.t === 'string' && x.t.trim().length > 0) ||
            (typeof x.i === 'string' && x.i.trim().length > 0))
      )
      .slice(0, 3)
      .map((x) => ({
        p: Math.max(0, Math.min(20, Number(x.p || 0))),
        t: typeof x.t === 'string' ? x.t.trim().slice(0, 140) : '',
        k: (x.k || 'vinilo') as WaveThoughtTemplateId,
        a: String(x.a || 'Creador YOUAPP').trim().slice(0, 32),
        s: x.s === 0 ? 0 : 1,
        ...(typeof x.d === 'string' && x.d.trim() ? { d: x.d.trim().slice(0, 32) } : {}),
        ...(typeof x.i === 'string' && x.i.trim() ? { i: x.i.trim().slice(0, 220) } : {})
      }));
  } catch {
    return [];
  }
}

export function buildShareableSignalUrl(
  signal: {
    id: string;
    name: string;
    schedule?: ScheduleBlock[];
    bgMood?: string;
    bgVolume?: number;
    bgVideoId?: string;
  },
  opts?: {
    activeBlockId?: string;
    activeVideoId?: string;
  }
): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://youapptv.com';
  const rawIds = (signal.schedule || [])
    .map((b) => extractCleanYouTubeIdFromBlock(b))
    .filter((id) => /^[A-Za-z0-9_-]{11}$/.test(id));
  const activeVid = String(opts?.activeVideoId || '').trim().replace(/^yt[-_:]/i, '');
  const orderedIds: string[] = [];
  if (/^[A-Za-z0-9_-]{11}$/.test(activeVid)) {
    orderedIds.push(activeVid);
  }
  for (const id of rawIds) {
    if (!orderedIds.includes(id)) orderedIds.push(id);
    if (orderedIds.length >= 20) break;
  }
  const ids = orderedIds.slice(0, 20);
  const params = new URLSearchParams();
  params.set('signal', signal.id);
  params.set('sharedSignal', '1');
  if (signal.name) params.set('t', signal.name.slice(0, 80));
  if (ids.length > 0) params.set('ids', ids.join(','));
  const encodedNotes = encodeWaveThoughtsParam(signal.schedule || []);
  if (encodedNotes) params.set('notes', encodedNotes);
  if (signal.bgVideoId && /^[A-Za-z0-9_-]{11}$/.test(signal.bgVideoId)) {
    params.set('bgVid', signal.bgVideoId);
    params.set('bgVol', String(Math.round(signal.bgVolume || 22)));
  } else if (signal.bgMood && signal.bgMood !== 'none') {
    params.set('bg', signal.bgMood);
    params.set('bgVol', String(Math.round(signal.bgVolume || 22)));
  }
  return `${origin}/misenal1?${params.toString().replace(/%2C/gi, ',')}`;
}

/**
 * Reconstruye una señal compartida desde los parámetros ?ids=...&t=... de la URL
 * cuando el receptor no la tiene en su dispositivo.
 */
export function hydrateSharedSignalFromParams(
  searchParams: URLSearchParams
): CustomSignal | null {
  const idsRaw = searchParams.get('ids')?.trim();
  if (!idsRaw) return null;
  const ids = idsRaw
    .split(',')
    .map((x) => x.trim())
    .filter((x) => /^[A-Za-z0-9_-]{11}$/.test(x))
    .slice(0, 20);
  if (ids.length === 0) return null;

  const sigId = searchParams.get('signal')?.trim() || `shared-sig-${ids[0]}`;
  const sigName = searchParams.get('t')?.trim() || 'Señal compartida en YOUAPP';
  const nowIso = new Date().toISOString();
  let offset = 0;

  const schedule: ScheduleBlock[] = ids.map((vid, idx) => {
    const dur = 480;
    const thumb = `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
    const block: ScheduleBlock = {
      id: `${sigId}-sh-${idx + 1}`,
      position: idx,
      startOffsetSec: offset,
      durationSec: dur,
      topic: '',
      role: EDITORIAL_ROLES[idx % EDITORIAL_ROLES.length],
      contentItem: {
        id: vid,
        providerId: vid,
        type: 'video',
        provider: 'youtube',
        title: 'Cargando…',
        thumbnailUrl: thumb,
        thumbnail: thumb,
        videoUrl: `https://www.youtube.com/watch?v=${vid}`,
        channelName: '',
        channelTitle: '',
        channelId: `yt-${vid}`,
        durationSec: dur,
        isLive: false,
        isVerified: true
      } as any
    };
    offset += dur;
    return block;
  });

  // Re-insertar placas "Tu Onda en Escrita" compartidas en su posición exacta entre videos
  const sharedNotes = decodeWaveThoughtsParam(searchParams.get('notes'));
  if (sharedNotes.length > 0) {
    let inserted = 0;
    for (const note of sharedNotes) {
      const idx = Math.max(0, Math.min(schedule.length, note.p + inserted));
      const thoughtBlk = buildWaveThoughtBlock({
        text: note.t,
        templateId: note.k,
        authorName: note.a,
        dedicatedTo: note.d,
        photoUrl: expandWavePhotoRef(note.i),
        speakWithAntonia: note.s === 1,
        position: idx
      });
      schedule.splice(idx, 0, thoughtBlk);
      inserted++;
    }
    schedule.forEach((b, i) => {
      b.position = i;
    });
  }

  return {
    id: sigId,
    name: sigName,
    seedVersion: 5,
    prompt: `Señal compartida en YOUAPP · ${sigName}`,
    visibility: 'public',
    created_at: nowIso,
    updated_at: nowIso,
    schedule,
    __isSharedLink: true
  } as unknown as CustomSignal;
}

/**
 * Hidrata los títulos y nombres de canal/artista reales de una señal compartida por link
 * (1 consulta rápida a `youapp_index` + fallback `oEmbed` de YouTube, 0 cuota API).
 */
export async function hydrateSharedSignalMetadata(signal: CustomSignal): Promise<CustomSignal> {
  const blocks = Array.isArray(signal?.schedule) ? signal.schedule : [];
  const ytIds = Array.from(
    new Set(
      blocks
        .filter((b) => !isWaveThoughtBlock(b))
        .map((b) => extractCleanYouTubeIdFromBlock(b))
        .filter((id) => /^[A-Za-z0-9_-]{11}$/.test(id))
    )
  );
  if (ytIds.length === 0) return signal;

  const metaById = new Map<string, { title: string; author: string; durationSec?: number; description?: string }>();

  // 1) Consulta única ultra rápida a Supabase `youapp_index`
  try {
    const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
    if (base && supabaseAnonKey) {
      const res = await fetch(
        `${base}/rest/v1/youapp_index?select=provider_content_id,title,creator_name,duration_seconds,description&provider=eq.youtube&provider_content_id=in.(${ytIds.join(',')})&limit=${ytIds.length}`,
        {
          headers: {
            apikey: supabaseAnonKey,
            Authorization: `Bearer ${supabaseAnonKey}`,
            Accept: 'application/json'
          },
          signal: AbortSignal.timeout(4500)
        }
      );
      if (res.ok) {
        const rows = await res.json().catch(() => []);
        if (Array.isArray(rows)) {
          for (const r of rows) {
            const vid = String(r?.provider_content_id || '').trim();
            const title = String(r?.title || '').trim();
            if (vid && title) {
              metaById.set(vid, {
                title,
                author: String(r?.creator_name || '').trim(),
                durationSec: Number(r?.duration_seconds || 0) || undefined,
                description: String(r?.description || '').trim() || undefined
              });
            }
          }
        }
      }
    }
  } catch {
    // non-blocking
  }

  // 2) Fallback paralelo vía YouTube oEmbed (0 cuota API) para los IDs no presentes en youapp_index
  const missingIds = ytIds.filter((id) => !metaById.has(id));
  if (missingIds.length > 0) {
    await Promise.all(
      missingIds.slice(0, 18).map(async (vid) => {
        try {
          const r = await fetch(
            `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${vid}`)}&format=json`,
            { signal: AbortSignal.timeout(4000) }
          );
          if (!r.ok) return;
          const d = await r.json().catch(() => null);
          const title = String(d?.title || '').trim();
          const author = String(d?.author_name || '').trim();
          if (title) {
            metaById.set(vid, { title, author });
          }
        } catch {
          // ignore
        }
      })
    );
  }

  if (metaById.size === 0) return signal;

  const nextSchedule = blocks.map((blk) => {
    if (isWaveThoughtBlock(blk)) return blk;
    const vid = extractCleanYouTubeIdFromBlock(blk);
    const found = metaById.get(vid);
    if (!found) return blk;
    const dur = found.durationSec && found.durationSec > 15 ? found.durationSec : blk.durationSec;
    return {
      ...blk,
      durationSec: dur,
      topic: found.author || blk.topic || '',
      contentItem: {
        ...blk.contentItem,
        title: found.title,
        channelName: found.author || (blk.contentItem as any)?.channelName || '',
        channelTitle: found.author || blk.contentItem?.channelTitle || '',
        durationSec: dur,
        ...(found.description ? { description: found.description } : {})
      } as any
    };
  });

  return {
    ...signal,
    schedule: nextSchedule
  };
}

/**
 * Refresca una señal existente con hasta 3 videos nuevos de hoy sin recrearla desde cero.
 * Mantiene el nombre, ID y la cantidad de bloques del usuario.
 */
export async function refreshSignalWithToday(
  signal: CustomSignal
): Promise<{ signal: CustomSignal; addedCount: number } | null> {
  const topic = sanitizeTerm(signal?.name || '');
  if (topic.length < 2) return null;

  const existingSchedule = Array.isArray(signal.schedule) ? signal.schedule : [];
  const existingIds = new Set(
    existingSchedule.map((b) => String(b?.contentItem?.providerId || b?.contentItem?.id || '').trim())
  );

  const detectedStyle: AtlasSignalStyle = /noticia|actualidad|diario/i.test(`${signal.name} ${signal.prompt || ''}`)
    ? 'noticias'
    : /m[uú]sica|rock|jazz|tango|concierto|recital/i.test(`${signal.name} ${signal.prompt || ''}`)
      ? 'musica'
      : /tutorial|curso|gu[ií]a/i.test(`${signal.name} ${signal.prompt || ''}`)
        ? 'tutorial'
        : /documental|historia|biograf/i.test(`${signal.name} ${signal.prompt || ''}`)
          ? 'documental'
          : 'general';

  const draft = await buildAtlasDraftSignal({
    topic,
    style: detectedStyle,
    count: Math.max(6, Math.min(12, existingSchedule.length || 9)),
    bypassCache: true
  });
  if (!draft || draft.videos.length === 0) return null;

  const freshVideos = draft.videos.filter((v) => !existingIds.has(v.videoId)).slice(0, 3);
  if (freshVideos.length === 0) {
    return { signal, addedCount: 0 };
  }

  const nowIso = new Date().toISOString();
  const targetLen = Math.max(existingSchedule.length, freshVideos.length);
  const freshBlocks: ScheduleBlock[] = freshVideos.map((v, idx) => ({
    id: `${signal.id}-fresh-${Date.now().toString(36)}-${idx + 1}`,
    position: idx,
    startOffsetSec: 0,
    durationSec: Math.max(60, v.durationSec || 420),
    topic: `${signal.name} · Hoy`,
    role: EDITORIAL_ROLES[idx % EDITORIAL_ROLES.length],
    contentItem: {
      id: v.videoId,
      providerId: v.videoId,
      type: 'video',
      provider: 'youtube',
      title: v.title,
      thumbnailUrl: v.thumbnailUrl,
      thumbnail: v.thumbnailUrl,
      videoUrl: `https://www.youtube.com/watch?v=${v.videoId}`,
      channelName: v.channelName,
      channelTitle: v.channelName,
      channelId: `yt-${v.videoId}`,
      durationSec: Math.max(60, v.durationSec || 420),
      viewCount: v.viewsCount && v.viewsCount > 0 ? v.viewsCount : undefined,
      publishedAt: v.publishedTs && v.publishedTs > 0 ? new Date(v.publishedTs).toISOString() : undefined,
      publishedLabel: v.publishedLabel || undefined,
      isLive: false,
      isVerified: Boolean(v.isVerified)
    } as any
  }));

  const mergedRaw = [...freshBlocks, ...existingSchedule].slice(0, targetLen);
  let offset = 0;
  const mergedSchedule = mergedRaw.map((blk, idx) => {
    const dur = Math.max(60, blk.durationSec || 420);
    const nextBlk: ScheduleBlock = { ...blk, position: idx, startOffsetSec: offset, durationSec: dur };
    offset += dur;
    return nextBlk;
  });

  return {
    addedCount: freshVideos.length,
    signal: {
      ...signal,
      updated_at: nowIso,
      schedule: mergedSchedule
    } as CustomSignal
  };
}
