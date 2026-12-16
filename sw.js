// Offline cache. Change VERSION to ship an update; the old cache is deleted when the new one takes over.
// Each copy (the root and /dev/) has its own cache name, so one copy's update never deletes the other's.
// The old shared name 'bob-v1' is never deleted here: a copy that has not updated yet may still use it.
const VERSION = 'v2';
const FOLDER = self.registration.scope.endsWith('/dev/') ? 'dev' : 'root';
const PREFIX = 'bob-' + FOLDER + '-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'src/main.js', 'src/rules.js', 'src/odds.js', 'src/ai.js', 'src/art.js', 'src/ui.js', 'src/store.js', 'src/format.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;     // the app never asks for anything else
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request)));
});
