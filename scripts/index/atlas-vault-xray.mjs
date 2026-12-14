#!/usr/bin/env node
/**
 * ATLAS Vault X-Ray V1 — Radiografía real de la Bóveda (US$ 0)
 *
 * Recorre todos los videos de una bóveda (por defecto `indice:diamante`) en `public.youapp_index`
 * y genera un diagnóstico exacto:
 *  - Cobertura 18D, fichas humanas y Puentes Culturales (`puente:*`)
 *  - Distribución por Género/Tema, País, Década, Momento y Energía
 *  - Huecos editoriales (géneros/décadas con menos material)
 *  - Artistas sobrerrepresentados y duplicados ocultos (mismo tema en distinto video_id)
 *  - Intrusos marcados `calidad:spam` por 18D (opcional: `--quarantine-spam` los remueve de la bóveda)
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
const SUPABASE_KEY = ENV.SUPABASE_SERVICE_ROLE_KEY || ENV.VITE_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Faltan VITE_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY en .env.local');
  process.exit(1);
}

const VAULT_TAG = process.argv.find((a) => a.startsWith('--tag='))?.split('=')[1] || 'indice:diamante';
const QUARANTINE_SPAM = process.argv.includes('--quarantine-spam');
const DEDUPE_VAULT = process.argv.includes('--dedupe');

function extractArtistAndSongKey(row) {
  const tags = Array.isArray(row.tags) ? row.tags : [];
  const entTag = tags.find((t) => t.startsWith('entidad:'));
  const rawTitle = String(row.title || '')
    .replace(/&quot;|&#39;|&amp;/g, ' ')
    .trim();
  const dashMatch = rawTitle.match(/^(.{2,45}?)\s*[-–—:]\s*(.{2,})$/);
  let artist = entTag
    ? entTag.slice(8).replace(/-/g, ' ')
    : dashMatch
      ? dashMatch[1]
      : String(row.creator_name || '')
          .replace(/\s*-\s*Topic$/i, '')
          .replace(/VEVO$/i, '')
          .replace(/Official$/i, '');
  const song = dashMatch ? dashMatch[2] : rawTitle;
  const normArtist = normalizeKey(artist);
  const normSong = normalizeKey(song);
  if (normArtist.length < 2 || normSong.length < 4) return '';
  if (normArtist === 'bluesky at protocol backfill' || normArtist === 'bluesky jetstream drain') return '';
  return `${normArtist}::${normSong}`;
}

function scoreCanonicalWinner(row) {
  let score = Math.log10(Math.max(1, Number(row.views || 0)) + 1) * 10;
  if (row.metadata_provenance === 'atlas-semantic-18d-v1') score += 50;
  const t = String(row.title || '');
  const c = String(row.creator_name || '');
  if (/official\s*(music\s*)?video|remaster|hd/i.test(t)) score += 18;
  if (/vevo|-\s*topic|official/i.test(c)) score += 15;
  if (/live|vivo|cover|karaoke|remix/i.test(t)) score -= 8;
  return score;
}

async function dedupeVaultClusters(dupClusters, vaultTag) {
  let demoted = 0;
  const toDemote = [];
  for (const [, list] of dupClusters) {
    const sorted = [...list].sort((a, b) => scoreCanonicalWinner(b) - scoreCanonicalWinner(a));
    // Keep index 0 (the canonical best recording), demote extra copies of the SAME artist+song
    for (const copy of sorted.slice(1)) {
      toDemote.push(copy);
    }
  }
  for (let i = 0; i < toDemote.length; i += 10) {
    const slice = toDemote.slice(i, i + 10);
    await Promise.all(
      slice.map(async (row) => {
        const nextTags = Array.from(new Set([...(row.tags || []).filter((t) => t !== vaultTag), 'diamante-dedup-copy']));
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
        if (res.ok) demoted++;
      })
    );
  }
  return demoted;
}

function normalizeKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/&quot;|&#39;|&amp;/g, ' ')
    .replace(/\([^)]*(official|video|audio|hd|4k|remaster|lyric|live|vivo)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function inc(map, key, by = 1) {
  if (!key) return;
  map.set(key, (map.get(key) || 0) + by);
}

function topEntries(map, n = 12) {
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);
}

async function fetchAllVaultRows(tag) {
  const rows = [];
  const encodedTag = encodeURIComponent(`{"${tag}"}`);
  const pageSize = 1000;
  for (let offset = 0; offset < 30000; offset += pageSize) {
    const url =
      `${SUPABASE_URL}/rest/v1/youapp_index` +
      `?select=id,video_id,title,creator_name,views,tags,metadata_provenance` +
      `&tags=cs.${encodedTag}` +
      `&order=views.desc.nullslast` +
      `&limit=${pageSize}&offset=${offset}`;
    const res = await fetch(url, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} al leer offset ${offset}`);
    }
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

async function quarantineSpamRows(spamRows) {
  let cleaned = 0;
  for (const row of spamRows) {
    const nextTags = Array.from(
      new Set(
        (row.tags || []).filter(
          (t) => t !== 'indice:diamante' && t !== 'musica-oro' && t !== 'musica-platino' && t !== 'joya-oculta'
        )
      )
    );
    nextTags.push('quarantine-spam');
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
    if (res.ok) cleaned++;
  }
  return cleaned;
}

async function main() {
  const t0 = Date.now();
  const rows = await fetchAllVaultRows(VAULT_TAG);

  let understood18d = 0;
  let withBridges = 0;
  let withEntity = 0;
  const temas = new Map();
  const paises = new Map();
  const decadas = new Map();
  const momentos = new Map();
  const moods = new Map();
  const energias = new Map();
  const artistas = new Map();
  const normGroups = new Map();
  const spamRows = [];

  for (const r of rows) {
    const tags = Array.isArray(r.tags) ? r.tags : [];
    const is18d = r.metadata_provenance === 'atlas-semantic-18d-v1';
    if (is18d) understood18d++;

    let hasBridge = false;
    let hasEnt = false;
    let artistLabel = '';
    for (const t of tags) {
      if (t.startsWith('tema:')) inc(temas, t.slice(5));
      else if (t.startsWith('pais:')) inc(paises, t.slice(5));
      else if (t.startsWith('decade-')) inc(decadas, t.slice(7));
      else if (t.startsWith('momento:')) inc(momentos, t.slice(8));
      else if (t.startsWith('mood:')) inc(moods, t.slice(5));
      else if (t.startsWith('energia:')) inc(energias, t.slice(8));
      else if (t.startsWith('puente:')) hasBridge = true;
      else if (t.startsWith('entidad:')) {
        hasEnt = true;
        artistLabel = t.slice(8);
      } else if (t === 'calidad:spam') {
        const hasLowAuth = tags.includes('autenticidad:1');
        const looksLikeShortSpam = /#shorts|🤤|🔥|😂|tiktok|ai cover|sped up/i.test(String(r.title || ''));
        if (hasLowAuth || looksLikeShortSpam) {
          spamRows.push(r);
        }
      }
    }
    if (hasBridge) withBridges++;
    if (hasEnt) withEntity++;

    const artistKey =
      artistLabel ||
      String(r.creator_name || '')
        .replace(/\s*-\s*Topic$/i, '')
        .replace(/VEVO$/i, '')
        .trim()
        .toLowerCase();
    if (artistKey && artistKey !== 'bluesky at protocol backfill' && artistKey !== 'bluesky jetstream drain') {
      inc(artistas, artistKey);
    }

    const nk = extractArtistAndSongKey(r);
    if (nk) {
      if (!normGroups.has(nk)) normGroups.set(nk, []);
      normGroups.get(nk).push(r);
    }
  }

  const dupClusters = Array.from(normGroups.entries())
    .filter(([, list]) => list.length > 1)
    .sort((a, b) => b[1].length - a[1].length);
  const extraDupVideos = dupClusters.reduce((acc, [, list]) => acc + (list.length - 1), 0);

  let quarantined = 0;
  if (QUARANTINE_SPAM && spamRows.length > 0) {
    quarantined = await quarantineSpamRows(spamRows);
  }

  let deduped = 0;
  if (DEDUPE_VAULT && dupClusters.length > 0) {
    deduped = await dedupeVaultClusters(dupClusters, VAULT_TAG);
  }

  const pct = (n) => (rows.length ? ((n / rows.length) * 100).toFixed(1) : '0.0');
  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);

  console.log(`\n🩻 ATLAS VAULT X-RAY · ${VAULT_TAG} (${elapsed}s · US$ 0)`);
  console.log(`════════════════════════════════════════════════════════════`);
  console.log(`Total videos en bóveda:     ${rows.length}`);
  console.log(`Entendidos 18D:             ${understood18d} (${pct(understood18d)}%)`);
  console.log(`Con Puentes Culturales:     ${withBridges} (${pct(withBridges)}%)`);
  console.log(`Con Entidad limpia:         ${withEntity} (${pct(withEntity)}%)`);
  console.log(`Duplicados mismo artista:   ${dupClusters.length} temas (${extraDupVideos} copias extra)${DEDUPE_VAULT ? ` -> depuradas ahora: ${deduped}` : ''}`);
  console.log(`Intrusos calidad:spam:      ${spamRows.length}${QUARANTINE_SPAM ? ` (cuarentenados ahora: ${quarantined})` : ''}`);

  console.log(`\n🎵 TOP 15 TEMAS / GÉNEROS (sobre los entendidos 18D):`);
  for (const [k, v] of topEntries(temas, 15)) console.log(`  ${k.padEnd(24)} ${String(v).padStart(5)}`);

  console.log(`\n🌍 TOP 12 PAÍSES:`);
  for (const [k, v] of topEntries(paises, 12)) console.log(`  ${k.padEnd(24)} ${String(v).padStart(5)}`);

  console.log(`\n🕰️ DÉCADAS:`);
  for (const [k, v] of Array.from(decadas.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`  ${k.padEnd(12)} ${String(v).padStart(5)}`);
  }

  console.log(`\n⚡ ENERGÍA (1..5) & MOMENTO:`);
  console.log(
    '  Energía:',
    Array.from(energias.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([k, v]) => `E${k}=${v}`)
      .join(' · ')
  );
  console.log(
    '  Momento:',
    topEntries(momentos, 6)
      .map(([k, v]) => `${k}=${v}`)
      .join(' · ')
  );
  console.log(
    '  Mood:   ',
    topEntries(moods, 6)
      .map(([k, v]) => `${k}=${v}`)
      .join(' · ')
  );

  console.log(`\n🎤 TOP 10 ARTISTAS CON MÁS TEMAS EN LA BÓVEDA:`);
  for (const [k, v] of topEntries(artistas, 10)) console.log(`  ${k.padEnd(28)} ${String(v).padStart(4)} temas`);

  if (dupClusters.length > 0) {
    console.log(`\n👯 TOP 8 TÍTULOS DUPLICADOS EN DISTINTO VIDEO_ID:`);
    for (const [k, list] of dupClusters.slice(0, 8)) {
      console.log(`  (${list.length}x) ${k.slice(0, 62)}`);
    }
  }

  if (spamRows.length > 0) {
    console.log(`\n🚫 INTRUSOS calidad:spam DETECTADOS:`);
    for (const s of spamRows.slice(0, 10)) {
      console.log(`  · ${s.video_id} | ${String(s.title || '').slice(0, 72)}`);
    }
  }
}

main().catch((err) => {
  console.error('❌ Error X-Ray:', err);
  process.exit(1);
});
