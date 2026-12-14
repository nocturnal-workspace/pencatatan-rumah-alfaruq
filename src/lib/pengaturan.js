const KEY = 'catat-pengaturan-v1';

const DEFAULTS = {
  peran: '', // 'suami' | 'istri'
  labelSaya: '',
  labelPasangan: '',
  emailPasangan: '',
  notifikasiPasangan: true,
  notifikasiBrowser: false,
  // Default ON: Proses Semua menyimpan bukti yang kategorinya pasti. Yang ragu tetap konfirmasi manual.
  autoSimpanBagikan: true,
};

export function bacaPengaturan() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function simpanPengaturan(patch) {
  const next = { ...bacaPengaturan(), ...patch };
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

export function tebakPeranDariEmail(email, whitelist = []) {
  const list = whitelist.map((e) => e.toLowerCase());
  const mine = (email || '').toLowerCase();
  const idx = list.indexOf(mine);
  if (idx === 0) return { peran: 'suami', labelSaya: 'Suami', labelPasangan: 'Istri' };
  if (idx === 1) return { peran: 'istri', labelSaya: 'Istri', labelPasangan: 'Suami' };
  return { peran: '', labelSaya: '', labelPasangan: '' };
}

export function emailPasanganDariWhitelist(emailSaya, whitelist = []) {
  const mine = (emailSaya || '').toLowerCase();
  const lain = whitelist.map((e) => e.toLowerCase()).filter((e) => e && e !== mine);
  return lain[0] || '';
}

export function labelBulanId(ym = '') {
  const m = String(ym).match(/^(\d{4})-(\d{2})$/);
  if (!m) {
    const d = new Date();
    return d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  }
  const d = new Date(Number(m[1]), Number(m[2]) - 1, 1);
  return d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}
