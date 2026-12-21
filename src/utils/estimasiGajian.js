import { daftarLiburPreset } from './liburIndonesia.js';

const STORAGE_KEY = 'catat-estimasi-gajian-v1';

const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export const DEFAULT_ATURAN_GAJIAN = {
  tahun: new Date().getFullYear(),
  // 'hari_kerja_awal' (H+N hari kerja dari awal bulan) | 'tanggal_tetap' (tanggal pasti + geser jika libur)
  mode: 'hari_kerja_awal',
  hariKerjaKe: 4, // H+4 hari kerja
  tanggalTetap: 25, // dipakai saat mode === 'tanggal_tetap' (31 = akhir bulan)
  arahGeser: 'mundur', // 'mundur' (hari kerja berikutnya) | 'maju' (hari kerja sebelumnya)
  polaHariKerja: 'senin_jumat', // 'senin_jumat' (5 hari) | 'senin_sabtu' (6 hari)
  ikutCutiBersama: true,
  liburTambahan: [], // [{ tanggal: 'YYYY-MM-DD', nama: 'Libur Kantor' }]
  liburDikecualikan: [], // ['YYYY-MM-DD']
  aktualPerBulan: {}, // { '2026-01': '2026-01-08' }
};

export function bacaAturanGajian() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ATURAN_GAJIAN };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_ATURAN_GAJIAN,
      ...parsed,
      liburTambahan: Array.isArray(parsed.liburTambahan) ? parsed.liburTambahan : [],
      liburDikecualikan: Array.isArray(parsed.liburDikecualikan) ? parsed.liburDikecualikan : [],
      aktualPerBulan: parsed.aktualPerBulan && typeof parsed.aktualPerBulan === 'object'
        ? parsed.aktualPerBulan
        : {},
    };
  } catch {
    return { ...DEFAULT_ATURAN_GAJIAN };
  }
}

export function simpanAturanGajian(aturan) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(aturan));
  } catch {
    /* abaikan jika storage penuh */
  }
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function keIsoTanggal(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function dariIsoTanggal(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function selisihHariKalender(isoDari, isoKe) {
  const a = dariIsoTanggal(isoDari);
  const b = dariIsoTanggal(isoKe);
  if (!a || !b) return null;
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

function adalahHariKerjaMingguan(date, polaHariKerja) {
  const day = date.getDay(); // 0=Min, 6=Sab
  if (polaHariKerja === 'senin_sabtu') return day >= 1 && day <= 6;
  return day >= 1 && day <= 5;
}

/**
 * Gabungkan libur preset + libur tambahan user - pengecualian user untuk satu tahun.
 */
export function bangunPetaLibur(tahun, aturan) {
  const ikutCuti = aturan?.ikutCutiBersama !== false;
  const kecualikan = new Set(aturan?.liburDikecualikan || []);
  const map = new Map();

  for (const item of daftarLiburPreset(tahun)) {
    if (item.cutiBersama && !ikutCuti) continue;
    if (kecualikan.has(item.tanggal)) continue;
    map.set(item.tanggal, item.nama);
  }

  for (const item of aturan?.liburTambahan || []) {
    if (!item?.tanggal || !item.tanggal.startsWith(`${tahun}-`)) continue;
    if (kecualikan.has(item.tanggal)) continue;
    map.set(item.tanggal, item.nama || 'Libur khusus');
  }

  return map;
}

function hitungSatuBulan(tahun, bulanIndex, aturan, petaLibur) {
  const pola = aturan.polaHariKerja || 'senin_jumat';
  const mode = aturan.mode || 'hari_kerja_awal';
  const hariTerakhirBulan = new Date(tahun, bulanIndex + 1, 0).getDate();

  if (mode === 'tanggal_tetap') {
    const tglTarget = Math.min(Math.max(1, Math.round(Number(aturan.tanggalTetap) || 25)), hariTerakhirBulan);
    const patokan = new Date(tahun, bulanIndex, tglTarget);
    const arah = aturan.arahGeser === 'maju' ? -1 : 1;

    const dilewati = [];
    const cur = new Date(patokan.getFullYear(), patokan.getMonth(), patokan.getDate());
    let pengaman = 0;
    while (pengaman < 31) {
      const iso = keIsoTanggal(cur);
      const liburNama = petaLibur.get(iso);
      const kerjaMingguan = adalahHariKerjaMingguan(cur, pola);
      if (kerjaMingguan && !liburNama) break;
      dilewati.push({
        tanggal: iso,
        alasan: liburNama || NAMA_HARI[cur.getDay()],
        adalahTanggalMerah: Boolean(liburNama) && kerjaMingguan,
      });
      cur.setDate(cur.getDate() + arah);
      pengaman++;
    }

    // Bandingkan jika tanpa tanggal merah (hanya melewati hari libur mingguan)
    const tanpaMerah = new Date(patokan.getFullYear(), patokan.getMonth(), patokan.getDate());
    let pengaman2 = 0;
    while (!adalahHariKerjaMingguan(tanpaMerah, pola) && pengaman2 < 10) {
      tanpaMerah.setDate(tanpaMerah.getDate() + arah);
      pengaman2++;
    }

    const isoEstimasi = keIsoTanggal(cur);
    const isoTanpaMerah = keIsoTanggal(tanpaMerah);
    const mundurHk = dilewati.filter((d) => d.adalahTanggalMerah).length;

    return {
      tanggalEstimasi: isoEstimasi,
      tanggalPatokan: isoTanpaMerah,
      selisihDariPatokan: mundurHk * arah,
      mundurKarenaTanggalMerah: mundurHk,
      dilewati,
    };
  }

  // Default: mode === 'hari_kerja_awal' (H+N = melewati N hari kerja dulu, gajian di hari kerja ke-(N+1))
  // Sabtu & Minggu (atau Minggu saja untuk 6 hari kerja) TIDAK dihitung sama sekali.
  const lewatiHk = Math.min(Math.max(0, Math.round(Number(aturan.hariKerjaKe ?? 4))), 22);
  const targetHk = lewatiHk + 1;

  // Hitung tanggal estimasi (Sabtu-Minggu tidak dihitung; tanggal merah di hari kerja dilewati)
  const cur = new Date(tahun, bulanIndex, 1);
  let hk = 0;
  const dilewati = [];
  let pengaman = 0;
  while (pengaman < 45) {
    const iso = keIsoTanggal(cur);
    const liburNama = petaLibur.get(iso);
    const kerjaMingguan = adalahHariKerjaMingguan(cur, pola);
    if (kerjaMingguan && !liburNama) {
      hk++;
      if (hk === targetHk) break;
    } else if (kerjaMingguan && liburNama) {
      // Hanya tanggal merah yang jatuh di hari kerja yang dihitung sebagai penyebab mundur
      dilewati.push({
        tanggal: iso,
        alasan: liburNama,
        adalahTanggalMerah: true,
      });
    }
    cur.setDate(cur.getDate() + 1);
    pengaman++;
  }

  // Patokan normal = hari kerja ke-(N+1) tanpa tanggal merah (Sabtu-Minggu tetap tidak dihitung)
  const curTanpaMerah = new Date(tahun, bulanIndex, 1);
  let hk2 = 0;
  let pengaman2 = 0;
  while (pengaman2 < 45) {
    if (adalahHariKerjaMingguan(curTanpaMerah, pola)) {
      hk2++;
      if (hk2 === targetHk) break;
    }
    curTanpaMerah.setDate(curTanpaMerah.getDate() + 1);
    pengaman2++;
  }

  const isoEstimasi = keIsoTanggal(cur);
  const isoTanpaMerah = keIsoTanggal(curTanpaMerah);
  const mundurHk = dilewati.length;

  return {
    tanggalEstimasi: isoEstimasi,
    tanggalPatokan: isoTanpaMerah,
    selisihDariPatokan: mundurHk,
    mundurKarenaTanggalMerah: mundurHk,
    dilewati,
  };
}

/**
 * Menghitung 12 jadwal gajian dalam setahun + ringkasan analitik rumah tangga.
 */
export function hitungJadwalGajianSetahun(aturanInput, hariIniIso = keIsoTanggal(new Date())) {
  const aturan = { ...DEFAULT_ATURAN_GAJIAN, ...aturanInput };
  const tahun = Math.min(2099, Math.max(2020, Math.round(Number(aturan.tahun) || new Date().getFullYear())));

  // Bangun peta libur tahun ini, tahun sebelumnya (untuk hitung jeda Januari), & tahun berikutnya (jika mundur lintas tahun)
  const petaTahunIni = bangunPetaLibur(tahun, aturan);
  const petaTahunLalu = bangunPetaLibur(tahun - 1, aturan);
  const petaTahunDepan = bangunPetaLibur(tahun + 1, aturan);
  const petaGabungan = new Map([...petaTahunLalu, ...petaTahunIni, ...petaTahunDepan]);

  // Hitung Desember tahun lalu agar Januari punya jarak siklus hari yang akurat
  const desemberLalu = hitungSatuBulan(tahun - 1, 11, aturan, petaGabungan);
  let estimasiSebelumnya = desemberLalu.tanggalEstimasi;

  const jadwal = [];
  for (let m = 0; m < 12; m++) {
    const ym = `${tahun}-${pad2(m + 1)}`;
    const res = hitungSatuBulan(tahun, m, aturan, petaGabungan);
    const jarakHari = selisihHariKalender(estimasiSebelumnya, res.tanggalEstimasi);
    estimasiSebelumnya = res.tanggalEstimasi;

    const tanggalMerahDilewati = res.dilewati.filter((d) => d.adalahTanggalMerah);
    const tanggalAktual = aturan.aktualPerBulan?.[ym] || '';
    const selisihAktual = tanggalAktual
      ? selisihHariKalender(res.tanggalEstimasi, tanggalAktual)
      : null;

    const dateEst = dariIsoTanggal(res.tanggalEstimasi);

    jadwal.push({
      periode: ym,
      bulanIndex: m,
      namaBulan: NAMA_BULAN[m],
      hariEstimasi: dateEst ? NAMA_HARI[dateEst.getDay()] : '',
      tanggalEstimasi: res.tanggalEstimasi,
      tanggalPatokan: res.tanggalPatokan,
      selisihDariPatokan: res.selisihDariPatokan,
      mundurKarenaTanggalMerah: res.mundurKarenaTanggalMerah,
      dilewati: res.dilewati,
      tanggalMerahDilewati,
      jarakHari,
      periodePanjang: jarakHari != null && jarakHari >= 33,
      tanggalAktual,
      selisihAktual,
    });
  }

  // Gajian berikutnya relative terhadap hariIniIso
  const berikutnya = jadwal.find((row) => row.tanggalEstimasi >= hariIniIso) || null;
  const hitungMundurBerikutnya = berikutnya
    ? selisihHariKalender(hariIniIso, berikutnya.tanggalEstimasi)
    : null;

  const bulanTerdampakTanggalMerah = jadwal.filter((row) => row.mundurKarenaTanggalMerah > 0).length;
  const bulanMundurTotal = jadwal.filter((row) => row.selisihDariPatokan > 0).length;

  const jedaTerpanjang = jadwal.reduce((maks, row) => {
    if (row.jarakHari == null) return maks;
    if (!maks || row.jarakHari > maks.jarakHari) return row;
    return maks;
  }, null);

  const terisiAktual = jadwal.filter((row) => row.selisihAktual != null);
  const rataTelatAktual = terisiAktual.length
    ? Math.round(
        (terisiAktual.reduce((sum, row) => sum + row.selisihAktual, 0) / terisiAktual.length) * 10
      ) / 10
    : null;

  return {
    tahun,
    jadwal,
    ringkasan: {
      berikutnya,
      hitungMundurBerikutnya,
      bulanTerdampakTanggalMerah,
      bulanMundurTotal,
      jedaTerpanjang,
      jumlahAktualTercatat: terisiAktual.length,
      rataTelatAktual,
    },
  };
}
