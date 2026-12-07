#!/usr/bin/env node
/**
 * YOUAPP TV — 🎬 SEPARADOR CANCIONES VS CONCIERTOS / SETS LARGOS (US$ 0)
 * Escanea `expertos-musica` y `joya-oculta` y etiqueta con `concierto-vivo` todos los
 * videos de >= 15 min (900 s) o sesiones completas largas (>= 12 min con "full performance",
 * "full set", "live set", "full concert", "boiler room", "cercle"), para que:
 *  - Las señales de canciones tengan ritmo parejo (3-12 min).
 *  - Los conciertos y sets completos tengan su propia tarjeta «Conciertos & Sets» en /disqueria.
 */
import fs from 'node:fs';
import path from 'node:path';

const LONG_CONCERT_RE = /\b(full performance|full session|full concert|full set|live set|boiler room|cercle|tiny desk concert|in concert)\b/i;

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

async function main() {
  loadEnv(path.resolve(process.cwd(), '.env'));
  loadEnv(path.resolve(process.cwd(), '.env.local'));
  const sbUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const sbKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!sbUrl || !sbKey) {
    console.error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  console.log('🎬 Escaneando sesiones de expertos para separar canciones vs conciertos/sets largos...');
  const toTag = [];
  let scanned = 0;
  let lastId = '';

  while (true) {
    const cursor = lastId ? `&id=gt.${encodeURIComponent(lastId)}` : '';
    const r = await fetch(
      `${sbUrl}/rest/v1/youapp_index?select=id,title,creator_name,duration_seconds,tags&embeddable=eq.true&tags=cs.{expertos-musica}${cursor}&order=id.asc&limit=500`,
      { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` } }
    );
    const batch = await r.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    for (const row of batch) {
      scanned++;
      lastId = row.id;
      const tags = Array.isArray(row.tags) ? row.tags : [];
      if (tags.includes('concierto-vivo')) continue;
      const dur = Number(row.duration_seconds || 0);
      const isLong = dur >= 900 || (dur >= 720 && LONG_CONCERT_RE.test(`${row.title || ''} ${row.creator_name || ''}`));
      if (isLong) {
        toTag.push({ id: row.id, tags: Array.from(new Set([...tags, 'concierto-vivo'])) });
      }
    }
    if (batch.length < 500) break;
  }

  console.log(`🔎 Escaneados: ${scanned} | Conciertos/sets largos a etiquetar: ${toTag.length}`);

  let updated = 0;
  for (let i = 0; i < toTag.length; i += 25) {
    const res = await Promise.all(
      toTag.slice(i, i + 25).map(async (u) => {
        const p = await fetch(`${sbUrl}/rest/v1/youapp_index?id=eq.${u.id}`, {
          method: 'PATCH',
          headers: {
            apikey: sbKey,
            Authorization: `Bearer ${sbKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal'
          },
          body: JSON.stringify({ tags: u.tags })
        });
        return p.ok;
      })
    );
    updated += res.filter(Boolean).length;
  }

  const rCnt = await fetch(
    `${sbUrl}/rest/v1/youapp_index?select=id&embeddable=eq.true&tags=cs.{concierto-vivo}`,
    {
      method: 'HEAD',
      headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, Prefer: 'count=exact' }
    }
  );
  const totalConcerts = Number((rCnt.headers.get('content-range') || '').split('/')[1] || 0);

  console.log(`✅ Separación completada (+${updated} etiquetados). Total «Conciertos & Sets» (>=15 min): ${totalConcerts}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
