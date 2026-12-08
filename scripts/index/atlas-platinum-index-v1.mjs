#!/usr/bin/env node
/**
 * ATLAS Índice Platino (0 a 100) V1 — Evaluador Detallista (US$ 0 · ~55u YouTube API)
 *
 * Evalúa Música Platino, Cine Oro y Documentales con 5 señales objetivas:
 *  - 35% Ratio de Amor (`likes / views`)
 *  - 20% Tasa de Conversación (`comments / views`)
 *  - 20% Pureza Técnica (HD + fuente/sello/estudio oficial − penalización fancam/amateur)
 *  - 15% Prueba del Tiempo (antigüedad + volumen sostenido)
 *  - 10% Limpieza editorial + Anti-Duplicado (elige la Versión Definitiva)
 *
 * Guarda el puntaje 0..100 en `metadata_readiness` y etiqueta:
 *  - `indice:diamante` (>= 75 pts · Lo mejor de lo mejor)
 *  - `indice:platino`  (60..74 pts)
 *  - `indice:bajo`     (< 35 pts · degradado automáticamente de Platino)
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
const SUPABASE_URL = (ENV.VITE_SUPABASE_URL || ENV.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_KEY = ENV.SUPABASE_SERVICE_ROLE_KEY || ENV.SUPABASE_SERVICE_KEY;
const YT_KEY = ENV.YOUTUBE_API_KEY || ENV.VITE_YOUTUBE_API_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY || !YT_KEY) {
  console.error('❌ Faltan SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o YOUTUBE_API_KEY');
  process.exit(1);
}

const OFFICIAL_SOURCE_RE =
  /(-\s*topic$|vevo$|oficial$|official$|records$|music$|npr music|kexp|audiotree|sofar|colors|blogoth[eè]que|paste|mahogany|arte concert|fania|big crown|daptone|blue note|ecm|impulse|three blind mice|analog africa|habibi funk|stones throw|ninja tune|warp|far out|mr bongo|numero group|colemine|strut|cercle|bbc radio|dw documental|dw documentary|free documentary|real stories|timeline|spark|mosfilm|cult cinema|pizzaflix|film&clips|popcornflix|encuentro|rtve)/i;

const AUDIOPHILE_SOUND_RE =
  /(npr music|tiny desk|kexp|a colors show|colorsxstudios|blogoth[eè]que|audiotree|bbc radio 6|maida vale|arte concert|encuentro en el estudio|cercle|blue note|ecm records|impulse!|three blind mice|daptone|stones throw|ninja tune|warp records|analog africa|mr bongo|far out recordings|strut records|numero group|big crown|colemine|habibi funk|fania|-\s*topic$|\bremaster(ed)?\b|\b24[\s-]?bit\b|\bhi[\s-]?res\b|\bvinyl\s+rip\b|\bhq\s+audio\b|\bstudio\s+session\b|\bmaster\s+tape\b|\baudiophile\b)/i;

const MELOMANO_PANTHEON_RE = new RegExp(
  [
    // Jazz & Spiritual
    '\\b(miles davis|john coltrane|alice coltrane|bill evans|chet baker|thelonious monk|ahmad jamal|grant green|kenny burrell|hank mobley|wayne shorter|herbie hancock|pharoah sanders|dorothy ashby|yusef lateef|sun ra|keith jarrett|chick corea|oscar peterson|wes montgomery|stan getz|ryo fukui|hiroshi suzuki|casiopea|yussef dayes|alfa mist|nubya garcia|kamasi washington|ezra collective|badbadnotgood|robert glasper|hiromi|brad mehldau|esbj[oö]rn svensson|jan garbarek|bohren)\\b',
    // Soul, Funk & Rare Groove
    '\\b(etta james|nina simone|billie holiday|ella fitzgerald|sarah vaughan|aretha franklin|otis redding|curtis mayfield|donny hathaway|marvin gaye|bill withers|al green|sam cooke|gil scott-heron|terry callier|roberta flack|minnie riperton|shuggie otis|labi siffre|darondo|cymande|roy ayers|donald byrd|erykah badu|d\'angelo|sade|sharon jones|charles bradley|lee fields|leon bridges|khruangbin|michael kiwanuka|cleo sol|sault|thee sacred souls|tom misch|anderson \\.paak|thundercat|flying lotus|hiatus kaiyote|j dilla|madlib|nujabes)\\b',
    // Brasil & Latam de Culto
    '\\b(arthur verocai|milton nascimento|l[oô] borges|tim maia|jorge ben|elis regina|gal costa|caetano veloso|chico buarque|ant[oô]nio carlos jobim|tom jobim|jo[aã]o gilberto|marcos valle|azymuth|banda black rio|novos baianos|cartola|hermeto pascoal|baden powell|spinetta|charly garc[ií]a|ser[uú] gir[aá]n|invisible|pescado rabioso|eduardo mateo|hugo fattoruso|piazzolla|dino saluzzi|osvaldo pugliese|an[ií]bal troilo|roberto goyeneche|mercedes sosa|atahualpa yupanqui|chango spasiuk|aca seca|gustavo cerati|juana molina|buena vista social club|omara portuondo|compay segundo|bola de nieve|chavela vargas|natalia lafourcade|rub[eé]n blades|h[eé]ctor lavoe|los mirlos)\\b',
    // Mundo, City Pop, Psicodelia & Vanguardia
    '\\b(tatsuro yamashita|mariya takeuchi|taeko onuki|anri|ryuichi sakamoto|hiroshi yoshimura|midori takada|haruomi hosono|fishmans|fela kuti|mulatu astatke|hailu mergia|ali farka tour[eé]|tinariwen|mdou moctar|ebo taylor|orchestra baobab|fairuz|ziad rahbani|roger fakhr|alt[ıi]n g[uü]n|erkin koray|selda ba[gğ]can|neu!|kraftwerk|harmonia|tangerine dream|ennio morricone|piero umiliani|lucio battisti|franco battiato|pino daniele|serge gainsbourg|fran[çc]oise hardy|cortex|portishead|massive attack|bonobo|four tet|boards of canada|aphex twin|brian eno|nick drake|elliott smith|jeff buckley|leonard cohen|tom waits|talk talk|steely dan|joni mitchell|paco de luc[ií]a|camar[oó]n de la isla|nils frahm|erik satie|claude debussy)\\b'
  ].join('|'),
  'i'
);

const STADIUM_MAINSTREAM_RE =
  /\b(rolling stones|metallica|ac\/dc|acdc|guns n'? roses|bon jovi|aerosmith|iron maiden|maroon 5|coldplay|imagine dragons|ed sheeran|taylor swift|justin bieber|katy perry|bad bunny|maluma|daddy yankee|ozuna|linkin park|nickelback|foo fighters)\b/i;

const AMATEUR_OR_FANCAM_RE =
  /\b(fancam|fan cam|shot on phone|iphone|from the crowd|crowd view|camrip|ts rip|bad audio|audio malo|grabado con celular|bootleg|karaoke|lyric video|slowed \+ reverb|8d audio|nightcore|sped up|cover by)\b/i;

function normWorkKey(title) {
  return String(title || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\[\(][^\]\)]*[\]\)]/g, ' ')
    .replace(/\b(official|video|audio|hd|4k|remastered|full|movie|pelicula|completa|en espanol|subtitulada|live|en vivo)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 60);
}

function computePlatinumIndex(v, row) {
  const views = Number(v.statistics?.viewCount || 0) || 0;
  const likes = Number(v.statistics?.likeCount || 0) || 0;
  const comments = Number(v.statistics?.commentCount || 0) || 0;
  const isHd = String(v.contentDetails?.definition || '').toLowerCase() === 'hd';
  const title = String(v.snippet?.title || row.title || '');
  const ch = String(v.snippet?.channelTitle || row.creator_name || '');
  const publishedMs = Date.parse(v.snippet?.publishedAt || '') || 0;
  const ageDays = publishedMs > 0 ? Math.max(0, (Date.now() - publishedMs) / 86_400_000) : 0;

  let score = 0;

  const tags = Array.isArray(row.tags) ? row.tags : [];
  const isDocOrFilm = tags.includes('documental') || tags.includes('cine-oro');
  const hay = `${title} ${ch}`;

  // 1. Ratio de Amor (28 pts)
  const loveRatio = views >= 300 ? likes / views : 0;
  if (loveRatio >= 0.05) score += 28;
  else if (loveRatio >= 0.035) score += 22;
  else if (loveRatio >= 0.022) score += 16;
  else if (loveRatio >= 0.012) score += 10;
  else if (views >= 2000 && loveRatio < 0.006) score -= 12;

  // 2. Tasa de Conversación Real (14 pts)
  const talkRatio = views >= 300 ? comments / views : 0;
  if (talkRatio >= 0.004) score += 14;
  else if (talkRatio >= 0.002) score += 10;
  else if (talkRatio >= 0.0008) score += 6;
  else if (talkRatio >= 0.0003) score += 3;

  // 3. Calidad de Sonido Audiófila & Pureza Técnica (26 pts)
  const isAudiophile = AUDIOPHILE_SOUND_RE.test(hay);
  if (isHd) score += 8;
  if (OFFICIAL_SOURCE_RE.test(ch)) score += 8;
  if (!isDocOrFilm && isAudiophile) score += 10;
  if (AMATEUR_OR_FANCAM_RE.test(hay)) score -= 35;

  // 4. Panteón Melómano (artistas de culto reconocidos, SIN mainstream de estadios) (+15 / -30 pts)
  const isMelomanoLegend = !isDocOrFilm && MELOMANO_PANTHEON_RE.test(hay);
  const isStadiumMainstream = !isDocOrFilm && STADIUM_MAINSTREAM_RE.test(hay);
  if (isMelomanoLegend) score += 15;
  if (isStadiumMainstream) score -= 30;

  // 5. Prueba del Tiempo (10 pts)
  if (ageDays >= 365 && views >= 5000) score += 10;
  else if (ageDays >= 180 && views >= 1500) score += 7;
  else if (ageDays >= 30 && views >= 500) score += 4;

  // 6. Limpieza editorial (7 pts)
  const letters = title.replace(/[^a-zA-ZÁÉÍÓÚÑáéíóúñ]/g, '');
  const upperRatio = letters.length >= 12 ? title.replace(/[^A-ZÁÉÍÓÚÑ]/g, '').length / letters.length : 0;
  if (upperRatio <= 0.65 && title.length >= 6) score += 7;
  else if (upperRatio <= 0.85) score += 4;

  return {
    score: Math.max(0, Math.min(100, Math.round(score))),
    views,
    likes,
    comments,
    isHd,
    isAudiophile,
    isMelomanoLegend,
    isStadiumMainstream,
    loveRatio,
    talkRatio
  };
}

async function fetchVault(tag) {
  const rows = [];
  let lastId = '';
  while (true) {
    let u =
      `${SUPABASE_URL}/rest/v1/youapp_index` +
      `?select=id,video_id,title,creator_name,tags` +
      `&provider=eq.youtube` +
      `&embeddable=eq.true` +
      `&tags=cs.%7B${encodeURIComponent(tag)}%7D` +
      `&order=id.asc&limit=1000`;
    if (lastId) u += `&id=gt.${encodeURIComponent(lastId)}`;
    const r = await fetch(u, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
    if (!r.ok) break;
    const page = await r.json();
    if (!Array.isArray(page) || page.length === 0) break;
    rows.push(...page);
    lastId = page[page.length - 1].id;
    if (page.length < 1000) break;
  }
  return rows;
}

async function main() {
  const start = Date.now();
  console.log(`\n💎 ATLAS ÍNDICE PLATINO (0–100) — EVALUACIÓN DETALLISTA DE 3 BÓVEDAS (US$ 0)`);

  const [platinoRows, espRows, maestrosRows, soulRows, cineRows, docRows] = await Promise.all([
    fetchVault('musica-platino'),
    fetchVault('especialista-curado'),
    fetchVault('oro-maestros'),
    fetchVault('oro-soul'),
    fetchVault('cine-oro'),
    fetchVault('documental')
  ]);

  const byVid = new Map();
  for (const r of [...platinoRows, ...espRows, ...maestrosRows, ...soulRows, ...cineRows, ...docRows]) {
    const t = Array.isArray(r?.tags) ? r.tags : [];
    if (t.includes('charla-musica')) continue;
    if (r?.video_id && !byVid.has(r.video_id)) byVid.set(r.video_id, r);
  }
  const allRows = Array.from(byVid.values());
  console.log(`📦 Videos únicos a evaluar: ${allRows.length} (Platino: ${platinoRows.length}, Producción: ${espRows.length}, Maestros: ${maestrosRows.length}, Soul: ${soulRows.length}, Cine: ${cineRows.length}, Docs: ${docRows.length})`);

  let ytUnits = 0;
  const evaluated = [];

  for (let i = 0; i < allRows.length; i += 50) {
    const slice = allRows.slice(i, i + 50);
    const ids = slice.map((r) => r.video_id).join(',');
    ytUnits++;
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status,statistics&id=${ids}&key=${encodeURIComponent(YT_KEY)}`,
      { signal: AbortSignal.timeout(15000) }
    );
    if (!res.ok) continue;
    const data = await res.json();
    const map = new Map((data.items || []).map((v) => [v.id, v]));

    for (const row of slice) {
      const v = map.get(row.video_id);
      if (!v || v.status?.embeddable !== true) continue;
      const m = computePlatinumIndex(v, row);
      evaluated.push({ row, ...m, workKey: normWorkKey(v.snippet?.title || row.title) });
    }
  }

  // Anti-duplicados: si 2 videos comparten la misma obra (workKey >= 10 chars), marcar solo el mejor como versión definitiva
  evaluated.sort((a, b) => b.score - a.score || b.loveRatio - a.loveRatio);
  const bestWorkSeen = new Set();
  const stats = { diamante: 0, platino: 0, estandar: 0, bajo: 0, dupesDemoted: 0 };

  for (let i = 0; i < evaluated.length; i += 25) {
    const slice = evaluated.slice(i, i + 25);
    await Promise.all(
      slice.map(async (item) => {
        let isDuplicate = false;
        if (item.workKey.length >= 10) {
          if (bestWorkSeen.has(item.workKey)) {
            isDuplicate = true;
            stats.dupesDemoted++;
          } else {
            bestWorkSeen.add(item.workKey);
          }
        }

        const effectiveScore = isDuplicate ? Math.max(0, item.score - 25) : item.score;
        const cleanTags = (Array.isArray(item.row.tags) ? item.row.tags : []).filter(
          (t) => !t.startsWith('indice:') && t !== 'version-duplicada'
        );
        const tagSet = new Set(cleanTags);

        if (isDuplicate) {
          tagSet.add('version-duplicada');
        }
        if (item.isAudiophile) tagSet.add('audio-audiophile');
        if (item.isMelomanoLegend) tagSet.add('melomano-culto');
        if (item.isStadiumMainstream) tagSet.delete('indice:diamante');
        if (effectiveScore >= 75 && !item.isStadiumMainstream) {
          tagSet.add('indice:diamante');
          stats.diamante++;
        } else if (effectiveScore >= 60) {
          tagSet.add('indice:platino');
          stats.platino++;
        } else if (effectiveScore >= 35) {
          tagSet.add('indice:estandar');
          stats.estandar++;
        } else {
          tagSet.add('indice:bajo');
          tagSet.delete('musica-platino');
          stats.bajo++;
        }

        await fetch(`${SUPABASE_URL}/rest/v1/youapp_index?id=eq.${item.row.id}`, {
          method: 'PATCH',
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${SUPABASE_KEY}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal'
          },
          body: JSON.stringify({
            tags: Array.from(tagSet),
            views: item.views,
            likes: item.likes,
            metadata_readiness: effectiveScore,
            updated_at: new Date().toISOString()
          })
        });
      })
    );
  }

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\n══════════════════════════════════════════════════`);
  console.log(`💎 ÍNDICE PLATINO (0–100) COMPLETADO EN ${elapsed}s`);
  console.log(`  💎 Diamante (75–100 pts):    ${stats.diamante}`);
  console.log(`  🥈 Platino  (60–74 pts):     ${stats.platino}`);
  console.log(`  ⭐ Estándar (35–59 pts):     ${stats.estandar}`);
  console.log(`  🔻 Bajo     (< 35 pts):      ${stats.bajo}`);
  console.log(`  🧹 Duplicados degradados:    ${stats.dupesDemoted}`);
  console.log(`  ⚡ Cuota YouTube API usada:  ${ytUnits} / 10.000 unidades (US$ 0)`);
  console.log(`══════════════════════════════════════════════════`);
  console.log(`\n🏆 TOP 8 DIAMANTE (LO MEJOR DE LO MEJOR):`);
  for (const it of evaluated.slice(0, 8)) {
    console.log(
      `  · [${it.score}/100] ${it.row.creator_name}: ${it.row.title} (${(it.loveRatio * 100).toFixed(1)}% 👍 · ${(it.talkRatio * 100).toFixed(2)}% 💬 · ${it.isHd ? 'HD' : 'SD'})`
    );
  }
}

main().catch((err) => {
  console.error('❌ Error fatal:', err);
  process.exit(1);
});
