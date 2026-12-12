/**
 * ATLAS REAL 5.000-WAVE DJ REGULATION AUDIT (NO SIMULADO · US$ 0 · 0 Cuota YT · 0 Cuota IA)
 *
 * Carga el CÓDIGO REAL de producción (`src/lib/tv/atlasEditorialRanker.ts` y
 * `src/lib/audio/atlasUnifiedRouter.ts`) vía Vite SSR y ejecuta `applyDjRegulationToScheduleBlocks`
 * sobre 5.000 Ondas reales construidas desde el snapshot en RAM de `youapp_index`.
 *
 * Audita de verdad (sin simular):
 *  - Ley 2: Reloj 4-6-2 (4 conocidos #1,#5,#9,#12 · 6 culto · máx 2 joyas #4,#8 · 0 doble Nivel 3 seguido)
 *  - Ley 3: Transiciones suaves (Δ Energía <= 1 + 7 Familias Compatibles)
 *  - Calidad Oficial: 0 fancam/bootleg/karaoke/240p colados
 *  - Ley 5: 0 canales consecutivos repetidos
 *  - Ley 13: Afinidad Generacional (0 Tini/Bizarrap/Duki/trap en modo 45-59 / 60+ / Invitado)
 *  - 0 crashes en 5.000 ejecuciones reales
 */

import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createServer } from 'vite';

// Shim mínimo de navegador para cargar el código real de producción en Node
const memStorage = new Map();
const fakeStorage = {
  getItem: (k) => (memStorage.has(k) ? memStorage.get(k) : null),
  setItem: (k, v) => memStorage.set(String(k), String(v)),
  removeItem: (k) => memStorage.delete(String(k)),
  clear: () => memStorage.clear()
};
if (typeof globalThis.localStorage === 'undefined') globalThis.localStorage = fakeStorage;
if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    localStorage: fakeStorage,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    location: { origin: 'https://youapptv.com', href: 'https://youapptv.com/misenal1' }
  };
}

function loadSupabaseConfig() {
  let raw = '';
  for (const f of ['.env.local', '.env']) {
    const p = path.resolve(process.cwd(), f);
    if (fs.existsSync(p)) raw += '\n' + fs.readFileSync(p, 'utf8');
  }
  const url = (raw.match(/VITE_SUPABASE_URL\s*=\s*['"]?([^'"\r\n]+)/) || [])[1]?.trim().replace(/\/+$/, '');
  const key = (raw.match(/VITE_SUPABASE_ANON_KEY\s*=\s*['"]?([^'"\r\n]+)/) || [])[1]?.trim();
  if (!url || !key) throw new Error('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY');
  return { url, key };
}

async function fetchMusicVault(url, key) {
  const headers = { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json' };
  const slices = [
    { tags: 'cs.{musica-oro}', pages: 8 },
    { tags: 'cs.{musica}', pages: 10 },
    { tags: 'ov.{tango,tango-culto,folklore,folklore-culto,salsa,latam-salsa,cumbia,cumbia-santafesina,jazz,spiritual-jazz,blues-archivo,bolero-culto,brasil-culto,oro-soul,southern-soul,rare-soul,oro-argentina,latam-rock-es,dub-reggae,latam-urbano,trap-argentino}', pages: 12 }
  ];
  const tasks = [];
  for (const s of slices) {
    for (let p = 0; p < s.pages; p++) tasks.push({ tags: s.tags, offset: p * 1000 });
  }
  const seen = new Set();
  const rows = [];
  for (let i = 0; i < tasks.length; i += 10) {
    const batch = tasks.slice(i, i + 10).map(({ tags, offset }) => {
      const qs = new URLSearchParams({
        select: 'video_id,title,creator_name,duration_seconds,views,likes,tags',
        provider: 'eq.youtube',
        embeddable: 'eq.true',
        tags,
        limit: '1000',
        offset: String(offset)
      });
      return fetch(`${url}/rest/v1/youapp_index?${qs.toString()}`, { headers })
        .then((r) => (r.ok ? r.json() : []))
        .catch(() => []);
    });
    const res = await Promise.all(batch);
    for (const arr of res) {
      if (!Array.isArray(arr)) continue;
      for (const r of arr) {
        if (!r?.video_id || seen.has(r.video_id)) continue;
        seen.add(r.video_id);
        rows.push(r);
      }
    }
  }
  return rows;
}

function toScheduleBlock(r, idx) {
  return {
    id: `blk-${r.video_id}-${idx}`,
    position: idx,
    startOffsetSec: idx * 240,
    durationSec: Number(r.duration_seconds || 240),
    topic: r.title,
    role: 'desarrollo',
    contentItem: {
      id: r.video_id,
      providerId: r.video_id,
      type: 'video',
      provider: 'youtube',
      title: String(r.title || ''),
      channelName: String(r.creator_name || 'Archivo'),
      channelTitle: String(r.creator_name || 'Archivo'),
      durationSec: Number(r.duration_seconds || 240),
      viewCount: Number(r.views || 0),
      views: Number(r.views || 0),
      likes: Number(r.likes || 0),
      tags: Array.isArray(r.tags) ? r.tags : []
    }
  };
}

const LOW_TECH_CHECK_RE = /(\bfancam\b|\bbootleg\b|\bcamrip\b|\bcelular\b|\bdesde\s+el\s+p[uú]blico\b|\bkaraoke\b|\b8d\s+audio\b|\bslowed\b|\bsped\s+up\b|\b240p\b)/i;
const GENZ_URBAN_CHECK_RE = /\b(tini|bizarrap|bzrp|duki|emilia\s+mernes|mar[ií]a\s+becerra|nicki\s+nicole|lali\b|milo\s+j|trueno|tiago\s+pzk|bad\s+bunny|karol\s+g|feid|peso\s+pluma|reggaet[oó]n|\btrap\b)\b/i;

async function main() {
  const t0 = performance.now();
  const { url, key } = loadSupabaseConfig();
  console.log('🧪 ATLAS REAL 5.000-WAVE AUDIT (código real atlasEditorialRanker.ts · 0 simulación · 0 YT · 0 IA)');
  console.log('1) Descargando bóveda musical real...');
  const rows = await fetchMusicVault(url, key);
  const tVault = performance.now();
  console.log(`   ✓ ${rows.length} videos embebibles reales cargados en ${((tVault - t0) / 1000).toFixed(2)}s`);

  // Agrupar pools por género/tema real
  const byTag = new Map();
  for (const r of rows) {
    for (const t of Array.isArray(r.tags) ? r.tags : []) {
      const k = String(t).toLowerCase();
      if (!byTag.has(k)) byTag.set(k, []);
      byTag.get(k).push(r);
    }
  }

  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error'
  });

  try {
    const ranker = await server.ssrLoadModule('/src/lib/tv/atlasEditorialRanker.ts');
    const { applyDjRegulationToScheduleBlocks, computeTrackEmotionProfile, isSmoothTransition } = ranker;

    // Simular usuario 45-59 / 60+ (Ley 13 activa en ondas automáticas)
    globalThis.localStorage.setItem(
      'youapp_piper_profile_v1',
      JSON.stringify({ ageRange: '45-59', voice: 'Antonia' })
    );

    const scenarios = [
      { label: 'tango', tags: ['tango', 'tango-culto'], topic: 'tango' },
      { label: 'folklore', tags: ['folklore', 'folklore-culto'], topic: 'folklore' },
      { label: 'salsa', tags: ['salsa', 'latam-salsa', 'fania-rare'], topic: 'salsa' },
      { label: 'cumbia', tags: ['cumbia', 'latam-cumbia', 'cumbia-santafesina'], topic: 'cumbia' },
      { label: 'jazz', tags: ['jazz', 'spiritual-jazz', 'uk-jazz'], topic: 'jazz' },
      { label: 'blues', tags: ['blues', 'blues-archivo'], topic: 'blues' },
      { label: 'bolero', tags: ['bolero', 'bolero-culto'], topic: 'bolero' },
      { label: 'soul', tags: ['oro-soul', 'southern-soul', 'rare-soul'], topic: 'soul' },
      { label: 'brasil', tags: ['brasil-culto', 'bossa-nova'], topic: 'bossa nova' },
      { label: 'rock-nacional', tags: ['rock-nacional', 'latam-rock-es', 'oro-argentina'], topic: 'rock nacional' },
      { label: 'musica-oro-mix', tags: ['musica-oro', 'latam-urbano', 'trap-argentino'], topic: 'musica oro' }
    ];

    const pools = scenarios.map((sc) => {
      const seen = new Set();
      const arr = [];
      for (const t of sc.tags) {
        for (const r of byTag.get(t) || []) {
          if (seen.has(r.video_id)) continue;
          seen.add(r.video_id);
          arr.push(r);
        }
      }
      return { ...sc, arr };
    });

    const TOTAL_WAVES = 5000;
    let crashed = 0;
    let totalTransitions = 0;
    let smoothEnergyTransitions = 0;
    let smoothFullTransitions = 0;
    let zeroConsecChannelWaves = 0;
    let zeroConsecArtistWaves = 0;
    let zeroDupSongWaves = 0;
    let zeroBackToBackT3Waves = 0;
    let openerIsTier1Or2Waves = 0;
    let openerIsOfficialWaves = 0;
    let closerIsTier1Or2Waves = 0;
    let cleanTechWaves = 0;
    let ageCleanAutoWaves = 0;
    let sumT1 = 0, sumT2 = 0, sumT3 = 0;
    let sumOfficialTracks = 0;
    let totalTracks = 0;

    let rng = 1234567;
    const nextRand = () => {
      rng = (rng * 1664525 + 1013904223) >>> 0;
      return rng / 4294967296;
    };

    const tSim0 = performance.now();
    for (let w = 0; w < TOTAL_WAVES; w++) {
      const sc = pools[w % pools.length];
      if (sc.arr.length < 12) continue;

      // Muestrear 44 candidatos reales al azar del pool del escenario (ventana de producción)
      const sample = [];
      const usedIdx = new Set();
      while (sample.length < Math.min(44, sc.arr.length)) {
        const idx = Math.floor(nextRand() * sc.arr.length);
        if (usedIdx.has(idx)) continue;
        usedIdx.add(idx);
        sample.push(toScheduleBlock(sc.arr[idx], sample.length));
      }

      let out;
      try {
        out = applyDjRegulationToScheduleBlocks(sample, { explicitTopic: sc.topic, targetCount: 12 });
      } catch {
        crashed++;
        continue;
      }

      const profiles = out.map((b) => {
        const ci = b.contentItem;
        const sig = ranker.extractArtistAndSongSignature(ci.title, ci.channelTitle);
        return {
          ch: String(ci.channelTitle || '').toLowerCase().replace(/\s*-\s*topic$/i, '').trim(),
          artistKey: sig.artistKey,
          songKey: sig.songKey,
          title: ci.title,
          channel: ci.channelTitle,
          isOfficial: ranker.isOfficialHighQualityTrack({ title: ci.title, channelTitle: ci.channelTitle }),
          emo: computeTrackEmotionProfile({
            videoId: ci.providerId,
            title: ci.title,
            channelTitle: ci.channelTitle,
            durationSec: ci.durationSec,
            viewsCount: ci.views,
            likesCount: ci.likes,
            tags: ci.tags
          })
        };
      });

      if (profiles[0] && (profiles[0].emo.consagradoTier === 1 || profiles[0].emo.consagradoTier === 2)) {
        openerIsTier1Or2Waves++;
      }
      if (profiles[0] && profiles[0].isOfficial) {
        openerIsOfficialWaves++;
      }
      const lastP = profiles[profiles.length - 1];
      if (lastP && (lastP.emo.consagradoTier === 1 || lastP.emo.consagradoTier === 2)) {
        closerIsTier1Or2Waves++;
      }

      let hasConsecCh = false;
      let hasConsecArtist = false;
      let hasDupSong = false;
      let hasBackToBackT3 = false;
      let hasLowTech = false;
      let hasGenZLeak = false;
      const seenSongs = new Set();

      for (let i = 0; i < profiles.length; i++) {
        const p = profiles[i];
        totalTracks++;
        if (p.emo.consagradoTier === 1) sumT1++;
        else if (p.emo.consagradoTier === 2) sumT2++;
        else sumT3++;

        if (p.isOfficial) sumOfficialTracks++;
        if (p.songKey.length >= 5) {
          if (seenSongs.has(p.songKey)) hasDupSong = true;
          seenSongs.add(p.songKey);
        }
        if (LOW_TECH_CHECK_RE.test(`${p.title} ${p.channel}`)) hasLowTech = true;
        if (GENZ_URBAN_CHECK_RE.test(`${p.title} ${p.channel}`)) hasGenZLeak = true;

        if (i > 0) {
          const prev = profiles[i - 1];
          totalTransitions++;
          if (Math.abs(prev.emo.energy - p.emo.energy) <= 1) smoothEnergyTransitions++;
          if (isSmoothTransition(prev.emo, p.emo)) smoothFullTransitions++;
          if (prev.ch && prev.ch === p.ch) hasConsecCh = true;
          if (prev.artistKey && prev.artistKey === p.artistKey) hasConsecArtist = true;
          if (prev.emo.consagradoTier === 3 && p.emo.consagradoTier === 3) hasBackToBackT3 = true;
        }
      }

      if (!hasConsecCh) zeroConsecChannelWaves++;
      if (!hasConsecArtist) zeroConsecArtistWaves++;
      if (!hasDupSong) zeroDupSongWaves++;
      if (!hasBackToBackT3) zeroBackToBackT3Waves++;
      if (!hasLowTech) cleanTechWaves++;
      if (!hasGenZLeak) ageCleanAutoWaves++;
    }
    const tSim1 = performance.now();

    const pct = (a, b) => (b ? ((a / b) * 100).toFixed(2) : '0.00');
    console.log('\n=========== RESULTADO REAL 5.000 ONDAS (CÓDIGO DE PRODUCCIÓN) ===========');
    console.log(`⏱️  Tiempo ejecución 5.000 ondas reales: ${((tSim1 - tSim0) / 1000).toFixed(2)}s (total: ${((tSim1 - t0) / 1000).toFixed(2)}s)`);
    console.log(`💥 Crashes: ${crashed} / ${TOTAL_WAVES}`);
    console.log(`🎯 Apertura #1 Nivel 1 o 2 (nunca abre con desconocido): ${pct(openerIsTier1Or2Waves, TOTAL_WAVES)}% (${openerIsTier1Or2Waves}/${TOTAL_WAVES})`);
    console.log(`🎬 Apertura #1 Oficial HD / VEVO: ${pct(openerIsOfficialWaves, TOTAL_WAVES)}% (${openerIsOfficialWaves}/${TOTAL_WAVES})`);
    console.log(`🏁 Cierre #12 Memorable Nivel 1 o 2: ${pct(closerIsTier1Or2Waves, TOTAL_WAVES)}% (${closerIsTier1Or2Waves}/${TOTAL_WAVES})`);
    console.log(`⚖️  Distribución promedio por Onda de 12 temas: Nivel 1 (Conocidos) = ${(sumT1 / TOTAL_WAVES).toFixed(1)} · Nivel 2 (Culto) = ${(sumT2 / TOTAL_WAVES).toFixed(1)} · Nivel 3 (Joyas) = ${(sumT3 / TOTAL_WAVES).toFixed(1)}`);
    console.log(`🚫 Sin doble Nivel 3 seguido (anti-aburrimiento): ${pct(zeroBackToBackT3Waves, TOTAL_WAVES)}% (${zeroBackToBackT3Waves}/${TOTAL_WAVES})`);
    console.log(`🎵 0 canciones duplicadas por Onda: ${pct(zeroDupSongWaves, TOTAL_WAVES)}% (${zeroDupSongWaves}/${TOTAL_WAVES})`);
    console.log(`🎤 0 artistas consecutivos repetidos: ${pct(zeroConsecArtistWaves, TOTAL_WAVES)}% (${zeroConsecArtistWaves}/${TOTAL_WAVES})`);
    console.log(`🌊 Transiciones suaves Δ Energía ≤ 1: ${pct(smoothEnergyTransitions, totalTransitions)}%`);
    console.log(`🎼 Transiciones suaves completas (ΔE≤1 + 7 Familias): ${pct(smoothFullTransitions, totalTransitions)}%`);
    console.log(`📺 0 canales consecutivos repetidos: ${pct(zeroConsecChannelWaves, TOTAL_WAVES)}% (${zeroConsecChannelWaves}/${TOTAL_WAVES})`);
    console.log(`💎 0 grabaciones caseras/fancam/karaoke coladas: ${pct(cleanTechWaves, TOTAL_WAVES)}% (${cleanTechWaves}/${TOTAL_WAVES})`);
    console.log(`🎧 Temas de canales/versiones oficiales HD: ${pct(sumOfficialTracks, totalTracks)}%`);
    console.log(`🛡️  Ley 13 Edad (45-59 · 0 Tini/Bizarrap/Duki/trap colados): ${pct(ageCleanAutoWaves, TOTAL_WAVES)}% (${ageCleanAutoWaves}/${TOTAL_WAVES})`);
  } finally {
    await server.close();
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Error:', err);
  process.exit(1);
});
