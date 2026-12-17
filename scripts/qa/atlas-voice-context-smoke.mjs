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

  // 6. ATLAS Emotional DJ 3.0 — Secuenciador de 6 Actos + fórmula ONDA = 25E+20Q+20S+15D+10C+10H (5 casos)
  const emo = await vite.ssrLoadModule('/src/lib/tv/atlasEmotionalDjEngine.ts');
  const mockPool = [
    { videoId: 'v01', title: 'Apertura AR', channelName: 'Charly', durationSeconds: 240, tags: ['mood:melancolico', 'energia:3', 'rol:apertura', 'pais:ar', 'calidad:oro', 'autenticidad:5'], energy: 3, country: 'ar', authenticity: 5, qualityGold: true, role: 'apertura', views: 5000000 },
    { videoId: 'v02', title: 'Conectar UY', channelName: 'Drexler', durationSeconds: 230, tags: ['mood:intimo', 'energia:2', 'rol:corazon', 'pais:uy', 'calidad:oro', 'autenticidad:5'], energy: 2, country: 'uy', authenticity: 5, qualityGold: true, role: 'corazon', views: 900000 },
    { videoId: 'v03', title: 'Puente CO', channelName: 'Lido Pimienta', durationSeconds: 215, tags: ['mood:contemplativo', 'energia:3', 'rol:puente', 'pais:co', 'calidad:oro', 'autenticidad:5'], energy: 3, country: 'co', authenticity: 5, qualityGold: true, role: 'puente', views: 350000 },
    { videoId: 'v04', title: 'Emoción MX', channelName: 'Lafourcade', durationSeconds: 250, tags: ['mood:nostalgico', 'energia:2', 'rol:corazon', 'pais:mx', 'calidad:oro', 'autenticidad:5'], energy: 2, country: 'mx', authenticity: 5, qualityGold: true, role: 'corazon', views: 1200000 },
    { videoId: 'v05', title: 'Elevar BR', channelName: 'Caetano', durationSeconds: 260, tags: ['mood:esperanzador', 'energia:4', 'rol:corazon', 'pais:br', 'calidad:oro', 'autenticidad:5'], energy: 4, country: 'br', authenticity: 5, qualityGold: true, role: 'corazon', views: 800000 },
    { videoId: 'v06', title: 'Cierre PE', channelName: 'Susana Baca', durationSeconds: 245, tags: ['mood:calido', 'energia:2', 'rol:cierre', 'pais:pe', 'calidad:oro', 'autenticidad:5'], energy: 2, country: 'pe', authenticity: 5, qualityGold: true, role: 'cierre', views: 400000 },
    { videoId: 'v07', title: 'Tema AR 2', channelName: 'Spinetta', durationSeconds: 240, tags: ['mood:intimo', 'energia:3', 'rol:corazon', 'pais:ar', 'calidad:oro', 'autenticidad:5'], energy: 3, country: 'ar', authenticity: 5, qualityGold: true, role: 'corazon', views: 700000 },
    { videoId: 'v08', title: 'Tema CL', channelName: 'Mon Laferte', durationSeconds: 235, tags: ['mood:nostalgico', 'energia:3', 'rol:corazon', 'pais:cl', 'calidad:oro', 'autenticidad:4'], energy: 3, country: 'cl', authenticity: 4, qualityGold: true, role: 'corazon', views: 1400000 },
    { videoId: 'v09', title: 'Tema CU', channelName: 'Silvio', durationSeconds: 255, tags: ['mood:melancolico', 'energia:2', 'rol:corazon', 'pais:cu', 'calidad:oro', 'autenticidad:5'], energy: 2, country: 'cu', authenticity: 5, qualityGold: true, role: 'corazon', views: 600000 },
    { videoId: 'v10', title: 'Tema ES', channelName: 'Silvia Perez Cruz', durationSeconds: 225, tags: ['mood:intimo', 'energia:2', 'rol:puente', 'pais:es', 'calidad:oro', 'autenticidad:5'], energy: 2, country: 'es', authenticity: 5, qualityGold: true, role: 'puente', views: 290000 },
    { videoId: 'v11', title: 'Tema BR 2', channelName: 'Chico Buarque', durationSeconds: 240, tags: ['mood:calido', 'energia:4', 'rol:corazon', 'pais:br', 'calidad:oro', 'autenticidad:5'], energy: 4, country: 'br', authenticity: 5, qualityGold: true, role: 'corazon', views: 1100000 },
    { videoId: 'v12', title: 'Tema AR 3', channelName: 'Mercedes Sosa', durationSeconds: 270, tags: ['mood:esperanzador', 'energia:2', 'rol:cierre', 'pais:ar', 'calidad:oro', 'autenticidad:5'], energy: 2, country: 'ar', authenticity: 5, qualityGold: true, role: 'cierre', views: 1300000 }
  ];
  const emoDesign = { emotion: 'emocionar', discoveryRatio: 40, scope: 'latam', includeStoryCard: true };
  const sequenced = emo.sequenceSixActEmotionalArc(mockPool, emoDesign, 12);
  assert.equal(sequenced.length, 12);
  assert.equal(sequenced[0].role, 'apertura');
  assert.equal(sequenced[sequenced.length - 1].role, 'cierre');
  for (let i = 1; i < sequenced.length; i += 1) {
    assert.notEqual(sequenced[i].channelName, sequenced[i - 1].channelName);
  }
  const score = emo.evaluateOndaScore(sequenced, emoDesign, true);
  assert.ok(score.total >= 80, `Score emocional demasiado bajo: ${JSON.stringify(score)}`);
  // Bloqueo estricto anti-películas / anti-documentales en Ondas musicales emocionales
  assert.equal(
    emo.isPureEmotionalMusicRow({ title: 'El Secreto de sus Ojos Película Completa', duration_seconds: 7600, tags: ['indice:diamante', 'cine-oro'] }),
    false
  );
  assert.equal(
    emo.isPureEmotionalMusicRow({ title: 'Concierto Largo Documental', duration_seconds: 3600, tags: ['indice:diamante', 'musica-oro'] }),
    false
  );
  assert.equal(
    emo.isPureEmotionalMusicRow({ title: 'Charly García - Seminare', duration_seconds: 265, tags: ['indice:diamante', 'musica-oro'] }),
    true
  );

  // 7. Mezcla de 3 artistas por voz (CON y SIN comas como transcribe SpeechRecognition) (6 casos)
  const builder = await vite.ssrLoadModule('/src/lib/tv/atlasSignalBuilder.ts');
  assert.deepEqual(
    builder.extractRequestedMultiArtists('poneme Charly García, Spinetta y León Gieco'),
    ['Charly García', 'Spinetta', 'León Gieco']
  );
  assert.deepEqual(
    builder.extractRequestedMultiArtists('poneme Charly García Spinetta y León Gieco'),
    ['Charly García', 'Spinetta', 'León Gieco']
  );
  assert.deepEqual(
    builder.extractRequestedMultiArtists('armame una onda de Soda Stereo Fito Páez y Cerati'),
    ['Soda Stereo', 'Fito Páez', 'Cerati']
  );
  assert.deepEqual(
    builder.extractRequestedMultiArtists('poneme Sabina con Serrat y Drexler'),
    ['Sabina', 'Serrat', 'Drexler']
  );
  assert.deepEqual(
    builder.extractRequestedMultiArtists('poneme 3 temas de Tango, Rock y Folklore'),
    ['Tango', 'Rock', 'Folklore']
  );
  assert.deepEqual(
    builder.extractRequestedMultiArtists("poneme Guns N' Roses"),
    []
  );
  // Caso real sin coma NI "y" + singular "Rolling Stone" (dictado directo por micrófono)
  const normEduardo = brain.normalizeArgentineVoiceTranscript('FITO PAEZ CHARLY GARCIA ROLLING STONE');
  assert.deepEqual(
    builder.extractRequestedMultiArtists(normEduardo),
    ['Fito Páez', 'Charly García', 'Rolling Stones']
  );

  console.log(`OK: 50/50 casos reales (ATLAS Voice Context + Emotional DJ + 3-Artistas sin comas ni Y score=${score.total}/100) PASS`);
} finally {
  await vite.close();
}
process.exit(0);
