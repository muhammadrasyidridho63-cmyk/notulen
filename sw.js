/* Service worker Notulen Rapat — HANYA aset statis, path relatif.
   Data rapat, token, dan respons API tidak pernah masuk cache ini;
   draf lokal hidup di IndexedDB. Naikkan versi tiap rilis frontend. */
const CACHE = 'notulen-rapat-v1.1.0';
const ASET = [
  './', './index.html', './404.html', './manifest.webmanifest',
  './css/app.css',
  './js/config.js', './js/api.js', './js/lokal.js', './js/rekam.js',
  './js/ai-setup.js', './js/app.js',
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
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(tersimpan => {
      const jaringan = fetch(e.request).then(r => {
        if (r.ok) { const salin = r.clone(); caches.open(CACHE).then(c => c.put(e.request, salin)); }
        return r;
      }).catch(() => tersimpan || caches.match('./index.html'));
      return tersimpan || jaringan;
    })
  );
});
