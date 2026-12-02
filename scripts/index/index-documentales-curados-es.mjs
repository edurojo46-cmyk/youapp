#!/usr/bin/env node
/**
 * YOUAPP TV — Ola Curada de Canales Documentales Líderes en Español (US$ 0)
 *
 * Indexa documentales largos verificados (>= 12 min) de ~25 canales documentales
 * y de divulgación histórica/científica/cultural de referencia en español,
 * verificados por oEmbed y etiquetados con `doc-curado` + `documentales` + `es-curado`.
 */
import fs from 'node:fs';
import path from 'node:path';

const SCRATCH_DIR =
  'C:\\Users\\Eduardo\\.gemini\\antigravity\\brain\\a6772816-1d47-402c-a486-aa0426489896\\scratch';
fs.mkdirSync(SCRATCH_DIR, { recursive: true });

const CHANNELS_AND_QUERIES = [
  // Grandes productoras y canales públicos documentales
  { q: 'DW Documental completo español', tag: 'internacional' },
  { q: 'DW Documental historia ciencia sociedad', tag: 'internacional' },
  { q: 'Canal Encuentro documental completo', tag: 'argentina' },
  { q: 'Canal Encuentro historia argentina documental', tag: 'historia' },
  { q: 'RTVE Documentales completo español', tag: 'internacional' },
  { q: 'Documentos TV RTVE documental completo', tag: 'internacional' },
  { q: 'BBC News Mundo documental completo', tag: 'internacional' },
  { q: 'National Geographic documental completo español', tag: 'naturaleza' },
  { q: 'History Channel documental completo español', tag: 'historia' },
  { q: 'Archivo Prisma historia argentina documental', tag: 'argentina' },
  { q: 'TV Pública Argentina documental completo', tag: 'argentina' },
  { q: 'France 24 Español documental reportaje completo', tag: 'internacional' },
  // Historia, geopolítica y divulgación en español
  { q: 'Pero eso es otra Historia documental completo', tag: 'historia' },
  { q: 'Un Mundo Inmenso documental geografía', tag: 'geografia' },
  { q: 'Academia Play historia documental completo', tag: 'historia' },
  { q: 'Memorias de Pez historia documental', tag: 'historia' },
  { q: 'VisualPolitik geopolítica documental', tag: 'politica' },
  { q: 'A toda leche historia documental', tag: 'historia' },
  { q: 'Raquel de la Morena historia documental', tag: 'historia' },
  // Ciencia, universo, naturaleza y viajes documentales
  { q: 'QuantumFracture física universo documental', tag: 'ciencia' },
  { q: 'Date un Vlog ciencia universo documental', tag: 'ciencia' },
  { q: 'El Robot de Platón ciencia documental', tag: 'ciencia' },
  { q: 'Clavero documental viaje completo', tag: 'viajes' },
  { q: 'Lethal Crysis documental completo', tag: 'viajes' },
  { q: 'Aventura en la naturaleza documental completo español', tag: 'naturaleza' },
  // Historia y cultura argentina / latinoamericana
  { q: 'Felipe Pigna historia argentina documental completo', tag: 'argentina' },
  { q: 'Algo habrán hecho por la historia argentina completo', tag: 'argentina' },
  { q: 'Malvinas documental completo historia argentina', tag: 'argentina' },
  { q: 'biografía completa documental español historia', tag: 'biografias' },
  { q: 'documental música rock argentino historia completo', tag: 'cultura' }
];

const NEWS_NOISE_RE =
  /\b(en vivo|vivo|live|noticiero|ultimo momento|último momento|telenoche|tn en vivo|c5n|a24|ln\+|cr[oó]nica tv|canal 26|intrusos|lam\b|trailer|tr[aá]iler|teaser|shorts?)\b/i;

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
      // Solo documentales largos reales (>= 12 min = 720s) y sin ruido de noticieros
      if (
        vid.length === 11 &&
        title &&
        durSec >= 720 &&
        durSec <= 14400 &&
        !NEWS_NOISE_RE.test(`${title} ${creator}`)
      ) {
        out.push({
          video_id: vid,
          title: title.trim(),
          creator_name: creator.trim(),
          duration_text: durText.trim() || '30:00',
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
  // EgIYAg%3D%3D = Videos > 20 minutos (formato documental real)
  const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'es', gl: 'AR' } },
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
  for (const item of CHANNELS_AND_QUERIES) {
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

  console.log(`Verificados documentales curados ES (>20m): ${verified.length}`);
  const nowIso = '2026-12-02T15:30:00Z';
  const BATCH_SIZE = 200;
  const files = [];

  for (let b = 0; b < verified.length; b += BATCH_SIZE) {
    const chunk = verified.slice(b, b + BATCH_SIZE);
    const values = chunk
      .map((v) => {
        const thumb = `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`;
        const url = `https://www.youtube.com/watch?v=${v.video_id}`;
        const embed = `https://www.youtube.com/embed/${v.video_id}`;
        const tagsArr = Array.from(new Set(['documentales', 'doc-curado', 'es-curado', v.subtag]));
        const tagsSql = `ARRAY[${tagsArr.map(esc).join(',')}]::text[]`;
        return `(${esc(v.video_id)}, ${esc(url)}, ${esc(v.title)}, ${esc(thumb)}, 'youtube', ${esc(
          v.duration_text
        )}, ${tagsSql}, ${esc(v.video_id)}, ${esc(v.creator_name)}, ${esc(url)}, ${esc(embed)}, ${esc(
          thumb
        )}, ${v.duration_seconds}, 'es', 'active', true, true, 'doc_curado_es_wave1', 'longform', ${esc(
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
    const outPath = path.join(SCRATCH_DIR, `doc_curado_es_batch_${batchIdx}.sql`);
    fs.writeFileSync(outPath, sql, 'utf8');
    files.push(outPath);
  }
  console.log(`Batches generados (${files.length}):`, files.join(', '));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
