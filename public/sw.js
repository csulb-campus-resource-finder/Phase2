// public/sw.js - Campus Resource Finder Service Worker
// v3–v7: offline shell + bundles, saved API answers, push notifications, skips Vite dev files.
// v8: waits for cache writes, only deletes this app's old caches, skips no-store/private answers,
//     checks notification links, caches the app icons + manifest, and notifications show the
//     app icon, buzz on phones and also appear as a banner inside the page when it is open.

const CACHE_NAME = 'beach-perks-pwa-v8';
const CACHE_PREFIX = 'beach-perks-pwa-';

function offlineApiResponse() {
  return new Response(
    JSON.stringify({ error: 'Offline mode: Data unavailable' }),
    {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    }
  );
}

// Requests the worker must not touch: Vite development files,
// live Socket.IO traffic, and the service worker itself.
function isBypassed(url) {
  return (
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/socket.io/') ||
    url.pathname === '/sw.js' ||
    url.searchParams.has('t')
  );
}

// API answers to keep for offline reading.
// Authentication and push endpoints are never cached.
function isCacheableApi(url) {
  if (!url.pathname.startsWith('/api/')) return false;

  return !(
    url.pathname.startsWith('/api/auth') ||
    url.pathname.startsWith('/api/v1/auth') ||
    url.pathname.startsWith('/api/push')
  );
}

const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

// Check whether a response is safe to cache.
function canCacheResponse(response) {
  if (!response || !response.ok || response.type === 'opaque') {
    return false;
  }

  const cacheControl = response.headers.get('Cache-Control') || '';

  if (/\b(no-store|private)\b/i.test(cacheControl)) {
    return false;
  }

  return true;
}

// Install: cache the page shell and built JS/CSS bundles.
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      console.log('[Service Worker] Pre-caching offline shell assets');

      await Promise.all(
        SHELL.map(async (url) => {
          try {
            await cache.add(url);
          } catch (err) {
            console.warn('[Service Worker] Skipped', url, err);
          }
        })
      );

      // Find the built Vite bundles referenced by index.html.
      try {
        const response = await fetch('/index.html', {
          cache: 'no-store',
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const html = await response.text();

        const assetUrls = Array.from(
          new Set(
            [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)]
              .map((match) => match[1])
          )
        );

        await Promise.all(
          assetUrls.map(async (url) => {
            try {
              await cache.add(url);
            } catch (err) {
              console.warn('[Service Worker] Skipped', url, err);
            }
          })
        );

        console.log('[Service Worker] Pre-cached bundles:', assetUrls);
      } catch (err) {
        console.warn(
          '[Service Worker] Could not pre-cache bundles',
          err
        );
      }

      await self.skipWaiting();
    })()
  );
});

// Activate: remove only older Campus Resource Finder caches.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();

      await Promise.all(
        cacheNames
          .filter(
            (name) =>
              name.startsWith(CACHE_PREFIX) &&
              name !== CACHE_NAME
          )
          .map(async (name) => {
            console.log('[Service Worker] Deleting old cache:', name);
            await caches.delete(name);
          })
      );

      await self.clients.claim();

      console.log('[Service Worker] Activated:', CACHE_NAME);
    })()
  );
});

// Fetch: handle API requests, navigation and static assets.
self.addEventListener('fetch', (event) => {
  // Only GET requests can be cached.
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Leave other websites alone.
  if (url.origin !== self.location.origin) return;

  if (isBypassed(url)) return;

  // Authentication and push requests always go to the network.
  if (
    url.pathname.startsWith('/api/') &&
    !isCacheableApi(url)
  ) {
    return;
  }

  // API: network first, then use saved data if unavailable.
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(event.request);

          if (response.ok) {
            if (canCacheResponse(response)) {
              const cache = await caches.open(CACHE_NAME);

              await cache.put(
                event.request,
                response.clone()
              );
            }

            return response;
          }

          // Use previously saved data when the backend or database
          // returns a server error.
          if (response.status >= 500) {
            const cached = await caches.match(event.request);

            if (cached) return cached;
          }

          return response;
        } catch (err) {
          console.warn('[Service Worker] API request failed:', err);

          const cached = await caches.match(event.request);

          return cached || offlineApiResponse();
        }
      })()
    );

    return;
  }

  // Navigation: network first so users receive the latest application.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(event.request);

          // Only save real app pages. Opening /manifest.webmanifest or an icon
          // in the address bar must not replace the saved offline page.
          const isHtml = (response.headers.get('Content-Type') || '').includes('text/html');

          if (response.ok && isHtml) {
            const cache = await caches.open(CACHE_NAME);

            await cache.put(
              '/index.html',
              response.clone()
            );
          }

          return response;
        } catch (err) {
          console.warn(
            '[Service Worker] Navigation offline:',
            err
          );

          const cached =
            await caches.match('/index.html') ||
            await caches.match('/');

          return cached || Response.error();
        }
      })()
    );

    return;
  }

  // Static files (JS, CSS, images): cache first.
  event.respondWith(
    (async () => {
      const cached = await caches.match(event.request);

      if (cached) return cached;

      try {
        const response = await fetch(event.request);

        if (canCacheResponse(response)) {
          const cache = await caches.open(CACHE_NAME);

          await cache.put(
            event.request,
            response.clone()
          );
        }

        return response;
      } catch (err) {
        console.warn(
          '[Service Worker] Static asset unavailable:',
          err
        );

        return Response.error();
      }
    })()
  );
});

// ---------------- Push notifications ----------------
// Server sends { title, body, url, tag }.
// Notifications work even when the app is closed.
self.addEventListener('push', (event) => {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {
      body: event.data ? event.data.text() : '',
    };
  }

  const title = data.title || 'CSULB Campus Resource Finder';

  let notificationUrl = '/';

  try {
    const parsedUrl = new URL(
      data.url || '/',
      self.location.origin
    );

    if (
      parsedUrl.protocol === 'https:' ||
      parsedUrl.protocol === 'http:'
    ) {
      notificationUrl = parsedUrl.href;
    }
  } catch {
    notificationUrl = '/';
  }

  event.waitUntil(
    (async () => {
      // The phone/computer banner. Shown even when the app is closed.
      await self.registration.showNotification(title, {
        body: data.body || '',
        tag: data.tag || undefined,
        renotify: Boolean(data.tag), // buzz again if an alert with the same tag is updated
        icon: '/icons/icon-192.png',
        badge: '/icons/badge-72.png',
        vibrate: [120, 60, 120],
        data: {
          url: notificationUrl,
        },
      });

      // If the app is open, show the same alert inside the page too
      // (src/components/NotificationCenter.tsx).
      const windows = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      for (const client of windows) {
        client.postMessage({
          type: 'crf-push',
          title,
          body: data.body || '',
          url: notificationUrl,
        });
      }
    })()
  );
});

// Tapping a notification focuses an open app window
// or opens a new window at the notification link.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  let target = self.location.origin + '/';

  try {
    const parsedUrl = new URL(
      event.notification.data?.url || '/',
      self.location.origin
    );

    if (
      parsedUrl.protocol === 'https:' ||
      parsedUrl.protocol === 'http:'
    ) {
      target = parsedUrl.href;
    }
  } catch {
    target = self.location.origin + '/';
  }

  event.waitUntil(
    (async () => {
      const targetUrl = new URL(target);

      // External links, such as CSULB Engage, open separately.
      if (targetUrl.origin !== self.location.origin) {
        return self.clients.openWindow(target);
      }

      const windows = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      for (const client of windows) {
        if (
          new URL(client.url).origin === self.location.origin &&
          'focus' in client
        ) {
          try {
            await client.navigate(target);
          } catch (err) {
            console.warn(
              '[Service Worker] Could not navigate existing window:',
              err
            );
          }

          return client.focus();
        }
      }

      return self.clients.openWindow(target);
    })()
  );
});