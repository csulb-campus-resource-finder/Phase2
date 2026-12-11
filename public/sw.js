// public/sw.js - Campus Resource Finder Service Worker
// v3: also pre-caches the built JS/CSS bundles, so the app loads offline
// even if the worker was installed during that same page load.
const CACHE_NAME = 'beach-perks-pwa-v3';
const SHELL = ['/', '/index.html'];

// Install: cache the page shell, then every /assets/ file that index.html links to.
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      console.log('[Service Worker] Pre-caching offline shell assets');

      // Cache '/' and '/index.html'; skip any that fail instead of failing the install.
      await Promise.all(
        SHELL.map((url) => cache.add(url).catch((err) => console.warn('[Service Worker] Skipped', url, err)))
      );

      // Read index.html and find the hashed bundle files Vite built (e.g. /assets/index-abc123.js).
      try {
        const res = await fetch('/index.html', { cache: 'no-store' });
        const html = await res.text();
        const assetUrls = Array.from(
          new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]))
        );
        await Promise.all(
          assetUrls.map((url) => cache.add(url).catch((err) => console.warn('[Service Worker] Skipped', url, err)))
        );
        console.log('[Service Worker] Pre-cached bundles:', assetUrls);
      } catch (err) {
        console.warn('[Service Worker] Could not pre-cache bundles', err);
      }
    })()
  );
  self.skipWaiting();
});

// Activate: delete caches from older versions.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          .filter((name) => name !== CACHE_NAME)
          .map((name) => {
            console.log('[Service Worker] Deleting old cache:', name);
            return caches.delete(name);
          })
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  // Only GET requests can be cached; POST/PUT/DELETE go straight to the network.
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  // Leave other sites (Google Maps, fonts, extensions) alone.
  if (url.origin !== self.location.origin) return;

  // API: network first, fall back to the last saved response when offline.
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(event.request).then(
            (cached) =>
              cached ||
              new Response(JSON.stringify({ error: 'Offline mode: Data unavailable' }), {
                status: 503,
                headers: { 'Content-Type': 'application/json' },
              })
          )
        )
    );
    return;
  }

  // Page loads: network first so new builds show up, cached page when offline.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() =>
        caches.match('/index.html').then((cached) => cached || caches.match('/'))
      )
    );
    return;
  }

  // Static files (JS, CSS, images): cache first, and save anything new for offline use.
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => Response.error());
    })
  );
});