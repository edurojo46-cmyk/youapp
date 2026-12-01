#!/usr/bin/env node
/**
 * YOUAPP TV — Indexador y Auditor Masivo de Reels / YouTube Shorts (Oleada 1)
 * Costo: US$ 0 (YouTube InnerTube <4min + paginación + oEmbed HTTP 200 en paralelo).
 * Objetivo: ~1.500 a 2.000 Shorts reales en español cubriendo los 9 filtros de /reels.
 */

import fs from 'node:fs';
import path from 'node:path';

const SCRATCH_DIR =
  'C:\\Users\\Eduardo\\.gemini\\antigravity\\brain\\a6772816-1d47-402c-a486-aa0426489896\\scratch';
fs.mkdirSync(SCRATCH_DIR, { recursive: true });

const OEMBED_CONCURRENCY = 35;

const TOPIC_BUCKETS = [
  {
    topic: 'deportes',
    target: 260,
    queries: [
      'futbol argentino goles #shorts',
      'Lionel Messi jugadas goles #shorts',
      'TyC Sports ESPN futbol #shorts',
      'River Plate Boca Juniors goles #shorts',
      'Seleccion Argentina mundial #shorts',
      'Champions League Real Madrid Barcelona #shorts',
      'Copa Libertadores goles #shorts',
      'Maradona futbol historico #shorts',
      'tenis basquet formula 1 deportes #shorts'
    ]
  },
  {
    topic: 'streaming',
    target: 240,
    queries: [
      'OLGA stream momentos #shorts',
      'LUZU TV momentos graciosos #shorts',
      'Blender Gelatina stream #shorts',
      'Urbana Play Andy Kusnetzoff #shorts',
      'entrevistas virales argentina stream #shorts',
      'humor argentino stand up #shorts',
      'podcast argentina clips #shorts',
      'momentos graciosos television argentina #shorts'
    ]
  },
  {
    topic: 'noticias',
    target: 200,
    queries: [
      'noticias argentina hoy #shorts',
      'actualidad mundo noticias espanol #shorts',
      'economia dolar argentina explicacion #shorts',
      'DW Espanol noticias #shorts',
      'CNN Espanol noticias #shorts',
      'TN C5N noticias #shorts',
      'curiosidades actualidad mundial #shorts'
    ]
  },
  {
    topic: 'religioso',
    target: 210,
    queries: [
      'evangelio de hoy reflexion #shorts',
      'oracion catolica fe #shorts',
      'Padre Luis Toro reflexion #shorts',
      'Papa Francisco mensaje fe #shorts',
      'biblia versiculos reflexion #shorts',
      'Dante Gebel reflexion fe #shorts',
      'EWTN espanol oracion #shorts',
      'salmo de hoy bendicion #shorts',
      'mensaje de Dios para hoy #shorts'
    ]
  },
  {
    topic: 'autoayuda',
    target: 210,
    queries: [
      'Marian Rojas Estape psicologia #shorts',
      'Mario Alonso Puig motivacion #shorts',
      'Walter Riso amor propio #shorts',
      'Bernardo Stamateas autoayuda #shorts',
      'Gabriel Rolon psicologia reflexion #shorts',
      'estoicismo consejos vida #shorts',
      'habitos saludables mente positiva #shorts',
      'inteligencia emocional ansiedad consejos #shorts',
      'desarrollo personal disciplina #shorts'
    ]
  },
  {
    topic: 'musica',
    target: 200,
    queries: [
      'rock nacional argentino en vivo #shorts',
      'Charly Garcia Soda Stereo Spinetta #shorts',
      'tango folklore argentino musica #shorts',
      'conciertos en vivo rock pop #shorts',
      'guitarra piano musica clasica #shorts',
      'musica latina exitos en vivo #shorts',
      'cumbia cuarteto argentino en vivo #shorts',
      'historia de canciones rock #shorts'
    ]
  },
  {
    topic: 'tech',
    target: 170,
    queries: [
      'inteligencia artificial trucos #shorts',
      'tecnologia ciencia espacio NASA #shorts',
      'trucos celular android iphone #shorts',
      'programacion tecnologia futuro #shorts',
      'experimentos ciencia fisica #shorts',
      'astronomia universo planetas #shorts',
      'inventos tecnologia moderna #shorts'
    ]
  },
  {
    topic: 'documentales',
    target: 170,
    queries: [
      'historia curiosidades mundo #shorts',
      'datos curiosos naturaleza animales #shorts',
      'misterios historia antigua #shorts',
      'geografia paises curiosidades #shorts',
      'historia argentina curiosidades #shorts',
      'documental naturaleza oceano #shorts',
      'biografias personajes historicos #shorts'
    ]
  },
  {
    topic: 'cocina',
    target: 170,
    queries: [
      'recetas faciles rapidas cocina #shorts',
      'asado argentino parrilla trucos #shorts',
      'postres faciles rapidos #shorts',
      'pastas caseras pizzas recetas #shorts',
      'empanadas milanesas cocina argentina #shorts',
      'comidas saludables faciles #shorts',
      'trucos de cocina chef #shorts'
    ]
  }
];

const BAD_PATTERNS = [
  /\bminecraft\b|\broblox\b|\bfortnite\b|\bfree fire\b|\bgta\b/i,
  /\bea\s*fc\b|\bfifa\s*2[3-9]\b|\befootball\b|\bgameplay\b|\bpack\s*opening\b/i,
  /\basmr\s*mukbang\b|\bslime\b|\bskibidi\b|\bbrainrot\b/i,
  /\bapuestas\b|\bcasino\b|\bcrypto\s*scam\b/i
];

const NON_LATIN_RE =
  /[\u0400-\u04FF\u0600-\u06FF\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0E00-\u0E7F]/;

function parseDurationToSeconds(text) {
  if (!text || typeof text !== 'string') return 0;
  const parts = text.trim().split(':').map((n) => Number(n));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function isCleanShort(title, creator, sec, isExplicitShort) {
  if (!title || title.length < 5) return false;
  if (NON_LATIN_RE.test(title)) return false;
  if (!isExplicitShort && (sec < 10 || sec > 120)) return false;
  if (sec > 180) return false;
  const combined = `${title} ${creator || ''}`;
  for (const rx of BAD_PATTERNS) {
    if (rx.test(combined)) return false;
  }
  return true;
}

function extractVideosAndContinuation(json) {
  const found = [];
  let continuation = null;

  function walk(node) {
    if (!node || typeof node !== 'object') return;

    if (node.continuationCommand && typeof node.continuationCommand.token === 'string' && !continuation) {
      continuation = node.continuationCommand.token;
    }

    // Reel / Shorts lockup renderer
    if (node.reelItemRenderer && node.reelItemRenderer.videoId) {
      const r = node.reelItemRenderer;
      const title = r.headline?.simpleText || r.headline?.runs?.map((x) => x.text).join('') || '';
      found.push({
        video_id: r.videoId,
        title: title.trim(),
        creator_name: '',
        duration_text: '0:45',
        duration_seconds: 45,
        isExplicitShort: true
      });
      return;
    }

    if (node.shortsLockupViewModel) {
      const s = node.shortsLockupViewModel;
      const vid =
        s.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId ||
        s.entityId?.replace(/^shorts-shelf-item-/, '') ||
        '';
      const title = s.overlayMetadata?.primaryText?.content || '';
      if (/^[A-Za-z0-9_-]{11}$/.test(vid) && title) {
        found.push({
          video_id: vid,
          title: title.trim(),
          creator_name: '',
          duration_text: '0:45',
          duration_seconds: 45,
          isExplicitShort: true
        });
      }
      return;
    }

    if (node.videoRenderer && node.videoRenderer.videoId) {
      const v = node.videoRenderer;
      const title =
        v.title?.runs?.map((r) => r.text).join('') || v.title?.simpleText || '';
      const creator =
        v.ownerText?.runs?.[0]?.text || v.longBylineText?.runs?.[0]?.text || '';
      const durText = v.lengthText?.simpleText || '';
      const sec = parseDurationToSeconds(durText);
      const isShortUrl = Boolean(v.navigationEndpoint?.reelWatchEndpoint);
      found.push({
        video_id: v.videoId,
        title: title.trim(),
        creator_name: creator.trim(),
        duration_text: durText.trim() || (isShortUrl ? '0:45' : ''),
        duration_seconds: sec || (isShortUrl ? 45 : 0),
        isExplicitShort: isShortUrl || /#shorts?\b/i.test(title)
      });
      return;
    }

    if (Array.isArray(node)) {
      for (const item of node) walk(item);
    } else {
      for (const k of Object.keys(node)) walk(node[k]);
    }
  }

  walk(json);
  return { found, continuation };
}

async function searchShortPages(query, maxPages = 2) {
  const all = [];
  let token = null;

  for (let page = 0; page < maxPages; page++) {
    const body = {
      context: {
        client: {
          clientName: 'WEB',
          clientVersion: '2.20250115.01.00',
          hl: 'es',
          gl: 'AR'
        }
      }
    };
    if (token) {
      body.continuation = token;
    } else {
      body.query = query;
      body.params = 'EgIYAQ=='; // < 4 min
    }

    const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify(body)
    });
    if (!res.ok) break;
    const json = await res.json();
    const { found, continuation } = extractVideosAndContinuation(json);
    all.push(...found);
    if (!continuation) break;
    token = continuation;
    await new Promise((r) => setTimeout(r, 140));
  }
  return all;
}

async function verifyOembed(videoId) {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/shorts/${videoId}`
      )}&format=json`,
      { headers: { 'User-Agent': 'Mozilla/5.0' } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      ok: true,
      author_name: typeof data.author_name === 'string' ? data.author_name.trim() : null,
      title: typeof data.title === 'string' ? data.title.trim() : null
    };
  } catch {
    return null;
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
  console.log('=== YOUAPP Reels / Shorts Mass Indexer & Auditor (Oleada 1) ===');
  const candidatesById = new Map();

  for (const bucket of TOPIC_BUCKETS) {
    let bucketCount = 0;
    console.log(`\n[Tema: ${bucket.topic}] (meta: ${bucket.target})`);
    for (const q of bucket.queries) {
      if (bucketCount >= bucket.target + 40) break;
      try {
        const rows = await searchShortPages(q, 2);
        let added = 0;
        for (const r of rows) {
          if (!r.video_id || r.video_id.length !== 11) continue;
          if (!isCleanShort(r.title, r.creator_name, r.duration_seconds, r.isExplicitShort)) continue;
          const existing = candidatesById.get(r.video_id);
          if (existing) {
            if (!existing.topics.includes(bucket.topic)) {
              existing.topics.push(bucket.topic);
            }
          } else {
            candidatesById.set(r.video_id, {
              ...r,
              topics: [bucket.topic]
            });
            added++;
            bucketCount++;
          }
        }
        process.stdout.write(`  + ${added} | "${q}" (acum: ${bucketCount})\n`);
      } catch (err) {
        console.warn(`  ! Error "${q}":`, err?.message || err);
      }
      await new Promise((r) => setTimeout(r, 150));
    }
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
        if (!oe || !oe.ok) return null;
        const finalTitle = oe.title || item.title;
        const finalCreator = oe.author_name || item.creator_name || 'YouTube';
        if (!isCleanShort(finalTitle, finalCreator, item.duration_seconds, true)) return null;
        return {
          ...item,
          title: finalTitle,
          creator_name: finalCreator,
          tags: ['short-verificado', 'reels-short', ...item.topics]
        };
      })
    );
    for (const r of results) {
      if (r) verified.push(r);
      else rejected++;
    }
    if ((i + OEMBED_CONCURRENCY) % 280 === 0 || i + OEMBED_CONCURRENCY >= allCandidates.length) {
      console.log(
        `  oEmbed: ${Math.min(i + OEMBED_CONCURRENCY, allCandidates.length)}/${allCandidates.length} | Verificados: ${verified.length} | Rechazados: ${rejected}`
      );
    }
  }

  const stats = {};
  for (const v of verified) {
    for (const t of v.topics) stats[t] = (stats[t] || 0) + 1;
  }
  console.log('\n=== RESUMEN SHORTS VERIFICADOS ===');
  console.log(`Total verificados (oEmbed 200): ${verified.length}`);
  console.log('Por tema:', stats);

  // Generar lotes SQL de 250 filas (con created_at ligeramente anterior para que los RSS de HOY siempre queden primeros!)
  const BATCH_SIZE = 250;
  const baseDate = '2026-11-20T12:00:00Z';
  let batchCount = 0;

  for (let i = 0; i < verified.length; i += BATCH_SIZE) {
    const slice = verified.slice(i, i + BATCH_SIZE);
    batchCount++;
    const valuesSql = slice
      .map((v) => {
        const thumb = `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`;
        const shortsUrl = `https://www.youtube.com/shorts/${v.video_id}`;
        const embedUrl = `https://www.youtube.com/embed/${v.video_id}`;
        return `(${sqlEscape(v.video_id)}, ${sqlEscape(shortsUrl)}, ${sqlEscape(v.title)}, ${sqlEscape(
          thumb
        )}, ${sqlEscape('youtube')}, ${sqlEscape(v.duration_text || '0:45')}, ${sqlTextArray(
          v.tags
        )}, ${sqlEscape(v.video_id)}, ${sqlEscape(v.creator_name)}, ${sqlEscape(
          shortsUrl
        )}, ${sqlEscape(embedUrl)}, ${sqlEscape(thumb)}, ${v.duration_seconds || 45}, ${sqlEscape(
          'es'
        )}, ${sqlEscape('active')}, true, true, ${sqlEscape('reels_wave1')}, ${sqlEscape(
          'short'
        )}, ${sqlEscape(baseDate)})`;
      })
      .join(',\n');

    const sql = `INSERT INTO public.youapp_index (
  video_id, url, title, thumbnail, provider, duration_text, tags,
  provider_content_id, creator_name, canonical_url, embed_url, thumbnail_url,
  duration_seconds, language, content_state, embeddable, source_verified, source, content_format, created_at
) VALUES
${valuesSql}
ON CONFLICT (provider, provider_content_id) WHERE (provider_content_id IS NOT NULL)
DO UPDATE SET
  embeddable = true,
  source_verified = true,
  content_format = 'short',
  tags = ARRAY(SELECT DISTINCT unnest(array_cat(COALESCE(public.youapp_index.tags, ARRAY[]::text[]), EXCLUDED.tags)));
`;
    const filePath = path.join(SCRATCH_DIR, `reels_wave1_batch_${String(batchCount).padStart(2, '0')}.sql`);
    fs.writeFileSync(filePath, sql, 'utf8');
  }

  console.log(`\nGenerados ${batchCount} lotes SQL en ${SCRATCH_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
