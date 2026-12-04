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

export type PiperAgeRange = '' | '13-17' | '18-29' | '30-44' | '45-59' | '60+';
export type PiperGender = '' | 'masculino' | 'femenino' | 'otro';

export interface PiperProfileConfig {
  userName: string;
  ageRange: PiperAgeRange;
  gender: PiperGender;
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
  ageRange: '',
  gender: '',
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
    const rawAge = String(parsed?.ageRange || '');
    const validAges: PiperAgeRange[] = ['', '13-17', '18-29', '30-44', '45-59', '60+'];
    const ageRange: PiperAgeRange = validAges.includes(rawAge as PiperAgeRange)
      ? (rawAge as PiperAgeRange)
      : '';
    const rawGender = String(parsed?.gender || '');
    const validGenders: PiperGender[] = ['', 'masculino', 'femenino', 'otro'];
    const gender: PiperGender = validGenders.includes(rawGender as PiperGender)
      ? (rawGender as PiperGender)
      : '';
    return {
      userName: String(parsed?.userName || '').trim().slice(0, 40),
      ageRange,
      gender,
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
  const validAges: PiperAgeRange[] = ['', '13-17', '18-29', '30-44', '45-59', '60+'];
  const validGenders: PiperGender[] = ['', 'masculino', 'femenino', 'otro'];
  const clean: PiperProfileConfig = {
    userName: String(cfg.userName || '').trim().slice(0, 40),
    ageRange: validAges.includes(cfg.ageRange) ? cfg.ageRange : '',
    gender: validGenders.includes(cfg.gender) ? cfg.gender : '',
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

const MALE_NAME_HINTS =
  /^(eduardo|carlos|juan|jose|luis|martin|diego|pablo|lucas|mateo|santiago|nicolas|federico|sebastian|alejandro|marcelo|gustavo|sergio|fernando|daniel|roberto|jorge|alberto|miguel|ricardo|javier|andres|gabriel|mariano|hernan|claudio|oscar|raul|hector|ruben|hugo|adrian|cristian|matias|facundo|agustin|tomas|franco|ignacio|lautaro|emiliano|leonardo|maximiliano|rodrigo|esteban|damian|julian|emanuel|axel|kevin|alan|bruno|joaquin|benjamin|bautista|valentino|thiago|pedro|ramiro|patricio|guillermo|horacio|ernesto|rodolfo|victor|mario|nelson|fabian|ariel|dario|ezequiel|gonzalo|leandro|nahuel|ivan)$/i;
const FEMALE_NAME_HINTS =
  /^(maria|ana|laura|sofia|valentina|martina|camila|lucia|paula|carolina|andrea|veronica|patricia|silvia|claudia|monica|graciela|susana|alicia|marta|elena|carmen|rosa|teresa|beatriz|norma|liliana|miriam|sandr[ao]|viviana|gabriela|mariana|florencia|agustina|julieta|micaela|rocio|milagros|candela|celeste|victoria|natalia|romina|vanesa|jessica|yamila|belen|brenda|daniela|carla|soledad|lorena|marcela|alejandra|cecilia|valeria|karina|analia|noelia|gisela|sabrina|nadia|jimena|ximena|abril|alma|emma|mia|olivia|catalina|delfina|malena|lourdes|jazmin|pil[ae]r|clara|isabel|ines|julia|antonella|bianca|chiara|renata|zoe)$/i;

/**
 * Detecta rango de edad y sexo desde:
 * 1) Configuración personal de Editar Piper (`cfg.ageRange` / `cfg.gender`),
 * 2) Metadatos de cuenta Supabase (`user_metadata`: age, age_range, birth_year, gender, sex),
 * 3) Heurística suave de primer nombre solo si el sexo no fue configurado.
 */
export function inferUserDemographics(
  cfg: PiperProfileConfig,
  userMeta?: Record<string, unknown> | null
): { ageRange: PiperAgeRange; gender: PiperGender } {
  let ageRange: PiperAgeRange = cfg.ageRange || '';
  let gender: PiperGender = cfg.gender || '';

  if (!ageRange && userMeta) {
    const metaRange = String(userMeta.age_range || userMeta.ageRange || '').trim();
    if (['13-17', '18-29', '30-44', '45-59', '60+'].includes(metaRange)) {
      ageRange = metaRange as PiperAgeRange;
    } else {
      const rawAge = Number(userMeta.age);
      const rawBirth = Number(userMeta.birth_year || userMeta.birthYear);
      const computedAge =
        Number.isFinite(rawAge) && rawAge >= 10 && rawAge <= 110
          ? rawAge
          : Number.isFinite(rawBirth) && rawBirth >= 1915 && rawBirth <= new Date().getFullYear() - 10
            ? new Date().getFullYear() - rawBirth
            : NaN;
      if (Number.isFinite(computedAge)) {
        if (computedAge < 18) ageRange = '13-17';
        else if (computedAge < 30) ageRange = '18-29';
        else if (computedAge < 45) ageRange = '30-44';
        else if (computedAge < 60) ageRange = '45-59';
        else ageRange = '60+';
      }
    }
  }

  if (!gender && userMeta) {
    const rawG = String(userMeta.gender || userMeta.sex || userMeta.sexo || '')
      .toLowerCase()
      .trim();
    if (/^(m|masc|male|hombre|varon|varón)/i.test(rawG)) gender = 'masculino';
    else if (/^(f|fem|female|mujer)/i.test(rawG)) gender = 'femenino';
    else if (rawG) gender = 'otro';
  }

  if (!gender) {
    const firstName = String(cfg.userName || userMeta?.full_name || userMeta?.name || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .split(/\s+/)[0];
    if (firstName) {
      if (MALE_NAME_HINTS.test(firstName)) gender = 'masculino';
      else if (FEMALE_NAME_HINTS.test(firstName)) gender = 'femenino';
    }
  }

  return { ageRange, gender };
}

/**
 * Elige los 3 temas (Música + Documentales + Películas) adaptados a edad y sexo para Sorprendeme.
 */
export function buildDemographicSurpriseTopics(
  ageRange: PiperAgeRange,
  gender: PiperGender
): { musicTopic: string; docTopic: string; movieTopic: string; profileLabel: string } {
  const isFem = gender === 'femenino';
  const isMasc = gender === 'masculino';

  if (ageRange === '13-17') {
    return {
      musicTopic: isFem
        ? 'pop latino argentino sesiones en vivo'
        : 'trap rock urbano argentino sesiones en vivo',
      docTopic: 'documentales espacio ciencia curiosidades español',
      movieTopic: 'peliculas aventura ciencia ficcion completas en español',
      profileLabel: 'Juvenil'
    };
  }
  if (ageRange === '18-29') {
    return {
      musicTopic: isFem
        ? 'indie pop latino argentino acústicos en vivo'
        : 'indie rock alternativo argentino recitales en vivo',
      docTopic: isFem
        ? 'documentales psicología viajes cultura arte español'
        : 'documentales tecnología universo ciencia misterio español',
      movieTopic: isFem
        ? 'peliculas drama suspenso romance completas en español'
        : 'peliculas ciencia ficcion thriller accion completas en español',
      profileLabel: '18-29'
    };
  }
  if (ageRange === '30-44') {
    return {
      musicTopic: isFem
        ? 'pop rock latino acústicos recitales en vivo'
        : 'rock nacional argentino 90s 2000s recitales en vivo',
      docTopic: isFem
        ? 'documentales biografías viajes cultura naturaleza español'
        : 'documentales ciencia historia moderna misterio español',
      movieTopic: isFem
        ? 'peliculas drama suspenso biografia completas en español'
        : 'peliculas thriller accion suspenso completas en español',
      profileLabel: '30-44'
    };
  }
  if (ageRange === '45-59') {
    return {
      musicTopic: isFem
        ? 'melodico latino pop clasico recitales en vivo'
        : 'rock nacional argentino clasico recitales en vivo',
      docTopic: isFem
        ? 'documentales historia arte viajes biografías español'
        : 'documentales historia mundial ciencia naturaleza español',
      movieTopic: isFem
        ? 'peliculas drama clasico suspenso completas en español'
        : 'peliculas suspenso accion clasicas completas en español',
      profileLabel: '45-59'
    };
  }
  if (ageRange === '60+') {
    return {
      musicTopic: isFem
        ? 'boleros tango melodico clasico en vivo'
        : 'tango folklore rock clasico argentino en vivo',
      docTopic: 'documentales historia argentina viajes cultura biografías',
      movieTopic: isFem
        ? 'peliculas cine clasico drama comedia completas en español'
        : 'peliculas cine clasico suspenso historia completas en español',
      profileLabel: '60+'
    };
  }

  // Sin edad configurada: adaptar por sexo si fue detectado
  if (isFem) {
    return {
      musicTopic: 'pop latino rock argentino acústicos en vivo',
      docTopic: 'documentales viajes historia cultura biografías español',
      movieTopic: 'peliculas drama suspenso completas en español',
      profileLabel: 'Personalizada'
    };
  }
  if (isMasc) {
    return {
      musicTopic: 'rock nacional argentino recitales en vivo',
      docTopic: 'documentales historia ciencia universo español',
      movieTopic: 'peliculas suspenso accion completas en español',
      profileLabel: 'Personalizada'
    };
  }
  return {
    musicTopic: 'rock nacional argentino recitales en vivo',
    docTopic: 'documentales historia ciencia naturaleza español',
    movieTopic: 'peliculas completas en español',
    profileLabel: 'General'
  };
}
