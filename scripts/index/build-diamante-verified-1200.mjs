#!/usr/bin/env node
/**
 * ATLAS Diamante 100% Artistas Reconocidos (~1.200 joyas · US$ 0)
 *
 * Reglas estrictas:
 *  1) 100% artistas RECONOCIDOS: verificados automáticamente en Wikipedia (EN o ES,
 *     4–75 idiomas + descripción musical real) o en el Panteón Melómano.
 *     Si un tema actualmente en `indice:diamante` NO pasa esta verificación, sale de Diamante.
 *  2) 0 charlas, 0 intros habladas (Tiny Desk, Full Performance, Live Lounge, Remembering, etc.).
 *  3) 0 rock/pop comercial de estadios (Rolling Stones, Metallica, Coldplay, Bad Bunny, BTS, etc.).
 *  4) Calidad de sonido HD / oficial / audiófila (categoryId=10, embeddable=true, 1:40–15 min).
 *  5) Equilibrado por género y máx. 6 temas distintos por artista reconocido.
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

if (!URL || !KEY || !YT) {
  console.error('❌ Faltan SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o YOUTUBE_API_KEY');
  process.exit(1);
}

const TARGET_TOTAL = 1200;
const MAX_PER_ARTIST = 6;

const SPOKEN_RE =
  /\b(fancam|fan cam|shot on phone|iphone|from the crowd|camrip|bad audio|bootleg|karaoke|lyric video|slowed|nightcore|sped up|cover by|review|reviewed|vinyl haul|pickups|vinyl finds|vinyl spins|what's in my bag|interview|entrevista|podcast|gear talk|tutorial|lesson|how to play|reacts|reacci[oó]n|unboxing|behind the|untold story|secret behind|backstage|soundcheck|remembering|tiny desk concert|tiny desk \(home\)|full performance|full session|encuentro en el estudio|live lounge|like a version|documental|documentary|historia de|an[aá]lisis|explicado|charla|tribute to|homage|trailer|teaser|promo|recap|jazz shepherd|joe session|ignacio varchausky|jaime heras)\b/i;

const MAINSTREAM_RE =
  /\b(rolling stones|metallica|ac\/dc|acdc|guns n'? roses|bon jovi|aerosmith|iron maiden|maroon 5|coldplay|imagine dragons|ed sheeran|taylor swift|justin bieber|katy perry|bad bunny|maluma|daddy yankee|ozuna|linkin park|nickelback|foo fighters|shakira|karol g|bts|blackpink|ariana grande|bruno mars|olivia rodrigo|sabrina carpenter|billie eilish|dua lipa|the weeknd|drake|post malone)\b/i;

const OFFICIAL_OR_HQ_RE =
  /(-\s*topic$|vevo$|oficial$|official$|records$|music$|blue note|ecm|impulse|three blind mice|daptone|stones throw|far out|mr bongo|analog africa|habibi funk|fania|big crown|colemine|ninja tune|warp|strut|numero group|warner|sony|universal|parlophone|verve|prestige|riverside|atlantic|motown|stax|chess|\bremaster(ed)?\b|\bvinyl\s+rip\b|\bhq\b|\b4k\b)/i;

const MELOMANO_PANTHEON_RE = new RegExp(
  [
    '\\b(miles davis|john coltrane|alice coltrane|bill evans|chet baker|thelonious monk|ahmad jamal|grant green|kenny burrell|hank mobley|wayne shorter|herbie hancock|pharoah sanders|dorothy ashby|yusef lateef|sun ra|keith jarrett|chick corea|oscar peterson|wes montgomery|stan getz|ryo fukui|hiroshi suzuki|casiopea|yussef dayes|alfa mist|nubya garcia|kamasi washington|ezra collective|badbadnotgood|robert glasper|hiromi|brad mehldau|esbj[oö]rn svensson|jan garbarek|bohren|bill frisell|tigran hamasyan|esperanza spalding|snarky puppy|gogo penguin|ibrahim maalouf)\\b',
    '\\b(etta james|nina simone|billie holiday|ella fitzgerald|sarah vaughan|aretha franklin|otis redding|curtis mayfield|donny hathaway|marvin gaye|bill withers|al green|sam cooke|gil scott-heron|terry callier|roberta flack|minnie riperton|shuggie otis|labi siffre|darondo|cymande|roy ayers|donald byrd|erykah badu|d\'angelo|sade|sharon jones|charles bradley|lee fields|leon bridges|khruangbin|michael kiwanuka|cleo sol|sault|thee sacred souls|tom misch|anderson \\.paak|thundercat|flying lotus|hiatus kaiyote|j dilla|madlib|nujabes|b\\.?b\\.? king|albert king|muddy waters|howlin\'? wolf|buddy guy|john lee hooker|stevie ray vaughan|freddie king)\\b',
    '\\b(arthur verocai|milton nascimento|l[oô] borges|tim maia|jorge ben|elis regina|gal costa|caetano veloso|chico buarque|ant[oô]nio carlos jobim|tom jobim|jo[aã]o gilberto|marcos valle|azymuth|banda black rio|novos baianos|cartola|hermeto pascoal|baden powell|yamandu costa|marisa monte|spinetta|charly garc[ií]a|ser[uú] gir[aá]n|invisible|pescado rabioso|eduardo mateo|hugo fattoruso|piazzolla|dino saluzzi|osvaldo pugliese|an[ií]bal troilo|roberto goyeneche|carlos gardel|mercedes sosa|atahualpa yupanqui|le[oó]n gieco|fito p[aá]ez|chango spasiuk|aca seca|gustavo cerati|soda stereo|juana molina|buena vista social club|omara portuondo|compay segundo|bola de nieve|chavela vargas|natalia lafourcade|rub[eé]n blades|h[eé]ctor lavoe|los mirlos|jorge drexler|silvio rodr[ií]guez|joaqu[ií]n sabina|joan manuel serrat)\\b',
    '\\b(tatsuro yamashita|mariya takeuchi|taeko onuki|anri|ryuichi sakamoto|hiroshi yoshimura|midori takada|haruomi hosono|fishmans|fela kuti|mulatu astatke|hailu mergia|ali farka tour[eé]|tinariwen|mdou moctar|ebo taylor|orchestra baobab|fairuz|ziad rahbani|roger fakhr|alt[ıi]n g[uü]n|erkin koray|selda ba[gğ]can|neu!|kraftwerk|harmonia|tangerine dream|ennio morricone|piero umiliani|lucio battisti|franco battiato|pino daniele|serge gainsbourg|fran[çc]oise hardy|edith piaf|cortex|portishead|massive attack|bonobo|four tet|boards of canada|aphex twin|brian eno|nick drake|elliott smith|jeff buckley|leonard cohen|tom waits|talk talk|steely dan|joni mitchell|paco de luc[ií]a|camar[oó]n de la isla|nils frahm|erik satie|claude debussy|chopin|bach|debussy|ludovico einaudi)\\b'
  ].join('|'),
  'i'
);

const MUSIC_DESC_RE =
  /\b(musician|singer|songwriter|band|composer|pianist|guitarist|saxophonist|trumpeter|drummer|bassist|vocalist|producer|dj|jazz|blues|soul|funk|rock|folk|tango|bossa|reggae|hip hop|rapper|orchestra|quartet|quintet|trio|cantante|m[uú]sico|compositor|banda|pianista|guitarrista|grupo musical|cantautor|m[uú]sica)\b/i;

function parseIso(iso) {
  const m = String(iso || '').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return 0;
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

function extractArtist(title, ch) {
  const c = String(ch || '').trim();
  if (/\s*-\s*topic$/i.test(c)) return c.replace(/\s*-\s*topic$/i, '').trim();
  const split = String(title || '').split(/\s+[-–—|]\s+/);
  if (split.length >= 2) {
    const first = split[0]
      .replace(/^\[[^\]]+\]\s*/g, '')
      .replace(/\s*\([^)]+\)\s*$/g, '')
      .replace(/\s+(?:feat\.?|ft\.?|x|with|con)\s+.+$/i, '')
      .trim();
    if (first.length >= 2 && first.length <= 42 && !/^(live|full|official|session|vinyl)/i.test(first)) {
      return first;
    }
  }
  return c.replace(/(VEVO|Official|Oficial|Music|Records)$/i, '').trim().slice(0, 42);
}

function normWorkKey(title) {
  return String(title || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\[\(][^\]\)]*[\]\)]/g, ' ')
    .replace(/\b(official|video|audio|hd|4k|remastered|full|live|en vivo)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 56);
}

const wikiCache = new Map();

async function verifyBatchWiki(names, lang = 'en') {
  const pending = names.filter((n) => n && n.length >= 2 && !wikiCache.get(n.toLowerCase())?.verified);
  for (let i = 0; i < pending.length; i += 25) {
    const batch = pending.slice(i, i + 25);
    try {
      const u =
        `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&redirects=1` +
        `&prop=description|langlinkscount&titles=${encodeURIComponent(batch.join('|'))}`;
      const res = await fetch(u, {
        headers: { 'User-Agent': 'YOUAPP-ATLAS-Curator/1.0 (https://youapptv.com)' },
        signal: AbortSignal.timeout(12000)
      });
      if (!res.ok) continue;
      const data = await res.json();
      const normMap = new Map();
      for (const n of data?.query?.normalized || []) normMap.set(n.to, n.from);
      const redirMap = new Map();
      for (const r of data?.query?.redirects || []) redirMap.set(r.to, r.from);

      for (const p of Object.values(data?.query?.pages || {})) {
        if (!p || p.missing !== undefined) continue;
        const desc = String(p.description || '');
        const langs = Number(p.langlinkscount || 0) + 1;
        const isMusic = MUSIC_DESC_RE.test(desc);
        const verified = isMusic && langs >= 4 && langs <= 75;
        const original = redirMap.get(p.title) || normMap.get(p.title) || p.title;
        if (verified) {
          const entry = { verified: true, langs, desc };
          wikiCache.set(String(p.title).toLowerCase(), entry);
          wikiCache.set(String(original).toLowerCase(), entry);
        }
      }
    } catch {
      // ignore batch error
    }
    await new Promise((r) => setTimeout(r, 150));
  }
}

async function fetchAllByTag(tag, maxRows = 25000) {
  const rows = [];
  let lastId = '';
  while (rows.length < maxRows) {
    let u =
      `${URL}/rest/v1/youapp_index?select=id,video_id,title,creator_name,tags,views,likes` +
      `&provider=eq.youtube&embeddable=eq.true&tags=cs.%7B${encodeURIComponent(tag)}%7D&order=id.asc&limit=1000`;
    if (lastId) u += `&id=gt.${encodeURIComponent(lastId)}`;
    const r = await fetch(u, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
    if (!r.ok) break;
    const page = await r.json();
    if (!Array.isArray(page) || page.length === 0) break;
    rows.push(...page);
    if (page.length < 1000) break;
    lastId = page[page.length - 1].id;
  }
  return rows.slice(0, maxRows);
}

function classifyGenreBucket(r) {
  const t = (Array.isArray(r.tags) ? r.tags : []).join(' ').toLowerCase();
  const hay = `${r.title || ''} ${r.creator_name || ''} ${t}`.toLowerCase();
  if (/soul|funk|daptone|big crown|colemine|motown|stax|rare-soul|deep-funk|boogie/.test(hay)) return 'Soul / Funk';
  if (/jazz|blue note|ecm|impulse|coltrane|bill evans|miles|chet baker|spiritual-jazz|uk-jazz/.test(hay)) return 'Jazz';
  if (/brasil|bossa|mpb|samba|azymuth|far out|tim maia|verocai|elis regina/.test(hay)) return 'Brasil / Bossa';
  if (/argentina|tango|folklore|spinetta|charly|cerati|piazzolla|mercedes sosa|rioplatense/.test(hay)) return 'Argentina / Tango / Folk';
  if (/blues|b\.?b\.?\s*king|muddy|howlin|buddy guy|albert king|stevie ray/.test(hay)) return 'Blues';
  if (/piano|clasica|chopin|satie|debussy|sakamoto|nils frahm|einaudi/.test(hay)) return 'Piano / Clásica';
  if (/japon|japan|city-pop|yamashita|fukui|hosono|casiopea/.test(hay)) return 'Japón / City Pop';
  if (/africa|afrobeat|habibi|fela|mulatu|salsa|fania|cuba|bolero|francia|italia|flamenco|reggae/.test(hay)) return 'Mundo / Bolero / Europa';
  return 'Rock Audiófilo / Indie / Otros';
}

async function main() {
  const start = Date.now();
  console.log('\n💎 DIAMANTE 100% ARTISTAS RECONOCIDOS (~1.200 JOYAS · EN+ES WIKIPEDIA · US$ 0)');

  const [curDiamante, joyaRows, oroRows] = await Promise.all([
    fetchAllByTag('indice:diamante', 2000),
    fetchAllByTag('joya-oculta', 25000),
    fetchAllByTag('musica-oro', 5000)
  ]);

  const byVid = new Map();
  for (const r of [...curDiamante, ...oroRows, ...joyaRows]) {
    const tags = Array.isArray(r?.tags) ? r.tags : [];
    if (tags.includes('documental') || tags.includes('cine-oro') || tags.includes('charla-musica')) continue;
    const hay = `${r.title || ''} ${r.creator_name || ''}`;
    if (SPOKEN_RE.test(hay) || MAINSTREAM_RE.test(hay)) continue;
    if (r?.video_id && !byVid.has(r.video_id)) byVid.set(r.video_id, r);
  }
  const allClean = Array.from(byVid.values());
  console.log(`📦 Candidatos musicales limpios: ${allClean.length}`);

  // Paso 1: Identificar artistas y verificar TODOS los artistas únicos en Wikipedia EN + ES
  const enriched = allClean.map((r) => {
    const hay = `${r.title || ''} ${r.creator_name || ''}`;
    const isPantheon = MELOMANO_PANTHEON_RE.test(hay);
    const artist = extractArtist(r.title, r.creator_name);
    const isOfficialHq = OFFICIAL_OR_HQ_RE.test(hay);
    const views = Number(r.views || 0);
    const likes = Number(r.likes || 0);
    const loveRatio = views >= 300 ? likes / views : 0;
    return { row: r, artist, isPantheon, isOfficialHq, views, likes, loveRatio };
  });

  // Pre-filtrar para verificar en Wikipedia solo artistas con potencial (panteón, oficial/HQ, o views >= 3000)
  const artistsToVerify = Array.from(
    new Set(
      enriched
        .filter((e) => !e.isPantheon && (e.isOfficialHq || e.views >= 3000 || (e.row.tags || []).includes('indice:diamante')))
        .map((e) => e.artist)
        .filter((a) => a.length >= 2)
    )
  );
  console.log(`🔎 Verificando ${artistsToVerify.length} artistas únicos en Wikipedia EN + ES (US$ 0)...`);
  await verifyBatchWiki(artistsToVerify, 'en');
  await verifyBatchWiki(artistsToVerify, 'es');

  const verifiedPool = enriched.filter((e) => e.isPantheon || wikiCache.get(e.artist.toLowerCase())?.verified);
  console.log(`✅ Temas de artistas 100% RECONOCIDOS (Panteón + Wikipedia EN/ES): ${verifiedPool.length}`);

  // Paso 2: Validar con YouTube API (HD, categoryId=10, embeddable=true, 100s..900s, Ratio de Amor) los top ~2.600
  verifiedPool.sort((a, b) => {
    const sa = (a.isOfficialHq ? 20 : 0) + (a.isPantheon ? 12 : 0) + Math.min(25, a.loveRatio * 600) + Math.log10(Math.max(10, a.views)) * 3;
    const sb = (b.isOfficialHq ? 20 : 0) + (b.isPantheon ? 12 : 0) + Math.min(25, b.loveRatio * 600) + Math.log10(Math.max(10, b.views)) * 3;
    return sb - sa;
  });

  const toCheckYT = verifiedPool.slice(0, 2600);
  let ytUnits = 0;
  const validated = [];
  const slices = [];
  for (let i = 0; i < toCheckYT.length; i += 50) slices.push(toCheckYT.slice(i, i + 50));

  for (let gi = 0; gi < slices.length; gi += 5) {
    await Promise.all(
      slices.slice(gi, gi + 5).map(async (slice) => {
        ytUnits++;
        try {
          const res = await fetch(
            `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status,statistics&id=${slice.map((x) => x.row.video_id).join(',')}&key=${encodeURIComponent(YT)}`,
            { signal: AbortSignal.timeout(15000) }
          );
          if (!res.ok) return;
          const data = await res.json();
          const map = new Map((data.items || []).map((v) => [v.id, v]));
          for (const e of slice) {
            const v = map.get(e.row.video_id);
            if (!v || v.status?.embeddable !== true) continue;
            if (String(v.snippet?.categoryId || '') !== '10') continue;
            const dur = parseIso(v.contentDetails?.duration);
            if (dur < 100 || dur > 900) continue;
            const title = String(v.snippet?.title || e.row.title || '');
            const ch = String(v.snippet?.channelTitle || e.row.creator_name || '');
            const hay = `${title} ${ch}`;
            if (SPOKEN_RE.test(hay) || MAINSTREAM_RE.test(hay)) continue;
            const views = Number(v.statistics?.viewCount || 0);
            const likes = Number(v.statistics?.likeCount || 0);
            const isHd = String(v.contentDetails?.definition || '').toLowerCase() === 'hd';
            const loveRatio = views >= 300 ? likes / views : 0;
            if (loveRatio < 0.012) continue;
            let score = Math.min(34, loveRatio * 850) + (isHd ? 14 : 4) + (OFFICIAL_OR_HQ_RE.test(hay) ? 18 : 6) + (views >= 20000 ? 12 : 6) + 15;
            validated.push({
              ...e,
              title,
              ch,
              views,
              likes,
              isHd,
              loveRatio,
              score: Math.min(99, Math.round(score)),
              workKey: normWorkKey(title),
              genre: classifyGenreBucket(e.row)
            });
          }
        } catch {
          // ignore
        }
      })
    );
  }
  console.log(`⚡ YouTube API: ${ytUnits} unidades · Validados HD/puros/reconocidos: ${validated.length}`);

  // Paso 3: Selección balanceada hasta TARGET_TOTAL (máx 6/artista, máx 240/género para equilibrio real)
  validated.sort((a, b) => b.score - a.score || b.loveRatio - a.loveRatio);
  const seenWork = new Set();
  const perArtist = new Map();
  const perGenre = new Map();
  const winners = [];
  const winnerIds = new Set();

  for (const item of validated) {
    if (winners.length >= TARGET_TOTAL) break;
    if (item.workKey.length >= 10 && seenWork.has(item.workKey)) continue;
    const ak = item.artist.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if ((perArtist.get(ak) || 0) >= MAX_PER_ARTIST) continue;
    if ((perGenre.get(item.genre) || 0) >= 220) continue; // Tope por género para que ninguno acapare

    if (item.workKey.length >= 10) seenWork.add(item.workKey);
    perArtist.set(ak, (perArtist.get(ak) || 0) + 1);
    perGenre.set(item.genre, (perGenre.get(item.genre) || 0) + 1);
    winners.push(item);
    winnerIds.add(item.row.id);
  }

  // Paso 4: Sacar `indice:diamante` de cualquier tema musical anterior que NO haya pasado verificación de artista reconocido
  const toDemote = curDiamante.filter((r) => {
    const t = Array.isArray(r.tags) ? r.tags : [];
    if (t.includes('documental') || t.includes('cine-oro')) return false;
    return !winnerIds.has(r.id);
  });

  let demoted = 0;
  for (let i = 0; i < toDemote.length; i += 20) {
    await Promise.all(
      toDemote.slice(i, i + 20).map(async (r) => {
        const nextTags = (Array.isArray(r.tags) ? r.tags : []).filter((t) => t !== 'indice:diamante');
        const pr = await fetch(`${URL}/rest/v1/youapp_index?id=eq.${r.id}`, {
          method: 'PATCH',
          headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ tags: nextTags })
        });
        if (pr.ok) demoted++;
      })
    );
  }

  let promoted = 0;
  for (let i = 0; i < winners.length; i += 20) {
    await Promise.all(
      winners.slice(i, i + 20).map(async (w) => {
        const nextTags = Array.from(
          new Set([
            ...(Array.isArray(w.row.tags) ? w.row.tags : []).filter((t) => !t.startsWith('indice:')),
            'indice:diamante',
            'artista-verificado',
            'audio-audiophile'
          ])
        );
        const pr = await fetch(`${URL}/rest/v1/youapp_index?id=eq.${w.row.id}`, {
          method: 'PATCH',
          headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ tags: nextTags, views: w.views, likes: w.likes, metadata_readiness: Math.max(80, w.score) })
        });
        if (pr.ok) promoted++;
      })
    );
  }

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\n═══════════════════════════════════════════════════════════`);
  console.log(`💎 DIAMANTE 100% ARTISTAS RECONOCIDOS COMPLETADO EN ${elapsed}s`);
  console.log(`  ✅ Total joyas Diamante:   ${promoted} (${perArtist.size} artistas reconocidos distintos)`);
  console.log(`  🧹 Retirados sin verificar: ${demoted}`);
  console.log(`  ⚡ Cuota YT usada:          ${ytUnits} unidades (US$ 0)`);
  console.log(`\n📊 DISTRIBUCIÓN EQUILIBRADA POR GÉNERO:`);
  for (const [g, c] of Array.from(perGenre.entries()).sort((a, b) => b[1] - a[1])) {
    console.log(`  - ${g}: ${c} (${((c / winners.length) * 100).toFixed(1)}%)`);
  }
  console.log(`═══════════════════════════════════════════════════════════`);
}

main().catch((err) => {
  console.error('❌ Error fatal:', err);
  process.exit(1);
});
