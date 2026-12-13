// ============================================================================
// DROP — Service Worker PWA Production (App Shell + Hors-Ligne Fiable)
// ============================================================================
const CACHE_VERSION = 'drop-pwa-v9';
const APP_SHELL_CACHE = `${CACHE_VERSION}-shell`;
const IMAGE_CACHE = `${CACHE_VERSION}-images`;

const APP_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/drop-logo.webp',
  '/drop-update-headphones.png',
  '/auth-hero-drop.webp',
  '/auth-hero-portrait.png',
  '/session-lock-devices.webp',
  '/sub-header-ornament.png',
  '/sub-vip-gold-badge.png',
  '/sub-vip-purple-badge.png',
  '/sub-gold-coins.png',
  '/icon-192.png',
  '/icon-512.png',
];

self.addEventListener('install', (event) => {
  // N'appelle JAMAIS self.skipWaiting() automatiquement : attend explicitement le clic utilisateur (SKIP_WAITING).
  event.waitUntil(
    caches
      .open(APP_SHELL_CACHE)
      .then((cache) => cache.addAll(APP_SHELL_URLS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => !k.startsWith(CACHE_VERSION))
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
      .then(() =>
        self.clients.matchAll({ type: 'window' }).then((clients) => {
          clients.forEach((client) => client.postMessage({ type: 'DROP_SW_ACTIVATED' }));
        })
      )
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Ne JAMAIS mettre en cache /version.json, /sw.js ni les routes API/SSE
  if (
    url.pathname === '/version.json' ||
    url.pathname === '/sw.js' ||
    url.pathname.startsWith('/api/')
  ) {
    return;
  }

  // Navigation SPA : NetworkFirst avec fallback App Shell hors-ligne
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(APP_SHELL_CACHE).then((c) => c.put('/index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Pochettes & images : StaleWhileRevalidate borné
  if (request.destination === 'image') {
    event.respondWith(
      caches.open(IMAGE_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res.ok) cache.put(request, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
    return;
  }

  // Assets statiques versionnés (/assets/*) : CacheFirst
  if (url.origin === self.location.origin && url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(APP_SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const fresh = await fetch(request);
        if (fresh.ok) cache.put(request, fresh.clone());
        return fresh;
      })
    );
  }
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
