const CACHE_NAME = 'toeic-800-v6';
const PRECACHE_URLS = ['./', './manifest.json', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

async function handleAudioRequest(request, url) {
  const cache = await caches.open(CACHE_NAME);
  const cacheKey = new Request(url.href);
  let baseRes = await cache.match(cacheKey);

  if (!baseRes) {
    try {
      const netRes = await fetch(url.href);
      if (netRes && netRes.status === 200 && netRes.type === 'basic') {
        await cache.put(cacheKey, netRes.clone());
        baseRes = netRes;
      } else {
        return netRes;
      }
    } catch {
      return Response.error();
    }
  }

  const rangeHeader = request.headers.get('range');
  if (!rangeHeader) {
    return baseRes;
  }

  const match = /bytes=(\d*)-(\d*)/i.exec(rangeHeader);
  if (!match) {
    return baseRes;
  }

  const buf = await baseRes.arrayBuffer();
  const total = buf.byteLength;
  if (total === 0) {
    return baseRes;
  }

  let start = match[1] ? Number(match[1]) : 0;
  let end = match[2] ? Number(match[2]) : total - 1;
  if (!match[1] && match[2]) {
    start = Math.max(0, total - Number(match[2]));
    end = total - 1;
  }

  start = Math.max(0, Math.min(start, total - 1));
  end = Math.max(start, Math.min(end, total - 1));
  const chunk = buf.slice(start, end + 1);

  return new Response(chunk, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': baseRes.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': String(chunk.byteLength),
      'Accept-Ranges': 'bytes',
    },
  });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache Vite dev HMR or source module requests
  if (
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return;
  }

  if (url.pathname.includes('/audio/') && url.pathname.endsWith('.mp3')) {
    event.respondWith(handleAudioRequest(request, url));
    return;
  }

  if (request.headers.has('range')) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          if (request.mode === 'navigate') {
            return caches.match(self.registration.scope);
          }
          return Response.error();
        })
      )
  );
});
