// Indexador US$ 0 de +1.000 Películas Completas en Español (duración >= 45 min)
// Solo punteros y metadatos públicos hacia Supabase `public.youapp_index` (sin descargar medios).
import fs from 'node:fs';
import path from 'node:path';

const TARGET_NEW = 1080; // margen sobre 1000 por posibles duplicados ya existentes en BD

const QUERIES = [
  // Cine Argentino
  { q: 'pelicula argentina completa', genre: 'cine-argentino' },
  { q: 'cine argentino clasico pelicula completa', genre: 'cine-argentino' },
  { q: 'cine nacional argentino pelicula completa', genre: 'cine-argentino' },
  { q: 'peliculas argentinas completas gratis', genre: 'cine-argentino' },
  { q: 'pelicula argentina drama completa', genre: 'cine-argentino' },
  { q: 'pelicula argentina comedia completa', genre: 'cine-argentino' },
  { q: 'pelicula argentina policial suspenso completa', genre: 'cine-argentino' },
  // Cine Clásico & Oro
  { q: 'pelicula clasica completa en español', genre: 'clasicos' },
  { q: 'cine de oro mexicano pelicula completa', genre: 'clasicos' },
  { q: 'pelicula española clasica completa', genre: 'clasicos' },
  { q: 'cine clasico subtitulado español pelicula completa', genre: 'clasicos' },
  { q: 'pelicula antigua completa en español', genre: 'clasicos' },
  { q: 'cine negro pelicula completa español', genre: 'clasicos' },
  { q: 'pelicula blanco y negro completa español', genre: 'clasicos' },
  { q: 'western clasico pelicula completa español', genre: 'clasicos' },
  { q: 'pelicula vaqueros completa español latino', genre: 'clasicos' },
  // Drama & Historia
  { q: 'pelicula completa en español latino drama', genre: 'drama' },
  { q: 'pelicula historica completa en español', genre: 'drama' },
  { q: 'pelicula basada en hechos reales completa español', genre: 'drama' },
  { q: 'pelicula biografica completa en español', genre: 'drama' },
  { q: 'pelicula de guerra completa en español latino', genre: 'drama' },
  { q: 'pelicula belica completa en español', genre: 'drama' },
  { q: 'pelicula emotiva completa en español latino', genre: 'drama' },
  { q: 'pelicula latinoamericana completa', genre: 'drama' },
  { q: 'pelicula mexicana completa drama', genre: 'drama' },
  { q: 'pelicula colombiana completa', genre: 'drama' },
  { q: 'pelicula chilena completa', genre: 'drama' },
  { q: 'pelicula peruana completa', genre: 'drama' },
  { q: 'pelicula española completa drama', genre: 'drama' },
  // Suspenso, Policial & Acción
  { q: 'pelicula completa en español latino suspenso', genre: 'suspenso-accion' },
  { q: 'pelicula completa en español latino accion', genre: 'suspenso-accion' },
  { q: 'thriller pelicula completa español latino', genre: 'suspenso-accion' },
  { q: 'pelicula policial completa en español', genre: 'suspenso-accion' },
  { q: 'pelicula de misterio completa en español', genre: 'suspenso-accion' },
  { q: 'pelicula de terror completa en español latino', genre: 'suspenso-accion' },
  { q: 'pelicula de crimenes completa en español', genre: 'suspenso-accion' },
  { q: 'pelicula de aventuras completa en español latino', genre: 'suspenso-accion' },
  { q: 'pelicula artes marciales completa español latino', genre: 'suspenso-accion' },
  { q: 'pelicula ciencia ficcion completa en español latino', genre: 'suspenso-accion' },
  // Comedia & Familia
  { q: 'pelicula completa en español latino comedia', genre: 'comedia' },
  { q: 'comedia romantica pelicula completa español latino', genre: 'comedia' },
  { q: 'pelicula romantica completa en español latino', genre: 'comedia' },
  { q: 'pelicula familiar completa en español latino', genre: 'comedia' },
  { q: 'pelicula comedia española completa', genre: 'comedia' },
  { q: 'pelicula comedia mexicana completa', genre: 'comedia' },
  { q: 'pelicula animada completa en español latino', genre: 'comedia' },
  // Cine Arte / Europeo / Mundial subtitulado
  { q: 'cine italiano pelicula completa subtitulada español', genre: 'cine-mundo' },
  { q: 'cine frances pelicula completa subtitulada español', genre: 'cine-mundo' },
  { q: 'cine europeo pelicula completa español', genre: 'cine-mundo' },
  { q: 'cine independiente pelicula completa español', genre: 'cine-mundo' },
  { q: 'pelicula premiada completa en español', genre: 'cine-mundo' },
  { q: 'pelicula completa gratis en español', genre: 'cine-mundo' },
  { q: 'pelicula completa hd español latino', genre: 'cine-mundo' },
  { q: 'pelicula completa castellano', genre: 'cine-mundo' },
  { q: 'largometraje completo español', genre: 'cine-mundo' },
  { q: 'pelicula completa 2023 español latino', genre: 'drama' },
  { q: 'pelicula completa 2024 español latino', genre: 'suspenso-accion' },
  { q: 'pelicula completa 2025 español latino', genre: 'comedia' },
  { q: 'pelicula completa 2022 español latino', genre: 'drama' },
  { q: 'pelicula completa 2021 español latino', genre: 'suspenso-accion' },
  { q: 'pelicula completa 2020 español latino', genre: 'comedia' },
  { q: 'pelicula completa 2019 español latino', genre: 'drama' },
  { q: 'pelicula de suspenso psicologico completa español', genre: 'suspenso-accion' },
  { q: 'pelicula de intriga completa en español', genre: 'suspenso-accion' },
  { q: 'pelicula de detectives completa español', genre: 'suspenso-accion' },
  { q: 'pelicula de gangsters completa español', genre: 'clasicos' },
  { q: 'pelicula de espias completa español latino', genre: 'suspenso-accion' },
  { q: 'pelicula de deportes completa español latino', genre: 'drama' },
  { q: 'pelicula de boxeo completa español latino', genre: 'drama' },
  { q: 'pelicula musical completa en español', genre: 'clasicos' },
  { q: 'pelicula infantil completa en español latino', genre: 'comedia' },
  { q: 'pelicula cristiana completa en español latino', genre: 'drama' },
  { q: 'pelicula biblica completa en español latino', genre: 'clasicos' },
  { q: 'pelicula de epoca completa en español', genre: 'clasicos' },
  { q: 'pelicula de romanos completa en español', genre: 'clasicos' },
  { q: 'pelicula de piratas completa en español', genre: 'clasicos' },
  { q: 'pelicula de supervivencia completa español latino', genre: 'suspenso-accion' },
  { q: 'pelicula de desastres completa español latino', genre: 'suspenso-accion' },
  { q: 'pelicula coreana completa español latino', genre: 'cine-mundo' },
  { q: 'pelicula japonesa completa subtitulada español', genre: 'cine-mundo' },
  { q: 'pelicula rusa completa subtitulada español', genre: 'cine-mundo' },
  { q: 'pelicula alemana completa subtitulada español', genre: 'cine-mundo' },
  { q: 'cine uruguayo pelicula completa', genre: 'cine-argentino' },
  { q: 'cine cubano pelicula completa', genre: 'cine-mundo' },
  { q: 'cine venezolano pelicula completa', genre: 'cine-mundo' },
  { q: 'pelicula de comedia dramatica completa español', genre: 'comedia' }
];

const NOISE_RE =
  /\b(tr[aá]iler|teaser|resumen|en 10 minutos|en 15 minutos|explicada|final explicado|reacci[oó]n|podcast|entrevista|gameplay|walkthrough|audiolibro|full album|mix \d+|m[uú]sica para|documental completo|cap[ií]tulo \d+|episodio \d+|novela cap[ií]tulo|telenovela|partido completo|en vivo|live stream|top 10|mejores escenas|escena eliminada|making of)\b/i;

function parseDurationSec(txt) {
  if (!txt || typeof txt !== 'string') return 0;
  const parts = txt.trim().split(':').map((n) => parseInt(n, 10));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function collectVideoRenderers(node, out) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectVideoRenderers(item, out);
    return;
  }
  if (node.videoRenderer && typeof node.videoRenderer === 'object') {
    out.push(node.videoRenderer);
  }
  for (const val of Object.values(node)) {
    if (val && typeof val === 'object') collectVideoRenderers(val, out);
  }
}

async function searchYouTubeLong(query) {
  const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB',
          clientVersion: '2.20250301.00.00',
          hl: 'es',
          gl: 'AR'
        }
      },
      query,
      // EgIYAg%3D%3D = videos > 20 min en YouTube Search
      params: 'EgIYAg=='
    })
  });
  if (!res.ok) return [];
  const data = await res.json();
  const renderers = [];
  collectVideoRenderers(data, renderers);
  return renderers;
}

function sqlEsc(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

async function main() {
  const byId = new Map();
  for (const { q, genre } of QUERIES) {
    if (byId.size >= TARGET_NEW) break;
    try {
      const renderers = await searchYouTubeLong(q);
      for (const vr of renderers) {
        const videoId = String(vr.videoId || '').trim();
        if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) continue;
        if (byId.has(videoId)) continue;

        const title =
          vr.title?.runs?.map((r) => r.text).join('') ||
          vr.title?.simpleText ||
          '';
        const cleanTitle = title.trim().slice(0, 180);
        if (cleanTitle.length < 4 || NOISE_RE.test(cleanTitle)) continue;

        const durTxt =
          vr.lengthText?.simpleText ||
          vr.lengthText?.runs?.map((r) => r.text).join('') ||
          '';
        const durSec = parseDurationSec(durTxt);
        // Solo largometrajes reales (>= 45 minutos y <= 4 horas)
        if (durSec < 2700 || durSec > 14400) continue;

        const creator =
          vr.ownerText?.runs?.[0]?.text ||
          vr.longBylineText?.runs?.[0]?.text ||
          'Cine en Español';

        byId.set(videoId, {
          videoId,
          title: cleanTitle,
          creator: creator.trim().slice(0, 100),
          durTxt: durTxt.trim().slice(0, 16),
          durSec,
          genre
        });
      }
      process.stdout.write(`[${byId.size}/${TARGET_NEW}] ${q}\n`);
    } catch (err) {
      process.stderr.write(`WARN ${q}: ${err?.message || err}\n`);
    }
    await new Promise((r) => setTimeout(r, 180));
  }

  const movies = Array.from(byId.values());
  const outDir = path.resolve(
    'C:/Users/Eduardo/.gemini/antigravity/brain/a6772816-1d47-402c-a486-aa0426489896/scratch'
  );
  fs.mkdirSync(outDir, { recursive: true });

  // Partir en lotes de 250 filas SQL para inserción limpia en Supabase
  const BATCH_SIZE = 250;
  const batchFiles = [];
  for (let i = 0; i < movies.length; i += BATCH_SIZE) {
    const slice = movies.slice(i, i + BATCH_SIZE);
    const valuesSql = slice
      .map((m) => {
        const url = `https://www.youtube.com/watch?v=${m.videoId}`;
        const thumb = `https://i.ytimg.com/vi/${m.videoId}/hqdefault.jpg`;
        const embed = `https://www.youtube.com/embed/${m.videoId}`;
        const tagsArr = `ARRAY['pelicula','pelicula-espanol','cine',${sqlEsc(m.genre)},'atlas-pointer-compact']::text[]`;
        return `(${sqlEsc(m.videoId)},${sqlEsc(url)},${sqlEsc(m.title)},${sqlEsc(thumb)},'youtube',${sqlEsc(m.durTxt)},${tagsArr},${sqlEsc(m.videoId)},${sqlEsc(m.creator)},${sqlEsc(url)},${sqlEsc(embed)},${sqlEsc(thumb)},${m.durSec},'es','active',true,true,'atlas-spanish-movies-v1','longform')`;
      })
      .join(',\n');

    const sql = `INSERT INTO public.youapp_index (
  video_id, url, title, thumbnail, provider, duration_text, tags,
  provider_content_id, creator_name, canonical_url, embed_url, thumbnail_url,
  duration_seconds, language, content_state, embeddable, source_verified, source, content_format
) VALUES
${valuesSql}
ON CONFLICT (provider, provider_content_id) WHERE (provider_content_id IS NOT NULL) DO UPDATE
SET tags = CASE
  WHEN NOT (public.youapp_index.tags @> ARRAY['pelicula-espanol']::text[])
  THEN array_cat(COALESCE(public.youapp_index.tags, ARRAY[]::text[]), ARRAY['pelicula','pelicula-espanol',EXCLUDED.tags[4]]::text[])
  ELSE public.youapp_index.tags
END,
content_format = 'longform';\n`;

    const filePath = path.join(outDir, `spanish_movies_batch_${Math.floor(i / BATCH_SIZE) + 1}.sql`);
    fs.writeFileSync(filePath, sql, 'utf8');
    batchFiles.push(filePath);
  }

  console.log(
    JSON.stringify({
      collectedTotal: movies.length,
      batches: batchFiles.length,
      batchFiles
    })
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
