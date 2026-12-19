// Offline shell for the browser build (the Android app ships its files inside the APK).
const VERSION = 'bisaat-1.0.0';
const SHELL = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png',
  'js/app.js', 'js/logic.js', 'js/replay.js', 'js/store.js', 'js/native.js', 'data/players.json',
  'vendor/chessground/chessground.base.css', 'vendor/chessground/chessground.brown.css', 'vendor/chessground/chessground.cburnett.css'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
    // keep the board library and the game lists for offline use once they have been seen
    if (res.ok && /\/(vendor|data)\//.test(e.request.url)) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  })));
});
