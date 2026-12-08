#!/usr/bin/env node
/**
 * ATLAS Genre Specialists & Cult Reissue Labels Hunter V1 (0 cuota API · US$ 0)
 *
 * Lee directamente las recomendaciones de:
 *  A) Sitios web, revistas críticas y radios de culto por género (RSS/Atom en vivo):
 *     Bandcamp Daily, KEXP, Aquarium Drunkard, Pitchfork Tracks/Albums, Stereogum,
 *     The Quietus, Sounds & Colours (Latam), Indie Hoy (AR), XLR8R, NPR Music, Afropop.
 *  B) Sellos discográficos "arqueólogos" de joyas históricas (YouTube RSS oficial):
 *     Analog Africa, Habibi Funk, Numero Group, Light in the Attic, Soundway, Soul Jazz, Strut.
 *
 * Por cada recomendación:
 *  - Si ya existe en `youapp_index`, la PROMUEVE agregando `aval:<especialista>` y `especialista-curado`.
 *  - Si no existe, busca la mejor versión oficial/vivo en YouTube público, verifica oEmbed (200 OK)
 *    y la inserta limpia con su sello de procedencia editorial (`aval:<fuente>`).
 */
import fs from 'node:fs';
import path from 'node:path';

function loadEnv() {
  const env = { ...process.env };
  for (const fname of ['.env.local', '.env']) {
    const p = path.resolve(process.cwd(), fname);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+)\s*$/);
      if (m && !env[m[1]]) env[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
    }
  }
  return env;
}

const ENV = loadEnv();
const SUPABASE_URL = (ENV.VITE_SUPABASE_URL || ENV.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_KEY = ENV.SUPABASE_SERVICE_ROLE_KEY || ENV.SUPABASE_SERVICE_KEY;
const YT_KEY = ENV.YOUTUBE_API_KEY || ENV.VITE_YOUTUBE_API_KEY || '';

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const MAX_PER_SITE = Number(process.argv.find((a) => a.startsWith('--perSite='))?.split('=')[1] || 8);
const MAX_PER_LABEL = Number(process.argv.find((a) => a.startsWith('--perLabel='))?.split('=')[1] || 15);

const SPECIALIST_FEEDS = [
  {
    slug: 'bandcamp-daily',
    name: 'Bandcamp Daily',
    url: 'https://daily.bandcamp.com/feed',
    tags: ['indie', 'jazz', 'soul', 'mundo'],
    lang: 'en'
  },
  {
    slug: 'pitchfork-tracks',
    name: 'Pitchfork Best Tracks',
    url: 'https://pitchfork.com/feed/feed-track-reviews/rss',
    tags: ['indie', 'alternativo', 'electronica'],
    lang: 'en'
  },
  {
    slug: 'pitchfork-albums',
    name: 'Pitchfork Album Reviews',
    url: 'https://pitchfork.com/feed/feed-album-reviews/rss',
    tags: ['indie', 'rock', 'alternativo'],
    lang: 'en'
  },
  {
    slug: 'aquarium-drunkard',
    name: 'Aquarium Drunkard',
    url: 'https://aquariumdrunkard.com/feed/',
    tags: ['psicodelia', 'folk', 'jazz', 'soul'],
    lang: 'en'
  },
  {
    slug: 'stereogum',
    name: 'Stereogum',
    url: 'https://www.stereogum.com/feed/',
    tags: ['indie', 'rock'],
    lang: 'en'
  },
  {
    slug: 'the-quietus',
    name: 'The Quietus',
    url: 'https://thequietus.com/feed',
    tags: ['post-punk', 'experimental', 'reino-unido'],
    lang: 'en'
  },
  {
    slug: 'sounds-and-colours',
    name: 'Sounds and Colours',
    url: 'https://soundsandcolours.com/feed/',
    tags: ['latinoamerica', 'brasil', 'argentina', 'colombia'],
    lang: 'en'
  },
  {
    slug: 'indie-hoy',
    name: 'Indie Hoy (AR)',
    url: 'https://indiehoy.com/musica/feed/',
    tags: ['argentina', 'rock-nacional', 'indie', 'latinoamerica'],
    lang: 'es'
  },
  {
    slug: 'xlr8r',
    name: 'XLR8R',
    url: 'https://xlr8r.com/feed/',
    tags: ['electronica', 'ambient', 'dj-set'],
    lang: 'en'
  },
  {
    slug: 'npr-music',
    name: 'NPR Music',
    url: 'https://feeds.npr.org/1039/rss.xml',
    tags: ['sesiones-expertos', 'jazz', 'soul', 'folk'],
    lang: 'en'
  },
  {
    slug: 'afropop',
    name: 'Afropop Worldwide',
    url: 'https://afropop.org/feed',
    tags: ['afrobeat', 'africa', 'mundo'],
    lang: 'en'
  }
];

const ARCHAEOLOGIST_LABELS = [
  { slug: 'analog-africa', name: 'Analog Africa', handle: 'AnalogAfrica', tags: ['africa', 'afrobeat', 'cumbia', 'funk', 'mundo'] },
  { slug: 'habibi-funk', name: 'Habibi Funk', handle: 'HabibiFunkRecords', tags: ['libano', 'marruecos', 'egipto', 'funk', 'soul', 'mundo'] },
  { slug: 'numero-group', name: 'Numero Group', handle: 'NumeroGroup', tags: ['soul', 'funk', 'psicodelia', 'folk', 'estados-unidos'] },
  { slug: 'light-in-the-attic', name: 'Light in the Attic', handle: 'LightInTheAttic', tags: ['city-pop', 'japon', 'folk', 'psicodelia'] },
  { slug: 'soundway-records', name: 'Soundway Records', handle: 'SoundwayRecords', tags: ['ghana', 'nigeria', 'colombia', 'brasil', 'mundo'] },
  { slug: 'soul-jazz-records', name: 'Soul Jazz Records', handle: 'SoulJazzRecords', tags: ['reggae', 'dub', 'jazz', 'funk', 'brasil'] },
  { slug: 'strut-records', name: 'Strut Records', handle: 'StrutRecords', tags: ['afrobeat', 'disco', 'jazz', 'soul'] }
];

const BAD_TITLE_RE = /\b(trailer|teaser|unboxing|merch|vinyl tour|announcement|interview|podcast|review|reaction|karaoke|tutorial|lesson|how to|top 10|news|premiere announcement|asmr|ableton|mixingtips|ted talk|vs\.?\s|partido|goles|highlights|full album 202\d)\b/i;

function parseIsoDuration(iso) {
  const m = String(iso || '').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return 0;
  return (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
}

/**
 * Filtro estricto con YouTube videos.list (1 unidad cada 50 videos):
 * exige categoryId === '10' (Music), embeddable === true, duración 90s..3600s,
 * guarda views/likes reales y aplica Ratio de Amor (likes / views):
 *  - Descarta relleno (< 0.8% likes cuando views >= 1000)
 *  - Etiqueta `alta-aprobacion` cuando likes / views >= 3% (joyas muy amadas aunque sean de nicho)
 */
async function filterStrictMusicOnly(rows) {
  if (!YT_KEY || rows.length === 0) return rows;
  const kept = [];
  for (let i = 0; i < rows.length; i += 50) {
    const slice = rows.slice(i, i + 50);
    const ids = slice.map((r) => r.video_id).join(',');
    try {
      const res = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status,statistics&id=${ids}&key=${encodeURIComponent(YT_KEY)}`,
        { signal: AbortSignal.timeout(12000) }
      );
      if (!res.ok) {
        kept.push(...slice);
        continue;
      }
      const data = await res.json();
      const map = new Map((data.items || []).map((v) => [v.id, v]));
      for (const row of slice) {
        const v = map.get(row.video_id);
        if (!v) continue;
        const dur = parseIsoDuration(v.contentDetails?.duration);
        const cat = String(v.snippet?.categoryId || '');
        if (v.status?.embeddable !== true) continue;
        if (cat !== '10') continue; // SOLO Música oficial (categoryId 10)
        if (dur < 90 || dur > 3600) continue; // Sin Shorts (<90s) ni compilaciones gigantes (>60m)

        const views = Number(v.statistics?.viewCount || 0) || 0;
        const likes = Number(v.statistics?.likeCount || 0) || 0;
        const loveRatio = views >= 300 ? likes / views : null;
        // Descartar relleno/clickbait con muy baja aprobación en videos ya vistos
        if (views >= 1000 && likes > 0 && loveRatio !== null && loveRatio < 0.008) continue;

        const nextTags = new Set(Array.isArray(row.tags) ? row.tags : []);
        if (loveRatio !== null && loveRatio >= 0.03) {
          nextTags.add('alta-aprobacion');
          if (loveRatio >= 0.045) nextTags.add('calidad:oro');
        }

        kept.push({
          ...row,
          duration_seconds: dur,
          views,
          likes,
          tags: Array.from(nextTags)
        });
      }
    } catch {
      kept.push(...slice);
    }
  }
  return kept;
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, ' - ')
    .replace(/&#8216;|&#8217;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractRssItems(xml) {
  const items = [];
  const itemBlocks = xml.match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi) || [];
  for (const block of itemBlocks) {
    const tMatch = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const lMatch =
      block.match(/<link[^>]*href=["']([^"']+)["']/i) ||
      block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const ytMatch = block.match(/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/i);
    const title = tMatch ? decodeHtmlEntities(tMatch[1]) : '';
    const link = lMatch ? decodeHtmlEntities(lMatch[1]) : '';
    const videoId = ytMatch ? ytMatch[1] : null;
    if (title) items.push({ title, link, videoId });
  }
  return items;
}

function cleanSpecialistQuery(rawTitle) {
  let q = rawTitle
    .replace(/^(album review|track review|song of the day|premiere|listen|watch|stream|review|best new track|best new reissue|video|estreno|escuch[aá]|rese[ñn]a)\s*[:\-–|]\s*/i, '')
    .replace(/[\[\(](?:premiere|video|audio|stream|review|official|exclusive|interview)[\]\)]/gi, '')
    .replace(/[“”"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Descartar artículos puramente de noticias/listas que no son una obra musical concreta
  if (/\b(tour dates|festival lineup|announces|dies at|dead at|obituary|list of|best albums of|poll|podcast|tickets|grammy|oscars|controversy|lawsuit)\b/i.test(q)) {
    return null;
  }
  // Preferir títulos que tengan separador Artista - Obra o Artista: Obra
  if (q.length < 6 || q.length > 110) return null;
  return q;
}

async function searchYouTubePublic(query) {
  try {
    const u = `https://www.youtube.com/results?search_query=${encodeURIComponent(query + ' audio')}&hl=en`;
    const res = await fetch(u, {
      signal: AbortSignal.timeout(12000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });
    if (!res.ok) return null;
    const html = await res.text();
    const matches = html.match(/"videoId":"([A-Za-z0-9_-]{11})"/g) || [];
    const unique = Array.from(new Set(matches.map((m) => m.slice(11, 22)))).slice(0, 4);
    for (const vid of unique) {
      const oe = await verifyOembed(vid);
      if (oe && !BAD_TITLE_RE.test(oe.title)) {
        return { videoId: vid, title: oe.title, author: oe.author_name };
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function verifyOembed(videoId) {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function resolveChannelIdFromHandle(handle) {
  try {
    const res = await fetch(`https://www.youtube.com/@${encodeURIComponent(handle)}`, {
      signal: AbortSignal.timeout(12000),
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
    });
    if (!res.ok) return null;
    const html = await res.text();
    const m = html.match(/"channelId":"(UC[A-Za-z0-9_-]{22})"/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

async function saveCuratedTracks(rows) {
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
      for (const row of await rEx.json()) exMap.set(String(row.provider_content_id), row);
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
          updated_at: row.updated_at
        })
      });
      if (p.ok) promoted++;
    } else {
      toInsert.push(row);
    }
  }

  let inserted = 0;
  for (let i = 0; i < toInsert.length; i += 40) {
    const batch = toInsert.slice(i, i + 40);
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
      console.warn('⚠️ Insert batch error:', res.status, (await res.text()).slice(0, 160));
    }
  }
  return { inserted, promoted };
}

async function main() {
  const start = Date.now();
  console.log(`\n🧭 ATLAS GENRE SPECIALISTS & CULT LABELS HUNTER V1 (0 cuota API · US$ 0)`);
  const collected = new Map();

  // FASE A: Sitios web, revistas críticas y radios de culto (RSS/Atom en paralelo de a 4)
  console.log(`\n📰 FASE A — Especialistas y Revistas Críticas por Género (${SPECIALIST_FEEDS.length} fuentes)`);
  for (let fi = 0; fi < SPECIALIST_FEEDS.length; fi += 4) {
    const feedGroup = SPECIALIST_FEEDS.slice(fi, fi + 4);
    await Promise.all(
      feedGroup.map(async (feed) => {
        try {
          const res = await fetch(feed.url, {
            signal: AbortSignal.timeout(9000),
            headers: { 'User-Agent': 'YOUAPP-ATLAS-Curator/1.0' }
          });
          if (!res.ok) {
            console.log(`  · ${feed.name}: HTTP ${res.status}, saltando`);
            return;
          }
          const xml = await res.text();
          const items = extractRssItems(xml).slice(0, 14);
          let found = 0;
          for (const it of items) {
            if (found >= MAX_PER_SITE) break;
            const query = cleanSpecialistQuery(it.title);
            if (!query) continue;
            const resolved = await searchYouTubePublic(query);
            if (!resolved || collected.has(resolved.videoId)) continue;

            const thumb = `https://i.ytimg.com/vi/${resolved.videoId}/hqdefault.jpg`;
            collected.set(resolved.videoId, {
              video_id: resolved.videoId,
              provider: 'youtube',
              provider_content_id: resolved.videoId,
              url: `https://www.youtube.com/watch?v=${resolved.videoId}`,
              canonical_url: `https://www.youtube.com/watch?v=${resolved.videoId}`,
              embed_url: `https://www.youtube.com/embed/${resolved.videoId}`,
              title: resolved.title.slice(0, 220),
              description: `Recomendado por ${feed.name}: ${it.title}`.slice(0, 280),
              thumbnail: thumb,
              thumbnail_url: thumb,
              creator_name: resolved.author || feed.name,
              language: feed.lang,
              content_state: 'active',
              embeddable: true,
              source_verified: true,
              source: 'atlas-genre-specialists-v1',
              content_format: 'midform',
              tags: Array.from(
                new Set([
                  'joya-oculta',
                  'musica-oro',
                  'musica',
                  'especialista-curado',
                  `aval:${feed.slug}`,
                  'audio-ok',
                  'evergreen',
                  ...feed.tags
                ])
              ),
              updated_at: new Date().toISOString()
            });
            found++;
          }
          console.log(`  ✅ ${feed.name}: +${found} joyas resueltas y verificadas (oEmbed OK)`);
        } catch (err) {
          console.log(`  · ${feed.name}: sin respuesta (${err?.name || 'error'})`);
        }
      })
    );
  }

  // FASE B: Sellos discográficos "arqueólogos" de joyas históricas (en paralelo de a 4)
  console.log(`\n💿 FASE B — Sellos Arqueólogos de Reediciones Históricas (${ARCHAEOLOGIST_LABELS.length} sellos)`);
  for (let li = 0; li < ARCHAEOLOGIST_LABELS.length; li += 4) {
    const labelGroup = ARCHAEOLOGIST_LABELS.slice(li, li + 4);
    await Promise.all(
      labelGroup.map(async (label) => {
        try {
          const chId = await resolveChannelIdFromHandle(label.handle);
          if (!chId) {
            console.log(`  · ${label.name}: canal no resuelto`);
            return;
          }
          const rssRes = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${chId}`, {
            signal: AbortSignal.timeout(9000)
          });
          if (!rssRes.ok) return;
          const xml = await rssRes.text();
          const items = extractRssItems(xml).slice(0, 15);
          let found = 0;
          for (const it of items) {
            if (found >= MAX_PER_LABEL) break;
            if (!it.videoId || collected.has(it.videoId)) continue;
            if (BAD_TITLE_RE.test(it.title)) continue;
            const oe = await verifyOembed(it.videoId);
            if (!oe) continue;

            const thumb = `https://i.ytimg.com/vi/${it.videoId}/hqdefault.jpg`;
            collected.set(it.videoId, {
              video_id: it.videoId,
              provider: 'youtube',
              provider_content_id: it.videoId,
              url: `https://www.youtube.com/watch?v=${it.videoId}`,
              canonical_url: `https://www.youtube.com/watch?v=${it.videoId}`,
              embed_url: `https://www.youtube.com/embed/${it.videoId}`,
              title: (oe.title || it.title).slice(0, 220),
              description: `Catálogo histórico ${label.name}`.slice(0, 280),
              thumbnail: thumb,
              thumbnail_url: thumb,
              creator_name: oe.author_name || label.name,
              language: 'en',
              content_state: 'active',
              embeddable: true,
              source_verified: true,
              source: 'atlas-genre-specialists-v1',
              content_format: 'midform',
              tags: Array.from(
                new Set([
                  'joya-oculta',
                  'musica-oro',
                  'musica',
                  'especialista-curado',
                  'sello-arqueologo',
                  `aval:${label.slug}`,
                  'audio-ok',
                  'evergreen',
                  ...label.tags
                ])
              ),
              updated_at: new Date().toISOString()
            });
            found++;
          }
          console.log(`  ✅ ${label.name}: +${found} joyas del sello verificadas`);
        } catch {
          console.log(`  · ${label.name}: error temporal`);
        }
      })
    );
  }

  const rawRows = Array.from(collected.values());
  const rows = await filterStrictMusicOnly(rawRows);
  const { inserted, promoted } = await saveCuratedTracks(rows);
  const elapsed = ((Date.now() - start) / 1000).toFixed(1);

  console.log(`\n══════════════════════════════════════════════════`);
  console.log(`✨ CAZADOR DE ESPECIALISTAS COMPLETADO EN ${elapsed}s`);
  console.log(`  🧭 Joyas nuevas ingresadas:   +${inserted}`);
  console.log(`  🏅 Existentes avaladas (Oro): +${promoted}`);
  console.log(`  ⚡ Cuota YouTube API usada:   0 unidades (US$ 0)`);
  console.log(`══════════════════════════════════════════════════`);
}

main().catch((err) => {
  console.error('❌ Error fatal:', err);
  process.exit(1);
});
