const SHARE_DB = 'catat-share-target';
const SHARE_STORE = 'files';
const SHARE_KEY = 'pending';

function openDb() {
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

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function bacaPendingSekali() {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(SHARE_STORE, 'readonly');
      const req = tx.objectStore(SHARE_STORE).get(SHARE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

async function hapusPending() {
  const db = await openDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(SHARE_STORE, 'readwrite');
      tx.objectStore(SHARE_STORE).delete(SHARE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

function recordsToFiles(records = []) {
  return records
    .map((f, i) => {
      const data = f?.buffer || f?.blob;
      if (!data) return null;
      return new File([data], f.name || `bukti-${i + 1}.jpg`, {
        type: f.type || 'image/jpeg',
      });
    })
    .filter(Boolean);
}

/**
 * Ambil file Share Target. Retry singkat (race SW ↔ page).
 * Hapus pending setelah berhasil dibaca.
 */
export async function ambilFileDariBagikan({ retries = 12, delayMs = 250 } = {}) {
  let last = null;
  for (let i = 0; i < retries; i++) {
    last = await bacaPendingSekali();
    if (last) break;
    await sleep(delayMs);
  }

  if (!last) return null;

  await hapusPending();

  const files = recordsToFiles(last.files || []);
  return {
    files,
    title: last.title || '',
    text: last.text || '',
    url: last.url || '',
    error: last.error || '',
    createdAt: last.createdAt || Date.now(),
  };
}

export function urlPunyaShareTarget() {
  const q = new URLSearchParams(window.location.search);
  return q.get('share-target') === '1' || q.has('share-files');
}

export function shareTargetMetaDariUrl() {
  const q = new URLSearchParams(window.location.search);
  return {
    aktif: urlPunyaShareTarget(),
    jumlahHint: Number(q.get('share-files') || 0),
    adaErrorHint: q.get('share-error') === '1',
  };
}

export function bersihkanQueryShareTarget() {
  const url = new URL(window.location.href);
  let changed = false;
  for (const key of ['share-target', 'share-files', 'share-error']) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  }
  if (changed) {
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  }
}
