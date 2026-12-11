import { createClient } from '@supabase/supabase-js';
import { reclaimSafeLocalStorageSpace } from './tv/watchContinuityStore';

const getEnvVar = (name: string) => {
  let val = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env[name] : undefined;
  if (!val && typeof process !== 'undefined' && process.env) {
    val = process.env[name];
  }
  if (!val) {
    throw new Error(`Missing required configuration: ${name}`);
  }
  return val;
};

export const supabaseUrl = getEnvVar('VITE_SUPABASE_URL');
export const supabaseAnonKey = getEnvVar('VITE_SUPABASE_ANON_KEY');

// ── ESPEJO PERSISTENTE EN INDEXEDDB PARA SESIONES MÓVILES ──
// Si el navegador móvil llena localStorage (QuotaExceededError) o limpia claves,
// el refresh_token sigue intacto en IndexedDB y se restaura automáticamente.
const AUTH_IDB_NAME = 'youapp_auth_mirror_v1';
const AUTH_IDB_STORE = 'kv';

function openAuthMirrorDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(AUTH_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        try {
          if (!req.result.objectStoreNames.contains(AUTH_IDB_STORE)) {
            req.result.createObjectStore(AUTH_IDB_STORE);
          }
        } catch {
          // noop
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet(key: string): Promise<string | null> {
  const db = await openAuthMirrorDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUTH_IDB_STORE, 'readonly');
      const req = tx.objectStore(AUTH_IDB_STORE).get(key);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet(key: string, value: string): Promise<void> {
  const db = await openAuthMirrorDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUTH_IDB_STORE, 'readwrite');
      tx.objectStore(AUTH_IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbRemove(key: string): Promise<void> {
  const db = await openAuthMirrorDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUTH_IDB_STORE, 'readwrite');
      tx.objectStore(AUTH_IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

let explicitSignOutActive = false;

/** Marca que el usuario tocó explícitamente «Cerrar sesión» para permitir borrar el espejo IndexedDB */
export function markExplicitSignOut(active: boolean): void {
  explicitSignOutActive = active;
}

/** Borra de forma garantizada todos los tokens de sesión de localStorage e IndexedDB */
export async function clearAllAuthStorageHard(): Promise<void> {
  explicitSignOutActive = true;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SUPABASE_AUTH_STORAGE_KEY);
    // Limpiar cualquier key residual sb-*-auth-token*
    for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
      const k = window.localStorage.key(i);
      if (k && /^sb-.*-auth-token/i.test(k)) {
        window.localStorage.removeItem(k);
      }
    }
  } catch {
    // noop
  }
  await idbRemove(SUPABASE_AUTH_STORAGE_KEY);
}

export const SUPABASE_AUTH_STORAGE_KEY = (() => {
  try {
    const ref = new URL(supabaseUrl).hostname.split('.')[0];
    return `sb-${ref}-auth-token`;
  } catch {
    return 'sb-youapp-auth-token';
  }
})();

export async function hasStoredAuthSession(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    const localVal = window.localStorage.getItem(SUPABASE_AUTH_STORAGE_KEY);
    if (localVal && localVal.includes('refresh_token')) return true;
  } catch {
    // noop
  }
  const mirrorVal = await idbGet(SUPABASE_AUTH_STORAGE_KEY);
  return Boolean(mirrorVal && mirrorVal.includes('refresh_token'));
}

function parseExpiresAt(raw: string | null): number {
  if (!raw) return 0;
  try {
    const parsed = JSON.parse(raw);
    return Number(parsed?.expires_at || 0);
  } catch {
    return 0;
  }
}

const safeAuthStorage = {
  getItem: async (key: string): Promise<string | null> => {
    if (typeof window === 'undefined') return null;
    let localVal: string | null = null;
    try {
      localVal = window.localStorage.getItem(key);
    } catch {
      localVal = null;
    }
    const mirrorVal = await idbGet(key);

    // Si existen ambos, elegir SIEMPRE el más fresco (evita que una pestaña vieja pise un token recién rotado)
    if (localVal && mirrorVal) {
      const localExp = parseExpiresAt(localVal);
      const mirrorExp = parseExpiresAt(mirrorVal);
      if (mirrorExp > localExp) {
        try {
          window.localStorage.setItem(key, mirrorVal);
        } catch {
          // sigue en IndexedDB
        }
        return mirrorVal;
      }
      return localVal;
    }

    if (localVal) return localVal;

    if (mirrorVal) {
      try {
        window.localStorage.setItem(key, mirrorVal);
      } catch {
        reclaimSafeLocalStorageSpace(true);
        try {
          window.localStorage.setItem(key, mirrorVal);
        } catch {
          // sigue viviendo en IndexedDB
        }
      }
      return mirrorVal;
    }
    return null;
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Cuota llena en móvil: liberar cachés descartables y reintentar
      reclaimSafeLocalStorageSpace(true);
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // Aunque localStorage siga lleno, el espejo IndexedDB conserva el token
      }
    }
    await idbSet(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    if (typeof window === 'undefined') return;
    // Protección multi-pestaña en móvil: si NO fue un cierre explícito del usuario
    // y otra pestaña acaba de guardar una sesión fresca (expires_at en el futuro),
    // NO destruir la sesión válida por un error de pestaña rezagada.
    if (!explicitSignOutActive && key === SUPABASE_AUTH_STORAGE_KEY) {
      const mirrorVal = await idbGet(key);
      const mirrorExp = parseExpiresAt(mirrorVal);
      if (mirrorExp * 1000 > Date.now() + 60_000) {
        try {
          if (mirrorVal) window.localStorage.setItem(key, mirrorVal);
        } catch {
          // noop
        }
        return;
      }
    }
    try {
      window.localStorage.removeItem(key);
    } catch {
      // noop
    }
    await idbRemove(key);
  }
};

// Creamos el cliente de Supabase con persistencia blindada (lockless nativo v2.112+ + espejo IndexedDB)
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: SUPABASE_AUTH_STORAGE_KEY,
    storage: safeAuthStorage
  },
  realtime: {
    params: {
      eventsPerSecond: 20
    }
  }
});


// Función auxiliar para saber si estamos usando el mock (sin claves reales)
export const isSupabaseConfigured = () => {
  return typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL !== undefined;
};
