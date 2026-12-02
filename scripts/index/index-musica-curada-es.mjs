#!/usr/bin/env node
/**
 * YOUAPP TV — Ola Curada de Música Oficial y Conciertos en Vivo (US$ 0)
 *
 * Indexa grandes éxitos oficiales y recitales completos en vivo (0 % entrevistas,
 * 0 % paneles de TV, 0 % covers/karaoke) verificados por oEmbed y etiquetados
 * con `musica-curada` + `musica` + `es-curado`.
 */
import fs from 'node:fs';
import path from 'node:path';

const SCRATCH_DIR =
  'C:\\Users\\Eduardo\\.gemini\\antigravity\\brain\\a6772816-1d47-402c-a486-aa0426489896\\scratch';
fs.mkdirSync(SCRATCH_DIR, { recursive: true });

const MUSIC_QUERIES = [
  // Rock nacional argentino (éxitos oficiales + recitales en vivo)
  { q: 'Soda Stereo video oficial grandes exitos', tag: 'rock' },
  { q: 'Gustavo Cerati concierto en vivo recital completo', tag: 'rock' },
  { q: 'Charly Garcia grandes exitos video oficial concierto', tag: 'rock' },
  { q: 'Luis Alberto Spinetta concierto en vivo grandes exitos', tag: 'rock' },
  { q: 'Indio Solari Patricio Rey Redonditos de Ricota en vivo', tag: 'rock' },
  { q: 'Gustavo Cordera Bersuit video oficial grandes exitos concierto', tag: 'rock' },
  { q: 'Fito Paez video oficial grandes exitos concierto en vivo', tag: 'rock' },
  { q: 'Andres Calamaro video oficial grandes exitos concierto', tag: 'rock' },
  { q: 'Divididos recital en vivo video oficial grandes exitos', tag: 'rock' },
  { q: 'Los Fabulosos Cadillacs video oficial concierto en vivo', tag: 'rock' },
  { q: 'Los Autenticos Decadentes video oficial concierto en vivo', tag: 'rock' },
  { q: 'La Renga recital en vivo video oficial', tag: 'rock' },
  { q: 'Pappo Blues Riff concierto en vivo grandes exitos', tag: 'rock' },
  { q: 'Los Piojos Ciro y los Persas concierto en vivo video oficial', tag: 'rock' },
  { q: 'Babasonicos Virus Sumo video oficial en vivo', tag: 'rock' },
  // Tango, Folklore y Canción argentina
  { q: 'Astor Piazzolla concierto en vivo grandes exitos', tag: 'tango' },
  { q: 'Carlos Gardel tango clasicos remastered', tag: 'tango' },
  { q: 'Mercedes Sosa concierto en vivo grandes exitos', tag: 'folklore' },
  { q: 'Abel Pintos video oficial concierto en vivo', tag: 'folklore' },
  { q: 'Soledad Pastorutti Luciano Pereyra video oficial en vivo', tag: 'folklore' },
  // Pop, Rock en español y Cantautores
  { q: 'Joaquin Sabina Joan Manuel Serrat concierto en vivo video oficial', tag: 'cantautores' },
  { q: 'Luis Miguel video oficial concierto en vivo grandes exitos', tag: 'pop' },
  { q: 'Mana Enanitos Verdes Heroes del Silencio video oficial', tag: 'rock' },
  { q: 'Shakira Juanes video oficial concierto en vivo', tag: 'pop' },
  // Clásicos internacionales, Jazz y Clásica
  { q: 'Queen Freddie Mercury official music video live concert', tag: 'rock' },
  { q: 'Pink Floyd The Beatles official video live concert', tag: 'rock' },
  { q: 'Coldplay U2 official music video live concert', tag: 'rock' },
  { q: 'Miles Davis Frank Sinatra jazz live concert full', tag: 'jazz' },
  { q: 'Beethoven Mozart Vivaldi symphony orchestra live concert', tag: 'clasica' },
  // Cumbia / Cuarteto clásicos
  { q: 'Los Palmeras Rodrigo Bueno video oficial en vivo', tag: 'cumbia' }
];

const MUSIC_NOISE_RE =
  /\b(entrevista|reportaje|charla|mano\s+a\s+mano|podcast|noticiero|reacci[oó]n|reaction|karaoke|guitar\s+lesson|drum\s+cover|piano\s+cover|vocal\s+coach|cover\s+by|todo\s+noticias|^tn$|tn\b|c5n|a24|ln\+|cr[oó]nica|infobae|clar[ií]n|olga|luzu|vorterix|lam\b|intrusos|bendita|habl[oó]\s+(?:de|sobre)|pol[eé]mica|esc[aá]ndalo|shorts?)\b/i;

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
      // Canciones completas (>= 2 min) hasta conciertos completos (<= 3.5 h), cero entrevistas/TV
      if (
        vid.length === 11 &&
        title &&
        durSec >= 120 &&
        durSec <= 12600 &&
        !MUSIC_NOISE_RE.test(`${title} ${creator}`)
      ) {
        out.push({
          video_id: vid,
          title: title.trim(),
          creator_name: creator.trim(),
          duration_text: durText.trim() || '4:00',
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
      context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'es', gl: 'AR' } },
      query,
      params: 'EgIQAQ%3D%3D'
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
  for (const item of MUSIC_QUERIES) {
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

  console.log(`Verificados música curada (éxitos + conciertos): ${verified.length}`);
  const nowIso = '2026-12-02T15:50:00Z';
  const BATCH_SIZE = 200;
  const files = [];

  for (let b = 0; b < verified.length; b += BATCH_SIZE) {
    const chunk = verified.slice(b, b + BATCH_SIZE);
    const values = chunk
      .map((v) => {
        const thumb = `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`;
        const url = `https://www.youtube.com/watch?v=${v.video_id}`;
        const embed = `https://www.youtube.com/embed/${v.video_id}`;
        const fmt = v.duration_seconds >= 1200 ? 'longform' : 'midform';
        const tagsArr = Array.from(new Set(['musica', 'musica-curada', 'es-curado', v.subtag]));
        const tagsSql = `ARRAY[${tagsArr.map(esc).join(',')}]::text[]`;
        return `(${esc(v.video_id)}, ${esc(url)}, ${esc(v.title)}, ${esc(thumb)}, 'youtube', ${esc(
          v.duration_text
        )}, ${tagsSql}, ${esc(v.video_id)}, ${esc(v.creator_name)}, ${esc(url)}, ${esc(embed)}, ${esc(
          thumb
        )}, ${v.duration_seconds}, 'es', 'active', true, true, 'musica_curada_es_wave1', ${esc(fmt)}, ${esc(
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
  tags = ARRAY(SELECT DISTINCT unnest(array_cat(COALESCE(public.youapp_index.tags, ARRAY[]::text[]), EXCLUDED.tags)));
`;
    const batchIdx = String(Math.floor(b / BATCH_SIZE) + 1).padStart(2, '0');
    const outPath = path.join(SCRATCH_DIR, `musica_curada_es_batch_${batchIdx}.sql`);
    fs.writeFileSync(outPath, sql, 'utf8');
    files.push(outPath);
  }
  console.log(`Batches generados (${files.length}):`, files.join(', '));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
