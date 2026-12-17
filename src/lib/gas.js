const gasKey = () => import.meta.env.VITE_GAS_SECRET_KEY || '';
const gasConfigured = () => Boolean(import.meta.env.VITE_GAS_API_URL);

export function gasTersedia() {
  return gasConfigured();
}

/** Dev/Docker pakai proxy Vite; production pakai URL GAS langsung */
function gasBaseUrl() {
  if (import.meta.env.DEV) return '/gas-api';
  return import.meta.env.VITE_GAS_API_URL || '';
}

function parseResponsGas(text) {
  const raw = String(text || '').trim();

  if (raw === 'ok' || raw === 'dup') {
    throw new Error(
      'GAS masih doPost Telegram lama (balas "ok"/"dup"). ' +
        'Sisipkan handleWebsiteRequest_ di doPost, lalu Deploy → New version.'
    );
  }

  if (/^forbidden$/i.test(raw)) {
    throw new Error('GAS menolak request: VITE_GAS_SECRET_KEY harus = Script Property GAS_KEY.');
  }

  if (raw.startsWith('<!DOCTYPE') || raw.startsWith('<html')) {
    if (/Fungsi skrip tidak ditemukan:\s*doPost/i.test(raw) || /doPost/i.test(raw) && /tidak ditemukan/i.test(raw)) {
      throw new Error(
        'Di project GAS tidak ada function doPost. Tempel ulang gas/website-bridge.gs ' +
          '(ada doPost di dalamnya), hapus doPost dobel jika ada, lalu Deploy → New version.'
      );
    }
    throw new Error(
      'GAS mengembalikan halaman HTML (bukan JSON). Cek: (1) ada function doPost, ' +
        '(2) Deploy Who has access = Anyone, (3) New version + update VITE_GAS_API_URL.'
    );
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error(`Respons GAS tidak valid: ${raw.slice(0, 160)}`);
  }

  if (data.error) throw new Error(data.error);
  return data;
}

async function panggilGas(payload) {
  if (!gasConfigured()) {
    throw new Error('VITE_GAS_API_URL belum diisi (wajib: data ada di Excel via GAS)');
  }

  const base = gasBaseUrl();
  const url = new URL(base, window.location.origin);
  if (gasKey()) url.searchParams.set('key', gasKey());

  let res;
  try {
    res = await fetch(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow',
    });
  } catch {
    throw new Error(
      'Failed to fetch — biasanya Web App belum "Anyone", URL /exec salah setelah deploy baru, ' +
        'atau container perlu restart. Cek Deploy access + VITE_GAS_API_URL, lalu: docker compose --profile catat up -d --force-recreate'
    );
  }

  const text = await res.text();
  return parseResponsGas(text);
}

export function gasPing() {
  return panggilGas({ action: 'ping' });
}

export function gasScanStruk({ mimeType, data, filename }) {
  return panggilGas({
    action: 'scan',
    mimeType,
    data,
    filename,
  });
}

export function gasSimpanKeExcel(items) {
  return panggilGas({
    action: 'simpan',
    items: items.map((i) => ({
      nama: i.nama,
      harga: i.harga,
      kategori: i.kategori,
      tanggal: i.tanggal || null,
    })),
  });
}

export function gasAmbilLaporan(bulanYm) {
  return panggilGas({
    action: 'laporan',
    bulan: bulanYm,
  });
}

export function gasHapusBaris(bulanYm, row) {
  return panggilGas({
    action: 'hapus',
    bulan: bulanYm,
    row,
  });
}

export function gasUbahBaris(bulanYm, row, item) {
  return panggilGas({
    action: 'ubah',
    bulan: bulanYm,
    row,
    nama: item.nama,
    harga: item.harga,
    kategori: item.kategori,
  });
}

/** Email / Telegram ke pasangan setelah pencatatan. */
export function gasAnalisisAnggaran(payload) {
  return panggilGas({
    action: 'analisis_anggaran',
    payload,
  });
}

export function gasNotifyPasangan(payload) {
  return panggilGas({
    action: 'notify',
    toEmail: payload.toEmail,
    fromEmail: payload.fromEmail || '',
    fromLabel: payload.fromLabel || '',
    subject: payload.subject,
    body: payload.body,
    bulan: payload.bulan || '',
    jumlah: payload.jumlah ?? null,
    total: payload.total ?? null,
  });
}

export function tanggalDariGemini(teks) {
  if (!teks) return new Date().toISOString();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(teks)) {
    return new Date(teks.replace(' ', 'T') + ':00+07:00').toISOString();
  }
  const d = new Date(teks);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}
