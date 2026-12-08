#!/usr/bin/env node
/**
 * ATLAS Latinoamérica Popular V1 — Indexador CERO DUPLICADOS (US$ 0)
 *
 * 1) Primero revisa `public.youapp_index` (1,5M videos) para cada uno de los ~245 artistas
 *    de los 16 subgéneros separados (sin mezclar Pedro Infante con Peso Pluma, ni Elis con Anitta,
 *    y separando Tango de Folklore + Cuarteto).
 * 2) Si el artista YA tiene >= 5 temas embebibles en Supabase -> SOLO agrega tags `latam-popular`
 *    + subgénero (0 cuota YouTube, 0 duplicados).
 * 3) Solo busca en YouTube API para artistas con < 5 temas (tope --maxYtSearches=65 para cuidar
 *    la cuota gratuita diaria), verificando `provider_content_id` antes de insertar (PATCH si existe,
 *    POST solo si es nuevo). NUNCA toca `indice:diamante`.
 */
import fs from 'node:fs';
import path from 'node:path';

function loadEnv() {
  const env = { ...process.env };
  for (const fname of ['.env.local', '.env']) {
    const p = path.resolve(process.cwd(), fname);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+)\s*$/);
      if (m && !env[m[1]]) env[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
    }
  }
  return env;
}

const ENV = loadEnv();
const URL = (ENV.VITE_SUPABASE_URL || ENV.SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = ENV.SUPABASE_SERVICE_ROLE_KEY || ENV.SUPABASE_SERVICE_KEY;
const YT = ENV.YOUTUBE_API_KEY || ENV.VITE_YOUTUBE_API_KEY;
const MAX_YT_SEARCHES = Number(process.argv.find((a) => a.startsWith('--maxYtSearches='))?.split('=')[1] || 65);

if (!URL || !KEY || !YT) {
  console.error('❌ Faltan SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o YOUTUBE_API_KEY');
  process.exit(1);
}

const SPOKEN_RE =
  /\b(entrevista|interview|documental|documentary|podcast|charla|reacci[oó]n|reacts|historia de|biograf[ií]a|noticias|chisme|pol[eé]mica|tutorial|karaoke|behind the scenes|making of|trailer|teaser|resumen)\b/i;

function parseIso(iso) {
  const m = String(iso || '').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return 0;
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

// Catálogo limpio (16 subgéneros bien separados, sin choques generacionales)
const GENRE_GROUPS = [
  {
    tag: 'latam-urbano',
    artists: ['Bad Bunny', 'Daddy Yankee', 'J Balvin', 'Karol G', 'Don Omar', 'Rauw Alejandro', 'Feid', 'Ozuna', 'Maluma', 'Nicky Jam', 'Wisin & Yandel', 'Arcángel', 'Yandel', 'Farruko', 'Tego Calderón', 'Anuel AA', 'Myke Towers', 'Chencho Corleone', 'Ryan Castro', 'Sech']
  },
  {
    tag: 'latam-trap',
    artists: ['Duki', 'Trueno', 'Khea', 'Cazzu', 'Nicki Nicole', 'YSY A', 'Paulo Londra', 'Bizarrap', 'Wos', 'Tiago PZK', 'Eladio Carrión', 'Mora', 'Young Miko', 'Yung Beef', 'Neo Pistea', 'Dillom', 'Acru', 'Santa Fe Klan', 'Alemán', 'Residente']
  },
  {
    tag: 'latam-pop',
    artists: ['Shakira', 'Luis Miguel', 'Ricky Martin', 'Enrique Iglesias', 'Thalía', 'Paulina Rubio', 'Chayanne', 'Sebastián Yatra', 'Camilo', 'TINI', 'Lali', 'Emilia Mernes', 'Danna Paola', 'Reik', 'Sin Bandera', 'Morat', 'Ha*Ash', 'Carlos Vives', 'Alejandro Sanz', 'Ricardo Arjona']
  },
  {
    tag: 'latam-cumbia',
    artists: ['Los Ángeles Azules', 'Los Palmeras', 'La Delio Valdez', 'Damas Gratis', 'Ráfaga', 'Gilda', 'Antonio Ríos', 'Amar Azul', 'Los Charros', 'Grupo 5', 'Armonía 10', 'Agua Marina', 'Corazón Serrano', 'Grupo Néctar', 'Sonora Dinamita', 'Celso Piña', 'La Sonora Santanera', 'Grupo Cañaveral', 'Karina La Princesita', 'Ke Personajes']
  },
  {
    tag: 'latam-cuarteto',
    artists: ['Rodrigo Bueno', 'La Mona Jiménez', 'Ulises Bueno', "La K'onga", 'Q Lokura', 'Luck Ra']
  },
  {
    tag: 'latam-rock-es',
    artists: ['Soda Stereo', 'Gustavo Cerati', 'Charly García', 'Luis Alberto Spinetta', 'Andrés Calamaro', 'Patricio Rey y sus Redonditos de Ricota', 'Divididos', 'Fito Páez', 'Los Fabulosos Cadillacs', 'Maná', 'Caifanes', 'Café Tacvba', 'Héroes del Silencio', 'Enanitos Verdes', 'La Ley', 'Aterciopelados', 'Babasónicos', 'Los Auténticos Decadentes', 'Juanes', 'Molotov']
  },
  {
    tag: 'latam-salsa',
    artists: ['Héctor Lavoe', 'Rubén Blades', 'Willie Colón', 'Celia Cruz', 'Marc Anthony', 'Gilberto Santa Rosa', 'Víctor Manuelle', "Oscar D'León", 'Jerry Rivera', 'Eddie Santiago', 'Frankie Ruiz', 'Ismael Rivera', 'La India', 'Grupo Niche', 'Guayacán Orquesta', 'El Gran Combo', 'Tito Nieves', 'Joe Arroyo', 'Tito Puente', 'Rey Ruiz']
  },
  {
    tag: 'latam-bachata',
    artists: ['Romeo Santos', 'Prince Royce', 'Aventura', 'Juan Luis Guerra', 'Anthony Santos', 'Raulín Rodríguez', 'Frank Reyes', 'Zacarías Ferreira', 'Joe Veras', 'Luis Vargas', 'El Chaval de la Bachata', 'Monchy & Alexandra', 'Xtreme', 'Toby Love', 'Daniel Santacruz', 'Dani J', 'Kewin Cosmos', 'Domenic Marte', 'Alex Bueno', 'Luis Segura']
  },
  {
    tag: 'latam-regional-clasico',
    artists: ['Vicente Fernández', 'Pedro Infante', 'Jorge Negrete', 'Antonio Aguilar', 'Juan Gabriel', 'José Alfredo Jiménez', 'Lola Beltrán', 'Rocío Dúrcal', 'Ana Gabriel', 'Los Tigres del Norte', 'Los Tucanes de Tijuana', 'Banda MS', 'Calibre 50']
  },
  {
    tag: 'latam-corridos',
    artists: ['Christian Nodal', 'Peso Pluma', 'Fuerza Regida', 'Natanael Cano', 'Carín León', 'Grupo Frontera', 'Eslabón Armado']
  },
  {
    tag: 'latam-baladas',
    artists: ['José José', 'Camilo Sesto', 'Roberto Carlos', 'Sandro', 'Leo Dan', 'Nino Bravo', 'Raphael', 'Dyango', 'Sergio Denis', 'Pimpinela', 'Ricardo Montaner', 'Franco de Vita', 'Cristian Castro', 'Alejandro Fernández', 'Marco Antonio Solís', 'José Luis Perales', 'Emmanuel', 'Mijares', 'Myriam Hernández', 'Amanda Miguel']
  },
  {
    tag: 'latam-boleros',
    artists: ['Armando Manzanero', 'Trío Los Panchos', 'Lucho Gatica', 'Olga Guillot', 'Benny Moré', 'Daniel Santos', 'Toña la Negra', 'Agustín Lara', 'Pedro Vargas', 'Javier Solís', 'Los Tres Ases', 'Los Tres Caballeros', 'Eydie Gormé', 'Omara Portuondo', 'Ibrahim Ferrer', 'Nat King Cole', 'La Lupe', 'César Portillo de la Luz', 'Elena Burke']
  },
  {
    tag: 'latam-tango',
    artists: ['Carlos Gardel', 'Astor Piazzolla', 'Aníbal Troilo', 'Osvaldo Pugliese', 'Roberto Goyeneche', 'Julio Sosa', 'Edmundo Rivero']
  },
  {
    tag: 'latam-folklore',
    artists: ['Mercedes Sosa', 'Atahualpa Yupanqui', 'Jorge Cafrune', 'Horacio Guarany', 'Los Chalchaleros', 'Los Fronterizos', 'Soledad Pastorutti', 'Abel Pintos', 'Chaqueño Palavecino', 'Peteco Carabajal', 'Los Nocheros', 'Teresa Parodi', 'Raly Barrionuevo', 'León Gieco']
  },
  {
    tag: 'latam-brasil-mpb',
    artists: ['Caetano Veloso', 'Gilberto Gil', 'Gal Costa', 'Maria Bethânia', 'Chico Buarque', 'Elis Regina', 'Jorge Ben Jor', 'Djavan', 'Marisa Monte', 'Zeca Pagodinho', 'Tom Jobim', 'João Gilberto', 'Tim Maia', 'Milton Nascimento']
  },
  {
    tag: 'latam-brasil-fiesta',
    artists: ['Ivete Sangalo', 'Anitta', 'Ludmilla', 'Luan Santana', 'Gusttavo Lima', 'Henrique & Juliano', 'Jorge & Mateus', 'Alok', 'MC Hariel']
  }
];

async function findExistingInSupabase(artist) {
  // Buscar por título o canal dentro de youapp_index (embebibles, top 12 por vistas)
  const clean = artist.replace(/[%*(),]/g, ' ').trim();
  const u =
    `${URL}/rest/v1/youapp_index?select=id,video_id,title,creator_name,duration_seconds,tags,views` +
    `&provider=eq.youtube&embeddable=eq.true` +
    `&or=(title.ilike.*${encodeURIComponent(clean)}*,creator_name.ilike.*${encodeURIComponent(clean)}*)` +
    `&order=views.desc.nullslast&limit=15`;
  const r = await fetch(u, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) return [];
  const rows = await r.json();
  if (!Array.isArray(rows)) return [];
  return rows.filter((x) => {
    const tags = Array.isArray(x.tags) ? x.tags : [];
    if (tags.includes('charla-musica') || tags.includes('documental') || tags.includes('cine-oro')) return false;
    const dur = Number(x.duration_seconds || 0);
    if (dur > 0 && (dur < 90 || dur > 900)) return false;
    return !SPOKEN_RE.test(`${x.title || ''} ${x.creator_name || ''}`);
  });
}

async function patchTags(row, extraTags) {
  const cur = Array.isArray(row.tags) ? row.tags : [];
  const next = Array.from(new Set([...cur, ...extraTags]));
  if (next.length === cur.length) return false;
  const r = await fetch(`${URL}/rest/v1/youapp_index?id=eq.${row.id}`, {
    method: 'PATCH',
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ tags: next })
  });
  return r.ok;
}

async function main() {
  const start = Date.now();
  // Deduplicar artistas (si aparece en 2 grupos, acumula ambos tags)
  const artistMap = new Map();
  for (const g of GENRE_GROUPS) {
    for (const a of g.artists) {
      const key = a.toLowerCase();
      if (!artistMap.has(key)) artistMap.set(key, { name: a, tags: new Set(['latam-popular']) });
      artistMap.get(key).tags.add(g.tag);
    }
  }
  const uniqueArtists = Array.from(artistMap.values());
  console.log(`\n🌎 LATINOAMÉRICA POPULAR V1 (CERO DUPLICADOS · US$ 0)`);
  console.log(`📦 Artistas únicos a verificar en Supabase: ${uniqueArtists.length}`);

  let alreadyCovered = 0;
  let taggedExisting = 0;
  const needYouTube = [];

  // Paso 1: Revisar Supabase primero (5 concurrentes, 0 cuota YT)
  for (let i = 0; i < uniqueArtists.length; i += 6) {
    const slice = uniqueArtists.slice(i, i + 6);
    await Promise.all(
      slice.map(async (entry) => {
        try {
          const hits = await findExistingInSupabase(entry.name);
          const extraTags = Array.from(entry.tags);
          if (hits.length >= 5) {
            alreadyCovered++;
            for (const row of hits.slice(0, 8)) {
              if (await patchTags(row, extraTags)) taggedExisting++;
            }
          } else {
            // Igual etiquetar los pocos que ya existan
            for (const row of hits) {
              if (await patchTags(row, extraTags)) taggedExisting++;
            }
            needYouTube.push({ ...entry, existingCount: hits.length });
          }
        } catch {
          // ignore single timeout
        }
      })
    );
  }

  console.log(`✅ Ya cubiertos en Supabase (>= 5 temas, 0 cuota YT): ${alreadyCovered} artistas (${taggedExisting} videos etiquetados)`);
  console.log(`🔎 Artistas que necesitan refuerzo en YouTube (< 5 temas): ${needYouTube.length} (límite hoy: ${MAX_YT_SEARCHES})`);

  // Paso 2: Buscar en YouTube SOLO para los que faltan (hasta MAX_YT_SEARCHES), verificando duplicados antes de insertar
  const toSearch = needYouTube.slice(0, MAX_YT_SEARCHES);
  const candidateByVid = new Map();
  let ytSearchCalls = 0;

  for (let i = 0; i < toSearch.length; i += 5) {
    const slice = toSearch.slice(i, i + 5);
    await Promise.all(
      slice.map(async (entry) => {
        ytSearchCalls++;
        try {
          const r = await fetch(
            `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&maxResults=8&q=${encodeURIComponent(`${entry.name} oficial`)}&key=${encodeURIComponent(YT)}`,
            { signal: AbortSignal.timeout(12000) }
          );
          if (!r.ok) return;
          const d = await r.json();
          for (const it of d.items || []) {
            const vid = it?.id?.videoId;
            if (!vid) continue;
            const hay = `${it.snippet?.title || ''} ${it.snippet?.channelTitle || ''}`;
            if (SPOKEN_RE.test(hay)) continue;
            if (!candidateByVid.has(vid)) {
              candidateByVid.set(vid, { vid, tags: new Set(entry.tags) });
            } else {
              for (const t of entry.tags) candidateByVid.get(vid).tags.add(t);
            }
          }
        } catch {
          // ignore
        }
      })
    );
  }

  const allVids = Array.from(candidateByVid.keys());
  let ytVideoCalls = 0;
  let inserted = 0;
  let patchedDup = 0;

  for (let i = 0; i < allVids.length; i += 50) {
    const batchIds = allVids.slice(i, i + 50);
    ytVideoCalls++;
    const vr = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status,statistics&id=${batchIds.join(',')}&key=${encodeURIComponent(YT)}`,
      { signal: AbortSignal.timeout(15000) }
    );
    if (!vr.ok) continue;
    const vd = await vr.json();
    const valid = (vd.items || []).filter((v) => {
      if (v.status?.embeddable !== true) return false;
      const dur = parseIso(v.contentDetails?.duration);
      return dur >= 90 && dur <= 900 && !SPOKEN_RE.test(`${v.snippet?.title || ''} ${v.snippet?.channelTitle || ''}`);
    });
    if (valid.length === 0) continue;

    // Verificar cuáles YA existen en Supabase por provider_content_id (CERO DUPLICADOS)
    const exRes = await fetch(
      `${URL}/rest/v1/youapp_index?select=id,provider_content_id,tags&provider=eq.youtube&provider_content_id=in.(${valid.map((v) => v.id).join(',')})`,
      { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } }
    );
    const exRows = await exRes.json();
    const exMap = new Map((Array.isArray(exRows) ? exRows : []).map((r) => [r.provider_content_id, r]));

    for (const v of valid) {
      const extraTags = Array.from(candidateByVid.get(v.id)?.tags || ['latam-popular']);
      const ex = exMap.get(v.id);
      if (ex) {
        if (await patchTags(ex, extraTags)) patchedDup++;
      } else {
        const dur = parseIso(v.contentDetails?.duration);
        const views = Number(v.statistics?.viewCount || 0);
        const likes = Number(v.statistics?.likeCount || 0);
        const payload = {
          provider: 'youtube',
          provider_content_id: v.id,
          video_id: v.id,
          url: `https://www.youtube.com/watch?v=${v.id}`,
          title: v.snippet.title,
          creator_name: v.snippet.channelTitle,
          thumbnail_url: v.snippet.thumbnails?.high?.url || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
          duration_seconds: dur,
          views,
          likes,
          embeddable: true,
          content_format: dur >= 900 ? 'longform' : 'midform',
          language: 'es',
          tags: extraTags
        };
        const ir = await fetch(`${URL}/rest/v1/youapp_index`, {
          method: 'POST',
          headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify(payload)
        });
        if (ir.ok) inserted++;
      }
    }
  }

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\n═══════════════════════════════════════════════════════════`);
  console.log(`🌎 LATAM POPULAR V1 COMPLETADO EN ${elapsed}s (0 DUPLICADOS)`);
  console.log(`  ✅ Ya cubiertos en Supabase:  ${alreadyCovered} artistas (${taggedExisting} etiquetados)`);
  console.log(`  ➕ Nuevos insertados:         ${inserted} videos`);
  console.log(`  🔁 Ya existentes solo PATCH:  ${patchedDup} videos`);
  console.log(`  ⏳ Pendientes para mañana:    ${Math.max(0, needYouTube.length - toSearch.length)} artistas`);
  console.log(`  ⚡ Cuota YT usada:            ${ytSearchCalls * 100 + ytVideoCalls} unidades (US$ 0)`);
  console.log(`═══════════════════════════════════════════════════════════`);
}

main().catch((err) => {
  console.error('❌ Error fatal:', err);
  process.exit(1);
});
