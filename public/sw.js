// public/sw.js - Campus Resource Finder Service Worker
// v3: also pre-caches the built JS/CSS bundles, so the app loads offline
// even if the worker was installed during that same page load.
// v4: keeps the saved page up to date after each online visit (offline banner, emergency contacts).
// v5: shows push notifications (Beach Bites alerts, new campus events) and opens them on tap.
// v6: never caches Vite dev files or Socket.IO traffic, and only saves API answers that
//     are worth reading offline (not uploads, auth or push calls).
// v7: also falls back to saved data when the server is running but can't reach the
//     database (no internet → the server answers 500/502/503), e.g. with npm run start + npm run client.
const CACHE_NAME = 'beach-perks-pwa-v7';

function offlineApiResponse() {
  return new Response(JSON.stringify({ error: 'Offline mode: Data unavailable' }), {
    status: 503,
    headers: { 'Content-Type': 'application/json' },
  });
}

// Requests the worker must not touch: Vite's dev server files (cached copies would
// show old code while you edit), live Socket.IO traffic, and the worker itself.
function isBypassed(url) {
  return (
    url.pathname.startsWith('/@') || // /@vite/client, /@react-refresh, /@fs/...
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/socket.io/') ||
    url.pathname === '/sw.js' ||
    url.searchParams.has('t') // Vite hot-reload timestamps
  );
}

// API answers to keep for offline reading. Sign-in, push and live search are left out.
function isCacheableApi(url) {
  if (!url.pathname.startsWith('/api/')) return false;
  return !(
    url.pathname.startsWith('/api/auth') ||
    url.pathname.startsWith('/api/v1/auth') ||
    url.pathname.startsWith('/api/push')
  );
}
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
  if (isBypassed(url)) return;

  // Sign-in and push calls always go to the network.
  if (url.pathname.startsWith('/api/') && !isCacheableApi(url)) return;

  // API: network first, fall back to the last saved response when offline.
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(event.request)
        .then(async (response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
            return response;
          }
          // Server is up but its database isn't reachable (or the dev proxy can't reach the
          // server): use the last good copy if there is one.
          if (response.status >= 500) {
            const cached = await caches.match(event.request);
            if (cached) return cached;
          }
          return response;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || offlineApiResponse()))
    );
    return;
  }

  // Page loads: network first so new builds show up, cached page when offline.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          // Save the latest page so the newest build (and its bundles) loads offline.
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('/index.html').then((cached) => cached || caches.match('/')))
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

// ---------------- Push notifications ----------------
// The server sends { title, body, url, tag }. Shown even when the app is closed.
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'CSULB Campus Resource Finder';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      tag: data.tag || undefined,
      data: { url: data.url || '/' },
    })
  );
});

// Tapping a notification focuses an open app window (or opens one) at the alert's link.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(
    (async () => {
      // Links to other sites (like CSULB Engage) open in a new window.
      if (new URL(target).origin !== self.location.origin) return self.clients.openWindow(target);
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
          await client.navigate(target).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })()
  );
});