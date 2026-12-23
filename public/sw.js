// Only the app shell is cached. Points and quests always come from the server,
// so an offline launch says it is offline instead of showing old numbers as current.
const CACHE = 'shell-v2'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name)
  await self.clients.claim()
})()))
self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  const key = request.mode === 'navigate' ? '/' : request
  const fromNetwork = async () => {
    const response = await fetch(request)
    if (response.ok) await (await caches.open(CACHE)).put(key, response.clone())
    return response
  }
  const fixed = url.pathname.startsWith('/assets/') || url.pathname.startsWith('/fonts/')
  event.respondWith(fixed
    ? caches.match(key).then((hit) => hit ?? fromNetwork())
    : fromNetwork().catch(async () => (await caches.match(key)) ?? Response.error()))
})
