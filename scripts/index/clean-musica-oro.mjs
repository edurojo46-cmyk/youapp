#!/usr/bin/env node
/**
 * YOUAPP TV — ✨ LIMPIEZA FINA DE MÚSICA ORO (US$ 0)
 * 1) Repara títulos y canales sucios de Bluesky usando YouTube oEmbed oficial.
 * 2) Marca embeddable=false si oEmbed falla (video borrado o bloqueado).
 * 3) Retira `musica-oro` de videos > 13 min (sesiones/álbumes completos) o no-musicales
 *    (noticias, entrevistas, podcasts, mixes de 1h).
 */
import fs from 'node:fs';
import path from 'node:path';

const NON_SONG_RE =
  /\b(podcast|entrevista|interview|documental|documentary|review|rese[nñ]a|reaction|reacci[oó]n|tutorial|lesson|karaoke|tribute|top\s*10|full\s*album|1\s*hour|megamix|noticias|chv\s*noticias|acto\s*conmemoraci[oó]n)\b/i;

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

async function fetchOembed(videoId) {
  try {
    const r = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      { signal: AbortSignal.timeout(6000) }
    );
    if (!r.ok) return { ok: false, status: r.status };
    const d = await r.json();
    return {
      ok: true,
      title: typeof d.title === 'string' ? d.title.trim() : '',
      author: typeof d.author_name === 'string' ? d.author_name.trim() : ''
    };
  } catch {
    return { ok: false, status: 0 };
  }
}

async function patchRow(sbUrl, sbKey, id, body) {
  const r = await fetch(`${sbUrl}/rest/v1/youapp_index?id=eq.${id}`, {
    method: 'PATCH',
    headers: {
      apikey: sbKey,
      Authorization: `Bearer ${sbKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    },
    body: JSON.stringify(body)
  });
  return r.ok;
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

  const rows = [];
  let lastId = '';
  while (true) {
    const cursor = lastId ? `&id=gt.${encodeURIComponent(lastId)}` : '';
    const r = await fetch(
      `${sbUrl}/rest/v1/youapp_index?select=id,video_id,title,creator_name,tags,duration_seconds&embeddable=eq.true&tags=cs.{musica-oro}${cursor}&order=id.asc&limit=500`,
      { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` } }
    );
    const batch = await r.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    rows.push(...batch);
    lastId = batch[batch.length - 1].id;
    if (batch.length < 500) break;
  }

  console.log(`✨ Auditando ${rows.length} temas de Música Oro...`);

  let repairedBluesky = 0;
  let disabledDead = 0;
  let demotedLong = 0;
  let demotedNonSong = 0;

  const blueskyRows = rows.filter(
    (r) =>
      /bluesky/i.test(String(r.creator_name || '')) ||
      /\n/.test(String(r.title || ''))
  );

  // 1. Reparar filas Bluesky vía oEmbed en lotes de 12
  for (let i = 0; i < blueskyRows.length; i += 12) {
    await Promise.all(
      blueskyRows.slice(i, i + 12).map(async (row) => {
        const oe = await fetchOembed(row.video_id);
        if (!oe.ok) {
          if (oe.status === 401 || oe.status === 403 || oe.status === 404) {
            const ok = await patchRow(sbUrl, sbKey, row.id, { embeddable: false });
            if (ok) disabledDead++;
          }
          return;
        }
        const nextTitle = oe.title || row.title;
        const nextAuthor = oe.author || row.creator_name;
        if (NON_SONG_RE.test(`${nextTitle} ${nextAuthor}`)) {
          const nextTags = (row.tags || []).filter((t) => t !== 'musica-oro');
          const ok = await patchRow(sbUrl, sbKey, row.id, {
            title: nextTitle,
            creator_name: nextAuthor,
            tags: nextTags
          });
          if (ok) demotedNonSong++;
        } else {
          const ok = await patchRow(sbUrl, sbKey, row.id, {
            title: nextTitle,
            creator_name: nextAuthor
          });
          if (ok) repairedBluesky++;
        }
      })
    );
  }

  // 2. Retirar `musica-oro` de videos demasiado largos (> 13 min) o no-musicales
  const toDemote = rows.filter((row) => {
    const dur = Number(row.duration_seconds || 0);
    if (dur > 780) return true;
    if (NON_SONG_RE.test(`${row.title || ''} ${row.creator_name || ''}`)) return true;
    return false;
  });

  for (let i = 0; i < toDemote.length; i += 20) {
    await Promise.all(
      toDemote.slice(i, i + 20).map(async (row) => {
        const nextTags = (row.tags || []).filter((t) => t !== 'musica-oro');
        const ok = await patchRow(sbUrl, sbKey, row.id, { tags: nextTags });
        if (ok) {
          if (Number(row.duration_seconds || 0) > 780) demotedLong++;
          else demotedNonSong++;
        }
      })
    );
  }

  const rCnt = await fetch(`${sbUrl}/rest/v1/youapp_index?select=id&embeddable=eq.true&tags=cs.{musica-oro}`, {
    method: 'HEAD',
    headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, Prefer: 'count=exact' }
  });
  const finalOro = Number((rCnt.headers.get('content-range') || '').split('/')[1] || 0);

  console.log('\n✅ LIMPIEZA FINA DE MÚSICA ORO COMPLETADA:');
  console.log(`   • Bluesky reparados con título/artista real (oEmbed): ${repairedBluesky}`);
  console.log(`   • Videos muertos/bloqueados desactivados (embeddable=false): ${disabledDead}`);
  console.log(`   • Videos largos (> 13 min) retirados de Oro: ${demotedLong}`);
  console.log(`   • No-canciones retiradas de Oro: ${demotedNonSong}`);
  console.log(`🏆 Total final limpio de Música Oro (embeddable=true): ${finalOro}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
