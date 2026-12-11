/**
 * ATLAS LIVE INTELLIGENCE V1 (US$ 0 · 0 IA en vivo)
 *
 * 1) Oído Vivo en Tiempo Real (`adaptUpcomingWaveBlocks`):
 *    - Detecta señales reales mientras escuchás una Onda (2 skips rápidos < 20s o tema escuchado/guardado).
 *    - Pivotea silenciosamente los bloques futuros (sin cortar el video actual) respetando
 *      la Ley de 3 días sin repetir y el Puente de Generaciones y Países.
 *
 * 2) Saltos Inteligentes por Voz (`parseAtlasSmartJumpCommand` + `executeAtlasSmartJump`):
 *    - «Más tranqui / más suave» -> energía 1–2
 *    - «Más arriba / más ritmo / fiesta» -> energía 4–5
 *    - «Llevame 20 años atrás / a los 70 / a los 80 / más nuevo» -> salto de década
 *    - «Cómo suena esto en Brasil / Japón / Francia / Italia...» -> salto de país
 *    - «Contame la historia de este tema» -> abre relato de Antonia (desde atlas_video_summaries)
 */

import { supabaseAnonKey, supabaseUrl } from '../supabase';
import {
  extractDailyTrackKeys,
  getTodayServedMusicState,
  isTrackServedToday,
  recordTodayServedTracks,
  syncTodayServedMusicFromCloud
} from './dailyServedMusicTracker';
import { selectWithGenerationalCountryBridge } from './generationalBridgeSequencer';
import { isNonMusicTalkOrInterview } from './atlasSignalBuilder';
import { interleaveRepeaterPodcasts12x1 } from './podcastRepeaterBridge';
import { searchYouTubeVideos } from '../youtubeChannelSearch';
import type { CustomSignal, ScheduleBlock } from './signalTypes';

export type AtlasSmartJumpIntent =
  | { kind: 'energy'; direction: 'up' | 'down' }
  | { kind: 'time_jump'; decadeTag: string; decadeLabel: string }
  | { kind: 'country_jump'; countryTag: string; countryLabel: string; flag: string }
  | { kind: 'story' };

const COUNTRY_VOICE_MAP: Array<{ re: RegExp; tag: string; label: string; flag: string }> = [
  { re: /\b(argentina|argentin[oa]s?)\b/i, tag: 'pais:argentina', label: 'Argentina', flag: '🇦🇷' },
  { re: /\b(brasil|brasile[ñn][oa]s?)\b/i, tag: 'pais:brasil', label: 'Brasil', flag: '🇧🇷' },
  { re: /\b(francia|franc[eé]s(?:a|es)?)\b/i, tag: 'pais:francia', label: 'Francia', flag: '🇫🇷' },
  { re: /\b(japon|jap[oó]n|japon[eé]s(?:a|es)?)\b/i, tag: 'pais:japon', label: 'Japón', flag: '🇯🇵' },
  { re: /\b(italia|italian[oa]s?)\b/i, tag: 'pais:italia', label: 'Italia', flag: '🇮🇹' },
  { re: /\b(espana|espa[ñn]a|espa[ñn]ol(?:a|es)?)\b/i, tag: 'pais:espana', label: 'España', flag: '🇪🇸' },
  { re: /\b(mexico|m[eé]xico|mexican[oa]s?)\b/i, tag: 'pais:mexico', label: 'México', flag: '🇲🇽' },
  { re: /\b(inglaterra|reino unido|brit[aá]nic[oa]s?|uk)\b/i, tag: 'pais:uk', label: 'Reino Unido', flag: '🇬🇧' },
  { re: /\b(estados unidos|eeuu|usa|norteamerican[oa]s?)\b/i, tag: 'pais:usa', label: 'EE.UU.', flag: '🇺🇸' },
  { re: /\b(colombia|colombian[oa]s?)\b/i, tag: 'pais:colombia', label: 'Colombia', flag: '🇨🇴' },
  { re: /\b(uruguay|uruguay[oa]s?)\b/i, tag: 'pais:uruguay', label: 'Uruguay', flag: '🇺🇾' },
  { re: /\b(peru|per[uú]|peruan[oa]s?)\b/i, tag: 'pais:peru', label: 'Perú', flag: '🇵🇪' },
  { re: /\b(cuba|cuban[oa]s?)\b/i, tag: 'pais:cuba', label: 'Cuba', flag: '🇨🇺' },
  { re: /\b(jamaica|jamaican[oa]s?)\b/i, tag: 'pais:jamaica', label: 'Jamaica', flag: '🇯🇲' },
  { re: /\b(alemania|alem[aá]n(?:a|es)?)\b/i, tag: 'pais:alemania', label: 'Alemania', flag: '🇩🇪' },
  { re: /\b(chile|chilen[oa]s?)\b/i, tag: 'pais:chile', label: 'Chile', flag: '🇨🇱' }
];

const BAD_TAGS = new Set([
  'yt-unplayable',
  'gemini-rechazado-v1',
  'hablado-excluido',
  'charla-musica',
  'documental',
  'cine-oro',
  'modo:charla',
  'formato:charla',
  'formato:entrevista',
  'formato:documental',
  'formato:noticia',
  'formato:pelicula'
]);

const SPOKEN_RE =
  /\b(entrevista|interview|reportaje|charla|conversatorio|homenaje\s+a|festeja\s+\d+|volver\s+tango|argentin[ií]sima|boutique\s+del\s+tango|programa\s+completo|documentales?\s+exclusivos?|biograf[ií]a|podcast|rese[ñn]a|an[aá]lisis\s+de|masterclass|clase\s+magistral)\b/i;

function normText(s: string): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferDecadeFromTitle(title?: string): number {
  const m = String(title || '').match(/\b(19[5-9]\d|20[0-2]\d)\b/);
  if (m) return Math.floor(Number(m[1]) / 10) * 10;
  return 1990;
}

/**
 * Detecta si una frase hablada o escrita es un "Salto Inteligente" de ATLAS (0 IA).
 */
export function parseAtlasSmartJumpCommand(
  rawText: string,
  currentTrackTitle?: string
): AtlasSmartJumpIntent | null {
  const low = normText(rawText);
  if (!low || low.length < 4) return null;

  // 1) Historia del tema actual (Antonia leyendo gratis de atlas_video_summaries)
  if (
    /\b(contame la historia|historia de este tema|historia de esta cancion|de que trata esta cancion|quien canta esto|quien es este artista|datos de este tema|contame sobre este tema)\b/.test(
      low
    )
  ) {
    return { kind: 'story' };
  }

  // 2) Salto de energía (más tranqui / más arriba)
  if (
    /\b(mas tranqui|mas tranquilo|mas suave|baja un cambio|bajar un cambio|algo mas lento|mas lento|mas relajado|mas calmo|algo tranqui|baja la energia|menos energia|modo tranqui)\b/.test(
      low
    )
  ) {
    return { kind: 'energy', direction: 'down' };
  }
  if (
    /\b(mas arriba|subi la energia|subir la energia|mas ritmo|mas energia|mas fiesta|mas rapido|dale gas|mas movido|algo movido|mas alegre|para bailar|levantame)\b/.test(
      low
    )
  ) {
    return { kind: 'energy', direction: 'up' };
  }

  // 3) Salto en el tiempo ("llevame 20 años atrás", "a los 70", "más viejo", "más actual")
  const explicitDecadeMatch = low.match(
    /\b(?:llevame|vamos|salta|saltar|ir|pasame|algo|musica|onda|mas)?\s*(?:a\s+)?(?:los\s+)?(50|60|70|80|90|1950|1960|1970|1980|1990|2000|2010|2020)s?\b/
  );
  if (
    explicitDecadeMatch &&
    /\b(llevame|vamos|salta|saltar|atras|adelante|a los|decada|epoca|anos|mas viejo|mas nuevo)\b/.test(low)
  ) {
    const rawNum = Number(explicitDecadeMatch[1]);
    const decadeNum = rawNum < 100 ? (rawNum >= 50 ? 1900 + rawNum : 2000 + rawNum) : rawNum;
    const clamped = Math.max(1950, Math.min(2020, Math.floor(decadeNum / 10) * 10));
    return {
      kind: 'time_jump',
      decadeTag: `decade-${clamped}s`,
      decadeLabel: `Años ${clamped >= 2000 ? clamped : String(clamped).slice(2)}s`
    };
  }
  const relativeYearsMatch = low.match(/\b(\d{1,2})\s+anos\s+(atras|antes|adelante|despues)\b/);
  if (relativeYearsMatch) {
    const delta = Number(relativeYearsMatch[1]) * (relativeYearsMatch[2] === 'atras' || relativeYearsMatch[2] === 'antes' ? -1 : 1);
    const baseDecade = inferDecadeFromTitle(currentTrackTitle);
    const target = Math.max(1950, Math.min(2020, Math.floor((baseDecade + delta) / 10) * 10));
    return {
      kind: 'time_jump',
      decadeTag: `decade-${target}s`,
      decadeLabel: `Años ${target >= 2000 ? target : String(target).slice(2)}s`
    };
  }
  if (/\b(mas viejo|mas antiguo|volver atras en el tiempo|epoca anterior|retroceder)\b/.test(low)) {
    const baseDecade = inferDecadeFromTitle(currentTrackTitle);
    const target = Math.max(1950, baseDecade - 20);
    return {
      kind: 'time_jump',
      decadeTag: `decade-${target}s`,
      decadeLabel: `Años ${target >= 2000 ? target : String(target).slice(2)}s`
    };
  }
  if (/\b(mas nuevo|mas actual|mas moderno|musica actual|algo de hoy)\b/.test(low)) {
    return {
      kind: 'time_jump',
      decadeTag: 'decade-2020s',
      decadeLabel: 'Años 2020s'
    };
  }

  // 4) Salto de país ("cómo suena esto en Brasil", "llevame a Japón", "algo así pero de Francia")
  if (
    /\b(como suena|en otro pais|llevame a|vamos a|viajemos a|salta a|pasame esto a|algo asi en|algo asi de|algo parecido en|musica de|onda de)\b/.test(
      low
    )
  ) {
    for (const c of COUNTRY_VOICE_MAP) {
      if (c.re.test(low)) {
        return {
          kind: 'country_jump',
          countryTag: c.tag,
          countryLabel: c.label,
          flag: c.flag
        };
      }
    }
  }

  return null;
}

async function fetchIndexMusicRows(params: {
  overlapTags: string[];
  maxOffset: number;
  limit?: number;
}): Promise<any[]> {
  if (!supabaseUrl || !supabaseAnonKey) return [];
  const base = String(supabaseUrl).trim().replace(/\/+$/, '');
  const take = params.limit || 160;

  const runPage = async (offset: number): Promise<any[]> => {
    try {
      const qs = new URLSearchParams({
        select: 'video_id,provider_content_id,title,creator_name,duration_seconds,thumbnail_url,tags,views,likes',
        embeddable: 'eq.true',
        tags: 'cs.{musica}'
      });
      const ov = `&tags=ov.{${params.overlapTags.map((t) => encodeURIComponent(t)).join(',')}}`;
      const res = await fetch(`${base}/rest/v1/youapp_index?${qs.toString()}${ov}`, {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          Accept: 'application/json',
          Range: `${offset}-${offset + take - 1}`,
          'Range-Unit': 'items'
        },
        signal: AbortSignal.timeout(5500)
      });
      if (!res.ok) return [];
      const rows = await res.json().catch(() => []);
      return Array.isArray(rows) ? rows : [];
    } catch {
      return [];
    }
  };

  const off1 = params.maxOffset > 0 ? Math.floor(Math.random() * params.maxOffset) : 0;
  const rows1 = await runPage(off1);
  if (rows1.length >= 24 || off1 === 0) return rows1;
  return runPage(0);
}

function filterCleanMusicRows(rows: any[]): any[] {
  return rows.filter((r) => {
    const vid = String(r?.provider_content_id || r?.video_id || '').trim();
    if (!/^[A-Za-z0-9_-]{11}$/.test(vid)) return false;
    const title = String(r?.title || '').trim();
    if (!title || SPOKEN_RE.test(title)) return false;
    const ch = String(r?.creator_name || '').trim();
    if (isNonMusicTalkOrInterview(title, ch)) return false;
    const tags: string[] = Array.isArray(r?.tags) ? r.tags : [];
    if (tags.some((t) => BAD_TAGS.has(t))) return false;
    const dur = Number(r?.duration_seconds || 0);
    if (dur > 0 && (dur < 90 || dur > 780)) return false;
    return true;
  });
}

/**
 * Ejecuta un Salto Inteligente por Voz (Energía, Década o País) y devuelve una Onda lista de 12 temas.
 */
export async function executeAtlasSmartJump(
  intent: Exclude<AtlasSmartJumpIntent, { kind: 'story' }>,
  targetLen = 12
): Promise<{ signal: CustomSignal; spokenReply: string; bannerLabel: string } | null> {
  await Promise.race([
    syncTodayServedMusicFromCloud().catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, 650))
  ]);
  const served3d = getTodayServedMusicState();

  let overlapTags: string[] = [];
  let maxOffset = 2000;
  let signalName = '🎛️ ATLAS Salto Inteligente';
  let spokenReply = 'Listo, saltamos de onda.';

  if (intent.kind === 'energy') {
    if (intent.direction === 'down') {
      overlapTags = ['energia:1', 'energia:2'];
      maxOffset = 4000;
      signalName = '🌙 Onda Más Tranqui · Puente';
      spokenReply = 'Bajamos un cambio. Te armé una onda más suave cruzando generaciones y lugares.';
    } else {
      overlapTags = ['energia:4', 'energia:5'];
      maxOffset = 4000;
      signalName = '⚡ Onda Más Arriba · Puente';
      spokenReply = 'Subimos la energía. Te armé una onda bien arriba cruzando generaciones y países.';
    }
  } else if (intent.kind === 'time_jump') {
    overlapTags = [intent.decadeTag];
    maxOffset = 500;
    signalName = `⏳ Salto a los ${intent.decadeLabel.replace(/^Años\s+/i, '')}`;
    spokenReply = `Viajamos directo a ${intent.decadeLabel}, cruzando distintos países y joyas de esa época.`;
  } else if (intent.kind === 'country_jump') {
    overlapTags = [intent.countryTag];
    maxOffset = 400;
    signalName = `${intent.flag} Onda desde ${intent.countryLabel}`;
    spokenReply = `Cruzamos la frontera hasta ${intent.countryLabel}. Doce joyas de distintas décadas ya están al aire.`;
  }

  const rawRows = await fetchIndexMusicRows({ overlapTags, maxOffset, limit: 180 });
  const clean = filterCleanMusicRows(rawRows);
  if (clean.length === 0) return null;

  const unseen = clean.filter((r) => {
    const vid = String(r.provider_content_id || r.video_id).trim();
    return !isTrackServedToday(vid, r.title, served3d);
  });
  const pool = unseen.length >= targetLen ? unseen : [...unseen, ...clean];

  const chosen = selectWithGenerationalCountryBridge(pool, targetLen, { isMusic: true });
  if (chosen.length === 0) return null;

  recordTodayServedTracks(
    chosen.map((c) => ({
      videoId: String(c.provider_content_id || c.video_id),
      title: String(c.title || '')
    }))
  );

  const signalId = `atlas-jump-${intent.kind}-${Date.now().toString(36)}`;
  let offsetSec = 0;
  let schedule: ScheduleBlock[] = chosen.map((item, idx) => {
    const vid = String(item.provider_content_id || item.video_id).trim();
    const dur = Math.max(90, Number(item.duration_seconds || 240));
    const meta = item._bridgeMeta;
    const blk: ScheduleBlock = {
      id: `${signalId}-blk-${idx + 1}`,
      position: idx,
      startOffsetSec: offsetSec,
      durationSec: dur,
      topic: meta ? `${meta.eraBadge} · ${item.creator_name || signalName}` : undefined,
      role: idx === 0 ? 'apertura' : idx === chosen.length - 1 ? 'cierre' : 'desarrollo',
      contentItem: {
        id: vid,
        providerId: vid,
        type: 'video',
        provider: 'youtube',
        title: String(item.title || signalName),
        channelName: String(item.creator_name || 'ATLAS DJ'),
        channelTitle: String(item.creator_name || 'ATLAS DJ'),
        thumbnailUrl: item.thumbnail_url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        durationSec: dur,
        views: Number(item.views || 0) || undefined,
        djReason: meta?.djReason
      } as any
    };
    offsetSec += dur;
    return blk;
  });

  schedule = await interleaveRepeaterPodcasts12x1(schedule, {
    signalName,
    prompt: signalName
  });

  const signal: CustomSignal = {
    id: signalId,
    name: signalName,
    seedVersion: 5,
    prompt: `${signalName} · Salto Inteligente ATLAS (${chosen.length} temas)`,
    visibility: 'public',
    schedule,
    totalDurationSec: offsetSec,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  } as any;

  return {
    signal,
    spokenReply,
    bannerLabel: signalName
  };
}

/**
 * #1 Oído Vivo en Tiempo Real:
 * Reemplaza silenciosamente hasta `replaceCount` bloques FUTUROS (`currentIndex + 2 ..`)
 * cuando detecta que el usuario salteó rápido 2 temas seguidos (< 20s) o cuando marcó/escuchó
 * un tema que le encantó, sin cortar nunca la reproducción actual.
 */
export async function adaptUpcomingWaveBlocks(params: {
  signal: CustomSignal;
  currentIndex: number;
  mode: 'pivot_fresh' | 'deepen_vibe';
  replaceCount?: number;
}): Promise<{ updatedSignal: CustomSignal; replacedCount: number; message: string } | null> {
  const { signal, currentIndex, mode, replaceCount = 3 } = params;
  const schedule = Array.isArray(signal?.schedule) ? [...signal.schedule] : [];
  const startReplaceIdx = currentIndex + 2;
  if (schedule.length <= startReplaceIdx) return null;

  const served3d = getTodayServedMusicState();
  const existingIds = new Set(
    schedule.map((b) => String(b?.contentItem?.providerId || b?.contentItem?.id || '').trim()).filter(Boolean)
  );
  const existingKeys = new Set<string>();
  for (const b of schedule) {
    for (const k of extractDailyTrackKeys(b?.contentItem?.title || '')) existingKeys.add(k);
  }

  // En pivot_fresh rotamos energía/joyas; en deepen_vibe priorizamos Diamante/Platino audiófilo
  const h = new Date().getHours();
  const pivotTags =
    mode === 'pivot_fresh'
      ? h >= 20 || h < 7
        ? ['energia:2', 'energia:3', 'indice:diamante']
        : ['energia:3', 'energia:4', 'joya-oculta']
      : ['indice:diamante', 'musica-platino', 'audio-audiophile'];

  const rawRows = await fetchIndexMusicRows({
    overlapTags: pivotTags,
    maxOffset: 4500,
    limit: 120
  });
  const clean = filterCleanMusicRows(rawRows).filter((r) => {
    const vid = String(r.provider_content_id || r.video_id).trim();
    if (!vid || existingIds.has(vid)) return false;
    if (isTrackServedToday(vid, r.title, served3d)) return false;
    const keys = extractDailyTrackKeys(r.title);
    if (keys.some((k) => existingKeys.has(k))) return false;
    return true;
  });

  if (clean.length === 0) return null;

  const freshPicks = selectWithGenerationalCountryBridge(clean, replaceCount, { isMusic: true });
  if (freshPicks.length === 0) return null;

  let replaced = 0;
  for (let i = 0; i < freshPicks.length; i += 1) {
    const targetIdx = startReplaceIdx + i;
    if (targetIdx >= schedule.length) break;
    const item = freshPicks[i];
    const vid = String(item.provider_content_id || item.video_id).trim();
    const dur = Math.max(90, Number(item.duration_seconds || 240));
    const meta = item._bridgeMeta;
    schedule[targetIdx] = {
      ...schedule[targetIdx],
      id: `live-adapt-${vid}-${Date.now().toString(36)}-${i}`,
      durationSec: dur,
      topic: meta ? `${meta.eraBadge} · ${item.creator_name || 'ATLAS'}` : schedule[targetIdx].topic,
      contentItem: {
        id: vid,
        providerId: vid,
        type: 'video',
        provider: 'youtube',
        title: String(item.title || 'Joya ATLAS'),
        channelName: String(item.creator_name || 'ATLAS DJ'),
        channelTitle: String(item.creator_name || 'ATLAS DJ'),
        thumbnailUrl: item.thumbnail_url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        durationSec: dur,
        views: Number(item.views || 0) || undefined,
        djReason:
          mode === 'pivot_fresh'
            ? `🧠 Oído Vivo · ${meta?.djReason || 'Ajustado a otra vibra en tiempo real.'}`
            : `🧠 Oído Vivo · ${meta?.djReason || 'Joya afín sumada porque te gustó el tema anterior.'}`
      } as any
    };
    replaced += 1;
  }

  if (replaced === 0) return null;

  recordTodayServedTracks(
    freshPicks.slice(0, replaced).map((c) => ({
      videoId: String(c.provider_content_id || c.video_id),
      title: String(c.title || '')
    }))
  );

  // Recalcular offsets y posiciones
  let offset = 0;
  const normalizedSchedule = schedule.map((b, idx) => {
    const dur = Math.max(60, Number(b.durationSec || 240));
    const nextBlk = { ...b, position: idx, startOffsetSec: offset, durationSec: dur };
    offset += dur;
    return nextBlk;
  });

  return {
    updatedSignal: {
      ...signal,
      schedule: normalizedSchedule,
      totalDurationSec: offset,
      updatedAt: new Date().toISOString()
    },
    replacedCount: replaced,
    message:
      mode === 'pivot_fresh'
        ? `🧠 ATLAS Oído Vivo: cambié los próximos ${replaced} temas a otra vibra`
        : `🧠 ATLAS Oído Vivo: sumé ${replaced} joyas afines más adelante`
  };
}

/**
 * Extrae el nombre limpio del autor/banda a partir del título ("Artista - Tema") o del canal.
 */
export function extractCleanArtistName(title?: string, channelName?: string): string {
  const cleanChannel = String(channelName || '')
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\b(vevo|official|oficial|music|records|tv|channel)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  const rawTitle = String(title || '').trim();
  const dashMatch = rawTitle.match(/^([^-–—|]{2,42})\s*[-–—|]\s*.+$/);
  if (dashMatch) {
    const candidate = dashMatch[1]
      .replace(/\([^)]*\)|\[[^\]]*\]/g, '')
      .replace(/[^\p{L}\p{N}\s.&']/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (candidate.length >= 2 && candidate.length <= 36 && !/^(official|video|audio|hd|4k|en vivo)$/i.test(candidate)) {
      return candidate;
    }
  }
  return cleanChannel || rawTitle.slice(0, 32).trim();
}

/**
 * Botón «+» junto a «Otro»: busca otro tema único del MISMO autor o banda
 * (primero en `youapp_index`, luego respaldo YouTube), sin repetir canciones
 * ni meter entrevistas/videos hablados.
 */
export async function findAnotherTrackBySameArtist(params: {
  sourceTitle: string;
  sourceChannel: string;
  excludeVideoIds: string[];
  excludeTitles: string[];
}): Promise<{
  artistName: string;
  videoId: string;
  title: string;
  channelName: string;
  thumbnailUrl: string;
  durationSec: number;
} | null> {
  const artistName = extractCleanArtistName(params.sourceTitle, params.sourceChannel);
  if (!artistName || artistName.length < 2) return null;

  const excludeIds = new Set(params.excludeVideoIds.filter(Boolean));
  const excludeKeys = new Set<string>();
  for (const t of params.excludeTitles) {
    for (const k of extractDailyTrackKeys(t)) excludeKeys.add(k);
  }
  const served3d = getTodayServedMusicState();

  const isFreshAndUnique = (vid: string, title: string, allowSeen3d: boolean): boolean => {
    if (!/^[A-Za-z0-9_-]{11}$/.test(vid) || excludeIds.has(vid)) return false;
    if (!title || SPOKEN_RE.test(title) || isNonMusicTalkOrInterview(title, artistName)) return false;
    const keys = extractDailyTrackKeys(title);
    if (keys.some((k) => excludeKeys.has(k))) return false;
    if (!allowSeen3d && isTrackServedToday(vid, title, served3d)) return false;
    return true;
  };

  // 1) Buscar primero en nuestra bóveda curada `youapp_index` (instantáneo, US$ 0)
  if (supabaseUrl && supabaseAnonKey) {
    try {
      const base = String(supabaseUrl).trim().replace(/\/+$/, '');
      const cleanToken = artistName.replace(/[%*,()]/g, ' ').trim();
      const qs = new URLSearchParams({
        select: 'video_id,provider_content_id,title,creator_name,duration_seconds,thumbnail_url,tags',
        embeddable: 'eq.true',
        or: `(title.ilike.*${cleanToken}*,creator_name.ilike.*${cleanToken}*)`,
        limit: '45'
      });
      const res = await fetch(`${base}/rest/v1/youapp_index?${qs.toString()}`, {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          Accept: 'application/json'
        },
        signal: AbortSignal.timeout(4000)
      });
      if (res.ok) {
        const rows = await res.json().catch(() => []);
        const cleanRows = filterCleanMusicRows(Array.isArray(rows) ? rows : []).sort(
          () => Math.random() - 0.5
        );
        for (const allowSeen of [false, true]) {
          for (const r of cleanRows) {
            const vid = String(r.provider_content_id || r.video_id || '').trim();
            const title = String(r.title || '').trim();
            if (!isFreshAndUnique(vid, title, allowSeen)) continue;
            recordTodayServedTracks([{ videoId: vid, title }]);
            return {
              artistName,
              videoId: vid,
              title,
              channelName: String(r.creator_name || artistName).trim(),
              thumbnailUrl: String(r.thumbnail_url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`),
              durationSec: Math.max(90, Number(r.duration_seconds || 240))
            };
          }
        }
      }
    } catch {
      // continuar al respaldo YouTube
    }
  }

  // 2) Respaldo directo YouTube si el artista no tenía más temas sin ver en el índice
  const ytHits = await searchYouTubeVideos(`${artistName} canciones oficial`, 18, { gl: 'AR' }).catch(
    () => []
  );
  for (const allowSeen of [false, true]) {
    for (const h of ytHits) {
      const vid = String(h?.videoId || '').trim();
      const title = String(h?.title || '').trim();
      if (!isFreshAndUnique(vid, title, allowSeen)) continue;
      recordTodayServedTracks([{ videoId: vid, title }]);
      return {
        artistName,
        videoId: vid,
        title,
        channelName: String(h?.channelTitle || artistName).trim(),
        thumbnailUrl: String(h?.thumbnail || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`),
        durationSec: 240
      };
    }
  }

  return null;
}
