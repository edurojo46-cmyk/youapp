#!/usr/bin/env node
/**
 * YOUAPP TV — 🎙️ CURADOR MASIVO DE EXPERTOS MUSICALES (3 OLEADAS · META ~3.000 · US$ 0)
 * Oleada 1 (`expertos-2`): Sesiones Latinas (Encuentro en el Estudio, ¡FA!, Radio 3) + Sellos de Culto
 *                          (Blue Note, Daptone, Analog Africa, Soundway, Mr Bongo, Numero Group, Ninja Tune, Warp, ECM).
 * Oleada 2 (`sesiones-expertos` profundo): Archivo histórico ampliado de los 11 curadores de Expertos 1.
 * Oleada 3 (`expertos-3`): BBC Radio 6 Music / Live Lounge, Triple J Like a Version, ARTE Concert,
 *                          Mahogany Sessions, Dekmantel, Jazz Night in America, Paste Studio, World Cafe.
 */
import fs from 'node:fs';
import path from 'node:path';

const BAD_RE =
  /\b(#shorts?|trailer|teaser|reaction|reacci[oó]n|tutorial|lesson|review|rese[nñ]a|podcast|merch|giveaway|subscribe|how to|unboxing|interview only)\b/i;

const WAVE_1_EXPERTOS_2 = [
  ['exp2-encuentro', 'oro-argentina', [
    'Encuentro en el Estudio Charly Garcia',
    'Encuentro en el Estudio Luis Alberto Spinetta',
    'Encuentro en el Estudio Fito Paez',
    'Encuentro en el Estudio Divididos',
    'Encuentro en el Estudio Pedro Aznar',
    'Encuentro en el Estudio Gustavo Santaolalla',
    'Encuentro en el Estudio Babasonicos',
    'Encuentro en el Estudio Los Auténticos Decadentes',
    'Encuentro en el Estudio Leon Gieco',
    'Encuentro en el Estudio Liliana Herrero',
    'Encuentro en el Estudio Ruben Rada',
    'Encuentro en el Estudio Lisandro Aristimuno',
    'Encuentro en el Estudio Adriana Varela',
    'Encuentro en el Estudio Juana Molina',
    'Encuentro en el Estudio Las Pelotas'
  ]],
  ['exp2-fa', 'oro-argentina', [
    'Esto es FA Mex Urtizberea musica en vivo',
    'FA Mex Urtizberea rock nacional',
    'FA Mex Urtizberea cumbia tango folklore',
    'FA Mex Urtizberea Ciro Lali Trueno Dillom',
    'FA Mex Urtizberea Hilda Lizarazu Fabiana Cantilo',
    'FA Mex Urtizberea Santiago Motorizado Conociendo Rusia',
    'FA Mex Urtizberea Milo J Nahuel Pennisi'
  ]],
  ['exp2-radio3', 'oro-clasicos', [
    'Los Conciertos de Radio 3 RTVE',
    'Radio 3 RTVE directo acustico',
    'Radio 3 RTVE flamenco jazz indie',
    'Radio 3 RTVE rock espanol sesion'
  ]],
  ['exp2-bluenote', 'oro-maestros', [
    'Blue Note Records Miles Davis John Coltrane',
    'Blue Note Records Art Blakey Horace Silver',
    'Blue Note Records Lee Morgan Hank Mobley',
    'Blue Note Records Wayne Shorter Herbie Hancock',
    'Blue Note Records Grant Green Kenny Burrell',
    'Blue Note Records Donald Byrd Joe Henderson',
    'Blue Note Records Dexter Gordon Freddie Hubbard',
    'Blue Note Records Robert Glasper Julian Lage',
    'Blue Note Records Gregory Porter Norah Jones',
    'Blue Note Records McCoy Tyner Jimmy Smith'
  ]],
  ['exp2-daptone', 'oro-soul', [
    'Daptone Records Sharon Jones Dap-Kings',
    'Daptone Records Charles Bradley',
    'Daptone Records Budos Band Antibalas',
    'Daptone Records Naomi Shelton Lee Fields',
    'Daptone Records Menahan Street Band',
    'Daptone Records Thee Sacred Souls',
    'Daptone Records Durand Jones Indications',
    'Daptone Records Penrose Records soul'
  ]],
  ['exp2-analogafrica', 'oro-mundo', [
    'Analog Africa Benin Ghana Togo funk',
    'Analog Africa Colombia cumbia palenque',
    'Analog Africa Senegal Mali Somalia',
    'Analog Africa Cabo Verde Angola Cameroon',
    'Soundway Records Colombia Panama Ghana Nigeria',
    'Soundway Records Thailand Peru Trinidad',
    'Soundway Records afro disco highlife'
  ]],
  ['exp2-mrbongo', 'oro-mundo', [
    'Mr Bongo Brazil samba soul bossa',
    'Mr Bongo Arthur Verocai Joyce Marcos Valle',
    'Mr Bongo Latin jazz funk boogaloo',
    'Mr Bongo Africa psych groove'
  ]],
  ['exp2-numero', 'oro-soul', [
    'Numero Group Eccentric Soul',
    'Numero Group Syl Johnson Pastor TL Barrett',
    'Numero Group cosmic folk private press',
    'Numero Group Duster Unwound indie'
  ]],
  ['exp2-ninjatune', 'oro-mundo', [
    'Ninja Tune Bonobo Cinematic Orchestra',
    'Ninja Tune Amon Tobin Kid Koala',
    'Ninja Tune Floating Points Bicep',
    'Ninja Tune Thundercat Kamasi Washington',
    'Warp Records Boards of Canada Aphex Twin',
    'Warp Records Flying Lotus Squarepusher',
    'Warp Records Broadcast Stereolab'
  ]],
  ['exp2-ecm', 'oro-maestros', [
    'ECM Records Keith Jarrett Jan Garbarek',
    'ECM Records Pat Metheny Chick Corea',
    'ECM Records Eberhard Weber Terje Rypdal',
    'ECM Records Anouar Brahem Dino Saluzzi',
    'ECM Records Tord Gustavsen Tomasz Stanko'
  ]]
];

const WAVE_2_EXPERTOS_1_DEEP = [
  ['exp-kexp', 'oro-clasicos', [
    'Live on KEXP 2015 full performance',
    'Live on KEXP 2016 full performance',
    'Live on KEXP 2017 full performance',
    'Live on KEXP 2018 full performance',
    'Live on KEXP 2019 full performance',
    'Live on KEXP 2020 at home',
    'Live on KEXP 2021 full performance',
    'Live on KEXP 2022 full performance',
    'Live on KEXP 2023 full performance',
    'Live on KEXP 2024 full performance',
    'Live on KEXP Argentina Buenos Aires',
    'Live on KEXP Mexico Colombia Brasil',
    'Live on KEXP Africa Tuareg Afrobeat',
    'Live on KEXP Jazz Electronic Ambient',
    'Live on KEXP Post Punk Shoegaze'
  ]],
  ['exp-tiny-desk', 'oro-soul', [
    'NPR Music Tiny Desk Concert 2015 2016',
    'NPR Music Tiny Desk Concert 2017 2018',
    'NPR Music Tiny Desk Concert 2019 2020',
    'NPR Music Tiny Desk Concert 2021 2022',
    'NPR Music Tiny Desk Concert 2023 2024',
    'NPR Music Tiny Desk Concert Jazz Piano',
    'NPR Music Tiny Desk Concert Hip Hop Soul',
    'NPR Music Tiny Desk Concert Brasil Colombia Mexico',
    'NPR Music Tiny Desk Concert Rock Folk Indie',
    'NPR Music Tiny Desk Concert Reggae Afrobeats'
  ]],
  ['exp-colors', 'oro-soul', [
    'A COLORS SHOW 2018 2019',
    'A COLORS SHOW 2020 2021',
    'A COLORS SHOW 2022 2023',
    'A COLORS SHOW 2024 2025',
    'A COLORS SHOW French German UK',
    'A COLORS SHOW Neo Soul Jazz',
    'A COLORS SHOW Latin Argentina Brazil'
  ]],
  ['exp-audiotree', 'oro-clasicos', [
    'Audiotree Live full session 2016 2017',
    'Audiotree Live full session 2018 2019',
    'Audiotree Live full session 2021 2022',
    'Audiotree Live full session 2023 2024',
    'Audiotree Far Out session'
  ]],
  ['exp-blogotheque', 'oro-mundo', [
    'La Blogotheque Take Away Show 2012 2015',
    'La Blogotheque Take Away Show 2016 2019',
    'La Blogotheque Take Away Show 2020 2024',
    'La Blogotheque Soiree de Poche'
  ]],
  ['exp-sofar', 'oro-mundo', [
    'Sofar Sounds London Paris Berlin',
    'Sofar Sounds New York Los Angeles',
    'Sofar Sounds Latin America Mexico Sao Paulo',
    'Sofar Sounds jazz soul r&b'
  ]],
  ['exp-habibi-funk', 'oro-mundo', [
    'Habibi Funk Records full track',
    'Habibi Funk Kamal Keila Dalton',
    'Habibi Funk Issam Hajali Sharhabil Ahmed',
    'Habibi Funk Munir Bashir Mallek'
  ]],
  ['exp-fania', 'oro-mundo', [
    'Fania Records Johnny Pacheco Larry Harlow',
    'Fania Records Bobby Valentin Ricardo Ray',
    'Fania Records Roberto Roena Cheo Feliciano',
    'Fania Records Pete El Conde Rodriguez'
  ]],
  ['exp-stones-throw', 'oro-soul', [
    'Stones Throw Records Knxwledge Anderson Paak',
    'Stones Throw Records Mild High Club Homeshake',
    'Stones Throw Records Aloe Blacc Karriem Riggins',
    'Stones Throw Records Quasimoto Lootpack'
  ]],
  ['exp-boiler-room', 'oro-mundo', [
    'Boiler Room London Berlin Amsterdam',
    'Boiler Room Tokyo Seoul Sao Paulo',
    'Boiler Room House Techno Funk Disco'
  ]]
];

const WAVE_3_EXPERTOS_3 = [
  ['exp3-bbc6', 'oro-clasicos', [
    'BBC Radio 6 Music live session',
    'BBC Radio 6 Music Festival live',
    'BBC Radio 1 Live Lounge classic',
    'BBC Radio 1 Live Lounge acoustic',
    'BBC Radio 1 Live Lounge soul rock',
    'BBC Radio 2 Piano Room live',
    'Jools Holland Later live performance',
    'Later with Jools Holland soul jazz rock'
  ]],
  ['exp3-triplej', 'oro-clasicos', [
    'triple j Like A Version classic',
    'triple j Like A Version 2018 2019',
    'triple j Like A Version 2020 2022',
    'triple j Like A Version 2023 2024',
    'triple j Like A Version Tame Impala Denzel Curry'
  ]],
  ['exp3-arte', 'oro-maestros', [
    'ARTE Concert live jazz soul',
    'ARTE Concert rock indie Paris',
    'ARTE Concert electronic classical live',
    'ARTE Concert Passengers live session',
    'ARTE Concert Montreux Jazz Festival'
  ]],
  ['exp3-mahogany', 'oro-soul', [
    'Mahogany Session acoustic live',
    'Mahogany Session soul folk indie',
    'Mahogany Session London live',
    'Mahogany Session Billie Eilish Hozier Leon Bridges'
  ]],
  ['exp3-dekmantel', 'oro-mundo', [
    'Dekmantel Festival Boiler Room live set',
    'Dekmantel Selectors live set',
    'Worldwide FM Gilles Peterson live session',
    'NTS Radio live session jazz soul'
  ]],
  ['exp3-jazznight', 'oro-maestros', [
    'Jazz Night in America live concert',
    'Jazz at Lincoln Center live performance',
    'North Sea Jazz Festival live',
    'Montreux Jazz Festival classic live',
    'Tiny Desk Jazz Night in America'
  ]],
  ['exp3-paste', 'oro-clasicos', [
    'Paste Studio NYC live session',
    'Paste Studio Atlanta folk indie rock',
    'World Cafe Live WXPN session',
    'KCRW Morning Becomes Eclectic live',
    'KCRW Live From HQ session',
    'The Current MPR live studio session'
  ]]
];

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

function parseDur(txt) {
  if (!txt) return 0;
  const p = String(txt).trim().split(':').map(Number);
  if (p.some(Number.isNaN)) return 0;
  return p.length === 2 ? p[0] * 60 + p[1] : p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : 0;
}

async function searchQuery(subTag, pillar, waveTag, q) {
  try {
    const r = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(9000),
      body: JSON.stringify({
        context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'es', gl: 'AR' } },
        query: q,
        params: 'EgIQAQ%3D%3D'
      })
    });
    if (!r.ok) return [];
    const j = await r.json();
    const out = [];
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      if (n.videoRenderer?.videoId) {
        const vr = n.videoRenderer;
        const vid = String(vr.videoId || '');
        const title = vr.title?.runs?.map((x) => x.text).join('') || '';
        const ch = vr.ownerText?.runs?.map((x) => x.text).join('') || '';
        const dur = parseDur(vr.lengthText?.simpleText || '');
        if (/^[A-Za-z0-9_-]{11}$/.test(vid) && title && !BAD_RE.test(`${title} ${ch}`) && dur >= 100 && dur <= 4200) {
          out.push({
            video_id: vid,
            title,
            creator_name: ch || 'ATLAS',
            duration_text: vr.lengthText?.simpleText || '',
            duration_seconds: dur,
            subTag,
            pillar,
            waveTag
          });
        }
      }
      if (Array.isArray(n)) n.forEach(walk);
      else Object.values(n).forEach(walk);
    };
    walk(j);
    return out.slice(0, 16);
  } catch {
    return [];
  }
}

async function verifyOembed(c) {
  try {
    const r = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${c.video_id}`)}&format=json`,
      { signal: AbortSignal.timeout(5500) }
    );
    if (!r.ok) return null;
    const d = await r.json();
    if (d.height && d.width && Number(d.height) > Number(d.width)) return null;
    return {
      ...c,
      title: (typeof d.title === 'string' && d.title.trim()) || c.title,
      creator_name: (typeof d.author_name === 'string' && d.author_name.trim()) || c.creator_name
    };
  } catch {
    return null;
  }
}

async function runWave(sbUrl, sbKey, waveName, waveTag, sourceName, groups) {
  const tasks = groups.flatMap(([subTag, pillar, queries]) =>
    queries.map((q) => ({ subTag, pillar, q }))
  );
  console.log(`\n🚀 [${waveName}] Buscando en ${tasks.length} consultas curadas...`);

  const rawMap = new Map();
  for (let i = 0; i < tasks.length; i += 10) {
    const res = await Promise.all(
      tasks.slice(i, i + 10).map((t) => searchQuery(t.subTag, t.pillar, waveTag, t.q))
    );
    for (const list of res) {
      for (const item of list) {
        if (!rawMap.has(item.video_id)) rawMap.set(item.video_id, item);
      }
    }
  }

  const candidates = Array.from(rawMap.values());
  console.log(`   🔎 [${waveName}] Candidatos únicos: ${candidates.length}. Verificando oEmbed...`);

  const verified = [];
  for (let i = 0; i < candidates.length; i += 20) {
    const res = await Promise.all(candidates.slice(i, i + 20).map(verifyOembed));
    for (const v of res) if (v) verified.push(v);
  }
  console.log(`   ✅ [${waveName}] Verificadas embebibles (horizontal): ${verified.length} / ${candidates.length}`);

  const exMap = new Map();
  const ids = verified.map((v) => v.video_id);
  for (let i = 0; i < ids.length; i += 50) {
    const rEx = await fetch(
      `${sbUrl}/rest/v1/youapp_index?select=id,provider_content_id,tags,embeddable&provider=eq.youtube&provider_content_id=in.(${ids.slice(i, i + 50).join(',')})`,
      { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` } }
    );
    for (const row of rEx.ok ? await rEx.json() : []) {
      exMap.set(String(row.provider_content_id), row);
    }
  }

  let promoted = 0;
  let inserted = 0;

  // PATCH existentes en lotes concurrentes de 20
  const toPromote = verified.filter((v) => {
    const ex = exMap.get(v.video_id);
    return ex && ex.embeddable !== false;
  });
  for (let i = 0; i < toPromote.length; i += 20) {
    const res = await Promise.all(
      toPromote.slice(i, i + 20).map(async (v) => {
        const ex = exMap.get(v.video_id);
        const nextTags = Array.from(
          new Set([...(ex.tags || []), 'musica', 'musica-curada', 'joya-oculta', 'expertos-musica', waveTag, v.subTag, v.pillar])
        );
        const p = await fetch(`${sbUrl}/rest/v1/youapp_index?id=eq.${ex.id}`, {
          method: 'PATCH',
          headers: {
            apikey: sbKey,
            Authorization: `Bearer ${sbKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal'
          },
          body: JSON.stringify({ tags: nextTags })
        });
        return p.ok;
      })
    );
    promoted += res.filter(Boolean).length;
  }

  // POST nuevos en lotes de 40
  const fresh = verified.filter((v) => !exMap.has(v.video_id));
  for (let i = 0; i < fresh.length; i += 40) {
    const chunk = fresh.slice(i, i + 40);
    const nowIso = new Date().toISOString();
    const payload = chunk.map((v) => ({
      video_id: v.video_id,
      url: `https://www.youtube.com/watch?v=${v.video_id}`,
      title: v.title,
      thumbnail: `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`,
      provider: 'youtube',
      duration_text: v.duration_text,
      tags: ['musica', 'musica-curada', 'joya-oculta', 'expertos-musica', waveTag, v.subTag, v.pillar],
      provider_content_id: v.video_id,
      creator_name: v.creator_name,
      canonical_url: `https://www.youtube.com/watch?v=${v.video_id}`,
      embed_url: `https://www.youtube.com/embed/${v.video_id}`,
      thumbnail_url: `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`,
      duration_seconds: v.duration_seconds,
      views: 250000,
      language: 'en',
      content_state: 'active',
      embeddable: true,
      source_verified: true,
      source: sourceName,
      content_format: 'midform',
      created_at: nowIso
    }));
    const ins = await fetch(`${sbUrl}/rest/v1/youapp_index`, {
      method: 'POST',
      headers: {
        apikey: sbKey,
        Authorization: `Bearer ${sbKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(payload)
    });
    if (ins.ok) inserted += payload.length;
  }

  console.log(`   ✨ [${waveName}] COMPLETADA: promovidas=${promoted}, nuevas=+${inserted}`);
  return { verified: verified.length, promoted, inserted };
}

async function countTag(sbUrl, sbKey, tag) {
  const r = await fetch(`${sbUrl}/rest/v1/youapp_index?select=id&embeddable=eq.true&tags=cs.{${tag}}`, {
    method: 'HEAD',
    headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, Prefer: 'count=exact' }
  });
  return Number((r.headers.get('content-range') || '').split('/')[1] || 0);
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

  const waveArg = process.argv.find((a) => a.startsWith('--wave='))?.split('=')[1] || 'all';
  let totalNew = 0;
  let totalPromoted = 0;

  if (waveArg === 'all' || waveArg === '1') {
    const r1 = await runWave(sbUrl, sbKey, 'OLEADA 1 · Expertos 2 (Latam + Sellos)', 'expertos-2', 'music_experts_wave2_labels_v1', WAVE_1_EXPERTOS_2);
    totalNew += r1.inserted;
    totalPromoted += r1.promoted;
  }
  if (waveArg === 'all' || waveArg === '2') {
    const r2 = await runWave(sbUrl, sbKey, 'OLEADA 2 · Expertos 1 Profundo', 'sesiones-expertos', 'music_experts_wave1_deep_v1', WAVE_2_EXPERTOS_1_DEEP);
    totalNew += r2.inserted;
    totalPromoted += r2.promoted;
  }
  if (waveArg === 'all' || waveArg === '3') {
    const r3 = await runWave(sbUrl, sbKey, 'OLEADA 3 · Expertos 3 (BBC/TripleJ/ARTE)', 'expertos-3', 'music_experts_wave3_global_v1', WAVE_3_EXPERTOS_3);
    totalNew += r3.inserted;
    totalPromoted += r3.promoted;
  }

  const [cExp1, cExp2, cExp3, cAllExp, cJoyas] = await Promise.all([
    countTag(sbUrl, sbKey, 'sesiones-expertos'),
    countTag(sbUrl, sbKey, 'expertos-2'),
    countTag(sbUrl, sbKey, 'expertos-3'),
    countTag(sbUrl, sbKey, 'expertos-musica'),
    countTag(sbUrl, sbKey, 'joya-oculta')
  ]);

  console.log('\n🏆 RESUMEN FINAL DE LAS 3 OLEADAS DE EXPERTOS:');
  console.log(`   • Nuevas insertadas en esta corrida: +${totalNew} (promovidas=${totalPromoted})`);
  console.log(`   • Expertos 1 (sesiones-expertos): ${cExp1}`);
  console.log(`   • Expertos 2 (expertos-2):        ${cExp2}`);
  console.log(`   • Expertos 3 (expertos-3):        ${cExp3}`);
  console.log(`   • Total unificado Expertos:       ${cAllExp}`);
  console.log(`   • Total bóveda Joyas Ocultas:     ${cJoyas}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
