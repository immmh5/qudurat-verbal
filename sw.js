const CACHE_NAME = 'qudurat-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.webmanifest',
  './questions.json',
  './data/questions.json',
  './icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // cache what exists; ignore missing
    await Promise.allSettled(CORE_ASSETS.map(async (url) => {
      try {
        const req = new Request(url, { cache: 'reload' });
        const res = await fetch(req);
        if (res && res.ok) await cache.put(req, res);
      } catch (_) {}
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map(k => (k === CACHE_NAME ? null : caches.delete(k))));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Only handle same-origin
  if (url.origin !== self.location.origin) return;

  // API calls: network-first, fallback to cache/error (do not cache POST endpoints; GET progress fallback handled by app)
  if (url.pathname.startsWith('/api/')) {
    event.respondWith((async () => {
      try {
        return await fetch(req);
      } catch (e) {
        // for progress GET, app handles localStorage; return 503 json
        return new Response(JSON.stringify({ ok:false, offline:true }), {
          status: 503,
          headers: { 'Content-Type': 'application/json; charset=utf-8' }
        });
      }
    })());
    return;
  }

  // App/data/audio files: cache-first, then network, then cache fallback
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) {
      // update in background for non-audio files
      if (!url.pathname.startsWith('/audio/')) {
        event.waitUntil(fetch(req).then(res => {
          if (res && res.ok) cache.put(req, res.clone());
        }).catch(() => {}));
      }
      return cached;
    }
    try {
      const res = await fetch(req);
      if (res && res.ok) {
        // cache static assets, data, audio
        const p = url.pathname;
        if (p === '/' || p.endsWith('.html') || p.endsWith('.css') || p.endsWith('.js') ||
            p.endsWith('.json') || p.endsWith('.svg') || p.endsWith('.png') || p.endsWith('.webmanifest') ||
            p.startsWith('/audio/') || p.startsWith('/data/')) {
          cache.put(req, res.clone());
        }
      }
      return res;
    } catch (e) {
      // offline fallback: serve index for navigation
      if (req.mode === 'navigate') {
        const idx = await cache.match('./index.html') || await cache.match('./');
        if (idx) return idx;
      }
      return new Response('غير متصل بالإنترنت والملف غير محفوظ بعد.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
