// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Service worker: makes the game installable and playable offline.
// - The page itself is fetched from the network first, revalidated (so updates arrive), falling back to cache.
// - Hashed assets and fingerprinted pictures are served from cache once fetched, with no request.
// - /api/ requests are never cached here: the game already falls back to seed data when offline.
const CACHE = 'powered-land-v8';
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
  // Files whose address changes whenever their content does (hashed build files, and pictures
  // requested with ?v=<fingerprint>) never change: once cached they are served with no network
  // request at all. Other art and music keep their names when they are improved, so they are
  // served from cache and refreshed in the background for the next visit.
  const fixed = url.pathname.includes('/assets/') || url.searchParams.has('v');
  event.respondWith(
    // ignoreVary: scripts are requested with an Origin header, the precache copy without one.
    caches.match(req, { ignoreVary: true }).then((hit) => {
      if (hit && fixed) return hit;
      const net = fetch(req).then(save);
      if (hit) {
        net.catch(() => undefined);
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
          // The list is sent more than once (again when the game code has loaded): keep what is already held.
          .map((u) =>
            cache
              .match(u, { ignoreVary: true })
              .then((hit) => hit || cache.add(u))
              .catch(() => undefined),
          ),
      ),
    ),
  );
});
