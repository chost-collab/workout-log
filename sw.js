// Offline support. This address is shared with another app, so this worker
// only ever touches caches whose name starts with PREFIX.
// VERSION is set by `node tools/stamp.js`; run it after changing any file in FILES.
const VERSION = 'ed54c2eb68';
const PREFIX = 'workoutlog-cache-';
const CACHE = PREFIX + VERSION;
const FILES = ['./', 'style.css', 'themes.js', 'exercises.js', 'figures.js', 'plan.js', 'progress.js', 'total.js', 'awards.js', 'shop.js', 'find.js', 'fail.js', 'mat.js', 'like.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'fonts/barlow-latin-400-normal.woff2', 'fonts/barlow-latin-500-normal.woff2', 'fonts/barlow-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2'];
const urlOf = f => new URL(f, self.registration.scope).href;

// cache: 'reload' skips the browser's own copy, which GitHub Pages lets it keep for 10 minutes.
async function save(file) {
  const res = await fetch(urlOf(file), { cache: 'reload' });
  if (!res.ok) throw new Error(file + ' ' + res.status);
  await (await caches.open(CACHE)).put(urlOf(file), res);
}

self.addEventListener('install', e => e.waitUntil(Promise.all(FILES.map(save))));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); if (e.data === 'version') e.ports[0].postMessage(VERSION); });

// The other app can delete our cache. Put back whatever is missing.
async function heal() {
  const have = new Set((await (await caches.open(CACHE)).keys()).map(r => r.url));
  await Promise.all(FILES.filter(f => !have.has(urlOf(f))).map(save));
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), scope = self.registration.scope;
  if (e.request.method !== 'GET' || !url.href.startsWith(scope)) return;
  url.search = url.hash = '';
  const key = e.request.mode === 'navigate' ? scope : url.href;
  if (!FILES.some(f => urlOf(f) === key)) return;
  e.respondWith((async () => {
    const hit = await (await caches.open(CACHE)).match(key);
    if (hit) return hit;
    e.waitUntil(heal().catch(() => {}));
    return fetch(e.request);
  })());
});
