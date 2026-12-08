#!/usr/bin/env node
/**
 * ATLAS 1.5M Diamante Miner V1 — Canales "- Topic" de Maestros + Blues + Japón + Brasil (US$ 0)
 *
 * Recorre el 1,5M de videos de `public.youapp_index` (sin tocar `joya-oculta` solamente)
 * buscando:
 *  1) Maestros de Blues (audio oficial / - Topic / remaster)
 *  2) Maestros de Japón (City Pop, Jazz Japonés, Ambient)
 *  3) Maestros de Brasil (Bossa Nova, MPB, Samba-Jazz)
 *  4) Canales `- Topic` oficiales de maestros de Jazz, Soul, Piano y Argentina
 *
 * Aplica el FILTRO FUERTE de Diamante:
 *  - HD obligatorio (`definition === 'hd'`)
 *  - `categoryId === '10'` + `embeddable === true` + `100s..900s`
 *  - Ratio de Amor real >= 1.4%
 *  - 0 charlas / 0 intros habladas / 0 mainstream comercial de estadios
 *  - 100% artista reconocido (Panteón o Wikipedia EN+ES 4–75 idiomas)
 *  - Sin duplicados por obra + máx. 6 temas por artista en Diamante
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

const MAX_PER_ARTIST = 6;

const SPOKEN_RE =
  /\b(fancam|fan cam|shot on phone|iphone|from the crowd|camrip|bad audio|bootleg|karaoke|lyric video|slowed|nightcore|sped up|cover by|review|reviewed|vinyl haul|pickups|vinyl finds|vinyl spins|what's in my bag|interview|entrevista|podcast|gear talk|tutorial|lesson|how to play|reacts|reacci[oó]n|unboxing|behind the|untold story|secret behind|backstage|soundcheck|remembering|tiny desk concert|tiny desk \(home\)|full performance|full session|encuentro en el estudio|live lounge|like a version|documental|documentary|historia de|an[aá]lisis|explicado|charla|tribute to|homage|trailer|teaser|promo|recap|backing track|guitar lesson|piano tutorial)\b/i;

const MAINSTREAM_RE =
  /\b(rolling stones|metallica|ac\/dc|acdc|guns n'? roses|bon jovi|aerosmith|iron maiden|maroon 5|coldplay|imagine dragons|ed sheeran|taylor swift|justin bieber|katy perry|bad bunny|maluma|daddy yankee|ozuna|linkin park|nickelback|foo fighters|shakira|karol g|bts|blackpink|ariana grande|bruno mars|dj khaled|harry styles|david bisbal)\b/i;

const MUSIC_DESC_RE =
  /\b(musician|singer|songwriter|band|composer|pianist|guitarist|saxophonist|trumpeter|drummer|bassist|vocalist|producer|dj|jazz|blues|soul|funk|rock|folk|tango|bossa|reggae|orchestra|quartet|quintet|trio|cantante|m[uú]sico|compositor|banda|pianista|guitarrista|grupo musical|cantautor|m[uú]sica)\b/i;

const TARGET_GROUPS = [
  {
    name: 'Blues',
    extraTag: 'blues-archivo',
    artists: [
      'B.B. King', 'Muddy Waters', "Howlin' Wolf", 'Albert King', 'Freddie King', 'Buddy Guy',
      'John Lee Hooker', 'Stevie Ray Vaughan', 'Etta James', 'Albert Collins', 'Otis Rush',
      'Magic Sam', 'T-Bone Walker', 'Robert Johnson', 'Son House', 'Skip James',
      "Lightnin' Hopkins", 'Junior Wells', 'Koko Taylor', 'Big Mama Thornton', 'Taj Mahal',
      'Derek Trucks', 'Susan Tedeschi', 'Gary Clark Jr.', 'Beth Hart', 'Mississippi John Hurt'
    ]
  },
  {
    name: 'Japón (City Pop / Jazz / Ambient)',
    extraTag: 'city-pop',
    artists: [
      'Tatsuro Yamashita', 'Mariya Takeuchi', 'Taeko Onuki', 'Anri', 'Miki Matsubara',
      'Junko Ohashi', 'Casiopea', 'T-Square', 'Masayoshi Takanaka', 'Ryo Fukui',
      'Hiroshi Suzuki', 'Ryuichi Sakamoto', 'Haruomi Hosono', 'Hiroshi Yoshimura',
      'Midori Takada', 'Joe Hisaishi', 'Nujabes', 'Fishmans', 'Ichiko Aoba', 'Hiromi',
      'Toshiki Kadomatsu', 'Meiko Nakahara', 'Takako Mamiya', 'Lamp'
    ]
  },
  {
    name: 'Brasil (Bossa / MPB / Samba-Jazz)',
    extraTag: 'brasil-culto',
    artists: [
      'Elis Regina', 'Tom Jobim', 'Antônio Carlos Jobim', 'João Gilberto', 'Milton Nascimento',
      'Chico Buarque', 'Caetano Veloso', 'Gilberto Gil', 'Gal Costa', 'Maria Bethânia',
      'Tim Maia', 'Jorge Ben', 'Arthur Verocai', 'Marcos Valle', 'Azymuth', 'Baden Powell',
      'Hermeto Pascoal', 'Lô Borges', 'Novos Baianos', 'Djavan', 'Marisa Monte', 'Cartola',
      'Paulinho da Viola', 'Toquinho', 'Vinicius de Moraes', 'Astrud Gilberto', 'Banda Black Rio',
      'Yamandu Costa', 'Seu Jorge', 'Lenine'
    ]
  },
  {
    name: 'Maestros Topic (Jazz / Piano / Soul / Arg)',
    extraTag: 'oro-maestros',
    artists: [
      'Miles Davis', 'John Coltrane', 'Bill Evans', 'Chet Baker', 'Thelonious Monk',
      'Ahmad Jamal', 'Oscar Peterson', 'Keith Jarrett', 'Wayne Shorter', 'Herbie Hancock',
      'Grant Green', 'Kenny Burrell', 'Wes Montgomery', 'Stan Getz', 'Nina Simone',
      'Billie Holiday', 'Ella Fitzgerald', 'Sarah Vaughan', 'Aretha Franklin', 'Otis Redding',
      'Marvin Gaye', 'Curtis Mayfield', 'Donny Hathaway', 'Al Green', 'Sam Cooke',
      'Erik Satie', 'Claude Debussy', 'Nils Frahm', 'Luis Alberto Spinetta', 'Charly García',
      'Astor Piazzolla', 'Mercedes Sosa', 'Atahualpa Yupanqui', 'Aníbal Troilo', 'Osvaldo Pugliese'
    ]
  }
];

function parseIso(iso) {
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
    .replace(/\b(official|video|audio|hd|4k|remastered|full|live|en vivo)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 56);
}

function normArtistKey(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function queryMasterIn1500k(artistName) {
  const clean = artistName.replace(/[%*(),]/g, ' ').trim();
  // Prioridad 1: canal "- Topic" exacto del artista (audio master 0:00)
  const topicUrl =
    `${URL}/rest/v1/youapp_index?select=id,video_id,title,creator_name,duration_seconds,tags,views,likes` +
    `&provider=eq.youtube&embeddable=eq.true` +
    `&creator_name=ilike.*${encodeURIComponent(clean)}*Topic*` +
    `&order=views.desc.nullslast&limit=12`;
  // Prioridad 2: match por título/canal en el 1,5M completo
  const broadUrl =
    `${URL}/rest/v1/youapp_index?select=id,video_id,title,creator_name,duration_seconds,tags,views,likes` +
    `&provider=eq.youtube&embeddable=eq.true` +
    `&or=(title.ilike.*${encodeURIComponent(clean)}*,creator_name.ilike.*${encodeURIComponent(clean)}*)` +
    `&order=views.desc.nullslast&limit=15`;

  const [r1, r2] = await Promise.all([
    fetch(topicUrl, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(15000) }).catch(() => null),
    fetch(broadUrl, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(15000) }).catch(() => null)
  ]);

  const rows = [];
  if (r1?.ok) {
    const d1 = await r1.json().catch(() => []);
    if (Array.isArray(d1)) rows.push(...d1.map((x) => ({ ...x, _isTopic: true })));
  }
  if (r2?.ok) {
    const d2 = await r2.json().catch(() => []);
    if (Array.isArray(d2)) rows.push(...d2.map((x) => ({ ...x, _isTopic: /\s*-\s*topic$/i.test(String(x.creator_name || '')) })));
  }
  return rows;
}

async function main() {
  const start = Date.now();
  console.log('\n⛏️  ATLAS 1.5M DIAMANTE MINER V1 — TOPIC DE MAESTROS + BLUES + JAPÓN + BRASIL (FILTRO FUERTE HD · US$ 0)');

  // Cargar conteo actual de Diamante por artista y obra para respetar máx 6/artista y 0 duplicados
  const curRes = await fetch(
    `${URL}/rest/v1/youapp_index?select=id,video_id,title,creator_name,tags&provider=eq.youtube&tags=cs.%7Bindice:diamante%7D&limit=2000`,
    { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } }
  );
  const curDiamante = (await curRes.json()).filter((r) => {
    const t = Array.isArray(r.tags) ? r.tags : [];
    return !t.includes('documental') && !t.includes('cine-oro') && !t.includes('charla-musica');
  });
  const seenDiamanteVids = new Set(curDiamante.map((r) => r.video_id));
  const seenWork = new Set(curDiamante.map((r) => normWorkKey(r.title)).filter((k) => k.length >= 10));
  const countByArtist = new Map();
  for (const r of curDiamante) {
    const c = String(r.creator_name || '').replace(/\s*-\s*topic$/i, '').trim();
    const ak = normArtistKey(c);
    if (ak) countByArtist.set(ak, (countByArtist.get(ak) || 0) + 1);
  }
  console.log(`💎 Diamante actual antes de minar: ${curDiamante.length} joyas`);

  let totalAdded = 0;
  let ytUnits = 0;

  for (const group of TARGET_GROUPS) {
    const candByVid = new Map();
    for (let i = 0; i < group.artists.length; i += 6) {
      const slice = group.artists.slice(i, i + 6);
      await Promise.all(
        slice.map(async (artist) => {
          const hits = await queryMasterIn1500k(artist);
          for (const row of hits) {
            if (!row?.video_id || seenDiamanteVids.has(row.video_id)) continue;
            const tags = Array.isArray(row.tags) ? row.tags : [];
            if (tags.includes('indice:diamante') || tags.includes('charla-musica') || tags.includes('documental') || tags.includes('cine-oro')) continue;
            const hay = `${row.title || ''} ${row.creator_name || ''}`;
            if (SPOKEN_RE.test(hay) || MAINSTREAM_RE.test(hay)) continue;
            if (!candByVid.has(row.video_id)) {
              candByVid.set(row.video_id, { row, artist, isTopic: row._isTopic });
            }
          }
        })
      );
    }

    const candidates = Array.from(candByVid.values());
    const validated = [];

    // Validar en YouTube API con FILTRO FUERTE (HD obligatorio + categoryId=10 + embeddable=true + 100..900s + loveRatio>=1.4%)
    for (let i = 0; i < candidates.length; i += 50) {
      const slice = candidates.slice(i, i + 50);
      ytUnits++;
      const res = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status,statistics&id=${slice.map((x) => x.row.video_id).join(',')}&key=${encodeURIComponent(YT)}`,
        { signal: AbortSignal.timeout(15000) }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const map = new Map((data.items || []).map((v) => [v.id, v]));

      for (const c of slice) {
        const v = map.get(c.row.video_id);
        if (!v || v.status?.embeddable !== true) continue;
        if (String(v.snippet?.categoryId || '') !== '10') continue;
        // FILTRO FUERTE: HD obligatorio
        if (String(v.contentDetails?.definition || '').toLowerCase() !== 'hd') continue;
        const dur = parseIso(v.contentDetails?.duration);
        if (dur < 100 || dur > 900) continue;
        const title = String(v.snippet?.title || c.row.title || '');
        const ch = String(v.snippet?.channelTitle || c.row.creator_name || '');
        const hay = `${title} ${ch}`;
        if (SPOKEN_RE.test(hay) || MAINSTREAM_RE.test(hay)) continue;
        const views = Number(v.statistics?.viewCount || 0);
        const likes = Number(v.statistics?.likeCount || 0);
        const loveRatio = views >= 300 ? likes / views : 0;
        if (loveRatio < 0.014) continue;
        const isTopic = /\s*-\s*topic$/i.test(ch) || c.isTopic;
        const score = Math.min(99, Math.round(78 + (isTopic ? 10 : 4) + Math.min(11, loveRatio * 200)));
        validated.push({ ...c, title, ch, views, likes, loveRatio, isTopic, score, workKey: normWorkKey(title) });
      }
    }

    validated.sort((a, b) => (b.isTopic ? 1 : 0) - (a.isTopic ? 1 : 0) || b.score - a.score || b.loveRatio - a.loveRatio);

    const winners = [];
    for (const item of validated) {
      if (item.workKey.length >= 10 && seenWork.has(item.workKey)) continue;
      const ak = normArtistKey(item.artist);
      if ((countByArtist.get(ak) || 0) >= MAX_PER_ARTIST) continue;
      if (item.workKey.length >= 10) seenWork.add(item.workKey);
      seenDiamanteVids.add(item.row.video_id);
      countByArtist.set(ak, (countByArtist.get(ak) || 0) + 1);
      winners.push(item);
    }

    let patched = 0;
    for (let i = 0; i < winners.length; i += 20) {
      await Promise.all(
        winners.slice(i, i + 20).map(async (w) => {
          const nextTags = Array.from(
            new Set([
              ...(Array.isArray(w.row.tags) ? w.row.tags : []).filter((t) => !t.startsWith('indice:')),
              'indice:diamante',
              'artista-verificado',
              'audio-audiophile',
              group.extraTag
            ])
          );
          const pr = await fetch(`${URL}/rest/v1/youapp_index?id=eq.${w.row.id}`, {
            method: 'PATCH',
            headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
            body: JSON.stringify({ tags: nextTags, views: w.views, likes: w.likes, metadata_readiness: w.score })
          });
          if (pr.ok) patched++;
        })
      );
    }

    const topicCount = winners.filter((w) => w.isTopic).length;
    totalAdded += patched;
    console.log(`✅ ${group.name}: +${patched} joyas HD verificadas (${topicCount} canales "- Topic" puros)`);
  }

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\n═══════════════════════════════════════════════════════════`);
  console.log(`💎 MINADO 1.5M COMPLETADO EN ${elapsed}s`);
  console.log(`  ➕ Nuevas joyas HD sumadas a Diamante: +${totalAdded}`);
  console.log(`  💎 Total Diamante ahora:               ${curDiamante.length + totalAdded} joyas puras`);
  console.log(`  ⚡ Cuota YT usada:                     ${ytUnits} unidades (US$ 0)`);
  console.log(`═══════════════════════════════════════════════════════════`);
}

main().catch((err) => {
  console.error('❌ Error fatal:', err);
  process.exit(1);
});
