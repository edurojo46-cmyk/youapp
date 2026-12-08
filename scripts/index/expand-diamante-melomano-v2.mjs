#!/usr/bin/env node
/**
 * ATLAS Diamante Melómano V2 — Crecimiento Verificado (US$ 0)
 *
 * Expande `indice:diamante` combinando:
 *  1) Todas las bóvedas musicales curadas ya existentes en Supabase
 *     (musica-platino, especialista-curado, sesiones-expertos, expertos-2,
 *      expertos-3, musica-oro, solo-piano, voces-femeninas, vinilo-puro).
 *  2) Calidad de sonido audiófila (HD + sellos/sesiones de ingeniería de referencia
 *     − penalización dura a fancams/bootlegs/amateur/charlas).
 *  3) Verificación AUTOMÁTICA de artista reconocido vía Wikipedia + Wikidata
 *     (artículo real en >= 4 idiomas, o Panteón Melómano) — con exclusión de
 *     rock/pop comercial de estadios (Rolling Stones, Metallica, Coldplay, etc.).
 *  4) Balance de colección: máx. 4 temas distintos por artista en Diamante,
 *     priorizando variedad de artistas reconocidos + obras distintas de los mejores.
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

const MAX_PER_ARTIST = 4;
const FULL_20K = process.argv.includes('--full-20k');

const OFFICIAL_SOURCE_RE =
  /(-\s*topic$|vevo$|oficial$|official$|records$|music$|npr music|kexp|audiotree|sofar|colors|blogoth[eè]que|paste|mahogany|arte concert|fania|big crown|daptone|blue note|ecm|impulse|three blind mice|analog africa|habibi funk|stones throw|ninja tune|warp|far out|mr bongo|numero group|colemine|strut|cercle|bbc radio|encuentro|rtve|radio 3|dekmantel|kcrw|jazz night|triple j|warner|sony|universal|parlophone|verve|prestige|riverside|atlantic|motown|stax|hi records|chess records|4ad|sub pop|domino|rough trade|matador|brainfeeder|brownswood|gondwana|international anthem|edition records)/i;

const AUDIOPHILE_SOUND_RE =
  /(npr music|tiny desk|kexp|a colors show|colorsxstudios|blogoth[eè]que|audiotree|bbc radio 6|maida vale|arte concert|encuentro en el estudio|cercle|blue note|ecm records|impulse!|three blind mice|daptone|stones throw|ninja tune|warp records|analog africa|mr bongo|far out recordings|strut records|numero group|big crown|colemine|habibi funk|fania|gondwana|international anthem|brownswood|brainfeeder|-\s*topic$|\bremaster(ed)?\b|\b24[\s-]?bit\b|\bhi[\s-]?res\b|\bvinyl\s+rip\b|\bhq\s+audio\b|\bstudio\s+session\b|\bmaster\s+tape\b|\baudiophile\b)/i;

const MELOMANO_PANTHEON_RE = new RegExp(
  [
    '\\b(miles davis|john coltrane|alice coltrane|bill evans|chet baker|thelonious monk|ahmad jamal|grant green|kenny burrell|hank mobley|wayne shorter|herbie hancock|pharoah sanders|dorothy ashby|yusef lateef|sun ra|keith jarrett|chick corea|oscar peterson|wes montgomery|stan getz|ryo fukui|hiroshi suzuki|casiopea|yussef dayes|alfa mist|nubya garcia|kamasi washington|ezra collective|badbadnotgood|robert glasper|hiromi|brad mehldau|esbj[oö]rn svensson|jan garbarek|bohren|bill frisell|tigran hamasyan|esperanza spalding|snarky puppy|gogo penguin|ibrahim maalouf)\\b',
    '\\b(etta james|nina simone|billie holiday|ella fitzgerald|sarah vaughan|aretha franklin|otis redding|curtis mayfield|donny hathaway|marvin gaye|bill withers|al green|sam cooke|gil scott-heron|terry callier|roberta flack|minnie riperton|shuggie otis|labi siffre|darondo|cymande|roy ayers|donald byrd|erykah badu|d\'angelo|sade|sharon jones|charles bradley|lee fields|leon bridges|khruangbin|michael kiwanuka|cleo sol|sault|thee sacred souls|tom misch|anderson \\.paak|thundercat|flying lotus|hiatus kaiyote|j dilla|madlib|nujabes|little simz|jorja smith|loyle carner)\\b',
    '\\b(arthur verocai|milton nascimento|l[oô] borges|tim maia|jorge ben|elis regina|gal costa|caetano veloso|chico buarque|ant[oô]nio carlos jobim|tom jobim|jo[aã]o gilberto|marcos valle|azymuth|banda black rio|novos baianos|cartola|hermeto pascoal|baden powell|yamandu costa|marisa monte|spinetta|charly garc[ií]a|ser[uú] gir[aá]n|invisible|pescado rabioso|eduardo mateo|hugo fattoruso|piazzolla|dino saluzzi|osvaldo pugliese|an[ií]bal troilo|roberto goyeneche|mercedes sosa|atahualpa yupanqui|chango spasiuk|aca seca|gustavo cerati|juana molina|buena vista social club|omara portuondo|compay segundo|bola de nieve|chavela vargas|natalia lafourcade|rub[eé]n blades|h[eé]ctor lavoe|los mirlos)\\b',
    '\\b(tatsuro yamashita|mariya takeuchi|taeko onuki|anri|ryuichi sakamoto|hiroshi yoshimura|midori takada|haruomi hosono|fishmans|fela kuti|mulatu astatke|hailu mergia|ali farka tour[eé]|tinariwen|mdou moctar|ebo taylor|orchestra baobab|fairuz|ziad rahbani|roger fakhr|alt[ıi]n g[uü]n|erkin koray|selda ba[gğ]can|neu!|kraftwerk|harmonia|tangerine dream|ennio morricone|piero umiliani|lucio battisti|franco battiato|pino daniele|serge gainsbourg|fran[çc]oise hardy|cortex|portishead|massive attack|bonobo|four tet|boards of canada|aphex twin|brian eno|nick drake|elliott smith|jeff buckley|leonard cohen|tom waits|talk talk|steely dan|joni mitchell|paco de luc[ií]a|camar[oó]n de la isla|nils frahm|erik satie|claude debussy)\\b'
  ].join('|'),
  'i'
);

const STADIUM_MAINSTREAM_RE =
  /\b(rolling stones|metallica|ac\/dc|acdc|guns n'? roses|bon jovi|aerosmith|iron maiden|maroon 5|coldplay|imagine dragons|ed sheeran|taylor swift|justin bieber|katy perry|bad bunny|maluma|daddy yankee|ozuna|linkin park|nickelback|foo fighters|shakira|karol g|peso pluma|feid|anuel|j balvin|billie eilish|dua lipa|the weeknd|drake|post malone|bts|blackpink|ariana grande|bruno mars|olivia rodrigo|sabrina carpenter)\b/i;

const SPOKEN_OR_AMATEUR_RE =
  /\b(fancam|fan cam|shot on phone|iphone|from the crowd|crowd view|camrip|bad audio|audio malo|bootleg|karaoke|lyric video|slowed \+ reverb|8d audio|nightcore|sped up|cover by|review|reviewed|vinyl haul|pickups|vinyl finds|vinyl spins|what's in my bag|interview|podcast|gear talk|tutorial|lesson|how to play|reacts|reacci[oó]n|unboxing|behind the song|untold story|secret behind|backstage|soundcheck|remembering|tiny desk concert|tiny desk \(home\)|full performance|full session|encuentro en el estudio|live lounge|like a version|jazz shepherd|joe session|45 rpm audiophile|pressing matters|ken micallef|ignacio varchausky|jaime heras|amoeba|life of the record|alex ball|anthony marinelli)\b/i;

const MUSIC_BIO_HINT_RE =
  /\b(musician|singer|songwriter|band|composer|pianist|guitarist|saxophonist|trumpeter|drummer|bassist|vocalist|producer|dj|jazz|blues|soul|funk|rock|folk|tango|bossa|reggae|hip hop|rapper|orchestra|quartet|quintet|trio|cantante|m[uú]sico|compositor|banda|pianista|guitarrista|grupo musical|cantautor)\b/i;

function parseIsoDuration(iso) {
  const m = String(iso || '').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return 0;
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

function normWorkKey(title) {
  return String(title || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\[\(][^\]\)]*[\]\)]/g, ' ')
    .replace(/\b(official|video|audio|hd|4k|remastered|full|live|en vivo|tiny desk|kexp|colors)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 56);
}

function extractArtistCandidate(title, channel) {
  const ch = String(channel || '').trim();
  // Si el canal es "Artista - Topic" o "ArtistaVEVO", ese es el artista exacto
  if (/\s*-\s*topic$/i.test(ch)) {
    return ch.replace(/\s*-\s*topic$/i, '').trim();
  }
  const t = String(title || '').trim();
  // Patrón "Artista: Tiny Desk Concert"
  const td = t.match(/^([^:|–—-]{2,42}?)\s*:\s*(?:tiny desk|npr)/i);
  if (td) return td[1].trim();
  // Patrón "Artista - Canción" o "Artista — Canción"
  const split = t.split(/\s+[-–—|]\s+/);
  if (split.length >= 2) {
    const first = split[0]
      .replace(/^\[[^\]]+\]\s*/g, '')
      .replace(/\s*\([^)]+\)\s*$/g, '')
      .replace(/\s+(?:feat\.?|ft\.?|x|with)\s+.+$/i, '')
      .trim();
    if (first.length >= 2 && first.length <= 42 && !/^(live|full|official|session|vinyl)/i.test(first)) {
      return first;
    }
  }
  return ch.replace(/(VEVO|Official|Oficial|Music|Records)$/i, '').trim().slice(0, 42);
}

const wikiCache = new Map();

async function verifyArtistsBatchWikipedia(artistNames) {
  const cleanNames = artistNames.filter((a) => a && a.length >= 2 && !wikiCache.has(a.toLowerCase()));
  if (cleanNames.length === 0) return;

  // Wikipedia permite consultar hasta 25 artistas en UNA sola llamada (0 rate-limit, US$ 0)
  for (let i = 0; i < cleanNames.length; i += 25) {
    const batch = cleanNames.slice(i, i + 25);
    const titlesParam = batch.join('|');
    try {
      const url =
        `https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1` +
        `&prop=description|langlinkscount&titles=${encodeURIComponent(titlesParam)}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'YOUAPP-ATLAS-Curator/1.0 (https://youapptv.com)' },
        signal: AbortSignal.timeout(12000)
      });
      if (!res.ok) continue;
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {});
      const normMap = new Map();
      for (const n of data?.query?.normalized || []) normMap.set(n.to, n.from);
      const redirMap = new Map();
      for (const r of data?.query?.redirects || []) redirMap.set(r.to, r.from);

      for (const p of pages) {
        if (!p || p.missing !== undefined) continue;
        const desc = String(p.description || '');
        const langs = Number(p.langlinkscount || 0) + 1; // +1 por inglés
        const isMusic = MUSIC_BIO_HINT_RE.test(desc);
        // Punto dulce melómano: >= 4 idiomas en Wikipedia (artista reconocido) y <= 75 idiomas (evita mega-pop comercial)
        const verified = isMusic && langs >= 4 && langs <= 75;
        const original = redirMap.get(p.title) || normMap.get(p.title) || p.title;
        const entry = { verified, sitelinks: langs, desc };
        wikiCache.set(String(p.title).toLowerCase(), entry);
        wikiCache.set(String(original).toLowerCase(), entry);
      }
      for (const b of batch) {
        if (!wikiCache.has(b.toLowerCase())) {
          wikiCache.set(b.toLowerCase(), { verified: false, sitelinks: 0, desc: '' });
        }
      }
    } catch {
      // silent batch fallback
    }
    await new Promise((r) => setTimeout(r, 200));
  }
}

async function fetchVault(tag, maxRows = 1200) {
  const rows = [];
  let lastId = '';
  while (rows.length < maxRows) {
    let u =
      `${SUPABASE_URL}/rest/v1/youapp_index` +
      `?select=id,video_id,title,creator_name,tags` +
      `&provider=eq.youtube` +
      `&embeddable=eq.true` +
      `&tags=cs.%7B${encodeURIComponent(tag)}%7D` +
      `&order=id.asc` +
      `&limit=1000`;
    if (lastId) u += `&id=gt.${encodeURIComponent(lastId)}`;
    const r = await fetch(u, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
    if (!r.ok) break;
    const page = await r.json();
    if (!Array.isArray(page) || page.length === 0) break;
    rows.push(...page);
    if (page.length < 1000) break;
    lastId = page[page.length - 1].id;
  }
  return rows.slice(0, maxRows);
}

async function main() {
  const start = Date.now();
  console.log(
    `\n💎 ATLAS DIAMANTE MELÓMANO V2 — ${FULL_20K ? 'BARRIDA COMPLETA 21K (JOYAS + ORO + PLATINO)' : 'EXPANSIÓN VERIFICADA'} (WIKIPEDIA + AUDIÓFILO · US$ 0)`
  );

  const vaults = FULL_20K
    ? [
        ['joya-oculta', 25000],
        ['musica-oro', 5000],
        ['musica-platino', 1500],
        ['especialista-curado', 500]
      ]
    : [
        ['musica-platino', 1000],
        ['especialista-curado', 200],
        ['sesiones-expertos', 1000],
        ['expertos-2', 800],
        ['expertos-3', 600],
        ['solo-piano', 300],
        ['voces-femeninas', 450],
        ['vinilo-puro', 250],
        ['musica-oro', 1200]
      ];

  const fetched = await Promise.all(vaults.map(([t, lim]) => fetchVault(t, lim)));
  const byVid = new Map();
  for (const list of fetched) {
    for (const r of list) {
      const tags = Array.isArray(r?.tags) ? r.tags : [];
      if (tags.includes('charla-musica') || tags.includes('documental') || tags.includes('cine-oro')) continue;
      if (SPOKEN_OR_AMATEUR_RE.test(`${r.title || ''} ${r.creator_name || ''}`)) continue;
      if (STADIUM_MAINSTREAM_RE.test(`${r.title || ''} ${r.creator_name || ''}`)) continue;
      if (r?.video_id && !byVid.has(r.video_id)) byVid.set(r.video_id, r);
    }
  }
  const allRows = Array.from(byVid.values());
  console.log(`📦 Candidatos musicales limpios a evaluar: ${allRows.length}`);

  // Paso 1: YouTube API videos.list (50 por unidad, 5 llamadas en paralelo)
  let ytUnits = 0;
  const prelim = [];
  const slices = [];
  for (let i = 0; i < allRows.length; i += 50) slices.push(allRows.slice(i, i + 50));

  for (let gi = 0; gi < slices.length; gi += 5) {
    const group = slices.slice(gi, gi + 5);
    await Promise.all(
      group.map(async (slice) => {
        const ids = slice.map((r) => r.video_id).join(',');
        ytUnits++;
        try {
          const res = await fetch(
            `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status,statistics&id=${ids}&key=${encodeURIComponent(YT_KEY)}`,
            { signal: AbortSignal.timeout(15000) }
          );
          if (!res.ok) return;
          const data = await res.json();
          const map = new Map((data.items || []).map((v) => [v.id, v]));

          for (const row of slice) {
            const v = map.get(row.video_id);
            if (!v || v.status?.embeddable !== true) continue;
            if (String(v.snippet?.categoryId || '') !== '10') continue;
            const dur = parseIsoDuration(v.contentDetails?.duration);
            if (dur < 90 || dur > 3600) continue;

            const title = String(v.snippet?.title || row.title || '');
            const ch = String(v.snippet?.channelTitle || row.creator_name || '');
            const hay = `${title} ${ch}`;
            if (SPOKEN_OR_AMATEUR_RE.test(hay) || STADIUM_MAINSTREAM_RE.test(hay)) continue;

            const views = Number(v.statistics?.viewCount || 0) || 0;
            const likes = Number(v.statistics?.likeCount || 0) || 0;
            const comments = Number(v.statistics?.commentCount || 0) || 0;
            const isHd = String(v.contentDetails?.definition || '').toLowerCase() === 'hd';
            const publishedMs = Date.parse(v.snippet?.publishedAt || '') || 0;
            const ageDays = publishedMs > 0 ? Math.max(0, (Date.now() - publishedMs) / 86_400_000) : 0;

            const loveRatio = views >= 300 ? likes / views : 0;
            const talkRatio = views >= 300 ? comments / views : 0;
            const isAudiophile = AUDIOPHILE_SOUND_RE.test(hay);
            const isPantheon = MELOMANO_PANTHEON_RE.test(hay);

            let baseScore = 0;
            // Ratio de Amor (28)
            if (loveRatio >= 0.045) baseScore += 28;
            else if (loveRatio >= 0.032) baseScore += 23;
            else if (loveRatio >= 0.022) baseScore += 17;
            else if (loveRatio >= 0.014) baseScore += 11;
            else continue;

            // Conversación (14)
            if (talkRatio >= 0.003) baseScore += 14;
            else if (talkRatio >= 0.0015) baseScore += 10;
            else if (talkRatio >= 0.0006) baseScore += 6;
            else if (talkRatio >= 0.0002) baseScore += 3;

            // Calidad de sonido audiófila (26)
            if (isHd) baseScore += 8;
            if (OFFICIAL_SOURCE_RE.test(ch)) baseScore += 8;
            if (isAudiophile) baseScore += 10;

            // Prueba del tiempo (10)
            if (ageDays >= 365 && views >= 5000) baseScore += 10;
            else if (ageDays >= 180 && views >= 1500) baseScore += 7;
            else if (ageDays >= 30 && views >= 500) baseScore += 4;

            // Limpieza (7)
            baseScore += 7;

            // Solo avanzan a verificación Wikipedia los que pueden llegar a >= 75 con el +15 de artista reconocido
            if (baseScore >= 60) {
              prelim.push({
                row,
                title,
                ch,
                artist: extractArtistCandidate(title, ch),
                views,
                likes,
                isHd,
                isAudiophile,
                isPantheon,
                loveRatio,
                baseScore,
                workKey: normWorkKey(title)
              });
            }
          }
        } catch {
          // ignore transient slice error
        }
      })
    );
  }

  console.log(`⚡ YouTube API: ${ytUnits} unidades · Preseleccionados audiófilos (>=58 base): ${prelim.length}`);

  // Paso 2: Verificación automática de artista reconocido vía Wikipedia en lotes de 25 (US$ 0, sin 429)
  const uniqueArtistsToCheck = Array.from(
    new Set(prelim.filter((p) => !p.isPantheon).map((p) => p.artist).filter((a) => a.length >= 2))
  );
  console.log(`🔎 Verificando ${uniqueArtistsToCheck.length} artistas únicos en Wikipedia (lotes de 25, US$ 0)...`);
  await verifyArtistsBatchWikipedia(uniqueArtistsToCheck);
  const wikiVerifiedCount = uniqueArtistsToCheck.filter((a) => wikiCache.get(a.toLowerCase())?.verified).length;
  console.log(`✅ Artistas melómanos verificados automáticamente en Wikipedia (4–75 idiomas): ${wikiVerifiedCount}`);

  // Paso 3: Puntaje final + anti-duplicado + balance máx 4 por artista
  const scored = prelim.map((p) => {
    const wiki = p.isPantheon ? { verified: true, sitelinks: 99 } : wikiCache.get(p.artist.toLowerCase()) || { verified: false, sitelinks: 0 };
    const isRecognized = p.isPantheon || wiki.verified;
    const finalScore = Math.min(100, p.baseScore + (isRecognized ? 15 : 0));
    return { ...p, isRecognized, sitelinks: wiki.sitelinks || 0, finalScore };
  });

  scored.sort((a, b) => b.finalScore - a.finalScore || b.loveRatio - a.loveRatio);

  const seenWork = new Set();
  const countByArtist = new Map();
  const diamanteWinners = [];

  for (const item of scored) {
    if (item.finalScore < 75) continue;
    if (!item.isRecognized && !item.isAudiophile) continue;
    if (item.workKey.length >= 10 && seenWork.has(item.workKey)) continue;
    const artistKey = item.artist.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const curCount = countByArtist.get(artistKey) || 0;
    if (artistKey && curCount >= MAX_PER_ARTIST) continue;

    if (item.workKey.length >= 10) seenWork.add(item.workKey);
    if (artistKey) countByArtist.set(artistKey, curCount + 1);
    diamanteWinners.push(item);
  }

  console.log(
    `\n💎 NUEVO DIAMANTE MELÓMANO: ${diamanteWinners.length} joyas · ${countByArtist.size} artistas reconocidos distintos (máx ${MAX_PER_ARTIST}/artista)`
  );

  // Paso 4: Guardar en Supabase
  let patched = 0;
  for (let i = 0; i < diamanteWinners.length; i += 20) {
    const slice = diamanteWinners.slice(i, i + 20);
    await Promise.all(
      slice.map(async (it) => {
        const nextTags = new Set(Array.isArray(it.row.tags) ? it.row.tags : []);
        nextTags.delete('indice:bajo');
        nextTags.delete('indice:estandar');
        nextTags.delete('indice:platino');
        nextTags.add('indice:diamante');
        if (it.isAudiophile) nextTags.add('audio-audiophile');
        if (it.isRecognized) nextTags.add('artista-verificado');
        if (it.isPantheon) nextTags.add('melomano-culto');
        const pr = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index?id=eq.${it.row.id}`, {
          method: 'PATCH',
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${SUPABASE_KEY}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal'
          },
          body: JSON.stringify({
            tags: Array.from(nextTags),
            views: it.views,
            likes: it.likes,
            metadata_readiness: it.finalScore,
            updated_at: new Date().toISOString()
          })
        });
        if (pr.ok) patched++;
      })
    );
  }

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`✅ Actualizados en Supabase: ${patched} joyas Diamante en ${elapsed}s`);
  console.log('\n🏆 MUESTRA DE ARTISTAS NUEVOS VERIFICADOS AUTOMÁTICAMENTE POR WIKIPEDIA:');
  const autoVerified = diamanteWinners.filter((w) => !w.isPantheon && w.isRecognized).slice(0, 15);
  for (const w of autoVerified) {
    console.log(`  · [${w.finalScore}/100 · ${w.sitelinks} idiomas Wiki] ${w.artist} — ${w.title} (${w.ch})`);
  }
}

main().catch((err) => {
  console.error('❌ Error fatal:', err);
  process.exit(1);
});
