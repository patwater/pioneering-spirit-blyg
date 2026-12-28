// Burrow's service worker: keeps the app shell, the wasm and the fonts so
// Burrow opens with no network. Your posts aren't here; they're in
// IndexedDB. serve.sh stamps BUILD and FILES at build time, so each build
// gets a fresh cache and the old one is dropped once the new one is ready.

const BUILD = '4a8ed894b4bb';
const FILES = ["address-book.js","app.js","burrow.css","catch-up.js","clip-poster.js","core.js","count-read.js","desk.js","env.js","fonts/et-book-bold-line-figures.ttf","fonts/et-book-display-italic-old-style-figures.ttf","fonts/et-book-roman-line-figures.ttf","format-row.js","hub.js","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png","icons/icon.svg","image-shrink.js","index.html","keys.js","live.js","manifest.webmanifest","net.js","parity.js","phone.js","pkg/blyg_web.js","pkg/blyg_web_bg.wasm","responses.js","setup-walk.js","signals.js","stub.js","trash.js","web-reading.js","writing.js"];
const CACHE = `burrow-web-${BUILD}`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', ...FILES])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('burrow-web-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

/** Whether this worker may answer `url` at all: only this app's own files,
    under its scope (/burrow/ on a blyg). Never the owner API, the Studio
    or anything else on the origin: a worker sees every fetch its pages
    make, wherever it goes, so its scope alone wouldn't keep /api/ out. */
function mine(url) {
  const u = new URL(url);
  if (u.origin !== location.origin) return false;
  // At the host root or under a path mount ({mount}/api, {mount}/studio).
  if (/\/(api|studio)(\/|$)/.test(u.pathname)) return false;
  return u.href.startsWith(self.registration.scope);
}

// Cache first: everything here is versioned by BUILD. Anything else of
// this app's is fetched and kept; nothing outside it is touched. A page
// load with no network gets the cached shell.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !mine(req.url)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (req.mode === 'navigate') {
        const shell = (await cache.match('./')) || (await cache.match('index.html'));
        if (shell) return shell;
      }
      throw err;
    }
  })());
});
