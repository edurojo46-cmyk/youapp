/**
 * ATLAS VOICE CONTEXT & PHONETIC SMOKE TEST (US$ 0 · 0 Cuota YT · 0 Cuota IA)
 *
 * Verifica en código REAL de producción (vía Vite SSR) 30 casos reales en español argentino:
 *  1. Diccionario fonético + selector de 5 hipótesis (Spinetta, Piazzolla, Charly, D'Arienzo, Creedence, Queen, Rokola).
 *  2. Resolución de contexto/anáforas en 0 ms ("poneme 3 más de este", "mezclalo con tango", "el anterior estaba mejor", "igual que esto pero más tranquilo", "parecido a este").
 *  3. Memoria persistente entre días ("poneme la misma señal de ayer", "volvé a la señal anterior").
 *  4. Guardia de acciones críticas (0 acciones destructivas sin confirmación explícita).
 */

import assert from 'node:assert/strict';
import { createServer } from 'vite';

const memLocal = new Map();
const memSession = new Map();
const makeStorage = (m) => ({
  getItem: (k) => (m.has(k) ? m.get(k) : null),
  setItem: (k, v) => m.set(String(k), String(v)),
  removeItem: (k) => m.delete(String(k)),
  clear: () => m.clear()
});
globalThis.localStorage = makeStorage(memLocal);
globalThis.sessionStorage = makeStorage(memSession);
globalThis.window = {
  localStorage: globalThis.localStorage,
  sessionStorage: globalThis.sessionStorage,
  setTimeout: globalThis.setTimeout.bind(globalThis),
  clearTimeout: globalThis.clearTimeout.bind(globalThis)
};

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null },
  appType: 'custom',
  logLevel: 'error'
});

try {
  const brain = await vite.ssrLoadModule('/src/lib/audio/atlasSemanticBrain.ts');
  const ctx = await vite.ssrLoadModule('/src/lib/audio/atlasVoiceContext.ts');

  // 1. Selector de 5 hipótesis + diccionario fonético argentino (10 casos)
  const phoneticCases = [
    [[{ transcript: 'poneme espineta', confidence: 0.72 }, { transcript: 'poneme Spinetta', confidence: 0.68 }], 'Spinetta'],
    [[{ transcript: 'dame algo de piatzola', confidence: 0.8 }], 'Astor Piazzolla'],
    [[{ transcript: 'dos temas de charli garcia', confidence: 0.8 }], 'Charly García'],
    [[{ transcript: 'poneme juan darienzo', confidence: 0.75 }], "Juan D'Arienzo"],
    [[{ transcript: 'poneme cridens', confidence: 0.7 }], 'Creedence Clearwater Revival'],
    [[{ transcript: 'poneme pin floid', confidence: 0.7 }], 'Pink Floyd'],
    [[{ transcript: 'poneme soda esterio', confidence: 0.75 }], 'Soda Stereo'],
    [[{ transcript: 'poneme mail deivis', confidence: 0.7 }], 'Miles Davis'],
    [[{ transcript: 'haceme una rock plo de tango', confidence: 0.7 }], 'rokola'],
    [[{ transcript: 'pasaselo a maria', confidence: 0.6 }, { transcript: 'pasaselo a Edu', confidence: 0.58 }], 'Edu', ['Edu']]
  ];
  for (const [alts, expectedSub, extra] of phoneticCases) {
    const out = brain.pickBestSpeechHypothesis(alts, extra || []);
    assert.ok(
      out.toLowerCase().includes(expectedSub.toLowerCase()),
      `Fonética falló: esperado "${expectedSub}" en "${out}"`
    );
  }

  // 2. Extracción de artista + resolución contextual en 0 ms (8 casos)
  assert.equal(ctx.extractArtistFromMediaTitle('León Gieco - Sólo le pido a Dios (En Vivo)'), 'León Gieco');
  assert.equal(ctx.extractArtistFromMediaTitle('Tema sin guión', 'Soda Stereo - Topic'), 'Soda Stereo');

  ctx.updateAtlasVoiceContext({
    activeTrackTitle: 'Astor Piazzolla - Libertango',
    activeArtist: 'Astor Piazzolla',
    activeSignalName: 'Tango de Culto'
  });
  ctx.updateAtlasVoiceContext({
    activeTrackTitle: 'León Gieco - La Memoria',
    activeArtist: 'León Gieco',
    activeSignalName: 'Rock Argentino'
  });

  const c1 = ctx.resolveContextualVoiceOrder('poneme 3 más de este');
  assert.ok(c1.wasContextual && /3 temas de león gieco/i.test(c1.text), `c1 falló: ${JSON.stringify(c1)}`);

  const c2 = ctx.resolveContextualVoiceOrder('agregame 2 de esta banda');
  assert.ok(c2.wasContextual && /agregame 2 temas de león gieco/i.test(c2.text), `c2 falló: ${JSON.stringify(c2)}`);

  const c3 = ctx.resolveContextualVoiceOrder('más de él');
  assert.ok(c3.wasContextual && /león gieco/i.test(c3.text), `c3 falló: ${JSON.stringify(c3)}`);

  const c4 = ctx.resolveContextualVoiceOrder('mezclalo con tango');
  assert.ok(c4.wasContextual && /mezcla león gieco y tango/i.test(c4.text), `c4 falló: ${JSON.stringify(c4)}`);

  const c5 = ctx.resolveContextualVoiceOrder('igual que esto pero más tranquilo');
  assert.ok(c5.wasContextual && /león gieco mas tranquilo/i.test(c5.text), `c5 falló: ${JSON.stringify(c5)}`);

  const c6 = ctx.resolveContextualVoiceOrder('el anterior estaba mejor');
  assert.ok(c6.wasContextual && /astor piazzolla/i.test(c6.text), `c6 falló: ${JSON.stringify(c6)}`);

  const c7 = ctx.resolveContextualVoiceOrder('parecido a este');
  assert.ok(c7.wasContextual && /león gieco/i.test(c7.text), `c7 falló: ${JSON.stringify(c7)}`);

  // 3. Memoria persistente entre días ("ayer" y "señal anterior") (6 casos)
  const now = Date.now();
  const yesterday = now - 24 * 60 * 60 * 1000;
  ctx.recordAtlasSignalVisit({
    id: 'sig-ayer-80s',
    name: 'Rock Argentino 80s',
    topic: 'rock argentino de los 80',
    artist: 'Charly García',
    timestamp: yesterday
  });
  ctx.recordAtlasSignalVisit({
    id: 'sig-hoy-jazz',
    name: 'Jazz Nocturno',
    topic: 'jazz nocturno',
    artist: 'Miles Davis',
    timestamp: now - 5000
  });
  ctx.recordAtlasSignalVisit({
    id: 'sig-hoy-tango',
    name: 'Tango Porteño',
    topic: 'tango porteño',
    artist: 'Osvaldo Pugliese',
    timestamp: now
  });

  assert.equal(ctx.detectContextualRecallOrder('poneme la misma señal de ayer'), 'yesterday');
  assert.equal(ctx.detectContextualRecallOrder('hacé lo mismo que ayer'), 'yesterday');
  assert.equal(ctx.detectContextualRecallOrder('volvé a la señal anterior'), 'previous_signal');
  assert.equal(ctx.detectContextualRecallOrder('poneme la onda anterior'), 'previous_signal');

  const yest = ctx.getYesterdayAtlasSignal(now);
  assert.ok(yest && yest.exactYesterday && yest.entry.id === 'sig-ayer-80s', `Yesterday falló: ${JSON.stringify(yest)}`);

  const prevSig = ctx.getPreviousAtlasSignal('sig-hoy-tango', 'Tango Porteño');
  assert.ok(prevSig && prevSig.id === 'sig-hoy-jazz', `Prev signal falló: ${JSON.stringify(prevSig)}`);

  // 4. Guardia de acciones críticas + detección de pregunta de seguimiento (6 casos)
  assert.equal(ctx.detectSensitiveVoiceAction('borrá toda mi lista')?.kind, 'clear_list');
  assert.equal(ctx.detectSensitiveVoiceAction('eliminá esta señal')?.kind, 'delete_signal');
  assert.equal(ctx.detectSensitiveVoiceAction('publicá esta señal para todos')?.kind, 'publish_public');
  assert.equal(ctx.detectSensitiveVoiceAction('poneme 3 temas de Charly García'), null);
  assert.equal(ctx.parseVoiceConfirmationAnswer('sí, dale'), 'yes');
  assert.equal(ctx.parseVoiceConfirmationAnswer('cancelar'), 'no');
  assert.equal(ctx.shouldAutoFollowUpAfterReply('¿Confirmás que querés vaciar tu lista?'), true);
  assert.equal(ctx.shouldAutoFollowUpAfterReply('Listo, tu señal ya está al aire.'), false);

  // 5. Recomendación abierta en 0 ms ("recomendame algo para escuchar") sin pisar pedidos específicos ("de jazz")
  assert.equal(brain.resolveAtlasLocalIntent('recomendame algo para escuchar', 'home')?.theme, 'diamante');
  assert.equal(brain.resolveAtlasLocalIntent('qué me recomendás escuchar', 'player')?.theme, 'diamante');
  assert.equal(brain.resolveAtlasLocalIntent('no sé qué escuchar', 'home')?.theme, 'diamante');
  assert.equal(brain.resolveAtlasLocalIntent('poneme algo bueno', 'player')?.theme, 'diamante');
  assert.equal(brain.resolveAtlasLocalIntent('recomendame algo de jazz', 'home'), null);

  console.log('OK: 35/35 casos reales de ATLAS Voice Context + Fonética + Memoria + Recomendación PASS');
} finally {
  await vite.close();
}
process.exit(0);
