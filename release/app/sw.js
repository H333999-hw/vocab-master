// VocabMaster Service Worker
// 缓存策略：
//  - SPA 导航：网络优先，离线回退缓存的 index.html
//  - /data/*.json（词书/教师用语）：stale-while-revalidate，离线可用
//  - /assets/*（带 hash 的构建产物）：缓存优先
//  - /api/*（Dictionary.net 代理）与跨域请求（发音 MP3、词典 API）：直通不缓存
const CACHE_VERSION = 'vocabmaster-v1'
const CORE_CACHE = `${CACHE_VERSION}-core`
const DATA_CACHE = `${CACHE_VERSION}-data`
const ASSET_CACHE = `${CACHE_VERSION}-assets`

const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CORE_CACHE)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !key.startsWith(CACHE_VERSION))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  // 跨域请求（发音 MP3、Free Dictionary API 等）直通
  if (url.origin !== self.location.origin) return
  // 代理接口不缓存
  if (url.pathname.startsWith('/api/')) return

  // SPA 导航：网络优先，离线回退 index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone()
          caches.open(CORE_CACHE).then((cache) => cache.put('/index.html', copy))
          return response
        })
        .catch(() => caches.match('/index.html'))
    )
    return
  }

  // 词书与教师用语数据：stale-while-revalidate
  if (url.pathname.startsWith('/data/')) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        const cached = await cache.match(request)
        const fetchPromise = fetch(request)
          .then((response) => {
            cache.put(request, response.clone())
            return response
          })
          .catch(() => cached)
        return cached || fetchPromise
      })
    )
    return
  }

  // 带 hash 的构建产物：缓存优先
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            const copy = response.clone()
            caches.open(ASSET_CACHE).then((cache) => cache.put(request, copy))
            return response
          })
      )
    )
    return
  }

  // 其他同源静态资源：缓存优先，回退网络并写入缓存
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request)
          .then((response) => {
            const copy = response.clone()
            caches.open(CORE_CACHE).then((cache) => cache.put(request, copy))
            return response
          })
          .catch(() => cached)
    )
  )
})
