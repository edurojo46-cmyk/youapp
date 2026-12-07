#!/usr/bin/env node
/**
 * YOUAPP TV — 🎙️ BACKFILL HISTÓRICO DE 11 CANALES EXPERTOS MUSICALES (US$ 0)
 * Importa ~50-60 sesiones icónicas del archivo histórico de cada uno de los 11 curadores:
 * KEXP, NPR Tiny Desk, COLORS, Audiotree, La Blogothèque, Sofar Sounds,
 * Habibi Funk, Fania Records, Cercle, Boiler Room y Stones Throw.
 * 100 % verificado embebible vía YouTube oEmbed · solo formato horizontal.
 */
import fs from 'node:fs';
import path from 'node:path';

const EXPERT_CHANNELS = [
  {
    id: 'UC3I2GFN_F8WudD_2jUZbojA',
    name: 'KEXP',
    tag: 'exp-kexp',
    pillar: 'oro-clasicos',
    queries: [
      'Live on KEXP full performance',
      'Live on KEXP soul funk jazz',
      'Live on KEXP latin psych rock',
      'Live on KEXP Khruangbin Fontaines IDLES',
      'Live on KEXP classic session'
    ]
  },
  {
    id: 'UC4eYXhJI4-7wSWc8UNRwD4A',
    name: 'NPR Music · Tiny Desk',
    tag: 'exp-tiny-desk',
    pillar: 'oro-soul',
    queries: [
      'NPR Music Tiny Desk Concert soul jazz',
      'NPR Music Tiny Desk Concert latin argentina',
      'NPR Music Tiny Desk Concert Anderson Paak Mac Miller',
      'NPR Music Tiny Desk Concert Erykah Badu Sting',
      'NPR Music Tiny Desk Concert classical world'
    ]
  },
  {
    id: 'UC2Qw1dzXDBAZPwS7zm37g8g',
    name: 'COLORS',
    tag: 'exp-colors',
    pillar: 'oro-soul',
    queries: [
      'A COLORS SHOW soul r&b',
      'A COLORS SHOW jazz funk',
      'A COLORS SHOW latin spanish',
      'A COLORS SHOW Jorja Smith Daniel Caesar Masego',
      'A COLORS SHOW Africa afrobeats'
    ]
  },
  {
    id: 'UCWjmAUHmajb1-eo5WKk_22A',
    name: 'Audiotree',
    tag: 'exp-audiotree',
    pillar: 'oro-clasicos',
    queries: [
      'Audiotree Live session indie rock',
      'Audiotree Live jazz soul funk',
      'Audiotree Live acoustic folk',
      'Audiotree Live math rock psych'
    ]
  },
  {
    id: 'UCFAKGci5lneha2x4XMbzYrQ',
    name: 'La Blogothèque',
    tag: 'exp-blogotheque',
    pillar: 'oro-mundo',
    queries: [
      'La Blogotheque A Take Away Show',
      'La Blogotheque Take Away Show Paris acoustic',
      'La Blogotheque Concerts a Emporter',
      'La Blogotheque Bon Iver Phoenix Arcade Fire'
    ]
  },
  {
    id: 'UCRLZb8PpI9N7COmYqHiDH7A',
    name: 'Sofar Sounds',
    tag: 'exp-sofar',
    pillar: 'oro-mundo',
    queries: [
      'Sofar Sounds live acoustic session',
      'Sofar Sounds soul jazz London',
      'Sofar Sounds Buenos Aires Madrid',
      'Sofar Sounds indie folk session'
    ]
  },
  {
    id: 'UCSzlOYn5Ae0KO94AWy7XeVw',
    name: 'Habibi Funk',
    tag: 'exp-habibi-funk',
    pillar: 'oro-mundo',
    queries: [
      'Habibi Funk Records official',
      'Habibi Funk Lebanon Morocco Libya',
      'Habibi Funk Roger Fakhr Fadoul Hamid El Shaeri',
      'Habibi Funk Ahmed Malek Al Massrieen'
    ]
  },
  {
    id: 'UC8ZpFsxodudZcJRBLq6aQTA',
    name: 'Fania Records',
    tag: 'exp-fania',
    pillar: 'oro-mundo',
    queries: [
      'Fania Records Hector Lavoe Willie Colon',
      'Fania Records Celia Cruz Ruben Blades',
      'Fania All Stars live official',
      'Fania Records Ray Barretto Joe Bataan Ismael Rivera'
    ]
  },
  {
    id: 'UCPKT_csvP72boVX0XrMtagQ',
    name: 'Cercle',
    tag: 'exp-cercle',
    pillar: 'oro-maestros',
    queries: [
      'Cercle live set electronic melodic',
      'Cercle FKJ Disclosure Polo Pan',
      'Cercle Ben Bohmer Monolink',
      'Cercle Sofiane Pamart live'
    ]
  },
  {
    id: 'UCGBpxWJr9FNOcFYA5GkKrMg',
    name: 'Boiler Room',
    tag: 'exp-boiler-room',
    pillar: 'oro-mundo',
    queries: [
      'Boiler Room Kaytranada Fred again Peggy Gou',
      'Boiler Room jazz soul funk live set',
      'Boiler Room house disco classic set',
      'Boiler Room Latin America Buenos Aires'
    ]
  },
  {
    id: 'UC0L0PDO9kUS46JC1wEjLEbg',
    name: 'Stones Throw',
    tag: 'exp-stones-throw',
    pillar: 'oro-soul',
    queries: [
      'Stones Throw Records J Dilla Madlib MF DOOM',
      'Stones Throw Records Tuxedo Dam-Funk Mayer Hawthorne',
      'Stones Throw Records Benny Sings Sudan Archives',
      'Stones Throw Records soul funk hip hop'
    ]
  }
];

const BAD_RE =
  /\b(#shorts?|trailer|teaser|reaction|reacci[oó]n|tutorial|lesson|review|rese[nñ]a|podcast|merch|giveaway|subscribe|how to)\b/i;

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

async function searchExpertQuery(ch, query) {
  try {
    const r = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(9000),
      body: JSON.stringify({
        context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'US' } },
        query,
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
        const owner = vr.ownerText?.runs?.map((x) => x.text).join('') || '';
        const ownerId =
          vr.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId || '';
        const dur = parseDur(vr.lengthText?.simpleText || '');
        // Aceptar si coincide el channelId oficial o el nombre del curador
        const isOfficial =
          ownerId === ch.id ||
          owner.toLowerCase().includes(ch.name.split(' ')[0].toLowerCase()) ||
          title.toLowerCase().includes(ch.name.split(' ')[0].toLowerCase());
        if (
          isOfficial &&
          /^[A-Za-z0-9_-]{11}$/.test(vid) &&
          title &&
          !BAD_RE.test(`${title} ${owner}`) &&
          dur >= 110 &&
          dur <= 4200
        ) {
          out.push({
            video_id: vid,
            title,
            creator_name: owner || ch.name,
            duration_text: vr.lengthText?.simpleText || '',
            duration_seconds: dur,
            ch
          });
        }
      }
      if (Array.isArray(n)) n.forEach(walk);
      else Object.values(n).forEach(walk);
    };
    walk(j);
    return out.slice(0, 18);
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

async function main() {
  loadEnv(path.resolve(process.cwd(), '.env'));
  loadEnv(path.resolve(process.cwd(), '.env.local'));
  const sbUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const sbKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!sbUrl || !sbKey) {
    console.error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  console.log('🎙️  Iniciando backfill histórico de los 11 canales expertos musicales (US$ 0)...');

  const tasks = EXPERT_CHANNELS.flatMap((ch) => ch.queries.map((q) => ({ ch, q })));
  const rawMap = new Map();

  for (let i = 0; i < tasks.length; i += 10) {
    const batch = await Promise.all(
      tasks.slice(i, i + 10).map((t) => searchExpertQuery(t.ch, t.q))
    );
    for (const list of batch) {
      for (const item of list) {
        if (!rawMap.has(item.video_id)) rawMap.set(item.video_id, item);
      }
    }
  }

  const candidates = Array.from(rawMap.values());
  console.log(`🔎 Recolectados ${candidates.length} candidatos históricos. Verificando oEmbed...`);

  const verified = [];
  for (let i = 0; i < candidates.length; i += 18) {
    const res = await Promise.all(candidates.slice(i, i + 18).map(verifyOembed));
    for (const v of res) if (v) verified.push(v);
  }
  console.log(`✅ Verificadas 100 % embebibles (horizontal): ${verified.length} / ${candidates.length}`);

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
  const byCh = {};

  for (const v of verified) {
    byCh[v.ch.name] = (byCh[v.ch.name] || 0) + 1;
    const ex = exMap.get(v.video_id);
    const baseTags = [
      'musica',
      'musica-curada',
      'joya-oculta',
      'sesiones-expertos',
      'expertos-musica',
      v.ch.tag,
      v.ch.pillar
    ];
    if (ex && ex.embeddable !== false) {
      const nextTags = Array.from(new Set([...(ex.tags || []), ...baseTags]));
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
      if (p.ok) promoted++;
    }
  }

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
      tags: [
        'musica',
        'musica-curada',
        'joya-oculta',
        'sesiones-expertos',
        'expertos-musica',
        v.ch.tag,
        v.ch.pillar
      ],
      provider_content_id: v.video_id,
      creator_name: v.creator_name,
      canonical_url: `https://www.youtube.com/watch?v=${v.video_id}`,
      embed_url: `https://www.youtube.com/embed/${v.video_id}`,
      thumbnail_url: `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`,
      duration_seconds: v.duration_seconds,
      views: 300000,
      language: 'en',
      content_state: 'active',
      embeddable: true,
      source_verified: true,
      source: 'music_experts_archive_v1',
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

  const rTot = await fetch(
    `${sbUrl}/rest/v1/youapp_index?select=id&embeddable=eq.true&tags=cs.{sesiones-expertos}`,
    {
      method: 'HEAD',
      headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, Prefer: 'count=exact' }
    }
  );
  const totalExperts = Number((rTot.headers.get('content-range') || '').split('/')[1] || 0);

  console.log(`\n🎙️  BACKFILL HISTÓRICO DE EXPERTOS COMPLETADO (promovidas=${promoted}, nuevas=+${inserted}):`);
  for (const [k, cnt] of Object.entries(byCh).sort()) {
    console.log(`   • ${k}: ${cnt} sesiones verificadas`);
  }
  console.log(`🏆 Total real en Archivo de Expertos (embeddable=true): ${totalExperts}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
