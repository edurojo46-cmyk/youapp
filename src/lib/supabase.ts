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

const safeAuthStorage = {
  getItem: async (key: string): Promise<string | null> => {
    if (typeof window === 'undefined') return null;
    try {
      const localVal = window.localStorage.getItem(key);
      if (localVal) return localVal;
    } catch {
      // fallback a IndexedDB
    }
    const mirrorVal = await idbGet(key);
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
    try {
      window.localStorage.removeItem(key);
    } catch {
      // noop
    }
    await idbRemove(key);
  }
};

// Mutex en memoria sin navigator.locks (evita LockAcquireTimeoutError al despertar Chrome Android / Safari iOS)
const inMemoryLocks = new Map<string, Promise<unknown>>();
async function safeInMemoryLock<R>(name: string, _acquireTimeout: number, fn: () => Promise<R>): Promise<R> {
  const prev = inMemoryLocks.get(name) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current);
  inMemoryLocks.set(name, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (inMemoryLocks.get(name) === chained) {
      inMemoryLocks.delete(name);
    }
  }
}

// Creamos el cliente de Supabase con persistencia blindada para móvil y desktop
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: safeAuthStorage,
    lock: safeInMemoryLock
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
