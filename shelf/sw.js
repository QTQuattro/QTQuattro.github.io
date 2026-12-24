/* Shelf service worker — shell a7b777785e */
const PRECACHE = "shelf-shell-a7b777785e-sync-20261223";
const POSTERS = 'shelf-posters-v1';
const POSTER_LIMIT = 64;
const ASSETS = ["./apple-touch-icon.png","./assets/4k-ultra-hd-Ckgko5Ri.svg","./assets/blu-ray-disc-CId8wQIf.svg","./assets/dvd-logo-CrHRL9K-.svg","./assets/index-DHfg4QmE.css","./assets/index-hM7tLYJb.js","./data/catalog.json","./favicon.png","./icon-192.png","./icon-512.png","./icon-maskable.png","./index.html","./manifest.webmanifest","./robots.txt"];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PRECACHE)
      .then((cache) => Promise.all(ASSETS.map((url) => precache(cache, url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('shelf-shell-') && key !== PRECACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  if (isRemotePoster(request)) {
    event.respondWith(posterResponse(event));
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(navigationResponse(request));
    return;
  }

  event.respondWith(shellResponse(request));
});

function isRemotePoster(request) {
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  if (url.origin === self.location.origin) return false;
  if (request.destination === 'image') return true;
  return /\.(?:png|jpe?g|webp|gif|avif)$/i.test(url.pathname);
}

async function precache(cache, url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error('precache ' + url);
  await cache.put(url, await decodedResponse(response));
}

async function decodedResponse(response) {
  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  headers.delete('content-length');
  headers.delete('etag');
  headers.delete('last-modified');
  headers.delete('vary');
  headers.set('cache-control', 'public, max-age=31536000');
  return new Response(await response.arrayBuffer(), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function navigationResponse(request) {
  const cache = await caches.open(PRECACHE);
  const cached =
    (await cache.match('./index.html', { ignoreVary: true })) ||
    (await cache.match('index.html', { ignoreVary: true }));
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.ok) return fresh;
  } catch {
    /* offline or network error — fall through to the app shell */
  }
  return cached || Response.error();
}

async function shellResponse(request) {
  const cache = await caches.open(PRECACHE);
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) return hit;
  return fetch(request);
}

async function posterResponse(event) {
  const request = event.request;
  const cache = await caches.open(POSTERS);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response && (response.ok || response.type === 'opaque')) {
    event.waitUntil(storePoster(cache, request, response.clone()));
  }
  return response;
}

async function storePoster(cache, request, response) {
  let stored = response;
  if (response.type !== 'opaque') {
    try {
      stored = await decodedResponse(response);
    } catch {
      stored = response;
    }
  }
  try {
    await cache.put(request, stored.clone());
  } catch {
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, 8).map((key) => cache.delete(key)));
    try {
      await cache.put(request, stored);
    } catch {
      return;
    }
  }
  const keys = await cache.keys();
  while (keys.length > POSTER_LIMIT) {
    await cache.delete(keys[0]);
    keys.shift();
  }
}
