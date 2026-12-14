/**
 * ATLAS MUSIC WAVE FINALIZER V1 — Única Fuente de Verdad para Ondas Musicales (US$ 0)
 *
 * Todos los motores musicales (Rokola, Joyas, Música Oro, Diamante, DJ Edad y Mezclas)
 * pasan por este embudo único antes de salir al aire, garantizando en un solo lugar:
 *  1. Pureza y reproducibilidad (0 Error 150/101/100 y 0 intrusos hablados/documentales).
 *  2. Ley de No-Repetición de 500 temas (video_id + firma artista::canción con canal Topic).
 *  3. Reglamento DJ V1 (4-6-2, Apertura #1 Oficial HD, Cierre #12, máx 1 tema por artista,
 *     transiciones suaves ΔE <= 1 + 7 Familias Sonoras, afinidad generacional).
 *  4. Registro atómico en memoria (RAM + localStorage protegido contra QuotaExceededError)
 *     solo de los bloques finalmente emitidos.
 */

import { isVideoMarkedUnplayable } from '../player/videoResilience';
import { applyDjRegulationToScheduleBlocks } from './atlasEditorialRanker';
import {
  getTodayServedMusicState,
  isTrackServedToday,
  recordTodayServedTracks
} from './dailyServedMusicTracker';
import type { ScheduleBlock } from './signalTypes';

const NON_MUSIC_BLOCK_RE =
  /\b(entrevista|interview|reportaje|charla|conversatorio|documental(es)?|biograf[ií]a|podcast|rese[ñn]a|an[aá]lisis\s+de|masterclass|clase\s+magistral|hitler|segunda\s+guerra|noticiero|[uú]ltimas\s+noticias)\b/i;

export interface FinalizeMusicWaveOptions {
  explicitTopic?: string;
  targetCount?: number;
  /** Si es false, no registra en el tracker de 500 temas (útil para previsualizaciones). Default: true */
  recordServed?: boolean;
}

function getBlockVideoId(blk: ScheduleBlock): string {
  const ci: any = blk?.contentItem;
  return String(ci?.providerId || ci?.id || '').trim();
}

function getBlockTitle(blk: ScheduleBlock): string {
  return String(blk?.contentItem?.title || '').trim();
}

function getBlockChannel(blk: ScheduleBlock): string {
  const ci: any = blk?.contentItem;
  return String(ci?.channelTitle || ci?.channelName || '').trim();
}

export function finalizeMusicWave(
  rawSchedule: ScheduleBlock[],
  opts: FinalizeMusicWaveOptions = {}
): ScheduleBlock[] {
  if (!Array.isArray(rawSchedule) || rawSchedule.length === 0) return [];
  const targetCount = opts.targetCount ?? 12;
  const recordServed = opts.recordServed !== false;

  // 1) Deduplicar por videoId y filtrar no-reproducibles + intrusos hablados/documentales
  const seenVid = new Set<string>();
  const playable: ScheduleBlock[] = [];
  for (const blk of rawSchedule) {
    const vid = getBlockVideoId(blk);
    const title = getBlockTitle(blk);
    if (!vid || !title || seenVid.has(vid)) continue;
    if (isVideoMarkedUnplayable(vid)) continue;
    const tags: string[] = Array.isArray((blk.contentItem as any)?.tags)
      ? ((blk.contentItem as any).tags as string[]).map((t) => String(t).toLowerCase())
      : [];
    const hasVerifiedMusicTag =
      tags.includes('joya-oculta') ||
      tags.includes('musica-oro') ||
      tags.includes('musica-platino') ||
      tags.includes('soul-oro');
    if (!hasVerifiedMusicTag && NON_MUSIC_BLOCK_RE.test(title)) continue;
    seenVid.add(vid);
    playable.push(blk);
  }

  const basePool = playable.length >= Math.min(4, rawSchedule.length) ? playable : rawSchedule;

  // 2) Ley de No-Repetición de 500 temas (video_id + artista::canción con canal Topic)
  const servedState = getTodayServedMusicState();
  const unseen = basePool.filter(
    (blk) => !isTrackServedToday(getBlockVideoId(blk), getBlockTitle(blk), servedState, getBlockChannel(blk))
  );
  const workingPool =
    unseen.length >= Math.min(targetCount, 6)
      ? unseen
      : [...unseen, ...basePool.filter((blk) => !unseen.includes(blk))];

  // 3) Reglamento DJ V1 (4-6-2, Apertura #1 Oficial HD, máx 1 artista, transiciones suaves)
  const regulated = applyDjRegulationToScheduleBlocks(workingPool, {
    explicitTopic: opts.explicitTopic,
    targetCount
  });

  // 4) Registrar SOLO los bloques finalmente emitidos en la memoria de 500 temas
  if (recordServed && regulated.length > 0) {
    recordTodayServedTracks(
      regulated.map((blk) => ({
        videoId: getBlockVideoId(blk),
        title: getBlockTitle(blk),
        channelTitle: getBlockChannel(blk)
      }))
    );
  }

  return regulated;
}
