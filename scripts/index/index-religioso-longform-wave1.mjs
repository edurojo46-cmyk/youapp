#!/usr/bin/env node
/**
 * YOUAPP TV — Indexador Masivo de Canales y Videos Largos Religiosos en Español (Oleada 1)
 * Costo: US$ 0 (YouTube InnerTube videos medianos/largos + auditoría oEmbed HTTP 200 en paralelo).
 * Meta: ~1.000 a 1.500 videos largos reales y embebibles en español con tag `religioso`.
 */

import fs from 'node:fs';
import path from 'node:path';

const SCRATCH_DIR =
  'C:\\Users\\Eduardo\\.gemini\\antigravity\\brain\\a6772816-1d47-402c-a486-aa0426489896\\scratch';
fs.mkdirSync(SCRATCH_DIR, { recursive: true });

const OEMBED_CONCURRENCY = 35;

const RELIGIOUS_QUERIES = [
  // Misas, Evangelio y Liturgia
  'Santa Misa de hoy completa espanol',
  'Evangelio de hoy reflexion catolica',
  'EWTN Espanol Santa Misa reflexion',
  'Vatican News Espanol Papa discurso',
  'Santo Rosario completo misterios',
  'Basilica de Guadalupe Santa Misa',
  'Padre Arturo Cornejo homilia',
  'Padre Sam reflexion catolica',
  'Padre Carlos Yepes evangelio de hoy',
  'Padre Sergio Jeronimo reflexion',
  // Apologética, Teología y Catequesis
  'Padre Luis Toro predicacion completa',
  'Padre Luis Toro debate biblia',
  'Fray Nelson Medina predicacion',
  'Padre Jose de Jesus Aguilar explicacion',
  'Padre Pedro Nunez conozca primero su fe catolica',
  'Padre Santiago Martin Magnificat TV',
  'Padre Jorge Loring conferencia',
  'Padre Adolfo Franco reflexion',
  'Padre Angel Espinosa de los Monteros',
  'Pildoras de Fe reflexion',
  // Prédicas y Conferencias Cristianas
  'Dante Gebel predicacion completa',
  'Dante Gebel mensaje motivacional fe',
  'Andres Corson predicacion',
  'Claudio Freidzon predicacion',
  'Marcos Witt mensaje alabanza',
  'Danilo Montero adoracion predicacion',
  'Itiel Arroyo predicacion jovenes',
  'Pastor Cash Luna predicacion',
  'Estudio biblico completo espanol',
  'Explicacion del libro de Apocalipsis biblia',
  // Documentales Bíblicos, Santos e Historia de la Fe
  'documental historia de Jesus de Nazaret espanol',
  'documental arqueologia biblica espanol',
  'vida de San Pio de Pietrelcina documental',
  'vida de Madre Teresa de Calcuta documental',
  'historia de la Virgen de Guadalupe documental',
  'historia de la Virgen de Fatima apariciones documental',
  'San Francisco de Asis pelicula documental espanol',
  'San Juan Pablo II documental biografia',
  'Medjugorje testimonios mensajes espanol',
  'historia de los apostoles biblia documental',
  'los milagros eucaristicos documental espanol',
  'Carlo Acutis documental espanol',
  // Oración, Adoración y Música Sacra / Alabanza
  'Adoracion al Santisimo musica oracion',
  'Canto gregoriano oracion paz',
  'musica catolica alabanza adoracion',
  'musica cristiana adoracion en vivo espanol',
  'Salmos de la Biblia leidos oracion',
  'oracion de la manana catolica',
  'oracion de la noche para descansar en paz',
  'coronilla a la Divina Misericordia cantada'
];

function parseDurationText(txt) {
  if (!txt) return 0;
  const parts = String(txt)
    .trim()
    .split(':')
    .map((n) => Number(n));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function parseViewsText(txt) {
  if (!txt) return 0;
  const clean = String(txt).toLowerCase().replace(/\./g, '').replace(/,/g, '.');
  const m = clean.match(/([\d.]+)\s*(m|k|mil|mill)/i);
  if (m) {
    const num = parseFloat(m[1]);
    if (m[2].startsWith('mill') || m[2] === 'm') return Math.round(num * 1_000_000);
    return Math.round(num * 1_000);
  }
  const digits = String(txt).replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

function extractVideosFromInnerTube(json) {
  const out = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.videoRenderer && node.videoRenderer.videoId) {
      const vr = node.videoRenderer;
      const vid = String(vr.videoId).trim();
      const title =
        vr.title?.runs?.map((r) => r.text).join('') ||
        vr.title?.simpleText ||
        '';
      const creator =
        vr.ownerText?.runs?.[0]?.text ||
        vr.longBylineText?.runs?.[0]?.text ||
        vr.shortBylineText?.runs?.[0]?.text ||
        'YouTube';
      const durText =
        vr.lengthText?.simpleText ||
        vr.lengthText?.runs?.[0]?.text ||
        '';
      const durSec = parseDurationText(durText);
      const viewsText =
        vr.viewCountText?.simpleText ||
        vr.viewCountText?.runs?.map((r) => r.text).join('') ||
        '';
      const views = parseViewsText(viewsText);
      if (vid.length === 11 && title && durSec >= 180) {
        out.push({
          video_id: vid,
          title: title.trim(),
          creator_name: creator.trim(),
          duration_text: durText.trim() || '10:00',
          duration_seconds: durSec,
          views
        });
      }
    }
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
    } else {
      for (const v of Object.values(node)) walk(v);
    }
  };
  walk(json);
  return out;
}

async function searchInnerTubeLongForm(query) {
  const body = {
    context: {
      client: {
        clientName: 'WEB',
        clientVersion: '2.20250101.00.00',
        hl: 'es',
        gl: 'AR'
      }
    },
    query,
    // Filtro YouTube: solo videos (type=video), sin Shorts
    params: 'EgIQAQ%3D%3D'
  };
  const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) return [];
  const json = await res.json();
  return extractVideosFromInnerTube(json);
}

async function verifyOembed(videoId) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${videoId}`
      )}&format=json`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return { ok: false };
    const data = await res.json();
    return {
      ok: true,
      title: String(data?.title || '').trim(),
      author_name: String(data?.author_name || '').trim()
    };
  } catch {
    clearTimeout(timer);
    return { ok: false };
  }
}

function sqlEscape(str) {
  if (str === null || str === undefined) return 'NULL';
  return `'${String(str).replace(/'/g, "''")}'`;
}

function sqlTextArray(arr) {
  const unique = [...new Set(arr.filter(Boolean))];
  return `ARRAY[${unique.map((s) => sqlEscape(s)).join(', ')}]::text[]`;
}

async function main() {
  console.log('=== YOUAPP TV — Indexador Masivo Religioso (Videos Largos · US$ 0) ===');
  const candidatesById = new Map();

  for (const q of RELIGIOUS_QUERIES) {
    try {
      const rows = await searchInnerTubeLongForm(q);
      let added = 0;
      for (const r of rows) {
        if (!candidatesById.has(r.video_id)) {
          candidatesById.set(r.video_id, r);
          added++;
        }
      }
      process.stdout.write(`  + ${added} | "${q}" (acum: ${candidatesById.size})\n`);
    } catch (err) {
      console.warn(`  ! Error "${q}":`, err?.message || err);
    }
    await new Promise((r) => setTimeout(r, 140));
  }

  const allCandidates = Array.from(candidatesById.values());
  console.log(`\nTotal candidatos pre-auditoría: ${allCandidates.length}`);
  console.log('Ejecutando auditoría oEmbed HTTP 200 en paralelo...');

  const verified = [];
  let rejected = 0;

  for (let i = 0; i < allCandidates.length; i += OEMBED_CONCURRENCY) {
    const chunk = allCandidates.slice(i, i + OEMBED_CONCURRENCY);
    const results = await Promise.all(
      chunk.map(async (item) => {
        const oe = await verifyOembed(item.video_id);
        if (!oe.ok) return null;
        return {
          ...item,
          title: oe.title || item.title,
          creator_name: oe.author_name || item.creator_name || 'YouTube',
          tags: ['religioso', 'video-largo', 'es-curado']
        };
      })
    );
    for (const r of results) {
      if (r) verified.push(r);
      else rejected++;
    }
    if ((i + OEMBED_CONCURRENCY) % 210 === 0 || i + OEMBED_CONCURRENCY >= allCandidates.length) {
      console.log(
        `  oEmbed: ${Math.min(i + OEMBED_CONCURRENCY, allCandidates.length)}/${allCandidates.length} | Verificados: ${verified.length} | Rechazados: ${rejected}`
      );
    }
  }

  const distinctChannels = new Set(verified.map((v) => v.creator_name.toLowerCase())).size;
  console.log(`\n=== RESUMEN RELIGIOSO LARGO VERIFICADO ===`);
  console.log(`Total videos verificados: ${verified.length}`);
  console.log(`Canales distintos: ${distinctChannels}`);

  const BATCH_SIZE = 250;
  const baseDate = '2026-11-28T12:00:00Z';
  let batchCount = 0;

  for (let i = 0; i < verified.length; i += BATCH_SIZE) {
    const slice = verified.slice(i, i + BATCH_SIZE);
    batchCount++;
    const valuesSql = slice
      .map((v) => {
        const thumb = `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`;
        const watchUrl = `https://www.youtube.com/watch?v=${v.video_id}`;
        const embedUrl = `https://www.youtube.com/embed/${v.video_id}`;
        return `(${sqlEscape(v.video_id)}, ${sqlEscape(watchUrl)}, ${sqlEscape(v.title)}, ${sqlEscape(
          thumb
        )}, ${sqlEscape('youtube')}, ${sqlEscape(v.duration_text)}, ${sqlTextArray(
          v.tags
        )}, ${sqlEscape(v.video_id)}, ${sqlEscape(v.creator_name)}, ${sqlEscape(
          watchUrl
        )}, ${sqlEscape(embedUrl)}, ${sqlEscape(thumb)}, ${v.duration_seconds}, ${
          v.views || 0
        }, ${sqlEscape('es')}, ${sqlEscape('active')}, true, true, ${sqlEscape(
          'religioso_longform_wave1'
        )}, ${sqlEscape('longform')}, ${sqlEscape(baseDate)})`;
      })
      .join(',\n');

    const sql = `INSERT INTO public.youapp_index (
  video_id, url, title, thumbnail, provider, duration_text, tags,
  provider_content_id, creator_name, canonical_url, embed_url, thumbnail_url,
  duration_seconds, views, language, content_state, embeddable, source_verified, source, content_format, created_at
) VALUES
${valuesSql}
ON CONFLICT (provider, provider_content_id) WHERE (provider_content_id IS NOT NULL)
DO UPDATE SET
  embeddable = true,
  source_verified = true,
  views = GREATEST(COALESCE(public.youapp_index.views, 0), EXCLUDED.views),
  tags = ARRAY(SELECT DISTINCT unnest(array_cat(COALESCE(public.youapp_index.tags, ARRAY[]::text[]), EXCLUDED.tags)));
`;
    const filePath = path.join(
      SCRATCH_DIR,
      `religioso_wave1_batch_${String(batchCount).padStart(2, '0')}.sql`
    );
    fs.writeFileSync(filePath, sql, 'utf8');
  }

  console.log(`\nGenerados ${batchCount} lotes SQL en ${SCRATCH_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
