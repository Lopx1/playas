// Solo recibe el aviso de las 9 y lo muestra. No guarda páginas ni datos: la web siempre se pide fresca.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* aviso sin texto */ }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Playas', { body: d.texto || 'Mirá a dónde conviene ir hoy.', icon: 'iconos/icono-192.png', badge: 'iconos/insignia-96.png', tag: 'diario', lang: 'es-UY' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const abiertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const una = abiertas.find((c) => c.url.startsWith(self.registration.scope));
    return una ? una.focus() : self.clients.openWindow(self.registration.scope);
  })());
});
