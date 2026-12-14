/**
 * ATLAS ARTIST LINER NOTES V1 — «Radio con Alma» (US$ 0)
 *
 * Muestra una micro-historia editorial de 1 línea sobre el artista o escena que suena:
 * 1) Enciclopedia instantánea (0 ms) de leyendas y sellos de culto curados por expertos (FIP/NTS/KEXP).
 * 2) Respaldo automático y gratuito vía Wikipedia REST API (es → en), cacheado 7 días en localStorage.
 */

import { supabaseAnonKey, supabaseUrl } from '../supabase';

export interface ArtistLinerNote {
  artist: string;
  note: string;
  bridges?: string[];
  source: 'atlas-18d' | 'curated' | 'wikipedia';
}

const ATLAS_18D_CACHE = new Map<string, ArtistLinerNote | null>();

function prettifySlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((w) => (w.length <= 2 ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

async function fetchAtlas18dLinerNote(videoId?: string | null): Promise<ArtistLinerNote | null> {
  const vid = String(videoId || '').trim();
  if (!vid || !/^[A-Za-z0-9_-]{11}$/.test(vid)) return null;
  if (ATLAS_18D_CACHE.has(vid)) return ATLAS_18D_CACHE.get(vid) || null;
  if (!supabaseUrl || !supabaseAnonKey) return null;

  try {
    const base = String(supabaseUrl).replace(/\/+$/, '');
    const res = await fetch(
      `${base}/rest/v1/youapp_index?select=description,tags,metadata_provenance&video_id=eq.${encodeURIComponent(vid)}&limit=1`,
      {
        headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}` },
        signal: AbortSignal.timeout(2500)
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{
      description?: string;
      tags?: string[];
      metadata_provenance?: string;
    }>;
    const row = Array.isArray(rows) ? rows[0] : null;
    const desc = String(row?.description || '').trim();
    const isBoilerplate = /b[oó]veda\s+(diamante|oro|platino)|edici[oó]n\s+oficial\s+hd|puntero\s+compactado|bluesky/i.test(desc);
    if (!row || row.metadata_provenance !== 'atlas-semantic-18d-v1' || desc.length < 24 || isBoilerplate) {
      ATLAS_18D_CACHE.set(vid, null);
      return null;
    }
    const tags = Array.isArray(row.tags) ? row.tags : [];
    const escenaTag = tags.find((t) => t.startsWith('escena:'))?.slice(7) || '';
    const entTag = tags.find((t) => t.startsWith('entidad:'))?.slice(8) || '';
    const bridges = tags
      .filter((t) => t.startsWith('puente:'))
      .slice(0, 3)
      .map((t) => prettifySlug(t.slice(7)));

    const label = escenaTag
      ? `ATLAS 18D · ${prettifySlug(escenaTag)}`
      : entTag
        ? `ATLAS 18D · ${prettifySlug(entTag)}`
        : 'Ficha ATLAS 18D';

    const noteObj: ArtistLinerNote = {
      artist: label,
      note: desc,
      bridges: bridges.length > 0 ? bridges : undefined,
      source: 'atlas-18d'
    };
    ATLAS_18D_CACHE.set(vid, noteObj);
    return noteObj;
  } catch {
    return null;
  }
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
  { re: /\bdire\s+straits\b/i, artist: 'Dire Straits', note: 'La guitarra limpia con dedos de Mark Knopfler — elegancia narrativa y sonido cristalino (Londres, 1978).' },
  // Curadores, Radios & Sellos de Culto (Año · Ciudad · Sello)
  { re: /\bkexp\b/i, artist: 'Live on KEXP', note: 'Seattle (90.3 FM) — la radio independiente más influyente del planeta descubriendo bandas en vivo sin filtros.' },
  { re: /\btiny\s+desk\b/i, artist: 'NPR Tiny Desk', note: 'Washington D.C. (desde 2008) — conciertos íntimos sin artificios detrás del escritorio de Bob Boilen.' },
  { re: /\bcolors\b|colorsxstudios/i, artist: 'A COLORS SHOW', note: 'Berlín — escenario minimalista monocromo dedicado a nuevas voces globales del soul, jazz y R&B.' },
  { re: /\bblogoth[eè]que|take\s+away\s+show/i, artist: 'La Blogothèque', note: 'París (desde 2006) — sesiones acústicas filmadas en plano secuencia por calles, cafés y escaleras.' },
  { re: /\baudiotree\b/i, artist: 'Audiotree Live', note: 'Chicago — sesiones crudas de estudio que revelan la energía real de bandas independientes.' },
  { re: /\bencuentro\s+en\s+el\s+estudio/i, artist: 'Encuentro en el Estudio', note: 'Buenos Aires (Estudios ION) — registro histórico de las grandes leyendas de la música argentina.' },
  { re: /\besto\s+es\s+fa\b|mex\s+urtizberea/i, artist: 'Sesiones ¡FA!', note: 'Buenos Aires — tertulia musical en vivo donde generaciones distintas cruzan canciones en fogón de culto.' },
  { re: /\bblue\s+note\b/i, artist: 'Blue Note Records', note: 'Nueva York (fundado en 1939) — el sello sagrado del hard bop, el soul jazz y el diseño de tapas eterno.' },
  { re: /\bfania\b|h[eé]ctor\s+lavoe|willie\s+col[oó]n|rub[eé]n\s+blades|ismael\s+rivera/i, artist: 'Fania Records', note: 'Nueva York (1964) — el sello que unió el barrio latino y convirtió la salsa brava en patrimonio mundial.' },
  { re: /\bhabibi\s+funk\b|roger\s+fakhr|fadoul|issam\s+hajali/i, artist: 'Habibi Funk', note: 'Berlín / Beirut — sello rescatista de vinilos funk, soul y jazz grabados en el mundo árabe en los 70 y 80.' },
  { re: /\bstones\s+throw\b|j\s+dilla|madlib|mf\s+doom/i, artist: 'Stones Throw Records', note: 'Los Ángeles (1996) — laboratorio independiente de hip-hop instrumental, funk analógico y soul de culto.' },
  { re: /\banalog\s+africa|soundway\b/i, artist: 'Analog Africa / Soundway', note: 'Sellos arqueólogos del vinilo — rescatan joyas olvidadas de África Occidental, Colombia y el Caribe (60s–70s).' },
  { re: /\bMr\.?\s*Bongo\b/i, artist: 'Mr Bongo', note: 'Brighton / Londres (1989) — referente mundial en reediciones de MPB, samba-soul, latin jazz y rare groove.' },
  { re: /\bnumero\s+group\b/i, artist: 'Numero Group', note: 'Chicago (2003) — archivos de soul privado, folk cósmico y singles perdidos rescatados con rigor de museo.' },
  { re: /\bninja\s+tune|bonobo|cinematic\s+orchestra/i, artist: 'Ninja Tune', note: 'Londres (1990) — sello pionero del downtempo, nu-jazz y electrónica orgánica con alma analógica.' },
  { re: /\bwarp\s+records|boards\s+of\s+canada|aphex\s+twin/i, artist: 'Warp Records', note: 'Sheffield / Londres (1989) — vanguardia electrónica e IDM que redefinió el sonido futurista desde los 90.' },
  { re: /\becm\s+records|keith\s+jarrett|jan\s+garbarek/i, artist: 'ECM Records', note: 'Múnich (1969) — "el sonido más bello después del silencio": jazz europeo cristalino y música de cámara.' },
  { re: /\bbbc\s+radio|live\s+lounge|jools\s+holland/i, artist: 'BBC Sessions', note: 'Londres (Maida Vale) — más de medio siglo de sesiones en vivo históricas en la radio pública británica.' },
  { re: /\btriple\s+j|like\s+a\s+version/i, artist: 'triple j · Like A Version', note: 'Sídney — el formato australiano donde bandas en vivo reinventan clásicos inesperados en el estudio.' },
  { re: /\barte\s+concert\b/i, artist: 'ARTE Concert', note: 'París / Estrasburgo — filmación cinematográfica europea de conciertos de jazz, rock, electrónica y clásica.' },
  { re: /\bjobim|jo[aã]o\s+gilberto|astrud\s+gilberto|vin[ií]cius\b/i, artist: 'Bossa Nova (Río, 1958)', note: 'Río de Janeiro (Elenco / Verve, 1958–1964) — guitarra susurrada, armonía jazz y la poesía solar de Ipanema.' },
  { re: /\belis\s+regina\b/i, artist: 'Elis Regina', note: 'Porto Alegre / Río (Philips, 1965–1982) — la voz más intensa y perfecta de la música popular brasileña.' },
  { re: /\bcaetano\s+veloso|gilberto\s+gil|gal\s+costa|os\s+mutantes/i, artist: 'Tropicália (Bahía, 1968)', note: 'Bahía / São Paulo (1968) — revolución psicodélica que mezcló bossa, guitarras eléctricas y poesía brasileña.' },
  { re: /\bchico\s+buarque\b/i, artist: 'Chico Buarque', note: 'Río de Janeiro (desde 1966) — arquitecto lírico del samba y la MPB, maestro de la melodía y la palabra.' },
  { re: /\bkraftwerk\b/i, artist: 'Kraftwerk', note: 'Düsseldorf (Kling Klang, 1970) — pioneros absolutos del pop electrónico y la arquitectura rítmica moderna.' },
  { re: /\bdavid\s+bowie\b/i, artist: 'David Bowie', note: 'Londres / Berlín (RCA, 1969–2016) — camaleón eterno del art-rock, glam, soul plástico y vanguardia.' },
  { re: /\btalking\s+heads|david\s+byrne\b/i, artist: 'Talking Heads', note: 'Nueva York (Sire Records, 1977) — post-punk intelectual cruzado con funk, afrobeat y precisión rítmica.' },
  { re: /\bradiohead\b/i, artist: 'Radiohead', note: 'Oxford (Parlophone, 1993) — reinventaron el rock alternativo integrando electrónica, cuerdas y melancolía.' },
  { re: /\berykah\s+badu|d'?angelo\b/i, artist: 'Neo-Soul (1995–2000)', note: 'Nueva York / Filadelfia — la generación Soulquarians que devolvió el pulso humano, el jazz y el vinilo al R&B.' },
  { re: /\bnujabes\b/i, artist: 'Nujabes', note: 'Tokio (Hydeout Productions, 2003) — productor japonés que fundió jazz cálido y beats en poesía lo-fi eterna.' },
  { re: /\bbob\s+marley|peter\s+tosh|burning\s+spear/i, artist: 'Roots Reggae (Kingston)', note: 'Kingston, Jamaica (Island / Studio One, 70s) — bajo profundo, pulso espiritual y mensaje universal.' },
  { re: /\bfairuz|ziad\s+rahbani\b/i, artist: 'Beirut · Fairuz & Ziad', note: 'Beirut, Líbano (1955–1985) — la voz emblema del Levante y el jazz-funk oriental revolucionario de Ziad Rahbani.' },
  { re: /\byoussou\s+n'?dour|orchestra\s+baobab|baaba\s+maal/i, artist: 'Dakar · Senegal', note: 'Dakar (años 70–90) — encuentro mágico entre la percusión mbalax, la guitarra afrocubana y las voces griot.' },
  { re: /\bebo\s+taylor|pat\s+thomas|gyedu\s+blay|osibisa/i, artist: 'Ghana · Highlife & Afro-Funk', note: 'Accra, Ghana (años 70) — guitarras entrelazadas, metales cálidos y el groove hipnótico del Highlife.' },
  { re: /\bhugh\s+masekela|miriam\s+makeba|abdullah\s+ibrahim/i, artist: 'Sudáfrica · Township Jazz', note: 'Johannesburgo / Ciudad del Cabo (60s–80s) — jazz de resistencia, marabi y trompeta con alma africana.' },
  { re: /\bjan\s+johansson|esbj[oö]rn\s+svensson|monica\s+zetterlund/i, artist: 'Jazz Nórdico · Suecia', note: 'Estocolmo (1964–2008) — lirismo melancólico que cruzó melodías populares suecas con piano jazz moderno.' },
  { re: /\bjoe\s+arroyo|fruko|grupo\s+niche\b/i, artist: 'Colombia · Salsa & Trópico', note: 'Medellín / Cali / Cartagena (Discos Fuentes, 70s–80s) — sabor caribeño, metales demoledores y fiesta pura.' },
  { re: /\bcurtis\s+mayfield\b/i, artist: 'Curtis Mayfield', note: 'Chicago (Curtom Records, 1970) — falsete luminoso, guitarra soul y conciencia social convertida en groove.' },
  { re: /\bherbie\s+hancock\b/i, artist: 'Herbie Hancock', note: 'Chicago / Nueva York (Blue Note / Columbia) — del jazz modal al funk espacial de «Head Hunters» (1973).' },
  { re: /\broy\s+ayers\b/i, artist: 'Roy Ayers', note: 'Los Ángeles (Polydor, 1976) — el rey del vibráfono jazz-funk y autor del himno solar «Everybody Loves the Sunshine».' },
  { re: /\bsade\b/i, artist: 'Sade', note: 'Londres (Epic, 1984) — sofisticación nocturna, bajo aterciopelado y elegancia atemporal sin fecha de vencimiento.' },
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
  channelName?: string | null,
  videoId?: string | null
): Promise<ArtistLinerNote | null> {
  // 1) Prioridad #1: Ficha humana 18D real de esta canción en Supabase (9.882+ joyas entendidas)
  const atlas18d = await fetchAtlas18dLinerNote(videoId);
  if (atlas18d) return atlas18d;

  // 2) Enciclopedia instantánea curada por expertos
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
