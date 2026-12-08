#!/usr/bin/env node
/**
 * ATLAS Música Platino Expander V1 — Top 25 Fuentes Reales (US$ 0 · ~230u YouTube API)
 *
 * Cosecha profundo (hasta 200 videos por fuente) de las 25 mejores fuentes comprobadas:
 *  - Sesiones íntimas en vivo: NPR Music, KEXP, Audiotree, Sofar, COLORS, Blogothèque,
 *    Paste, Jam in the Van, Mahogany, ARTE Concert, KCRW, Triple J, From The Basement.
 *  - Sellos históricos/arqueólogos: Fania, Light in the Attic, Daptone, Blue Note, ECM,
 *    Analog Africa, Habibi Funk, Numero Group, Stones Throw, Ninja Tune, Big Crown, Strut.
 *
 * Compuerta Platino estricta:
 *  - categoryId === '10' (Música oficial)
 *  - embeddable === true & public
 *  - Cero charlas/reseñas/entrevistas/tráilers (`TALK_ABOUT_MUSIC_RE`)
 *  - Duración 1:30 a 40:00 min
 *  - Ratio de Amor `likes / views >= 3.2%` (con >= 300 vistas y >= 15 likes)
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
const YT_KEY = ENV.YOUTUBE_API_KEY || ENV.VITE_YOUTUBE_API_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY || !YT_KEY) {
  console.error('❌ Faltan SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o YOUTUBE_API_KEY');
  process.exit(1);
}

const MIN_RATIO = 0.032; // >= 3.2% likes/views
let ytUnits = 0;

const TALK_ABOUT_MUSIC_RE = new RegExp(
  [
    '\\b(la historia de|historia del|historia de la|mi banda favorita|rese[ñn]a|reediciones|recomendaciones|top \\d+|mejores discos|mejores canciones|an[aá]lisis|explicado|explicaci[oó]n|entrevista|documental|curiosidades|por qu[eé]|c[oó]mo tocar|como tocar|tutorial|reacci[oó]n|reaccionando|escuchando por primera vez|escucho por primera vez|unboxing|colecci[oó]n de vinilos|mi colecci[oó]n|charla|podcast|ranking|tier list|detr[aá]s de c[aá]maras|episodio|discos que debes|conoce a|qui[eé]n fue|biograf[ií]a|significado de|a trav[eé]s de los a[ñn]os|parte \\d+|cap[ií]tulo \\d+|hablan de composici[oó]n|mis guitarristas favoritos)\\b',
    '\\b(a hist[oó]ria d[eo]|hist[oó]ria d[eo]|para conhecer|recomenda[çc][õo]es|meus discos|cole[çc][ãa]o|document[aá]rio|an[aá]lise|reagindo|react|melhores discos|melhores m[uú]sicas|resenha|falando sobre|conhe[çc]a|guia de|tudo sobre|lado a/lado b|o som que moldou|a verdade por tr[aá]s|teoria musical)\\b',
    '\\b(the story of|an untold story|untold story|history of|explained|top \\d+|best albums|album review|track review|reviewed|record collection|vinyl haul|vinyl collection|vinyl tour|vinyl finds|recent .* pickups|recent vinyl spins|vinyl spins|what\'s in my bag|whats in my bag|reaction|reacts|first time hearing|breakdown|deep dive|documentary|interview|full itw|making of|behind the scenes|behind the song|the secret behind|shoot sketch|mv shoot|backstage|soundcheck|episode|lesson|how to play|gear talk|gear review|rig rundown|ranked|discography|essential albums|\\d+ artists|talking about|listening to|why it seems|why .+ is|guide to|what happened to|the genius of|how .+ made|inside the|unpacking|dissecting|chopping up|teaser|trailer|promo|vlog|q&a|announcement|merch|tour dates|talks about|speaks on|reflects on|reveals new album|picks out his|best new music)\\b',
    '\\b(surcos de jazz|som de peso|garimpo sonoro|rad luza|theneedledrop|fantano|jaime altozano|jaime heras|shauntrack|alvinsch|rick beato|polyphonic|middle 8|trash theory|mic the snare|deep cuts|vinyl rewind|too many records|ten-minute record reviews|alta fidelidade|amoeba|life of the record|alex ball|anthony marinelli|ken micallef|jazz vinyl audiophile|ignacio varchausky|vinyl piper|barakapdub|analog archive|ferdi_discos|dayone reacts|joe session|45 rpm audiophile|the pressing matters|lp professor|tunes from the man cave|the vinyl guru|melomano414|miedo a la m[uú]sica|fonosfera)\\b'
  ].join('|'),
  'i'
);

const TOP_SOURCES = [
  // Sesiones íntimas en vivo (#1 en Ratio de Amor)
  { handle: 'nprmusic', label: 'NPR Music', pages: 4, tags: ['sesiones-expertos', 'tiny-desk', 'tipo:sesion_intima'] },
  { handle: 'kexp', label: 'KEXP', pages: 4, tags: ['sesiones-expertos', 'indie', 'tipo:sesion_intima'] },
  { handle: 'audiotree', label: 'Audiotree', pages: 4, tags: ['sesiones-expertos', 'indie', 'tipo:sesion_intima'] },
  { handle: 'SofarSounds', label: 'Sofar Sounds', pages: 4, tags: ['sesiones-expertos', 'acustico', 'tipo:sesion_intima'] },
  { handle: 'COLORSxSTUDIOS', label: 'COLORS', pages: 4, tags: ['sesiones-expertos', 'soul', 'tipo:sesion_intima'] },
  { handle: 'blogotheque', label: 'La Blogothèque', pages: 4, tags: ['sesiones-expertos', 'acustico', 'francia', 'tipo:sesion_intima'] },
  { handle: 'PasteMagazine', label: 'Paste Studio', pages: 3, tags: ['sesiones-expertos', 'folk', 'tipo:sesion_intima'] },
  { handle: 'JamInTheVan', label: 'Jam in the Van', pages: 3, tags: ['sesiones-expertos', 'rock', 'tipo:sesion_intima'] },
  { handle: 'MahoganySessions', label: 'Mahogany Sessions', pages: 3, tags: ['sesiones-expertos', 'acustico', 'tipo:sesion_intima'] },
  { handle: 'ARTEConcert', label: 'ARTE Concert', pages: 4, tags: ['sesiones-expertos', 'concierto-vivo', 'tipo:concierto_vivo'] },
  { handle: 'KCRW', label: 'KCRW', pages: 3, tags: ['sesiones-expertos', 'indie', 'tipo:sesion_intima'] },
  { handle: 'triplej', label: 'Triple J Like A Version', pages: 3, tags: ['sesiones-expertos', 'indie', 'tipo:sesion_intima'] },
  { handle: 'FromTheBasement', label: 'From The Basement', pages: 3, tags: ['sesiones-expertos', 'rock', 'tipo:sesion_intima'] },
  // Sellos discográficos históricos / arqueólogos
  { handle: 'FaniaRecords', label: 'Fania Records', pages: 4, tags: ['sello-arqueologo', 'salsa', 'latin-jazz', 'latinoamerica'] },
  { handle: 'LightInTheAttic', label: 'Light in the Attic', pages: 4, tags: ['sello-arqueologo', 'city-pop', 'folk', 'psicodelia'] },
  { handle: 'DaptoneRecords', label: 'Daptone Records', pages: 4, tags: ['sello-arqueologo', 'soul', 'funk'] },
  { handle: 'BlueNoteRecords', label: 'Blue Note Records', pages: 4, tags: ['sello-arqueologo', 'jazz'] },
  { handle: 'ECMRecords', label: 'ECM Records', pages: 3, tags: ['sello-arqueologo', 'jazz', 'ambient'] },
  { handle: 'AnalogAfrica', label: 'Analog Africa', pages: 4, tags: ['sello-arqueologo', 'africa', 'afrobeat', 'cumbia'] },
  { handle: 'HabibiFunk', label: 'Habibi Funk', pages: 3, tags: ['sello-arqueologo', 'funk', 'soul', 'mundo'] },
  { handle: 'NumeroGroup', label: 'Numero Group', pages: 4, tags: ['sello-arqueologo', 'soul', 'funk', 'psicodelia'] },
  { handle: 'StonesThrow', label: 'Stones Throw', pages: 4, tags: ['sello-arqueologo', 'soul', 'funk', 'hip-hop'] },
  { handle: 'NinjaTune', label: 'Ninja Tune', pages: 4, tags: ['sello-arqueologo', 'electronica', 'jazz'] },
  { handle: 'BigCrownRecords', label: 'Big Crown Records', pages: 3, tags: ['sello-arqueologo', 'soul', 'funk'] },
  { handle: 'StrutRecords', label: 'Strut Records', pages: 3, tags: ['sello-arqueologo', 'afrobeat', 'disco', 'jazz'] }
];

async function ytGet(endpoint, params) {
  const u = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
  }
  u.searchParams.set('key', YT_KEY);
  ytUnits++;
  const res = await fetch(u.toString(), { signal: AbortSignal.timeout(15000) });
  if (!res.ok) return null;
  return await res.json();
}

function parseIsoDuration(iso) {
  const m = String(iso || '').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return 0;
  return (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
}

function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function cleanText(str, maxLen) {
  return String(str || '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLen);
}

async function saveRows(rows) {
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
          views: row.views,
          likes: row.likes,
          duration_seconds: row.duration_seconds,
          duration_text: row.duration_text,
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
    if (res.ok) inserted += batch.length;
  }
  return { inserted, promoted };
}

async function main() {
  const start = Date.now();
  console.log(`\n💎 EXPANSIÓN MÚSICA PLATINO — TOP 25 FUENTES DE CULTO (US$ 0)`);
  const collected = new Map();

  for (const src of TOP_SOURCES) {
    try {
      const chData = await ytGet('channels', { part: 'contentDetails,snippet', forHandle: src.handle });
      const ch = chData?.items?.[0];
      const uploadsId = ch?.contentDetails?.relatedPlaylists?.uploads;
      if (!uploadsId) {
        console.log(`  · @${src.handle}: handle no encontrado`);
        continue;
      }

      const ids = [];
      let pageToken = '';
      for (let p = 0; p < src.pages; p++) {
        const pl = await ytGet('playlistItems', {
          part: 'contentDetails',
          playlistId: uploadsId,
          maxResults: 50,
          pageToken
        });
        if (!pl?.items?.length) break;
        for (const it of pl.items) {
          const vid = it?.contentDetails?.videoId;
          if (vid && /^[A-Za-z0-9_-]{11}$/.test(vid)) ids.push(vid);
        }
        pageToken = pl.nextPageToken || '';
        if (!pageToken) break;
      }
      const uniqueIds = Array.from(new Set(ids));
      let keptSrc = 0;

      for (let i = 0; i < uniqueIds.length; i += 50) {
        const chunk = uniqueIds.slice(i, i + 50);
        const vData = await ytGet('videos', {
          part: 'snippet,contentDetails,status,statistics',
          id: chunk.join(',')
        });
        for (const v of vData?.items || []) {
          const vid = v.id;
          if (!vid || collected.has(vid)) continue;
          if (v.status?.embeddable !== true || v.status?.privacyStatus !== 'public') continue;
          if (String(v.snippet?.categoryId || '') !== '10') continue;
          const title = cleanText(v.snippet?.title, 220);
          const channelTitle = cleanText(v.snippet?.channelTitle || src.label, 120);
          if (!title || TALK_ABOUT_MUSIC_RE.test(`${title} ${channelTitle}`)) continue;

          const dur = parseIsoDuration(v.contentDetails?.duration);
          if (dur < 90 || dur > 2400) continue;
          const views = Number(v.statistics?.viewCount || 0) || 0;
          const likes = Number(v.statistics?.likeCount || 0) || 0;
          if (views < 300 || likes < 15) continue;
          const ratio = likes / views;
          if (ratio < MIN_RATIO || ratio > 0.35) continue;

          const thumb =
            v.snippet?.thumbnails?.high?.url ||
            v.snippet?.thumbnails?.medium?.url ||
            `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;

          collected.set(vid, {
            video_id: vid,
            provider: 'youtube',
            provider_content_id: vid,
            url: `https://www.youtube.com/watch?v=${vid}`,
            canonical_url: `https://www.youtube.com/watch?v=${vid}`,
            embed_url: `https://www.youtube.com/embed/${vid}`,
            title,
            description: `Música Platino · ${src.label} (${(ratio * 100).toFixed(1)}% aprobación)`,
            thumbnail: thumb,
            thumbnail_url: thumb,
            creator_name: channelTitle,
            duration_seconds: dur,
            duration_text: formatDuration(dur),
            views,
            likes,
            language: 'en',
            published_at: v.snippet?.publishedAt || null,
            content_state: 'active',
            embeddable: true,
            source_verified: true,
            source: 'atlas-platino-top25-v1',
            content_format: dur >= 900 ? 'longform' : 'midform',
            tags: Array.from(
              new Set([
                'musica-platino',
                'ratio-de-amor',
                'alta-aprobacion',
                'calidad:oro',
                'musica-oro',
                'joya-oculta',
                'musica',
                'audio-ok',
                'evergreen',
                ...src.tags
              ])
            ),
            updated_at: new Date().toISOString()
          });
          keptSrc++;
        }
      }
      console.log(`  ✅ ${src.label}: +${keptSrc} Platino (>=3.2% likes/vistas) de ${uniqueIds.length} revisados (cuota acum: ${ytUnits}u)`);
    } catch {
      console.log(`  · @${src.handle}: error temporal`);
    }
  }

  const rows = Array.from(collected.values());
  const { inserted, promoted } = await saveRows(rows);
  const elapsed = ((Date.now() - start) / 1000).toFixed(1);

  console.log(`\n══════════════════════════════════════════════════`);
  console.log(`💎 EXPANSIÓN MÚSICA PLATINO COMPLETADA EN ${elapsed}s`);
  console.log(`  ✨ Nuevos Platino ingresados:  +${inserted}`);
  console.log(`  🏅 Existentes ascendidos:      +${promoted}`);
  console.log(`  ⚡ Cuota YouTube API usada:    ${ytUnits} / 10.000 unidades (US$ 0)`);
  console.log(`══════════════════════════════════════════════════`);
}

main().catch((err) => {
  console.error('❌ Error fatal:', err);
  process.exit(1);
});
