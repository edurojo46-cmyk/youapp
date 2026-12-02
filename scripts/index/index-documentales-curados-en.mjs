#!/usr/bin/env node
/**
 * YOUAPP TV — Ola Curada de Documentales Top en Inglés (`doc-curado-en`, US$ 0)
 *
 * Indexa documentales largos verificados (>= 12 min) de los principales canales
 * documentales en inglés (PBS Frontline, DW Documentary, BBC, Timeline, Real Stories,
 * National Geographic, NOVA, Veritasium, Kurzgesagt, The Economist, Bloomberg Originals,
 * Fall of Civilizations, Johnny Harris, ColdFusion, etc.) verificados por oEmbed.
 */
import fs from 'node:fs';
import path from 'node:path';

const SCRATCH_DIR =
  'C:\\Users\\Eduardo\\.gemini\\antigravity\\brain\\a6772816-1d47-402c-a486-aa0426489896\\scratch';
fs.mkdirSync(SCRATCH_DIR, { recursive: true });

const EN_DOC_QUERIES = [
  { q: 'DW Documentary full documentary', tag: 'internacional' },
  { q: 'DW Documentary history science economy', tag: 'historia' },
  { q: 'FRONTLINE PBS full documentary', tag: 'investigacion' },
  { q: 'Timeline World History full documentary', tag: 'historia' },
  { q: 'Real Stories full documentary', tag: 'sociedad' },
  { q: 'BBC Documentary full history nature', tag: 'internacional' },
  { q: 'National Geographic full documentary wildlife', tag: 'naturaleza' },
  { q: 'NOVA PBS full documentary science space', tag: 'ciencia' },
  { q: 'Fall of Civilizations full documentary', tag: 'historia' },
  { q: 'The Great War World War documentary', tag: 'historia' },
  { q: 'Bloomberg Originals full documentary business tech', tag: 'economia' },
  { q: 'CNBC documentary business economy', tag: 'economia' },
  { q: 'The Economist documentary world affairs', tag: 'internacional' },
  { q: 'Veritasium science physics documentary', tag: 'ciencia' },
  { q: 'LEMMiNO documentary mystery history', tag: 'historia' },
  { q: 'ColdFusion technology business documentary', tag: 'tecnologia' },
  { q: 'Johnny Harris geopolitics history documentary', tag: 'geografia' },
  { q: 'Vox explained documentary history culture', tag: 'cultura' },
  { q: 'Free Documentary nature engineering', tag: 'naturaleza' },
  { q: 'Smithsonian Channel full documentary history', tag: 'historia' }
];

const EN_NOISE_RE =
  /\b(trailer|teaser|shorts?|reaction|reacts to|gameplay|live stream|24\/7 live|breaking news live)\b/i;

function parseDurationText(txt) {
  if (!txt) return 0;
  const parts = String(txt).trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function extractVideos(json, subtag) {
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
      if (
        vid.length === 11 &&
        title &&
        durSec >= 720 &&
        durSec <= 14400 &&
        !EN_NOISE_RE.test(`${title} ${creator}`)
      ) {
        out.push({
          video_id: vid,
          title: title.trim(),
          creator_name: creator.trim(),
          duration_text: durText.trim() || '35:00',
          duration_seconds: durSec,
          subtag
        });
      }
    }
    if (Array.isArray(node)) node.forEach(walk);
    else Object.values(node).forEach(walk);
  };
  walk(json);
  return out;
}

async function searchInnerTube(query, subtag) {
  const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'US' } },
      query,
      params: 'EgIYAg%3D%3D'
    })
  });
  if (!res.ok) return [];
  return extractVideos(await res.json(), subtag);
}

async function verifyOembed(videoId) {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      title: String(data?.title || '').trim(),
      author_name: String(data?.author_name || '').trim()
    };
  } catch {
    return null;
  }
}

const esc = (s) => `'${String(s ?? '').replace(/'/g, "''")}'`;

async function main() {
  const map = new Map();
  for (const item of EN_DOC_QUERIES) {
    const rows = await searchInnerTube(item.q, item.tag);
    for (const r of rows) {
      if (!map.has(r.video_id)) map.set(r.video_id, r);
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  const cands = Array.from(map.values());
  const verified = [];
  for (let i = 0; i < cands.length; i += 30) {
    const res = await Promise.all(
      cands.slice(i, i + 30).map(async (c) => {
        const oe = await verifyOembed(c.video_id);
        if (!oe) return null;
        return {
          ...c,
          title: oe.title || c.title,
          creator_name: oe.author_name || c.creator_name
        };
      })
    );
    for (const r of res) if (r) verified.push(r);
  }

  console.log(`Verificados documentales curados EN (>20m): ${verified.length}`);
  const nowIso = '2026-12-02T16:50:00Z';
  const BATCH_SIZE = 200;
  const files = [];

  for (let b = 0; b < verified.length; b += BATCH_SIZE) {
    const chunk = verified.slice(b, b + BATCH_SIZE);
    const values = chunk
      .map((v) => {
        const thumb = `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`;
        const url = `https://www.youtube.com/watch?v=${v.video_id}`;
        const embed = `https://www.youtube.com/embed/${v.video_id}`;
        const tagsArr = Array.from(new Set(['documentales', 'documentary', 'doc-curado-en', 'en-curado', v.subtag]));
        const tagsSql = `ARRAY[${tagsArr.map(esc).join(',')}]::text[]`;
        return `(${esc(v.video_id)}, ${esc(url)}, ${esc(v.title)}, ${esc(thumb)}, 'youtube', ${esc(
          v.duration_text
        )}, ${tagsSql}, ${esc(v.video_id)}, ${esc(v.creator_name)}, ${esc(url)}, ${esc(embed)}, ${esc(
          thumb
        )}, ${v.duration_seconds}, 'en', 'active', true, true, 'doc_curado_en_wave1', 'longform', ${esc(
          nowIso
        )})`;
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
  duration_seconds = GREATEST(COALESCE(public.youapp_index.duration_seconds, 0), EXCLUDED.duration_seconds),
  duration_text = COALESCE(NULLIF(public.youapp_index.duration_text, ''), EXCLUDED.duration_text),
  content_format = 'longform',
  tags = ARRAY(SELECT DISTINCT unnest(array_cat(COALESCE(public.youapp_index.tags, ARRAY[]::text[]), EXCLUDED.tags)));
`;
    const batchIdx = String(Math.floor(b / BATCH_SIZE) + 1).padStart(2, '0');
    const outPath = path.join(SCRATCH_DIR, `doc_curado_en_batch_${batchIdx}.sql`);
    fs.writeFileSync(outPath, sql, 'utf8');
    files.push(outPath);
  }
  console.log(`Batches generados (${files.length}):`, files.join(', '));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
