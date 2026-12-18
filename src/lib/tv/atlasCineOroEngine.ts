/**
 * ATLAS CINÉFILO V1 — «🎬 Cine Oro · Cinemateca Inteligente» (US$ 0)
 *
 * Selecciona exclusivamente películas y documentales COMPLETOS (>= 42 min) verificados
 * como embebibles en Supabase (`tags @> ['cine-oro']`), equilibrando los 6 ciclos
 * de cinemateca y aplicando anti-repetición estricta diaria.
 */

import { supabase } from '../supabase';
import {
  convertAtlasDraftToCustomSignal,
  type AtlasDraftSignal
} from './atlasSignalBuilder';
import {
  getTodayServedMusicState,
  isTrackServedToday,
  recordTodayServedTracks
} from './dailyServedMusicTracker';
import type { CustomSignal } from './signalTypes';

export const CINE_ORO_CYCLES = [
  { id: 'all', label: 'Todos los Ciclos' },
  { id: 'cine-scifi-filosofico', label: 'Ciencia Ficción & Tarkovski' },
  { id: 'cine-negro-culto', label: 'Cine Negro de Culto' },
  { id: 'cine-maestros-mundiales', label: 'Maestros Mundiales' },
  { id: 'cine-argentino-autor', label: 'Cine Argentino de Autor' },
  { id: 'cine-irani-autor', label: 'Cine de Autor & Irán' },
  { id: 'cine-documentales-oro', label: 'Documentales Imprescindibles' },
  { id: 'cine-actual-2024-2026', label: 'Cine Actual & Festivales (2024–2026)' },
  { id: 'cine-vimeo-autor', label: 'Cortos & Docs de Autor (Vimeo)' }
] as const;

export type CineEpocaId = 'all' | 'estreno' | 'moderna' | 'retro' | 'clasico-oro';

export type CineGeneroId =
  | 'all'
  | 'drama'
  | 'comedia'
  | 'suspenso'
  | 'terror'
  | 'cine-negro'
  | 'western'
  | 'ciencia-ficcion'
  | 'accion'
  | 'documental'
  | 'cortos';

export const CINE_EPOCAS: Array<{ id: CineEpocaId; label: string; years: string; emoji: string }> = [
  { id: 'all', label: 'Todas las épocas', years: 'Mix curado', emoji: '🎬' },
  { id: 'estreno', label: 'Estrenos', years: '2023–2026', emoji: '✨' },
  { id: 'moderna', label: 'Modernas', years: '2000–2022', emoji: '🎥' },
  { id: 'retro', label: 'Retro', years: '1975–1999', emoji: '📼' },
  { id: 'clasico-oro', label: 'Clásicos de Oro', years: 'Antes de 1975', emoji: '🎞️' }
];

export const CINE_GENEROS: Array<{ id: CineGeneroId; label: string; emoji: string }> = [
  { id: 'all', label: 'Todos', emoji: '🍿' },
  { id: 'drama', label: 'Drama', emoji: '🎭' },
  { id: 'suspenso', label: 'Suspenso', emoji: '🕵️' },
  { id: 'comedia', label: 'Comedia', emoji: '😄' },
  { id: 'cine-negro', label: 'Cine Negro', emoji: '🎩' },
  { id: 'western', label: 'Western', emoji: '🤠' },
  { id: 'terror', label: 'Terror', emoji: '👻' },
  { id: 'ciencia-ficcion', label: 'Ciencia Ficción', emoji: '🚀' },
  { id: 'accion', label: 'Acción', emoji: '🔥' },
  { id: 'documental', label: 'Documental', emoji: '🌍' },
  { id: 'cortos', label: 'Cortometrajes', emoji: '⏱️' }
];

export interface CineOroFilterOptions {
  targetCount?: number;
  cycleFilter?: string;
  epoca?: CineEpocaId;
  genero?: CineGeneroId;
}

export interface CineOroSignalResult {
  signal: CustomSignal;
  filmCount: number;
  curatorIntro: string;
}

function normalizeCineText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Detecta intención cinéfila por voz en 0 ms (US$ 0) para enrutar directo al cerebro 18D de Cine Oro.
 * Ejemplos: "poneme una película nueva de suspenso", "un clásico viejo", "cine negro", "un western".
 */
export function parseCineVoiceIntent(rawText: string): CineOroFilterOptions | null {
  const low = normalizeCineText(rawText);
  if (!low) return null;

  const hasMusicOverride =
    /\b(musica|cancion|canciones|banda|disco|recital|tango|cumbia|rock|cuarteto|folklore|jazz|bolero|balada|trap|rap|reggaeton|playlist|tema)\b/.test(
      low
    );
  if (hasMusicOverride) return null;

  const explicitCinemaWord =
    /\b(pelicula|peliculas|peli|pelis|cine|cine oro|cinemateca|film|filme|largometraje|cine negro|film noir|western|spaghetti western)\b/.test(
      low
    );
  const classicOldHint =
    /\b(clasico viejo|clasicos viejos|clasico de oro|clasicos de oro|blanco y negro|cine clasico|pelicula vieja|peliculas viejas|pelicula antigua|peliculas antiguas)\b/.test(
      low
    );

  if (!explicitCinemaWord && !classicOldHint) return null;

  // Si nombra una película o director específico largo (ej: "pelicula el padrino"), dejar que siga búsqueda puntual salvo que sea genérico de época/género
  let epoca: CineEpocaId = 'all';
  if (/\b(estreno|estrenos|nueva|nuevas|nuevo|nuevos|reciente|recientes|actual|actuales|2024|2025|2026|ultimo|ultimos|ultimas)\b/.test(low)) {
    epoca = 'estreno';
  } else if (/\b(moderna|modernas|moderno|modernos|2000|2010|2020|dos mil)\b/.test(low)) {
    epoca = 'moderna';
  } else if (/\b(retro|ochenta|noventa|setenta|70s|80s|90s|anos 80|anos 90|anos 70)\b/.test(low)) {
    epoca = 'retro';
  } else if (
    /\b(clasico|clasicos|clasica|clasicas|vieja|viejas|viejo|viejos|antigua|antiguas|blanco y negro|epoca de oro|de oro|anos 40|anos 50|anos 60|40s|50s|60s)\b/.test(
      low
    ) &&
    !/\bcine oro\b/.test(low)
  ) {
    epoca = 'clasico-oro';
  }

  let genero: CineGeneroId = 'all';
  if (/\b(cine negro|film noir|noir|policial negro)\b/.test(low)) {
    genero = 'cine-negro';
  } else if (/\b(suspenso|thriller|misterio|intriga|policial)\b/.test(low)) {
    genero = 'suspenso';
  } else if (/\b(comedia|comica|comicas|humor|reir|divertida|divertidas)\b/.test(low)) {
    genero = 'comedia';
  } else if (/\b(terror|miedo|horror|asustar)\b/.test(low)) {
    genero = 'terror';
  } else if (/\b(western|vaqueros|oeste|far west)\b/.test(low)) {
    genero = 'western';
  } else if (/\b(ciencia ficcion|sci fi|scifi|espacio|futurista)\b/.test(low)) {
    genero = 'ciencia-ficcion';
  } else if (/\b(accion|aventura|belica|guerra)\b/.test(low)) {
    genero = 'accion';
  } else if (/\b(documental|documentales)\b/.test(low)) {
    genero = 'documental';
  } else if (/\b(corto|cortos|cortometraje|cortometrajes|omeleto)\b/.test(low)) {
    genero = 'cortos';
  } else if (/\b(drama|dramatica|dramaticas|emotiva)\b/.test(low)) {
    genero = 'drama';
  }

  // Solo interceptar si pidió Cine Oro / genérico de película / época / género (no un título puntual como "pelicula titanic")
  const genericWords = new Set([
    'poneme', 'pone', 'pon', 'quiero', 'ver', 'una', 'un', 'unas', 'unos', 'la', 'el', 'las', 'los',
    'de', 'del', 'en', 'con', 'para', 'por', 'favor', 'me', 'das', 'dame', 'arma', 'armame', 'abri', 'abrir',
    'pelicula', 'peliculas', 'peli', 'pelis', 'cine', 'oro', 'cinemateca', 'film', 'filme', 'completa', 'completas',
    'buena', 'buenas', 'buen', 'bueno', 'mejor', 'mejores', 'espanol', 'castellano', 'subtitulada', 'subtituladas',
    'estreno', 'estrenos', 'nueva', 'nuevas', 'nuevo', 'nuevos', 'reciente', 'recientes', 'actual', 'actuales',
    'moderna', 'modernas', 'moderno', 'modernos', 'retro', 'clasico', 'clasicos', 'clasica', 'clasicas',
    'vieja', 'viejas', 'viejo', 'viejos', 'antigua', 'antiguas', 'blanco', 'y', 'negro', 'noir',
    'suspenso', 'thriller', 'misterio', 'intriga', 'policial', 'comedia', 'comica', 'humor', 'divertida',
    'terror', 'miedo', 'horror', 'western', 'vaqueros', 'oeste', 'ciencia', 'ficcion', 'scifi', 'sci', 'fi',
    'accion', 'aventura', 'guerra', 'documental', 'documentales', 'drama', 'dramatica', 'corto', 'cortos', 'cortometraje', 'cortometrajes', 'omeleto', 'anos', '40', '50', '60', '70', '80', '90', '2000', '2024', '2025', '2026'
  ]);
  const tokens = low.split(' ').filter(Boolean);
  const nonGenericTokens = tokens.filter((t) => !genericWords.has(t));

  if (nonGenericTokens.length > 0) {
    // Probablemente pidió un título o director específico ("pelicula de darín", "pelicula el padrino")
    return null;
  }

  return { epoca, genero };
}

const SPANISH_EXPLICIT_RE =
  /(\bespa[ñn]ol\b|\blatino\b|\bcastellano\b|\bsubtitulad[ao]s?\b|\bsub\.?\s*esp(?:a[ñn]ol)?\b|\bpel[ií]cula\b|\bdocumental\b|\bcine\s+argentino\b|\bcompleta\b|\bcompleto\b|[áéíóúñ¿¡])/i;

const SPANISH_COMMON_WORDS_RE =
  /\b(el|la|los|las|una|unos|unas|del|por|para|con|sin|entre|sobre|hacia|desde|cuando|todo|todos|vida|amor|noche|tiempo|mundo|historia|muerte|hombre|mujer|ciudad|casa|guerra|sangre|silencio|sombra|secreto|destino|camino|verdad|fuego|tierra|cielo)\b/i;

const FOREIGN_UNTRANSLATED_RE =
  /(\bfull\s+(?:hindi|english|drama|action|horror|comedy|thriller|sci-?fi|family|romance|western|christmas|free)?\s*movie\b|\bmovie\s+for\s+free\b|\bfree\s+movie\b|\bbollywood\b|\bhindi\s+(?:4k\s+|hd\s+)?movie\b|\bportuguese\s+subtitles\b|\benglish\s+subtitles\b|\bsubtitles\s+in\s+english\b|\bdubbed\s+in\s+hindi\b|\bfrench\s+film\b|\bgerman\s+film\b)/i;

const PURE_ENGLISH_WORDS_RE =
  /\b(the|and|with|from|of|for|his|her|their|who|when|where|what|how|why|movie|film|story|girl|boy|mother|father|daughter|son|christmas|intern|diary|dealer|streets|behind|save|black|hole|years|manual)\b/gi;

/**
 * Filtro estricto de idioma español / subtituladas en español para Cine Oro y MiTV Cine (US$ 0).
 * Descarta películas en inglés, hindi o portugués sin traducir.
 */
export function isSpanishOrSubtitledFilm(row: {
  title?: string | null;
  creator_name?: string | null;
  language?: string | null;
  tags?: string[] | null;
}): boolean {
  const title = String(row.title || '').trim();
  const creator = String(row.creator_name || '').trim();
  const combined = `${title} ${creator}`;
  const hasExplicitSpanish = SPANISH_EXPLICIT_RE.test(combined);

  // Rechazo duro de títulos extranjeros sin doblaje ni subtítulos en español
  if (FOREIGN_UNTRANSLATED_RE.test(combined) && !/\b(espa[ñn]ol|latino|castellano|sub\.?\s*esp|subtitulad)/i.test(combined)) {
    return false;
  }

  if (hasExplicitSpanish) return true;
  if (String(row.language || '').toLowerCase().startsWith('es')) return true;

  const enMatches = title.match(PURE_ENGLISH_WORDS_RE) || [];
  if (enMatches.length >= 2 && !SPANISH_COMMON_WORDS_RE.test(title)) {
    return false;
  }

  return SPANISH_COMMON_WORDS_RE.test(combined);
}

interface CineIndexRow {
  video_id: string;
  provider?: string | null;
  title?: string | null;
  creator_name?: string | null;
  language?: string | null;
  duration_seconds?: number | null;
  thumbnail_url?: string | null;
  embed_url?: string | null;
  canonical_url?: string | null;
  tags?: string[] | null;
  views?: number | null;
  description?: string | null;
}

function extractReleaseYearFromTags(tags: string[]): string | null {
  for (const t of tags) {
    const m = /^anio:(\d{4})$/.exec(t);
    if (m) return m[1];
  }
  return null;
}

const SHORT_FILM_CHANNEL_RE = /\b(omeleto|alter|dust|short\s+of\s+the\s+week|cgmeetup|gobelins)\b/i;

function isValidCine18dRow(r: CineIndexRow, mode: 'feature' | 'short'): boolean {
  const tags = Array.isArray(r.tags) ? r.tags : [];
  // 1) Escudo anti-spam 18D (excluye resúmenes, trailers y clickbait detectados por IA)
  if (tags.includes('cine-spam') || tags.includes('indice:spam')) return false;

  // 2) Idioma verificado (18D o heurística)
  const has18dLangOk =
    tags.includes('cine-idioma:espanol') || tags.includes('cine-idioma:subtitulada-es');
  if (tags.includes('cine-idioma:otro') && !has18dLangOk) return false;
  if (!has18dLangOk && !isSpanishOrSubtitledFilm(r)) return false;

  // 3) Duración real: largometraje completo (>= 50 min) vs cortometraje (3–49 min)
  const dur = Number(r.duration_seconds || 0);
  const creator = String(r.creator_name || '');
  if (mode === 'short') {
    return dur >= 180 && dur < 3000;
  }

  // En modo película completa: bloquear cortos y canales de cortometrajes (Omeleto, Alter, Dust...)
  if (SHORT_FILM_CHANNEL_RE.test(creator)) return false;
  if (r.provider === 'vimeo') return dur >= 2400;
  return dur >= 3000;
}

async function fetchCinePool(opts: {
  cycleFilter?: string;
  epoca?: CineEpocaId;
  genero?: CineGeneroId;
}): Promise<CineIndexRow[]> {
  const isShortMode = opts.genero === 'cortos' || opts.cycleFilter === 'cine-vimeo-autor';

  const buildQuery = (
    baseTag: 'cine-oro' | 'cine-diamante' | 'pelicula-espanol',
    maxRows: number
  ) => {
    let q = supabase
      .from('youapp_index')
      .select(
        'video_id,provider,title,creator_name,language,duration_seconds,thumbnail_url,embed_url,canonical_url,tags,views,description'
      )
      .contains('tags', [baseTag])
      .eq('embeddable', true)
      .limit(maxRows);

    if (opts.cycleFilter && opts.cycleFilter !== 'all') {
      q = q.contains('tags', [opts.cycleFilter]);
    }
    if (opts.epoca && opts.epoca !== 'all') {
      q = q.contains('tags', [`cine-epoca:${opts.epoca}`]);
    }
    if (opts.genero && opts.genero !== 'all' && opts.genero !== 'cortos') {
      q = q.contains('tags', [`cine-genero:${opts.genero}`]);
    }
    if (baseTag === 'pelicula-espanol') {
      q = q.contains('tags', ['cine-18d:v1']);
    }
    return q;
  };

  const hasFilters = Boolean(
    (opts.cycleFilter && opts.cycleFilter !== 'all') ||
      (opts.epoca && opts.epoca !== 'all') ||
      (opts.genero && opts.genero !== 'all' && opts.genero !== 'cortos')
  );

  // Consultamos en paralelo: cine-oro (contrato canónico) + cine-diamante + pelicula-espanol (18D limpio)
  const [oroRes, diaRes, espRes] = await Promise.all([
    hasFilters
      ? buildQuery('cine-oro', 280)
      : supabase
          .from('youapp_index')
          .select(
            'video_id,provider,title,creator_name,language,duration_seconds,thumbnail_url,embed_url,canonical_url,tags,views,description'
          )
          .contains('tags', ['cine-oro'])
          .eq('embeddable', true)
          .limit(320),
    buildQuery('cine-diamante', 220),
    isShortMode ? Promise.resolve({ data: [], error: null }) : buildQuery('pelicula-espanol', 320)
  ]);

  const combined: CineIndexRow[] = [];
  const seenIds = new Set<string>();
  for (const res of [diaRes, espRes, oroRes]) {
    if (!res.error && Array.isArray(res.data)) {
      for (const row of res.data as CineIndexRow[]) {
        const vid = String(row.video_id || '').trim();
        if (vid && !seenIds.has(vid)) {
          seenIds.add(vid);
          combined.push(row);
        }
      }
    }
  }

  return combined.filter((r) => isValidCine18dRow(r, isShortMode ? 'short' : 'feature'));
}

export async function buildCineOroSignal(
  targetCountOrOpts: number | CineOroFilterOptions = 10,
  cycleFilterArg?: string
): Promise<CineOroSignalResult | null> {
  try {
    const opts: CineOroFilterOptions =
      typeof targetCountOrOpts === 'number'
        ? { targetCount: targetCountOrOpts, cycleFilter: cycleFilterArg }
        : targetCountOrOpts || {};

    const targetCount = opts.targetCount ?? 10;
    const cycleFilter = opts.cycleFilter;
    let activeEpoca: CineEpocaId = opts.epoca || 'all';
    let activeGenero: CineGeneroId = opts.genero || 'all';

    let data = await fetchCinePool({ cycleFilter, epoca: activeEpoca, genero: activeGenero });

    // Respaldo elegante si la combinación exacta (ej: estreno + western) tiene menos de 3 títulos
    if (data.length < 3 && activeEpoca !== 'all' && activeGenero !== 'all') {
      const byGenero = await fetchCinePool({ cycleFilter, epoca: 'all', genero: activeGenero });
      if (byGenero.length >= 3) {
        data = byGenero;
        activeEpoca = 'all';
      } else {
        const byEpoca = await fetchCinePool({ cycleFilter, epoca: activeEpoca, genero: 'all' });
        if (byEpoca.length >= 3) {
          data = byEpoca;
          activeGenero = 'all';
        }
      }
    }

    if (data.length === 0 && (activeEpoca !== 'all' || activeGenero !== 'all' || cycleFilter)) {
      data = await fetchCinePool({});
      activeEpoca = 'all';
      activeGenero = 'all';
    }

    if (data.length === 0) return null;

    const todayServed = getTodayServedMusicState();

    // Priorizar películas ya entendidas en 18D (cine-18d:v1 / cine-diamante) con shuffle interno
    const curated18d = data
      .filter((r) => Array.isArray(r.tags) && r.tags.includes('cine-18d:v1'))
      .sort(() => Math.random() - 0.5);
    const others = data
      .filter((r) => !Array.isArray(r.tags) || !r.tags.includes('cine-18d:v1'))
      .sort(() => Math.random() - 0.5);
    const shuffled = [...curated18d, ...others];

    // Intercalar equitativamente entre ciclos cuando es vista general
    let basePool = shuffled;
    if (activeEpoca === 'all' && activeGenero === 'all' && (!cycleFilter || cycleFilter === 'all')) {
      const cycleTags = CINE_ORO_CYCLES.map((c) => c.id).filter((id) => id !== 'all');
      const buckets = cycleTags.map((tag) =>
        shuffled.filter((r) => Array.isArray(r.tags) && r.tags.includes(tag))
      );
      const maxLen = Math.max(...buckets.map((b) => b.length), 0);
      const interleaved: CineIndexRow[] = [];
      const seen = new Set<string>();
      for (let i = 0; i < maxLen; i += 1) {
        for (const b of buckets) {
          const item = b[i];
          const vid = item?.video_id ? String(item.video_id) : '';
          if (item && vid && !seen.has(vid)) {
            seen.add(vid);
            interleaved.push(item);
          }
        }
      }
      if (interleaved.length >= 4) basePool = interleaved;
    }

    // Anti-repetición estricta diaria
    const freshToday = basePool.filter(
      (r) => !isTrackServedToday(String(r.video_id), String(r.title || ''), todayServed)
    );
    const ordered =
      freshToday.length >= Math.min(4, basePool.length)
        ? [
            ...freshToday,
            ...basePool.filter((r) =>
              isTrackServedToday(String(r.video_id), String(r.title || ''), todayServed)
            )
          ]
        : basePool;

    // Diversidad por canal (máx. 2 películas del mismo canal en la grilla)
    const picked: CineIndexRow[] = [];
    const chCount = new Map<string, number>();
    for (const row of ordered) {
      if (picked.length >= targetCount) break;
      const chKey = String(row.creator_name || 'unknown').toLowerCase().trim();
      const used = chCount.get(chKey) || 0;
      if (used >= 2) continue;
      chCount.set(chKey, used + 1);
      picked.push(row);
    }
    if (picked.length < targetCount) {
      const pickedIds = new Set(picked.map((p) => String(p.video_id)));
      for (const row of ordered) {
        if (picked.length >= targetCount) break;
        if (!pickedIds.has(String(row.video_id))) {
          picked.push(row);
        }
      }
    }
    const finalVideos: AtlasDraftSignal['videos'] = picked.map((row, idx) => {
      const vid = String(row.video_id).trim();
      const prov: 'youtube' | 'vimeo' = row.provider === 'vimeo' ? 'vimeo' : 'youtube';
      const tags = Array.isArray(row.tags) ? row.tags : [];
      const rawTitle = String(row.title || 'Obra de Cinemateca').trim();
      const releaseYear = extractReleaseYearFromTags(tags);
      const displayTitle =
        releaseYear && !rawTitle.includes(releaseYear)
          ? `${rawTitle} (${releaseYear})`
          : rawTitle;

      return {
        videoId: vid,
        provider: prov,
        embedUrl:
          prov === 'vimeo'
            ? String(row.embed_url || `https://player.vimeo.com/video/${vid}`)
            : undefined,
        watchUrl:
          prov === 'vimeo'
            ? String(row.canonical_url || `https://vimeo.com/${vid}`)
            : undefined,
        title: displayTitle,
        channelName: String(row.creator_name || 'Cinemateca ATLAS').trim(),
        thumbnailUrl: String(
          row.thumbnail_url ||
            (prov === 'youtube' ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : '')
        ),
        durationSec: Math.max(
          prov === 'vimeo' ? 180 : 420,
          Number(row.duration_seconds || 5400)
        ),
        role: idx === 0 ? 'opening' : idx === picked.length - 1 ? 'close' : 'explainer'
      };
    });

    recordTodayServedTracks(finalVideos);

    const epocaMeta = CINE_EPOCAS.find((e) => e.id === activeEpoca);
    const generoMeta = CINE_GENEROS.find((g) => g.id === activeGenero);
    const cycleMeta = CINE_ORO_CYCLES.find((c) => c.id === cycleFilter);

    const labelParts: string[] = [];
    if (generoMeta && generoMeta.id !== 'all') labelParts.push(generoMeta.label);
    if (epocaMeta && epocaMeta.id !== 'all') labelParts.push(epocaMeta.label);
    if (labelParts.length === 0 && cycleMeta && cycleMeta.id !== 'all') {
      labelParts.push(cycleMeta.label);
    }

    const title =
      labelParts.length > 0
        ? `🎬 Cine Oro · ${labelParts.join(' · ')}`
        : '🎬 Cine Oro · Cinemateca ATLAS';
    const subtitle =
      labelParts.length > 0
        ? `Curaduría 18D (${labelParts.join(' · ')}) · Obras completas verificadas`
        : 'Películas y documentales completos verificados · Curaduría 18D ATLAS';

    const draftStub: AtlasDraftSignal = {
      id: `atlas-cine-oro-${Date.now()}`,
      title,
      subtitle,
      topic: title,
      style: 'pelicula',
      coverVideoId: finalVideos[0].videoId,
      videos: finalVideos,
      reservePool: []
    };

    const signal = convertAtlasDraftToCustomSignal(draftStub, title, {
      subtitle,
      visibility: 'public'
    });

    const filterSpoken =
      labelParts.length > 0 ? ` de ${labelParts.join(' ')}` : '';
    return {
      signal,
      filmCount: finalVideos.length,
      curatorIntro: `Abriendo Cine Oro${filterSpoken}: arranca ${finalVideos[0].title}.`
    };
  } catch {
    return null;
  }
}
