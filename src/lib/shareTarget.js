const SHARE_DB = 'ShareQueueDB';
const SHARE_STORE = 'queue';
const DB_LAMA = 'catat-share-target';
const STORE_LAMA = 'files';
const KEY_LAMA = 'pending';
const QUICK_KEY = 'catat-quick-close';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SHARE_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHARE_STORE)) {
        db.createObjectStore(SHARE_STORE, { keyPath: 'id', autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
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

async function getAllRows(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SHARE_STORE, 'readonly');
    const req = tx.objectStore(SHARE_STORE).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function migrasiAntrianLama() {
  if (typeof indexedDB.databases !== 'function') return;
  const daftar = await indexedDB.databases();
  if (!daftar.some((d) => d.name === DB_LAMA)) return;

  const lama = await new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_LAMA, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_LAMA)) {
        db.createObjectStore(STORE_LAMA, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  try {
    if (!lama.objectStoreNames.contains(STORE_LAMA)) return;
    const pending = await new Promise((resolve, reject) => {
      const tx = lama.transaction(STORE_LAMA, 'readwrite');
      const store = tx.objectStore(STORE_LAMA);
      const getReq = store.get(KEY_LAMA);
      getReq.onsuccess = () => {
        const row = getReq.result;
        if (row) store.delete(KEY_LAMA);
        resolve(row || null);
      };
      getReq.onerror = () => reject(getReq.error);
    });
    if (!pending?.files?.length) return;

    const db = await openDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(SHARE_STORE, 'readwrite');
        tx.objectStore(SHARE_STORE).add({
          createdAt: pending.createdAt || Date.now(),
          title: pending.title || '',
          text: pending.text || '',
          url: pending.url || '',
          error: pending.error || '',
          files: pending.files,
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  } finally {
    lama.close();
  }
}

export async function bacaAntrianShare() {
  await migrasiAntrianLama();
  const db = await openDb();
  try {
    const rows = await getAllRows(db);
    return rows
      .map((row) => ({
        id: row.id,
        createdAt: row.createdAt || 0,
        title: row.title || '',
        text: row.text || '',
        url: row.url || '',
        error: row.error || '',
        files: recordsToFiles(row.files || []),
      }))
      .filter((row) => row.files.length);
  } finally {
    db.close();
  }
}

export async function kosongkanAntrianShare() {
  const db = await openDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(SHARE_STORE, 'readwrite');
      tx.objectStore(SHARE_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** indexesGagal kosong = hapus baris. Selain itu sisakan file yang gagal dipindai. */
export async function terapkanSisaAntrian(daftar) {
  if (!daftar?.length) return;
  const db = await openDb();
  try {
    const rows = await new Promise((resolve, reject) => {
      const tx = db.transaction(SHARE_STORE, 'readonly');
      const store = tx.objectStore(SHARE_STORE);
      const out = [];
      let sisa = daftar.length;
      for (const item of daftar) {
        const req = store.get(item.id);
        req.onsuccess = () => {
          out.push({ item, row: req.result || null });
          sisa -= 1;
          if (!sisa) resolve(out);
        };
        req.onerror = () => reject(req.error);
      }
    });

    await new Promise((resolve, reject) => {
      const tx = db.transaction(SHARE_STORE, 'readwrite');
      const store = tx.objectStore(SHARE_STORE);
      for (const { item, row } of rows) {
        const gagal = Array.isArray(item.indexGagal) ? item.indexGagal : [];
        if (!row || !gagal.length) {
          if (row) store.delete(item.id);
          continue;
        }
        const keep = new Set(gagal);
        row.files = (row.files || []).filter((_, i) => keep.has(i));
        if (!row.files.length) store.delete(item.id);
        else store.put(row);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export function tangkapModeKilat() {
  try {
    const q = new URLSearchParams(window.location.search);
    const aktif = q.get('quick_close') === '1';
    const error = aktif && q.get('share-error') === '1';
    if (aktif) sessionStorage.setItem(QUICK_KEY, error ? 'error' : 'ok');
    return { aktif, error };
  } catch {
    return { aktif: false, error: false };
  }
}

export function lepaskanModeKilat() {
  try {
    sessionStorage.removeItem(QUICK_KEY);
  } catch {
    /* abaikan */
  }
}

export function bersihkanQueryBagikan() {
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
