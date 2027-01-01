// Aplikacja otwiera się też bez internetu. Kafelków mapy celowo nie zapisujemy na zapas (zasady OpenStreetMap).
const CACHE = 'moje-slady-13';
const FILES = ['./', 'style.css', 'leaflet.css', 'leaflet.js', 'track.js', 'exif.js', 'app.js', 'sign.js', 'about.js', 'places.js', 'photos.js', 'spots.js', 'backup.js', 'tap.js', 'shot.js', 'manifest.webmanifest', 'icons/180.png', 'icons/192.png', 'icons/512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
