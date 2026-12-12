/**
 * ATLAS VAULT PURITY SURGEON (US$ 0 · 0 Cuota IA · 0 Cuota YouTube)
 *
 * Quita únicamente el tag de género clásico contaminado (rock-nacional, jazz, tango, soul,
 * bolero, folklore, salsa) a videos que son claramente urbanos/reggaetón/trap/Billboard.
 * NO borra ningún video de `youapp_index`.
 */

import fs from 'node:fs';
import path from 'node:path';

const URBAN_INTRUDER_RE = /\b(reggaet[oó]n|perreo|dembow|trap|bad bunny|karol g|feid|rauw alejandro|maluma|j balvin|anuel|ozuna|nicki nicole|duki|bizarrap|bzrp|maria becerra|tini|lali|trueno|wos|quevedo|myke towers|peso pluma|billboard|bachata urbana)\b/i;

const TARGET_CLASSIC_TAGS = [
  'rock-nacional',
  'latam-rock-es',
  'oro-argentina',
  'jazz',
  'spiritual-jazz',
  'uk-jazz',
  'tango',
  'tango-culto',
  'oro-soul',
  'southern-soul',
  'rare-soul',
  'bolero',
  'bolero-culto',
  'folklore',
  'folklore-culto',
  'salsa',
  'latam-salsa'
];

function loadConfig() {
  let raw = '';
  for (const f of ['.env.local', '.env']) {
    const p = path.resolve(process.cwd(), f);
    if (fs.existsSync(p)) raw += '\n' + fs.readFileSync(p, 'utf8');
  }
  const url = (raw.match(/VITE_SUPABASE_URL\s*=\s*['"]?([^'"\r\n]+)/) || [])[1]?.trim().replace(/\/+$/, '');
  const svc = (raw.match(/SUPABASE_SERVICE_ROLE_KEY\s*=\s*['"]?([^'"\r\n]+)/) || [])[1]?.trim();
  if (!url || !svc) throw new Error('Faltan VITE_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  return { url, svc };
}

async function main() {
  const { url, svc } = loadConfig();
  const headers = {
    apikey: svc,
    Authorization: `Bearer ${svc}`,
    'Content-Type': 'application/json',
    Prefer: 'return=minimal'
  };

  const classicSet = new Set(TARGET_CLASSIC_TAGS);
  const toClean = new Map();

  for (const tag of TARGET_CLASSIC_TAGS) {
    let offset = 0;
    while (offset < 8000) {
      const qs = new URLSearchParams({
        select: 'id,video_id,title,creator_name,tags',
        provider: 'eq.youtube',
        tags: `cs.{${tag}}`,
        limit: '1000',
        offset: String(offset)
      });
      const r = await fetch(`${url}/rest/v1/youapp_index?${qs.toString()}`, { headers });
      if (!r.ok) break;
      const rows = await r.json().catch(() => []);
      if (!Array.isArray(rows) || rows.length === 0) break;

      for (const row of rows) {
        const hay = `${row.title || ''} ${row.creator_name || ''}`;
        if (!URBAN_INTRUDER_RE.test(hay)) continue;
        // Excepción legítima: Wos o Trueno en colaboraciones con rock/folklore solo si NO dicen reggaeton/trap
        if (/\b(mercedes sosa|charly|spinetta|fito|cerati|piazzolla|gardel|miles davis|coltrane|aretha)\b/i.test(hay)) {
          continue;
        }
        if (!toClean.has(row.id)) {
          toClean.set(row.id, { row, removedTags: new Set() });
        }
        toClean.get(row.id).removedTags.add(tag);
      }

      if (rows.length < 1000) break;
      offset += 1000;
    }
  }

  console.log(`🔎 Intrusos detectados para cirugía de tags: ${toClean.size}`);
  let patched = 0;
  const byTag = {};

  for (const { row, removedTags } of toClean.values()) {
    const oldTags = Array.isArray(row.tags) ? row.tags : [];
    const newTags = oldTags.filter((t) => !classicSet.has(String(t).toLowerCase()) || !removedTags.has(String(t).toLowerCase()));
    if (newTags.length === oldTags.length) continue;

    const r = await fetch(`${url}/rest/v1/youapp_index?id=eq.${encodeURIComponent(row.id)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ tags: newTags })
    });
    if (r.ok) {
      patched++;
      for (const t of removedTags) byTag[t] = (byTag[t] || 0) + 1;
    }
  }

  console.log(`✅ Cirugía completada: ${patched} videos limpiados (0 videos borrados).`);
  for (const [t, c] of Object.entries(byTag).sort((a, b) => b[1] - a[1])) {
    console.log(`   - ${t}: ${c} intrusos removidos`);
  }
}

main().catch((err) => {
  console.error('❌ Error en Cirugía de Pureza:', err);
  process.exit(1);
});
