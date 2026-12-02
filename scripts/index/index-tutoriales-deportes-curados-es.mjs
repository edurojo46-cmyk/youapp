#!/usr/bin/env node
/**
 * YOUAPP TV — Ola Curada de Tutoriales y Deportes Oficiales en Español (US$ 0)
 *
 * - Tutoriales (`tutorial-curado`): cocina, guitarra/piano, inglés, programación/IA,
 *   fitness/yoga, huerta/oficios, finanzas personales (>= 4 min, paso a paso, sin shorts).
 * - Deportes (`deportes-curado`): TyC Sports, ESPN, TNT Sports, AFA, CONMEBOL, F1,
 *   NBA, Tenis ATP, Turismo Carretera ACTC, Boxeo (0% FIFA / EA FC / gameplays).
 */
import fs from 'node:fs';
import path from 'node:path';

const SCRATCH_DIR =
  'C:\\Users\\Eduardo\\.gemini\\antigravity\\brain\\a6772816-1d47-402c-a486-aa0426489896\\scratch';
fs.mkdirSync(SCRATCH_DIR, { recursive: true });

const QUERIES = [
  // TUTORIALES — Cocina, Asado, Repostería
  { q: 'Paulina Cocina receta facil paso a paso', kind: 'tutorial', subtag: 'cocina' },
  { q: 'Locos X el Asado como hacer asado argentino paso a paso', kind: 'tutorial', subtag: 'cocina' },
  { q: 'Marcos Di Cesare cocina tecnica receta paso a paso', kind: 'tutorial', subtag: 'cocina' },
  { q: 'Cocineros Argentinos receta paso a paso', kind: 'tutorial', subtag: 'cocina' },
  // TUTORIALES — Música (Guitarra, Piano)
  { q: 'Guitarraviva clase de guitarra principiantes paso a paso', kind: 'tutorial', subtag: 'musica' },
  { q: 'Jaime Altozano aprender piano teoria musical curso', kind: 'tutorial', subtag: 'musica' },
  // TUTORIALES — Idiomas (Inglés)
  { q: 'Francisco Ochoa ingles desde cero clase completa', kind: 'tutorial', subtag: 'idiomas' },
  { q: 'curso de ingles completo paso a paso español', kind: 'tutorial', subtag: 'idiomas' },
  // TUTORIALES — Tecnología, Programación e IA
  { q: 'MoureDev curso programacion desde cero español', kind: 'tutorial', subtag: 'tecnologia' },
  { q: 'HolaMundo curso programacion tutorial español', kind: 'tutorial', subtag: 'tecnologia' },
  { q: 'Dot CSV inteligencia artificial explicado tutorial', kind: 'tutorial', subtag: 'tecnologia' },
  { q: 'tutorial Excel completo desde cero español', kind: 'tutorial', subtag: 'tecnologia' },
  // TUTORIALES — Fitness, Yoga, Huerta y Oficios
  { q: 'Xuan Lan Yoga clase completa principiantes español', kind: 'tutorial', subtag: 'fitness' },
  { q: 'Fausto Murillo rutina ejercicio en casa completa', kind: 'tutorial', subtag: 'fitness' },
  { q: 'La Huertina de Toni huerta en casa paso a paso', kind: 'tutorial', subtag: 'huerta' },
  { q: 'Cosas del Jardin como plantar huerta paso a paso', kind: 'tutorial', subtag: 'huerta' },
  { q: 'curso carpinteria electricidad hogar paso a paso español', kind: 'tutorial', subtag: 'oficios' },
  // DEPORTES — Fútbol Argentino, Selección, Libertadores
  { q: 'TyC Sports resumen goles futbol argentino', kind: 'deportes', subtag: 'futbol' },
  { q: 'ESPN Fans resumen goles liga profesional argentina', kind: 'deportes', subtag: 'futbol' },
  { q: 'TNT Sports Argentina resumen goles futbol argentino', kind: 'deportes', subtag: 'futbol' },
  { q: 'AFA Seleccion Argentina resumen goles campeon del mundo', kind: 'deportes', subtag: 'futbol' },
  { q: 'CONMEBOL Libertadores resumen goles partido', kind: 'deportes', subtag: 'futbol' },
  // DEPORTES — Automovilismo (F1 + TC), Tenis, NBA, Boxeo
  { q: 'Formula 1 carrera highlights Colapinto español', kind: 'deportes', subtag: 'f1' },
  { q: 'Turismo Carretera ACTC carrera completa resumen', kind: 'deportes', subtag: 'automovilismo' },
  { q: 'ATP Tour tenis highlights mejores puntos partido', kind: 'deportes', subtag: 'tenis' },
  { q: 'NBA highlights mejores jugadas resumen español', kind: 'deportes', subtag: 'nba' },
  { q: 'boxeo pelea completa mejores nocauts ESPN KnockOut', kind: 'deportes', subtag: 'boxeo' }
];

const GAMING_NOISE_RE =
  /\b(ea\s*fc|fc\s*2[4-9]|fifa\s*2[0-9]|efootball|pes\s*20[12][0-9]|dream\s*league|gameplay|modo\s*carrera|ultimate\s*team|pack\s*opening|ps5|xbox|shorts?)\b/i;

const TUTORIAL_NOISE_RE =
  /\b(noticiero|reacci[oó]n|reaction|pol[eé]mica|shorts?|trailer|tr[aá]iler)\b/i;

function parseDurationText(txt) {
  if (!txt) return 0;
  const parts = String(txt).trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function extractVideos(json, kind, subtag) {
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
      const minDur = kind === 'tutorial' ? 240 : 120;
      const hay = `${title} ${creator}`;
      const blocked = kind === 'deportes' ? GAMING_NOISE_RE.test(hay) : TUTORIAL_NOISE_RE.test(hay);
      if (vid.length === 11 && title && durSec >= minDur && durSec <= 14400 && !blocked) {
        out.push({
          video_id: vid,
          title: title.trim(),
          creator_name: creator.trim(),
          duration_text: durText.trim() || '10:00',
          duration_seconds: durSec,
          kind,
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

async function searchInnerTube(query, kind, subtag) {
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
  return extractVideos(await res.json(), kind, subtag);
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
  for (const item of QUERIES) {
    const rows = await searchInnerTube(item.q, item.kind, item.subtag);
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

  const tutCount = verified.filter((v) => v.kind === 'tutorial').length;
  const depCount = verified.filter((v) => v.kind === 'deportes').length;
  console.log(`Verificados: ${tutCount} tutoriales + ${depCount} deportes = ${verified.length}`);
  const nowIso = '2026-12-02T16:15:00Z';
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
        const baseTags =
          v.kind === 'tutorial'
            ? ['tutoriales', 'tutorial-curado', 'es-curado', v.subtag]
            : ['deportes', 'deportes-curado', 'es-curado', v.subtag];
        const tagsArr = Array.from(new Set(baseTags));
        const tagsSql = `ARRAY[${tagsArr.map(esc).join(',')}]::text[]`;
        return `(${esc(v.video_id)}, ${esc(url)}, ${esc(v.title)}, ${esc(thumb)}, 'youtube', ${esc(
          v.duration_text
        )}, ${tagsSql}, ${esc(v.video_id)}, ${esc(v.creator_name)}, ${esc(url)}, ${esc(embed)}, ${esc(
          thumb
        )}, ${v.duration_seconds}, 'es', 'active', true, true, 'tut_dep_curado_es_wave1', ${esc(
          fmt
        )}, ${esc(nowIso)})`;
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
    const outPath = path.join(SCRATCH_DIR, `tut_dep_curado_batch_${batchIdx}.sql`);
    fs.writeFileSync(outPath, sql, 'utf8');
    files.push(outPath);
  }
  console.log(`Batches generados (${files.length}):`, files.join(', '));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
