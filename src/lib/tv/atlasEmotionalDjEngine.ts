/**
 * ATLAS EMOTIONAL DJ 3.0 — Secuenciador Narrativo en 6 Actos (US$ 0 · Existing-First)
 *
 * Reutiliza las 22.000+ joyas Diamante ya etiquetadas en 18D (`youapp_index`),
 * el embudo único `finalizeMusicWave` y las placas `buildWaveThoughtBlock`:
 *  - Acto 1 · Atrapar (1-2): apertura magnética
 *  - Acto 2 · Conectar (3-4): afinidad emocional cercana
 *  - [Pausa poética opcional: 1 Onda Escrita breve basada en hechos reales de la Onda]
 *  - Acto 3 · Sorprender (5-6): descubrimiento cultural/musical según % Exploración
 *  - Acto 4 · Emocionar (7-8): corazón emocional profundo
 *  - Acto 5 · Elevar (9-10): pulso y entusiasmo
 *  - Acto 6 · Dejar huella (11-12): cierre memorable
 *
 * Fórmula de evaluación editorial (0..100):
 *   ONDA = 25·E + 20·Q + 20·S + 15·D + 10·C + 10·H
 */

import { supabaseAnonKey, supabaseUrl } from '../supabase';
import { finalizeMusicWave } from './atlasMusicWaveFinalizer';
import { buildWaveThoughtBlock, type WaveThoughtTemplateId } from './waveThoughtTemplates';
import type { CustomSignal, ScheduleBlock } from './signalTypes';

export type EmotionalIntentId = 'emocionar' | 'alegria' | 'descubrir' | 'recuerdos';
export type CulturalScopeId = 'cercano' | 'latam' | 'mundo';
export type EmotionalAgeBandId = '' | '16-20' | '21-30' | '31-40' | '41-50' | '51-60' | '61+';

export interface EmotionalOndaDesign {
  emotion: EmotionalIntentId;
  /** 0..100 — mayor valor prioriza joyas ocultas / menor masividad y mayor autenticidad */
  discoveryRatio: number;
  scope: CulturalScopeId;
  /** Opcional: afinación por generación/edad (también se guarda en perfil ATLAS) */
  ageBand?: EmotionalAgeBandId;
  includeStoryCard?: boolean;
}

const AGE_BAND_GENERATION_TAGS: Record<Exclude<EmotionalAgeBandId, ''>, string[]> = {
  '16-20': ['decada:2020s', 'decada:2010s', '2020s', '2010s', 'latam-urbano', 'urbano-oro', 'pop'],
  '21-30': ['decada:2010s', 'decada:2020s', 'decada:2000s', '2010s', '2000s', 'indie', 'funk', 'cumbia'],
  '31-40': ['decada:2000s', 'decada:1990s', 'decada:2010s', '2000s', '90s', 'oro-soul', 'brasil-culto'],
  '41-50': ['decada:1990s', 'decada:1980s', 'decada:1970s', '90s', '80s', 'rioplatense-culto', 'blues-archivo'],
  '51-60': ['decada:1980s', 'decada:1970s', 'decada:1990s', '80s', '70s', 'oro-maestros', 'oro-soul', 'blues-archivo'],
  '61+': ['decada:1960s', 'decada:1970s', 'decada:1980s', '60s', '70s', 'tango', 'bolero', 'folklore', 'oro-maestros']
};

export interface EmotionalCandidate {
  videoId: string;
  title: string;
  channelName: string;
  description: string;
  thumbnailUrl: string;
  durationSec: number;
  views: number;
  tags: string[];
  energy: number;
  country: string;
  role: 'apertura' | 'corazon' | 'puente' | 'cierre';
  qualityGold: boolean;
  authenticity: number;
}

export interface EmotionalOndaScore {
  total: number;
  emotion: number; // 0..25
  quality: number; // 0..20
  sequence: number; // 0..20
  discovery: number; // 0..15
  diversity: number; // 0..10
  story: number; // 0..10
}

export const EMOTIONAL_INTENT_SPECS: Record<
  EmotionalIntentId,
  {
    title: string;
    shortLabel: string;
    subtitle: string;
    preferredMoods: string[];
    energyCurve6: [number, number, number, number, number, number];
    templateId: WaveThoughtTemplateId;
    storyLine: (countriesText: string) => string;
  }
> = {
  emocionar: {
    title: 'Onda Emocional · Piel de Gallina',
    shortLabel: 'Quiero emocionar',
    subtitle: 'Melodías profundas, intimidad y un cierre que queda resonando.',
    preferredMoods: ['mood:intimo', 'mood:nostalgia', 'mood:calma', 'textura:calido', 'textura:acustico'],
    energyCurve6: [2.5, 2.2, 2.8, 1.8, 3.2, 2.4],
    templateId: 'vinilo',
    storyLine: (c) =>
      c
        ? `Viaje en curso (${c}): hay canciones que cruzan fronteras y te abrazan en silencio.`
        : 'Hay melodías que nos hacen sentir en casa, incluso estando lejos.'
  },
  alegria: {
    title: 'Onda Emocional · Alegría & Pulso',
    shortLabel: 'Quiero transmitir alegría',
    subtitle: 'Comienzo luminoso, sorpresas con ritmo y energía que levanta el ánimo.',
    preferredMoods: ['mood:alegria', 'mood:fiesta', 'mood:energia', 'textura:luminoso', 'textura:ritmico'],
    energyCurve6: [3.6, 3.8, 4.0, 3.4, 4.6, 4.2],
    templateId: 'atardecer',
    storyLine: (c) =>
      c
        ? `Segunda parte (${c}): subimos el pulso con ritmos pensados para compartir.`
        : 'Subimos el pulso: música luminosa para celebrar este momento.'
  },
  descubrir: {
    title: 'Onda Emocional · Joyas & Fronteras',
    shortLabel: 'Sorprender y descubrir talentos',
    subtitle: 'Artistas de culto, puentes entre países y grabaciones poco escuchadas.',
    preferredMoods: ['autenticidad:5', 'calidad:oro', 'rol:puente', 'textura:organico', 'textura:crudo'],
    energyCurve6: [3.0, 2.8, 3.4, 2.6, 3.8, 3.0],
    templateId: 'radio',
    storyLine: (c) =>
      c
        ? `Puente cultural (${c}): descubriendo voces y estilos que merecen ser escuchados.`
        : 'Puente de descubrimiento: joyas fuera del radar elegidas por su valor artístico.'
  },
  recuerdos: {
    title: 'Onda Emocional · Memoria & Clásicos',
    shortLabel: 'Quiero despertar recuerdos',
    subtitle: 'Clásicos eternos, nostalgia cálida y canciones que marcaron épocas.',
    preferredMoods: ['mood:nostalgia', 'mood:intimo', 'calidad:oro', 'textura:calido', 'textura:vintage'],
    energyCurve6: [2.6, 2.4, 3.0, 2.0, 3.4, 2.5],
    templateId: 'papel',
    storyLine: (c) =>
      c
        ? `Segunda vuelta (${c}): canciones que guardan épocas enteras en tres minutos.`
        : 'Cada canción guarda una época: seguimos el recorrido de memoria musical.'
  }
};

const SCOPE_COUNTRIES: Record<CulturalScopeId, string[]> = {
  cercano: ['ar', 'argentina', 'uy', 'uruguay', 'cl', 'chile', 'br', 'brasil', 'py', 'paraguay'],
  latam: [
    'ar', 'argentina', 'uy', 'uruguay', 'br', 'brasil', 'co', 'colombia', 'mx', 'mexico',
    'pe', 'peru', 'cl', 'chile', 'cu', 'cuba', 've', 'venezuela', 'pr', 'puerto_rico'
  ],
  mundo: []
};

const COUNTRY_DISPLAY: Record<string, string> = {
  ar: 'Argentina',
  argentina: 'Argentina',
  uy: 'Uruguay',
  uruguay: 'Uruguay',
  br: 'Brasil',
  brasil: 'Brasil',
  co: 'Colombia',
  colombia: 'Colombia',
  mx: 'México',
  mexico: 'México',
  pe: 'Perú',
  peru: 'Perú',
  cl: 'Chile',
  chile: 'Chile',
  cu: 'Cuba',
  cuba: 'Cuba',
  es: 'España',
  espana: 'España',
  us: 'EE. UU.',
  uk: 'Reino Unido',
  gb: 'Reino Unido',
  fr: 'Francia',
  it: 'Italia',
  jp: 'Japón'
};

function parseEnergyFromTags(tags: string[]): number {
  const m = tags.find((t) => /^energia:[1-5]$/.test(t));
  return m ? Number(m.split(':')[1]) : 3;
}

function parseCountryFromTags(tags: string[]): string {
  const c = tags.find((t) => t.startsWith('pais:'));
  return c ? c.slice(5).toLowerCase() : '';
}

function parseAuthenticityFromTags(tags: string[]): number {
  const a = tags.find((t) => /^autenticidad:[1-5]$/.test(t));
  return a ? Number(a.split(':')[1]) : 3;
}

function parseRoleFromTags(tags: string[]): 'apertura' | 'corazon' | 'puente' | 'cierre' {
  if (tags.includes('rol:apertura')) return 'apertura';
  if (tags.includes('rol:cierre')) return 'cierre';
  if (tags.includes('rol:puente')) return 'puente';
  return 'corazon';
}

/**
 * Ordena exactamente 12 candidatos en los 6 actos emocionales de ATLAS DJ 3.0
 * (2 temas por acto) maximizando la curva de energía y la diversidad cultural.
 */
export function sequenceSixActEmotionalArc(
  pool: EmotionalCandidate[],
  design: EmotionalOndaDesign,
  targetCount = 12
): EmotionalCandidate[] {
  const spec = EMOTIONAL_INTENT_SPECS[design.emotion];
  const discoveryWeight = Math.max(0, Math.min(100, design.discoveryRatio)) / 100;
  const remaining = [...pool];
  const picked: EmotionalCandidate[] = [];
  const usedChannels = new Map<string, number>();

  const totalSlots = Math.min(targetCount, remaining.length);
  for (let slot = 0; slot < totalSlots; slot += 1) {
    const actIdx = Math.min(5, Math.floor((slot / Math.max(1, totalSlots)) * 6));
    const targetEnergy = spec.energyCurve6[actIdx];

    let bestIdx = 0;
    let bestVal = -Infinity;

    for (let i = 0; i < remaining.length; i += 1) {
      const c = remaining[i];
      const chKey = c.channelName.toLowerCase();
      const chUsed = usedChannels.get(chKey) || 0;

      // 1. Cercanía a la curva emocional de este acto
      const energyFit = 5 - Math.abs(c.energy - targetEnergy);
      let val = energyFit * 3.0;

      // 2. Coincidencia de mood/textura
      for (const m of spec.preferredMoods) {
        if (c.tags.includes(m)) val += 3.5;
      }

      // 3. Rol narrativo natural (Acto 1 = apertura, Acto 3 = puente, Acto 6 = cierre reservado)
      if (actIdx === 0 && c.role === 'apertura') val += 9.5;
      if (actIdx === 2 && c.role === 'puente') val += 6.5;
      if (actIdx === 5 && c.role === 'cierre') val += 9.5;
      if (actIdx < 5 && c.role === 'cierre' && remaining.length > 2) val -= 6.5;

      // 4. Descubrimiento controlado por el slider del usuario (Acto 3 siempre empuja descubrimiento)
      const isHiddenGem = c.authenticity >= 4 && (c.views === 0 || c.views < 1_500_000);
      const actDiscoveryBoost = actIdx === 2 ? Math.max(discoveryWeight, 0.65) : discoveryWeight;
      if (isHiddenGem) val += actDiscoveryBoost * 7.5;
      if (!isHiddenGem && actDiscoveryBoost < 0.35 && c.views >= 1_500_000) val += 3.0;

      // 5. Calidad editorial + afinación generacional opcional
      if (c.qualityGold) val += 2.8;
      if (design.ageBand) {
        const genTags = AGE_BAND_GENERATION_TAGS[design.ageBand];
        if (genTags && genTags.some((gt) => c.tags.includes(gt))) {
          val += 3.8;
        }
      }

      // 6. Contraste de canal (evitar repetir artista seguido)
      if (chUsed > 0) val -= chUsed * 8.0;

      if (val > bestVal) {
        bestVal = val;
        bestIdx = i;
      }
    }

    const chosen = remaining.splice(bestIdx, 1)[0];
    if (chosen) {
      picked.push(chosen);
      const chKey = chosen.channelName.toLowerCase();
      usedChannels.set(chKey, (usedChannels.get(chKey) || 0) + 1);
    }
  }

  return picked;
}

/**
 * Evalúa una Onda completa según la fórmula editorial:
 *   ONDA = 25·E + 20·Q + 20·S + 15·D + 10·C + 10·H  (0..100)
 */
export function evaluateOndaScore(
  tracks: EmotionalCandidate[],
  design: EmotionalOndaDesign,
  hasStoryCard: boolean
): EmotionalOndaScore {
  if (tracks.length === 0) {
    return { total: 0, emotion: 0, quality: 0, sequence: 0, discovery: 0, diversity: 0, story: 0 };
  }
  const spec = EMOTIONAL_INTENT_SPECS[design.emotion];

  // E (25): coincidencia emocional con los moods de la intención
  const emoHits = tracks.filter((t) => spec.preferredMoods.some((m) => t.tags.includes(m))).length;
  const E = Math.min(1, emoHits / Math.max(1, tracks.length * 0.65));

  // Q (20): calidad artística (calidad:oro + autenticidad >= 4)
  const qualHits = tracks.filter((t) => t.qualityGold || t.authenticity >= 4).length;
  const Q = Math.min(1, qualHits / tracks.length);

  // S (20): secuencia (ajuste a la curva de energía de 6 actos + 0 artistas repetidos consecutivos)
  let seqSum = 0;
  let noConsecutiveDup = 0;
  for (let i = 0; i < tracks.length; i += 1) {
    const actIdx = Math.min(5, Math.floor((i / tracks.length) * 6));
    const diff = Math.abs(tracks[i].energy - spec.energyCurve6[actIdx]);
    seqSum += Math.max(0, 1 - diff / 3.5);
    if (i === 0 || tracks[i].channelName.toLowerCase() !== tracks[i - 1].channelName.toLowerCase()) {
      noConsecutiveDup += 1;
    }
  }
  const S = Math.min(1, (seqSum / tracks.length) * 0.6 + (noConsecutiveDup / tracks.length) * 0.4);

  // D (15): descubrimiento (joyas auténticas / menos masivas)
  const discHits = tracks.filter((t) => t.authenticity >= 4 && (t.views === 0 || t.views < 2_500_000)).length;
  const D = Math.min(1, discHits / Math.max(1, tracks.length * 0.4));

  // C (10): diversidad cultural (países/canales distintos)
  const uniqueCountries = new Set(tracks.map((t) => t.country).filter(Boolean)).size;
  const uniqueChannels = new Set(tracks.map((t) => t.channelName.toLowerCase())).size;
  const C = Math.min(1, (Math.min(uniqueCountries, 4) / 4) * 0.55 + (uniqueChannels / tracks.length) * 0.45);

  // H (10): narrativa (apertura/cierre + pausa poética opcional)
  const hasOpener = tracks[0]?.role === 'apertura' ? 0.3 : 0.15;
  const hasCloser = tracks[tracks.length - 1]?.role === 'cierre' ? 0.3 : 0.15;
  const H = Math.min(1, hasOpener + hasCloser + (hasStoryCard ? 0.4 : 0.25));

  const emotion = Math.round(25 * E);
  const quality = Math.round(20 * Q);
  const sequence = Math.round(20 * S);
  const discovery = Math.round(15 * D);
  const diversity = Math.round(10 * C);
  const story = Math.round(10 * H);

  return {
    total: Math.min(100, emotion + quality + sequence + discovery + diversity + story),
    emotion,
    quality,
    sequence,
    discovery,
    diversity,
    story
  };
}

const NON_MUSIC_TAGS = new Set([
  'cine',
  'cine-oro',
  'cine-diamante',
  'pelicula',
  'pelicula-espanol',
  'pelicula-verificada',
  'documental',
  'charla-musica',
  'modo:charla',
  'formato:charla',
  'formato:entrevista',
  'formato:documental',
  'formato:noticia',
  'formato:pelicula',
  'gemini-rechazado-v1',
  'hablado-excluido',
  'yt-unplayable'
]);

const NON_MUSIC_TITLE_RE =
  /\b(pel[ií]cula\s+completa|full\s+movie|cine\s+completo|cine\s+oro|documental(?:es)?|entrevista|interview|reportaje|charla|conversatorio|podcast|noticiero|noticias\s+en\s+vivo|tr[aá]iler|masterclass|biograf[ií]a\s+completa)\b/i;

/**
 * Guardia estricta 100 % música para ATLAS Emotional DJ:
 * bloquea películas, Cine Oro, documentales, charlas, noticias y videos > 12 min.
 */
export function isPureEmotionalMusicRow(row: {
  title?: string;
  duration_seconds?: number | null;
  tags?: string[] | null;
}): boolean {
  const tags = Array.isArray(row.tags) ? row.tags.map((t) => String(t).toLowerCase()) : [];
  if (tags.some((t) => NON_MUSIC_TAGS.has(t))) return false;
  if (
    !tags.includes('musica-oro') &&
    !tags.includes('joya-oculta') &&
    !tags.includes('musica-platino')
  ) {
    return false;
  }
  const dur = Number(row.duration_seconds || 0);
  if (dur > 0 && (dur < 75 || dur > 720)) return false;
  const title = String(row.title || '');
  if (NON_MUSIC_TITLE_RE.test(title)) return false;
  return true;
}

/**
 * Construye una Onda Emocional completa de 12 temas (+ 1 Onda Escrita breve opcional)
 * usando los Diamantes musicales 18D ya curados en `youapp_index` (US$ 0).
 */
export async function buildAtlasEmotionalOnda(
  design: EmotionalOndaDesign,
  targetCount = 12
): Promise<{ signal: CustomSignal; score: EmotionalOndaScore; voiceIntro: string } | null> {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  const base = String(supabaseUrl).trim().replace(/\/+$/, '');
  const spec = EMOTIONAL_INTENT_SPECS[design.emotion];

  try {
    const randomOffset = Math.floor(Math.random() * 4000);
    const qs = new URLSearchParams({
      select: 'video_id,title,creator_name,description,thumbnail_url,duration_seconds,views,tags',
      tags: 'cs.{"indice:diamante","musica-oro"}',
      limit: '180',
      offset: String(randomOffset)
    });

    const res = await fetch(`${base}/rest/v1/youapp_index?${qs.toString()}`, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`
      },
      signal: AbortSignal.timeout(7500)
    });
    if (!res.ok) return null;
    let rows = (await res.json()) as any[];
    if (!Array.isArray(rows) || rows.length < targetCount) {
      const qsFallback = new URLSearchParams({
        select: 'video_id,title,creator_name,description,thumbnail_url,duration_seconds,views,tags',
        tags: 'cs.{"indice:diamante","musica-oro"}',
        limit: '180',
        offset: '0'
      });
      const resFb = await fetch(`${base}/rest/v1/youapp_index?${qsFallback.toString()}`, {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`
        },
        signal: AbortSignal.timeout(7500)
      });
      if (resFb.ok) {
        const fbRows = (await resFb.json()) as any[];
        if (Array.isArray(fbRows) && fbRows.length > 0) rows = fbRows;
      }
    }
    if (!Array.isArray(rows) || rows.length === 0) return null;

    const scopeAllow = SCOPE_COUNTRIES[design.scope];
    const allCandidates: EmotionalCandidate[] = rows
      .filter(
        (r) =>
          r?.video_id &&
          /^[A-Za-z0-9_-]{11}$/.test(String(r.video_id)) &&
          isPureEmotionalMusicRow(r)
      )
      .map((r) => {
        const tags: string[] = Array.isArray(r.tags) ? r.tags.map(String) : [];
        return {
          videoId: String(r.video_id),
          title: String(r.title || 'Joya ATLAS'),
          channelName: String(r.creator_name || 'ATLAS Diamante'),
          description: String(r.description || ''),
          thumbnailUrl: String(r.thumbnail_url || `https://i.ytimg.com/vi/${r.video_id}/hqdefault.jpg`),
          durationSec: Number(r.duration_seconds || 240),
          views: Number(r.views || 0),
          tags,
          energy: parseEnergyFromTags(tags),
          country: parseCountryFromTags(tags),
          role: parseRoleFromTags(tags),
          qualityGold: tags.includes('calidad:oro'),
          authenticity: parseAuthenticityFromTags(tags)
        };
      });

    // Preferir alcance cultural elegido sin vaciar el pool si el offset trajo pocos de un país
    const inScope =
      scopeAllow.length > 0
        ? allCandidates.filter((c) => c.country && scopeAllow.includes(c.country))
        : allCandidates;
    const workingPool = inScope.length >= targetCount * 2 ? inScope : [...inScope, ...allCandidates];

    // Pasar por embudo único anti-repetición (< 500 temas) antes del secuenciador de 6 actos
    const deduped = finalizeMusicWave(
      workingPool.map((c) => ({
        videoId: c.videoId,
        title: c.title,
        channelName: c.channelName,
        channelTitle: c.channelName,
        description: c.description,
        thumbnailUrl: c.thumbnailUrl,
        durationSec: c.durationSec,
        views: c.views,
        tags: c.tags
      })),
      { targetCount: Math.min(36, workingPool.length), recordServed: false }
    );

    const byId = new Map(workingPool.map((c) => [c.videoId, c]));
    const cleanPool = deduped
      .map((w) => byId.get(w.videoId))
      .filter((x): x is EmotionalCandidate => Boolean(x));

    const orderedTracks = sequenceSixActEmotionalArc(cleanPool, design, targetCount);
    if (orderedTracks.length === 0) return null;

    // Registrar servidos en el tracker diario
    finalizeMusicWave(
      orderedTracks.map((c) => ({
        videoId: c.videoId,
        title: c.title,
        channelName: c.channelName,
        channelTitle: c.channelName,
        description: c.description,
        thumbnailUrl: c.thumbnailUrl,
        durationSec: c.durationSec,
        views: c.views,
        tags: c.tags
      })),
      { targetCount: orderedTracks.length, recordServed: true }
    );

    const includeStory = design.includeStoryCard !== false && orderedTracks.length >= 6;
    const score = evaluateOndaScore(orderedTracks, design, includeStory);

    const countriesFound = Array.from(
      new Set(
        orderedTracks
          .map((t) => COUNTRY_DISPLAY[t.country] || '')
          .filter(Boolean)
      )
    ).slice(0, 3);
    const countriesText = countriesFound.join(' · ');

    const blocks: ScheduleBlock[] = orderedTracks.map((item, idx) => ({
      id: `blk-emo-${idx}-${item.videoId}`,
      position: idx,
      startOffsetSec: 0,
      durationSec: item.durationSec || 240,
      topic: item.title,
      role: idx === 0 ? 'apertura' : idx === orderedTracks.length - 1 ? 'cierre' : 'discovery',
      contentItem: {
        id: item.videoId,
        providerId: item.videoId,
        provider: 'youtube',
        type: 'video',
        title: item.title,
        channelName: item.channelName,
        channelTitle: item.channelName,
        description: item.description,
        thumbnailUrl: item.thumbnailUrl,
        videoUrl: `https://www.youtube.com/watch?v=${item.videoId}`,
        durationSec: item.durationSec,
        views: item.views
      } as any
    }));

    // Insertar 1 única pausa poética breve entre el tema 4 y el 5 (Acto 2 -> Acto 3)
    if (includeStory) {
      const nextTrackThumb =
        orderedTracks[4]?.thumbnailUrl ||
        orderedTracks[3]?.thumbnailUrl ||
        orderedTracks[0]?.thumbnailUrl ||
        '';
      const thoughtBlock = buildWaveThoughtBlock({
        text: spec.storyLine(countriesText),
        templateId: spec.templateId,
        authorName: 'ATLAS DJ',
        photoUrl: nextTrackThumb || undefined,
        position: 4
      });
      blocks.splice(4, 0, thoughtBlock);
      blocks.forEach((b, i) => {
        b.position = i;
      });
    }

    const nowIso = new Date().toISOString();
    const signal: CustomSignal = {
      id: `atlas-emo-${Date.now().toString(36)}`,
      name: spec.title,
      description: `${spec.subtitle} · Puntaje editorial ${score.total}/100`,
      schedule: blocks,
      created_at: nowIso,
      updated_at: nowIso
    } as CustomSignal;

    const voiceIntro = countriesText
      ? `Listo, armé ${spec.title} con joyas de ${countriesText}, pensada en seis actos para vos.`
      : `Listo, armé ${spec.title}, un viaje musical en seis actos pensado para vos.`;

    return { signal, score, voiceIntro };
  } catch {
    return null;
  }
}
