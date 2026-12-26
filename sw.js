/* The Tiny Overlord — offline support
   Every file of one version is saved together, then always opened from the phone: instant, works
   with no signal, and never a mix of old and new. A changed app gets a new VERSION
   (`npm run stamp` works it out from the files; the tests check it), is fetched quietly,
   and takes over when the app is next in the background.
   Calls to the backend always go to the network (the app queues them itself). */
const VERSION = 'tto-4409dbba79';
const FILES = ['./', 'index.html', 'styles.css', 'derive.js', 'store.js', 'words.js', 'ui.js', 'screens.js', 'sheets.js', 'print.js', 'example.js', 'app.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'fonts/fredoka-latin-500-normal.woff2', 'fonts/fredoka-latin-600-normal.woff2', 'fonts/atkinson-hyperlegible-latin-400-normal.woff2',
  'fonts/atkinson-hyperlegible-latin-700-normal.woff2', 'fonts/atkinson-hyperlegible-latin-ext-400-normal.woff2'];

self.addEventListener('install', event => {
  // Past the browser's own cache, so a new version is never built from old files
  event.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('message', event => { if (event.data === 'use-new-version') self.skipWaiting(); });

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.indexOf('tto-') === 0 && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const req = event.request, url = new URL(req.url);
  // Only the app's own files. The backend, and the widget's files, always come from the network.
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.indexOf('/widget/') >= 0) return;
  event.respondWith(caches.open(VERSION)
    .then(c => c.match(req.mode === 'navigate' ? './' : req, { ignoreSearch: true }))
    .then(hit => hit || fetch(req)));
});
