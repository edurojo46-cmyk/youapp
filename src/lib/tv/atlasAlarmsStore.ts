/**
 * YOUAPP TV — Agenda & Música-Alarma por Voz de ATLAS (US$ 0)
 *
 * Permite decir:
 * - "Agendame a las 18 horas psicólogo" -> agenda a las 18:00 y avisa con música 1 hora antes (17:00).
 * - "Recordame a las 20:30 asado con amigos" -> agenda 20:30, avisa con música 19:30.
 * - "Alarma a las 7:30 despertar con tango" -> alarma exacta 7:30 con tango.
 */

export interface AtlasMusicalAlarm {
  id: string;
  title: string;
  eventHour: number;
  eventMinute: number;
  eventTimeMs: number;
  triggerTimeMs: number;
  leadMinutes: number;
  musicTheme?: string;
  fired: boolean;
  createdAt: string;
}

const STORAGE_KEY = 'youapp_atlas_musical_alarms_v1';
export const ATLAS_ALARMS_CHANGED_EVENT = 'youapp:atlas-alarms-changed';

export function loadAtlasAlarms(): AtlasMusicalAlarm[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as AtlasMusicalAlarm[]) : [];
  } catch {
    return [];
  }
}

export function saveAtlasAlarms(list: AtlasMusicalAlarm[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 40)));
    window.dispatchEvent(new Event(ATLAS_ALARMS_CHANGED_EVENT));
  } catch {
    // ignore
  }
}

export function formatAlarmClock(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function createAtlasMusicalAlarm(params: {
  title: string;
  hour: number;
  minute: number;
  leadMinutes?: number;
  musicTheme?: string;
}): AtlasMusicalAlarm {
  const { hour, minute, musicTheme } = params;
  const leadMinutes = typeof params.leadMinutes === 'number' ? params.leadMinutes : 60;
  const now = new Date();
  const target = new Date(now);
  target.setHours(hour, minute, 0, 0);
  // Si la hora ya pasó hoy, agendar para mañana
  if (target.getTime() <= now.getTime() + 30_000) {
    target.setDate(target.getDate() + 1);
  }
  let triggerMs = target.getTime() - leadMinutes * 60_000;
  let effectiveLead = leadMinutes;
  // Si falta menos de 1 hora para la cita (ej: agendada para dentro de 2-30 min), disparar a la hora exacta elegida
  if (triggerMs <= now.getTime()) {
    triggerMs = target.getTime();
    effectiveLead = 0;
  }

  const alarm: AtlasMusicalAlarm = {
    id: `alarm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: params.title.trim() || 'Recordatorio',
    eventHour: hour,
    eventMinute: minute,
    eventTimeMs: target.getTime(),
    triggerTimeMs: triggerMs,
    leadMinutes: effectiveLead,
    musicTheme: musicTheme?.trim() || undefined,
    fired: false,
    createdAt: now.toISOString()
  };

  const next = [alarm, ...loadAtlasAlarms().filter((a) => !a.fired || a.eventTimeMs > now.getTime() - 3600_000)];
  saveAtlasAlarms(next);
  return alarm;
}

export function markAlarmFired(id: string): void {
  const next = loadAtlasAlarms().map((a) => (a.id === id ? { ...a, fired: true } : a));
  saveAtlasAlarms(next);
}

export function snoozeAlarm(id: string, minutes = 15): void {
  const next = loadAtlasAlarms().map((a) =>
    a.id === id ? { ...a, fired: false, triggerTimeMs: Date.now() + minutes * 60_000 } : a
  );
  saveAtlasAlarms(next);
}

export function deleteAtlasAlarm(id: string): AtlasMusicalAlarm[] {
  const next = loadAtlasAlarms().filter((a) => a.id !== id);
  saveAtlasAlarms(next);
  return next;
}

export interface ParsedVoiceAlarm {
  title: string;
  hour: number;
  minute: number;
  leadMinutes: number;
  musicTheme?: string;
}

const SPANISH_HOUR_WORDS: Array<[RegExp, string]> = [
  [/\bcuarenta y cinco\b/g, '45'],
  [/\bcincuenta\b/g, '50'],
  [/\bcuarenta\b/g, '40'],
  [/\btreinta\b/g, '30'],
  [/\bveinticinco\b/g, '25'],
  [/\bveintitres\b/g, '23'],
  [/\bveintidos\b/g, '22'],
  [/\bveintiuna?\b/g, '21'],
  [/\bveinte\b/g, '20'],
  [/\bdiecinueve\b/g, '19'],
  [/\bdieciocho\b/g, '18'],
  [/\bdiecisiete\b/g, '17'],
  [/\bdieciseis\b/g, '16'],
  [/\bquince\b/g, '15'],
  [/\bcatorce\b/g, '14'],
  [/\btrece\b/g, '13'],
  [/\bdoce\b|\bmediodia\b/g, '12'],
  [/\bonce\b/g, '11'],
  [/\bdiez\b/g, '10'],
  [/\bnueve\b/g, '9'],
  [/\bocho\b/g, '8'],
  [/\bsiete\b/g, '7'],
  [/\bseis\b/g, '6'],
  [/\bcinco\b/g, '5'],
  [/\bcuatro\b/g, '4'],
  [/\btres\b/g, '3'],
  [/\bdos\b/g, '2'],
  [/\ba la una\b/g, 'a las 1'],
  [/\bmedianoche\b/g, '0']
];

export function parseVoiceAlarmOrder(rawText: string): ParsedVoiceAlarm | null {
  let norm = String(rawText || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[?.!,¿¡]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!/\b(agend\w*|recorda\w*|alarma|desperta\w*|avisame|anotame)\b/.test(norm)) {
    return null;
  }

  // Convertir horas dichas en letras ("a las seis", "a las dieciocho") a dígitos
  for (const [re, num] of SPANISH_HOUR_WORDS) {
    norm = norm.replace(re, num);
  }

  // Tema musical opcional ("con tango", "con jazz", etc.)
  const themeMatch = norm.match(
    /\bcon\s+(tango|jazz|soul|blues|flamenco|clasica|bolero|folklore|brasil|japon|tranquilo|arriba|correr)\b/
  );
  const musicTheme = themeMatch?.[1];

  // 1) Soporte relativo: "agendame en 2 minutos prueba" / "alarma en 1 minuto"
  const relMatch = norm.match(/\ben\s+(\d{1,3})\s*(?:minutos?|min)\b/);
  if (relMatch?.[1]) {
    const relMin = Math.min(180, Math.max(1, parseInt(relMatch[1], 10)));
    const target = new Date(Date.now() + relMin * 60_000);
    const titleClean = norm
      .replace(/\b(agend\w*|recorda\w*|alarma|desperta\w*|avisame|anotame)\b/g, ' ')
      .replace(/\ben\s+\d{1,3}\s*(?:minutos?|min)\b/g, ' ')
      .replace(/\bcon\s+(?:tango|jazz|soul|blues|flamenco|clasica|bolero|folklore|brasil|japon|tranquilo|arriba|correr)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      title: titleClean.length >= 2 ? titleClean.charAt(0).toUpperCase() + titleClean.slice(1) : 'Recordatorio',
      hour: target.getHours(),
      minute: target.getMinutes(),
      leadMinutes: 0,
      musicTheme
    };
  }

  // 2) Hora de reloj: "16 y 30", "16:30", "16.30", "16 30", "18 hs", "a las 7 y media", "a las 18"
  let hour = -1;
  let minute = 0;

  const hmMatch = norm.match(/\b(?:a\s+las?\s+|las?\s+)?(\d{1,2})\s*(?:[:.]|\by\b)\s*(\d{1,2})\b/);
  const hmSpaceMatch = norm.match(/\b(?:a\s+las?\s+|las?\s+)?(\d{1,2})\s+(\d{2})\b/);
  const hHalfMatch = norm.match(/\b(?:a\s+las?\s+|las?\s+)?(\d{1,2})\s+y\s+media\b/);
  const hQuarterMatch = norm.match(/\b(?:a\s+las?\s+|las?\s+)?(\d{1,2})\s+y\s+cuarto\b/);
  const hOnlyMatch = norm.match(
    /\b(?:a\s+las?\s+|las?\s+)?(\d{1,2})\s*(?:hs|hrs|horas?)\b|\b(?:a\s+las?|las)\s+(\d{1,2})\b/
  );

  if (hmMatch) {
    hour = parseInt(hmMatch[1], 10);
    minute = parseInt(hmMatch[2], 10);
  } else if (hmSpaceMatch) {
    hour = parseInt(hmSpaceMatch[1], 10);
    minute = parseInt(hmSpaceMatch[2], 10);
  } else if (hHalfMatch) {
    hour = parseInt(hHalfMatch[1], 10);
    minute = 30;
  } else if (hQuarterMatch) {
    hour = parseInt(hQuarterMatch[1], 10);
    minute = 15;
  } else if (hOnlyMatch) {
    hour = parseInt(hOnlyMatch[1] || hOnlyMatch[2], 10);
    minute = 0;
  }

  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;

  // Ajuste AM/PM si dice "de la tarde" / "de la noche"
  if (/\b(de la tarde|de la noche|pm)\b/.test(norm) && hour >= 1 && hour <= 11) {
    hour += 12;
  }

  // Si pidió "alarma" o "despertame", suena a la hora exacta; si pidió "agendame" / "recordame", 1 hora antes
  const isExactAlarm = /\b(alarma|desperta\w*)\b/.test(norm);
  const leadMinutes = isExactAlarm ? 0 : 60;

  // Limpiar título del evento
  const titleClean = norm
    .replace(/\b(agend\w*|recorda\w*|alarma|desperta\w*|avisame|anotame)\b/g, ' ')
    .replace(/\b(?:a\s+las?\s+|las?\s+)?\d{1,2}\s*(?:[:.]|\by\b)\s*\d{1,2}\b/g, ' ')
    .replace(/\b(?:a\s+las?\s+|las?\s+)?\d{1,2}\s+\d{2}\b/g, ' ')
    .replace(/\b(?:a\s+las?\s+|las?\s+)?\d{1,2}\s+y\s+(?:media|cuarto)\b/g, ' ')
    .replace(/\b(?:a\s+las?\s+|las?\s+)?\d{1,2}\s*(?:hs|hrs|horas?)\b/g, ' ')
    .replace(/\b(?:a\s+las?|las)\s+\d{1,2}\b/g, ' ')
    .replace(/\b(de la tarde|de la noche|de la manana|por favor|para el|para la|hoy|manana|que tengo|tengo)\b/g, ' ')
    .replace(/\bcon\s+(?:tango|jazz|soul|blues|flamenco|clasica|bolero|folklore|brasil|japon|tranquilo|arriba|correr)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const title =
    titleClean.length >= 2
      ? titleClean.charAt(0).toUpperCase() + titleClean.slice(1)
      : isExactAlarm
        ? 'Alarma Musical'
        : 'Compromiso agendado';

  return { title, hour, minute, leadMinutes, musicTheme };
}

export function downloadAlarmIcs(alarm: AtlasMusicalAlarm): void {
  if (typeof document === 'undefined') return;
  const toIcsDate = (ms: number) =>
    new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const start = toIcsDate(alarm.eventTimeMs);
  const end = toIcsDate(alarm.eventTimeMs + 60 * 60_000);
  const triggerMin = Math.max(5, alarm.leadMinutes || 15);
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//YOUAPP TV//ATLAS Agenda Musical//ES',
    'BEGIN:VEVENT',
    `UID:${alarm.id}@youapptv.com`,
    `DTSTAMP:${toIcsDate(Date.now())}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${alarm.title}`,
    `DESCRIPTION:Agendado por voz en YOUAPP TV (ATLAS).`,
    'BEGIN:VALARM',
    `TRIGGER:-PT${triggerMin}M`,
    'ACTION:DISPLAY',
    `DESCRIPTION:Recordatorio YOUAPP: ${alarm.title}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `youapp-${alarm.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
