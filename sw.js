/* Service worker: cache-first so the app works fully offline,
   plus daily background check for due reminders (Android, installed app).
   IMPORTANT: bump CACHE_VERSION every time you change any file. */
const CACHE_VERSION = 'myday-v4';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './core.js',
  './db.js',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png'
];

importScripts('db.js', 'core.js');

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(cached => {
      if (cached) return cached;
      return fetch(req).then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : undefined));
    })
  );
});

/* ---------- Background reminder check (Periodic Background Sync) ---------- */
async function checkDue() {
  const data = await DB.all();
  const st = data.settings || {};
  if (!st.alerts) return;
  const items = Core.dueItems(data);
  if (self.navigator.setAppBadge) {
    (items.length ? self.navigator.setAppBadge(items.length) : self.navigator.clearAppBadge()).catch(() => {});
  }
  const today = Core.dkey();
  if (!items.length || st.lastNotified === today) return;
  await self.registration.showNotification(`My Day: ${items.length} due soon`, {
    body: items.slice(0, 4).map(i => `${i.icon} ${i.title} — ${Core.whenText(i.days)}`).join('\n'),
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: 'myday-due'
  });
  st.lastNotified = today;
  await DB.set('settings', st);
}

self.addEventListener('periodicsync', event => {
  if (event.tag === 'myday-daily') event.waitUntil(checkDue());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) if ('focus' in c) return c.focus();
      return self.clients.openWindow('./');
    })
  );
});
