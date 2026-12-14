/**
 * ATLAS REAL BEHAVIORAL CONTRACT SMOKE (US$ 0 · 0 Cuota YT · 0 Cuota IA)
 *
 * Verifica en código REAL de producción (vía Vite SSR):
 *  1. 0 repeticiones entre 2 ondas consecutivas de Rokola (`prioritizeBest: true`).
 *  2. Pureza de género Soul & Funk: 0 intrusos de rock/metal (Guns N' Roses, Metallica, RHCP).
 *  3. Últimas Noticias curadas: >= 6 clips reales y 0 directos programados (`DIRECTO |` / `24/7`).
 */

import assert from 'node:assert/strict';
import { createServer } from 'vite';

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
    location: { origin: 'https://youapptv.com', href: 'https://youapptv.com/' }
  };
}

const ROCK_INTRUDER_RE = /\b(guns\s*n['’]?\s*roses|metallica|red\s+hot\s+chili\s+peppers|ac\/dc|nirvana|iron\s+maiden)\b/i;
const DIRECTO_RE = /(?:^|[\s|🔴⚡🌍🚨🟡🟢•\-–—])(?:directo\b|en directo\b|24\/7|transmisi[oó]n en vivo|se[nñ]al en vivo)/i;

async function main() {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error'
  });

  try {
    const djMod = await server.ssrLoadModule('/src/lib/tv/atlasMusicDjEngine.ts');
    const newsMod = await server.ssrLoadModule('/src/lib/tv/atlasNewsCuratorEngine.ts');

    // 1) 2 ondas consecutivas de Soul en modo Rokola (prioritizeBest: true)
    const w1 = await djMod.buildExquisiteHiddenGemsSignal(12, 'soul', { prioritizeBest: true });
    const w2 = await djMod.buildExquisiteHiddenGemsSignal(12, 'soul', { prioritizeBest: true });

    assert.ok(w1?.signal?.schedule?.length >= 8, 'Onda 1 de Soul devolvió menos de 8 temas');
    assert.ok(w2?.signal?.schedule?.length >= 8, 'Onda 2 de Soul devolvió menos de 8 temas');

    const ids1 = w1.signal.schedule.map((b) => String(b?.contentItem?.providerId || b?.contentItem?.id || ''));
    const ids2 = w2.signal.schedule.map((b) => String(b?.contentItem?.providerId || b?.contentItem?.id || ''));
    const overlap = ids2.filter((id) => id && ids1.includes(id));
    assert.equal(overlap.length, 0, `Se repitieron ${overlap.length} temas entre Onda 1 y Onda 2: ${overlap.join(', ')}`);

    // 2) Pureza de género Soul (0 rock/metal colados)
    for (const blk of [...w1.signal.schedule, ...w2.signal.schedule]) {
      const title = String(blk?.contentItem?.title || '');
      assert.ok(!ROCK_INTRUDER_RE.test(title), `Intruso de rock/metal en Soul: "${title}"`);
    }

    // 3) Últimas Noticias: >= 6 clips reales y 0 directos programados
    const news = await newsMod.buildCuratedNewsSignal({
      countryCode: 'AR',
      countryName: 'Argentina',
      section: 'all',
      targetCount: 12,
      allowStaleFallback: true
    });
    assert.ok(news?.signal?.schedule?.length >= 6, 'Noticiero ATLAS devolvió menos de 6 clips');
    for (const blk of news.signal.schedule) {
      const title = String(blk?.contentItem?.title || '');
      assert.ok(!DIRECTO_RE.test(title), `Se coló un DIRECTO/24h en Últimas Noticias: "${title}"`);
    }

    console.log(
      `✅ Smoke real OK: 0 repeticiones entre ondas Soul (${ids1.length}+${ids2.length}), 0 intrusos rock, Noticias=${news.signal.schedule.length} clips (0 directos).`
    );
  } finally {
    await server.close();
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ FALLÓ ATLAS WAVE CONTRACT SMOKE:', err?.message || err);
  process.exit(1);
});
