/**
 * YOUAPP TV — Configuración personal de Piper (Mi Perfil -> Editar Piper)
 * Guarda agenda, alarmas habladas, ciudad del clima, cantidad de noticias, tema especial y recordatorio fijo.
 */
import { ARGENTINA_CITIES, type ArgentinaCityKey } from '../tv/signalStationExtrasStore';

export interface PiperAgendaEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  title: string;
}

export interface PiperAlarmEntry {
  id: string;
  time: string; // HH:MM
  label: string;
  enabled: boolean;
}

export type PiperStudioVoice =
  | 'DanielaAR'
  | 'ElenaNeural'
  | 'TomasNeural'
  | 'Elite'
  | 'Leon'
  | 'Valerio'
  | 'Javier'
  | 'Selena'
  | 'Valentina'
  | 'Antonia'
  | 'Celeste'
  | 'Estrella'
  | 'Sirio'
  | 'Nestor'
  | 'Dispositivo'
  | 'DispositivoMasculino'
  | 'Argentina'
  | 'Espana'
  | 'Mexico';

export interface PiperProfileConfig {
  userName: string;
  voice: PiperStudioVoice;
  hostEnabled: boolean;
  city: ArgentinaCityKey;
  includeWeather: boolean;
  includeDollar: boolean;
  newsCount: 0 | 3 | 5 | 8;
  specialTopic: string;
  customNote: string;
  agenda: PiperAgendaEntry[];
  alarms: PiperAlarmEntry[];
}

const STORAGE_KEY = 'youapp_piper_profile_v1';

export const DEFAULT_PIPER_CONFIG: PiperProfileConfig = {
  userName: '',
  voice: 'DanielaAR',
  hostEnabled: true,
  city: 'caba',
  includeWeather: true,
  includeDollar: false,
  newsCount: 3,
  specialTopic: '',
  customNote: '',
  agenda: [],
  alarms: []
};

export function loadPiperProfileConfig(): PiperProfileConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_PIPER_CONFIG };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PIPER_CONFIG };
    const parsed = JSON.parse(raw);
    const city: ArgentinaCityKey =
      parsed?.city && ARGENTINA_CITIES[parsed.city as ArgentinaCityKey]
        ? (parsed.city as ArgentinaCityKey)
        : 'caba';
    const rawCount = Number(parsed?.newsCount);
    const newsCount: 0 | 3 | 5 | 8 =
      rawCount === 0 || rawCount === 3 || rawCount === 5 || rawCount === 8 ? rawCount : 3;
    const rawVoice = String(parsed?.voice || 'DanielaAR');
    const validVoices: PiperStudioVoice[] = [
      'DanielaAR',
      'Elite',
      'Leon',
      'Valerio',
      'Javier',
      'Selena',
      'Valentina',
      'Antonia',
      'Celeste',
      'Estrella',
      'Sirio',
      'Nestor',
      'Dispositivo',
      'DispositivoMasculino',
      'Argentina',
      'Espana',
      'Mexico',
      'ElenaNeural',
      'TomasNeural'
    ];
    const voice: PiperStudioVoice = validVoices.includes(rawVoice as PiperStudioVoice)
      ? (rawVoice as PiperStudioVoice)
      : 'DanielaAR';
    return {
      userName: String(parsed?.userName || '').trim().slice(0, 40),
      voice,
      hostEnabled: parsed?.hostEnabled !== false,
      city,
      includeWeather: parsed?.includeWeather !== false,
      includeDollar: Boolean(parsed?.includeDollar),
      newsCount,
      specialTopic: String(parsed?.specialTopic || '').trim().slice(0, 60),
      customNote: String(parsed?.customNote || '').trim().slice(0, 180),
      agenda: Array.isArray(parsed?.agenda) ? parsed.agenda.slice(0, 30) : [],
      alarms: Array.isArray(parsed?.alarms) ? parsed.alarms.slice(0, 20) : []
    };
  } catch {
    return { ...DEFAULT_PIPER_CONFIG };
  }
}

export function savePiperProfileConfig(cfg: PiperProfileConfig): PiperProfileConfig {
  const validVoices: PiperStudioVoice[] = [
    'DanielaAR',
    'Elite',
    'Leon',
    'Valerio',
    'Javier',
    'Selena',
    'Valentina',
    'Antonia',
    'Celeste',
    'Estrella',
    'Sirio',
    'Nestor',
    'Dispositivo',
    'DispositivoMasculino',
    'Argentina',
    'Espana',
    'Mexico',
    'ElenaNeural',
    'TomasNeural'
  ];
  const clean: PiperProfileConfig = {
    userName: String(cfg.userName || '').trim().slice(0, 40),
    voice: validVoices.includes(cfg.voice) ? cfg.voice : 'DanielaAR',
    hostEnabled: cfg.hostEnabled !== false,
    city: ARGENTINA_CITIES[cfg.city] ? cfg.city : 'caba',
    includeWeather: Boolean(cfg.includeWeather),
    includeDollar: Boolean(cfg.includeDollar),
    newsCount: cfg.newsCount === 0 || cfg.newsCount === 5 || cfg.newsCount === 8 ? cfg.newsCount : 3,
    specialTopic: String(cfg.specialTopic || '').trim().slice(0, 60),
    customNote: String(cfg.customNote || '').trim().slice(0, 180),
    agenda: Array.isArray(cfg.agenda)
      ? [...cfg.agenda]
          .filter((a) => a && a.title?.trim())
          .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
          .slice(0, 30)
      : [],
    alarms: Array.isArray(cfg.alarms)
      ? [...cfg.alarms]
          .filter((a) => a && /^\d{2}:\d{2}$/.test(a.time || ''))
          .sort((a, b) => a.time.localeCompare(b.time))
          .slice(0, 20)
      : []
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore quota errors
  }
  return clean;
}
