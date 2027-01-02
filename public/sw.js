// Keeps the sound font and each kit sound on the device after its first download, so later visits start playing
// without them. The font is about 4 MB and a kit about 2 MB; the page fetches them from the same paths after the
// first paint.
const CACHE = 'tablab-soundfont-v2';
// The cache the app kept these sounds in before it was renamed. Its entries move to CACHE on activation, so a
// returning visitor keeps the font and kit sounds already on the device.
const PREVIOUS_CACHE = 'kitlight-soundfont-v2';
const SOUND_FOLDERS = ['/soundfont/', '/kits/'];

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    keepPreviousSounds()
      .then(() => caches.keys())
      .then((names) => Promise.all(names.filter((name) => isSoundCache(name) && name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

function isSoundCache(name) {
  return name.startsWith('tablab-soundfont-') || name.startsWith('kitlight-soundfont-');
}

async function keepPreviousSounds() {
  if (!(await caches.has(PREVIOUS_CACHE))) return;
  const previous = await caches.open(PREVIOUS_CACHE);
  const current = await caches.open(CACHE);
  for (const request of await previous.keys()) {
    const response = await previous.match(request);
    if (response) await current.put(request, response);
  }
}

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
