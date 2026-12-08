declare const self: ServiceWorkerGlobalScope

// Increment this version whenever offline.html changes.
const offlineCache = 'forward-offline-v2'
const offlinePage = '/offline.html'

self.addEventListener('install', event => {
  event.waitUntil(caches.open(offlineCache).then(cache => cache.add(new Request(offlinePage, { cache: 'reload' }))))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(key => key.startsWith('forward-offline-') && key !== offlineCache)
      .map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.mode !== 'navigate' || url.origin !== self.location.origin ||
      url.pathname === '/api' || url.pathname.startsWith('/api/')) return
  event.respondWith(fetch(event.request).catch(async () => {
    const cache = await caches.open(offlineCache)
    return await cache.match(offlinePage) ?? Response.error()
  }))
})
