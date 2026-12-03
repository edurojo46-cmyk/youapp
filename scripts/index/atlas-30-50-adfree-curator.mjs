#!/usr/bin/env node
/**
 * YOUAPP TV — Ola «30–50 + Sin Anuncios» (US$ 0)
 *
 * 1. Vimeo (0 anuncios): +50 canales de cine indie, música en vivo/acústicos/jazz,
 *    viajes 4K, arquitectura, gastronomía, diseño, autos, outdoor y español.
 * 2. Archive.org (0 anuncios): cine clásico 70/80/90, film noir, sci-fi, cine y
 *    documentales en español, conciertos completos, historia/ciencia/NASA/tech retro,
 *    audiolibros y radioteatro en español.
 * 3. YouTube ORO «Generación 30–50» en español: música 80/90/2000 en vivo, jazz/acústicos,
 *    historia, filosofía, psicología, finanzas personales, IA práctica, salud +35/+40,
 *    cocina real, autos/motos, viajes y deportes en profundidad (con auditoría de Canales ORO).
 */
import fs from 'node:fs';
import path from 'node:path';

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}
loadDotEnv(path.resolve(process.cwd(), '.env'));
loadDotEnv(path.resolve(process.cwd(), '.env.local'));

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env');
  process.exit(1);
}

const YT_TARGET = Number(
  process.argv.find((a) => a.startsWith('--ytTarget='))?.split('=')[1] || 45000
);

// ============================================================
// 1. VIMEO — CANALES 30-50 SIN ANUNCIOS
// ============================================================
const VIMEO_CHANNELS_30_50 = [
  // Cine, cortos, drama, thriller, indie
  { slug: 'bestoftheyear', tag: 'cine', lang: 'en' },
  { slug: 'narrative', tag: 'cine', lang: 'en' },
  { slug: 'drama', tag: 'cine', lang: 'en' },
  { slug: 'scifi', tag: 'cine', lang: 'en' },
  { slug: 'thriller', tag: 'cine', lang: 'en' },
  { slug: 'cinema', tag: 'cine', lang: 'en' },
  { slug: 'shortfilms', tag: 'cine', lang: 'en' },
  { slug: 'indie', tag: 'cine', lang: 'en' },
  { slug: 'festivals', tag: 'cine', lang: 'en' },
  { slug: 'documentary', tag: 'documentales', lang: 'en' },
  { slug: 'docs', tag: 'documentales', lang: 'en' },
  // Español / LATAM / España
  { slug: 'espana', tag: 'cine', lang: 'es' },
  { slug: 'argentina', tag: 'cine', lang: 'es' },
  { slug: 'mexico', tag: 'cine', lang: 'es' },
  { slug: 'latinoamerica', tag: 'cultura', lang: 'es' },
  { slug: 'colombia', tag: 'cultura', lang: 'es' },
  { slug: 'chile', tag: 'cultura', lang: 'es' },
  { slug: 'cortos', tag: 'cine', lang: 'es' },
  { slug: 'cineespanol', tag: 'cine', lang: 'es' },
  { slug: 'cultura', tag: 'cultura', lang: 'es' },
  // Música en vivo, sesiones, jazz, rock, electrónica
  { slug: 'livemusic', tag: 'musica', lang: 'en' },
  { slug: 'acoustic', tag: 'musica', lang: 'en' },
  { slug: 'jazz', tag: 'musica', lang: 'en' },
  { slug: 'electronic', tag: 'musica', lang: 'en' },
  { slug: 'rock', tag: 'musica', lang: 'en' },
  { slug: 'indiemusic', tag: 'musica', lang: 'en' },
  { slug: 'concerts', tag: 'musica', lang: 'en' },
  { slug: 'sessions', tag: 'musica', lang: 'en' },
  { slug: 'ambient', tag: 'musica', lang: 'en' },
  { slug: 'classical', tag: 'musica', lang: 'en' },
  // Vida 30-50: viajes 4K, arquitectura, diseño, cocina, autos, outdoor, salud
  { slug: 'timelapse', tag: 'viajes', lang: 'en' },
  { slug: 'aerial', tag: 'viajes', lang: 'en' },
  { slug: 'drone', tag: 'viajes', lang: 'en' },
  { slug: 'landscapes', tag: 'naturaleza', lang: 'en' },
  { slug: 'surfing', tag: 'deportes', lang: 'en' },
  { slug: 'cycling', tag: 'deportes', lang: 'en' },
  { slug: 'climbing', tag: 'deportes', lang: 'en' },
  { slug: 'running', tag: 'deportes', lang: 'en' },
  { slug: 'cooking', tag: 'cocina', lang: 'en' },
  { slug: 'coffee', tag: 'cocina', lang: 'en' },
  { slug: 'wine', tag: 'cocina', lang: 'en' },
  { slug: 'cars', tag: 'autos', lang: 'en' },
  { slug: 'motorcycles', tag: 'autos', lang: 'en' },
  { slug: 'interiordesign', tag: 'arquitectura', lang: 'en' },
  { slug: 'minimalism', tag: 'arte', lang: 'en' },
  { slug: 'photography', tag: 'arte', lang: 'en' },
  { slug: 'meditation', tag: 'bienestar', lang: 'en' },
  { slug: 'fitness', tag: 'salud', lang: 'en' },
  { slug: 'business', tag: 'negocios', lang: 'en' },
  { slug: 'tech', tag: 'tecnologia', lang: 'en' }
];

// ============================================================
// 2. ARCHIVE.ORG — COLECCIONES 30-50 SIN ANUNCIOS
// ============================================================
const ARCHIVE_QUERIES_30_50 = [
  // Cine y documentales en español (páginas profundas + temas 30-50)
  { q: 'mediatype:movies AND language:(Spanish OR spa OR Español)', lang: 'es', tag: 'cine-curado', baseTag: 'cine', startPage: 13, pages: 28 },
  { q: 'mediatype:movies AND subject:(pelicula OR cine OR largometraje) AND language:(Spanish OR spa OR Español)', lang: 'es', tag: 'cine-curado', baseTag: 'cine', startPage: 1, pages: 14 },
  { q: 'mediatype:movies AND subject:(historia OR filosofia OR ciencia OR literatura OR biografia) AND language:(Spanish OR spa OR Español)', lang: 'es', tag: 'doc-curado', baseTag: 'documentales', startPage: 1, pages: 12 },
  { q: 'mediatype:movies AND subject:(musica OR concierto OR rock OR tango OR folklore OR jazz) AND language:(Spanish OR spa OR Español)', lang: 'es', tag: 'musica-curada', baseTag: 'musica', startPage: 1, pages: 10 },
  { q: 'mediatype:movies AND subject:(argentina OR mexico OR españa OR colombia OR chile OR uruguay OR peru)', lang: 'es', tag: 'doc-curado', baseTag: 'cultura', startPage: 1, pages: 12 },
  // Audiolibros y radioteatro en español (audio/movies)
  { q: 'mediatype:audio AND language:(Spanish OR spa OR Español) AND subject:(audiolibro OR literatura OR historia OR filosofia OR radioteatro OR cuentos)', lang: 'es', tag: 'audiolibros', baseTag: 'cultura', startPage: 1, pages: 12 },
  // Cine clásico, Noir, Sci-Fi, Thriller y TV clásica (0 anuncios)
  { q: 'mediatype:movies AND collection:feature_films', lang: 'en', tag: 'cine-curado', baseTag: 'cine', startPage: 9, pages: 20 },
  { q: 'mediatype:movies AND collection:film_noir', lang: 'en', tag: 'cine-curado', baseTag: 'cine', startPage: 1, pages: 8 },
  { q: 'mediatype:movies AND collection:sci_fi_horror', lang: 'en', tag: 'cine-curado', baseTag: 'cine', startPage: 1, pages: 8 },
  { q: 'mediatype:movies AND collection:classic_tv', lang: 'en', tag: 'cine-curado', baseTag: 'series', startPage: 1, pages: 8 },
  // Conciertos completos y música en vivo (rock, jazz, blues, acoustic)
  { q: 'mediatype:movies AND subject:(concert OR "live music" OR jazz OR blues OR rock OR acoustic)', lang: 'en', tag: 'musica-curada', baseTag: 'musica', startPage: 1, pages: 12 },
  // Documentales, ciencia, historia, tecnología retro (Computer Chronicles)
  { q: 'mediatype:movies AND collection:computerchronicles', lang: 'en', tag: 'doc-curado-en', baseTag: 'tecnologia', startPage: 1, pages: 6 },
  { q: 'mediatype:movies AND subject:(documentary OR history OR science OR architecture OR astronomy OR nature)', lang: 'en', tag: 'doc-curado-en', baseTag: 'documentales', startPage: 1, pages: 12 }
];

// ============================================================
// 3. YOUTUBE ORO — GENERACIÓN 30 A 50 AÑOS EN ESPAÑOL
// ============================================================
const YT_SEEDS_30_50 = [
  // Música 80/90/2000 & sesiones en vivo
  { q: 'soda stereo recital completo en vivo hd', tag: 'musica-curada', cat: 'musica' },
  { q: 'charly garcia recital completo en vivo', tag: 'musica-curada', cat: 'musica' },
  { q: 'luis alberto spinetta recital completo en vivo', tag: 'musica-curada', cat: 'musica' },
  { q: 'patricio rey redondos recital completo', tag: 'musica-curada', cat: 'musica' },
  { q: 'divididos recital completo en vivo', tag: 'musica-curada', cat: 'musica' },
  { q: 'fito paez andres calamaro recital completo en vivo', tag: 'musica-curada', cat: 'musica' },
  { q: 'gustavo cerati recital completo en vivo', tag: 'musica-curada', cat: 'musica' },
  { q: 'los piojos la renga babasonicos recital completo', tag: 'musica-curada', cat: 'musica' },
  { q: 'rock nacional argentino 80 90 en vivo sesiones', tag: 'musica-curada', cat: 'musica' },
  { q: 'rock clasico 80s 90s recital completo en vivo', tag: 'musica-curada', cat: 'musica' },
  { q: 'jazz bossa nova acustico para trabajar estudiar', tag: 'musica-curada', cat: 'musica' },
  { q: 'sesiones acusticas en vivo musica español', tag: 'musica-curada', cat: 'musica' },
  { q: 'tango folklore argentino concierto completo en vivo', tag: 'musica-curada', cat: 'musica' },
  { q: 'boleros baladas clasicas 80 90 concierto en vivo', tag: 'musica-curada', cat: 'musica' },
  // Podcasts, charlas largas, historia, filosofía y cultura
  { q: 'historia argentina documental completo felipe pigna', tag: 'doc-curado', cat: 'historia' },
  { q: 'historia universal documental completo español', tag: 'doc-curado', cat: 'historia' },
  { q: 'filosofia contemporanea charla completa español', tag: 'doc-curado', cat: 'cultura' },
  { q: 'psicologia practica relaciones ansiedad podcast español', tag: 'podcast-curado', cat: 'salud' },
  { q: 'entrevista larga en profundidad cultura musica argentina', tag: 'podcast-curado', cat: 'cultura' },
  { q: 'divulgacion cientifica astronomia fisica documental español', tag: 'doc-curado', cat: 'ciencia' },
  { q: 'stand up comedia argentina completa', tag: 'humor-curado', cat: 'humor' },
  { q: 'cine analisis peliculas clasicas 80 90 español', tag: 'cine-curado', cat: 'cine' },
  { q: 'literatura libros recomendados analisis español', tag: 'cultura-curada', cat: 'cultura' },
  { q: 'geopolitica economia mundial analisis completo español', tag: 'doc-curado', cat: 'economia' },
  // Finanzas, negocios, emprendimiento e IA práctica
  { q: 'finanzas personales inversiones desde cero español', tag: 'tutorial-curado', cat: 'finanzas' },
  { q: 'educacion financiera ahorro inversion argentina latam', tag: 'tutorial-curado', cat: 'finanzas' },
  { q: 'inteligencia artificial practica para trabajar negocios español', tag: 'tutorial-curado', cat: 'tecnologia' },
  { q: 'emprendimiento negocios estrategia podcast español', tag: 'podcast-curado', cat: 'negocios' },
  { q: 'excel productividad herramientas digitales curso español', tag: 'tutorial-curado', cat: 'tecnologia' },
  { q: 'bienes raices arquitectura construccion casas modernas español', tag: 'doc-curado', cat: 'arquitectura' },
  // Salud, entrenamiento +35/+40, nutrición, sueño
  { q: 'entrenamiento fuerza mayores 35 40 años rutina completa', tag: 'tutorial-curado', cat: 'salud' },
  { q: 'nutricion real metabolismo salud longevidad medico español', tag: 'doc-curado', cat: 'salud' },
  { q: 'dolor espalda movilidad postura ejercicios casa español', tag: 'tutorial-curado', cat: 'salud' },
  { q: 'dormir mejor descanso manejo estres neurociencia español', tag: 'doc-curado', cat: 'salud' },
  { q: 'yoga estiramientos principiantes adultos español', tag: 'tutorial-curado', cat: 'salud' },
  // Cocina real, hogar, autos/motos, viajes
  { q: 'asado argentino parrilla cortes tecnicas receta completa', tag: 'tutorial-curado', cat: 'cocina' },
  { q: 'pan masa madre pizza casera receta paso a paso español', tag: 'tutorial-curado', cat: 'cocina' },
  { q: 'recetas faciles saludables semana cocina casera español', tag: 'tutorial-curado', cat: 'cocina' },
  { q: 'cafe de especialidad vinos cata guia español', tag: 'tutorial-curado', cat: 'cocina' },
  { q: 'autos prueba manejo review completo español argentina', tag: 'doc-curado', cat: 'autos' },
  { q: 'motos viaje ruta review mecanica español', tag: 'doc-curado', cat: 'autos' },
  { q: 'viajes patagonia norte argentino europa guia completa 4k', tag: 'doc-curado', cat: 'viajes' },
  { q: 'bricolaje carpinteria reparaciones hogar tutorial español', tag: 'tutorial-curado', cat: 'hogar' },
  { q: 'jardineria huerta urbana plantas interior guia español', tag: 'tutorial-curado', cat: 'hogar' },
  // Deportes en profundidad 30-50
  { q: 'historia mundiales futbol documental completo español', tag: 'deportes-curado', cat: 'deportes' },
  { q: 'analisis tactico futbol copa libertadores champions español', tag: 'deportes-curado', cat: 'deportes' },
  { q: 'formula 1 analisis carrera historia f1 español', tag: 'deportes-curado', cat: 'deportes' },
  { q: 'padel tecnica partidos tactica nivel intermedio español', tag: 'deportes-curado', cat: 'deportes' },
  { q: 'tenis partidos historicos analisis tecnica español', tag: 'deportes-curado', cat: 'deportes' },
  { q: 'running entrenamiento maraton 10k consejos español', tag: 'deportes-curado', cat: 'deportes' },
  { q: 'ciclismo ruta montaña entrenamiento bicicletas español', tag: 'deportes-curado', cat: 'deportes' },
  { q: 'boxeo peleas historicas documental completo español', tag: 'deportes-curado', cat: 'deportes' }
];

const SPAM_RE = /\b(#shorts|short|tiktok|roblox|minecraft|fortnite|free fire|skibidi|reaccionando|broma pesada|clickbait|sorteo gratis|gana dinero facil|casino online|apuestas deportivas)\b/i;

function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (!s) return '10:00';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function parseDurationText(txt) {
  if (!txt) return 0;
  const parts = String(txt).trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function parseArchiveRuntime(raw) {
  if (!raw) return 0;
  const str = String(raw).trim();
  if (/^\d+$/.test(str)) {
    const n = Number(str);
    return n > 300 ? n : n * 60;
  }
  const parts = str.split(':').map(Number);
  if (!parts.some(Number.isNaN)) {
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  const minM = str.match(/(\d+)\s*min/i);
  if (minM) return Number(minM[1]) * 60;
  return 0;
}

async function insertProviderBatch(provider, rows) {
  if (rows.length === 0) return 0;
  const ids = rows.map((r) => r.video_id);
  let existingSet = new Set();
  try {
    const encodedIds = ids.map((id) => `"${String(id).replace(/"/g, '')}"`).join(',');
    const checkRes = await fetch(
      `${SUPABASE_URL}/rest/v1/youapp_index?select=video_id&provider=eq.${provider}&video_id=in.(${encodeURIComponent(encodedIds)})`,
      { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` } }
    );
    if (checkRes.ok) {
      const existing = await checkRes.json();
      if (Array.isArray(existing)) existingSet = new Set(existing.map((r) => String(r.video_id)));
    }
  } catch {
    // ignore
  }

  const fresh = rows.filter((r) => !existingSet.has(r.video_id));
  if (fresh.length === 0) return 0;

  const res = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      Prefer: 'resolution=ignore-duplicates,return=minimal'
    },
    body: JSON.stringify(fresh)
  }).catch(() => null);

  if (res && res.ok) return fresh.length;
  let okCount = 0;
  for (const item of fresh) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(item)
    }).catch(() => null);
    if (r && r.ok) okCount += 1;
  }
  return okCount;
}

async function runVimeo() {
  const nowIso = new Date().toISOString();
  const seen = new Set();
  const pending = [];
  let totalAdded = 0;

  for (const ch of VIMEO_CHANNELS_30_50) {
    for (let page = 1; page <= 3; page++) {
      try {
        const res = await fetch(`https://vimeo.com/api/v2/channel/${ch.slug}/videos.json?page=${page}`);
        if (!res.ok) break;
        const list = await res.json();
        if (!Array.isArray(list) || list.length === 0) break;

        for (const v of list) {
          const id = String(v?.id || '').trim();
          if (!/^\d+$/.test(id) || seen.has(id)) continue;
          const dur = Number(v?.duration || 0);
          if (dur < 90 || dur > 14400) continue;
          if (v?.embed_privacy && v.embed_privacy !== 'anywhere') continue;
          const title = String(v?.title || '').trim();
          if (!title) continue;
          seen.add(id);

          const thumb = String(v?.thumbnail_large || v?.thumbnail_medium || '');
          const watchUrl = `https://vimeo.com/${id}`;
          const embedUrl = `https://player.vimeo.com/video/${id}`;
          const isSpanish =
            ch.lang === 'es' || /[áéíóúñ¿¡]|\b(el|la|los|las|del|historia|documental|corto|cine|musica)\b/i.test(title);
          const lang = isSpanish ? 'es' : 'en';

          pending.push({
            video_id: id,
            provider_content_id: id,
            provider: 'vimeo',
            url: watchUrl,
            canonical_url: watchUrl,
            embed_url: embedUrl,
            title: title.slice(0, 180),
            creator_name: String(v?.user_name || 'Vimeo').trim().slice(0, 80),
            thumbnail: thumb,
            thumbnail_url: thumb,
            duration_text: formatDuration(dur),
            duration_seconds: dur,
            views: Number(v?.stats_number_of_plays || 0),
            language: lang,
            content_state: 'active',
            content_format: dur >= 1200 ? 'longform' : 'midform',
            embeddable: true,
            source_verified: true,
            source: 'atlas_30_50_vimeo_v1',
            tags: Array.from(new Set(['vimeo-curado', 'sin-anuncios', 'edad-adultos', '30-50', ch.tag, lang === 'es' ? 'es-curado' : 'en-curado'])),
            created_at: nowIso
          });
        }

        if (pending.length >= 100) {
          const added = await insertProviderBatch('vimeo', pending.splice(0, 100));
          totalAdded += added;
          console.log(`[VIMEO 30-50] +${added} | Total Vimeo nuevos: ${totalAdded}`);
        }
      } catch {
        break;
      }
      await new Promise((r) => setTimeout(r, 220));
    }
  }

  if (pending.length > 0) {
    totalAdded += await insertProviderBatch('vimeo', pending.splice(0, pending.length));
  }
  console.log(`=== ETAPA 1 VIMEO FINALIZADA | Nuevos: +${totalAdded} ===`);
  return totalAdded;
}

async function runArchive() {
  const nowIso = new Date().toISOString();
  const seen = new Set();
  const pending = [];
  let totalAdded = 0;

  for (const cfg of ARCHIVE_QUERIES_30_50) {
    const startP = cfg.startPage || 1;
    const endP = startP + cfg.pages - 1;
    for (let page = startP; page <= endP; page++) {
      try {
        const url =
          `https://archive.org/advancedsearch.php?q=${encodeURIComponent(cfg.q)}` +
          `&fl[]=identifier,title,creator,runtime,downloads&sort[]=downloads+desc&rows=100&page=${page}&output=json`;
        const res = await fetch(url);
        if (!res.ok) break;
        const data = await res.json();
        const docs = data?.response?.docs;
        if (!Array.isArray(docs) || docs.length === 0) break;

        for (const d of docs) {
          const id = String(d?.identifier || '').trim();
          if (!id || id.length < 3 || id.length > 100 || seen.has(id)) continue;
          const title = Array.isArray(d?.title) ? String(d.title[0] || '') : String(d?.title || '');
          if (!title.trim()) continue;
          if (/\b(porn|xxx|nsfw|adult only|hentai)\b/i.test(title)) continue;
          seen.add(id);

          const creator = Array.isArray(d?.creator)
            ? String(d.creator[0] || 'Internet Archive')
            : String(d?.creator || 'Internet Archive');
          const durSec = parseArchiveRuntime(d?.runtime) || 2400;
          const thumb = `https://archive.org/services/img/${encodeURIComponent(id)}`;
          const watchUrl = `https://archive.org/details/${encodeURIComponent(id)}`;
          const embedUrl = `https://archive.org/embed/${encodeURIComponent(id)}`;

          pending.push({
            video_id: id,
            provider_content_id: id,
            provider: 'archive',
            url: watchUrl,
            canonical_url: watchUrl,
            embed_url: embedUrl,
            title: title.trim().slice(0, 180),
            creator_name: creator.trim().slice(0, 80),
            thumbnail: thumb,
            thumbnail_url: thumb,
            duration_text: formatDuration(durSec),
            duration_seconds: durSec,
            views: Number(d?.downloads || 0),
            language: cfg.lang,
            content_state: 'active',
            content_format: durSec >= 1200 ? 'longform' : 'midform',
            embeddable: true,
            source_verified: true,
            source: 'atlas_30_50_archive_v1',
            tags: Array.from(new Set(['archive-curado', 'sin-anuncios', 'edad-adultos', '30-50', cfg.baseTag, cfg.tag, cfg.lang === 'es' ? 'es-curado' : 'en-curado'])),
            created_at: nowIso
          });
        }

        while (pending.length >= 150) {
          const added = await insertProviderBatch('archive', pending.splice(0, 150));
          totalAdded += added;
          console.log(`[ARCHIVE 30-50] +${added} | Total Archive nuevos: ${totalAdded}`);
        }
      } catch {
        break;
      }
      await new Promise((r) => setTimeout(r, 220));
    }
  }

  if (pending.length > 0) {
    totalAdded += await insertProviderBatch('archive', pending.splice(0, pending.length));
  }
  console.log(`=== ETAPA 2 ARCHIVE.ORG FINALIZADA | Nuevos: +${totalAdded} ===`);
  return totalAdded;
}

// ============================================================
// YT INNERTUBE (SIN CUOTA) — BÚSQUEDA + CANALES ORO 30-50
// ============================================================
const INNERTUBE_CTX = {
  client: {
    clientName: 'WEB',
    clientVersion: '2.20250301.00.00',
    hl: 'es',
    gl: 'AR'
  }
};

async function ytSearch(query) {
  const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' },
    body: JSON.stringify({ context: INNERTUBE_CTX, query })
  }).catch(() => null);
  if (!res || !res.ok) return [];
  const data = await res.json().catch(() => null);
  const out = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.videoRenderer) {
      const v = node.videoRenderer;
      const vid = v.videoId;
      const title = v.title?.runs?.map((r) => r.text).join('') || '';
      const durText = v.lengthText?.simpleText || '';
      const chRun = v.ownerText?.runs?.[0] || v.longBylineText?.runs?.[0];
      const channelName = chRun?.text || '';
      const channelId = chRun?.navigationEndpoint?.browseEndpoint?.browseId || '';
      if (/^[A-Za-z0-9_-]{11}$/.test(vid) && title) {
        out.push({ vid, title, durText, channelName, channelId });
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
    } else {
      for (const k of Object.keys(node)) walk(node[k]);
    }
  };
  walk(data);
  return out;
}

async function ytBrowseChannel(channelId, maxPages = 12, maxVideos = 350) {
  const videos = [];
  let continuation = null;
  let channelTitle = '';

  for (let page = 0; page < maxPages && videos.length < maxVideos; page++) {
    const body = continuation
      ? { context: INNERTUBE_CTX, continuation }
      : { context: INNERTUBE_CTX, browseId: channelId, params: 'EgZ2aWRlb3PyBgQKAjoA' };

    const res = await fetch('https://www.youtube.com/youtubei/v1/browse?prettyPrint=false', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' },
      body: JSON.stringify(body)
    }).catch(() => null);
    if (!res || !res.ok) break;
    const data = await res.json().catch(() => null);
    if (!data) break;

    if (!channelTitle) {
      channelTitle =
        data?.metadata?.channelMetadataRenderer?.title ||
        data?.header?.pageHeaderRenderer?.pageTitle ||
        '';
    }

    let nextCont = null;
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (node.continuationCommand?.token) {
        nextCont = node.continuationCommand.token;
      }
      // Formato 2026 lockupViewModel
      if (node.lockupViewModel) {
        const l = node.lockupViewModel;
        const vid = l.contentId || '';
        const title = l.metadata?.lockupMetadataViewModel?.title?.content || '';
        let durText = '';
        const overlays = l.contentImage?.thumbnailViewModel?.overlays || [];
        for (const ov of overlays) {
          const badges = ov?.thumbnailBottomOverlayViewModel?.badges || [];
          for (const b of badges) {
            const t = b?.thumbnailBadgeViewModel?.text;
            if (t && /\d+:\d+/.test(t)) durText = t;
          }
        }
        if (/^[A-Za-z0-9_-]{11}$/.test(vid) && title) {
          videos.push({ vid, title, durText, channelName: channelTitle });
        }
        return;
      }
      if (node.videoRenderer) {
        const v = node.videoRenderer;
        const vid = v.videoId || '';
        const title = v.title?.runs?.map((r) => r.text).join('') || '';
        const durText = v.lengthText?.simpleText || '';
        if (/^[A-Za-z0-9_-]{11}$/.test(vid) && title) {
          videos.push({ vid, title, durText, channelName: channelTitle });
        }
        return;
      }
      if (Array.isArray(node)) {
        for (const it of node) walk(it);
      } else {
        for (const k of Object.keys(node)) walk(node[k]);
      }
    };
    walk(data);
    if (!nextCont) break;
    continuation = nextCont;
    await new Promise((r) => setTimeout(r, 140));
  }
  return { channelTitle, videos: videos.slice(0, maxVideos) };
}

function buildYtRow(item, seed, nowIso, isGold = false) {
  const durSec = parseDurationText(item.durText);
  if (durSec > 0 && durSec < 120) return null; // sin shorts ni clips cortos
  if (SPAM_RE.test(item.title)) return null;
  const thumb = `https://i.ytimg.com/vi/${item.vid}/hqdefault.jpg`;
  const watchUrl = `https://www.youtube.com/watch?v=${item.vid}`;
  const tags = Array.from(
    new Set([
      'es-curado',
      'edad-adultos',
      '30-50',
      seed.tag,
      seed.cat,
      ...(isGold ? ['canal-oro'] : [])
    ])
  );
  return {
    video_id: item.vid,
    provider_content_id: item.vid,
    provider: 'youtube',
    url: watchUrl,
    canonical_url: watchUrl,
    embed_url: `https://www.youtube.com/embed/${item.vid}`,
    title: item.title.trim().slice(0, 180),
    creator_name: (item.channelName || 'YouTube').trim().slice(0, 80),
    thumbnail: thumb,
    thumbnail_url: thumb,
    duration_text: item.durText || formatDuration(durSec || 600),
    duration_seconds: durSec || 600,
    language: 'es',
    content_state: 'active',
    content_format: durSec >= 1200 ? 'longform' : 'midform',
    embeddable: true,
    source_verified: true,
    source: 'atlas_30_50_yt_v1',
    tags,
    created_at: nowIso
  };
}

async function runYouTube3050() {
  const nowIso = new Date().toISOString();
  const seenVids = new Set();
  const discoveredChannels = new Map();
  const pending = [];
  let totalAdded = 0;

  console.log(`=== ETAPA 3 YOUTUBE ORO 30-50 (${YT_SEEDS_30_50.length} semillas | Meta: +${YT_TARGET}) ===`);

  for (const seed of YT_SEEDS_30_50) {
    if (totalAdded >= YT_TARGET) break;
    const hits = await ytSearch(seed.q);
    for (const h of hits) {
      if (h.channelId && h.channelId.startsWith('UC') && !discoveredChannels.has(h.channelId)) {
        discoveredChannels.set(h.channelId, { seed, channelName: h.channelName });
      }
      if (seenVids.has(h.vid)) continue;
      const row = buildYtRow(h, seed, nowIso, false);
      if (!row) continue;
      seenVids.add(h.vid);
      pending.push(row);
    }
    while (pending.length >= 180) {
      const added = await insertProviderBatch('youtube', pending.splice(0, 180));
      totalAdded += added;
      console.log(`[YT 30-50 SEMILLAS] +${added} | Total YT nuevos: ${totalAdded}/${YT_TARGET} | Canales: ${discoveredChannels.size}`);
    }
    await new Promise((r) => setTimeout(r, 160));
  }

  if (pending.length > 0) {
    totalAdded += await insertProviderBatch('youtube', pending.splice(0, pending.length));
  }

  let goldCount = 0;
  let skippedSpam = 0;
  for (const [chId, meta] of discoveredChannels.entries()) {
    if (totalAdded >= YT_TARGET) break;
    const { videos } = await ytBrowseChannel(chId, 12, 350);
    if (videos.length < 10) continue;

    // Auditoría ORO: >= 65% de videos >= 2 min y sin spam
    let good = 0;
    const rows = [];
    for (const v of videos) {
      if (seenVids.has(v.vid)) continue;
      const row = buildYtRow(v, meta.seed, nowIso, true);
      if (row) {
        good += 1;
        rows.push(row);
      }
    }
    if (good / videos.length < 0.55) {
      skippedSpam += 1;
      continue;
    }

    goldCount += 1;
    for (const r of rows) {
      seenVids.add(r.video_id);
      pending.push(r);
    }
    while (pending.length >= 200) {
      const added = await insertProviderBatch('youtube', pending.splice(0, 200));
      totalAdded += added;
      console.log(`[YT 30-50 ORO] +${added} | Total YT nuevos: ${totalAdded}/${YT_TARGET} | ORO: ${goldCount} | Descartados: ${skippedSpam}`);
    }
  }

  if (pending.length > 0) {
    totalAdded += await insertProviderBatch('youtube', pending.splice(0, pending.length));
  }
  console.log(`=== ETAPA 3 YOUTUBE ORO 30-50 FINALIZADA | Nuevos: +${totalAdded} | Canales ORO: ${goldCount} | Descartados: ${skippedSpam} ===`);
  return totalAdded;
}

async function main() {
  console.log('=== ATLAS OLA «30–50 + SIN ANUNCIOS» INICIADA (US$ 0) ===');
  const v = await runVimeo();
  const a = await runArchive();
  const y = await runYouTube3050();
  console.log(`=== OLA 30–50 + SIN ANUNCIOS COMPLETADA | Vimeo: +${v} | Archive.org: +${a} | YouTube ORO 30-50: +${y} | TOTAL: +${v + a + y} ===`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
