// Indexador + Auditor 5 Compuertas Oleada 2 (US$ 0 · 0 cuota API · 0 descargas de medios)
// Metas: +500 Terror, +300 Biográficas, +200 Más Actuales, +1.000 Variadas en Español (duración 65-210 min + oEmbed HTTP 200)
import fs from 'node:fs';
import path from 'node:path';

const SCRATCH_DIR =
  'C:/Users/Eduardo/.gemini/antigravity/brain/a6772816-1d47-402c-a486-aa0426489896/scratch';
const EXISTING_FILE = path.join(SCRATCH_DIR, 'spanish_movies_raw.json');

const BUCKETS = [
  {
    name: 'terror',
    target: 500,
    genreTag: 'terror',
    queries: [
      'pelicula de terror completa en español latino',
      'pelicula de miedo completa en español latino',
      'pelicula de horror completa en español',
      'pelicula terror paranormal completa español latino',
      'pelicula exorcismo completa en español latino',
      'pelicula zombies completa en español latino',
      'pelicula fantasmas completa en español latino',
      'pelicula terror psicologico completa español',
      'pelicula slasher completa en español latino',
      'pelicula terror clasico completa español',
      'pelicula vampiros completa en español latino',
      'pelicula brujas completa en español latino',
      'pelicula casa embrujada completa español latino',
      'pelicula terror argentino completa',
      'pelicula terror mexicano completa',
      'pelicula terror español completa',
      'pelicula terror asiatico completa español latino',
      'pelicula terror coreano completa español',
      'pelicula terror 2024 completa español latino',
      'pelicula terror 2023 completa español latino',
      'pelicula terror 2025 completa español latino',
      'pelicula terror 2022 completa español latino',
      'pelicula terror 2021 completa español latino',
      'pelicula terror sobrenatural completa español',
      'pelicula monstruos completa en español latino',
      'pelicula posesion demoniaca completa español',
      'pelicula terror bosque cabaña completa español',
      'pelicula terror suspenso completa castellano',
      'cine de terror completo en español',
      'largometraje terror completo español'
    ]
  },
  {
    name: 'biograficas',
    target: 300,
    genreTag: 'biograficas',
    queries: [
      'pelicula biografica completa en español latino',
      'pelicula biografica completa en español',
      'biopic pelicula completa en español',
      'pelicula basada en hechos reales completa español latino',
      'pelicula historia real completa en español latino',
      'pelicula vida de completa en español',
      'pelicula biografica historica completa español',
      'pelicula biografica musica cantante completa español',
      'pelicula biografica pintor artista completa español',
      'pelicula biografica cientifico completa español',
      'pelicula biografica escritor completa español',
      'pelicula biografica presidente politico completa español',
      'pelicula biografica deportista completa español',
      'pelicula vida de santos completa en español',
      'pelicula biografica argentina completa',
      'pelicula biografica mexicana completa',
      'pelicula biografica española completa',
      'pelicula inspirada en hechos reales completa español',
      'pelicula drama biografico completo español',
      'pelicula personajes historicos completa español'
    ]
  },
  {
    name: 'actuales',
    target: 200,
    genreTag: 'actuales',
    queries: [
      'pelicula completa 2025 español latino',
      'pelicula completa 2026 español latino',
      'pelicula completa 2024 español latino estreno',
      'estreno 2025 pelicula completa español latino',
      'estreno 2024 pelicula completa español latino',
      'pelicula nueva 2025 completa español latino',
      'pelicula nueva 2024 completa español latino',
      'pelicula accion 2025 completa español latino',
      'pelicula drama 2025 completa español latino',
      'pelicula suspenso 2025 completa español latino',
      'pelicula comedia 2025 completa español latino',
      'pelicula accion 2024 completa español latino',
      'pelicula drama 2024 completa español latino',
      'pelicula suspenso 2024 completa español latino',
      'pelicula estreno 2023 completa español latino'
    ]
  },
  {
    name: 'variadas',
    target: 1000,
    genreTag: null,
    queries: [
      { q: 'pelicula drama completa español latino hd', g: 'drama' },
      { q: 'pelicula suspenso completa español latino hd', g: 'suspenso-accion' },
      { q: 'pelicula accion completa español latino hd', g: 'suspenso-accion' },
      { q: 'pelicula comedia completa español latino hd', g: 'comedia' },
      { q: 'pelicula romantica completa español latino hd', g: 'comedia' },
      { q: 'pelicula policial completa español latino hd', g: 'suspenso-accion' },
      { q: 'pelicula ciencia ficcion completa español hd', g: 'suspenso-accion' },
      { q: 'pelicula aventuras completa español latino hd', g: 'suspenso-accion' },
      { q: 'pelicula guerra completa español latino hd', g: 'drama' },
      { q: 'pelicula western completa español latino hd', g: 'clasicos' },
      { q: 'pelicula cine clasico completa español hd', g: 'clasicos' },
      { q: 'pelicula cine negro completa español latino', g: 'clasicos' },
      { q: 'pelicula cine argentino completa hd', g: 'cine-argentino' },
      { q: 'cine argentino años 80 90 pelicula completa', g: 'cine-argentino' },
      { q: 'cine argentino años 70 pelicula completa', g: 'cine-argentino' },
      { q: 'pelicula argentina premiada completa', g: 'cine-argentino' },
      { q: 'cine español pelicula completa gratis', g: 'cine-mundo' },
      { q: 'cine mexicano clasico pelicula completa', g: 'clasicos' },
      { q: 'cine italiano clasico pelicula completa español', g: 'cine-mundo' },
      { q: 'cine frances pelicula completa español', g: 'cine-mundo' },
      { q: 'cine britanico pelicula completa español', g: 'cine-mundo' },
      { q: 'cine nordico pelicula completa subtitulada español', g: 'cine-mundo' },
      { q: 'cine japones pelicula completa español', g: 'cine-mundo' },
      { q: 'cine brasileño pelicula completa español', g: 'cine-mundo' },
      { q: 'pelicula familiar completa español hd', g: 'comedia' },
      { q: 'pelicula comedia romantica completa español hd', g: 'comedia' },
      { q: 'pelicula drama judicial abogados completa español', g: 'drama' },
      { q: 'pelicula drama familiar completa español latino', g: 'drama' },
      { q: 'pelicula drama social completa español', g: 'drama' },
      { q: 'pelicula thriller psicologico completa español hd', g: 'suspenso-accion' },
      { q: 'pelicula crimen mafia completa español latino', g: 'suspenso-accion' },
      { q: 'pelicula robo atraco completa español latino', g: 'suspenso-accion' },
      { q: 'pelicula venganza accion completa español latino', g: 'suspenso-accion' },
      { q: 'pelicula espionaje completa español latino', g: 'suspenso-accion' },
      { q: 'pelicula submarinos barcos guerra completa español', g: 'drama' },
      { q: 'pelicula aviacion pilotos completa español latino', g: 'suspenso-accion' },
      { q: 'pelicula supervivencia montaña mar completa español', g: 'suspenso-accion' },
      { q: 'pelicula apocalipsis fin del mundo completa español', g: 'suspenso-accion' },
      { q: 'pelicula fantasia magia completa español latino', g: 'comedia' },
      { q: 'pelicula medieval caballeros completa español', g: 'clasicos' },
      { q: 'pelicula epica historica completa español', g: 'clasicos' },
      { q: 'pelicula musica jazz rock completa español', g: 'drama' },
      { q: 'pelicula comedia enredos completa español', g: 'comedia' },
      { q: 'pelicula comedia negra completa español', g: 'comedia' },
      { q: 'pelicula misterio asesinato completa español', g: 'suspenso-accion' },
      { q: 'pelicula detective investigacion completa español', g: 'suspenso-accion' },
      { q: 'pelicula carcel prision fuga completa español', g: 'suspenso-accion' },
      { q: 'pelicula artes marciales kung fu completa español', g: 'suspenso-accion' },
      { q: 'pelicula samurai completa español', g: 'cine-mundo' },
      { q: 'pelicula independiente festival completa español', g: 'cine-mundo' }
    ]
  }
];

const STRICT_REJECT_RE =
  /\b(tr[aá]iler|teaser|resumen|explicada|final explicado|reacci[oó]n|podcast|entrevista|gameplay|walkthrough|audiolibro|full album|mix \d+|m[uú]sica para|documental|cap[ií]tulo\s*\d|episodio\s*\d|temporada\s*\d|telenovela|novela completa|serie completa|marat[oó]n|compilaci[oó]n|recopilaci[oó]n|predicaci[oó]n|serm[oó]n|testimonio|conferencia|charla|clase completa|curso completo|en vivo|live stream|24\/7|top 10|mejores escenas|making of|detr[aá]s de c[aá]maras|no creer[aá]s|impactante|llorar[aá]s|te har[aá] llorar|lo que pas[oó]|mira lo que|se veng[oó]|humill[oó]|millonario|multimillonario|suegra|infiel|engañ[oó]|abandon[oó] a su)\b/i;

const NON_LATIN_RE = /[\u0400-\u04FF\u0600-\u06FF\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;

function parseDurationSec(txt) {
  if (!txt || typeof txt !== 'string') return 0;
  const parts = txt.trim().split(':').map((n) => parseInt(n, 10));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function isAllCapsClickbait(title) {
  const letters = title.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '');
  if (letters.length < 18) return false;
  const upper = letters.replace(/[^A-ZÁÉÍÓÚÑ]/g, '').length;
  return upper / letters.length > 0.92 && /[!?¡¿]/.test(title);
}

function collectRenderersAndToken(node, renderers, tokens) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectRenderersAndToken(item, renderers, tokens);
    return;
  }
  if (node.videoRenderer && typeof node.videoRenderer === 'object') {
    renderers.push(node.videoRenderer);
  }
  if (node.continuationCommand?.token && typeof node.continuationCommand.token === 'string') {
    tokens.push(node.continuationCommand.token);
  }
  for (const val of Object.values(node)) {
    if (val && typeof val === 'object') collectRenderersAndToken(val, renderers, tokens);
  }
}

async function searchYouTubeLongPages(query, maxPages = 2) {
  const all = [];
  let continuation = null;
  for (let page = 0; page < maxPages; page++) {
    const body = continuation
      ? {
          context: {
            client: { clientName: 'WEB', clientVersion: '2.20250301.00.00', hl: 'es', gl: 'AR' }
          },
          continuation
        }
      : {
          context: {
            client: { clientName: 'WEB', clientVersion: '2.20250301.00.00', hl: 'es', gl: 'AR' }
          },
          query,
          params: 'EgIYAg=='
        };
    const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify(body)
    });
    if (!res.ok) break;
    const data = await res.json();
    const renderers = [];
    const tokens = [];
    collectRenderersAndToken(data, renderers, tokens);
    all.push(...renderers);
    continuation = tokens[0] || null;
    if (!continuation) break;
    await new Promise((r) => setTimeout(r, 120));
  }
  return all;
}

async function checkOEmbedOk(videoId) {
  try {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
    });
    return res.ok;
  } catch {
    return false;
  }
}

function loadExistingIds() {
  const set = new Set();
  if (!fs.existsSync(EXISTING_FILE)) return set;
  try {
    const buf = fs.readFileSync(EXISTING_FILE);
    const rawText =
      buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe
        ? buf.toString('utf16le')
        : buf.toString('utf8');
    const jsonStart = rawText.indexOf('{');
    const jsonEnd = rawText.lastIndexOf('}');
    const parsed = JSON.parse(rawText.slice(jsonStart, jsonEnd + 1));
    for (const r of parsed?.rows || []) {
      if (r?.video_id) set.add(String(r.video_id));
    }
  } catch {
    // ignore
  }
  return set;
}

function sqlEsc(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

async function main() {
  const existingIds = loadExistingIds();
  const globalSeen = new Set(existingIds);
  const collectedAll = [];
  const bucketTotals = {};

  for (const bucket of BUCKETS) {
    const bucketCandidates = [];
    for (const entry of bucket.queries) {
      if (bucketCandidates.length >= Math.ceil(bucket.target * 1.12)) break;
      const q = typeof entry === 'string' ? entry : entry.q;
      const genre = typeof entry === 'string' ? bucket.genreTag : entry.g;
      try {
        const renderers = await searchYouTubeLongPages(q, 2);
        for (const vr of renderers) {
          const videoId = String(vr.videoId || '').trim();
          if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) continue;
          if (globalSeen.has(videoId)) continue;

          const title = (
            vr.title?.runs?.map((r) => r.text).join('') ||
            vr.title?.simpleText ||
            ''
          )
            .trim()
            .slice(0, 180);
          if (title.length < 4) continue;

          const durTxt = (
            vr.lengthText?.simpleText ||
            vr.lengthText?.runs?.map((r) => r.text).join('') ||
            ''
          ).trim();
          const durSec = parseDurationSec(durTxt);
          // Compuerta 2: 65 min a 210 min
          if (durSec < 3900 || durSec > 12600) continue;

          const creator = (
            vr.ownerText?.runs?.[0]?.text ||
            vr.longBylineText?.runs?.[0]?.text ||
            'Cine en Español'
          )
            .trim()
            .slice(0, 100);

          const hay = `${title} ${creator}`;
          // Compuerta 3 y 4
          if (NON_LATIN_RE.test(hay)) continue;
          if (STRICT_REJECT_RE.test(hay) || isAllCapsClickbait(title)) continue;

          globalSeen.add(videoId);
          bucketCandidates.push({
            videoId,
            title,
            creator,
            durTxt: durTxt.slice(0, 16),
            durSec,
            genre,
            bucket: bucket.name
          });
        }
      } catch {
        // continue
      }
      await new Promise((r) => setTimeout(r, 120));
    }

    // Compuerta 1: Verificar oEmbed HTTP 200 en lotes paralelos de 30
    const verifiedBucket = [];
    for (let i = 0; i < bucketCandidates.length && verifiedBucket.length < bucket.target; i += 30) {
      const chunk = bucketCandidates.slice(i, i + 30);
      const checks = await Promise.all(
        chunk.map(async (m) => ({ m, ok: await checkOEmbedOk(m.videoId) }))
      );
      for (const { m, ok } of checks) {
        if (ok && verifiedBucket.length < bucket.target) {
          verifiedBucket.push(m);
        }
      }
    }

    bucketTotals[bucket.name] = verifiedBucket.length;
    collectedAll.push(...verifiedBucket);
    process.stdout.write(
      `BUCKET ${bucket.name}: ${verifiedBucket.length}/${bucket.target} verified (candidates=${bucketCandidates.length})\n`
    );
  }

  // Escribir lotes SQL de 250 filas
  fs.mkdirSync(SCRATCH_DIR, { recursive: true });
  const BATCH_SIZE = 250;
  const batchFiles = [];
  for (let i = 0; i < collectedAll.length; i += BATCH_SIZE) {
    const slice = collectedAll.slice(i, i + BATCH_SIZE);
    const valuesSql = slice
      .map((m) => {
        const url = `https://www.youtube.com/watch?v=${m.videoId}`;
        const thumb = `https://i.ytimg.com/vi/${m.videoId}/hqdefault.jpg`;
        const embed = `https://www.youtube.com/embed/${m.videoId}`;
        const tagsArr = `ARRAY['pelicula','pelicula-espanol','pelicula-verificada','cine',${sqlEsc(
          m.genre
        )},'atlas-pointer-compact']::text[]`;
        return `(${sqlEsc(m.videoId)},${sqlEsc(url)},${sqlEsc(m.title)},${sqlEsc(
          thumb
        )},'youtube',${sqlEsc(m.durTxt)},${tagsArr},${sqlEsc(m.videoId)},${sqlEsc(
          m.creator
        )},${sqlEsc(url)},${sqlEsc(embed)},${sqlEsc(
          thumb
        )},${m.durSec},'es','active',true,true,'atlas-spanish-movies-v2','longform')`;
      })
      .join(',\n');

    const sql = `INSERT INTO public.youapp_index (
  video_id, url, title, thumbnail, provider, duration_text, tags,
  provider_content_id, creator_name, canonical_url, embed_url, thumbnail_url,
  duration_seconds, language, content_state, embeddable, source_verified, source, content_format
) VALUES
${valuesSql}
ON CONFLICT (provider, provider_content_id) WHERE (provider_content_id IS NOT NULL) DO UPDATE
SET tags = ARRAY(SELECT DISTINCT unnest(array_cat(COALESCE(public.youapp_index.tags, ARRAY[]::text[]), EXCLUDED.tags))),
    embeddable = true,
    source_verified = true,
    content_format = 'longform';\n`;

    const filePath = path.join(SCRATCH_DIR, `wave2_movies_batch_${Math.floor(i / BATCH_SIZE) + 1}.sql`);
    fs.writeFileSync(filePath, sql, 'utf8');
    batchFiles.push(filePath);
  }

  console.log(
    JSON.stringify({
      totalNewVerified: collectedAll.length,
      bucketTotals,
      batches: batchFiles.length
    })
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
