// Network first (updates arrive immediately), cache as offline fallback.
const CACHE = 'madhouse-v1';
const SHELL = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'icons/icon-192.png', ...[600, 700, 800].map(w => `fonts/barlow-condensed-latin-${w}-normal.woff2`), 'fonts/barlow-condensed-latin-800-italic.woff2', 'fonts/tilt-neon-latin-400-normal.woff2', 'fonts/monoton-latin-400-normal.woff2',
  ...['app', 'engine', 'store', 'voice', 'stats', 'config'].map(f => `js/${f}.js`)];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(r, copy));
    return res;
  }).catch(() => caches.match(r, {ignoreSearch: true})));
});
