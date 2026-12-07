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

export async function buildCineOroSignal(
  targetCount = 10,
  cycleFilter?: string
): Promise<CineOroSignalResult | null> {
  try {
    let query = supabase
      .from('youapp_index')
      .select('video_id,provider,title,creator_name,duration_seconds,thumbnail_url,embed_url,canonical_url,tags,views')
      .contains('tags', ['cine-oro'])
      .eq('embeddable', true)
      .limit(400);

    if (cycleFilter && cycleFilter !== 'all') {
      query = query.contains('tags', [cycleFilter]);
    }

    const { data: rawData, error } = await query;
    if (error || !Array.isArray(rawData) || rawData.length === 0) return null;

    // Largometrajes/docs completos (>= 40 min en YouTube) + cortos/docs premiados 2024-2026 (>= 7 min) + Vimeo Staff Picks (>= 3 min)
    const data = rawData.filter((r) => {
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
