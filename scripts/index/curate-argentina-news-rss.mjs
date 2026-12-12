/**
 * ATLAS NEWS CURATOR RSS INGESTER V1 (0 cuota YouTube API · US$ 0)
 *
 * Lee feeds RSS oficiales de YouTube (`/feeds/videos.xml?channel_id=...`) de medios
 * argentinos e internacionales, aplica el filtro «Cero Relleno», clasifica en 5 secciones
 * de noticiero (Portada, Economía, Sociedad, Mundo, Deportes) y actualiza `youapp_index`.
 */
import fs from 'fs';

const envText = [
  fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '',
  fs.existsSync('.env.local') ? fs.readFileSync('.env.local', 'utf8') : ''
].join('\n');
const getEnv = (k) => {
  if (process.env[k]) return String(process.env[k]).trim();
  const m = envText.match(new RegExp(`^${k}=(.+)$`, 'm'));
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
};

const SUPABASE_URL = (getEnv('SUPABASE_URL') || getEnv('VITE_SUPABASE_URL')).replace(/\/+$/, '');
const SUPABASE_KEY = getEnv('SUPABASE_SERVICE_ROLE_KEY');

const NEWS_CHANNELS = [
  // Medios argentinos principales
  { id: 'UCj6PcyLvpnIRT_2W_mwa9Aw', name: 'Todo Noticias', region: 'news-ar' },
  { id: 'UCba3hpU7EFBSk817y9qZkiA', name: 'LA NACION', region: 'news-ar' },
  { id: 'UCFgk2Q2mVO1BklRQhSv6p0w', name: 'C5N', region: 'news-ar' },
  { id: 'UCR9120YBAqMfntqgRTKmkjQ', name: 'A24', region: 'news-ar' },
  { id: 'UCvsU0EGXN7SN7yqUXy6b1iQ', name: 'Infobae', region: 'news-ar' },
  { id: 'UCT7KFGv6s2a-rh2Jq8ZdM1g', name: 'Telefe Noticias', region: 'news-ar' },
  { id: 'UC-bcx7uQ8lE4n-bN7bL-T0w', name: 'Crónica TV', region: 'news-ar' },
  { id: 'UCrpMfcQNog595v5gAS-oUsQ', name: 'Canal 26', region: 'news-ar' },
  { id: 'UCv0h6sDoy8-mD-yM_N0y4yQ', name: 'TV Pública Noticias', region: 'news-ar' },
  // Internacionales en español (cierre mundo)
  { id: 'UCWd-2204t1b9tQ8t-u73g9w', name: 'FRANCE 24 Español', region: 'news-intl' },
  { id: 'UCT4Jg8h03dD0iN3Pb5L0PMA', name: 'DW Español', region: 'news-intl' },
  { id: 'UC_e3-yA24hL92yL3zL89G6Q', name: 'BBC News Mundo', region: 'news-intl' }
];

// Filtro «Cero Relleno»: descarta notas de color, chismes, horóscopos, recetas y virales blandos
const FLUFF_REJECT_RE =
  /\b(hor[oó]scopo|astrolog[ií]a|receta|cocina|chisme|far[aá]ndula|gran hermano|bailando|masterchef|embaraz[oa]|espera su (primer|segundo|tercer) hijo|en pareja|cl[ií]nica de mu[nñ]ecas|restaura juguetes|velocidad de la moda|look de|alfombra roja|viral de tiktok|reto viral|signo del zod[ií]aco|test de personalidad|tutorial de maquillaje|#shorts)\b/i;

// Filtro «Cero Directos Programados»: evita ingerir streams 24/7 o placas grises "This live event has not yet started"
const LIVE_STREAM_REJECT_RE =
  /(?:^|[\s|🔴⚡🌍🚨🟡🟢•\-–—])(?:directo\b|en directo\b|live\s*(?:\||now\b|stream\b)|en vivo\s*(?:las\s*24|24\s*(?:hs|horas)|ahora|gratis|hd|\||$)|\|\s*en vivo\b|24\/7|transmisi[oó]n en vivo|se[nñ]al en vivo|streaming en vivo)/i;

function classifyNewsSection(title, region) {
  const t = String(title || '');
  if (
    /\b(d[oó]lar|inflaci[oó]n|bcra|banco central|reservas|tarifas|paritarias|salarios|jubilaciones|impuestos|retenciones|fmi|mercados|bolsa|riesgo pa[ií]s|econom[ií]a|consumo|precios|nafta|combustible|caputo|cepo)\b/i.test(
      t
    )
  ) {
    return 'news-economia';
  }
  if (
    /\b(f[uú]tbol|selecci[oó]n|messi|river|boca|racing|independiente|san lorenzo|copa libertadores|champions|f[oó]rmula 1|colapinto|tenis|nba|deportes|golazo|torneo|liga profesional)\b/i.test(
      t
    )
  ) {
    return 'news-deportes';
  }
  if (
    region === 'news-intl' ||
    /\b(trump|ee\.?uu\.?|estados unidos|rusia|ucrania|putin|israel|gaza|ir[aá]n|china|europa|venezuela|maduro|brasil|lula|espana|espa[nñ]a|onu|otan|medio oriente|internacional)\b/i.test(
      t
    )
  ) {
    return 'news-mundo';
  }
  if (
    /\b(milei|gobierno|congreso|senado|diputados|decreto|ley|corte suprema|justicia|causa|fiscal|elecciones|ministro|casa rosada|pol[ií]tica|reforma|paro|sindicat|cgt)\b/i.test(
      t
    )
  ) {
    return 'news-portada';
  }
  return 'news-sociedad';
}

function decodeXml(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

async function fetchChannelRss(ch) {
  try {
    const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${ch.id}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const entries = xml.split('<entry>').slice(1, 12);
    const cutoffMs = Date.now() - 48 * 60 * 60 * 1000;
    const out = [];

    for (const raw of entries) {
      const vid = raw.match(/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/)?.[1];
      const title = decodeXml(raw.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '');
      const published = raw.match(/<published>([^<]+)<\/published>/)?.[1] || '';
      const link = raw.match(/<link rel="alternate" href="([^"]+)"/)?.[1] || '';
      if (!vid || !title) continue;
      if (/\/shorts\//i.test(link)) continue;
      if (FLUFF_REJECT_RE.test(title)) continue;
      if (LIVE_STREAM_REJECT_RE.test(title)) continue;
      const pubMs = Date.parse(published);
      if (Number.isFinite(pubMs) && pubMs < cutoffMs) continue;

      const sectionTag = classifyNewsSection(title, ch.region);
      out.push({
        video_id: vid,
        title,
        creator_name: ch.name,
        published_at: Number.isFinite(pubMs) ? new Date(pubMs).toISOString() : new Date().toISOString(),
        region: ch.region,
        sectionTag
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function verifyOembed(videoId) {
  try {
    const r = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`,
      { signal: AbortSignal.timeout(6000) }
    );
    return r.ok;
  } catch {
    return false;
  }
}

async function main() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error('Falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  console.log(`📰 ATLAS News Curator RSS: consultando ${NEWS_CHANNELS.length} canales oficiales...`);
  const rssBatches = await Promise.all(NEWS_CHANNELS.map((ch) => fetchChannelRss(ch)));
  const flat = rssBatches.flat();

  const byId = new Map();
  for (const item of flat) {
    if (!byId.has(item.video_id)) byId.set(item.video_id, item);
  }
  const unique = Array.from(byId.values());
  console.log(`🔎 Candidatos frescos (<48h, cero relleno): ${unique.length}`);
  if (unique.length === 0) return;

  // Verificar embebibilidad en lotes de 12
  const verified = [];
  for (let i = 0; i < unique.length; i += 12) {
    const chunk = unique.slice(i, i + 12);
    const checks = await Promise.all(chunk.map(async (c) => ((await verifyOembed(c.video_id)) ? c : null)));
    for (const ok of checks) if (ok) verified.push(ok);
  }
  console.log(`✅ Verificadas embebibles: ${verified.length}`);
  if (verified.length === 0) return;

  // Buscar existentes por provider_content_id (indexado)
  const exMap = new Map();
  const ids = verified.map((v) => v.video_id);
  for (let i = 0; i < ids.length; i += 50) {
    const rEx = await fetch(
      `${SUPABASE_URL}/rest/v1/youapp_index?select=id,provider_content_id,tags,embeddable&provider=eq.youtube&provider_content_id=in.(${ids.slice(i, i + 50).join(',')})`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    );
    if (rEx.ok) {
      for (const row of await rEx.json()) exMap.set(String(row.provider_content_id), row);
    }
  }

  let promoted = 0;
  for (const v of verified) {
    const ex = exMap.get(v.video_id);
    if (ex && ex.embeddable !== false) {
      const nextTags = Array.from(
        new Set([...(ex.tags || []), 'noticias', 'noticias-curadas', v.region, v.sectionTag])
      );
      const p = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index?id=eq.${ex.id}`, {
        method: 'PATCH',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify({ tags: nextTags, published_at: v.published_at })
      });
      if (p.ok) promoted++;
    }
  }

  const fresh = verified.filter((v) => !exMap.has(v.video_id));
  let inserted = 0;
  for (let i = 0; i < fresh.length; i += 40) {
    const chunk = fresh.slice(i, i + 40);
    const nowIso = new Date().toISOString();
    const payload = chunk.map((v) => ({
      video_id: v.video_id,
      url: `https://www.youtube.com/watch?v=${v.video_id}`,
      title: v.title,
      thumbnail: `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`,
      provider: 'youtube',
      duration_text: '4:30',
      tags: ['noticias', 'noticias-curadas', v.region, v.sectionTag],
      provider_content_id: v.video_id,
      creator_name: v.creator_name,
      canonical_url: `https://www.youtube.com/watch?v=${v.video_id}`,
      embed_url: `https://www.youtube.com/embed/${v.video_id}`,
      thumbnail_url: `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`,
      duration_seconds: 270,
      views: 50000,
      language: 'es',
      content_state: 'active',
      embeddable: true,
      source_verified: true,
      source: 'atlas_news_curator_rss_v1',
      content_format: 'midform',
      published_at: v.published_at,
      created_at: nowIso
    }));
    const ins = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(payload)
    });
    if (ins.ok) inserted += payload.length;
  }

  const bySec = {};
  for (const v of verified) bySec[v.sectionTag] = (bySec[v.sectionTag] || 0) + 1;
  console.log(`🗞️ CURADURÍA NOTICIAS COMPLETADA (promovidas=${promoted}, nuevas=+${inserted}):`, bySec);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
