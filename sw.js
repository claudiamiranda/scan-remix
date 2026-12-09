// Scan Remix offline support.
// After one visit with internet, the app, its libraries, fonts and the sample scan
// are kept on the device so the workshop keeps working on shaky Wi-Fi or on the
// printer's direct connection. Bump VERSION when shipping changes to force a refresh.
const VERSION = 'scan-remix-v1';

const CORE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'apple-touch-icon.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'doll_01.glb',
  'https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js',
  'https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/controls/OrbitControls.js',
  'https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/loaders/GLTFLoader.js',
  'https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/loaders/OBJLoader.js',
  'https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/utils/BufferGeometryUtils.js',
  'https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/modifiers/TessellateModifier.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // one failed file shouldn't stop the rest from being saved
    await Promise.all(CORE.map(async url => {
      try {
        const res = await fetch(url, { cache: 'reload' });
        if (res.ok) await cache.put(url, res);
      } catch (_) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

const cacheable = req => req.method === 'GET' && /^https?:/.test(req.url);

// The page itself: try the network briefly so updates arrive, fall back to the saved copy.
async function pageFirst(req) {
  const cache = await caches.open(VERSION);
  try {
    const res = await Promise.race([
      fetch(req),
      new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 3500))
    ]);
    if (res && res.ok) cache.put('index.html', res.clone());
    return res;
  } catch (_) {
    return (await cache.match(req, { ignoreSearch: true })) || (await cache.match('index.html')) || (await cache.match('./')) || Response.error();
  }
}

// Everything else: answer from the saved copy right away, refresh it in the background.
async function savedFirst(event) {
  const req = event.request, cache = await caches.open(VERSION);
  const hit = await cache.match(req, { ignoreVary: true });
  const fresh = fetch(req).then(res => {
    if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  if (hit) { event.waitUntil(fresh); return hit; }
  return (await fresh) || Response.error();
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (!cacheable(req)) return;
  if (req.mode === 'navigate') event.respondWith(pageFirst(req));
  else event.respondWith(savedFirst(event));
});
