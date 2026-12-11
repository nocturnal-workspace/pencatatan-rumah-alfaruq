const SHARE_DB = 'catat-share-target';
const SHARE_STORE = 'files';

function openDb() {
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

/** Ambil & hapus file yang dikirim lewat gestur Bagikan (Share Target). */
export async function ambilFileDariBagikan() {
  const db = await openDb();
  const pending = await new Promise((resolve, reject) => {
    const tx = db.transaction(SHARE_STORE, 'readonly');
    const req = tx.objectStore(SHARE_STORE).get('pending');
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });

  if (!pending) {
    db.close();
    return null;
  }

  await new Promise((resolve, reject) => {
    const tx = db.transaction(SHARE_STORE, 'readwrite');
    tx.objectStore(SHARE_STORE).delete('pending');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();

  const files = (pending.files || [])
    .map((f) => {
      if (!f?.blob) return null;
      return new File([f.blob], f.name || 'bukti.jpg', {
        type: f.type || 'image/jpeg',
      });
    })
    .filter(Boolean);

  return {
    files,
    title: pending.title || '',
    text: pending.text || '',
    url: pending.url || '',
    createdAt: pending.createdAt || Date.now(),
  };
}

export function urlPunyaShareTarget() {
  const q = new URLSearchParams(window.location.search);
  return q.get('share-target') === '1';
}

export function bersihkanQueryShareTarget() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('share-target')) return;
  url.searchParams.delete('share-target');
  window.history.replaceState({}, '', url.pathname + url.search + url.hash);
}
