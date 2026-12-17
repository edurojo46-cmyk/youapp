/**
 * ATLAS SEMANTIC BRAIN V2 — Capa 1: Motor Semántico Propio (0 ms, 100 % local, US$ 0)
 *
 * Resuelve el ~85 % de las intenciones cotidianas en español argentino sin depender de IA externa:
 * - Expresiones de tiempo ("media hora" = 30 min, "una hora" = 60 min, "un cuarto de hora" = 15 min)
 * - Escenarios y estados de ánimo ("lluvia/café/cansado" -> tranquilo, "asado/fiesta" -> arriba, "correr/entrenar" -> correr)
 * - Intención de compartir natural ("que Edu escuche esto", "pasaselo a Edu", "mostrale a Edu")
 * - Control natural del reproductor ("no me gusta este" -> next, "volvé a ponerlo" -> repeat)
 */

import { supabase, supabaseAnonKey, supabaseUrl } from '../supabase';

export interface AtlasVectorMatch {
  video_id: string;
  title: string;
  creator_name: string;
  thumbnail_url: string;
  duration_seconds: number;
  views: number;
  tags: string[];
  atlas_score: number;
  similarity: number;
  final_rank: number;
}

/** Envía aprendizaje real (like / complete / skip) al motor vectorial de ATLAS en Supabase (US$ 0). */
export function sendAtlasVectorFeedback(
  videoId: string | undefined,
  event: 'like' | 'complete' | 'skip'
): void {
  const cleanId = String(videoId || '').trim();
  if (!/^[A-Za-z0-9_-]{11}$/.test(cleanId) || !supabaseUrl) return;
  const base = String(supabaseUrl).trim().replace(/\/+$/, '');
  void fetch(`${base}/functions/v1/lecturas-rss?mode=atlas-vector-feedback`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {})
    },
    body: JSON.stringify({ videoId: cleanId, event })
  }).catch(() => {});
}

/** Busca en la bóveda vectorial por significado, clima y emoción (pgvector + puntaje aprendido). */
export async function searchAtlasSemanticVectors(
  query: string,
  limit = 16
): Promise<AtlasVectorMatch[]> {
  const clean = String(query || '').trim();
  if (clean.length < 3 || !supabaseUrl) return [];
  try {
    const base = String(supabaseUrl).trim().replace(/\/+$/, '');
    const res = await fetch(`${base}/functions/v1/lecturas-rss?mode=atlas-vector-search`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {})
      },
      body: JSON.stringify({ query: clean, limit }),
      signal: AbortSignal.timeout(5500)
    });
    if (!res.ok) return [];
    const data = (await res.json().catch(() => null)) as { ok?: boolean; items?: AtlasVectorMatch[] } | null;
    return data?.ok && Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

export type AtlasSemanticIntent =
  | { type: 'sleep_timer'; minutes: number }
  | { type: 'cancel_sleep_timer' }
  | { type: 'share'; recipient?: string }
  | { type: 'vault'; theme?: string; label?: string }
  | { type: 'remember_rule'; rule: string }
  | { type: 'routine'; routine: 'morning' | 'night' | 'my_news' }
  | { type: 'radio_mode'; enabled: boolean }
  | { type: 'onda_viva' }
  | { type: 'correction'; correctedText: string }
  | {
      type: 'control';
      command:
        | 'next'
        | 'prev'
        | 'pause'
        | 'play'
        | 'repeat'
        | 'speed2'
        | 'speed1'
        | 'vol_up'
        | 'vol_down'
        | 'mute'
        | 'unmute'
        | 'save'
        | 'save_moment'
        | 'what_is_playing'
        | 'summarize_video'
        | 'resume';
    }
  | { type: 'clock' };

const VOICE_PHONETIC_FIXES: Array<[RegExp, string]> = [
  // Periodistas, streaming y figuras argentinas
  [/\b(?:el\s+duca|el\s+educa|el\s+duka|duka)\b/gi, 'El Duka'],
  [/^educa$/i, 'El Duka'],
  [/\bsantiago\s+cuneo\b/gi, 'Santiago Cúneo'],
  [/\b(?:rebord|rebor|tomas\s+rebor)\b/gi, 'Tomás Rebord'],
  [/\b(?:azaro|azzaro|flavio\s+azaro)\b/gi, 'Flavio Azzaro'],
  [/\b(?:fantino|alejandro\s+fantino)\b/gi, 'Alejandro Fantino'],
  [/\b(?:davo\s+xeneize|davo\s+senese|davoo)\b/gi, 'Davoo Xeneize'],
  [/\b(?:luquitas\s+rodriguez|paren\s+la\s+mano)\b/gi, 'Paren la Mano'],
  [/\b(?:bisarrap|bizarap|bzrp)\b/gi, 'Bizarrap'],
  // Tango y folklore argentino
  [/\b(?:piatzola|piassola|piazzola|astor\s+piasola)\b/gi, 'Astor Piazzolla'],
  [/\b(?:golleneche|goyenechee|polaco\s+golleneche)\b/gi, 'Roberto Goyeneche'],
  [/\b(?:pugliese|osvaldo\s+pugliesi|pugliesi)\b/gi, 'Osvaldo Pugliese'],
  [/\b(?:troilo|pichuco|anibal\s+troylo)\b/gi, 'Aníbal Troilo'],
  [/\b(?:darienzo|d\s+arienzo|juan\s+darienzo)\b/gi, "Juan D'Arienzo"],
  [/\b(?:di\s+sarli|disarli|carlos\s+disarli)\b/gi, 'Carlos Di Sarli'],
  [/\b(?:gardel|carlitos\s+gardel)\b/gi, 'Carlos Gardel'],
  [/\b(?:julio\s+sosa|el\s+varon\s+del\s+tango)\b/gi, 'Julio Sosa'],
  [/\b(?:edmundo\s+rivero|rivero)\b/gi, 'Edmundo Rivero'],
  [/\b(?:adriana\s+varela|la\s+gata\s+varela)\b/gi, 'Adriana Varela'],
  [/\b(?:atahualpa|yupanqui|atahualpa\s+llupanqui)\b/gi, 'Atahualpa Yupanqui'],
  [/\b(?:horacio\s+guarani|guarani)\b/gi, 'Horacio Guarany'],
  [/\b(?:jorge\s+cafrune|cafrune)\b/gi, 'Jorge Cafrune'],
  [/\b(?:mercedes\s+sosa|la\s+negra\s+sosa)\b/gi, 'Mercedes Sosa'],
  [/\b(?:los\s+chalchaleros|chalchaleros)\b/gi, 'Los Chalchaleros'],
  [/\b(?:abel\s+pintos|avel\s+pintos)\b/gi, 'Abel Pintos'],
  [/\b(?:soledad\s+pastoruti|la\s+sole)\b/gi, 'Soledad Pastorutti'],
  // Rock nacional y pop en español
  [/\b(?:espineta|spinetas|luis\s+alberto\s+espineta)\b/gi, 'Luis Alberto Spinetta'],
  [/\b(?:serati|ceratti|gustavo\s+serati)\b/gi, 'Gustavo Cerati'],
  [/\b(?:soda\s+estereo|soda\s+esterio|sodastereo)\b/gi, 'Soda Stereo'],
  [/\b(?:charli\s+garcia|charlie\s+garcia|charly\s+garcia)\b/gi, 'Charly García'],
  [/\b(?:sui\s+generis|suigeneris)\b/gi, 'Sui Generis'],
  [/\b(?:seru\s+giran|serugiran|ceru\s+giran)\b/gi, 'Serú Girán'],
  [/\b(?:indio\s+solari|el\s+indio|patricio\s+rey|los\s+redondos)\b/gi, 'Indio Solari'],
  [/\b(?:leon\s+gieco|leon\s+yeco|leon\s+gieko|gieco)\b/gi, 'León Gieco'],
  [/\b(?:fito\s+paez|fito\s+paes)\b/gi, 'Fito Páez'],
  [/\b(?:andres\s+calamaro|calamaro)\b/gi, 'Andrés Calamaro'],
  [/\b(?:luca\s+prodan|sumo\s+banda)\b/gi, 'Sumo'],
  [/\b(?:divididos|ricardo\s+mollo)\b/gi, 'Divididos'],
  [/\b(?:la\s+renga|chizzo)\b/gi, 'La Renga'],
  [/\b(?:los\s+piojos|ciro\s+y\s+los\s+persas)\b/gi, 'Los Piojos'],
  [/\b(?:los\s+fabulosos\s+cadilacs|cadilacs|vicentico)\b/gi, 'Los Fabulosos Cadillacs'],
  [/\b(?:babasonicos|baba\s+sonicos)\b/gi, 'Babasónicos'],
  [/\b(?:ratones\s+paranoicos|juanse)\b/gi, 'Ratones Paranoicos'],
  [/\b(?:papo|pappo|norberto\s+napolitano)\b/gi, 'Pappo'],
  [/\b(?:almendra|pescado\s+rabioso|invisible\s+spinetta)\b/gi, 'Spinetta'],
  [/\b(?:virus\s+federico\s+moura|federico\s+moura)\b/gi, 'Virus'],
  [/\b(?:los\s+abuelos\s+de\s+la\s+nada|miguel\s+abuelo)\b/gi, 'Los Abuelos de la Nada'],
  [/\b(?:enanos\s+verdes|enanitos\s+verdes)\b/gi, 'Enanitos Verdes'],
  [/\b(?:sandro\s+de\s+america|sandro)\b/gi, 'Sandro'],
  [/\b(?:palito\s+ortega)\b/gi, 'Palito Ortega'],
  [/\b(?:joaquin\s+sabina|sabina)\b/gi, 'Joaquín Sabina'],
  [/\b(?:joan\s+manuel\s+serrat|serrat)\b/gi, 'Joan Manuel Serrat'],
  [/\b(?:silvio\s+rodriguez)\b/gi, 'Silvio Rodríguez'],
  [/\b(?:luis\s+miguel|luismi)\b/gi, 'Luis Miguel'],
  // Cumbia, cuarteto, salsa y latam
  [/\b(?:los\s+palmeras|palmeras)\b/gi, 'Los Palmeras'],
  [/\b(?:gilda)\b/gi, 'Gilda'],
  [/\b(?:damas\s+gratis|pablo\s+lescano|lescano)\b/gi, 'Damas Gratis'],
  [/\b(?:rodrigo\s+bueno|el\s+potro\s+rodrigo)\b/gi, 'Rodrigo'],
  [/\b(?:la\s+mona\s+jimenez|mona\s+jimenez)\b/gi, 'La Mona Jiménez'],
  [/\b(?:leo\s+matioli|leo\s+mattioli|mattioli)\b/gi, 'Leo Mattioli'],
  [/\b(?:rafaga|grupo\s+rafaga)\b/gi, 'Ráfaga'],
  [/\b(?:ke\s+personajes|que\s+personajes)\b/gi, 'Ke Personajes'],
  [/\b(?:hector\s+lavoe|lavoe)\b/gi, 'Héctor Lavoe'],
  [/\b(?:ruben\s+blades|blades)\b/gi, 'Rubén Blades'],
  [/\b(?:celia\s+cruz)\b/gi, 'Celia Cruz'],
  [/\b(?:juan\s+luis\s+guerra)\b/gi, 'Juan Luis Guerra'],
  [/\b(?:caetano\s+veloso|caetano)\b/gi, 'Caetano Veloso'],
  [/\b(?:tom\s+jobim|antonio\s+carlos\s+jobim|jobim)\b/gi, 'Tom Jobim'],
  [/\b(?:elis\s+regina)\b/gi, 'Elis Regina'],
  [/\b(?:chico\s+buarque)\b/gi, 'Chico Buarque'],
  // Rock internacional, jazz, soul y blues (deformados por STT en español)
  [/\b(?:los\s+bitles|the\s+bitles|bitels|beatles)\b/gi, 'The Beatles'],
  [/\b(?:rolin\s+estons|roling\s+stones|rolling\s+ston|rolling\s+stone)\b(?!\s*(?:revista|magazine))/gi, 'Rolling Stones'],
  [/\b(?:pin\s+floid|pink\s+floid|pinkfloyd)\b/gi, 'Pink Floyd'],
  [/\b(?:cuin|kwin|fredi\s+mercuri|freddie\s+mercury)\b/gi, 'Queen'],
  [/\b(?:led\s+sepelin|led\s+zepelin|zepelin)\b/gi, 'Led Zeppelin'],
  [/\b(?:cridens|credens|creedence)\b/gi, 'Creedence Clearwater Revival'],
  [/\b(?:eisi\s+disi|ac\s+dc|acdc)\b/gi, 'AC/DC'],
  [/\b(?:gans\s+an\s+roses|gans\s+and\s+roses|guns\s+and\s+roses)\b/gi, "Guns N' Roses"],
  [/\b(?:nirvana|kurt\s+cobain)\b/gi, 'Nirvana'],
  [/\b(?:metalica|metallica)\b/gi, 'Metallica'],
  [/\b(?:u2|u\s+dos|bono\s+u2)\b/gi, 'U2'],
  [/\b(?:coldplei|colplay|coldplay)\b/gi, 'Coldplay'],
  [/\b(?:deivid\s+bowi|david\s+bowi|bowie)\b/gi, 'David Bowie'],
  [/\b(?:bob\s+marli|bob\s+marley)\b/gi, 'Bob Marley'],
  [/\b(?:bob\s+dilan|bob\s+dylan)\b/gi, 'Bob Dylan'],
  [/\b(?:eric\s+clapton|clapton)\b/gi, 'Eric Clapton'],
  [/\b(?:bibi\s+king|bb\s+king|b\s+b\s+king)\b/gi, 'B.B. King'],
  [/\b(?:mail\s+deivis|miles\s+deivis|miles\s+davis)\b/gi, 'Miles Davis'],
  [/\b(?:yon\s+coltrein|john\s+coltrane|coltrane)\b/gi, 'John Coltrane'],
  [/\b(?:chet\s+beiker|chet\s+baker)\b/gi, 'Chet Baker'],
  [/\b(?:frank\s+sinatra|sinatra)\b/gi, 'Frank Sinatra'],
  [/\b(?:nina\s+simon|nina\s+simone)\b/gi, 'Nina Simone'],
  [/\b(?:areta\s+franklin|aretha\s+franklin)\b/gi, 'Aretha Franklin'],
  [/\b(?:stevie\s+wonder|estivi\s+wonder)\b/gi, 'Stevie Wonder'],
  [/\b(?:marvin\s+gei|marvin\s+gaye)\b/gi, 'Marvin Gaye'],
  [/\b(?:amy\s+wainhaus|amy\s+winehouse)\b/gi, 'Amy Winehouse'],
  [/\b(?:adele|adel)\b/gi, 'Adele'],
  // Comandos YOUAPP frecuentes deformados por STT
  [/\b(?:atlas|atras|atla)\s+(?:voz|vos)\b/gi, 'ATLAS voz'],
  [/\b(?:mi\s+se[ñn]al|mi\s+senal)\b/gi, 'mi señal'],
  [/\b(?:boveda\s+diamante|diamantes)\b/gi, 'diamante'],
  [/\b(?:rocola|rock\s+ola|rock\s+plo)\b/gi, 'rokola']
];

const KNOWN_VOICE_DOMAIN_TERMS = [
  'atlas', 'onda', 'ondas', 'senal', 'rokola', 'diamante', 'joyas', 'tango', 'rock',
  'cumbia', 'jazz', 'blues', 'soul', 'salsa', 'folklore', 'bolero', 'bossa', 'clasica',
  'spinetta', 'cerati', 'charly', 'gieco', 'piazzolla', 'goyeneche', 'pugliese', 'troilo',
  'gardel', 'soda', 'beatles', 'queen', 'floyd', 'creedence', 'palmeras', 'sabina', 'serrat',
  'noticias', 'clima', 'transito', 'trafico', 'ruta', 'dedicar', 'guardar', 'resonancia'
];

/**
 * Evalúa hasta 5 hipótesis del Web Speech API y elige la más fiel al dominio YOUAPP
 * (artistas, contactos guardados, géneros y confianza fonética), aplicando el corrector argentino.
 */
export function pickBestSpeechHypothesis(
  alternatives: Array<{ transcript: string; confidence?: number }>,
  extraKnownTerms: string[] = []
): string {
  const valid = alternatives
    .map((a) => ({
      raw: String(a?.transcript || '').trim(),
      confidence: typeof a?.confidence === 'number' ? a.confidence : 0.7
    }))
    .filter((a) => a.raw.length > 0);
  if (valid.length === 0) return '';
  if (valid.length === 1) return normalizeArgentineVoiceTranscript(valid[0].raw);

  const extraNorm = extraKnownTerms
    .map((t) => normalizeEs(t))
    .filter((t) => t.length >= 3);

  let bestText = valid[0].raw;
  let bestScore = -1;

  for (let idx = 0; idx < valid.length; idx += 1) {
    const cand = valid[idx];
    const fixed = normalizeArgentineVoiceTranscript(cand.raw);
    const norm = normalizeEs(fixed);

    // Base: pequeña ventaja a la hipótesis #1 de Google + confianza reportada
    let score = (valid.length - idx) * 0.45 + cand.confidence * 2.0;

    // Bonus si la normalización fonética corrigió un artista/comando conocido
    if (fixed.toLowerCase() !== cand.raw.toLowerCase()) score += 2.2;

    // Bonus por coincidencia con vocabulario de YOUAPP / música
    for (const term of KNOWN_VOICE_DOMAIN_TERMS) {
      if (norm.includes(term)) score += 1.4;
    }

    // Bonus fuerte por coincidencia con contactos o artista activo en pantalla
    for (const extra of extraNorm) {
      if (norm.includes(extra)) score += 2.6;
    }

    if (score > bestScore) {
      bestScore = score;
      bestText = fixed;
    }
  }

  return bestText;
}

const TASTE_PROFILE_KEY = 'youapp_atlas_taste_profile_v1';
const PERSONAL_RULES_KEY = 'youapp_atlas_personal_rules_v1';
const RADIO_HOST_MODE_KEY = 'youapp_atlas_radio_host_mode_v1';
export const PENDING_SLEEP_TIMER_KEY = 'youapp_pending_sleep_timer_until_v1';

export function isAtlasRadioHostMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(RADIO_HOST_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAtlasRadioHostMode(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(RADIO_HOST_MODE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export function loadAtlasPersonalRules(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(PERSONAL_RULES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String).filter(Boolean).slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function addAtlasPersonalRule(rule: string): string[] {
  const clean = String(rule || '').trim().slice(0, 120);
  if (clean.length < 3 || typeof window === 'undefined') return loadAtlasPersonalRules();
  const prev = loadAtlasPersonalRules();
  const next = Array.from(new Set([clean, ...prev])).slice(0, 20);
  try {
    localStorage.setItem(PERSONAL_RULES_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  void supabase.auth
    .getUser()
    .then(({ data }) => {
      if (data?.user) {
        return supabase.auth.updateUser({ data: { youapp_atlas_rules: next } });
      }
      return null;
    })
    .catch(() => {});
  return next;
}

export interface AtlasTasteEntry {
  topic: string;
  style: string;
  count: number;
  hours: number[];
  lastUsed: number;
}

export function loadAtlasTasteProfile(): AtlasTasteEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(TASTE_PROFILE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as AtlasTasteEntry[]) : [];
  } catch {
    return [];
  }
}

export function recordAtlasTaste(topic: string, style: string): void {
  if (typeof window === 'undefined') return;
  const clean = String(topic || '').trim().slice(0, 60);
  if (clean.length < 3) return;
  const key = normalizeEs(clean);
  const hour = new Date().getHours();
  const list = loadAtlasTasteProfile();
  const idx = list.findIndex((e) => normalizeEs(e.topic) === key);
  if (idx >= 0) {
    list[idx].count += 1;
    list[idx].lastUsed = Date.now();
    if (!list[idx].hours.includes(hour)) list[idx].hours = [...list[idx].hours, hour].slice(-8);
  } else {
    list.unshift({ topic: clean, style, count: 1, hours: [hour], lastUsed: Date.now() });
  }
  try {
    localStorage.setItem(TASTE_PROFILE_KEY, JSON.stringify(list.slice(0, 40)));
  } catch {
    // ignore
  }
}

/** Devuelve los temas más afines al usuario en esta franja horaria (0 ms, 100 % local). */
export function getTopTasteTopicsForCurrentHour(limit = 2): AtlasTasteEntry[] {
  const hour = new Date().getHours();
  return [...loadAtlasTasteProfile()]
    .sort((a, b) => {
      const aHourMatch = a.hours.some((h) => Math.abs(h - hour) <= 2) ? 3 : 0;
      const bHourMatch = b.hours.some((h) => Math.abs(h - hour) <= 2) ? 3 : 0;
      return b.count + bHourMatch - (a.count + aHourMatch);
    })
    .slice(0, limit);
}

/**
 * Divide una orden compuesta con " y " cuando combina una acción secundaria
 * (temporizador o agenda) con un pedido de contenido ("poneme tango y apagate en 30 minutos").
 */
export function splitCompoundVoiceOrder(rawText: string): string[] {
  const clean = String(rawText || '').trim();
  if (!/\s+y\s+/i.test(clean)) return [clean];
  // No dividir horas como "16 y 30", "7 y media" ni duplas artísticas cortas
  const parts = clean.split(/\s+y\s+(?=(?:apag|fren|dorm|temp|agend|record|alarm|pon|poneme|arma|armame|busc|mand|compart|pas|dale|segui|cambi))/i);
  if (parts.length <= 1) return [clean];
  return parts.map((p) => p.trim()).filter((p) => p.length >= 3);
}

export function setPendingSleepTimerMinutes(minutes: number): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(PENDING_SLEEP_TIMER_KEY, String(Date.now() + minutes * 60_000));
  } catch {
    // ignore
  }
}

export function consumePendingSleepTimerMs(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(PENDING_SLEEP_TIMER_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(PENDING_SLEEP_TIMER_KEY);
    const until = Number(raw);
    if (Number.isFinite(until) && until > Date.now() + 5000) return until - Date.now();
    return null;
  } catch {
    return null;
  }
}

/**
 * Corrige errores fonéticos típicos de SpeechRecognition (es-AR) con apodos,
 * streamers y artistas argentinos antes de buscar.
 */
export function normalizeArgentineVoiceTranscript(raw: string): string {
  let out = String(raw || '').trim();
  for (const [re, rep] of VOICE_PHONETIC_FIXES) {
    out = out.replace(re, rep);
  }
  return out;
}

function normalizeEs(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[?.!,¿¡]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseNaturalMinutes(norm: string): number | null {
  const numMatch = norm.match(/\b(\d{1,3})\s*(?:minutos?|min|m\b)?/);
  if (numMatch?.[1]) {
    const n = parseInt(numMatch[1], 10);
    if (n >= 1 && n <= 180) return n;
  }
  if (/\b(media hora|30 minutos)\b/.test(norm)) return 30;
  if (/\b(una hora y media)\b/.test(norm)) return 90;
  if (/\b(una hora|1 hora)\b/.test(norm)) return 60;
  if (/\b(dos horas|2 horas)\b/.test(norm)) return 120;
  if (/\b(cuarto de hora|15 minutos)\b/.test(norm)) return 15;
  if (/\b(diez minutos)\b/.test(norm)) return 10;
  if (/\b(veinte minutos)\b/.test(norm)) return 20;
  if (/\b(cinco minutos)\b/.test(norm)) return 5;
  if (/\b(un rato|un ratito)\b/.test(norm)) return 20;
  return null;
}

export function resolveAtlasLocalIntent(
  rawText: string,
  context: 'home' | 'player',
  savedContactNames: string[] = []
): AtlasSemanticIntent | null {
  const norm = normalizeEs(rawText);
  if (!norm) return null;

  // 0A) Auto-corrección conversacional ("no, dije El Duka", "no, quise decir tango")
  const corrMatch = norm.match(/^(?:no\s+)?(?:dije|quise decir|era|quise pedir)\s+(.{2,80})$/);
  if (corrMatch?.[1]) {
    return { type: 'correction', correctedText: corrMatch[1].trim() };
  }

  // 0B) Memoria permanente ("acordate que no me gusta el reggaeton", "recorda que...")
  const remMatch = norm.match(/^(?:acordate|recorda|recuerda|anota)\s+que\s+(.{4,120})$/);
  if (remMatch?.[1]) {
    return { type: 'remember_rule', rule: remMatch[1].trim() };
  }

  // 0C) Rutinas inteligentes ("buenos dias atlas", "buenas noches atlas", "mi noticiero")
  if (/\b(buenos dias|buen dia)\b/.test(norm) && norm.split(' ').length <= 4) {
    return { type: 'routine', routine: 'morning' };
  }
  if (/\b(buenas noches|me voy a dormir|a dormir)\b/.test(norm) && !/\ben\s+\d|media hora|una hora/.test(norm)) {
    return { type: 'routine', routine: 'night' };
  }
  if (/\b(mi noticiero|noticiero propio|noticiero de hoy|noticiero argentino)\b/.test(norm)) {
    return { type: 'routine', routine: 'my_news' };
  }

  // 0D) Modo Radio FM Culta (locutor entre temas)
  if (/\b(activar modo radio|activa modo radio|modo radio|activar locutor|prende el locutor)\b/.test(norm)) {
    return { type: 'radio_mode', enabled: true };
  }
  if (/\b(apagar modo radio|desactivar modo radio|apaga el locutor|sin locutor|sacar locutor)\b/.test(norm)) {
    return { type: 'radio_mode', enabled: false };
  }

  // 0E) Comunidad Onda Viva por voz
  if (/\b(que esta mirando la gente|que miran todos|que onda hay hoy|ondas de hoy)\b/.test(norm)) {
    return { type: 'onda_viva' };
  }

  // 0F) Resumir el video actual en reproductor
  if (
    context === 'player' &&
    /\b(resumime|resumi|resumen de este video|de que trata|de que habla|contame de que trata)\b/.test(norm)
  ) {
    return { type: 'control', command: 'summarize_video' };
  }

  // 1) Cancelar temporizador
  if (/\b(cancelar|sacar|quitar|desactivar)\s+(?:el\s+)?temporizador\b/.test(norm)) {
    return { type: 'cancel_sleep_timer' };
  }

  // 2) Temporizador natural de sueño ("me voy a dormir en media hora", "apagalo en una hora")
  if (
    /\b(apagate|apagar|apagalo|frenate|frenalo|dormir|me voy a dormir|temporizador|cortalo|corta en)\b/.test(
      norm
    )
  ) {
    const mins = parseNaturalMinutes(norm);
    if (mins) return { type: 'sleep_timer', minutes: mins };
  }

  // 3) Hora exacta
  if (/\b(que hora es|decime la hora|dime la hora|la hora por favor|^la hora$)\b/.test(norm)) {
    return { type: 'clock' };
  }

  // 4) Compartir natural en reproductor ("que Edu escuche esto", "pasaselo a Edu", "mostrale a Edu")
  if (context === 'player') {
    const hasShareCue =
      /\b(compart\w*|mand[ae]\w*|envi[ae]\w*|pasaselo|pasale|mostrale|whatsapp|que\s+\w+\s+(?:escuche|vea|mire)\s+esto)\b/.test(
        norm
      );
    if (hasShareCue) {
      for (const name of savedContactNames) {
        const nk = normalizeEs(name);
        if (nk.length >= 2 && new RegExp(`\\b${nk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(norm)) {
          return { type: 'share', recipient: name };
        }
      }
      const queVea = norm.match(/\bque\s+([a-z]{2,20})\s+(?:escuche|vea|mire)\b/);
      if (queVea?.[1]) {
        return { type: 'share', recipient: queVea[1].charAt(0).toUpperCase() + queVea[1].slice(1) };
      }
      const pasale = norm.match(/\b(?:pasaselo|pasale|mostrale)\s+(?:esto\s+)?(?:a\s+)?([a-z]{2,20})\b/);
      if (pasale?.[1]) {
        return { type: 'share', recipient: pasale[1].charAt(0).toUpperCase() + pasale[1].slice(1) };
      }
    }

    // 5) Control natural en reproductor ("no me gusta este", "sacalo", "aburrido")
    if (/\b(no me gusta|sacalo|saca este|aburrido|me aburre|cambia este)\b/.test(norm)) {
      return { type: 'control', command: 'next' };
    }
    if (/\b(volve a ponerlo|volver a ponerlo|repeti\w*|de nuevo|otra vez|desde el principio)\b/.test(norm)) {
      return { type: 'control', command: 'repeat' };
    }
    if (/\b(este momento|este minuto|este segundo|marca este|marcar este)\b/.test(norm)) {
      return { type: 'control', command: 'save_moment' };
    }
  }

  // 6) Recomendación musical abierta ("recomendame algo para escuchar", "no sé qué escuchar", "poneme algo bueno") -> Diamante (0 ms)
  const hasOpenRecommendCue =
    /\b(recomendame|recomienda\w*|recomend\w*\s+algo|sugerime|sugeri\w*|que\s+me\s+recomendas|que\s+puedo\s+escuchar|no\s+se\s+que\s+escuchar|no\s+se\s+que\s+poner|poneme\s+algo\s+(?:bueno|lindo|copado|piola|nuevo|para\s+escuchar)|dame\s+algo\s+(?:bueno|lindo|copado|para\s+escuchar)|tirame\s+algo\s+(?:bueno|lindo|copado|para\s+escuchar)|algo\s+(?:bueno|lindo|nuevo)\s+para\s+escuchar)\b/.test(
      norm
    );
  const hasExplicitTopicQualifier =
    /\b(de\s+(?!hoy|ahora|esta\s+hora)|sobre|estilo|genero|rock|tango|jazz|blues|soul|cumbia|salsa|folklore|folclore|bolero|bossa|clasica|pop|funk|reggae|metal|rap|hip\s+hop|pelicula|peliculas|cine|documental|documentales|noticia|noticias|ver|mirar)\b/.test(
      norm
    );
  if (hasOpenRecommendCue && !hasExplicitTopicQualifier) {
    return { type: 'vault', theme: 'diamante', label: 'tu selección recomendada' };
  }

  // 7) Escenarios cotidianos argentinos -> Bóveda exacta (0 ms)
  if (/\b(musica oro|poneme oro|seleccion oro|lo mejor de lo mejor|obras maestras|joyas de oro)\b/.test(norm) || norm === 'oro') {
    return { type: 'vault', theme: 'oro', label: '🏆 Música Oro' };
  }
  if (/\b(modo correr|salgo a correr|para correr|entrenar|gimnasio|trotar|cardio|caminar rapido)\b/.test(norm)) {
    return { type: 'vault', theme: 'correr', label: 'Modo Correr' };
  }
  if (
    /\b(dia pesado|estoy cansado|estoy cansada|lluvia|llueve|tomar un cafe|para leer|para estudiar|para descansar|para dormir|bajar un cambio|algo suave|algo tranquilo|mas tranquilo|para relajar|relajarme)\b/.test(
      norm
    )
  ) {
    return { type: 'vault', theme: 'tranquilo', label: 'Clima Tranquilo' };
  }
  if (
    /\b(asado|cocinar con amigos|con amigos|fiesta|levantar el animo|levanta el ritmo|mas arriba|para bailar|algo arriba|buena energia)\b/.test(
      norm
    )
  ) {
    return { type: 'vault', theme: 'arriba', label: 'Ritmo Arriba' };
  }
  if (/\b(cena romantica|copa de vino|algo romantico|bolero|boleros)\b/.test(norm)) {
    return { type: 'vault', theme: 'bolero', label: 'Boleros de Culto' };
  }
  if (/\b(tomar mate|unos mates|pena|folklore|folclore)\b/.test(norm)) {
    return { type: 'vault', theme: 'folklore', label: 'Folklore de Culto' };
  }
  if (/\b(bandoneon|milonga|tango|tangos)\b/.test(norm) && !/\b(documental|pelicula|historia)\b/.test(norm)) {
    return { type: 'vault', theme: 'tango', label: 'Tango Argentino' };
  }

  return null;
}
