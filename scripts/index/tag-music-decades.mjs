#!/usr/bin/env node
/**
 * YOUAPP TV — ATLAS Music Decade Tagger V1 (US$ 0)
 * Etiqueta automáticamente `decade-1950s`..`decade-2020s` en los temas curados
 * (`joya-oculta` / `musica-oro`) de `public.youapp_index` usando:
 *  1) Año explícito en título (ignorando años de remasterización / 4K / HD).
 *  2) Diccionario curado de artistas icónicos por era (32 países + géneros globales).
 *  3) Tags de género/movimiento con era definida (city-pop, krautrock, bossa-nova, etc.).
 */
import fs from 'node:fs';
import path from 'node:path';

function loadEnv(fp) {
  if (!fs.existsSync(fp)) return;
  for (const line of fs.readFileSync(fp, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq > 0 && !process.env[t.slice(0, eq).trim()]) {
      process.env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    }
  }
}

const DECADE_TAGS = new Set([
  'decade-1950s',
  'decade-1960s',
  'decade-1970s',
  'decade-1980s',
  'decade-1990s',
  'decade-2000s',
  'decade-2010s',
  'decade-2020s'
]);

function yearToDecadeTag(year) {
  if (!Number.isFinite(year) || year < 1940 || year > 2029) return null;
  if (year < 1960) return 'decade-1950s';
  const dec = Math.floor(year / 10) * 10;
  return `decade-${dec}s`;
}

// Artistas canónicos -> década principal de su repertorio clásico (normalizado sin tildes, minúsculas)
const ARTIST_DECADES = [
  // 1950s (y clásicos fundacionales)
  ['decade-1950s', [
    'carlos gardel', 'anibal troilo', 'osvaldo pugliese', 'juan darienzo', 'carlos di sarli',
    'roberto goyeneche', 'julio sosa', 'atahuallpa yupanqui', 'atahualpa yupanqui',
    'chet baker', 'billie holiday', 'ella fitzgerald', 'louis armstrong', 'frank sinatra',
    'nat king cole', 'miles davis', 'dave brubeck', 'thelonious monk', 'charles mingus',
    'chuck berry', 'little richard', 'elvis presley', 'buddy holly', 'ray charles',
    'edith piaf', 'georges brassens', 'jacques brel', 'amalia rodrigues', 'beny more',
    'benny more', 'celia cruz', 'compay segundo', 'buena vista social club', 'pedro infante',
    'jose alfredo jimenez', 'chavela vargas', 'agustin lara', 'trio los panchos',
    'chabuca granda', 'violeta parra', 'lucho gatica', 'domenico modugno', 'renato carosone',
    'umm kulthum', 'fairuz', 'ravi shankar', 'jan johansson', 'cornelis vreeswijk'
  ]],
  // 1960s
  ['decade-1960s', [
    'the beatles', 'beatles', 'rolling stones', 'jimi hendrix', 'the doors', 'bob dylan',
    'aretha franklin', 'otis redding', 'sam cooke', 'marvin gaye', 'etta james', 'nina simone',
    'james brown', 'the temptations', 'the supremes', 'smokey robinson', 'four tops',
    'velvet underground', 'beach boys', 'simon and garfunkel', 'creedence clearwater',
    'john coltrane', 'bill evans', 'stan getz', 'antonio carlos jobim', 'tom jobim',
    'joao gilberto', 'astrud gilberto', 'vinicius de moraes', 'elis regina', 'jorge ben',
    'chico buarque', 'caetano veloso', 'gilberto gil', 'gal costa', 'os mutantes',
    'almendra', 'manal', 'los gatos', 'vox dei', 'sandro', 'palito ortega', 'leonardo favio',
    'mercedes sosa', 'astor piazzolla', 'horacio guarany', 'los chalchaleros',
    'serge gainsbourg', 'francoise hardy', 'charles aznavour', 'mina', 'adriano celentano',
    'fabrizio de andre', 'lucio battisti', 'ennio morricone', 'nino rota', 'piero umiliani',
    'raphael', 'joan manuel serrat', 'nino bravo', 'los bravos', 'los saicos',
    'desmond dekker', 'toots and the maytals', 'skatalites', 'prince buster',
    'miriam makeba', 'hugh masekela', 'abdullah ibrahim', 'mulatu astatke',
    'baris manco', 'selda bagcan', 'erkin koray', 'nass el ghiwane', 'jil jilala',
    'monica zetterlund', 'bo hansson', 'the dubliners', 'van morrison'
  ]],
  // 1970s
  ['decade-1970s', [
    'pink floyd', 'led zeppelin', 'david bowie', 'queen', 'fleetwood mac', 'stevie wonder',
    'curtis mayfield', 'al green', 'bill withers', 'donny hathaway', 'isaac hayes',
    'earth wind and fire', 'parliament', 'funkadelic', 'sly and the family stone',
    'kool and the gang', 'chic', 'donna summer', 'bee gees', 'elton john', 'billy joel',
    'bruce springsteen', 'steely dan', 'eagles', 'supertramp', 'dire straits', 'the clash',
    'ramones', 'talking heads', 'blondie', 'patti smith', 'television', 'joy division',
    'bob marley', 'peter tosh', 'jimmy cliff', 'burning spear', 'lee scratch perry', 'king tubby',
    'kraftwerk', 'can ', 'neu!', 'tangerine dream', 'ash ra tempel', 'popol vuh', 'faust',
    'harmonia', 'cluster', 'klaus schulze', 'amon duul', 'nina hagen', 'scorpions', 'udo lindenberg',
    'abba', 'thin lizzy', 'rory gallagher', 'horslips',
    'sui generis', 'la maquina de hacer pajaros', 'seru giran', 'pescado rabioso', 'invisible',
    'luis alberto spinetta', 'spinetta', 'charly garcia', 'pappo', 'pappos blues',
    'color humano', 'aquelarre', 'crucis', 'arco iris', 'león gieco', 'leon gieco',
    'tim maia', 'milton nascimento', 'arthur verocai', 'azymuth', 'cartola', 'djavan',
    'rita lee', 'raul seixas', 'secos e molhados', 'marcos valle', 'lo borges', 'hermeto pascoal',
    'hector lavoe', 'willie colon', 'ruben blades', 'fania all stars', 'ismael rivera',
    'joe arroyo', 'fruko y sus tesos', 'los mirlos', 'juaneco y su combo', 'los destellos',
    'victor jara', 'los jaivas', 'inti illimani', 'eduardo mateo', 'jaime roos', 'alfredo zitarrosa',
    'simon diaz', 'aldemonio', 'oscar d leon', 'jose jose', 'juan gabriel', 'camilo sesto',
    'paco de lucia', 'camaron de la isla', 'triana', 'joaquin sabina', 'nino bravo',
    'fela kuti', 'tony allen', 'william onyeabor', 'ebo taylor', 'pat thomas', 'gyedu blay',
    'orchestra baobab', 'mahmoud guinia', 'ziad rahbani', 'roger fakhr', 'issam hajali',
    'herbie hancock', 'weather report', 'chick corea', 'ryo fukui', 'casiopea', 'haruomi hosono',
    'yellow magic orchestra', 'franco battiato', 'lucio dalla', 'paolo conte', 'pino daniele',
    'vasco rossi', 'umberto tozzi', 'alain bashung', 'jean michel jarre', 'cerrone',
    'neil young', 'joni mitchell', 'leonard cohen', 'rush', 'ac dc', 'ac/dc', 'bee gees'
  ]],
  // 1980s
  ['decade-1980s', [
    'michael jackson', 'prince', 'madonna', 'whitney houston', 'george michael', 'wham',
    'the smiths', 'the cure', 'depeche mode', 'new order', 'tears for fears', 'duran duran',
    'pet shop boys', 'eurythmics', 'a ha', 'a-ha', 'simple minds', 'u2', 'the police',
    'sting', 'phil collins', 'genesis', 'peter gabriel', 'kate bush', 'sade', 'chaka khan',
    'luther vandross', 'anita baker', 'toto', 'journey', 'hall and oates', 'guns n roses',
    'metallica', 'iron maiden', 'bon jovi', 'van halen', 'inxs', 'midnight oil', 'crowded house',
    'men at work', 'bryan adams', 'roxette', 'tatsuro yamashita', 'mariya takeuchi',
    'miki matsubara', 'taeko ohnuki', 'anri', 'toshiki kadomatsu', 'junko ohashi',
    'ryuichi sakamoto', 'masayoshi takanaka', 'meiko nakahara', 'momoko kikuchi',
    'soda stereo', 'gustavo cerati', 'patricio rey', 'los redondos', 'indio solari',
    'sumo', 'luca prodan', 'virus', 'federico moura', 'los abuelos de la nada',
    'miguel abuelo', 'fito paez', 'andres calamaro', 'los fabulosos cadillacs',
    'los enanitos verdes', 'git ', 'la torre', 'sandra mihanovich', 'celeste carballo',
    'los violadores', 'riff ', 'rata blanca', 'los prisioneros', 'caifanes', 'el tri',
    'hombres g', 'mecano', 'radio futura', 'alaska y dinarama', 'nachapop', 'nacha pop',
    'el ultimo de la fila', 'heroes del silencio', 'tino casal', 'duncan dhu', 'miguel bose',
    'luis miguel', 'franco de vita', 'ricardo montaner', 'yordano', 'ilan chester',
    'juan luis guerra', 'eddie santiago', 'frankie ruiz', 'gilberto santa rosa',
    'legiao urbana', 'paralamas', 'titas', 'barao vermelho', 'cazuza', 'lulu santos',
    'marisa monte', 'seu jorge', 'youssou ndour', 'baaba maal', 'ismael lo', 'cheikh lo',
    'brenda fassie', 'lucky dube', 'johnny clegg', 'yvonne chaka chaka', 'sipho hotstix',
    'nena ', 'falco', 'alphaville', 'modern talking', 'eros ramazzotti', 'laura pausini',
    'mylène farmer', 'mylene farmer', 'indochine', 'etienne daho', 'desireless',
    'sezen aksu', 'tarkan', 'cheb khaled', 'cheb hasni', 'najat aatabou'
  ]],
  // 1990s
  ['decade-1990s', [
    'nirvana', 'pearl jam', 'soundgarden', 'alice in chains', 'radiohead', 'oasis', 'blur',
    'pulp', 'suede', 'the verve', 'massive attack', 'portishead', 'tricky', 'bjork',
    'daft punk', 'air ', 'st germain', 'chemical brothers', 'prodigy', 'underworld',
    'aphex twin', 'boards of canada', 'red hot chili peppers', 'rage against the machine',
    'smashing pumpkins', 'foo fighters', 'green day', 'weezer', 'beck', 'jeff buckley',
    'elliott smith', 'mazzy star', 'cocteau twins', 'my bloody valentine', 'slowdive',
    'lauryn hill', 'erykah badu', 'd angelo', 'dangelo', 'maxwell', 'jill scott',
    'a tribe called quest', 'nas ', 'wu tang', 'notorious big', '2pac', 'tupac',
    'dr dre', 'snoop dogg', 'outkast', 'fugees', 'tlc ', 'mary j blige', 'mariah carey',
    'celine dion', 'alanis morissette', 'shania twain', 'the cranberries', 'sinead oconnor',
    'the cardigans', 'jamiroquai', 'savage garden', 'silverchair', 'nick cave',
    'divididos', 'las pelotas', 'los piojos', 'la renga', 'bersuit', 'babasonicos',
    'los autenticos decadentes', 'los pericos', 'los cafres', 'los rodriguez', 'ataque 77',
    'attaqque 77', 'attaqq', 'attake', 'turf', 'juani', 'juana molina', 'illya kuryaki',
    'todos tus muertos', 'viejas locas', 'los caballeros de la quema', 'vilma palma',
    'cafe tacvba', 'molotov', 'zoe ', 'mana ', 'julieta venegas', 'selena', 'aterciopelados',
    'carlos vives', 'shakira', 'juanes', 'la ley', 'los tres', 'el cuarteto de nos',
    'la vela puerca', 'no te va gustar', 'jarabe de palo', 'extremoduro', 'alejandro sanz',
    'estopa', 'manolo garcia', 'moby', 'manu chao', 'mc solaar', 'iam ', 'booba',
    'buena vista', 'orishas', 'marc anthony', 'ricky martin', 'chayanne', 'daddy yankee',
    'nujabes', 'fishmans', 'cornelius', 'pizzicato five', 'hikaru utada', 'seo taiji',
    'ar rahman', 'a r rahman', 'nusrat fateh ali khan', 'esbjorn svensson', 'mariza', 'madredeus'
  ]],
  // 2000s
  ['decade-2000s', [
    'amy winehouse', 'coldplay', 'arctic monkeys', 'the strokes', 'interpol', 'franz ferdinand',
    'arcade fire', 'vampire weekend', 'mgmt', 'phoenix', 'justice', 'lcd soundsystem',
    'gorillaz', 'white stripes', 'the killers', 'muse', 'linkin park', 'system of a down',
    'queens of the stone age', 'kanye west', 'jay z', 'eminem', 'kendrick', 'j dilla',
    'mf doom', 'madlib', 'nujabes', 'alicia keys', 'john mayer', 'norah jones', 'corinne bailey',
    'adele', 'duffy', 'beyonce', 'rihanna', 'justin timberlake', 'nelly furtado', 'feist',
    'jose gonzalez', 'robyn', 'lykke li', 'little dragon', 'dungen', 'gotan project',
    'bajofondo', 'kevin johansen', 'lisandro aristimuno', 'callejeros', 'intoxicados',
    'miranda!', 'el mato a un policia motorizado', 'calle 13', 'residente', 'jorge drexler',
    'natalia lafourcade', 'leon larregui', 'bomba estereo', 'chocquibtown', 'vetusta morla',
    'love of lesbian', 'stromae', 'zaz ', 'camille', 'carla bruni', 'tiziano ferro',
    'cesare cremonini', 'marisa monte', 'tribalistas', 'seu jorge', 'criolo', 'emicida',
    'hindi zahra', 'oum ', 'mashrou leila', 'ibrahim maalouf', 'bigbang', 'girls generation',
    'perfume', 'radwimps', 'tame impala', 'empire of the sun', 'cut copy', 'chet faker',
    'ludovico einaudi', 'max richter', 'olafur arnalds', 'nils frahm', 'damien rice', 'hozier'
  ]],
  // 2010s
  ['decade-2010s', [
    'frank ocean', 'kendrick lamar', 'tyler the creator', 'anderson paak', 'thundercat',
    'kamasi washington', 'robert glasper', 'hiatus kaiyote', 'khruangbin', 'mac demarco',
    'tame impala', 'king gizzard', 'flume', 'rufus du sol', 'parcel', 'parcels',
    'tom misch', 'jorja smith', 'michael kiwanuka', 'leon bridges', 'celeste', 'sault',
    'solange', 'sza', 'the weeknd', 'bruno mars', 'billie eilish', 'lana del rey',
    'lorde', 'fka twigs', 'james blake', 'bon iver', 'fleet foxes', 'first aid kit',
    'rosalia', 'c tangana', 'bad bunny', 'j balvin', 'karol g', 'ozuna', 'maluma',
    'mon laferte', 'silvana estrada', 'i le', 'nathy peluso', 'wos ', 'trueno', 'duki',
    'bizarrap', 'ca7riel', 'paco amoroso', 'conociendo rusia', 'bandalos chinos', 'ustedes senalemelo',
    'ustedes', 'marilina bertoldi', 'louta', 'dillom', 'nicki nicole', 'maria becerra',
    'wizkid', 'burna boy', 'davido', 'tiwa savage', 'tems', 'rema', 'black coffee',
    'bts ', 'blackpink', 'iu ', 'hyukoh', 'se so neon', 'fujii kaze', 'yoasobi', 'vaundy',
    'lamp ', 'mitski', 'japanese breakfast', 'altin gun', 'gaye su akyol', 'bab l bluz',
    'yasmine hamdan', 'nduduzo makhathini', 'bcuc', 'dj lag', 'santrofi', 'ata kak',
    'angele', 'aya nakamura', 'l imperatrice', 'polo and pan', 'french kiwi juice', 'fkj',
    'calcutta', 'liberato', 'maneskin', 'nu genea', 'salvador sobral', 'dino d santiago',
    'hermanos gutierrez', 'the marias', 'cuco', 'omar apollo', 'kali uchis'
  ]],
  // 2020s
  ['decade-2020s', [
    'milo j', 'luck ra', 'emilia mernes', 'tiago pzk', 'tini', 'quevedo', 'feid', 'rauw alejandro',
    'peso pluma', 'young miko', 'bad gyal', 'mora', 'myke towers', 'olivia rodrigo',
    'sabrina carpenter', 'chappell roan', 'fred again', 'peggy gou', 'kaytranada',
    'jungle', 'raye', 'cleo sol', 'ezra collective', 'yussef dayes', 'badbadnotgood',
    'domi and jd beck', 'laufey', 'newjeans', 'le sserafim', 'stray kids', 'ado ',
    'asake', 'ayra starr', 'tyla', 'uncle waffles', 'kabza de small', 'angelina mango'
  ]]
];

const TAG_TO_DECADE = {
  'tango-clasico': 'decade-1950s',
  'swing': 'decade-1950s',
  'bebop': 'decade-1950s',
  'cool-jazz': 'decade-1950s',
  'bossa-nova': 'decade-1960s',
  'motown': 'decade-1960s',
  'bolero-culto': 'decade-1960s',
  'tropicalia': 'decade-1960s',
  'krautrock-ambient': 'decade-1970s',
  'afrobeat': 'decade-1970s',
  'deep-funk': 'decade-1970s',
  'samba-soul': 'decade-1970s',
  'italian-library': 'decade-1970s',
  'city-pop': 'decade-1980s',
  'boogie-funk': 'decade-1980s',
  'synthpop': 'decade-1980s',
  'post-punk': 'decade-1980s',
  'trip-hop': 'decade-1990s',
  'downtempo': 'decade-1990s',
  'neo-soul': 'decade-1990s',
  'grunge': 'decade-1990s',
  'britpop': 'decade-1990s',
  'french-touch': 'decade-1990s',
  'nu-jazz': 'decade-2000s',
  'neoclassical': 'decade-2010s',
  'lo-fi': 'decade-2010s',
  'afropop': 'decade-2020s',
  'amapiano': 'decade-2020s'
};

function normalize(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractExplicitYearFromTitle(rawTitle) {
  if (!rawTitle) return null;
  // Eliminar años que son claramente de remasterización, reedición o resolución
  const cleaned = String(rawTitle)
    .replace(/\b(remaster(?:ed)?|reissue|hd|4k|uhd|upscale|restored|anniversary|edition|mix|version)\s*[-:(]?\s*(19[5-9]\d|20[0-2]\d)\b/gi, '')
    .replace(/\b(19[5-9]\d|20[0-2]\d)\s*(remaster(?:ed)?|reissue|hd|4k|mix|edition|version|digital)\b/gi, '');

  // Preferir año entre paréntesis o corchetes: (1974), [1983]
  const paren = cleaned.match(/[([](19[4-9]\d|20[0-2]\d)[)\]]/);
  if (paren) return Number(paren[1]);

  // Año suelto razonable en el título
  const bare = cleaned.match(/\b(19[5-9]\d|20[0-2]\d)\b/);
  if (bare) return Number(bare[1]);
  return null;
}

function inferDecade(row) {
  const tags = Array.isArray(row.tags) ? row.tags : [];
  for (const t of tags) {
    if (DECADE_TAGS.has(t)) return null; // Ya tiene década
  }

  // 1. Año explícito en título (confianza máxima si es <= 2005 o explícito)
  const yr = extractExplicitYearFromTitle(row.title);
  if (yr) {
    const tag = yearToDecadeTag(yr);
    if (tag) return tag;
  }

  // 2. Diccionario de artistas icónicos
  const hay = ` ${normalize(row.title)} ${normalize(row.creator_name)} `;
  for (const [decTag, artists] of ARTIST_DECADES) {
    for (const a of artists) {
      if (hay.includes(` ${a} `) || hay.includes(` ${a}`) && a.length >= 7) {
        return decTag;
      }
    }
  }

  // 3. Tags de género/movimiento con era clara
  for (const t of tags) {
    if (TAG_TO_DECADE[t]) return TAG_TO_DECADE[t];
    const m = t.match(/\b(19[5-9]0s|20[0-2]0s|[5-9]0s)\b/i);
    if (m) {
      const s = m[1].toLowerCase();
      if (s.length === 3) return `decade-19${s}`;
      return `decade-${s}`;
    }
  }

  return null;
}

async function main() {
  loadEnv(path.resolve(process.cwd(), '.env'));
  loadEnv(path.resolve(process.cwd(), '.env.local'));
  const sbUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const sbKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!sbUrl || !sbKey) {
    console.error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  console.log('🕰️  ATLAS Music Decade Tagger V1 — escaneando catálogo musical embebible...');

  const stats = {
    scanned: 0,
    alreadyTagged: 0,
    updated: 0,
    unmatched: 0,
    byDecade: {}
  };

  let lastId = '';
  const pageSize = 500;
  const pendingUpdates = [];

  while (true) {
    const cursor = lastId ? `&id=gt.${encodeURIComponent(lastId)}` : '';
    const url = `${sbUrl}/rest/v1/youapp_index?select=id,title,creator_name,tags&embeddable=eq.true&tags=cs.{joya-oculta}${cursor}&order=id.asc&limit=${pageSize}`;
    const res = await fetch(url, {
      headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` }
    });
    if (!res.ok) {
      console.error('Error leyendo página:', res.status, await res.text());
      break;
    }
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) break;

    for (const row of rows) {
      stats.scanned++;
      lastId = row.id;
      const tags = Array.isArray(row.tags) ? row.tags : [];
      if (tags.some((t) => DECADE_TAGS.has(t))) {
        stats.alreadyTagged++;
        continue;
      }
      const dec = inferDecade(row);
      if (!dec) {
        stats.unmatched++;
        continue;
      }
      stats.byDecade[dec] = (stats.byDecade[dec] || 0) + 1;
      pendingUpdates.push({ id: row.id, tags: Array.from(new Set([...tags, dec])) });
    }

    if (rows.length < pageSize) break;
  }

  console.log(`🔎 Escaneados: ${stats.scanned} | Ya etiquetados: ${stats.alreadyTagged} | A actualizar: ${pendingUpdates.length} | Sin década clara: ${stats.unmatched}`);

  // Aplicar PATCH en lotes concurrentes de 25 sobre PK `id`
  const CONCURRENCY = 25;
  for (let i = 0; i < pendingUpdates.length; i += CONCURRENCY) {
    const slice = pendingUpdates.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      slice.map(async (u) => {
        try {
          const r = await fetch(`${sbUrl}/rest/v1/youapp_index?id=eq.${u.id}`, {
            method: 'PATCH',
            headers: {
              apikey: sbKey,
              Authorization: `Bearer ${sbKey}`,
              'Content-Type': 'application/json',
              Prefer: 'return=minimal'
            },
            body: JSON.stringify({ tags: u.tags })
          });
          return r.ok;
        } catch {
          return false;
        }
      })
    );
    stats.updated += results.filter(Boolean).length;
    if ((i / CONCURRENCY) % 20 === 0 && i > 0) {
      console.log(`   ... progreso: ${stats.updated}/${pendingUpdates.length} actualizados`);
    }
  }

  console.log(`\n✅ ETIQUETADO POR DÉCADA COMPLETADO (${stats.updated} temas actualizados):`);
  for (const d of Array.from(DECADE_TAGS).sort()) {
    console.log(`   • ${d}: +${stats.byDecade[d] || 0}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
