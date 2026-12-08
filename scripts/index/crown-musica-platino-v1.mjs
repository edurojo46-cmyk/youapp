#!/usr/bin/env node
/**
 * ATLAS Música Platino Crown V1 (US$ 0 · ~425 unidades YouTube API)
 *
 * Recorre los ~21.156 videos de `joya-oculta`, consulta `videos.list` de a 50
 * para medir su Ratio de Amor real (`likes / views`), autocurar Error 150 (`embeddable=false`),
 * y coronar el TOP 1.000 más amado (balanceado máx. 8 por canal, categoryId=10 Música,
 * duración 1:30–40 min, likes/views >= 3.2%) con el tag `musica-platino`.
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

const TARGET_TOP = Number(process.argv.find((a) => a.startsWith('--top='))?.split('=')[1] || 1000);
const MAX_PER_CHANNEL = Number(process.argv.find((a) => a.startsWith('--maxPerChannel='))?.split('=')[1] || 8);
const MIN_RATIO = 0.032; // >= 3.2% likes/views

const TALK_ABOUT_MUSIC_RE = new RegExp(
  [
    '\\b(la historia de|historia del|historia de la|mi banda favorita|rese[ñn]a|reediciones|recomendaciones|top \\d+|mejores discos|mejores canciones|an[aá]lisis|explicado|explicaci[oó]n|entrevista|documental|curiosidades|por qu[eé]|c[oó]mo tocar|como tocar|tutorial|reacci[oó]n|reaccionando|escuchando por primera vez|escucho por primera vez|unboxing|colecci[oó]n de vinilos|mi colecci[oó]n|charla|podcast|ranking|tier list|detr[aá]s de c[aá]maras|episodio|discos que debes|conoce a|qui[eé]n fue|biograf[ií]a|significado de|a trav[eé]s de los a[ñn]os|parte \\d+|cap[ií]tulo \\d+|hablan de composici[oó]n|mis guitarristas favoritos)\\b',
    '\\b(a hist[oó]ria d[eo]|hist[oó]ria d[eo]|para conhecer|recomenda[çc][õo]es|meus discos|cole[çc][ãa]o|document[aá]rio|an[aá]lise|reagindo|react|melhores discos|melhores m[uú]sicas|resenha|falando sobre|conhe[çc]a|guia de|tudo sobre|lado a/lado b|o som que moldou|a verdade por tr[aá]s|teoria musical)\\b',
    '\\b(the story of|an untold story|untold story|history of|explained|top \\d+|best albums|album review|track review|reviewed|record collection|vinyl haul|vinyl collection|vinyl tour|vinyl finds|recent .* pickups|recent vinyl spins|vinyl spins|what\'s in my bag|whats in my bag|reaction|reacts|first time hearing|breakdown|deep dive|documentary|interview|full itw|making of|behind the scenes|behind the song|the secret behind|shoot sketch|mv shoot|backstage|soundcheck|episode|lesson|how to play|gear talk|gear review|rig rundown|ranked|discography|essential albums|\\d+ artists|talking about|listening to|why it seems|why .+ is|guide to|what happened to|the genius of|how .+ made|inside the|unpacking|dissecting|chopping up|teaser|trailer|promo|vlog|q&a|talks about|speaks on|reflects on|reveals new album|picks out his|best new music)\\b',
    '\\b(surcos de jazz|som de peso|garimpo sonoro|rad luza|theneedledrop|fantano|jaime altozano|jaime heras|shauntrack|alvinsch|rick beato|polyphonic|middle 8|trash theory|mic the snare|deep cuts|vinyl rewind|too many records|ten-minute record reviews|alta fidelidade|amoeba|life of the record|alex ball|anthony marinelli|ken micallef|jazz vinyl audiophile|ignacio varchausky|vinyl piper|barakapdub|analog archive|ferdi_discos|dayone reacts|joe session|45 rpm audiophile|the pressing matters|lp professor|tunes from the man cave|the vinyl guru|melomano414|miedo a la m[uú]sica|fonosfera)\\b'
  ].join('|'),
  'i'
);

function parseIsoDuration(iso) {
  const m = String(iso || '').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return 0;
  return (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
}

function normChannel(name) {
  return String(name || 'unknown')
    .toLowerCase()
    .replace(/\s*-\s*topic$/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function fetchAllJoyaOculta() {
  const rows = [];
  let lastId = '';
  const pageSize = 1000;
  while (true) {
    let u =
      `${SUPABASE_URL}/rest/v1/youapp_index` +
      `?select=id,video_id,title,creator_name,tags` +
      `&provider=eq.youtube` +
      `&embeddable=eq.true` +
      `&tags=cs.%7Bjoya-oculta%7D` +
      `&order=id.asc` +
      `&limit=${pageSize}`;
    if (lastId) u += `&id=gt.${encodeURIComponent(lastId)}`;
    const res = await fetch(u, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
    });
    if (!res.ok) break;
    const page = await res.json();
    if (!Array.isArray(page) || page.length === 0) break;
    rows.push(...page);
    lastId = page[page.length - 1].id;
    if (page.length < pageSize) break;
  }
  return rows;
}

async function main() {
  const start = Date.now();
  console.log(`\n💎 ATLAS MÚSICA PLATINO — BARRIDA COMPLETA DE RATIO DE AMOR (US$ 0)`);
  const allRows = await fetchAllJoyaOculta();
  console.log(`📦 Joyas cargadas para evaluar: ${allRows.length}`);

  const candidates = [];
  const brokenIds = [];
  let ytUnits = 0;

  // Procesar en bloques de 50 videos, 5 llamadas concurrentes
  const chunks = [];
  for (let i = 0; i < allRows.length; i += 50) {
    chunks.push(allRows.slice(i, i + 50));
  }

  for (let ci = 0; ci < chunks.length; ci += 5) {
    const group = chunks.slice(ci, ci + 5);
    await Promise.all(
      group.map(async (slice) => {
        const ids = slice.map((r) => r.video_id).filter(Boolean).join(',');
        if (!ids) return;
        ytUnits++;
        try {
          const res = await fetch(
            `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status,statistics&id=${ids}&key=${encodeURIComponent(YT_KEY)}`,
            { signal: AbortSignal.timeout(15000) }
          );
          if (!res.ok) return;
          const data = await res.json();
          const map = new Map((data.items || []).map((v) => [v.id, v]));
          for (const row of slice) {
            const v = map.get(row.video_id);
            if (!v || v.status?.embeddable !== true || v.status?.privacyStatus !== 'public') {
              brokenIds.push(row.id);
              continue;
            }
            const cat = String(v.snippet?.categoryId || '');
            if (cat !== '10') continue; // SOLO Música oficial
            if (TALK_ABOUT_MUSIC_RE.test(`${v.snippet?.title || row.title} ${v.snippet?.channelTitle || row.creator_name}`)) continue;
            const dur = parseIsoDuration(v.contentDetails?.duration);
            if (dur < 90 || dur > 2400) continue; // 1:30 a 40 min
            const views = Number(v.statistics?.viewCount || 0) || 0;
            const likes = Number(v.statistics?.likeCount || 0) || 0;
            if (views < 300 || likes < 15) continue;
            const ratio = likes / views;
            if (ratio < MIN_RATIO || ratio > 0.35) continue;
            candidates.push({
              row,
              dur,
              views,
              likes,
              ratio,
              chKey: normChannel(v.snippet?.channelTitle || row.creator_name)
            });
          }
        } catch {
          // noop
        }
      })
    );
    if ((ci + 5) % 50 === 0 || ci + 5 >= chunks.length) {
      const done = Math.min(allRows.length, (ci + 5) * 50);
      console.log(`  ⚡ Evaluados ${done}/${allRows.length} | Candidatos >=3.2%: ${candidates.length} | Cuota usada: ${ytUnits}u`);
    }
  }

  // Ordenar por Ratio de Amor DESC con diversidad real (máx MAX_PER_CHANNEL por canal)
  candidates.sort((a, b) => b.ratio - a.ratio);
  const channelCounts = new Map();
  const platinum = [];
  for (const c of candidates) {
    if (platinum.length >= TARGET_TOP) break;
    const cnt = channelCounts.get(c.chKey) || 0;
    if (cnt >= MAX_PER_CHANNEL) continue;
    channelCounts.set(c.chKey, cnt + 1);
    platinum.push(c);
  }

  console.log(`\n💎 Coronando TOP ${platinum.length} Música Platino (de ${channelCounts.size} canales distintos)...`);
  let crowned = 0;
  for (let i = 0; i < platinum.length; i += 20) {
    const slice = platinum.slice(i, i + 20);
    await Promise.all(
      slice.map(async ({ row, dur, views, likes }) => {
        const nextTags = Array.from(
          new Set([
            ...(Array.isArray(row.tags) ? row.tags : []),
            'musica-platino',
            'ratio-de-amor',
            'alta-aprobacion',
            'calidad:oro',
            'musica-oro',
            'joya-oculta'
          ])
        );
        const p = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index?id=eq.${row.id}`, {
          method: 'PATCH',
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${SUPABASE_KEY}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal'
          },
          body: JSON.stringify({
            tags: nextTags,
            views,
            likes,
            duration_seconds: dur,
            embeddable: true,
            updated_at: new Date().toISOString()
          })
        });
        if (p.ok) crowned++;
      })
    );
  }

  // Autocurar videos rotos / no embebibles detectados en la barrida
  let healedBroken = 0;
  for (let i = 0; i < brokenIds.length; i += 50) {
    const chunk = brokenIds.slice(i, i + 50);
    const p = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index?id=in.(${chunk.join(',')})`, {
      method: 'PATCH',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({ embeddable: false })
    });
    if (p.ok) healedBroken += chunk.length;
  }

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\n══════════════════════════════════════════════════`);
  console.log(`💎 MÚSICA PLATINO CORONADA EN ${elapsed}s`);
  console.log(`  🏆 Temas Música Platino:      ${crowned} (${channelCounts.size} canales distintos)`);
  console.log(`  📈 Rango Ratio de Amor:       ${platinum.length ? (platinum[0].ratio * 100).toFixed(2) : 0}% → ${platinum.length ? (platinum[platinum.length - 1].ratio * 100).toFixed(2) : 0}%`);
  console.log(`  🩺 Videos Error 150 limpiados: ${healedBroken}`);
  console.log(`  ⚡ Cuota YouTube API usada:   ${ytUnits} / 10.000 unidades (US$ 0)`);
  console.log(`══════════════════════════════════════════════════`);
  console.log(`\n🌟 TOP 12 MÚSICA PLATINO:`);
  for (const item of platinum.slice(0, 12)) {
    console.log(`  · ${(item.ratio * 100).toFixed(2)}% (${item.likes.toLocaleString()} 👍 / ${item.views.toLocaleString()} vistas) — ${item.row.creator_name}: ${item.row.title}`);
  }
}

main().catch((err) => {
  console.error('❌ Error fatal:', err);
  process.exit(1);
});
