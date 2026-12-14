/* Service worker Notulen Rapat — HANYA aset statis, path relatif (standar gas-scale-turbo2 §4.7).
   Data rapat, token, dan respons API tidak pernah masuk cache ini;
   draf lokal hidup di IndexedDB. Naikkan versi tiap rilis frontend. */
const CACHE = 'notulen-rapat-v1.4.0';
const ASET = [
  './', './index.html', './404.html', './manifest.webmanifest',
  './css/app.css?v=1.4.0',
  './js/config.js?v=1.4.0', './js/api.js?v=1.4.0', './js/lokal.js?v=1.4.0',
  './js/rekam.js?v=1.4.0', './js/ai-setup.js?v=1.4.0', './js/app.js?v=1.4.0',
  './icons/logo-header.svg', './icons/favicon.svg',
  './icons/ikon.svg', './icons/ikon-192.png', './icons/ikon-512.png'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASET)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // API (POST / lintas asal) selalu langsung ke jaringan, tidak di-cache.
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  // Navigasi (index.html): jaringan-dulu dengan cadangan cache offline agar rilis baru langsung aktif.
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request).then(r => {
        if (r.ok) { const salin = r.clone(); caches.open(CACHE).then(c => c.put(e.request, salin)); }
        return r;
      }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(c => c || caches.match('./index.html')))
    );
    return;
  }
  // Aset statis (CSS/JS/ikon): cache-dulu + segarkan di latar.
  e.respondWith(
    caches.match(e.request).then(tersimpan => {
      const jaringan = fetch(e.request).then(r => {
        if (r.ok) { const salin = r.clone(); caches.open(CACHE).then(c => c.put(e.request, salin)); }
        return r;
      }).catch(() => tersimpan);
      return tersimpan || jaringan;
    })
  );
});
