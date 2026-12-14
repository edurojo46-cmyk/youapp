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
import { loadPiperProfileConfig, type PiperAgeRange } from '../audio/piperProfileConfig';
import { getActiveCountryProfile } from '../geo/userCountry';
import type { ScheduleBlock } from './signalTypes';

/** Ley 14 — Afinidad Local por País (+12 pts): da sabor local a las Ondas sin encerrar nunca al usuario */
const COUNTRY_AFFINITY_SIGNALS: Record<string, { tags: string[]; re: RegExp }> = {
  AR: {
    tags: ['pais:argentina', 'oro-argentina', 'top100-argentina', 'tango-culto', 'folklore-culto', 'cumbia-santafesina', 'cumbia-villera', 'cuarteto', 'cuarteto-cordobes'],
    re: /\b(argentin|buenos aires|soda stereo|cerati|charly garc|spinetta|fito p|mercedes sosa|le[oó]n gieco|piazzolla|gardel|palmeras|abel pintos|soledad|chango spasiuk|divididos|sumo|patricio rey)\b/i
  },
  PE: {
    tags: ['pais:peru', 'chicha-peru', 'cumbia-chicha'],
    re: /\b(per[uú]|lima|chicha|los mirlos|juaneco|grupo 5|agua marina|chabuca granda|susana baca|eva ayll[oó]n|gian marco|bareto|armonia 10)\b/i
  },
  MX: {
    tags: ['pais:mexico', 'latam-regional-clasico', 'latam-corridos'],
    re: /\b(m[eé]xico|mexican|mariachi|ranchera|luis miguel|jos[eé] jos[eé]|juan gabriel|vicente fern[aá]ndez|chavela vargas|natalia lafourcade|caf[eé] tacvba|armando manzanero|los panchos)\b/i
  },
  CO: {
    tags: ['pais:colombia', 'cumbia-colombiana'],
    re: /\b(colombi|bogot[aá]|cali|medell[ií]n|vallenato|grupo niche|joe arroyo|carlos vives|sonora dinamita|tot[oó] la momposina|shakira)\b/i
  },
  CL: {
    tags: ['pais:chile'],
    re: /\b(chile|santiago|violeta parra|v[ií]ctor jara|los prisioneros|los bunkers|mon laferte|inti-illimani|camila moreno|nano stern)\b/i
  },
  UY: {
    tags: ['pais:uruguay', 'rioplatense-culto'],
    re: /\b(uruguay|montevideo|candombe|murga|jaime roos|jorge drexler|ruben rada|eduardo mateo|hugo fattoruso|zitarrosa|fernando cabrera)\b/i
  },
  ES: {
    tags: ['pais:espana', 'flamenco-culto'],
    re: /\b(espa[ñn]a|madrid|flamenco|serrat|sabina|paco de luc[ií]a|camar[oó]n|mecano|silvia p[eé]rez cruz|el kanka|valeria castro|rosal[ií]a)\b/i
  },
  BR: {
    tags: ['pais:brasil', 'brasil-culto', 'bossa-nova', 'top100-brasil'],
    re: /\b(brasil|brazil|bossa|mpb|samba|jobim|elis regina|caetano|chico buarque|gilberto gil|gal costa|milton nascimento|jorge ben|rita lee|marisa monte|seu jorge|djavan)\b/i
  }
};

export function getLocalCountryAffinityBonus(v: { title?: string; channelTitle?: string; channelName?: string; tags?: string[] }): number {
  let code = 'AR';
  try {
    code = String(getActiveCountryProfile()?.code || 'AR').toUpperCase();
  } catch {
    return 0;
  }
  const spec = COUNTRY_AFFINITY_SIGNALS[code];
  if (!spec) return 0;
  const tags = Array.isArray(v.tags) ? v.tags.map((t) => String(t).toLowerCase()) : [];
  if (tags.some((t) => spec.tags.includes(t))) return 12;
  const hay = `${v.title || ''} ${v.channelTitle || v.channelName || ''}`;
  if (spec.re.test(hay)) return 12;
  return 0;
}

const GENZ_URBAN_POP_RE =
  /\b(tini|bizarrap|bzrp|duki|emilia\s+mernes|mar[ií]a\s+becerra|nicki\s+nicole|lali\b|milo\s+j|trueno|tiago\s+pzk|l-gante|bad\s+bunny|karol\s+g|feid|rauw\s+alejandro|peso\s+pluma|quevedo|myke\s+towers|anuel|ozuna|maluma|j\s+balvin|daddy\s+yankee|reggaet[oó]n|perreo|dembow|\btrap\b)\b/i;

const GENZ_URBAN_TAGS = new Set(['latam-urbano', 'latam-trap', 'urbano-oro', 'trap-argentino']);

/**
 * Ley 13 — Afinidad Generacional por Edad (US$ 0 · 0 IA):
 *  - Si el usuario pidió explícitamente un artista o género urbano/trap, siempre se respeta.
 *  - Para 13-17 y 18-29, entra todo el espectro actual + clásicos.
 *  - Para 45-59, 60+ e Invitados (perfil Universal Elegante), evita Tini/Bizarrap/trap/reggaetón
 *    en Ondas automáticas (Sorprendeme, DJ Puente, Música Oro, géneros clásicos).
 */
export function isTrackAgeAppropriateForAutoWave(
  v: { title?: string; channelTitle?: string; channelName?: string; tags?: string[] },
  opts?: { ageRange?: PiperAgeRange; explicitTopic?: string }
): boolean {
  const explicit = String(opts?.explicitTopic || '');
  if (explicit && (GENZ_URBAN_POP_RE.test(explicit) || /\b(urbano|trap|reggaet[oó]n|rap|edad-16-20|edad-21-30|estrenos\s+del\s+mes|estrenos-del-mes)\b/i.test(explicit))) {
    return true;
  }
  let ageRange: PiperAgeRange = opts?.ageRange ?? '';
  if (!ageRange && typeof window !== 'undefined') {
    try {
      ageRange = loadPiperProfileConfig().ageRange || '';
    } catch {
      ageRange = '';
    }
  }
  if (ageRange === '13-17' || ageRange === '18-29') return true;
  const hay = `${v.title || ''} ${v.channelTitle || v.channelName || ''}`;
  const tags = Array.isArray(v.tags) ? v.tags.map((t) => String(t).toLowerCase()) : [];
  const isGenZUrban = GENZ_URBAN_POP_RE.test(hay) || tags.some((t) => GENZ_URBAN_TAGS.has(t));
  if (!isGenZUrban) return true;
  // Para 45-59, 60+ y perfil invitado universal: filtrar en ondas automáticas
  if (ageRange === '45-59' || ageRange === '60+' || ageRange === '') return false;
  return true;
}

export type SonicFamily =
  | 'intima'
  | 'jazz_soul'
  | 'raiz_sur'
  | 'fiesta_latina'
  | 'rock'
  | 'metal_punk'
  | 'urbana';

export interface TrackEmotionProfile {
  goosebumpIndex: number; // 0..100 (likes/views + autenticidad + sello de culto)
  fameTier: 'himno' | 'clasico' | 'joya';
  /** Reloj 1-2-3 de Consagrados: 1 = Consagrado Famoso, 2 = Consagrado No Tan Famoso, 3 = Consagrado No Famoso (Joya) */
  consagradoTier: 1 | 2 | 3;
  energy: 1 | 2 | 3 | 4 | 5;
  sonicFamily: SonicFamily;
  emotionScore: number; // 0..100
  /** Metadatos 18D reales para Resonancia Suave por defecto entre tema A -> tema B */
  mood18d?: string;
  texture18d?: string;
  bridges18d?: string[];
}

/** Matriz de Familias Sonoras Compatibles (0 cambios bruscos: un lento nunca salta a heavy metal) */
export const COMPATIBLE_SONIC_FAMILIES: Record<SonicFamily, readonly SonicFamily[]> = {
  intima: ['intima', 'jazz_soul', 'raiz_sur'],
  jazz_soul: ['jazz_soul', 'intima', 'raiz_sur', 'rock', 'fiesta_latina'],
  raiz_sur: ['raiz_sur', 'intima', 'jazz_soul', 'rock'],
  fiesta_latina: ['fiesta_latina', 'jazz_soul', 'urbana'],
  rock: ['rock', 'jazz_soul', 'raiz_sur', 'metal_punk', 'urbana'],
  metal_punk: ['metal_punk', 'rock'],
  urbana: ['urbana', 'fiesta_latina', 'jazz_soul', 'rock']
};

export function isSmoothTransition(prev: TrackEmotionProfile, next: TrackEmotionProfile): boolean {
  if (Math.abs(prev.energy - next.energy) > 1) return false;
  return COMPATIBLE_SONIC_FAMILIES[prev.sonicFamily].includes(next.sonicFamily);
}

/**
 * Resonancia Suave 18D (por defecto en todas las ondas musicales):
 * Puntúa cuánto fluye el tema `next` después de `prev` según su energía 18D (±1),
 * clima (`mood:*`), textura (`textura:*`), puentes culturales (`puente:*`) y familia sonora.
 */
export function scoreSoftResonance18d(prev: TrackEmotionProfile, next: TrackEmotionProfile): number {
  let score = 0;
  const dE = Math.abs(prev.energy - next.energy);
  if (dE === 0) score += 20;
  else if (dE === 1) score += 12;
  else score -= 35;

  if (prev.sonicFamily === next.sonicFamily) score += 12;
  else if (COMPATIBLE_SONIC_FAMILIES[prev.sonicFamily].includes(next.sonicFamily)) score += 6;

  if (prev.mood18d && next.mood18d && prev.mood18d === next.mood18d) score += 28;
  if (prev.texture18d && next.texture18d && prev.texture18d === next.texture18d) score += 22;

  if (prev.bridges18d?.length && next.bridges18d?.length) {
    const prevSet = new Set(prev.bridges18d);
    if (next.bridges18d.some((b) => prevSet.has(b))) score += 32;
  }

  return score;
}

function findBestResonantIndex<T extends { emotion: TrackEmotionProfile }>(
  list: T[],
  prevEmo: TrackEmotionProfile,
  filterFn: (item: T) => boolean
): number {
  let bestIdx = -1;
  let bestScore = -Infinity;
  for (let i = 0; i < list.length; i += 1) {
    const it = list[i];
    if (!filterFn(it)) continue;
    // Combinar Resonancia Suave 18D con calidad emocional para no sacrificar joyas
    const s = scoreSoftResonance18d(prevEmo, it.emotion) + it.emotion.emotionScore * 0.15;
    if (s > bestScore) {
      bestScore = s;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Lista Oficial de Consagrados Nivel 1 (57 leyendas AR / LATAM / Mundo aprobadas por Dirección).
 * Aunque una versión histórica o de archivo tenga < 3M vistas, si es de uno de estos consagrados
 * (y tiene buena calidad técnica) se reconoce como Nivel 1 Conocido en el Reloj 1-2-3.
 */
const TIER1_CONSAGRADOS_RE =
  /\b(soda\s+stereo|gustavo\s+cerati|cerati|charly\s+garc[ií]a|spinetta|fito\s+p[aá]ez|mercedes\s+sosa|le[oó]n\s+gieco|astor\s+piazzolla|piazzolla|carlos\s+gardel|gardel|andr[eé]s\s+calamaro|calamaro|patricio\s+rey|redonditos\s+de\s+ricota|fabulosos\s+cadillacs|atahualpa\s+yupanqui|jorge\s+drexler|los\s+palmeras|abel\s+pintos|soledad\s+pastorutti|la\s+sole|chango\s+spasiuk|roxana\s+carabajal|divididos|sumo\b|luis\s+miguel|juan\s+luis\s+guerra|rub[eé]n\s+blades|h[eé]ctor\s+lavoe|celia\s+cruz|joan\s+manuel\s+serrat|serrat|joaqu[ií]n\s+sabina|sabina|silvio\s+rodr[ií]guez|elis\s+regina|tom\s+jobim|ant[oô]nio\s+carlos\s+jobim|caetano\s+veloso|chavela\s+vargas|shakira|the\s+beatles|beatles|queen\b|rolling\s+stones|pink\s+floyd|michael\s+jackson|david\s+bowie|elton\s+john|fleetwood\s+mac|led\s+zeppelin|\bu2\b|coldplay|bob\s+marley|robbie\s+williams|stevie\s+wonder|aretha\s+franklin|marvin\s+gaye|bill\s+withers|otis\s+redding|nina\s+simone|etta\s+james|frank\s+sinatra|miles\s+davis|b\.?\s*b\.?\s*king)\b/i;

/**
 * Lista Oficial de Consagrados de Culto Nivel 2 (100 maestros AR / LATAM / Mundo).
 * Ocupan el corazón de la Onda (6 puestos: #2, #3, #6, #7, #10, #11).
 */
const TIER2_CULTO_RE =
  /\b(pedro\s+aznar|liliana\s+herrero|raly\s+barrionuevo|peteco\s+carabajal|teresa\s+parodi|chango\s+far[ií]as\s+g[oó]mez|dino\s+saluzzi|ra[uú]l\s+barboza|juan\s+fal[uú]|cuchi\s+leguizam[oó]n|eduardo\s+mateo|jaime\s+roos|ruben\s+rada|hugo\s+fattoruso|fernando\s+cabrera|juana\s+molina|lisandro\s+aristimu[ñn]o|kevin\s+johansen|adriana\s+varela|roberto\s+goyeneche|osvaldo\s+pugliese|an[ií]bal\s+troilo|daniel\s+binelli|pappo|virus\b|gal\s+costa|milton\s+nascimento|chico\s+buarque|gilberto\s+gil|jorge\s+ben|jo[aã]o\s+gilberto|rita\s+lee|marisa\s+monte|seu\s+jorge|tim\s+maia|djavan|natalia\s+lafourcade|silvana\s+estrada|mon\s+laferte|caf[eé]\s+tacvba|omara\s+portuondo|buena\s+vista\s+social\s+club|compay\s+segundo|willie\s+col[oó]n|cheo\s+feliciano|ismael\s+rivera|joe\s+arroyo|paco\s+de\s+luc[ií]a|camar[oó]n\s+de\s+la\s+isla|silvia\s+p[eé]rez\s+cruz|erykah\s+badu|sade\b|chet\s+baker|bill\s+evans|john\s+coltrane|thelonious\s+monk|stan\s+getz|ahmad\s+jamal|herbie\s+hancock|al\s+green|curtis\s+mayfield|sam\s+cooke|donny\s+hathaway|gil\s+scott-?heron|charles\s+bradley|sharon\s+jones|leon\s+bridges|michael\s+kiwanuka|khruangbin|thee\s+sacred\s+souls|black\s+pumas|anderson\s+\.?paak|robert\s+glasper|kamasi\s+washington|stevie\s+ray\s+vaughan|nick\s+drake|leonard\s+cohen|van\s+morrison|joni\s+mitchell|eva\s+cassidy|katie\s+melua|norah\s+jones|jeff\s+buckley|tracy\s+chapman|dire\s+straits|steely\s+dan|talking\s+heads|tom\s+waits|ry\s+cooder|ali\s+farka\s+tour[eé]|fela\s+kuti|william\s+onyeabor|mulatu\s+astatke|selda\s+ba[gğ]can|tinariwen|ces[aá]ria\s+[eé]vora|serge\s+gainsbourg|paolo\s+conte|tatsuro\s+yamashita|ryuichi\s+sakamoto)\b/i;

/**
 * Lista Oficial de Joyas de Descubrimiento Nivel 3 (100 tesoros ocultos AR / LATAM / Mundo).
 * Ocupan exactamente los 2 puestos de sorpresa mágica (#4 y #8, nunca dos seguidos).
 */
const TIER3_DESCUBRIMIENTO_RE =
  /\b(carlos\s+aguirre|aca\s+seca|juan\s+quintero|luna\s+monti|nadia\s+larcher|jos[eé]\s+luis\s+aguirre|duratierra|micaela\s+vita|loli\s+molina|luciana\s+jury|mariana\s+baraj|tonolec|orozco[\s-]+barrientos|edgardo\s+cardozo|coqui\s+ortiz|ernesto\s+snajer|escalandrum|fern[aá]ndez\s+fierro|astillero|cucuza\s+castiello|mart[ií]n\s+buscaglia|ana\s+prada|julieta\s+rada|diego\s+drexler|camila\s+moreno|nano\s+stern|arthur\s+verocai|marcos\s+valle|l[oô]\s+borges|baden\s+powell|hermeto\s+pascoal|egberto\s+gismonti|joyce\s+moreno|s[eé]rgio\s+mendes|novos\s+baianos|liniker|c[eé]u\b|criolo|bala\s+desejo|tim\s+bernardes|rubel\b|ray\s+barretto|eddie\s+palmieri|bobby\s+valent[ií]n|la\s+lupe|bola\s+de\s+nieve|ibrahim\s+ferrer|roberto\s+fonseca|daym[eé]\s+arocena|valeria\s+castro|el\s+kanka|yussef\s+dayes|ezra\s+collective|nubya\s+garcia|alfa\s+mist|jordan\s+rakei|tom\s+misch|lianne\s+la\s+havas|cleo\s+sol|\bsault\b|durand\s+jones|aaron\s+frazer|lee\s+fields|bobby\s+oroza|el\s+michels\s+affair|budos\s+band|antibalas|cory\s+henry|snarky\s+puppy|vulfpeck|badbadnotgood|hiatus\s+kaiyote|moonchild|cory\s+wong|kingfish|gary\s+clark|ryo\s+fukui|casiopea|anri\b|taeko\s+onuki|haruomi\s+hosono|shintaro\s+sakamoto|\blamp\b|kikagaku\s+moyo|mdou\s+moctar|bombino|fatoumata\s+diawara|rokia\s+traor[eé]|toumani\s+diabat[eé]|orchestra\s+baobab|ebo\s+taylor|pat\s+thomas|hailu\s+mergia|alt[iı]n\s+g[uü]n|piero\s+umiliani|ennio\s+morricone|nu\s+genea|l['’]imp[eé]ratrice|\bfkj\b|jos[eé]\s+gonz[aá]lez|hermanos\s+guti[eé]rrez)\b/i;

/** Reloj exacto 1-2-3 de 12 puestos (4 Nivel 1 conocidos en #1,#5,#9,#12 · 6 Nivel 2 · máx 2 Nivel 3 en #4 y #8) */
export const CONSAGRADO_12_CLOCK: readonly (1 | 2 | 3)[] = [1, 2, 2, 3, 1, 2, 2, 3, 1, 2, 2, 1];

const METAL_PUNK_RE =
  /\b(heavy\s+metal|thrash|death\s+metal|metal\b|metallica|iron\s+maiden|megadeth|slayer|pantera|black\s+sabbath|judas\s+priest|hermetica|alma\s+fuerte|rata\s+blanca|punk|ramones|sex\s+pistols|hardcore)\b/i;
const FIESTA_LATINA_RE =
  /\b(salsa|cumbia|cuarteto|bachata|merengue|son\s+cubano|fania|palmeras|damas\s+gratis|gilda|rodrigo|mona\s+jimenez|lavoe|celia\s+cruz|willie\s+colon|grupo\s+niche|joe\s+arroyo)\b/i;
const RAIZ_SUR_RE =
  /\b(folklore|folclore|chamame|zamba|chacarera|tango|milonga|mercedes\s+sosa|atahualpa|guarany|cafrune|chalchaleros|piazzolla|gardel|troilo|pugliese|goyeneche)\b/i;
const JAZZ_SOUL_RE =
  /\b(jazz|blues|soul|funk|bossa|mpb|motown|boogie|miles\s+davis|coltrane|bill\s+evans|chet\s+baker|aretha|marvin\s+gaye|stevie\s+wonder|jobim|elis\s+regina|caetano|chico\s+buarque|b\.?\s*b\.?\s*king)\b/i;
const URBANA_RE =
  /\b(reggaet[oó]n|trap|hip\s+hop|rap\b|dembow|perreo|reggae|dub\b|bob\s+marley|duki|bizarrap|bad\s+bunny|wos|trueno)\b/i;
const ROCK_RE =
  /\b(rock|soda\s+stereo|cerati|charly\s+garcia|spinetta|fito\s+paez|patricio\s+rey|calamaro|divididos|sumo|pappo|beatles|rolling\s+stones|pink\s+floyd|queen|led\s+zeppelin|david\s+bowie|ac\/dc)\b/i;

const AUTHENTIC_VERSION_RE =
  /\b(en\s+vivo|live\s+session|tiny\s+desk|kexp|ac[uú]stico|unplugged|estudio|remaster(?:ed|izado)?|oficial|official|vinilo|vinyl|concierto|session|recital)\b/i;
const HIGH_TECH_QUALITY_RE =
  /(\b4k\b|\b1080p\b|\bhd\b|\bhi-?fi\b|\bremaster(?:ed|izado)?\b|\bofficial\s+(?:video|audio|music\s+video|live)\b|\b(?:video|audio)\s+oficial\b|\bvevo\b|\s-\s*topic$|\bstudio\s+version\b|\btiny\s+desk\b|\bkexp\b|\bcolors\b|\barte\s+concert\b|\bcanal\s+encuentro\b|\bmtv\s+unplugged\b)/i;
const LOW_TECH_QUALITY_RE =
  /(\bfancam\b|\bbootleg\b|\bcamrip\b|\bcelular\b|\bdesde\s+el\s+p[uú]blico\b|\bgrabado\s+con\b|\bbass\s+boosted\b|\bearrape\b|\bsped\s+up\b|\bslowed\b|\bpitch\s+shifted\b|\b240p\b|\b360p\b|\bmala\s+calidad\b|\baudio\s+bajo\b|\bkaraoke\b|\bfan\s*made\b|\b8d\s+audio\b|\bcover\s+ac[uú]stico\s+de\b|\btutorial\b|\boraci[oó]n\s+poderosa\b|(?:^|\s)#\w+\s+#\w+\s+#\w+)/i;

const VEVO_OR_OFFICIAL_VIDEO_RE =
  /(vevo\b|\bofficial\s+(?:music\s+)?video\b|\bvideo\s+oficial\b|\bvideoclip\s+oficial\b|\bofficial\s+audio\b|\baudio\s+oficial\b|\b4k\b|\bremaster(?:ed|izado)?\b|\btiny\s+desk\b|\bkexp\b|\bmtv\s+unplugged\b|\bcolors\b|\barte\s+concert\b)/i;

const MEMORABLE_CLOSER_RE =
  /(\ben\s+vivo\b|\blive\b|\bunplugged\b|\bconcierto\b|\bestadio\b|\brecital\b|\bremaster(?:ed|izado)?\b|\btiny\s+desk\b|\bmtv\s+unplugged\b|\bofficial\s+(?:music\s+)?video\b|\bvevo\b)/i;

/** Detecta si un video proviene de canal/edición oficial o sesión profesional de estudio/TV */
export function isOfficialHighQualityTrack(v: { title?: string; channelTitle?: string; channelName?: string }): boolean {
  const title = String(v.title || '');
  const ch = String(v.channelTitle || v.channelName || '');
  if (LOW_TECH_QUALITY_RE.test(`${title} ${ch}`)) return false;
  return HIGH_TECH_QUALITY_RE.test(title) || HIGH_TECH_QUALITY_RE.test(ch) || /\boficial\b|\bofficial\b/i.test(ch);
}

/** Detecta edición oficial destacada / VEVO / 4K / Remastered / Tiny Desk ideal para Apertura #1 */
export function isVevoOrOfficialVideoTrack(v: { title?: string; channelTitle?: string; channelName?: string }): boolean {
  const title = String(v.title || '');
  const ch = String(v.channelTitle || v.channelName || '');
  if (LOW_TECH_QUALITY_RE.test(`${title} ${ch}`)) return false;
  return VEVO_OR_OFFICIAL_VIDEO_RE.test(title) || VEVO_OR_OFFICIAL_VIDEO_RE.test(ch);
}

/** Detecta si un tema tiene perfil de Cierre Memorable #12 (clásico/vivo/oficial de 3 a 7 min) */
function isMemorableCloserTrack(v: { title?: string; channelTitle?: string; channelName?: string; durationSec?: number }): boolean {
  const title = String(v.title || '');
  const ch = String(v.channelTitle || v.channelName || '');
  if (LOW_TECH_QUALITY_RE.test(`${title} ${ch}`)) return false;
  const dur = Number(v.durationSec || 0);
  const idealDur = dur === 0 || (dur >= 180 && dur <= 450);
  return idealDur && (MEMORABLE_CLOSER_RE.test(title) || MEMORABLE_CLOSER_RE.test(ch));
}

/**
 * Normaliza firma de Artista + Canción para deduplicar distintas subidas del mismo tema
 * (ej. «Mil Horas» en Topic vs VEVO vs archivo) y evitar 2 temas seguidos del mismo artista.
 */
export function extractArtistAndSongSignature(
  rawTitle?: string,
  rawChannel?: string
): { artistKey: string; songKey: string } {
  const decode = (s: string) =>
    s
      .replace(/&quot;|&#34;|&apos;|&#39;/gi, ' ')
      .replace(/&amp;/gi, ' and ')
      .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
      .replace(
        /\b(official\s+(?:music\s+)?video|video\s+oficial|videoclip\s+oficial|official\s+audio|audio\s+oficial|lyric\s+video|letra|lyrics|remastered|remasterizado|hd|4k|1080p|hq|en\s+vivo|live|unplugged|full\s+album|audio|video)\b/gi,
        ' '
      )
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const chClean = decode(
    String(rawChannel || '')
      .replace(/\s*-\s*topic$/i, '')
      .replace(/\b(vevo|official|oficial|records|music|tv|channel|canal)\b/gi, ' ')
  );
  const titleRaw = String(rawTitle || '').replace(/&quot;|&#34;|&apos;|&#39;/gi, ' ');
  const parts = titleRaw.split(/\s+[-–—|:]\s+/);
  let artistKey = chClean;
  let songKey = decode(titleRaw);

  if (parts.length >= 2) {
    const left = decode(parts[0]);
    const right = decode(parts.slice(1).join(' '));
    if (left.length >= 2 && right.length >= 2) {
      artistKey = left.slice(0, 32);
      songKey = right.slice(0, 44);
    }
  } else {
    artistKey = chClean.slice(0, 32);
    songKey = songKey.slice(0, 44);
  }
  if (!artistKey) artistKey = songKey.slice(0, 24) || 'unknown';
  return { artistKey, songKey };
}

/**
 * Memoria Viva de Gustos del Oyente (US$ 0 · 0 IA):
 * Lee el historial real de `youapp_atlas_ear_taste_v1` (likes ❤️, escuchas completas y fast_skips < 15s)
 * para premiar hasta +15 pts artistas/familias amadas y atenuar hasta -12 pts las salteadas.
 */
const SONIC_FAMILY_TO_TEXTURES: Record<SonicFamily, string[]> = {
  intima: ['intimo', 'acustico', 'nocturno'],
  jazz_soul: ['nocturno', 'groove', 'intimo'],
  raiz_sur: ['acustico', 'intimo'],
  fiesta_latina: ['groove'],
  rock: ['guitarrero'],
  metal_punk: ['guitarrero'],
  urbana: ['groove', 'electronico']
};

export function getListenerTasteBonus(
  v: { title?: string; channelTitle?: string; channelName?: string },
  sonicFamily: SonicFamily
): number {
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  try {
    const raw = window.localStorage.getItem('youapp_atlas_ear_taste_v1');
    if (!raw) return 0;
    const state = JSON.parse(raw);
    if (!state || typeof state !== 'object') return 0;
    let bonus = 0;
    const { artistKey } = extractArtistAndSongSignature(v.title, v.channelTitle || v.channelName);
    if (artistKey && state.lovedArtists && typeof state.lovedArtists === 'object') {
      const exact = Number(state.lovedArtists[artistKey] || 0);
      if (exact > 0) {
        bonus += Math.min(12, exact * 3);
      } else {
        for (const [k, val] of Object.entries(state.lovedArtists)) {
          if (k.length >= 4 && (artistKey.includes(k) || k.includes(artistKey))) {
            bonus += Math.min(10, Number(val || 0) * 2.5);
            break;
          }
        }
      }
    }
    if (state.textures && typeof state.textures === 'object') {
      const texList = SONIC_FAMILY_TO_TEXTURES[sonicFamily] || [];
      let sum = 0;
      let count = 0;
      for (const tex of texList) {
        const val = Number(state.textures[tex] || 0);
        if (val !== 0) {
          sum += val;
          count++;
        }
      }
      if (count > 0) {
        const avg = sum / count;
        bonus += Math.max(-12, Math.min(10, avg * 1.4));
      }
    }
    return Math.max(-12, Math.min(15, Math.round(bonus)));
  } catch {
    return 0;
  }
}
const INTIMATE_ENERGY_RE =
  /\b(ac[uú]stico|unplugged|bolero|piano|nocturn|balada|guitarra|zamba|milonga|bossa|suave|tranqui|lento|slow|ambient|downtempo|cl[aá]sica|chopin|satie|einaudi|ludovico|max\s+richter|yiruma|debussy|mozart|beethoven|bach|vivaldi|rachmaninoff|elegy|adagio|prelude|sonata|gymnopedie|neoclassical|bill\s+evans|chet\s+baker)\b/i;
const HIGH_ENERGY_RE =
  /\b(salsa|cumbia|cuarteto|funk|disco|rock|punk|ska|fiesta|bailar|boogie|afrobeat|groove|carnaval|estadio|river|obras|velez|luna\s+park|michael\s+jackson|prince|earth,?\s+wind|daft\s+punk|bruno\s+mars|dua\s+lipa|bee\s+gees|abba|queen|soda\s+stereo|fabulosos\s+cadillacs|jorge\s+ben|tim\s+maia)\b/i;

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

  // 1. Nivel de Fama calibrado + Reloj 4-6-2 de Consagrados (257 artistas clasificados + vistas)
  let fameTier: 'himno' | 'clasico' | 'joya' = 'clasico';
  let consagradoTier: 1 | 2 | 3 = 2;
  const isCleanTech = !LOW_TECH_QUALITY_RE.test(combined);
  const isOfficialTier1 = TIER1_CONSAGRADOS_RE.test(combined) && isCleanTech;
  const isOfficialTier3 = TIER3_DESCUBRIMIENTO_RE.test(combined) && isCleanTech;
  const isOfficialTier2 = TIER2_CULTO_RE.test(combined) && isCleanTech;

  if (views >= 3_000_000 || isOfficialTier1) {
    fameTier = 'himno';
    consagradoTier = 1;
  } else if (isOfficialTier3) {
    fameTier = 'joya';
    consagradoTier = 3;
  } else if (isOfficialTier2) {
    fameTier = 'clasico';
    consagradoTier = 2;
  } else if (views > 0 && views < 250_000) {
    fameTier = 'joya';
    consagradoTier = 3;
  } else if (
    views === 0 &&
    tags.some((t) => ['indice:diamante', 'folklore-culto', 'bolero-culto', 'blues-archivo', 'brasil-culto', 'rare-soul', 'latam-rarezas'].includes(t))
  ) {
    fameTier = 'joya';
    consagradoTier = 3;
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
  if (isOfficialHighQualityTrack({ title, channelTitle: ch })) goosebump += 24;
  if (isOfficialTier3) goosebump += 8;
  else if (isOfficialTier2) goosebump += 6;
  if (LOW_TECH_QUALITY_RE.test(combined)) goosebump -= 45;
  if (PREMIUM_CHANNEL_OR_FORMAT_RE.test(combined)) goosebump += 8;
  if (tags.includes('indice:diamante') || tags.includes('calidad:oro')) goosebump += 10;
  if (CLICKBAIT_OR_NOISE_RE.test(combined)) goosebump -= 35;
  goosebump = Math.max(0, Math.min(100, Math.round(goosebump)));

  // 3. Familia Sonora + Temperatura / Energía (1..5) — usa título + canal + ficha editorial `description` + tags
  const sonicContext = `${combined} ${String(v.description || '')}`;
  let sonicFamily: SonicFamily = 'rock';
  if (METAL_PUNK_RE.test(sonicContext) || tags.some((t) => /metal|punk|hard-rock/.test(t))) {
    sonicFamily = 'metal_punk';
  } else if (FIESTA_LATINA_RE.test(sonicContext) || tags.some((t) => /salsa|cumbia|cuarteto|bachata|fania/.test(t))) {
    sonicFamily = 'fiesta_latina';
  } else if (RAIZ_SUR_RE.test(sonicContext) || tags.some((t) => /tango|folklore|chamame/.test(t))) {
    sonicFamily = 'raiz_sur';
  } else if (JAZZ_SOUL_RE.test(sonicContext) || tags.some((t) => /jazz|blues|soul|funk|brasil|bossa/.test(t))) {
    sonicFamily = 'jazz_soul';
  } else if (URBANA_RE.test(sonicContext) || tags.some((t) => /urbano|trap|reggae|dub|hip-hop/.test(t))) {
    sonicFamily = 'urbana';
  } else if (INTIMATE_ENERGY_RE.test(sonicContext) || tags.some((t) => /bolero|clasica-intima|solo-piano|downtempo|ambient|neoclassical/.test(t))) {
    sonicFamily = 'intima';
  } else if (ROCK_RE.test(sonicContext) || tags.some((t) => /rock/.test(t))) {
    sonicFamily = 'rock';
  }

  let energy: 1 | 2 | 3 | 4 | 5 = 3;
  if (sonicFamily === 'metal_punk') {
    energy = 5;
  } else if (INTIMATE_ENERGY_RE.test(sonicContext) || sonicFamily === 'intima' || tags.some((t) => ['clasica-intima', 'bolero-culto', 'downtempo', 'krautrock-ambient', 'solo-piano', 'neoclassical'].includes(t))) {
    energy =
      /\b(piano|ambient|nocturn|lento|slow|balada|bolero|einaudi|ludovico|max\s+richter|yiruma|chopin|satie|debussy|elegy|adagio|prelude|sonata|gymnopedie|cl[aá]sica)\b/i.test(
        sonicContext
      ) || tags.some((t) => ['clasica-intima', 'solo-piano', 'neoclassical'].includes(t))
        ? 1
        : 2;
  } else if (HIGH_ENERGY_RE.test(sonicContext) || sonicFamily === 'fiesta_latina' || tags.some((t) => ['deep-funk', 'boogie-funk', 'cumbia', 'cuarteto', 'salsa', 'latam-salsa', 'afrobeat', 'joyas-peak'].includes(t))) {
    energy = 4;
    if (/\b(en\s+vivo|estadio|fiesta|carnaval|live)\b/i.test(combined)) energy = 5;
  }

  // Si el tema ya fue curado en 18D, usar su energía real `energia:1..5`, clima, textura y puentes
  const tagEnergyStr = tags.find((t) => /^energia:[1-5]$/.test(t));
  if (tagEnergyStr) {
    const parsedE = Number(tagEnergyStr.split(':')[1]);
    if (parsedE >= 1 && parsedE <= 5) {
      energy = parsedE as 1 | 2 | 3 | 4 | 5;
    }
  }
  const mood18d = tags.find((t) => t.startsWith('mood:'))?.slice(5);
  const texture18d = tags.find((t) => t.startsWith('textura:'))?.slice(8);
  const bridges18d = tags.filter((t) => t.startsWith('puente:')).map((t) => t.slice(7));

  // 4. Puntaje Emocional compuesto (0..100) + Ley 14 Afinidad Local (+12 pts) + Memoria Viva de Gustos (-12..+15 pts)
  const fameBonus = fameTier === 'himno' ? 12 : fameTier === 'clasico' ? 8 : 6;
  const localBonus = getLocalCountryAffinityBonus({ title, channelTitle: ch, tags });
  const tasteBonus = getListenerTasteBonus({ title, channelTitle: ch }, sonicFamily);
  const emotionScore = Math.max(
    0,
    Math.min(100, Math.round(goosebump * 0.82 + fameBonus + (energy >= 3 ? 6 : 4) + localBonus * 0.75 + tasteBonus * 0.8))
  );

  return {
    goosebumpIndex: goosebump,
    fameTier,
    consagradoTier,
    energy,
    sonicFamily,
    emotionScore,
    mood18d,
    texture18d,
    bridges18d: bridges18d.length ? bridges18d : undefined
  };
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

  // 1. Penalizar ruido / clickbait / shorts / baja calidad técnica (fancam, celular, audio saturado)
  if (CLICKBAIT_OR_NOISE_RE.test(combined)) score -= 40;
  if (LOW_TECH_QUALITY_RE.test(combined)) score -= 45;
  if (isOfficialHighQualityTrack({ title, channelTitle: ch })) score += 24;
  if (style === 'musica') score += getLocalCountryAffinityBonus({ title, channelTitle: ch, tags: Array.isArray(v.tags) ? v.tags : [] });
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
        (c) => !isTrackServedToday(c.videoId, c.title, todayServed, c.channelTitle)
      );
      if (freshToday.length >= Math.min(opts.targetCount, 4)) {
        workingPool = freshToday;
      }
    }
  }

  // 1c. Ley 13 — Afinidad Generacional por Edad + Descarte duro de baja calidad técnica (fancam/celular/karaoke)
  if (opts.style === 'musica') {
    const cleanTech = workingPool.filter(
      (c) => !LOW_TECH_QUALITY_RE.test(`${c.title || ''} ${c.channelTitle || ''}`)
    );
    if (cleanTech.length >= Math.min(opts.targetCount, 4)) {
      workingPool = cleanTech;
    }
    const ageFit = workingPool.filter((c) =>
      isTrackAgeAppropriateForAutoWave(c, { explicitTopic: opts.topic })
    );
    if (ageFit.length >= Math.min(opts.targetCount, 4)) {
      workingPool = ageFit;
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

  // Acto 1 (Gancho #1): en música priorizar Nivel 1 (Consagrado Famoso), luego rol:apertura o duración limpia
  let openerIdx = 0;
  if (opts.style === 'musica') {
    const tier1Idx = mainPool.findIndex(
      (it) => it.emotion.consagradoTier === 1 && !CLICKBAIT_OR_NOISE_RE.test(it.video.title || '')
    );
    const tier2Idx = mainPool.findIndex(
      (it) => it.emotion.consagradoTier === 2 && !CLICKBAIT_OR_NOISE_RE.test(it.video.title || '')
    );
    if (tier1Idx >= 0) openerIdx = tier1Idx;
    else if (tier2Idx >= 0) openerIdx = tier2Idx;
  } else if (opts.style !== 'pelicula') {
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

  // Acto 4 (Cierre memorable #12): en música priorizar Nivel 1 (Consagrado Famoso) como Broche de Oro
  let closer: (typeof mainPool)[number] | null = null;
  if (mainPool.length >= 3 && opts.style === 'musica') {
    const tier1CloseIdx = mainPool.findIndex(
      (it) => it.emotion.consagradoTier === 1 && it.chKey !== opener.chKey
    );
    const tier2CloseIdx = mainPool.findIndex(
      (it) => it.emotion.consagradoTier === 2 && it.chKey !== opener.chKey
    );
    if (tier1CloseIdx >= 0) [closer] = mainPool.splice(tier1CloseIdx, 1);
    else if (tier2CloseIdx >= 0) [closer] = mainPool.splice(tier2CloseIdx, 1);
  } else if (mainPool.length >= 3 && opts.style !== 'pelicula') {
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

  // Actos 2 y 3 — Reloj Exacto 1-2-3 de Consagrados (1·2·1·3·2·1·2·3·1·2·2·1):
  //   - Máximo 2 Nivel 3 (Consagrado No Famoso / Joya) por Onda (puestos #4 y #8)
  //   - NUNCA dos Nivel 3 seguidos (anti-aburrimiento)
  //   - 0 canales consecutivos repetidos
  const sequenced: typeof mainPool = [opener];
  const remaining = [...mainPool];
  let tier3Used = opener.emotion.consagradoTier === 3 ? 1 : 0;

  const pickByPredicates = (predicates: Array<(it: (typeof mainPool)[number]) => boolean>) => {
    const prev = sequenced[sequenced.length - 1];
    const prevCh = prev?.chKey;
    const prevEmo = prev?.emotion;
    // 1) Óptimo: distinto canal + Resonancia Suave 18D (familia compatible + Δ energía <= 1 + afinidad mood/textura/puentes) + tier del reloj
    if (prevEmo && opts.style === 'musica') {
      for (const pred of predicates) {
        const idx = findBestResonantIndex(
          remaining,
          prevEmo,
          (it) => it.chKey !== prevCh && isSmoothTransition(prevEmo, it.emotion) && pred(it)
        );
        if (idx >= 0) return remaining.splice(idx, 1)[0];
      }
      // 2) Muy bueno: distinto canal + Δ energía <= 1 + afinidad 18D + tier del reloj
      for (const pred of predicates) {
        const idx = findBestResonantIndex(
          remaining,
          prevEmo,
          (it) => it.chKey !== prevCh && Math.abs(prevEmo.energy - it.emotion.energy) <= 1 && pred(it)
        );
        if (idx >= 0) return remaining.splice(idx, 1)[0];
      }
    }
    // 3) Fallback: distinto canal + tier del reloj
    for (const pred of predicates) {
      const idxDiffCh = remaining.findIndex((it) => it.chKey !== prevCh && pred(it));
      if (idxDiffCh >= 0) return remaining.splice(idxDiffCh, 1)[0];
    }
    for (const pred of predicates) {
      const idxAny = remaining.findIndex((it) => pred(it));
      if (idxAny >= 0) return remaining.splice(idxAny, 1)[0];
    }
    const diffCh = remaining.findIndex((it) => it.chKey !== prevCh);
    return remaining.splice(diffCh >= 0 ? diffCh : 0, 1)[0];
  };

  while (remaining.length > 0) {
    const slot = sequenced.length; // 1 = puesto #2, ..., 10 = puesto #11
    if (opts.style === 'musica') {
      const desiredTier = CONSAGRADO_12_CLOCK[slot % CONSAGRADO_12_CLOCK.length];
      const prevWasTier3 = sequenced[sequenced.length - 1]?.emotion.consagradoTier === 3;
      let picked: (typeof mainPool)[number];
      if (desiredTier === 3 && !prevWasTier3 && tier3Used < 2) {
        // Puestos #4 y #8: Joya de Culto (Nivel 3) con mayor Índice de Piel de Gallina; fallback a Nivel 2
        picked = pickByPredicates([
          (it) => it.emotion.consagradoTier === 3 && it.emotion.goosebumpIndex >= 60,
          (it) => it.emotion.consagradoTier === 3,
          (it) => it.emotion.consagradoTier === 2,
          (it) => it.emotion.consagradoTier === 1
        ]);
      } else if (desiredTier === 1) {
        // Ancla de Consagrado Famoso (Nivel 1); fallback a Nivel 2 (evita Nivel 3 en puestos de ancla)
        picked = pickByPredicates([
          (it) => it.emotion.consagradoTier === 1,
          (it) => it.emotion.consagradoTier === 2
        ]);
      } else {
        // Consagrado No Tan Famoso (Nivel 2); fallback a Nivel 1
        picked = pickByPredicates([
          (it) => it.emotion.consagradoTier === 2,
          (it) => it.emotion.consagradoTier === 1
        ]);
      }
      if (picked.emotion.consagradoTier === 3) tier3Used++;
      sequenced.push(picked);
    } else {
      sequenced.push(pickByPredicates([() => true]));
    }
  }
  if (closer) sequenced.push(closer);

  return [...sequenced, ...reserveRest].map((s) => s.video);
}

/**
 * Aplica el Reglamento Profesional DJ V1 (Calidad Técnica Oficial + Apertura #1 VEVO/Oficial +
 * Cierre Memorable #12 + Deduplicación Artista/Canción + Reloj 4-6-2 + 7 Familias + Δ Energía <= 1 +
 * 0 canales/artistas consecutivos + Memoria Viva de Gustos + Ley 13 + Ley 14)
 * de forma síncrona (< 1 ms, US$ 0) sobre cualquier lista de `ScheduleBlock[]`.
 */
export function applyDjRegulationToScheduleBlocks(
  blocks: ScheduleBlock[],
  opts?: { explicitTopic?: string; targetCount?: number }
): ScheduleBlock[] {
  if (!Array.isArray(blocks) || blocks.length <= 2) return blocks;
  const desiredTotal = Math.min(blocks.length, Math.max(4, Number(opts?.targetCount || blocks.length)));

  // Ley 13 — Afinidad Generacional por Edad + Descarte duro de baja calidad técnica
  const cleanTechBlocks = blocks.filter((b) => {
    const ci: any = b.contentItem || {};
    return !LOW_TECH_QUALITY_RE.test(`${ci.title || b.topic || ''} ${ci.channelTitle || ci.channelName || ''}`);
  });
  const techBase = cleanTechBlocks.length >= Math.min(blocks.length, 4) ? cleanTechBlocks : blocks;
  const ageFiltered = techBase.filter((b) => {
    const ci: any = b.contentItem || {};
    return isTrackAgeAppropriateForAutoWave(
      {
        title: String(ci.title || b.topic || ''),
        channelTitle: String(ci.channelTitle || ci.channelName || ''),
        tags: Array.isArray(ci.tags) ? ci.tags : []
      },
      { explicitTopic: opts?.explicitTopic }
    );
  });
  const workingBlocks = ageFiltered.length >= Math.min(techBase.length, 4) ? ageFiltered : techBase;

  const enriched = workingBlocks.map((block, originalIndex) => {
    const ci: any = block.contentItem || {};
    const title = String(ci.title || block.topic || '');
    const channelTitle = String(ci.channelTitle || ci.channelName || '');
    const durationSec = Number(block.durationSec || ci.durationSec || 0);
    const emotion = computeTrackEmotionProfile({
      videoId: String(ci.providerId || ci.id || block.id),
      title,
      channelTitle,
      durationSec,
      viewsCount: Number(ci.viewCount || ci.views || ci.viewsCount || 0),
      likesCount: Number(ci.likesCount || ci.likes || 0),
      tags: Array.isArray(ci.tags) ? ci.tags : [],
      description: String(ci.description || '')
    });
    const sig = extractArtistAndSongSignature(title, channelTitle);
    const isOfficial = isOfficialHighQualityTrack({ title, channelTitle });
    const isVevoOfficial = isVevoOrOfficialVideoTrack({ title, channelTitle });
    const isCloser = isMemorableCloserTrack({ title, channelTitle, durationSec });
    return {
      block,
      chKey: normalizeChannelKey(channelTitle),
      artistKey: sig.artistKey,
      songKey: sig.songKey,
      isOfficial,
      isVevoOfficial,
      isCloser,
      emotion,
      originalIndex
    };
  });

  // Orden base por puntaje emocional + prioridad Oficial HD en empates
  const sortedAll = [...enriched].sort(
    (a, b) =>
      b.emotion.emotionScore - a.emotion.emotionScore ||
      Number(b.isVevoOfficial) - Number(a.isVevoOfficial) ||
      Number(b.isOfficial) - Number(a.isOfficial) ||
      a.originalIndex - b.originalIndex
  );

  // Deduplicación real por Canción (si hay 2 versiones del mismo tema, gana la Oficial HD de mayor puntaje)
  const seenSongs = new Set<string>();
  const dedupedBySong: typeof sortedAll = [];
  const songOverflow: typeof sortedAll = [];
  for (const item of sortedAll) {
    if (item.songKey.length >= 5 && seenSongs.has(item.songKey)) {
      songOverflow.push(item);
      continue;
    }
    if (item.songKey.length >= 5) seenSongs.add(item.songKey);
    dedupedBySong.push(item);
  }

  // Máximo 1 tema por artista en toda la Onda (12 artistas distintos en 12 temas) cuando hay variedad disponible.
  // Si el usuario pidió explícitamente un solo artista (pool con < desiredTotal artistas distintos), se respeta.
  const seenArtists = new Set<string>();
  const uniqueArtistPool: typeof sortedAll = [];
  const artistOverflow: typeof sortedAll = [];
  for (const item of dedupedBySong) {
    if (item.artistKey && item.artistKey !== 'unknown' && seenArtists.has(item.artistKey)) {
      artistOverflow.push(item);
      continue;
    }
    if (item.artistKey && item.artistKey !== 'unknown') seenArtists.add(item.artistKey);
    uniqueArtistPool.push(item);
  }
  const pool =
    uniqueArtistPool.length >= desiredTotal
      ? uniqueArtistPool
      : dedupedBySong.length >= Math.min(desiredTotal, 6)
        ? [...uniqueArtistPool, ...artistOverflow.slice(0, Math.max(0, desiredTotal - uniqueArtistPool.length))]
        : [...dedupedBySong, ...songOverflow.slice(0, Math.max(0, desiredTotal - dedupedBySong.length))];

  const targetLen = Math.min(desiredTotal, pool.length);
  const isYouthExplicit = /\bedad-(16-20|21-30)\b/i.test(String(opts?.explicitTopic || ''));
  const isYouthHit = (it: (typeof pool)[number]) => {
    const ci: any = it.block.contentItem || {};
    const hay = `${ci.title || ''} ${ci.channelTitle || ci.channelName || ''}`;
    const tags: string[] = Array.isArray(ci.tags) ? ci.tags.map((t: any) => String(t).toLowerCase()) : [];
    return (
      it.emotion.sonicFamily === 'urbana' ||
      GENZ_URBAN_POP_RE.test(hay) ||
      tags.some((t) => ['latam-trap', 'trap-argentino', 'latam-urbano', 'urbano-oro', 'jovenes', 'latam-corridos'].includes(t))
    );
  };

  // #1 Apertura: MUY BUENA y Oficial / VEVO (en franjas juveniles 16-30 prioriza hit moderno Oficial/VEVO)
  const openerPredicates: Array<(it: (typeof pool)[number]) => boolean> = [
    ...(isYouthExplicit
      ? [
          (it: (typeof pool)[number]) => isYouthHit(it) && it.emotion.consagradoTier === 1 && it.isVevoOfficial,
          (it: (typeof pool)[number]) => isYouthHit(it) && it.isVevoOfficial,
          (it: (typeof pool)[number]) => isYouthHit(it) && it.isOfficial
        ]
      : []),
    (it) => it.emotion.consagradoTier === 1 && it.isVevoOfficial && it.emotion.emotionScore >= 70,
    (it) => it.emotion.consagradoTier === 1 && it.isVevoOfficial,
    (it) => it.emotion.consagradoTier === 1 && it.isOfficial,
    (it) => it.emotion.consagradoTier === 2 && it.isVevoOfficial,
    (it) => it.emotion.consagradoTier === 2 && it.isOfficial,
    (it) => it.emotion.consagradoTier === 1,
    (it) => it.emotion.consagradoTier === 2
  ];
  let openerIdx = -1;
  for (const pred of openerPredicates) {
    openerIdx = pool.findIndex(pred);
    if (openerIdx >= 0) break;
  }
  if (openerIdx < 0) openerIdx = 0;
  const [opener] = pool.splice(openerIdx, 1);

  // #12 Cierre Memorable (Broche de Oro): Nivel 1 icónico/en vivo/oficial distinto de apertura (canal y artista)
  let closer: (typeof pool)[number] | null = null;
  if (pool.length >= 3 && targetLen >= 4) {
    const diffFromOpener = (it: (typeof pool)[number]) => it.chKey !== opener.chKey && it.artistKey !== opener.artistKey;
    const closerPredicates: Array<(it: (typeof pool)[number]) => boolean> = [
      ...(isYouthExplicit
        ? [
            (it: (typeof pool)[number]) => isYouthHit(it) && it.emotion.consagradoTier === 1 && it.isOfficial && diffFromOpener(it),
            (it: (typeof pool)[number]) => isYouthHit(it) && it.isOfficial && diffFromOpener(it)
          ]
        : []),
      (it) => it.emotion.consagradoTier === 1 && it.isCloser && it.isOfficial && diffFromOpener(it),
      (it) => it.emotion.consagradoTier === 1 && it.isCloser && diffFromOpener(it),
      (it) => it.emotion.consagradoTier === 1 && it.isOfficial && diffFromOpener(it),
      (it) => it.emotion.consagradoTier === 1 && diffFromOpener(it),
      (it) => it.emotion.consagradoTier === 2 && it.isCloser && it.isOfficial && diffFromOpener(it),
      (it) => it.emotion.consagradoTier === 2 && diffFromOpener(it)
    ];
    let closeIdx = -1;
    for (const pred of closerPredicates) {
      closeIdx = pool.findIndex(pred);
      if (closeIdx >= 0) break;
    }
    if (closeIdx >= 0) [closer] = pool.splice(closeIdx, 1);
  }

  const sequenced: typeof pool = [opener];
  let tier3Used = opener.emotion.consagradoTier === 3 ? 1 : 0;
  const middleLimit = closer ? targetLen - 1 : targetLen;

  const pick = (predicates: Array<(it: (typeof pool)[number]) => boolean>, forbidTier3: boolean) => {
    const prev = sequenced[sequenced.length - 1];
    const diffArtistAndCh = (it: (typeof pool)[number]) => it.chKey !== prev.chKey && it.artistKey !== prev.artistKey;
    const allowTier = (it: (typeof pool)[number]) => !forbidTier3 || it.emotion.consagradoTier !== 3;

    // 1) Óptimo: distinto canal/artista + Resonancia Suave 18D (familia compatible + ΔE <= 1 + mood/textura/puentes) + tier + prioridad Oficial HD
    for (const pred of predicates) {
      const i = findBestResonantIndex(
        pool,
        prev.emotion,
        (it) => diffArtistAndCh(it) && allowTier(it) && isSmoothTransition(prev.emotion, it.emotion) && pred(it)
      );
      if (i >= 0) return pool.splice(i, 1)[0];
    }
    // 2) Muy bueno: distinto canal/artista + Δ energía <= 1 + afinidad 18D + tier
    for (const pred of predicates) {
      const i = findBestResonantIndex(
        pool,
        prev.emotion,
        (it) => diffArtistAndCh(it) && allowTier(it) && Math.abs(prev.emotion.energy - it.emotion.energy) <= 1 && pred(it)
      );
      if (i >= 0) return pool.splice(i, 1)[0];
    }
    // 3) Bueno: distinto canal (relaja artista si es playlist de 1 artista) + Resonancia Suave 18D + tier
    for (const pred of predicates) {
      const i = findBestResonantIndex(
        pool,
        prev.emotion,
        (it) => it.chKey !== prev.chKey && allowTier(it) && isSmoothTransition(prev.emotion, it.emotion) && pred(it)
      );
      if (i >= 0) return pool.splice(i, 1)[0];
    }
    // 4) Distinto canal + tier permitido
    for (const pred of predicates) {
      const i = pool.findIndex((it) => it.chKey !== prev.chKey && allowTier(it) && pred(it));
      if (i >= 0) return pool.splice(i, 1)[0];
    }
    // 5) Respetar anti-doble-Nivel-3 incluso en fallback si queda algún Nivel 1/2
    if (forbidTier3) {
      const nonT3Diff = pool.findIndex((it) => it.chKey !== prev.chKey && it.emotion.consagradoTier !== 3);
      if (nonT3Diff >= 0) return pool.splice(nonT3Diff, 1)[0];
      const nonT3Any = pool.findIndex((it) => it.emotion.consagradoTier !== 3);
      if (nonT3Any >= 0) return pool.splice(nonT3Any, 1)[0];
    }
    const diffCh = pool.findIndex((it) => it.chKey !== prev.chKey);
    return pool.splice(diffCh >= 0 ? diffCh : 0, 1)[0];
  };

  while (pool.length > 0 && sequenced.length < middleLimit) {
    const slot = sequenced.length;
    const desiredTier = CONSAGRADO_12_CLOCK[slot % CONSAGRADO_12_CLOCK.length];
    const prevWasTier3 = sequenced[sequenced.length - 1]?.emotion.consagradoTier === 3;
    let chosen: (typeof pool)[number];
    if (desiredTier === 3 && !prevWasTier3 && tier3Used < 2) {
      chosen = pick(
        [
          (it) => it.emotion.consagradoTier === 3 && it.isOfficial && it.emotion.goosebumpIndex >= 60,
          (it) => it.emotion.consagradoTier === 3 && it.isOfficial,
          (it) => it.emotion.consagradoTier === 3 && it.emotion.goosebumpIndex >= 60,
          (it) => it.emotion.consagradoTier === 3,
          (it) => it.emotion.consagradoTier === 2 && it.isOfficial,
          (it) => it.emotion.consagradoTier === 2,
          (it) => it.emotion.consagradoTier === 1 && it.isOfficial,
          (it) => it.emotion.consagradoTier === 1
        ],
        false
      );
    } else if (desiredTier === 1) {
      chosen = pick(
        [
          (it) => it.emotion.consagradoTier === 1 && it.isOfficial,
          (it) => it.emotion.consagradoTier === 1,
          (it) => it.emotion.consagradoTier === 2 && it.isOfficial,
          (it) => it.emotion.consagradoTier === 2
        ],
        prevWasTier3
      );
    } else {
      chosen = pick(
        [
          (it) => it.emotion.consagradoTier === 2 && it.isOfficial,
          (it) => it.emotion.consagradoTier === 2,
          (it) => it.emotion.consagradoTier === 1 && it.isOfficial,
          (it) => it.emotion.consagradoTier === 1
        ],
        prevWasTier3
      );
    }
    if (chosen.emotion.consagradoTier === 3) tier3Used++;
    sequenced.push(chosen);
  }
  if (closer) sequenced.push(closer);

  let offsetSec = 0;
  return sequenced.map((item, idx) => {
    const dur = Math.max(60, Number(item.block.durationSec || 240));
    const nextBlk: ScheduleBlock = {
      ...item.block,
      position: idx,
      startOffsetSec: offsetSec,
      role: idx === 0 ? 'apertura' : idx === sequenced.length - 1 ? 'cierre' : item.block.role || 'desarrollo'
    };
    offsetSec += dur;
    return nextBlk;
  });
}
