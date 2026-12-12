// Powiadomienia na telefon (Web Push, 5.12.2026) – czat testerów (/testy), panel (/admin) i od 12.12.2026 konta randkowe (/spark/…, /pending).
// Treść przychodzi zaszyfrowana (przeglądarka odszyfrowuje ją sama): { title, body, url }.
// Ten plik nie przechowuje stron w pamięci – służy tylko powiadomieniom.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : '' };
  }
  const url = data.url || '/testy';
  // Diagnoza (7.12.2026, tester z Samsungiem S24 i Samsung Internet): otwarta karta „Powiadomienia na telefon”
  // dostaje wiadomość, że powiadomienie dotarło do telefonu i czy przeglądarka pozwoliła je pokazać.
  const tell = async (msg) => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) c.postMessage({ type: 'nexo-push', ...msg });
  };
  event.waitUntil(self.registration.showNotification(data.title || 'Nexo', {
    body: data.body || '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: url,
    renotify: true,
    data: { url },
  }).then(() => tell({ shown: true }), (e) => tell({ shown: false, error: String((e && e.name) || e) + (e && e.message ? ': ' + e.message : '') })).catch(() => undefined));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/testy';
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if (new URL(c.url).pathname.startsWith(url) && 'focus' in c) return c.focus();
    }
    // Randki (12.12.2026): otwarte okno aplikacji (nie /testy i nie /admin) przechodzi do rozmowy zamiast nowego okna.
    const area = (p) => (p.startsWith('/testy') ? 'testy' : p.startsWith('/admin') ? 'admin' : 'app');
    const same = list.find((c) => area(new URL(c.url).pathname) === area(url) && 'navigate' in c);
    if (same) {
      const c = await same.navigate(url).catch(() => null);
      if (c && 'focus' in c) return c.focus();
    }
    return self.clients.openWindow(url);
  })());
});
