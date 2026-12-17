// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Service worker: makes the game installable and playable offline.
// - The page itself is fetched from the network first, revalidated (so updates arrive), falling back to cache.
// - Hashed assets are served from cache once fetched.
// - /api/ requests are never cached here: the game already falls back to seed data when offline.
const CACHE = 'powered-land-v6';
const SHELL = ['./', './index.html', './favicon-64.png', './manifest.webmanifest', './icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  const isPage = req.mode === 'navigate' || url.pathname.endsWith('/index.html');
  if (isPage) {
    event.respondWith(
      // Always revalidate the page with the server (bypassing the browser's 10-minute HTTP cache),
      // so a new release reaches players on their next visit.
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html', { ignoreVary: true }).then((hit) => hit || Response.error())),
    );
    return;
  }
  const save = (res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
    }
    return res;
  };
  // Data files (sprite lists, manifests): network first, so new buildings and tracks appear at once.
  if (url.pathname.endsWith('.json') || url.pathname.endsWith('.webmanifest')) {
    event.respondWith(fetch(req, { cache: 'no-cache' }).then(save).catch(() => caches.match(req, { ignoreVary: true }).then((hit) => hit || Response.error())));
    return;
  }
  // Hashed build files never change: cache first. Art and music keep their names when they are
  // improved, so they are served from cache and refreshed in the background for the next visit.
  const hashed = url.pathname.includes('/assets/');
  event.respondWith(
    // ignoreVary: scripts are requested with an Origin header, the precache copy without one.
    caches.match(req, { ignoreVary: true }).then((hit) => {
      const net = fetch(req).then(save);
      if (hit) {
        if (!hashed) net.catch(() => undefined);
        return hit;
      }
      return net;
    }),
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'precache' || !Array.isArray(data.urls)) return;
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(
        data.urls
          .filter((u) => typeof u === 'string' && u.startsWith(self.location.origin))
          .map((u) => cache.add(u).catch(() => undefined)),
      ),
    ),
  );
});
