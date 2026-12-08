#!/usr/bin/env node
/**
 * ATLAS Triple-Vault Quota-Efficient Curator V1 (US$ 0)
 * Usa channels.list (forHandle, 1u) + playlistItems.list (1u/50 videos) + videos.list (1u/50 videos)
 * para curar con 100% verificación (embeddable=true, duración real, sin bloqueo AR, cero tráilers):
 *  1. Cine Oro (cine-oro, pelicula-completa) >= 45 min
 *  2. Documentales Completos (documental) >= 22 min
 *  3. Conciertos & Sets (concierto-vivo, joya-oculta, musica-oro) >= 15 min
 */
import fs from 'node:fs';
import path from 'node:path';

function loadEnv() {
  const env = { ...process.env };
  for (const fname of ['.env.local', '.env']) {
    const p = path.resolve(process.cwd(), fname);
    if (!fs.existsSync(p)) continue;
    const raw = fs.readFileSync(p, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+)\s*$/);
      if (m && !env[m[1]]) {
        env[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
      }
    }
  }
  return env;
}

const ENV = loadEnv();
const SUPABASE_URL = ENV.VITE_SUPABASE_URL || ENV.SUPABASE_URL;
const SUPABASE_KEY = ENV.SUPABASE_SERVICE_ROLE_KEY || ENV.SUPABASE_SERVICE_KEY;
const YT_KEY = ENV.YOUTUBE_API_KEY || ENV.VITE_YOUTUBE_API_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY || !YT_KEY) {
  console.error('❌ Faltan variables SUPABASE o YOUTUBE_API_KEY en .env.local');
  process.exit(1);
}

let quotaUnitsUsed = 0;

async function ytGet(endpoint, params, unitCost = 1) {
  const u = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
  }
  u.searchParams.set('key', YT_KEY);
  quotaUnitsUsed += unitCost;
  const res = await fetch(u.toString());
  const data = await res.json();
  if (!res.ok) {
    const reason = data?.error?.errors?.[0]?.reason || res.status;
    if (reason === 'quotaExceeded') {
      throw new Error('QUOTA_EXCEEDED');
    }
    return null;
  }
  return data;
}

function parseIsoDuration(iso) {
  if (!iso || typeof iso !== 'string') return 0;
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return 0;
  return (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
}

function formatDuration(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

const BAD_MOVIE_RE = /\b(trailer|tráiler|teaser|clip|scene|escena|review|reseña|resumen|explained|explicacion|explicación|reaction|reacción|soundtrack|ost|behind the scenes|making of|interview|entrevista|top \d+|podcast|live stream|en vivo)\b/i;
const BAD_DOC_RE = /\b(trailer|tráiler|teaser|promo|avance|shorts|#shorts|clip|live stream|en vivo)\b/i;
const BAD_CONCERT_RE = /\b(trailer|tráiler|teaser|interview|entrevista|podcast|talk|charla|review|reaction|lesson|tutorial|how to play|behind the scenes|documentary|documental|news)\b/i;

const SOURCES = {
  cine: {
    minSec: 2700, // 45 min
    maxSec: 18000, // 5 h
    badRe: BAD_MOVIE_RE,
    baseTags: ['cine-oro', 'pelicula-completa', 'pelicula', 'cine', 'pelicula-verificada', 'atlas-triple-curator-v1'],
    sourceLabel: 'atlas-cine-oro-curator-v1',
    channels: [
      { handle: 'CultCinemaClassics', lang: 'en', pages: 3, extraTags: ['cine-clasico', 'cine-mundo'] },
      { handle: 'PizzaFLIX', lang: 'en', pages: 3, extraTags: ['cine-clasico', 'cine-noir'] },
      { handle: 'Mosfilm_eng', lang: 'ru', pages: 3, extraTags: ['cine-mundo', 'cine-autor'] },
      { handle: 'FilmAndClips', lang: 'en', pages: 3, extraTags: ['cine-mundo', 'cine-clasico'] },
      { handle: 'MovieCentral', lang: 'en', pages: 2, extraTags: ['cine-mundo'] },
      { handle: 'TimelessClassicMovies', lang: 'en', pages: 2, extraTags: ['cine-clasico'] },
      { handle: 'Popcornflix', lang: 'en', pages: 2, extraTags: ['cine-mundo'] },
      { handle: 'CINEARPlay', lang: 'es', pages: 3, extraTags: ['cine-argentino', 'pelicula-espanol'] },
      { handle: 'CineEspanolClasico', lang: 'es', pages: 2, extraTags: ['cine-espanol', 'pelicula-espanol'] },
      { handle: 'MaverickMovies', lang: 'en', pages: 2, extraTags: ['cine-mundo'] },
      { handle: 'FeatureFilm', lang: 'en', pages: 2, extraTags: ['cine-clasico'] },
      { handle: 'Cinematographe', lang: 'fr', pages: 2, extraTags: ['cine-autor', 'cine-mundo'] }
    ]
  },
  documental: {
    minSec: 1320, // 22 min
    maxSec: 14400, // 4 h
    badRe: BAD_DOC_RE,
    baseTags: ['documental', 'documental-completo', 'cultura', 'atlas-triple-curator-v1'],
    sourceLabel: 'atlas-documental-curator-v1',
    channels: [
      { handle: 'DWDocumental', lang: 'es', pages: 4, extraTags: ['documental-espanol', 'sociedad', 'mundo'] },
      { handle: 'DWDocumentary', lang: 'en', pages: 3, extraTags: ['mundo', 'sociedad'] },
      { handle: 'CanalEncuentro', lang: 'es', pages: 4, extraTags: ['documental-espanol', 'argentina', 'historia'] },
      { handle: 'rtvedocumentales', lang: 'es', pages: 3, extraTags: ['documental-espanol', 'cultura'] },
      { handle: 'FreeDocumentary', lang: 'en', pages: 3, extraTags: ['naturaleza', 'ciencia'] },
      { handle: 'RealStories', lang: 'en', pages: 3, extraTags: ['sociedad', 'mundo'] },
      { handle: 'TimelineChannel', lang: 'en', pages: 3, extraTags: ['historia', 'civilizaciones'] },
      { handle: 'OdysseyAncientHistory', lang: 'en', pages: 3, extraTags: ['historia', 'antiguedad'] },
      { handle: 'SparkDocs', lang: 'en', pages: 3, extraTags: ['ciencia', 'tecnologia'] },
      { handle: 'ARTEtvDocumentaries', lang: 'en', pages: 2, extraTags: ['cultura', 'arte'] }
    ]
  },
  concierto: {
    minSec: 900, // 15 min
    maxSec: 14400, // 4 h
    badRe: BAD_CONCERT_RE,
    baseTags: ['concierto-vivo', 'joya-oculta', 'musica-oro', 'musica', 'atlas-triple-curator-v1'],
    sourceLabel: 'atlas-conciertos-curator-v1',
    channels: [
      { handle: 'ARTEConcert', lang: 'en', pages: 4, extraTags: ['sesiones-expertos', 'live-concert'] },
      { handle: 'WDRRockpalast', lang: 'en', pages: 4, extraTags: ['rock', 'live-concert'] },
      { handle: 'MontreuxJazzFestival', lang: 'en', pages: 3, extraTags: ['jazz', 'live-concert'] },
      { handle: 'Cercle', lang: 'en', pages: 3, extraTags: ['electronica', 'dj-set', 'sesiones-expertos'] },
      { handle: 'boilerroom', lang: 'en', pages: 3, extraTags: ['electronica', 'dj-set', 'sesiones-expertos'] },
      { handle: 'kexp', lang: 'en', pages: 4, extraTags: ['indie', 'sesiones-expertos'] },
      { handle: 'nprmusic', lang: 'en', pages: 4, extraTags: ['sesiones-expertos', 'tiny-desk'] },
      { handle: 'HOERBERLIN', lang: 'en', pages: 2, extraTags: ['electronica', 'dj-set'] },
      { handle: 'JazzAtLincolnCenter', lang: 'en', pages: 3, extraTags: ['jazz', 'live-concert'] },
      { handle: 'Mixmag', lang: 'en', pages: 2, extraTags: ['electronica', 'dj-set'] }
    ]
  }
};

async function resolveUploadsPlaylist(handle) {
  const data = await ytGet('channels', { part: 'contentDetails,snippet', forHandle: handle }, 1);
  const item = data?.items?.[0];
  if (!item) return null;
  return {
    uploadsId: item.contentDetails?.relatedPlaylists?.uploads || null,
    channelTitle: item.snippet?.title || handle
  };
}

async function fetchPlaylistVideoIds(playlistId, maxPages = 3) {
  const ids = [];
  let pageToken = '';
  for (let p = 0; p < maxPages; p++) {
    const data = await ytGet('playlistItems', {
      part: 'contentDetails',
      playlistId,
      maxResults: 50,
      pageToken
    }, 1);
    if (!data?.items?.length) break;
    for (const it of data.items) {
      const vid = it?.contentDetails?.videoId;
      if (vid && /^[A-Za-z0-9_-]{11}$/.test(vid)) ids.push(vid);
    }
    pageToken = data.nextPageToken || '';
    if (!pageToken) break;
  }
  return Array.from(new Set(ids));
}

async function fetchVideosDetails(videoIds) {
  const out = [];
  for (let i = 0; i < videoIds.length; i += 50) {
    const chunk = videoIds.slice(i, i + 50);
    const data = await ytGet('videos', {
      part: 'snippet,contentDetails,status,statistics',
      id: chunk.join(',')
    }, 1);
    if (data?.items?.length) out.push(...data.items);
  }
  return out;
}

function cleanText(str, maxLen) {
  return String(str || '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLen);
}

async function upsertBatch(rows) {
  if (!rows.length) return { inserted: 0, promoted: 0 };
  const ids = rows.map((r) => r.video_id);
  const exMap = new Map();

  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const rEx = await fetch(
      `${SUPABASE_URL}/rest/v1/youapp_index?select=id,provider_content_id,tags&provider=eq.youtube&provider_content_id=in.(${chunk.join(',')})`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    );
    if (rEx.ok) {
      const existing = await rEx.json();
      for (const row of existing) {
        exMap.set(String(row.provider_content_id), row);
      }
    }
  }

  let promoted = 0;
  const toInsert = [];

  for (const row of rows) {
    const ex = exMap.get(row.video_id);
    if (ex) {
      const mergedTags = Array.from(new Set([...(Array.isArray(ex.tags) ? ex.tags : []), ...row.tags]));
      const p = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index?id=eq.${ex.id}`, {
        method: 'PATCH',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify({
          tags: mergedTags,
          embeddable: true,
          duration_seconds: row.duration_seconds,
          duration_text: row.duration_text,
          updated_at: row.updated_at
        })
      });
      if (p.ok) promoted++;
    } else {
      toInsert.push(row);
    }
  }

  let inserted = 0;
  for (let i = 0; i < toInsert.length; i += 50) {
    const batch = toInsert.slice(i, i + 50);
    const res = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(batch)
    });
    if (res.ok) {
      inserted += batch.length;
    } else {
      const errTxt = await res.text();
      console.warn('⚠️ Insert batch error:', res.status, errTxt.slice(0, 180));
    }
  }
  return { inserted, promoted };
}

async function runVault(vaultKey, cfg) {
  console.log(`\n══════════════════════════════════════════════`);
  console.log(`🎬 CURANDO BÓVEDA: ${vaultKey.toUpperCase()} (min ${Math.round(cfg.minSec / 60)} min)`);
  console.log(`══════════════════════════════════════════════`);
  const collected = new Map();

  for (const ch of cfg.channels) {
    try {
      const resolved = await resolveUploadsPlaylist(ch.handle);
      if (!resolved?.uploadsId) {
        console.log(`  · @${ch.handle}: handle no encontrado, saltando`);
        continue;
      }
      const ids = await fetchPlaylistVideoIds(resolved.uploadsId, ch.pages || 3);
      if (!ids.length) continue;
      const details = await fetchVideosDetails(ids);

      let kept = 0;
      for (const v of details) {
        const vid = v.id;
        if (!vid || collected.has(vid)) continue;
        if (v.status?.embeddable !== true) continue;
        if (v.status?.privacyStatus !== 'public') continue;
        if (v.status?.uploadStatus && v.status.uploadStatus !== 'processed') continue;
        const blocked = v.contentDetails?.regionRestriction?.blocked || [];
        if (Array.isArray(blocked) && blocked.includes('AR')) continue;

        const dur = parseIsoDuration(v.contentDetails?.duration);
        if (dur < cfg.minSec || dur > cfg.maxSec) continue;

        const title = String(v.snippet?.title || '').trim();
        if (!title || cfg.badRe.test(title)) continue;

        const thumb =
          v.snippet?.thumbnails?.high?.url ||
          v.snippet?.thumbnails?.medium?.url ||
          `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
        const views = Number(v.statistics?.viewCount || 0) || 0;
        const likes = Number(v.statistics?.likeCount || 0) || 0;
        const publishedAt = v.snippet?.publishedAt || null;

        const tags = Array.from(new Set([...cfg.baseTags, ...(ch.extraTags || [])]));

        collected.set(vid, {
          video_id: vid,
          provider: 'youtube',
          provider_content_id: vid,
          url: `https://www.youtube.com/watch?v=${vid}`,
          canonical_url: `https://www.youtube.com/watch?v=${vid}`,
          embed_url: `https://www.youtube.com/embed/${vid}`,
          title: cleanText(title, 220),
          description: cleanText(v.snippet?.description || '', 300),
          thumbnail: thumb,
          thumbnail_url: thumb,
          creator_name: cleanText(v.snippet?.channelTitle || resolved.channelTitle, 120),
          duration_seconds: dur,
          duration_text: formatDuration(dur),
          views,
          likes,
          language: ch.lang || 'en',
          published_at: publishedAt,
          content_state: 'active',
          embeddable: true,
          source_verified: true,
          source: cfg.sourceLabel,
          content_format: 'longform',
          tags,
          updated_at: new Date().toISOString()
        });
        kept++;
      }
      console.log(`  ✅ @${ch.handle} (${resolved.channelTitle}): ${kept} verificados de ${details.length} revisados (cuota acum: ${quotaUnitsUsed}u)`);
    } catch (err) {
      if (err?.message === 'QUOTA_EXCEEDED') {
        console.error('🛑 Cuota diaria de YouTube alcanzada. Guardando lo recolectado hasta ahora...');
        break;
      }
      console.warn(`  ⚠️ @${ch.handle} error:`, err?.message || err);
    }
  }

  const rows = Array.from(collected.values());
  const { inserted, promoted } = await upsertBatch(rows);
  console.log(`📦 ${vaultKey.toUpperCase()} listo: +${inserted} nuevos, ${promoted} existentes etiquetados (total ${inserted + promoted}).`);
  return inserted + promoted;
}

async function main() {
  const start = Date.now();
  const cineCount = await runVault('cine', SOURCES.cine);
  const docCount = await runVault('documental', SOURCES.documental);
  const concertCount = await runVault('concierto', SOURCES.concierto);
  const elapsed = ((Date.now() - start) / 1000).toFixed(1);

  console.log(`\n══════════════════════════════════════════════`);
  console.log(`✨ CURACIÓN TRIPLE COMPLETADA EN ${elapsed}s`);
  console.log(`  🎬 Cine Oro procesados:        +${cineCount}`);
  console.log(`  🌍 Documentales procesados:    +${docCount}`);
  console.log(`  🎸 Conciertos & Sets:          +${concertCount}`);
  console.log(`  ⚡ Cuota YouTube API usada:    ${quotaUnitsUsed} / 10.000 unidades (US$ 0)`);
  console.log(`══════════════════════════════════════════════`);
}

main().catch((err) => {
  console.error('❌ Error fatal:', err);
  process.exit(1);
});
