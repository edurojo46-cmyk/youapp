/**
 * ATLAS EDITORIAL RANKER & DIRECTOR SEQUENCER V1 (US$ 0)
 *
 * Aplica criterios reales de dirección editorial de TV/radio antes de entregar
 * cualquier señal armada por ATLAS:
 * 1. Cero videos rotos: cruza contra `youapp_index (embeddable=false)` + sesión local.
 * 2. Cero ruido: penaliza Shorts, reacciones, clickbait, loops artificiales y karaoke.
 * 3. Diversidad real: máximo 2 videos por canal y nunca 2 seguidos del mismo canal.
 * 4. Ritmo de Director:
 *    - Bloque #1: gancho fuerte (alto puntaje editorial + duración ideal de apertura).
 *    - Bloques centrales: alternancia variada de canales y enfoques.
 *    - Bloque final: especial largo / recital / documental profundo si existe.
 */
import { supabaseAnonKey, supabaseUrl } from '../supabase';
import { isVideoMarkedUnplayable } from '../player/videoResilience';
import { getTodayServedMusicState, isTrackServedToday } from './dailyServedMusicTracker';

export interface TrackEmotionProfile {
  goosebumpIndex: number; // 0..100 (likes/views + autenticidad + sello de culto)
  fameTier: 'himno' | 'clasico' | 'joya';
  energy: 1 | 2 | 3 | 4 | 5;
  emotionScore: number; // 0..100
}

const AUTHENTIC_VERSION_RE =
  /\b(en\s+vivo|live\s+session|tiny\s+desk|kexp|ac[uú]stico|unplugged|estudio|remaster(?:ed|izado)?|oficial|official|vinilo|vinyl|concierto|session|recital)\b/i;
const INTIMATE_ENERGY_RE =
  /\b(ac[uú]stico|unplugged|bolero|piano|nocturn|balada|guitarra|zamba|milonga|bossa|suave|tranqui|lento|slow|ambient|downtempo|clasica|chopin|satie|bill evans|chet baker)\b/i;
const HIGH_ENERGY_RE =
  /\b(salsa|cumbia|cuarteto|funk|disco|rock|punk|ska|fiesta|bailar|boogie|afrobeat|groove|carnaval|estadio|river|obras|velez|luna park)\b/i;

/**
 * Motor de Puntuación Emocional por Tema y Artista (US$ 0 · 0 IA).
 * Calcula 4 dimensiones reales usando metadatos de `youapp_index`:
 *  - Índice de «Piel de Gallina» (`likes/views` + autenticidad de versión)
 *  - Nivel de Fama calibrado (`himno` / `clasico` / `joya`)
 *  - Temperatura / Energía (1..5)
 *  - Puntaje emocional compuesto (0..100)
 */
export function computeTrackEmotionProfile(v: EditorialRankableVideo): TrackEmotionProfile {
  const title = String(v.title || '');
  const ch = String(v.channelTitle || v.channelName || '');
  const combined = `${title} ${ch}`;
  const views = Number(v.viewsCount || v.views || 0);
  const likes = Number(v.likesCount || v.likes || 0);
  const tags: string[] = Array.isArray(v.tags) ? v.tags.map((t) => String(t).toLowerCase()) : [];

  // 1. Nivel de Fama calibrado
  let fameTier: 'himno' | 'clasico' | 'joya' = 'clasico';
  if (views >= 4_000_000) fameTier = 'himno';
  else if (
    (views > 0 && views < 250_000) ||
    tags.some((t) => ['indice:diamante', 'folklore-culto', 'bolero-culto', 'blues-archivo', 'brasil-culto', 'rare-soul', 'latam-rarezas'].includes(t))
  ) {
    fameTier = 'joya';
  }

  // 2. Índice de «Piel de Gallina» (0..100)
  let goosebump = 52;
  if (views >= 300 && likes > 0) {
    const ratio = likes / views;
    if (ratio >= 0.045) goosebump += 30;
    else if (ratio >= 0.03) goosebump += 22;
    else if (ratio >= 0.018) goosebump += 12;
    else if (views >= 5000 && ratio < 0.007) goosebump -= 18;
  }
  if (AUTHENTIC_VERSION_RE.test(combined)) goosebump += 12;
  if (PREMIUM_CHANNEL_OR_FORMAT_RE.test(combined)) goosebump += 8;
  if (tags.includes('indice:diamante') || tags.includes('calidad:oro')) goosebump += 10;
  if (CLICKBAIT_OR_NOISE_RE.test(combined)) goosebump -= 35;
  goosebump = Math.max(0, Math.min(100, Math.round(goosebump)));

  // 3. Temperatura / Energía (1..5)
  let energy: 1 | 2 | 3 | 4 | 5 = 3;
  if (INTIMATE_ENERGY_RE.test(combined) || tags.some((t) => ['clasica-intima', 'bolero-culto', 'downtempo', 'krautrock-ambient', 'solo-piano'].includes(t))) {
    energy = 2;
  } else if (HIGH_ENERGY_RE.test(combined) || tags.some((t) => ['deep-funk', 'boogie-funk', 'cumbia', 'cuarteto', 'salsa', 'latam-salsa', 'afrobeat', 'joyas-peak'].includes(t))) {
    energy = 4;
    if (/\b(en\s+vivo|estadio|fiesta|carnaval|live)\b/i.test(combined)) energy = 5;
  }

  // 4. Puntaje Emocional compuesto (0..100)
  const fameBonus = fameTier === 'himno' ? 12 : fameTier === 'clasico' ? 8 : 6;
  const emotionScore = Math.max(0, Math.min(100, Math.round(goosebump * 0.82 + fameBonus + (energy >= 3 ? 6 : 4))));

  return { goosebumpIndex: goosebump, fameTier, energy, emotionScore };
}

export interface EditorialRankableVideo {
  videoId: string;
  title: string;
  channelTitle?: string;
  durationSec?: number;
  viewsCount?: number;
  [key: string]: any;
}

const CLICKBAIT_OR_NOISE_RE =
  /(#shorts?\b|\breacci[oó]n\b|\breaccionando\b|\breaction\b|\btiktok\b|\bgameplay\b|\bkaraoke\b|\bslowed\s*\+?\s*reverb\b|\b8d\s+audio\b|\b1\s*hour\s+loop\b|\b10\s*hours?\b|\bnightcore\b|\bchipmunk\b|\bfake\s+trailer\b|\bfan\s*made\s+trailer\b)/i;

const PREMIUM_CHANNEL_OR_FORMAT_RE =
  /(tiny\s+desk|kexp|npr\s+music|dw\s+documental|bbc|national\s+geographic|nat\s*geo|ted\b|arte\.tv|arte\s+concert|boiler\s+room|cercle|colorsxstudios|canal\s+encuentro|encuentro|un\s+mundo\s+inmenso|damian\s+kuc|quantumfracture|jaime\s+altozano|elvinsch|alvinsch|ter\b|filo\s*news|tyc\s+sports|espn|infobae|la\s+naci[oó]n|tn\b|c5n|vorterix|olga|luzu|concierto\s+completo|full\s+concert|live\s+session|en\s+vivo|documental\s+completo|entrevista\s+completa|remastered|4k)/i;

function normalizeChannelKey(ch?: string): string {
  return String(ch || 'unknown')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s*-\s*topic$/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizeTopicTokens(topic: string): string[] {
  return topic
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
}

/**
 * Consulta en una sola llamada liviana qué video_ids candidatos ya fueron marcados
 * como `embeddable = false` (Error 150/101/100) en Supabase.
 */
async function fetchKnownUnplayableSet(videoIds: string[]): Promise<Set<string>> {
  const blocked = new Set<string>();
  const cleanIds = Array.from(
    new Set(videoIds.filter((id) => /^[A-Za-z0-9_-]{11}$/.test(id)))
  ).slice(0, 80);

  for (const id of cleanIds) {
    if (isVideoMarkedUnplayable(id)) blocked.add(id);
  }
  if (cleanIds.length === 0) return blocked;

  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 2200);
    const inParam = cleanIds.join(',');
    const res = await fetch(
      `${supabaseUrl}/rest/v1/youapp_index?select=video_id&embeddable=eq.false&video_id=in.(${encodeURIComponent(
        inParam
      )})`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`
        },
        signal: ctrl.signal
      }
    );
    window.clearTimeout(timer);
    if (res.ok) {
      const rows = (await res.json()) as Array<{ video_id?: string }>;
      if (Array.isArray(rows)) {
        for (const r of rows) {
          if (r?.video_id) blocked.add(r.video_id);
        }
      }
    }
  } catch {
    // non-blocking: nunca retrasar el armado si hay latencia
  }
  return blocked;
}

function scoreEditorialCandidate(
  v: EditorialRankableVideo,
  topicTokens: string[],
  style: string
): number {
  let score = 50;
  const title = String(v.title || '');
  const ch = String(v.channelTitle || '');
  const combined = `${title} ${ch}`;
  const dur = Number(v.durationSec || 0);

  // 1. Penalizar ruido / clickbait / shorts
  if (CLICKBAIT_OR_NOISE_RE.test(combined)) score -= 34;
  if (dur > 0 && dur < 65) score -= 28;
  // Penalizar exceso de mayúsculas gritonas estilo clickbait
  const letters = title.replace(/[^a-zA-ZÁÉÍÓÚÑáéíóúñ]/g, '');
  if (letters.length >= 16) {
    const upperRatio = title.replace(/[^A-ZÁÉÍÓÚÑ]/g, '').length / letters.length;
    if (upperRatio > 0.78) score -= 10;
  }

  // 2. Premiar canales/formatos de alta curaduría
  if (PREMIUM_CHANNEL_OR_FORMAT_RE.test(combined)) score += 18;

  // 3. Pertinencia con los tokens del pedido
  if (topicTokens.length > 0) {
    const normCombined = combined
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    let hits = 0;
    for (const tok of topicTokens) {
      if (normCombined.includes(tok)) hits += 1;
    }
    score += Math.min(20, hits * 7);
  }

  // 4. Duración ideal según estilo
  if (dur > 0) {
    if (style === 'pelicula') {
      if (dur >= 3600) score += 20;
      else if (dur < 2400) score -= 25;
    } else if (style === 'musica') {
      if (dur >= 150 && dur <= 600) score += 10;
      else if (dur > 600 && dur <= 3600) score += 6; // sesiones / conciertos
    } else if (style === 'documental') {
      if (dur >= 600 && dur <= 4200) score += 12;
    } else {
      if (dur >= 150 && dur <= 1800) score += 8;
    }
  }

  // 5. Señal suave de calidad por vistas + Ratio de Amor (likes / views, favorece joyas de nicho muy amadas)
  const views = Number(v.viewsCount || v.views || 0);
  const likes = Number(v.likesCount || v.likes || 0);
  if (views >= 50000) score += 5;
  if (views >= 500000) score += 4;
  if (views >= 300 && likes > 0) {
    const loveRatio = likes / views;
    if (loveRatio >= 0.045) score += 14;
    else if (loveRatio >= 0.03) score += 9;
    else if (views >= 2000 && loveRatio < 0.008) score -= 14;
  }

  // 6. Cerebro Editorial 18D + Índice Platino (0–100)
  const semTags: string[] = Array.isArray(v.tags) ? v.tags : [];
  if (semTags.length > 0) {
    if (semTags.includes('calidad:spam') || semTags.includes('autenticidad:1')) score -= 60;
    else if (semTags.includes('autenticidad:2')) score -= 22;
    if (semTags.includes('indice:bajo') || semTags.includes('version-duplicada')) score -= 25;
    if (semTags.includes('indice:diamante')) score += 22;
    else if (semTags.includes('indice:platino')) score += 12;
    if (semTags.includes('calidad:oro')) score += 18;
    else if (semTags.includes('calidad:plata')) score += 8;
    if (semTags.includes('alta-aprobacion')) score += 10;
    if (semTags.includes('autenticidad:5')) score += 10;
    if (semTags.includes('evergreen')) score += 5;
    const hr = new Date().getHours();
    const activeMoment = hr >= 6 && hr < 12 ? 'momento:manana' : hr >= 12 && hr < 20 ? 'momento:tarde' : 'momento:noche';
    if (semTags.includes(activeMoment) || (activeMoment === 'momento:noche' && semTags.includes('momento:relax'))) {
      score += 8;
    }
  }

  return score;
}

export async function curateAndSequenceEditorialSignal<T extends EditorialRankableVideo>(
  candidates: T[],
  opts: {
    targetCount: number;
    topic: string;
    style: string;
    maxPerChannel?: number;
  }
): Promise<T[]> {
  if (!Array.isArray(candidates) || candidates.length === 0) return [];
  const maxPerChannel = opts.maxPerChannel ?? 2;
  const topicTokens = normalizeTopicTokens(opts.topic || '');

  // 1. Filtrar videos marcados como no embebibles (Error 150/101/100)
  const blockedSet = await fetchKnownUnplayableSet(candidates.map((c) => c.videoId));
  const cleanPool = candidates.filter((c) => c?.videoId && !blockedSet.has(c.videoId));
  let workingPool = cleanPool.length >= Math.min(3, candidates.length) ? cleanPool : candidates;

  // 1b. En música: anti-repetición estricta en el mismo día (solo usa temas ya servidos hoy si se agota el pool)
  if (opts.style === 'musica') {
    const todayServed = getTodayServedMusicState();
    if (todayServed.videoIds.size > 0 || todayServed.trackKeys.size > 0) {
      const freshToday = workingPool.filter(
        (c) => !isTrackServedToday(c.videoId, c.title, todayServed)
      );
      if (freshToday.length >= Math.min(opts.targetCount, 4)) {
        workingPool = freshToday;
      }
    }
  }

  // 2. Deduplicar y puntuar editorialmente + perfil emocional
  const seenVid = new Set<string>();
  const scored = workingPool
    .filter((v) => {
      if (!v?.videoId || seenVid.has(v.videoId)) return false;
      seenVid.add(v.videoId);
      return true;
    })
    .map((v, originalIndex) => {
      const emotion = computeTrackEmotionProfile(v);
      return {
        video: v,
        chKey: normalizeChannelKey(v.channelTitle),
        score: scoreEditorialCandidate(v, topicTokens, opts.style) + (opts.style === 'musica' ? Math.round((emotion.emotionScore - 50) * 0.25) : 0),
        emotion,
        originalIndex
      };
    })
    .sort((a, b) => b.score - a.score || a.originalIndex - b.originalIndex);

  // 3. Diversidad por canal (máximo `maxPerChannel` por canal y nunca 2 seguidos del mismo canal)
  const channelCounts = new Map<string, number>();
  const selected: typeof scored = [];
  const overflow: typeof scored = [];

  for (const item of scored) {
    const cnt = channelCounts.get(item.chKey) || 0;
    if (cnt < maxPerChannel) {
      channelCounts.set(item.chKey, cnt + 1);
      selected.push(item);
    } else {
      overflow.push(item);
    }
  }

  // Si falta completar `targetCount`, usar overflow sin perder videos
  const combined = [...selected, ...overflow];
  const takeCount = Math.min(combined.length, Math.max(opts.targetCount + 12, opts.targetCount));
  const topSlice = combined.slice(0, takeCount);

  if (topSlice.length <= 2) {
    return topSlice.map((s) => s.video);
  }

  // 4. Ritmo de Director (solo sobre los primeros `targetCount` visibles)
  const mainPool = topSlice.slice(0, Math.min(opts.targetCount, topSlice.length));
  const reserveRest = topSlice.slice(mainPool.length);

  // Acto 1 (Gancho #1): priorizar rol:apertura del Cerebro 18D, o duración limpia de apertura (2.5 a 22 min)
  let openerIdx = 0;
  if (opts.style !== 'pelicula') {
    const semOpenerIdx = mainPool.findIndex((it) => {
      const t: string[] = Array.isArray(it.video.tags) ? it.video.tags : [];
      return t.includes('rol:apertura') && !t.includes('calidad:spam');
    });
    if (semOpenerIdx >= 0) {
      openerIdx = semOpenerIdx;
    } else {
      const idealOpenerIdx = mainPool.findIndex((it) => {
        const d = Number(it.video.durationSec || 0);
        return !CLICKBAIT_OR_NOISE_RE.test(it.video.title || '') && (d === 0 || (d >= 150 && d <= 1320));
      });
      if (idealOpenerIdx >= 0) openerIdx = idealOpenerIdx;
    }
  }
  const [opener] = mainPool.splice(openerIdx, 1);

  // Acto 4 (Cierre memorable): priorizar rol:cierre 18D o un especial largo (>= 18 min)
  let closer: (typeof mainPool)[number] | null = null;
  if (mainPool.length >= 3 && opts.style !== 'pelicula') {
    const semCloserIdx = mainPool.findIndex((it) => {
      const t: string[] = Array.isArray(it.video.tags) ? it.video.tags : [];
      return t.includes('rol:cierre') && !t.includes('calidad:spam');
    });
    if (semCloserIdx >= 0) {
      [closer] = mainPool.splice(semCloserIdx, 1);
    } else {
      let bestLongIdx = -1;
      let bestLongDur = 0;
      mainPool.forEach((it, idx) => {
        const d = Number(it.video.durationSec || 0);
        if (d >= 1080 && d > bestLongDur) {
          bestLongDur = d;
          bestLongIdx = idx;
        }
      });
      if (bestLongIdx >= 0) {
        [closer] = mainPool.splice(bestLongIdx, 1);
      }
    }
  }

  // Actos 2 y 3 (Arco Dramático de 12 puestos + 0 canales seguidos repetidos):
  //   - #1 Apertura (Gancho)
  //   - #2-#3 Inmersión (Clásicos queridos)
  //   - #4-#5 Sorpresa (Joya Oculta con alto Índice de Piel de Gallina)
  //   - #6-#8 Clímax Emocional (mayor energía + emoción)
  //   - #9-#10 Respiro / Profundidad (energía <= 3 para limpiar el oído antes del cierre)
  //   - #11-#12 Broche de Oro (closer)
  const sequenced: typeof mainPool = [opener];
  const remaining = [...mainPool];
  const pickMatching = (predicate: (it: (typeof mainPool)[number]) => boolean) => {
    const prevCh = sequenced[sequenced.length - 1]?.chKey;
    let idx = remaining.findIndex((it) => it.chKey !== prevCh && predicate(it));
    if (idx < 0) idx = remaining.findIndex((it) => it.chKey !== prevCh);
    if (idx < 0) idx = 0;
    return remaining.splice(idx, 1)[0];
  };

  while (remaining.length > 0) {
    const slot = sequenced.length; // 1-based next index (slot 1 = track #2)
    if (opts.style === 'musica' && (slot === 3 || slot === 4)) {
      // Puestos #4-#5: Sorpresa (Joya Oculta con alto Índice de Piel de Gallina)
      sequenced.push(pickMatching((it) => it.emotion.fameTier === 'joya' && it.emotion.goosebumpIndex >= 60));
    } else if (opts.style === 'musica' && slot >= 5 && slot <= 7) {
      // Puestos #6-#8: Clímax Emocional (alta energía o emoción pico)
      sequenced.push(pickMatching((it) => it.emotion.energy >= 4 || it.emotion.emotionScore >= 75));
    } else if (opts.style === 'musica' && (slot === 8 || slot === 9)) {
      // Puestos #9-#10: Respiro / Profundidad
      sequenced.push(pickMatching((it) => it.emotion.energy <= 3));
    } else {
      sequenced.push(pickMatching(() => true));
    }
  }
  if (closer) sequenced.push(closer);

  return [...sequenced, ...reserveRest].map((s) => s.video);
}
