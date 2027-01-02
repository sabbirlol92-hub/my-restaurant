// Network first; the saved copy is used only when there is no internet.
const CACHE = 'rq-v1'
const KEEP = /^\/(admin|kitchen|_next\/static|menu\/|icon|api\/(auth\/me|staff\/board|staff\/cashier|staff\/waiter)$)/
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin || !KEEP.test(url.pathname)) return
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok && !res.redirected) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))) }
      return res
    }).catch(async () => (await caches.match(e.request)) ?? Response.error()),
  )
})
