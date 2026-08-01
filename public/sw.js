// OPlan Ultra-Light Push Notification Service Worker
self.addEventListener('push', function (event) {
  if (!event.data) return;

  try {
    const data = event.data.json();
    
    const options = {
      body: data.body || 'Waktunya fokus pada tugas kamu.',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-72.png',
      vibrate: [100, 50, 100],
      data: {
        taskId: data.taskId,
        url: data.url || '/today'
      },
      actions: [
        { action: 'complete', title: 'Mark Complete' },
        { action: 'snooze_15', title: 'Snooze 15m' }
      ],
      tag: `task-reminder-${data.taskId}`,
      renotify: true
    };

    event.waitUntil(
      self.registration.showNotification(data.title || 'OPlan Reminder', options)
    );
  } catch {
    // Fail silently untuk menghemat battery/logs
  }
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();

  const action = event.action;
  const taskId = event.notification.data.taskId;

  if (action === 'complete') {
    event.waitUntil(
      fetch(`/api/tasks/${taskId}/quick-complete`, { method: 'POST' })
    );
  } else {
    event.waitUntil(
      clients.openWindow(event.notification.data.url || '/today')
    );
  }
});

// Append logic
const CACHE_NAME = 'oplan-v1-cache';
const STATIC_ASSETS = [
  '/',
  '/today',
  '/dashboard',
  '/manifest.json',
  '/globals.css'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    })
  );
  self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request).then((networkResponse) => {
        if (networkResponse.status === 200) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseToCache));
        }
        return networkResponse;
      }).catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-pending-tasks') {
    event.waitUntil(syncTasksWithServer());
  }
});

async function syncTasksWithServer() {
  try {
    await fetch('/api/tasks/sync', { method: 'POST' });
  } catch {
    // Retry otomatis oleh browser jika gagal
  }
}