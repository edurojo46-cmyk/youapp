#!/usr/bin/env node
/**
 * ATLAS Deep Semantic Curator V1 — 18 Dimensiones Culturales y Editoriales (US$ 0)
 *
 * Usa la cuota gratuita de Gemini (`gemini-3.1-flash-lite`, con fallback a `gemma-4-31b-it`)
 * para leer y entender en profundidad los videos que YA existen en `public.youapp_index`:
 *
 * 18 Dimensiones por video:
 *  1. tema            2. mood              3. pais              4. decada
 *  5. calidad (oro/plata/estandar/spam)    6. formato (content_type)
 *  7. modo (studio/vivo/sesion/dj/cine/doc/charla/noticia)
 *  8. entidad_limpia  9. obra_limpia      10. momento_dia      11. energia (1..5)
 * 12. textura        13. audio_friendly   14. vigencia (evergreen/actualidad)
 * 15. why_it_matters (micro-ficha 1 frase)
 * 16. puentes_afines (3 conexiones culturales)
 * 17. slot_role (apertura/corazon/puente/cierre) + efecto_humano
 * 18. autenticidad (1..5 anti-basura IA) + escena + profundidad + apto_familia
 *
 * Guarda:
 *  - Tags estructurados + metadata_completeness=100 + metadata_provenance='atlas-semantic-18d-v1' en `youapp_index`
 *  - JSON completo de las 18 dimensiones en `asset_semantic_annotations` (sin duplicar ni tocar migraciones)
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
const GROQ_KEY = ENV.GROQ_API_KEY || '';

if (!SUPABASE_URL || !SUPABASE_KEY || (!GEMINI_KEY && !GROQ_KEY)) {
  console.error('❌ Faltan SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o GEMINI_API_KEY/GROQ_API_KEY en .env.local');
  process.exit(1);
}

const LIMIT = Number(process.argv.find((a) => a.startsWith('--limit='))?.split('=')[1] || 600);
const BATCH_SIZE = Number(process.argv.find((a) => a.startsWith('--batchSize='))?.split('=')[1] || 30);
const PAUSE_MS = Number(process.argv.find((a) => a.startsWith('--pauseMs='))?.split('=')[1] || 4200);
const ONLY_TAG = process.argv.find((a) => a.startsWith('--tag='))?.split('=')[1] || '';
const MODE = process.argv.find((a) => a.startsWith('--mode='))?.split('=')[1] || 'general';
const IS_CINE_MODE = MODE === 'cine';
const TARGET_PROVENANCE = IS_CINE_MODE ? 'atlas-cine-18d-v1' : 'atlas-semantic-18d-v1';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function slugify(raw, maxLen = 36) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen);
}

function extractExplicitYear(title, description) {
  const hay = `${String(title || '')} ${String(description || '').slice(0, 260)}`;
  const parens = hay.match(/[\(\[\|]\s*(19[1-9]\d|20[0-2]\d)\s*[\)\]\|]/);
  if (parens) {
    const y = Number(parens[1]);
    if (y >= 1915 && y <= 2026) return y;
  }
  const bare = hay.match(/\b(19[2-9]\d|20[0-2]\d)\b/);
  if (bare) {
    const y = Number(bare[1]);
    if (y >= 1915 && y <= 2026) return y;
  }
  return null;
}

function classifyCineEra(year, decada) {
  if (Number.isFinite(year) && year >= 1915 && year <= 2026) {
    if (year >= 2023) return 'estreno';
    if (year >= 2000) return 'moderna';
    if (year >= 1975) return 'retro';
    return 'clasico-oro';
  }
  const dec = String(decada || '');
  if (dec === '2020s') return 'estreno';
  if (dec === '2000s' || dec === '2010s') return 'moderna';
  if (dec === '1980s' || dec === '1990s') return 'retro';
  if (/^19[2-7]0s$/.test(dec)) return 'clasico-oro';
  return null;
}

async function fetchCandidatesByTag(tag, count) {
  const encodedTag = encodeURIComponent(`{"${tag}"}`);
  const url =
    `${SUPABASE_URL}/rest/v1/youapp_index` +
    `?select=id,video_id,title,creator_name,duration_seconds,language,tags,description` +
    `&provider=eq.youtube` +
    `&embeddable=eq.true` +
    `&tags=cs.${encodedTag}` +
    `&metadata_provenance=neq.${encodeURIComponent(TARGET_PROVENANCE)}` +
    `&order=views.desc.nullslast` +
    `&limit=${count}`;
  const res = await fetch(url, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
  });
  if (!res.ok) return [];
  const rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

function buildCinePrompt(batch) {
  const items = batch.map((v, i) => ({
    i,
    id: v.video_id,
    t: String(v.title || '').slice(0, 150),
    c: String(v.creator_name || '').slice(0, 60),
    min: Math.round(Number(v.duration_seconds || 0) / 60),
    year_hint: extractExplicitYear(v.title, v.description),
    lang: v.language || 'unknown'
  }));

  return `Sos el Programador Cinéfilo Senior de YOUAPP TV (criterio de cinemateca, cero relleno, NUNCA inventar datos).
Analizá cada película/documental y devolvé SOLO un array JSON válido (sin markdown ni texto extra) con exactamente un objeto por video, en el mismo orden:
- id: video_id exacto
- es_pelicula_completa: boolean (false si es resumen tipo "te la resumo", clickbait con números tipo "4SESINO", tráiler, crítica o clip corto)
- genero_cine: 1 slug ("suspenso"|"thriller"|"drama"|"comedia"|"ciencia-ficcion"|"cine-negro"|"romance"|"western"|"belico"|"terror"|"documental"|"animacion"|"historico"|"aventura"|"familiar")
- anio_estreno: entero exacto de estreno (1915..2026) SOLO si tenés certeza real o viene en year_hint; si NO estás seguro devolvé null
- decada: "1920s".."2020s" o "desconocida"
- idioma_cine: "espanol-original"|"doblada-espanol"|"subtitulada-espanol"|"extranjera-sin-sub"
- ritmo: "lento-contemplativo"|"equilibrado"|"tenso"|"dinamico"
- mood: 1 palabra (calma|alegre|melancolico|epico|intimo|oscuro|luminoso|energetico|curioso|nostalgico)
- pais: país de producción en español (ej: "Argentina", "Estados Unidos", "Italia", "Francia", "España", "Rusia", "Irán", "Japón", "México", "Reino Unido", "Global")
- calidad: "oro"|"plata"|"estandar"|"spam" (marcar "spam" si es resumen/clickbait/granja/dudoso)
- formato: "pelicula"|"documental"|"relleno"
- entidad: director o estudio real limpio (máx 45 chars, o "" si desconocido)
- obra: título limpio oficial en español sin "PELÍCULA COMPLETA HD GRATIS" (máx 75 chars)
- energia: entero 1..5
- autenticidad: entero 1..5 (5=película real verificable, 1-2=clickbait/resumen/spam)
- familia: boolean (apto para toda la familia)
- puentes: array de 3 directores o movimientos afines cortos
- ficha: 1 frase humana honesta en español (máx 125 chars) con sinopsis breve o por qué vale la pena verla, sin inventar trama

Películas:
${JSON.stringify(items)}`;
}

function buildPrompt(batch) {
  const items = batch.map((v, i) => ({
    i,
    id: v.video_id,
    t: String(v.title || '').slice(0, 140),
    c: String(v.creator_name || '').slice(0, 60),
    dur: v.duration_seconds || 0,
    lang: v.language || 'unknown'
  }));

  return `Sos el Director Editorial de YOUAPP TV (criterio cultural humano, cero relleno).
Analizá cada video y devolvé SOLO un array JSON válido (sin markdown ni texto extra) con exactamente un objeto por video, en el mismo orden, con estas claves compactas:
- id: video_id exacto
- tema: slug corto (ej: "jazz", "cine-noir", "historia-antigua", "rock-argentino", "ciencia", "soul", "electronica")
- mood: 1 palabra (calma|alegre|melancolico|epico|intimo|oscuro|luminoso|energetico|curioso|nostalgico)
- efecto: 1-2 palabras (calma|inspira|nostalgia|curiosidad|energiza|emociona|hace-pensar|acompana)
- pais: pais cultural real en español (ej: "Argentina", "Japón", "Estados Unidos", "Italia", "Rusia", "Reino Unido", "Alemania", "Francia", "Brasil", "Global")
- decada: "1940s".."2020s" o "atemporal"
- calidad: "oro"|"plata"|"estandar"|"spam"
- formato: "cancion_estudio"|"concierto_vivo"|"sesion_intima"|"dj_set"|"pelicula"|"documental"|"entrevista"|"charla"|"noticia"|"relleno"
- entidad: artista, director o institución limpia (máx 45 chars)
- obra: título limpio sin basura tipo HD/Official/Full (máx 70 chars)
- momento: "manana"|"foco"|"entrenar"|"tarde"|"noche"|"relax"
- energia: entero 1..5
- textura: "acustico"|"calido"|"electrico"|"orquestal"|"cinematografico"|"intimo"|"analogico"|"urbano"
- audio_ok: boolean (true si se disfruta bien con pantalla apagada)
- vigencia: "evergreen"|"actualidad"
- rol: "apertura"|"corazon"|"puente"|"cierre"
- autenticidad: entero 1..5 (5=obra humana auténtica/clásico, 1-2=clickbait/granja/IA genérica)
- escena: escena cultural corta (ej: "Montreux · Vivo", "Roma · Neorrealismo 40s", "Moscú · Cine Clásico", "Berlín · Club")
- profundidad: "liviano"|"divulgacion"|"experto"
- familia: boolean (apto todo público/familia)
- puentes: array de 3 strings cortos (artistas/directores/movimientos afines para Resonancia)
- ficha: 1 frase humana en español (máx 115 chars) explicando por qué vale la pena esta pieza

Videos:
${JSON.stringify(items)}`;
}

async function callGemini(prompt, model = 'gemini-3.1-flash-lite') {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(GEMINI_KEY)}`;
  let res;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(35000),
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: model.startsWith('gemini') ? 'application/json' : undefined,
          maxOutputTokens: 8192
        }
      })
    });
  } catch (err) {
    console.warn(`  ⚠️ ${model} timeout/red:`, err?.name || err?.message || err);
    return { rateLimited: false, items: null };
  }
  const data = await res.json();
  if (res.status === 429) {
    return { rateLimited: true, items: null };
  }
  if (!res.ok) {
    console.warn(`  ⚠️ ${model} HTTP ${res.status}:`, data?.error?.message?.slice(0, 120));
    return { rateLimited: false, items: null };
  }
  let text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  text = text.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
  try {
    const parsed = JSON.parse(text);
    return { rateLimited: false, items: Array.isArray(parsed) ? parsed : null };
  } catch {
    const start = text.indexOf('[');
    const end = text.lastIndexOf(']');
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(text.slice(start, end + 1));
        return { rateLimited: false, items: Array.isArray(parsed) ? parsed : null };
      } catch {
        return { rateLimited: false, items: null };
      }
    }
    return { rateLimited: false, items: null };
  }
}

function buildStructuredTags(existingTags, s, row) {
  const tags = new Set(Array.isArray(existingTags) ? existingTags : []);
  tags.add('sem:v1');
  if (IS_CINE_MODE) {
    tags.add('cine-18d:v1');
    if (s.genero_cine) tags.add(`cine-genero:${slugify(s.genero_cine, 24)}`);
    if (s.idioma_cine) tags.add(`cine-idioma:${slugify(s.idioma_cine, 24)}`);
    if (s.ritmo) tags.add(`cine-ritmo:${slugify(s.ritmo, 24)}`);
    const explicitY = row ? extractExplicitYear(row.title, row.description) : null;
    const rawYear = Number(s.anio_estreno);
    const finalYear =
      Number.isFinite(rawYear) && rawYear >= 1915 && rawYear <= 2026 ? Math.round(rawYear) : explicitY;
    if (finalYear) {
      tags.add(`anio:${finalYear}`);
      tags.add(`decade-${Math.floor(finalYear / 10) * 10}s`);
    }
    const era = classifyCineEra(finalYear, s.decada);
    if (era) tags.add(`cine-epoca:${era}`);
    if (s.es_pelicula_completa === false || s.calidad === 'spam') {
      tags.add('cine-spam');
    } else {
      tags.delete('cine-spam');
    }
  }
  if (s.tema) tags.add(`tema:${slugify(s.tema, 28)}`);
  if (s.mood) tags.add(`mood:${slugify(s.mood, 20)}`);
  if (s.efecto) tags.add(`efecto:${slugify(s.efecto, 20)}`);
  if (s.pais) tags.add(`pais:${slugify(s.pais, 24)}`);
  if (s.decada && /^19\d0s$|^20\d0s$/.test(String(s.decada))) tags.add(`decade-${s.decada}`);
  if (s.calidad) tags.add(`calidad:${slugify(s.calidad, 12)}`);
  if (s.formato) tags.add(`tipo:${slugify(s.formato, 20)}`);
  if (s.momento) tags.add(`momento:${slugify(s.momento, 16)}`);
  if (s.energia >= 1 && s.energia <= 5) tags.add(`energia:${Math.round(s.energia)}`);
  if (s.textura) tags.add(`textura:${slugify(s.textura, 20)}`);
  if (s.rol) tags.add(`rol:${slugify(s.rol, 14)}`);
  if (s.autenticidad >= 1 && s.autenticidad <= 5) tags.add(`autenticidad:${Math.round(s.autenticidad)}`);
  if (s.profundidad) tags.add(`profundidad:${slugify(s.profundidad, 16)}`);
  if (s.vigencia) tags.add(s.vigencia === 'actualidad' ? 'actualidad' : 'evergreen');
  if (s.audio_ok === true) tags.add('audio-ok');
  if (s.familia === true) tags.add('apto-familia');
  if (s.escena) tags.add(`escena:${slugify(s.escena, 32)}`);
  if (s.entidad) {
    const entSlug = slugify(s.entidad, 32);
    if (entSlug.length >= 2) tags.add(`entidad:${entSlug}`);
  }
  if (Array.isArray(s.puentes)) {
    for (const p of s.puentes.slice(0, 3)) {
      const pSlug = slugify(p, 30);
      if (pSlug.length >= 2) tags.add(`puente:${pSlug}`);
    }
  }
  return Array.from(tags);
}

async function persistSemanticBatch(batchRows, semItems) {
  const rowByVid = new Map(batchRows.map((r) => [r.video_id, r]));
  let updatedIndex = 0;
  const annotationsToInsert = [];

  // Actualizar youapp_index en paralelo controlado (grupos de 10)
  const validPairs = [];
  for (const s of semItems) {
    if (!s?.id) continue;
    const row = rowByVid.get(String(s.id));
    if (!row) continue;
    validPairs.push({ row, s });
  }

  for (let i = 0; i < validPairs.length; i += 10) {
    const slice = validPairs.slice(i, i + 10);
    await Promise.all(
      slice.map(async ({ row, s }) => {
        const nextTags = buildStructuredTags(row.tags, s, row);
        const cleanFicha = typeof s.ficha === 'string' ? s.ficha.trim().slice(0, 180) : '';
        const patchBody = {
          tags: nextTags,
          metadata_completeness: 100,
          metadata_readiness: 100,
          metadata_provenance: TARGET_PROVENANCE,
          updated_at: new Date().toISOString()
        };
        if (cleanFicha.length >= 18) {
          patchBody.description = cleanFicha;
        }
        const p = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index?id=eq.${row.id}`, {
          method: 'PATCH',
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${SUPABASE_KEY}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal'
          },
          body: JSON.stringify(patchBody)
        });
        if (p.ok) updatedIndex++;
      })
    );
  }

  // Guardar también el JSON rico completo de 18 dimensiones en asset_semantic_annotations
  for (const { row, s } of validPairs) {
    const contentTypeMap = {
      cancion_estudio: 'MUSIC_TRACK',
      concierto_vivo: 'LIVE_CONCERT',
      sesion_intima: 'LIVE_SESSION',
      dj_set: 'DJ_SET',
      pelicula: 'FULL_MOVIE',
      documental: 'DOCUMENTARY',
      entrevista: 'INTERVIEW',
      charla: 'TALK',
      noticia: 'NEWS',
      relleno: 'CLIP'
    };
    const perfMode =
      s.formato === 'concierto_vivo' || s.formato === 'sesion_intima' || s.formato === 'dj_set'
        ? 'LIVE'
        : s.formato === 'cancion_estudio'
          ? 'STUDIO'
          : 'EDITORIAL';
    const entSlug = s.entidad ? slugify(s.entidad, 40).replace(/-/g, '_') : '';
    const workSlug = s.obra ? slugify(s.obra, 50).replace(/-/g, '_') : '';
    annotationsToInsert.push({
      asset_id: row.id,
      semantic_entity_id: entSlug ? `entity_${entSlug}` : null,
      semantic_work_id: workSlug ? `work_${workSlug}` : null,
      content_type: contentTypeMap[s.formato] || 'EDITORIAL',
      performance_mode: perfMode,
      content_role: 'PRIMARY',
      overall_confidence: Math.min(1, Math.max(0.2, (Number(s.autenticidad || 4) / 5))),
      annotation_status: s.calidad === 'spam' ? 'REJECTED' : 'VERIFIED',
      semantic_version: 2,
      evidence: {
        video_id: row.video_id,
        slot_role: s.rol || 'corazon',
        classifier: TARGET_PROVENANCE,
        ...s
      }
    });
  }

  let savedAnnotations = 0;
  if (annotationsToInsert.length > 0) {
    const ins = await fetch(`${SUPABASE_URL}/rest/v1/asset_semantic_annotations?on_conflict=asset_id`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal,resolution=merge-duplicates'
      },
      body: JSON.stringify(annotationsToInsert)
    });
    if (ins.ok) {
      savedAnnotations = annotationsToInsert.length;
    } else {
      const errTxt = await ins.text().catch(() => '');
      console.warn(`  ⚠️ asset_semantic_annotations HTTP ${ins.status}: ${errTxt.slice(0, 140)}`);
    }
  }

  return { updatedIndex, savedAnnotations };
}

async function main() {
  const start = Date.now();
  const perVault = Math.ceil(LIMIT / 4);
  console.log(`\n🧠 ATLAS DEEP SEMANTIC CURATOR V1 (18 Dimensiones · US$ 0)`);
  let allRows = [];
  if (ONLY_TAG) {
    console.log(`   Objetivo: ${LIMIT} videos (MODO ENFOCADO: ${ONLY_TAG})`);
    allRows = await fetchCandidatesByTag(ONLY_TAG, LIMIT);
  } else {
    console.log(`   Objetivo: ${LIMIT} videos (PRIORIDAD #1: Bóveda Diamante, #2: Joyas Ocultas, #3: Música Platino, luego Cine/Docs/Oro/Conciertos)`);
    const [diamante, joyas, platino, cine, docs, music, concerts] = await Promise.all([
      fetchCandidatesByTag('indice:diamante', LIMIT),
      fetchCandidatesByTag('joya-oculta', perVault),
      fetchCandidatesByTag('musica-platino', perVault),
      fetchCandidatesByTag('cine-oro', perVault),
      fetchCandidatesByTag('documental', perVault),
      fetchCandidatesByTag('musica-oro', perVault),
      fetchCandidatesByTag('concierto-vivo', perVault)
    ]);
    allRows = [...diamante, ...joyas, ...platino, ...cine, ...docs, ...music, ...concerts];
  }

  const dedup = new Map();
  for (const r of allRows) {
    if (r?.video_id && !dedup.has(r.video_id)) dedup.set(r.video_id, r);
  }
  const queue = Array.from(dedup.values()).slice(0, LIMIT);
  console.log(`   Candidatos únicos sin clasificar aún: ${queue.length}`);

  let totalUpdated = 0;
  let totalAnnotations = 0;
  let calls = 0;
  const qualityStats = { oro: 0, plata: 0, estandar: 0, spam: 0 };
  const samples = [];

  for (let i = 0; i < queue.length; i += BATCH_SIZE) {
    const batch = queue.slice(i, i + BATCH_SIZE);
    const prompt = IS_CINE_MODE ? buildCinePrompt(batch) : buildPrompt(batch);
    calls++;

    let res = await callGemini(prompt, 'gemini-3.1-flash-lite');
    if (res.rateLimited || !res.items) {
      await sleep(2500);
      res = await callGemini(prompt, 'gemini-flash-lite-latest');
    }
    if (res.rateLimited || !res.items) {
      await sleep(2500);
      res = await callGemini(prompt, 'gemma-4-31b-it');
    }
    if (!res.items) {
      console.log(`  ⚠️ Lote ${calls} sin respuesta JSON válida, continuando...`);
      await sleep(PAUSE_MS);
      continue;
    }

    for (const s of res.items) {
      const q = String(s.calidad || '').toLowerCase();
      if (q in qualityStats) qualityStats[q]++;
      if (samples.length < 4 && s.ficha) samples.push(s);
    }

    const { updatedIndex, savedAnnotations } = await persistSemanticBatch(batch, res.items);
    totalUpdated += updatedIndex;
    totalAnnotations += savedAnnotations;
    console.log(
      `  ✅ Lote ${calls}/${Math.ceil(queue.length / BATCH_SIZE)}: +${updatedIndex} videos entendidos en 18D (acum: ${totalUpdated}/${queue.length})`
    );

    if (i + BATCH_SIZE < queue.length) {
      await sleep(PAUSE_MS);
    }
  }

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\n══════════════════════════════════════════════════`);
  console.log(`✨ ENTENDIMIENTO SEMÁNTICO 18D COMPLETADO EN ${elapsed}s`);
  console.log(`  🧠 Videos entendidos en youapp_index:  +${totalUpdated}`);
  console.log(`  📚 Fichas 18D en semantic_annotations: +${totalAnnotations}`);
  console.log(`  🏆 Distribución calidad:`, qualityStats);
  console.log(`  ⚡ Llamadas Gemini gratis usadas:      ${calls} (US$ 0)`);
  console.log(`══════════════════════════════════════════════════`);
  if (samples.length > 0) {
    console.log(`\n🔍 EJEMPLOS REALES ENTENDIDOS:`);
    for (const s of samples) {
      console.log(
        `  · [${s.calidad?.toUpperCase()}] ${s.entidad} — ${s.obra} (${s.pais}, ${s.decada}) | ${s.formato} · rol:${s.rol} · energia:${s.energia}/5 · autenticidad:${s.autenticidad}/5`
      );
      console.log(`    Escena: ${s.escena} | Puentes: ${(s.puentes || []).join(', ')}`);
      console.log(`    Ficha: "${s.ficha}"`);
    }
  }
}

main().catch((err) => {
  console.error('❌ Error fatal:', err);
  process.exit(1);
});
