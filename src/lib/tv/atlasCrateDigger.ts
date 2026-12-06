/**
 * ATLAS CRATE-DIGGER · CURADOR DJ EXPERTO V2 (US$ 0)
 *
 * Incluye las 10 escenas maestras de culto (10 joyas reales por escena) + 5 colecciones
 * base + los 36 disparadores de géneros de culto (NTS / FIP / Gilles Peterson) + cerebro
 * curador Gemini para cualquier otro nicho musical del mundo.
 *
 * 1. Selecciona 10-12 obras concretas de culto (artista + obra + nota breve).
 * 2. Busca cada obra exacta en YouTube (`searchYouTubeVideos`) en paralelo.
 * 3. Aplica `curateAndSequenceEditorialSignal` (cero Error 150, anti-clickbait,
 *    máx 2/canal, Ritmo de Director en 4 actos).
 */
import { supabaseAnonKey, supabaseUrl } from '../supabase';
import { searchYouTubeVideos } from '../youtubeChannelSearch';
import { curateAndSequenceEditorialSignal } from './atlasEditorialRanker';

export interface CrateDigQueryItem {
  query: string;
  linerNote?: string;
}

export interface CrateDigResult {
  curatorSubtitle: string;
  videos: Array<{
    videoId: string;
    title: string;
    channelTitle: string;
    thumbnail: string;
    durationSec: number;
    viewsCount: number;
    publishedAt?: string;
    reason?: string;
  }>;
}

// Disparador para los 36 géneros de culto + pedidos de coleccionista
const CRATE_DIGGER_TRIGGER_RE =
  /(spiritual\s+jazz|ethio[\s-]?jazz|jazz\s+manouche|jazz[\s-]?funk|dark\s+jazz|rare\s+groove|zamrock|krautrock|anatolian\s+rock|rock\s+turco|zeuhl|canterbury|rock\s+del\s+desierto|japanese\s+ambient|ambient\s+japon[eé]s|gqom|dub\s+techno|kosmische|fourth\s+world|footwork|batida|minimal\s+wave|balearic|shibuya[\s-]?kei|chicha\s+peruana|cumbia\s+amaz[oó]nica|candombe\s+beat|cumbia\s+rebajada|folktr[oó]nica|samba\s+rock|tango\s+de\s+vanguardia|gnawa|highlife|soukous|funan[aá]|semba|ra[iï]\b|rebetiko|qawwali|olvidado|olvidad[ao]s|joyas?|culto|vinilo|exquisit|extraordinari|progresiv|psicod[eé]lic|setenta|sesenta|ochenta|japon[eé]s|brasile[ñn]|italian[oa]|african[oa]|et[ií]op|turc[oa]|peruan[oa]|afrobeat|bossa|city\s*pop)/i;

interface BuiltinVaultRecipe {
  match: RegExp;
  subtitle: string;
  picks: CrateDigQueryItem[];
}

const BUILTIN_CRATE_RECIPES: BuiltinVaultRecipe[] = [
  // === LAS 10 ESCENAS MAESTRAS PRIORITARIAS (10 JOYAS CADA UNA) ===
  {
    match: /ethio[\s-]?jazz|jazz\s+et[ií]op/i,
    subtitle: 'Curaduría DJ · Ethio-Jazz: melodías hipnóticas de Addis Abeba (Mulatu Astatke, Hailu Mergia, Getatchew Mekurya).',
    picks: [
      { query: 'Mulatu Astatke Tezeta live', linerNote: 'El padre del Ethio-Jazz en vivo' },
      { query: 'Mulatu Astatke Yekermo Sew', linerNote: 'Clásico hipnótico de Addis Abeba' },
      { query: 'Hailu Mergia Wede Harer Guzo', linerNote: 'Órgano y acordeón etíope de culto' },
      { query: 'Getatchew Mekurya Negus', linerNote: 'Saxofón guerrero etíope' },
      { query: 'Mahmoud Ahmed Ere Mela Mela', linerNote: 'La gran voz dorada de Etiopía' },
      { query: 'Alemayehu Eshete Addisalem', linerNote: 'El James Brown de Addis Abeba' },
      { query: 'Emahoy Tsegue Maryam Guebrou Homesickness', linerNote: 'Piano solitario y místico etíope' },
      { query: 'Wallias Band Muziqawi Silt', linerNote: 'Groove instrumental de los 70 en Addis' },
      { query: 'Samuel Yirga KEXP live', linerNote: 'Nueva generación del Ethio-Jazz' },
      { query: 'Girma Beyene Enken Yelelebesh', linerNote: 'Arreglista leyenda de la edad de oro' }
    ]
  },
  {
    match: /spiritual\s+jazz|jazz\s+espiritual/i,
    subtitle: 'Curaduría DJ · Spiritual Jazz: hipnótico, profundo y emotivo (Alice Coltrane, Pharoah Sanders, Don Cherry, Sun Ra).',
    picks: [
      { query: 'Alice Coltrane Journey in Satchidananda', linerNote: 'Arpa mística y tanpura espiritual (1971)' },
      { query: 'Pharoah Sanders The Creator Has a Master Plan', linerNote: 'Saxo cósmico y paz espiritual (1969)' },
      { query: 'Pharoah Sanders Astral Traveling', linerNote: 'Groove meditativo de culto' },
      { query: 'Yusef Lateef Love Theme From Spartacus', linerNote: 'Oboe y lirismo profundo' },
      { query: 'Don Cherry Brown Rice', linerNote: 'Trompeta de bolsillo y trance global' },
      { query: 'Dorothy Ashby Afro-Harping', linerNote: 'Arpa soul-jazz irrepetible (1968)' },
      { query: 'Lonnie Liston Smith Expansions', linerNote: 'Fender Rhodes cósmico (1975)' },
      { query: 'Matthew Halsall Gondwana live', linerNote: 'Spiritual jazz británico contemporáneo' },
      { query: 'Sun Ra Lanquidity', linerNote: 'Afrofuturismo hipnótico (1978)' },
      { query: 'Kamasi Washington KEXP live', linerNote: 'Épica espiritual moderna en vivo' }
    ]
  },
  {
    match: /zamrock|rock\s+de\s+zambia|zambia\s+rock/i,
    subtitle: 'Curaduría DJ · Zamrock: psicodelia y fuzz nacido en Zambia en los 70 (WITCH, Amanaz, Ngozi Family).',
    picks: [
      { query: 'WITCH Introduction Zamrock live', linerNote: 'We Intend To Cause Havoc en vivo' },
      { query: 'WITCH Lazy Bones KEXP', linerNote: 'Fuzz psicodélico de Lusaka' },
      { query: 'Amanaz Khala My Friend', linerNote: 'Joya absoluta del Zamrock (1975)' },
      { query: 'Amanaz Sunday Morning', linerNote: 'Guitarras ácidas de Zambia' },
      { query: 'Ngozi Family Hi Babe', linerNote: 'Garage crudo de Paul Ngozi' },
      { query: 'Rikki Ililonga Musi-O-Tunya', linerNote: 'Pionero eléctrico del Zamrock' },
      { query: 'Chrissy Zebby Tembo Trouble Maker', linerNote: 'Batería pesada y psicodelia africana' },
      { query: 'Salty Dog Fast', linerNote: 'Hard rock zambiano de 1976' },
      { query: 'Blackfoot Running', linerNote: 'Rareza de culto de Lusaka' },
      { query: 'WITCH Kuomboka live', linerNote: 'Ritmo tradicional + guitarra fuzz' }
    ]
  },
  {
    match: /chicha\s+peruana|cumbia\s+amaz[oó]nica|cumbia\s+psicod[eé]lica/i,
    subtitle: 'Curaduría DJ · Chicha Peruana: cumbia amazónica y guitarras psicodélicas (Los Mirlos, Juaneco, Los Destellos).',
    picks: [
      { query: 'Los Mirlos La Danza de los Mirlos en vivo', linerNote: 'Himno amazónico de Moyobamba' },
      { query: 'Los Mirlos Sonido Amazonico', linerNote: 'Psicodelia tropical de la selva' },
      { query: 'Juaneco y su Combo Ya se ha muerto mi abuelo', linerNote: 'Clásico inmortal de Pucallpa' },
      { query: 'Juaneco y su Combo Mujer Hilandera', linerNote: 'Guitarra reverb de la Amazonía' },
      { query: 'Los Destellos Elsa', linerNote: 'Enrique Delgado y la guitarra chicha' },
      { query: 'Los Hijos del Sol Carinito', linerNote: 'Clásico bailable del Perú' },
      { query: 'Los Wemblers de Iquitos Sonido Amazonico live', linerNote: 'Pioneros de Iquitos en vivo' },
      { query: 'Los Shapis El Aguajal', linerNote: 'Chicha andina de Huancayo' },
      { query: 'Ranil y su Conjunto Tropical', linerNote: 'Rareza amazónica de vinilo' },
      { query: 'Los Mirlos KEXP live session', linerNote: 'Sesión legendaria en vivo en KEXP' }
    ]
  },
  {
    match: /japanese\s+ambient|ambient\s+japon[eé]s|ambiental\s+japon/i,
    subtitle: 'Curaduría DJ · Japanese Ambient: minimalismo, calma y belleza sonora (Hiroshi Yoshimura, Midori Takada, Hosono).',
    picks: [
      { query: 'Hiroshi Yoshimura Green 1986', linerNote: 'Paisaje sonoro cristalino de Tokio (1986)' },
      { query: 'Hiroshi Yoshimura Music For Nine Post Cards', linerNote: 'Minimalismo sereno para espacios (1982)' },
      { query: 'Midori Takada Through The Looking Glass', linerNote: 'Percusión ambiental obra maestra (1983)' },
      { query: 'Haruomi Hosono Watering a Flower', linerNote: 'Música ambiental para tiendas Muji (1984)' },
      { query: 'Satoshi Ashikawa Still Way', linerNote: 'Wave Notation y calma acústica (1982)' },
      { query: 'Inoyamaland Danzindan Pojidon', linerNote: 'Electrónica japonesa delicada (1983)' },
      { query: 'Takashi Kokubo Oasis of the Wind', linerNote: 'Sonidos de naturaleza y sintetizador' },
      { query: 'Toshifumi Hinata Reflections', linerNote: 'Piano y violín melancólico de Tokio' },
      { query: 'Susumu Yokota Sakura', linerNote: 'Ambient electrónico poético japonés' },
      { query: 'Yasuaki Shimizu Kakashi', linerNote: 'Saxo minimalista y espacio sonoro' }
    ]
  },
  {
    match: /rare\s+groove|funk.*coleccionista|soul.*coleccionista/i,
    subtitle: 'Curaduría DJ · Rare Groove: funk, soul y jazz de coleccionista (Cymande, Rotary Connection, Roy Ayers, Cortex).',
    picks: [
      { query: 'Cymande Dove live', linerNote: 'Groove afro-británico hipnótico (1972)' },
      { query: 'Cymande Bra', linerNote: 'Uno de los breaks más sampleados del mundo' },
      { query: 'Rotary Connection I Am The Black Gold Of The Sun', linerNote: 'Minnie Riperton en soul psicodélico' },
      { query: 'Roy Ayers Everybody Loves The Sunshine live', linerNote: 'Vibráfono solar de culto' },
      { query: 'Cortex Troupeau Bleu', linerNote: 'Jazz-funk francés de culto (1975)' },
      { query: 'Shuggie Otis Strawberry Letter 23', linerNote: 'Genio psicodélico del soul (1971)' },
      { query: 'Labi Siffre I Got The', linerNote: 'Groove británico atemporal (1975)' },
      { query: 'Darondo Didnt I', linerNote: 'Soul raro de San Francisco (1973)' },
      { query: 'Weldon Irvine We Gettin Down', linerNote: 'Teclados y funk de Harlem' },
      { query: 'Donald Byrd Places and Spaces', linerNote: 'Trompeta y producción Mizell Brothers' }
    ]
  },
  {
    match: /anatolian\s+rock|rock\s+turco|psicodelia\s+turca/i,
    subtitle: 'Curaduría DJ · Anatolian Rock: psicodelia turca con saz eléctrico (Erkin Koray, Altın Gün, Selda Bağcan, Barış Manço).',
    picks: [
      { query: 'Altin Gun KEXP live session', linerNote: 'Psicodelia anatolia moderna en KEXP' },
      { query: 'Erkin Koray Cemalim', linerNote: 'Pionero absoluto del rock turco (1974)' },
      { query: 'Erkin Koray Estarabim', linerNote: 'Groove psicodélico de Estambul' },
      { query: 'Selda Bagcan Ince Ince Bir Kar Yagar', linerNote: 'Voz rebelde y funk anatolio (1976)' },
      { query: 'Baris Manco Donence', linerNote: 'Rock progresivo y sintetizadores turcos' },
      { query: 'Baris Manco Hal Hal', linerNote: 'Clásico bailable de Anatolia' },
      { query: 'Cem Karaca Tamirci Ciragi', linerNote: 'Voz teatral del rock turco' },
      { query: 'Mogollar Agrı Dagi Efsanesi', linerNote: 'Fundadores del Anadolu Pop' },
      { query: 'Derya Yildirim Grup Simsek KEXP', linerNote: 'Bağlama hipnótico en vivo' },
      { query: 'Baba Zula live session', linerNote: 'Dub psicodélico desde Estambul' }
    ]
  },
  {
    match: /candombe\s+beat|uruguay\s+experimental|eduardo\s+mateo/i,
    subtitle: 'Curaduría DJ · Candombe Beat: la genialidad experimental de Montevideo (Eduardo Mateo, Rubén Rada, Tótem, Opa).',
    picks: [
      { query: 'Eduardo Mateo Mejor me voy', linerNote: 'El genio secreto de Montevideo (1972)' },
      { query: 'Eduardo Mateo Principe Azul', linerNote: 'Poesía y guitarra candombera' },
      { query: 'El Kinto Don Pascual', linerNote: 'Nacimiento del candombe beat (1968)' },
      { query: 'Totem Dedos Ruben Rada', linerNote: 'Candombe rock explosivo (1971)' },
      { query: 'Opa Goldenwings Hugo Fattoruso', linerNote: 'Fusión uruguaya grabada en EE.UU.' },
      { query: 'Ruben Rada Dedos en vivo', linerNote: 'El Negro Rada y el pulso del tambor' },
      { query: 'Jaime Roos Durazno y Convencion en vivo', linerNote: 'Murga, candombe y ciudad' },
      { query: 'Fernando Cabrera Te abracé en la noche', linerNote: 'Canción montevideana de culto' },
      { query: 'Hugo Fattoruso Rey Tambor en vivo', linerNote: 'Teclados y tambores en vivo' },
      { query: 'Urbano Moraes candombe beat', linerNote: 'Voz histórica de El Kinto' }
    ]
  },
  {
    match: /balearic\s+beat|balearic|ibiza\s+chill|cafe\s+del\s+mar/i,
    subtitle: 'Curaduría DJ · Balearic Beat: elegancia ecléctica y atardeceres de Ibiza (José Padilla, A Man Called Adam, Cantoma).',
    picks: [
      { query: 'Jose Padilla Agua Cafe del Mar', linerNote: 'El maestro del atardecer de Ibiza' },
      { query: 'A Man Called Adam Barefoot in the Head', linerNote: 'Clásico balearic británico (1990)' },
      { query: 'Cantoma Essarai', linerNote: 'Guitarras cálidas y downtempo elegante' },
      { query: 'Quiet Village Too High To Move', linerNote: 'Psicodelia cinematográfica balearic' },
      { query: 'Chris Coco Albatross', linerNote: 'Sonido mediterráneo y calma' },
      { query: 'Penguin Cafe Orchestra Music for a Found Harmonium', linerNote: 'Favorito ecléctico de los DJs de Ibiza' },
      { query: 'Coyote Balearic mix', linerNote: 'Groove solar y guitarras limpias' },
      { query: 'Suzanne Kraft Talk From Home', linerNote: 'Balearic moderno y sintetizadores cálidos' },
      { query: 'Studio West Side', linerNote: 'Indie balearic sueco de culto' },
      { query: 'Jose Padilla Boiler Room Ibiza', linerNote: 'Sesión histórica de vinilos en Ibiza' }
    ]
  },
  {
    match: /highlife|guitarras\s+africanas|ghana\s+music/i,
    subtitle: 'Curaduría DJ · Highlife: guitarras luminosas y swing de Ghana (Ebo Taylor, Pat Thomas, Gyedu-Blay Ambolley).',
    picks: [
      { query: 'Ebo Taylor Love and Death live', linerNote: 'Guitarras y vientos legendarios de Ghana' },
      { query: 'Ebo Taylor Heaven', linerNote: 'Highlife y afrobeat irresistible' },
      { query: 'Pat Thomas Kwashibu Area Band live', linerNote: 'La voz dorada de África en vivo' },
      { query: 'Gyedu-Blay Ambolley Simigwa-Do', linerNote: 'Funk highlife de los 70 en Ghana' },
      { query: 'C.K. Mann Funky Highlife', linerNote: 'Ritmo costero de Cape Coast' },
      { query: 'Osibisa Sunshine Day live', linerNote: 'Afro-rock y percusión luminosa' },
      { query: 'Marijata No Condition Is Permanent', linerNote: 'Groove crudo producido por Ebo Taylor' },
      { query: 'Vis-A-Vis Obi Agye Me Dofo', linerNote: 'Guitarras psicodélicas ghanesas' },
      { query: 'Koo Nimo palm wine guitar live', linerNote: 'Guitarra acústica palm-wine de Ghana' },
      { query: 'Sweet Talks Adam and Eve', linerNote: 'Clásico bailable de los 70' }
    ]
  },

  // === 5 COLECCIONES MAESTRAS ADICIONALES ===
  {
    match: /jazz\s+japon[eé]s|japanese\s+jazz|tokio\s+jazz/i,
    subtitle: 'Curaduría DJ · Jazz japonés de los 70: vinilos de culto de Tokio (Ryo Fukui, Hiroshi Suzuki, Tsuyoshi Yamamoto).',
    picks: [
      { query: 'Ryo Fukui Scenery 1976', linerNote: 'Piano trío legendario de Sapporo (1976)' },
      { query: 'Hiroshi Suzuki Cat 1975', linerNote: 'Trombón modal de culto japonés (1975)' },
      { query: 'Tsuyoshi Yamamoto Trio Midnight Sugar', linerNote: 'Grabación audiófila Three Blind Mice (1974)' },
      { query: 'Jiro Inagaki Soul Media Funky Stuff', linerNote: 'Jazz-funk de Tokio en estado puro (1975)' },
      { query: 'Masabumi Kikuchi Poo-Sun 1970', linerNote: 'Vanguardia y groove japonés (1970)' },
      { query: 'Terumasa Hino Hi-Nology 1969', linerNote: 'Trompeta espiritual nipona' },
      { query: 'Himiko Kikuchi Flying Beagle', linerNote: 'Fusión japonesa de culto en vinilo' },
      { query: 'Takehiro Honda Whats Going On 1973', linerNote: 'Piano jazz de Tokio (1973)' },
      { query: 'Ryo Fukui Mellow Dream 1977', linerNote: 'Segundo disco de culto en vinilo' },
      { query: 'Casiopea Mint Jams live', linerNote: 'Fusión japonesa virtuosa en vivo' }
    ]
  },
  {
    match: /soul\s+brasile[ñn]|brazilian\s+soul|funk\s+brasile[ñn]|samba\s+rock/i,
    subtitle: 'Curaduría DJ · Soul brasileño y Samba Rock de culto (Arthur Verocai, Cassiano, Hyldon, Marcos Valle, Jorge Ben).',
    picks: [
      { query: 'Arthur Verocai Na Boca do Sol 1972', linerNote: 'Obra maestra psicodélica de Río (1972)' },
      { query: 'Cassiano Onda 1976', linerNote: 'El arquitecto del soul carioca' },
      { query: 'Hyldon Na Rua Na Chuva Na Fazenda', linerNote: 'Soul íntimo brasileño (1975)' },
      { query: 'Marcos Valle Estrelar live', linerNote: 'Boogie y soul de Río de Janeiro' },
      { query: 'Jorge Ben Jor Ponta de Lanca Africano', linerNote: 'Groove afro-brasileño imparable' },
      { query: 'Banda Black Rio Maria Fumaca', linerNote: 'Big band de funk y samba instrumental' },
      { query: 'Trio Mocoto Swinga Sambaby', linerNote: 'Pioneros absolutos del Samba Rock' },
      { query: 'Gal Costa Pontos de Luz', linerNote: 'Tropicalismo eléctrico y psicodelia' },
      { query: 'Azymuth Jazz Carnival live', linerNote: 'Samba doido y teclados analógicos' },
      { query: 'Seu Jorge Jorge Ben samba rock live', linerNote: 'Samba rock moderno en vivo' }
    ]
  },
  {
    match: /rock\s+progresivo\s+italian|italian\s+prog|prog\s+italian/i,
    subtitle: 'Curaduría DJ · Rock progresivo italiano de los 70 (PFM, Banco del Mutuo Soccorso, Area, Le Orme).',
    picks: [
      { query: 'Premiata Forneria Marconi Impressioni di Settembre live', linerNote: 'El himno del prog italiano con Moog (1972)' },
      { query: 'Banco del Mutuo Soccorso R.I.P. 1972', linerNote: 'Ópera rock y virtuosismo romano' },
      { query: 'Area Gioia e Rivoluzione live', linerNote: 'Demetrio Stratos y fusión mediterránea' },
      { query: 'Le Orme Felona e Sorona', linerNote: 'Trío sinfónico veneciano (1973)' },
      { query: 'Museo Rosenbach Zarathustra', linerNote: 'Joya oculta de un solo disco (1973)' },
      { query: 'Goblin Profondo Rosso live', linerNote: 'Prog cinematográfico italiano' },
      { query: 'Osanna Palepoli', linerNote: 'Rock napolitano teatral de culto' },
      { query: 'Il Balletto di Bronzo Ys', linerNote: 'Obra oscura y virtuosa de 1972' },
      { query: 'New Trolls Concerto Grosso live', linerNote: 'Barroco y rock sinfónico en vivo' },
      { query: 'Locanda delle Fate Forse le lucciole', linerNote: 'Lirismo progresivo italiano (1977)' }
    ]
  },
  {
    match: /tango\s+olvidado|tango\s+porte[ñn]|tango\s+de\s+vanguardia|tango\s+buenos\s+aires/i,
    subtitle: 'Curaduría DJ · Tangos esenciales, olvidados y de vanguardia de Buenos Aires (Gobbi, Pugliese, Troilo, Fernández Fierro).',
    picks: [
      { query: 'Alfredo Gobbi Orlando Goni tango', linerNote: 'El violín más elegante del tango porteño' },
      { query: 'Osvaldo Pugliese La Yumba en vivo', linerNote: 'El pulso dramático de Villa Crespo' },
      { query: 'Anibal Troilo Roberto Goyeneche Garua', linerNote: 'Pichuco y el Polaco en estado puro' },
      { query: 'Horacio Salgan Quinteto Real A Fuego Lento', linerNote: 'Virtuosismo camarístico de Buenos Aires' },
      { query: 'Astor Piazzolla Adios Nonino en vivo', linerNote: 'Revolución del Nuevo Tango' },
      { query: 'Orquesta Tipica Fernandez Fierro en vivo', linerNote: 'Tango de vanguardia y potencia rockera' },
      { query: 'Astillero Julian Peralta tango en vivo', linerNote: 'Tango contemporáneo de Buenos Aires' },
      { query: 'Carlos Di Sarli Bahia Blanca', linerNote: 'El señor del tango y su cadencia milonguera' },
      { query: 'Edmundo Rivero Sur tango', linerNote: 'La voz grave de los barrios del sur' },
      { query: 'Dino Saluzzi bandoneon live', linerNote: 'Bandoneón poético del norte al sur' }
    ]
  },
  {
    match: /m[uú]sica\s+africana|afrobeat|african\s+music|rock\s+del\s+desierto/i,
    subtitle: 'Curaduría DJ · Joyas extraordinarias de África (Fela Kuti, Mulatu Astatke, Ali Farka Touré, Tinariwen, Orchestra Baobab).',
    picks: [
      { query: 'Mulatu Astatke Tezeta Ethio Jazz', linerNote: 'El padre del Ethio-Jazz de Addis Abeba' },
      { query: 'Fela Kuti Zombie live', linerNote: 'Afrobeat volcánico de Lagos' },
      { query: 'Orchestra Baobab Utrus Horas', linerNote: 'Sabor afro-cubano de Dakar, Senegal' },
      { query: 'Ali Farka Toure Talking Timbuktu', linerNote: 'Blues del desierto desde Malí' },
      { query: 'Tinariwen Tiny Desk Concert', linerNote: 'Poetas guitarristas del Sahara' },
      { query: 'Mdou Moctar KEXP live', linerNote: 'Guitarra tuareg eléctrica del desierto' },
      { query: 'Ebo Taylor Love and Death', linerNote: 'Highlife y afrobeat de Ghana' },
      { query: 'William Onyeabor Fantastic Man', linerNote: 'Sintetizadores funk de culto de Nigeria' },
      { query: 'Franco T.P. OK Jazz Mario', linerNote: 'Soukous y rumba congoleña inmortal' },
      { query: 'Bonga Mona Ki Ngi Xica', linerNote: 'Semba y emoción profunda de Angola' }
    ]
  }
];

export function shouldUseCrateDigger(topic: string, style: string): boolean {
  if (style !== 'musica') return false;
  const clean = String(topic || '').trim();
  if (clean.length < 4) return false;
  return CRATE_DIGGER_TRIGGER_RE.test(clean);
}

async function askGeminiCrateDigPicks(topic: string): Promise<{
  subtitle: string;
  picks: CrateDigQueryItem[];
} | null> {
  try {
    const base = String(supabaseUrl).trim().replace(/\/+$/, '');
    const prompt =
      `Actuá como un gran DJ coleccionista de vinilos (estilo NTS Radio / FIP / KEXP / Gilles Peterson). ` +
      `El usuario pidió: "${topic}". ` +
      `Respondé SOLO un JSON válido sin texto extra con este formato exacto: ` +
      `{"subtitle":"Curaduría DJ · <1 frase inspiradora en español sobre esta escena>",` +
      `"picks":[{"query":"<Artista + tema o sesión en vivo exacta en YouTube>","linerNote":"<nota breve de 6 palabras>"}]} ` +
      `con exactamente 10 joyas musicales reales, variadas (artistas distintos) y preferentemente sesiones en vivo (KEXP, Tiny Desk, live), discos completos o versiones icónicas.`;

    const res = await fetch(`${base}/functions/v1/lecturas-rss?mode=atlas-chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {})
      },
      body: JSON.stringify({
        prompt,
        context: 'crate-digger'
      }),
      signal: AbortSignal.timeout(6000)
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    const rawText = String(json?.reply || json?.text || JSON.stringify(json || ''));
    const match = rawText.match(/\{[\s\S]*"picks"\s*:\s*\[[\s\S]*\]\s*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]);
    if (!Array.isArray(parsed?.picks) || parsed.picks.length < 3) return null;
    const picks: CrateDigQueryItem[] = parsed.picks
      .map((p: any) => ({
        query: String(p?.query || '').trim(),
        linerNote: String(p?.linerNote || '').trim()
      }))
      .filter((p: CrateDigQueryItem) => p.query.length >= 4)
      .slice(0, 12);
    if (picks.length < 3) return null;
    return {
      subtitle:
        String(parsed.subtitle || '').trim() ||
        `Curaduría DJ de ATLAS · Joyas seleccionadas de ${topic}.`,
      picks
    };
  } catch {
    return null;
  }
}

export async function runAtlasCrateDigger(
  topic: string,
  targetCount = 12
): Promise<CrateDigResult | null> {
  const cleanTopic = String(topic || '').trim();
  if (!cleanTopic) return null;

  // 1) Coincidencia instantánea con colecciones maestras (0ms) o cerebro curador Gemini
  const builtin = BUILTIN_CRATE_RECIPES.find((r) => r.match.test(cleanTopic));
  const recipe = builtin
    ? { subtitle: builtin.subtitle, picks: builtin.picks }
    : await askGeminiCrateDigPicks(cleanTopic);

  if (!recipe || recipe.picks.length === 0) return null;

  // 2) Buscar cada joya exacta en YouTube en paralelo (5 workers concurrentes)
  const rawResults: CrateDigResult['videos'] = [];
  const seenIds = new Set<string>();
  let cursor = 0;

  const worker = async () => {
    while (cursor < recipe.picks.length) {
      const pick = recipe.picks[cursor++];
      try {
        const hits = await searchYouTubeVideos(pick.query, 4);
        const good = (hits || []).find(
          (h) => h?.videoId && /^[A-Za-z0-9_-]{11}$/.test(h.videoId) && !seenIds.has(h.videoId)
        );
        if (good) {
          seenIds.add(good.videoId);
          rawResults.push({
            videoId: good.videoId,
            title: good.title || pick.query,
            channelTitle: good.channelTitle || 'Curaduría ATLAS',
            thumbnail: good.thumbnail || `https://i.ytimg.com/vi/${good.videoId}/hqdefault.jpg`,
            durationSec: 360,
            viewsCount: 120000,
            publishedAt: good.publishedAt,
            reason: pick.linerNote || 'Joya seleccionada por ATLAS DJ'
          });
        }
      } catch {
        // continuar con el resto
      }
    }
  };

  await Promise.all(Array.from({ length: 5 }, worker));
  if (rawResults.length < 3) return null;

  // 3) Filtrar Error 150 conocidos + anti-clickbait + diversidad + Ritmo de Director
  const sequenced = await curateAndSequenceEditorialSignal(rawResults, {
    targetCount: Math.min(targetCount, rawResults.length),
    topic: cleanTopic,
    style: 'musica',
    maxPerChannel: 2
  });

  if (sequenced.length < 3) return null;
  return {
    curatorSubtitle: recipe.subtitle,
    videos: sequenced
  };
}
