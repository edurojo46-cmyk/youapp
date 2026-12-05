#!/usr/bin/env node
/**
 * YOUAPP TV — Indexador de Joyas Ocultas · DJ Exquisito (US$ 0)
 * Indexa metadatos verificados por oEmbed en `public.youapp_index` (cero descargas de medios):
 * Soul profundo, Jazz-Funk, Groove Brasileño, Ethio-Jazz, Habibi Funk, City Pop y Culto Argentino.
 */
import fs from 'node:fs';
import path from 'node:path';

function loadEnv(fp) {
  if (!fs.existsSync(fp)) return;
  for (const line of fs.readFileSync(fp, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq > 0) process.env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
  }
}
loadEnv(path.resolve(process.cwd(), '.env'));
loadEnv(path.resolve(process.cwd(), '.env.local'));

const SB_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SB_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
if (!SB_URL || !SB_KEY) {
  console.error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const EXQUISITE_QUERIES = [
  { q: 'Sunbear Let Love Flow For Peace rare soul', tag: 'rare-soul' },
  { q: 'Hudson People Trip to Your Mind rare groove', tag: 'rare-soul' },
  { q: 'Doug Carn Jean Carn Power and Glory Black Jazz', tag: 'spiritual-jazz' },
  { q: 'Terry Callier Ordinary Joe acoustic soul', tag: 'rare-soul' },
  { q: 'Cymande Bra Dove funk soul', tag: 'rare-soul' },
  { q: 'Ned Doheny Get It Up For Love soul', tag: 'rare-soul' },
  { q: 'Shuggie Otis Strawberry Letter 23 Aht Uh Mi Hed', tag: 'rare-soul' },
  { q: 'Oneness of Juju Every Way But Loose', tag: 'spiritual-jazz' },
  { q: 'Cortex Huit Octobre 1971 Tropeau Bleu', tag: 'jazz-funk' },
  { q: 'The Awakening March of the Centurions Black Jazz', tag: 'spiritual-jazz' },
  { q: 'Build An Ark Dawn spiritual jazz', tag: 'spiritual-jazz' },
  { q: 'Azar Lawrence People Moving jazz funk', tag: 'jazz-funk' },
  { q: 'Mandre Third World Calling rare funk', tag: 'jazz-funk' },
  { q: 'Arthur Verocai Dedicada a Ela Sylvia Brazil groove', tag: 'brazil-groove' },
  { q: 'Marcos Valle Estrelar Crickets Sing for Anamaria', tag: 'brazil-groove' },
  { q: 'Tim Maia Racional Bom Senso soul Brasil', tag: 'brazil-groove' },
  { q: 'Jorge Ben Jor Africa Brasil Ponta de Lanca Africano', tag: 'brazil-groove' },
  { q: 'Mulatu Astatke Tezeta Yekermo Sew Ethio Jazz', tag: 'ethio-jazz' },
  { q: 'Hailu Mergia Tche Belew Ethio Jazz', tag: 'ethio-jazz' },
  { q: 'Roger Fakhr Lady Rain Fine Anyway Habibi Funk', tag: 'habibi-funk' },
  { q: 'Ziad Rahbani Bala Wala Chi Beirut jazz funk', tag: 'habibi-funk' },
  { q: 'Khruangbin Pitchfork Live Maria Tambien', tag: 'psych-groove' },
  { q: 'The Heliocentrics Mulatu Astatke cosmic jazz', tag: 'spiritual-jazz' },
  { q: 'Tatsuro Yamashita Sparkle Ride On Time city pop', tag: 'city-pop' },
  { q: 'Mariya Takeuchi Plastic Love city pop', tag: 'city-pop' },
  { q: 'Minako Yoshida Town city pop soul', tag: 'city-pop' },
  { q: 'Tomoko Aran Midnight Pretenders city pop', tag: 'city-pop' }
];

const NOISE_RE = /\b(reaction|reacci[oó]n|tutorial|lesson|karaoke|cover by|shorts?|podcast|entrevista)\b/i;

function parseDur(txt) {
  if (!txt) return 240;
  const p = String(txt).trim().split(':').map(Number);
  if (p.some(Number.isNaN)) return 240;
  if (p.length === 2) return p[0] * 60 + p[1];
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
  return 240;
}

async function searchYt(query, subtag) {
  const res = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36' }
  });
  const html = await res.text();
  const m = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
  if (!m) return [];
  let data;
  try {
    data = JSON.parse(m[1]);
  } catch {
    return [];
  }
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (n.videoRenderer?.videoId) {
      const vr = n.videoRenderer;
      const vid = String(vr.videoId).trim();
      const title = vr.title?.runs?.map((r) => r.text).join('') || vr.title?.simpleText || '';
      const creator = vr.ownerText?.runs?.[0]?.text || vr.longBylineText?.runs?.[0]?.text || 'YouTube';
      const durText = vr.lengthText?.simpleText || '4:00';
      const durSec = parseDur(durText);
      if (vid.length === 11 && title && durSec >= 120 && durSec <= 7200 && !NOISE_RE.test(`${title} ${creator}`)) {
        out.push({ video_id: vid, title: title.trim(), creator_name: creator.trim(), duration_text: durText, duration_seconds: durSec, subtag });
      }
      return;
    }
    for (const v of Object.values(n)) walk(v);
  };
  walk(data);
  return out.slice(0, 12);
}

async function isEmbeddable(vid) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${vid}&format=json`, {
      signal: AbortSignal.timeout(4000)
    });
    return r.ok;
  } catch {
    return false;
  }
}

async function main() {
  const byId = new Map();
  for (const item of EXQUISITE_QUERIES) {
    const hits = await searchYt(item.q, item.tag).catch(() => []);
    for (const h of hits) {
      if (!byId.has(h.video_id)) byId.set(h.video_id, h);
    }
  }
  const all = Array.from(byId.values());
  const verified = [];
  for (let i = 0; i < all.length; i += 20) {
    const chunk = all.slice(i, i + 20);
    const flags = await Promise.all(chunk.map((c) => isEmbeddable(c.video_id)));
    chunk.forEach((c, idx) => {
      if (flags[idx]) verified.push(c);
    });
  }

  let inserted = 0;
  let skipped = 0;
  const nowIso = new Date().toISOString();
  for (let i = 0; i < verified.length; i += 60) {
    const batch = verified.slice(i, i + 60);
    const ids = batch.map((v) => v.video_id).join(',');
    const chk = await fetch(`${SB_URL}/rest/v1/youapp_index?select=video_id&provider=eq.youtube&video_id=in.(${ids})`, {
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` }
    });
    const exRows = chk.ok ? await chk.json().catch(() => []) : [];
    const exSet = new Set((exRows || []).map((r) => String(r.video_id)));
    const fresh = batch.filter((v) => !exSet.has(v.video_id));
    skipped += batch.length - fresh.length;
    if (fresh.length === 0) continue;

    const payload = fresh.map((v) => {
      const thumb = `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`;
      const url = `https://www.youtube.com/watch?v=${v.video_id}`;
      return {
        video_id: v.video_id,
        url,
        title: v.title,
        thumbnail: thumb,
        provider: 'youtube',
        duration_text: v.duration_text,
        tags: Array.from(new Set(['musica', 'musica-curada', 'joya-oculta', 'rare-groove', v.subtag])),
        provider_content_id: v.video_id,
        creator_name: v.creator_name,
        canonical_url: url,
        embed_url: `https://www.youtube.com/embed/${v.video_id}`,
        thumbnail_url: thumb,
        duration_seconds: v.duration_seconds,
        language: 'es',
        content_state: 'active',
        embeddable: true,
        source_verified: true,
        source: 'joyas_ocultas_dj_exquisito_v1',
        content_format: v.duration_seconds >= 1200 ? 'longform' : 'midform',
        created_at: nowIso
      };
    });
    const r = await fetch(`${SB_URL}/rest/v1/youapp_index`, {
      method: 'POST',
      headers: {
        apikey: SB_KEY,
        Authorization: `Bearer ${SB_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(payload)
    });
    if (r.ok) inserted += payload.length;
    else console.error('Insert err:', r.status, (await r.text()).slice(0, 160));
  }
  console.log(`✅ Joyas Ocultas DJ Exquisito -> Nuevos en Supabase: +${inserted} | Ya existían: ${skipped} | Verificados: ${verified.length}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
