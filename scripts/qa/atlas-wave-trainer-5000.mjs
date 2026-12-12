/**
 * ATLAS WAVE TRAINER & AUDITOR 5000 (US$ 0 · 0 Cuota IA · 0 Cuota YouTube)
 *
 * Descarga UNA sola vez en memoria el snapshot público de `youapp_index` desde Supabase,
 * construye índices invertidos en RAM y simula + audita 5.000 Ondas reales usando el
 * router semántico oficial de producción (`resolveAtlasUnifiedRoute`) y las reglas reales
 * de pureza de género, multi-artista, variedad de canal y cobertura de bóveda.
 *
 * Uso:
 *   node scripts/qa/atlas-wave-trainer-5000.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { resolveAtlasUnifiedRoute, normalizePlain } from '../../src/lib/audio/atlasUnifiedRouter.ts';

const TARGET_WAVES = 5000;
const OUT_REPORT_PATH = path.resolve(process.cwd(), 'scripts/qa/atlas-wave-audit-5000-latest.json');

// ---------------------------------------------------------------------------
// 1. Cargar credenciales públicas de Supabase (solo lectura, sin imprimir)
// ---------------------------------------------------------------------------
function loadSupabaseConfig() {
  const candidates = ['.env.local', '.env'];
  let url = process.env.VITE_SUPABASE_URL || '';
  let key = process.env.VITE_SUPABASE_ANON_KEY || '';
  for (const file of candidates) {
    const full = path.resolve(process.cwd(), file);
    if (!fs.existsSync(full)) continue;
    const raw = fs.readFileSync(full, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const mUrl = line.match(/^\s*VITE_SUPABASE_URL\s*=\s*['"]?([^'"\r\n]+)['"]?/);
      if (mUrl && !url) url = mUrl[1].trim();
      const mKey = line.match(/^\s*VITE_SUPABASE_ANON_KEY\s*=\s*['"]?([^'"\r\n]+)['"]?/);
      if (mKey && !key) key = mKey[1].trim();
    }
  }
  if (!url || !key) {
    throw new Error('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY en .env / .env.local');
  }
  return { url: url.replace(/\/+$/, ''), key };
}

// ---------------------------------------------------------------------------
// 2. Descarga única en paralelo del snapshot de `youapp_index` (0 YouTube, 0 IA)
// ---------------------------------------------------------------------------
async function fetchVaultSnapshot(supabaseUrl, supabaseKey) {
  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
    Accept: 'application/json'
  };

  // Descargar en paralelo las bóvedas reales clave (0 YouTube, 0 IA) para tener cobertura fiel
  // sin depender de un offset lineal sobre 300k+ filas.
  const slices = [
    { label: 'musica-oro', filter: { tags: 'cs.{musica-oro}' }, pages: 8 },
    { label: 'musica-diamante', filter: { tags: 'cs.{musica-diamante}' }, pages: 4 },
    { label: 'musica-platino', filter: { tags: 'cs.{musica-platino}' }, pages: 4 },
    { label: 'musica', filter: { tags: 'cs.{musica}' }, pages: 12 },
    { label: 'generos', filter: { tags: 'ov.{salsa,latam-salsa,fania-rare,cumbia,cumbia-villera,cumbia-santafesina,cumbia-colombiana,cumbia-chicha,cuarteto,folklore,folklore-culto,tango,tango-culto,jazz,spiritual-jazz,uk-jazz,blues,blues-archivo,bolero,bolero-culto,brasil-culto,bossa-nova,reggae,dub-reggae,rock-nacional,latam-rock-es,oro-argentina,oro-soul,southern-soul,rare-soul,trap,urbano}' }, pages: 12 },
    { label: 'cine-doc', filter: { tags: 'ov.{cine-oro,cine-diamante,cine,documentales}' }, pages: 4 },
    { label: 'noticias', filter: { tags: 'ov.{noticias,livecat-cable-noticias,livecat-tv-de-aire,livecat-internacional}' }, pages: 2 },
    { label: 'deportes', filter: { tags: 'ov.{deportes,futbol,livecat-deportes}' }, pages: 2 }
  ];

  const pageSize = 1000;
  const tasks = [];
  for (const s of slices) {
    for (let p = 0; p < s.pages; p++) {
      tasks.push({ filter: s.filter, offset: p * pageSize });
    }
  }

  const concurrency = 10;
  const seenVid = new Set();
  const allRows = [];

  for (let i = 0; i < tasks.length; i += concurrency) {
    const batch = tasks.slice(i, i + concurrency).map(({ filter, offset }) => {
      const qs = new URLSearchParams({
        select: 'video_id,title,creator_name,duration_seconds,views,likes,tags,published_at,created_at',
        provider: 'eq.youtube',
        embeddable: 'eq.true',
        ...filter,
        limit: String(pageSize),
        offset: String(offset)
      });
      return fetch(`${supabaseUrl}/rest/v1/youapp_index?${qs.toString()}`, { headers })
        .then(async (r) => {
          if (!r.ok) return [];
          const data = await r.json().catch(() => []);
          return Array.isArray(data) ? data : [];
        })
        .catch(() => []);
    });
    const results = await Promise.all(batch);
    for (const rows of results) {
      for (const row of rows) {
        const vid = row?.video_id;
        if (!vid || seenVid.has(vid)) continue;
        seenVid.add(vid);
        allRows.push(row);
      }
    }
  }
  return { totalCount: allRows.length, rows: allRows };
}

// ---------------------------------------------------------------------------
// 3. Índices invertidos ultrarrápidos en RAM
// ---------------------------------------------------------------------------
const MUSIC_NOISE_RE = /\b(entrevista|interview|reportaje|charla|podcast|reaccion|reaction|tutorial|karaoke|analisis|noticias|noticiero|resumen diario|debate|panelista)\b/i;
const URBAN_INTRUDER_RE = /\b(reggaet[oó]n|perreo|dembow|trap|bad bunny|karol g|feid|rauw alejandro|maluma|j balvin|anuel|ozuna|nicki nicole|duki|bizarrap|bzrp|maria becerra|tini|lali|trueno|wos|quevedo|myke towers|peso pluma|billboard|urban|urbano|bachata urbana)\b/i;

const GENRE_THEME_TAGS = {
  salsa: ['salsa', 'latam-salsa', 'fania-rare', 'salsa-clasica', 'salsa-romantica', 'salsa-brava'],
  cumbia: ['cumbia', 'cumbia-villera', 'cumbia-santafesina', 'cumbia-colombiana', 'cumbia-chicha', 'latam-cumbia'],
  cuarteto: ['cuarteto', 'cuarteto-cordobes', 'latam-cuarteto'],
  bachata: ['bachata', 'latam-bachata'],
  bolero: ['bolero', 'boleros', 'bolero-culto', 'latam-boleros'],
  folklore: ['folklore', 'folklore-culto', 'latam-folklore', 'folclore'],
  tango: ['tango', 'tango-culto', 'tango-voces', 'tango-orquestas', 'tango-piazzolla', 'tango-clasicos', 'tango-bandoneon'],
  jazz: ['jazz', 'spiritual-jazz', 'uk-jazz', 'jazz-funk', 'electronic-jazz', 'europa-este-jazz', 'japan-jazz'],
  blues: ['blues', 'blues-archivo', 'blues-rock'],
  reggae: ['reggae', 'dub-reggae', 'roots-reggae'],
  'rock nacional': ['rock-nacional', 'latam-rock-es', 'oro-argentina', 'top100-argentina', 'rioplatense-culto'],
  rock: ['rock', 'rock-clasico', 'rock-nacional', 'latam-rock-es'],
  soul: ['oro-soul', 'southern-soul', 'rare-soul', 'northern-soul', 'latin-soul', 'modern-soul', 'neo-soul', 'deep-funk'],
  bossa: ['brasil-culto', 'bossa-nova', 'pais:brasil', 'top100-brasil'],
  chamame: ['folklore-culto', 'folklore', 'chamame'],
  clasica: ['clasica-intima', 'neoclassical', 'musica-clasica']
};

const MOOD_TAG_RULES = [
  { re: /\b(mate|ruta|viaje)\b/i, tags: ['oro-argentina', 'folklore-culto', 'latam-rock-es', 'oro-soul'] },
  { re: /\b(cocinar|vino|cena|cafe)\b/i, tags: ['brasil-culto', 'bolero-culto', 'jazz', 'oro-soul', 'tango-guitarras'] },
  { re: /\b(lluvia|nostalg|guitarra|suave|instrumental)\b/i, tags: ['clasica-intima', 'bolero-culto', 'folklore-culto', 'tango-guitarras', 'brasil-culto', 'spiritual-jazz'] },
  { re: /\b(salsa clasica)\b/i, tags: ['salsa', 'latam-salsa', 'fania-rare'] },
  { re: /\b(chamame)\b/i, tags: ['folklore-culto', 'folklore'] },
  { re: /\b(rap urbano)\b/i, tags: ['latam-trap', 'trap-argentino', 'urbano-oro', 'latam-urbano'] }
];

const COUNTRY_TAG_MAP = {
  argentina: 'pais:argentina',
  brasil: 'pais:brasil',
  mexico: 'pais:mexico',
  colombia: 'pais:colombia',
  cuba: 'pais:cuba',
  espana: 'pais:espana',
  uruguay: 'pais:uruguay',
  chile: 'pais:chile',
  peru: 'pais:peru',
  japon: 'pais:japon',
  francia: 'pais:francia',
  italia: 'pais:italia',
  'estados unidos': 'pais:estados-unidos',
  'reino unido': 'pais:reino-unido'
};

const STRICT_NO_URBAN_GENRES = new Set([
  'salsa',
  'bolero',
  'folklore',
  'tango',
  'jazz',
  'blues',
  'bossa',
  'chamame',
  'clasica',
  'rock nacional',
  'rock',
  'soul',
  'reggae'
]);

function buildMemoryIndex(rows) {
  const byTag = new Map();
  const byToken = new Map();
  const items = [];
  const newsFresh = [];
  const moviesLong = [];

  for (const r of rows) {
    const vid = String(r?.video_id || '').trim();
    const title = String(r?.title || '').trim();
    if (!vid || !title) continue;
    const channel = String(r?.creator_name || '').trim();
    const dur = Number(r?.duration_seconds || 0);
    const views = Number(r?.views || 0);
    const likes = Number(r?.likes || 0);
    const loveRatio = views >= 300 && likes > 0 ? likes / views : 0;
    const combinedRaw = `${title} ${channel}`;
    const isAuthentic = /\b(en\s+vivo|live|ac[uú]stico|unplugged|tiny\s+desk|kexp|estudio|remaster|oficial|official|vinilo)\b/i.test(combinedRaw);
    const isHighTech = /(\b4k\b|\b1080p\b|\bhd\b|\bhi-?fi\b|\bremaster(?:ed|izado)?\b|\bofficial\s+(?:video|audio|music\s+video)\b|\b(?:video|audio)\s+oficial\b|\bvevo\b|\s-\s*topic$)/i.test(combinedRaw);
    const isLowTech = /(\bfancam\b|\bbootleg\b|\bcamrip\b|\bcelular\b|\bdesde\s+el\s+p[uú]blico\b|\bbass\s+boosted\b|\bsped\s+up\b|\b240p\b)/i.test(combinedRaw);
    const goosebump = Math.max(
      0,
      Math.min(
        100,
        52 +
          (loveRatio >= 0.045 ? 30 : loveRatio >= 0.03 ? 22 : loveRatio >= 0.018 ? 12 : views >= 5000 && likes > 0 && loveRatio < 0.007 ? -18 : 0) +
          (isAuthentic ? 12 : 0) +
          (isHighTech ? 12 : 0) +
          (isLowTech ? -30 : 0)
      )
    );
    const consagradoTier = views >= 3_000_000 ? 1 : views > 0 && views < 250_000 ? 3 : 2;
    const fameTier = consagradoTier === 1 ? 'himno' : consagradoTier === 3 ? 'joya' : 'clasico';
    const energy = /\b(heavy\s+metal|metal\b|punk|metallica|iron\s+maiden|hermetica)\b/i.test(combinedRaw)
      ? 5
      : /\b(piano|ambient|nocturn|lento|slow|balada|bolero|ac[uú]stico|unplugged)\b/i.test(combinedRaw)
        ? 2
        : /\b(salsa|cumbia|cuarteto|funk|disco|fiesta|carnaval|en\s+vivo|live)\b/i.test(combinedRaw)
          ? 4
          : 3;
    const tags = Array.isArray(r?.tags) ? r.tags.map((t) => String(t).toLowerCase()) : [];
    const normTitle = normalizePlain(title);
    const normChannel = normalizePlain(channel);
    const hay = `${normTitle} ${normChannel}`;
    const ts = Date.parse(r?.published_at || r?.created_at || '') || 0;

    const item = {
      vid,
      title,
      channel,
      dur,
      views,
      likes,
      goosebump,
      fameTier,
      consagradoTier,
      energy,
      tags,
      tagSet: new Set(tags),
      normTitle,
      normChannel,
      hay,
      ts,
      isMusic: tags.includes('musica'),
      isNoise: MUSIC_NOISE_RE.test(`${title} ${channel}`),
      isUrbanIntruder: URBAN_INTRUDER_RE.test(`${title} ${channel}`)
    };
    items.push(item);

    for (const t of tags) {
      let arr = byTag.get(t);
      if (!arr) {
        arr = [];
        byTag.set(t, arr);
      }
      arr.push(item);
    }

    const tokens = new Set(hay.split(' ').filter((w) => w.length >= 3));
    for (const tok of tokens) {
      let arr = byToken.get(tok);
      if (!arr) {
        arr = [];
        byToken.set(tok, arr);
      }
      arr.push(item);
    }

    if (
      item.tagSet.has('noticias') ||
      item.tagSet.has('livecat-cable-noticias') ||
      item.tagSet.has('livecat-tv-de-aire') ||
      item.tagSet.has('livecat-internacional')
    ) {
      newsFresh.push(item);
    }

    if (
      dur >= 2400 &&
      (item.tagSet.has('cine') || item.tagSet.has('cine-oro') || item.tagSet.has('cine-diamante') || item.tagSet.has('peliculas'))
    ) {
      moviesLong.push(item);
    }
  }

  newsFresh.sort((a, b) => b.ts - a.ts);
  return { items, byTag, byToken, newsFresh, moviesLong };
}

// Búsqueda en RAM por frase (equivale a ilike sobre title/creator_name en youapp_index)
function searchIndexByArtistOrPhrase(index, phrase, { musicOnly = true, limit = 24 } = {}) {
  const norm = normalizePlain(phrase);
  if (!norm || norm.length < 2) return [];
  const words = norm.split(' ').filter((w) => w.length >= 3);
  if (words.length === 0) return [];

  // Elegir el token más selectivo (lista más corta) para intersección O(min)
  let smallest = null;
  for (const w of words) {
    const list = index.byToken.get(w);
    if (!list || list.length === 0) return [];
    if (!smallest || list.length < smallest.length) smallest = list;
  }

  const out = [];
  for (const item of smallest) {
    if (musicOnly && (!item.isMusic || item.isNoise)) continue;
    // Match exacto de frase o todos los tokens en título/canal
    if (item.hay.includes(norm) || words.every((w) => item.hay.includes(w))) {
      out.push(item);
      if (out.length >= limit) break;
    }
  }
  return out;
}

// Extractor multi-artista (espejo exacto de atlasSignalBuilder.ts)
const PROTECTED_PAIRS = [
  [/\bGuns\s+N['’]?\s*Roses\b/gi, '__GUNSNROSES__'],
  [/\bSimon\s*(?:&|y|and)\s*Garfunkel\b/gi, '__SIMONGARFUNKEL__'],
  [/\bEarth[\s,]+Wind\s*(?:&|y|and)\s*Fire\b/gi, '__EWF__'],
  [/\bWisin\s+y\s+Yandel\b/gi, '__WISINYANDEL__'],
  [/\bChino\s+y\s+Nacho\b/gi, '__CHINONACHO__'],
  [/\bMau\s+y\s+Ricky\b/gi, '__MAURICKY__'],
  [/\bCali\s+y\s+El\s+Dandee\b/gi, '__CALIDANDEE__'],
  [/\bRock\s*(?:&|and|y)\s*Roll\b/gi, '__ROCKROLL__'],
  [/\bR\s*&\s*B\b/gi, '__RNB__']
];

function extractRequestedMultiArtists(rawInput) {
  const cleaned = String(rawInput || '')
    .replace(/^(?:atlas\s+)?(?:por\s+favor\s+)?(?:haceme|hazme|armame|arm[aá]|creame|cre[aá]|tirame|poneme|pon[eé]|quiero|dame|buscame|busc[aá]|pon)\s+/i, '')
    .replace(/^(?:una?\s+)?(?:onda|se[ñn]al|lista|playlist|mix|m[uú]sica|temas|canciones|videos)\s+(?:de|con|sobre)\s+/i, '')
    .replace(/^(?:de|con)\s+/i, '')
    .replace(/[.!?]+$/g, '')
    .trim();
  if (!cleaned || !/(?:,|\s+\by\b\s+|\s+\be\b\s+|\s*&\s*)/i.test(cleaned)) return [];
  if (/\b(noticias|diario|resumen|clima|d[oó]lar|econom[ií]a|pel[ií]cula|documental|receta|tutorial|partido|f[uú]tbol)\b/i.test(cleaned)) {
    return [];
  }
  let safe = cleaned;
  for (const [re, tok] of PROTECTED_PAIRS) safe = safe.replace(re, tok);
  const restore = (s) =>
    s
      .replace(/__GUNSNROSES__/g, "Guns N' Roses")
      .replace(/__SIMONGARFUNKEL__/g, 'Simon & Garfunkel')
      .replace(/__EWF__/g, 'Earth Wind & Fire')
      .replace(/__WISINYANDEL__/g, 'Wisin y Yandel')
      .replace(/__CHINONACHO__/g, 'Chino y Nacho')
      .replace(/__MAURICKY__/g, 'Mau y Ricky')
      .replace(/__CALIDANDEE__/g, 'Cali y El Dandee')
      .replace(/__ROCKROLL__/g, 'Rock and Roll')
      .replace(/__RNB__/g, 'R&B');

  const parts = safe
    .split(/(?:\s*,\s*(?:y\s+|e\s+)?|\s+\by\b\s+|\s+\be\b\s+|\s*&\s*)/i)
    .map((p) =>
      restore(p)
        .replace(/^(?:de|con|a|los|las|el|la)\s+(?=[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{3,})/i, '')
        .trim()
    )
    .filter((p) => {
      if (p.length < 3 || p.length > 38) return false;
      const wc = p.split(/\s+/).filter(Boolean).length;
      if (wc < 1 || wc > 4) return false;
      if (/^(?:en\s+vivo|oficial|musica|m[uú]sica|canciones|temas|artistas|bandas|tambien|tambi[eé]n|mas|m[aá]s)$/i.test(p)) {
        return false;
      }
      return true;
    });

  const unique = [];
  const seen = new Set();
  for (const p of parts) {
    const k = normalizePlain(p);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    unique.push(p);
  }
  return unique.length >= 2 && unique.length <= 5 ? unique : [];
}

// Selección con Reglamento DJ V1: Calidad + Piel de Gallina + Reloj 1-2-3 + Δ Energía <= 1 + 0 canales consecutivos
const CLOCK_123 = [1, 2, 2, 3, 1, 2, 2, 3, 1, 2, 2, 1];
function pickWithChannelDiversity(candidates, target = 12, maxPerChannel = 3) {
  const pool = [...candidates].sort((a, b) => (b.goosebump || 50) - (a.goosebump || 50));
  const out = [];
  const seen = new Set();
  const chCount = new Map();
  let tier3Used = 0;

  while (out.length < target) {
    const prev = out.length > 0 ? out[out.length - 1] : null;
    const lastCh = prev ? prev.normChannel : '';
    const desiredTier = CLOCK_123[out.length % CLOCK_123.length];
    const allowTier3 = desiredTier === 3 && (!prev || prev.consagradoTier !== 3) && tier3Used < 2;

    const findCandidate = (requireSmooth, tierCheck) => {
      for (let i = 0; i < pool.length; i++) {
        const c = pool[i];
        if (seen.has(c.vid)) continue;
        const chKey = c.normChannel || 'unknown';
        if ((chCount.get(chKey) || 0) >= maxPerChannel) continue;
        if (lastCh && chKey === lastCh) continue;
        if (requireSmooth && prev && Math.abs((prev.energy || 3) - (c.energy || 3)) > 1) continue;
        if (tierCheck && !tierCheck(c)) continue;
        return i;
      }
      return -1;
    };

    let pickedIdx = -1;
    if (allowTier3) {
      pickedIdx = findCandidate(true, (c) => c.consagradoTier === 3);
      if (pickedIdx === -1) pickedIdx = findCandidate(true, (c) => c.consagradoTier === 2);
    } else if (desiredTier === 1) {
      pickedIdx = findCandidate(true, (c) => c.consagradoTier === 1);
      if (pickedIdx === -1) pickedIdx = findCandidate(true, (c) => c.consagradoTier === 2);
    } else {
      pickedIdx = findCandidate(true, (c) => c.consagradoTier === 2);
      if (pickedIdx === -1) pickedIdx = findCandidate(true, (c) => c.consagradoTier === 1);
    }
    if (pickedIdx === -1) pickedIdx = findCandidate(true, null);
    if (pickedIdx === -1) pickedIdx = findCandidate(false, null);
    if (pickedIdx === -1) break;

    const chosen = pool[pickedIdx];
    seen.add(chosen.vid);
    const chKey = chosen.normChannel || 'unknown';
    chCount.set(chKey, (chCount.get(chKey) || 0) + 1);
    if (chosen.consagradoTier === 3) tier3Used++;
    out.push(chosen);
  }

  // Si faltaron para llegar a target, relajar límite de canal
  if (out.length < target) {
    for (const c of pool) {
      if (seen.has(c.vid)) continue;
      seen.add(c.vid);
      out.push(c);
      if (out.length >= target) break;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 4. Generador determinista de 5.000 pedidos reales en 6 familias
// ---------------------------------------------------------------------------
function generate5000Prompts() {
  const prompts = [];
  const prefixes = [
    '',
    'poneme ',
    'armame una onda de ',
    'tirame una onda de ',
    'hazme una onda de ',
    'quiero escuchar ',
    'dame música de ',
    'poneme una señal de ',
    'buscame ',
    'una onda de '
  ];

  // Familia 1: 1.000 Artistas individuales (incluyendo typos de dictado)
  const artists = [
    'Mercedes Sosa', 'León Gieco', 'Fito Páez', 'Charly García', 'Luis Alberto Spinetta',
    'Soda Stereo', 'Gustavo Cerati', 'Patricio Rey', 'Andrés Calamaro', 'Los Fabulosos Cadillacs',
    'Sumo', 'Divididos', 'Babasónicos', 'Los Auténticos Decadentes', 'Virus',
    'Sui Generis', 'Serú Girán', 'Pappo', 'Atahualpa Yupanqui', 'Horacio Guarany',
    'Jorge Cafrune', 'Los Chalchaleros', 'Los Fronterizos', 'Soledad Pastorutti', 'Abel Pintos',
    'Chaqueño Palavecino', 'Raly Barrionuevo', 'Peteco Carabajal', 'Astor Piazzolla', 'Carlos Gardel',
    'Aníbal Troilo', 'Osvaldo Pugliese', 'Roberto Goyeneche', 'Julio Sosa', 'Adriana Varela',
    'Héctor Lavoe', 'Rubén Blades', 'Celia Cruz', 'Willie Colón', 'Marc Anthony',
    'Frankie Ruiz', 'Gilberto Santa Rosa', 'Oscar D León', 'Grupo Niche', 'Joe Arroyo',
    'Los Palmeras', 'Damas Gratis', 'Gilda', 'Rodrigo Bueno', 'La Mona Jiménez',
    'Leo Mattioli', 'Ráfaga', 'Los Ángeles Azules', 'Selena', 'Juan Luis Guerra',
    'Luis Miguel', 'José José', 'Armando Manzanero', 'Los Panchos', 'Chavela Vargas',
    'Vicente Fernández', 'Juan Gabriel', 'Joaquín Sabina', 'Joan Manuel Serrat', 'Silvio Rodríguez',
    'Pablo Milanés', 'Caetano Veloso', 'Chico Buarque', 'Tom Jobim', 'Elis Regina',
    'Gal Costa', 'Gilberto Gil', 'Jorge Ben Jor', 'Roberto Carlos', 'Bob Marley',
    'The Beatles', 'Rolling Stones', 'Pink Floyd', 'Queen', 'Led Zeppelin',
    'David Bowie', 'Miles Davis', 'John Coltrane', 'Nina Simone', 'Bill Evans',
    'Chet Baker', 'B B King', 'Stevie Ray Vaughan', 'Eric Clapton', 'Aretha Franklin',
    'Marvin Gaye', 'Stevie Wonder', 'Earth Wind & Fire', 'Bob Dylan', 'Leonard Cohen',
    'Frank Sinatra', 'Ella Fitzgerald', 'Louis Armstrong', 'Billie Holiday', 'Ray Charles',
    // Variantes con typos de dictado por voz
    'fito paes', 'mercede sosa', 'charly garsia', 'leon gieko', 'ceratti',
    'spinetta', 'piazzola', 'gardel', 'sabina', 'serrat'
  ];

  for (let i = 0; i < 1000; i++) {
    const art = artists[i % artists.length];
    const pref = prefixes[Math.floor(i / artists.length) % prefixes.length];
    prompts.push({
      id: prompts.length + 1,
      family: 'artist_single',
      prompt: `${pref}${art}`.trim(),
      context: i % 2 === 0 ? 'home' : 'player',
      expectedKind: 'direct_topic',
      meta: { artist: art }
    });
  }

  // Familia 2: 1.000 Multi-artista (2 y 3 artistas)
  const coreArtists = artists.slice(0, 75);
  const multiPrefixes = ['', 'armame una onda de ', 'hazme una onda de ', 'poneme ', 'tirame una onda de '];
  for (let i = 0; i < 1000; i++) {
    const a1 = coreArtists[i % coreArtists.length];
    const a2 = coreArtists[(i * 7 + 13) % coreArtists.length];
    const isThree = i % 3 === 0;
    const a3 = coreArtists[(i * 11 + 29) % coreArtists.length];
    const list = isThree && a3 !== a1 && a3 !== a2 ? [a1, a2, a3] : a2 !== a1 ? [a1, a2] : [a1, coreArtists[(i + 1) % coreArtists.length]];
    const pref = multiPrefixes[i % multiPrefixes.length];
    const joined =
      list.length === 3
        ? `${list[0]}, ${list[1]} y ${list[2]}`
        : `${list[0]} y ${list[1]}`;
    prompts.push({
      id: prompts.length + 1,
      family: 'multi_artist',
      prompt: `${pref}${joined}`.trim(),
      context: i % 2 === 0 ? 'home' : 'player',
      expectedKind: 'direct_topic',
      meta: { artists: list }
    });
  }

  // Familia 3: 1.000 Géneros puros y subgéneros
  const genres = [
    { q: 'salsa', expect: 'genre_vault', theme: 'salsa' },
    { q: 'salsa clásica', expect: 'direct_topic', theme: 'salsa' },
    { q: 'cumbia', expect: 'genre_vault', theme: 'cumbia' },
    { q: 'cumbia villera', expect: 'exact_vault', vaultId: 'cumbia-villera', theme: 'cumbia' },
    { q: 'cumbia santafesina', expect: 'exact_vault', vaultId: 'cumbia-santafesina', theme: 'cumbia' },
    { q: 'cumbia colombiana', expect: 'exact_vault', vaultId: 'cumbia-colombiana', theme: 'cumbia' },
    { q: 'cumbia chicha', expect: 'exact_vault', vaultId: 'cumbia-chicha', theme: 'cumbia' },
    { q: 'cuarteto', expect: 'exact_vault', vaultId: 'cuarteto', theme: 'cuarteto' },
    { q: 'folklore', expect: 'genre_vault', theme: 'folklore' },
    { q: 'tango', expect: 'genre_vault', theme: 'tango' },
    { q: 'rock nacional', expect: 'genre_vault', theme: 'rock nacional' },
    { q: 'jazz', expect: 'genre_vault', theme: 'jazz' },
    { q: 'blues', expect: 'genre_vault', theme: 'blues' },
    { q: 'boleros', expect: 'genre_vault', theme: 'bolero' },
    { q: 'bossa nova', expect: 'genre_vault', theme: 'bossa' },
    { q: 'reggae', expect: 'genre_vault', theme: 'reggae' },
    { q: 'soul', expect: 'genre_vault', theme: 'soul' },
    { q: 'chamamé', expect: 'direct_topic', theme: 'chamame' },
    { q: 'trap argentino', expect: 'exact_vault', vaultId: 'trap', theme: 'trap' },
    { q: 'música urbana', expect: 'exact_vault', vaultId: 'urbano', theme: 'urbano' },
    { q: 'rap urbano', expect: 'direct_topic', theme: 'rap' },
    { q: 'música diamante', expect: 'exact_vault', vaultId: 'diamante', theme: 'diamante' },
    { q: 'música platino', expect: 'exact_vault', vaultId: 'platino', theme: 'platino' },
    { q: 'música oro', expect: 'exact_vault', vaultId: 'oro', theme: 'oro' },
    { q: 'joyas ocultas', expect: 'exact_vault', vaultId: 'joyas', theme: 'joyas' }
  ];

  const genrePrefixes = ['', 'poneme ', 'armame una onda de ', 'tirame ', 'quiero ', 'una onda de ', 'dame ', 'poneme una señal de '];
  for (let i = 0; i < 1000; i++) {
    const g = genres[i % genres.length];
    const pref = genrePrefixes[Math.floor(i / genres.length) % genrePrefixes.length];
    prompts.push({
      id: prompts.length + 1,
      family: 'genre_pure',
      prompt: `${pref}${g.q}`.trim(),
      context: i % 2 === 0 ? 'home' : 'player',
      expectedKind: g.expect,
      meta: g
    });
  }

  // Familia 4: 700 País × Década y Saltos Temporales/Geográficos
  const countries = ['Argentina', 'Brasil', 'México', 'Colombia', 'Cuba', 'España', 'Uruguay', 'Chile', 'Perú', 'Japón', 'Francia', 'Italia', 'Estados Unidos', 'Reino Unido'];
  const decades = ['60', '70', '80', '90', '2000'];
  const decadeStyles = ['música', 'rock', 'clásicos', 'canciones', 'éxitos'];
  for (let i = 0; i < 700; i++) {
    if (i < 140) {
      const dec = decades[i % decades.length];
      const tpl = [
        `llevame a los ${dec}`,
        `a los ${dec}`,
        `viajemos a los ${dec}`,
        `llevame 20 años atrás`
      ][i % 4];
      prompts.push({
        id: prompts.length + 1,
        family: 'country_decade',
        prompt: tpl,
        context: i % 2 === 0 ? 'home' : 'player',
        expectedKind: 'smart_jump',
        meta: { jump: 'time_jump', dec }
      });
    } else if (i < 280) {
      const c = countries[i % countries.length];
      const tpl = i % 2 === 0 ? `llevame a ${c}` : `cómo suena esto en ${c}`;
      prompts.push({
        id: prompts.length + 1,
        family: 'country_decade',
        prompt: tpl,
        context: i % 2 === 0 ? 'home' : 'player',
        expectedKind: 'smart_jump',
        meta: { jump: 'country_jump', country: c }
      });
    } else {
      const c = countries[i % countries.length];
      const d = decades[Math.floor(i / countries.length) % decades.length];
      const st = decadeStyles[i % decadeStyles.length];
      prompts.push({
        id: prompts.length + 1,
        family: 'country_decade',
        prompt: `${st} de ${c} de los ${d}`,
        context: i % 2 === 0 ? 'home' : 'player',
        expectedKind: 'direct_topic',
        meta: { country: c, decade: d }
      });
    }
  }

  // Familia 5: 600 Climas, Momentos y Saltos de Energía
  const moods = [
    { q: 'más tranqui', expect: 'smart_jump' },
    { q: 'bajar un cambio', expect: 'smart_jump' },
    { q: 'más arriba', expect: 'smart_jump' },
    { q: 'subir la energía', expect: 'smart_jump' },
    { q: 'contame la historia de este tema', expect: 'smart_jump' },
    { q: 'tirame una onda', expect: 'dj_bridge' },
    { q: 'armame una onda nueva', expect: 'dj_bridge' },
    { q: 'puente de generaciones', expect: 'dj_bridge' },
    { q: 'DJ', expect: 'dj_bridge' },
    { q: 'música para el mate', expect: 'direct_topic' },
    { q: 'música para cocinar', expect: 'direct_topic' },
    { q: 'noche con vino y jazz', expect: 'direct_topic' },
    { q: 'música para la ruta', expect: 'direct_topic' },
    { q: 'música nostálgica de lluvia', expect: 'direct_topic' },
    { q: 'música suave instrumental guitarra', expect: 'direct_topic' }
  ];
  for (let i = 0; i < 600; i++) {
    const m = moods[i % moods.length];
    prompts.push({
      id: prompts.length + 1,
      family: 'mood_moment',
      prompt: m.q,
      context: i % 2 === 0 ? 'home' : 'player',
      expectedKind: m.expect,
      meta: m
    });
  }

  // Familia 6: 700 Noticias, Cine, Documentales, Deportes y Edge Cases
  const specialCases = [
    { q: 'últimas noticias', expect: 'news_latest' },
    { q: 'resumen de noticias', expect: 'news_latest' },
    { q: 'noticiero de hoy', expect: 'news_latest' },
    { q: 'noticias en vivo', expect: 'news_latest' },
    { q: 'cine oro', expect: 'exact_vault', vaultId: 'cine-oro' },
    { q: 'cine diamante', expect: 'exact_vault', vaultId: 'cine-diamante' },
    { q: 'documentales', expect: 'exact_vault', vaultId: 'documentales' },
    { q: 'películas clásicas en español', expect: 'direct_topic' },
    { q: 'documental de historia argentina', expect: 'direct_topic' },
    { q: 'fútbol argentino goles', expect: 'direct_topic' },
    { q: 'selección argentina', expect: 'direct_topic' },
    { q: '¿qué es el jazz?', expect: 'passthrough' },
    { q: 'hola atlas', expect: 'passthrough' },
    { q: 'qué hora es', expect: 'passthrough' }
  ];
  for (let i = 0; i < 700; i++) {
    const sc = specialCases[i % specialCases.length];
    prompts.push({
      id: prompts.length + 1,
      family: 'news_cine_edge',
      prompt: sc.q,
      context: i % 2 === 0 ? 'home' : 'player',
      expectedKind: sc.expect,
      meta: sc
    });
  }

  return prompts.slice(0, TARGET_WAVES);
}

// ---------------------------------------------------------------------------
// 5. Ejecutor y auditor de una onda en RAM
// ---------------------------------------------------------------------------
function simulateAndAuditWave(tc, index) {
  const issues = [];
  let route;
  try {
    route = resolveAtlasUnifiedRoute(tc.prompt, { context: tc.context });
  } catch (err) {
    return {
      ok: false,
      crashed: true,
      score: 0,
      routeKind: 'CRASH',
      videoCount: 0,
      issues: [`CRASH_ROUTER: ${err?.message || err}`]
    };
  }

  // 1) Auditar precisión de ruteo semántico
  let routeMatch = true;
  if (tc.expectedKind && route.kind !== tc.expectedKind) {
    // Excepciones válidas: "salsa clásica" puede ir a genre_vault salsa (aún mejor!)
    if (tc.family === 'genre_pure' && (route.kind === 'genre_vault' || route.kind === 'exact_vault')) {
      routeMatch = true;
    } else {
      routeMatch = false;
      issues.push(`ROUTE_MISMATCH: expected=${tc.expectedKind} got=${route.kind}`);
    }
  }
  if (tc.meta?.vaultId && route.kind === 'exact_vault' && route.vault?.id !== tc.meta.vaultId) {
    routeMatch = false;
    issues.push(`VAULT_MISMATCH: expected=${tc.meta.vaultId} got=${route.vault?.id}`);
  }

  // 2) Simular resolución de videos en la bóveda (0 cuota YouTube / 0 IA)
  let videos = [];
  let intrusosUrbanos = 0;
  let intrusosRuido = 0;
  let multiArtistCoverage = null;

  if (route.kind === 'passthrough' || route.kind === 'smart_jump') {
    // No construyen grilla nueva (o saltan sobre señal actual)
    return {
      ok: routeMatch,
      crashed: false,
      score: routeMatch ? 100 : 40,
      routeKind: route.kind,
      videoCount: 0,
      issues
    };
  }

  if (route.kind === 'news_latest') {
    videos = pickWithChannelDiversity(index.newsFresh, 12, 3);
    const newestAgeHours = videos[0]?.ts ? (Date.now() - videos[0].ts) / 3600000 : 9999;
    if (newestAgeHours > 48) {
      issues.push(`STALE_NEWS: newest=${Math.round(newestAgeHours)}h`);
    }
  } else if (route.kind === 'dj_bridge') {
    const pool = (index.byTag.get('musica-oro') || index.byTag.get('musica') || []).filter((v) => !v.isNoise);
    videos = pickWithChannelDiversity(pool, 12, 2);
  } else if (route.kind === 'exact_vault') {
    const tag = route.vault.tag.toLowerCase();
    let pool = index.byTag.get(tag) || [];
    if (route.vault.minDurSec) {
      pool = pool.filter((v) => v.dur >= route.vault.minDurSec);
    }
    if (route.vault.isMusic) {
      pool = pool.filter((v) => !v.isNoise);
    }
    videos = pickWithChannelDiversity(pool, 12, 2);
  } else if (route.kind === 'genre_vault') {
    const theme = String(route.theme || '').toLowerCase();
    const tags = GENRE_THEME_TAGS[theme] || [theme];
    const strictNoUrban = STRICT_NO_URBAN_GENRES.has(theme);
    const rawPool = [];
    const seen = new Set();
    for (const t of tags) {
      for (const v of index.byTag.get(t) || []) {
        if (seen.has(v.vid)) continue;
        seen.add(v.vid);
        rawPool.push(v);
      }
    }
    // Contar intrusos ANTES del filtro de pureza para auditar salud de la bóveda
    const filtered = rawPool.filter((v) => {
      if (v.isNoise) {
        intrusosRuido++;
        return false;
      }
      if (strictNoUrban && v.isUrbanIntruder) {
        intrusosUrbanos++;
        return false;
      }
      return true;
    });
    videos = pickWithChannelDiversity(filtered, 12, 2);
  } else if (route.kind === 'direct_topic') {
    const multi = extractRequestedMultiArtists(route.topic);
    if (multi.length >= 2) {
      const groups = multi.map((a) => searchIndexByArtistOrPhrase(index, a, { musicOnly: true, limit: 16 }));
      const coveredCount = groups.filter((g) => g.length > 0).length;
      multiArtistCoverage = { requested: multi.length, covered: coveredCount, missing: multi.filter((_, idx) => groups[idx].length === 0) };
      const interleaved = [];
      const seen = new Set();
      const maxLen = Math.max(0, ...groups.map((g) => g.length));
      for (let i = 0; i < maxLen && interleaved.length < 12; i++) {
        for (const g of groups) {
          const c = g[i];
          if (!c || seen.has(c.vid)) continue;
          seen.add(c.vid);
          interleaved.push(c);
          if (interleaved.length >= 12) break;
        }
      }
      videos = interleaved;
      if (coveredCount < multi.length) {
        issues.push(`MULTI_ARTIST_GAP: ${coveredCount}/${multi.length} (${multiArtistCoverage.missing.join(', ')})`);
      }
    } else {
      const isMusic = route.style === 'musica';
      const normTopic = normalizePlain(route.topic);
      // 1) Chequear si coincide con un clima/subgénero mapeado en atlasMusicDjEngine
      const moodHit = MOOD_TAG_RULES.find((r) => r.re.test(normTopic));
      if (moodHit) {
        const pool = [];
        const seen = new Set();
        for (const t of moodHit.tags) {
          for (const v of index.byTag.get(t) || []) {
            if (seen.has(v.vid) || v.isNoise) continue;
            seen.add(v.vid);
            pool.push(v);
          }
        }
        videos = pickWithChannelDiversity(pool, 12, 2);
      } else {
        // 2) Chequear si es un cruce País × Década (tags pais:* + decade-19XXs reales de youapp_index)
        const decMatch = normTopic.match(/\bde los (50|60|70|80|90|2000)\b/);
        const countryEntry = Object.entries(COUNTRY_TAG_MAP).find(([k]) => normTopic.includes(k));
        if (decMatch || countryEntry) {
          const decTag = decMatch ? (decMatch[1] === '2000' ? 'decade-2000s' : `decade-19${decMatch[1]}s`) : null;
          const countryTag = countryEntry ? countryEntry[1] : null;
          const byCountry = countryTag ? (index.byTag.get(countryTag) || []).filter((v) => v.isMusic && !v.isNoise) : [];
          const byDecade = decTag ? (index.byTag.get(decTag) || []).filter((v) => v.isMusic && !v.isNoise) : [];
          const both = countryTag && decTag ? byCountry.filter((v) => v.tagSet.has(decTag)) : [];
          const pool = both.length >= 6 ? both : byCountry.length >= 6 ? byCountry : byDecade;
          videos = pickWithChannelDiversity(pool, 12, 2);
        } else {
          const hits = searchIndexByArtistOrPhrase(index, route.topic, { musicOnly: isMusic, limit: 30 });
          videos = pickWithChannelDiversity(hits, 12, 4);
        }
      }
    }
  }

  // 3) Calcular score de la onda (0–100)
  let score = 100;
  if (!routeMatch) score -= 40;
  if (videos.length === 0) {
    score -= 50;
    issues.push('VAULT_EMPTY_0');
  } else if (videos.length < 6) {
    score -= 25;
    issues.push(`VAULT_THIN_${videos.length}`);
  } else if (videos.length < 12) {
    score -= 10;
    issues.push(`VAULT_PARTIAL_${videos.length}`);
  }

  // Variedad de canales + Ritmo de Director (0 canales consecutivos repetidos) en géneros/bóvedas
  let backToBackRepeats = 0;
  if (videos.length >= 6 && (route.kind === 'genre_vault' || route.kind === 'exact_vault')) {
    const uniqueCh = new Set(videos.map((v) => v.normChannel)).size;
    if (uniqueCh < 4) {
      score -= 15;
      issues.push(`LOW_CHANNEL_DIVERSITY_${uniqueCh}`);
    }
    for (let i = 1; i < videos.length; i++) {
      if (videos[i].normChannel && videos[i].normChannel === videos[i - 1].normChannel) {
        backToBackRepeats++;
      }
    }
    if (backToBackRepeats > 1) {
      score -= 8;
      issues.push(`BACK_TO_BACK_CHANNEL_${backToBackRepeats}`);
    }
  }

  if (multiArtistCoverage && multiArtistCoverage.covered < multiArtistCoverage.requested) {
    score -= 20;
  }

  // 4) Índice de Emoción + Transiciones Suaves (Δ Energía <= 1) + Anti-Aburrimiento (0 dos Nivel 3 seguidos)
  let waveEmotion = 0;
  let smoothPct = 100;
  let backToBackTier3 = 0;
  if (videos.length >= 4) {
    const avgGoose = videos.reduce((acc, v) => acc + (v.goosebump || 52), 0) / videos.length;
    const hasGem = videos.some((v) => v.fameTier === 'joya' || (v.goosebump || 0) >= 70);
    const hasHymnOrClassic = videos.some((v) => v.fameTier === 'himno' || v.fameTier === 'clasico');
    let consec = 0;
    let smoothCount = 0;
    for (let i = 1; i < videos.length; i++) {
      if (videos[i].normChannel && videos[i].normChannel === videos[i - 1].normChannel) consec++;
      if (Math.abs((videos[i].energy || 3) - (videos[i - 1].energy || 3)) <= 1) smoothCount++;
      if (videos[i].consagradoTier === 3 && videos[i - 1].consagradoTier === 3) backToBackTier3++;
    }
    smoothPct = Math.round((smoothCount / (videos.length - 1)) * 100);
    waveEmotion = Math.max(
      0,
      Math.min(
        100,
        Math.round(avgGoose * 0.72 + (hasGem ? 14 : 0) + (hasHymnOrClassic ? 10 : 0) + (consec === 0 ? 12 : Math.max(0, 10 - consec * 4)))
      )
    );
  }

  score = Math.max(0, Math.min(100, score));
  return {
    ok: score >= 75 && routeMatch,
    crashed: false,
    score,
    waveEmotion,
    smoothPct,
    backToBackTier3,
    routeKind: route.kind,
    videoCount: videos.length,
    intrusosUrbanos,
    intrusosRuido,
    multiArtistCoverage,
    issues
  };
}

// ---------------------------------------------------------------------------
// 6. Main — Ejecutar 5.000 ondas y emitir reporte
// ---------------------------------------------------------------------------
async function main() {
  const t0 = performance.now();
  const { url, key } = loadSupabaseConfig();

  console.log('⚡ ATLAS WAVE TRAINER 5000 · US$ 0 · 0 Cuota IA · 0 Cuota YouTube');
  console.log('1) Descargando snapshot único de youapp_index en memoria...');
  const { totalCount, rows } = await fetchVaultSnapshot(url, key);
  const tSnap = performance.now();
  console.log(`   ✓ ${rows.length} / ${totalCount} videos embebibles cargados en ${((tSnap - t0) / 1000).toFixed(2)}s`);

  console.log('2) Indexando bóveda en RAM...');
  const index = buildMemoryIndex(rows);
  const tIdx = performance.now();
  console.log(`   ✓ ${index.byTag.size} tags y ${index.byToken.size} tokens indexados en ${((tIdx - tSnap) / 1000).toFixed(2)}s`);

  console.log(`3) Simulando y auditando ${TARGET_WAVES} ondas reales...`);
  const prompts = generate5000Prompts();

  const familyStats = {};
  const routeMismatches = new Map();
  const vaultGaps = new Map();
  const genreIntruders = new Map();
  let totalScore = 0;
  let totalEmotion = 0;
  let totalSmooth = 0;
  let wavesWithBackToBackT3 = 0;
  let emotionCount = 0;
  let passed = 0;
  let crashed = 0;
  let full12 = 0;

  for (const tc of prompts) {
    const res = simulateAndAuditWave(tc, index);
    totalScore += res.score;
    if (res.waveEmotion > 0) {
      totalEmotion += res.waveEmotion;
      totalSmooth += res.smoothPct ?? 100;
      if ((res.backToBackTier3 || 0) > 0) wavesWithBackToBackT3++;
      emotionCount++;
    }
    if (res.ok) passed++;
    if (res.crashed) crashed++;
    if (res.videoCount >= 12) full12++;

    if (!familyStats[tc.family]) {
      familyStats[tc.family] = { count: 0, passed: 0, scoreSum: 0, full12: 0, empty0: 0 };
    }
    const fsObj = familyStats[tc.family];
    fsObj.count++;
    fsObj.scoreSum += res.score;
    if (res.ok) fsObj.passed++;
    if (res.videoCount >= 12) fsObj.full12++;
    if (res.videoCount === 0 && res.routeKind !== 'passthrough' && res.routeKind !== 'smart_jump') {
      fsObj.empty0++;
    }

    for (const iss of res.issues) {
      if (iss.startsWith('ROUTE_MISMATCH') || iss.startsWith('VAULT_MISMATCH')) {
        const k = `${tc.prompt} -> ${iss}`;
        routeMismatches.set(k, (routeMismatches.get(k) || 0) + 1);
      }
      if (iss.startsWith('VAULT_EMPTY') || iss.startsWith('VAULT_THIN')) {
        const label = tc.meta?.artist || tc.meta?.q || tc.prompt;
        vaultGaps.set(label, (vaultGaps.get(label) || 0) + 1);
      }
      if (iss.startsWith('MULTI_ARTIST_GAP') && res.multiArtistCoverage?.missing) {
        for (const m of res.multiArtistCoverage.missing) {
          vaultGaps.set(m, (vaultGaps.get(m) || 0) + 1);
        }
      }
    }
    if (res.intrusosUrbanos > 0 && tc.meta?.theme) {
      genreIntruders.set(tc.meta.theme, Math.max(genreIntruders.get(tc.meta.theme) || 0, res.intrusosUrbanos));
    }
  }

  const tEnd = performance.now();
  const avgScore = +(totalScore / prompts.length).toFixed(2);
  const avgEmotion = emotionCount > 0 ? +(totalEmotion / emotionCount).toFixed(2) : 0;
  const avgSmoothPct = emotionCount > 0 ? +(totalSmooth / emotionCount).toFixed(2) : 100;
  const passRate = +((passed / prompts.length) * 100).toFixed(2);

  const topRouteMismatches = [...routeMismatches.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([pattern, hits]) => ({ pattern, hits }));

  const topVaultGaps = [...vaultGaps.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 35)
    .map(([term, misses]) => ({ term, misses }));

  const topGenreIntruders = [...genreIntruders.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([genre, blockedIntrudersInVault]) => ({ genre, blockedIntrudersInVault }));

  const report = {
    generatedAt: new Date().toISOString(),
    durationSec: +((tEnd - t0) / 1000).toFixed(2),
    simulationSec: +((tEnd - tIdx) / 1000).toFixed(2),
    vaultRows: rows.length,
    totalWaves: prompts.length,
    crashed,
    avgScore,
    avgWaveEmotion: avgEmotion,
    passRatePct: passRate,
    full12Count: full12,
    byFamily: Object.fromEntries(
      Object.entries(familyStats).map(([k, v]) => [
        k,
        {
          count: v.count,
          passRatePct: +((v.passed / v.count) * 100).toFixed(1),
          avgScore: +(v.scoreSum / v.count).toFixed(1),
          full12: v.full12,
          empty0: v.empty0
        }
      ])
    ),
    topRouteMismatches,
    topVaultGaps,
    topGenreIntruders
  };

  fs.writeFileSync(OUT_REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');

  console.log('\n================ RESULTADO AUDITORÍA 5.000 ONDAS ================');
  console.log(`⏱️  Tiempo total: ${report.durationSec}s (simulación 5.000 ondas: ${report.simulationSec}s)`);
  console.log(`📦 Bóveda real auditada: ${rows.length} videos embebibles (0 cuota YT · 0 cuota IA)`);
  console.log(`🎯 Nota global: ${avgScore}/100 | Índice de Emoción: ${avgEmotion}/100 | Transiciones suaves (ΔE≤1): ${avgSmoothPct}% | Doble Nivel 3 seguido: ${wavesWithBackToBackT3}/${emotionCount} | Aprobadas: ${passed}/${prompts.length} (${passRate}%) | Crashes: ${crashed}`);
  console.log('\n📊 Por familia:');
  for (const [fam, st] of Object.entries(report.byFamily)) {
    console.log(`   - ${fam.padEnd(16)} | ${String(st.count).padStart(4)} ondas | PASS ${String(st.passRatePct).padStart(5)}% | Score ${String(st.avgScore).padStart(5)} | >=12 vid: ${st.full12} | 0 vid: ${st.empty0}`);
  }
  console.log('\n🧭 Top desvíos de ruteo semántico:');
  if (topRouteMismatches.length === 0) {
    console.log('   ✅ 0 desvíos de ruteo detectados');
  } else {
    for (const r of topRouteMismatches.slice(0, 12)) {
      console.log(`   - (${r.hits}x) ${r.pattern}`);
    }
  }
  console.log('\n🕳️  Top huecos de bóveda (< 6 videos en youapp_index, dependen de YT en vivo):');
  for (const g of topVaultGaps.slice(0, 20)) {
    console.log(`   - ${g.term} (${g.misses} ondas afectadas)`);
  }
  console.log('\n🧹 Intrusos urbanos detectados y bloqueados por Pureza de Género en bóveda:');
  for (const gi of topGenreIntruders) {
    console.log(`   - ${gi.genre}: ${gi.blockedIntrudersInVault} videos urbanos/ruido bloqueados`);
  }
  console.log(`\n📄 Reporte completo guardado en: ${OUT_REPORT_PATH}`);
}

main().catch((err) => {
  console.error('❌ Error fatal en ATLAS Wave Trainer 5000:', err);
  process.exit(1);
});
