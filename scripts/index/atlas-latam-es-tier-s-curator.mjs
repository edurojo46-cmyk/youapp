#!/usr/bin/env node
/**
 * YOUAPP TV — Curador Regional Tier S (LATAM + España) + Auto-Cierre de `atlas_search_gaps` (US$ 0)
 *
 * - Cubre canales y referentes culturales reales de México (MX), España (ES), Colombia (CO),
 *   Perú (PE), Chile (CL) y Uruguay (UY), etiquetando cada video con `country-<xx>` + su
 *   capa curada (`doc-curado`, `musica-curada`, `tutorial-curado`, `deportes-curado`, `pensamiento-curado`).
 * - Lee automáticamente `public.atlas_search_gaps` (temas con < 5 coincidencias pedidos por usuarios)
 *   para auto-curar la demanda real.
 * - Dos modos:
 *     --mode=deep    (primera pasada regional: hasta 80 videos por canal verificado)
 *     --mode=refresh (refresco semanal rápido: solo página 1 = últimos ~20 videos nuevos)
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
    if (!process.env[key]) process.env[key] = val;
  }
}
loadDotEnv(path.resolve(process.cwd(), '.env'));
loadDotEnv(path.resolve(process.cwd(), '.env.local'));

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env');
  process.exit(1);
}

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? 'true'];
  })
);
const MODE = args.mode === 'refresh' ? 'refresh' : 'deep';
const TARGET_VIDEOS = Math.max(50, Number(args.target || (MODE === 'refresh' ? 4000 : 25000)));
const MAX_PER_CHANNEL = MODE === 'refresh' ? 20 : Number(args.maxPerChannel || 80);
const MAX_PAGES = MODE === 'refresh' ? 1 : 3;
const CHECKPOINT_PATH =
  'C:\\Users\\Eduardo\\.gemini\\antigravity\\brain\\a6772816-1d47-402c-a486-aa0426489896\\scratch\\atlas_latam_es_tier_s_checkpoint.json';
fs.mkdirSync(path.dirname(CHECKPOINT_PATH), { recursive: true });

const REGIONAL_SEEDS = [
  // 🇲🇽 MÉXICO (country-mx)
  { q: 'TV UNAM documental historia Mexico completo', country: 'country-mx', gl: 'MX', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D' },
  { q: 'Canal Once Mexico documental historia cultura', country: 'country-mx', gl: 'MX', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D' },
  { q: 'Editorial Clio documental historia de Mexico', country: 'country-mx', gl: 'MX', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D' },
  { q: 'Bully Magnets historia documental Mexico', country: 'country-mx', gl: 'MX', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIQAQ%3D%3D' },
  { q: 'Luisito Comunica documental viaje completo', country: 'country-mx', gl: 'MX', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D' },
  { q: 'La Capital receta carne asada cocina paso a paso', country: 'country-mx', gl: 'MX', pillar: 'tutorial', tag: 'tutorial-curado', baseTag: 'tutoriales', params: 'EgIQAQ%3D%3D' },
  { q: 'Jauja Cocina Mexicana receta tradicional paso a paso', country: 'country-mx', gl: 'MX', pillar: 'tutorial', tag: 'tutorial-curado', baseTag: 'tutoriales', params: 'EgIQAQ%3D%3D' },
  { q: 'Cafe Tacvba Caifanes Zoe concierto en vivo video oficial', country: 'country-mx', gl: 'MX', pillar: 'musica', tag: 'musica-curada', baseTag: 'musica', params: 'EgIQAQ%3D%3D' },
  { q: 'Juan Gabriel Vicente Fernandez Luis Miguel concierto en vivo', country: 'country-mx', gl: 'MX', pillar: 'musica', tag: 'musica-curada', baseTag: 'musica', params: 'EgIQAQ%3D%3D' },
  { q: 'Los Angeles Azules Natalia Lafourcade concierto en vivo', country: 'country-mx', gl: 'MX', pillar: 'musica', tag: 'musica-curada', baseTag: 'musica', params: 'EgIQAQ%3D%3D' },
  { q: 'TUDN Liga MX resumen goles futbol mexicano', country: 'country-mx', gl: 'MX', pillar: 'deportes', tag: 'deportes-curado', baseTag: 'deportes', params: 'EgIQAQ%3D%3D' },
  { q: 'Roberto Mtz Creativo entrevista completa', country: 'country-mx', gl: 'MX', pillar: 'pensamiento', tag: 'pensamiento-curado', baseTag: 'cultura', params: 'EgIYAg%3D%3D' },

  // 🇪🇸 ESPAÑA (country-es)
  { q: 'RTVE La 2 Documentales completo historia España', country: 'country-es', gl: 'ES', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D' },
  { q: 'DMAX España documental completo historia ciencia', country: 'country-es', gl: 'ES', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D' },
  { q: 'Imprescindibles RTVE documental biografia completo', country: 'country-es', gl: 'ES', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D' },
  { q: 'Cocina Abierta Karlos Arguiñano receta paso a paso', country: 'country-es', gl: 'ES', pillar: 'tutorial', tag: 'tutorial-curado', baseTag: 'tutoriales', params: 'EgIQAQ%3D%3D' },
  { q: 'Mecano Estopa Extremoduro concierto en vivo video oficial', country: 'country-es', gl: 'ES', pillar: 'musica', tag: 'musica-curada', baseTag: 'musica', params: 'EgIQAQ%3D%3D' },
  { q: 'Rosalia C Tangana Alejandro Sanz concierto en vivo', country: 'country-es', gl: 'ES', pillar: 'musica', tag: 'musica-curada', baseTag: 'musica', params: 'EgIQAQ%3D%3D' },
  { q: 'LaLiga DAZN España resumen goles Real Madrid Barcelona', country: 'country-es', gl: 'ES', pillar: 'deportes', tag: 'deportes-curado', baseTag: 'deportes', params: 'EgIQAQ%3D%3D' },
  { q: 'The Wild Project Jordi Wild entrevista completa ciencia historia', country: 'country-es', gl: 'ES', pillar: 'pensamiento', tag: 'pensamiento-curado', baseTag: 'cultura', params: 'EgIYAg%3D%3D' },

  // 🇨🇴 COLOMBIA (country-co)
  { q: 'Señal Colombia documental historia cultura completo', country: 'country-co', gl: 'CO', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D' },
  { q: 'Diana Uribe historia podcast documental completo', country: 'country-co', gl: 'CO', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D' },
  { q: 'Los Informantes Caracol reportaje documental completo', country: 'country-co', gl: 'CO', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D' },
  { q: 'Carlos Vives Juanes Shakira concierto en vivo video oficial', country: 'country-co', gl: 'CO', pillar: 'musica', tag: 'musica-curada', baseTag: 'musica', params: 'EgIQAQ%3D%3D' },
  { q: 'Joe Arroyo Aterciopelados Morat concierto en vivo', country: 'country-co', gl: 'CO', pillar: 'musica', tag: 'musica-curada', baseTag: 'musica', params: 'EgIQAQ%3D%3D' },
  { q: 'Win Sports Liga BetPlay Seleccion Colombia resumen goles', country: 'country-co', gl: 'CO', pillar: 'deportes', tag: 'deportes-curado', baseTag: 'deportes', params: 'EgIQAQ%3D%3D' },
  { q: 'Tulio Recomienda receta facil cocina colombiana', country: 'country-co', gl: 'CO', pillar: 'tutorial', tag: 'tutorial-curado', baseTag: 'tutoriales', params: 'EgIQAQ%3D%3D' },

  // 🇵🇪 PERÚ (country-pe)
  { q: 'Sucedio en el Peru TVPeru documental historia completo', country: 'country-pe', gl: 'PE', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D' },
  { q: 'Reportaje al Peru TVPeru documental viaje cultura', country: 'country-pe', gl: 'PE', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D' },
  { q: 'Gaston Acurio cocina peruana receta paso a paso', country: 'country-pe', gl: 'PE', pillar: 'tutorial', tag: 'tutorial-curado', baseTag: 'tutoriales', params: 'EgIQAQ%3D%3D' },
  { q: 'Grupo 5 Agua Marina Gian Marco concierto en vivo', country: 'country-pe', gl: 'PE', pillar: 'musica', tag: 'musica-curada', baseTag: 'musica', params: 'EgIQAQ%3D%3D' },
  { q: 'Pedro Suarez Vertiz Eva Ayllon Chabuca Granda concierto', country: 'country-pe', gl: 'PE', pillar: 'musica', tag: 'musica-curada', baseTag: 'musica', params: 'EgIQAQ%3D%3D' },
  { q: 'Liga 1 Peru Alianza Lima Universitario resumen goles', country: 'country-pe', gl: 'PE', pillar: 'deportes', tag: 'deportes-curado', baseTag: 'deportes', params: 'EgIQAQ%3D%3D' },

  // 🇨🇱 CHILE (country-cl)
  { q: 'Informe Especial TVN Chile documental investigacion completo', country: 'country-cl', gl: 'CL', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D' },
  { q: 'Lugares que Hablan 13C Chile documental cultura viaje', country: 'country-cl', gl: 'CL', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D' },
  { q: 'Los Prisioneros Los Bunkers Los Tres concierto en vivo', country: 'country-cl', gl: 'CL', pillar: 'musica', tag: 'musica-curada', baseTag: 'musica', params: 'EgIQAQ%3D%3D' },
  { q: 'Mon Laferte Violeta Parra La Ley concierto en vivo', country: 'country-cl', gl: 'CL', pillar: 'musica', tag: 'musica-curada', baseTag: 'musica', params: 'EgIQAQ%3D%3D' },
  { q: 'TNT Sports Chile Colo Colo Universidad de Chile resumen goles', country: 'country-cl', gl: 'CL', pillar: 'deportes', tag: 'deportes-curado', baseTag: 'deportes', params: 'EgIQAQ%3D%3D' },

  // 🇺🇾 URUGUAY (country-uy)
  { q: 'historia de Uruguay documental completo cultura', country: 'country-uy', gl: 'UY', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D' },
  { q: 'El Cuarteto de Nos No Te Va Gustar La Vela Puerca concierto', country: 'country-uy', gl: 'UY', pillar: 'musica', tag: 'musica-curada', baseTag: 'musica', params: 'EgIQAQ%3D%3D' },
  { q: 'Jorge Drexler Jaime Roos Ruben Rada Alfredo Zitarrosa en vivo', country: 'country-uy', gl: 'UY', pillar: 'musica', tag: 'musica-curada', baseTag: 'musica', params: 'EgIQAQ%3D%3D' },
  { q: 'AUF Seleccion Uruguaya Peñarol Nacional resumen goles', country: 'country-uy', gl: 'UY', pillar: 'deportes', tag: 'deportes-curado', baseTag: 'deportes', params: 'EgIQAQ%3D%3D' }
];

const NEWS_NOISE_RE =
  /\b(noticiero|ultimo momento|último momento|telenoche|tn en vivo|c5n|a24|ln\+|cr[oó]nica tv|canal 26|intrusos|lam\b|trailer|tr[aá]iler|teaser|shorts?)\b/i;
const MUSIC_NOISE_RE =
  /\b(entrevista|reportaje|charla|mano\s+a\s+mano|podcast|noticiero|reacci[oó]n|reaction|karaoke|guitar\s+lesson|drum\s+cover|piano\s+cover|vocal\s+coach|cover\s+by|pol[eé]mica|esc[aá]ndalo|shorts?)\b/i;
const GAMING_NOISE_RE =
  /\b(ea\s*fc|fc\s*2[4-9]|fifa\s*2[0-9]|efootball|pes\s*20[12][0-9]|dream\s*league|gameplay|modo\s*carrera|ultimate\s*team|pack\s*opening|ps5|xbox|shorts?)\b/i;
const NON_LATIN_RE = /[\u0400-\u04FF\u0600-\u06FF\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;

function parseDurationText(txt) {
  if (!txt) return 0;
  const parts = String(txt).trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function passesPillarGate(video, pillar) {
  if (!video.video_id || video.video_id.length !== 11 || !video.title) return false;
  const hay = `${video.title} ${video.creator_name}`;
  if (NON_LATIN_RE.test(hay) || /\bshorts?\b|#shorts/i.test(video.title)) return false;
  const d = video.duration_seconds || 0;
  if (pillar === 'documental') return d >= 600 && d <= 14400 && !NEWS_NOISE_RE.test(hay);
  if (pillar === 'musica') return d >= 120 && d <= 12600 && !MUSIC_NOISE_RE.test(hay);
  if (pillar === 'tutorial') return d >= 240 && d <= 14400 && !NEWS_NOISE_RE.test(hay);
  if (pillar === 'deportes') return d >= 120 && d <= 14400 && !GAMING_NOISE_RE.test(hay);
  return d >= 480 && d <= 14400 && !NEWS_NOISE_RE.test(hay);
}

function extractFromInnerTube(json, fallbackCreator = '') {
  const videos = [];
  const channels = new Map();
  let continuation = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (!continuation && node.continuationCommand?.token) {
      continuation = String(node.continuationCommand.token);
    }
    const lvm = node.lockupViewModel;
    if (lvm?.contentId && typeof lvm.contentId === 'string' && lvm.contentId.length === 11) {
      const vid = lvm.contentId.trim();
      const title =
        lvm.metadata?.lockupMetadataViewModel?.title?.content ||
        lvm.rendererContext?.accessibilityContext?.label ||
        '';
      let durText = '';
      const overlays = lvm.contentImage?.thumbnailViewModel?.overlays;
      if (Array.isArray(overlays)) {
        for (const ov of overlays) {
          const badges = ov?.thumbnailBottomOverlayViewModel?.badges;
          if (Array.isArray(badges)) {
            for (const b of badges) {
              const t = b?.thumbnailBadgeViewModel?.text;
              if (t && /^\d{1,2}:\d{2}(:\d{2})?$/.test(String(t).trim())) {
                durText = String(t).trim();
                break;
              }
            }
          }
          if (durText) break;
        }
      }
      const durSec = parseDurationText(durText);
      if (title && durSec > 0) {
        videos.push({
          video_id: vid,
          title: String(title).trim().slice(0, 180),
          creator_name: (fallbackCreator || 'YouTube').trim().slice(0, 80),
          creator_id: null,
          duration_text: durText,
          duration_seconds: durSec
        });
      }
    }
    const vr = node.videoRenderer || node.gridVideoRenderer;
    if (vr?.videoId) {
      const vid = String(vr.videoId).trim();
      const title = vr.title?.runs?.map((r) => r.text).join('') || vr.title?.simpleText || '';
      const ownerRun = vr.ownerText?.runs?.[0] || vr.longBylineText?.runs?.[0];
      const creator = ownerRun?.text || fallbackCreator || 'YouTube';
      const browseId = ownerRun?.navigationEndpoint?.browseEndpoint?.browseId || '';
      const durText = vr.lengthText?.simpleText || vr.lengthText?.runs?.[0]?.text || '';
      const durSec = parseDurationText(durText);
      if (browseId && browseId.startsWith('UC') && creator && creator !== 'YouTube') {
        channels.set(browseId, creator.trim());
      }
      if (vid.length === 11 && title && durSec > 0) {
        videos.push({
          video_id: vid,
          title: title.trim().slice(0, 180),
          creator_name: creator.trim().slice(0, 80),
          creator_id: browseId || null,
          duration_text: durText.trim(),
          duration_seconds: durSec
        });
      }
    }
    if (Array.isArray(node)) node.forEach(walk);
    else Object.values(node).forEach(walk);
  };
  walk(json);
  return { videos, channels, continuation };
}

async function fetchInnerTube(endpoint, body, gl = 'MX', retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`https://www.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'es', gl } },
          ...body
        })
      });
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  return null;
}

async function fetchGapSeedsFromSupabase() {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/atlas_search_gaps?select=query_norm,style,country_code,miss_count&order=miss_count.desc&limit=25`,
      {
        headers: {
          apikey: SERVICE_KEY,
          Authorization: `Bearer ${SERVICE_KEY}`
        }
      }
    );
    if (!res.ok) return [];
    const rows = await res.json();
    if (!Array.isArray(rows)) return [];
    return rows
      .filter((r) => typeof r?.query_norm === 'string' && r.query_norm.length >= 2)
      .map((r) => {
        const st = String(r.style || 'general');
        const pillar =
          st === 'documental'
            ? 'documental'
            : st === 'musica'
              ? 'musica'
              : st === 'tutorial'
                ? 'tutorial'
                : 'pensamiento';
        const tag =
          pillar === 'documental'
            ? 'doc-curado'
            : pillar === 'musica'
              ? 'musica-curada'
              : pillar === 'tutorial'
                ? 'tutorial-curado'
                : 'es-curado';
        const baseTag =
          pillar === 'documental'
            ? 'documentales'
            : pillar === 'musica'
              ? 'musica'
              : pillar === 'tutorial'
                ? 'tutoriales'
                : 'cultura';
        const cc = String(r.country_code || 'AR').toLowerCase();
        return {
          q: pillar === 'documental' ? `${r.query_norm} documental` : r.query_norm,
          country: `country-${cc}`,
          gl: cc.toUpperCase(),
          pillar,
          tag,
          baseTag,
          params: pillar === 'documental' ? 'EgIYAg%3D%3D' : 'EgIQAQ%3D%3D'
        };
      });
  } catch {
    return [];
  }
}

async function insertBatchToSupabase(rows) {
  if (rows.length === 0) return 0;
  const nowIso = new Date().toISOString();
  const ids = rows.map((v) => v.video_id);
  let existingSet = new Set();
  try {
    const checkRes = await fetch(
      `${SUPABASE_URL}/rest/v1/youapp_index?select=video_id&provider=eq.youtube&video_id=in.(${ids.join(',')})`,
      { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` } }
    );
    if (checkRes.ok) {
      const existingRows = await checkRes.json();
      if (Array.isArray(existingRows)) existingSet = new Set(existingRows.map((r) => String(r.video_id)));
    }
  } catch {
    // ignore
  }
  const freshRows = rows.filter((v) => !existingSet.has(v.video_id));
  if (freshRows.length === 0) return 0;

  const payload = freshRows.map((v) => {
    const thumb = `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`;
    const url = `https://www.youtube.com/watch?v=${v.video_id}`;
    const embed = `https://www.youtube.com/embed/${v.video_id}`;
    const fmt = v.duration_seconds >= 1200 ? 'longform' : 'midform';
    return {
      video_id: v.video_id,
      url,
      title: v.title,
      thumbnail: thumb,
      provider: 'youtube',
      duration_text: v.duration_text,
      tags: Array.from(new Set(['es-curado', v.country, v.baseTag, v.tag])),
      provider_content_id: v.video_id,
      creator_id: v.creator_id || null,
      creator_name: v.creator_name,
      canonical_url: url,
      embed_url: embed,
      thumbnail_url: thumb,
      duration_seconds: v.duration_seconds,
      language: 'es',
      content_state: 'active',
      embeddable: true,
      source_verified: true,
      source: 'atlas_latam_es_tier_s_v1',
      content_format: fmt,
      created_at: nowIso
    };
  });

  const res = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      Prefer: 'resolution=ignore-duplicates,return=minimal'
    },
    body: JSON.stringify(payload)
  }).catch(() => null);

  return res && res.ok ? payload.length : 0;
}

async function main() {
  const gapSeeds = await fetchGapSeedsFromSupabase();
  const allSeeds = [...REGIONAL_SEEDS, ...gapSeeds];
  const discoveredChannels = {};
  const seenIds = new Set();
  const pending = [];
  let totalUpserted = 0;

  const flush = async () => {
    while (pending.length >= 200) {
      const chunk = pending.splice(0, 200);
      const added = await insertBatchToSupabase(chunk);
      totalUpserted += added;
      console.log(
        `[LATAM+ES ${MODE.toUpperCase()}] +${added} | Total: ${totalUpserted}/${TARGET_VIDEOS} | Canales: ${Object.keys(discoveredChannels).length}`
      );
    }
  };

  console.log(
    `=== ATLAS Curador Regional Tier S (MX, ES, CO, PE, CL, UY + ${gapSeeds.length} gaps) | Modo: ${MODE} | Meta: ${TARGET_VIDEOS} ===`
  );

  for (const seed of allSeeds) {
    if (totalUpserted + pending.length >= TARGET_VIDEOS) break;
    const json = await fetchInnerTube('search', { query: seed.q, params: seed.params }, seed.gl);
    if (json) {
      const { videos, channels } = extractFromInnerTube(json);
      for (const [browseId, chName] of channels.entries()) {
        if (!discoveredChannels[browseId]) {
          discoveredChannels[browseId] = {
            name: chName,
            country: seed.country,
            gl: seed.gl,
            pillar: seed.pillar,
            tag: seed.tag,
            baseTag: seed.baseTag
          };
        }
      }
      for (const v of videos) {
        if (seenIds.has(v.video_id) || !passesPillarGate(v, seed.pillar)) continue;
        seenIds.add(v.video_id);
        pending.push({ ...v, country: seed.country, tag: seed.tag, baseTag: seed.baseTag });
      }
      await flush();
    }
    await new Promise((r) => setTimeout(r, 160));
  }

  const chList = Object.entries(discoveredChannels);
  console.log(`=== ETAPA B REGIONAL: ${chList.length} canales verificados (hasta ${MAX_PER_CHANNEL} videos c/u) ===`);

  for (const [browseId, meta] of chList) {
    if (totalUpserted + pending.length >= TARGET_VIDEOS) break;
    let pages = 0;
    let kept = 0;
    let continuation = null;
    while (pages < MAX_PAGES && kept < MAX_PER_CHANNEL && totalUpserted + pending.length < TARGET_VIDEOS) {
      const body = pages === 0 ? { browseId, params: 'EgZ2aWRlb3PyBgQKAjoA' } : { continuation };
      const json = await fetchInnerTube('browse', body, meta.gl);
      if (!json) break;
      const ex = extractFromInnerTube(json, meta.name);
      for (const v of ex.videos) {
        if (seenIds.has(v.video_id) || !passesPillarGate(v, meta.pillar)) continue;
        seenIds.add(v.video_id);
        pending.push({
          ...v,
          creator_id: browseId,
          country: meta.country,
          tag: meta.tag,
          baseTag: meta.baseTag
        });
        kept += 1;
      }
      await flush();
      continuation = ex.continuation;
      pages += 1;
      if (!continuation) break;
      await new Promise((r) => setTimeout(r, 160));
    }
  }

  if (pending.length > 0) {
    totalUpserted += await insertBatchToSupabase(pending.splice(0, pending.length));
  }
  fs.writeFileSync(
    CHECKPOINT_PATH,
    JSON.stringify({ mode: MODE, totalUpserted, channels: chList.length, finishedAt: new Date().toISOString() }, null, 2),
    'utf8'
  );
  console.log(`=== REGIONAL FINALIZADO | Total nuevos subidos: ${totalUpserted} | Canales: ${chList.length} ===`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
