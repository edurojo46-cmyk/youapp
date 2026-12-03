#!/usr/bin/env node
/**
 * YOUAPP TV — Curador Multi-Plataforma Sin Anuncios: Vimeo + Archive.org (US$ 0)
 *
 * 1. Vimeo Público (API v2 sin cuota): canales curados (Staff Picks, Documentales,
 *    Cortometrajes, Cine, Animación, Música, Viajes, Arquitectura, Arte, Ciencia, Español).
 * 2. Archive.org (Dominio Público / Sin Anuncios): mejores películas y documentales en español
 *    (ordenados por descargas) + cine clásico y archivo histórico/espacial.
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

const VIMEO_CHANNELS = [
  { slug: 'staffpicks', tag: 'cine', lang: 'en' },
  { slug: 'documentaryfilm', tag: 'documentales', lang: 'en' },
  { slug: 'shortoftheweek', tag: 'cine', lang: 'en' },
  { slug: 'animation', tag: 'animacion', lang: 'en' },
  { slug: 'music', tag: 'musica', lang: 'en' },
  { slug: 'musicvideos', tag: 'musica', lang: 'en' },
  { slug: 'travel', tag: 'viajes', lang: 'en' },
  { slug: 'architecture', tag: 'arquitectura', lang: 'en' },
  { slug: 'art', tag: 'arte', lang: 'en' },
  { slug: 'comedy', tag: 'humor', lang: 'en' },
  { slug: 'nature', tag: 'naturaleza', lang: 'en' },
  { slug: 'sports', tag: 'deportes', lang: 'en' },
  { slug: 'food', tag: 'cocina', lang: 'en' },
  { slug: 'science', tag: 'ciencia', lang: 'en' },
  { slug: 'filmmaking', tag: 'cine', lang: 'en' },
  { slug: 'design', tag: 'arte', lang: 'en' },
  { slug: 'dance', tag: 'cultura', lang: 'en' },
  { slug: 'hd', tag: 'cine', lang: 'en' },
  { slug: 'spanish', tag: 'cine', lang: 'es' },
  { slug: 'documentales', tag: 'documentales', lang: 'es' },
  { slug: 'cortometrajes', tag: 'cine', lang: 'es' },
  { slug: 'cine', tag: 'cine', lang: 'es' },
  { slug: 'cineargentino', tag: 'cine', lang: 'es' },
  { slug: 'musica', tag: 'musica', lang: 'es' },
  { slug: 'historia', tag: 'historia', lang: 'es' }
];

const ARCHIVE_QUERIES = [
  { q: 'mediatype:movies AND language:(Spanish OR spa OR Español)', lang: 'es', tag: 'cine-curado', baseTag: 'cine', pages: 12 },
  { q: 'mediatype:movies AND subject:(documental OR historia OR argentina OR mexico OR españa)', lang: 'es', tag: 'doc-curado', baseTag: 'documentales', pages: 6 },
  { q: 'mediatype:movies AND collection:feature_films', lang: 'en', tag: 'cine-curado', baseTag: 'cine', pages: 8 },
  { q: 'mediatype:movies AND collection:(nasa OR prelinger)', lang: 'en', tag: 'doc-curado-en', baseTag: 'documentales', pages: 4 }
];

function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (!s) return '10:00';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${m}:${String(r).padStart(2, '0')}`;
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
  // Fallback 1 por 1 si hubo algún choque puntual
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

  for (const ch of VIMEO_CHANNELS) {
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
            ch.lang === 'es' || /[áéíóúñ¿¡]|\b(el|la|los|las|del|historia|documental|corto|cine)\b/i.test(title);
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
            source: 'atlas_vimeo_curated_v1',
            tags: Array.from(new Set(['vimeo-curado', 'sin-anuncios', ch.tag, lang === 'es' ? 'es-curado' : 'en-curado'])),
            created_at: nowIso
          });
        }

        if (pending.length >= 100) {
          const added = await insertProviderBatch('vimeo', pending.splice(0, 100));
          totalAdded += added;
          console.log(`[VIMEO] +${added} | Total Vimeo nuevos: ${totalAdded}`);
        }
      } catch {
        break;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  if (pending.length > 0) {
    totalAdded += await insertProviderBatch('vimeo', pending.splice(0, pending.length));
  }
  console.log(`=== VIMEO FINALIZADO | Total nuevos subidos: ${totalAdded} ===`);
  return totalAdded;
}

async function runArchive() {
  const nowIso = new Date().toISOString();
  const seen = new Set();
  const pending = [];
  let totalAdded = 0;

  for (const cfg of ARCHIVE_QUERIES) {
    for (let page = 1; page <= cfg.pages; page++) {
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
          if (/\b(porn|xxx|nsfw|adult only)\b/i.test(title)) continue;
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
            source: 'atlas_archive_curated_v1',
            tags: Array.from(new Set(['archive-curado', 'sin-anuncios', cfg.baseTag, cfg.tag, cfg.lang === 'es' ? 'es-curado' : 'en-curado'])),
            created_at: nowIso
          });
        }

        while (pending.length >= 150) {
          const added = await insertProviderBatch('archive', pending.splice(0, 150));
          totalAdded += added;
          console.log(`[ARCHIVE.ORG] +${added} | Total Archive nuevos: ${totalAdded}`);
        }
      } catch {
        break;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  if (pending.length > 0) {
    totalAdded += await insertProviderBatch('archive', pending.splice(0, pending.length));
  }
  console.log(`=== ARCHIVE.ORG FINALIZADO | Total nuevos subidos: ${totalAdded} ===`);
  return totalAdded;
}

async function main() {
  console.log('=== ATLAS Curador Multi-Plataforma Sin Anuncios (Vimeo + Archive.org) ===');
  const vCount = await runVimeo();
  const aCount = await runArchive();
  console.log(`=== COMPLETADO | Vimeo: +${vCount} | Archive.org: +${aCount} | Total: +${vCount + aCount} ===`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
