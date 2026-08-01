export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!('Notification' in window)) {
    console.warn('This browser does not support desktop notifications.');
    return 'denied';
  }

  if (Notification.permission === 'granted') {
    return 'granted';
  }

  return await Notification.requestPermission();
}

export async function scheduleLocalNotification(title: string, body: string, delayMs: number) {
  const permission = await requestNotificationPermission();
  if (permission !== 'granted') return;

  if ('serviceWorker' in navigator) {
    const registration = await navigator.serviceWorker.ready;
    
    // Kirim pesan ke Service Worker untuk menjadwalkan notifikasi
    if (registration.active) {
      registration.active.postMessage({
        type: 'SCHEDULE_NOTIFICATION',
        title,
        body,
        delayMs,
      });
    }
  } else {
    // Fallback menggunakan setTimeout lokal jika Service Worker tidak aktif
    setTimeout(() => {
      new Notification(title, { body, icon: '/favicon.ico' });
    }, delayMs);
  }
}