/**
 * ATLAS ARTIST LINER NOTES V1 — «Radio con Alma» (US$ 0)
 *
 * Muestra una micro-historia editorial de 1 línea sobre el artista o escena que suena:
 * 1) Enciclopedia instantánea (0 ms) de leyendas y sellos de culto curados por expertos (FIP/NTS/KEXP).
 * 2) Respaldo automático y gratuito vía Wikipedia REST API (es → en), cacheado 7 días en localStorage.
 */

export interface ArtistLinerNote {
  artist: string;
  note: string;
  source: 'curated' | 'wikipedia';
}

const WIKI_CACHE_KEY = 'youapp_atlas_liner_notes_wiki_v1';
const WIKI_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const CURATED_LINER_NOTES: Array<{ re: RegExp; artist: string; note: string }> = [
  { re: /\betta\s+james\b/i, artist: 'Etta James', note: 'Voz inmortal de Chess Records (Chicago) — puente entre el blues crudo, el soul sureño y el jazz vocal.' },
  { re: /\bmulatu\s+astatke\b/i, artist: 'Mulatu Astatke', note: 'Padre del Ethio-Jazz (Adís Abeba, años 60-70) — vibráfono hipnótico y escalas etíopes con jazz latino.' },
  { re: /\bhailu\s+mergia\b/i, artist: 'Hailu Mergia', note: 'Tecladista y acordeonista etíope de culto redescubierto tras décadas manejando taxi en Washington D.C.' },
  { re: /\balice\s+coltrane\b/i, artist: 'Alice Coltrane', note: 'Pionera del Spiritual Jazz — arpa, órgano y misticismo en el sello Impulse! Records.' },
  { re: /\bpharoah\s+sanders\b/i, artist: 'Pharoah Sanders', note: 'Saxo tenor espiritual discípulo de John Coltrane — pura energía cósmica y calidez acústica.' },
  { re: /\bcortex\b/i, artist: 'Cortex', note: 'Grupo francés de Jazz-Funk de culto (1975) — «Troupeau Bleu» es uno de los vinilos más sampleados del mundo.' },
  { re: /\bw\.?i\.?t\.?c\.?h\.?\b|amanaz/i, artist: 'Zamrock', note: 'Psicodelia africana nacida en Zambia en los años 70 — guitarras fuzz con pulso tribal único.' },
  { re: /\bcan\b|neu!|harmonia/i, artist: 'Krautrock', note: 'Vanguardia alemana de los 70 — ritmo motorik hipnótico que cambió la electrónica y el rock moderno.' },
  { re: /\balt[ıi]n\s+g[uü]n|erkin\s+koray|selda\s+ba[gğ]can/i, artist: 'Anatolian Rock', note: 'Psicodelia turca con saz eléctrico — fusión explosiva entre folklore de Anatolia y funk setentoso.' },
  { re: /\btinariwen|mdou\s+moctar|bombino|ali\s+farka/i, artist: 'Blues del Sahara', note: 'Guitarras hipnóticas tuareg del desierto del Sahara — trance eléctrico con raíz ancestral.' },
  { re: /\bhiroshi\s+yoshimura|midori\s+takada|ryuichi\s+sakamoto/i, artist: 'Japanese Ambient', note: 'Minimalismo sonoro japonés — arquitectura de calma, resonancia y belleza orgánica.' },
  { re: /\btatsuro\s+yamashita|mariya\s+takeuchi|taeko\s+onuki|anri\b/i, artist: 'City Pop Japón', note: 'Pop sofisticado de Tokio (años 80) — producción cristalina con arreglos de funk, jazz y boogie.' },
  { re: /\bcymande|rotary\s+connection|shuggie\s+otis|darondo|labi\s+siffre/i, artist: 'Rare Groove', note: 'Joya de coleccionistas de vinilo — funk y soul olvidado de los 70 rescatado por DJs de Londres.' },
  { re: /\bbohren\b/i, artist: 'Bohren & der Club of Gore', note: 'Referentes del Dark Jazz alemán — tempo nocturno, saxo lento y atmósfera de cine negro.' },
  { re: /\bdjango\s+reinhardt|tchavolo\s+schmitt/i, artist: 'Jazz Manouche', note: 'Swing gitano europeo nacido en París — virtuosismo acústico de guitarras sin igual.' },
  { re: /\blos\s+mirlos|juaneco|los\s+destellos/i, artist: 'Chicha Peruana', note: 'Cumbia amazónica de Perú con guitarras eléctricas psicodélicas y espíritu festivo de selva.' },
  { re: /\beduardo\s+mateo|rub[eé]n\s+rada|hugo\s+fattoruso|opa\b/i, artist: 'Candombe Beat', note: 'Tesoro rioplatense de Uruguay — fusión irrepetible de tambores de candombe, beat y poesía.' },
  { re: /\baretha\s+franklin\b/i, artist: 'Aretha Franklin', note: 'La Reina del Soul — fuerza vocal de iglesia góspel y arreglos históricos de Atlantic Records.' },
  { re: /\bnina\s+simone\b/i, artist: 'Nina Simone', note: 'Pianista clásica convertida en voz indomable del jazz, el blues y los derechos civiles.' },
  { re: /\botis\s+redding\b/i, artist: 'Otis Redding', note: 'El corazón de Stax Records (Memphis) — emoción cruda, metales cálidos y soul inmortal.' },
  { re: /\bbillie\s+holiday\b/i, artist: 'Billie Holiday', note: 'Lady Day — fraseo íntimo y desgarrador que redefinió para siempre el arte de cantar jazz.' },
  { re: /\bamy\s+winehouse\b/i, artist: 'Amy Winehouse', note: 'Soul clásico de los 60 renacido en Londres con la banda de Daptone Records y una voz irrepetible.' },
  { re: /\bsharon\s+jones|charles\s+bradley|lee\s+fields/i, artist: 'Daptone Soul', note: 'Sello analógico de Brooklyn — soul y funk grabado en cinta como en 1968, 100 % orgánico.' },
  { re: /\bmarvin\s+gaye\b/i, artist: 'Marvin Gaye', note: 'Arquitecto del soul moderno en Motown — «What\'s Going On» elevó el soul a obra sinfónica.' },
  { re: /\bal\s+green\b/i, artist: 'Al Green', note: 'El terciopelo de Memphis (Hi Records) — falsete cálido y ritmo hipnótico de los años 70.' },
  { re: /\bsam\s+cooke\b/i, artist: 'Sam Cooke', note: 'El inventor del soul moderno — voz cristalina que llevó la emoción del góspel a todo el mundo.' },
  { re: /\bbill\s+withers\b/i, artist: 'Bill Withers', note: 'Compositor de soul íntimo y honesto — dejó la fábrica a los 32 años para escribir himnos eternos.' },
  { re: /\bstevie\s+wonder\b/i, artist: 'Stevie Wonder', note: 'Genio multiinstrumentista de Motown — su etapa dorada de los 70 reinventó el funk, el soul y el pop.' },
  { re: /\bcharly\s+garc[ií]a|ser[uú]\s+gir[aá]n|sui\s+generis|m[aá]quina\s+de\s+hacer\s+p[aá]jaros/i, artist: 'Charly García', note: 'Pilar absoluto del rock argentino — oído absoluto, ironía brillante y melodías inolvidables.' },
  { re: /\bspinetta|almendra|pescado\s+rabioso|invisible\b/i, artist: 'Luis Alberto Spinetta', note: 'El Flaco — poesía surrealista, armonías sofisticadas y una búsqueda estética sin concesiones.' },
  { re: /\bsoda\s+stereo|cerati\b/i, artist: 'Soda Stereo / Cerati', note: 'Arquitectos del sonido moderno en español — elegancia sónica que unió a toda Latinoamérica.' },
  { re: /\bredondos|patricio\s+rey|indio\s+solari/i, artist: 'Patricio Rey', note: 'Mística independiente del rock argentino — guitarras filosas, saxo nocturno y lírica críptica.' },
  { re: /\bfito\s+p[aá]ez\b/i, artist: 'Fito Páez', note: 'Trovador rosarino del rock nacional — piano cinematográfico, energía desbordante y corazón abierto.' },
  { re: /\bpiazzolla\b/i, artist: 'Astor Piazzolla', note: 'Revolucionó el tango porteño con fuga barroca, jazz y un bandoneón que conquistó el mundo.' },
  { re: /\bmercedes\s+sosa\b/i, artist: 'Mercedes Sosa', note: 'La Voz de América Latina — profundidad telúrica que llevó el folklore argentino a todos los continentes.' },
  { re: /\bgardel\b/i, artist: 'Carlos Gardel', note: 'El Zorzal Criollo — el fraseo que fundó el tango canción y sigue emocionando un siglo después.' },
  { re: /\batahualpa\s+yupanqui\b/i, artist: 'Atahualpa Yupanqui', note: 'Poeta y guitarrista esencial del folklore argentino — sabiduría austera de camino y tierra.' },
  { re: /\bfela\s+kuti\b/i, artist: 'Fela Kuti', note: 'Creador del Afrobeat en Lagos, Nigeria — hipnosis percusiva, metales incendiarios y conciencia política.' },
  { re: /\bkhruangbin\b/i, artist: 'Khruangbin', note: 'Trío de Houston influenciado por el funk tailandés de los 70, el dub y la psicodelia global.' },
  { re: /\barthur\s+verocai\b/i, artist: 'Arthur Verocai', note: 'Arreglador brasileño cuyo disco solista de 1972 pasó de olvidado a santo grial mundial del vinilo.' },
  { re: /\btim\s+maia\b/i, artist: 'Tim Maia', note: 'El rey del soul brasileño — voz volcánica que cruzó Río de Janeiro con el funk de los 70.' },
  { re: /\bjorge\s+ben\b/i, artist: 'Jorge Ben Jor', note: 'Creador del Samba Rock — guitarra rítmica inconfundible y pura alegría solar de Brasil.' },
  { re: /\bmilton\s+nascimento\b/i, artist: 'Milton Nascimento', note: 'Voz celestial de Minas Gerais — «Clube da Esquina» es una de las cumbres musicales de Sudamérica.' },
  { re: /\bmiles\s+davis\b/i, artist: 'Miles Davis', note: 'Reinventó el jazz cuatro veces — del cool jazz modal de «Kind of Blue» al jazz eléctrico.' },
  { re: /\bjohn\s+coltrane\b/i, artist: 'John Coltrane', note: 'Búsqueda espiritual y técnica infinita — «A Love Supreme» es una catedral sonora del siglo XX.' },
  { re: /\bbill\s+evans\b/i, artist: 'Bill Evans', note: 'El poeta del piano jazz — armonías impresionistas y ternura nocturna en formato de trío.' },
  { re: /\bchet\s+baker\b/i, artist: 'Chet Baker', note: 'Trompeta y voz de fragilidad cinematográfica — el sonido íntimo del West Coast Jazz.' },
  { re: /\bbuena\s+vista\s+social\s+club|compay\s+segundo|ibrahim\s+ferrer|omara\s+portuondo/i, artist: 'Buena Vista Social Club', note: 'Maestros legendarios del son cubano reunidos en La Habana — elegancia, bolero y memoria viva.' },
  { re: /\bennio\s+morricone\b/i, artist: 'Ennio Morricone', note: 'Maestro absoluto de la música de cine italiano — emoción orquestal y timbres inolvidables.' },
  { re: /\bportishead|massive\s+attack\b/i, artist: 'Bristol Trip-Hop', note: 'Sonido nocturno de Bristol (años 90) — beats lentos, vinilo crujiente y emoción cinematográfica.' },
  { re: /\bpink\s+floyd\b/i, artist: 'Pink Floyd', note: 'Arquitectura sonora y rock progresivo británico — climas hipnóticos para escuchar de principio a fin.' },
  { re: /\bdire\s+straits\b/i, artist: 'Dire Straits', note: 'La guitarra limpia con dedos de Mark Knopfler — elegancia narrativa y sonido cristalino.' },
  // Cinemateca ATLAS — Notas sin spoilers
  { re: /\btarkovsk|stalker|solaris|andrei\s+rublev|el\s+espejo|the\s+mirror\b/i, artist: 'Andrei Tarkovski', note: 'Maestro del cine poético y filosófico (Mosfilm) — planos hipnóticos sobre el tiempo, la memoria y la fe.' },
  { re: /\bfritz\s+lang|metropolis|scarlet\s+street|\bm\s+1931\b/i, artist: 'Fritz Lang', note: 'Pionero del expresionismo alemán y del cine negro — arquitectura visual y suspenso psicológico eterno.' },
  { re: /\bkurosawa|rashomon|dersu\s+uzala\b/i, artist: 'Akira Kurosawa', note: 'Emperador del cine japonés — montaje maestro, profundidad humana y composición fotográfica inolvidable.' },
  { re: /\byasujir[oō]\s+ozu|tokyo\s+story\b/i, artist: 'Yasujirō Ozu', note: 'Cámara baja y serenidad japonesa — retratos íntimos y conmovedores sobre la familia y el paso del tiempo.' },
  { re: /\bkiarostami|taste\s+of\s+cherry|close-up|friend'?s\s+house\b/i, artist: 'Abbas Kiarostami', note: 'Cumbre del cine iraní de autor — sencillez poética que borra la frontera entre documental y ficción.' },
  { re: /\bleonardo\s+favio|el\s+dependiente|cr[oó]nica\s+de\s+un\s+ni[nñ]o|aniceto|juan\s+moreira\b/i, artist: 'Leonardo Favio', note: 'El gran poeta visual del cine argentino — ternura, melancolía y encuadres de una belleza irrepetible.' },
  { re: /\bdetour\b|hitch-hiker|kansas\s+city\s+confidential|d\.?o\.?a\.?\s+1950|too\s+late\s+for\s+tears/i, artist: 'Cine Negro Clásico', note: 'Film Noir de los años 40-50 — sombras expresionistas, destino implacable y diálogos afilados.' },
  { re: /\bbuster\s+keaton|the\s+general\s+1926\b/i, artist: 'Buster Keaton', note: 'Genio del cine mudo — acrobacias reales sin trucos digitales y precisión cinematográfica asombrosa.' },
  { re: /\bcharlie\s+chaplin|charles\s+chaplin\b/i, artist: 'Charles Chaplin', note: 'Humor universal y crítica social — el lenguaje puro del cine que emociona en cualquier idioma.' },
  { re: /\bingmar\s+bergman|seventh\s+seal|wild\s+strawberries\b/i, artist: 'Ingmar Bergman', note: 'Cine sueco de cámara — primeros planos intensos sobre la existencia, el silencio y las emociones.' },
  { re: /\bfederico\s+fellini|8\s*1\/2\b/i, artist: 'Federico Fellini', note: 'Fantasía, memoria y poesía italiana — el circo de la vida filmado con libertad absoluta.' },
  { re: /\bdw\s+documental|canal\s+encuentro|arte\.?tv\b/i, artist: 'Documental de Autor', note: 'Periodismo e investigación documental completa — historias reales filmadas con rigor cinematográfico.' }
];

function readWikiCache(): Record<string, { note: string; artist: string; ts: number }> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(WIKI_CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeWikiCache(key: string, val: { note: string; artist: string }): void {
  if (typeof window === 'undefined') return;
  try {
    const map = readWikiCache();
    map[key] = { ...val, ts: Date.now() };
    const entries = Object.entries(map)
      .sort((a, b) => (b[1]?.ts || 0) - (a[1]?.ts || 0))
      .slice(0, 80);
    localStorage.setItem(WIKI_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore quota
  }
}

export function getInstantCuratedLinerNote(title?: string | null, channelName?: string | null): ArtistLinerNote | null {
  const hay = `${title || ''} ${channelName || ''}`.trim();
  if (!hay) return null;
  for (const item of CURATED_LINER_NOTES) {
    if (item.re.test(hay)) {
      return { artist: item.artist, note: item.note, source: 'curated' };
    }
  }
  return null;
}

function extractCandidateArtistName(title?: string | null, channelName?: string | null): string {
  const ch = String(channelName || '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\b(Official|Oficial|Records|Music|Channel|TV)\b/gi, '')
    .trim();
  if (ch.length >= 3 && ch.length <= 42 && !/youtube|archivo|curadur|atlas|radio/i.test(ch)) {
    return ch;
  }
  const t = String(title || '').trim();
  const dash = t.split(/\s[-–—|:]\s/);
  if (dash.length >= 2 && dash[0].length >= 3 && dash[0].length <= 42) {
    return dash[0].trim();
  }
  return '';
}

async function fetchWikiSummaryOneLiner(artistName: string, lang: 'es' | 'en'): Promise<string | null> {
  try {
    const res = await fetch(
      `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(artistName.replace(/\s+/g, '_'))}`,
      { signal: AbortSignal.timeout(3500) }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { extract?: string; type?: string };
    if (!data?.extract || data.type === 'disambiguation') return null;
    const firstSentence = data.extract
      .replace(/\([^)]*\)/g, '')
      .replace(/\s+/g, ' ')
      .split(/(?<=[.!?])\s+/)[0]
      ?.trim();
    if (!firstSentence || firstSentence.length < 25) return null;
    // Asegurar que sea realmente sobre música/artista/banda/cine/cultura
    if (!/(m[uú]sic|cantant|banda|grupo|compositor|guitarrist|pianist|saxofon|jazz|soul|rock|blues|tango|folk|album|[aá]lbum|singer|musician|band|composer|pianist|guitarist|record)/i.test(firstSentence)) {
      return null;
    }
    return firstSentence.length > 145 ? `${firstSentence.slice(0, 142).trim()}…` : firstSentence;
  } catch {
    return null;
  }
}

/**
 * Obtiene la micro-historia de 1 línea para el reproductor:
 * 0 ms si está en la enciclopedia curada de ATLAS, o consulta gratuita a Wikipedia (cacheada 7 días).
 */
export async function resolveArtistLinerNote(
  title?: string | null,
  channelName?: string | null
): Promise<ArtistLinerNote | null> {
  const curated = getInstantCuratedLinerNote(title, channelName);
  if (curated) return curated;

  const artistName = extractCandidateArtistName(title, channelName);
  if (!artistName) return null;

  const cacheKey = artistName.toLowerCase();
  const cached = readWikiCache()[cacheKey];
  if (cached && Date.now() - cached.ts < WIKI_TTL_MS) {
    return cached.note ? { artist: cached.artist, note: cached.note, source: 'wikipedia' } : null;
  }

  const esNote = await fetchWikiSummaryOneLiner(artistName, 'es');
  if (esNote) {
    writeWikiCache(cacheKey, { artist: artistName, note: esNote });
    return { artist: artistName, note: esNote, source: 'wikipedia' };
  }
  const enNote = await fetchWikiSummaryOneLiner(artistName, 'en');
  if (enNote) {
    writeWikiCache(cacheKey, { artist: artistName, note: enNote });
    return { artist: artistName, note: enNote, source: 'wikipedia' };
  }
  writeWikiCache(cacheKey, { artist: artistName, note: '' });
  return null;
}
