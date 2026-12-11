/* Service worker: Web Share Target — simpan bukti ke IndexedDB lalu buka app dengan overlay proses. */
const CACHE = 'catat-v3';
const SCOPE_PATH = self.registration.scope;
const SHARE_DB = 'catat-share-target';
const SHARE_STORE = 'files';
const SHARE_KEY = 'pending';

function abs(path) {
  try {
    return new URL(path, SCOPE_PATH).href;
  } catch {
    return path;
  }
}

function isShareTargetUrl(url) {
  const p = (url.pathname || '').replace(/\/+$/, '');
  return p.endsWith('/share-target') || p.includes('/share-target');
}

function openShareDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SHARE_DB, 2);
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

async function fileToRecord(file, index) {
  const blob = file instanceof Blob ? file : null;
  if (!blob) return null;
  const buffer = await blob.arrayBuffer();
  const name =
    (file && file.name) ||
    `bukti-${index + 1}.${(blob.type || '').includes('pdf') ? 'pdf' : 'jpg'}`;
  return {
    name,
    type: blob.type || 'application/octet-stream',
    buffer,
  };
}

async function simpanShareFiles(fileList, meta) {
  const records = [];
  for (let i = 0; i < fileList.length; i++) {
    const rec = await fileToRecord(fileList[i], i);
    if (rec && rec.buffer && rec.buffer.byteLength > 0) records.push(rec);
  }

  const db = await openShareDb();
  const payload = {
    id: SHARE_KEY,
    createdAt: Date.now(),
    title: meta.title || '',
    text: meta.text || '',
    url: meta.url || '',
    error: records.length ? '' : 'Tidak ada file gambar/PDF di Bagikan (mungkin hanya teks/tautan).',
    files: records,
  };

  await new Promise((resolve, reject) => {
    const tx = db.transaction(SHARE_STORE, 'readwrite');
    tx.objectStore(SHARE_STORE).put(payload);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return records.length;
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll([
        abs('./'),
        abs('./manifest.webmanifest'),
        abs('./icons/icon-192.png'),
      ]).catch(() => undefined)
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (event.request.method === 'POST' && isShareTargetUrl(url)) {
    event.respondWith(
      (async () => {
        let count = 0;
        let errMsg = '';
        try {
          const form = await event.request.formData();
          const media = [];
          for (const key of ['media', 'file', 'files', 'image', 'photos']) {
            for (const part of form.getAll(key)) {
              if (part instanceof Blob) media.push(part);
            }
          }
          // Beberapa app mengirim satu entri tanpa nama field standar
          for (const [, value] of form.entries()) {
            if (value instanceof Blob && value.size > 0 && !media.includes(value)) {
              media.push(value);
            }
          }

          count = await simpanShareFiles(media, {
            title: String(form.get('title') || ''),
            text: String(form.get('text') || ''),
            url: String(form.get('url') || ''),
          });
        } catch (err) {
          errMsg = String(err && err.message ? err.message : err);
          try {
            await simpanShareFiles([], {
              title: '',
              text: errMsg,
              url: '',
            });
          } catch (_) {
            /* ignore */
          }
        }

        const dest = new URL(abs('./'));
        dest.searchParams.set('share-target', '1');
        dest.searchParams.set('share-files', String(count));
        if (errMsg) dest.searchParams.set('share-error', '1');
        // 303 See Other — wajib untuk Share Target POST → GET app
        return Response.redirect(dest.toString(), 303);
      })()
    );
    return;
  }

  // Jangan cache dokumen HTML navigasi (supaya share/query & build baru selalu fresh)
  if (event.request.method === 'GET' && event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(abs('./')))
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
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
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
