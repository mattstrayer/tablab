// Keeps the sound font and each kit sound on the device after its first download, so later visits start playing
// without them. The font is about 4 MB and a kit about 2 MB; the page fetches them from the same paths after the
// first paint.
const CACHE = 'kitlight-soundfont-v2';
const SOUND_FOLDERS = ['/soundfont/', '/kits/'];

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith('kitlight-soundfont-') && name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !SOUND_FOLDERS.some((folder) => url.pathname.includes(folder))) return;
  event.respondWith(cacheFirst(event.request));
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}
