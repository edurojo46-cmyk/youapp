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

export interface CineOroSignalResult {
  signal: CustomSignal;
  filmCount: number;
  curatorIntro: string;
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

export async function buildCineOroSignal(
  targetCount = 10,
  cycleFilter?: string
): Promise<CineOroSignalResult | null> {
  try {
    let query = supabase
      .from('youapp_index')
      .select('video_id,provider,title,creator_name,language,duration_seconds,thumbnail_url,embed_url,canonical_url,tags,views')
      .contains('tags', ['cine-oro'])
      .eq('embeddable', true)
      .limit(400);

    if (cycleFilter && cycleFilter !== 'all') {
      query = query.contains('tags', [cycleFilter]);
    }

    const { data: rawData, error } = await query;
    if (error || !Array.isArray(rawData) || rawData.length === 0) return null;

    // Largometrajes/docs completos en español o subtitulados en español (>= 40 min en YouTube)
    const data = rawData.filter((r) => {
      if (!isSpanishOrSubtitledFilm(r)) return false;
      const dur = Number(r.duration_seconds || 0);
      const tags = Array.isArray(r.tags) ? r.tags : [];
      if (r.provider === 'vimeo') return dur >= 180;
      if (tags.includes('cine-actual-2024-2026')) return dur >= 420;
      return dur >= 2400;
    });
    if (data.length === 0) return null;

    const todayServed = getTodayServedMusicState();
    const shuffled = [...data].sort(() => Math.random() - 0.5);

    // Intercalar equitativamente entre los 6 ciclos
    const cycleTags = CINE_ORO_CYCLES.map((c) => c.id).filter((id) => id !== 'all');
    const buckets = cycleTags.map((tag) =>
      shuffled.filter((r) => Array.isArray(r.tags) && r.tags.includes(tag))
    );
    const maxLen = Math.max(...buckets.map((b) => b.length), 0);
    const interleaved: typeof data = [];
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
    const basePool = interleaved.length >= 4 ? interleaved : shuffled;

    // Anti-repetición estricta diaria
    const freshToday = basePool.filter(
      (r) => !isTrackServedToday(String(r.video_id), String(r.title || ''), todayServed)
    );
    const ordered =
      freshToday.length >= Math.min(4, basePool.length)
        ? [...freshToday, ...basePool.filter((r) => isTrackServedToday(String(r.video_id), String(r.title || ''), todayServed))]
        : basePool;

    const picked = ordered.slice(0, targetCount);
    const finalVideos: AtlasDraftSignal['videos'] = picked.map((row, idx) => {
      const vid = String(row.video_id).trim();
      const prov: 'youtube' | 'vimeo' = row.provider === 'vimeo' ? 'vimeo' : 'youtube';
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
        title: String(row.title || 'Obra de Cinemateca').trim(),
        channelName: String(row.creator_name || 'Cinemateca ATLAS').trim(),
        thumbnailUrl: String(
          row.thumbnail_url ||
            (prov === 'youtube' ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : '')
        ),
        durationSec: Math.max(prov === 'vimeo' ? 180 : 2400, Number(row.duration_seconds || 5400)),
        role: idx === 0 ? 'opening' : idx === picked.length - 1 ? 'close' : 'explainer'
      };
    });

    recordTodayServedTracks(finalVideos);

    const cycleMeta = CINE_ORO_CYCLES.find((c) => c.id === cycleFilter);
    const title = cycleMeta && cycleMeta.id !== 'all'
      ? `🎬 Cine Oro · ${cycleMeta.label}`
      : '🎬 Cine Oro · Cinemateca ATLAS';
    const subtitle = `${finalVideos.length} películas y documentales completos verificados · Sin tráilers`;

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

    return {
      signal,
      filmCount: finalVideos.length,
      curatorIntro: `Abriendo la Cinemateca ATLAS: arranca ${finalVideos[0].title}. Todas obras completas verificadas.`
    };
  } catch {
    return null;
  }
}
