/**
 * ATLAS RESONANCIA V1 — Similitud sonora trans-fronteras (US$ 0 · 100 % Legal)
 *
 * Descubre joyas de OTROS países, épocas y géneros que comparten textura sonora,
 * pulso, calidez, instrumentalidad y clima con la canción que está sonando —
 * sin descargar ni analizar audio de YouTube (100 % punteros + perfil sonoro + pgvector).
 */

import { supabase } from '../supabase';
import { searchAtlasSemanticVectors } from '../audio/atlasSemanticBrain';
import {
  convertAtlasDraftToCustomSignal,
  dedupeSignalVideosByTrack,
  isNonMusicTalkOrInterview,
  type AtlasDraftSignal
} from './atlasSignalBuilder';
import {
  getTodayServedMusicState,
  isTrackServedToday,
  recordTodayServedTracks
} from './dailyServedMusicTracker';
import { findExpertBridgesForTrack } from './atlasExpertBridges';
import type { AgeDjSignalResult } from './atlasMusicDjEngine';

// Vector físico-sonoro de 7 dimensiones (0..1):
// [0] tempo, [1] calidezGraves, [2] pulsoHipnotico, [3] instrumental, [4] intimidad, [5] organicoAnalogico, [6] melancolia
type SonicVector = [number, number, number, number, number, number, number];

function inferTrackCountry(hay: string, tags: string[]): string {
  const t = `${hay} ${tags.join(' ')}`.toLowerCase();
  if (/\b(mulatu|hailu|ethio|etiop|mahmoud ahmed|addis)\b/.test(t)) return 'Etiopía';
  if (/\b(argentin|charly|spinetta|cerati|soda stereo|redondos|piazzolla|mercedes sosa|gardel|yupanqui|fito paez|tango|oro-argentina)\b/.test(t)) return 'Argentina';
  if (/\b(brasil|brazil|tim maia|jorge ben|milton|verocai|elis regina|caetano|chico buarque|gal costa|marcos valle|azymuth|bossa|mpb|samba)\b/.test(t)) return 'Brasil';
  if (/\b(japon|japan|yamashita|takeuchi|ryo fukui|casiopea|sakamoto|yoshimura|takada|city-pop|shibuya)\b/.test(t)) return 'Japón';
  if (/\b(francia|france|cortex|gainsbourg|air\b|edith piaf|aznavour|brel|hardy|manouche|django)\b/.test(t)) return 'Francia';
  if (/\b(italia|italy|morricone|umiliani|nino rota|paolo conte|pino daniele|battisti|italian)\b/.test(t)) return 'Italia';
  if (/\b(turqu|anatolia|altin gun|erkin koray|selda bagcan)\b/.test(t)) return 'Turquía';
  if (/\b(zambia|zamrock|w\.?i\.?t\.?c\.?h|amanaz)\b/.test(t)) return 'Zambia';
  if (/\b(peru|chicha|mirlos|juaneco|destellos)\b/.test(t)) return 'Perú';
  if (/\b(uruguay|mateo|rada|fattoruso|candombe)\b/.test(t)) return 'Uruguay';
  if (/\b(cuba|buena vista|celia cruz|compay|omara|bola de nieve|salsa|son cubano)\b/.test(t)) return 'Cuba';
  if (/\b(nigeria|fela kuti|onyeabor|afrobeat|ghana|highlife|mali|tinariwen|sahara|marruecos|gnawa)\b/.test(t)) return 'África';
  if (/\b(aleman|german|krautrock|bohren|can\b|neu!|kosmische)\b/.test(t)) return 'Alemania';
  if (/\b(uk|reino unido|bristol|portishead|massive attack|pink floyd|beatles|dire straits|amy winehouse|cymande|uk-jazz|yussef dayes|ezra)\b/.test(t)) return 'Reino Unido';
  return 'EE.UU. / Global';
}

function inferSonicVector(hayRaw: string, tags: string[], durationSec = 260): SonicVector {
  const hay = `${hayRaw} ${tags.join(' ')}`.toLowerCase();
  // Base equilibrada cálida
  let tempo = 0.5;
  let warmth = 0.72;
  let hypnotic = 0.62;
  let instrumental = 0.45;
  let intimacy = 0.55;
  let analog = 0.8;
  let melancholy = 0.5;

  if (/\b(ethio|mulatu|hailu|spiritual-jazz|alice coltrane|pharoah|yusef lateef|dorothy ashby)\b/.test(hay)) {
    tempo = 0.38; warmth = 0.9; hypnotic = 0.92; instrumental = 0.94; intimacy = 0.82; analog = 0.92; melancholy = 0.8;
  } else if (/\b(dark-jazz|bohren|ambient|yoshimura|takada|clasica-intima|satie|debussy|chopin|einaudi|max richter|bill evans|chet baker|oblivion)\b/.test(hay)) {
    tempo = 0.24; warmth = 0.84; hypnotic = 0.84; instrumental = 0.96; intimacy = 0.94; analog = 0.86; melancholy = 0.9;
  } else if (/\b(jazz-funk|cortex|donald byrd|roy ayers|azymuth|herbie hancock|khruangbin|cymande|rare-groove|verocai)\b/.test(hay)) {
    tempo = 0.52; warmth = 0.86; hypnotic = 0.88; instrumental = 0.78; intimacy = 0.68; analog = 0.9; melancholy = 0.58;
  } else if (/\b(etta james|aretha|otis redding|billie holiday|nina simone|amy winehouse|sharon jones|charles bradley|marvin gaye|al green|sam cooke|bill withers|rare-soul|oro-soul|bolero)\b/.test(hay)) {
    tempo = 0.4; warmth = 0.88; hypnotic = 0.68; instrumental = 0.2; intimacy = 0.84; analog = 0.92; melancholy = 0.78;
  } else if (/\b(afrobeat|fela kuti|deep-funk|boogie|funk|disco|stevie wonder|james brown|chic|salsa|cumbia|chicha|city-pop|yamashita)\b/.test(hay)) {
    tempo = 0.76; warmth = 0.76; hypnotic = 0.88; instrumental = 0.42; intimacy = 0.3; analog = 0.86; melancholy = 0.24;
  } else if (/\b(krautrock|can\b|neu!|tinariwen|sahara|anatolian|altin gun|zamrock|witch|pink floyd|doors)\b/.test(hay)) {
    tempo = 0.56; warmth = 0.8; hypnotic = 0.92; instrumental = 0.62; intimacy = 0.58; analog = 0.88; melancholy = 0.64;
  } else if (/\b(tango|piazzolla|gardel|folklore|mercedes sosa|yupanqui|candombe|mateo|bossa|mpb|milton|chico buarque)\b/.test(hay)) {
    tempo = 0.42; warmth = 0.86; hypnotic = 0.72; instrumental = 0.52; intimacy = 0.84; analog = 0.94; melancholy = 0.82;
  } else if (/\b(rock|soda stereo|charly|spinetta|redondos|fito|dire straits|fleetwood|bowie|queen|hendrix|beatles)\b/.test(hay)) {
    tempo = 0.64; warmth = 0.72; hypnotic = 0.66; instrumental = 0.34; intimacy = 0.46; analog = 0.82; melancholy = 0.52;
  }

  // Ajustes finos por duración y palabras clave
  if (durationSec >= 380) hypnotic = Math.min(1, hypnotic + 0.08);
  if (/\b(live|en vivo|montreux|tiny desk|kexp|acustico|unplugged)\b/.test(hay)) {
    analog = Math.min(1, analog + 0.06);
    intimacy = Math.min(1, intimacy + 0.05);
  }
  if (/\b(instrumental|quartet|trio|piano|guitar|sax|harp|bandoneon|suite|nocturne)\b/.test(hay)) {
    instrumental = Math.min(1, instrumental + 0.25);
  }

  return [tempo, warmth, hypnotic, instrumental, intimacy, analog, melancholy];
}

function cosineSimilarity(a: SonicVector, b: SonicVector): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

/**
 * Construye una señal de «🌊 ATLAS Resonancia» (12 joyas de todo el mundo con
 * textura y pulso sonoro afín a la canción de referencia, privilegiando otros países
 * y artistas poco difundidos, con anti-repetición estricta diaria).
 */
export async function buildAtlasResonanciaSignal(params: {
  videoId: string;
  title: string;
  channelName?: string;
  targetCount?: number;
}): Promise<AgeDjSignalResult | null> {
  const seedId = String(params.videoId || '').trim();
  const rawTitle = String(params.title || '').trim();
  const rawChannel = String(params.channelName || '').replace(/\s*-\s*Topic$/i, '').trim();
  const targetCount = params.targetCount ?? 12;
  if (!rawTitle && !rawChannel) return null;

  const seedHay = `${rawTitle} ${rawChannel}`;
  const seedCountry = inferTrackCountry(seedHay, []);
  const seedSonic = inferSonicVector(seedHay, []);
  const seedArtistToken = rawChannel.toLowerCase().split(/\s+/)[0] || '';
  const expertBridge = findExpertBridgesForTrack(rawTitle, rawChannel);
  const bridgeTerms = expertBridge ? expertBridge.bridges.slice(0, 3).join(' ') : '';
  const semQuery = `${rawTitle} ${rawChannel} ${bridgeTerms}`.trim().slice(0, 240);

  // 1) En paralelo: seed 18D + bóveda Música Oro + bóveda Diamante + vecinos semánticos pgvector
  const [seedRowRes, vaultRes, diamondRes, vecHits] = await Promise.all([
    seedId
      ? supabase
          .from('youapp_index')
          .select('tags')
          .eq('video_id', seedId)
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from('youapp_index')
      .select('video_id,title,creator_name,duration_seconds,thumbnail_url,tags,views')
      .contains('tags', ['musica-oro'])
      .eq('embeddable', true)
      .limit(1200),
    supabase
      .from('youapp_index')
      .select('video_id,title,creator_name,duration_seconds,thumbnail_url,tags,views')
      .contains('tags', ['indice:diamante'])
      .eq('embeddable', true)
      .order('views', { ascending: false, nullsFirst: false })
      .limit(600),
    searchAtlasSemanticVectors(semQuery, 30).catch(() => [])
  ]);

  // Extraer dimensiones 18D reales de la canción semilla (puentes culturales, mood, energía, textura, tema)
  const seedTags: string[] = Array.isArray((seedRowRes as any)?.data?.tags) ? (seedRowRes as any).data.tags : [];
  const seedBridges = new Set(
    seedTags.filter((t) => t.startsWith('puente:')).map((t) => t.slice(7))
  );
  const seedEntity = seedTags.find((t) => t.startsWith('entidad:'))?.slice(8) || '';
  const seedMood = seedTags.find((t) => t.startsWith('mood:')) || '';
  const seedTexture = seedTags.find((t) => t.startsWith('textura:')) || '';
  const seedTema = seedTags.find((t) => t.startsWith('tema:')) || '';
  const seedEnergyTag = seedTags.find((t) => /^energia:[1-5]$/.test(t));
  const seedEnergy = seedEnergyTag ? Number(seedEnergyTag.split(':')[1]) : null;

  const vecSimById = new Map<string, number>();
  for (const v of vecHits) {
    if (v?.video_id) vecSimById.set(String(v.video_id), Number(v.similarity || 0.7));
  }

  const rawRows = [
    ...(Array.isArray(diamondRes.data) ? diamondRes.data : []),
    ...(Array.isArray(vaultRes.data) ? vaultRes.data : [])
  ];
  // Unir también los hits de pgvector que pudieran no estar en musica-oro/diamante
  const mergedById = new Map<string, any>();
  for (const r of rawRows) {
    if (r?.video_id && !mergedById.has(String(r.video_id))) mergedById.set(String(r.video_id), r);
  }
  for (const v of vecHits) {
    if (v?.video_id && !mergedById.has(String(v.video_id))) {
      mergedById.set(String(v.video_id), {
        video_id: v.video_id,
        title: v.title,
        creator_name: v.creator_name,
        duration_seconds: v.duration_seconds,
        thumbnail_url: v.thumbnail_url,
        tags: v.tags || [],
        views: v.views || 0
      });
    }
  }

  const todayServed = getTodayServedMusicState();

  const scored = Array.from(mergedById.values())
    .filter((r) => {
      const vid = String(r.video_id || '').trim();
      if (!vid || vid === seedId) return false;
      if (isNonMusicTalkOrInterview(String(r.title || ''), String(r.creator_name || ''))) return false;
      return true;
    })
    .map((r) => {
      const vid = String(r.video_id);
      const title = String(r.title || '');
      const creator = String(r.creator_name || '');
      const tags: string[] = Array.isArray(r.tags) ? r.tags : [];
      const dur = Number(r.duration_seconds || 260);
      const views = Number(r.views || 0);
      const country = inferTrackCountry(`${title} ${creator}`, tags);
      const sonic = inferSonicVector(`${title} ${creator}`, tags, dur);
      const acousticSim = cosineSimilarity(seedSonic, sonic);
      const semanticSim = vecSimById.get(vid) ?? 0.56;

      // Bono de Resonancia Cultural 18D (Puentes reales, Mood, Textura, Energía, Tema)
      let semantic18dBonus = 0;
      if (seedBridges.size > 0 || seedMood || seedTexture || seedTema || seedEnergy !== null) {
        const candEntity = tags.find((t) => t.startsWith('entidad:'))?.slice(8) || '';
        const candBridges = tags.filter((t) => t.startsWith('puente:')).map((t) => t.slice(7));
        const lowerHay = `${title} ${creator}`.toLowerCase();
        const directBridgeHit =
          (candEntity && seedBridges.has(candEntity)) ||
          (seedEntity && candBridges.includes(seedEntity)) ||
          candBridges.some((b) => seedBridges.has(b)) ||
          Array.from(seedBridges).some((b) => b.length >= 4 && lowerHay.includes(b.replace(/-/g, ' ')));
        if (directBridgeHit) semantic18dBonus += 0.18;
        if (seedMood && tags.includes(seedMood)) semantic18dBonus += 0.07;
        if (seedTexture && tags.includes(seedTexture)) semantic18dBonus += 0.06;
        if (seedTema && tags.includes(seedTema)) semantic18dBonus += 0.06;
        if (seedEnergy !== null) {
          const candETag = tags.find((t) => /^energia:[1-5]$/.test(t));
          if (candETag) {
            const diff = Math.abs(Number(candETag.split(':')[1]) - seedEnergy);
            if (diff <= 1) semantic18dBonus += 0.05;
          }
        }
      }

      // Privilegiar descubrimientos de OTROS países, OTROS artistas y joyas menos masivas
      const isDifferentArtist =
        !seedArtistToken || seedArtistToken.length < 3
          ? true
          : !`${title} ${creator}`.toLowerCase().includes(seedArtistToken);
      const crossCountryBonus = country !== seedCountry ? 0.08 : 0;
      const diffArtistBonus = isDifferentArtist ? 0.07 : -0.18;
      const hiddenGemBonus = views > 0 && views < 1_500_000 ? 0.05 : 0;
      const jitter = Math.random() * 0.025; // frescura sutil entre sesiones

      const resonance =
        acousticSim * 0.56 +
        semanticSim * 0.22 +
        semantic18dBonus +
        crossCountryBonus +
        diffArtistBonus +
        hiddenGemBonus +
        jitter;

      return {
        row: r,
        vid,
        title,
        creator,
        country,
        resonance,
        servedToday: isTrackServedToday(vid, title, todayServed, creator)
      };
    })
    .sort((a, b) => {
      // Anti-repetición estricta diaria primero
      if (a.servedToday !== b.servedToday) return a.servedToday ? 1 : -1;
      return b.resonance - a.resonance;
    });

  const deduped = dedupeSignalVideosByTrack(
    scored.map((s) => ({
      ...s,
      videoId: s.vid
    }))
  );

  // Máximo 1 tema por artista y diversidad de países (máx 3 por país para un viaje mundial real)
  const picked: typeof deduped = [];
  const seenCreators = new Set<string>();
  const countryCounts = new Map<string, number>();

  for (const item of deduped) {
    const ck = item.creator.toLowerCase().replace(/\s*-\s*topic$/i, '').trim();
    if (ck && seenCreators.has(ck)) continue;
    const cCnt = countryCounts.get(item.country) || 0;
    if (cCnt >= 3 && picked.length < targetCount) continue;
    if (ck) seenCreators.add(ck);
    countryCounts.set(item.country, cCnt + 1);
    picked.push(item);
    if (picked.length >= targetCount) break;
  }

  if (picked.length < 4) return null;

  const finalVideos: AtlasDraftSignal['videos'] = picked.map((p, idx) => ({
    videoId: p.vid,
    provider: 'youtube',
    title: p.title || 'Joya en Resonancia',
    channelName: p.creator || 'ATLAS Resonancia',
    thumbnailUrl: String(p.row.thumbnail_url || `https://i.ytimg.com/vi/${p.vid}/hqdefault.jpg`),
    durationSec: Math.max(90, Number(p.row.duration_seconds || 260)),
    role: idx === 0 ? 'opening' : idx === picked.length - 1 ? 'close' : 'explainer'
  }));

  recordTodayServedTracks(finalVideos);

  const countriesBridged = Array.from(new Set(picked.map((p) => p.country))).slice(0, 5);
  const artists = Array.from(
    new Set(finalVideos.map((v) => v.channelName.replace(/\s*-\s*Topic$/i, '').trim()).filter(Boolean))
  ).slice(0, 4);

  const shortSeed = (rawTitle || rawChannel).slice(0, 38);
  const signalTitle = `🌊 Resonancia · ${shortSeed}`;
  const subtitle = `${seedCountry} → ${countriesBridged.join(' · ')}`;

  const draftStub: AtlasDraftSignal = {
    id: `atlas-resonancia-${Date.now()}`,
    title: signalTitle,
    subtitle,
    topic: semQuery,
    style: 'musica',
    coverVideoId: finalVideos[0].videoId,
    videos: finalVideos,
    reservePool: []
  };

  const signal = convertAtlasDraftToCustomSignal(draftStub, signalTitle, {
    subtitle,
    visibility: 'public'
  });

  return {
    signal,
    artists,
    hiddenGem: artists[0] || shortSeed,
    curatorIntro: `ATLAS Resonancia conectó ${shortSeed} con joyas de ${countriesBridged.slice(0, 3).join(', ')}.`,
    eraLabel: 'ATLAS Resonancia',
    moodLabel: subtitle,
    videoCount: finalVideos.length
  };
}
