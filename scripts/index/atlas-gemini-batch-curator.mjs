#!/usr/bin/env node
/**
 * YOUAPP TV — Curador por Lotes con Gemini Flash Lite (Caché Permanente en Supabase)
 *
 * - Tope duro de llamadas (`--maxCalls=25`) y pausa de 4 s entre lotes para operar
 *   dentro del tier gratuito (US$ 0) o centavos.
 * - Fase A (3 llamadas): audita hasta 450 canales populares en español (ORO vs SPAM).
 * - Fase B (hasta 22 llamadas x 25 videos = ~550 películas y documentales):
 *   genera guiones reales de 1 minuto (4 bloques) y los guarda en `public.atlas_video_summaries`
 *   para que el 🔴 Avatar responda en < 50 ms a US$ 0 para todos los usuarios.
 */
import fs from 'node:fs';
import path from 'node:path';

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    process.env[key] = val;
  }
}
loadDotEnv(path.resolve(process.cwd(), '.env'));
loadDotEnv(path.resolve(process.cwd(), '.env.local'));

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const GEMINI_KEY = (process.env.GEMINI_API_KEY || '').trim();

if (!SUPABASE_URL || !SERVICE_KEY || !GEMINI_KEY) {
  console.error('Faltan SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o GEMINI_API_KEY en .env / .env.local');
  process.exit(1);
}

const MAX_CALLS = Number(process.argv.find((a) => a.startsWith('--maxCalls='))?.split('=')[1] || 25);
const MOVIES_ONLY = process.argv.includes('--moviesOnly');
const CHANNEL_CALLS = MOVIES_ONLY
  ? 0
  : Number(process.argv.find((a) => a.startsWith('--channelCalls='))?.split('=')[1] || 2);
const BATCH_SIZE = Number(process.argv.find((a) => a.startsWith('--batchSize='))?.split('=')[1] || 20);
let callsUsed = 0;
let hitQuota429 = false;

function normChannelKey(raw) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function fetchAlreadyAuditedChannels() {
  const set = new Set();
  for (let offset = 0; offset < 50000; offset += 1000) {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/atlas_channel_reputation?select=channel_key&limit=1000&offset=${offset}`,
      { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` } }
    ).catch(() => null);
    if (!res || !res.ok) break;
    const rows = await res.json().catch(() => []);
    if (!Array.isArray(rows) || rows.length === 0) break;
    for (const r of rows) set.add(String(r.channel_key));
    if (rows.length < 1000) break;
  }
  return set;
}

async function upsertChannelReputation(rows) {
  if (rows.length === 0) return 0;
  const dedup = new Map();
  for (const r of rows) {
    if (r.channel_key) dedup.set(r.channel_key, r);
  }
  const list = Array.from(dedup.values());
  const res = await fetch(`${SUPABASE_URL}/rest/v1/atlas_channel_reputation`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      Prefer: 'resolution=merge-duplicates,return=minimal'
    },
    body: JSON.stringify(list)
  }).catch(() => null);
  return res && res.ok ? list.length : 0;
}

async function callGeminiJson(prompt) {
  if (callsUsed >= MAX_CALLS || hitQuota429) return null;
  callsUsed += 1;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent?key=${GEMINI_KEY}`;

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.35,
          maxOutputTokens: 8192,
          responseMimeType: 'application/json'
        }
      }),
      signal: AbortSignal.timeout(45000)
    }).catch(() => null);

    if (res && res.status === 429) {
      console.log(`[GEMINI] Límite diario gratuito (HTTP 429) alcanzado en llamada #${callsUsed}. Deteniendo limpiamente (US$ 0).`);
      hitQuota429 = true;
      return null;
    }
    if (res && (res.status === 503 || res.status === 500) && attempt < 3) {
      await new Promise((r) => setTimeout(r, 5000 * attempt));
      continue;
    }
    if (!res || !res.ok) {
      console.log(`[GEMINI] HTTP ${res?.status || 'ERR'} en llamada #${callsUsed}`);
      return null;
    }
    const data = await res.json().catch(() => null);
    const txt = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
    if (!txt) return null;
    const cleaned = txt.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    try {
      return JSON.parse(cleaned);
    } catch {
      return null;
    }
  }
  return null;
}

async function fetchCandidatesFromIndex(tag, provider, totalLimit) {
  const out = [];
  const pageSize = 500;
  for (let offset = 0; offset < totalLimit; offset += pageSize) {
    const take = Math.min(pageSize, totalLimit - offset);
    const qs = new URLSearchParams({
      select: 'video_id,title,creator_name,duration_seconds,provider,views',
      embeddable: 'eq.true',
      order: 'views.desc.nullslast',
      limit: String(take),
      offset: String(offset)
    });
    if (provider) qs.set('provider', `eq.${provider}`);
    if (tag) qs.set('tags', `cs.{${tag}}`);
    const res = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index?${qs.toString()}`, {
      headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` }
    }).catch(() => null);
    if (!res || !res.ok) break;
    const rows = await res.json().catch(() => []);
    if (!Array.isArray(rows) || rows.length === 0) break;
    out.push(...rows);
    if (rows.length < take) break;
  }
  return out;
}

async function fetchAlreadySummarizedIds() {
  const set = new Set();
  for (let offset = 0; offset < 50000; offset += 1000) {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/atlas_video_summaries?select=video_id&limit=1000&offset=${offset}`,
      { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` } }
    ).catch(() => null);
    if (!res || !res.ok) break;
    const rows = await res.json().catch(() => []);
    if (!Array.isArray(rows) || rows.length === 0) break;
    for (const r of rows) set.add(String(r.video_id));
    if (rows.length < 1000) break;
  }
  return set;
}

async function upsertSummaries(rows) {
  if (rows.length === 0) return 0;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/atlas_video_summaries`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      Prefer: 'resolution=merge-duplicates,return=minimal'
    },
    body: JSON.stringify(rows)
  }).catch(() => null);
  return res && res.ok ? rows.length : 0;
}

async function main() {
  console.log(`=== ATLAS Curador por Lotes con Gemini Flash Lite | Tope: ${MAX_CALLS} llamadas ===`);

  // 1. Traer candidatos (o 100% de películas verificadas si se pasa --moviesOnly)
  const [moviesYt, docsYt, archiveEs, vimeoEs, sportsYt, tutYt, musicYt, generalEsYt, existingSet, auditedChSet] = MOVIES_ONLY
    ? await Promise.all([
        fetchCandidatesFromIndex('pelicula-verificada', null, 6000),
        Promise.resolve([]),
        Promise.resolve([]),
        Promise.resolve([]),
        Promise.resolve([]),
        Promise.resolve([]),
        Promise.resolve([]),
        Promise.resolve([]),
        fetchAlreadySummarizedIds(),
        Promise.resolve(new Set())
      ])
    : await Promise.all([
        fetchCandidatesFromIndex('pelicula-verificada', 'youtube', 4000),
        fetchCandidatesFromIndex('doc-curado', 'youtube', 3000),
        fetchCandidatesFromIndex('es-curado', 'archive', 2000),
        fetchCandidatesFromIndex('es-curado', 'vimeo', 1200),
        fetchCandidatesFromIndex('deportes-curado', 'youtube', 1500),
        fetchCandidatesFromIndex('tutorial-curado', 'youtube', 1200),
        fetchCandidatesFromIndex('musica-curada', 'youtube', 2000),
        fetchCandidatesFromIndex('es-curado', 'youtube', 3000),
        fetchAlreadySummarizedIds(),
        fetchAlreadyAuditedChannels()
      ]);

  const allRowsForChannels = [...moviesYt, ...docsYt, ...sportsYt, ...tutYt, ...musicYt, ...generalEsYt, ...archiveEs, ...vimeoEs];
  const combined = [];
  const seen = new Set();
  for (const r of [...moviesYt, ...docsYt, ...archiveEs, ...vimeoEs, ...tutYt, ...sportsYt, ...musicYt, ...generalEsYt]) {
    const vid = String(r?.video_id || '').trim();
    if (!vid || seen.has(vid) || existingSet.has(vid) || !r?.title) continue;
    seen.add(vid);
    combined.push(r);
  }
  console.log(`Candidatos frescos para pre-resumir: ${combined.length} (ya cacheados: ${existingSet.size}) | Canales ya aprendidos: ${auditedChSet.size}`);

  // FASE A: Enseñanza de reputación de canales a ATLAS (`atlas_channel_reputation`, 120 canales por llamada)
  const uniqueChannels = Array.from(
    new Set(
      allRowsForChannels
        .map((r) => String(r.creator_name || '').trim())
        .filter((c) => c.length >= 2 && !auditedChSet.has(normChannelKey(c)))
    )
  ).slice(0, CHANNEL_CALLS * 120);
  const goldChannels = [];
  const spamChannels = [];
  let savedReputationCount = 0;

  for (let i = 0; i < uniqueChannels.length && callsUsed < Math.min(CHANNEL_CALLS, MAX_CALLS) && !hitQuota429; i += 120) {
    const slice = uniqueChannels.slice(i, i + 120);
    const prompt = `Sos el curador editorial de YOUAPP TV. Clasificá estos canales en "oro" (documentales reales, cine, cultura, música oficial, ciencia, historia, deportes reales, medios serios, educación) o "spam" (clickbait, bots IA, resúmenes falsos, contenido basura o ajeno). Devolvé JSON exacto: {"oro": [...], "spam": [...]}\n\nCanales:\n${slice.join('\n')}`;
    const audited = await callGeminiJson(prompt);
    if (audited) {
      const repRows = [];
      if (Array.isArray(audited.oro)) {
        for (const name of audited.oro) {
          const clean = String(name || '').trim();
          const key = normChannelKey(clean);
          if (!key) continue;
          goldChannels.push(clean);
          repRows.push({ channel_key: key, channel_name: clean.slice(0, 120), tier: 'oro', source: 'gemini_teacher' });
        }
      }
      if (Array.isArray(audited.spam)) {
        for (const name of audited.spam) {
          const clean = String(name || '').trim();
          const key = normChannelKey(clean);
          if (!key) continue;
          spamChannels.push(clean);
          repRows.push({ channel_key: key, channel_name: clean.slice(0, 120), tier: 'spam', source: 'gemini_teacher' });
        }
      }
      savedReputationCount += await upsertChannelReputation(repRows);
      console.log(`[FASE A · ATLAS APRENDE CANALES] Llamada #${callsUsed} | ORO: ${goldChannels.length} | SPAM: ${spamChannels.length} | Guardados en Supabase: ${savedReputationCount}`);
    }
    await new Promise((r) => setTimeout(r, 4000));
  }

  // FASE B: Pre-resúmenes de 1 minuto (4 bloques) por lotes de BATCH_SIZE videos
  let totalSaved = 0;
  for (let i = 0; i < combined.length && callsUsed < MAX_CALLS && !hitQuota429; i += BATCH_SIZE) {
    const batch = combined.slice(i, i + BATCH_SIZE);
    const itemsText = batch
      .map((r, idx) => `${idx + 1}. id="${r.video_id}" | titulo="${String(r.title).slice(0, 110)}" | canal="${String(r.creator_name || '').slice(0, 45)}" | durSec=${Number(r.duration_seconds) || 3600}`)
      .join('\n');

    const prompt = `Sos el presentador estrella de YOUAPP TV. Para CADA video de la lista, creá un resumen hablado de 1 minuto en español natural (4 bloques de ~22-28 palabras: Presentación, La historia/tema, Lo más atrapante, Por qué verla). NO inventes actores ni datos falsos si no los conocés con certeza.
Devolvé ÚNICAMENTE JSON válido:
{
  "items": [
    {
      "id": "video_id_exacto",
      "beats": [
        { "label": "1 · Presentación", "text": "..." },
        { "label": "2 · La historia", "text": "..." },
        { "label": "3 · Lo más atrapante", "text": "..." },
        { "label": "4 · Por qué verla", "text": "..." }
      ]
    }
  ]
}

VIDEOS:
${itemsText}`;

    const parsed = await callGeminiJson(prompt);
    if (Array.isArray(parsed?.items)) {
      const byId = new Map(batch.map((r) => [String(r.video_id), r]));
      const toUpsert = [];
      for (const it of parsed.items) {
        const vid = String(it?.id || '').trim();
        const orig = byId.get(vid);
        if (!orig || !Array.isArray(it?.beats) || it.beats.length < 3) continue;
        const safeDur = Math.max(120, Number(orig.duration_seconds) || 3600);
        const ratios = [0.04, 0.28, 0.56, 0.80];
        const beats = it.beats.slice(0, 4).map((b, idx) => ({
          label: String(b?.label || `${idx + 1} · Clave`).slice(0, 26),
          seekSec: idx === 0 ? Math.min(18, Math.floor(safeDur * 0.04)) : Math.floor(safeDur * ratios[idx]),
          text: String(b?.text || '').trim().slice(0, 260)
        }));
        const scenes = beats.map((b) => ({
          start: b.seekSec,
          end: Math.min(safeDur - 2, b.seekSec + 25),
          label: b.label.replace(/^\d+\s*·\s*/, '')
        }));
        toUpsert.push({
          video_id: vid,
          title: String(orig.title).slice(0, 180),
          provider: String(orig.provider || 'youtube'),
          source: 'gemini',
          beats,
          scenes
        });
      }
      const saved = await upsertSummaries(toUpsert);
      totalSaved += saved;
      console.log(`[FASE B · RESÚMENES] Llamada #${callsUsed}/${MAX_CALLS} | +${saved} guardados | Total pre-cacheados: ${totalSaved}`);
    }
    await new Promise((r) => setTimeout(r, 4000));
  }

  console.log(`=== CURADOR POR LOTES FINALIZADO | Llamadas Gemini: ${callsUsed}/${MAX_CALLS} | Canales ORO: ${goldChannels.length} | Resúmenes guardados: +${totalSaved} ===`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
