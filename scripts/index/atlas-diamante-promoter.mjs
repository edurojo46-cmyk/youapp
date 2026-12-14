#!/usr/bin/env node
/**
 * ATLAS Diamante Promoter V1 — Ampliación Blindada de Bóveda Diamante (US$ 0 · 0 cuota YouTube)
 *
 * Promueve joyas musicales ya existentes en `public.youapp_index` hacia `indice:diamante`
 * hasta alcanzar `--target=10000` joyas únicas, aplicando 4 compuertas estrictas:
 *  1. Reproducible (`embeddable=true`, sin `error-150`, `quarantine-spam` ni `diamante-dedup-copy`, 110s..5400s)
 *  2. Anti-ruido (cero Shorts, karaokes, sped-up, reacciones, podcasts, 10-hour loops, clickbait)
 *  3. Cero duplicados (`video_id` y `artista::cancion` únicos contra toda la Bóveda Diamante)
 *  4. Diversidad de artistas (tope por artista/canal) + carriles balanceados para tapar huecos
 *     (Platino, géneros Rokola sub-representados, décadas 2000s-2020s, Música Oro & Joyas Ocultas)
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
const SUPABASE_KEY = ENV.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Faltan VITE_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY en .env.local');
  process.exit(1);
}

const TARGET_TOTAL = Number(process.argv.find((a) => a.startsWith('--target='))?.split('=')[1] || 10000);
const DRY_RUN = process.argv.includes('--dry-run');
const MAX_PER_ARTIST = Number(process.argv.find((a) => a.startsWith('--maxPerArtist='))?.split('=')[1] || 18);

const REJECT_TITLE_RE =
  /#shorts|karaoke|sped\s*up|slowed\s*\+?\s*reverb|8d\s*audio|ai\s*cover|tiktok|reaction|reacci[oó]n|podcast|entrevista|interview|tutorial|lesson|how\s+to\s+play|guitar\s+lesson|piano\s+tutorial|1\s*hour|10\s*hours|24\/7|directo|en\s+vivo\s+24|trailer|tr[aá]iler|teaser|review|rese[nñ]a|unboxing|gameplay|🤤|😂/i;

const REJECT_TAGS = new Set([
  'quarantine-spam',
  'diamante-dedup-copy',
  'error-150',
  'unplayable',
  'calidad:spam',
  'tipo:noticia',
  'tipo:relleno',
  'tipo:entrevista',
  'tipo:charla',
  'noticias',
  'streaming-vivo'
]);

function normalizeKey(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/&quot;|&#39;|&amp;/g, ' ')
    .replace(/\([^)]*(official|video|audio|hd|4k|remaster|lyric|live|vivo|visualizer|topic)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function extractArtistAndSong(row) {
  const tags = Array.isArray(row.tags) ? row.tags : [];
  const entTag = tags.find((t) => t.startsWith('entidad:'));
  const rawTitle = String(row.title || '')
    .replace(/&quot;|&#39;|&amp;/g, ' ')
    .trim();
  const dashMatch = rawTitle.match(/^(.{2,45}?)\s*[-–—:]\s*(.{2,})$/);
  const artistRaw = entTag
    ? entTag.slice(8).replace(/-/g, ' ')
    : dashMatch
      ? dashMatch[1]
      : String(row.creator_name || '')
          .replace(/\s*-\s*Topic$/i, '')
          .replace(/VEVO$/i, '')
          .replace(/Official$/i, '');
  const songRaw = dashMatch ? dashMatch[2] : rawTitle;
  const normArtist = normalizeKey(artistRaw);
  const normSong = normalizeKey(songRaw);
  return {
    artist: normArtist,
    song: normSong,
    key: normArtist.length >= 2 && normSong.length >= 4 ? `${normArtist}::${normSong}` : ''
  };
}

async function fetchPaginated(qs, maxRows = 10000) {
  const rows = [];
  const pageSize = 1000;
  for (let offset = 0; offset < maxRows; offset += pageSize) {
    const lim = Math.min(pageSize, maxRows - offset);
    const url = `${SUPABASE_URL}/rest/v1/youapp_index?select=id,video_id,title,creator_name,duration_seconds,views,tags,embeddable&${qs}&limit=${lim}&offset=${offset}`;
    const res = await fetch(url, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
    });
    if (!res.ok) {
      console.warn(`  ⚠️ Query falló HTTP ${res.status} (${qs.slice(0, 70)})`);
      break;
    }
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    rows.push(...batch);
    if (batch.length < lim) break;
  }
  return rows;
}

function passesGates(row, existingVideoIds, existingKeys, artistCounts, minViews) {
  if (!row?.id || !row?.video_id) return false;
  if (row.embeddable !== true) return false;
  if (existingVideoIds.has(row.video_id)) return false;

  const views = Number(row.views || 0);
  if (views < minViews) return false;

  const dur = Number(row.duration_seconds || 0);
  // Si tenemos duración, exigir canción/sesión real (1m50s a 90m)
  if (dur > 0 && (dur < 110 || dur > 5400)) return false;

  const title = String(row.title || '');
  if (title.length < 4 || REJECT_TITLE_RE.test(title)) return false;

  const tags = Array.isArray(row.tags) ? row.tags : [];
  for (const t of tags) {
    if (REJECT_TAGS.has(t)) return false;
  }

  const { artist, key } = extractArtistAndSong(row);
  if (key && existingKeys.has(key)) return false;
  if (artist && artist.length >= 2) {
    const cur = artistCounts.get(artist) || 0;
    if (cur >= MAX_PER_ARTIST) return false;
  }
  return true;
}

async function main() {
  const t0 = Date.now();
  console.log(`\n💎 ATLAS DIAMANTE PROMOTER V1 (${DRY_RUN ? 'DRY-RUN' : 'LIVE'} · objetivo: ${TARGET_TOTAL} · US$ 0)`);

  // 1) Cargar toda la Bóveda Diamante actual para blindar duplicados y topes por artista
  const currentDiamante = await fetchPaginated(`tags=cs.${encodeURIComponent('{"indice:diamante"}')}&order=views.desc.nullslast`, 12000);
  const existingVideoIds = new Set();
  const existingKeys = new Set();
  const artistCounts = new Map();

  for (const r of currentDiamante) {
    if (r.video_id) existingVideoIds.add(r.video_id);
    const { artist, key } = extractArtistAndSong(r);
    if (key) existingKeys.add(key);
    if (artist) artistCounts.set(artist, (artistCounts.get(artist) || 0) + 1);
  }

  const needed = Math.max(0, TARGET_TOTAL - currentDiamante.length);
  console.log(`   Diamante actual: ${currentDiamante.length} | Faltan para ${TARGET_TOTAL}: ${needed}`);
  if (needed === 0) {
    console.log('✅ Ya alcanzamos el objetivo.');
    return;
  }

  // 2) Carriles balanceados (0 cuota YouTube, solo joyas ya verificadas dentro de youapp_index)
  const lanes = [
    { name: 'Platino >=700k', tag: 'musica-platino', minViews: 700_000, quota: 1200, fetchMax: 2500 },
    { name: 'Índice Platino >=250k', tag: 'indice:platino', minViews: 250_000, quota: 300, fetchMax: 1000 },
    { name: 'Hueco: Blues', tag: 'blues', minViews: 100_000, quota: 240, fetchMax: 1000 },
    { name: 'Hueco: Clásica Pura', tag: 'clasica-intima', minViews: 100_000, quota: 240, fetchMax: 1000 },
    { name: 'Hueco: Electrónica', tag: 'electronica', minViews: 150_000, quota: 240, fetchMax: 1000 },
    { name: 'Hueco: Folklore', tag: 'folklore', minViews: 100_000, quota: 240, fetchMax: 1000 },
    { name: 'Hueco: Bolero', tag: 'bolero', minViews: 100_000, quota: 220, fetchMax: 1000 },
    { name: 'Hueco: Cumbia', tag: 'cumbia', minViews: 200_000, quota: 220, fetchMax: 1000 },
    { name: 'Hueco: Salsa', tag: 'salsa', minViews: 200_000, quota: 220, fetchMax: 1000 },
    { name: 'Hueco: Rock Nacional', tag: 'rock-nacional', minViews: 200_000, quota: 260, fetchMax: 1000 },
    { name: 'Hueco: Jazz', tag: 'jazz', minViews: 100_000, quota: 240, fetchMax: 1000 },
    { name: 'Hueco: Bossa Nova', tag: 'bossa-nova', minViews: 100_000, quota: 200, fetchMax: 1000 },
    { name: 'Hueco: Conciertos Vivo', tag: 'concierto-vivo', minViews: 250_000, quota: 350, fetchMax: 1500 },
    { name: 'Música Oro >=700k', tag: 'musica-oro', minViews: 700_000, quota: 1800, fetchMax: 3500 },
    { name: 'Joyas Ocultas >=700k', tag: 'joya-oculta', minViews: 700_000, quota: 1800, fetchMax: 3500 },
    { name: 'Platino >=250k', tag: 'musica-platino', minViews: 250_000, quota: 1800, fetchMax: 3500 },
    { name: 'Música Oro >=250k', tag: 'musica-oro', minViews: 250_000, quota: 1800, fetchMax: 3500 },
    { name: 'Joyas Ocultas >=250k', tag: 'joya-oculta', minViews: 250_000, quota: 1800, fetchMax: 3500 }
  ];

  const selected = [];
  const laneStats = [];

  for (const lane of lanes) {
    if (selected.length >= needed) break;
    const remaining = needed - selected.length;
    const laneCap = Math.min(lane.quota, remaining);
    const qs =
      `tags=cs.${encodeURIComponent(`{"${lane.tag}"}`)}` +
      `&tags=not.cs.${encodeURIComponent('{"indice:diamante"}')}` +
      `&embeddable=eq.true` +
      `&views=gte.${lane.minViews}` +
      `&order=views.desc.nullslast`;
    const candidates = await fetchPaginated(qs, lane.fetchMax);
    let added = 0;
    for (const row of candidates) {
      if (added >= laneCap || selected.length >= needed) break;
      if (!passesGates(row, existingVideoIds, existingKeys, artistCounts, lane.minViews)) continue;
      existingVideoIds.add(row.video_id);
      const { artist, key } = extractArtistAndSong(row);
      if (key) existingKeys.add(key);
      if (artist) artistCounts.set(artist, (artistCounts.get(artist) || 0) + 1);
      selected.push({ row, lane: lane.name });
      added++;
    }
    laneStats.push({ lane: lane.name, candidates: candidates.length, added });
  }

  console.log(`\n📊 DISTRIBUCIÓN POR CARRIL (${selected.length} joyas únicas seleccionadas):`);
  for (const s of laneStats) {
    if (s.added > 0 || s.candidates > 0) {
      console.log(`  ${s.lane.padEnd(26)} candidatos:${String(s.candidates).padStart(5)} -> promovidos:${String(s.added).padStart(5)}`);
    }
  }

  let promoted = 0;
  if (!DRY_RUN && selected.length > 0) {
    for (let i = 0; i < selected.length; i += 15) {
      const slice = selected.slice(i, i + 15);
      await Promise.all(
        slice.map(async ({ row }) => {
          const nextTags = Array.from(new Set([...(row.tags || []), 'indice:diamante', 'diamante-expansion-v1']));
          const res = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index?id=eq.${row.id}`, {
            method: 'PATCH',
            headers: {
              apikey: SUPABASE_KEY,
              Authorization: `Bearer ${SUPABASE_KEY}`,
              'Content-Type': 'application/json',
              Prefer: 'return=minimal'
            },
            body: JSON.stringify({ tags: nextTags, updated_at: new Date().toISOString() })
          });
          if (res.ok) promoted++;
        })
      );
      if ((i + 15) % 600 === 0 || i + 15 >= selected.length) {
        console.log(`  💎 Progreso promoción: ${promoted}/${selected.length}`);
      }
    }
  }

  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`\n══════════════════════════════════════════════════`);
  console.log(`✨ DIAMANTE PROMOTER ${DRY_RUN ? '(DRY-RUN)' : 'COMPLETADO'} EN ${elapsed}s`);
  console.log(`  💎 Total proyectado en Diamante: ${currentDiamante.length + (DRY_RUN ? selected.length : promoted)}`);
  console.log(`  ➕ Joyas únicas ${DRY_RUN ? 'listas para subir' : 'promovidas'}: +${DRY_RUN ? selected.length : promoted}`);
  console.log(`══════════════════════════════════════════════════`);
}

main().catch((err) => {
  console.error('❌ Error fatal:', err);
  process.exit(1);
});
