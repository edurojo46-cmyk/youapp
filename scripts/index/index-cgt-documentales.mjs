#!/usr/bin/env node
/**
 * YOUAPP TV — Indexador verificado de Documentales e Historia de la CGT y Movimiento Obrero Argentino (US$ 0)
 */
import fs from 'node:fs';
import path from 'node:path';

const SCRATCH_DIR =
  'C:\\Users\\Eduardo\\.gemini\\antigravity\\brain\\a6772816-1d47-402c-a486-aa0426489896\\scratch';
fs.mkdirSync(SCRATCH_DIR, { recursive: true });

const QUERIES = [
  'Azopardo 80 años de lealtad documental',
  'Azopardo CGT documental',
  'canal Azopardo CGT',
  '80 años de lealtad CGT',
  'historia de la CGT Argentina documental',
  'CGT de los argentinos documental historia',
  'historia del movimiento obrero argentino documental',
  'sindicalismo argentino historia documental Canal Encuentro',
  'Saul Ubaldini CGT historia documental Argentina',
  'Jose Ignacio Rucci CGT historia documental',
  'Augusto Vandor sindicalismo argentino documental',
  'CGT Azopardo historia Argentina documental',
  '17 de octubre CGT movimiento obrero documental',
  'el Cordobazo CGT historia documental Argentina'
];

const NEGATIVE_RE =
  /\b(cgtn|ccgt1?|cgtc|koenigsegg|li[eé]vin|france|fran[cç]ais|china|capital gains tax|australia|georgia technical)\b/i;

function parseDurationText(txt) {
  if (!txt) return 0;
  const parts = String(txt).trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function extractVideos(json) {
  const out = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.videoRenderer?.videoId) {
      const vr = node.videoRenderer;
      const vid = String(vr.videoId).trim();
      const title =
        vr.title?.runs?.map((r) => r.text).join('') || vr.title?.simpleText || '';
      const creator =
        vr.ownerText?.runs?.[0]?.text ||
        vr.longBylineText?.runs?.[0]?.text ||
        'YouTube';
      const durText = vr.lengthText?.simpleText || vr.lengthText?.runs?.[0]?.text || '';
      const durSec = parseDurationText(durText);
      if (vid.length === 11 && title && durSec >= 180 && !NEGATIVE_RE.test(`${title} ${creator}`)) {
        out.push({
          video_id: vid,
          title: title.trim(),
          creator_name: creator.trim(),
          duration_text: durText.trim() || '15:00',
          duration_seconds: durSec
        });
      }
    }
    if (Array.isArray(node)) node.forEach(walk);
    else Object.values(node).forEach(walk);
  };
  walk(json);
  return out;
}

async function searchInnerTube(query) {
  const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'es', gl: 'AR' } },
      query,
      params: 'EgIQAQ%3D%3D'
    })
  });
  if (!res.ok) return [];
  return extractVideos(await res.json());
}

async function verifyOembed(videoId) {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`
    );
    if (!res.ok) return null;
    const data = await res.json();
    return { title: String(data?.title || '').trim(), author_name: String(data?.author_name || '').trim() };
  } catch {
    return null;
  }
}

const esc = (s) => `'${String(s ?? '').replace(/'/g, "''")}'`;

async function main() {
  const map = new Map();
  for (const q of QUERIES) {
    const rows = await searchInnerTube(q);
    for (const r of rows) {
      if (!map.has(r.video_id)) map.set(r.video_id, r);
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  const cands = Array.from(map.values());
  const verified = [];
  for (let i = 0; i < cands.length; i += 25) {
    const res = await Promise.all(
      cands.slice(i, i + 25).map(async (c) => {
        const oe = await verifyOembed(c.video_id);
        if (!oe) return null;
        return { ...c, title: oe.title || c.title, creator_name: oe.author_name || c.creator_name };
      })
    );
    for (const r of res) if (r) verified.push(r);
  }
  console.log(`Verificados CGT / sindicalismo argentino: ${verified.length}`);
  const nowIso = '2026-12-01T12:00:00Z';
  const values = verified
    .map((v) => {
      const thumb = `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`;
      const url = `https://www.youtube.com/watch?v=${v.video_id}`;
      const embed = `https://www.youtube.com/embed/${v.video_id}`;
      return `(${esc(v.video_id)}, ${esc(url)}, ${esc(v.title)}, ${esc(thumb)}, 'youtube', ${esc(
        v.duration_text
      )}, ARRAY['documentales','historia','cgt','argentina','es-curado']::text[], ${esc(
        v.video_id
      )}, ${esc(v.creator_name)}, ${esc(url)}, ${esc(embed)}, ${esc(thumb)}, ${
        v.duration_seconds
      }, 'es', 'active', true, true, 'cgt_documentales_wave1', 'longform', ${esc(nowIso)})`;
    })
    .join(',\n');

  const sql = `INSERT INTO public.youapp_index (
  video_id, url, title, thumbnail, provider, duration_text, tags,
  provider_content_id, creator_name, canonical_url, embed_url, thumbnail_url,
  duration_seconds, language, content_state, embeddable, source_verified, source, content_format, created_at
) VALUES
${values}
ON CONFLICT (provider, provider_content_id) WHERE (provider_content_id IS NOT NULL)
DO UPDATE SET
  embeddable = true,
  source_verified = true,
  tags = ARRAY(SELECT DISTINCT unnest(array_cat(COALESCE(public.youapp_index.tags, ARRAY[]::text[]), EXCLUDED.tags)));
`;
  const outPath = path.join(SCRATCH_DIR, 'cgt_documentales_batch_01.sql');
  fs.writeFileSync(outPath, sql, 'utf8');
  console.log('SQL generado:', outPath);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
