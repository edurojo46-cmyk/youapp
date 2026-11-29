// ============================================================================
// ATLAS SIGNAL BUILDER (US$ 0 · 0 Cuota API)
// - A partir de cualquier tema escrito por el usuario, busca videos reales
//   embebibles en Supabase `youapp_index` y complementa con búsqueda pública
//   (`searchYouTubeVideos`) si hace falta.
// - Ordena 10 videos en secuencia editorial (Apertura -> Contexto -> Desarrollo
//   -> Profundidad -> Cierre) y conserva un pool de reserva para intercambiar
//   cualquier bloque en 1 toque.
// ============================================================================

import { supabase } from '../supabase';
import { searchYouTubeVideos } from '../youtubeChannelSearch';
import { getActiveCountryProfile } from '../geo/userCountry';
import { isVideoMarkedUnplayable } from '../player/videoResilience';
import type { CustomSignal, ScheduleBlock } from './signalTypes';

export type AtlasSignalStyle = 'general' | 'noticias' | 'documental' | 'tutorial' | 'musica';

export interface AtlasDraftVideo {
  videoId: string;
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

function hasWholeWord(hayNorm: string, word: string, allowOneCharTypo = false): boolean {
  if (!word) return false;
  if (new RegExp(`(?:^|\\s)${escapeRegExp(word)}(?:\\s|$)`).test(hayNorm)) return true;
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
  }
  // Tolerancia de 1 letra faltante al final en temas compuestos (ej. "river plat" -> "river plate"),
  // excluyendo palabras ambiguas como "papa".
  if (allowOneCharTypo && word.length >= 4 && word !== 'papa') {
    if (new RegExp(`(?:^|\\s)${escapeRegExp(word)}[a-z](?:\\s|$)`).test(hayNorm)) return true;
  }
  return false;
}

/**
 * Compuerta semántica estricta (evita cruces como "papa francisco" -> "papas fritas" o "San Francisco").
 * Exige frase exacta o coincidencia de palabra completa de TODOS los términos núcleo.
 */
function scoreTopicMatch(title: string, channelName: string, topic: string): number {
  const hay = normSemantic(`${title} ${channelName}`);
  const qNorm = normSemantic(topic);
  if (!hay || !qNorm) return 0;

  let score = 0;
  if (new RegExp(`(?:^|\\s)${escapeRegExp(qNorm)}(?:\\s|$)`).test(hay)) {
    score += 120;
  }

  const tokens = extractKeywords(topic);
  if (tokens.length === 0) return score;

  const allowTypo = tokens.length >= 2;
  let hits = 0;
  for (const tok of tokens) {
    if (hasWholeWord(hay, tok, allowTypo)) {
      hits += 1;
      score += 40;
    } else if (tok.length >= 6 && hay.includes(tok)) {
      hits += 1;
      score += 30;
    }
  }

  // Para 1-3 palabras clave (ej. "papa francisco"), exigir 100% de coincidencia;
  // para frases largas (4+ palabras), exigir al menos 75%.
  const minRatio = tokens.length <= 3 ? 1 : 0.75;
  if (hits / tokens.length < minRatio) return 0;

  return score;
}

async function queryYouAppIndexStrict(
  phrase: string,
  tokens: string[],
  limit = 35
): Promise<AtlasDraftVideo[]> {
  const cleanPhrase = sanitizeTerm(phrase);
  if (cleanPhrase.length < 2) return [];
  try {
    // 1. Primero buscar frase exacta en título o creador
    let req = supabase
      .from('youapp_index')
      .select('video_id,title,creator_name,thumbnail_url,duration_seconds,embeddable,published_at')
      .eq('provider', 'youtube');

    if (tokens.length >= 2) {
      // Encadenar AND para cada palabra núcleo (nunca buscar "papa" suelto)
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
}

const DOCUMENTARY_POSITIVE_RE =
  /\b(documental|documentary|biografia|biografía|historia completa|especial|pelicula|película|archivo|dw documental|national geographic|natgeo|history|bbc|rtve|canal encuentro|encuentro|vida y obra|retrato)\b/i;

const NEWS_NOTE_NOISE_RE =
  /\b(nota|entrevista|noticiero|ultimo momento|último momento|urgente|movil|móvil|en vivo|live|debate|panel|opinion|opinión|reaccion|reacción|resumen del dia|resumen del día|telenoche|telefe noticias|tn en vivo|c5n|a24|ln\+|canal 26|cronica tv|crónica tv|america tv|américa tv|diario|editorial|columnista|hablo|habló|dijo|respondio|respondió|cruzo|cruzó|polemica|polémica)\b/i;

const MUSIC_POSITIVE_RE =
  /\b(official music video|official video|official audio|remastered|vevo|musica|música|concierto|recital|unplugged|acoustic|acustico|acústico|live session|live at|live from|album|álbum|full album|greatest hits|song|cancion|canción|symphony|sinfonia|sinfonía)\b/i;

const MUSIC_AMATEUR_NOISE_RE =
  /\b(cover|karaoke|reaction|reaccion|reacción|guitar lesson|drum cover|piano cover|bass cover|vocal coach|reacts to|lyrics only|instrumental version)\b/i;

const TUTORIAL_POSITIVE_RE =
  /\b(tutorial|curso|paso a paso|como hacer|cómo hacer|guia|guía|aprender|explicado|clase|clases|tips|trucos|desde cero|principiantes|receta|manual|taller|leccion|lección)\b/i;

const AR_NEWS_SIGNAL_RE =
  /\b(argentina|buenos aires|caba|rosario|cordoba|córdoba|mendoza|tn|todo noticias|c5n|el destape|eldestape|destape|a24|ln\+|la nacion|la nación|telefe|telenoche|eltrece|el trece|cronica|crónica|america tv|américa tv|canal 26|tv publica|tv pública|infobae|clarin|clarín|radio mitre|radio 10|radio rivadavia|urbana play|perfil|ambito|ámbito|tyc sports|espn argentina|milei|afa|congreso argentino)\b/i;

const TOP_AR_OUTLETS_RE =
  /\b(todo noticias|^tn$|tn\b|c5n|el destape|eldestape|destape|infobae|clarin|clarín|ln\+|la nacion|la nación|a24|telefe noticias|telefe|telenoche|eltrece|el trece|cronica tv|crónica tv|cronica|crónica|america tv|américa tv|canal 26|radio mitre|radio 10|radio rivadavia|urbana play|tv publica|tv pública|perfil)\b/i;

const TOP_INTL_OUTLETS_RE =
  /\b(dw español|dw noticias|bbc news mundo|bbc mundo|bbc news|cnn en español|cnn|france 24|rtve noticias|rtve|euronews|el pais|el país|telemundo noticias|telemundo|univision|ntn24|vatican news)\b/i;

const INTL_NEWS_SIGNAL_RE =
  /\b(internacional|mundo|world|global|dw español|dw noticias|bbc mundo|bbc news|cnn en español|cnn|france 24|rtve|euronews|el pais|el país|telemundo|univision|ntn24|vatican news|europa|estados unidos|eeuu|china|rusia|ucrania|medio oriente|latinoamerica|latinoamérica|espana|españa|mexico|méxico)\b/i;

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
  if (/\b(vevo|official|oficial)\b| - topic$/i.test(video.channelName)) bonus += 35;
  if (qNorm && chNorm && (chNorm === qNorm || chNorm === `${qNorm}vevo` || chNorm === `${qNorm} official` || chNorm === `${qNorm} topic`)) {
    bonus += 75;
  }
  return bonus;
}

function scoreStyleFit(video: AtlasDraftVideo, style: AtlasSignalStyle, topic: string): number {
  const hay = `${video.title} ${video.channelName}`;
  const popBonus = scorePopularityAndAuthority(video, topic);
  if (style === 'noticias') {
    let bonus = popBonus;
    if (TOP_AR_OUTLETS_RE.test(video.channelName)) bonus += 125;
    if (NEWS_NOTE_NOISE_RE.test(hay)) bonus += 85;
    if ((video.publishedTs || 0) > Date.now() - 14 * 86_400_000) bonus += 90;
    else if ((video.publishedTs || 0) > Date.now() - 60 * 86_400_000) bonus += 40;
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
    if (MUSIC_POSITIVE_RE.test(hay)) bonus += 85;
    if (NEWS_NOTE_NOISE_RE.test(hay)) bonus -= 90;
    if (MUSIC_AMATEUR_NOISE_RE.test(hay)) bonus -= 100;
    return bonus;
  }
  return popBonus;
}

export async function buildAtlasDraftSignal(opts: {
  topic: string;
  style: AtlasSignalStyle;
  count?: number;
  onProgress?: (stepIndex: number, label: string) => void;
}): Promise<AtlasDraftSignal | null> {
  const cleanTopic = sanitizeTerm(opts.topic);
  if (cleanTopic.length < 2) return null;

  const targetCount = opts.count ?? 10;
  const keywords = extractKeywords(cleanTopic);

  opts.onProgress?.(0, `Buscando videos reales sobre «${cleanTopic}» en ATLAS…`);

  const scoredPool: Array<{ video: AtlasDraftVideo; score: number; styleScore: number }> = [];
  const seen = new Set<string>();
  const pushSemanticUnique = (items: AtlasDraftVideo[]) => {
    for (const it of items) {
      if (seen.has(it.videoId)) continue;
      const rel = scoreTopicMatch(it.title, it.channelName, cleanTopic);
      if (rel <= 0) continue; // Compuerta semántica estricta: descarta falsos positivos
      const styleScore = scoreStyleFit(it, opts.style, cleanTopic);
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

  // 1. Consulta semántica estricta en `youapp_index` (US$ 0)
  // Si el usuario eligió "Documental" o "Tutorial", buscar primero combinando con ese formato
  const [styleIndexRows, baseIndexRows] = await Promise.all([
    opts.style === 'documental'
      ? queryYouAppIndexStrict(`${cleanTopic} documental`, [...keywords, 'documental'], 35)
      : opts.style === 'tutorial'
        ? queryYouAppIndexStrict(`${cleanTopic} tutorial`, [...keywords, 'tutorial'], 35)
        : Promise.resolve([]),
    queryYouAppIndexStrict(cleanTopic, keywords, 45)
  ]);
  pushSemanticUnique(styleIndexRows);
  pushSemanticUnique(baseIndexRows);

  // Contar cuántos candidatos realmente encajan con el estilo (en Documental/Tutorial/Música, priorizar calidad)
  const strongStyleCount = scoredPool.filter((x) =>
    opts.style === 'documental' || opts.style === 'tutorial' || opts.style === 'musica'
      ? x.styleScore >= 40
      : true
  ).length;

  const activeCountry = getActiveCountryProfile();
  const isArgentinaNews = opts.style === 'noticias' && activeCountry.code === 'AR';
  const arLocalIds = new Set<string>();
  const intlNewsIds = new Set<string>();

  // 2. Búsqueda pública YouTube (0 cuota): SIEMPRE traer actualidad ("hoy") para garantizar
  // que los 3 primeros videos sean realmente lo más reciente, más los populares del estilo elegido.
  const styleQuerySuffix =
    opts.style === 'noticias'
      ? isArgentinaNews
        ? 'noticias argentina hoy'
        : 'noticias hoy'
      : opts.style === 'documental'
        ? 'documental'
        : opts.style === 'tutorial'
          ? 'tutorial paso a paso'
          : opts.style === 'musica'
            ? 'official music video'
            : '';
  opts.onProgress?.(
    1,
    isArgentinaNews
      ? 'Buscando 8 noticias de Argentina de hoy + 2 internacionales…'
      : opts.style === 'noticias'
        ? 'Buscando noticias de hoy y últimas novedades verificadas…'
        : opts.style === 'documental'
          ? 'Buscando lo más actual y documentales verificados…'
          : opts.style === 'tutorial'
            ? 'Buscando tutoriales recientes y guías paso a paso…'
            : opts.style === 'musica'
              ? 'Buscando lo último y los videos oficiales más populares…'
              : 'Buscando lo más actual y relevante para tu señal…'
  );
  try {
    const recentQuery =
      opts.style === 'musica'
        ? `${cleanTopic} 2026`
        : isArgentinaNews
          ? `${cleanTopic} argentina ultimo momento`
          : opts.style === 'noticias'
            ? `${cleanTopic} ultimo momento`
            : `${cleanTopic} hoy`;
    const recentPromise = searchYouTubeVideos(recentQuery, 20);
    const shouldFetchMain =
      strongStyleCount < targetCount + 4 || opts.style === 'musica' || opts.style === 'noticias';
    const ytQuery = styleQuerySuffix ? `${cleanTopic} ${styleQuerySuffix}` : cleanTopic;
    const primaryPromise = shouldFetchMain ? searchYouTubeVideos(ytQuery, 30) : Promise.resolve([]);
    const secondaryPromise =
      opts.style === 'musica'
        ? searchYouTubeVideos(`${cleanTopic} live concert`, 20)
        : isArgentinaNews
          ? searchYouTubeVideos(`${cleanTopic} noticias internacionales mundo hoy`, 16)
          : Promise.resolve([]);
    const outletsPromise = isArgentinaNews
      ? Promise.all([
          searchYouTubeVideos(`${cleanTopic} TN`, 8),
          searchYouTubeVideos(`${cleanTopic} C5N`, 8),
          searchYouTubeVideos(`${cleanTopic} Clarin`, 8),
          searchYouTubeVideos(`${cleanTopic} Infobae`, 8),
          searchYouTubeVideos(`${cleanTopic} El Destape`, 8)
        ]).then((groups) => groups.flat())
      : Promise.resolve([]);
    const [recentItems, webItems, secondaryItems, outletItems] = await Promise.all([
      recentPromise,
      primaryPromise,
      secondaryPromise,
      outletsPromise
    ]);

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
    // En Noticias Argentina: si la consulta específica internacional devolvió < 2 que pasen
    // el filtro del tema exacto, complementar con noticias internacionales del día
    if (isArgentinaNews) {
      const intlMatchedCount = scoredPool.filter(
        (e) => intlNewsIds.has(e.video.videoId) || INTL_NEWS_SIGNAL_RE.test(`${e.video.title} ${e.video.channelName}`)
      ).length;
      if (intlMatchedCount < 2) {
        const worldNewsItems = await searchYouTubeVideos('noticias internacionales hoy mundo', 10);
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
    // Si aún faltan para completar exactamente 10 videos reales, hacer búsquedas complementarias sin cuota
    if (scoredPool.length < targetCount) {
      const extraQueries =
        opts.style === 'musica'
          ? [`${cleanTopic} greatest hits`, `${cleanTopic} songs`]
          : opts.style === 'documental'
            ? [`${cleanTopic} historia`, `${cleanTopic} especial`]
            : opts.style === 'tutorial'
              ? [`${cleanTopic} guia`, `${cleanTopic} curso`]
              : [`${cleanTopic} completo`, `${cleanTopic} especial`];
      for (const extraQ of extraQueries) {
        if (scoredPool.length >= targetCount + 2) break;
        const extraItems = await searchYouTubeVideos(extraQ, 26);
        pushSemanticUnique(
          extraItems
            .filter((v) => isCleanCandidate(v.videoId, v.title))
            .map(mapWebVideo)
        );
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
      if (opts.style === 'tutorial') return a.video.durationSec - b.video.durationSec;
      if (opts.style === 'documental') return b.video.durationSec - a.video.durationSec;
      return 0;
    });

  // 3. En modo Documental: priorizar siempre los sin ruido de noticiero, pero si son menos de 10,
  // completar los huecos hasta llegar a 10 con los mejores restantes de scoredPool (nunca cortar en 6-8 si hay 10).
  let sortedScored: typeof scoredPool;
  if (opts.style === 'documental') {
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
  const sorted = sortedScored.map((entry) => entry.video);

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
  if (isArgentinaNews && targetCount >= 3) {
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

    // Priorizar medios argentinos líderes (TN, C5N, Infobae, Clarín, El Destape, LN+, A24, Telefe, Crónica, Mitre)
    // diversificando (máximo 2 por mismo medio en primera pasada) para tener variedad real.
    const arSorted = [...arPool].sort((a, b) => {
      const topA = TOP_AR_OUTLETS_RE.test(a.video.channelName) ? 1 : 0;
      const topB = TOP_AR_OUTLETS_RE.test(b.video.channelName) ? 1 : 0;
      if (topB !== topA) return topB - topA;
      const diffTs = (b.video.publishedTs || 0) - (a.video.publishedTs || 0);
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

    // Noticias internacionales finales (priorizando medios internacionales líderes: DW, BBC, CNN, France 24, RTVE, etc.)
    const intlSorted = [...intlPool].sort((a, b) => {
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
  } else {
    const recentCount = opts.style === 'noticias' ? targetCount : Math.min(3, targetCount);
    // En General/Documental/Tutorial/Música: para los 3 primeros más actuales, preferir canales
    // reconocidos (medios líderes, canales verificados o >= 5.000 vistas) para no subir canales
    // desconocidos por encima de fuentes serias.
    const credibleRecent = sortedScored.filter(
      (e) =>
        (e.video.publishedTs || 0) > 0 &&
        (TOP_AR_OUTLETS_RE.test(e.video.channelName) ||
          TOP_INTL_OUTLETS_RE.test(e.video.channelName) ||
          e.video.isVerified ||
          (e.video.viewsCount || 0) >= 5000)
    );
    const recentSource = credibleRecent.length >= recentCount ? credibleRecent : sortedScored.filter((e) => (e.video.publishedTs || 0) > 0);
    const topRecent = sortByNewest(recentSource)
      .slice(0, recentCount)
      .map((e) => e.video);
    const topRecentIds = new Set(topRecent.map((v) => v.videoId));
    orderedFinal = [...topRecent, ...sorted.filter((v) => !topRecentIds.has(v.videoId))];
  }

  // Quitar títulos casi idénticos (misma noticia/video repetido) preservando el mejor rankeado
  const dedupedFinal = deduplicateNearIdenticalTitles(orderedFinal);
  const effectiveFinal = dedupedFinal.length >= Math.min(targetCount, 3) ? dedupedFinal : orderedFinal;

  // Armar los bloques con roles editoriales y guardar reserva para el botón "Cambiar"
  const picked = effectiveFinal.slice(0, targetCount).map((v, idx) => ({
    ...v,
    role: EDITORIAL_ROLES[idx % EDITORIAL_ROLES.length]
  }));
  const reservePool = effectiveFinal.slice(targetCount, targetCount + 20);

  const formattedTopic = titleCaseTopic(cleanTopic);
  const styleSubtitle =
    isArgentinaNews
      ? `8 noticias de Argentina de hoy + 2 internacionales sobre ${formattedTopic}, curada por ATLAS.`
      : opts.style === 'noticias'
        ? `Noticias, actualidad y últimas novedades sobre ${formattedTopic}, curada por ATLAS.`
        : opts.style === 'general'
        ? `Selección general de videos, notas y especiales sobre ${formattedTopic}, curada por ATLAS.`
        : opts.style === 'musica'
          ? `Sesión musical y escenas en vivo de ${formattedTopic}, curada por ATLAS.`
          : opts.style === 'tutorial'
            ? `Tutoriales, guías paso a paso y clases prácticas sobre ${formattedTopic}, curada por ATLAS.`
            : `Documentales, análisis y miradas en profundidad sobre ${formattedTopic}, curada por ATLAS.`;

  const slug = cleanTopic
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 28);

  return {
    id: `atlas-custom-${slug || 'senal'}-${Date.now().toString(36)}`,
    title: formattedTopic,
    subtitle: styleSubtitle,
    topic: cleanTopic,
    style: opts.style,
    coverVideoId: picked[0].videoId,
    videos: picked,
    reservePool
  };
}

export function convertAtlasDraftToCustomSignal(
  draft: AtlasDraftSignal,
  customTitle?: string
): CustomSignal {
  const nowIso = new Date().toISOString();
  const finalTitle = (customTitle || draft.title).trim() || draft.title;
  let offset = 0;

  const schedule: ScheduleBlock[] = draft.videos.map((v, idx) => {
    const dur = Math.max(60, v.durationSec || 420);
    const block: ScheduleBlock = {
      id: `${draft.id}-blk-${idx + 1}`,
      position: idx,
      startOffsetSec: offset,
      durationSec: dur,
      topic: `${finalTitle} · ${EDITORIAL_ROLE_LABELS[v.role]}`,
      role: v.role,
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
        durationSec: dur,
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
    prompt: draft.subtitle,
    visibility: 'public',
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
export function buildShareableSignalUrl(signal: {
  id: string;
  name: string;
  schedule?: ScheduleBlock[];
}): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://youapptv.com';
  const ids = (signal.schedule || [])
    .map((b) => String(b?.contentItem?.providerId || b?.contentItem?.id || '').trim())
    .filter((id) => /^[A-Za-z0-9_-]{11}$/.test(id))
    .slice(0, 12);
  const params = new URLSearchParams();
  params.set('signal', signal.id);
  params.set('sharedSignal', '1');
  if (signal.name) params.set('t', signal.name.slice(0, 80));
  if (ids.length > 0) params.set('ids', ids.join(','));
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
    .slice(0, 15);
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
      topic: `${sigName} · #${idx + 1}`,
      role: EDITORIAL_ROLES[idx % EDITORIAL_ROLES.length],
      contentItem: {
        id: vid,
        providerId: vid,
        type: 'video',
        provider: 'youtube',
        title: `${sigName} · Video ${idx + 1}`,
        thumbnailUrl: thumb,
        thumbnail: thumb,
        videoUrl: `https://www.youtube.com/watch?v=${vid}`,
        channelName: sigName,
        channelTitle: sigName,
        channelId: `yt-${vid}`,
        durationSec: dur,
        isLive: false,
        isVerified: true
      } as any
    };
    offset += dur;
    return block;
  });

  return {
    id: sigId,
    name: sigName,
    seedVersion: 5,
    prompt: `Señal compartida en YOUAPP · ${sigName}`,
    visibility: 'public',
    created_at: nowIso,
    updated_at: nowIso,
    schedule
  } as unknown as CustomSignal;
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
    count: Math.max(6, Math.min(12, existingSchedule.length || 9))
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
