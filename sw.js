const CACHE_NAME = 'qudurat-v14';
const CORE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.webmanifest',
  './questions.json',
  './data/questions.json',
  './new_questions.json',
  './data/new_questions.json',
  './sections_map.json',
  './data/sections_map.json',
  './speech_text.json',
  './data/speech_text.json',
  './tts/engine.js',
  './tts/ort.wasm.min.js',
  './tts/ort-wasm-simd.wasm',
  './tts/piper_phonemize.js',
  './tts/piper_phonemize.wasm',
  './tts/piper_phonemize.data',
  './tts/models/ar_JO-kareem-medium.onnx',
  './tts/models/ar_JO-kareem-medium.onnx.json',
  './tts/models/ar_JO-clartts-medium.onnx',
  './tts/models/ar_JO-clartts-medium.onnx.json',
  './tts/NOTICE.txt',
  './icon.svg'
];

async function precacheOne(cache, url) {
  const existing = await cache.match(url, { ignoreSearch: true });
  if (existing) return;
  try {
    const req = new Request(url, { cache: 'reload' });
    const res = await fetch(req);
    if (res && res.ok) await cache.put(req, res.clone());
  } catch (_) {
    try {
      const req2 = new Request(url);
      const res2 = await fetch(req2);
      if (res2 && res2.ok) await cache.put(req2, res2.clone());
    } catch (_) {}
  }
}

async function precacheAll() {
  const cache = await caches.open(CACHE_NAME);
  await Promise.allSettled(CORE_ASSETS.map((url) => precacheOne(cache, url)));
}

self.addEventListener('install', (event) => {
  // Keep the new worker waiting so the page can offer a safe update button.
  // User progress lives in localStorage, so activating it never clears data.
  event.waitUntil(precacheAll());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map(k => (k === CACHE_NAME ? null : caches.delete(k))));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'PRECACHE') {
    event.waitUntil(precacheAll());
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // API: network-first, fallback JSON
  if (url.pathname.includes('/api/')) {
    event.respondWith((async () => {
      try { return await fetch(req); }
      catch (e) {
        return new Response(JSON.stringify({ ok:false, offline:true }), {
          status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8' }
        });
      }
    })());
    return;
  }

  // Navigation: network-first, fallback to cached page/index
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const res = await fetch(req);
        if (res && res.ok) {
          cache.put(req, res.clone());
          // also keep index fresh
          const copy = res.clone();
          cache.put('./index.html', copy).catch(()=>{});
        }
        return res;
      } catch (e) {
        const cached = await cache.match(req, { ignoreSearch: true });
        if (cached) return cached;
        const index = await cache.match('./index.html', { ignoreSearch: true })
          || await cache.match('./', { ignoreSearch: true });
        if (index) return index;
        return new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>بدون إنترنت</title><body style="font-family:Tahoma,Arial;background:#f7f3ea;color:#1f2f45;padding:24px;line-height:1.8"><h2>الموقع غير محفوظ بعد على هذا الجهاز</h2><p>افتح الرابط مرة واحدة وأنت متصل بالإنترنت، وانتظر حتى تظهر رسالة "جاهز للعمل بدون إنترنت"، ثم جرّب مرة ثانية.</p></body></html>', {
          status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' }
        });
      }
    })());
    return;
  }

  // Static/assets: cache-first, then network
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) {
      // Big/immutable audio engine assets are not revalidated in the background.
      const immutable = url.pathname.includes('/tts/') || url.pathname.endsWith('/speech_text.json');
      if (!immutable && !url.pathname.includes('/audio/')) {
        event.waitUntil(fetch(req).then(res => {
          if (res && res.ok) cache.put(req, res.clone());
        }).catch(() => {}));
      }
      return cached;
    }
    try {
      const res = await fetch(req);
      if (res && (res.ok || res.type === 'opaque')) {
        cache.put(req, res.clone());
      }
      return res;
    } catch (e) {
      // common fallbacks
      const path = url.pathname;
      if (path.endsWith('/questions.json') || path.endsWith('questions.json')) {
        const alt = await cache.match('./questions.json', { ignoreSearch: true })
          || await cache.match('./data/questions.json', { ignoreSearch: true });
        if (alt) return alt;
      }
      if (path.endsWith('/new_questions.json') || path.endsWith('new_questions.json')) {
        const alt = await cache.match('./new_questions.json', { ignoreSearch: true })
          || await cache.match('./data/new_questions.json', { ignoreSearch: true });
        if (alt) return alt;
      }
      if (path.endsWith('/sections_map.json') || path.endsWith('sections_map.json')) {
        const alt = await cache.match('./sections_map.json', { ignoreSearch: true })
          || await cache.match('./data/sections_map.json', { ignoreSearch: true });
        if (alt) return alt;
      }
      if (path.endsWith('/speech_text.json') || path.endsWith('speech_text.json')) {
        const alt = await cache.match('./speech_text.json', { ignoreSearch: true })
          || await cache.match('./data/speech_text.json', { ignoreSearch: true });
        if (alt) return alt;
      }
      if (path.endsWith('/') || path.endsWith('/index.html')) {
        const alt = await cache.match('./index.html', { ignoreSearch: true });
        if (alt) return alt;
      }
      return new Response('', { status: 504 });
    }
  })());
});
