#!/usr/bin/env node
/**
 * YOUAPP TV — 🏆 PROMOCIÓN TIER-S A MÚSICA ORO (+1.500 OBRAS MAESTRAS, US$ 0)
 * Selecciona los ~1.500 mejores clásicos ya verificados (`embeddable=true`) dentro de
 * `joya-oculta` que todavía no tienen `musica-oro`, aplicando:
 *  - Filtro estricto anti-basura (0 covers, karaoke, charlas, entrevistas, mixes de 1h).
 *  - Máximo 3 canciones por artista/canal y 0 títulos repetidos.
 *  - Balance real por pilar (`oro-clasicos`, `oro-soul`, `oro-maestros`, `oro-mundo`) y década.
 */
import fs from 'node:fs';
import path from 'node:path';

const TARGET_PROMOTIONS = 1500;
const MAX_PER_ARTIST = 3;

const BAD_RE =
  /\b(tribute|cover\b|karaoke|reaction|reacci[oó]n|tutorial|lesson|interview|entrevista|documentary|documental|shorts?|nightcore|slowed|rese[nñ]a|review|an[aá]lisis|podcast|top\s*10|full\s*album|playlist|mix\s*1\s*hour|sped\s*up|backing\s*track|lyrics\s*only|8d\s*audio|lo-fi\s*beats\s*to\s*study)\b/i;

const DECADE_TAGS = [
  'decade-1950s',
  'decade-1960s',
  'decade-1970s',
  'decade-1980s',
  'decade-1990s',
  'decade-2000s',
  'decade-2010s',
  'decade-2020s'
];

function loadEnv(fp) {
  if (!fs.existsSync(fp)) return;
  for (const line of fs.readFileSync(fp, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq > 0 && !process.env[t.slice(0, eq).trim()]) {
      process.env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    }
  }
}

function normalizeKey(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(official|video|audio|hd|4k|remaster(?:ed)?|topic|vevo|lyrics?|version)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyPillar(row) {
  const tags = Array.isArray(row.tags) ? row.tags : [];
  for (const t of tags) {
    if (t === 'oro-soul' || t === 'oro-maestros' || t === 'oro-mundo' || t === 'oro-clasicos') {
      return t;
    }
  }
  const hay = `${row.title || ''} ${row.creator_name || ''} ${tags.join(' ')}`.toLowerCase();
  if (
    tags.some((t) => ['deep-funk', 'boogie-funk', 'disco-oro', 'soul-oro', 'neo-soul', 'motown'].includes(t)) ||
    /\b(soul|funk|disco|motown|boogie|aretha|marvin gaye|stevie wonder|curtis mayfield|james brown|otis redding|al green|bill withers|chaka khan|earth wind|parliament|funkadelic|sade|erykah badu|d'angelo)\b/i.test(hay)
  ) {
    return 'oro-soul';
  }
  if (
    tags.some((t) => ['jazz-oro', 'clasica-intima', 'neoclassical', 'tango-clasico', 'japan-jazz', 'krautrock-ambient'].includes(t)) ||
    /\b(jazz|quartet|quintet|trio|piano|sonata|nocturne|symphony|concerto|tango|piazzolla|gardel|pugliese|troilo|miles davis|coltrane|bill evans|chet baker|brubeck|mingus|monk|chopin|debussy|satie|bach|morricone|einaudi)\b/i.test(hay)
  ) {
    return 'oro-maestros';
  }
  if (
    tags.some((t) =>
      [
        'brasil-culto', 'bossa-nova', 'afrobeat', 'city-pop', 'latin-groove', 'bolero-culto',
        'italian-library', 'top100-brasil', 'top100-japon', 'top100-africa', 'top100-jamaica',
        'top100-turquia', 'top100-cuba', 'top100-colombia', 'top100-peru', 'top100-india',
        'vault-marruecos', 'vault-senegal', 'vault-ghana', 'vault-sudafrica', 'vault-libano'
      ].includes(t)
    )
  ) {
    return 'oro-mundo';
  }
  return 'oro-clasicos';
}

function scoreRow(row) {
  const tags = Array.isArray(row.tags) ? row.tags : [];
  let score = 0;

  if (tags.some((t) => t.startsWith('top100-') || t.startsWith('vault-'))) score += 40;
  if (tags.some((t) => DECADE_TAGS.includes(t))) score += 30;
  if (
    tags.some((t) =>
      [
        'deep-funk', 'boogie-funk', 'city-pop', 'brasil-culto', 'latin-groove',
        'afrobeat', 'bossa-nova', 'bolero-culto', 'tango-clasico', 'italian-library',
        'krautrock-ambient', 'downtempo', 'neoclassical', 'clasica-intima'
      ].includes(t)
    )
  ) {
    score += 20;
  }

  const views = Number(row.views || 0);
  if (views >= 1_000_000) score += 35;
  else if (views >= 250_000) score += 25;
  else if (views >= 50_000) score += 15;

  const ch = String(row.creator_name || '');
  if (/ - Topic$|VEVO$/i.test(ch)) score += 15;

  const dur = Number(row.duration_seconds || 0);
  if (dur >= 150 && dur <= 420) score += 12;

  return score;
}

async function main() {
  loadEnv(path.resolve(process.cwd(), '.env'));
  loadEnv(path.resolve(process.cwd(), '.env.local'));
  const sbUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const sbKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!sbUrl || !sbKey) {
    console.error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  console.log('🏆 Escaneando bóveda `joya-oculta` para promover +1.500 obras maestras Tier-S a Música Oro...');

  const candidates = [];
  let scanned = 0;
  let alreadyOro = 0;
  let lastId = '';
  const pageSize = 500;

  while (true) {
    const cursor = lastId ? `&id=gt.${encodeURIComponent(lastId)}` : '';
    const url = `${sbUrl}/rest/v1/youapp_index?select=id,title,creator_name,tags,duration_seconds,views&embeddable=eq.true&tags=cs.{joya-oculta}${cursor}&order=id.asc&limit=${pageSize}`;
    const res = await fetch(url, {
      headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` }
    });
    if (!res.ok) {
      console.error('Error leyendo página:', res.status, await res.text());
      break;
    }
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) break;

    for (const row of rows) {
      scanned++;
      lastId = row.id;
      const tags = Array.isArray(row.tags) ? row.tags : [];
      if (tags.includes('musica-oro')) {
        alreadyOro++;
        continue;
      }
      const title = String(row.title || '');
      const creator = String(row.creator_name || '');
      if (!title || BAD_RE.test(`${title} ${creator}`)) continue;
      const dur = Number(row.duration_seconds || 0);
      if (dur > 0 && (dur < 100 || dur > 660)) continue;

      const pillar = classifyPillar(row);
      const score = scoreRow(row);
      const decade = tags.find((t) => DECADE_TAGS.includes(t)) || 'other';
      candidates.push({
        id: row.id,
        title,
        creator,
        tags,
        pillar,
        decade,
        score,
        artistKey: normalizeKey(creator) || normalizeKey(title.split(/[-–—]/)[0]),
        titleKey: normalizeKey(title)
      });
    }

    if (rows.length < pageSize) break;
  }

  console.log(`🔎 Escaneados: ${scanned} | Ya en Música Oro: ${alreadyOro} | Candidatos limpios: ${candidates.length}`);

  // Ordenar por score descendente dentro de cada pilar y seleccionar balanceadamente
  const byPillarBuckets = {
    'oro-clasicos': [],
    'oro-soul': [],
    'oro-maestros': [],
    'oro-mundo': []
  };
  for (const c of candidates) {
    (byPillarBuckets[c.pillar] || byPillarBuckets['oro-clasicos']).push(c);
  }
  for (const list of Object.values(byPillarBuckets)) {
    list.sort((a, b) => b.score - a.score);
  }

  const artistCount = new Map();
  const seenTitles = new Set();
  const picked = [];
  const pillarCounts = { 'oro-clasicos': 0, 'oro-soul': 0, 'oro-maestros': 0, 'oro-mundo': 0 };
  const decadeCounts = {};

  // Cuotas balanceadas entre los 4 pilares (round-robin por pilar)
  const pillarOrder = ['oro-clasicos', 'oro-mundo', 'oro-soul', 'oro-maestros'];
  const cursors = { 'oro-clasicos': 0, 'oro-soul': 0, 'oro-maestros': 0, 'oro-mundo': 0 };

  while (picked.length < TARGET_PROMOTIONS) {
    let progressed = false;
    for (const p of pillarOrder) {
      if (picked.length >= TARGET_PROMOTIONS) break;
      const bucket = byPillarBuckets[p];
      while (cursors[p] < bucket.length) {
        const c = bucket[cursors[p]++];
        if (!c.titleKey || seenTitles.has(c.titleKey)) continue;
        const aCnt = artistCount.get(c.artistKey) || 0;
        if (c.artistKey && aCnt >= MAX_PER_ARTIST) continue;

        seenTitles.add(c.titleKey);
        if (c.artistKey) artistCount.set(c.artistKey, aCnt + 1);
        picked.push(c);
        pillarCounts[p]++;
        decadeCounts[c.decade] = (decadeCounts[c.decade] || 0) + 1;
        progressed = true;
        break;
      }
    }
    if (!progressed) break;
  }

  console.log(`🎯 Seleccionadas exactamente ${picked.length} joyas Tier-S para promover a Música Oro...`);

  let updated = 0;
  const CONCURRENCY = 25;
  for (let i = 0; i < picked.length; i += CONCURRENCY) {
    const slice = picked.slice(i, i + CONCURRENCY);
    const res = await Promise.all(
      slice.map(async (c) => {
        const nextTags = Array.from(new Set([...c.tags, 'musica-oro', c.pillar]));
        try {
          const r = await fetch(`${sbUrl}/rest/v1/youapp_index?id=eq.${c.id}`, {
            method: 'PATCH',
            headers: {
              apikey: sbKey,
              Authorization: `Bearer ${sbKey}`,
              'Content-Type': 'application/json',
              Prefer: 'return=minimal'
            },
            body: JSON.stringify({ tags: nextTags })
          });
          return r.ok;
        } catch {
          return false;
        }
      })
    );
    updated += res.filter(Boolean).length;
  }

  const rCnt = await fetch(`${sbUrl}/rest/v1/youapp_index?select=id&embeddable=eq.true&tags=cs.{musica-oro}`, {
    method: 'HEAD',
    headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, Prefer: 'count=exact' }
  });
  const totalOro = Number((rCnt.headers.get('content-range') || '').split('/')[1] || 0);

  console.log(`\n✅ PROMOCIÓN TIER-S COMPLETADA (+${updated} temas promovidos a Música Oro):`);
  for (const [k, n] of Object.entries(pillarCounts)) {
    console.log(`   • ${k}: +${n}`);
  }
  console.log('   • Por década:', Object.entries(decadeCounts).sort().map(([d, n]) => `${d}=${n}`).join(' | '));
  console.log(`🏆 Nuevo total real de Música Oro (embeddable=true): ${totalOro}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
