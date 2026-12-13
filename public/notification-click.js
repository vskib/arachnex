// Loaded by the generated service worker. Tapping an SOS notification brings
// ARACHNEX to the front, where the alert banner is already showing.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows[0]
      return open ? open.focus() : self.clients.openWindow('/sos')
    }),
  )
})
