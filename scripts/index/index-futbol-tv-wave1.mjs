#!/usr/bin/env node
/**
 * YOUAPP TV — Indexador y Auditor de Fútbol TV (Oleada 1)
 * Costo: US$ 0 (YouTube InnerTube + oEmbed HTTP 200 en paralelo).
 * Reglas:
 *  - Solo fútbol real (bloqueo estricto de EA FC / FIFA / PES / eFootball / gameplay / piratas).
 *  - Verificación obligatoria oEmbed HTTP 200 (embeddable = true).
 *  - 7 categorías + 18 señales/canales oficiales etiquetados en `public.youapp_index`.
 */

import fs from 'node:fs';
import path from 'node:path';

const SCRATCH_DIR =
  'C:\\Users\\Eduardo\\.gemini\\antigravity\\brain\\a6772816-1d47-402c-a486-aa0426489896\\scratch';
fs.mkdirSync(SCRATCH_DIR, { recursive: true });

const OEMBED_CONCURRENCY = 30;
const TARGET_TOTAL = 900;

// Canales oficiales reconocidos (match normalizado sobre creator_name)
const CHANNEL_TAG_RULES = [
  { tag: 'ch-tyc-sports', match: /\btyc sports\b/i },
  { tag: 'ch-espn', match: /\bespn\b/i },
  { tag: 'ch-tnt-sports', match: /\btnt sports\b/i },
  { tag: 'ch-dsports', match: /\bdsports\b|\bdirec?tv sports\b/i },
  { tag: 'ch-lpf', match: /\bliga profesional\b|\blpf\b/i },
  { tag: 'ch-copa-argentina', match: /\bcopa argentina\b/i },
  { tag: 'ch-conmebol-libertadores', match: /\bconmebol\b|\blibertadores\b|\bsudamericana\b/i },
  { tag: 'ch-afa-seleccion', match: /\bafa estudio\b|\bselecci[oó]n argentina\b|\bafa\b/i },
  { tag: 'ch-fifa', match: /\bfifa\b/i },
  { tag: 'ch-laliga', match: /\blaliga\b|\bla liga\b/i },
  { tag: 'ch-serie-a', match: /\bserie a\b/i },
  { tag: 'ch-river', match: /\briver plate\b/i },
  { tag: 'ch-boca', match: /\bboca juniors\b|\bel canal de boca\b/i },
  { tag: 'ch-racing', match: /\bracing club\b|\bracing play\b/i },
  { tag: 'ch-independiente', match: /\bindependiente\b/i },
  { tag: 'ch-real-madrid', match: /\breal madrid\b/i },
  { tag: 'ch-barcelona', match: /\bfc barcelona\b|\bbarcelona\b/i },
  { tag: 'ch-chiringuito', match: /\bchiringuito\b/i },
  { tag: 'ch-azz', match: /\bazz\b|\bflavio azzaro\b/i },
  { tag: 'ch-deportv', match: /\bdeportv\b/i }
];

// Queries organizadas por categoría y canales oficiales
const QUERY_BUCKETS = [
  // 1. FÚTBOL ARGENTINO
  { cat: 'futbol-argentino', minSec: 180, maxSec: 10800, queries: [
    'Liga Profesional Argentina resumen goles oficial',
    'TyC Sports futbol argentino resumen goles',
    'TNT Sports Argentina resumen goles fecha',
    'ESPN Fans futbol argentino goles resumen',
    'Copa Argentina resumen goles oficial',
    'River Plate resumen goles oficial',
    'Boca Juniors resumen goles oficial',
    'Racing Club Independiente San Lorenzo resumen goles oficial',
    'Superclasico River Boca resumen goles historia'
  ]},
  // 2. SELECCIÓN Y MUNDIALES
  { cat: 'seleccion-mundiales', minSec: 180, maxSec: 14400, queries: [
    'Seleccion Argentina goles resumen oficial',
    'AFA Estudio Seleccion Argentina',
    'Argentina campeon del mundo Qatar 2022 resumen oficial',
    'Eliminatorias Sudamericanas Argentina resumen goles',
    'Copa America Argentina resumen goles oficial',
    'FIFA World Cup Argentina highlights espanol',
    'Mundial 1986 Argentina Maradona resumen goles'
  ]},
  // 3. LIBERTADORES Y SUDAMERICANA
  { cat: 'libertadores-copas', minSec: 180, maxSec: 10800, queries: [
    'CONMEBOL Libertadores resumen goles oficial',
    'CONMEBOL Sudamericana resumen goles oficial',
    'Copa Libertadores finales historicas resumen',
    'ESPN Libertadores goles analisis resumen',
    'CONMEBOL Recopa Sudamericana resumen oficial'
  ]},
  // 4. FÚTBOL EUROPEO
  { cat: 'futbol-europeo', minSec: 180, maxSec: 10800, queries: [
    'LaLiga resumen goles oficial espanol',
    'Real Madrid resumen goles oficial',
    'FC Barcelona resumen goles oficial',
    'UEFA Champions League resumen goles espanol',
    'Serie A resumen goles espanol oficial',
    'Premier League ESPN Deportes resumen goles espanol',
    'Bundesliga resumen goles espanol'
  ]},
  // 5. PARTIDOS HISTÓRICOS COMPLETOS
  { cat: 'partidos-historicos', minSec: 1200, maxSec: 14400, params: 'EgIYAg==', queries: [
    'partido completo futbol argentino historico',
    'partido completo Mundial Argentina futbol',
    'partido completo Copa Libertadores final',
    'partido completo Champions League historico espanol',
    'partido completo River Boca superclasico',
    'partido completo seleccion argentina copa america'
  ]},
  // 6. DOCUMENTALES E ÍDOLOS
  { cat: 'documentales-idolos', minSec: 600, maxSec: 10800, params: 'EgIYAg==', queries: [
    'documental Lionel Messi historia completo espanol',
    'documental Diego Maradona futbol completo',
    'documental futbol argentino historia completo',
    'documental Seleccion Argentina Qatar 2022',
    'documental Copa Libertadores historia futbol',
    'documental Pele Cruyff Ronaldo historia futbol espanol',
    'tactica analisis futbol documental espanol'
  ]},
  // 7. DEBATE Y PROGRAMAS
  { cat: 'debate-programas', minSec: 420, maxSec: 14400, queries: [
    'TyC Sports programa completo debate futbol',
    'ESPN F90 programa completo debate futbol',
    'El Chiringuito de Jugones programa debate futbol',
    'AZZ Flavio Azzaro debate futbol argentino',
    'DSports futbol debate analisis programa',
    'DeporTV futbol programa analisis argentino'
  ]}
];

const BAD_PATTERNS = [
  /\bea\s*fc\b/i,
  /\bfc\s*2[4-9]\b/i,
  /\bfifa\s*2[0-9]\b/i,
  /\bfifa\s*1[5-9]\b/i,
  /\befootball\b/i,
  /\bpes\s*20[12][0-9]\b/i,
  /\bdream\s*league\b/i,
  /\bdls\s*2[0-9]\b/i,
  /\bfootball\s*manager\b/i,
  /\bgameplay\b/i,
  /\bmodo\s*carrera\b/i,
  /\bultimate\s*team\b/i,
  /\bpack\s*opening\b/i,
  /\bplaystation\b|\bps5\b|\bxbox\b/i,
  /\bminecraft\b|\broblox\b|\bfortnite\b|\bgta\b/i,
  /\ben vivo gratis\b|\bver gratis online\b|\blink en la descrip/i,
  /\b#shorts\b|\bshorts\b/i,
  /\bsimulaci[oó]n\b|\bsimulado\b/i,
  /\bpredicci[oó]n\s*pes\b|\bpredicci[oó]n\s*fifa\b/i
];

const NON_LATIN_RE = /[\u0400-\u04FF\u0600-\u06FF\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0E00-\u0E7F]/;

function parseDurationToSeconds(text) {
  if (!text || typeof text !== 'string') return 0;
  const parts = text.trim().split(':').map((n) => Number(n));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function isCleanFootballCandidate(title, creator, sec, minSec, maxSec) {
  if (!title || title.length < 8) return false;
  if (NON_LATIN_RE.test(title)) return false;
  if (sec < minSec || sec > maxSec) return false;
  const combined = `${title} ${creator || ''}`;
  for (const rx of BAD_PATTERNS) {
    if (rx.test(combined)) return false;
  }
  return true;
}

function detectChannelTags(creator, title) {
  const tags = [];
  const text = `${creator || ''} ${title || ''}`;
  for (const rule of CHANNEL_TAG_RULES) {
    if (rule.match.test(creator || '') || rule.match.test(text)) {
      tags.push(rule.tag);
    }
  }
  return [...new Set(tags)];
}

async function searchInnerTube(query, params) {
  const body = {
    context: {
      client: {
        clientName: 'WEB',
        clientVersion: '2.20250115.01.00',
        hl: 'es',
        gl: 'AR'
      }
    },
    query
  };
  if (params) body.params = params;

  const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) return [];
  const json = await res.json();
  const found = [];

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.videoRenderer && node.videoRenderer.videoId) {
      const v = node.videoRenderer;
      const title =
        v.title?.runs?.map((r) => r.text).join('') ||
        v.title?.simpleText ||
        '';
      const creator =
        v.ownerText?.runs?.[0]?.text ||
        v.longBylineText?.runs?.[0]?.text ||
        '';
      const channelId =
        v.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId || null;
      const durText = v.lengthText?.simpleText || '';
      const thumbs = v.thumbnail?.thumbnails || [];
      const thumb =
        thumbs[thumbs.length - 1]?.url ||
        `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`;
      found.push({
        video_id: v.videoId,
        title: title.trim(),
        creator_name: creator.trim(),
        channel_id: channelId,
        duration_text: durText.trim(),
        duration_seconds: parseDurationToSeconds(durText),
        thumbnail_url: thumb
      });
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
    } else {
      for (const key of Object.keys(node)) walk(node[key]);
    }
  }
  walk(json);
  return found;
}

async function verifyOembed(videoId) {
  try {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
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
  console.log('=== YOUAPP Fútbol TV Indexer & Auditor (Oleada 1) ===');
  const candidatesById = new Map();

  for (const bucket of QUERY_BUCKETS) {
    console.log(`\n[Categoría: ${bucket.cat}] (${bucket.queries.length} queries)`);
    for (const q of bucket.queries) {
      try {
        const rows = await searchInnerTube(q, bucket.params);
        let kept = 0;
        for (const r of rows) {
          if (!r.video_id || r.video_id.length !== 11) continue;
          if (!isCleanFootballCandidate(r.title, r.creator_name, r.duration_seconds, bucket.minSec, bucket.maxSec)) {
            continue;
          }
          const existing = candidatesById.get(r.video_id);
          if (existing) {
            if (!existing.categories.includes(bucket.cat)) {
              existing.categories.push(bucket.cat);
            }
          } else {
            candidatesById.set(r.video_id, {
              ...r,
              categories: [bucket.cat]
            });
            kept++;
          }
        }
        process.stdout.write(`  + ${kept} nuevos | "${q}"\n`);
      } catch (err) {
        console.warn(`  ! Error query "${q}":`, err?.message || err);
      }
      await new Promise((res) => setTimeout(res, 180));
    }
  }

  const allCandidates = Array.from(candidatesById.values());
  console.log(`\nTotal candidatos pre-auditoría: ${allCandidates.length}`);
  console.log('Ejecutando auditoría oEmbed HTTP 200 en paralelo...');

  const verified = [];
  let rejectedEmbed = 0;

  for (let i = 0; i < allCandidates.length; i += OEMBED_CONCURRENCY) {
    const chunk = allCandidates.slice(i, i + OEMBED_CONCURRENCY);
    const results = await Promise.all(
      chunk.map(async (item) => {
        const oe = await verifyOembed(item.video_id);
        if (!oe || !oe.ok) return null;
        const finalCreator = oe.author_name || item.creator_name || 'Fútbol TV';
        const finalTitle = oe.title || item.title;
        // Re-check bad patterns against official oEmbed title/author
        if (!isCleanFootballCandidate(finalTitle, finalCreator, item.duration_seconds, 180, 14400)) {
          return null;
        }
        const chTags = detectChannelTags(finalCreator, finalTitle);
        const contentFormat =
          item.duration_seconds >= 1800
            ? 'longform'
            : item.duration_seconds >= 300
              ? 'midform'
              : 'clip';
        return {
          ...item,
          title: finalTitle,
          creator_name: finalCreator,
          content_format: contentFormat,
          tags: ['futbol-verificado', 'futbol', 'deportes', ...item.categories, ...chTags]
        };
      })
    );

    for (const r of results) {
      if (r) verified.push(r);
      else rejectedEmbed++;
    }

    if ((i + OEMBED_CONCURRENCY) % 150 === 0 || i + OEMBED_CONCURRENCY >= allCandidates.length) {
      console.log(
        `  Progreso oEmbed: ${Math.min(i + OEMBED_CONCURRENCY, allCandidates.length)}/${allCandidates.length} | Verificados: ${verified.length} | Rechazados: ${rejectedEmbed}`
      );
    }
    if (verified.length >= TARGET_TOTAL + 150) break;
  }

  // Estadísticas por categoría y canal
  const catStats = {};
  const chStats = {};
  for (const v of verified) {
    for (const c of v.categories) catStats[c] = (catStats[c] || 0) + 1;
    for (const t of v.tags) {
      if (t.startsWith('ch-')) chStats[t] = (chStats[t] || 0) + 1;
    }
  }

  console.log('\n=== RESUMEN VERIFICADOS ===');
  console.log(`Total verificados (oEmbed 200): ${verified.length}`);
  console.log('Por categoría:', catStats);
  console.log('Por canal oficial:', chStats);

  // Generar batches SQL de 200 filas
  const BATCH_SIZE = 200;
  const batchFiles = [];
  for (let i = 0; i < verified.length; i += BATCH_SIZE) {
    const slice = verified.slice(i, i + BATCH_SIZE);
    const batchIdx = Math.floor(i / BATCH_SIZE) + 1;
    const valuesSql = slice
      .map((v) => {
        const cleanThumb = `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`;
        const watchUrl = `https://www.youtube.com/watch?v=${v.video_id}`;
        const embedUrl = `https://www.youtube.com/embed/${v.video_id}`;
        return `(${sqlEscape(v.video_id)}, ${sqlEscape(watchUrl)}, ${sqlEscape(v.title)}, ${sqlEscape(
          cleanThumb
        )}, ${sqlEscape('youtube')}, ${sqlEscape(v.duration_text)}, ${sqlTextArray(v.tags)}, ${sqlEscape(
          v.video_id
        )}, ${sqlEscape(v.creator_name)}, ${sqlEscape(watchUrl)}, ${sqlEscape(embedUrl)}, ${sqlEscape(
          cleanThumb
        )}, ${v.duration_seconds}, ${sqlEscape('es')}, ${sqlEscape('active')}, true, true, ${sqlEscape(
          'futbol_tv_wave1'
        )}, ${sqlEscape(v.content_format)})`;
      })
      .join(',\n');

    const sql = `INSERT INTO public.youapp_index (
  video_id, url, title, thumbnail, provider, duration_text, tags,
  provider_content_id, creator_name, canonical_url, embed_url, thumbnail_url,
  duration_seconds, language, content_state, embeddable, source_verified, source, content_format
) VALUES
${valuesSql}
ON CONFLICT (provider, provider_content_id) WHERE (provider_content_id IS NOT NULL)
DO UPDATE SET
  title = EXCLUDED.title,
  creator_name = EXCLUDED.creator_name,
  thumbnail_url = EXCLUDED.thumbnail_url,
  duration_seconds = EXCLUDED.duration_seconds,
  duration_text = EXCLUDED.duration_text,
  embeddable = true,
  source_verified = true,
  tags = ARRAY(SELECT DISTINCT unnest(array_cat(COALESCE(public.youapp_index.tags, ARRAY[]::text[]), EXCLUDED.tags)));
`;
    const filePath = path.join(SCRATCH_DIR, `futbol_tv_wave1_batch_${batchIdx}.sql`);
    fs.writeFileSync(filePath, sql, 'utf8');
    batchFiles.push(filePath);
  }

  console.log(`\nGenerados ${batchFiles.length} lotes SQL en ${SCRATCH_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
