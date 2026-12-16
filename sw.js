/* Kept service worker — offline app shell + the calendar file the iPhone imports. */
const VERSION = 'kept-1.0.0';
const DEV = ['localhost', '127.0.0.1'].includes(self.location.hostname);
const SCOPE = self.registration.scope;
const CORE = [
  './', 'index.html', 'manifest.webmanifest',
  'css/tokens.css', 'css/ui.css',
  'js/main.js',
  'js/core/dom.js', 'js/core/store.js', 'js/core/time.js', 'js/core/platform.js', 'js/core/bytes.js',
  'js/domain/model.js', 'js/domain/schedule.js', 'js/domain/share.js', 'js/domain/calendar.js', 'js/domain/demo.js',
  'js/ui/kit.js', 'js/ui/art.js', 'js/ui/sheets.js', 'js/ui/ops.js',
  'js/ui/today.js', 'js/ui/plan.js', 'js/ui/history.js', 'js/ui/settings.js', 'js/ui/onboarding.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.allSettled(CORE.map((path) => cache.add(new Request(new URL(path, SCOPE), { cache: 'reload' }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== VERSION) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // The page hands the calendar over as a real text/calendar response: iPhones then show
  // their own "Add to Calendar" sheet, both in Safari and in the Home Screen app.
  if (url.pathname.endsWith('/calendar/kept-reminders.ics')) {
    event.respondWith(calendarFile(url));
    return;
  }
  if (req.mode === 'navigate') {
    event.respondWith(appShell(req));
    return;
  }
  event.respondWith(DEV ? networkFirst(req) : staleWhileRevalidate(req, event));
});

function calendarFile(url) {
  try {
    const b64 = (url.searchParams.get('d') || '').replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    return new Response(bytes, { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store' } });
  } catch {
    return new Response('This calendar link is damaged. Go back to Kept and try again.', { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

async function appShell(req) {
  const cache = await caches.open(VERSION);
  const key = new URL('index.html', SCOPE).href;
  try {
    const res = await fetch(req);
    if (res.ok && res.headers.get('content-type')?.includes('text/html')) cache.put(key, res.clone());
    return res;
  } catch {
    return (await cache.match(key)) || (await cache.match(new URL('./', SCOPE).href)) || Response.error();
  }
}

async function networkFirst(req) {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req, { ignoreSearch: true })) || Response.error();
  }
}

async function staleWhileRevalidate(req, event) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req, { ignoreSearch: true });
  const fresh = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
  if (hit) { event.waitUntil(fresh); return hit; }
  return (await fresh) || Response.error();
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './', SCOPE).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const win of wins) {
      if ('focus' in win) { await win.focus(); win.postMessage({ type: 'open', url: target }); return; }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
