// Loaded by the generated service worker. Shows alerts sent while ARACHNEX is
// closed, and opens it when one is tapped.

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let message = {}
      try {
        message = event.data.json()
      } catch {
        // Something must be shown for every push, or browsers withdraw permission.
      }
      const { title = 'ARACHNEX', body = 'Open ARACHNEX to see what’s new.', tag = 'arachnex', key, url } = message
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const inFront = windows.some((w) => w.visibilityState === 'visible') // it's already on screen there
      // The running app may have shown this one already: then don't buzz twice.
      const [shown] = await self.registration.getNotifications({ tag })
      await self.registration.showNotification(title, {
        body,
        tag,
        renotify: !inFront && Boolean(shown) && shown.data?.key !== key,
        silent: inFront,
        requireInteraction: !inFront,
        // Android buzzes this; a silent notification isn't allowed to have it.
        ...(!inFront && tag.startsWith('sos-') && { vibrate: [280, 170, 280, 170, 280, 820, 280, 170, 280, 170, 280] }),
        icon: '/icons/icon-192.png',
        data: { key, url },
      })
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows[0] // its banners already show what happened
      return open ? open.focus() : self.clients.openWindow(event.notification.data?.url ?? '/')
    }),
  )
})
