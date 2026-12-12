/* Sorties en famille : notifications + cache.
   - fichiers de l'appli (noms uniques par version) et polices : cache d'abord ;
   - pages : réseau d'abord, cache si hors connexion ;
   - données (Supabase, Google, API Adresse) : jamais mises en cache ici. */
const CACHE = 'sef-v1';
const STATIC = /\/(_expo\/static\/|fonts\/|assets\/)|\/(icon-\d+\.png|manifest\.json)$/;

const PRECACHE_LIST = typeof PRECACHE !== 'undefined' ? PRECACHE : [];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  // Un fichier qui échoue n'empêche pas les autres d'être gardés.
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(PRECACHE_LIST.map((u) => c.add(u)))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (STATIC.test(url.pathname)) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      try {
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      } catch {
        return (await c.match(req)) || (await c.match(self.registration.scope)) || (await c.match('./')) || Response.error();
      }
    })());
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data && event.data.text() }; }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Sorties en famille', {
      body: data.body || '',
      data: { url: data.url || self.registration.scope },
      icon: 'icon-192.png',
      badge: 'icon-192.png',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow(event.notification.data.url));
});
