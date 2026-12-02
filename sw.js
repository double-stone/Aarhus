// Husk at hæve versionen, når filerne nedenfor ændres.
const CACHE = 'aarhus-guide-v10';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/styles.css?v=9',
  './assets/app.js?v=9',
  './assets/data.js?v=9',
  './assets/fonts/fraunces-latin-wght-normal.woff2',
  './assets/fonts/fraunces-latin-wght-italic.woff2',
  './icons/logo.svg?v=2',
  './icons/favicon-32.png?v=2',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png?v=2'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Kortfliser håndteres af browseren selv (ingen ubegrænset cache).
  if (url.hostname.endsWith('basemaps.cartocdn.com') || url.hostname.endsWith('tile.openstreetmap.org')) return;

  // Egne filer: netværk først, så nye tilbud slår igennem med det samme – cache som backup offline.
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./') : undefined))
        )
    );
    return;
  }

  // Leaflet fra unpkg: cache først (versionen er låst).
  if (url.hostname === 'unpkg.com') {
    event.respondWith(
      caches.match(req).then((hit) =>
        hit ||
        fetch(req).then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
      )
    );
  }
});
