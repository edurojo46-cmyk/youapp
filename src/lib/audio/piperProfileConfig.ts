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
  | 'Kore'
  | 'Charon'
  | 'Puck'
  | 'Zephyr'
  | 'Carina'
  | 'Alvaro'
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
  voice: 'Antonia',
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
    const rawVoice =
      !parsed?.voiceExplicitV2 && (!parsed?.voice || parsed.voice === 'DanielaAR')
        ? 'Antonia'
        : String(parsed?.voice || 'Antonia');
    const validVoices: PiperStudioVoice[] = [
      'DanielaAR',
      'Elite',
      'Leon',
      'Valerio',
      'Javier',
      'Selena',
      'Valentina',
      'Antonia',
      'Kore',
      'Charon',
      'Puck',
      'Zephyr',
      'Carina',
      'Alvaro',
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
      : 'Antonia';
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
    'Carina',
    'Alvaro',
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
    voice: validVoices.includes(cfg.voice) ? cfg.voice : 'Antonia',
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...clean, voiceExplicitV2: true }));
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

const LAST_SURPRISE_PICKS_KEY = 'youapp_surprise_last_picks_v1';

function pickFreshFromPool(pool: string[], slotKey: string): string {
  if (pool.length <= 1) return pool[0] || '';
  let lastMap: Record<string, string> = {};
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(LAST_SURPRISE_PICKS_KEY) : null;
    if (raw) lastMap = JSON.parse(raw) || {};
  } catch {
    lastMap = {};
  }
  const prev = lastMap[slotKey] || '';
  const candidates = pool.filter((item) => item !== prev);
  const picked = (candidates.length > 0 ? candidates : pool)[
    Math.floor(Math.random() * (candidates.length > 0 ? candidates.length : pool.length))
  ];
  try {
    lastMap[slotKey] = picked;
    if (typeof window !== 'undefined') {
      localStorage.setItem(LAST_SURPRISE_PICKS_KEY, JSON.stringify(lastMap));
    }
  } catch {
    // ignore
  }
  return picked;
}

/**
 * Elige dinámicamente 3 temas distintos cada vez (Música + Documentales + Películas)
 * adaptados a edad y sexo para Sorprendeme (sin repetir los temas anteriores).
 */
export function buildDemographicSurpriseTopics(
  ageRange: PiperAgeRange,
  gender: PiperGender
): { musicTopic: string; docTopic: string; movieTopic: string; profileLabel: string } {
  const isFem = gender === 'femenino';
  const isMasc = gender === 'masculino';

  let musicPool: string[];
  let docPool: string[];
  let moviePool: string[];
  let profileLabel = 'Dinámica';

  if (ageRange === '13-17') {
    profileLabel = 'Juvenil';
    musicPool = isFem
      ? ['pop latino argentino sesiones en vivo', 'indie pop en español en vivo', 'acusticos pop modernos']
      : ['trap urbano argentino sesiones en vivo', 'rock alternativo argentino en vivo', 'electronica musica en vivo'];
    docPool = [
      'documentales espacio universo astronomia español',
      'documentales tecnologia futuro inteligencia artificial español',
      'documentales naturaleza animales salvajes español',
      'documentales misterios ciencia curiosidades español'
    ];
    moviePool = [
      'peliculas aventura ciencia ficcion completas en español',
      'peliculas accion fantasia completas en español',
      'peliculas comedia aventura completas en español'
    ];
  } else if (ageRange === '18-29') {
    profileLabel = '18-29';
    musicPool = isFem
      ? ['indie pop latino argentino acusticos en vivo', 'pop internacional conciertos en vivo', 'cantautoras latinas sesiones en vivo', 'rock pop argentino en vivo']
      : ['indie rock argentino recitales en vivo', 'rock alternativo latino conciertos', 'sesiones acusticas rock en español', 'musica electronica live set'];
    docPool = isFem
      ? ['documentales viajes mundo culturas español', 'documentales psicologia mente humana español', 'documentales arte musica historia español', 'documentales naturaleza planeta tierra español']
      : ['documentales universo espacio fisica español', 'documentales tecnologia innovacion español', 'documentales misterios historia antigua español', 'documentales deportes historias epicas español'];
    moviePool = isFem
      ? ['peliculas drama romance completas en español', 'peliculas suspenso psicologico completas en español', 'peliculas biograficas completas en español']
      : ['peliculas ciencia ficcion completas en español', 'peliculas thriller suspenso completas en español', 'peliculas accion completas en español'];
  } else if (ageRange === '30-44') {
    profileLabel = '30-44';
    musicPool = isFem
      ? [
          'Queen clasicos Bohemian Rhapsody Somebody to Love en vivo',
          'Mercedes Sosa Gracias a la Vida Todo Cambia en vivo',
          'Leon Gieco Solo le pido a Dios clasicos en vivo',
          'Soda Stereo Gustavo Cerati clasicos en vivo',
          'Guns N Roses November Rain Sweet Child O Mine clasicos'
        ]
      : [
          'Queen clasicos Bohemian Rhapsody Live Aid en vivo',
          'Guns N Roses Sweet Child O Mine November Rain en vivo',
          'Los Redondos Patricio Rey clasicos en vivo',
          'Leon Gieco Solo le pido a Dios clasicos en vivo',
          'Mercedes Sosa clasicos folklore argentino en vivo',
          'Soda Stereo Charly Garcia Spinetta clasicos en vivo'
        ];
    docPool = isFem
      ? ['documentales biografias inspiradoras español', 'documentales viajes destinos increibles español', 'documentales cultura gastronomia mundo español', 'documentales naturaleza 4k español']
      : ['documentales ciencia universo cosmos español', 'documentales historia moderna guerras español', 'documentales arqueologia misterios español', 'documentales ingenieria megaestructuras español'];
    moviePool = isFem
      ? ['peliculas drama suspenso completas en español', 'peliculas historias reales completas en español', 'peliculas comedia romantica completas en español']
      : ['peliculas thriller suspenso completas en español', 'peliculas accion crimen completas en español', 'peliculas ciencia ficcion drama completas en español'];
  } else if (ageRange === '45-59') {
    profileLabel = '45-59';
    musicPool = isFem
      ? [
          'Mercedes Sosa Gracias a la Vida Todo Cambia en vivo',
          'Queen clasicos Bohemian Rhapsody en vivo',
          'Leon Gieco Solo le pido a Dios clasicos en vivo',
          'Soda Stereo Charly Garcia clasicos en vivo',
          'Guns N Roses November Rain clasicos en vivo'
        ]
      : [
          'Queen clasicos Bohemian Rhapsody Live Aid en vivo',
          'Guns N Roses Sweet Child O Mine November Rain en vivo',
          'Los Redondos Patricio Rey clasicos recital en vivo',
          'Leon Gieco Solo le pido a Dios clasicos en vivo',
          'Mercedes Sosa clasicos folklore argentino en vivo',
          'Pink Floyd Soda Stereo Charly Garcia clasicos en vivo'
        ];
    docPool = isFem
      ? ['documentales historia arte museos español', 'documentales viajes europa america español', 'documentales grandes biografias español', 'documentales naturaleza y vida salvaje español']
      : ['documentales historia mundial imperios español', 'documentales segunda guerra mundial historia español', 'documentales ciencia universo astronomia español', 'documentales misterios arqueologia español'];
    moviePool = isFem
      ? ['peliculas drama clasico completas en español', 'peliculas suspenso misterio completas en español', 'peliculas biograficas historia completas en español']
      : ['peliculas suspenso thriller completas en español', 'peliculas accion clasicas completas en español', 'peliculas drama historico completas en español'];
  } else if (ageRange === '60+') {
    profileLabel = '60+';
    musicPool = isFem
      ? ['Mercedes Sosa clasicos en vivo', 'Leon Gieco clasicos en vivo', 'boleros clasicos conciertos en vivo', 'tango argentino orquestas en vivo']
      : ['Mercedes Sosa Leon Gieco folklore argentino en vivo', 'Queen clasicos en vivo', 'tango argentino clasico en vivo', 'rock clasico 70s 80s en vivo'];
    docPool = [
      'documentales historia argentina completa',
      'documentales viajes culturales mundo español',
      'documentales grandes biografias historia español',
      'documentales naturaleza paisajes del mundo español'
    ];
    moviePool = isFem
      ? ['peliculas cine clasico drama completas en español', 'peliculas comedia clasica completas en español', 'peliculas romance clasico completas en español']
      : ['peliculas cine clasico suspenso completas en español', 'peliculas western historia completas en español', 'peliculas cine clasico argentino completas'];
  } else {
    profileLabel = 'Personalizada';
    musicPool = isFem
      ? [
          'Queen clasicos en vivo',
          'Mercedes Sosa Gracias a la Vida en vivo',
          'Leon Gieco clasicos en vivo',
          'Soda Stereo clasicos en vivo'
        ]
      : [
          'Queen clasicos Bohemian Rhapsody en vivo',
          'Guns N Roses Sweet Child O Mine clasicos',
          'Los Redondos Patricio Rey clasicos en vivo',
          'Leon Gieco Mercedes Sosa clasicos en vivo'
        ];
    docPool = isFem
      ? ['documentales viajes y culturas del mundo español', 'documentales historia y arte español', 'documentales naturaleza salvaje español', 'documentales biografias notables español']
      : ['documentales ciencia y universo español', 'documentales historia mundial imperios español', 'documentales misterios arqueologia español', 'documentales naturaleza extrema español'];
    moviePool = isFem
      ? ['peliculas drama suspenso completas en español', 'peliculas historias reales completas en español', 'peliculas cine clasico completas en español']
      : ['peliculas suspenso thriller completas en español', 'peliculas accion aventura completas en español', 'peliculas ciencia ficcion completas en español'];
  }

  return {
    musicTopic: pickFreshFromPool(musicPool, 'music'),
    docTopic: pickFreshFromPool(docPool, 'doc'),
    movieTopic: pickFreshFromPool(moviePool, 'movie'),
    profileLabel
  };
}
