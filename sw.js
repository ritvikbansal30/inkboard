// Inkboard offline cache: the app keeps working when the local server is off.
const CACHE = 'inkboard-v199';
const CORE = ['./', './index.html', './styles.css', './app.js', './physics.js', './solids.js', './poll.js', './vendor/fonts/bricolage-grotesque-latin-700-normal.woff2', './vendor/fonts/bricolage-grotesque-latin-800-normal.woff2', './calc.js', './cloud.js', './cloud-config.js', './studyhub.js', './vendor/supabase.mjs', './manifest.webmanifest', './icon.svg', './icon-512.png', './vendor/fonts/outfit-latin-400-normal.woff2', './vendor/fonts/outfit-latin-600-normal.woff2',
  './vendor/pdf.min.mjs', './vendor/pdf.worker.min.mjs', './vendor/perfect-freehand.mjs', './vendor/pdf-lib.esm.min.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && !k.startsWith('inkboard-pages')).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // Network first (always the newest version), falling back to the saved copy when offline.
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.ok) c.put(e.request, r.clone()); return r; }
    catch { return (await c.match(e.request, { ignoreSearch: true })) || Response.error(); }
  })());
});
