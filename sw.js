/* Service worker: chạy ngoại tuyến. Tăng CACHE khi phát hành bản mới để máy khách nhận cập nhật. */
const CACHE = 'thaonguyen-v2.0.0';
const CORE = [
  './', './index.html', './manifest.webmanifest',
  './assets/css/app.css',
  './assets/js/app.js', './assets/js/core.js', './assets/js/ui.js', './assets/js/views.js', './assets/js/stays.js',
  './assets/js/settings.js', './assets/js/export.js', './assets/js/scan.js', './assets/js/remote.js', './config.js',
  './assets/icons/icon-192.png', './assets/icons/icon-512.png', './assets/icons/mark.png', './assets/icons/logo-full.png', './assets/icons/favicon-64.png', './assets/icons/apple-touch-icon.png',
  './assets/fonts/be-vietnam-pro-vietnamese-400-normal.woff2', './assets/fonts/be-vietnam-pro-vietnamese-500-normal.woff2', './assets/fonts/be-vietnam-pro-vietnamese-600-normal.woff2', './assets/fonts/be-vietnam-pro-vietnamese-700-normal.woff2',
  './assets/fonts/be-vietnam-pro-latin-400-normal.woff2', './assets/fonts/be-vietnam-pro-latin-500-normal.woff2', './assets/fonts/be-vietnam-pro-latin-600-normal.woff2', './assets/fonts/be-vietnam-pro-latin-700-normal.woff2',
  './assets/fonts/be-vietnam-pro-latin-ext-400-normal.woff2', './assets/fonts/be-vietnam-pro-latin-ext-500-normal.woff2', './assets/fonts/be-vietnam-pro-latin-ext-600-normal.woff2', './assets/fonts/be-vietnam-pro-latin-ext-700-normal.woff2',
];
const LAZY = ['./assets/vendor/exceljs.min.js', './assets/vendor/html2pdf.bundle.min.js', './assets/vendor/jsqr.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(async c => { await c.addAll(CORE); c.addAll(LAZY).catch(() => { }); }));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // VietQR, Apps Script đi thẳng ra mạng
  if (req.mode === 'navigate' || url.pathname.endsWith('/config.js')) {
    const key = req.mode === 'navigate' ? './index.html' : req;
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put(key, cp)); return r; }).catch(() => caches.match(key, { ignoreSearch: true })));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return r; })));
});
