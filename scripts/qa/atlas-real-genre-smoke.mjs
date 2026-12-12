/**
 * ATLAS REAL PRODUCTION GENRE SMOKE TEST (NO SIMULADO · US$ 0 · 0 Cuota YT · 0 Cuota IA)
 *
 * Carga el módulo REAL de producción `src/lib/tv/atlasMusicDjEngine.ts` mediante Vite SSR
 * y ejecuta la función REAL `buildExquisiteHiddenGemsSignal(12, genre)` para los 8 géneros clave:
 *   tango, cumbia, salsa, folklore, jazz, blues, bolero, rock nacional.
 *
 * Falla al instante (exit 1) si:
 *  1. Ocurre cualquier ReferenceError o excepción dentro de `fetchHiddenGemsFromVault`.
 *  2. Cae en el fallback genérico "💎 Joyas Ocultas · DJ Exquisito".
 *  3. Devuelve menos de 6 temas reales de la bóveda para ese género.
 */

import assert from 'node:assert/strict';
import { createServer } from 'vite';

// Shim mínimo de navegador para ejecutar el código real de producción en Node
const memStorage = new Map();
const fakeStorage = {
  getItem: (k) => (memStorage.has(k) ? memStorage.get(k) : null),
  setItem: (k, v) => memStorage.set(String(k), String(v)),
  removeItem: (k) => memStorage.delete(String(k)),
  clear: () => memStorage.clear()
};
if (typeof globalThis.localStorage === 'undefined') {
  globalThis.localStorage = fakeStorage;
}
if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    localStorage: fakeStorage,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    location: { origin: 'https://youapptv.com', href: 'https://youapptv.com/misenal1' }
  };
}

// Garantizar 0 llamadas a YouTube / corsproxy durante el test (100% bóveda real Supabase)
const origFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input?.url || '';
  if (/youtube\.com|youtu\.be|corsproxy\.io|piped|invidious/i.test(url)) {
    throw new Error(`FORBIDDEN_EXTERNAL_CALL_IN_VAULT_TEST: ${url}`);
  }
  return origFetch(input, init);
};

const GENRE_CASES = [
  { genre: 'tango', expectTitleRe: /tango/i },
  { genre: 'cumbia', expectTitleRe: /cumbia/i },
  { genre: 'salsa', expectTitleRe: /salsa/i },
  { genre: 'folklore', expectTitleRe: /folklore/i },
  { genre: 'jazz', expectTitleRe: /jazz/i },
  { genre: 'blues', expectTitleRe: /blues/i },
  { genre: 'bolero', expectTitleRe: /bolero/i },
  { genre: 'rock nacional', expectTitleRe: /rock/i }
];

async function main() {
  const capturedVaultErrors = [];
  const origWarn = console.warn.bind(console);
  console.warn = (...args) => {
    const line = args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : String(a))).join(' ');
    if (line.includes('fetchHiddenGemsFromVault error')) {
      capturedVaultErrors.push(line);
    }
    origWarn(...args);
  };

  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error'
  });

  try {
    const mod = await server.ssrLoadModule('/src/lib/tv/atlasMusicDjEngine.ts');
    assert.equal(typeof mod.buildExquisiteHiddenGemsSignal, 'function', 'buildExquisiteHiddenGemsSignal debe existir');

    console.log('🧪 ATLAS REAL PRODUCTION GENRE TEST (código real, 0 simulación, 0 YT, 0 IA)');
    const results = await Promise.all(
      GENRE_CASES.map(async (tc) => {
        const res = await mod.buildExquisiteHiddenGemsSignal(12, tc.genre);
        return { tc, res };
      })
    );

    assert.equal(
      capturedVaultErrors.length,
      0,
      `Se detectaron errores internos en fetchHiddenGemsFromVault:\n${capturedVaultErrors.join('\n')}`
    );

    for (const { tc, res } of results) {
      assert.ok(res && res.signal, `FALLÓ "${tc.genre}": buildExquisiteHiddenGemsSignal devolvió null`);
      const name = String(res.signal.name || '');
      const count = Array.isArray(res.signal.schedule) ? res.signal.schedule.length : 0;
      const firstTitle = String(res.signal.schedule?.[0]?.contentItem?.title || '');

      assert.ok(
        !/Joyas Ocultas · DJ Exquisito/i.test(name),
        `FALLÓ "${tc.genre}": cayó al fallback genérico "${name}" (primer tema: ${firstTitle})`
      );
      assert.match(
        name,
        tc.expectTitleRe,
        `FALLÓ "${tc.genre}": título "${name}" no corresponde al género pedido`
      );
      assert.ok(count >= 6, `FALLÓ "${tc.genre}": solo devolvió ${count} temas (mínimo 6)`);

      console.log(`  ✅ ${tc.genre.padEnd(14)} -> ${name} (${count} temas) · #1: ${firstTitle.slice(0, 62)}`);
    }

    console.log(`\n✨ 8/8 GÉNEROS REALES VERIFICADOS EN CÓDIGO DE PRODUCCIÓN (0 errores, 0 fallbacks).`);
  } finally {
    await server.close();
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ FALLÓ ATLAS REAL PRODUCTION GENRE TEST:', err?.message || err);
  process.exit(1);
});
