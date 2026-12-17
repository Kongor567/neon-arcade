/* Service worker: офлайн-кэш Neon Arcade.
   Стратегия: сначала кэш, потом сеть; страницы при обрыве сети отдают index.html. */
const CACHE = "neon-arcade-v11";

const ASSETS = [
  "./",
  "./index.html",
  "./hub.html",
  "./landing.html",
  "./guide.html",
  "./manifest.json",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",

  "./games/snake.html",
  "./games/2048.html",
  "./games/2048.js",
  "./games/tetris.html",
  "./games/tetris.js",
  "./games/breakout.html",
  "./games/breakout.js",
  "./games/minesweeper.html",
  "./games/minesweeper.js",

  "./games/pong.html",
  "./games/pong.js",

  "./games/settings.js",
  "./games/pwa.js",
  "./games/records.js",
  "./games/sfx.js",
  "./games/gamepad.js",
  "./games/stats.js",
  "./games/demos.js",
  "./games/tutorial.js",

  "./docs/img/snake.png",
  "./docs/img/2048.png",
  "./docs/img/tetris.png",
  "./docs/img/breakout.png",
  "./docs/img/minesweeper.png",
  "./docs/img/pong.png",
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches
      .open(CACHE)
      // отдельный неудачный файл не должен ломать установку целиком
      .then(cache => Promise.all(ASSETS.map(url => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;

  event.respondWith(
    caches.match(req).then(cached => {
      if (cached) return cached;

      return fetch(req)
        .then(resp => {
          // кэшируем только свои успешные ответы
          if (resp && resp.ok && new URL(req.url).origin === self.location.origin) {
            const copy = resp.clone();
            caches.open(CACHE).then(cache => cache.put(req, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() => {
          // без сети: для переходов между страницами отдаём главную
          if (req.mode === "navigate") return caches.match("./index.html");
          return caches.match(req);
        });
    })
  );
});
