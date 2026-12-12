/**
 * ATLAS UNIFIED SEMANTIC ROUTER V2 (US$ 0 · 0 IA · 100 % puro y testeable)
 *
 * ÚNICA FUENTE DE VERDAD SEMÁNTICA para Inicio (`Home.tsx`) y Mi Señal / Studio (`PlayerControlsDrawer.tsx`).
 * Resuelve cualquier frase hablada o escrita aplicando JERARQUÍA ESTRICTA DE ESPECIFICIDAD
 * (de lo más específico a lo más general — nunca un género genérico pisa una sub-bóveda exacta):
 *
 *   Nivel 1: Comandos exactos de noticias de hoy / DJ Puente / onda sorpresa sin tema
 *   Nivel 2: Saltos Inteligentes (energía, década, país, historia del tema actual)
 *   Nivel 3: Sub-bóvedas exactas multi-palabra (cumbia villera, cumbia santafesina, cine diamante,
 *            música diamante/platino/oro, trap argentino, urbano oro, cuarteto, joyas ocultas)
 *   Nivel 4: Géneros curados de 1 palabra (cumbia, tango, folklore, jazz, blues, soul, bossa, bolero, etc.)
 *   Nivel 5: Entidad / artista / canción / subgénero abierto (León Gieco, Fito Páez, Despacito, Rap Urbano)
 */

export interface UnifiedVaultSpec {
  id: string;
  label: string;
  tag: string;
  maxOffset: number;
  minDurSec?: number;
  isMusic: boolean;
}

export type UnifiedSmartJump =
  | { kind: 'energy'; direction: 'up' | 'down' }
  | { kind: 'time_jump'; decadeTag: string; decadeLabel: string }
  | { kind: 'country_jump'; countryTag: string; countryLabel: string; flag: string }
  | { kind: 'story' };

export type AtlasUnifiedRoute =
  | { kind: 'news_latest' }
  | { kind: 'dj_bridge' }
  | { kind: 'smart_jump'; jump: UnifiedSmartJump }
  | { kind: 'exact_vault'; vault: UnifiedVaultSpec }
  | { kind: 'genre_vault'; theme: string; label: string }
  | {
      kind: 'direct_topic';
      topic: string;
      style: 'musica' | 'pelicula' | 'documental' | 'noticias' | 'general';
    }
  | { kind: 'passthrough' };

export interface NormalizedUtterance {
  raw: string;
  norm: string;
  cleanTopic: string;
  cleanTopicNorm: string;
  isQuestion: boolean;
  wantsNewWave: boolean;
}

export function normalizePlain(s: string): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Corrector fonético instantáneo (US$ 0 · 0 IA) para errores típicos del micrófono / dictado por voz
 * en nombres de artistas icónicos (ej. "fito paes" -> "Fito Páez", "mercede sosa" -> "Mercedes Sosa").
 */
const VOICE_ARTIST_TYPO_RULES: Array<[RegExp, string]> = [
  [/\bfito\s+pa[eé]s\b/gi, 'Fito Páez'],
  [/\bmercede\s+sosa\b|\bmercedes\s+sossa\b/gi, 'Mercedes Sosa'],
  [/\bcharl[iy]\s+gar[cs][ií]a\b/gi, 'Charly García'],
  [/\ble[oó]n\s+(?:gieko|yieco|jeco|giecco)\b/gi, 'León Gieco'],
  [/\bgustavo\s+(?:ceratti|serati|seratti)\b/gi, 'Gustavo Cerati'],
  [/\b(?:ceratti|serati|seratti)\b/gi, 'Cerati'],
  [/\b(?:espinetta|espineta|spineta)\b/gi, 'Spinetta'],
  [/\bastor\s+piaz+ol+a\b/gi, 'Astor Piazzolla'],
  [/\bpiaz+ola\b/gi, 'Piazzolla'],
  [/\bcarlos\s+gardel+\b/gi, 'Carlos Gardel'],
  [/\ban[ií]bal\s+troylo\b/gi, 'Aníbal Troilo'],
  [/\bosvaldo\s+puglise\b/gi, 'Osvaldo Pugliese'],
  [/\bata[uh]?alpa\s+yupan[qk]i\b/gi, 'Atahualpa Yupanqui'],
  [/\bhoracio\s+guaran[ií]\b/gi, 'Horacio Guarany'],
  [/\bh[eé]ctor\s+(?:la\s*voe|laboe)\b/gi, 'Héctor Lavoe'],
  [/\brub[eé]n\s+(?:blade|blay)\b/gi, 'Rubén Blades'],
  [/\bwill?[iy]\s+col[oó]n\b/gi, 'Willie Colón'],
  [/\bselia\s+cruz\b/gi, 'Celia Cruz'],
  [/\blos\s+palmera\b/gi, 'Los Palmeras'],
  [/\bleo\s+matioli\b/gi, 'Leo Mattioli'],
  [/\bla\s+mona\s+jim[eé]nes\b/gi, 'La Mona Jiménez'],
  [/\bsui\s*generis\b/gi, 'Sui Generis'],
  [/\bser[uú]\s+gir[aá]n\b/gi, 'Serú Girán'],
  [/\bjoaqu[ií]n\s+sabinas?\b/gi, 'Joaquín Sabina'],
  [/\bjoan\s+manuel\s+serra\b/gi, 'Joan Manuel Serrat'],
  [/\bcaetano\s+velozo\b/gi, 'Caetano Veloso'],
  [/\btom\s+(?:yobim|jobin)\b/gi, 'Tom Jobim'],
  [/\bbob\s+(?:marlei|marly)\b/gi, 'Bob Marley'],
  [/\b(?:los\s+)?bitles\b/gi, 'The Beatles'],
  [/\brol+ing\s+(?:stons|estons|stone)\b/gi, 'Rolling Stones'],
  [/\bpin[ck]?\s+floy[dt]?\b/gi, 'Pink Floyd'],
  [/\bled\s+(?:cepelin|zepelin)\b/gi, 'Led Zeppelin'],
  [/\bdavid\s+(?:bowi|bawi)\b/gi, 'David Bowie'],
  [/\bfran\s+sinatra\b/gi, 'Frank Sinatra'],
  [/\bluis\s+migel\b/gi, 'Luis Miguel'],
  [/\bchavela\s+bargas\b/gi, 'Chavela Vargas'],
  [/\bchango\s+spasi[uo]k?\b/gi, 'Chango Spasiuk'],
  [/\bla\s+sole\b/gi, 'Soledad Pastorutti'],
  [/\brob+i+e?\s+williams?\b/gi, 'Robbie Williams']
];

export function correctVoiceArtistTypos(input: string): string {
  let out = String(input || '');
  for (const [re, replacement] of VOICE_ARTIST_TYPO_RULES) {
    out = out.replace(re, replacement);
  }
  return out;
}

/**
 * Normalizador único de comandos hablados/escritos en todo YOUAPP.
 * Limpia muletillas ("tirame una onda de", "armame una señal nueva de", "poneme música de")
 * UNA SOLA VEZ para que ningún buscador vuelva a buscar "onda" o "señal" literal.
 */
export function normalizeAtlasUtterance(rawInput: string): NormalizedUtterance {
  const raw = correctVoiceArtistTypos(String(rawInput || '').trim());
  const norm = normalizePlain(raw);
  const isQuestion =
    /[?¿]/.test(raw) ||
    /^(que es|quien es|quien fue|como se|por que|cuando fue|donde queda|cuanto|explicame|decime que|sabes)\b/.test(
      norm
    );

  const wantsNewWave =
    /\b(armame|arma|armar|arme|haceme|hace|hacer|hazme|haz|creame|crea|crear|generame|genera|lanzame|lanza|tirame|tira|traeme|trae|poneme|ponme|pone|poner|quiero|dame|abrime|abri|abrir)\s+(una?\s+|unas?\s+)?(nueva\s+|nuevo\s+|nuevas\s+)?(onda|ondas|onde|senal|senales|canal|radio|lista|boveda)(\s+nueva|\s+nuevo)?\b/.test(
      norm
    ) ||
    /\b(nueva\s+(onda|onde|senal|radio|lista)|(onda|onde|senal|radio|lista)\s+nueva)\b/.test(norm) ||
    /^(una?\s+)?(onda|onde|senal)\s+(de|con|sobre)\s+\S+/.test(norm);

  const cleanTopic = raw
    .replace(/^(hola\s+atlas[,.\s]*|atlas[,.\s]*|che\s+atlas[,.\s]*|oye\s+atlas[,.\s]*)/i, '')
    .replace(
      /^(armame|arm[aá]|armar|arme|haceme|hac[eé]|hacer|hazme|haz|tirame|tir[aá]|traeme|trae|lanzame|lanz[aá]|generame|gener[aá]|poneme|ponme|pon[eé]|poner|quiero\s+ver|quiero\s+escuchar|quiero|buscame|busca|dame|pasame|creame|cre[aá]|crear|mostrame|abrime|abr[ií]|abrir)\s+/i,
      ''
    )
    .replace(
      /^(una?\s+|unas?\s+)?(nueva\s+|nuevo\s+|nuevas\s+)?(ondas?|onde|se[ñn]al(?:es)?|lista|canal|radio|b[oó]veda)(\s+nueva|\s+nuevo|\s+nuevas)?(\s+(de|con|sobre))?\s+/i,
      ''
    )
    .replace(/^(m[uú]sica\s+de|canciones\s+de|temas\s+de|videos\s+de|algo\s+de|un\s+poco\s+de|una\s+nueva\s+de|nueva\s+de)\s+/i, '')
    .replace(/\s+(por\s+favor|ahora|ya)$/i, '')
    .trim();

  const cleanTopicNorm = normalizePlain(cleanTopic);

  return {
    raw,
    norm,
    cleanTopic,
    cleanTopicNorm,
    isQuestion,
    wantsNewWave
  };
}

const COUNTRY_JUMP_MAP: Array<{ re: RegExp; tag: string; label: string; flag: string }> = [
  { re: /\b(argentina|argentin[oa]s?)\b/i, tag: 'pais:argentina', label: 'Argentina', flag: '🇦🇷' },
  { re: /\b(brasil|brasile[ñn][oa]s?)\b/i, tag: 'pais:brasil', label: 'Brasil', flag: '🇧🇷' },
  { re: /\b(francia|franc[eé]s(?:a|es)?)\b/i, tag: 'pais:francia', label: 'Francia', flag: '🇫🇷' },
  { re: /\b(japon|japon[eé]s(?:a|es)?)\b/i, tag: 'pais:japon', label: 'Japón', flag: '🇯🇵' },
  { re: /\b(italia|italian[oa]s?)\b/i, tag: 'pais:italia', label: 'Italia', flag: '🇮🇹' },
  { re: /\b(espana|espanol(?:a|es)?)\b/i, tag: 'pais:espana', label: 'España', flag: '🇪🇸' },
  { re: /\b(mexico|mexican[oa]s?)\b/i, tag: 'pais:mexico', label: 'México', flag: '🇲🇽' },
  { re: /\b(inglaterra|reino unido|britanic[oa]s?|uk)\b/i, tag: 'pais:uk', label: 'Reino Unido', flag: '🇬🇧' },
  { re: /\b(estados unidos|eeuu|usa|norteamerican[oa]s?)\b/i, tag: 'pais:usa', label: 'EE.UU.', flag: '🇺🇸' },
  { re: /\b(colombia|colombian[oa]s?)\b/i, tag: 'pais:colombia', label: 'Colombia', flag: '🇨🇴' },
  { re: /\b(uruguay|uruguay[oa]s?)\b/i, tag: 'pais:uruguay', label: 'Uruguay', flag: '🇺🇾' },
  { re: /\b(peru|peruan[oa]s?)\b/i, tag: 'pais:peru', label: 'Perú', flag: '🇵🇪' },
  { re: /\b(cuba|cuban[oa]s?)\b/i, tag: 'pais:cuba', label: 'Cuba', flag: '🇨🇺' },
  { re: /\b(jamaica|jamaican[oa]s?)\b/i, tag: 'pais:jamaica', label: 'Jamaica', flag: '🇯🇲' },
  { re: /\b(alemania|aleman(?:a|es)?)\b/i, tag: 'pais:alemania', label: 'Alemania', flag: '🇩🇪' },
  { re: /\b(chile|chilen[oa]s?)\b/i, tag: 'pais:chile', label: 'Chile', flag: '🇨🇱' }
];

// NIVEL 3: Tabla declarativa de Sub-Bóvedas Exactas (orden estrictamente de más específico a menos específico)
const EXACT_VAULT_RULES: Array<{ test: (s: string) => boolean; vault: UnifiedVaultSpec }> = [
  // Cine primero (nunca confundir Cine Diamante/Oro con Música)
  {
    test: (s) => /\b(cine|pelicula|peliculas)\b/.test(s) && /\bdiamante\b/.test(s),
    vault: { id: 'cine-diamante', label: 'Cine Diamante', tag: 'cine-diamante', maxOffset: 480, minDurSec: 3600, isMusic: false }
  },
  {
    test: (s) => /\b(cine|pelicula|peliculas)\b/.test(s) && /\boro\b/.test(s),
    vault: { id: 'cine-oro', label: 'Cine Oro', tag: 'cine-oro', maxOffset: 2600, minDurSec: 3600, isMusic: false }
  },
  {
    test: (s) => /^(documental|documentales)$/.test(s),
    vault: { id: 'documentales', label: 'Documentales', tag: 'documental', maxOffset: 450, minDurSec: 1200, isMusic: false }
  },
  // Subgéneros exactos de Cumbia (SIEMPRE antes del género genérico "cumbia")
  {
    test: (s) => /\bcumbia\s+villera\b/.test(s),
    vault: { id: 'cumbia-villera', label: 'Cumbia Villera', tag: 'cumbia-villera', maxOffset: 0, isMusic: true }
  },
  {
    test: (s) => /\bcumbia\s+santafesina\b/.test(s),
    vault: { id: 'cumbia-santafesina', label: 'Cumbia Santafesina', tag: 'cumbia-santafesina', maxOffset: 0, isMusic: true }
  },
  {
    test: (s) => /\bcumbia\s+colombiana\b/.test(s),
    vault: { id: 'cumbia-colombiana', label: 'Cumbia Colombiana', tag: 'cumbia-colombiana', maxOffset: 0, isMusic: true }
  },
  {
    test: (s) => /\bcumbia\s+chicha\b/.test(s),
    vault: { id: 'cumbia-chicha', label: 'Cumbia Chicha', tag: 'cumbia-chicha', maxOffset: 0, isMusic: true }
  },
  // Cuarteto, Trap y Urbano Oro (sin atrapar "rap urbano", que va a búsqueda pura de Rap/Hip-Hop)
  {
    test: (s) => /\bcuarteto\b/.test(s) && s.split(' ').length <= 4,
    vault: { id: 'cuarteto', label: 'Cuarteto Cordobés', tag: 'cuarteto-cordobes', maxOffset: 0, isMusic: true }
  },
  {
    test: (s) => /\btrap\b/.test(s) && !/\brap\b/.test(s) && s.split(' ').length <= 4,
    vault: { id: 'trap', label: 'Trap Argentino', tag: 'trap-argentino', maxOffset: 0, isMusic: true }
  },
  {
    test: (s) => /\b(urbano\s+oro|musica\s+urbana|urbano|urbana)\b/.test(s) && !/\brap\b/.test(s) && s.split(' ').length <= 4,
    vault: { id: 'urbano', label: 'Urbano Oro', tag: 'urbano-oro', maxOffset: 0, isMusic: true }
  },
  // Élite Musical (Diamante / Platino / Oro / Joyas)
  {
    test: (s) => /\bdiamante\b/.test(s) && s.split(' ').length <= 3,
    vault: { id: 'diamante', label: 'Música Diamante', tag: 'indice:diamante', maxOffset: 4000, isMusic: true }
  },
  {
    test: (s) => /\bplatino\b/.test(s) && s.split(' ').length <= 3,
    vault: { id: 'platino', label: 'Música Platino', tag: 'musica-platino', maxOffset: 8500, isMusic: true }
  },
  {
    test: (s) => /\boro\b/.test(s) && s.split(' ').length <= 3,
    vault: { id: 'oro', label: 'Música Oro', tag: 'musica-oro', maxOffset: 14000, isMusic: true }
  },
  {
    test: (s) => /\b(joya|joyas)\b/.test(s) && s.split(' ').length <= 3,
    vault: { id: 'joyas', label: 'Joyas Ocultas', tag: 'joya-oculta', maxOffset: 16500, isMusic: true }
  }
];

// NIVEL 4: Géneros curados de Disquería (solo si el topic limpio coincide exactamente con el género)
const BROAD_GENRE_VAULTS: Array<{ re: RegExp; theme: string; label: string }> = [
  { re: /^(rock nacional|rock argentino)$/, theme: 'rock nacional', label: 'Rock Nacional' },
  { re: /^(rock latino|rock en espanol)$/, theme: 'rock latino', label: 'Rock Latino' },
  { re: /^(cumbia|cumbias)$/, theme: 'cumbia', label: 'Cumbia' },
  { re: /^(tango|tangos|tango argentino|milonga)$/, theme: 'tango', label: 'Tango' },
  { re: /^(folklore|folclore|chamame|zamba|chacarera)$/, theme: 'folklore', label: 'Folklore' },
  { re: /^(bolero|boleros)$/, theme: 'bolero', label: 'Boleros' },
  { re: /^(bossa|bossa nova|samba|mpb)$/, theme: 'bossa', label: 'Brasil · Bossa & MPB' },
  { re: /^(jazz)$/, theme: 'jazz', label: 'Jazz' },
  { re: /^(blues)$/, theme: 'blues', label: 'Blues' },
  { re: /^(soul|funk|rare groove)$/, theme: 'soul', label: 'Soul & Funk' },
  { re: /^(reggae|dub)$/, theme: 'reggae', label: 'Reggae & Dub' },
  { re: /^(salsa|bachata)$/, theme: 'salsa', label: 'Salsa & Bachata' },
  { re: /^(flamenco)$/, theme: 'flamenco', label: 'Flamenco' },
  { re: /^(clasica|musica clasica|piano clasico)$/, theme: 'clasica', label: 'Música Clásica' },
  { re: /^(city pop)$/, theme: 'city pop', label: 'City Pop' },
  { re: /^(afrobeat)$/, theme: 'afrobeat', label: 'Afrobeat' },
  { re: /^(balada|baladas)$/, theme: 'balada', label: 'Baladas' },
  { re: /^(ranchera|rancheras|mariachi)$/, theme: 'ranchera', label: 'Rancheras & Mariachi' }
];

function inferDecadeFromTitle(title?: string): number {
  const m = String(title || '').match(/\b(19[5-9]\d|20[0-2]\d)\b/);
  if (m) return Math.floor(Number(m[1]) / 10) * 10;
  return 1990;
}

function resolveSmartJump(u: NormalizedUtterance, currentTrackTitle?: string): UnifiedSmartJump | null {
  const low = u.norm;

  if (
    /\b(contame la historia|historia de este tema|historia de esta cancion|de que trata esta cancion|quien canta esto|datos de este tema|contame sobre este tema)\b/.test(
      low
    )
  ) {
    return { kind: 'story' };
  }

  if (
    /\b(mas tranqui|mas tranquilo|mas suave|baja un cambio|bajar un cambio|algo mas lento|mas lento|mas relajado|mas calmo|algo tranqui|baja la energia|menos energia|modo tranqui)\b/.test(
      low
    )
  ) {
    return { kind: 'energy', direction: 'down' };
  }
  if (
    /\b(mas arriba|subi la energia|subir la energia|mas ritmo|mas energia|mas fiesta|mas rapido|dale gas|mas movido|algo movido|mas alegre|para bailar|levantame)\b/.test(
      low
    )
  ) {
    return { kind: 'energy', direction: 'up' };
  }

  const explicitDecadeMatch = low.match(
    /\b(?:llevame|vamos|salta|saltar|ir|pasame|algo|musica|onda|mas)?\s*(?:a\s+)?(?:los\s+)?(50|60|70|80|90|1950|1960|1970|1980|1990|2000|2010|2020)s?\b/
  );
  if (
    explicitDecadeMatch &&
    /\b(llevame|vamos|salta|saltar|atras|adelante|a los|decada|epoca|anos|mas viejo|mas nuevo)\b/.test(low)
  ) {
    const rawNum = Number(explicitDecadeMatch[1]);
    const decadeNum = rawNum < 100 ? (rawNum >= 50 ? 1900 + rawNum : 2000 + rawNum) : rawNum;
    const clamped = Math.max(1950, Math.min(2020, Math.floor(decadeNum / 10) * 10));
    return {
      kind: 'time_jump',
      decadeTag: `decade-${clamped}s`,
      decadeLabel: `Años ${clamped >= 2000 ? clamped : String(clamped).slice(2)}s`
    };
  }

  const relativeYearsMatch = low.match(/\b(\d{1,2})\s+anos\s+(atras|antes|adelante|despues)\b/);
  if (relativeYearsMatch) {
    const delta =
      Number(relativeYearsMatch[1]) *
      (relativeYearsMatch[2] === 'atras' || relativeYearsMatch[2] === 'antes' ? -1 : 1);
    const baseDecade = inferDecadeFromTitle(currentTrackTitle);
    const target = Math.max(1950, Math.min(2020, Math.floor((baseDecade + delta) / 10) * 10));
    return {
      kind: 'time_jump',
      decadeTag: `decade-${target}s`,
      decadeLabel: `Años ${target >= 2000 ? target : String(target).slice(2)}s`
    };
  }

  if (/\b(mas viejo|mas antiguo|volver atras en el tiempo|epoca anterior|retroceder)\b/.test(low)) {
    const baseDecade = inferDecadeFromTitle(currentTrackTitle);
    const target = Math.max(1950, baseDecade - 20);
    return {
      kind: 'time_jump',
      decadeTag: `decade-${target}s`,
      decadeLabel: `Años ${target >= 2000 ? target : String(target).slice(2)}s`
    };
  }
  if (/\b(mas nuevo|mas actual|mas moderno|musica actual|algo de hoy)\b/.test(low)) {
    return { kind: 'time_jump', decadeTag: 'decade-2020s', decadeLabel: 'Años 2020s' };
  }

  // Salto de país SOLO cuando la frase pide explícitamente viajar a un país ("cómo suena esto en Japón", "llevame a Brasil")
  // Nunca interceptar subgéneros como "cumbia colombiana" o "rock argentino" (que se resuelven en Nivel 3/4)
  if (
    !/\b(cumbia|rock|tango|folklore|trap|cuarteto|rap|salsa|bolero|jazz|blues|noticias?)\b/.test(low) &&
    /\b(como suena|en otro pais|llevame a|vamos a|viajemos a|salta a|pasame esto a|algo asi en|algo asi de|algo parecido en|musica de)\b/.test(
      low
    )
  ) {
    for (const c of COUNTRY_JUMP_MAP) {
      if (c.re.test(low)) {
        return { kind: 'country_jump', countryTag: c.tag, countryLabel: c.label, flag: c.flag };
      }
    }
  }

  return null;
}

export function inferMediaStyle(cleanTopicNorm: string, fullNorm: string): 'musica' | 'pelicula' | 'documental' | 'noticias' | 'general' {
  const hay = `${cleanTopicNorm} ${fullNorm}`;
  if (/\b(pelicula|peliculas|cine|film|thriller|suspenso|comedia)\b/.test(hay)) return 'pelicula';
  if (/\b(documental|documentales|historia de|biografia|universo|naturaleza)\b/.test(hay)) return 'documental';
  if (/\b(noticia|noticias|noticiero|informativo|actualidad|ultimo momento|ultimas noticias)\b/.test(hay)) return 'noticias';
  if (
    /\b(musica|rock|recital|recitales|cancion|canciones|cumbia|cuarteto|salsa|bachata|reggaeton|regueton|trap|rap|hip hop|urbano|urbana|funk|disco|soul|reggae|dub|ska|pop|metal|punk|indie|electronica|techno|house|balada|bolero|ranchera|mariachi|chamame|zamba|chacarera|samba|bossa|mpb|flamenco|fado|country|gospel|opera|clasica|chanson|kpop|city pop|afrobeat|piano|guitarra|tango|folklore|folclore|jazz|blues|leon gieco|fito paez|rolling stones|soda stereo|charly garcia|spinetta|mercedes sosa|queen|beatles|pink floyd|despacito|rosana|roxana)\b/.test(
      hay
    )
  ) {
    return 'musica';
  }
  return 'general';
}

/**
 * Enrutador Semántico Unificado de ATLAS.
 * Devuelve la acción canónica exacta o `{ kind: 'passthrough' }` si es una consulta conversacional/utilitaria.
 */
export function resolveAtlasUnifiedRoute(
  rawInput: string,
  options?: { context?: 'home' | 'player'; currentTrackTitle?: string }
): AtlasUnifiedRoute {
  const u = normalizeAtlasUtterance(rawInput);
  if (!u.norm) return { kind: 'passthrough' };

  // Si es una pregunta pura ("¿qué es el jazz?", "¿cómo está el clima?") o saludo, no interceptar
  if (
    u.isQuestion ||
    /^(hola|buen dia|buenos dias|buenas|chau|adios|gracias|ayuda|como estas|que hora es|la hora|clima|tiempo|mi agenda|ver agenda)\b/.test(
      u.norm
    )
  ) {
    return { kind: 'passthrough' };
  }

  // NIVEL 1A: Noticias de hoy / Noticiero geo-localizado
  if (
    /^(resumen de noticias|ultimas noticias|noticias ultimas|noticias de hoy|noticias hoy|noticias en vivo|noticias ahora|noticiero|informativo|noticias argentina|ultimo momento)$/.test(
      u.cleanTopicNorm || u.norm
    ) ||
    /\b(resumen de noticias|ultimas noticias|noticias de hoy|noticias en vivo|noticias ahora|noticiero)\b/.test(u.norm)
  ) {
    return { kind: 'news_latest' };
  }

  // NIVEL 1B: DJ Puente de Generaciones / "tirame una onda" sin tema concreto
  if (
    /\b(dj|dj general|puente de generaciones|decadas|poneme musica para mi edad)\b/.test(u.norm) ||
    /^(hola atlas |atlas )?(armame|arma|haceme|hace|hazme|haz|tirame|tira|traeme|trae|lanzame|lanza|dame|poneme|pone|quiero)?\s*(una?\s+)?(nueva\s+)?(onda|onde|senal)(\s+nueva)?(\s+por favor)?$/.test(
      u.norm
    )
  ) {
    return { kind: 'dj_bridge' };
  }

  // NIVEL 2: Saltos Inteligentes (energía, década, país, historia del tema actual)
  const jump = resolveSmartJump(u, options?.currentTrackTitle);
  if (jump) {
    if (jump.kind === 'story' && options?.context !== 'player') {
      return { kind: 'passthrough' };
    }
    return { kind: 'smart_jump', jump };
  }

  const topicKey = u.cleanTopicNorm || u.norm;

  // NIVEL 3: Sub-Bóvedas Exactas multi-palabra (SIEMPRE ganan sobre 1 palabra)
  for (const rule of EXACT_VAULT_RULES) {
    if (rule.test(topicKey)) {
      return { kind: 'exact_vault', vault: rule.vault };
    }
  }

  // NIVEL 4: Géneros curados de 1 palabra (SOLO si topicKey coincide entero, sin artistas ni calificadores)
  for (const g of BROAD_GENRE_VAULTS) {
    if (g.re.test(topicKey)) {
      return { kind: 'genre_vault', theme: g.theme, label: g.label };
    }
  }

  // NIVEL 5: Tema directo / Artista / Canción / Multi-artista / Clima musical
  const wordCount = topicKey.split(' ').filter(Boolean).length;
  const hasExplicitMediaCue =
    u.wantsNewWave ||
    /\b(musica|temas|canciones|playlist|mix|onda|senal|radio|escuchar|poneme|pone|dame|tirame|armame|haceme|hazme|pelicula|peliculas|cine|documental|documentales)\b/.test(
      u.norm
    );
  const looksLikeMultiArtistList =
    /(?:,|\s+\by\b\s+|\s+\be\b\s+|\s*&\s*)/i.test(rawInput) &&
    wordCount >= 3 &&
    wordCount <= 12 &&
    !/\b(clima|pronostico|temperatura|como llegar|agendame|recordame|alarma|temporizador|apagate|charlar|hablemos)\b/.test(
      u.norm
    );
  const isUtilityOrNav =
    /\b(onda viva|ondas vivas|ver ondas|abrir ondas|ver senales|las 100 senales|youmusic|mitv|reels|lecturas|donde deje|retomar|continuar viendo|pronostico|temperatura|como llegar|agendame|recordame|alarma|temporizador|apagate|modo radio|locutor|charlar|hablemos)\b/.test(
      u.norm
    ) ||
    (!hasExplicitMediaCue && /\b(lluvia|llover|ruta)\b/.test(u.norm));
  const looksLikeMediaDecadeOrMood =
    wordCount >= 3 &&
    wordCount <= 8 &&
    (/\b(musica|rock|clasicos|exitos|canciones|temas|peliculas|cine|documental|documentales|futbol|salsa|cumbia|folklore|tango|jazz|blues|boleros)\b/.test(
      u.norm
    ) ||
      /\bde los (50|60|70|80|90|2000)s?\b/.test(u.norm)) &&
    !/\b(parecido a|recomendame|sugerime|estoy|tengo|me siento|necesito)\b/.test(u.norm);
  if (
    !isUtilityOrNav &&
    topicKey.length >= 2 &&
    (u.wantsNewWave ||
      looksLikeMultiArtistList ||
      looksLikeMediaDecadeOrMood ||
      (wordCount >= 1 && wordCount <= 5 && !/\b(parecido a|para un dia|recomendame|sugerime|estoy|tengo|me siento|necesito)\b/.test(u.norm)))
  ) {
    const cleanFinalTopic = u.cleanTopic || u.raw;
    const style = inferMediaStyle(topicKey, u.norm);
    return {
      kind: 'direct_topic',
      topic: cleanFinalTopic,
      style
    };
  }

  return { kind: 'passthrough' };
}
