// Offline support. Everything is served from the cache at once, then refreshed in
// the background, so a new version you publish shows up the next time you open the app.
// Add any new file the app needs to this list.
// Change the number whenever you publish, so phones switch to the new version all at once.
const CACHE = 'studyscroll-v4';
const FILES = [
  './', 'index.html', 'manifest.json', 'css/style.css', 'data/cards.json',
  'js/app.js', 'js/celebrate.js', 'js/chest.js', 'js/deck.js', 'js/dom.js', 'js/exam.js', 'js/feed.js', 'js/game.js', 'js/import.js', 'js/match.js', 'js/pals.js',
  'js/scheduler.js', 'js/sound.js', 'js/store.js', 'js/streak.js',
  'js/views/mock.js', 'js/views/rewards.js', 'js/views/settings.js', 'js/views/stats.js', 'js/views/test.js', 'js/views/topics.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png',
];
const DEV = ['localhost', '127.0.0.1'].includes(self.location.hostname);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE)
    .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('studyscroll-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request, { ignoreSearch: true });
    const refresh = fetch(request.url, { cache: 'no-cache' }).then((res) => {
      if (res.ok && !res.redirected) cache.put(request.url.split(/[?#]/)[0], res.clone());
      return res;
    });
    if (!hit) return refresh;
    if (DEV) return refresh.catch(() => hit); // while developing, show edits straight away
    event.waitUntil(refresh.catch(() => {}));
    return hit;
  })());
});
