#!/usr/bin/env node
/**
 * YOUAPP TV — Curador Inteligente 400K · OLA 2 (Nichos Profundos + Toda la Familia · US$ 0)
 *
 * Complementa los +198.035 videos curados en español ya subidos hoy con ~165 semillas
 * nuevas de alto valor (salud/medicina, negocios/finanzas, autos/aviación/ingeniería,
 * arquitectura/hogar/manualidades, libros/audiolibros/arte/fotografía/cine/stand-up,
 * gastronomía especializada, deportes outdoor/ajedrez/pádel, educación escolar/idiomas,
 * música por subgénero y viajes/vanlife) + Detector automático de Canales ORO (hasta 600 videos/canal).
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
const TARGET_VIDEOS = Math.max(200, Number(args.target || 210000));
const GOLD_MAX_PAGES = Math.max(5, Number(args.goldPages || 20));
const GOLD_MAX_VIDEOS = Math.max(150, Number(args.goldMax || 600));
const CHECKPOINT_PATH =
  'C:\\Users\\Eduardo\\.gemini\\antigravity\\brain\\a6772816-1d47-402c-a486-aa0426489896\\scratch\\atlas_es_400k_wave2_checkpoint.json';
fs.mkdirSync(path.dirname(CHECKPOINT_PATH), { recursive: true });

const WAVE2_SEEDS = [
  // 1. SALUD, MEDICINA, NUTRICIÓN, BIOLOGÍA Y ANIMALES
  ...[
    'Dr La Rosa salud metabolismo nutricion español',
    'Doctor Vic medicina salud explicado español',
    'Fisioterapia Online ejercicios dolor espalda cuello',
    'Frank Suarez MetabolismoTV salud nutricion',
    'nutricion saludable recetas dieta medico español',
    'astronomia telescopio universo planetas español',
    'biologia evolucion animales documentales español',
    'adiestramiento canino perros veterinaria español',
    'gatos cuidado veterinario comportamiento español',
    'psicologia salud mental meditacion guiada español',
    'primeros auxilios medicina preventiva español',
    'pediatria crianza bebes padres español'
  ].map((q) => ({ q, ageTag: 'edad-adultos', pillar: 'salud', tag: 'salud-curado', baseTag: 'salud', params: 'EgIQAQ%3D%3D', gl: 'AR' })),

  // 2. NEGOCIOS, FINANZAS, EMPRENDIMIENTO Y ECONOMÍA
  ...[
    'educacion financiera inversiones bolsa español',
    'emprendimiento negocios casos de exito español',
    'marketing digital ventas negocios español',
    'historia de grandes empresas documental español',
    'bienes raices inversiones inmobiliarias español',
    'productividad habitos libros negocios español',
    'economia mundial crisis historia documental español',
    'inteligencia financiera ahorro presupuesto español',
    'comercio exterior industria pymes argentina español',
    'liderazgo gestion equipos empresas español'
  ].map((q) => ({ q, ageTag: 'edad-adultos-jovenes', pillar: 'negocios', tag: 'economia-curada', baseTag: 'economia', params: 'EgIQAQ%3D%3D', gl: 'AR' })),

  // 3. MOTOR, AUTOS, MOTOS, AVIACIÓN, TRENES E INGENIERÍA
  ...[
    'Matias Antico TN Autos test drive autos argentina',
    'Eduardo Smok Auto al Dia prueba autos argentina',
    'Lucas Abriata autos historia mecanica argentina',
    'JF Calero coches analisis motor español',
    'motos viaje ruta review español',
    'aviacion aviones historia accidentes aereos documental español',
    'trenes ferrocarriles historia viajes documental español',
    'barcos cruceros ingenieria naval documental español',
    'megaestructuras ingenieria civil puentes documental español',
    'restauracion autos clasicos taller mecanico español',
    'camiones ruta patagonia transporte español',
    'espacio cohetes NASA SpaceX documental español'
  ].map((q) => ({ q, ageTag: 'edad-adultos', pillar: 'motor', tag: 'motor-curado', baseTag: 'tecnologia', params: 'EgIQAQ%3D%3D', gl: 'AR' })),

  // 4. HOGAR, ARQUITECTURA, DECORACIÓN, BRICOLAJE Y MANUALIDADES
  ...[
    'arquitectura diseño casas modernas recorrido español',
    'decoracion interiores hogar renovacion español',
    'construccion casa paso a paso albañileria español',
    'herreria soldadura proyectos hierro paso a paso',
    'costura corte y confeccion ropa paso a paso español',
    'tejido crochet dos agujas paso a paso español',
    'ceramica alfareria pintura acrilico oleo tutorial español',
    'dibujo realista lapiz acuarela clases español',
    'fotografia camara edicion curso completo español',
    'restauracion muebles madera reciclaje hogar español',
    'energia solar paneles solares instalacion español',
    'plomeria gasista reparaciones hogar paso a paso'
  ].map((q) => ({ q, ageTag: 'edad-adultos', pillar: 'hogar', tag: 'tutorial-curado', baseTag: 'tutoriales', params: 'EgIQAQ%3D%3D', gl: 'AR' })),

  // 5. LITERATURA, AUDIOLIBROS, ARTE, CINE Y HUMOR INTELIGENTE
  ...[
    'audiolibro completo en español literatura clasica',
    'Borges Cortazar Garcia Marquez literatura documental',
    'resumen de libros analisis literatura español',
    'historia del arte museos pintura documental español',
    'analisis de peliculas cine historia documental español',
    'teatro clasico obras completas en español',
    'stand up comedy español completo show',
    'humor argentino clasico Tato Bores Capusotto completos',
    'Franco Escamilla stand up show completo español',
    'cuentos narrados relatos terror misterio español',
    'mitologia griega nordica egipcia historia documental',
    'filosofia estoicismo Socrates Platon Nietzsche español'
  ].map((q) => ({ q, ageTag: 'edad-adultos-jovenes', pillar: 'cultura', tag: 'pensamiento-curado', baseTag: 'cultura', params: 'EgIYAg%3D%3D', gl: 'AR' })),

  // 6. GASTRONOMÍA ESPECIALIZADA (PANADERÍA, PASTELERÍA, FUEGOS, INTERNACIONAL)
  ...[
    'pan masa madre panaderia artesanal paso a paso',
    'pasteleria tortas reposteria profesional paso a paso',
    'pizza napolitana casera receta masa paso a paso',
    'pasta fresca italiana salsas receta paso a paso',
    'cocina japonesa sushi ramen receta paso a paso',
    'cocina saludable meal prep recetas faciles español',
    'recetas vegetarianas veganas faciles español',
    'empanadas argentinas locro guisos receta tradicional',
    'helados caseros chocolates bomboneria paso a paso',
    'cafe de especialidad barista preparacion español',
    'vinos sommelier bodegas mendoza cata español',
    'cerveza artesanal elaboracion receta paso a paso'
  ].map((q) => ({ q, ageTag: 'edad-adultos-jovenes', pillar: 'cocina', tag: 'tutorial-curado', baseTag: 'cocina', params: 'EgIQAQ%3D%3D', gl: 'AR' })),

  // 7. DEPORTES ESPECÍFICOS, AJEDREZ Y AIRE LIBRE
  ...[
    'ajedrez partidas comentadas clases estrategia español',
    'Rey Enigma Luis Fernandez Siles ajedrez español',
    'padel partidos mejores puntos tecnica clases español',
    'ciclismo Tour de France MTB ruta español',
    'running maraton entrenamiento tecnica carrera español',
    'natacion tecnica estilos entrenamiento español',
    'pesca deportiva rio mar patagonia argentina',
    'camping supervivencia montaña trekking patagonia español',
    'artes marciales judo karate boxeo tecnica español',
    'basquet Liga Nacional NBA analisis historia español',
    'voley partidos historia seleccion argentina español',
    'golf tenis tecnica clases analisis español'
  ].map((q) => ({ q, ageTag: 'edad-jovenes', pillar: 'deportes', tag: 'deportes-curado', baseTag: 'deportes', params: 'EgIQAQ%3D%3D', gl: 'AR' })),

  // 8. EDUCACIÓN ESCOLAR, UNIVERSIDAD E IDIOMAS
  ...[
    'JulioProfe matematicas algebra calculo clases español',
    'Matematicas profe Alex curso completo español',
    'fisica quimica secundaria universidad clases español',
    'aprender frances desde cero curso completo español',
    'aprender italiano desde cero curso completo español',
    'aprender portugues desde cero curso completo español',
    'aprender aleman desde cero curso completo español',
    'historia universal clases secundarias universidad español',
    'geografia mapas paises historia explicado español',
    'oratoria comunicacion hablar en publico curso español',
    'diseño grafico Photoshop Illustrator Canva curso español',
    'edicion de video Premiere DaVinci Resolve curso español'
  ].map((q) => ({ q, ageTag: 'edad-jovenes', pillar: 'educacion', tag: 'tutorial-curado', baseTag: 'educacion', params: 'EgIQAQ%3D%3D', gl: 'AR' })),

  // 9. MÚSICA EXPANDIDA POR SUBGÉNEROS (0 % ENTREVISTAS)
  ...[
    'salsa clasica Hector Lavoe Ruben Blades Marc Anthony concierto',
    'bachata Juan Luis Guerra Aventura Romeo Santos concierto',
    'reggae latino Los Cafres Gondwana Cultura Profetica en vivo',
    'Los Pericos Nonpalidece Dread Mar I concierto en vivo',
    'metal argentino Hermetica Almafuerte Rata Blanca concierto',
    'blues guitarra BB King Stevie Ray Vaughan Pappo en vivo',
    'chamame folklore litoral Chango Spasiuk Tarrago Ros vivo',
    'zamba chacarera Chaqueño Palavecino Jorge Rojas en vivo',
    'cumbia santafesina Leo Mattioli Mario Luis Los del Fuego',
    'boleros Trio Los Panchos Armando Manzanero Luis Miguel',
    'bossa nova Joao Gilberto Tom Jobim Vinicios de Moraes',
    'flamenco Paco de Lucia Camaron de la Isla concierto',
    'opera Luciano Pavarotti Andrea Bocelli Maria Callas vivo',
    'piano relajante musica instrumental estudiar dormir completo',
    'guitarra clasica española concierto completo',
    'electronica Hernan Cattaneo DJ set live completo',
    'indie rock español Vetusta Morla Love of Lesbian Izal vivo',
    'trova cubana Silvio Rodriguez Pablo Milanes concierto'
  ].map((q) => ({ q, ageTag: 'edad-adultos', pillar: 'musica', tag: 'musica-curada', baseTag: 'musica', params: 'EgIQAQ%3D%3D', gl: 'AR' })),

  // 10. VIAJES, VANLIFE Y CIUDADES DEL MUNDO EN ESPAÑOL
  ...[
    'viajando en motorhome vanlife patagonia argentina ruta 40',
    'recorrido ciudades Europa guia viaje documental español',
    'viaje a Japon Corea Asia cultura documental español',
    'viaje a Italia Roma Venecia Florencia guia español',
    'viaje a Peru Cusco Machu Picchu documental español',
    'viaje a Mexico pueblos magicos Yucatan documental',
    'viaje a Patagonia Ushuaia Calafate Bariloche documental',
    'viaje a norte argentino Salta Jujuy Tucuman documental',
    'vida en el campo granja autosustentable argentina español',
    'pueblos abandonados historia argentina documental'
  ].map((q) => ({ q, ageTag: 'edad-adultos-jovenes', pillar: 'viajes', tag: 'doc-curado', baseTag: 'viajes', params: 'EgIQAQ%3D%3D', gl: 'AR' }))
];

const SPAM_NOISE_RE =
  /\b(shorts?|#shorts|tiktok|reacci[oó]n\s+a|bombazo\s+total|no\s+vas\s+a\s+creer|noticias?\s+ia\b|voz\s+ia\b|ea\s*fc|fc\s*2[4-9]|fifa\s*2[0-9]|efootball|pes\s*20[12][0-9]|gameplay\s+fifa|pack\s+opening|karaoke|drum\s+cover)\b/i;

const NEWS_NOISE_RE =
  /\b(noticiero|ultimo momento|último momento|telenoche|tn en vivo|c5n|a24|ln\+|cr[oó]nica tv|canal 26|intrusos|lam\b|trailer|tr[aá]iler|teaser)\b/i;

const MUSIC_NOISE_RE =
  /\b(entrevista|reportaje|charla|mano\s+a\s+mano|podcast|noticiero|reacci[oó]n|reaction|karaoke|guitar\s+lesson|drum\s+cover|piano\s+cover|vocal\s+coach|pol[eé]mica|esc[aá]ndalo)\b/i;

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
  if (d < 120 || d > 18000) return false;
  if (pillar === 'musica' && MUSIC_NOISE_RE.test(hay)) return false;
  if ((pillar === 'cultura' || pillar === 'viajes') && (d < 360 || NEWS_NOISE_RE.test(hay))) return false;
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
      source: 'atlas_es_400k_wave2_v1',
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
        `[400K WAVE2] +${written} | Total: ${state.totalUpserted}/${TARGET_VIDEOS} | Canales ORO: ${goldChannels.size} | Descartados: ${state.skippedWeakChannels} | Descubiertos: ${Object.keys(state.discoveredChannels).length}`
      );
    }
  };

  console.log(
    `=== ATLAS Curador 400K · OLA 2 (126 semillas nichos profundos + Canales ORO) | Meta: ${TARGET_VIDEOS} | Ya cargados: ${state.totalUpserted} ===`
  );

  for (const seed of WAVE2_SEEDS) {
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
    await new Promise((r) => setTimeout(r, 150));
  }

  const channelEntries = Object.entries(state.discoveredChannels);
  console.log(
    `=== ETAPA B OLA 2: Evaluando ${channelEntries.length} canales nuevos (ORO -> hasta ${GOLD_MAX_VIDEOS} videos c/u) ===`
  );

  for (const [browseId, meta] of channelEntries) {
    if (state.totalUpserted + pendingRows.length >= TARGET_VIDEOS) break;
    if (crawledChannels.has(browseId)) continue;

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

    if (totalSample >= 6 && passRate < 0.35) {
      state.skippedWeakChannels = (state.skippedWeakChannels || 0) + 1;
      crawledChannels.add(browseId);
      state.crawledChannels = Array.from(crawledChannels);
      continue;
    }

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
      await new Promise((r) => setTimeout(r, 160));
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
    `=== 400K WAVE 2 FINALIZADO | Total nuevos: ${state.totalUpserted} | Canales ORO chupados: ${goldChannels.size} | Descartados: ${state.skippedWeakChannels} ===`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
