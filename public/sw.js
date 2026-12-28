// Shows the evening alert. Nothing is stored on the phone.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  const { title, body } = e.data ? e.data.json() : { title: 'Case Ledger', body: '' };
  e.waitUntil(self.registration.showNotification(title, { body, icon: '/icon-192.png', tag: 'evening' }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(async (open) => {
      if (!open.length) return self.clients.openWindow('/?tab=diary');
      const app = await open[0].focus();
      return app.navigate('/?tab=diary').catch(() => {});
    }),
  );
});
