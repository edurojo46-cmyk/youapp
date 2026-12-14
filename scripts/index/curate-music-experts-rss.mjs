#!/usr/bin/env node
/**
 * YOUAPP TV — 🎙️ CURADOR DE CANALES EXPERTOS MUSICALES (RSS OFICIAL · US$ 0)
 * Ingesta sesiones en vivo, bandas nuevas y lanzamientos de 11 curadores humanos de
 * referencia mundial (KEXP, NPR Tiny Desk, COLORS, Audiotree, La Blogothèque,
 * Sofar Sounds, Habibi Funk, Fania Records, Cercle, Boiler Room, Stones Throw).
 * 100 % verificado embebible vía YouTube oEmbed · 0 cuota API.
 */
import fs from 'node:fs';
import path from 'node:path';

const EXPERT_CHANNELS = [
  { id: 'UC3I2GFN_F8WudD_2jUZbojA', name: 'KEXP', tag: 'exp-kexp', pillar: 'oro-clasicos' },
  { id: 'UC4eYXhJI4-7wSWc8UNRwD4A', name: 'NPR Music · Tiny Desk', tag: 'exp-tiny-desk', pillar: 'oro-soul' },
  { id: 'UC2Qw1dzXDBAZPwS7zm37g8g', name: 'COLORS', tag: 'exp-colors', pillar: 'oro-soul' },
  { id: 'UCWjmAUHmajb1-eo5WKk_22A', name: 'Audiotree', tag: 'exp-audiotree', pillar: 'oro-clasicos' },
  { id: 'UCFAKGci5lneha2x4XMbzYrQ', name: 'La Blogothèque', tag: 'exp-blogotheque', pillar: 'oro-mundo' },
  { id: 'UCRLZb8PpI9N7COmYqHiDH7A', name: 'Sofar Sounds', tag: 'exp-sofar', pillar: 'oro-mundo' },
  { id: 'UCSzlOYn5Ae0KO94AWy7XeVw', name: 'Habibi Funk', tag: 'exp-habibi-funk', pillar: 'oro-mundo' },
  { id: 'UC8ZpFsxodudZcJRBLq6aQTA', name: 'Fania Records', tag: 'exp-fania', pillar: 'oro-mundo' },
  { id: 'UCPKT_csvP72boVX0XrMtagQ', name: 'Cercle', tag: 'exp-cercle', pillar: 'oro-maestros' },
  { id: 'UCGBpxWJr9FNOcFYA5GkKrMg', name: 'Boiler Room', tag: 'exp-boiler-room', pillar: 'oro-mundo' },
  { id: 'UC0L0PDO9kUS46JC1wEjLEbg', name: 'Stones Throw', tag: 'exp-stones-throw', pillar: 'oro-soul' },
  // Hubs editoriales oficiales de Vevo (sesiones en vivo HD, estrenos y Vevo Ctrl · 0 cuota API)
  { id: 'UC2pmfLm7iq6Ov1UwYrWYkZA', name: 'Vevo', tag: 'exp-vevo', pillar: 'oro-mundo' },
  { id: 'UC-7BJPPk_oQGTED1XQA_DTw', name: 'Vevo DSCVR', tag: 'exp-vevo-dscvr', pillar: 'oro-mundo' },
  { id: 'UCmC_eIBo4e4KDGJzdi57r9g', name: 'Vevo Ctrl', tag: 'exp-vevo-ctrl', pillar: 'oro-mundo' },
  { id: 'UCY14-R0pMrQzLne7lbTqRvA', name: 'Vevo UK', tag: 'exp-vevo-uk', pillar: 'oro-mundo' }
];

const BAD_TITLE_RE =
  /\b(#shorts?|trailer|teaser|announcement|behind the scenes|merch|giveaway|podcast|q&a|interview only|subscribe)\b/i;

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

function decodeXml(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseRss(xml, ch) {
  const out = [];
  const entries = xml.split('<entry>').slice(1);
  for (const raw of entries) {
    const block = raw.split('</entry>')[0] || '';
    const videoId = block.match(/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/)?.[1];
    const title = decodeXml(block.match(/<title>([^<]+)<\/title>/)?.[1] || '').trim();
    const href = block.match(/<link[^>]+href="([^"]+)"/)?.[1] || '';
    const published = block.match(/<published>([^<]+)<\/published>/)?.[1] || new Date().toISOString();
    const views = Number(block.match(/<media:statistics[^>]+views="(\d+)"/)?.[1] || 0);
    if (!videoId || !title) continue;
    if (href.includes('/shorts/') || BAD_TITLE_RE.test(title)) continue;
    out.push({
      video_id: videoId,
      title,
      published,
      views: Number.isFinite(views) && views > 0 ? views : 150000,
      ch
    });
  }
  return out;
}

async function fetchChannelRss(ch) {
  try {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${ch.id}`, {
      signal: AbortSignal.timeout(7000)
    });
    if (!r.ok) return [];
    return parseRss(await r.text(), ch);
  } catch {
    return [];
  }
}

async function verifyOembed(entry) {
  try {
    const r = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${entry.video_id}`)}&format=json`,
      { signal: AbortSignal.timeout(5500) }
    );
    if (!r.ok) return null;
    const d = await r.json();
    // Excluir formato vertical (Shorts encubiertos)
    if (d.height && d.width && Number(d.height) > Number(d.width)) return null;
    return {
      ...entry,
      title: (typeof d.title === 'string' && d.title.trim()) || entry.title,
      creator_name: (typeof d.author_name === 'string' && d.author_name.trim()) || entry.ch.name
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

  console.log(`🎙️  Consultando RSS oficial de ${EXPERT_CHANNELS.length} canales expertos musicales (US$ 0)...`);
  const rssLists = await Promise.all(EXPERT_CHANNELS.map((ch) => fetchChannelRss(ch)));
  const rawEntries = rssLists.flat();
  const deduped = new Map();
  for (const e of rawEntries) {
    if (!deduped.has(e.video_id)) deduped.set(e.video_id, e);
  }
  const candidates = Array.from(deduped.values());
  console.log(`🔎 Encontrados ${candidates.length} candidatos de sesiones/bandas. Verificando oEmbed...`);

  const verified = [];
  for (let i = 0; i < candidates.length; i += 14) {
    const res = await Promise.all(candidates.slice(i, i + 14).map(verifyOembed));
    for (const v of res) if (v) verified.push(v);
  }
  console.log(`✅ Verificados 100 % embebibles (horizontal): ${verified.length} / ${candidates.length}`);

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
      v.ch.pillar,
      'decade-2020s'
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
    const payload = chunk.map((v) => ({
      video_id: v.video_id,
      url: `https://www.youtube.com/watch?v=${v.video_id}`,
      title: v.title,
      thumbnail: `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`,
      provider: 'youtube',
      duration_text: '',
      tags: [
        'musica',
        'musica-curada',
        'joya-oculta',
        'sesiones-expertos',
        'expertos-musica',
        v.ch.tag,
        v.ch.pillar,
        'decade-2020s'
      ],
      provider_content_id: v.video_id,
      creator_name: v.creator_name,
      canonical_url: `https://www.youtube.com/watch?v=${v.video_id}`,
      embed_url: `https://www.youtube.com/embed/${v.video_id}`,
      thumbnail_url: `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`,
      duration_seconds: 300,
      views: v.views,
      language: 'en',
      content_state: 'active',
      embeddable: true,
      source_verified: true,
      source: 'music_experts_rss_v1',
      content_format: 'midform',
      created_at: v.published || new Date().toISOString()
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

  console.log(`\n🎙️  CURADOR DE EXPERTOS MUSICALES COMPLETADO (promovidas=${promoted}, nuevas=+${inserted}):`);
  for (const [k, cnt] of Object.entries(byCh).sort()) {
    console.log(`   • ${k}: ${cnt} sesiones verificadas`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
