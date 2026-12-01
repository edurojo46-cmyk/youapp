// Auditor Automático de 5 Compuertas para Películas Completas en Español (US$ 0)
// Verifica: (1) oEmbed HTTP 200 real, (2) duración 65-210 min, (3) anti-basura/clickbait/series, (4) idioma/escritura limpia.
import fs from 'node:fs';
import path from 'node:path';

const SCRATCH_DIR =
  'C:/Users/Eduardo/.gemini/antigravity/brain/a6772816-1d47-402c-a486-aa0426489896/scratch';
const RAW_FILE = path.join(SCRATCH_DIR, 'spanish_movies_raw.json');

const STRICT_REJECT_RE =
  /\b(tr[aá]iler|teaser|resumen|explicada|final explicado|reacci[oó]n|podcast|entrevista|gameplay|walkthrough|audiolibro|full album|mix \d+|m[uú]sica para|documental|cap[ií]tulo\s*\d|episodio\s*\d|temporada\s*\d|telenovela|novela completa|serie completa|marat[oó]n|compilaci[oó]n|recopilaci[oó]n|predicaci[oó]n|serm[oó]n|testimonio|conferencia|charla|clase completa|curso completo|en vivo|live stream|24\/7|top 10|mejores escenas|making of|detr[aá]s de c[aá]maras|no creer[aá]s|impactante|llorar[aá]s|te har[aá] llorar|lo que pas[oó]|mira lo que|se veng[oó]|humill[oó]|millonario|multimillonario|suegra|infiel|engañ[oó]|abandon[oó] a su)\b/i;

const NON_LATIN_RE = /[\u0400-\u04FF\u0600-\u06FF\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;

function isAllCapsClickbait(title) {
  const letters = title.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '');
  if (letters.length < 18) return false;
  const upper = letters.replace(/[^A-ZÁÉÍÓÚÑ]/g, '').length;
  // Si más del 90 % está en mayúsculas y tiene signos de exclamación, suele ser clickbait
  return upper / letters.length > 0.92 && /[!?¡¿]/.test(title);
}

async function checkOEmbed(videoId) {
  try {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
    });
    if (!res.ok) return { ok: false, status: res.status };
    const json = await res.json();
    return {
      ok: Boolean(json?.title),
      status: 200,
      title: String(json?.title || ''),
      author: String(json?.author_name || '')
    };
  } catch {
    return { ok: false, status: 0 };
  }
}

async function main() {
  const buf = fs.readFileSync(RAW_FILE);
  const rawText =
    buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe
      ? buf.toString('utf16le')
      : buf.toString('utf8');
  const jsonStart = rawText.indexOf('{');
  const jsonEnd = rawText.lastIndexOf('}');
  const parsed = JSON.parse(rawText.slice(jsonStart, jsonEnd + 1));
  const rows = Array.isArray(parsed?.rows) ? parsed.rows : [];

  const passedPreFilter = [];
  const rejectedStats = {
    duration: 0,
    junkOrClickbait: 0,
    nonLatin: 0,
    oembedBlocked: 0
  };

  for (const r of rows) {
    const dur = Number(r.duration_seconds || 0);
    const title = String(r.title || '').trim();
    const creator = String(r.creator_name || '').trim();
    const hay = `${title} ${creator}`;

    // Compuerta 2: Duración real de largometraje (65 min a 210 min)
    if (dur < 3900 || dur > 12600) {
      rejectedStats.duration++;
      continue;
    }
    // Compuerta 4: Solo escritura latina limpia
    if (NON_LATIN_RE.test(hay)) {
      rejectedStats.nonLatin++;
      continue;
    }
    // Compuerta 3: Filtro estricto anti-basura / anti-clickbait / anti-series
    if (STRICT_REJECT_RE.test(hay) || isAllCapsClickbait(title)) {
      rejectedStats.junkOrClickbait++;
      continue;
    }
    passedPreFilter.push(r);
  }

  // Compuerta 1: Verificación oEmbed HTTP 200 en paralelo (lotes de 25)
  const verified = [];
  const blockedIds = [];
  const CONCURRENCY = 25;

  for (let i = 0; i < passedPreFilter.length; i += CONCURRENCY) {
    const chunk = passedPreFilter.slice(i, i + CONCURRENCY);
    const checks = await Promise.all(
      chunk.map(async (row) => {
        const oe = await checkOEmbed(row.video_id);
        return { row, oe };
      })
    );
    for (const { row, oe } of checks) {
      if (oe.ok) {
        verified.push(row);
      } else {
        rejectedStats.oembedBlocked++;
        blockedIds.push(row.video_id);
      }
    }
  }

  // Generar SQL para etiquetar 'pelicula-verificada' y marcar embeddable=false las bloqueadas
  const sqlEsc = (s) => `'${String(s).replace(/'/g, "''")}'`;
  const verifiedIdsSql = verified.map((r) => sqlEsc(r.video_id)).join(',');
  const blockedIdsSql = blockedIds.map((id) => sqlEsc(id)).join(',');

  const sqlParts = [];
  if (verified.length > 0) {
    sqlParts.push(`UPDATE public.youapp_index
SET tags = CASE
  WHEN NOT (COALESCE(tags, ARRAY[]::text[]) @> ARRAY['pelicula-verificada']::text[])
  THEN array_append(COALESCE(tags, ARRAY[]::text[]), 'pelicula-verificada')
  ELSE tags
END,
embeddable = true,
source_verified = true
WHERE provider = 'youtube' AND video_id IN (${verifiedIdsSql});`);
  }
  if (blockedIds.length > 0) {
    sqlParts.push(`UPDATE public.youapp_index
SET embeddable = false
WHERE provider = 'youtube' AND video_id IN (${blockedIdsSql});`);
  }

  const outSqlPath = path.join(SCRATCH_DIR, 'apply_verified_movies.sql');
  fs.writeFileSync(outSqlPath, sqlParts.join('\n\n') + '\n', 'utf8');

  const sample = verified.slice(0, 12).map((r) => ({
    title: r.title,
    creator: r.creator_name,
    duration: r.duration_text
  }));

  console.log(
    JSON.stringify(
      {
        totalAudited: rows.length,
        verifiedCount: verified.length,
        rejectedStats,
        sqlFile: outSqlPath,
        sample
      },
      null,
      2
    )
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
