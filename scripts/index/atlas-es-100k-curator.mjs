#!/usr/bin/env node
/**
 * YOUAPP TV — Motor Curador Masivo Inteligente en Español (Meta: 100.000 videos · US$ 0)
 *
 * Arquitectura en 2 etapas con checkpoint reanudable y subida directa por REST a Supabase:
 * - Etapa A (Semillas + Descubrimiento de Canales): ~180 consultas curadas en 6 rubros
 *   (Documentales, Música, Cine, Tutoriales, Deportes, Fe/Pensamiento/Economía/Viajes)
 *   que capturan videos verificados + descubren cientos/miles de canales reales en español (`browseId`).
 * - Etapa B (Cosecha Profunda por Canal Verificado): recorre la pestaña Videos de cada
 *   canal verificado vía InnerTube `browse` con paginación (`continuationCommand`),
 *   aplicando compuerta estricta por rubro (duración real, 0 % shorts, 0 % FIFA/EA FC en deportes,
 *   0 % entrevistas/paneles en música, 0 % noticieros en documentales) hasta llegar a `--target`.
 *
 * Uso:
 *   node scripts/index/atlas-es-100k-curator.mjs --target=100000
 *   node scripts/index/atlas-es-100k-curator.mjs --target=150   (prueba corta)
 */
import fs from 'node:fs';
import path from 'node:path';

// Cargar .env (sin imprimir secretos)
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
const TARGET_VIDEOS = Math.max(50, Number(args.target || 100000));
const MAX_PER_CHANNEL = Math.max(20, Number(args.maxPerChannel || 120));
const CHECKPOINT_PATH =
  args.checkpoint ||
  'C:\\Users\\Eduardo\\.gemini\\antigravity\\brain\\a6772816-1d47-402c-a486-aa0426489896\\scratch\\atlas_es_100k_checkpoint.json';
fs.mkdirSync(path.dirname(CHECKPOINT_PATH), { recursive: true });

// 6 Pilares curados en español (semillas + descubrimiento de canales)
const SEED_QUERIES = [
  // 1. DOCUMENTALES E HISTORIA (> 20 min)
  ...[
    'DW Documental completo español',
    'DW Documental historia',
    'DW Documental ciencia naturaleza',
    'DW Documental economia sociedad',
    'Canal Encuentro documental completo',
    'Canal Encuentro historia argentina',
    'RTVE Documentales completo español',
    'Documentos TV RTVE completo',
    'BBC News Mundo documental completo',
    'National Geographic documental completo español',
    'History Channel documental completo español',
    'Archivo Prisma historia argentina documental',
    'TV Publica Argentina documental completo',
    'France 24 Español reportaje documental completo',
    'Felipe Pigna historia argentina documental',
    'Algo habran hecho historia argentina',
    'Pero eso es otra Historia documental',
    'Un Mundo Inmenso documental geografia',
    'Academia Play historia documental',
    'Memorias de Pez historia geopolitica',
    'VisualPolitik geopolitica economia',
    'Raquel de la Morena historia',
    'A toda leche historia documental',
    'QuantumFracture fisica universo',
    'Date un Vlog ciencia universo',
    'El Robot de Platon ciencia',
    'Clavero documental viaje',
    'Lethal Crysis documental viaje',
    'Azopardo CGT documental historia',
    'documental segunda guerra mundial completo español',
    'documental imperio romano completo español',
    'documental antiguo egipto completo español',
    'documental animales naturaleza salvaje español',
    'documental espacio universo planetas español',
    'documental biografia completa español',
    'documental musica rock argentino historia',
    'documental guerra de malvinas completo',
    'documental historia de españa completo',
    'documental historia de mexico completo',
    'documental historia de america latina completo',
    'documental arquitectura ingenieria español',
    'documental arte pintura historia español'
  ].map((q) => ({ q, pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D' })),

  // 2. MÚSICA OFICIAL Y RECITALES (0 % entrevistas)
  ...[
    'Soda Stereo video oficial concierto en vivo',
    'Gustavo Cerati video oficial recital completo',
    'Charly Garcia grandes exitos concierto en vivo',
    'Luis Alberto Spinetta concierto en vivo grandes exitos',
    'Indio Solari Redonditos de Ricota recital en vivo',
    'Gustavo Cordera Bersuit video oficial concierto',
    'Fito Paez video oficial concierto en vivo',
    'Andres Calamaro video oficial concierto en vivo',
    'Divididos recital en vivo video oficial',
    'Los Fabulosos Cadillacs video oficial concierto',
    'Los Autenticos Decadentes video oficial concierto',
    'La Renga recital en vivo video oficial',
    'Pappo Riff concierto en vivo grandes exitos',
    'Los Piojos Ciro y los Persas recital en vivo',
    'Babasonicos video oficial concierto en vivo',
    'Ratones Paranoicos Virus Sumo video oficial',
    'Patricio Rey Skay Beilinson concierto en vivo',
    'Las Pelotas Las Pastillas del Abuelo recital en vivo',
    'No Te Va Gustar La Vela Puerca concierto en vivo',
    'Airbag Miranda Tan Bionica video oficial en vivo',
    'Astor Piazzolla concierto en vivo tango',
    'Carlos Gardel tango clasicos remastered',
    'Mercedes Sosa concierto en vivo grandes exitos',
    'Atahualpa Yupanqui Horacio Guarany folklore',
    'Los Chalchaleros Los Nocheros folklore en vivo',
    'Abel Pintos video oficial concierto en vivo',
    'Soledad Pastorutti Luciano Pereyra en vivo',
    'Los Palmeras Rodrigo Bueno cumbia cuarteto en vivo',
    'La Konga Q Lokura cuarteto en vivo oficial',
    'Joaquin Sabina concierto en vivo video oficial',
    'Joan Manuel Serrat concierto en vivo grandes exitos',
    'Luis Miguel concierto en vivo video oficial',
    'Shakira Juanes video oficial concierto en vivo',
    'Mana Enanitos Verdes video oficial concierto',
    'Heroes del Silencio Bunbury video oficial en vivo',
    'Cafe Tacvba Zoe Caifanes concierto en vivo',
    'Ricardo Arjona Alejandro Sanz video oficial',
    'Jorge Drexler Natalia Lafourcade concierto en vivo',
    'Bizarrap Duki Nicki Nicole Maria Becerra video oficial',
    'musica clasica sinfonia orquesta concierto completo',
    'jazz concierto en vivo sesion completa'
  ].map((q) => ({ q, pillar: 'musica', tag: 'musica-curada', baseTag: 'musica', params: 'EgIQAQ%3D%3D' })),

  // 3. CINE CLÁSICO Y PELÍCULAS COMPLETAS EN ESPAÑOL (> 60 min)
  ...[
    'pelicula completa en español latino cine clasico',
    'pelicula argentina completa cine nacional',
    'pelicula española completa cine español',
    'pelicula mexicana completa epoca de oro',
    'pelicula de suspenso completa en español',
    'pelicula de drama completa en español',
    'pelicula de comedia completa en español',
    'pelicula historica completa en español',
    'pelicula de accion completa en español',
    'pelicula de ciencia ficcion completa en español',
    'pelicula western completa en español',
    'cine de oro mexicano pelicula completa'
  ].map((q) => ({ q, pillar: 'cine', tag: 'cine-curado', baseTag: 'cine', params: 'EgIYAg%3D%3D' })),

  // 4. TUTORIALES, COCINA, IDIOMAS, TECH Y OFICIOS (>= 4 min)
  ...[
    'Paulina Cocina receta facil paso a paso',
    'Locos X el Asado asado argentino paso a paso',
    'Marcos Di Cesare cocina receta tecnica',
    'Cocineros Argentinos receta paso a paso',
    'La Chancha y los 20 receta argentina',
    'Anna Recetas Faciles reposteria paso a paso',
    'Guitarraviva tutorial guitarra principiantes',
    'Jaime Altozano piano musica curso',
    'Francisco Ochoa ingles desde cero clase',
    'curso de ingles completo español',
    'MoureDev curso programacion desde cero',
    'HolaMundo curso programacion español',
    'Midudev curso javascript react español',
    'Dot CSV inteligencia artificial explicado',
    'Fazt curso programacion web español',
    'tutorial Excel completo desde cero español',
    'Xuan Lan Yoga clase completa español',
    'Fausto Murillo rutina ejercicio en casa',
    'Patry Jordan rutina ejercicio completa',
    'La Huertina de Toni huerta paso a paso',
    'Cosas del Jardin huerta jardineria',
    'Luis Lovon carpinteria paso a paso',
    'curso electricidad domiciliaria paso a paso español',
    'curso mecanica automotriz basica español',
    'finanzas personales educacion financiera español'
  ].map((q) => ({ q, pillar: 'tutorial', tag: 'tutorial-curado', baseTag: 'tutoriales', params: 'EgIQAQ%3D%3D' })),

  // 5. DEPORTES Y ARCHIVO HISTÓRICO (0 % FIFA/EA FC)
  ...[
    'TyC Sports resumen goles futbol argentino',
    'ESPN Fans resumen goles futbol argentino',
    'TNT Sports Argentina resumen goles',
    'AFA Seleccion Argentina campeon del mundo goles',
    'CONMEBOL Libertadores resumen goles',
    'River Plate goles resumen partido historico',
    'Boca Juniors goles resumen partido historico',
    'Racing Independiente San Lorenzo goles resumen',
    'Mundial 1986 Maradona goles resumen historia',
    'Mundial 2022 Argentina Messi resumen goles',
    'Formula 1 Colapinto highlights carrera español',
    'Turismo Carretera ACTC carrera completa resumen',
    'ATP Tour tenis highlights mejores puntos',
    'NBA highlights mejores jugadas resumen español',
    'ESPN KnockOut boxeo pelea completa nocauts',
    'Los Pumas rugby highlights partido resumen'
  ].map((q) => ({ q, pillar: 'deportes', tag: 'deportes-curado', baseTag: 'deportes', params: 'EgIQAQ%3D%3D' })),

  // 6. FE, FILOSOFÍA, PSICOLOGÍA, ECONOMÍA Y CHARLAS DE FONDO (>= 12 min)
  ...[
    'Vatican News Papa homilia misa español',
    'EWTN Español documental fe catolica',
    'Padre Luis Toro predicacion catolica',
    'Padre Arturo Cornejo homilia evangelio',
    'evangelio de hoy reflexion catolica completa',
    'Dario Sztajnszrajber filosofia clase completa',
    'Monitor Fantasma filosofia historia ideas',
    'Adictos a la Filosofia documental',
    'Marian Rojas Estape psicologia conferencia completa',
    'Walter Riso psicologia charla completa',
    'Aprendemos Juntos BBVA entrevista completa',
    'TEDx Talks español conferencia completa',
    'economia argentina analisis fondo completo',
    'historia del pensamiento economico español'
  ].map((q) => ({ q, pillar: 'pensamiento', tag: 'pensamiento-curado', baseTag: 'cultura', params: 'EgIYAg%3D%3D' }))
];

const NEWS_NOISE_RE =
  /\b(noticiero|ultimo momento|último momento|telenoche|tn en vivo|c5n|a24|ln\+|cr[oó]nica tv|canal 26|intrusos|lam\b|trailer|tr[aá]iler|teaser|shorts?)\b/i;

const MUSIC_NOISE_RE =
  /\b(entrevista|reportaje|charla|mano\s+a\s+mano|podcast|noticiero|reacci[oó]n|reaction|karaoke|guitar\s+lesson|drum\s+cover|piano\s+cover|vocal\s+coach|cover\s+by|todo\s+noticias|^tn$|tn\b|c5n|a24|ln\+|cr[oó]nica|infobae|clar[ií]n|olga|luzu|vorterix|lam\b|intrusos|bendita|habl[oó]\s+(?:de|sobre)|pol[eé]mica|esc[aá]ndalo|shorts?)\b/i;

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
  if (NON_LATIN_RE.test(hay)) return false;
  if (/\bshorts?\b|#shorts/i.test(video.title)) return false;

  const d = video.duration_seconds || 0;
  if (pillar === 'documental') {
    return d >= 720 && d <= 14400 && !NEWS_NOISE_RE.test(hay);
  }
  if (pillar === 'cine') {
    return d >= 3300 && d <= 14400 && !/\b(tr[aá]iler|trailer|teaser|resumen en \d+|reacci[oó]n)\b/i.test(hay);
  }
  if (pillar === 'musica') {
    return d >= 120 && d <= 12600 && !MUSIC_NOISE_RE.test(hay);
  }
  if (pillar === 'tutorial') {
    return d >= 240 && d <= 14400 && !NEWS_NOISE_RE.test(hay);
  }
  if (pillar === 'deportes') {
    return d >= 120 && d <= 14400 && !GAMING_NOISE_RE.test(hay);
  }
  // pensamiento / fe
  return d >= 480 && d <= 14400 && !NEWS_NOISE_RE.test(hay);
}

function extractFromInnerTube(json, fallbackCreator = '') {
  const videos = [];
  const channels = new Map(); // browseId -> { name }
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
      const title =
        vr.title?.runs?.map((r) => r.text).join('') || vr.title?.simpleText || '';
      const ownerRun = vr.ownerText?.runs?.[0] || vr.longBylineText?.runs?.[0];
      const creator = ownerRun?.text || fallbackCreator || 'YouTube';
      const browseId = ownerRun?.navigationEndpoint?.browseEndpoint?.browseId || '';
      const durText =
        vr.lengthText?.simpleText ||
        vr.lengthText?.runs?.[0]?.text ||
        vr.thumbnailOverlays?.find((o) => o?.thumbnailOverlayTimeStatusRenderer)?.thumbnailOverlayTimeStatusRenderer?.text?.simpleText ||
        '';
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

async function fetchInnerTube(endpoint, body, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`https://www.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'es', gl: 'AR' } },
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

async function upsertBatchToSupabase(rows) {
  if (rows.length === 0) return 0;
  const nowIso = new Date().toISOString();
  const ids = rows.map((v) => v.video_id);

  // 1. Filtrar video_ids ya presentes en youapp_index para insertar solo nuevos sin chocar con índices parciales
  let existingSet = new Set();
  try {
    const checkRes = await fetch(
      `${SUPABASE_URL}/rest/v1/youapp_index?select=video_id&provider=eq.youtube&video_id=in.(${ids.join(',')})`,
      {
        headers: {
          apikey: SERVICE_KEY,
          Authorization: `Bearer ${SERVICE_KEY}`
        }
      }
    );
    if (checkRes.ok) {
      const existingRows = await checkRes.json();
      if (Array.isArray(existingRows)) {
        existingSet = new Set(existingRows.map((r) => String(r.video_id)));
      }
    }
  } catch {
    // continue with insert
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
      tags: Array.from(new Set(['es-curado', v.baseTag, v.tag])),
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
      source: 'atlas_es_100k_curator_v1',
      content_format: fmt,
      created_at: nowIso
    };
  });

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SERVICE_KEY,
          Authorization: `Bearer ${SERVICE_KEY}`,
          Prefer: 'resolution=ignore-duplicates,return=minimal'
        },
        body: JSON.stringify(payload)
      });
      if (res.ok) return payload.length;
      const errTxt = await res.text().catch(() => '');
      // Si hubo conflicto puntual en 1 fila, insertar en sub-lotes de 20
      if (res.status === 409) {
        let inserted = 0;
        for (const item of payload) {
          const single = await fetch(`${SUPABASE_URL}/rest/v1/youapp_index`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              apikey: SERVICE_KEY,
              Authorization: `Bearer ${SERVICE_KEY}`,
              Prefer: 'return=minimal'
            },
            body: JSON.stringify(item)
          }).catch(() => null);
          if (single && single.ok) inserted += 1;
        }
        return inserted;
      }
      console.error(`Supabase insert error (${res.status}):`, errTxt.slice(0, 220));
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
    } catch (e) {
      console.error('Supabase fetch error:', e?.message || e);
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
    }
  }
  return 0;
}

function loadState() {
  if (fs.existsSync(CHECKPOINT_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(CHECKPOINT_PATH, 'utf8'));
    } catch {
      // start fresh
    }
  }
  return {
    completedQueries: [],
    crawledChannels: [],
    discoveredChannels: {}, // browseId -> { name, pillar, tag, baseTag }
    totalUpserted: 0,
    startedAt: new Date().toISOString()
  };
}

function saveState(state) {
  state.updatedAt = new Date().toISOString();
  fs.writeFileSync(CHECKPOINT_PATH, JSON.stringify(state, null, 2), 'utf8');
}

async function main() {
  const state = loadState();
  const completedQueries = new Set(state.completedQueries || []);
  const crawledChannels = new Set(state.crawledChannels || []);
  const seenRunIds = new Set();
  const pendingRows = [];

  const flushPending = async () => {
    while (pendingRows.length >= 200) {
      const chunk = pendingRows.splice(0, 200);
      const written = await upsertBatchToSupabase(chunk);
      state.totalUpserted += written;
      saveState(state);
      console.log(
        `[UPSERT] +${written} | Total acumulado: ${state.totalUpserted} / ${TARGET_VIDEOS} | Canales descubiertos: ${Object.keys(state.discoveredChannels).length}`
      );
    }
  };

  console.log(
    `=== ATLAS Curador Masivo ES v1 | Meta: ${TARGET_VIDEOS} | Ya cargados: ${state.totalUpserted} | Semillas: ${SEED_QUERIES.length} ===`
  );

  // ETAPA A: Semillas + descubrimiento de canales verificados en español
  for (const seed of SEED_QUERIES) {
    if (state.totalUpserted + pendingRows.length >= TARGET_VIDEOS) break;
    if (completedQueries.has(seed.q)) continue;

    const json = await fetchInnerTube('search', { query: seed.q, params: seed.params });
    if (json) {
      const { videos, channels } = extractFromInnerTube(json);
      for (const [browseId, chName] of channels.entries()) {
        if (!state.discoveredChannels[browseId]) {
          state.discoveredChannels[browseId] = {
            name: chName,
            pillar: seed.pillar,
            tag: seed.tag,
            baseTag: seed.baseTag
          };
        }
      }
      for (const v of videos) {
        if (seenRunIds.has(v.video_id)) continue;
        if (!passesPillarGate(v, seed.pillar)) continue;
        seenRunIds.add(v.video_id);
        pendingRows.push({ ...v, tag: seed.tag, baseTag: seed.baseTag });
      }
      completedQueries.add(seed.q);
      state.completedQueries = Array.from(completedQueries);
      await flushPending();
    }
    await new Promise((r) => setTimeout(r, 160));
  }

  // ETAPA B: Cosecha profunda por cada canal verificado descubierto (con paginación continuation)
  const channelEntries = Object.entries(state.discoveredChannels);
  console.log(
    `=== ETAPA B: Cosechando hasta ${MAX_PER_CHANNEL} videos por canal (${channelEntries.length} canales verificados) ===`
  );

  for (const [browseId, meta] of channelEntries) {
    if (state.totalUpserted + pendingRows.length >= TARGET_VIDEOS) break;
    if (crawledChannels.has(browseId)) continue;

    let pages = 0;
    let channelKept = 0;
    let continuation = null;

    while (pages < 5 && channelKept < MAX_PER_CHANNEL && state.totalUpserted + pendingRows.length < TARGET_VIDEOS) {
      const body =
        pages === 0
          ? { browseId, params: 'EgZ2aWRlb3PyBgQKAjoA' }
          : { continuation };
      const json = await fetchInnerTube('browse', body);
      if (!json) break;

      const extracted = extractFromInnerTube(json, meta.name);
      for (const v of extracted.videos) {
        if (seenRunIds.has(v.video_id)) continue;
        if (!passesPillarGate(v, meta.pillar)) continue;
        seenRunIds.add(v.video_id);
        pendingRows.push({
          ...v,
          creator_id: browseId,
          tag: meta.tag,
          baseTag: meta.baseTag
        });
        channelKept += 1;
      }

      await flushPending();
      continuation = extracted.continuation;
      pages += 1;
      if (!continuation) break;
      await new Promise((r) => setTimeout(r, 180));
    }

    crawledChannels.add(browseId);
    state.crawledChannels = Array.from(crawledChannels);
    if (crawledChannels.size % 10 === 0) {
      saveState(state);
    }
  }

  // Flush final
  if (pendingRows.length > 0) {
    const written = await upsertBatchToSupabase(pendingRows.splice(0, pendingRows.length));
    state.totalUpserted += written;
  }
  saveState(state);
  console.log(
    `=== FINALIZADO | Total subido en esta corrida: ${state.totalUpserted} | Canales recorridos: ${crawledChannels.size}/${Object.keys(state.discoveredChannels).length} ===`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
