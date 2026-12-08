#!/usr/bin/env node
/**
 * ATLAS Platino & Diamante Spoken-Video Cleaner V1 (US$ 0)
 *
 * Encuentra y saca de `musica-platino` e `indice:diamante` todos los videos
 * hablados (charlas, reseñas, gear talk, vinyl pickups/hauls, entrevistas,
 * backstage, tutoriales, video-ensayos, reacciones, documentales, promos)
 * que NO empiezan con música pura.
 *
 * Protege explícitamente rips/mixes/sets de vinilo que SÍ son música pura
 * ("Vinyl Rip", "Vinyl Mix", "Vinyl Set", "Full Album", "Live at...").
 *
 * Modos:
 *   node scripts/index/clean-spoken-from-platino-v1.mjs --out=path.json
 *   node scripts/index/clean-spoken-from-platino-v1.mjs --apply
 *   node scripts/index/clean-spoken-from-platino-v1.mjs --apply-file=path.json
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
const GEMINI_KEY = ENV.GEMINI_API_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const APPLY = process.argv.includes('--apply');
const OUT_FILE = process.argv.find((a) => a.startsWith('--out='))?.split('=')[1] || '';
const APPLY_FILE = process.argv.find((a) => a.startsWith('--apply-file='))?.split('=')[1] || '';
const NO_GEMINI = process.argv.includes('--no-gemini');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1) Precision regex for spoken/talk/essay/review/haul/backstage/interview/tutorial videos.
// Does NOT blindly match "vinyl" so "Vinyl Rip" / "Vinyl Mix" / "Vinyl Set" stay safe.
export const STRICT_SPOKEN_RE = new RegExp(
  [
    // Español
    '\\b(la historia de|historia del|historia de la|mi banda favorita|rese[ñn]a|reediciones|recomendaciones|top \\d+|mejores discos|mejores canciones|an[aá]lisis|explicado|explicaci[oó]n|entrevista|documental|curiosidades|por qu[eé]|c[oó]mo tocar|como tocar|tutorial|reacci[oó]n|reaccionando|escuchando por primera vez|escucho por primera vez|unboxing|colecci[oó]n de vinilos|mi colecci[oó]n|charla|podcast|ranking|tier list|detr[aá]s de c[aá]maras|episodio|discos que debes|conoce a|qui[eé]n fue|biograf[ií]a|significado de|a trav[eé]s de los a[ñn]os|parte \\d+|cap[ií]tulo \\d+|hablan de composici[oó]n|mis guitarristas favoritos)\\b',
    // Portugués
    '\\b(a hist[oó]ria d[eo]|hist[oó]ria d[eo]|para conhecer|recomenda[çc][õo]es|meus discos|cole[çc][ãa]o|document[aá]rio|an[aá]lise|reagindo|melhores discos|melhores m[uú]sicas|resenha|falando sobre|conhe[çc]a|guia de|tudo sobre|lado a/lado b|o som que moldou|a verdade por tr[aá]s|teoria musical)\\b',
    // Inglés (talk / essay / review / haul / pickups / gear / backstage / interview / reacts)
    '\\b(the story of|an untold story|untold story|history of|explained|top \\d+|best albums|album review|track review|reviewed|record collection|vinyl haul|vinyl collection|vinyl tour|vinyl finds|recent .* pickups|recent vinyl spins|vinyl spins|what\'s in my bag|whats in my bag|reaction|reacts|first time hearing|breakdown|deep dive|documentary|interview|full itw|making of|behind the scenes|behind the song|the secret behind|shoot sketch|mv shoot|backstage|soundcheck|episode|lesson|how to play|gear talk|gear review|rig rundown|ranked|discography|essential albums|\\d+ artists|talking about|listening to|why it seems|why .+ is|guide to|what happened to|the genius of|how .+ made|inside the|unpacking|dissecting|chopping up|teaser|trailer|promo|vlog|q&a|podcast|in conversation|talks about|speaks on|reflects on|remembers|tribute doc|mini-doc|short film about|reveals new album|picks out his|best new music)\\b',
    // Canales de reseña / charla / vinilos comentados conocidos
    '\\b(surcos de jazz|som de peso|garimpo sonoro|rad luza|theneedledrop|fantano|jaime altozano|jaime heras|shauntrack|alvinsch|rick beato|polyphonic|middle 8|trash theory|mic the snare|deep cuts|vinyl rewind|too many records|ten-minute record reviews|alta fidelidade|amoeba|life of the record|alex ball|anthony marinelli|ken micallef|jazz vinyl audiophile|ignacio varchausky|vinyl piper|barakapdub|analog archive|ferdi_discos|dayone reacts|joe session|45 rpm audiophile|the pressing matters|lp professor|tunes from the man cave|the vinyl guru|melomano414|miedo a la m[uú]sica|fonosfera|professor of rock|adam neely|charles cornell|david bruce composer|paul davids|marty music|justinguitar|nahre sol|12tone|sideways|todd in the shadows)\\b'
  ].join('|'),
  'i'
);

const TAGS_TO_REMOVE = new Set([
  'musica-platino',
  'indice:diamante',
  'indice:platino',
  'ratio-de-amor',
  'musica-oro',
  'joya-oculta',
  'especialista-curado'
]);

async function fetchRowsByTag(tag) {
  const rows = [];
  let lastId = '';
  const pageSize = 1000;
  while (true) {
    let u =
      `${SUPABASE_URL}/rest/v1/youapp_index` +
      `?select=id,video_id,title,creator_name,duration_seconds,tags` +
      `&provider=eq.youtube` +
      `&tags=cs.%7B${encodeURIComponent(tag)}%7D` +
      `&order=id.asc` +
      `&limit=${pageSize}`;
    if (lastId) u += `&id=gt.${encodeURIComponent(lastId)}`;
    const res = await fetch(u, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
    });
    if (!res.ok) throw new Error(`Supabase fetch failed (${res.status}) for ${tag}`);
    const page = await res.json();
    if (!Array.isArray(page) || page.length === 0) break;
    rows.push(...page);
    lastId = page[page.length - 1].id;
    if (page.length < pageSize) break;
  }
  return rows;
}

async function callGeminiBatch(batch) {
  const MODELS = ['gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemma-4-31b-it'];
  const list = batch.map((r) => ({
    id: r.video_id,
    t: String(r.title || '').slice(0, 140),
    c: String(r.creator_name || '').slice(0, 60),
    dur: r.duration_seconds || 0
  }));

  const prompt = `Sos el filtro estricto de calidad musical de YOUAPP TV (canal "Música Platino" — SOLO MÚSICA PURA que empieza con música).
Revisá esta lista de videos de YouTube y devolvé ÚNICAMENTE los videos que son HABLADOS / CHARLADOS / NO SON UNA PIEZA MUSICAL PURA:
- SÍ marcar como spoken: entrevistas, podcasts, charlas, video-ensayos, historia de la música, reseñas de discos/vinilos, unboxing/vinyl hauls/pickups/spins, "What's in my bag", gear talk, tutoriales/clases/lecciones, reacciones ("reacts"), documentales, backstage, making of, behind the song, soundcheck hablado, programas de TV/radio hablados, sketches de comedia, monólogos, noticias musicales, presentaciones habladas, análisis de canciones, análisis de sintetizadores/instrumentos.
- NO marcar (SON MÚSICA PURA — MANTENER): canciones de estudio, álbumes completos (Full Album), Vinyl Rip / Vinyl Mix / Vinyl Set / DJ Set / Boiler Room / Cercle / Tiny Desk Concert / KEXP Live Performance / COLORS / conciertos en vivo, sesiones acústicas/en vivo, temas instrumentales, jazz/blues/soul/tango/rock/clásica/electrónica/folklore.
- Ante la duda si parece una canción o álbum real de un artista, NO lo marques. Solo marcá los que son claramente hablados/charla/ensayo/entrevista/reseña/tutorial/backstage.

Devolvé SOLO un JSON válido con esta forma exacta (sin markdown ni texto extra):
{"spoken":[{"id":"VIDEO_ID","reason":"motivo breve en español"}]}

Videos:
${JSON.stringify(list)}`;

  for (const model of MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(GEMINI_KEY)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.05, maxOutputTokens: 4096 }
        }),
        signal: AbortSignal.timeout(35000)
      });
      if (!res.ok) {
        if (res.status === 429 || res.status === 503 || res.status === 404) {
          await sleep(1500);
          continue;
        }
        continue;
      }
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleaned = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      if (firstBrace === -1 || lastBrace === -1) continue;
      const parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      if (Array.isArray(parsed?.spoken)) {
        return { model, spoken: parsed.spoken };
      }
    } catch {
      await sleep(1200);
    }
  }
  return { model: 'none', spoken: [] };
}

async function applyRemovals(rowsToClean) {
  let updated = 0;
  let errors = 0;
  for (let i = 0; i < rowsToClean.length; i += 10) {
    const slice = rowsToClean.slice(i, i + 10);
    await Promise.all(
      slice.map(async (r) => {
        const currentTags = Array.isArray(r.tags) ? r.tags : [];
        const nextTags = Array.from(
          new Set([
            ...currentTags.filter((t) => !TAGS_TO_REMOVE.has(t)),
            'charla-musica'
          ])
        );
        const res = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index?id=eq.${encodeURIComponent(r.id)}`, {
          method: 'PATCH',
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${SUPABASE_KEY}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal'
          },
          body: JSON.stringify({ tags: nextTags }),
          signal: AbortSignal.timeout(15000)
        });
        if (res.ok) updated++;
        else errors++;
      })
    );
  }
  return { updated, errors };
}

async function main() {
  console.log('\n🧹 ATLAS PLATINO & DIAMANTE — FILTRO DE VIDEOS HABLADOS (US$ 0)');

  if (APPLY_FILE) {
    const saved = JSON.parse(fs.readFileSync(APPLY_FILE, 'utf8'));
    const items = Array.isArray(saved?.flagged) ? saved.flagged : [];
    console.log(`📂 Cargados ${items.length} videos confirmados desde ${APPLY_FILE}`);
    const { updated, errors } = await applyRemovals(items);
    console.log(`✅ Actualizados en Supabase: ${updated} (errores: ${errors})`);
    return;
  }

  const [platinoRows, diamanteRows] = await Promise.all([
    fetchRowsByTag('musica-platino'),
    fetchRowsByTag('indice:diamante')
  ]);

  const byId = new Map();
  for (const r of [...platinoRows, ...diamanteRows]) {
    const tags = Array.isArray(r.tags) ? r.tags : [];
    // No tocar documentales ni películas legítimas que tienen `indice:diamante`
    if (tags.includes('documental') || tags.includes('cine-oro')) continue;
    if (!byId.has(r.id)) byId.set(r.id, r);
  }
  const allRows = Array.from(byId.values());
  console.log(
    `📦 Cargados: musica-platino=${platinoRows.length}, indice:diamante=${diamanteRows.length}, únicos=${allRows.length}`
  );

  const flaggedMap = new Map();
  const remainingForGemini = [];

  // Pass 1: Precision regex
  for (const r of allRows) {
    const hay = `${r.title || ''} | ${r.creator_name || ''}`;
    const m = hay.match(STRICT_SPOKEN_RE);
    if (m) {
      flaggedMap.set(r.video_id, { ...r, source: 'regex', reason: `regex:${m[0]}` });
    } else {
      remainingForGemini.push(r);
    }
  }
  console.log(`🔎 Pass 1 (Regex precisión): ${flaggedMap.size} detectados. Quedan ${remainingForGemini.length} para Gemini.`);

  // Pass 2: Gemini Flash Lite binary audit
  if (!NO_GEMINI && GEMINI_KEY && remainingForGemini.length > 0) {
    const BATCH = 75;
    const totalBatches = Math.ceil(remainingForGemini.length / BATCH);
    const byVideoId = new Map(remainingForGemini.map((r) => [r.video_id, r]));

    for (let bi = 0; bi < totalBatches; bi++) {
      const slice = remainingForGemini.slice(bi * BATCH, (bi + 1) * BATCH);
      const { model, spoken } = await callGeminiBatch(slice);
      let added = 0;
      for (const s of spoken) {
        const row = byVideoId.get(s.id);
        if (row && !flaggedMap.has(row.video_id)) {
          flaggedMap.set(row.video_id, {
            ...row,
            source: `gemini:${model}`,
            reason: String(s.reason || 'spoken')
          });
          added++;
        }
      }
      console.log(`   🤖 Lote ${bi + 1}/${totalBatches} (${model}): +${added} hablados`);
      if (bi + 1 < totalBatches) await sleep(1800);
    }
  }

  const flagged = Array.from(flaggedMap.values());
  const inPlatino = flagged.filter((r) => (r.tags || []).includes('musica-platino')).length;
  const inDiamante = flagged.filter((r) => (r.tags || []).includes('indice:diamante')).length;

  console.log(`\n📊 TOTAL DETECTADOS: ${flagged.length} (en Platino: ${inPlatino}, en Diamante: ${inDiamante})`);
  for (const f of flagged) {
    console.log(`  - [${f.video_id}] (${f.source} | ${f.reason}) ${f.title} — ${f.creator_name}`);
  }

  if (OUT_FILE) {
    fs.mkdirSync(path.dirname(path.resolve(OUT_FILE)), { recursive: true });
    fs.writeFileSync(OUT_FILE, JSON.stringify({ generatedAt: new Date().toISOString(), count: flagged.length, flagged }, null, 2));
    console.log(`\n💾 Guardado en ${OUT_FILE}`);
  }

  if (APPLY && flagged.length > 0) {
    const { updated, errors } = await applyRemovals(flagged);
    console.log(`\n✅ APLICADO en Supabase: ${updated} videos movidos a charla-musica (errores: ${errors})`);
  } else if (!APPLY) {
    console.log('\nℹ️ Modo dry-run. Usá --apply o --apply-file=... para aplicar cambios.');
  }
}

main().catch((err) => {
  console.error('❌ Error fatal:', err);
  process.exit(1);
});
