/**
 * ATLAS MUSIC DJ ENGINE V1 — Curador musical edad por edad (US$ 0)
 *
 * Basado en el efecto "reminiscence bump" (época dorada 14-25 años) + energía por hora del día:
 * - Regla 70/20/10: 70% himnos generacionales + 20% versiones en vivo/acústicas + 10% descubrimiento cercano.
 * - Máximo 1 tema por artista/canal por set y memoria persistente de los últimos 60 videos / 12 artistas.
 */

import {
  buildAtlasDraftSignal,
  convertAtlasDraftToCustomSignal,
  dedupeSignalVideosByTrack,
  isNonMusicTalkOrInterview,
  type AtlasDraftSignal
} from './atlasSignalBuilder';
import type { CustomSignal } from './signalTypes';
import { applyDjRegulationToScheduleBlocks, getLocalCountryAffinityBonus } from './atlasEditorialRanker';
import type { PiperAgeRange, PiperGender } from '../audio/piperProfileConfig';
import { supabase, supabaseAnonKey, supabaseUrl } from '../supabase';
import { isVideoMarkedUnplayable } from '../player/videoResilience';
import {
  getTodayServedMusicState,
  isTrackServedToday,
  recordTodayServedTracks,
  syncTodayServedMusicFromCloud
} from './dailyServedMusicTracker';
import { finalizeMusicWave } from './atlasMusicWaveFinalizer';
import { interleaveRepeaterPodcasts12x1 } from './podcastRepeaterBridge';
import {
  avoidConsecutiveSameCountry,
  extractBridgeMetaFromRow
} from './generationalBridgeSequencer';
import {
  searchAtlasSemanticVectors,
  sendAtlasVectorFeedback
} from '../audio/atlasSemanticBrain';
import { findExpertBridgesForTrack } from './atlasExpertBridges';

const DJ_SEEN_VIDEOS_KEY = 'youapp_dj_seen_videos_v1';
const DJ_SEEN_48H_KEY = 'youapp_dj_seen_48h_v1';
const DJ_SEEN_ARTISTS_KEY = 'youapp_dj_seen_artists_v1';
const DJ_BRAIN_KEY = 'youapp_dj_brain_v1';
const DJ_ANTI_REPEAT_48H_MS = 48 * 60 * 60 * 1000;

function readSeen48hMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(DJ_SEEN_48H_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const cutoff = Date.now() - DJ_ANTI_REPEAT_48H_MS;
    const fresh: Record<string, number> = {};
    for (const [vid, ts] of Object.entries(parsed)) {
      const n = Number(ts);
      if (vid && Number.isFinite(n) && n >= cutoff) fresh[vid] = n;
    }
    return fresh;
  } catch {
    return {};
  }
}

function recordSeen48hVideos(videoIds: string[]): void {
  if (typeof window === 'undefined' || videoIds.length === 0) return;
  try {
    const map = readSeen48hMap();
    const now = Date.now();
    for (const vid of videoIds) {
      if (vid) map[vid] = now;
    }
    // Conservar hasta las 400 pistas más recientes dentro de la ventana de 48h
    const entries = Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 400);
    localStorage.setItem(DJ_SEEN_48H_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage quota
  }
}

const INSTRUMENTAL_TRACK_RE =
  /\b(instrumental|piano|guitarra|guitar|cello|violin|bandoneon|quartet|quintet|trio|nocturne|prelude|suite|sonata|symphony|concerto|gymnopedie|clair de lune|oboe|sitar|harp|sax|flute|piazzolla|miles davis|coltrane|bill evans|chet baker|brubeck|herbie hancock|mulatu|paco de lucia|morricone|nino rota|einaudi|max richter|satie|debussy|chopin|bach|vivaldi|arthur verocai|ryo fukui|sakamoto|khruangbin|hermanos gutierrez|casiopea|azymuth|weather report|yusef lateef|mccoy tyner|mingus|pharoah sanders|pugliese|taquito militar)\b/i;

type SonicTexture = 'acustico' | 'nocturno' | 'groove' | 'guitarrero' | 'intimo' | 'electronico';

const ATLAS_EAR_TASTE_KEY = 'youapp_atlas_ear_taste_v1';
const DJ_SEEN_ARTISTS_72H_KEY = 'youapp_dj_seen_artists_72h_v1';
const ARTIST_COOLDOWN_MS = 72 * 60 * 60 * 1000;

type EarTimeSlot = 'manana' | 'tarde' | 'noche';

function getCurrentEarTimeSlot(): EarTimeSlot {
  const h = new Date().getHours();
  if (h >= 6 && h < 13) return 'manana';
  if (h >= 13 && h < 20) return 'tarde';
  return 'noche';
}

function normArtistKey(rawTitle?: string | null, rawChannel?: string | null): string {
  const ch = String(rawChannel || '')
    .replace(/\s*-\s*topic$/i, '')
    .replace(/(VEVO|Official|Oficial|Records|Music)$/i, '')
    .trim();
  const t = String(rawTitle || '').trim();
  const split = t.split(/\s+[-–—|]\s+/);
  const cand =
    split.length >= 2 && split[0].trim().length >= 2 && split[0].trim().length <= 38
      ? split[0].trim()
      : ch;
  return cand
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 36);
}

function readSeenArtists72hMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(DJ_SEEN_ARTISTS_72H_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object') return {};
    const cutoff = Date.now() - ARTIST_COOLDOWN_MS;
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const ts = Number(v || 0);
      if (k && ts >= cutoff) clean[k] = ts;
    }
    return clean;
  } catch {
    return {};
  }
}

function recordSeenArtists72h(tracks: Array<{ title?: string | null; channelName?: string | null }>): void {
  if (typeof window === 'undefined') return;
  try {
    const map = readSeenArtists72hMap();
    const now = Date.now();
    for (const tr of tracks) {
      const key = normArtistKey(tr.title, tr.channelName);
      if (key && key.length >= 2) map[key] = now;
    }
    const entries = Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 320);
    localStorage.setItem(DJ_SEEN_ARTISTS_72H_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage quota
  }
}

interface EarSlotBucket {
  textures: Record<string, number>;
  pillars: Record<string, number>;
}

interface AtlasEarTasteState {
  textures: Record<string, number>;
  pillars: Record<string, number>;
  byTimeSlot: Record<EarTimeSlot, EarSlotBucket>;
  /** Aprendizaje real de transiciones ganadoras A -> B (textura y artista) */
  transitions: Record<string, number>;
  /** Artistas amados (likes/completados) para deslizar 1 «Guiño Personal» silencioso en mitad de la señal */
  lovedArtists: Record<string, number>;
  lastCompleted?: { texture: string; artist: string; ts: number } | null;
}

function emptySlotBucket(): EarSlotBucket {
  return { textures: {}, pillars: {} };
}

function readAtlasEarTaste(): AtlasEarTasteState {
  const empty: AtlasEarTasteState = {
    textures: {},
    pillars: {},
    byTimeSlot: { manana: emptySlotBucket(), tarde: emptySlotBucket(), noche: emptySlotBucket() },
    transitions: {},
    lovedArtists: {},
    lastCompleted: null
  };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(ATLAS_EAR_TASTE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    return {
      textures: parsed?.textures && typeof parsed.textures === 'object' ? parsed.textures : {},
      pillars: parsed?.pillars && typeof parsed.pillars === 'object' ? parsed.pillars : {},
      byTimeSlot: {
        manana: parsed?.byTimeSlot?.manana?.textures ? parsed.byTimeSlot.manana : emptySlotBucket(),
        tarde: parsed?.byTimeSlot?.tarde?.textures ? parsed.byTimeSlot.tarde : emptySlotBucket(),
        noche: parsed?.byTimeSlot?.noche?.textures ? parsed.byTimeSlot.noche : emptySlotBucket()
      },
      transitions: parsed?.transitions && typeof parsed.transitions === 'object' ? parsed.transitions : {},
      lovedArtists: parsed?.lovedArtists && typeof parsed.lovedArtists === 'object' ? parsed.lovedArtists : {},
      lastCompleted: parsed?.lastCompleted && typeof parsed.lastCompleted === 'object' ? parsed.lastCompleted : null
    };
  } catch {
    return empty;
  }
}

/**
 * Aprendizaje real del oído editorial de ATLAS:
 * - Separa gusto por franja horaria (Mañana / Tarde / Noche) + perfil global.
 * - Aprende transiciones ganadoras A -> B (textura y artista) cuando completás 2 temas seguidos.
 * - 'like' / 'complete' -> refuerza (+2 / +1.2); 'fast_skip' (< 15s o «Otro») -> atenúa (-1.5).
 */
export function recordAtlasEarFeedback(
  track: { title?: string | null; channelName?: string | null; creator_name?: string | null; tags?: string[] | null },
  signal: 'like' | 'complete' | 'fast_skip'
): void {
  if (typeof window === 'undefined') return;
  try {
    const creator = track.creator_name || track.channelName;
    const profile = classifyTrackFipProfile({
      title: track.title,
      creator_name: creator,
      tags: track.tags
    });
    const artistKey = normArtistKey(track.title, creator);
    const delta = signal === 'like' ? 2 : signal === 'complete' ? 1.2 : -1.5;
    const state = readAtlasEarTaste();
    const slotKey = getCurrentEarTimeSlot();
    const slotBucket = state.byTimeSlot[slotKey] || emptySlotBucket();
    const clamp = (v: number) => Math.max(-10, Math.min(18, Number(v.toFixed(2))));

    // 1. Perfil global + perfil de la franja horaria actual
    state.textures[profile.texture] = clamp((state.textures[profile.texture] || 0) + delta);
    slotBucket.textures[profile.texture] = clamp((slotBucket.textures[profile.texture] || 0) + delta);
    if (profile.pillar && profile.pillar !== 'general') {
      state.pillars[profile.pillar] = clamp((state.pillars[profile.pillar] || 0) + delta * 0.8);
      slotBucket.pillars[profile.pillar] = clamp((slotBucket.pillars[profile.pillar] || 0) + delta * 0.8);
    }
    state.byTimeSlot[slotKey] = slotBucket;

    // 2. Aprendizaje de transiciones ganadoras A -> B (ventana de 12 min desde el tema anterior completado)
    const now = Date.now();
    if (state.lastCompleted && now - state.lastCompleted.ts <= 12 * 60 * 1000) {
      const trDelta = signal === 'like' ? 1.6 : signal === 'complete' ? 1.2 : -1.3;
      const texPair = `tex:${state.lastCompleted.texture}->${profile.texture}`;
      state.transitions[texPair] = clamp((state.transitions[texPair] || 0) + trDelta);
      if (state.lastCompleted.artist && artistKey && state.lastCompleted.artist !== artistKey) {
        const artPair = `art:${state.lastCompleted.artist}->${artistKey}`;
        state.transitions[artPair] = clamp((state.transitions[artPair] || 0) + trDelta * 1.2);
      }
      // Mantener el mapa de transiciones acotado a las 160 más fuertes
      const trEntries = Object.entries(state.transitions);
      if (trEntries.length > 180) {
        state.transitions = Object.fromEntries(
          trEntries.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 160)
        );
      }
    }

    if (signal === 'complete') {
      state.lastCompleted = { texture: profile.texture, artist: artistKey, ts: now };
    }
    if ((signal === 'like' || signal === 'complete') && artistKey && artistKey.length >= 2) {
      state.lovedArtists[artistKey] = clamp((state.lovedArtists[artistKey] || 0) + (signal === 'like' ? 2.5 : 1));
      const lovedEntries = Object.entries(state.lovedArtists);
      if (lovedEntries.length > 80) {
        state.lovedArtists = Object.fromEntries(lovedEntries.sort((a, b) => b[1] - a[1]).slice(0, 60));
      }
    }

    localStorage.setItem(ATLAS_EAR_TASTE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota
  }
}

function getAtlasEarBonus(
  row: { title?: string | null; creator_name?: string | null; tags?: string[] | null; views?: number | null; likes?: number | null },
  taste: AtlasEarTasteState,
  seenArtists72h?: Record<string, number>
): number {
  const profile = classifyTrackFipProfile(row);
  const slotBucket = taste.byTimeSlot[getCurrentEarTimeSlot()] || emptySlotBucket();
  // 70% oído de esta franja horaria (Mañana/Tarde/Noche) + 30% oído global
  const texScore = (slotBucket.textures[profile.texture] || 0) * 0.7 + (taste.textures[profile.texture] || 0) * 0.3;
  const pilScore = (slotBucket.pillars[profile.pillar] || 0) * 0.7 + (taste.pillars[profile.pillar] || 0) * 0.3;
  let bonus = texScore * 0.65 + pilScore * 0.4;
  // Anti-fatiga de artista (48–72h): priorizar artistas frescos que no escuchaste recientemente
  if (seenArtists72h) {
    const artKey = normArtistKey(row.title, row.creator_name);
    if (artKey && seenArtists72h[artKey]) {
      bonus -= 3.2;
    }
  }
  const tags = Array.isArray(row.tags) ? row.tags : [];
  if (tags.includes('calidad:spam') || tags.includes('autenticidad:1')) bonus -= 12;
  if (tags.includes('indice:bajo') || tags.includes('version-duplicada')) bonus -= 4;
  if (tags.includes('indice:diamante')) bonus += 3.5;
  else if (tags.includes('indice:platino')) bonus += 2.0;
  if (tags.includes('calidad:oro')) bonus += 2.2;
  if (tags.includes('alta-aprobacion')) bonus += 1.8;
  if (tags.includes('autenticidad:5')) bonus += 1.2;
  const views = Number(row.views || 0);
  const likes = Number(row.likes || 0);
  if (views >= 300 && likes > 0) {
    const ratio = likes / views;
    if (ratio >= 0.045) bonus += 2.4;
    else if (ratio >= 0.03) bonus += 1.5;
    else if (views >= 2000 && ratio < 0.008) bonus -= 2.5;
  }
  return bonus;
}

function classifyTrackFipProfile(row: {
  title?: string | null;
  creator_name?: string | null;
  tags?: string[] | null;
}): { energy: 1 | 2 | 3 | 4; isInstrumental: boolean; pillar: string; texture: SonicTexture } {
  const tags = Array.isArray(row.tags) ? row.tags : [];
  const hay = `${row.title || ''} ${row.creator_name || ''}`;

  const pillar =
    tags.find((t) => t.startsWith('oro-')) ||
    tags.find((t) => t !== 'musica' && t !== 'musica-curada' && t !== 'joya-oculta' && t !== 'musica-oro') ||
    'general';

  const isInstrumental =
    tags.some((t) =>
      ['oro-maestros', 'clasica-intima', 'neoclassical', 'krautrock-ambient', 'italian-library', 'japan-jazz'].includes(
        t
      )
    ) || INSTRUMENTAL_TRACK_RE.test(hay);

  let energy: 1 | 2 | 3 | 4 = 2;
  if (
    tags.some((t) => ['deep-funk', 'boogie-funk', 'afrobeat', 'joyas-peak'].includes(t)) ||
    /\b(sex machine|superstition|give up the funk|ji ji ji|de musica ligera|matador|smells like teen spirit|respect|sparkle|ride on time|move on up|sultans of swing|libertango|taquito militar|birdland|chameleon)\b/i.test(
      hay
    )
  ) {
    energy = 4;
  } else if (
    tags.some((t) => ['oro-soul', 'oro-mundo', 'oro-clasicos', 'city-pop', 'brasil-culto', 'latin-groove'].includes(t)) ||
    /\b(plastic love|taj mahal|sir duke|thank you|more bounce|persiana americana|all along the watchtower|bohemian rhapsody|heroes|take five|so what|watermelon man)\b/i.test(
      hay
    )
  ) {
    energy = 3;
  } else if (
    tags.some((t) => ['oro-maestros', 'clasica-intima', 'krautrock-ambient', 'downtempo', 'joyas-outro', 'bolero-culto'].includes(t)) ||
    /\b(nocturne|gymnopedie|clair de lune|oblivion|adios nonino|alfonsina|almost blue|blue in green|naima|waltz for debby|nuvole bianche|nature of daylight|hallelujah|redemption song|fast car|muchacha|little wing|goodbye pork pie hat)\b/i.test(
      hay
    )
  ) {
    energy = 1;
  }

  let texture: SonicTexture = 'groove';
  if (
    tags.some((t) => ['clasica-intima', 'neoclassical', 'bolero-culto', 'tango-clasico'].includes(t)) ||
    /\b(nocturne|piano|bolero|chopin|satie|debussy|bill evans|chet baker|almost blue|gymnopedie|unplugged|ballad)\b/i.test(hay)
  ) {
    texture = 'intimo';
  } else if (
    tags.some((t) => ['downtempo', 'krautrock-ambient', 'italian-library', 'japan-jazz', 'exp-colors'].includes(t)) ||
    /\b(portishead|massive attack|air |khruangbin|nujabes|sade|erykah badu|d'angelo|midnight|blue in green|ambient)\b/i.test(hay)
  ) {
    texture = 'nocturno';
  } else if (
    tags.some((t) => ['exp-cercle', 'exp-boiler-room', 'exp2-ninjatune', 'exp3-dekmantel'].includes(t)) ||
    /\b(daft punk|aphex twin|boards of canada|bonobo|kaytranada|fred again|electronic|techno|house|synth|kraftwerk)\b/i.test(hay)
  ) {
    texture = 'electronico';
  } else if (
    tags.some((t) => ['bossa-nova', 'folklore-culto', 'exp-blogotheque', 'exp-sofar', 'exp-tiny-desk'].includes(t)) ||
    /\b(bossa|acustic|acoustic|tiny desk|take away show|unplugged|folk|guitarra|jobim|joao gilberto|mercedes sosa|yupanqui)\b/i.test(hay)
  ) {
    texture = 'acustico';
  } else if (
    tags.some((t) => ['deep-funk', 'boogie-funk', 'afrobeat', 'city-pop', 'latin-groove', 'disco-oro', 'oro-soul', 'exp-fania', 'exp-habibi-funk'].includes(t)) ||
    /\b(funk|disco|soul|salsa|afrobeat|boogie|city pop|groove|motown|stax|daptone)\b/i.test(hay)
  ) {
    texture = 'groove';
  } else if (
    /\b(rock|punk|grunge|metal|nirvana|clash|strokes|redondos|divididos|soda stereo|spinetta|charly|pink floyd|hendrix|zeppelin|kexp)\b/i.test(hay)
  ) {
    texture = 'guitarrero';
  }

  return { energy, isInstrumental, pillar, texture };
}

// Matriz de suavidad de transición entre texturas sonoras (mayor valor = salto más brusco)
function textureJumpPenalty(a: SonicTexture, b: SonicTexture): number {
  if (a === b) return 0.35; // leve preferencia por variedad sin romper el clima
  const pair = [a, b].sort().join('|');
  const harshPairs: Record<string, number> = {
    'guitarrero|intimo': 3.2,
    'electronico|intimo': 2.8,
    'acustico|electronico': 2.6,
    'acustico|guitarrero': 1.4,
    'electronico|guitarrero': 1.5,
    'groove|intimo': 1.3
  };
  return harshPairs[pair] ?? 0.4;
}

type DjCuratorTier = 'reconocido' | 'joya' | 'sorpresa';
type DjCurveMode = 'arc' | 'relax' | 'energy';

function classifyDjTier(row: { tags?: string[] | null; views?: number | null }): DjCuratorTier {
  const tags = Array.isArray(row.tags) ? row.tags : [];
  const views = Number(row.views || 0);
  const isRecognized =
    tags.includes('artista-verificado') ||
    tags.includes('melomano-culto') ||
    tags.includes('musica-oro') ||
    tags.some((t) => t.startsWith('top100-')) ||
    views >= 250_000;
  if (isRecognized) return 'reconocido';
  const isCultGem =
    tags.includes('indice:diamante') ||
    tags.includes('musica-platino') ||
    tags.includes('especialista-curado') ||
    tags.includes('audio-audiophile') ||
    tags.includes('sesiones-expertos');
  if (isCultGem) return 'joya';
  return 'sorpresa';
}

function resolveDjCurveMode(themeLabel?: string, isNight?: boolean): DjCurveMode {
  const low = String(themeLabel || '').toLowerCase();
  if (/\b(correr|energ[ií]a|afrobeat|funk|samba|salsa|disco)\b/i.test(low)) return 'energy';
  if (isNight || /\b(tranquilo|downtempo|ambient|piano|cl[aá]sica|noche|relax|bolero)\b/i.test(low)) return 'relax';
  return 'arc';
}

type DiamanteTrinityGenre = 'blues' | 'soul' | 'jazz';
type DiamanteClockSlot = 'blues' | 'soul' | 'jazz' | 'mundo-jfi' | 'mundo-culto' | 'argentina' | 'brasil';

function classifyDiamanteClockBucket(row: {
  title?: string | null;
  creator_name?: string | null;
  tags?: string[] | null;
}): DiamanteClockSlot | null {
  const tags = Array.isArray(row.tags) ? row.tags : [];
  const hay = `${row.title || ''} ${row.creator_name || ''}`;
  if (
    tags.some((t) => ['top100-brasil', 'brasil-culto', 'far-out', 'mr-bongo'].includes(t)) ||
    /\b(elis regina|tom jobim|ant[oô]nio carlos jobim|jo[aã]o gilberto|milton nascimento|chico buarque|caetano veloso|gilberto gil|gal costa|maria beth[aâ]nia|tim maia|jorge ben|arthur verocai|marcos valle|azymuth|baden powell|hermeto pascoal|l[oô] borges|novos baianos|djavan|marisa monte|cartola|paulinho da viola|toquinho|vinicius de moraes|astrud gilberto|banda black rio|bossa|samba|mpb)\b/i.test(
      hay
    )
  ) {
    return 'brasil';
  }
  // Puesto #5 del Reloj Diamante = "Tu País" (Perú en PE, México en MX, Colombia en CO, Argentina en AR, etc.)
  // con respaldo suave en clásicos rioplatenses/argentinos si el país activo tiene pocas joyas en el lote.
  if (
    getLocalCountryAffinityBonus({
      title: row.title || '',
      channelTitle: row.creator_name || '',
      tags
    }) > 0 ||
    tags.some((t) => ['top100-argentina', 'rioplatense-culto', 'tango', 'tango-culto', 'folklore-culto'].includes(t)) ||
    /\b(spinetta|charly garc[ií]a|ser[uú] gir[aá]n|pescado rabioso|invisible|gustavo cerati|soda stereo|piazzolla|gardel|troilo|pugliese|goyeneche|mercedes sosa|atahualpa yupanqui|le[oó]n gieco|fito p[aá]ez|juana molina|litto nebbia|crucis|gato barbieri|amelita baltar|tango)\b/i.test(
      hay
    )
  ) {
    return 'argentina';
  }
  if (
    tags.some((t) => ['city-pop', 'japan-jazz', 'japan-ambient', 'top100-japon', 'top100-francia', 'top100-italia', 'chanson-cine', 'italian-library', 'italian-groove', 'french-groove'].includes(t)) ||
    /\b(tatsuro yamashita|mariya takeuchi|taeko onuki|anri|miki matsubara|junko ohashi|casiopea|t-square|masayoshi takanaka|ryo fukui|hiroshi suzuki|ryuichi sakamoto|haruomi hosono|hiroshi yoshimura|midori takada|joe hisaishi|nujabes|ichiko aoba|hiromi|fran[çc]oise hardy|serge gainsbourg|edith piaf|cortex|ennio morricone|piero umiliani|alessandro alessandroni|lucio battisti|franco battiato|pino daniele|nino rota)\b/i.test(
      hay
    )
  ) {
    return 'mundo-jfi';
  }
  return classifyDiamanteTrinity(row) || 'mundo-culto';
}

function buildDiamanteRadioClock12(): DiamanteClockSlot[] {
  const openTrinity = (['blues', 'soul', 'jazz'] as DiamanteTrinityGenre[]).sort(() => Math.random() - 0.5);
  const closeTrinity = (['jazz', 'soul', 'blues'] as DiamanteTrinityGenre[]).sort(() => Math.random() - 0.5);
  const finalCloser = closeTrinity[Math.floor(Math.random() * closeTrinity.length)];
  const worldPair: [DiamanteClockSlot, DiamanteClockSlot] =
    Math.random() < 0.5 ? ['mundo-jfi', 'mundo-culto'] : ['mundo-culto', 'mundo-jfi'];
  // #1-#3: Blues/Soul/Jazz (rotativo) · #4: Japón/Francia/Italia o África/Salsa/Piano/Culto
  // #5: Argentina · #6-#7: Brasil (2) · #8: la otra escala Mundo/Culto · #9-#12: Jazz/Soul/Blues (4)
  return [
    openTrinity[0],
    openTrinity[1],
    openTrinity[2],
    worldPair[0],
    'argentina',
    'brasil',
    'brasil',
    worldPair[1],
    closeTrinity[0],
    closeTrinity[1],
    closeTrinity[2],
    finalCloser
  ];
}

function classifyDiamanteTrinity(row: {
  title?: string | null;
  creator_name?: string | null;
  tags?: string[] | null;
}): DiamanteTrinityGenre | null {
  const tags = Array.isArray(row.tags) ? row.tags : [];
  const hay = `${row.title || ''} ${row.creator_name || ''}`;
  if (
    tags.includes('blues-archivo') ||
    /\b(blues|b\.?\s*b\.?\s*king|muddy waters|howlin'? wolf|albert king|freddie king|buddy guy|john lee hooker|stevie ray vaughan|otis rush|junior wells|albert collins|mississippi john hurt|t-bone walker|robert johnson|magic sam|koko taylor|big mama thornton|taj mahal|derek trucks|susan tedeschi)\b/i.test(
      hay
    )
  ) {
    return 'blues';
  }
  if (
    tags.some((t) =>
      ['oro-soul', 'rare-soul', 'southern-soul', 'northern-soul', 'sweet-soul', 'modern-soul', 'neo-soul', 'deep-funk', 'boogie-funk', 'daptone', 'big-crown', 'colemine', 'numero-group'].includes(
        t
      )
    ) ||
    /\b(aretha franklin|etta james|otis redding|marvin gaye|bill withers|al green|sam cooke|curtis mayfield|donny hathaway|roberta flack|minnie riperton|charles bradley|sharon jones|lee fields|thee sacred souls|lady wray|cleo sol|sade|erykah badu|cymande|shuggie otis|terry callier|roy ayers|soul|funk)\b/i.test(
      hay
    )
  ) {
    return 'soul';
  }
  if (
    tags.some((t) =>
      ['oro-maestros', 'oro-jazz', 'spiritual-jazz', 'uk-jazz', 'jazz-funk', 'japan-jazz', 'black-jazz', 'blue-note', 'ecm-records', 'impulse-records', 'cti-records'].includes(
        t
      )
    ) ||
    /\b(miles davis|john coltrane|alice coltrane|bill evans|chet baker|thelonious monk|ahmad jamal|grant green|kenny burrell|wayne shorter|herbie hancock|keith jarrett|oscar peterson|stan getz|ryo fukui|hiroshi suzuki|kamasi washington|yussef dayes|tigran hamasyan|gogo penguin|nina simone|billie holiday|ella fitzgerald|sarah vaughan|yusef lateef|wes montgomery|jazz)\b/i.test(
      hay
    )
  ) {
    return 'jazz';
  }
  return null;
}

const LIVE_HUMAN_SESSION_RE =
  /\b(tiny desk|live on kexp|kexp|a colors show|colorsxstudios|blogoth[eè]que|take away show|audiotree|encuentro en el estudio|unplugged|ac[uú]stico|acoustic session|live at|live in|en vivo|live session|npr music|bbc radio 6|maida vale|arte concert)\b/i;

function isLiveHumanSessionTrack(row: { title?: string | null; creator_name?: string | null; tags?: string[] | null }): boolean {
  const tags = Array.isArray(row.tags) ? row.tags : [];
  if (
    tags.some((t) =>
      ['sesiones-expertos', 'exp-tiny-desk', 'exp-kexp', 'exp-colors', 'exp-blogotheque', 'exp-audiotree', 'encuentro-estudio', 'tipo:sesion_intima'].includes(
        t
      )
    )
  ) {
    return true;
  }
  return LIVE_HUMAN_SESSION_RE.test(`${row.title || ''} ${row.creator_name || ''}`);
}

function buildDjSlotReason(params: {
  slot: number;
  total: number;
  tier: DjCuratorTier;
  energy: 1 | 2 | 3 | 4;
  texture: SonicTexture;
  isInstrumental: boolean;
  isLiveHuman?: boolean;
  isPersonalWink?: boolean;
  isBreathBeforeClimax?: boolean;
  isGoosebumpPeak?: boolean;
  isBridgedSurprise?: boolean;
  trinityGenre?: DiamanteClockSlot | null;
  tags: string[];
  prevTexture?: SonicTexture;
  prevEnergy?: number;
}): string {
  const {
    slot,
    total,
    tier,
    energy,
    texture,
    isInstrumental,
    isLiveHuman,
    isPersonalWink,
    isBreathBeforeClimax,
    isGoosebumpPeak,
    isBridgedSurprise,
    trinityGenre,
    tags,
    prevTexture,
    prevEnergy
  } = params;
  const ratio = slot / Math.max(1, total - 1);
  const isDiamante = tags.includes('indice:diamante');
  const isAudiophile = tags.includes('audio-audiophile');
  const countryTag = tags.find((t) => t.startsWith('pais:'));
  const country = countryTag
    ? countryTag.slice(5).replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    : '';
  const textureEs: Record<SonicTexture, string> = {
    acustico: 'acústica',
    intimo: 'íntima',
    groove: 'con groove',
    guitarrero: 'eléctrica',
    electronico: 'atmosférica'
  };

  if (trinityGenre) {
    const labelMap: Record<DiamanteClockSlot, string> = {
      blues: 'Blues',
      soul: 'Soul',
      jazz: 'Jazz',
      'mundo-jfi': 'Japón · Francia · Italia',
      'mundo-culto': 'Mundo · Salsa · África · Piano & Culto',
      argentina: 'Argentina',
      brasil: 'Brasil'
    };
    if (slot === 0) return `Apertura Diamante · ${labelMap[trinityGenre]} de excelencia para atrapar desde el primer acorde.`;
    if (slot === 1) return `Tridente Diamante · ${labelMap[trinityGenre]} audiófilo que eleva el pulso inicial.`;
    if (slot === 2) return `Tridente Diamante · ${labelMap[trinityGenre]} de culto para completar el trío de apertura.`;
    if (slot === 3) return `Escala #4 · Joya de ${labelMap[trinityGenre]} para abrir el horizonte.`;
    if (slot === 4) return `Escala Argentina · Obra esencial de nuestra música en el corazón del set.`;
    if (slot === 5 || slot === 6) return `Bloque Brasil (${slot - 4}/2) · Calidez y groove brasileño en secuencia.`;
    if (slot === 7) return `Escala #8 · Joya de ${labelMap[trinityGenre]} antes del regreso al tridente.`;
    if (slot === total - 1) return `Cierre Diamante · ${labelMap[trinityGenre]} inolvidable para despedir la señal.`;
    return `Vuelta al Tridente · ${labelMap[trinityGenre]} de alta fidelidad hacia el cierre.`;
  }

  if (slot === 0) {
    if (isDiamante) return 'Apertura · Joya Diamante audiófila elegida para abrir con autoridad.';
    if (tier === 'reconocido') return 'Apertura · Clásico reconocido para entrar en clima desde el primer acorde.';
    return `Apertura · Entrada ${textureEs[texture]} para marcar el pulso de la señal.`;
  }

  if (slot === total - 1) {
    return isInstrumental
      ? 'Cierre inolvidable · Pasaje instrumental cálido para despedir el recorrido sin apuro.'
      : 'Cierre inolvidable · Clásico emotivo para dejarte con ganas de volver.';
  }

  if (isPersonalWink) {
    return 'Guiño personal · Del linaje que ya te emocionó en escuchas anteriores.';
  }

  if (isBreathBeforeClimax) {
    return 'Respiro antes del clímax · Pausa íntima para que el pico siguiente pegue más fuerte.';
  }

  if (isGoosebumpPeak) {
    return isLiveHuman
      ? 'Pico emocional · Toma en vivo de altísimo Ratio de Amor en el corazón del set.'
      : 'Pico emocional · Obra de mayor impacto y Ratio de Amor de toda la selección.';
  }

  if (tier === 'sorpresa') {
    if (isBridgedSurprise) {
      return country
        ? `Sorpresa con puente · Descubrimiento de ${country} que conecta directo con el clima anterior.`
        : `Sorpresa con puente · Joya poco conocida que enlaza textura y época con el tema previo.`;
    }
    return country
      ? `Sorpresa · Descubrimiento poco conocido de ${country} afín a tu oído.`
      : `Sorpresa · Joya poco conocida que suma frescura manteniendo la textura ${textureEs[texture]}.`;
  }

  if (isLiveHuman && (slot === 3 || slot === 8)) {
    return 'Toma humana en vivo · Sesión íntima sin artificios para que la señal respire.';
  }

  if (ratio >= 0.8) {
    return isInstrumental
      ? 'Cierre · Pasaje instrumental cálido para despedir el recorrido sin apuro.'
      : 'Cierre · Bajada emocional y final memorable para cerrar la señal.';
  }

  if (ratio >= 0.55 && ratio < 0.8) {
    if (prevEnergy && energy > prevEnergy) {
      return isAudiophile
        ? 'Clímax · Subida de energía con grabación de referencia para el punto alto.'
        : 'Clímax · Subida intencional de energía para levantar el pulso de la lista.';
    }
    return 'Clímax · Punto central de la señal con interpretación de alto impacto.';
  }

  if (prevTexture && prevTexture === texture) {
    return tier === 'joya'
      ? `Conexión · Joya de culto que sostiene la textura ${textureEs[texture]} con otro color.`
      : `Conexión · Transición suave en textura ${textureEs[texture]} para consolidar el clima.`;
  }

  return country
    ? `Conexión · Contraste elegante hacia ${country} para mantener viva la escucha.`
    : `Conexión · Giro ${textureEs[texture]} equilibrado respecto al tema anterior.`;
}

const FEMALE_VOCAL_HINT_RE =
  /\b(aretha franklin|etta james|nina simone|billie holiday|ella fitzgerald|sarah vaughan|amy winehouse|dinah washington|elis regina|gal costa|maria beth[aâ]nia|marisa monte|sade|erykah badu|lauryn hill|chavela vargas|mercedes sosa|mariya takeuchi|taeko onuki|anri|norah jones|sharon jones|roberta flack|minnie riperton|cleo sol|natalia lafourcade|silvana estrada|leyla mccalla|laurie android|laurie anderson|lady wray|omara portuondo|edith piaf|fran[çc]oise hardy|rosana|joni mitchell|juana molina|mina)\b/i;

const ANALOG_REVIVAL_LABEL_RE =
  /\b(daptone|big crown|colemine|stones throw|analog africa|habibi funk|thee sacred souls|sharon jones|charles bradley|lee fields|khruangbin|leon bridges|michael kiwanuka|cleo sol|sault|lady wray)\b/i;

function inferTrackEraYear(row: { title?: string | null; creator_name?: string | null; tags?: string[] | null }): number | null {
  const tags = Array.isArray(row.tags) ? row.tags : [];
  const hay = `${row.title || ''} ${row.creator_name || ''}`;
  // Sellos de revival analógico grabado en cinta: puente natural con los 60s/70s
  if (ANALOG_REVIVAL_LABEL_RE.test(hay)) return 1972;
  for (const t of tags) {
    const m = String(t).match(/^(?:decada:|decade-)?(19[4-9]0|20[0-2]0)s$/i);
    if (m) return Number(m[1]) + 5;
  }
  const ym = hay.match(/\b(19[4-9]\d|20[0-2]\d)\b/);
  if (ym) return Number(ym[1]);
  return null;
}

function inferTrackLangAndRegister(
  row: { title?: string | null; creator_name?: string | null; tags?: string[] | null; language?: string | null },
  isInstrumental: boolean
): { lang: string; register: 'instrumental' | 'femenina' | 'masculina' } {
  const tags = Array.isArray(row.tags) ? row.tags : [];
  const hay = `${row.title || ''} ${row.creator_name || ''}`;
  let lang = String(row.language || '').toLowerCase().slice(0, 2);
  if (!lang || lang === 'un' || lang === 'xx') {
    if (tags.some((t) => /argentina|espana|mexico|colombia|uruguay|chile|peru|cuba|tango|folklore|bolero|flamenco/i.test(t)) || /[ñ¿¡áéíóú]/i.test(hay)) {
      lang = 'es';
    } else if (tags.some((t) => /brasil|portugal|bossa|mpb/i.test(t)) || /[ãõçê]/i.test(hay)) {
      lang = 'pt';
    } else if (tags.some((t) => /francia|chanson/i.test(t))) {
      lang = 'fr';
    } else if (tags.some((t) => /japon|city-pop/i.test(t)) || /[\u3040-\u30ff\u4e00-\u9faf]/.test(hay)) {
      lang = 'ja';
    } else if (tags.some((t) => /italia/i.test(t))) {
      lang = 'it';
    } else {
      lang = 'en';
    }
  }
  const register: 'instrumental' | 'femenina' | 'masculina' = isInstrumental
    ? 'instrumental'
    : tags.includes('voces-femeninas') || FEMALE_VOCAL_HINT_RE.test(hay)
      ? 'femenina'
      : 'masculina';
  return { lang, register };
}

/**
 * ATLAS DJ MASTER CURATOR — Secuenciador de 4 Actos + Transiciones T(a,b):
 * - Curva de energía adaptada al modo (arc / relax / energy).
 * - Optimiza cada transición por Energía + Textura + Época + Idioma/Registro (FIP) + Transiciones aprendidas A->B + Variedad + Novedad.
 * - Genera explicación editorial (`djReason`) por cada ubicación.
 */
function sequenceTracksFipKexp<
  T extends {
    title?: string | null;
    creator_name?: string | null;
    tags?: string[] | null;
    views?: number | null;
    likes?: number | null;
    duration_seconds?: number | null;
    language?: string | null;
    isPersonalWink?: boolean;
  }
>(
  tracks: T[],
  isNight: boolean,
  curveMode: DjCurveMode = isNight ? 'relax' : 'arc',
  trinityOrder?: DiamanteClockSlot[]
): Array<T & { djReason?: string }> {
  if (tracks.length <= 3) {
    return tracks.map((t, idx) => ({
      ...t,
      djReason: idx === 0 ? 'Apertura · Selección directa de ATLAS DJ.' : 'Conexión · Continuidad musical curada.'
    }));
  }

  const earTaste = readAtlasEarTaste();
  const pool = tracks.map((track) => {
    const profile = classifyTrackFipProfile(track);
    const { lang, register } = inferTrackLangAndRegister(track, profile.isInstrumental);
    const views = Number(track.views || 0);
    const likes = Number(track.likes || 0);
    const loveRatio = views >= 300 ? likes / views : 0;
    return {
      track,
      profile,
      tier: classifyDjTier(track),
      eraYear: inferTrackEraYear(track),
      lang,
      register,
      loveRatio,
      trinityGenre: classifyDiamanteClockBucket(track),
      isLiveHuman: isLiveHumanSessionTrack(track),
      isPersonalWink: Boolean(track.isPersonalWink),
      artistKey: normArtistKey(track.title, track.creator_name)
    };
  });

  const distinctLangsInPool = new Set(pool.map((p) => p.lang)).size;
  const n = pool.length;
  const breathSlot = n >= 10 && curveMode === 'arc' ? Math.floor(n * 0.6) : -1; // ~puesto #8 (idx 7)
  const peakSlot = n >= 10 && curveMode === 'arc' ? breathSlot + 1 : Math.floor(n * 0.65); // ~puesto #9 (idx 8)
  const winkSlot = n >= 8 ? Math.floor(n * 0.5) : -1; // ~puesto #7 (idx 6)

  const targetEnergyForSlot = (idx: number): number => {
    if (idx === breathSlot) return 1.5; // Respiro íntimo antes del clímax
    if (idx === peakSlot) return 4;     // Pico Piel de Gallina
    const ratio = idx / Math.max(1, n - 1);
    if (curveMode === 'relax') {
      if (ratio < 0.25) return 2;
      if (ratio < 0.65) return 1.8;
      return 1;
    }
    if (curveMode === 'energy') {
      if (ratio < 0.2) return 3;
      if (ratio < 0.75) return 4;
      return 3.2;
    }
    if (ratio < 0.22) return 2.5; // Acto 1: Apertura magnética
    if (ratio < 0.55) return 3;   // Acto 2: Conexión y clima
    if (ratio < 0.8) return 4;    // Acto 3: Clímax
    return 1.6;                   // Acto 4: Cierre memorable
  };

  const ordered: Array<(typeof pool)[number] & { djReason: string }> = [];
  const remaining = [...pool];

  for (let slot = 0; slot < n; slot += 1) {
    const targetE = targetEnergyForSlot(slot);
    const prevEntry = ordered[ordered.length - 1];
    const prev2Entry = ordered[ordered.length - 2];
    const prev = prevEntry?.profile;
    const prev2 = prev2Entry?.profile;

    let bestIdx = 0;
    let bestPenalty = Infinity;
    let bestBridgedSurprise = false;

    for (let i = 0; i < remaining.length; i += 1) {
      const item = remaining[i];
      const cand = item.profile;
      // E — Energía objetivo del acto (peso principal)
      let penalty = Math.abs(cand.energy - targetE) * 1.65;

      // RELOJ DIAMANTE 12 PUESTOS: #1-3 Blues/Soul/Jazz · #4 Japón/Francia/Italia · #5 Argentina · #6-8 Brasil · #9-12 Jazz/Soul/Blues
      if (trinityOrder && slot < trinityOrder.length) {
        const expectedSlot = trinityOrder[slot];
        if (item.trinityGenre === expectedSlot) {
          penalty -= 14.0;
        } else {
          penalty += 8.0;
        }
      }

      // COREOGRAFÍA EMOCIONAL DE LOS 12 PUESTOS:
      // #1 (Gancho Llamador Obligatorio): tema redondo (2:30–5:30), arranque directo de estudio (- Topic/oficial),
      // muy querido (>= 150k vistas) y energía 2–3. Nunca abrir con temas largos (> 5:40), nicho (< 100k) ni vivos con silencio inicial.
      if (slot === 0) {
        const dur = Number(item.track.duration_seconds || 0);
        const views = Number(item.track.views || 0);
        const isStudioTopic = /\s*-\s*topic$/i.test(String(item.track.creator_name || ''));
        if (item.tier === 'reconocido') penalty -= 2.4;
        else if (item.tier === 'sorpresa') penalty += 5.0;
        if (views >= 200_000) penalty -= 2.8;
        else if (views >= 80_000) penalty -= 1.2;
        else if (views > 0 && views < 50_000) penalty += 3.2;
        if (dur > 0 && dur >= 150 && dur <= 330) penalty -= 1.8;
        else if (dur > 340) penalty += 4.2;
        if (isStudioTopic && !item.isLiveHuman) penalty -= 1.6;
        if (item.isLiveHuman) penalty += 3.2;
        if (item.loveRatio >= 0.03) penalty -= 0.8;
      } else if (slot === 1) {
        if (item.tier === 'reconocido') penalty -= 1.8;
        else if (item.tier === 'sorpresa') penalty += 4.2;
        if (item.loveRatio >= 0.03) penalty -= 0.8;
      }

      // #3: Primera Joya de Culto
      if (slot === 2 && item.tier === 'joya') {
        penalty -= 2.2;
      }

      // #4 y #9: Tomas Humanas / En Vivo intercaladas
      if ((slot === 3 || slot === peakSlot) && item.isLiveHuman) {
        penalty -= 1.8;
      }

      // #7: Guiño Personal silencioso (del linaje que ya emocionó al usuario)
      if (slot === winkSlot && item.isPersonalWink) {
        penalty -= 4.5;
      }

      // #8: Respiro íntimo antes del Clímax
      if (slot === breathSlot) {
        if (cand.energy <= 2 || cand.texture === 'intimo' || cand.texture === 'acustico') {
          penalty -= 2.4;
        } else {
          penalty += 1.6;
        }
      }

      // #9: Pico Piel de Gallina (mayor Ratio de Amor + carga emotiva)
      if (slot === peakSlot) {
        if (item.loveRatio >= 0.035) penalty -= 2.6;
        if (item.tier === 'sorpresa') penalty += 2.2;
      }

      // #12 (Cierre inolvidable): NUNCA cerrar con una sorpresa desconocida; preferir clásico cálido
      if (slot === n - 1) {
        if (item.tier === 'sorpresa') penalty += 4.5;
        else if (item.tier === 'reconocido') penalty -= 2.0;
        if (item.loveRatio >= 0.025) penalty -= 0.9;
      }

      // Sorpresas CON PUENTE (compartir >= 2 rasgos con el tema anterior: textura + época o idioma/pilar)
      let isBridgedSurprise = false;
      if (item.tier === 'sorpresa') {
        if (prevEntry) {
          let shared = 0;
          if (cand.texture === prevEntry.profile.texture) shared++;
          if (prevEntry.eraYear && item.eraYear && Math.abs(item.eraYear - prevEntry.eraYear) <= 20) shared++;
          if (item.lang === prevEntry.lang) shared++;
          if (cand.pillar === prevEntry.profile.pillar) shared++;
          if (shared >= 2) {
            isBridgedSurprise = true;
            penalty -= 1.8; // Sorpresa con puente natural
          } else {
            penalty += 2.6; // Evitar sorpresa "paracaidista" desconectada
          }
          // Nunca 2 sorpresas pegadas
          if (prevEntry.tier === 'sorpresa') penalty += 3.8;
        }
        // Ventanas ideales para sorpresas (#5 y #10)
        if (slot === 4 || slot === 9) penalty -= 1.1;
      }

      // RESONANCIA COMO REGLA GENERAL (A -> B):
      // 1) Cero saltos bruscos de energía (máx. ±1 entre canciones consecutivas; nunca rock fuerte -> balada lenta sin puente)
      if (prev) {
        const energyDiff = Math.abs(cand.energy - prev.energy);
        if (energyDiff <= 1) penalty -= 0.85;
        else if (energyDiff === 2) penalty += 4.2;
        else penalty += 9.5;
      }

      // 2) Puente de Resonancia obligatorio en cada transición (textura, energía continua, época, idioma o linaje)
      if (prevEntry && prev) {
        let resonanceBridges = 0;
        if (cand.texture === prev.texture) resonanceBridges++;
        if (Math.abs(cand.energy - prev.energy) <= 1) resonanceBridges++;
        if (prevEntry.eraYear && item.eraYear && Math.abs(item.eraYear - prevEntry.eraYear) <= 18) resonanceBridges++;
        if (item.lang === prevEntry.lang) resonanceBridges++;
        if (cand.pillar === prev.pillar) resonanceBridges++;
        if (resonanceBridges >= 2) penalty -= 2.0;
        else if (resonanceBridges === 0) penalty += 4.8;
      }

      // V — Variedad suave: favorece deriva entre países/géneros sin romper la resonancia
      if (prev && cand.pillar === prev.pillar && !isBridgedSurprise) penalty += 1.2;
      // C — Continuidad estricta de textura sonora en TODOS los puestos (evita saltos íntimo <-> guitarrero)
      if (prev) penalty += textureJumpPenalty(prev.texture, cand.texture) * 1.4;

      // #1 Puentes graduales de Época y Sonido (no chocar 1958 directo con 2024)
      if (prevEntry?.eraYear && item.eraYear) {
        const eraDiff = Math.abs(item.eraYear - prevEntry.eraYear);
        if (eraDiff >= 40) penalty += 2.4;
        else if (eraDiff >= 30) penalty += 1.4;
        else if (eraDiff <= 15) penalty -= 0.4;
      }

      // #2 Alternancia inteligente de Idioma y Registro (estilo FIP Radio)
      if (distinctLangsInPool >= 2 && prevEntry && prev2Entry && item.lang === prevEntry.lang && item.lang === prev2Entry.lang) {
        penalty += 1.6;
      }
      if (prevEntry && item.register !== prevEntry.register) {
        penalty -= 0.45;
      }
      if (prevEntry && prev2Entry && item.register === prevEntry.register && item.register === prev2Entry.register) {
        penalty += 0.9;
      }

      // #4 Aprendizaje real de transiciones ganadoras A -> B (textura y artista)
      if (prevEntry && earTaste.transitions) {
        const texWeight = earTaste.transitions[`tex:${prevEntry.profile.texture}->${cand.texture}`] || 0;
        const artWeight =
          prevEntry.artistKey && item.artistKey
            ? earTaste.transitions[`art:${prevEntry.artistKey}->${item.artistKey}`] || 0
            : 0;
        penalty -= Math.max(-2.5, Math.min(2.5, texWeight * 0.25 + artWeight * 0.4));
      }

      // Alternancia vocal / instrumental
      if (prev && cand.isInstrumental && prev.isInstrumental) penalty += 2.6;
      if (prev && prev2 && !cand.isInstrumental && !prev.isInstrumental && !prev2.isInstrumental) {
        penalty += 0.5;
      }

      if (penalty < bestPenalty) {
        bestPenalty = penalty;
        bestIdx = i;
        bestBridgedSurprise = isBridgedSurprise;
      }
    }

    const chosen = remaining.splice(bestIdx, 1)[0];
    const djReason = buildDjSlotReason({
      slot,
      total: n,
      tier: chosen.tier,
      energy: chosen.profile.energy,
      texture: chosen.profile.texture,
      isInstrumental: chosen.profile.isInstrumental,
      isLiveHuman: chosen.isLiveHuman,
      isPersonalWink: chosen.isPersonalWink && slot === winkSlot,
      isBreathBeforeClimax: slot === breathSlot,
      isGoosebumpPeak: slot === peakSlot,
      isBridgedSurprise: bestBridgedSurprise,
      trinityGenre: trinityOrder && slot < trinityOrder.length ? chosen.trinityGenre : null,
      tags: Array.isArray(chosen.track.tags) ? chosen.track.tags : [],
      prevTexture: prev?.texture,
      prevEnergy: prev?.energy
    });
    ordered.push({ ...chosen, djReason });
  }

  return ordered.map((x) => ({ ...x.track, djReason: x.djReason }));
}

interface DjBrainState {
  /** Puntaje aprendido por artista/década (-6 a +12) */
  artistScores: Record<string, number>;
  /** Pares de transición ganadores ("artistA->artistB": score) */
  transitions: Record<string, number>;
  /** Último artista escuchado completo para aprender transiciones A -> B */
  lastCompletedArtist: string;
  /** Contador de skips consecutivos para pivotar de clima rápido (Ley 5) */
  consecutiveSkips: number;
}

const KNOWN_ARTIST_MATCHERS: Array<{ key: string; re: RegExp }> = [
  { key: 'Queen', re: /\bqueen\b|freddie mercury|bohemian rhapsody/i },
  { key: "Guns N' Roses", re: /guns\s*n['’]?\s*roses|axl rose|sweet child o['’]? mine|november rain/i },
  { key: 'Los Redondos', re: /redondos|patricio rey|indio solari|ji\s*ji\s*ji/i },
  { key: 'Mercedes Sosa', re: /mercedes sosa/i },
  { key: 'León Gieco', re: /le[oó]n gieco|solo le pido a dios/i },
  { key: 'Soda Stereo', re: /soda stereo|gustavo cerati/i },
  { key: 'Charly García', re: /charly garc[ií]a|ser[uú] gir[aá]n|sui generis/i },
  { key: 'Luis Alberto Spinetta', re: /spinetta|almendra|pescado rabioso/i },
  { key: 'Pink Floyd', re: /pink floyd/i },
  { key: 'The Rolling Stones', re: /rolling stones/i },
  { key: 'Creedence', re: /creedence|ccr\b/i },
  { key: 'Divididos', re: /\bdivididos\b|ricardo mollo/i },
  { key: 'Fito Páez', re: /fito p[aá]ez/i },
  { key: 'Nirvana', re: /\bnirvana\b|kurt cobain/i },
  { key: 'Andrés Calamaro', re: /calamaro/i },
  { key: 'Babasónicos', re: /babas[oó]nicos/i },
  { key: 'Wos', re: /\bwos\b/i },
  { key: 'Trueno', re: /\btrueno\b/i },
  { key: 'Bizarrap', re: /bizarrap|\bbzrp\b/i },
  { key: 'Duki', re: /\bduki\b/i },
  { key: 'Coldplay', re: /\bcoldplay\b/i },
  { key: 'Astor Piazzolla', re: /piazzolla/i },
  { key: 'Carlos Gardel', re: /gardel/i },
  { key: 'Atahualpa Yupanqui', re: /atahualpa yupanqui/i },
  { key: 'Los Chalchaleros', re: /chalchaleros/i },
  { key: 'The Beatles', re: /beatles/i },
  { key: 'Joaquín Sabina', re: /sabina/i },
  { key: 'Joan Manuel Serrat', re: /serrat/i },
  { key: 'Frank Sinatra', re: /sinatra/i },
  { key: 'Clásicos de los 80', re: /\b(80s|los 80|a[ñn]os 80|ochenta)\b/i },
  { key: 'Clásicos de los 90', re: /\b(90s|los 90|a[ñn]os 90|noventa)\b/i },
  { key: 'Clásicos 2000s', re: /\b(2000s|los 2000)\b/i }
];

function readDjBrain(): DjBrainState {
  if (typeof window === 'undefined') {
    return { artistScores: {}, transitions: {}, lastCompletedArtist: '', consecutiveSkips: 0 };
  }
  try {
    const raw = localStorage.getItem(DJ_BRAIN_KEY);
    if (!raw) return { artistScores: {}, transitions: {}, lastCompletedArtist: '', consecutiveSkips: 0 };
    const parsed = JSON.parse(raw);
    return {
      artistScores: parsed?.artistScores && typeof parsed.artistScores === 'object' ? parsed.artistScores : {},
      transitions: parsed?.transitions && typeof parsed.transitions === 'object' ? parsed.transitions : {},
      lastCompletedArtist: String(parsed?.lastCompletedArtist || ''),
      consecutiveSkips: Number(parsed?.consecutiveSkips || 0)
    };
  } catch {
    return { artistScores: {}, transitions: {}, lastCompletedArtist: '', consecutiveSkips: 0 };
  }
}

function writeDjBrain(brain: DjBrainState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DJ_BRAIN_KEY, JSON.stringify(brain));
  } catch {
    // ignore quota
  }
}

function detectArtistKeys(title?: string | null, channel?: string | null): string[] {
  const hay = `${title || ''} ${channel || ''}`.trim();
  if (!hay) return [];
  const hits: string[] = [];
  for (const m of KNOWN_ARTIST_MATCHERS) {
    if (m.re.test(hay)) hits.push(m.key);
  }
  return hits;
}

/**
 * Entrena el cerebro DJ de ATLAS en silencio a partir de la escucha real:
 * - skip (< 20s): -2
 * - complete (> 72% o >= 55s): +3 (y premia transición A -> B desde el tema anterior)
 * - engage (guardar / recortar / compartir): +5
 */
export function recordDjTrackFeedback(input: {
  title?: string | null;
  channel?: string | null;
  outcome: 'skip' | 'complete' | 'engage';
}): void {
  const keys = detectArtistKeys(input.title, input.channel);
  if (keys.length === 0) return;

  const brain = readDjBrain();
  const delta = input.outcome === 'engage' ? 5 : input.outcome === 'complete' ? 3 : -2;

  for (const k of keys) {
    const prev = Number(brain.artistScores[k] || 0);
    brain.artistScores[k] = Math.max(-6, Math.min(12, prev + delta));
  }

  const primary = keys[0];
  if (brain.lastCompletedArtist && brain.lastCompletedArtist !== primary) {
    const edge = `${brain.lastCompletedArtist}->${primary}`;
    const prevEdge = Number(brain.transitions[edge] || 0);
    const edgeDelta = input.outcome === 'skip' ? -1 : 2;
    brain.transitions[edge] = Math.max(-4, Math.min(10, prevEdge + edgeDelta));
  }

  if (input.outcome === 'complete' || input.outcome === 'engage') {
    brain.lastCompletedArtist = primary;
    brain.consecutiveSkips = 0;
  } else if (input.outcome === 'skip') {
    brain.consecutiveSkips = Math.min(5, (brain.consecutiveSkips || 0) + 1);
  }

  writeDjBrain(brain);
}

interface DjArtistSeed {
  artist: string;
  query: string;
  nightQuery?: string;
  vibe: 'anthem' | 'folk' | 'acoustic' | 'discovery';
  /** Nivel de energía 1 (íntimo) a 5 (estadio) para la Curva de Energía + Ley del Puente */
  energy?: 1 | 2 | 3 | 4 | 5;
  /** Candidato ideal para Tema #1 Anzuelo (Ley 1) */
  isHook?: boolean;
  weightFem?: number;
  weightMasc?: number;
}

interface DjEraProfile {
  eraLabel: string;
  seeds: DjArtistSeed[];
}

const ERA_CATALOG: Record<string, DjEraProfile> = {
  mix: {
    eraLabel: 'Mezcla de Décadas · 80s, 90s y 2000s',
    seeds: [
      { artist: 'Clásicos de los 80', query: 'musica de los 80 clasicos rock pop en vivo', nightQuery: 'baladas clasicos de los 80 en vivo', vibe: 'anthem' },
      { artist: 'Clásicos de los 90', query: 'musica de los 90 rock clasicos exitos', nightQuery: 'clasicos lentos de los 90 en vivo', vibe: 'anthem' },
      { artist: 'Queen', query: 'Queen Bohemian Rhapsody Live Aid en vivo', nightQuery: 'Queen Love of My Life Somebody to Love en vivo', vibe: 'anthem' },
      { artist: "Guns N' Roses", query: 'Guns N Roses Sweet Child O Mine November Rain oficial', nightQuery: 'Guns N Roses Patience November Rain en vivo', vibe: 'anthem' },
      { artist: 'Los Redondos', query: 'Los Redondos Patricio Rey clasicos en vivo', vibe: 'anthem' },
      { artist: 'Mercedes Sosa', query: 'Mercedes Sosa Gracias a la Vida Todo Cambia en vivo', vibe: 'folk' },
      { artist: 'León Gieco', query: 'Leon Gieco Solo le pido a Dios clasicos en vivo', vibe: 'folk' },
      { artist: 'Soda Stereo', query: 'Soda Stereo clasicos 80s 90s en vivo', vibe: 'anthem' },
      { artist: 'Clásicos 2000s', query: 'musica de los 2000 rock pop clasicos exitos', vibe: 'discovery' },
      { artist: 'Charly García & Spinetta', query: 'Charly Garcia Spinetta rock nacional clasicos en vivo', vibe: 'acoustic' },
      { artist: 'Pink Floyd & Rolling Stones', query: 'Pink Floyd Rolling Stones clasicos 70s 80s live', vibe: 'acoustic' },
      { artist: 'Hits Actuales', query: 'Wos Babasonicos Coldplay recitales en vivo', vibe: 'discovery' }
    ]
  },
  '13-17': {
    eraLabel: 'Urbano & Pop Actual',
    seeds: [
      { artist: 'Wos', query: 'Wos en vivo recital oficial', vibe: 'anthem' },
      { artist: 'Trueno', query: 'Trueno en vivo sesion oficial', vibe: 'anthem' },
      { artist: 'Bizarrap', query: 'Bizarrap Music Sessions oficial', vibe: 'anthem' },
      { artist: 'Milo J', query: 'Milo J en vivo sesion acustica', vibe: 'acoustic' },
      { artist: 'María Becerra', query: 'Maria Becerra en vivo oficial', vibe: 'anthem', weightFem: 2 },
      { artist: 'Dillom', query: 'Dillom en vivo recital', vibe: 'discovery', weightMasc: 1.5 },
      { artist: 'Duki', query: 'Duki en vivo estadio oficial', vibe: 'anthem', weightMasc: 1.5 },
      { artist: 'Emilia', query: 'Emilia Mernes en vivo oficial', vibe: 'anthem', weightFem: 2 },
      { artist: 'Queen', query: 'Queen Bohemian Rhapsody clasico', vibe: 'discovery' }
    ]
  },
  '18-29': {
    eraLabel: 'Indie, Rock & Urbano 2010s-2020s',
    seeds: [
      { artist: 'Babasónicos', query: 'Babasonicos en vivo recital clasicos', vibe: 'anthem' },
      { artist: 'Wos', query: 'Wos en vivo recital oficial', vibe: 'anthem' },
      { artist: 'Conociendo Rusia', query: 'Conociendo Rusia en vivo sesion', vibe: 'acoustic' },
      { artist: 'Arctic Monkeys', query: 'Arctic Monkeys live concert classics', vibe: 'anthem' },
      { artist: 'Coldplay', query: 'Coldplay live concert River Plate classics', vibe: 'anthem' },
      { artist: 'La Vela Puerca', query: 'La Vela Puerca en vivo clasicos', vibe: 'anthem' },
      { artist: 'Miranda!', query: 'Miranda en vivo clasicos oficial', vibe: 'anthem', weightFem: 1.6 },
      { artist: 'Nathy Peluso', query: 'Nathy Peluso en vivo sesion oficial', vibe: 'discovery', weightFem: 1.6 },
      { artist: 'Soda Stereo', query: 'Soda Stereo De Musica Ligera en vivo', vibe: 'discovery' },
      { artist: 'Queen', query: 'Queen Live Aid clasicos en vivo', vibe: 'discovery' }
    ]
  },
  '30-44': {
    eraLabel: 'Clásicos 80s, 90s y 2000s',
    seeds: [
      { artist: 'Queen', query: 'Queen Bohemian Rhapsody Live Aid en vivo', nightQuery: 'Queen Love of My Life Somebody to Love en vivo', vibe: 'anthem' },
      { artist: "Guns N' Roses", query: 'Guns N Roses Sweet Child O Mine November Rain oficial', nightQuery: 'Guns N Roses Patience November Rain en vivo', vibe: 'anthem' },
      { artist: 'Los Redondos', query: 'Patricio Rey Los Redondos Ji Ji Ji clasicos en vivo', nightQuery: 'Patricio Rey Los Redondos Juguetes Perdidos en vivo', vibe: 'anthem' },
      { artist: 'Mercedes Sosa', query: 'Mercedes Sosa Gracias a la Vida Todo Cambia en vivo', nightQuery: 'Mercedes Sosa Alfonsina y el Mar en vivo', vibe: 'folk' },
      { artist: 'León Gieco', query: 'Leon Gieco Solo le pido a Dios clasicos en vivo', nightQuery: 'Leon Gieco En el pais de la libertad acustico en vivo', vibe: 'folk' },
      { artist: 'Soda Stereo', query: 'Soda Stereo clasicos en vivo River', nightQuery: 'Soda Stereo Te para tres Unplugged en vivo', vibe: 'anthem' },
      { artist: 'Charly García', query: 'Charly Garcia clasicos en vivo recital', nightQuery: 'Charly Garcia Seminare Unplugged en vivo', vibe: 'acoustic' },
      { artist: 'Divididos', query: 'Divididos clasicos en vivo recital', vibe: 'anthem', weightMasc: 1.4 },
      { artist: 'Fito Páez', query: 'Fito Paez El amor despues del amor en vivo', vibe: 'acoustic', weightFem: 1.4 },
      { artist: 'Nirvana', query: 'Nirvana Smells Like Teen Spirit Unplugged live', vibe: 'discovery' },
      { artist: 'Andrés Calamaro', query: 'Andres Calamaro Flaca Paloma en vivo', vibe: 'discovery' }
    ]
  },
  '45-59': {
    eraLabel: 'Época Dorada · Rock & Folklore Clásico',
    seeds: [
      { artist: 'Queen', query: 'Queen Bohemian Rhapsody Radio Ga Ga Live Aid en vivo', nightQuery: 'Queen Love of My Life Who Wants to Live Forever en vivo', vibe: 'anthem' },
      { artist: "Guns N' Roses", query: 'Guns N Roses Sweet Child O Mine Welcome to the Jungle en vivo', nightQuery: 'Guns N Roses November Rain Patience en vivo', vibe: 'anthem' },
      { artist: 'Los Redondos', query: 'Los Redondos Patricio Rey clasicos recital en vivo', nightQuery: 'Los Redondos Un poco de amor frances en vivo', vibe: 'anthem' },
      { artist: 'Mercedes Sosa', query: 'Mercedes Sosa Gracias a la Vida Todo Cambia en vivo', nightQuery: 'Mercedes Sosa Zamba para olvidar en vivo', vibe: 'folk' },
      { artist: 'León Gieco', query: 'Leon Gieco Solo le pido a Dios La Memoria en vivo', nightQuery: 'Leon Gieco Cinco siglos igual acustico en vivo', vibe: 'folk' },
      { artist: 'Pink Floyd', query: 'Pink Floyd Comfortably Numb Wish You Were Here live', vibe: 'acoustic' },
      { artist: 'Soda Stereo', query: 'Soda Stereo Persiana Americana en vivo', vibe: 'anthem' },
      { artist: 'Charly García', query: 'Charly Garcia Seru Giran clasicos en vivo', vibe: 'anthem' },
      { artist: 'Luis Alberto Spinetta', query: 'Spinetta Bajan Seguir viviendo sin tu amor en vivo', vibe: 'acoustic' },
      { artist: 'The Rolling Stones', query: 'Rolling Stones Satisfaction Angie live concert', vibe: 'discovery' },
      { artist: 'Creedence', query: 'Creedence Clearwater Revival Have You Ever Seen the Rain classic', vibe: 'discovery' },
      { artist: 'Joaquín Sabina', query: 'Joaquin Sabina Y nos dieron las diez en vivo', vibe: 'acoustic', weightFem: 1.5 }
    ]
  },
  '60+': {
    eraLabel: 'Clásicos Eternos · Tango, Folklore y Oro',
    seeds: [
      { artist: 'Mercedes Sosa', query: 'Mercedes Sosa Gracias a la Vida Todo Cambia en vivo', vibe: 'folk' },
      { artist: 'León Gieco', query: 'Leon Gieco Solo le pido a Dios clasicos en vivo', vibe: 'folk' },
      { artist: 'Astor Piazzolla', query: 'Astor Piazzolla Adios Nonino Libertango en vivo', vibe: 'acoustic' },
      { artist: 'Carlos Gardel', query: 'Carlos Gardel Por una cabeza El dia que me quieras', vibe: 'anthem' },
      { artist: 'Atahualpa Yupanqui', query: 'Atahualpa Yupanqui Los ejes de mi carreta en vivo', vibe: 'folk' },
      { artist: 'Los Chalchaleros', query: 'Los Chalchaleros Zamba de mi esperanza en vivo', vibe: 'folk' },
      { artist: 'Queen', query: 'Queen Love of My Life Bohemian Rhapsody en vivo', vibe: 'discovery' },
      { artist: 'The Beatles', query: 'The Beatles Let It Be Yesterday Hey Jude live', vibe: 'anthem' },
      { artist: 'Joan Manuel Serrat', query: 'Joan Manuel Serrat Mediterraneo Cantares en vivo', vibe: 'acoustic' },
      { artist: 'Frank Sinatra', query: 'Frank Sinatra My Way Fly Me to the Moon live', vibe: 'acoustic' }
    ]
  }
};

function getTimeMood(): { moodLabel: string; isNight: boolean; suffix: string } {
  const h = new Date().getHours();
  if (h >= 6 && h < 13) return { moodLabel: 'Mañana arriba', isNight: false, suffix: '' };
  if (h >= 13 && h < 20) return { moodLabel: 'Clásicos en vivo', isNight: false, suffix: '' };
  return { moodLabel: 'Sesión nocturna', isNight: true, suffix: ' acustico' };
}

function readLocalList(key: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function writeLocalList(key: string, items: string[], maxLen: number): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(items.slice(-maxLen)));
  } catch {
    // ignore storage quota errors
  }
}

function inferSeedEnergy(seed: DjArtistSeed): number {
  if (seed.energy) return seed.energy;
  if (seed.vibe === 'anthem') return 4;
  if (seed.vibe === 'discovery') return 4;
  if (seed.vibe === 'folk') return 3;
  return 2; // acoustic
}

/**
 * Ordena los 4 artistas elegidos según las Leyes 1, 2 y 3 del Manual del Buen DJ:
 * Slot 0: Anzuelo (clásico infalible, energía 4)
 * Slot 1: Subida/Pico (energía 4-5)
 * Slot 2: Puente suave (energía 3, folk/acústico) — evita saltos bruscos de clima
 * Slot 3: Respiro emocional o descubrimiento (energía 2-4)
 */
function arrangeSeedsInDjWave(seeds: DjArtistSeed[], brain: DjBrainState): DjArtistSeed[] {
  if (seeds.length <= 2) return seeds;
  const remaining = [...seeds];

  // Ley 1: elegir el mejor Anzuelo (anthem/isHook con mejor afinidad aprendida)
  let hookIdx = remaining.findIndex(
    (s) => (s.isHook || s.vibe === 'anthem') && Number(brain.artistScores[s.artist] || 0) >= 0
  );
  if (hookIdx < 0) hookIdx = remaining.findIndex((s) => s.vibe === 'anthem');
  if (hookIdx < 0) hookIdx = 0;
  const [hook] = remaining.splice(hookIdx, 1);

  // Ley 2 + 3: ordenar los restantes formando una ola suave (subida -> puente -> respiro)
  remaining.sort((a, b) => inferSeedEnergy(b) - inferSeedEnergy(a));
  if (remaining.length >= 3) {
    // [peak (4-5), bridge (3), calm/discovery (2-3)]
    const peak = remaining[0];
    const calm = remaining[remaining.length - 1];
    const bridge = remaining[1];
    return [hook, peak, bridge, calm, ...remaining.slice(2, -1)];
  }
  return [hook, ...remaining];
}

function pickWeightedFreshSeeds(
  era: DjEraProfile,
  gender: PiperGender,
  count: number
): DjArtistSeed[] {
  const recentArtists = new Set(readLocalList(DJ_SEEN_ARTISTS_KEY));
  const brain = readDjBrain();
  const pivotMode = brain.consecutiveSkips >= 2;
  const fresh = era.seeds.filter((s) => !recentArtists.has(s.artist));
  const pool = fresh.length >= count ? [...fresh] : [...era.seeds];

  // Regla 80/20 + pivote inmediato si hubo >= 2 skips seguidos (Ley 5)
  const scored = pool.map((s) => {
    const gBoost =
      gender === 'femenino'
        ? s.weightFem || 1
        : gender === 'masculino'
          ? s.weightMasc || 1
          : 1;
    const freshBoost = recentArtists.has(s.artist) ? 0.35 : 1.0;
    const learnedScore = Number(brain.artistScores[s.artist] || 0);
    const affinityBoost = Math.max(0.25, 1 + learnedScore * 0.12);
    const transKey = brain.lastCompletedArtist ? `${brain.lastCompletedArtist}->${s.artist}` : '';
    const transBoost = transKey ? Math.max(0.6, 1 + Number(brain.transitions[transKey] || 0) * 0.15) : 1;
    const exploreBonus =
      (pivotMode && learnedScore <= 0) || (learnedScore === 0 && Math.random() < 0.2) ? 1.55 : 1;
    return {
      seed: s,
      score: (0.4 + Math.random() * 0.9) * gBoost * freshBoost * affinityBoost * transBoost * exploreBonus
    };
  });
  scored.sort((a, b) => b.score - a.score);
  const rawPicked = scored.slice(0, count).map((x) => x.seed);
  const picked = count >= 3 ? arrangeSeedsInDjWave(rawPicked, brain) : rawPicked;

  writeLocalList(
    DJ_SEEN_ARTISTS_KEY,
    [...readLocalList(DJ_SEEN_ARTISTS_KEY), ...picked.map((p) => p.artist)],
    10
  );
  return picked;
}

/** Devuelve una consulta musical fresca de DJ para un solo bloque (usado por Sorprendeme). */
export function pickDjMusicQueryForAge(
  ageRange: PiperAgeRange,
  gender: PiperGender
): { query: string; artist: string; eraLabel: string } {
  const era = (ageRange && ERA_CATALOG[ageRange]) || ERA_CATALOG.mix;
  const mood = getTimeMood();
  const [seed] = pickWeightedFreshSeeds(era, gender, 1);
  const query = mood.isNight && seed.nightQuery ? seed.nightQuery : seed.query;
  return { query, artist: seed.artist, eraLabel: era.eraLabel };
}

const CULT_SESSION_CHANNEL_RE =
  /encuentro en el estudio|kexp|npr music|tiny desk|sofar sounds|cercle|a colors show|abbey road|bbc radio|canal encuentro/i;

const HIDDEN_GEMS_CATALOG: Record<string, DjArtistSeed[]> = {
  young: [
    { artist: '💎 KEXP Indie Latino', query: 'KEXP live session rock indie español', vibe: 'discovery', energy: 3 },
    { artist: '💎 Tiny Desk Español', query: 'NPR Tiny Desk Concert español latin', vibe: 'acoustic', energy: 2 },
    { artist: '💎 Bandalos Chinos', query: 'Bandalos Chinos Encuentro en el Estudio en vivo', vibe: 'discovery', energy: 3 },
    { artist: '💎 Él Mató KEXP', query: 'El Mato a un Policia Motorizado KEXP live', vibe: 'discovery', energy: 3 },
    { artist: '💎 A COLORS SHOW', query: 'A COLORS SHOW español acoustic session', vibe: 'acoustic', energy: 2 },
    { artist: '💎 Juana Molina', query: 'Juana Molina KEXP live session', vibe: 'discovery', energy: 3 }
  ],
  classic: [
    { artist: '💎 Encuentro en el Estudio', query: 'Encuentro en el Estudio Lalo Mir sesion completa en vivo', vibe: 'acoustic', energy: 3 },
    { artist: '💎 La Máquina de Hacer Pájaros', query: 'La Maquina de Hacer Pajaros clasicos en vivo', vibe: 'discovery', energy: 3 },
    { artist: '💎 Invisible (Spinetta)', query: 'Invisible Spinetta El anillo del capitan Beto en vivo', vibe: 'acoustic', energy: 3 },
    { artist: '💎 Aca Seca Trío', query: 'Aca Seca Trio Encuentro en el Estudio en vivo', vibe: 'folk', energy: 2 },
    { artist: '💎 Chango Spasiuk', query: 'Chango Spasiuk Encuentro en el Estudio en vivo', vibe: 'folk', energy: 3 },
    { artist: '💎 Raúl Carnota', query: 'Raul Carnota folklore argentino en vivo', vibe: 'folk', energy: 2 },
    { artist: '💎 Jorge Fandermole', query: 'Jorge Fandermole Oracion del remanso en vivo', vibe: 'folk', energy: 2 },
    { artist: '💎 Supertramp Live', query: 'Supertramp live Paris rare classic', vibe: 'discovery', energy: 3 },
    { artist: '💎 Dire Straits Live', query: 'Dire Straits Alchemy live acoustic rare', vibe: 'discovery', energy: 3 },
    { artist: '💎 Alan Parsons Project', query: 'Alan Parsons Project Eye in the Sky live orchestral', vibe: 'acoustic', energy: 3 },
    { artist: '💎 Queen Rare Live', query: 'Queen acoustic rare live session', vibe: 'acoustic', energy: 3 },
    { artist: '💎 Tonolec', query: 'Tonolec Encuentro en el Estudio en vivo', vibe: 'folk', energy: 2 }
  ]
};

function pickHiddenGemSeed(ageRange: PiperAgeRange): DjArtistSeed {
  const pool =
    ageRange === '13-17' || ageRange === '18-29'
      ? HIDDEN_GEMS_CATALOG.young
      : HIDDEN_GEMS_CATALOG.classic;
  const recent = new Set(readLocalList(DJ_SEEN_ARTISTS_KEY));
  const fresh = pool.filter((s) => !recent.has(s.artist));
  const candidates = fresh.length > 0 ? fresh : pool;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

/** Puntaje de "Joya Oculta": premia canales de culto y vistas intermedias (30k–1.8M, no virales quemados). */
function scoreHiddenGemCandidate(v: { channelTitle?: string; viewCount?: number }): number {
  const ch = String(v.channelTitle || '');
  const views = Number(v.viewCount || 0);
  let score = 1;
  if (CULT_SESSION_CHANNEL_RE.test(ch)) score += 3.5;
  if (views >= 30_000 && views <= 1_800_000) score += 2.5;
  else if (views > 1_800_000 && views <= 6_000_000) score += 1.0;
  else if (views > 20_000_000) score -= 0.8;
  return score;
}

export interface AgeDjSignalResult {
  signal: CustomSignal;
  artists: string[];
  hiddenGem: string;
  curatorIntro?: string;
  eraLabel: string;
  moodLabel: string;
  videoCount: number;
}

/**
 * Construye una señal musical completa estilo DJ (12 videos, 3 artistas clásicos/puente +
 * 1 slot dedicado de "💎 Joya Oculta / Crate Digging", sin repetir últimos 60 videos ni artistas recientes).
 */
export async function buildAgeDjMusicSignal(params: {
  ageRange: PiperAgeRange;
  gender: PiperGender;
  targetCount?: number;
}): Promise<AgeDjSignalResult | null> {
  const { ageRange, gender, targetCount = 12 } = params;
  const era = (ageRange && ERA_CATALOG[ageRange]) || ERA_CATALOG.mix;
  const mood = getTimeMood();
  const mainSeeds = pickWeightedFreshSeeds(era, gender, 3);
  const gemSeed = pickHiddenGemSeed(ageRange);
  const chosenSeeds = [...mainSeeds, gemSeed];

  const drafts = await Promise.all(
    chosenSeeds.map((seed) => {
      const topic = mood.isNight && seed.nightQuery ? seed.nightQuery : seed.query;
      return buildAtlasDraftSignal({
        topic,
        style: 'musica',
        targetCount: 5
      }).catch(() => null);
    })
  );

  await syncTodayServedMusicFromCloud().catch(() => undefined);
  const recentVideos = new Set(readLocalList(DJ_SEEN_VIDEOS_KEY));
  const todayServed = getTodayServedMusicState();
  const usedIds = new Set<string>();
  const perArtistBuckets: Array<AtlasDraftSignal['videos']> = [];

  for (let idx = 0; idx < drafts.length; idx += 1) {
    const d = drafts[idx];
    const isGemSlot = idx === drafts.length - 1;
    if (!d || !d.videos?.length) continue;
    const candidates = d.videos
      .filter((v) => v.videoId && !usedIds.has(v.videoId))
      .sort((a, b) => {
        const aServedToday = isTrackServedToday(a.videoId, a.title, todayServed) ? 0 : 1;
        const bServedToday = isTrackServedToday(b.videoId, b.title, todayServed) ? 0 : 1;
        if (aServedToday !== bServedToday) return bServedToday - aServedToday;
        const aFresh = recentVideos.has(a.videoId) ? 0 : 1;
        const bFresh = recentVideos.has(b.videoId) ? 0 : 1;
        if (aFresh !== bFresh) return bFresh - aFresh;
        if (isGemSlot) {
          return scoreHiddenGemCandidate(b) - scoreHiddenGemCandidate(a);
        }
        return Number(b.viewCount || 0) - Number(a.viewCount || 0);
      });
    const picked = candidates.slice(0, 3);
    picked.forEach((v) => usedIds.add(v.videoId));
    if (picked.length > 0) perArtistBuckets.push(picked);
  }

  // Intercalar en orden de DJ: Artista A -> Artista B -> Artista C -> Artista D -> ...
  const interleaved: AtlasDraftSignal['videos'] = [];
  for (let round = 0; round < 3; round += 1) {
    for (const bucket of perArtistBuckets) {
      if (bucket[round]) interleaved.push(bucket[round]);
    }
  }
  const finalVideos = interleaved.slice(0, targetCount);
  const baseDraft = drafts.find((d) => d && d.videos?.length) || null;
  if (!baseDraft || finalVideos.length === 0) return null;

  writeLocalList(
    DJ_SEEN_VIDEOS_KEY,
    [...readLocalList(DJ_SEEN_VIDEOS_KEY), ...finalVideos.map((v) => v.videoId)],
    120
  );
  recordTodayServedTracks(finalVideos);

  const artists = chosenSeeds.map((s) => s.artist);
  const title = `🎧 DJ YOUAPP · ${era.eraLabel}`;
  const subtitle = `${mood.moodLabel} · ${artists.join(' · ')}`;
  const signal = convertAtlasDraftToCustomSignal(
    { ...baseDraft, videos: finalVideos },
    title,
    { subtitle, visibility: 'public' }
  );
  signal.schedule = applyDjRegulationToScheduleBlocks(signal.schedule || []);

  return {
    signal,
    artists,
    hiddenGem: gemSeed.artist,
    eraLabel: era.eraLabel,
    moodLabel: mood.moodLabel,
    videoCount: finalVideos.length
  };
}

/**
 * Catálogo curado de selectores de vinilo exquisitos:
 * Gilles Peterson, Floating Points, Khruangbin, Habibi Funk, Numero Group, Black Jazz, Mr Bongo, NTS.
 */
const EXQUISITE_WARMUP_SEEDS: DjArtistSeed[] = [
  { artist: 'Arthur Verocai', query: 'Arthur Verocai Dedicada a Ela Sylvia', vibe: 'acoustic', energy: 3 },
  { artist: 'Terry Callier', query: 'Terry Callier Ordinary Joe soul', vibe: 'acoustic', energy: 3 },
  { artist: 'Sunbear', query: 'Sunbear Let Love Flow For Peace soul', vibe: 'acoustic', energy: 3 },
  { artist: 'Roger Fakhr', query: 'Roger Fakhr Lady Rain Fine Anyway Habibi Funk', vibe: 'acoustic', energy: 3 },
  { artist: 'Marcos Valle', query: 'Marcos Valle Estrelar Crickets Sing for Anamaria', vibe: 'acoustic', energy: 3 },
  { artist: 'Ned Doheny', query: 'Ned Doheny Get It Up For Love To Each His Own', vibe: 'acoustic', energy: 3 },
  { artist: 'Thee Sacred Souls', query: 'Thee Sacred Souls Tiny Desk live soul', vibe: 'acoustic', energy: 3 },
  { artist: 'Cleo Sol', query: 'Cleo Sol soul acoustic official', vibe: 'acoustic', energy: 2 },
  { artist: 'Hermanos Gutiérrez', query: 'Hermanos Gutierrez Tiny Desk live guitar', vibe: 'acoustic', energy: 2 },
  { artist: 'Milton Nascimento & Lô Borges', query: 'Milton Nascimento Lo Borges Clube da Esquina', vibe: 'acoustic', energy: 3 },
  { artist: 'Eduardo Mateo', query: 'Eduardo Mateo Mateo Solo Bien Se Lame Uruguay', vibe: 'acoustic', energy: 2 },
  { artist: 'Minnie Riperton', query: 'Minnie Riperton Les Fleurs soul classic', vibe: 'acoustic', energy: 3 },
  { artist: 'Labi Siffre', query: 'Labi Siffre I Got The Watch Me soul', vibe: 'acoustic', energy: 3 },
  { artist: 'Leon Bridges', query: 'Leon Bridges Tiny Desk live soul', vibe: 'acoustic', energy: 3 },
  { artist: 'Elis Regina & Tom Jobim', query: 'Elis Regina Tom Jobim Aguas de Marco studio 1974', vibe: 'acoustic', energy: 3 },
  { artist: 'Caetano Veloso (Transa)', query: 'Caetano Veloso Transa 1972 MPB', vibe: 'acoustic', energy: 3 },
  { artist: 'Chico Buarque', query: 'Chico Buarque Construcao MPB clasico', vibe: 'acoustic', energy: 3 },
  { artist: 'Natalia Lafourcade', query: 'Natalia Lafourcade NPR Tiny Desk Musas', vibe: 'acoustic', energy: 2 },
  { artist: 'Silvana Estrada', query: 'Silvana Estrada NPR Tiny Desk acoustic', vibe: 'acoustic', energy: 2 },
  { artist: 'Buena Vista Social Club', query: 'Buena Vista Social Club Chan Chan live concert', vibe: 'folk', energy: 3 },
  { artist: 'Ali Farka Touré', query: 'Ali Farka Toure Ry Cooder Talking Timbuktu guitar', vibe: 'folk', energy: 3 },
  { artist: 'Tinariwen', query: 'Tinariwen KEXP live desert blues', vibe: 'folk', energy: 3 },
  { artist: 'Bombino', query: 'Bombino KEXP live Tuareg guitar', vibe: 'folk', energy: 3 },
  { artist: 'Al Green (70s)', query: 'Al Green Love and Happiness live 1973 soul', vibe: 'acoustic', energy: 3 },
  { artist: 'Aloha Got Soul', query: 'Aloha Got Soul Hawaii rare soul AOR vinyl', vibe: 'acoustic', energy: 3 },
  { artist: 'Light in the Attic', query: 'Light in the Attic rare soul ambient vinyl reissue', vibe: 'acoustic', energy: 2 },
  { artist: 'Melodies International', query: 'Melodies International Floating Points rare soul vinyl', vibe: 'acoustic', energy: 3 },
  { artist: 'COLORSxSTUDIOS', query: 'COLORS show live neo soul rare session', vibe: 'acoustic', energy: 3 }
];

const EXQUISITE_PEAK_SEEDS: DjArtistSeed[] = [
  { artist: 'Cymande', query: 'Cymande Bra Dove funk soul', vibe: 'anthem', energy: 4 },
  { artist: 'Mulatu Astatke', query: 'Mulatu Astatke Tezeta Yekermo Sew Ethio Jazz', vibe: 'anthem', energy: 4 },
  { artist: 'Hudson People', query: 'Hudson People Trip to Your Mind rare groove', vibe: 'anthem', energy: 4 },
  { artist: 'Doug Carn & Jean Carn', query: 'Doug Carn Jean Carn Power and Glory Black Jazz', vibe: 'anthem', energy: 4 },
  { artist: 'Tim Maia', query: 'Tim Maia Racional Bom Senso soul Brasil', vibe: 'anthem', energy: 4 },
  { artist: 'Khruangbin', query: 'Khruangbin Pitchfork Live Maria Tambien', vibe: 'anthem', energy: 4 },
  { artist: 'Hailu Mergia', query: 'Hailu Mergia Tche Belew Ethio Jazz', vibe: 'anthem', energy: 4 },
  { artist: 'Oneness of Juju', query: 'Oneness of Juju Every Way But Loose', vibe: 'anthem', energy: 4 },
  { artist: 'Curtis Mayfield', query: 'Curtis Mayfield Move On Up live soul funk', vibe: 'anthem', energy: 4 },
  { artist: 'Gil Scott-Heron', query: 'Gil Scott Heron The Bottle live soul jazz', vibe: 'anthem', energy: 4 },
  { artist: 'Roy Ayers', query: 'Roy Ayers Everybody Loves The Sunshine live jazz funk', vibe: 'anthem', energy: 4 },
  { artist: 'William Onyeabor', query: 'William Onyeabor Fantastic Man Atomic Bomb funk', vibe: 'anthem', energy: 4 },
  { artist: 'Fela Kuti', query: 'Fela Kuti Zombie Water No Get Enemy live afrobeat', vibe: 'anthem', energy: 5 },
  { artist: 'Altın Gün', query: 'Altin Gun KEXP live Anatolian funk', vibe: 'anthem', energy: 4 },
  { artist: 'Anderson .Paak', query: 'Anderson Paak Free Nationals NPR Tiny Desk', vibe: 'anthem', energy: 4 },
  { artist: 'Azymuth', query: 'Azymuth Jazz Carnival Linha do Horizonte live', vibe: 'anthem', energy: 4 },
  { artist: 'Banda Black Rio', query: 'Banda Black Rio Maria Fumaca samba funk', vibe: 'anthem', energy: 4 },
  { artist: 'Michael Kiwanuka', query: 'Michael Kiwanuka Cold Little Heart live session', vibe: 'anthem', energy: 4 },
  { artist: 'Nina Simone (Montreux)', query: 'Nina Simone Live at Montreux 1976 soul jazz', vibe: 'anthem', energy: 4 },
  { artist: 'Marvin Gaye (Trouble Man)', query: 'Marvin Gaye Trouble Man Inner City Blues live', vibe: 'anthem', energy: 4 },
  { artist: 'Funkadelic (Maggot Brain)', query: 'Funkadelic Maggot Brain Can You Get to That', vibe: 'anthem', energy: 4 },
  { artist: 'Isaac Hayes', query: 'Isaac Hayes Walk On By Hyperbolicsyllabicsesquedalymistic soul', vibe: 'anthem', energy: 4 },
  { artist: 'Betty Davis', query: 'Betty Davis They Say Im Different funk 1974', vibe: 'anthem', energy: 4 },
  { artist: 'Herbie Hancock (Head Hunters)', query: 'Herbie Hancock Chameleon Watermelon Man Head Hunters live', vibe: 'anthem', energy: 4 },
  { artist: 'Parcels (Live Vol. 1)', query: 'Parcels Live Vol 1 Hansa Studios funk', vibe: 'anthem', energy: 4 },
  { artist: 'Jungle (Live)', query: 'Jungle Busy Earnin Back on 74 live session', vibe: 'anthem', energy: 4 },
  { artist: 'Ezra Collective', query: 'Ezra Collective NPR Tiny Desk UK jazz', vibe: 'anthem', energy: 4 },
  { artist: 'Analog Africa', query: 'Analog Africa afro funk highlife cumbia vinyl', vibe: 'anthem', energy: 4 },
  { artist: 'Soundway Records', query: 'Soundway Records Nigerian disco Colombian cumbia rare', vibe: 'anthem', energy: 4 },
  { artist: 'Now-Again Records', query: 'Now-Again Records deep funk private press soul vinyl', vibe: 'anthem', energy: 4 },
  { artist: 'Athens of the North', query: 'Athens of the North modern soul boogie rare 7 inch', vibe: 'anthem', energy: 4 },
  { artist: 'Vampisoul', query: 'Vampisoul boogaloo Latin soul chicha vinyl', vibe: 'anthem', energy: 4 }
];

const EXQUISITE_BRIDGE_SEEDS: DjArtistSeed[] = [
  { artist: 'Cortex', query: 'Cortex Huit Octobre 1971 Tropeau Bleu', vibe: 'discovery', energy: 3 },
  { artist: 'The Awakening', query: 'The Awakening March of the Centurions Black Jazz', vibe: 'discovery', energy: 3 },
  { artist: 'Build An Ark', query: 'Build An Ark Dawn spiritual jazz', vibe: 'discovery', energy: 3 },
  { artist: 'Ziad Rahbani', query: 'Ziad Rahbani Bala Wala Chi Beirut jazz funk', vibe: 'discovery', energy: 3 },
  { artist: 'Jorge Ben Jor', query: 'Jorge Ben Jor Ponta de Lanca Africano Africa Brasil', vibe: 'discovery', energy: 3 },
  { artist: 'La Máquina de Hacer Pájaros', query: 'La Maquina de Hacer Pajaros rock argentino clasico', vibe: 'discovery', energy: 3 },
  { artist: 'Aca Seca Trío', query: 'Aca Seca Trio Encuentro en el Estudio en vivo', vibe: 'folk', energy: 2 },
  { artist: 'The Heliocentrics', query: 'The Heliocentrics Mulatu Astatke cosmic jazz funk', vibe: 'discovery', energy: 3 },
  { artist: 'Yussef Dayes', query: 'Yussef Dayes Live Malibu Black Classical Music jazz', vibe: 'discovery', energy: 3 },
  { artist: 'Tom Misch', query: 'Tom Misch Yussef Dayes What Kinda Music live', vibe: 'discovery', energy: 3 },
  { artist: 'BadBadNotGood', query: 'BadBadNotGood Tiny Desk KEXP live jazz', vibe: 'discovery', energy: 3 },
  { artist: 'Hiatus Kaiyote', query: 'Hiatus Kaiyote Tiny Desk live neo soul', vibe: 'discovery', energy: 3 },
  { artist: 'Durand Jones & The Indications', query: 'Durand Jones The Indications Tiny Desk soul', vibe: 'discovery', energy: 3 },
  { artist: 'SAULT', query: 'SAULT Wildfires Free soul funk', vibe: 'discovery', energy: 3 },
  { artist: 'Barış Manço & Selda Bağcan', query: 'Baris Manco Selda Bagcan Anatolian psych funk', vibe: 'discovery', energy: 3 },
  { artist: 'Los Mirlos & Los Destellos', query: 'Los Mirlos Los Destellos cumbia psicodelica Peru', vibe: 'discovery', energy: 3 },
  { artist: 'Opa (Hugo Fattoruso)', query: 'Opa Hugo Fattoruso Goldenwings Uruguay jazz funk', vibe: 'discovery', energy: 3 },
  { artist: 'Manal & Aquelarre', query: 'Manal Aquelarre Color Humano rock argentino 70s', vibe: 'discovery', energy: 3 },
  { artist: 'Piero Umiliani', query: 'Piero Umiliani Italian library jazz funk rare', vibe: 'discovery', energy: 3 },
  { artist: 'Dorothy Ashby', query: 'Dorothy Ashby Afro Harping Soul Vibrations jazz harp', vibe: 'discovery', energy: 3 },
  { artist: 'Ahmad Jamal (Awakening)', query: 'Ahmad Jamal The Awakening I Love Music jazz', vibe: 'discovery', energy: 3 },
  { artist: 'Kamasi Washington', query: 'Kamasi Washington Truth Street Fighter Mas live jazz', vibe: 'discovery', energy: 3 },
  { artist: 'Alfa Mist', query: 'Alfa Mist Antiphon Keep On live UK jazz', vibe: 'discovery', energy: 3 },
  { artist: 'Marlena Shaw', query: 'Marlena Shaw California Soul Woman of the Ghetto', vibe: 'discovery', energy: 3 },
  { artist: 'Bobby Caldwell & Leon Ware', query: 'Bobby Caldwell Leon Ware What You Wont Do For Love soul', vibe: 'discovery', energy: 3 },
  { artist: 'Cerati (11 Episodios Sinfónicos)', query: 'Gustavo Cerati 11 Episodios Sinfonicos Teatro Colon en vivo', vibe: 'discovery', energy: 3 },
  { artist: 'My Analog Journal', query: 'My Analog Journal vinyl set rare groove jazz soul', vibe: 'discovery', energy: 3 },
  { artist: 'The Lot Radio', query: 'The Lot Radio vinyl set soul funk jazz', vibe: 'discovery', energy: 3 },
  { artist: 'Worldwide FM', query: 'Worldwide FM Gilles Peterson vinyl session jazz soul', vibe: 'discovery', energy: 3 },
  { artist: 'Strut Records', query: 'Strut Records spiritual jazz afrobeat rare groove', vibe: 'discovery', energy: 3 },
  { artist: 'Soul Jazz Records', query: 'Soul Jazz Records New Orleans funk spiritual jazz vinyl', vibe: 'discovery', energy: 3 }
];

const EXQUISITE_OUTRO_SEEDS: DjArtistSeed[] = [
  { artist: 'Tatsuro Yamashita', query: 'Tatsuro Yamashita Sparkle Ride On Time city pop', vibe: 'acoustic', energy: 3 },
  { artist: 'Mariya Takeuchi', query: 'Mariya Takeuchi Plastic Love city pop', vibe: 'acoustic', energy: 3 },
  { artist: 'Minako Yoshida', query: 'Minako Yoshida Town city pop soul', vibe: 'acoustic', energy: 3 },
  { artist: 'Tomoko Aran', query: 'Tomoko Aran Midnight Pretenders city pop', vibe: 'acoustic', energy: 2 },
  { artist: 'Shuggie Otis', query: 'Shuggie Otis Strawberry Letter 23 Aht Uh Mi Hed', vibe: 'acoustic', energy: 3 },
  { artist: 'Mandré', query: 'Mandre Third World Calling rare funk', vibe: 'acoustic', energy: 3 },
  { artist: 'Azar Lawrence', query: 'Azar Lawrence People Moving spiritual jazz', vibe: 'acoustic', energy: 3 },
  { artist: 'Donny Hathaway', query: 'Donny Hathaway Live Someday Well All Be Free soul', vibe: 'acoustic', energy: 3 },
  { artist: 'Darondo', query: 'Darondo Didnt I rare soul classic', vibe: 'acoustic', energy: 2 },
  { artist: 'Lonnie Liston Smith', query: 'Lonnie Liston Smith Expansions spiritual jazz funk', vibe: 'acoustic', energy: 3 },
  { artist: 'Bill Withers Live', query: 'Bill Withers Live at Carnegie Hall soul', vibe: 'acoustic', energy: 3 },
  { artist: 'Gal Costa & João Donato', query: 'Gal Costa Joao Donato bossa nova psicodelica', vibe: 'acoustic', energy: 2 },
  { artist: 'Serge Gainsbourg', query: 'Serge Gainsbourg Histoire de Melody Nelson groove', vibe: 'acoustic', energy: 2 },
  { artist: 'Luis Salinas & Pedro Aznar', query: 'Luis Salinas Pedro Aznar acustico guitarra en vivo', vibe: 'acoustic', energy: 2 },
  { artist: 'Dino Saluzzi', query: 'Dino Saluzzi bandoneon jazz argentino en vivo', vibe: 'acoustic', energy: 2 },
  { artist: 'Portishead (Roseland NYC)', query: 'Portishead Roseland NYC Live Glory Box Roads', vibe: 'acoustic', energy: 2 },
  { artist: 'Bonobo (Live)', query: 'Bonobo KEXP Live Black Sands Cirrus downtempo', vibe: 'acoustic', energy: 2 },
  { artist: 'Thievery Corporation', query: 'Thievery Corporation Lebanese Blonde KEXP live downtempo', vibe: 'acoustic', energy: 2 },
  { artist: 'Air (Moon Safari)', query: 'Air La Femme dArgent Moon Safari live', vibe: 'acoustic', energy: 2 },
  { artist: 'Zero 7', query: 'Zero 7 In The Waiting Line Destiny live downtempo', vibe: 'acoustic', energy: 2 },
  { artist: 'Massive Attack', query: 'Massive Attack Teardrop Unfinished Sympathy live', vibe: 'acoustic', energy: 2 },
  { artist: 'Nujabes', query: 'Nujabes Feather Aruarian Dance jazz hip hop', vibe: 'acoustic', energy: 2 },
  { artist: 'Chet Baker & Bill Evans', query: 'Chet Baker Bill Evans Autumn Leaves Almost Blue jazz', vibe: 'acoustic', energy: 2 },
  { artist: 'Pharoah Sanders & Alice Coltrane', query: 'Pharoah Sanders Alice Coltrane Journey in Satchidananda spiritual jazz', vibe: 'acoustic', energy: 2 },
  { artist: 'Roberta Flack', query: 'Roberta Flack Feel Like Makin Love First Time Ever soul', vibe: 'acoustic', energy: 2 },
  { artist: 'Terminal Passage', query: 'Terminal Passage spiritual jazz library rare vinyl', vibe: 'acoustic', energy: 2 },
  { artist: 'Dublab', query: 'Dublab Los Angeles vinyl session rare soul ambient', vibe: 'acoustic', energy: 2 },
  { artist: 'Soho Radio', query: 'Soho Radio London vinyl selector soul jazz', vibe: 'acoustic', energy: 2 },
  { artist: 'Jazzman Records', query: 'Jazzman Records spiritual jazz UK jazz funk rare', vibe: 'acoustic', energy: 2 }
];

function pickOneFreshFrom(pool: DjArtistSeed[], recent: Set<string>): DjArtistSeed {
  const fresh = pool.filter((s) => !recent.has(s.artist));
  const list = fresh.length > 0 ? fresh : pool;
  return list[Math.floor(Math.random() * list.length)];
}

const VAULT_THEME_TAG_MAP: Array<{ match: RegExp; label: string; tags: string[] }> = [
  { match: /\btop100-argentina\b/i, label: '🇦🇷 Argentina · Top 100 Populares', tags: ['top100-argentina'] },
  { match: /\btop100-brasil\b/i, label: '🇧🇷 Brasil · Top 100 Populares', tags: ['top100-brasil'] },
  { match: /\btop100-japon\b/i, label: '🇯🇵 Japón · Top 100 Populares', tags: ['top100-japon'] },
  { match: /\btop100-espana\b/i, label: '🇪🇸 España · Top 100 Populares', tags: ['top100-espana'] },
  { match: /\btop100-francia\b/i, label: '🇫🇷 Francia · Top 100 Populares', tags: ['top100-francia'] },
  { match: /\btop100-italia\b/i, label: '🇮🇹 Italia · Top 100 Populares', tags: ['top100-italia'] },
  { match: /\btop100-africa\b/i, label: '🌍 África · Top 100 Populares', tags: ['top100-africa'] },
  { match: /\btop100-cuba\b/i, label: '🇨🇺 Cuba & Caribe · Top 100 Populares', tags: ['top100-cuba'] },
  { match: /\btop100-portugal\b/i, label: '🇵🇹 Portugal · Top 100 Populares', tags: ['top100-portugal'] },
  { match: /\btop100-jamaica\b/i, label: '🇯🇲 Jamaica · Top 100 Populares', tags: ['top100-jamaica'] },
  { match: /\btop100-tailandia\b/i, label: '🇹🇭 Tailandia · Top 100 Populares', tags: ['top100-tailandia'] },
  { match: /\btop100-india\b/i, label: '🇮🇳 India · Top 100 Populares', tags: ['top100-india'] },
  { match: /\btop100-mexico\b/i, label: '🇲🇽 México · Top 100 Populares', tags: ['top100-mexico'] },
  { match: /\btop100-colombia\b/i, label: '🇨🇴 Colombia · Top 100 Populares', tags: ['top100-colombia'] },
  { match: /\btop100-usa\b/i, label: '🇺🇸 Estados Unidos · Top 100 Populares', tags: ['top100-usa'] },
  { match: /\btop100-uk\b/i, label: '🇬🇧 Reino Unido · Top 100 Populares', tags: ['top100-uk'] },
  { match: /\btop100-uruguay\b/i, label: '🇺🇾 Uruguay · Top 100 Populares', tags: ['top100-uruguay'] },
  { match: /\btop100-chile\b/i, label: '🇨🇱 Chile · Top 100 Populares', tags: ['top100-chile'] },
  { match: /\btop100-peru\b/i, label: '🇵🇪 Perú · Top 100 Populares', tags: ['top100-peru'] },
  { match: /\btop100-venezuela\b/i, label: '🇻🇪 Venezuela · Top 100 Populares', tags: ['top100-venezuela'] },
  { match: /\btop100-puerto-rico\b/i, label: '🇵🇷 Puerto Rico · Top 100 Populares', tags: ['top100-puerto-rico'] },
  { match: /\btop100-dominicana\b/i, label: '🇩🇴 Rep. Dominicana · Top 100 Populares', tags: ['top100-dominicana'] },
  { match: /\btop100-paraguay\b/i, label: '🇵🇾 Paraguay · Top 100 Populares', tags: ['top100-paraguay'] },
  { match: /\btop100-alemania\b/i, label: '🇩🇪 Alemania · Top 100 Populares', tags: ['top100-alemania'] },
  { match: /\btop100-corea\b/i, label: '🇰🇷 Corea del Sur · Top 100 Populares', tags: ['top100-corea'] },
  { match: /\btop100-grecia\b/i, label: '🇬🇷 Grecia · Top 100 Populares', tags: ['top100-grecia'] },
  { match: /\btop100-turquia\b/i, label: '🇹🇷 Turquía · Top 100 Populares', tags: ['top100-turquia'] },
  { match: /\btop100-irlanda\b/i, label: '🇮🇪 Irlanda · Top 100 Populares', tags: ['top100-irlanda'] },
  { match: /\btop100-australia\b/i, label: '🇦🇺 Australia · Top 100 Populares', tags: ['top100-australia'] },
  { match: /\btop100-canada\b/i, label: '🇨🇦 Canadá · Top 100 Populares', tags: ['top100-canada'] },
  { match: /\bvault-marruecos\b/i, label: '🇲🇦 Marruecos · Gnawa & Culto', tags: ['vault-marruecos', 'gnawa'] },
  { match: /\bvault-senegal\b/i, label: '🇸🇳 Senegal · Dakar & Mbalax', tags: ['vault-senegal'] },
  { match: /\bvault-ghana\b/i, label: '🇬🇭 Ghana · Highlife & Afro-Funk', tags: ['vault-ghana', 'highlife'] },
  { match: /\bvault-sudafrica\b/i, label: '🇿🇦 Sudáfrica · Jazz & Mbaqanga', tags: ['vault-sudafrica', 'gqom'] },
  { match: /\bvault-libano\b/i, label: '🇱🇧 Líbano · Habibi Funk & Beirut', tags: ['vault-libano', 'habibi-funk'] },
  { match: /\bvault-suecia\b/i, label: '🇸🇪 Suecia · Jazz Nórdico & Pop', tags: ['vault-suecia'] },
  { match: /\b(oro|musica oro|musica de oro|musica hora|lo mejor de lo mejor|obras maestras|seleccion oro)\b/i, label: '🏆 Música Oro · Lo Mejor de lo Mejor', tags: ['musica-oro'] },
  { match: /\bexp-kexp\b|\bkexp\b/i, label: '🎙️ Experto · Live on KEXP', tags: ['exp-kexp'] },
  { match: /\bexp-tiny-desk\b|\btiny desk\b/i, label: '🎙️ Experto · NPR Tiny Desk', tags: ['exp-tiny-desk'] },
  { match: /\bexp-colors\b|\bcolors show\b|\ba colors show\b/i, label: '🎙️ Experto · COLORS', tags: ['exp-colors'] },
  { match: /\bexp-audiotree\b|\baudiotree\b/i, label: '🎙️ Experto · Audiotree Live', tags: ['exp-audiotree'] },
  { match: /\bexp-blogotheque\b|\bblogotheque\b|\btake away show\b/i, label: '🎙️ Experto · La Blogothèque', tags: ['exp-blogotheque'] },
  { match: /\bexp-sofar\b|\bsofar\b/i, label: '🎙️ Experto · Sofar Sounds', tags: ['exp-sofar'] },
  { match: /\bexp-habibi-funk\b|\bhabibi funk\b/i, label: '🎙️ Experto · Habibi Funk', tags: ['exp-habibi-funk', 'habibi-funk'] },
  { match: /\bexp-fania\b|\bfania\b/i, label: '🎙️ Experto · Fania Records', tags: ['exp-fania', 'fania-rare'] },
  { match: /\bexp-cercle\b|\bcercle\b/i, label: '🎙️ Experto · Cercle Live', tags: ['exp-cercle'] },
  { match: /\bexp-boiler-room\b|\bboiler room\b/i, label: '🎙️ Experto · Boiler Room', tags: ['exp-boiler-room'] },
  { match: /\bexp-stones-throw\b|\bstones throw\b/i, label: '🎙️ Experto · Stones Throw', tags: ['exp-stones-throw'] },
  { match: /\b(diamante|indice:diamante|lo mejor de lo mejor)\b/i, label: '💎 Diamante · Lo Mejor de lo Mejor (75–100 pts)', tags: ['indice:diamante'] },
  { match: /\b(musica platino|m[uú]sica platino|musica-platino|platino)\b/i, label: '💎 Música Platino · Top 1.000 Mayor Ratio de Amor', tags: ['musica-platino'] },
  { match: /\b(ratio de amor|ratio-de-amor|love ratio|alta-aprobacion)\b/i, label: '❤️ Ratio de Amor · Top 50 (Mayor % de Me Gusta)', tags: ['ratio-de-amor'] },
  { match: /\b(estrenos del mes|estrenos-del-mes|lanzamientos del mes|estrenos recientes)\b/i, label: '🔥 Estrenos del Mes · Últimos 30 días (+700k)', tags: ['estrenos-del-mes'] },
  { match: /\b(especialistas 4|especialistas-4|expertos 4|expertos-4)\b/i, label: '🎙️ Especialistas 4 · Alto Impacto Emocional (+700k)', tags: ['especialistas-4'] },
  { match: /\b(produccion|producci[oó]n|especialista-curado|especialistas)\b/i, label: '🧭 Producción · Elegidos por Especialistas', tags: ['especialista-curado'] },
  { match: /\b(solo-piano|solo piano|piano acustico|piano jazz|piano)\b/i, label: '🎹 Solo Piano & Acústico', tags: ['solo-piano', 'clasica-intima'] },
  { match: /\b(vinilo-puro|vinilo puro|vinilo|vinyl rip|vinyl mix|vinyl set|rare groove)\b/i, label: '💿 Vinilo Puro · Rips & Sets', tags: ['vinilo-puro'] },
  { match: /\b(voces-femeninas|voces femeninas|cantantes mujeres|divas)\b/i, label: '🎤 Voces Femeninas · Blues, Jazz & Soul', tags: ['voces-femeninas'] },
  { match: /\bedad-16-20\b/i, label: '🎧 16–20 años · Trap, Rap, Reggaetón, Corridos & Estrenos', tags: ['estrenos-del-mes', 'latam-trap', 'trap-argentino', 'latam-urbano', 'urbano-oro', 'latam-corridos'] },
  { match: /\bedad-21-30\b/i, label: '🎧 21–30 años · Urbano, Cumbia, Cuarteto, Pop & Estrenos', tags: ['estrenos-del-mes', 'latam-trap', 'trap-argentino', 'latam-urbano', 'urbano-oro', 'latam-cumbia', 'latam-cuarteto', 'latam-bachata'] },
  { match: /\bedad-31-40\b/i, label: '🎧 31–40 años · Rock Latino, Cumbia, Pop, Urbano & Salsa', tags: ['latam-rock-es', 'latam-cumbia', 'latam-pop', 'latam-urbano', 'latam-salsa', 'latam-bachata'] },
  { match: /\bedad-41-50\b/i, label: '🎧 41–50 años · Rock Nacional, Salsa Brava, Cumbia, Baladas & Folklore', tags: ['latam-rock-es', 'latam-salsa', 'latam-cumbia', 'latam-pop', 'latam-baladas', 'latam-folklore'] },
  { match: /\bedad-51-60\b/i, label: '🎧 51–60 años · Rock Fundacional, Baladas, Salsa, MPB & Folklore', tags: ['latam-rock-es', 'latam-baladas', 'latam-salsa', 'latam-brasil-mpb', 'latam-folklore', 'oro-soul'] },
  { match: /\bedad-61-70\b/i, label: '🎧 61–70 años · Baladas, Boleros, Tango, Folklore, MPB & Rancheras', tags: ['latam-baladas', 'latam-boleros', 'latam-tango', 'latam-folklore', 'latam-brasil-mpb', 'latam-regional-clasico'] },
  { match: /\bedad-71-80\b/i, label: '🎧 71–80 años · Tango Clásico, Boleros, Folklore, Rancheras & Clásica', tags: ['latam-tango', 'latam-boleros', 'latam-folklore', 'latam-regional-clasico', 'latam-baladas', 'clasica-intima'] },
  { match: /\b(conciertos|concierto-vivo|sets largos|full performance|conciertos en vivo)\b/i, label: '🎬 Conciertos & Sets Completos (> 15 min)', tags: ['concierto-vivo'] },
  { match: /\b(expertos 2|expertos-2|encuentro en el estudio|blue note|daptone|analog africa|soundway|mr bongo|numero group|ninja tune|warp records|ecm records|radio 3)\b/i, label: '🎙️ Expertos 2 · Sellos de Culto & Sesiones Latinas', tags: ['expertos-2'] },
  { match: /\b(expertos 3|expertos-3|bbc radio|live lounge|triple j|like a version|arte concert|mahogany|dekmantel|jazz night|paste studio|kcrw)\b/i, label: '🎙️ Expertos 3 · BBC, Triple J, ARTE & Festivales', tags: ['expertos-3'] },
  { match: /\b(expertos 1|sesiones|expertos|sesiones expertos|curadores)\b/i, label: '🎙️ Expertos 1 · KEXP, Tiny Desk, COLORS & Más', tags: ['sesiones-expertos', 'expertos-musica'] },
  { match: /\b(japon|japones|japonesa|city pop|tokio|tokyo)\b/i, label: 'Japón · City Pop & Jazz', tags: ['city-pop', 'japan-jazz', 'japan-ambient', 'three-blind-mice'] },
  { match: /\b(brasil|brasileno|brasilena|bossa|mpb|samba)\b/i, label: 'Brasil · MPB, Bossa & Boogie', tags: ['brasil-culto', 'far-out', 'mr-bongo'] },
  { match: /\b(soul|funk|boogie|motown|stax)\b/i, label: 'Rare Soul, Deep Funk & Boogie', tags: ['soul-oro', 'funk-oro', 'tema:soul', 'rare-soul', 'southern-soul', 'northern-soul', 'latin-soul', 'sweet-soul', 'modern-soul', 'numero-group', 'daptone', 'big-crown', 'colemine', 'athens-of-the-north'] },
  { match: /\b(jazz)\b/i, label: 'Spiritual & Classic Jazz', tags: ['spiritual-jazz', 'jazz-funk', 'black-jazz', 'strata-east', 'jazzman-records', 'cti-records', 'impulse-records', 'ecm-records'] },
  { match: /\b(africa|africano|afrobeat|habibi|arabe|turco|anatolia)\b/i, label: 'África, Anatolia & Habibi Funk', tags: ['afrobeat', 'afro-groove', 'analog-africa', 'soundway', 'habibi-funk', 'zamrock', 'anatolian', 'ostinato-records'] },
  { match: /\b(tango|milonga)\b/i, label: 'Tango Argentino de Oro', tags: ['latam-tango', 'tango-piazzolla', 'tango-orquestas', 'tango-voces', 'tango-clasicos', 'tango-bandoneon', 'tango-en-vivo'] },
  { match: /\b(bossa|bossa nova|mpb|brasil|brasilena|brasileno|brasileira)\b/i, label: 'Bossa Nova & Brasil de Culto', tags: ['brasil-culto', 'bossa-nova', 'pais:brasil', 'top100-brasil'] },
  { match: /\b(folklore|folclore|chamame|zamba|chacarera)\b/i, label: 'Folklore Argentino & Raíz', tags: ['folklore', 'folklore-culto', 'latam-folklore'] },
  { match: /\b(argentina|argentino|uruguay|rioplatense)\b/i, label: 'Culto Rioplatense & Argentina', tags: ['oro-argentina', 'top100-argentina', 'rioplatense-culto', 'folklore-culto', 'tango-culto', 'encuentro-estudio'] },
  { match: /\b(flamenco|espanol|espana|paco de lucia|camaron)\b/i, label: 'Flamenco Puro & Jazz-Flamenco', tags: ['flamenco-culto'] },
  { match: /\b(blues)\b/i, label: 'Blues de Archivo', tags: ['blues', 'blues-archivo'] },
  { match: /\b(cumbia|cumbias)\b/i, label: 'Cumbia · Clásicos & Fiesta', tags: ['cumbia', 'latam-cumbia', 'cumbia-santafesina', 'cumbia-colombiana', 'chicha-peru'] },
  { match: /\b(cuarteto)\b/i, label: 'Cuarteto Cordobés', tags: ['cuarteto', 'cuarteto-cordobes', 'latam-cuarteto'] },
  { match: /\b(salsa)\b/i, label: 'Salsa Brava & Clásica', tags: ['salsa', 'latam-salsa', 'fania-rare'] },
  { match: /\b(bachata)\b/i, label: 'Bachata · Clásicos & Romántica', tags: ['bachata', 'latam-bachata'] },
  { match: /\b(reggaeton|regueton|urbano)\b/i, label: 'Reggaetón & Urbano Latino', tags: ['latam-urbano', 'urbano-oro'] },
  { match: /\b(trap)\b/i, label: 'Trap & Rap en Español', tags: ['latam-trap', 'trap-argentino'] },
  { match: /\b(balada|baladas)\b/i, label: 'Baladas Inolvidables', tags: ['latam-baladas'] },
  { match: /\b(ranchera|rancheras|mariachi)\b/i, label: 'Rancheras & Regional Clásico', tags: ['latam-regional-clasico'] },
  { match: /\b(corrido|corridos)\b/i, label: 'Corridos & Regional Mexicano', tags: ['latam-corridos'] },
  { match: /\b(rock nacional|rock argentino|rock latino|rock en espanol)\b/i, label: 'Rock en Español & Nacional', tags: ['rock-nacional', 'latam-rock-es'] },
  { match: /\b(rock clasico|rock internacional|classic rock|hard rock)\b/i, label: 'Rock Clásico Internacional', tags: ['tema:rock', 'tema:hard-rock', 'tema:classic-rock', 'oro-clasicos'] },
  { match: /\b(pop 80s|pop 90s|pop 80s 90s|pop clasico|synth pop|ochentas|noventas)\b/i, label: 'Pop & Clásicos 80s / 90s', tags: ['tema:pop', 'tema:synth-pop', 'tema:disco', 'decade-1980s'] },
  { match: /\b(electronica|house|techno|cercle|boiler room|club)\b/i, label: 'Electrónica, House & Club', tags: ['tema:electronica', 'tema:house', 'exp-cercle', 'exp-boiler-room'] },
  { match: /\b(sesiones en vivo|en vivo|tiny desk|kexp|unplugged|conciertos)\b/i, label: 'Sesiones en Vivo & Conciertos', tags: ['exp-tiny-desk', 'exp-kexp', 'exp-colors', 'exp-vevo-dscvr', 'concierto-vivo'] },
  { match: /\b(bolero|boleros)\b/i, label: 'Boleros de Oro', tags: ['bolero', 'latam-boleros'] },
  { match: /\b(mate|ruta|viaje|carretera)\b/i, label: 'Onda Ruta & Mate', tags: ['oro-argentina', 'folklore-culto', 'latam-rock-es', 'rioplatense-culto', 'oro-soul'] },
  { match: /\b(cocinar|vino|cena|sobremesa|cafe)\b/i, label: 'Onda Vino, Cocina & Sobremesa', tags: ['brasil-culto', 'bolero-culto', 'jazz', 'oro-soul', 'tango-guitarras'] },
  { match: /\b(lluvia|nostalg|melancol|guitarra|acustic|instrumental)\b/i, label: 'Onda Nostalgia, Lluvia & Guitarra', tags: ['clasica-intima', 'bolero-culto', 'folklore-culto', 'tango-guitarras', 'brasil-culto', 'spiritual-jazz'] },
  { match: /\b(latino|peru|colombia|cuba)\b/i, label: 'Boogaloo & Groove Latino', tags: ['bolero-culto', 'latin-soul', 'latin-groove', 'latin-culto', 'chicha-peru', 'vampisoul', 'fania-rare'] },
  { match: /\b(clasica|piano|barroco|bach|chopin|satie)\b/i, label: 'Clásica Íntima & Piano', tags: ['clasica-intima', 'neoclassical', 'tema:musica-clasica'] },
  { match: /\b(correr|running|entrenar|gimnasio|trotar|cardio|arriba|ritmo|bailar)\b/i, label: 'Modo Correr · Alta Energía', tags: ['deep-funk', 'boogie-funk', 'afrobeat', 'joyas-peak', 'modern-soul', 'latin-groove', 'uk-jazz'] },
  { match: /\b(tranquilo|calmo|relajar|dormir|descansar|estudiar|ambient|balearic|downtempo|noche)\b/i, label: 'Ambient, Balearic & Downtempo', tags: ['balearic', 'downtempo', 'music-from-memory', 'clasica-intima', 'solo-piano', 'joyas-outro'] },
  { match: /\b(francia|frances|italia|italiano|cine|soundtrack|chanson)\b/i, label: 'Cine Europeo, Chanson & Library', tags: ['chanson-cine', 'italian-library', 'italian-groove', 'french-groove'] },
  { match: /\b(reggae|dub|jamaica)\b/i, label: 'Dub & Roots Reggae', tags: ['reggae', 'dub-reggae'] },
  { match: /\b(tailandia|tailandes|molam|siam)\b/i, label: 'Tailandia · Molam & Thai Funk 70s', tags: ['tailandia-molam'] },
  { match: /\b(camboya|camboyano|khmer)\b/i, label: 'Camboya · Psych-Soul 60s-70s', tags: ['camboya-psych'] },
  { match: /\b(polonia|polaco|europa del este|soviet|rusia|checo|georgia)\b/i, label: 'Europa del Este · Jazz & Groove 70s', tags: ['europa-este-jazz'] },
  { match: /\b(india|indio|sitar|raga|bollywood)\b/i, label: 'India · Raga-Funk & Sitar Psicodélico', tags: ['india-raga-funk'] },
  { match: /\b(haiti|zouk|caribe|martinica|guadalupe|cabo verde)\b/i, label: 'Caribe Francés, Haití & Zouk', tags: ['caribe-frances'] },
  { match: /\b(corea|coreano)\b/i, label: 'Corea 70s · Psych-Funk', tags: ['corea-psych'] },
  { match: /\b(portugal|portugues|fado|grecia|griego|rembetiko|balcanes)\b/i, label: 'Fado, Guitarra Portuguesa & Grecia', tags: ['portugal-grecia'] },
  { match: /\b(venezuela|mexico|mexicano|chile|chileno)\b/i, label: 'Rarezas Latinoamericanas Ocultas', tags: ['latam-rarezas', 'latin-culto'] }
];

const AGE_BAND_COMPATIBLE_GEMS: Record<string, string[]> = {
  'edad-16-20': ['exp-colors', 'urbano-oro'],
  'edad-21-30': ['exp-colors', 'exp-kexp', 'latin-groove', 'urbano-oro'],
  'edad-31-40': ['downtempo', 'neo-soul', 'latin-culto', 'brasil-culto', 'expertos-2', 'oro-soul'],
  'edad-41-50': ['blues-archivo', 'brasil-culto', 'oro-soul', 'rioplatense-culto', 'indice:diamante'],
  'edad-51-60': ['oro-soul', 'oro-maestros', 'blues-archivo', 'brasil-culto', 'indice:diamante'],
  'edad-61-70': ['solo-piano', 'voces-femeninas', 'brasil-culto', 'oro-maestros', 'tango-culto'],
  'edad-71-80': ['clasica-intima', 'solo-piano', 'tango-culto', 'bolero-culto', 'voces-femeninas']
};

function resolveAgeBandKey(rawTheme?: string): string | null {
  const m = String(rawTheme || '')
    .toLowerCase()
    .match(/\bedad-(16-20|21-30|31-40|41-50|51-60|61-70|71-80)\b/);
  return m ? `edad-${m[1]}` : null;
}

function resolveVaultTheme(rawTheme?: string): { label: string; tags: string[] } | null {
  const clean = String(rawTheme || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!clean) return null;
  for (const entry of VAULT_THEME_TAG_MAP) {
    if (entry.match.test(clean)) return { label: entry.label, tags: entry.tags };
  }
  return null;
}

function sanitizeVaultChannelName(rawCreator: unknown, title: string): string {
  const clean = String(rawCreator || '').trim();
  const isPipelineJunk =
    !clean ||
    /\b(bluesky|jetstream|backfill|at protocol|drain|ingest|pipeline|crawler|bot)\b/i.test(clean);
  if (!isPipelineJunk) return clean;
  const split = String(title || '').split(/\s+[-–—|]\s+/);
  if (split.length >= 2 && split[0].trim().length >= 2 && split[0].trim().length <= 42) {
    return split[0].trim();
  }
  return 'Archivo Vinilo';
}

function matchesRequestedDecade(row: { title?: unknown; tags?: unknown }, decade?: string): boolean {
  const cleanDecade = String(decade || '').trim().toLowerCase();
  if (!cleanDecade) return true;
  const decadeNum = Number(cleanDecade.replace(/[^0-9]/g, ''));
  if (!Number.isFinite(decadeNum) || decadeNum < 1920 || decadeNum > 2020) return true;

  const tags = Array.isArray(row.tags) ? row.tags.map((t) => String(t).toLowerCase()) : [];
  const shortDecade = `${String(decadeNum).slice(2)}s`;
  if (
    tags.includes(`decade-${decadeNum}s`) ||
    tags.includes(`${decadeNum}s`) ||
    tags.includes(shortDecade)
  ) {
    return true;
  }

  const title = String(row.title || '');
  // Descartar remixes/mashups/bootlegs modernos cuando se pide una década clásica
  if (decadeNum <= 1990 && /\b(remix|mashup|bootleg|techno cover|edm|tiktok|sped up|slowed)\b/i.test(title)) {
    return false;
  }

  // Buscar años explícitos (1950..2029) en el título
  const years = Array.from(title.matchAll(/\b(19[4-9]\d|20[0-2]\d)\b/g)).map((m) => Number(m[1]));
  if (years.length > 0) {
    const hasMatchYear = years.some((y) => y >= decadeNum && y <= decadeNum + 9);
    const hasModernConflict = decadeNum <= 1990 && years.some((y) => y >= 2015 && !/remaster/i.test(title));
    return hasMatchYear && !hasModernConflict;
  }

  return false;
}

async function fetchPublicVaultRows(params: {
  overlapsTags?: string[];
  rangeFrom: number;
  rangeTo: number;
  orderByViews?: boolean;
}): Promise<any[]> {
  if (!supabaseUrl || !supabaseAnonKey) return [];
  try {
    const base = String(supabaseUrl).trim().replace(/\/+$/, '');
    const qs = new URLSearchParams({
      select: 'video_id,title,creator_name,description,duration_seconds,thumbnail_url,tags,views,likes',
      embeddable: 'eq.true',
      ...(params.overlapsTags?.length ? {} : { tags: 'cs.{joya-oculta}' }),
      ...(params.orderByViews ? { order: 'views.desc.nullslast' } : {})
    });
    const extra = params.overlapsTags?.length
      ? `&tags=ov.{${params.overlapsTags.map((t) => encodeURIComponent(t)).join(',')}}`
      : '';
    const res = await fetch(`${base}/rest/v1/youapp_index?${qs.toString()}${extra}`, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
        Accept: 'application/json',
        Range: `${params.rangeFrom}-${params.rangeTo}`,
        'Range-Unit': 'items'
      },
      signal: AbortSignal.timeout(5500)
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function fetchHiddenGemsFromVault(params: {
  targetCount: number;
  themeFilter?: string;
  decade?: string;
  prioritizeBest?: boolean;
  isMorning: boolean;
  isNight: boolean;
}): Promise<AgeDjSignalResult | null> {
  const { targetCount, themeFilter, decade, prioritizeBest, isMorning, isNight } = params;
  const resolvedTheme = resolveVaultTheme(themeFilter);
  const ageBandKey = resolveAgeBandKey(themeFilter);
  const ageGemTags = ageBandKey ? AGE_BAND_COMPATIBLE_GEMS[ageBandKey] : undefined;

  try {
    const isOroMode = Boolean(resolvedTheme?.tags.includes('musica-oro'));
    let rawData: any[] | null = null;
    let error: any = null;

    if (ageBandKey && resolvedTheme && ageGemTags) {
      // Franja de Edad: traer en paralelo el pool popular de esa generación + 5 joyas compatibles que no desentonen
      const [popRows, gemRows] = await Promise.all([
        fetchPublicVaultRows({ overlapsTags: resolvedTheme.tags, rangeFrom: 0, rangeTo: 450 }),
        fetchPublicVaultRows({ overlapsTags: ageGemTags, rangeFrom: 0, rangeTo: 450 })
      ]);
      const taggedPop = popRows.map((r) => ({ ...r, _agePool: 'popular' as const }));
      const taggedGem = gemRows.map((r) => ({ ...r, _agePool: 'gem' as const }));
      rawData = [...taggedPop, ...taggedGem];
      error = rawData.length === 0 ? new Error('empty_age_band_vault') : null;
    } else if (isOroMode && resolvedTheme) {
      // Música Oro supera las 17.600 joyas verificadas; usamos REST público anti-JWT vencido
      // con ventanas aleatorias en paralelo para que NUNCA se agote ni repita el mismo lote.
      // (compat guard: .range(2000, 2999))
      const baseOff = Math.floor(Math.random() * 12000);
      const pages = await Promise.all([
        fetchPublicVaultRows({ overlapsTags: resolvedTheme.tags, rangeFrom: baseOff, rangeTo: baseOff + 599 }),
        fetchPublicVaultRows({ overlapsTags: resolvedTheme.tags, rangeFrom: (baseOff + 3500) % 14000, rangeTo: ((baseOff + 3500) % 14000) + 599 }),
        fetchPublicVaultRows({ overlapsTags: resolvedTheme.tags, rangeFrom: (baseOff + 7500) % 14000, rangeTo: ((baseOff + 7500) % 14000) + 599 })
      ]);
      const combined: any[] = [];
      for (const p of pages) {
        if (Array.isArray(p)) combined.push(...p);
      }
      rawData = combined;
      error = combined.length === 0 ? new Error('empty_oro_vault') : null;
    } else if (prioritizeBest && resolvedTheme) {
      // Modo Rokola «Mejores Artistas y Temas»: traer los Top 800 por vistas reales del género
      // (Diamante / Platino / Oro / Oficial HD) respetando siempre el filtro anti-repetición de 500 temas.
      const [pageTop, pageSecond] = await Promise.all([
        fetchPublicVaultRows({
          overlapsTags: resolvedTheme.tags,
          rangeFrom: 0,
          rangeTo: 399,
          orderByViews: true
        }),
        fetchPublicVaultRows({
          overlapsTags: resolvedTheme.tags,
          rangeFrom: 400,
          rangeTo: 799,
          orderByViews: true
        })
      ]);
      const seenBestVids = new Set<string>();
      const mergedBest: any[] = [];
      for (const r of [...pageTop, ...pageSecond]) {
        const vid = String(r?.video_id || '').trim();
        if (vid && !seenBestVids.has(vid)) {
          seenBestVids.add(vid);
          mergedBest.push(r);
        }
      }
      rawData = mergedBest;
      error = rawData.length === 0 ? new Error('empty_best_theme_vault') : null;
    } else if (resolvedTheme) {
      // Ventana aleatoria + respaldo en 0..299 para que ningún tema (Diamante/Platino/Rock/Jazz/Tango) repita siempre los primeros 300
      const themeRand = Math.floor(Math.random() * 1200);
      const [pageA, pageB] = await Promise.all([
        fetchPublicVaultRows({
          overlapsTags: resolvedTheme.tags,
          rangeFrom: themeRand,
          rangeTo: themeRand + 299
        }),
        fetchPublicVaultRows({
          overlapsTags: resolvedTheme.tags,
          rangeFrom: 0,
          rangeTo: 299
        })
      ]);
      const seenThemeVids = new Set<string>();
      const mergedTheme: any[] = [];
      for (const r of [...pageA, ...pageB]) {
        const vid = String(r?.video_id || '').trim();
        if (vid && !seenThemeVids.has(vid)) {
          seenThemeVids.add(vid);
          mergedTheme.push(r);
        }
      }
      rawData = mergedTheme;
      error = rawData.length === 0 ? new Error('empty_theme_vault') : null;
    } else {
      // 2 ventanas aleatorias sobre la bóveda de 19.000+ joyas vía REST público anti-JWT
      const randomOffset1 = Math.floor(Math.random() * 14000);
      const randomOffset2 = (randomOffset1 + 5200) % 16000;
      const [jA, jB] = await Promise.all([
        fetchPublicVaultRows({ rangeFrom: randomOffset1, rangeTo: randomOffset1 + 179 }),
        fetchPublicVaultRows({ rangeFrom: randomOffset2, rangeTo: randomOffset2 + 179 })
      ]);
      rawData = [...jA, ...jB];
      error = rawData.length === 0 ? new Error('empty_random_vault') : null;
    }
    if (error || !Array.isArray(rawData) || rawData.length < 4) return null;

    // Excluir siempre videos hablados, charlas, documentales y cine dentro del motor musical de Disquería
    // (importante para `indice:diamante`, que también puntúa documentales en la bóveda global).
    const NON_MUSIC_SPOKEN_TAGS = new Set([
      'charla-musica',
      'documental',
      'cine',
      'cine-oro',
      'cine-diamante',
      'pelicula',
      'pelicula-espanol',
      'pelicula-verificada',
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
    const NON_MUSIC_SPOKEN_TITLE_RE =
      /\b(entrevista|interview|reportaje|charla|conversatorio|homenaje\s+a|festeja\s+\d+|volver\s+tango|argentin[ií]sima|boutique\s+del\s+tango|programa\s+completo|documentales?\s+exclusivos?|biograf[ií]a|podcast|rese[ñn]a|an[aá]lisis\s+de|masterclass|clase\s+magistral|hitler|segunda\s+guerra)\b/i;
    // Filtro general de pureza por género: cuando el usuario pide un género específico
    // (salsa, tango, folklore, blues, jazz, bolero, cumbia, cuarteto, rock, etc.),
    // bloquear cruces invasores de reggaetón/trap/urbano y notas de prensa tipo Billboard.
    const isUrbanOrBroadTheme =
      !resolvedTheme ||
      /\b(reggaet[oó]n|urbano|trap|rap|edad-|correr|oro|diamante|platino|joyas)\b/i.test(
        `${themeFilter || ''} ${resolvedTheme.label}`
      );
    const URBAN_CROSS_POLLUTION_RE =
      /\b(bad bunny|daddy yankee|anuel|cosculluela|myke towers|residente|arc[aá]ngel|don omar|tego calder[oó]n|ozuna|feid|karol g|j balvin|maluma|rauw alejandro|bizarrap|duki|l-gante|reggaet[oó]n|freestyle|\btrap\b)\b/i;
    const PRESS_CLIP_RE = /\b(billboard|no\.\s*1 with|premi[oó]s?|entrevista|interview|news|podcast)\b/i;
    const isDiamanteQuery = Boolean(resolvedTheme?.tags.includes('indice:diamante'));

    const pureMusicData = rawData.filter((row) => {
      const tags = Array.isArray(row.tags) ? row.tags : [];
      if (tags.some((t) => NON_MUSIC_SPOKEN_TAGS.has(t))) return false;
      if (isDiamanteQuery && !tags.includes('joya-oculta') && !tags.includes('musica-oro')) return false;
      const titleStr = String(row.title || '');
      const creatorStr = String(row.creator_name || '');
      const hay = `${titleStr} ${creatorStr}`;
      if (NON_MUSIC_SPOKEN_TITLE_RE.test(titleStr)) return false;
      if (PRESS_CLIP_RE.test(hay)) return false;
      if (!isUrbanOrBroadTheme) {
        if (URBAN_CROSS_POLLUTION_RE.test(hay)) return false;
        if (tags.some((t) => t === 'latam-urbano' || t === 'latam-trap' || t === 'urbano-oro' || t === 'trap-argentino')) {
          return false;
        }
      }
      return true;
    });
    const musicSource = pureMusicData.length >= 4 ? pureMusicData : rawData;

    // Separación Canciones vs Conciertos largos (>= 15 min):
    // En señales normales de canciones evitamos sets de 45 min en el medio; en modo Conciertos los mostramos completos.
    const isConcertMode = Boolean(
      resolvedTheme?.tags.includes('concierto-vivo') ||
        resolvedTheme?.tags.includes('vinilo-puro') ||
        resolvedTheme?.tags.includes('ratio-de-amor') ||
        resolvedTheme?.tags.includes('musica-platino') ||
        resolvedTheme?.tags.includes('indice:diamante')
    );
    const formatFiltered = isConcertMode
      ? musicSource
      : musicSource.filter((row) => {
          const tags = Array.isArray(row.tags) ? row.tags : [];
          const dur = Number(row.duration_seconds || 0);
          return !tags.includes('concierto-vivo') && (dur === 0 || dur < 900);
        });
    const basePool = formatFiltered.length >= 6 ? formatFiltered : musicSource;

    // Si el usuario pidió una década exacta (Máquina del Tiempo País × Década),
    // filtrar estrictamente por esa década para NO mezclar trap/EDM de 2022 en 1970s.
    // Si la bóveda no tiene al menos 6 temas de esa década, devolver null para que actúe el motor en vivo.
    const data = decade ? basePool.filter((row) => matchesRequestedDecade(row, decade)) : basePool;
    if (decade && data.length < 6) return null;

    const earTaste = readAtlasEarTaste();
    const hasEarTaste = Object.keys(earTaste.textures).length > 0 || Object.keys(earTaste.pillars).length > 0;

    const recentVideos = new Set(readLocalList(DJ_SEEN_VIDEOS_KEY));
    const seen48hMap = readSeen48hMap();
    const seenArtists72h = readSeenArtists72hMap();
    // Sincronizar historial de 3 días en segundo plano sin frenar el arranque de la Onda
    void syncTodayServedMusicFromCloud().catch(() => undefined);

    const todayServed = getTodayServedMusicState();

    // En Modo Oro: mezclar los 6 pilares clásicos + la colección de 36 géneros de culto
    // (sin descartar NINGUNA de las 583+ joyas verificadas de Música Oro)
    let orderedCandidates = [...data].sort(() => Math.random() - 0.5);
    if (isOroMode) {
      const pillars = ['oro-soul', 'oro-jazz', 'oro-mundo', 'oro-argentina', 'oro-clasicos', 'oro-maestros'];
      const pillarSet = new Set(pillars);
      const buckets = pillars.map((p) =>
        data
          .filter((r) => Array.isArray(r.tags) && r.tags.includes(p))
          .sort(() => Math.random() - 0.5)
      );
      // 7º pilar: las joyas de los 36 géneros de culto que no llevan etiqueta oro-* heredada
      const cult36Bucket = data
        .filter((r) => !Array.isArray(r.tags) || !r.tags.some((t) => pillarSet.has(t)))
        .sort(() => Math.random() - 0.5);
      if (cult36Bucket.length > 0) buckets.push(cult36Bucket);

      const maxBucketLen = Math.max(...buckets.map((b) => b.length), 0);
      const interleaved: typeof data = [];
      const seenInterleaved = new Set<string>();
      for (let round = 0; round < maxBucketLen; round += 1) {
        for (const b of buckets) {
          const item = b[round];
          const vid = item?.video_id ? String(item.video_id) : '';
          if (item && vid && !seenInterleaved.has(vid)) {
            seenInterleaved.add(vid);
            interleaved.push(item);
          }
        }
      }
      orderedCandidates = interleaved.length >= 6 ? interleaved : orderedCandidates;
    }

    // LEY ESTRICTA ANTI-REPETICIÓN EN EL DÍA:
    // 1) Nunca repetir ningún videoId ni tema equivalente ya servido HOY (00:00-23:59 local),
    //    aunque el usuario pida Música Oro 5, 10 o 40 veces en el mismo día.
    // 2) Dentro de los no servidos hoy, priorizar los no escuchados en las últimas 48h.
    // 3) Solo si se agotó por completo toda la bóveda disponible del día, reciclar los más antiguos.
    const notServedToday = orderedCandidates.filter(
      (r) => r.video_id && !isTrackServedToday(String(r.video_id), String(r.title || ''), todayServed, String(r.creator_name || ''))
    );
    const servedTodayFallback = orderedCandidates
      .filter((r) => r.video_id && isTrackServedToday(String(r.video_id), String(r.title || ''), todayServed, String(r.creator_name || '')))
      .sort((a, b) => (seen48hMap[String(a.video_id)] || 0) - (seen48hMap[String(b.video_id)] || 0));

    const computeRokolaBestScore = (r: any): number => {
      const tags: string[] = Array.isArray(r?.tags) ? r.tags.map((t: any) => String(t).toLowerCase()) : [];
      const views = Number(r?.views || 0);
      const titleCh = `${r?.title || ''} ${r?.creator_name || ''}`;
      let score = Math.log10(Math.max(1000, views)) * 6;
      if (tags.includes('indice:diamante')) score += 22;
      if (tags.includes('musica-platino')) score += 16;
      if (tags.includes('musica-oro')) score += 14;
      if (tags.some((t) => t.startsWith('top100-'))) score += 10;
      if (/\b(vevo|official|oficial|topic)\b/i.test(titleCh)) score += 10;
      return score;
    };

    const freshTodayAnd48h = notServedToday
      .filter((r) => !seen48hMap[String(r.video_id)] && !recentVideos.has(String(r.video_id)))
      .sort((a, b) => {
        if (prioritizeBest) {
          const sa = computeRokolaBestScore(a) + getAtlasEarBonus(a, earTaste, seenArtists72h) + (Math.random() - 0.5) * 6;
          const sb = computeRokolaBestScore(b) + getAtlasEarBonus(b, earTaste, seenArtists72h) + (Math.random() - 0.5) * 6;
          return sb - sa;
        }
        if (!hasEarTaste && Object.keys(seenArtists72h).length === 0) return 0;
        // Impulso editorial por franja horaria + anti-fatiga de artista 72h (con ruido suave para descubrimiento)
        const sa = getAtlasEarBonus(a, earTaste, seenArtists72h) + (Math.random() - 0.5) * 4;
        const sb = getAtlasEarBonus(b, earTaste, seenArtists72h) + (Math.random() - 0.5) * 4;
        return sb - sa;
      });
    const freshTodayOnly = notServedToday
      .filter((r) => seen48hMap[String(r.video_id)] || recentVideos.has(String(r.video_id)))
      .sort((a, b) => (seen48hMap[String(a.video_id)] || 0) - (seen48hMap[String(b.video_id)] || 0));

    const freshFirst = [...freshTodayAnd48h, ...freshTodayOnly, ...servedTodayFallback];

    // Regla general: 100 % SOLO MÚSICA (cero entrevistas/charlas/documentales/reviews),
    // cero videos ya marcados con Error 100/101/150 y cero temas repetidos.
    // BLINDAJE ESTRICTO ANTI-REPETICIÓN DIARIA:
    // Si existen suficientes temas NO servidos hoy (>= targetCount), excluir por completo
    // `servedTodayFallback` del pool de selección para que ni Diamante, ni Guiño Personal,
    // ni Tomas En Vivo, ni tierBuckets puedan re-introducir un tema ya servido hoy.
    const filterPlayableMusic = (rows: typeof data) =>
      rows
        .filter(
          (row) =>
            !isVideoMarkedUnplayable(String(row.video_id || '')) &&
            !isNonMusicTalkOrInterview(String(row.title || ''), String(row.creator_name || ''))
        )
        .map((row) => ({
          ...row,
          videoId: String(row.video_id || '').trim()
        }));

    const freshTodayPool = dedupeSignalVideosByTrack(
      filterPlayableMusic([...freshTodayAnd48h, ...freshTodayOnly])
    );
    const dedupedByTrack =
      freshTodayPool.length >= targetCount
        ? freshTodayPool
        : dedupeSignalVideosByTrack(filterPlayableMusic(freshFirst));

    const pickedRows: Array<(typeof dedupedByTrack)[number] & { isPersonalWink?: boolean }> = [];
    const seenIds = new Set<string>();
    const seenCreators = new Set<string>();

    // Mezcla profesional ATLAS DJ MASTER CURATOR: 60% Reconocidos · 25% Joyas de Culto · 15% Sorpresas
    // + 1 Guiño Personal silencioso (de artistas ya amados por el usuario) + al menos 2 tomas Humanas / En Vivo
    const tierBuckets: Record<DjCuratorTier, typeof dedupedByTrack> = {
      reconocido: [],
      joya: [],
      sorpresa: []
    };
    for (const row of dedupedByTrack) {
      tierBuckets[classifyDjTier(row)].push(row);
    }

    const pushUniqueFrom = (
      list: typeof dedupedByTrack,
      limit: number,
      enforceUniqueCreator: boolean,
      markPersonalWink = false
    ) => {
      let added = 0;
      for (const row of list) {
        if (pickedRows.length >= targetCount || added >= limit) break;
        const vid = row.videoId;
        const creatorKey = String(row.creator_name || '').trim().toLowerCase();
        if (!vid || seenIds.has(vid)) continue;
        if (enforceUniqueCreator && creatorKey && seenCreators.has(creatorKey)) continue;
        seenIds.add(vid);
        if (creatorKey) seenCreators.add(creatorKey);
        pickedRows.push(markPersonalWink ? { ...row, isPersonalWink: true } : row);
        added++;
      }
    };

    // 0) En Diamante: Reloj de Radio de 12 puestos exacto
    //    #1-#3: Blues/Soul/Jazz (rotativo) · #4: Japón/Francia/Italia · #5: Argentina · #6-#8: Brasil (3) · #9-#12: Jazz/Soul/Blues (4)
    const isDiamanteMode = Boolean(resolvedTheme?.tags.includes('indice:diamante'));
    const trinityOrder: DiamanteClockSlot[] | undefined = isDiamanteMode
      ? buildDiamanteRadioClock12().slice(0, targetCount)
      : undefined;
    if (isDiamanteMode && trinityOrder && targetCount >= 6) {
      const scoreClockPick = (r: (typeof dedupedByTrack)[number], isOpenerSlot: boolean) => {
        const dur = Number(r.duration_seconds || 0);
        const views = Number(r.views || 0);
        const likes = Number(r.likes || 0);
        const ratio = views >= 300 ? likes / views : 0;
        const isTopic = /\s*-\s*topic$/i.test(String(r.creator_name || ''));
        const isLive = isLiveHumanSessionTrack(r);
        let sc = Math.min(30, ratio * 600) + Math.log10(Math.max(10, views)) * 4;
        if (dur >= 140 && dur <= 340) sc += isOpenerSlot ? 12 : 6;
        else if (dur > 360) sc -= isOpenerSlot ? 12 : 4;
        if (isTopic && !isLive) sc += isOpenerSlot ? 10 : 5;
        if (isLive && isOpenerSlot) sc -= 8;
        return sc;
      };
      for (let idxSlot = 0; idxSlot < trinityOrder.length; idxSlot++) {
        const bucket = trinityOrder[idxSlot];
        const isOpener = idxSlot < 3;
        const matching = dedupedByTrack
          .filter((r) => !seenIds.has(r.videoId) && classifyDiamanteClockBucket(r) === bucket)
          .sort((a, b) => {
            const aServed = isTrackServedToday(a.videoId, a.title, todayServed) ? 1 : 0;
            const bServed = isTrackServedToday(b.videoId, b.title, todayServed) ? 1 : 0;
            if (aServed !== bServed) return aServed - bServed;
            const a48 = seen48hMap[a.videoId] ? 1 : 0;
            const b48 = seen48hMap[b.videoId] ? 1 : 0;
            if (a48 !== b48) return a48 - b48;
            return scoreClockPick(b, isOpener) - scoreClockPick(a, isOpener);
          });
        if (matching.length > 0) {
          const topSlice = matching.slice(0, Math.min(18, matching.length)).sort(() => Math.random() - 0.5);
          pushUniqueFrom(topSlice, 1, true);
        }
      }
    }

    // 0.5) En Franjas de Edad (16–80): en juveniles (16-20 / 21-30) priorizar hits actuales (máx 2 joyas modernas);
    // en 31–80 mezclar populares de esa edad + joyas compatibles que no desentonen
    const isYouthAgeBand = ageBandKey === 'edad-16-20' || ageBandKey === 'edad-21-30';
    if (ageBandKey && targetCount >= 10) {
      const popPool = dedupedByTrack.filter((r: any) => r._agePool === 'popular');
      const gemPool = dedupedByTrack
        .filter((r: any) => r._agePool === 'gem')
        .sort((a, b) => {
          const sa =
            ((a.tags || []).includes('indice:diamante') ? 6 : (a.tags || []).includes('musica-platino') ? 4 : 0) +
            (Math.random() - 0.5) * 4;
          const sb =
            ((b.tags || []).includes('indice:diamante') ? 6 : (b.tags || []).includes('musica-platino') ? 4 : 0) +
            (Math.random() - 0.5) * 4;
          return sb - sa;
        });
      const gemQuota = isYouthAgeBand
        ? Math.min(2, Math.floor(targetCount * 0.17))
        : Math.min(5, Math.floor(targetCount * 0.42));
      const popQuota = isYouthAgeBand ? Math.min(36, popPool.length) : targetCount - gemQuota;
      pushUniqueFrom(popPool, popQuota, true);
      pushUniqueFrom(gemPool, gemQuota, true);
    }

    // 1) Guiño Personal silencioso: 1 tema fresco de un artista que ya emocionó al usuario (si existe en la bóveda)
    const lovedMap = earTaste.lovedArtists || {};
    const lovedCandidates = dedupedByTrack.filter((r) => {
      const ak = normArtistKey(r.title, r.creator_name);
      return ak && Number(lovedMap[ak] || 0) >= 1.5;
    });
    if (lovedCandidates.length > 0 && targetCount >= 8) {
      pushUniqueFrom(lovedCandidates, 1, true, true);
    }

    // 2) Garantizar al menos 2 tomas «Humanas / En Vivo» (Tiny Desk, KEXP, COLORS, acústicos, vivos) si el pool las tiene
    const liveHumanCandidates = dedupedByTrack.filter((r) => isLiveHumanSessionTrack(r));
    if (liveHumanCandidates.length > 0 && targetCount >= 8) {
      const alreadyLive = pickedRows.filter((r) => isLiveHumanSessionTrack(r)).length;
      if (alreadyLive < 2) {
        pushUniqueFrom(liveHumanCandidates, 2 - alreadyLive, true);
      }
    }

    // 3) Completar ventana amplia de pre-selección (hasta 44 candidatos) para que el Reglamento DJ V1
    // elija los mejores `targetCount` (Apertura #1 VEVO/Oficial, Cierre #12 memorable, >70% Oficial HD, 0 doble Nivel 3)
    const preselectCap = Math.min(44, Math.max(targetCount * 3, 36), dedupedByTrack.length);
    const remainingSlots = Math.max(0, preselectCap - pickedRows.length);
    const quotas: Array<[DjCuratorTier, number]> = [
      ['reconocido', Math.round(remainingSlots * 0.6)],
      ['joya', Math.round(remainingSlots * 0.25)],
      ['sorpresa', Math.max(1, remainingSlots - Math.round(remainingSlots * 0.6) - Math.round(remainingSlots * 0.25))]
    ];

    for (const [tier, quota] of quotas) {
      pushUniqueFrom(tierBuckets[tier], quota, true);
    }
    // Completar si algún bucket tenía menos del cupo (siempre sin repetir creador ni tema)
    if (pickedRows.length < preselectCap) {
      pushUniqueFrom(dedupedByTrack, preselectCap - pickedRows.length, true);
    }
    // Si aún faltan para completar targetCount, relajamos solo creador único (NUNCA tema repetido)
    if (pickedRows.length < targetCount) {
      pushUniqueFrom(dedupedByTrack, targetCount - pickedRows.length, false);
    }

    if (pickedRows.length < 4) return null;

    // ATLAS DJ MASTER CURATOR: Arco de 4 actos + Transiciones T(a,b) + Tridente Diamante #1-#3 + Puente de Países
    const curveMode = resolveDjCurveMode(resolvedTheme?.label, isNight);
    const sequencedRows = avoidConsecutiveSameCountry(
      sequenceTracksFipKexp(pickedRows, isNight, curveMode, trinityOrder)
    );

    const finalVideos: AtlasDraftSignal['videos'] = sequencedRows.map((row, idx) => {
      const vid = row.videoId;
      const cleanTitle = String(row.title || 'Joya Oculta').trim();
      const bMeta = extractBridgeMetaFromRow(row);
      const baseReason = row.djReason || bMeta.djReason;
      const reasonWithBridge =
        bMeta.countryKey !== 'global' && !baseReason.includes(bMeta.countryFlag)
          ? `${bMeta.eraBadge} · ${baseReason}`
          : baseReason;
      return {
        videoId: vid,
        provider: 'youtube',
        title: cleanTitle,
        channelName: sanitizeVaultChannelName(row.creator_name, cleanTitle),
        thumbnailUrl: String(row.thumbnail_url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`),
        durationSec: Number(row.duration_seconds || 260),
        views: Number((row as any).views || 0) || undefined,
        likes: Number((row as any).likes || 0) || undefined,
        tags: Array.isArray((row as any).tags) ? (row as any).tags : undefined,
        description: String((row as any).description || '').trim() || undefined,
        role: idx === 0 ? 'apertura' : idx === sequencedRows.length - 1 ? 'cierre' : 'desarrollo',
        djReason: reasonWithBridge
      } as AtlasDraftSignal['videos'][number];
    });

    const sessionLabel = resolvedTheme
      ? `Bóveda · ${resolvedTheme.label}`
      : isNight
        ? 'Bóveda nocturna · Vinilos de culto (14.600+ joyas)'
        : isMorning
          ? 'Bóveda de mañana · Vinilos de culto (14.600+ joyas)'
          : 'Bóveda de tarde · Vinilos de culto (14.600+ joyas)';

    const signalTitle = resolvedTheme
      ? `💎 Joyas · ${resolvedTheme.label}`
      : '💎 Joyas Ocultas · DJ Exquisito';

    const draftStub: AtlasDraftSignal = {
      id: `vault-gems-${Date.now()}`,
      title: signalTitle,
      subtitle: sessionLabel,
      topic: signalTitle,
      style: 'musica',
      videos: finalVideos
    } as AtlasDraftSignal;

    const signal = convertAtlasDraftToCustomSignal(draftStub, signalTitle, {
      subtitle: sessionLabel,
      visibility: 'public'
    });
    // Preservar views/likes/tags reales en contentItem para el motor de Piel de Gallina y Calidad Oficial
    const metaById = new Map<string, any>(finalVideos.map((v: any) => [v.videoId, v]));
    for (const blk of signal.schedule || []) {
      const ci: any = blk.contentItem;
      const m = ci ? metaById.get(String(ci.providerId || ci.id || '')) : null;
      if (ci && m) {
        if (m.views) ci.views = m.views;
        if (m.likes) ci.likes = m.likes;
        if (m.tags) ci.tags = m.tags;
        if (m.description) ci.description = m.description;
      }
    }
    // Embudo único ATLAS: pureza + 500 temas sin repetir + Reglamento DJ V1 + registro atómico
    signal.schedule = finalizeMusicWave(signal.schedule || [], {
      explicitTopic: resolvedTheme ? `${themeFilter || ''} ${resolvedTheme.label}` : 'joyas ocultas',
      targetCount,
      recordServed: true
    });

    // Actualizar memoria complementaria de artistas/48h solo con los bloques finalmente emitidos
    const emittedFinalVideos = (signal.schedule || []).map((blk) => ({
      videoId: String((blk.contentItem as any)?.providerId || blk.contentItem?.id || ''),
      title: String(blk.contentItem?.title || ''),
      channelName: String(blk.contentItem?.channelTitle || (blk.contentItem as any)?.channelName || '')
    }));
    const playedIds = emittedFinalVideos.map((v) => v.videoId).filter(Boolean);
    writeLocalList(
      DJ_SEEN_VIDEOS_KEY,
      [...readLocalList(DJ_SEEN_VIDEOS_KEY), ...playedIds],
      180
    );
    recordSeen48hVideos(playedIds);
    recordSeenArtists72h(emittedFinalVideos);

    const artists = Array.from(
      new Set(
        emittedFinalVideos
          .map((v) => String(v.channelName || '').replace(/\s*-\s*Topic$/i, '').trim())
          .filter(Boolean)
      )
    ).slice(0, 4);

    const curatorIntro = resolvedTheme
      ? `Abriendo tu bóveda de ${resolvedTheme.label}: arranca ${artists.slice(0, 3).join(', ')}. Disfrutá el viaje.`
      : `Directo de tu bóveda de joyas en vinilo: hoy suenan ${artists.slice(0, 3).join(', ')}. Subí el volumen.`;
    signal.subtitle = `${sessionLabel} · ${artists.join(' · ')}`;

    if (!isYouthAgeBand) {
      signal.schedule = await interleaveRepeaterPodcasts12x1(signal.schedule || [], {
        signalName: signalTitle,
        prompt: sessionLabel
      });
    }

    return {
      signal,
      artists,
      hiddenGem: artists[0] || 'Bóveda Vinilo',
      curatorIntro,
      eraLabel: sessionLabel,
      moodLabel: sessionLabel,
      videoCount: signal.schedule.length
    };
  } catch (err) {
    console.warn('[ATLAS Vault] fetchHiddenGemsFromVault error:', err);
    return null;
  }
}

/**
 * Construye una señal 100 % de «💎 Joyas Ocultas · DJ Exquisito» leyendo primero de la
 * bóveda de 10.000+ joyas verificadas en Supabase (< 0.5 s) con fallback en vivo a YouTube.
 */
export async function buildExquisiteHiddenGemsSignal(
  targetCount = 12,
  themeFilter?: string,
  options?: { decade?: string; prioritizeBest?: boolean }
): Promise<AgeDjSignalResult | null> {
  const h = new Date().getHours();
  const isMorning = h >= 6 && h < 13;
  const isNight = h >= 20 || h < 6;

  // 1) Lectura instantánea desde la bóveda de 10.000+ joyas en Supabase
  const vaultResult = await fetchHiddenGemsFromVault({
    targetCount,
    themeFilter,
    decade: options?.decade,
    prioritizeBest: options?.prioritizeBest,
    isMorning,
    isNight
  });
  if (vaultResult) return vaultResult;
  // Si el usuario pidió un género o década específica (ej. "tango", "cumbia", "salsa"),
  // NUNCA devolver el fallback genérico de Joyas Exquisitas (Bossa/City Pop/Soul).
  if (options?.decade || (themeFilter && !/\b(joyas|exquisit|vinilo)\b/i.test(themeFilter))) {
    return null;
  }

  // 2) Fallback en vivo vía YouTube si la bóveda no devolvió suficientes resultados
  const recentArtists = new Set(readLocalList(DJ_SEEN_ARTISTS_KEY));

  // Clima automático por hora del día:
  // Mañana: Bossa, Soul acústico y Guitarras | Tarde: Rare Soul, Jazz-Funk y Groove Global | Noche: Downtempo, Jazz Espiritual y City Pop
  const chosenSeeds: DjArtistSeed[] = isNight
    ? [
        pickOneFreshFrom(EXQUISITE_OUTRO_SEEDS, recentArtists),
        pickOneFreshFrom(EXQUISITE_BRIDGE_SEEDS, recentArtists),
        pickOneFreshFrom(EXQUISITE_WARMUP_SEEDS, recentArtists),
        pickOneFreshFrom(
          EXQUISITE_OUTRO_SEEDS.filter((s) => !recentArtists.has(s.artist)),
          recentArtists
        )
      ]
    : isMorning
      ? [
          pickOneFreshFrom(EXQUISITE_WARMUP_SEEDS, recentArtists),
          pickOneFreshFrom(EXQUISITE_BRIDGE_SEEDS, recentArtists),
          pickOneFreshFrom(EXQUISITE_PEAK_SEEDS, recentArtists),
          pickOneFreshFrom(EXQUISITE_OUTRO_SEEDS, recentArtists)
        ]
      : [
          pickOneFreshFrom(EXQUISITE_WARMUP_SEEDS, recentArtists),
          pickOneFreshFrom(EXQUISITE_PEAK_SEEDS, recentArtists),
          pickOneFreshFrom(EXQUISITE_BRIDGE_SEEDS, recentArtists),
          pickOneFreshFrom(EXQUISITE_OUTRO_SEEDS, recentArtists)
        ];

  // Evitar artista repetido dentro de los 4 slots
  const uniqueChosen: DjArtistSeed[] = [];
  const seenLocal = new Set<string>();
  for (const s of chosenSeeds) {
    if (s && !seenLocal.has(s.artist)) {
      seenLocal.add(s.artist);
      uniqueChosen.push(s);
    }
  }
  while (uniqueChosen.length < 4) {
    const extra = pickOneFreshFrom(EXQUISITE_PEAK_SEEDS, seenLocal);
    if (!seenLocal.has(extra.artist)) {
      seenLocal.add(extra.artist);
      uniqueChosen.push(extra);
    } else break;
  }

  writeLocalList(
    DJ_SEEN_ARTISTS_KEY,
    [...readLocalList(DJ_SEEN_ARTISTS_KEY), ...uniqueChosen.map((s) => s.artist)],
    18
  );

  const drafts = await Promise.all(
    uniqueChosen.map((seed) =>
      buildAtlasDraftSignal({
        topic: seed.query,
        style: 'musica',
        targetCount: 5
      }).catch(() => null)
    )
  );

  const recentVideos = new Set(readLocalList(DJ_SEEN_VIDEOS_KEY));
  const todayServedFallback = getTodayServedMusicState();
  const usedIds = new Set<string>();
  const buckets: Array<AtlasDraftSignal['videos']> = [];

  for (const d of drafts) {
    if (!d || !d.videos?.length) continue;
    const candidates = d.videos
      .filter((v) => v.videoId && !usedIds.has(v.videoId))
      .sort((a, b) => {
        const aNotToday = isTrackServedToday(a.videoId, a.title, todayServedFallback) ? 0 : 1;
        const bNotToday = isTrackServedToday(b.videoId, b.title, todayServedFallback) ? 0 : 1;
        if (aNotToday !== bNotToday) return bNotToday - aNotToday;
        const aFresh = recentVideos.has(a.videoId) ? 0 : 1;
        const bFresh = recentVideos.has(b.videoId) ? 0 : 1;
        if (aFresh !== bFresh) return bFresh - aFresh;
        return scoreHiddenGemCandidate(b) - scoreHiddenGemCandidate(a);
      });
    const picked = candidates.slice(0, 3);
    picked.forEach((v) => usedIds.add(v.videoId));
    if (picked.length > 0) buckets.push(picked);
  }

  const interleaved: AtlasDraftSignal['videos'] = [];
  for (let round = 0; round < 3; round += 1) {
    for (const b of buckets) {
      if (b[round]) interleaved.push(b[round]);
    }
  }
  const finalVideos = interleaved.slice(0, targetCount);
  const baseDraft = drafts.find((d) => d && d.videos?.length) || null;
  if (!baseDraft || finalVideos.length === 0) return null;

  writeLocalList(
    DJ_SEEN_VIDEOS_KEY,
    [...readLocalList(DJ_SEEN_VIDEOS_KEY), ...finalVideos.map((v) => v.videoId)],
    180
  );
  recordSeen48hVideos(finalVideos.map((v) => v.videoId));
  recordTodayServedTracks(finalVideos);

  const artists = uniqueChosen.map((s) => s.artist);
  const sessionLabel = isNight
    ? 'Sesión nocturna · Jazz Espiritual, Downtempo y City Pop'
    : isMorning
      ? 'Sesión de mañana · Bossa, Soul acústico y Guitarras'
      : 'Sesión de tarde · Rare Soul, Jazz-Funk y Groove Global';
  const curatorIntro = isNight
    ? `Sesión nocturna de vinilos en YOUAPP: hoy suena ${artists.slice(0, 3).join(', ')} y ${artists[3] || 'joyas de culto'}. Disfrutá el viaje.`
    : isMorning
      ? `Arrancamos la mañana con joyas exquisitas: ${artists.slice(0, 3).join(', ')}. Todo curado en vinilo para vos.`
      : `Sesión de tarde de selectores de culto: hoy mezclamos ${artists.slice(0, 3).join(', ')}. Subí el volumen.`;
  const signal = convertAtlasDraftToCustomSignal(
    { ...baseDraft, videos: finalVideos },
    '💎 Joyas Ocultas · DJ Exquisito',
    {
      subtitle: `${sessionLabel} · ${artists.join(' · ')}`,
      visibility: 'public'
    }
  );
  signal.schedule = await interleaveRepeaterPodcasts12x1(signal.schedule || [], {
    signalName: signal.name,
    prompt: sessionLabel
  });

  return {
    signal,
    artists,
    hiddenGem: artists[0],
    curatorIntro,
    eraLabel: sessionLabel,
    moodLabel: sessionLabel,
    videoCount: signal.schedule.length
  };
}

/**
 * «✨ Más como este tema» — Radio infinita por ADN sonoro (pgvector + anti-repetición diaria).
 * Usa los 1.287+ vectores semánticos de ATLAS en Supabase para encontrar los vecinos musicales
 * más cercanos en clima, textura e instrumentación al tema que está sonando.
 * Si pgvector no devuelve suficientes vecinos, hace fallback limpio a búsqueda musical ATLAS.
 */
export async function buildMoreLikeThisTrackSignal(params: {
  videoId: string;
  title: string;
  channelName?: string;
  targetCount?: number;
}): Promise<AgeDjSignalResult | null> {
  const seedId = String(params.videoId || '').trim();
  const rawTitle = String(params.title || '').trim();
  const rawChannel = String(params.channelName || '').replace(/\s*-\s*Topic$/i, '').trim();
  const targetCount = params.targetCount ?? 12;
  if (!rawTitle && !rawChannel) return null;

  const shortSeedLabel = (rawTitle || rawChannel).slice(0, 44);
  const expertBridge = findExpertBridgesForTrack(rawTitle, rawChannel);
  const bridgeHint = expertBridge ? ` ${expertBridge.bridges.slice(0, 3).join(' ')}` : '';
  const seedQuery = `${rawTitle} ${rawChannel}${bridgeHint}`.trim().slice(0, 240);
  const todayServed = getTodayServedMusicState();
  const h = new Date().getHours();
  const isNight = h >= 20 || h < 6;

  // 1) Vecindad semántica real vía pgvector (atlas_semantic_vectors + puntaje aprendido)
  const vecHits = await searchAtlasSemanticVectors(seedQuery, 30).catch(() => []);
  const cleanVec = vecHits
    .filter((v) => v?.video_id && v.video_id !== seedId)
    .filter((v) => !isNonMusicTalkOrInterview(String(v.title || ''), String(v.creator_name || '')));

  if (cleanVec.length >= 4) {
    const notServedToday = cleanVec.filter(
      (v) => !isTrackServedToday(v.video_id, v.title, todayServed)
    );
    const orderedPool =
      notServedToday.length >= 4
        ? [...notServedToday, ...cleanVec.filter((v) => isTrackServedToday(v.video_id, v.title, todayServed))]
        : cleanVec;

    const deduped = dedupeSignalVideosByTrack(
      orderedPool.map((row) => ({
        ...row,
        videoId: String(row.video_id || '').trim()
      }))
    );

    // Máximo 2 temas por artista/canal para mantener viaje diverso
    const pickedRows: typeof deduped = [];
    const creatorCounts = new Map<string, number>();
    const seenIds = new Set<string>();
    for (const row of deduped) {
      if (!row.videoId || seenIds.has(row.videoId)) continue;
      const ck = String(row.creator_name || '').trim().toLowerCase();
      if (ck && (creatorCounts.get(ck) || 0) >= 2) continue;
      seenIds.add(row.videoId);
      if (ck) creatorCounts.set(ck, (creatorCounts.get(ck) || 0) + 1);
      pickedRows.push(row);
      if (pickedRows.length >= targetCount) break;
    }

    if (pickedRows.length >= 4) {
      const sequencedRows = sequenceTracksFipKexp(pickedRows, isNight);
      const finalVideos: AtlasDraftSignal['videos'] = sequencedRows.map((row, idx) => ({
        videoId: row.videoId,
        provider: 'youtube',
        title: String(row.title || 'Joya afín').trim(),
        channelName: String(row.creator_name || 'ATLAS Radio').trim(),
        thumbnailUrl: String(row.thumbnail_url || `https://i.ytimg.com/vi/${row.videoId}/hqdefault.jpg`),
        durationSec: Number(row.duration_seconds || 260),
        role: idx === 0 ? 'opening' : idx === sequencedRows.length - 1 ? 'close' : 'explainer'
      }));

      const playedIds = finalVideos.map((v) => v.videoId);
      recordSeen48hVideos(playedIds);
      recordTodayServedTracks(finalVideos);

      const artists = Array.from(
        new Set(
          finalVideos
            .map((v) => String(v.channelName || '').replace(/\s*-\s*Topic$/i, '').trim())
            .filter(Boolean)
        )
      ).slice(0, 4);

      const signalTitle = `✨ Más como: ${shortSeedLabel}`;
      const subtitle = `Radio por ADN sonoro ATLAS · ${artists.join(' · ')}`;
      const draftStub: AtlasDraftSignal = {
        id: `atlas-similar-${Date.now()}`,
        title: signalTitle,
        subtitle,
        topic: seedQuery,
        style: 'musica',
        coverVideoId: finalVideos[0].videoId,
        videos: finalVideos,
        reservePool: []
      };

      const signal = convertAtlasDraftToCustomSignal(draftStub, signalTitle, {
        subtitle,
        visibility: 'public'
      });

      return {
        signal,
        artists,
        hiddenGem: artists[0] || shortSeedLabel,
        curatorIntro: `Sintonizando radio similar a ${shortSeedLabel}: siguen ${artists.slice(0, 3).join(', ')}.`,
        eraLabel: 'Radio semántica ATLAS',
        moodLabel: 'ADN sonoro afín',
        videoCount: finalVideos.length
      };
    }
  }

  // 2) Fallback limpio si el tema aún no tiene vecinos vectoriales suficientes
  const fallbackTopic = rawChannel ? `${rawChannel} musica similar` : `${rawTitle} musica similar`;
  const draft = await buildAtlasDraftSignal({
    topic: fallbackTopic,
    style: 'musica',
    count: targetCount,
    bypassCache: true
  }).catch(() => null);
  if (!draft || !draft.videos?.length) return null;

  const filtered = draft.videos.filter((v) => v.videoId !== seedId);
  const finalVideos = filtered.length >= 3 ? filtered : draft.videos;
  recordTodayServedTracks(finalVideos);

  const artists = Array.from(
    new Set(finalVideos.map((v) => String(v.channelName || '').trim()).filter(Boolean))
  ).slice(0, 4);

  const signalTitle = `✨ Más como: ${shortSeedLabel}`;
  const subtitle = `Radio ATLAS afín · ${artists.join(' · ')}`;
  const signal = convertAtlasDraftToCustomSignal({ ...draft, videos: finalVideos }, signalTitle, {
    subtitle,
    visibility: 'public'
  });

  return {
    signal,
    artists,
    hiddenGem: artists[0] || shortSeedLabel,
    curatorIntro: `Armé una radio afín a ${shortSeedLabel}.`,
    eraLabel: 'Radio ATLAS',
    moodLabel: 'Clima afín',
    videoCount: finalVideos.length
  };
}

/**
 * «🔄 Otro» en la grilla: si al usuario no le gusta un bloque, ATLAS lo reemplaza en el acto
 * por otro video fresco del mismo clima/señal, aprende el rechazo (`skip`) y nunca repite
 * nada que ya esté en la grilla ni servido hoy.
 */
export async function findAtlasReplacementVideo(params: {
  rejectedVideoId: string;
  rejectedTitle: string;
  rejectedChannel?: string;
  signalName?: string;
  excludeVideoIds: string[];
}): Promise<{
  videoId: string;
  title: string;
  channelName: string;
  thumbnailUrl: string;
  durationSec: number;
  source: 'vault' | 'semantic' | 'search';
} | null> {
  const rejectedId = String(params.rejectedVideoId || '').trim();
  const rejectedTitle = String(params.rejectedTitle || '').trim();
  const rejectedChannel = String(params.rejectedChannel || '').trim();
  const signalName = String(params.signalName || '').trim();

  // 1) Aprender rechazo y marcar el video rechazado como ya visto hoy para que no vuelva
  if (rejectedId) {
    sendAtlasVectorFeedback(rejectedId, 'skip');
    recordTodayServedTracks([{ videoId: rejectedId, title: rejectedTitle }]);
  }
  recordDjTrackFeedback({
    title: rejectedTitle,
    channel: rejectedChannel,
    outcome: 'skip'
  });

  const excludeSet = new Set(
    [rejectedId, ...(params.excludeVideoIds || [])].map((id) => String(id || '').trim()).filter(Boolean)
  );
  const todayServed = getTodayServedMusicState();

  const isAcceptable = (vid: string, title: string, allowTodayFallback = false): boolean => {
    if (!/^[A-Za-z0-9_-]{11}$/.test(vid)) return false;
    if (excludeSet.has(vid)) return false;
    if (!allowTodayFallback && isTrackServedToday(vid, title, todayServed)) return false;
    return true;
  };

  const cleanSignalTopic = signalName
    .replace(/[🏆💎✨🎧🧠📻🌊•·|]+/g, ' ')
    .replace(/\b(m[aá]s como|joyas ocultas|dj exquisito|lo mejor de lo mejor|radio sem[aá]ntica|atlas|mi se[nñ]al)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const isOroSignal = /\b(oro|musica oro|lo mejor de lo mejor)\b/i.test(signalName);
  const isGemsSignal = /\b(joyas|vinilo|culto|dj exquisito|más como|mas como)\b/i.test(signalName);

  // 2) Tier 1: si es señal de Música Oro o Joyas Ocultas, traer reemplazo instantáneo de la bóveda
  if (isOroSignal || isGemsSignal) {
    try {
      let query = supabase
        .from('youapp_index')
        .select('video_id,title,creator_name,duration_seconds,thumbnail_url,tags')
        .contains('tags', isOroSignal ? ['musica-oro'] : ['joya-oculta'])
        .eq('embeddable', true);

      if (!isOroSignal) {
        const offset = Math.floor(Math.random() * 5000);
        query = query.range(offset, offset + 120);
      } else {
        query = query.limit(1200);
      }

      const { data } = await query;
      if (Array.isArray(data) && data.length > 0) {
        const shuffled = [...data].sort(() => Math.random() - 0.5);
        const pick =
          shuffled.find(
            (r) =>
              r.video_id &&
              !isNonMusicTalkOrInterview(String(r.title || ''), String(r.creator_name || '')) &&
              isAcceptable(String(r.video_id), String(r.title || ''), false)
          ) ||
          shuffled.find(
            (r) =>
              r.video_id &&
              !isNonMusicTalkOrInterview(String(r.title || ''), String(r.creator_name || '')) &&
              isAcceptable(String(r.video_id), String(r.title || ''), true)
          );

        if (pick?.video_id) {
          const vid = String(pick.video_id).trim();
          const title = String(pick.title || 'Joya de reemplazo').trim();
          recordTodayServedTracks([{ videoId: vid, title }]);
          recordSeen48hVideos([vid]);
          return {
            videoId: vid,
            title,
            channelName: String(pick.creator_name || 'Archivo Vinilo').trim(),
            thumbnailUrl: String(pick.thumbnail_url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`),
            durationSec: Math.max(90, Number(pick.duration_seconds || 260)),
            source: 'vault'
          };
        }
      }
    } catch {
      // sigue a Tier 2
    }
  }

  // 3) Tier 2: vecinos semánticos (pgvector) cuando la señal es musical
  const looksMusic =
    isOroSignal ||
    isGemsSignal ||
    /\b(m[uú]sica|jazz|soul|funk|rock|tango|folklore|bossa|ambient|cumbia|chicha|blues|disco|vinyl|vinilo|recital|concierto|radio|dj)\b/i.test(
      `${signalName} ${rejectedTitle}`
    );

  if (looksMusic) {
    const semQuery = (cleanSignalTopic || `${rejectedChannel} ${rejectedTitle}`).trim().slice(0, 200);
    const vecHits = await searchAtlasSemanticVectors(semQuery, 24).catch(() => []);
    const pick =
      vecHits.find(
        (v) =>
          v?.video_id &&
          !isNonMusicTalkOrInterview(String(v.title || ''), String(v.creator_name || '')) &&
          isAcceptable(v.video_id, String(v.title || ''), false)
      ) ||
      vecHits.find(
        (v) =>
          v?.video_id &&
          !isNonMusicTalkOrInterview(String(v.title || ''), String(v.creator_name || '')) &&
          isAcceptable(v.video_id, String(v.title || ''), true)
      );

    if (pick?.video_id) {
      recordTodayServedTracks([{ videoId: pick.video_id, title: pick.title }]);
      recordSeen48hVideos([pick.video_id]);
      return {
        videoId: pick.video_id,
        title: String(pick.title || 'Tema afín').trim(),
        channelName: String(pick.creator_name || 'ATLAS Radio').trim(),
        thumbnailUrl: String(pick.thumbnail_url || `https://i.ytimg.com/vi/${pick.video_id}/hqdefault.jpg`),
        durationSec: Math.max(90, Number(pick.duration_seconds || 260)),
        source: 'semantic'
      };
    }
  }

  // 4) Tier 3: búsqueda universal ATLAS (funciona para cualquier señal: noticias, documentales, deportes, música, etc.)
  const searchTopic = cleanSignalTopic || rejectedChannel || rejectedTitle;
  if (!searchTopic) return null;

  const draft = await buildAtlasDraftSignal({
    topic: searchTopic,
    style: looksMusic ? 'musica' : 'general',
    count: 14,
    bypassCache: true
  }).catch(() => null);

  const pool = [...(draft?.videos || []), ...(draft?.reservePool || [])];
  const pick =
    pool.find((v) => isAcceptable(v.videoId, v.title, false)) ||
    pool.find((v) => isAcceptable(v.videoId, v.title, true));

  if (!pick) return null;
  if (looksMusic) {
    recordTodayServedTracks([{ videoId: pick.videoId, title: pick.title }]);
    recordSeen48hVideos([pick.videoId]);
  }
  return {
    videoId: pick.videoId,
    title: pick.title,
    channelName: pick.channelName || 'ATLAS',
    thumbnailUrl: pick.thumbnailUrl || `https://i.ytimg.com/vi/${pick.videoId}/hqdefault.jpg`,
    durationSec: Math.max(60, Number(pick.durationSec || 260)),
    source: 'search'
  };
}

/**
 * DJ GENERAL · PUENTE DE GENERACIONES (ATLAS V2 — 0 IA, < 1 s):
 * Construye una Onda de 12 temas que tiende un puente vivo entre 4 generaciones musicales
 * sin encerrar a nadie en una burbuja de edad:
 *   - 3 temas Raíces (50s–70s)
 *   - 3 temas Puente Clásico (80s–90s)
 *   - 3 temas Generación Actual (2000s–2020s)
 *   - 3 temas Joyas Sin Tiempo (Diamante / Joyas Ocultas globales)
 * Entrelazados con curva de energía según la hora del día, 12 artistas distintos,
 * cero videos hablados y ley universal de 3 días sin repetir.
 */
export async function buildGenerationalBridgeDjSignal(
  targetCount = 12
): Promise<AgeDjSignalResult | null> {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  const base = String(supabaseUrl).trim().replace(/\/+$/, '');
  const mood = getTimeMood();
  const h = new Date().getHours();
  const targetEnergy = h >= 21 || h < 6 ? 2 : h >= 13 && h < 21 ? 4 : 3;

  const fetchEraBucket = async (overlapTags: string[], maxOffset: number, take = 110): Promise<any[]> => {
    const runPage = async (offset: number): Promise<any[]> => {
      try {
        const qs = new URLSearchParams({
          select: 'video_id,provider_content_id,title,creator_name,duration_seconds,thumbnail_url,tags,views,likes',
          embeddable: 'eq.true',
          tags: 'cs.{musica}'
        });
        const ov = `&tags=ov.{${overlapTags.map((t) => encodeURIComponent(t)).join(',')}}`;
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
    const randOff = maxOffset > 0 ? Math.floor(Math.random() * maxOffset) : 0;
    const first = await runPage(randOff);
    if (first.length >= 18 || randOff === 0) return first;
    return runPage(0);
  };

  // 4 generaciones en paralelo (< 0.7 s) + sincronización historial 3 días
  const [raicesRaw, puenteRaw, actualRaw, joyasRaw] = await Promise.all([
    fetchEraBucket(['decade-1950s', 'decade-1960s', 'decade-1970s'], 1800, 120),
    fetchEraBucket(['decade-1980s', 'decade-1990s'], 700, 120),
    fetchEraBucket(['decade-2000s', 'decade-2010s', 'decade-2020s'], 1000, 120),
    fetchEraBucket(['indice:diamante', 'joya-oculta', 'musica-platino'], 4000, 120),
    Promise.race([
      syncTodayServedMusicFromCloud().catch(() => undefined),
      new Promise<void>((resolve) => window.setTimeout(resolve, 900))
    ])
  ]);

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

  const served3d = getTodayServedMusicState();
  const recentVideos = new Set(readLocalList(DJ_SEEN_VIDEOS_KEY));

  type BridgeEraKey = 'raices' | 'puente' | 'actual' | 'joya';
  interface BridgeItem {
    videoId: string;
    title: string;
    channelName: string;
    thumbnailUrl: string;
    durationSec: number;
    views: number;
    decadeLabel: string;
    countryKey: string;
    countryLabel: string;
    countryFlag: string;
    eraKey: BridgeEraKey;
    djReason: string;
    score: number;
    unseen3d: boolean;
  }

  const COUNTRY_META: Record<string, { flag: string; label: string }> = {
    argentina: { flag: '🇦🇷', label: 'Argentina' },
    brasil: { flag: '🇧🇷', label: 'Brasil' },
    brazil: { flag: '🇧🇷', label: 'Brasil' },
    uruguay: { flag: '🇺🇾', label: 'Uruguay' },
    chile: { flag: '🇨🇱', label: 'Chile' },
    colombia: { flag: '🇨🇴', label: 'Colombia' },
    peru: { flag: '🇵🇪', label: 'Perú' },
    mexico: { flag: '🇲🇽', label: 'México' },
    cuba: { flag: '🇨🇺', label: 'Cuba' },
    espana: { flag: '🇪🇸', label: 'España' },
    spain: { flag: '🇪🇸', label: 'España' },
    francia: { flag: '🇫🇷', label: 'Francia' },
    france: { flag: '🇫🇷', label: 'Francia' },
    italia: { flag: '🇮🇹', label: 'Italia' },
    italy: { flag: '🇮🇹', label: 'Italia' },
    uk: { flag: '🇬🇧', label: 'Reino Unido' },
    reino_unido: { flag: '🇬🇧', label: 'Reino Unido' },
    inglaterra: { flag: '🇬🇧', label: 'Reino Unido' },
    usa: { flag: '🇺🇸', label: 'EE.UU.' },
    eeuu: { flag: '🇺🇸', label: 'EE.UU.' },
    estados_unidos: { flag: '🇺🇸', label: 'EE.UU.' },
    japon: { flag: '🇯🇵', label: 'Japón' },
    japan: { flag: '🇯🇵', label: 'Japón' },
    alemania: { flag: '🇩🇪', label: 'Alemania' },
    germany: { flag: '🇩🇪', label: 'Alemania' },
    jamaica: { flag: '🇯🇲', label: 'Jamaica' },
    portugal: { flag: '🇵🇹', label: 'Portugal' },
    nigeria: { flag: '🇳🇬', label: 'Nigeria' },
    africa: { flag: '🌍', label: 'África' },
    latam: { flag: '🌎', label: 'Latinoamérica' },
    europa: { flag: '🌍', label: 'Europa' },
    asia: { flag: '🌏', label: 'Asia' }
  };

  const detectCountry = (tags: string[]): { key: string; flag: string; label: string } => {
    const pTag = tags.find((t) => /^pais:[a-z0-9_-]+$/i.test(t));
    if (pTag) {
      const raw = pTag.slice(5).toLowerCase().trim();
      if (raw && raw !== 'global' && raw !== 'internacional') {
        const meta = COUNTRY_META[raw];
        if (meta) return { key: meta.label.toLowerCase(), flag: meta.flag, label: meta.label };
        const nice = raw.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
        return { key: raw, flag: '🌍', label: nice };
      }
    }
    return { key: 'global', flag: '🌍', label: 'Mundo' };
  };

  const detectDecadeLabel = (tags: string[], title: string, fallback: string): string => {
    const dTag = tags.find((t) => /^decade-\d{4}s$/i.test(t));
    if (dTag) return dTag.replace(/^decade-/i, '').replace(/^19/, '').replace(/^20/, '20');
    const m = title.match(/\b(19[5-9]\d|20[0-2]\d)\b/);
    if (m) return m[1];
    return fallback;
  };

  const normalizeBucket = (rows: any[], eraKey: BridgeEraKey, fallbackEra: string): BridgeItem[] => {
    const out: BridgeItem[] = [];
    for (const r of rows) {
      const vid = String(r?.provider_content_id || r?.video_id || '').trim();
      if (!/^[A-Za-z0-9_-]{11}$/.test(vid)) continue;
      const title = String(r?.title || '').trim();
      if (!title || SPOKEN_RE.test(title)) continue;
      const channelName = String(r?.creator_name || 'ATLAS DJ').trim();
      if (isNonMusicTalkOrInterview(title, channelName)) continue;
      const tags: string[] = Array.isArray(r?.tags) ? r.tags : [];
      if (tags.some((t) => BAD_TAGS.has(t))) continue;
      const dur = Number(r?.duration_seconds || 0);
      if (dur > 0 && (dur < 90 || dur > 780)) continue;

      const unseen3d = !isTrackServedToday(vid, title, served3d, channelName) && !recentVideos.has(vid);
      const energyTag = tags.find((t) => /^energia:[1-5]$/.test(t));
      const energyNum = energyTag ? Number(energyTag.split(':')[1]) : 3;
      const energyFit = 3 - Math.abs(energyNum - targetEnergy);
      const qualityBonus =
        (tags.includes('indice:diamante') ? 5 : 0) +
        (tags.includes('musica-platino') ? 3 : 0) +
        (tags.includes('musica-oro') ? 2 : 0) +
        (tags.includes('audio-audiophile') ? 2 : 0);
      const decadeLabel = detectDecadeLabel(tags, title, fallbackEra);
      const country = detectCountry(tags);
      const hasNamedCountry = country.key !== 'global';
      const countryPrefix = hasNamedCountry ? `${country.flag} ${country.label} · ` : '';
      const djReason =
        eraKey === 'raices'
          ? `🌉 ${countryPrefix}${decadeLabel} · Raíces — Pilar fundacional que cruza generaciones y fronteras.`
          : eraKey === 'puente'
            ? `⚡ ${countryPrefix}${decadeLabel} · Puente Clásico — Himno atemporal que une generaciones y culturas.`
            : eraKey === 'actual'
              ? `✨ ${countryPrefix}${decadeLabel} · Generación Actual — Sonido contemporáneo en diálogo con el mundo.`
              : `💎 ${countryPrefix}${decadeLabel} · Joya Sin Tiempo — Descubrimiento sin fronteras para todas las edades.`;

      out.push({
        videoId: vid,
        title,
        channelName,
        thumbnailUrl: String(r?.thumbnail_url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`),
        durationSec: dur > 0 ? dur : 240,
        views: Number(r?.views || 0),
        decadeLabel,
        countryKey: country.key,
        countryLabel: country.label,
        countryFlag: country.flag,
        eraKey,
        djReason,
        unseen3d,
        score:
          (unseen3d ? 40 : 0) +
          (hasNamedCountry ? 5 : 0) +
          energyFit * 3 +
          qualityBonus +
          Math.random() * 8
      });
    }
    return out.sort((a, b) => b.score - a.score);
  };

  const buckets: Record<BridgeEraKey, BridgeItem[]> = {
    raices: normalizeBucket(raicesRaw, 'raices', '60s–70s'),
    puente: normalizeBucket(puenteRaw, 'puente', '80s–90s'),
    actual: normalizeBucket(actualRaw, 'actual', '2010s–2020s'),
    joya: normalizeBucket(joyasRaw, 'joya', 'Sin tiempo')
  };

  const usedIds = new Set<string>();
  const usedTrackKeys = new Set<string>();
  const usedChannels = new Set<string>();
  const countryCounts = new Map<string, number>();

  const takeUniqueFrom = (
    list: BridgeItem[],
    maxTake: number,
    allowRepeatChannel = false,
    maxPerCountry = 2,
    allowSeenFallback = false
  ): BridgeItem[] => {
    const picked: BridgeItem[] = [];
    // Ley estricta 3 días: NUNCA elegir videos ya vistos salvo que allowSeenFallback === true
    const filteredList = allowSeenFallback ? list : list.filter((it) => it.unseen3d);
    // Primera pasada: priorizar países todavía no representados en la onda (máximo cruce internacional)
    // Segunda pasada: permitir hasta maxPerCountry por país
    for (const countryCap of [1, maxPerCountry]) {
      for (const item of filteredList) {
        if (picked.length >= maxTake) break;
        if (usedIds.has(item.videoId)) continue;
        const keys = extractDailyTrackKeys(item.title);
        if (keys.some((k) => usedTrackKeys.has(k))) continue;
        const chNorm = item.channelName.toLowerCase().trim();
        if (!allowRepeatChannel && chNorm && usedChannels.has(chNorm)) continue;
        const cKey = item.countryKey;
        const cUsed = countryCounts.get(cKey) || 0;
        if (cKey !== 'global' && cUsed >= countryCap) continue;
        usedIds.add(item.videoId);
        for (const k of keys) usedTrackKeys.add(k);
        if (chNorm) usedChannels.add(chNorm);
        if (cKey !== 'global') countryCounts.set(cKey, cUsed + 1);
        picked.push(item);
      }
      if (picked.length >= maxTake) break;
    }
    return picked;
  };

  const perEraQuota = Math.max(1, Math.floor(targetCount / 4));
  const pickedPuente = takeUniqueFrom(buckets.puente, perEraQuota, false, 2, false);
  const pickedActual = takeUniqueFrom(buckets.actual, perEraQuota, false, 2, false);
  const pickedRaices = takeUniqueFrom(buckets.raices, perEraQuota, false, 2, false);
  const pickedJoyas = takeUniqueFrom(buckets.joya, perEraQuota, false, 2, false);

  // Secuencia entrelazada de DJ (Puente → Actual → Raíces → Joya) evitando dos temas seguidos del mismo país
  const rawInterleaved: BridgeItem[] = [];
  for (let round = 0; round < perEraQuota; round += 1) {
    if (pickedPuente[round]) rawInterleaved.push(pickedPuente[round]);
    if (pickedActual[round]) rawInterleaved.push(pickedActual[round]);
    if (pickedRaices[round]) rawInterleaved.push(pickedRaices[round]);
    if (pickedJoyas[round]) rawInterleaved.push(pickedJoyas[round]);
  }

  // Si alguna generación trajo < 3 NO vistos, completar SOLO con no vistos de las otras generaciones
  if (rawInterleaved.length < targetCount) {
    const allLeft = [...buckets.joya, ...buckets.puente, ...buckets.raices, ...buckets.actual];
    rawInterleaved.push(...takeUniqueFrom(allLeft, targetCount - rawInterleaved.length, false, 3, false));
  }
  if (rawInterleaved.length < targetCount) {
    const allLeft = [...buckets.joya, ...buckets.puente, ...buckets.raices, ...buckets.actual];
    rawInterleaved.push(...takeUniqueFrom(allLeft, targetCount - rawInterleaved.length, true, 6, false));
  }
  // Último recurso absoluto (solo si se agotó toda la ventana): permitir fallback
  if (rawInterleaved.length < targetCount) {
    const allLeft = [...buckets.joya, ...buckets.puente, ...buckets.raices, ...buckets.actual];
    rawInterleaved.push(...takeUniqueFrom(allLeft, targetCount - rawInterleaved.length, true, 12, true));
  }

  if (rawInterleaved.length < 4) return null;

  // Reordenamiento suave para evitar dos países iguales consecutivos sin romper el ritmo generacional
  const interleaved: BridgeItem[] = [];
  const pending = [...rawInterleaved];
  while (pending.length > 0 && interleaved.length < targetCount) {
    const prevCountry = interleaved[interleaved.length - 1]?.countryKey;
    const diffIdx =
      prevCountry && prevCountry !== 'global'
        ? pending.findIndex((it) => it.countryKey !== prevCountry)
        : 0;
    const [nextItem] = pending.splice(diffIdx >= 0 ? diffIdx : 0, 1);
    if (nextItem) interleaved.push(nextItem);
  }

  const finalItems = interleaved.slice(0, targetCount);
  const distinctCountries = Array.from(
    new Set(finalItems.filter((i) => i.countryKey !== 'global').map((i) => i.countryLabel))
  );
  recordTodayServedTracks(finalItems.map((v) => ({ videoId: v.videoId, title: v.title })));
  writeLocalList(
    DJ_SEEN_VIDEOS_KEY,
    [...finalItems.map((v) => v.videoId), ...readLocalList(DJ_SEEN_VIDEOS_KEY)],
    80
  );

  const signalId = `atlas-dj-puente-${Date.now().toString(36)}`;
  let offsetSec = 0;
  let schedule: ScheduleBlock[] = finalItems.map((item, idx) => {
    const dur = Math.max(90, item.durationSec);
    const eraBadge =
      item.eraKey === 'raices'
        ? `${item.countryFlag} ${item.decadeLabel} · Raíces`
        : item.eraKey === 'puente'
          ? `${item.countryFlag} ${item.decadeLabel} · Puente`
          : item.eraKey === 'actual'
            ? `${item.countryFlag} ${item.decadeLabel} · Actual`
            : `${item.countryFlag} 💎 Sin tiempo`;
    const blk: ScheduleBlock = {
      id: `${signalId}-blk-${idx + 1}`,
      position: idx,
      startOffsetSec: offsetSec,
      durationSec: dur,
      topic: `${eraBadge} · ${item.channelName}`,
      role: idx === 0 ? 'apertura' : idx === finalItems.length - 1 ? 'cierre' : 'desarrollo',
      contentItem: {
        id: item.videoId,
        providerId: item.videoId,
        type: 'video',
        provider: 'youtube',
        title: item.title,
        thumbnailUrl: item.thumbnailUrl,
        thumbnail: item.thumbnailUrl,
        videoUrl: `https://www.youtube.com/watch?v=${item.videoId}`,
        channelName: item.channelName,
        channelTitle: item.channelName,
        channelId: `youtube-${item.videoId}`,
        durationSec: dur,
        viewCount: item.views > 0 ? item.views : undefined,
        djReason: item.djReason,
        isLive: false,
        isVerified: true
      } as any
    };
    offsetSec += dur;
    return blk;
  });

  const countriesLabel =
    distinctCountries.length >= 2
      ? `${distinctCountries.length} países (${distinctCountries.slice(0, 4).join(', ')})`
      : 'todo el mundo';

  schedule = applyDjRegulationToScheduleBlocks(schedule);
  schedule = await interleaveRepeaterPodcasts12x1(schedule, {
    signalName: `🎛️ DJ Puente · ${mood.label}`,
    prompt: `Puente entre generaciones y ${countriesLabel}`
  });

  const signal: CustomSignal = {
    id: signalId,
    name: `🎛️ DJ Puente · ${mood.label}`,
    seedVersion: 5,
    prompt: `Onda puente · 4 generaciones × ${countriesLabel} (${finalItems.length} artistas)`,
    visibility: 'public',
    schedule,
    totalDurationSec: offsetSec,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  } as any;

  return {
    signal,
    eraLabel: 'Puente de Generaciones y Países',
    moodLabel: mood.label,
    artists: finalItems.map((v) => v.channelName)
  };
}
