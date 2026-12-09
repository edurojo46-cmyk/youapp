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

export const ALLOWED_REPEATER_PODCAST_TOPICS = [
  'podcast-historia',
  'podcast-ciencia',
  'podcast-salud',
  'podcast-bienestar'
] as const;

export type RepeaterPodcastTopic = (typeof ALLOWED_REPEATER_PODCAST_TOPICS)[number];

const TOPIC_LABELS: Record<RepeaterPodcastTopic, string> = {
  'podcast-historia': 'Historia',
  'podcast-ciencia': 'Ciencia',
  'podcast-salud': 'Salud',
  'podcast-bienestar': 'Bienestar'
};

function getPodcastTopicLabel(tags: string[]): string {
  for (const t of ALLOWED_REPEATER_PODCAST_TOPICS) {
    if (tags.includes(t)) return TOPIC_LABELS[t];
  }
  return 'Historia y Ciencia';
}

function inferPreferredTopics(contextText: string): RepeaterPodcastTopic[] {
  const s = contextText
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const preferred: RepeaterPodcastTopic[] = [];
  if (/\b(historia|clasic|tango|folklore|argentin|brasil|vintage|vinilo|archivo|retro|60|70|80)\b/.test(s)) {
    preferred.push('podcast-historia');
  }
  if (/\b(ambient|electronic|instrumental|jazz|espacial|estudio|concentr|focus|ciencia)\b/.test(s)) {
    preferred.push('podcast-ciencia');
  }
  if (/\b(chill|calma|relax|lento|acustic|noche|mañana|despertar|yoga|medit|bienestar|soul)\b/.test(s)) {
    preferred.push('podcast-bienestar', 'podcast-salud');
  }
  if (preferred.length === 0) {
    return [...ALLOWED_REPEATER_PODCAST_TOPICS];
  }
  return Array.from(new Set(preferred));
}

async function fetchPodcastOroPool(
  allowedTopics: readonly RepeaterPodcastTopic[] = ALLOWED_REPEATER_PODCAST_TOPICS
): Promise<PodcastIndexRow[]> {
  const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
  if (!base || !supabaseAnonKey || allowedTopics.length === 0) return [];
  const topicSet = new Set<string>(allowedTopics);
  const ovParam = encodeURIComponent(`{${allowedTopics.join(',')}}`);
  try {
    const res = await fetch(
      `${base}/rest/v1/youapp_index?select=video_id,title,creator_name,thumbnail_url,duration_seconds,views,published_at,tags&tags=cs.%7Bpodcast-oro%7D&tags=ov.${ovParam}&embeddable=eq.true&order=views.desc.nullslast&limit=150`,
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
    if (!Array.isArray(rows)) return [];
    // Filtro estricto: SOLO Historia, Ciencia, Salud o Bienestar
    return rows.filter(
      (r) =>
        r?.video_id &&
        r?.title &&
        Array.isArray(r.tags) &&
        r.tags.some((t: string) => topicSet.has(String(t)))
    );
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
    allowedTopics?: readonly RepeaterPodcastTopic[];
  }
): Promise<T[]> {
  const interval = Math.max(8, options?.interval ?? 12);
  const allowedTopics =
    options?.allowedTopics && options.allowedTopics.length > 0
      ? options.allowedTopics
      : ALLOWED_REPEATER_PODCAST_TOPICS;

  if (!isRepeaterPodcast12x1Enabled() || !Array.isArray(blocks) || blocks.length < interval) {
    return blocks;
  }

  // Si ya tiene bloques de repetidora podcast insertados, no duplicar
  if (blocks.some((b) => String(b?.role || '') === 'repeater_podcast' || String(b?.id || '').startsWith('repeater-podcast-'))) {
    return blocks;
  }

  const slotsNeeded = Math.min(3, Math.floor(blocks.length / interval));
  if (slotsNeeded <= 0) return blocks;

  const pool = await fetchPodcastOroPool(allowedTopics);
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
  const preferredTopics = inferPreferredTopics(contextStr);

  // Puntuar dentro de los 4 pilares permitidos (Historia, Ciencia, Salud, Bienestar) + duración ideal (7-22 min) + frescura diaria
  const scored = pool
    .filter((p) => p.video_id && !existingIds.has(p.video_id))
    .map((p) => {
      const tags = Array.isArray(p.tags) ? p.tags.map(String) : [];
      let score = Math.random() * 18;
      for (const pref of preferredTopics) {
        if (tags.includes(pref)) score += 20;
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
  const usedTopics = new Set<string>();
  for (const item of scored) {
    if (chosen.length >= slotsNeeded) break;
    const ch = String(item.row.creator_name || '').toLowerCase();
    const rowTags = Array.isArray(item.row.tags) ? item.row.tags.map(String) : [];
    const topicLbl = getPodcastTopicLabel(rowTags);
    if (ch && usedChannels.has(ch) && scored.length > slotsNeeded * 2) continue;
    if (usedTopics.has(topicLbl) && scored.length > slotsNeeded * 3) continue;
    if (ch) usedChannels.add(ch);
    usedTopics.add(topicLbl);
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

    // Después de cada 12 temas musicales, intercalar 1 bloque Repetidora Podcast (Historia / Ciencia / Salud / Bienestar)
    if ((i + 1) % interval === 0 && podcastCursor < chosen.length) {
      const pod = chosen[podcastCursor++];
      const podDur = Number(pod.duration_seconds || 900);
      const podMins = Math.max(1, Math.round(podDur / 60));
      const podTopic = getPodcastTopicLabel(Array.isArray(pod.tags) ? pod.tags.map(String) : []);
      const podBlock = {
        id: `repeater-podcast-${pod.video_id}-${podcastCursor}`,
        position: out.length,
        startOffsetSec: offsetSec,
        durationSec: podDur,
        role: 'repeater_podcast',
        editorialNote: `🎙️ REPETIDORA · ${podTopic} (${podMins} min) — ${pod.creator_name || 'Podcast Oro'}`,
        editorialSource: pod.creator_name || `Repetidora ${podTopic}`,
        contentItem: {
          id: pod.video_id,
          provider: 'youtube',
          providerId: pod.video_id,
          title: pod.title,
          channelTitle: pod.creator_name || `Repetidora ${podTopic}`,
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
