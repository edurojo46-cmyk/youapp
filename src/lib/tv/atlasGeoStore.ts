// ============================================================================
// ATLAS GEO V1 — Repetidoras Locales y Distribución Geográfica Multinivel (US$ 0)
// - Privacidad real: usa zonas declaradas (Barrio / Ciudad / Provincia / País),
//   nunca ubicación GPS exacta de personas ni audiencias inventadas.
// - Jerarquía multinivel: Barrio -> Ciudad -> Provincia -> País.
// ============================================================================

import { SIGNALS_100_CATALOG, type Signal100Definition } from './signals100Catalog';

export type GeoScope = 'barrio' | 'ciudad' | 'provincia' | 'pais';
export type GeoRelationType = 'origin' | 'editorial';
export type GeoBasisType = 'origin' | 'editorial' | 'verified_audience' | 'national_fallback';

export interface GeoTargetZone {
  id: string;
  signalId: string;
  scope: GeoScope;
  zoneLabel: string;
  hierarchy: string[];
  themePreference: string;
  createdAt: string;
}

export interface GeoOfferZone {
  id: string;
  signalId: string;
  scope: GeoScope;
  zoneLabel: string;
  hierarchy: string[];
  relationType: GeoRelationType;
  acceptTrial7d: boolean;
  themePreference: string;
  createdAt: string;
}

export interface GeoRepeaterMatch {
  signal: Signal100Definition;
  matchLevel: 'exact' | 'parent' | 'theme';
  geoBasis: GeoBasisType;
  geoBasisLabel: string;
  matchBadge: string;
}

const STORAGE_KEY = 'youapp_atlas_geo_targets_v1';
const OFFERS_STORAGE_KEY = 'youapp_atlas_geo_offers_v1';
export const ATLAS_GEO_CHANGED_EVENT = 'youapp:atlas-geo-changed';

export const GEO_SCOPE_OPTIONS: { id: GeoScope; label: string }[] = [
  { id: 'barrio', label: 'Barrio' },
  { id: 'ciudad', label: 'Ciudad' },
  { id: 'provincia', label: 'Provincia' },
  { id: 'pais', label: 'País' }
];

export const GEO_THEME_OPTIONS: { id: string; label: string }[] = [
  { id: 'all', label: 'Todas las temáticas compatibles' },
  { id: 'mundo', label: 'Actualidad, Deportes y Vida Real' },
  { id: 'cultura', label: 'Cultura, Historia y Saber' },
  { id: 'musica', label: 'Música, Conciertos y Escena' }
];

export const QUICK_GEO_ZONES: { label: string; scope: GeoScope }[] = [
  { label: 'Caballito, CABA', scope: 'barrio' },
  { label: 'Palermo, CABA', scope: 'barrio' },
  { label: 'Córdoba', scope: 'ciudad' },
  { label: 'Rosario', scope: 'ciudad' },
  { label: 'Mendoza', scope: 'provincia' },
  { label: 'Argentina', scope: 'pais' }
];

const CABA_BARRIOS = new Set([
  'caballito', 'palermo', 'recoleta', 'belgrano', 'almagro', 'flores',
  'floresta', 'villa urquiza', 'villa devoto', 'villa crespo', 'boedo',
  'san telmo', 'la boca', 'barracas', 'colegiales', 'chacarita', 'nunez',
  'saavedra', 'puerto madero', 'retiro', 'monserrat', 'san nicolas', 'balvanera'
]);

const ARG_CITY_TO_PROVINCE: Record<string, string> = {
  rosario: 'Santa Fe',
  'santa fe': 'Santa Fe',
  cordoba: 'Córdoba',
  mendoza: 'Mendoza',
  'mar del plata': 'Buenos Aires',
  'la plata': 'Buenos Aires',
  tucuman: 'Tucumán',
  salta: 'Salta',
  neuquen: 'Neuquén',
  bariloche: 'Río Negro',
  ushuaia: 'Tierra del Fuego',
  corrientes: 'Corrientes',
  posadas: 'Misiones'
};

function normText(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveGeoHierarchy(scope: GeoScope, rawZone: string): string[] {
  const clean = String(rawZone || '').trim();
  if (!clean) return ['Argentina'];
  const n = normText(clean);

  if (scope === 'pais') return [clean];

  if (scope === 'barrio') {
    const firstPart = normText(clean.split(',')[0] || clean);
    if (CABA_BARRIOS.has(firstPart) || n.includes('caba') || n.includes('buenos aires')) {
      return [clean, 'Ciudad de Buenos Aires', 'Argentina'];
    }
    return [clean, 'Argentina'];
  }

  if (scope === 'ciudad') {
    const prov = ARG_CITY_TO_PROVINCE[n];
    if (prov) return [clean, prov, 'Argentina'];
    return [clean, 'Argentina'];
  }

  return [clean, 'Argentina'];
}

function readAllTargets(): GeoTargetZone[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAllTargets(list: GeoTargetZone[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 60)));
    window.dispatchEvent(new Event(ATLAS_GEO_CHANGED_EVENT));
  } catch {
    // ignore quota
  }
}

export function loadGeoTargets(signalId?: string | null): GeoTargetZone[] {
  const all = readAllTargets();
  if (!signalId) return all;
  return all.filter((z) => z.signalId === signalId);
}

export function addGeoTargetZone(params: {
  signalId: string;
  scope: GeoScope;
  zoneLabel: string;
  themePreference?: string;
}): GeoTargetZone[] {
  const cleanZone = String(params.zoneLabel || '').trim();
  if (!cleanZone) return loadGeoTargets(params.signalId);

  const all = readAllTargets();
  const keyNorm = normText(cleanZone);
  const exists = all.find(
    (z) =>
      z.signalId === params.signalId &&
      z.scope === params.scope &&
      normText(z.zoneLabel) === keyNorm
  );
  if (exists) return loadGeoTargets(params.signalId);

  const item: GeoTargetZone = {
    id: `geo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    signalId: params.signalId,
    scope: params.scope,
    zoneLabel: cleanZone,
    hierarchy: resolveGeoHierarchy(params.scope, cleanZone),
    themePreference: params.themePreference || 'all',
    createdAt: new Date().toISOString()
  };

  const next = [item, ...all];
  writeAllTargets(next);
  return next.filter((z) => z.signalId === params.signalId);
}

export function removeGeoTargetZone(targetId: string, signalId?: string | null): GeoTargetZone[] {
  const next = readAllTargets().filter((z) => z.id !== targetId);
  writeAllTargets(next);
  return signalId ? next.filter((z) => z.signalId === signalId) : next;
}

function readAllOffers(): GeoOfferZone[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(OFFERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAllOffers(list: GeoOfferZone[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(OFFERS_STORAGE_KEY, JSON.stringify(list.slice(0, 60)));
    window.dispatchEvent(new Event(ATLAS_GEO_CHANGED_EVENT));
  } catch {
    // ignore quota
  }
}

export function loadGeoOffers(signalId?: string | null): GeoOfferZone[] {
  const all = readAllOffers();
  if (!signalId) return all;
  return all.filter((z) => z.signalId === signalId);
}

export function addGeoOfferZone(params: {
  signalId: string;
  scope: GeoScope;
  zoneLabel: string;
  relationType: GeoRelationType;
  themePreference?: string;
}): GeoOfferZone[] {
  const cleanZone = String(params.zoneLabel || '').trim();
  if (!cleanZone) return loadGeoOffers(params.signalId);

  const all = readAllOffers();
  const keyNorm = normText(cleanZone);
  const exists = all.find(
    (z) =>
      z.signalId === params.signalId &&
      z.scope === params.scope &&
      normText(z.zoneLabel) === keyNorm
  );
  if (exists) return loadGeoOffers(params.signalId);

  const item: GeoOfferZone = {
    id: `geo_offer_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    signalId: params.signalId,
    scope: params.scope,
    zoneLabel: cleanZone,
    hierarchy: resolveGeoHierarchy(params.scope, cleanZone),
    relationType: params.relationType,
    acceptTrial7d: true,
    themePreference: params.themePreference || 'all',
    createdAt: new Date().toISOString()
  };

  const next = [item, ...all];
  writeAllOffers(next);
  return next.filter((z) => z.signalId === params.signalId);
}

export function removeGeoOfferZone(offerId: string, signalId?: string | null): GeoOfferZone[] {
  const next = readAllOffers().filter((z) => z.id !== offerId);
  writeAllOffers(next);
  return signalId ? next.filter((z) => z.signalId === signalId) : next;
}

/**
 * Busca repetidoras compatibles respetando jerarquía multinivel (Barrio -> Ciudad -> País)
 * y distinguiendo las 3 geografías (Origen declarado, Cobertura editorial, Audiencia comprobada).
 */
export function findLocalRepeaterMatches(params: {
  zoneLabel: string;
  scope: GeoScope;
  themePreference?: string;
  limit?: number;
}): GeoRepeaterMatch[] {
  const { zoneLabel, scope, themePreference = 'all', limit = 6 } = params;
  const hierarchy = resolveGeoHierarchy(scope, zoneLabel);
  const zoneTokens = normText(zoneLabel)
    .split(' ')
    .filter((w) => w.length >= 3 && w !== 'caba');
  const parentTokens = hierarchy
    .slice(1)
    .flatMap((h) => normText(h).split(' '))
    .filter((w) => w.length >= 4);

  const pool =
    themePreference && themePreference !== 'all'
      ? SIGNALS_100_CATALOG.filter((s) => s.theme === themePreference)
      : SIGNALS_100_CATALOG;

  const exact: GeoRepeaterMatch[] = [];
  const parent: GeoRepeaterMatch[] = [];
  const themed: GeoRepeaterMatch[] = [];

  for (const sig of pool) {
    const hay = normText(
      `${sig.title} ${sig.subtitle} ${sig.videos.slice(0, 4).map((v) => `${v.title} ${v.channel}`).join(' ')}`
    );
    const hasExact = zoneTokens.some((tok) => hay.includes(tok));
    if (hasExact) {
      exact.push({
        signal: sig,
        matchLevel: 'exact',
        geoBasis: 'editorial',
        geoBasisLabel: 'Cobertura editorial',
        matchBadge: `Cobertura editorial · ${zoneLabel}`
      });
      continue;
    }
    const hasParent = parentTokens.some((tok) => hay.includes(tok));
    if (hasParent) {
      parent.push({
        signal: sig,
        matchLevel: 'parent',
        geoBasis: 'editorial',
        geoBasisLabel: 'Cobertura editorial',
        matchBadge: `Cobertura · ${hierarchy[1] || 'Argentina'}`
      });
      continue;
    }
    themed.push({
      signal: sig,
      matchLevel: 'theme',
      geoBasis: 'national_fallback',
      geoBasisLabel: 'Compatible nacional',
      matchBadge: 'Compatible · Red Nacional'
    });
  }

  return [...exact, ...parent, ...themed].slice(0, limit);
}
