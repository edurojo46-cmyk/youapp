/**
 * ATLAS 12+1 Repetidora Podcast Bridge (US$ 0)
 * Intercala 1 episodio/entrevista curada de la bóveda `podcast-oro` (preferentemente 7-22 min)
 * después de cada 12 temas musicales, dando a las señales ritmo de radio real con Repetidora afín.
 */
import { supabaseAnonKey, supabaseUrl } from '../supabase';
import { getTodayServedMusicState, recordTodayServedTracks } from './dailyServedMusicTracker';

const STORAGE_KEY = 'youapp_repeater_podcast_12_1_v1';

export function isRepeaterPodcast12x1Enabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setRepeaterPodcast12x1Enabled(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

interface PodcastIndexRow {
  video_id: string;
  title: string;
  creator_name?: string | null;
  thumbnail_url?: string | null;
  duration_seconds?: number | null;
  views?: number | null;
  published_at?: string | null;
  tags?: string[] | null;
}

function inferAffinityTags(contextText: string): string[] {
  const s = contextText
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const wanted: string[] = [];
  if (/\b(brasil|bossa|samba|mpb|caetano|jobim|gilberto|elis|milton|chico|djavan)\b/.test(s)) {
    wanted.push('brasil-culto', 'podcast-musica');
  }
  if (/\b(argentin|rock nacional|charly|spinetta|cerati|soda|fito|calamaro|redondos|folklore|tango|rioplatense|drexler|sabina)\b/.test(s)) {
    wanted.push('oro-argentina', 'podcast-rock-ar', 'podcast-musica');
  }
  if (/\b(jazz|soul|blues|funk|miles|coltrane|aretha|stevie|nina simone|erykah|amy winehouse)\b/.test(s)) {
    wanted.push('oro-jazz', 'oro-soul', 'podcast-musica');
  }
  if (/\b(cine|pelicula|film|documental|historia)\b/.test(s)) {
    wanted.push('podcast-cine', 'podcast-historia', 'podcast-cultura');
  }
  if (wanted.length === 0) {
    wanted.push('podcast-musica', 'podcast-cultura', 'podcast-streaming');
  }
  return Array.from(new Set(wanted));
}

async function fetchPodcastOroPool(): Promise<PodcastIndexRow[]> {
  const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
  if (!base || !supabaseAnonKey) return [];
  try {
    const res = await fetch(
      `${base}/rest/v1/youapp_index?select=video_id,title,creator_name,thumbnail_url,duration_seconds,views,published_at,tags&tags=cs.%7Bpodcast-oro%7D&embeddable=eq.true&order=views.desc.nullslast&limit=120`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          Accept: 'application/json'
        },
        signal: AbortSignal.timeout(2800)
      }
    );
    if (!res.ok) return [];
    const rows = await res.json().catch(() => []);
    return Array.isArray(rows) ? rows.filter((r) => r?.video_id && r?.title) : [];
  } catch {
    return [];
  }
}

export async function interleaveRepeaterPodcasts12x1<T extends Record<string, any>>(
  blocks: T[],
  options?: {
    signalName?: string;
    prompt?: string;
    interval?: number;
  }
): Promise<T[]> {
  const interval = Math.max(8, options?.interval ?? 12);
  if (!isRepeaterPodcast12x1Enabled() || !Array.isArray(blocks) || blocks.length < interval) {
    return blocks;
  }

  // Si ya tiene bloques de repetidora podcast insertados, no duplicar
  if (blocks.some((b) => String(b?.role || '') === 'repeater_podcast' || String(b?.id || '').startsWith('repeater-podcast-'))) {
    return blocks;
  }

  const slotsNeeded = Math.min(3, Math.floor(blocks.length / interval));
  if (slotsNeeded <= 0) return blocks;

  const pool = await fetchPodcastOroPool();
  if (pool.length === 0) return blocks;

  const existingIds = new Set(
    blocks.map((b) => String(b?.contentItem?.providerId || b?.contentItem?.id || ''))
  );
  const servedToday = getTodayServedMusicState().videoIds;
  const contextStr = [
    options?.signalName || '',
    options?.prompt || '',
    ...blocks.slice(0, 6).map((b) => String(b?.contentItem?.title || ''))
  ].join(' ');
  const affinityTags = inferAffinityTags(contextStr);

  // Puntuar por afinidad temática + duración ideal (7-22 min) + frescura diaria
  const scored = pool
    .filter((p) => p.video_id && !existingIds.has(p.video_id))
    .map((p) => {
      const tags = Array.isArray(p.tags) ? p.tags.map(String) : [];
      let score = Math.random() * 14; // variedad natural en cada sesión
      for (const aff of affinityTags) {
        if (tags.includes(aff)) score += 28;
      }
      const dur = Number(p.duration_seconds || 0);
      if (dur >= 420 && dur <= 1320) score += 22; // 7-22 min sweet spot 12+1
      else if (dur > 1320 && dur <= 2400) score += 8;
      if (!servedToday.has(p.video_id)) score += 35;
      return { row: p, score };
    })
    .sort((a, b) => b.score - a.score);

  const chosen: PodcastIndexRow[] = [];
  const usedChannels = new Set<string>();
  for (const item of scored) {
    if (chosen.length >= slotsNeeded) break;
    const ch = String(item.row.creator_name || '').toLowerCase();
    if (ch && usedChannels.has(ch) && scored.length > slotsNeeded * 2) continue;
    if (ch) usedChannels.add(ch);
    chosen.push(item.row);
  }

  if (chosen.length === 0) return blocks;

  recordTodayServedTracks(chosen.map((c) => ({ video_id: c.video_id, title: c.title })));

  const out: T[] = [];
  let podcastCursor = 0;
  let offsetSec = 0;

  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];
    const dur = Number(blk?.durationSec || blk?.contentItem?.durationSec || 240);
    out.push({
      ...blk,
      position: out.length,
      startOffsetSec: offsetSec
    });
    offsetSec += dur;

    // Después de cada 12 temas musicales, intercalar 1 bloque Repetidora Podcast afín
    if ((i + 1) % interval === 0 && podcastCursor < chosen.length) {
      const pod = chosen[podcastCursor++];
      const podDur = Number(pod.duration_seconds || 900);
      const podMins = Math.max(1, Math.round(podDur / 60));
      const podBlock = {
        id: `repeater-podcast-${pod.video_id}-${podcastCursor}`,
        position: out.length,
        startOffsetSec: offsetSec,
        durationSec: podDur,
        role: 'repeater_podcast',
        editorialNote: `🎙️ REPETIDORA · Podcast afín (${podMins} min) — ${pod.creator_name || 'Podcast Oro'}`,
        editorialSource: pod.creator_name || 'Repetidora Podcast Oro',
        contentItem: {
          id: pod.video_id,
          provider: 'youtube',
          providerId: pod.video_id,
          title: pod.title,
          channelTitle: pod.creator_name || 'Repetidora Podcast Oro',
          thumbnailUrl: pod.thumbnail_url || `https://i.ytimg.com/vi/${pod.video_id}/hqdefault.jpg`,
          durationSec: podDur,
          views: Number(pod.views || 0) || undefined,
          publishedAt: pod.published_at || undefined
        }
      } as unknown as T;
      out.push(podBlock);
      offsetSec += podDur;
    }
  }

  return out;
}
