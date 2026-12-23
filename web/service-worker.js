'use strict';

// The Pages build prepends the public file list and the content fingerprint.
const scope = new URL(self.registration.scope);
const cachePrefix = 'little-luggage-app:' + scope.pathname + ':';
const cacheName = cachePrefix + APP_VERSION;
const index = new URL(APP_SHELL, scope).href;
const manifest = new URL('manifest.webmanifest', scope).href;
const assets = new Set(APP_FILES.map(path => new URL(path, scope).href));
const versionedAssets = new URL('assets/', scope).pathname;
const taskIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...assets].map(url => new Request(url, { cache: 'reload' })));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const older = (await caches.keys()).filter(key => key.startsWith(cachePrefix) && key !== cacheName);
    // Keep the previous release available to any open tab finishing a draft.
    await Promise.all(older.slice(0, -1).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'LITTLE_LUGGAGE_RELOAD') event.waitUntil(self.skipWaiting());
});

self.addEventListener('push', event => {
  let task;
  try { task = event.data?.json()?.task; } catch { /* Show a generic alert. */ }
  // The push relay sends compact UUIDs for invitations and standard UUIDs for tasks.
  const trip = typeof task === 'string' && /^[a-f0-9]{32}$/i.test(task)
    ? task.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5') : null;
  const valid = typeof task === 'string' && taskIdPattern.test(task);
  event.waitUntil(self.registration.showNotification('Little Luggage', {
    body: trip ? 'You’ve been added to a trip. Tap to open it.' : 'You have a new trip task. Tap to open it.',
    icon: new URL('icons/boy-and-suitcase-oat-192.png', scope).href,
    tag: trip ? 'trip-invite-' + trip : valid ? 'trip-task-' + task : 'trip-task',
    data: { trip, task: valid ? task : null },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const task = event.notification.data?.task;
  const trip = event.notification.data?.trip;
  const hash = typeof trip === 'string' && taskIdPattern.test(trip) ? 'trip=' + trip : typeof task === 'string' && taskIdPattern.test(task) ? 'task=' + task : 'tasks';
  const target = new URL('#' + hash, scope).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(client => {
      const url = new URL(client.url);
      return url.origin === scope.origin && [scope.pathname, scope.pathname + 'index.html'].includes(url.pathname);
    });
    if (existing) {
      try {
        const focused = await existing.focus();
        if (focused) {
          focused.postMessage({ type: 'OPEN_TRIP_TASK', hash });
          return;
        }
      } catch { /* Open a window if the original one closed. */ }
    }
    await self.clients.openWindow(target);
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin) return;
  if (request.mode === 'navigate' && [scope.pathname, scope.pathname + 'index.html'].includes(url.pathname)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(index)).then(page => page ?? fetch(request)));
  } else if (url.href === manifest) {
    event.respondWith((async () => {
      // The browser can check home-screen metadata independently of Reload app.
      const latest = await fetch(request, { cache: 'no-cache' }).catch(() => null);
      if (latest?.ok) return latest;
      const cache = await caches.open(cacheName);
      return await cache.match(manifest) ?? latest ?? Response.error();
    })());
  } else if (assets.has(url.href)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(request)).then(response => response ?? fetch(request)));
  } else if (url.pathname.startsWith(versionedAssets)) {
    event.respondWith((async () => {
      for (const key of (await caches.keys()).filter(name => name.startsWith(cachePrefix))) {
        const cached = await (await caches.open(key)).match(request);
        if (cached) return cached;
      }
      return fetch(request);
    })());
  }
});
