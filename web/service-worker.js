'use strict';

// The Pages build prepends the public file list and the content fingerprint.
const scope = new URL(self.registration.scope);
const cachePrefix = 'little-luggage-app:' + scope.pathname + ':';
const cacheName = cachePrefix + APP_VERSION;
const index = new URL(APP_SHELL, scope).href;
const assets = new Set(APP_FILES.map(path => new URL(path, scope).href));
const versionedAssets = new URL('assets/', scope).pathname;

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

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin) return;
  if (request.mode === 'navigate' && [scope.pathname, scope.pathname + 'index.html'].includes(url.pathname)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(index)).then(page => page ?? fetch(request)));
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
