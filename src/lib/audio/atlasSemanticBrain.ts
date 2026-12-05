/**
 * ATLAS SEMANTIC BRAIN V2 — Capa 1: Motor Semántico Propio (0 ms, 100 % local, US$ 0)
 *
 * Resuelve el ~85 % de las intenciones cotidianas en español argentino sin depender de IA externa:
 * - Expresiones de tiempo ("media hora" = 30 min, "una hora" = 60 min, "un cuarto de hora" = 15 min)
 * - Escenarios y estados de ánimo ("lluvia/café/cansado" -> tranquilo, "asado/fiesta" -> arriba, "correr/entrenar" -> correr)
 * - Intención de compartir natural ("que Edu escuche esto", "pasaselo a Edu", "mostrale a Edu")
 * - Control natural del reproductor ("no me gusta este" -> next, "volvé a ponerlo" -> repeat)
 */

export type AtlasSemanticIntent =
  | { type: 'sleep_timer'; minutes: number }
  | { type: 'cancel_sleep_timer' }
  | { type: 'share'; recipient?: string }
  | { type: 'vault'; theme?: string; label?: string }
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
        | 'resume';
    }
  | { type: 'clock' };

const VOICE_PHONETIC_FIXES: Array<[RegExp, string]> = [
  [/\b(?:el\s+duca|el\s+educa|el\s+duka|duka)\b/gi, 'El Duka'],
  [/^educa$/i, 'El Duka'],
  [/\bsantiago\s+cuneo\b/gi, 'Santiago Cúneo'],
  [/\b(?:piatzola|piassola|piazzola)\b/gi, 'Astor Piazzolla'],
  [/\bgolleneche\b/gi, 'Roberto Goyeneche'],
  [/\bespineta\b/gi, 'Luis Alberto Spinetta'],
  [/\bserati\b/gi, 'Gustavo Cerati'],
  [/\bcharli\s+garcia\b/gi, 'Charly García']
];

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
