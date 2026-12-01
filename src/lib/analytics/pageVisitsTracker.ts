import { supabase, isSupabaseConfigured } from '../supabase';
import { getActiveCountryProfile } from '../geo/userCountry';
import { useAtlasAuthStore } from '../../store/atlas/atlasAuthStore';

const VISITOR_ID_KEY = 'youapp_anon_visitor_v1';
let lastTrackedKey = '';
let lastTrackedAt = 0;

function getOrCreateVisitorHash(): string {
  if (typeof window === 'undefined') return 'ssr';
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY);
    if (existing && existing.length >= 6) return existing;
    const created = `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(VISITOR_ID_KEY, created);
    return created;
  } catch {
    return `v-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function detectDeviceType(): string {
  if (typeof navigator === 'undefined') return 'PC';
  const ua = navigator.userAgent || '';
  if (/iPad|Tablet/i.test(ua)) return 'iPad / Tablet';
  if (/iPhone|iPod/i.test(ua)) return 'iPhone';
  if (/Android/i.test(ua)) return 'Android';
  return 'PC';
}

function detectCityZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (!tz) return '';
    const parts = tz.split('/');
    const cityRaw = parts[parts.length - 1] || tz;
    return cityRaw.replace(/_/g, ' ').slice(0, 48);
  } catch {
    return '';
  }
}

function detectReferrerSource(): string {
  if (typeof document === 'undefined') return 'Directo';
  const ref = String(document.referrer || '').trim();
  if (!ref) return 'Directo';
  try {
    const host = new URL(ref).hostname.toLowerCase();
    if (host.includes('youapptv.com') || host.includes('localhost')) return 'Interno';
    if (host.includes('whatsapp') || host.includes('wa.me')) return 'WhatsApp';
    if (host.includes('instagram')) return 'Instagram';
    if (host.includes('facebook') || host.includes('fb.com')) return 'Facebook';
    if (host.includes('google')) return 'Google';
    if (host.includes('t.co') || host.includes('twitter') || host.includes('x.com')) return 'X';
    if (host.includes('youtube') || host.includes('youtu.be')) return 'YouTube';
    return host.replace(/^www\./, '').slice(0, 40);
  } catch {
    return 'Directo';
  }
}

export function trackPageVisit(pathname: string, search = ''): void {
  if (typeof window === 'undefined' || !isSupabaseConfigured()) return;
  const cleanPath = (pathname || '/').slice(0, 180);
  if (/^\/admin(i)?strador1\b/i.test(cleanPath)) return;

  const dedupeKey = `${cleanPath}|${search}`;
  const now = Date.now();
  if (dedupeKey === lastTrackedKey && now - lastTrackedAt < 30_000) return;
  lastTrackedKey = dedupeKey;
  lastTrackedAt = now;

  const country = getActiveCountryProfile();
  const params = new URLSearchParams(search || '');
  const signalId = (params.get('signal') || '').trim().slice(0, 90) || null;
  const authUser = useAtlasAuthStore.getState().user;
  const userLabel =
    authUser && !authUser.isAnonymous && (authUser.name || authUser.email)
      ? String(authUser.name || authUser.email).trim().slice(0, 80)
      : null;

  void supabase
    .from('page_visits')
    .insert({
      path: cleanPath,
      signal_id: signalId,
      country_code: country.code,
      country_name: country.name,
      city_zone: detectCityZone(),
      device_type: detectDeviceType(),
      referrer_source: detectReferrerSource(),
      visitor_hash: getOrCreateVisitorHash(),
      user_label: userLabel
    })
    .then(() => {});
}
