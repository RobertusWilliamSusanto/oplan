// 1. Service Worker Lifecycle Events (Skip Waiting & Claim Clients)
self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// 2. Offline / Cache Fetch Handler (GET Requests Only)
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
});

// 3. Notification Scheduling Engine (Local Push Engine)
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SCHEDULE_NOTIFICATION') {
    const { title, body, delayMs } = event.data;

    setTimeout(() => {
      self.registration.showNotification(title, {
        body,
        icon: '/favicon.ico',
        badge: '/favicon.ico',
        vibrate: [100, 50, 100],
        data: { url: '/' },
      });
    }, delayMs);
  }
});

// 4. Notification Click & App Navigation Handler
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients && self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});