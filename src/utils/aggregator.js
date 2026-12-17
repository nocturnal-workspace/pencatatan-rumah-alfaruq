import { KATEGORI } from './parser';

export const FOKUS_GOAL = [
  'Dana Darurat',
  'Lunasi Utang',
  'DP Rumah',
  'Pendidikan Anak',
  'Bebas Pilih',
];

function angka(nilai) {
  const n = Number(nilai);
  return Number.isFinite(n) ? n : 0;
}

function bulat(nilai) {
  return Math.round(angka(nilai));
}

function pecahPeriode(ym) {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return null;
  const bulan = Number(m[2]);
  if (bulan < 1 || bulan > 12) return null;
  return { tahun: Number(m[1]), bulan };
}

export function sisaBulanKeJatuhTempo(periodeYm, jatuhTempoYm) {
  const awal = pecahPeriode(periodeYm);
  const akhir = pecahPeriode(String(jatuhTempoYm || '').slice(0, 7));
  if (!awal || !akhir) return 1;
  const selisih = (akhir.tahun - awal.tahun) * 12 + (akhir.bulan - awal.bulan) + 1;
  return Math.max(1, selisih);
}

export function hitungBebanSinkingFund(target, periodeYm) {
  const estimasi = Math.max(0, bulat(target?.estimasi_biaya));
  const sisaBulan = sisaBulanKeJatuhTempo(periodeYm, target?.bulan_jatuh_tempo);
  return {
    id: target?.id || null,
    nama_pos: target?.nama_pos || '',
    estimasi_biaya: estimasi,
    bulan_jatuh_tempo: String(target?.bulan_jatuh_tempo || '').slice(0, 7),
    status: target?.status || 'berjalan',
    sisa_bulan: sisaBulan,
    sisihan_per_bulan: Math.ceil(estimasi / sisaBulan),
  };
}

export function hitungKewajibanSinkingFund(targetTahunanAktif, periodeYm) {
  const aktif = (targetTahunanAktif || []).filter((row) => (row.status || 'berjalan') === 'berjalan');
  const pos = aktif.map((row) => hitungBebanSinkingFund(row, periodeYm));
  return {
    pos,
    kewajiban_sinking_fund_bulanan: pos.reduce((sum, row) => sum + row.sisihan_per_bulan, 0),
  };
}

function ringkasKategori(transaksi) {
  const totalPerKategori = Object.keys(KATEGORI).reduce((acc, kat) => {
    acc[kat] = 0;
    return acc;
  }, {});

  for (const row of transaksi || []) {
    const kat = row?.kategori && totalPerKategori[row.kategori] != null
      ? row.kategori
      : null;
    if (!kat) continue;
    totalPerKategori[kat] += bulat(row.harga);
  }

  const totalKeluar = Object.values(totalPerKategori).reduce((sum, n) => sum + n, 0)
    + (transaksi || [])
      .filter((row) => !row?.kategori || totalPerKategori[row.kategori] == null)
      .reduce((sum, row) => sum + bulat(row.harga), 0);

  const ringkasan = {};
  for (const kat of Object.keys(KATEGORI)) {
    const total = totalPerKategori[kat];
    ringkasan[kat] = {
      total,
      persen: totalKeluar > 0 ? Math.round((total / totalKeluar) * 1000) / 10 : 0,
    };
  }

  return { ringkasan, totalKeluar };
}

function topPengeluaran(transaksi) {
  const map = new Map();
  for (const row of transaksi || []) {
    const nama = String(row?.nama || '').trim() || 'Tanpa nama';
    map.set(nama, (map.get(nama) || 0) + bulat(row.harga));
  }

  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'id'))
    .slice(0, 5)
    .map(([nama, total]) => ({ nama, total }));
}

export function hitungRingkasanUangAman(transaksiBulanIni, targetTahunanAktif, inputUser) {
  const periode = String(inputUser?.periode || '').slice(0, 7);
  const pendapatan = Math.max(0, bulat(inputUser?.pendapatan));
  const { totalKeluar } = ringkasKategori(transaksiBulanIni);
  const sinking = hitungKewajibanSinkingFund(targetTahunanAktif, periode);
  const nominal = Math.max(0, bulat(inputUser?.nominal));
  const tenggat = Math.max(1, Math.round(angka(inputUser?.tenggat_bulan) || 1));
  const targetBulanan = nominal > 0 ? Math.ceil(nominal / tenggat) : 0;
  const sinkingBulanan = sinking.kewajiban_sinking_fund_bulanan;
  const totalKewajiban = targetBulanan + sinkingBulanan;
  const sisaCashflow = pendapatan - totalKeluar;
  const sisaUangAman = sisaCashflow - totalKewajiban;

  return {
    pendapatan,
    total_keluar: totalKeluar,
    sisa_cashflow: sisaCashflow,
    target_utama_per_bulan: targetBulanan,
    sinking_fund_per_bulan: sinkingBulanan,
    total_kewajiban_bulanan: totalKewajiban,
    sisa_uang_aman: sisaUangAman,
  };
}

export function buatPayloadAnalisis(
  transaksiBulanIni,
  targetTahunanAktif,
  inputUser,
  memoriBulanLalu
) {
  const periode = String(inputUser?.periode || '').slice(0, 7);
  const pendapatan = Math.max(0, bulat(inputUser?.pendapatan));
  const { ringkasan, totalKeluar } = ringkasKategori(transaksiBulanIni);
  const sinking = hitungKewajibanSinkingFund(targetTahunanAktif, periode);
  const nominal = Math.max(0, bulat(inputUser?.nominal));
  const tenggat = Math.max(1, Math.round(angka(inputUser?.tenggat_bulan) || 1));
  const targetBulanan = Math.ceil(nominal / tenggat);
  const sisaCashflow = pendapatan - totalKeluar;
  const totalKewajiban = targetBulanan + sinking.kewajiban_sinking_fund_bulanan;
  const sisaUangAman = sisaCashflow - totalKewajiban;

  return {
    periode,
    pendapatan,
    ringkasan_aktual: {
      ...ringkasan,
      total_keluar: totalKeluar,
      sisa_cashflow: sisaCashflow,
    },
    kewajiban_sinking_fund_bulanan: sinking.kewajiban_sinking_fund_bulanan,
    kewajiban_bulanan: {
      target_utama_per_bulan: targetBulanan,
      sinking_fund_per_bulan: sinking.kewajiban_sinking_fund_bulanan,
      total_kewajiban_bulanan: totalKewajiban,
      sisa_uang_aman: sisaUangAman,
    },
    sinking_fund_pos: sinking.pos.map((row) => ({
      nama_pos: row.nama_pos,
      estimasi_biaya: row.estimasi_biaya,
      bulan_jatuh_tempo: row.bulan_jatuh_tempo,
      sisa_bulan: row.sisa_bulan,
      sisihan_per_bulan: row.sisihan_per_bulan,
    })),
    top_5_pengeluaran: topPengeluaran(transaksiBulanIni),
    target_utama: {
      fokus: String(inputUser?.fokus || '').trim(),
      nominal,
      tenggat_bulan: tenggat,
      kebutuhan_nabung_per_bulan: targetBulanan,
    },
    catatan_khusus: String(inputUser?.catatan_khusus || '').trim() || null,
    memori_bulan_lalu: String(memoriBulanLalu || '').trim() || null,
  };
}

export function hitungKata(teks) {
  return String(teks || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

export function batasiMemori(teks, maksKata = 150) {
  const kata = String(teks || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (kata.length <= maksKata) return kata.join(' ');
  return kata.slice(0, maksKata).join(' ');
}
