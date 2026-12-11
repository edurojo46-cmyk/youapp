import { create } from 'zustand';
import {
  supabase,
  hasStoredAuthSession,
  markExplicitSignOut,
  clearAllAuthStorageHard,
  SUPABASE_AUTH_STORAGE_KEY
} from '../../lib/supabase';
import { useWatchContinuityStore } from '../../lib/tv/watchContinuityStore';

export interface User {
  id: string;
  email?: string;
  name?: string;
  isAnonymous?: boolean;
  avatarUrl?: string;
}

export interface AtlasAuthState {
  user: User | null;
  loading: boolean;
  setUser: (user: User | null) => void;
  initAuth: () => void;
  updateUserProfile: (patch: { name?: string; avatarUrl?: string | null }) => Promise<void>;
  signOut: () => Promise<void>;
}

let authSubscriptionInitialized = false;
let authLifecycleListenersInitialized = false;
let explicitSignOutInProgress = false;
const LOCAL_GUEST_STORAGE_KEY = 'youapp_guest_session_id_v1';
const LOCAL_PROFILE_OVERRIDE_PREFIX = 'youapp_profile_override_v1:';
const LAST_REGISTERED_USER_KEY = 'youapp_last_registered_user_v1';
const AUTH_DIAG_KEY = 'youapp_auth_last_event_v1';

function recordAuthDiag(reason: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(AUTH_DIAG_KEY, JSON.stringify({ at: new Date().toISOString(), reason }));
  } catch {
    // noop
  }
}

function readCachedRegisteredUser(): User | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LAST_REGISTERED_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<User> | null;
    if (!parsed?.id || !parsed?.email) return null;
    return {
      id: String(parsed.id),
      email: String(parsed.email),
      name: parsed.name ? String(parsed.name) : String(parsed.email).split('@')[0],
      isAnonymous: false,
      avatarUrl: isValidAvatarSource(parsed.avatarUrl) ? parsed.avatarUrl : undefined
    };
  } catch {
    return null;
  }
}

function writeCachedRegisteredUser(u: User | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!u || u.isAnonymous || !u.email) {
      localStorage.removeItem(LAST_REGISTERED_USER_KEY);
      return;
    }
    localStorage.setItem(
      LAST_REGISTERED_USER_KEY,
      JSON.stringify({
        id: u.id,
        email: u.email,
        name: u.name,
        avatarUrl: u.avatarUrl
      })
    );
  } catch {
    // noop
  }
}

let lastSyncedProfileKey = '';
function syncPublicProfileDirectory(u: User | null): void {
  if (!u || u.isAnonymous || !u.email || !u.id) return;
  const cleanName = (u.name || u.email.split('@')[0] || '').trim();
  if (!cleanName || /^tenant-/i.test(cleanName)) return;
  const key = `${u.id}:${cleanName}`;
  if (lastSyncedProfileKey === key) return;
  lastSyncedProfileKey = key;
  void supabase
    .from('profiles')
    .update({ username: cleanName })
    .eq('id', u.id)
    .then(() => undefined, () => undefined);
}
const USER_SCOPED_LOCAL_KEYS = [
  'youapp_mitv_channels_v1',
  'youapp_youmusic_playlists_v1',
  'youapp_lecturas_v1',
  'youapp_youreels_v1',
  'youapp_saved_moments_v1',
  'youapp_signal_branding_v1',
  'youapp_search_likes_v1',
  'youapp_saved_custom_channels',
  'youapp_followed_community_signals_v1',
  'youapp_last_own_signal_id_v1',
  'youapp_profile_avatar_v1',
  'youapp_profile_cover_v1',
  'youapp_profile_bio_v1',
  'youapp_followed_users_v1',
  'youapp_owner_mood_v1',
  'youapp_owner_notes_v1',
  'youapp_signal_posts_v1',
  'youapp_pinned_signal_v1',
  'youapp_piper_profile_v1',
  'youapp_ig_notif_seen_at_v1'
];

function clearUserScopedLocalStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    for (const key of USER_SCOPED_LOCAL_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

interface LocalProfileOverride {
  name?: string;
  avatarUrl?: string | null;
}

function readLocalProfileOverride(userId: string): LocalProfileOverride {
  if (!userId || typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_OVERRIDE_PREFIX + userId);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalProfileOverride(userId: string, patch: LocalProfileOverride) {
  if (!userId || typeof window === 'undefined') return;
  try {
    const prev = readLocalProfileOverride(userId);
    const merged: LocalProfileOverride = { ...prev, ...patch };
    localStorage.setItem(LOCAL_PROFILE_OVERRIDE_PREFIX + userId, JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors
  }
}

function isValidAvatarSource(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('data:image/'))
  );
}

function getOrCreateLocalGuestUser(): User {
  let guestId = 'guest_local_tv';
  try {
    const existing = localStorage.getItem(LOCAL_GUEST_STORAGE_KEY);
    if (existing && existing.startsWith('guest_')) {
      guestId = existing;
    } else {
      guestId = `guest_${typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(LOCAL_GUEST_STORAGE_KEY, guestId);
    }
  } catch {
    // Ignore storage errors in private mode
  }
  const override = readLocalProfileOverride(guestId);
  return {
    id: guestId,
    name: override.name?.trim() || 'Invitado TV',
    isAnonymous: true,
    avatarUrl: isValidAvatarSource(override.avatarUrl) ? override.avatarUrl : undefined
  };
}

function mapSupabaseSessionUser(rawUser: any): User {
  const email: string | undefined = rawUser?.email || undefined;
  const meta = rawUser?.user_metadata || {};
  const isAnonymous = Boolean(rawUser?.is_anonymous || !email);
  const override = readLocalProfileOverride(rawUser.id);
  const derivedName =
    override.name?.trim() ||
    meta.full_name ||
    meta.name ||
    (email ? email.split('@')[0] : 'Invitado TV');

  let avatarUrl: string | undefined;
  if (override.avatarUrl === null) {
    avatarUrl = undefined;
  } else if (isValidAvatarSource(override.avatarUrl)) {
    avatarUrl = override.avatarUrl;
  } else if (isValidAvatarSource(meta.avatar_url)) {
    avatarUrl = meta.avatar_url;
  }

  return {
    id: rawUser.id,
    email,
    name: derivedName,
    isAnonymous,
    avatarUrl
  };
}

export const useAtlasAuthStore = create<AtlasAuthState>((set, get) => ({
  user: null,
  loading: true,

  setUser: (user) => set({ user }),

  initAuth: () => {
    const recoverSessionWithRetry = async (source: string) => {
      const delays = [0, 1200, 3000, 6000];
      let lastErrMsg = '';
      for (let attempt = 0; attempt < delays.length; attempt += 1) {
        if (delays[attempt] > 0) {
          await new Promise((r) => setTimeout(r, delays[attempt]));
        }
        try {
          const { data: { session }, error } = await supabase.auth.getSession();
          if (session?.user) {
            const mapped = mapSupabaseSessionUser(session.user);
            if (!mapped.isAnonymous && mapped.email) writeCachedRegisteredUser(mapped);
            recordAuthDiag(`${source}:session_ok_attempt_${attempt}`);
            set({ user: mapped, loading: false });
            return;
          }
          if (error) {
            lastErrMsg = String((error as any)?.message || (error as any)?.name || 'auth_error');
          }
          // Si todavía hay token persistido (p. ej. el celular recién despertó sin red),
          // mantener el perfil registrado en pantalla y reintentar en vez de patear a Invitado TV.
          const stillHasToken = await hasStoredAuthSession();
          if (stillHasToken) {
            const cached = readCachedRegisteredUser();
            if (cached) {
              set({ user: cached, loading: false });
            }
            // En el penúltimo intento forzar refreshSession explícito
            if (attempt >= 1) {
              try {
                const refreshed = await supabase.auth.refreshSession();
                if (refreshed.data?.session?.user) {
                  const mapped = mapSupabaseSessionUser(refreshed.data.session.user);
                  if (!mapped.isAnonymous && mapped.email) writeCachedRegisteredUser(mapped);
                  recordAuthDiag(`${source}:refresh_recovered_attempt_${attempt}`);
                  set({ user: mapped, loading: false });
                  return;
                }
              } catch {
                // seguirá al siguiente intento
              }
            }
            continue;
          }
          break;
        } catch (err: any) {
          lastErrMsg = String(err?.message || 'exception');
        }
      }

      // Solo caer a Invitado TV si realmente ya no existe sesión guardada en localStorage ni IndexedDB
      const stillHasToken = await hasStoredAuthSession();
      if (stillHasToken) {
        const cached = readCachedRegisteredUser();
        if (cached) {
          recordAuthDiag(`${source}:offline_preserved_cached_user:${lastErrMsg.slice(0, 60)}`);
          set({ user: cached, loading: false });
          return;
        }
      }
      recordAuthDiag(`${source}:guest_fallback:${lastErrMsg.slice(0, 60) || 'no_token'}`);
      set({ user: getOrCreateLocalGuestUser(), loading: false });
    };

    void recoverSessionWithRetry('init');

    if (!authLifecycleListenersInitialized && typeof window !== 'undefined') {
      authLifecycleListenersInitialized = true;
      // Al volver la red o despertar el celular tras dormir toda la noche, re-sincronizar sesión automáticamente
      window.addEventListener('online', () => {
        void recoverSessionWithRetry('online');
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          void recoverSessionWithRetry('wake');
        }
      });
      window.addEventListener('storage', (ev) => {
        if (ev.key === SUPABASE_AUTH_STORAGE_KEY && ev.newValue) {
          void recoverSessionWithRetry('storage_sync');
        }
      });
    }

    if (!authSubscriptionInitialized) {
      authSubscriptionInitialized = true;
      supabase.auth.onAuthStateChange((event, session) => {
        const prevUser = get().user;
        if (session?.user) {
          const nextUser = mapSupabaseSessionUser(session.user);
          if (!nextUser.isAnonymous && nextUser.email) {
            writeCachedRegisteredUser(nextUser);
            syncPublicProfileDirectory(nextUser);
          }
          if (prevUser && (prevUser.isAnonymous || !prevUser.email) && !nextUser.isAnonymous && nextUser.email) {
            // Transición Invitado -> Cuenta Registrada: conservar continuidad sin bloquear el login si localStorage está lleno
            try {
              useWatchContinuityStore.getState().migrateGuestScope(prevUser.id, nextUser.id);
            } catch {
              // noop
            }
          } else if (
            prevUser &&
            !prevUser.isAnonymous &&
            prevUser.email &&
            !nextUser.isAnonymous &&
            prevUser.id !== nextUser.id
          ) {
            // Cambio directo entre dos cuentas registradas distintas: aislar datos locales
            clearUserScopedLocalStorage();
          }
          recordAuthDiag(`event:${event}`);
          set({ user: nextUser, loading: false });
        } else if (event === 'SIGNED_OUT') {
          if (explicitSignOutInProgress) {
            writeCachedRegisteredUser(null);
            recordAuthDiag('event:SIGNED_OUT_explicit');
            set({ user: getOrCreateLocalGuestUser(), loading: false });
            return;
          }
          // Verificar si otra pestaña conservó una sesión válida antes de pasar a Invitado TV
          void hasStoredAuthSession().then((stillValid) => {
            if (stillValid && !explicitSignOutInProgress) {
              void recoverSessionWithRetry('signed_out_check');
              return;
            }
            writeCachedRegisteredUser(null);
            recordAuthDiag('event:SIGNED_OUT_confirmed');
            set({ user: getOrCreateLocalGuestUser(), loading: false });
          });
        } else if (!prevUser || prevUser.isAnonymous) {
          set({ user: getOrCreateLocalGuestUser(), loading: false });
        }
      });
    }
  },

  updateUserProfile: async (patch) => {
    const current = get().user;
    if (!current) return;

    const cleanName = patch.name !== undefined ? (patch.name.trim() || (current.email ? current.email.split('@')[0] : 'Invitado TV')) : current.name;
    const nextAvatar =
      patch.avatarUrl === null
        ? undefined
        : patch.avatarUrl !== undefined
          ? (isValidAvatarSource(patch.avatarUrl) ? patch.avatarUrl : undefined)
          : current.avatarUrl;

    writeLocalProfileOverride(current.id, {
      ...(patch.name !== undefined ? { name: cleanName } : {}),
      ...(patch.avatarUrl !== undefined ? { avatarUrl: nextAvatar ?? null } : {})
    });

    set({
      user: {
        ...current,
        name: cleanName,
        avatarUrl: nextAvatar
      }
    });

    if (!current.isAnonymous && current.email) {
      syncPublicProfileDirectory({ ...current, name: cleanName, avatarUrl: nextAvatar });
      try {
        await supabase.auth.updateUser({
          data: {
            full_name: cleanName,
            name: cleanName,
            avatar_url: nextAvatar ?? null
          }
        });
      } catch {
        // Local override keeps UI consistent even if metadata update is rate-limited
      }

      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) {
          await fetch('/api/user/profile', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${session.access_token}`
            },
            body: JSON.stringify({
              display_name: cleanName,
              avatar_url: nextAvatar ?? null
            })
          });
        }
      } catch {
        // Non-blocking profile table sync
      }
    }
  },

  signOut: async () => {
    const prev = get().user;
    explicitSignOutInProgress = true;
    markExplicitSignOut(true);
    try {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
      await clearAllAuthStorageHard();
    } finally {
      window.setTimeout(() => {
        explicitSignOutInProgress = false;
        markExplicitSignOut(false);
      }, 1500);
    }
    writeCachedRegisteredUser(null);
    recordAuthDiag('explicit_sign_out');
    if (prev && !prev.isAnonymous && prev.email) {
      clearUserScopedLocalStorage();
    }
    set({ user: getOrCreateLocalGuestUser(), loading: false });
  }
}));

// Alias for semantic clarity
export const useAtlasUserStore = useAtlasAuthStore;
