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
  [/\b(?:el\s+duca|el\s+educa|el\s+duka|duka)\b/gi, 'El Duka'],
  [/^educa$/i, 'El Duka'],
  [/\bsantiago\s+cuneo\b/gi, 'Santiago Cúneo'],
  [/\b(?:rebord|rebor|tomas\s+rebor)\b/gi, 'Tomás Rebord'],
  [/\b(?:azaro|azzaro|flavio\s+azaro)\b/gi, 'Flavio Azzaro'],
  [/\b(?:fantino|alejandro\s+fantino)\b/gi, 'Alejandro Fantino'],
  [/\b(?:davo\s+xeneize|davo\s+senese|davoo)\b/gi, 'Davoo Xeneize'],
  [/\b(?:luquitas\s+rodriguez|paren\s+la\s+mano)\b/gi, 'Paren la Mano'],
  [/\b(?:bisarrap|bizarap|bzrp)\b/gi, 'Bizarrap'],
  [/\b(?:piatzola|piassola|piazzola)\b/gi, 'Astor Piazzolla'],
  [/\bgolleneche\b/gi, 'Roberto Goyeneche'],
  [/\bpugliese\b/gi, 'Osvaldo Pugliese'],
  [/\btroilo\b/gi, 'Aníbal Troilo'],
  [/\bespineta\b/gi, 'Luis Alberto Spinetta'],
  [/\bserati\b/gi, 'Gustavo Cerati'],
  [/\bcharli\s+garcia\b/gi, 'Charly García'],
  [/\bindio\s+solari\b/gi, 'Indio Solari'],
  [/\bleon\s+gieco\b/gi, 'León Gieco'],
  [/\bmercedes\s+sosa\b/gi, 'Mercedes Sosa']
];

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

  // 6) Escenarios cotidianos argentinos -> Bóveda exacta (0 ms)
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
