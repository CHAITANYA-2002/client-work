// Service worker for "your order is ready" notifications. Kept tiny on purpose: no offline caching.
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { title: event.data ? event.data.text() : 'Your order is ready' }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Your order is ready', {
      body: data.body || '',
      tag: data.tag,
      renotify: true,
      requireInteraction: true,
      vibrate: [200, 100, 200],
      icon: '/pwa-icon/192',
      badge: '/pwa-icon/192',
      data: { url: data.url || '/app' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/app'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const open = wins.find((w) => new URL(w.url).pathname.startsWith('/app'))
      return open ? open.focus() : self.clients.openWindow(url)
    }),
  )
})
