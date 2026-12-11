import assert from 'node:assert/strict';
import { resolveAtlasUnifiedRoute } from '../../src/lib/audio/atlasUnifiedRouter.ts';

const CASES = [
  // 1. Sub-bóvedas exactas de Cumbia (NUNCA pisadas por "cumbia" genérica)
  ['cumbia villera', 'home', (r) => r.kind === 'exact_vault' && r.vault.id === 'cumbia-villera'],
  ['tirame una onda de cumbia villera', 'home', (r) => r.kind === 'exact_vault' && r.vault.id === 'cumbia-villera'],
  ['armame una onda de cumbia santafesina', 'home', (r) => r.kind === 'exact_vault' && r.vault.id === 'cumbia-santafesina'],
  ['poneme cumbia colombiana', 'home', (r) => r.kind === 'exact_vault' && r.vault.id === 'cumbia-colombiana'],
  ['cumbia chicha', 'player', (r) => r.kind === 'exact_vault' && r.vault.id === 'cumbia-chicha'],
  ['cumbia', 'home', (r) => r.kind === 'genre_vault' && r.theme === 'cumbia'],
  ['poneme una onda de cumbias', 'home', (r) => r.kind === 'genre_vault' && r.theme === 'cumbia'],

  // 2. Cuarteto / Trap / Urbano / Rap Urbano
  ['cuarteto', 'home', (r) => r.kind === 'exact_vault' && r.vault.id === 'cuarteto'],
  ['trap argentino', 'home', (r) => r.kind === 'exact_vault' && r.vault.id === 'trap'],
  ['poneme trap', 'player', (r) => r.kind === 'exact_vault' && r.vault.id === 'trap'],
  ['urbano oro', 'home', (r) => r.kind === 'exact_vault' && r.vault.id === 'urbano'],
  ['música urbana', 'home', (r) => r.kind === 'exact_vault' && r.vault.id === 'urbano'],
  ['rap urbano', 'home', (r) => r.kind === 'direct_topic' && r.style === 'musica' && /rap urbano/i.test(r.topic)],
  ['tirame una onda de rap urbano', 'home', (r) => r.kind === 'direct_topic' && r.style === 'musica' && /^rap urbano$/i.test(r.topic)],
  ['rap', 'home', (r) => r.kind === 'direct_topic' && r.style === 'musica' && /^rap$/i.test(r.topic)],
  ['hip hop', 'home', (r) => r.kind === 'direct_topic' && r.style === 'musica'],

  // 3. Élite Musical y Cine (Cine nunca confundido con Música)
  ['música diamante', 'home', (r) => r.kind === 'exact_vault' && r.vault.id === 'diamante'],
  ['armame una onda diamante', 'player', (r) => r.kind === 'exact_vault' && r.vault.id === 'diamante'],
  ['música platino', 'home', (r) => r.kind === 'exact_vault' && r.vault.id === 'platino'],
  ['música oro', 'home', (r) => r.kind === 'exact_vault' && r.vault.id === 'oro'],
  ['joyas ocultas', 'home', (r) => r.kind === 'exact_vault' && r.vault.id === 'joyas'],
  ['cine diamante', 'home', (r) => r.kind === 'exact_vault' && r.vault.id === 'cine-diamante'],
  ['cine oro', 'home', (r) => r.kind === 'exact_vault' && r.vault.id === 'cine-oro'],
  ['documentales', 'home', (r) => r.kind === 'exact_vault' && r.vault.id === 'documentales'],

  // 4. Artistas y canciones concretas (NUNCA buscan la palabra literal "onda")
  ['tirame una onda de León Gieco', 'home', (r) => r.kind === 'direct_topic' && r.style === 'musica' && /^Le[oó]n Gieco$/i.test(r.topic)],
  ['hazme una onda de Fito Páez', 'player', (r) => r.kind === 'direct_topic' && r.style === 'musica' && /^Fito P[aá]ez$/i.test(r.topic)],
  ['armame una onda de los Rolling Stones', 'home', (r) => r.kind === 'direct_topic' && r.style === 'musica' && /Rolling Stones/i.test(r.topic)],
  ['poneme Soda Stereo', 'home', (r) => r.kind === 'direct_topic' && r.style === 'musica' && /^Soda Stereo$/i.test(r.topic)],
  ['Despacito', 'home', (r) => r.kind === 'direct_topic' && r.style === 'musica' && /^Despacito$/i.test(r.topic)],
  ['una onda de Charly García', 'home', (r) => r.kind === 'direct_topic' && r.style === 'musica' && /^Charly Garc[ií]a$/i.test(r.topic)],

  // 5. Noticias de hoy / DJ Puente / Onda sin tema
  ['resumen de noticias', 'player', (r) => r.kind === 'news_latest'],
  ['últimas noticias', 'home', (r) => r.kind === 'news_latest'],
  ['noticiero', 'home', (r) => r.kind === 'news_latest'],
  ['DJ', 'home', (r) => r.kind === 'dj_bridge'],
  ['puente de generaciones', 'home', (r) => r.kind === 'dj_bridge'],
  ['tirame una onda', 'home', (r) => r.kind === 'dj_bridge'],
  ['armame una onda nueva', 'player', (r) => r.kind === 'dj_bridge'],

  // 6. Saltos Inteligentes (Energía, Década, País, Historia)
  ['más tranqui', 'player', (r) => r.kind === 'smart_jump' && r.jump.kind === 'energy' && r.jump.direction === 'down'],
  ['bajar un cambio', 'home', (r) => r.kind === 'smart_jump' && r.jump.kind === 'energy' && r.jump.direction === 'down'],
  ['más arriba', 'player', (r) => r.kind === 'smart_jump' && r.jump.kind === 'energy' && r.jump.direction === 'up'],
  ['llevame 20 años atrás', 'player', (r) => r.kind === 'smart_jump' && r.jump.kind === 'time_jump'],
  ['llevame a los 70', 'home', (r) => r.kind === 'smart_jump' && r.jump.kind === 'time_jump' && r.jump.decadeTag === 'decade-1970s'],
  ['a los 80', 'player', (r) => r.kind === 'smart_jump' && r.jump.kind === 'time_jump' && r.jump.decadeTag === 'decade-1980s'],
  ['cómo suena esto en Japón', 'player', (r) => r.kind === 'smart_jump' && r.jump.kind === 'country_jump' && r.jump.countryTag === 'pais:japon'],
  ['llevame a Brasil', 'home', (r) => r.kind === 'smart_jump' && r.jump.kind === 'country_jump' && r.jump.countryTag === 'pais:brasil'],
  ['contame la historia de este tema', 'player', (r) => r.kind === 'smart_jump' && r.jump.kind === 'story'],

  // 7. Géneros curados amplios
  ['tango', 'home', (r) => r.kind === 'genre_vault' && r.theme === 'tango'],
  ['rock nacional', 'home', (r) => r.kind === 'genre_vault' && r.theme === 'rock nacional'],
  ['jazz', 'home', (r) => r.kind === 'genre_vault' && r.theme === 'jazz'],

  // 8. Preguntas / saludos / utilidades -> passthrough (NO secuestrar chat ni clima)
  ['¿qué es el jazz?', 'home', (r) => r.kind === 'passthrough'],
  ['hola atlas', 'home', (r) => r.kind === 'passthrough'],
  ['qué hora es', 'home', (r) => r.kind === 'passthrough']
];

let passed = 0;
for (const [phrase, context, predicate] of CASES) {
  const res = resolveAtlasUnifiedRoute(phrase, { context });
  assert.ok(
    predicate(res),
    `FAILED "${phrase}" (${context}) -> got ${JSON.stringify(res)}`
  );
  passed += 1;
}
console.log(`ATLAS Semantic Router V2: ${passed}/${CASES.length} phrases PASS`);
