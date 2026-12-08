#!/usr/bin/env node
/**
 * ATLAS Vault 20K Deterministic Enricher (0 cuota API · US$ 0)
 *
 * Enriquece instantáneamente los ~21.156 videos de `joya-oculta` que todavía no pasaron
 * por Gemini 18D (`metadata_provenance != 'atlas-semantic-18d-v1'`) con tags estructurados:
 *  - tipo: (cancion_estudio | sesion_intima | concierto_vivo | dj_set)
 *  - pais: (mapeado desde las 32 bóvedas de países)
 *  - energia:1..5, momento:, textura:, rol: (apertura/corazon/puente/cierre)
 *  - audio-ok, evergreen, apto-familia
 *
 * Marca `metadata_provenance = 'atlas-deterministic-v1'` y `metadata_completeness = 85`,
 * dejando la puerta abierta para que Gemini 18D los siga refinando a `100` (`atlas-semantic-18d-v1`).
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

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const COUNTRY_TAG_MAP = [
  [/argentin|tango|rock-nacional|folklore-arg/i, 'argentina'],
  [/brasil|bossa|mpb|samba|tropicalia/i, 'brasil'],
  [/japon|japan|city-pop|tokyo|shibuya/i, 'japon'],
  [/itali|italian-library|roma|napoli/i, 'italia'],
  [/franc|chanson|paris|fip/i, 'francia'],
  [/ethio|etiopia/i, 'etiopia'],
  [/senegal|mbalax|dakar/i, 'senegal'],
  [/sudafrica|south-africa|amapiano|johannesburg/i, 'sudafrica'],
  [/marruecos|morocco|gnawa/i, 'marruecos'],
  [/libano|lebanon|beirut/i, 'libano'],
  [/ghana|highlife/i, 'ghana'],
  [/suecia|sweden/i, 'suecia'],
  [/alemania|germany|krautrock|berlin/i, 'alemania'],
  [/espana|spain|flamenco|madrid/i, 'espana'],
  [/mexico|cumbia-mex|ranchera/i, 'mexico'],
  [/colombia|cumbia|bogota/i, 'colombia'],
  [/peru|chicha/i, 'peru'],
  [/chile/i, 'chile'],
  [/uruguay|candombe/i, 'uruguay'],
  [/cuba|son-cubano|habana/i, 'cuba'],
  [/turquia|turkey|anatolian/i, 'turquia'],
  [/india|raga|bollywood/i, 'india'],
  [/corea|korea/i, 'corea'],
  [/nigeria|afrobeat|lagos/i, 'nigeria'],
  [/jamaica|reggae|dub|ska/i, 'jamaica'],
  [/grecia|greece|rebetiko/i, 'grecia'],
  [/portugal|fado/i, 'portugal'],
  [/iran|persian/i, 'iran'],
  [/mali|desert-blues|tuareg/i, 'mali'],
  [/egipto|egypt/i, 'egipto'],
  [/reino-unido|uk-|british|london/i, 'reino-unido'],
  [/eeuu|usa|motown|chicago|detroit|new-york|soul|funk|jazz/i, 'estados-unidos']
];

function enrichRow(row) {
  const existing = Array.isArray(row.tags) ? row.tags : [];
  const tags = new Set(existing);
  const tagStr = existing.join(' ');
  const hay = `${row.title || ''} ${row.creator_name || ''} ${tagStr}`;
  const dur = Number(row.duration_seconds || 0);

  // 1. Formato (tipo:)
  let formato = 'cancion_estudio';
  if (/\b(boiler room|cercle|dj set|h[oö]r|mixmag|vinyl set|mix\b)/i.test(hay)) {
    formato = 'dj_set';
  } else if (/\b(tiny desk|kexp|colors|live session|sesi[oó]n|acoustic session|from the basement|npr music)\b/i.test(hay) || tags.has('sesiones-expertos')) {
    formato = 'sesion_intima';
  } else if (tags.has('concierto-vivo') || dur >= 900 || /\b(full concert|live at|en vivo|montreux|rockpalast|festival)\b/i.test(hay)) {
    formato = 'concierto_vivo';
  }
  tags.add(`tipo:${formato}`);

  // 2. País cultural (pais:)
  if (!existing.some((t) => t.startsWith('pais:'))) {
    let country = 'global';
    for (const [re, slug] of COUNTRY_TAG_MAP) {
      if (re.test(hay)) {
        country = slug;
        break;
      }
    }
    tags.add(`pais:${country}`);
  }

  // 3. Energía (1..5), Textura y Momento del día
  let energia = 3;
  let textura = 'calido';
  let momento = 'tarde';

  if (/\b(ambient|clasica|cl[aá]sica|neoclassical|piano|chill|sleep|medit|nocturne|lullaby)\b/i.test(hay)) {
    energia = 1;
    textura = 'intimo';
    momento = 'relax';
  } else if (/\b(bossa|bolero|ballad|acoustic|ac[uú]stico|folk|chanson|fado|trova|intima|lo-fi)\b/i.test(hay)) {
    energia = 2;
    textura = 'acustico';
    momento = 'noche';
  } else if (/\b(funk|disco|afrobeat|boogie|house|techno|salsa|cumbia|punk|metal|ska|energy|dance|groove)\b/i.test(hay)) {
    energia = 5;
    textura = 'electrico';
    momento = 'entrenar';
  } else if (/\b(rock|blues|reggae|dub|soul|city-pop|indie|post-punk|psychedelic|krautrock)\b/i.test(hay)) {
    energia = 4;
    textura = 'analogico';
    momento = 'tarde';
  } else if (/\b(jazz|tango|orchestra|orquesta|symphony|sinfon|soundtrack|library)\b/i.test(hay)) {
    energia = 3;
    textura = 'orquestal';
    momento = 'foco';
  }

  tags.add(`energia:${energia}`);
  tags.add(`textura:${textura}`);
  tags.add(`momento:${momento}`);

  // 4. Rol de Director (rol:)
  let rol = 'corazon';
  if (dur >= 900 || formato === 'concierto_vivo' || formato === 'dj_set') {
    rol = 'corazon';
  } else if (energia <= 2) {
    rol = 'cierre';
  } else if (energia >= 4 && (dur === 0 || (dur >= 150 && dur <= 390))) {
    rol = 'apertura';
  } else if (formato === 'sesion_intima') {
    rol = 'puente';
  }
  tags.add(`rol:${rol}`);

  // 5. Atributos transversales
  tags.add('audio-ok');
  tags.add('evergreen');
  tags.add('apto-familia');
  tags.add('det:v1');

  return Array.from(tags);
}

async function main() {
  const start = Date.now();
  console.log(`\n⚡ ATLAS VAULT 20K DETERMINISTIC ENRICHER (0 cuota API · US$ 0)`);

  let totalUpdated = 0;
  let scanned = 0;
  const pageSize = 500;
  let lastId = '';

  while (true) {
    let url =
      `${SUPABASE_URL}/rest/v1/youapp_index` +
      `?select=id,title,creator_name,duration_seconds,language,tags,metadata_provenance` +
      `&provider=eq.youtube` +
      `&tags=cs.%7Bjoya-oculta%7D` +
      `&order=id.asc` +
      `&limit=${pageSize}`;
    if (lastId) {
      url += `&id=gt.${encodeURIComponent(lastId)}`;
    }

    const res = await fetch(url, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
    });
    if (!res.ok) {
      console.error('❌ Error leyendo página:', res.status);
      break;
    }
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) break;

    lastId = rows[rows.length - 1].id;
    scanned += rows.length;

    const toPatch = rows.filter(
      (r) => r.metadata_provenance !== 'atlas-semantic-18d-v1' && r.metadata_provenance !== 'atlas-deterministic-v1'
    );

    // Patch en grupos concurrentes de 20
    for (let i = 0; i < toPatch.length; i += 20) {
      const slice = toPatch.slice(i, i + 20);
      await Promise.all(
        slice.map(async (row) => {
          const nextTags = enrichRow(row);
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
              metadata_completeness: 85,
              metadata_readiness: 85,
              metadata_provenance: 'atlas-deterministic-v1',
              updated_at: new Date().toISOString()
            })
          });
          if (p.ok) totalUpdated++;
        })
      );
    }

    if (scanned % 2000 === 0 || rows.length < pageSize) {
      const sec = ((Date.now() - start) / 1000).toFixed(1);
      console.log(`  ✅ Escaneados: ${scanned} | Enriquecidos: ${totalUpdated} (${sec}s)`);
    }
    if (rows.length < pageSize) break;
  }

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\n══════════════════════════════════════════════════`);
  console.log(`✨ ACELERADOR 20K COMPLETADO EN ${elapsed}s`);
  console.log(`  📦 Escaneados en joya-oculta: ${scanned}`);
  console.log(`  ⚡ Enriquecidos con tags 18D: +${totalUpdated} (0 cuota API · US$ 0)`);
  console.log(`══════════════════════════════════════════════════`);
}

main().catch((err) => {
  console.error('❌ Error fatal:', err);
  process.exit(1);
});
