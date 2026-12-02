import { describe, expect, it } from 'vitest';
import {
  extractSemanticAxes,
  isBlockedNewsCandidate,
  isShortAcronymFalsePositive,
  resolveSemanticDisambiguation
} from '../lib/tv/atlasSignalBuilder';

describe('ATLAS Motor Semántico V2 — desambiguación, siglas e intención natural', () => {
  it('desambigua CGT bloqueando CGTN, autos CCGT1 y colleges en inglés, y permitiendo CGT Argentina', () => {
    const res = resolveSemanticDisambiguation('cgt', 'documental');
    expect(res.searchTopic.toLowerCase()).toContain('cgt');
    expect(res.isBlockedCandidate('CGTN Español Noticias del día', 'CGTN en Español')).toBe(true);
    expect(res.isBlockedCandidate('KOENIGSEGG CCGT1 V8 Sound', 'Supercars')).toBe(true);
    expect(res.isBlockedCandidate('Central Georgia Technical College Tour', 'CGTC')).toBe(true);
    expect(res.isBlockedCandidate('Historia de la CGT Argentina documental completo', 'Canal Encuentro')).toBe(false);
  });

  it('protege siglas cortas contra falsos positivos de subcadena (uba/cuba, afa/rafa)', () => {
    expect(isShortAcronymFalsePositive('Viaje a Cuba y playas de Varadero', 'uba')).toBe(true);
    expect(isShortAcronymFalsePositive('Scuba diving in Cozumel', 'uba')).toBe(true);
    expect(isShortAcronymFalsePositive('Universidad de Buenos Aires UBA historia', 'uba')).toBe(false);

    expect(isShortAcronymFalsePositive('Rafa Nadal mejores puntos', 'afa')).toBe(true);
    expect(isShortAcronymFalsePositive('AFA Selección Argentina documental', 'afa')).toBe(false);
  });

  it('detecta intención conversacional: duración corta/larga, décadas, formato y exclusiones', () => {
    const morning = extractSemanticAxes('charlas cortas de fe para la mañana', 'general');
    expect(morning.durationHint).toBe('short');

    const concerts80s = extractSemanticAxes('recitales enteros de rock nacional de los 80', 'musica');
    expect(concerts80s.durationHint).toBe('long');
    expect(concerts80s.decadeHint).toBe('80');
    expect(concerts80s.explicitFormat).toBe('recital');

    const docNoPolitics = extractSemanticAxes('documentales de historia argentina sin política', 'general');
    expect(docNoPolitics.explicitFormat).toBe('documental');
    expect(docNoPolitics.exclusions).toContain('politica');

    const disamb = resolveSemanticDisambiguation('historia argentina sin política', 'documental');
    expect(disamb.isBlockedCandidate('Debate de política actual en vivo', 'Canal TV')).toBe(true);
    expect(disamb.isBlockedCandidate('Historia de San Martín documental completo', 'Canal Encuentro')).toBe(false);
  });

  it('resuelve apodos de artistas argentinos (pelado cordera -> Gustavo Cordera)', () => {
    const res = resolveSemanticDisambiguation('pelado cordera', 'musica');
    expect(res.searchTopic).toBe('Gustavo Cordera');
    expect(res.aliases).toContain('gustavo cordera');
    expect(res.aliases).toContain('la caravana magica');
  });

  it('blinda Modo Noticias contra canales IA/clickbait y notas viejas, protegiendo medios verificados', () => {
    const now = Date.now();
    const freshTs = now - 2 * 86_400_000; // hace 2 días
    const staleTs = now - 200 * 86_400_000; // hace 200 días

    expect(isBlockedNewsCandidate('BOMBAZO TOTAL NO VAS A CREER lo que pasó', 'Noticias IA Hoy', freshTs, now)).toBe(true);
    expect(isBlockedNewsCandidate('Economía argentina análisis', 'Todo Noticias', staleTs, now)).toBe(true);
    expect(isBlockedNewsCandidate('Economía argentina hoy: medidas del Banco Central', 'Todo Noticias', freshTs, now)).toBe(false);
    expect(isBlockedNewsCandidate('Panorama internacional de hoy', 'DW Español', freshTs, now)).toBe(false);
  });
});
