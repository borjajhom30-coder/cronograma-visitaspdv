/* Service worker mínimo.
   Solo existe para que el navegador permita instalar la aplicación.
   No guarda nada en caché a propósito: así, cuando se actualice
   la página en GitHub, todos ven la versión nueva de inmediato. */

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  // Pasa todas las peticiones a la red, sin intervenir.
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
