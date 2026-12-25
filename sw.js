/* Service worker de la app de fútbol.
   - La app abre aunque no haya conexión (con los últimos datos que guardó).
   - Siempre intenta bajar la versión nueva de index.html; si la red tarda, abre la guardada.
   - Solo toca los archivos de su carpeta: no se mete con las otras apps de cuentafor.github.io
     ni con los datos de ESPN, que gestiona la propia app. */
const VERSION = 'v2';
const SCOPE = new URL(self.registration.scope).pathname;
const PREFIX = 'fut-app:' + SCOPE + ':';
const CACHE = PREFIX + VERSION;
const INDEX = new URL('./', self.registration.scope).href;
const CORE = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(SCOPE)) return;

  if (req.mode === 'navigate') {
    if (url.pathname !== SCOPE && url.pathname !== SCOPE + 'index.html') return;   // otras páginas: sin guardar
    const net = fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(INDEX, copy)); }
      return res;
    });
    e.waitUntil(net.then(() => {}, () => {}));
    const slow = new Promise(r => setTimeout(r, 4000));
    e.respondWith(Promise.race([net, slow])
      .then(res => res || caches.match(INDEX).then(hit => hit || net))
      .catch(() => caches.match(INDEX).then(hit => hit || Response.error())));
    return;
  }

  /* Iconos y manifiesto: se sirve lo guardado al momento y se actualiza por detrás */
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req);
    const net = fetch(req).then(res => { if (res.ok && res.type === 'basic') c.put(req, res.clone()); return res; });
    if (hit) { e.waitUntil(net.then(() => {}, () => {})); return hit; }
    return net;
  }));
});
