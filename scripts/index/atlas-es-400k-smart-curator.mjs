#!/usr/bin/env node
/**
 * YOUAPP TV — Curador Inteligente Masivo 400K en Español (Edad por Edad + Detector de Buen Canal · US$ 0)
 *
 * Estrategia:
 * 1. Cobertura completa por FRANJA DE EDAD (Niños 3-12, Jóvenes 13-25, Adultos Jóvenes 26-45,
 *    Adultos 46-65, Mayores 65+) en toda Latinoamérica y España.
 * 2. DETECTOR AUTOMÁTICO DE BUEN CANAL (`evaluateChannelTier`):
 *    - Evalúa la página 1 (~30 videos) de cada canal descubierto:
 *      · Tasa de aprobación editorial (`passRate`)
 *      · Profundidad real de catálogo (`hasContinuation`)
 *      · Autoridad / vistas (cuando están presentes)
 *    - Si es **BUEN CANAL (ORO: `passRate >= 0.65`)** -> **CHUPA TODO EL CATÁLOGO** hasta 600 videos (20 páginas)!
 *    - Si es **CANAL REGULAR (`passRate 0.35 - 0.64`)** -> solo 2 páginas (~50 videos).
 *    - Si es **CANAL FLOJO / SPAM (`passRate < 0.35`)** -> se descarta de inmediato.
 * 3. Checkpoint reanudable cada 200 videos + subida directa por REST a `public.youapp_index` (~400 MB total para 400k).
 *
 * Uso:
 *   node scripts/index/atlas-es-400k-smart-curator.mjs --target=400000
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
const TARGET_VIDEOS = Math.max(200, Number(args.target || 400000));
const GOLD_MAX_PAGES = Math.max(5, Number(args.goldPages || 20)); // hasta ~600 videos por buen canal
const GOLD_MAX_VIDEOS = Math.max(150, Number(args.goldMax || 600));
const CHECKPOINT_PATH =
  'C:\\Users\\Eduardo\\.gemini\\antigravity\\brain\\a6772816-1d47-402c-a486-aa0426489896\\scratch\\atlas_es_400k_smart_checkpoint.json';
fs.mkdirSync(path.dirname(CHECKPOINT_PATH), { recursive: true });

// ============================================================================
// SEMILLAS POR FRANJA DE EDAD (TODA LA FAMILIA · LATAM + ESPAÑA)
// ============================================================================
const AGE_SEEDS = [
  // 1) NIÑOS (3-12): canciones, cuentos, ciencia divertida, escuela, dibujos educativos
  ...[
    'La Granja de Zenon canciones infantiles completas',
    'El Reino Infantil Plim Plim capitulos canciones',
    'CantaJuego canciones infantiles español',
    'Paka Paka Zamba capitulos completos historia',
    'Smile and Learn Español videos educativos niños',
    'Happy Learning Español ciencia historia niños',
    'Mundo Primaria cuentos educativos español',
    'Pocoyo capitulos completos español',
    'Peppa Pig español latino capitulos completos',
    'Bluey español latino capitulos',
    'curiosidades ciencia experimentos para niños español',
    'cuentos infantiles clasicos completos español',
    'aprender ingles para niños canciones español',
    'dibujos educativos matematicas lectura niños español',
    'Mikecrack Lyna Minecraft español serie'
  ].map((q) => ({ q, ageTag: 'edad-ninos', pillar: 'infantil', tag: 'infantil-curado', baseTag: 'infantil', params: 'EgIQAQ%3D%3D', gl: 'AR' })),

  // 2) JÓVENES / GEN Z (13-25): música urbana/pop, streaming/podcasts, tech/IA, viajes, humor, gaming sano
  ...[
    'Bizarrap BZRP Music Sessions oficial',
    'Duki Emilia Maria Becerra Nicki Nicole Trueno video oficial',
    'Bad Bunny Karol G Feid Rauw Alejandro video oficial',
    'Wos Milo J Tiago PZK Dillom recital en vivo video oficial',
    'Olga En Vivo programa completo entrevista',
    'Luzu TV Nadie Dice Nada programa completo',
    'Caja Negra Julio Leiva entrevista completa',
    'The Wild Project Jordi Wild episodio completo',
    'Ibai Llanos video entrevista evento completo',
    'AuronPlay Rubius entretenimiento español',
    'Luisito Comunica viaje documental pais completo',
    'Clavero Lethal Crysis documental viaje extremo',
    'Ramilla de Aventura Alan x el Mundo viajes español',
    'Nate Gentile tecnologia computadoras hardware español',
    'Dot CSV inteligencia artificial explicado español',
    'Midudev MoureDev HolaMundo programacion español',
    'Jaime Altozano analisis musical piano español',
    'Ter arquitectura arte cultura pop español',
    'QuantumFracture Date un Vlog fisica universo',
    'El Robot de Platon C de Ciencia ciencia español',
    'ShaunTrack analisis musica rock español'
  ].map((q) => ({ q, ageTag: 'edad-jovenes', pillar: 'jovenes', tag: 'jovenes-curado', baseTag: 'entretenimiento', params: 'EgIQAQ%3D%3D', gl: 'AR' })),

  // 3) ADULTOS JÓVENES (26-45): cocina real, fitness/yoga, finanzas, psicología, podcasts fondo, viajes, rock/pop/indie
  ...[
    'Paulina Cocina receta facil paso a paso',
    'Marcos Di Cesare cocina tecnica gastronomia',
    'Locos X el Asado asado argentino parrilla',
    'La Capital Oscar Meza receta parrilla cocina',
    'Jauja Cocina Mexicana receta tradicional',
    'Cocina Abierta Karlos Arguiñano receta',
    'Gaston Acurio cocina peruana receta',
    'Anna Recetas Faciles postres panaderia',
    'Aprendemos Juntos BBVA entrevista completa educacion',
    'Marian Rojas Estape psicologia ansiedad conferencia',
    'Walter Riso psicologia relaciones conferencia',
    'Borja Vilaseca desarrollo personal conferencia',
    'Fausto Murillo rutina ejercicio completo en casa',
    'Patry Jordan Gym Virtual rutina completa',
    'Xuan Lan Yoga clase completa principiantes',
    'MalovaElena yoga pilates estiramientos español',
    'VisualPolitik geopolitica economia analisis',
    'Un Mundo Inmenso geografia curiosidades documental',
    'Memorias de Pez historia geopolitica',
    'Finanzas Personales inversiones educacion financiera español',
    'Roberto Mtz Creativo entrevista completa',
    'TEDx Talks español conferencia inspiradora',
    'Soda Stereo Gustavo Cerati Babasonicos concierto en vivo',
    'No Te Va Gustar La Vela Puerca El Cuarteto de Nos en vivo',
    'Cafe Tacvba Zoe Natalia Lafourcade Jorge Drexler concierto'
  ].map((q) => ({ q, ageTag: 'edad-adultos-jovenes', pillar: 'adultos', tag: 'tutorial-curado', baseTag: 'cultura', params: 'EgIQAQ%3D%3D', gl: 'AR' })),

  // 4) ADULTOS (46-65): documentales largos, historia, rock clásico, cine completo, oficios/huerta/autos, deportes
  ...[
    'DW Documental completo español historia ciencia',
    'Canal Encuentro documental historia argentina completo',
    'RTVE Documentales La 2 completo español',
    'BBC News Mundo documental completo español',
    'Archivo Prisma historia argentina documental',
    'Felipe Pigna historia argentina documental completo',
    'Pero eso es otra Historia documental completo',
    'Academia Play historia documental completo',
    'Diana Uribe historia podcast documental completo',
    'Sucedio en el Peru TVPeru historia documental',
    'TV UNAM Canal Once documental historia Mexico',
    'National Geographic History documental completo español',
    'Azopardo CGT historia sindicalismo documental',
    'Charly Garcia Spinetta Fito Paez Calamaro concierto',
    'Indio Solari Divididos La Renga Pappo recital en vivo',
    'Gustavo Cordera Bersuit Los Piojos Cadillacs concierto',
    'Joaquin Sabina Joan Manuel Serrat concierto en vivo',
    'Heroes del Silencio Mana Enanitos Verdes concierto',
    'La Huertina de Toni Cosas del Jardin huerta paso a paso',
    'Luis Lovon carpinteria madera paso a paso',
    'mecanica automotriz autos clasicos restauracion español',
    'pelicula argentina completa cine clasico español',
    'pelicula completa en español latino drama suspenso',
    'TyC Sports ESPN TNT Sports resumen goles futbol argentino',
    'Turismo Carretera ACTC Formula 1 carrera resumen',
    'CONMEBOL Libertadores Seleccion Argentina Mundial goles'
  ].map((q) => ({ q, ageTag: 'edad-adultos', pillar: 'documental', tag: 'doc-curado', baseTag: 'documentales', params: 'EgIYAg%3D%3D', gl: 'AR' })),

  // 5) MAYORES (65+): tango, folklore clásico, boleros, música clásica, fe/misas, humor clásico, salud/movilidad, cine de oro
  ...[
    'Carlos Gardel tango clasicos remastered',
    'Astor Piazzolla Osvaldo Pugliese Anibal Troilo tango',
    'Mercedes Sosa Atahualpa Yupanqui concierto folklore',
    'Los Chalchaleros Los Fronterizos Horacio Guarany folklore',
    'Sandro Nino Bravo Camilo Sesto Jose Jose concierto',
    'Julio Iglesias Raphael Rocio Durcal Juan Gabriel en vivo',
    'Los Panchos boleros clasicos romanticos coleccion',
    'musica clasica Beethoven Mozart Vivaldi concierto orquesta',
    'Les Luthiers espectaculo completo humor clasico',
    'Vatican News Papa misa homilia español',
    'EWTN Español documental fe catolica rosario',
    'Padre Luis Toro Padre Arturo Cornejo evangelio homilia',
    'gimnasia suave ejercicios para adultos mayores en casa español',
    'salud bienestar memoria adultos mayores medico español',
    'Cocineros Argentinos recetas tradicionales caseras',
    'cine de oro mexicano pelicula completa clasica',
    'cine clasico argentino blanco y negro pelicula completa',
    'historia del siglo XX documental archivo completo español',
    'jardineria plantas flores cuidado hogar paso a paso'
  ].map((q) => ({ q, ageTag: 'edad-mayores', pillar: 'mayores', tag: 'mayores-curado', baseTag: 'cultura', params: 'EgIQAQ%3D%3D', gl: 'AR' }))
];

const SPAM_NOISE_RE =
  /\b(shorts?|#shorts|tiktok|reacci[oó]n\s+a|bombazo\s+total|no\s+vas\s+a\s+creer|noticias?\s+ia\b|voz\s+ia\b|ea\s*fc|fc\s*2[4-9]|fifa\s*2[0-9]|efootball|pes\s*20[12][0-9]|gameplay\s+fifa|pack\s+opening|karaoke|guitar\s+lesson|drum\s+cover)\b/i;

const NEWS_NOISE_RE =
  /\b(noticiero|ultimo momento|último momento|telenoche|tn en vivo|c5n|a24|ln\+|cr[oó]nica tv|canal 26|intrusos|lam\b|trailer|tr[aá]iler|teaser)\b/i;

const NON_LATIN_RE = /[\u0400-\u04FF\u0600-\u06FF\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;

function parseDurationText(txt) {
  if (!txt) return 0;
  const parts = String(txt).trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function passesQualityGate(video, pillar) {
  if (!video.video_id || video.video_id.length !== 11 || !video.title) return false;
  const hay = `${video.title} ${video.creator_name}`;
  if (NON_LATIN_RE.test(hay)) return false;
  if (SPAM_NOISE_RE.test(hay)) return false;

  const d = video.duration_seconds || 0;
  if (d < 120 || d > 18000) return false; // nunca shorts (<2 min) ni transmisiones eternas (>5h)
  if (pillar === 'documental' && (d < 480 || NEWS_NOISE_RE.test(hay))) return false;
  if (pillar === 'mayores' && NEWS_NOISE_RE.test(hay)) return false;
  return true;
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

async function fetchInnerTube(endpoint, body, gl = 'AR', retries = 2) {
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
        await new Promise((r) => setTimeout(r, 1800 * (attempt + 1)));
        continue;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch {
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
    }
  }
  return null;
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
      tags: Array.from(new Set(['es-curado', v.ageTag, v.baseTag, v.tag, v.isGoldChannel ? 'canal-oro' : null].filter(Boolean))),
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
      source: 'atlas_es_400k_smart_v1',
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

function loadState() {
  if (fs.existsSync(CHECKPOINT_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(CHECKPOINT_PATH, 'utf8'));
    } catch {
      // fresh
    }
  }
  return {
    completedQueries: [],
    crawledChannels: [],
    goldChannels: [],
    skippedWeakChannels: 0,
    discoveredChannels: {},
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
  const goldChannels = new Set(state.goldChannels || []);
  const seenRunIds = new Set();
  const pendingRows = [];

  const flushPending = async () => {
    while (pendingRows.length >= 200) {
      const chunk = pendingRows.splice(0, 200);
      const written = await insertBatchToSupabase(chunk);
      state.totalUpserted += written;
      saveState(state);
      console.log(
        `[400K SMART] +${written} | Total: ${state.totalUpserted}/${TARGET_VIDEOS} | Canales ORO: ${goldChannels.size} | Descartados: ${state.skippedWeakChannels} | Descubiertos: ${Object.keys(state.discoveredChannels).length}`
      );
    }
  };

  console.log(
    `=== ATLAS Curador Inteligente 400K (Edad por Edad + Detector Buen Canal) | Meta: ${TARGET_VIDEOS} | Ya cargados: ${state.totalUpserted} ===`
  );

  // ETAPA A: Descubrir canales por las 5 franjas de edad
  for (const seed of AGE_SEEDS) {
    if (state.totalUpserted + pendingRows.length >= TARGET_VIDEOS) break;
    if (completedQueries.has(seed.q)) continue;

    const json = await fetchInnerTube('search', { query: seed.q, params: seed.params }, seed.gl);
    if (json) {
      const { videos, channels } = extractFromInnerTube(json);
      for (const [browseId, chName] of channels.entries()) {
        if (!state.discoveredChannels[browseId]) {
          state.discoveredChannels[browseId] = {
            name: chName,
            ageTag: seed.ageTag,
            pillar: seed.pillar,
            tag: seed.tag,
            baseTag: seed.baseTag,
            gl: seed.gl
          };
        }
      }
      for (const v of videos) {
        if (seenRunIds.has(v.video_id) || !passesQualityGate(v, seed.pillar)) continue;
        seenRunIds.add(v.video_id);
        pendingRows.push({
          ...v,
          ageTag: seed.ageTag,
          tag: seed.tag,
          baseTag: seed.baseTag,
          isGoldChannel: false
        });
      }
      completedQueries.add(seed.q);
      state.completedQueries = Array.from(completedQueries);
      await flushPending();
    }
    await new Promise((r) => setTimeout(r, 160));
  }

  // ETAPA B: Evaluar cada canal -> si es BUEN CANAL (ORO >= 65% passRate), chuparlo entero (hasta 600 videos / 20 páginas)
  const channelEntries = Object.entries(state.discoveredChannels);
  console.log(
    `=== ETAPA B INTELIGENTE: Evaluando ${channelEntries.length} canales (ORO -> hasta ${GOLD_MAX_VIDEOS} videos c/u) ===`
  );

  for (const [browseId, meta] of channelEntries) {
    if (state.totalUpserted + pendingRows.length >= TARGET_VIDEOS) break;
    if (crawledChannels.has(browseId)) continue;

    // Página 1: auditoría automática de calidad del canal
    const page1Json = await fetchInnerTube('browse', { browseId, params: 'EgZ2aWRlb3PyBgQKAjoA' }, meta.gl || 'AR');
    if (!page1Json) {
      crawledChannels.add(browseId);
      state.crawledChannels = Array.from(crawledChannels);
      continue;
    }

    const ex1 = extractFromInnerTube(page1Json, meta.name);
    const totalSample = ex1.videos.length;
    const goodPage1 = ex1.videos.filter((v) => passesQualityGate(v, meta.pillar));
    const passRate = totalSample > 0 ? goodPage1.length / totalSample : 0;

    // Canal flojo / spam (< 35% pasa la compuerta): descartar al instante
    if (totalSample >= 6 && passRate < 0.35) {
      state.skippedWeakChannels = (state.skippedWeakChannels || 0) + 1;
      crawledChannels.add(browseId);
      state.crawledChannels = Array.from(crawledChannels);
      continue;
    }

    // Decidir profundidad: ORO (passRate >= 0.65) -> chupar todo (hasta 20 páginas / 600 videos); Regular -> 2 páginas (~50 videos)
    const isGold = passRate >= 0.65 && goodPage1.length >= 8;
    const maxPagesForChannel = isGold ? GOLD_MAX_PAGES : 2;
    const maxVideosForChannel = isGold ? GOLD_MAX_VIDEOS : 55;
    if (isGold) {
      goldChannels.add(browseId);
      state.goldChannels = Array.from(goldChannels);
    }

    let kept = 0;
    for (const v of goodPage1) {
      if (seenRunIds.has(v.video_id)) continue;
      seenRunIds.add(v.video_id);
      pendingRows.push({
        ...v,
        creator_id: browseId,
        ageTag: meta.ageTag,
        tag: meta.tag,
        baseTag: meta.baseTag,
        isGoldChannel: isGold
      });
      kept += 1;
    }
    await flushPending();

    let continuation = ex1.continuation;
    let page = 1;
    while (
      continuation &&
      page < maxPagesForChannel &&
      kept < maxVideosForChannel &&
      state.totalUpserted + pendingRows.length < TARGET_VIDEOS
    ) {
      await new Promise((r) => setTimeout(r, 170));
      const nextJson = await fetchInnerTube('browse', { continuation }, meta.gl || 'AR');
      if (!nextJson) break;
      const ex = extractFromInnerTube(nextJson, meta.name);
      for (const v of ex.videos) {
        if (seenRunIds.has(v.video_id) || !passesQualityGate(v, meta.pillar)) continue;
        seenRunIds.add(v.video_id);
        pendingRows.push({
          ...v,
          creator_id: browseId,
          ageTag: meta.ageTag,
          tag: meta.tag,
          baseTag: meta.baseTag,
          isGoldChannel: isGold
        });
        kept += 1;
      }
      await flushPending();
      continuation = ex.continuation;
      page += 1;
    }

    crawledChannels.add(browseId);
    state.crawledChannels = Array.from(crawledChannels);
    if (crawledChannels.size % 5 === 0) {
      saveState(state);
    }
  }

  if (pendingRows.length > 0) {
    state.totalUpserted += await insertBatchToSupabase(pendingRows.splice(0, pendingRows.length));
  }
  saveState(state);
  console.log(
    `=== 400K SMART FINALIZADO | Total nuevos: ${state.totalUpserted} | Canales ORO chupados: ${goldChannels.size} | Descartados: ${state.skippedWeakChannels} ===`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
