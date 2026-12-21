// Service worker de 7POLLITOS - PAVO.
// Habilita la instalación como app y permite abrirla sin conexión.
// La API de Supabase nunca se cachea: los datos siempre vienen de la nube.

const CACHE = 'pavo26-v13';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.svg',
  './icons/favicon-32.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', evento => {
  evento.waitUntil(
    caches.open(CACHE)
      .then(cache => Promise.all(SHELL.map(url => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', evento => {
  evento.waitUntil(
    caches.keys()
      .then(claves => Promise.all(claves.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', evento => {
  const req = evento.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.hostname.endsWith('supabase.co')) return;

  // Navegación: red primero para recibir siempre la última versión; caché si no hay internet.
  if (req.mode === 'navigate') {
    evento.respondWith((async () => {
      try {
        const fresca = await fetch(req);
        const cache = await caches.open(CACHE);
        cache.put(req, fresca.clone());
        return fresca;
      } catch (e) {
        const cache = await caches.open(CACHE);
        return (await cache.match(req)) ||
          (await cache.match('./index.html')) ||
          (await cache.match('./')) ||
          Response.error();
      }
    })());
    return;
  }

  // Resto de recursos (CDN, íconos, fuentes): caché primero con refresco en segundo plano.
  evento.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const enCache = await cache.match(req);
    const desdeRed = fetch(req)
      .then(res => {
        if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
        return res;
      })
      .catch(() => null);
    if (enCache) {
      desdeRed.catch(() => null);
      return enCache;
    }
    const res = await desdeRed;
    return res || Response.error();
  })());
});
