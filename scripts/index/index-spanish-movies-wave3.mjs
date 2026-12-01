// Indexador + Auditor 5 Compuertas Oleada 3 — Popurrí Mezclado (+2.000 Películas Completas en Español)
// US$ 0 · 0 cuota API · 0 descargas de medios · oEmbed HTTP 200 + 65-210 min + anti-clickbait
import fs from 'node:fs';
import path from 'node:path';

const SCRATCH_DIR =
  'C:/Users/Eduardo/.gemini/antigravity/brain/a6772816-1d47-402c-a486-aa0426489896/scratch';
const EXISTING_FILE = path.join(SCRATCH_DIR, 'existing_verified_ids.json');
const TARGET_NEW = 2000;

const MIXED_QUERIES = [
  // Cine Argentino y Rioplatense
  { q: 'pelicula argentina completa gratis', g: 'cine-argentino' },
  { q: 'cine argentino clasico completo hd', g: 'cine-argentino' },
  { q: 'pelicula argentina años 60 70 80 completa', g: 'cine-argentino' },
  { q: 'pelicula argentina años 90 2000 completa', g: 'cine-argentino' },
  { q: 'cine argentino comedia clasica completa', g: 'cine-argentino' },
  { q: 'cine argentino policial drama completo', g: 'cine-argentino' },
  { q: 'pelicula argentina darín brandoni luppi completa', g: 'cine-argentino' },
  { q: 'pelicula argentina francella olmedo porcel completa', g: 'cine-argentino' },
  { q: 'cine uruguayo paraguayo pelicula completa', g: 'cine-argentino' },
  // Cine Clásico y Hollywood en Español
  { q: 'pelicula clasica hollywood completa español latino', g: 'clasicos' },
  { q: 'pelicula años 50 completa en español', g: 'clasicos' },
  { q: 'pelicula años 60 completa en español', g: 'clasicos' },
  { q: 'pelicula años 70 completa en español latino', g: 'clasicos' },
  { q: 'pelicula años 80 completa en español latino', g: 'clasicos' },
  { q: 'pelicula años 90 completa en español latino', g: 'clasicos' },
  { q: 'cine clasico oro pelicula completa castellano', g: 'clasicos' },
  { q: 'pelicula hitchcock suspenso clasico español', g: 'clasicos' },
  { q: 'western spaghetti pelicula completa español', g: 'clasicos' },
  { q: 'pelicula vaqueros pistoleros completa español', g: 'clasicos' },
  { q: 'pelicula cine mudo clasico completo', g: 'clasicos' },
  { q: 'cine de oro mexico pedro infante cantinflas completa', g: 'clasicos' },
  { q: 'pelicula aventuras clasica completa español', g: 'clasicos' },
  { q: 'pelicula romanos gladiadores completa español', g: 'clasicos' },
  { q: 'pelicula piratas corsarios completa español', g: 'clasicos' },
  // Drama
  { q: 'pelicula drama completa español latino 1080p', g: 'drama' },
  { q: 'pelicula drama profundo completa español', g: 'drama' },
  { q: 'pelicula drama romantico completa español latino', g: 'drama' },
  { q: 'pelicula drama medico hospital completa español', g: 'drama' },
  { q: 'pelicula drama psicologico completa español', g: 'drama' },
  { q: 'pelicula drama guerra mundial completa español', g: 'drama' },
  { q: 'pelicula segunda guerra mundial completa español latino', g: 'drama' },
  { q: 'pelicula guerra vietnam completa español latino', g: 'drama' },
  { q: 'pelicula drama prision carcel completa español', g: 'drama' },
  { q: 'pelicula superacion personal completa español latino', g: 'drama' },
  { q: 'pelicula drama escuela profesores completa español', g: 'drama' },
  { q: 'pelicula drama familia hijos completa español', g: 'drama' },
  { q: 'pelicula drama rural campo completa español', g: 'drama' },
  { q: 'pelicula drama periodismo completa español', g: 'drama' },
  { q: 'pelicula drama musica orquesta completa español', g: 'drama' },
  // Suspenso, Policial y Acción
  { q: 'pelicula accion completa español latino 1080p', g: 'suspenso-accion' },
  { q: 'pelicula suspenso completa español latino 1080p', g: 'suspenso-accion' },
  { q: 'pelicula policias ladrones completa español latino', g: 'suspenso-accion' },
  { q: 'pelicula francotirador militar completa español latino', g: 'suspenso-accion' },
  { q: 'pelicula comando fuerzas especiales completa español', g: 'suspenso-accion' },
  { q: 'pelicula persecucion autos accion completa español', g: 'suspenso-accion' },
  { q: 'pelicula secuestro rescate completa español latino', g: 'suspenso-accion' },
  { q: 'pelicula asesino serial thriller completa español', g: 'suspenso-accion' },
  { q: 'pelicula misterio desaparicion completa español', g: 'suspenso-accion' },
  { q: 'pelicula conspiracion espionaje completa español', g: 'suspenso-accion' },
  { q: 'pelicula ciencia ficcion espacio naves completa español', g: 'suspenso-accion' },
  { q: 'pelicula ciencia ficcion robots futuro completa español', g: 'suspenso-accion' },
  { q: 'pelicula ciencia ficcion viajes tiempo completa español', g: 'suspenso-accion' },
  { q: 'pelicula ciencia ficcion extraterrestres completa español', g: 'suspenso-accion' },
  { q: 'pelicula catastrofe terremoto tsunami completa español', g: 'suspenso-accion' },
  { q: 'pelicula supervivencia isla selva completa español', g: 'suspenso-accion' },
  { q: 'pelicula artes marciales karate completa español', g: 'suspenso-accion' },
  { q: 'pelicula ninja accion completa español latino', g: 'suspenso-accion' },
  { q: 'pelicula boxeador pelea accion completa español', g: 'suspenso-accion' },
  { q: 'pelicula narcotrafico cartel accion completa español', g: 'suspenso-accion' },
  // Comedia y Familia
  { q: 'pelicula comedia completa español latino 1080p', g: 'comedia' },
  { q: 'pelicula comedia divertida completa español latino', g: 'comedia' },
  { q: 'pelicula comedia romantica completa castellano', g: 'comedia' },
  { q: 'pelicula amor romance completa español latino', g: 'comedia' },
  { q: 'pelicula comedia familiar completa español latino', g: 'comedia' },
  { q: 'pelicula comedia amigos viaje completa español', g: 'comedia' },
  { q: 'pelicula comedia boda pareja completa español', g: 'comedia' },
  { q: 'pelicula comedia oficina trabajo completa español', g: 'comedia' },
  { q: 'pelicula comedia vacaciones completa español latino', g: 'comedia' },
  { q: 'pelicula comedia navideña completa español latino', g: 'comedia' },
  { q: 'pelicula perros mascotas familiar completa español', g: 'comedia' },
  { q: 'pelicula animacion aventura completa español latino', g: 'comedia' },
  { q: 'pelicula fantasia dragones completa español latino', g: 'comedia' },
  { q: 'pelicula comedia francesa completa español', g: 'comedia' },
  { q: 'pelicula comedia italiana completa español', g: 'comedia' },
  // Terror
  { q: 'pelicula terror completa español latino 1080p', g: 'terror' },
  { q: 'pelicula horror suspenso completa castellano', g: 'terror' },
  { q: 'pelicula terror cementerio maldicion completa español', g: 'terror' },
  { q: 'pelicula terror hospital manicomio completa español', g: 'terror' },
  { q: 'pelicula terror muñeco ritual completa español', g: 'terror' },
  { q: 'pelicula terror apocalipsis zombie completa español', g: 'terror' },
  { q: 'pelicula terror psicopata completa español latino', g: 'terror' },
  { q: 'pelicula terror ovni abduccion completa español', g: 'terror' },
  // Biográficas e Históricas
  { q: 'pelicula biografica completa castellano', g: 'biograficas' },
  { q: 'pelicula historica medieval completa español latino', g: 'biograficas' },
  { q: 'pelicula historica revolucion independencia completa español', g: 'biograficas' },
  { q: 'pelicula vida pintor musico completa español', g: 'biograficas' },
  { q: 'pelicula historia real superacion completa español', g: 'biograficas' },
  { q: 'pelicula historia real crimen completa español', g: 'biograficas' },
  // Más Actuales
  { q: 'pelicula completa 2024 audio latino hd', g: 'actuales' },
  { q: 'pelicula completa 2025 audio latino hd', g: 'actuales' },
  { q: 'pelicula completa 2023 audio latino hd', g: 'actuales' },
  { q: 'pelicula estreno 2024 completa castellano', g: 'actuales' },
  { q: 'pelicula estreno 2025 completa castellano', g: 'actuales' },
  // Cine del Mundo
  { q: 'cine español pelicula completa hd', g: 'cine-mundo' },
  { q: 'cine mexicano pelicula completa hd', g: 'cine-mundo' },
  { q: 'cine colombiano pelicula completa hd', g: 'cine-mundo' },
  { q: 'cine chileno pelicula completa hd', g: 'cine-mundo' },
  { q: 'cine peruano ecuatoriano pelicula completa', g: 'cine-mundo' },
  { q: 'cine italiano neorrealismo pelicula completa español', g: 'cine-mundo' },
  { q: 'cine frances nouvelle vague pelicula completa español', g: 'cine-mundo' },
  { q: 'cine aleman pelicula completa español', g: 'cine-mundo' },
  { q: 'cine ingles britanico pelicula completa español', g: 'cine-mundo' },
  { q: 'cine sueco danes pelicula completa subtitulada español', g: 'cine-mundo' },
  { q: 'cine polaco checo pelicula completa subtitulada español', g: 'cine-mundo' },
  { q: 'cine irani pelicula completa subtitulada español', g: 'cine-mundo' },
  { q: 'cine japones kurosawa ozu pelicula completa español', g: 'cine-mundo' },
  { q: 'cine coreano thriller drama pelicula completa español', g: 'cine-mundo' },
  { q: 'cine ruso tarkovsky pelicula completa subtitulada español', g: 'cine-mundo' },
  { q: 'cine canadiense australiano pelicula completa español', g: 'cine-mundo' },
  { q: 'cine portugues brasileño pelicula completa español', g: 'cine-mundo' },
  { q: 'cine independiente premiado pelicula completa español', g: 'cine-mundo' },
  { q: 'pelicula festival cannes venecia completa español', g: 'cine-mundo' },
  { q: 'pelicula cine arte completa subtitulada español', g: 'cine-mundo' }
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
    await new Promise((r) => setTimeout(r, 110));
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
  const candidates = [];
  process.stdout.write(`Loaded ${existingIds.size} existing movie IDs to skip.\n`);

  for (let qi = 0; qi < MIXED_QUERIES.length; qi++) {
    if (candidates.length >= Math.ceil(TARGET_NEW * 1.12)) break;
    const { q, g } = MIXED_QUERIES[qi];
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
        if (durSec < 3900 || durSec > 12600) continue;

        const creator = (
          vr.ownerText?.runs?.[0]?.text ||
          vr.longBylineText?.runs?.[0]?.text ||
          'Cine en Español'
        )
          .trim()
          .slice(0, 100);

        const hay = `${title} ${creator}`;
        if (NON_LATIN_RE.test(hay)) continue;
        if (STRICT_REJECT_RE.test(hay) || isAllCapsClickbait(title)) continue;

        globalSeen.add(videoId);
        candidates.push({
          videoId,
          title,
          creator,
          durTxt: durTxt.slice(0, 16),
          durSec,
          genre: g
        });
      }
      if ((qi + 1) % 15 === 0 || candidates.length >= TARGET_NEW) {
        process.stdout.write(`[query ${qi + 1}/${MIXED_QUERIES.length}] candidates=${candidates.length}\n`);
      }
    } catch {
      // continue
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  // Compuerta 1: Verificar oEmbed HTTP 200 en lotes paralelos de 35
  const verified = [];
  const genreTotals = {};
  for (let i = 0; i < candidates.length && verified.length < TARGET_NEW; i += 35) {
    const chunk = candidates.slice(i, i + 35);
    const checks = await Promise.all(
      chunk.map(async (m) => ({ m, ok: await checkOEmbedOk(m.videoId) }))
    );
    for (const { m, ok } of checks) {
      if (ok && verified.length < TARGET_NEW) {
        verified.push(m);
        genreTotals[m.genre] = (genreTotals[m.genre] || 0) + 1;
      }
    }
  }

  fs.mkdirSync(SCRATCH_DIR, { recursive: true });
  const BATCH_SIZE = 250;
  const batchFiles = [];
  for (let i = 0; i < verified.length; i += BATCH_SIZE) {
    const slice = verified.slice(i, i + BATCH_SIZE);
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
        )},${m.durSec},'es','active',true,true,'atlas-spanish-movies-v3','longform')`;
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

    const filePath = path.join(SCRATCH_DIR, `wave3_movies_batch_${Math.floor(i / BATCH_SIZE) + 1}.sql`);
    fs.writeFileSync(filePath, sql, 'utf8');
    batchFiles.push(filePath);
  }

  console.log(
    JSON.stringify({
      candidatesCollected: candidates.length,
      totalNewVerified: verified.length,
      genreTotals,
      batches: batchFiles.length
    })
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
