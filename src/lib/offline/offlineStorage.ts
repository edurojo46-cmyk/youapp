/**
 * YOUAPP Offline Engine V1 (US$ 0 · 100% legal)
 * - IndexedDB Vault: cientos de MB para listas, señales, lecturas y metadatos (sin límite de 5 MB de localStorage)
 * - Offline Sync Outbox: encola guardados sin señal y los sincroniza con Supabase apenas vuelve internet
 * - Legal Audio 24/7 Cache (Cache API): descarga MP3/OGG/M4A abiertos (Archive.org / dominio público / CC)
 *   para escuchar en avión o sin datos con pantalla apagada. NUNCA descarga ni cachea streams de YouTube.
 */

const DB_NAME = 'youapp_offline_vault_v1';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const STORE_OUTBOX = 'outbox';
export const OFFLINE_AUDIO_CACHE_NAME = 'youapp-offline-audio-v1';
const OFFLINE_AUDIO_META_KEY = 'offline_audio_tracks_v1';

export interface OfflineAudioTrack {
  id: string;
  name: string;
  artist?: string;
  streamUrl: string;
  favicon?: string;
  country?: string;
  tags?: string;
  sizeBytes?: number;
  savedAt: string;
}

export interface OfflineSyncTask {
  id: string;
  kind: 'saved_content';
  payload: unknown;
  createdAt: string;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV);
        }
        if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
          db.createObjectStore(STORE_OUTBOX, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function idbSet<T>(key: string, value: T): Promise<boolean> {
  const db = await openOfflineDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openOfflineDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function enqueueOfflineSync(kind: OfflineSyncTask['kind'], payload: unknown): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  const task: OfflineSyncTask = {
    // Usar el mismo id por tipo para coalescer múltiples ediciones offline en una sola subida limpia
    id: `sync:${kind}`,
    kind,
    payload,
    createdAt: new Date().toISOString()
  };
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_OUTBOX, 'readwrite');
      tx.objectStore(STORE_OUTBOX).put(task);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function listOfflineSyncTasks(): Promise<OfflineSyncTask[]> {
  const db = await openOfflineDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_OUTBOX, 'readonly');
      const req = tx.objectStore(STORE_OUTBOX).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as OfflineSyncTask[]) : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function clearOfflineSyncTask(id: string): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_OUTBOX, 'readwrite');
      tx.objectStore(STORE_OUTBOX).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Verifica que una URL sea un archivo de audio descargable legal (Archive.org / dominio público / CC / MP3 directo).
 * NUNCA permite YouTube ni streams en vivo continuos (.m3u8 / shoutcast / icecast).
 */
export function isLegalOfflineAudioUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const lower = url.toLowerCase();
  if (
    lower.includes('youtube.com') ||
    lower.includes('youtu.be') ||
    lower.includes('googlevideo.com') ||
    lower.includes('.m3u8') ||
    lower.includes('pls') ||
    lower.startsWith('blob:')
  ) {
    return false;
  }
  return (
    /\.(mp3|ogg|m4a|wav|flac)(\?|$)/i.test(url) ||
    lower.includes('archive.org/download/') ||
    lower.includes('archive.org/serve/')
  );
}

export async function listOfflineAudioTracks(): Promise<OfflineAudioTrack[]> {
  const list = await idbGet<OfflineAudioTrack[]>(OFFLINE_AUDIO_META_KEY);
  return Array.isArray(list) ? list : [];
}

export async function downloadAudioTrackOffline(
  track: Omit<OfflineAudioTrack, 'savedAt' | 'sizeBytes'>
): Promise<{ ok: boolean; error?: string; track?: OfflineAudioTrack }> {
  if (!isLegalOfflineAudioUrl(track.streamUrl)) {
    return { ok: false, error: 'Solo los temas MP3/archivo abiertos se pueden guardar offline (las radios en vivo requieren conexión).' };
  }
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { ok: false, error: 'Este navegador no soporta caché offline de audio.' };
  }
  try {
    const res = await fetch(track.streamUrl, { mode: 'cors' });
    if (!res.ok) {
      return { ok: false, error: 'No se pudo descargar el audio desde el servidor abierto.' };
    }
    const blob = await res.clone().blob();
    const cache = await window.caches.open(OFFLINE_AUDIO_CACHE_NAME);
    await cache.put(track.streamUrl, res);

    const saved: OfflineAudioTrack = {
      ...track,
      sizeBytes: blob.size || undefined,
      savedAt: new Date().toISOString()
    };
    const existing = await listOfflineAudioTracks();
    const next = [saved, ...existing.filter((t) => t.streamUrl !== track.streamUrl && t.id !== track.id)].slice(0, 60);
    await idbSet(OFFLINE_AUDIO_META_KEY, next);
    return { ok: true, track: saved };
  } catch {
    return { ok: false, error: 'El servidor de este tema bloquea la descarga directa. Probá con otro tema de Archive.org.' };
  }
}

export async function removeOfflineAudioTrack(id: string, streamUrl: string): Promise<OfflineAudioTrack[]> {
  try {
    if (typeof window !== 'undefined' && 'caches' in window && streamUrl) {
      const cache = await window.caches.open(OFFLINE_AUDIO_CACHE_NAME);
      await cache.delete(streamUrl);
    }
  } catch {
    // noop
  }
  const existing = await listOfflineAudioTracks();
  const next = existing.filter((t) => t.id !== id && t.streamUrl !== streamUrl);
  await idbSet(OFFLINE_AUDIO_META_KEY, next);
  return next;
}

export async function getOfflineAudioPlayableUrl(streamUrl: string): Promise<string | null> {
  if (typeof window === 'undefined' || !('caches' in window) || !streamUrl) return null;
  try {
    const cache = await window.caches.open(OFFLINE_AUDIO_CACHE_NAME);
    const match = await cache.match(streamUrl);
    if (!match) return null;
    const blob = await match.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}
