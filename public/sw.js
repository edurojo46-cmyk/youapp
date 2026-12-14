/* YOUAPP Safe Offline Service Worker v2
 * - Network-First for HTML navigations (never stuck on stale deploys)
 * - Cache-First for content-hashed /assets/* and static icons/manifest
 * - Cache-First for user-downloaded legal public-domain/CC Audio 24/7 (youapp-offline-audio-v1)
 * - NEVER caches YouTube streams/embeds, Supabase Auth/API, or /version.json
 */
const SHELL_CACHE = 'youapp-shell-v3';
const OFFLINE_AUDIO_CACHE = 'youapp-offline-audio-v1';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== OFFLINE_AUDIO_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // 1. Legal user-downloaded Audio 24/7 (Archive.org / CC / public-domain MP3s)
  // Check our dedicated offline audio cache first before hitting the network.
  if (
    url.origin !== self.location.origin &&
    (req.destination === 'audio' || /\.(mp3|ogg|m4a|wav|flac)(\?|$)/i.test(url.pathname))
  ) {
    event.respondWith(
      caches.open(OFFLINE_AUDIO_CACHE).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: false });
        if (cached) return cached;
        return fetch(req);
      })
    );
    return;
  }

  // Only handle same-origin requests beyond offline audio cache
  if (url.origin !== self.location.origin) return;

  // Never cache version checks or API endpoints
  if (url.pathname === '/version.json' || url.pathname.startsWith('/api/')) {
    return;
  }

  // 2. HTML Navigations: Network-First with SPA fallback to cached /index.html
  if (req.mode === 'navigate' || req.destination === 'document') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put('/index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);
          return (await cache.match(req)) || (await cache.match('/index.html')) || (await cache.match('/'));
        })
    );
    return;
  }

  // 3. Content-hashed JS/CSS/fonts/images under /assets/ or icons: Cache-First (NUNCA cachear ni servir archivos de 0 bytes)
  if (
    url.pathname.startsWith('/assets/') ||
    /\.(svg|png|jpg|jpeg|webp|woff2?|ico|json)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) {
          const cachedLen = cached.headers.get('content-length');
          if (cachedLen !== '0') {
            try {
              const size = (await cached.clone().blob()).size;
              if (size > 0) return cached;
            } catch {
              return cached;
            }
          }
          await cache.delete(req).catch(() => {});
        }
        const res = await fetch(req);
        if (res && res.ok) {
          const resLen = res.headers.get('content-length');
          if (resLen !== '0') {
            try {
              const bodySize = (await res.clone().blob()).size;
              if (bodySize > 0) {
                cache.put(req, res.clone()).catch(() => {});
              }
            } catch {
              // skip caching if unreadable
            }
          }
        }
        return res;
      })
    );
  }
});
