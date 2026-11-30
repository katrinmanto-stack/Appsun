// App shell cache. درخواست‌های API و سایت فروشگاه هرگز cache نمی‌شوند.
const CACHE = 'sungold-shell-v12';
const SHELL = [
  './', 'index.html', 'css/app.css',
  'js/app.js', 'js/api.js', 'js/dom.js', 'js/fields.js', 'js/icons.js', 'js/color.js',
  'js/products.js', 'js/orders.js', 'js/stats.js', 'js/crm.js', 'js/reviews.js', 'js/coupons.js',
  'js/variations.js', 'js/seo.js', 'js/import-pdf.js', 'js/matting.js',
  'js/grabcut.js', 'js/maxflow.js', 'js/photo.js', 'studio-ai.html',
  'manifest.webmanifest', 'icons/icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
      }
      return response;
    }).catch(() => caches.match(request).then((cached) => cached || caches.match('index.html')))
  );
});
