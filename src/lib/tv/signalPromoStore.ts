import { supabase, isSupabaseConfigured } from '../supabase';

const PROMOS_KEY = 'youapp_signal_promos_v1';
const REPEATER_PROMOS_PREF_KEY = 'youapp_repeater_accepts_promos_v1';
export const SIGNAL_PROMO_CHANGED_EVENT = 'youapp:signal-promo-changed';

export type PromoCategoryTag = 'Evento cultural' | 'Evento solidario';

export const PROMO_CATEGORY_TAGS: PromoCategoryTag[] = [
  'Evento cultural',
  'Evento solidario'
];

export interface SignalPromoItem {
  id: string;
  cloudId?: string;
  ownerUserId?: string;
  organizerName?: string;
  scopeKey: string;
  title: string;
  message: string;
  url: string;
  ctaLabel: string;
  imageUrl?: string;
  eventDate?: string;
  locationText?: string;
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

export function formatEventDateEs(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const d = s.length === 10 ? new Date(`${s}T12:00:00`) : new Date(s);
    if (Number.isNaN(d.getTime())) return s;
    return d.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: 'short'
    });
  } catch {
    return s;
  }
}

export function getActiveSignalPromo(scopeKey = 'global'): SignalPromoItem | null {
  const map = readAllPromos();
  const direct = map[scopeKey];
  if (direct && !isPromoExpired(direct)) return direct;
  const globalFallback = map.global;
  if (globalFallback && !isPromoExpired(globalFallback)) return globalFallback;
  return null;
}

function mapCloudRowToPromo(row: any): SignalPromoItem {
  return {
    id: String(row.id),
    cloudId: String(row.id),
    ownerUserId: row.owner_user_id ? String(row.owner_user_id) : undefined,
    organizerName: String(row.organizer_name || '').trim() || undefined,
    scopeKey: String(row.signal_id || 'global'),
    title: String(row.title || 'Evento en Mi Señal'),
    message: String(row.message || ''),
    url: String(row.url || ''),
    ctaLabel: String(row.cta_label || 'Conocer más'),
    imageUrl: row.image_url ? String(row.image_url) : undefined,
    eventDate: row.event_date ? String(row.event_date) : undefined,
    locationText: row.location_text ? String(row.location_text) : undefined,
    categoryTag:
      row.category_tag === 'Evento solidario' ? 'Evento solidario' : 'Evento cultural',
    shareWithRepeaters: row.share_with_repeaters !== false,
    createdAt: String(row.created_at || new Date().toISOString()),
    expiresAt: String(row.expires_at || new Date(Date.now() + 7 * 86400 * 1000).toISOString()),
    views: Number(row.views || 0),
    clicks: Number(row.clicks || 0)
  };
}

export async function fetchCloudSignalPromo(scopeKey: string): Promise<SignalPromoItem | null> {
  if (!scopeKey || !isSupabaseConfigured()) return getActiveSignalPromo(scopeKey);
  try {
    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from('signal_promos')
      .select('*')
      .eq('signal_id', scopeKey)
      .gt('expires_at', nowIso)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error || !Array.isArray(data) || data.length === 0) {
      return getActiveSignalPromo(scopeKey);
    }
    const cloudPromo = mapCloudRowToPromo(data[0]);
    const map = readAllPromos();
    map[scopeKey] = cloudPromo;
    writeAllPromos(map);
    return cloudPromo;
  } catch {
    return getActiveSignalPromo(scopeKey);
  }
}

async function syncPromoToCloud(promo: SignalPromoItem): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    const { data } = await supabase.auth.getUser();
    const user = data?.user;
    if (!user || user.is_anonymous) return;

    const organizerName =
      String(user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split('@')[0] || '')
        .trim()
        .slice(0, 60);

    const payload = {
      signal_id: promo.scopeKey,
      owner_user_id: user.id,
      organizer_name: organizerName,
      category_tag: promo.categoryTag,
      title: promo.title,
      message: promo.message,
      url: promo.url,
      cta_label: promo.ctaLabel,
      image_url: promo.imageUrl || null,
      event_date: promo.eventDate || null,
      location_text: promo.locationText || null,
      share_with_repeaters: promo.shareWithRepeaters,
      expires_at: promo.expiresAt
    };

    if (promo.cloudId) {
      const { data: updated } = await supabase
        .from('signal_promos')
        .update(payload)
        .eq('id', promo.cloudId)
        .eq('owner_user_id', user.id)
        .select('*')
        .maybeSingle();
      if (updated) {
        const map = readAllPromos();
        map[promo.scopeKey] = mapCloudRowToPromo(updated);
        writeAllPromos(map);
        emitPromoChange();
        return;
      }
    }

    const { data: inserted } = await supabase
      .from('signal_promos')
      .insert(payload)
      .select('*')
      .maybeSingle();
    if (inserted) {
      const map = readAllPromos();
      map[promo.scopeKey] = mapCloudRowToPromo(inserted);
      writeAllPromos(map);
      emitPromoChange();
    }
  } catch {
    // fallback silencioso a localStorage
  }
}

export function saveSignalPromo(input: {
  scopeKey?: string;
  title: string;
  message: string;
  url: string;
  ctaLabel?: string;
  imageUrl?: string;
  eventDate?: string;
  locationText?: string;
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
    return { ok: false, error: 'Escribí un nombre o detalle para tu evento.' };
  }
  const scopeKey = (input.scopeKey || 'global').trim() || 'global';
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const map = readAllPromos();
  const existing = map[scopeKey];

  const promo: SignalPromoItem = {
    id: existing?.id || `promo-${Date.now().toString(36)}`,
    cloudId: existing?.cloudId,
    ownerUserId: existing?.ownerUserId,
    organizerName: existing?.organizerName,
    scopeKey,
    title: cleanTitle || 'Evento en Mi Señal',
    message: cleanMessage,
    url: safeUrl,
    ctaLabel: (input.ctaLabel || 'Conocer más').trim().slice(0, 28) || 'Conocer más',
    imageUrl: normalizeSafeImageUrl(input.imageUrl),
    eventDate: String(input.eventDate || '').trim().slice(0, 20) || undefined,
    locationText: String(input.locationText || '').trim().slice(0, 60) || undefined,
    categoryTag:
      input.categoryTag === 'Evento solidario' ? 'Evento solidario' : 'Evento cultural',
    shareWithRepeaters: input.shareWithRepeaters !== false,
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    views: existing?.views || 0,
    clicks: existing?.clicks || 0
  };

  map[scopeKey] = promo;
  writeAllPromos(map);
  emitPromoChange();
  void syncPromoToCloud(promo);
  return { ok: true, promo };
}

export function deleteSignalPromo(scopeKey = 'global'): void {
  const map = readAllPromos();
  const existing = map[scopeKey];
  if (existing) {
    delete map[scopeKey];
    writeAllPromos(map);
    emitPromoChange();
    if (existing.cloudId && isSupabaseConfigured()) {
      void supabase
        .from('signal_promos')
        .delete()
        .eq('id', existing.cloudId)
        .then(() => {});
    }
  }
}

export function recordSignalPromoView(scopeKey: string): void {
  const map = readAllPromos();
  const target = map[scopeKey] || map.global;
  if (!target || isPromoExpired(target)) return;
  target.views = (target.views || 0) + 1;
  writeAllPromos(map);
  if (target.cloudId && isSupabaseConfigured()) {
    void supabase.rpc('increment_signal_promo_counter', {
      p_promo_id: target.cloudId,
      p_field: 'views'
    });
  }
}

export function recordSignalPromoClick(scopeKey: string): void {
  const map = readAllPromos();
  const target = map[scopeKey] || map.global;
  if (!target || isPromoExpired(target)) return;
  target.clicks = (target.clicks || 0) + 1;
  writeAllPromos(map);
  emitPromoChange();
  if (target.cloudId && isSupabaseConfigured()) {
    void supabase.rpc('increment_signal_promo_counter', {
      p_promo_id: target.cloudId,
      p_field: 'clicks'
    });
  }
}

export function downloadEventIcs(promo: SignalPromoItem): void {
  if (typeof window === 'undefined') return;
  const esc = (v: string) =>
    String(v || '')
      .replace(/\\/g, '\\\\')
      .replace(/\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');

  const rawDate = promo.eventDate || new Date().toISOString().slice(0, 10);
  const ymd = rawDate.replace(/-/g, '').slice(0, 8);
  const dtStart = /^\d{8}$/.test(ymd) ? `${ymd}T180000` : new Date().toISOString().replace(/[-:]/g, '').slice(0, 15);
  const dtEnd = /^\d{8}$/.test(ymd) ? `${ymd}T200000` : new Date(Date.now() + 7200 * 1000).toISOString().replace(/[-:]/g, '').slice(0, 15);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//YOUAPP TV//Eventos Culturales y Solidarios//ES',
    'BEGIN:VEVENT',
    `UID:${promo.id}@youapptv.com`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${esc(`${promo.title} (${promo.categoryTag})`)}`,
    `DESCRIPTION:${esc(`${promo.message ? `${promo.message}\n` : ''}Más info: ${promo.url}`)}`,
    ...(promo.locationText ? [`LOCATION:${esc(promo.locationText)}`] : []),
    `URL:${promo.url}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = `${promo.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36) || 'evento-youapp'}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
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
