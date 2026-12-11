/* Service worker: cache ringan + Web Share Target (Bagikan dari bank → upload). */
const CACHE = 'catat-v1';
const SCOPE_PATH = self.registration.scope;
const SHARE_DB = 'catat-share-target';
const SHARE_STORE = 'files';

function abs(path) {
  try {
    return new URL(path, SCOPE_PATH).href;
  } catch {
    return path;
  }
}

function openShareDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SHARE_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHARE_STORE)) {
        db.createObjectStore(SHARE_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function simpanShareFiles(files, meta) {
  const db = await openShareDb();
  const payload = {
    id: 'pending',
    createdAt: Date.now(),
    title: meta.title || '',
    text: meta.text || '',
    url: meta.url || '',
    files: files.map((f) => ({
      name: f.name || 'bukti.jpg',
      type: f.type || 'application/octet-stream',
      blob: f,
    })),
  };
  await new Promise((resolve, reject) => {
    const tx = db.transaction(SHARE_STORE, 'readwrite');
    tx.objectStore(SHARE_STORE).put(payload);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll([
        abs('./'),
        abs('./manifest.webmanifest'),
        abs('./icons/icon-192.png'),
      ]).catch(() => undefined)
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Share Target POST → simpan file → redirect ke app (tanpa buka browser penuh)
  if (
    event.request.method === 'POST' &&
    (url.pathname.endsWith('/share-target') || url.pathname.endsWith('/share-target/'))
  ) {
    event.respondWith(
      (async () => {
        try {
          const form = await event.request.formData();
          const media = [
            ...form.getAll('media'),
            ...form.getAll('file'),
            ...form.getAll('files'),
          ].filter((f) => f && typeof f === 'object' && typeof f.arrayBuffer === 'function');

          await simpanShareFiles(media, {
            title: String(form.get('title') || ''),
            text: String(form.get('text') || ''),
            url: String(form.get('url') || ''),
          });
        } catch (err) {
          console.error('share-target gagal', err);
        }
        return Response.redirect(abs('./?share-target=1'), 303);
      })()
    );
    return;
  }

  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const network = fetch(event.request)
        .then((res) => {
          if (res && res.ok && url.origin === self.location.origin) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = abs('./');
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.navigate?.(target);
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
      return undefined;
    })
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SHOW_NOTIFICATION' && data.title) {
    event.waitUntil(
      self.registration.showNotification(data.title, {
        body: data.body || '',
        icon: abs('./icons/icon-192.png'),
        badge: abs('./icons/icon-192.png'),
        tag: data.tag || 'catat-partner',
        renotify: true,
      })
    );
  }
});
