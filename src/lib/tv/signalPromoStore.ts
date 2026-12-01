const PROMOS_KEY = 'youapp_signal_promos_v1';
const REPEATER_PROMOS_PREF_KEY = 'youapp_repeater_accepts_promos_v1';
export const SIGNAL_PROMO_CHANGED_EVENT = 'youapp:signal-promo-changed';

export type PromoCategoryTag = 'Comercio local' | 'Evento' | 'Proyecto' | 'Música' | 'Comunidad';

export const PROMO_CATEGORY_TAGS: PromoCategoryTag[] = [
  'Comercio local',
  'Evento',
  'Proyecto',
  'Música',
  'Comunidad'
];

export interface SignalPromoItem {
  id: string;
  scopeKey: string;
  title: string;
  message: string;
  url: string;
  ctaLabel: string;
  imageUrl?: string;
  categoryTag: PromoCategoryTag;
  shareWithRepeaters: boolean;
  createdAt: string;
  expiresAt: string;
  views: number;
  clicks: number;
}

function normalizeSafeUrl(raw?: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)
      ? `https://${trimmed}`
      : '';
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function normalizeSafeImageUrl(raw?: string): string | undefined {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return undefined;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) return trimmed;
  return normalizeSafeUrl(trimmed) || undefined;
}

function readAllPromos(): Record<string, SignalPromoItem> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(PROMOS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SignalPromoItem>) : {};
  } catch {
    return {};
  }
}

function writeAllPromos(map: Record<string, SignalPromoItem>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PROMOS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function emitPromoChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SIGNAL_PROMO_CHANGED_EVENT));
}

export function isPromoExpired(promo: SignalPromoItem): boolean {
  const exp = Date.parse(promo.expiresAt);
  if (!Number.isFinite(exp)) return false;
  return Date.now() > exp;
}

export function getPromoDaysLeft(promo: SignalPromoItem): number {
  const exp = Date.parse(promo.expiresAt);
  if (!Number.isFinite(exp)) return 7;
  const diffDays = Math.ceil((exp - Date.now()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays);
}

export function getActiveSignalPromo(scopeKey = 'global'): SignalPromoItem | null {
  const map = readAllPromos();
  const direct = map[scopeKey];
  if (direct && !isPromoExpired(direct)) return direct;
  const globalFallback = map.global;
  if (globalFallback && !isPromoExpired(globalFallback)) return globalFallback;
  return null;
}

export function saveSignalPromo(input: {
  scopeKey?: string;
  title: string;
  message: string;
  url: string;
  ctaLabel?: string;
  imageUrl?: string;
  categoryTag?: PromoCategoryTag;
  shareWithRepeaters?: boolean;
}): { ok: true; promo: SignalPromoItem } | { ok: false; error: string } {
  const safeUrl = normalizeSafeUrl(input.url);
  if (!safeUrl) {
    return { ok: false, error: 'Ingresá un enlace válido (ej. https://tusitio.com).' };
  }
  const cleanTitle = input.title.trim().slice(0, 64);
  const cleanMessage = input.message.trim().slice(0, 150);
  if (!cleanTitle && !cleanMessage) {
    return { ok: false, error: 'Escribí un título o mensaje para tu promoción.' };
  }
  const scopeKey = (input.scopeKey || 'global').trim() || 'global';
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const map = readAllPromos();
  const existing = map[scopeKey];

  const promo: SignalPromoItem = {
    id: existing?.id || `promo-${Date.now().toString(36)}`,
    scopeKey,
    title: cleanTitle || 'Promoción de Mi Señal',
    message: cleanMessage,
    url: safeUrl,
    ctaLabel: (input.ctaLabel || 'Conocer más').trim().slice(0, 28) || 'Conocer más',
    imageUrl: normalizeSafeImageUrl(input.imageUrl),
    categoryTag: input.categoryTag || 'Comercio local',
    shareWithRepeaters: input.shareWithRepeaters !== false,
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    views: existing?.views || 0,
    clicks: existing?.clicks || 0
  };

  map[scopeKey] = promo;
  writeAllPromos(map);
  emitPromoChange();
  return { ok: true, promo };
}

export function deleteSignalPromo(scopeKey = 'global'): void {
  const map = readAllPromos();
  if (map[scopeKey]) {
    delete map[scopeKey];
    writeAllPromos(map);
    emitPromoChange();
  }
}

export function recordSignalPromoView(scopeKey: string): void {
  const map = readAllPromos();
  const target = map[scopeKey] || map.global;
  if (!target || isPromoExpired(target)) return;
  target.views = (target.views || 0) + 1;
  writeAllPromos(map);
}

export function recordSignalPromoClick(scopeKey: string): void {
  const map = readAllPromos();
  const target = map[scopeKey] || map.global;
  if (!target || isPromoExpired(target)) return;
  target.clicks = (target.clicks || 0) + 1;
  writeAllPromos(map);
  emitPromoChange();
}

export function getRepeaterAcceptsPromos(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(REPEATER_PROMOS_PREF_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

export function setRepeaterAcceptsPromos(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(REPEATER_PROMOS_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
  emitPromoChange();
}
