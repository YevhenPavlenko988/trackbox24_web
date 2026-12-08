/*
 * TrackBox24 service worker: only browser notifications (Web Push) about new messages in «Вхідні» — no caching, the app
 * itself is loaded as before. The server sends {title, body, url, tag}; a click opens the conversation.
 */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = {}
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'TrackBox24', {
      body: data.body || '',
      tag: data.tag,
      renotify: Boolean(data.tag),
      icon: '/android-chrome-192x192.png',
      badge: '/favicon-32x32.png',
      data: { url: data.url || '/inbox' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL((event.notification.data && event.notification.data.url) || '/inbox', self.location.origin)
  // only our own pages
  if (url.origin !== self.location.origin) return
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of windows) {
        if (new URL(client.url).origin !== url.origin) continue
        try {
          await client.focus()
          if ('navigate' in client) await client.navigate(url.href)
          return
        } catch {
          // not ours to steer: open a new tab below
        }
      }
      await self.clients.openWindow(url.href)
    })(),
  )
})
