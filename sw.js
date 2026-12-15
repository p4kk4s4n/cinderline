const CACHE_VERSION = 'cinderline-v1.2.2';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icon.svg',
  './version.json',
  './vendor/three.module.min.js',
  './vendor/qrcode.min.js',
  './vendor/jsQR.min.js',
  './src/audio.js',
  './src/classes.js',
  './src/combat.js',
  './src/config.js',
  './src/crewAI.js',
  './src/economy.js',
  './src/enemyAI.js',
  './src/items.js',
  './src/main.js',
  './src/materials.js',
  './src/mobileControls.js',
  './src/network.js',
  './src/offlineRtc.js',
  './src/playerController.js',
  './src/trainPhysics.js',
  './src/ui.js',
  './src/updater.js',
  './src/worldGen.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;
  if (url.pathname.endsWith('version.json') || url.pathname.includes('/api/')) {
    event.respondWith(fetch(event.request, { cache: 'no-store' }));
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.ok && url.origin === self.location.origin) {
          const clone = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(event.request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
