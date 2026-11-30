'use strict';
// CORRIDOR : service worker de la page de suivi (/c/…). Il affiche les
// alertes envoyées par le VPS (data consommée, fin du compte), même page
// fermée. Il ne touche à aucune requête de la page.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { titre: 'CORRIDOR', corps: e.data ? e.data.text() : '' };
  }
  e.waitUntil(self.registration.showNotification(d.titre || 'CORRIDOR', {
    body: d.corps || '',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    icon: '/icone-192.png',
    badge: '/icone-badge.png',
    data: { url: d.url || '/' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((fenetres) => {
    for (const f of fenetres) {
      if (f.url === url && 'focus' in f) return f.focus();
    }
    return self.clients.openWindow(url);
  }));
});
