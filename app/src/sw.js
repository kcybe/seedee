// The service worker of the web page: it keeps the app itself on the device, so that it opens without a
// connection too. What it plays is not its business: that is kept by lib/kept.ts, and /api/ never comes by here.
// FILES and VERSION are filled in by sw.plugin.ts. Every build has a cache of its own, which is complete or not there.
const CACHE = `seedee-app-${VERSION}`, PATIENCE = 3000;

addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' }))))));
// This happens once no page is open any more that came from the build before.
addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((n) => n.startsWith('seedee-app-') && n !== CACHE).map((n) => caches.delete(n))))));

// A new version is never kept from anybody: the page comes from the server if that answers, and names its own files.
async function page(request) {
  const kept = await caches.match('/', { cacheName: CACHE }), fresh = fetch(request);
  if (!kept) return fresh;
  fresh.catch(() => {});
  const late = new Promise((ok) => setTimeout(ok, PATIENCE));
  return Promise.race([fresh.then((r) => (r.status < 500 ? r : kept)), late.then(() => kept)]).catch(() => kept);
}
addEventListener('fetch', (e) => {
  const { method, mode, url } = e.request, { origin, pathname } = new URL(url);
  if (method !== 'GET' || origin !== location.origin || pathname.startsWith('/api/')) return;
  if (mode === 'navigate') e.respondWith(page(e.request));
  else if (FILES.includes(pathname)) e.respondWith(caches.match(pathname).then((kept) => kept ?? fetch(e.request)));
});
