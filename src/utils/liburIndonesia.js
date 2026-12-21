/**
 * Preset Hari Libur Nasional & Cuti Bersama Indonesia (SKB 3 Menteri).
 * Offline-first: langsung jalan di PWA tanpa tergantung API eksternal.
 * User tetap bisa menambah atau mengecualikan tanggal merah di pengaturan.
 */

const PRESET_LIBUR = {
  2025: [
    { tanggal: '2025-01-01', nama: 'Tahun Baru Masehi', cutiBersama: false },
    { tanggal: '2025-01-27', nama: 'Isra Mikraj', cutiBersama: false },
    { tanggal: '2025-01-28', nama: 'Cuti Bersama Imlek', cutiBersama: true },
    { tanggal: '2025-01-29', nama: 'Tahun Baru Imlek', cutiBersama: false },
    { tanggal: '2025-03-28', nama: 'Cuti Bersama Nyepi', cutiBersama: true },
    { tanggal: '2025-03-29', nama: 'Hari Suci Nyepi', cutiBersama: false },
    { tanggal: '2025-03-31', nama: 'Idulfitri 1446 H', cutiBersama: false },
    { tanggal: '2025-04-01', nama: 'Idulfitri 1446 H', cutiBersama: false },
    { tanggal: '2025-04-02', nama: 'Cuti Bersama Idulfitri', cutiBersama: true },
    { tanggal: '2025-04-03', nama: 'Cuti Bersama Idulfitri', cutiBersama: true },
    { tanggal: '2025-04-04', nama: 'Cuti Bersama Idulfitri', cutiBersama: true },
    { tanggal: '2025-04-07', nama: 'Cuti Bersama Idulfitri', cutiBersama: true },
    { tanggal: '2025-04-18', nama: 'Wafat Yesus Kristus', cutiBersama: false },
    { tanggal: '2025-04-20', nama: 'Paskah', cutiBersama: false },
    { tanggal: '2025-05-01', nama: 'Hari Buruh Internasional', cutiBersama: false },
    { tanggal: '2025-05-12', nama: 'Hari Raya Waisak', cutiBersama: false },
    { tanggal: '2025-05-13', nama: 'Cuti Bersama Waisak', cutiBersama: true },
    { tanggal: '2025-05-29', nama: 'Kenaikan Yesus Kristus', cutiBersama: false },
    { tanggal: '2025-05-30', nama: 'Cuti Bersama Kenaikan Yesus Kristus', cutiBersama: true },
    { tanggal: '2025-06-01', nama: 'Hari Lahir Pancasila', cutiBersama: false },
    { tanggal: '2025-06-06', nama: 'Iduladha 1446 H', cutiBersama: false },
    { tanggal: '2025-06-09', nama: 'Cuti Bersama Iduladha', cutiBersama: true },
    { tanggal: '2025-06-27', nama: 'Tahun Baru Islam 1447 H', cutiBersama: false },
    { tanggal: '2025-08-17', nama: 'Hari Kemerdekaan RI', cutiBersama: false },
    { tanggal: '2025-09-05', nama: 'Maulid Nabi Muhammad SAW', cutiBersama: false },
    { tanggal: '2025-12-25', nama: 'Hari Raya Natal', cutiBersama: false },
    { tanggal: '2025-12-26', nama: 'Cuti Bersama Natal', cutiBersama: true },
  ],
  2026: [
    { tanggal: '2026-01-01', nama: 'Tahun Baru Masehi', cutiBersama: false },
    { tanggal: '2026-01-16', nama: 'Isra Mikraj', cutiBersama: false },
    { tanggal: '2026-02-16', nama: 'Cuti Bersama Imlek', cutiBersama: true },
    { tanggal: '2026-02-17', nama: 'Tahun Baru Imlek 2577', cutiBersama: false },
    { tanggal: '2026-03-18', nama: 'Cuti Bersama Nyepi', cutiBersama: true },
    { tanggal: '2026-03-19', nama: 'Hari Suci Nyepi', cutiBersama: false },
    { tanggal: '2026-03-20', nama: 'Cuti Bersama Idulfitri', cutiBersama: true },
    { tanggal: '2026-03-21', nama: 'Idulfitri 1447 H', cutiBersama: false },
    { tanggal: '2026-03-22', nama: 'Idulfitri 1447 H', cutiBersama: false },
    { tanggal: '2026-03-23', nama: 'Cuti Bersama Idulfitri', cutiBersama: true },
    { tanggal: '2026-03-24', nama: 'Cuti Bersama Idulfitri', cutiBersama: true },
    { tanggal: '2026-04-03', nama: 'Wafat Yesus Kristus', cutiBersama: false },
    { tanggal: '2026-04-05', nama: 'Paskah', cutiBersama: false },
    { tanggal: '2026-05-01', nama: 'Hari Buruh Internasional', cutiBersama: false },
    { tanggal: '2026-05-14', nama: 'Kenaikan Yesus Kristus', cutiBersama: false },
    { tanggal: '2026-05-15', nama: 'Cuti Bersama Kenaikan Yesus Kristus', cutiBersama: true },
    { tanggal: '2026-05-27', nama: 'Iduladha 1447 H', cutiBersama: false },
    { tanggal: '2026-05-28', nama: 'Cuti Bersama Iduladha', cutiBersama: true },
    { tanggal: '2026-05-31', nama: 'Hari Raya Waisak', cutiBersama: false },
    { tanggal: '2026-06-01', nama: 'Hari Lahir Pancasila', cutiBersama: false },
    { tanggal: '2026-06-16', nama: 'Tahun Baru Islam 1448 H', cutiBersama: false },
    { tanggal: '2026-08-17', nama: 'Hari Kemerdekaan RI', cutiBersama: false },
    { tanggal: '2026-08-25', nama: 'Maulid Nabi Muhammad SAW', cutiBersama: false },
    { tanggal: '2026-12-24', nama: 'Cuti Bersama Natal', cutiBersama: true },
    { tanggal: '2026-12-25', nama: 'Hari Raya Natal', cutiBersama: false },
  ],
  2027: [
    { tanggal: '2027-01-01', nama: 'Tahun Baru Masehi', cutiBersama: false },
    { tanggal: '2027-01-05', nama: 'Isra Mikraj', cutiBersama: false },
    { tanggal: '2027-02-06', nama: 'Tahun Baru Imlek 2578', cutiBersama: false },
    { tanggal: '2027-03-08', nama: 'Cuti Bersama Nyepi', cutiBersama: true },
    { tanggal: '2027-03-09', nama: 'Hari Suci Nyepi', cutiBersama: false },
    { tanggal: '2027-03-10', nama: 'Idulfitri 1448 H', cutiBersama: false },
    { tanggal: '2027-03-11', nama: 'Idulfitri 1448 H', cutiBersama: false },
    { tanggal: '2027-03-12', nama: 'Cuti Bersama Idulfitri', cutiBersama: true },
    { tanggal: '2027-03-26', nama: 'Wafat Yesus Kristus', cutiBersama: false },
    { tanggal: '2027-03-28', nama: 'Paskah', cutiBersama: false },
    { tanggal: '2027-05-01', nama: 'Hari Buruh Internasional', cutiBersama: false },
    { tanggal: '2027-05-06', nama: 'Kenaikan Yesus Kristus', cutiBersama: false },
    { tanggal: '2027-05-07', nama: 'Cuti Bersama Kenaikan Yesus Kristus', cutiBersama: true },
    { tanggal: '2027-05-16', nama: 'Iduladha 1448 H', cutiBersama: false },
    { tanggal: '2027-05-20', nama: 'Hari Raya Waisak', cutiBersama: false },
    { tanggal: '2027-06-01', nama: 'Hari Lahir Pancasila', cutiBersama: false },
    { tanggal: '2027-06-06', nama: 'Tahun Baru Islam 1449 H', cutiBersama: false },
    { tanggal: '2027-08-14', nama: 'Maulid Nabi Muhammad SAW', cutiBersama: false },
    { tanggal: '2027-08-17', nama: 'Hari Kemerdekaan RI', cutiBersama: false },
    { tanggal: '2027-12-24', nama: 'Cuti Bersama Natal', cutiBersama: true },
    { tanggal: '2027-12-25', nama: 'Hari Raya Natal', cutiBersama: false },
  ],
};

export function punyaPresetTahun(tahun) {
  return Boolean(PRESET_LIBUR[Number(tahun)]);
}

/**
 * Mengembalikan daftar libur nasional untuk tahun tertentu.
 * Untuk tahun di luar preset 2025-2027, otomatis mengisi libur tanggal tetap nasional
 * dan user bisa menambah libur keagamaan/SKB lewat tombol tambah manual.
 */
export function daftarLiburPreset(tahun) {
  const y = Number(tahun);
  if (PRESET_LIBUR[y]) {
    return PRESET_LIBUR[y].map((item) => ({ ...item, sumber: 'preset' }));
  }
  return [
    { tanggal: `${y}-01-01`, nama: 'Tahun Baru Masehi', cutiBersama: false, sumber: 'preset' },
    { tanggal: `${y}-05-01`, nama: 'Hari Buruh Internasional', cutiBersama: false, sumber: 'preset' },
    { tanggal: `${y}-06-01`, nama: 'Hari Lahir Pancasila', cutiBersama: false, sumber: 'preset' },
    { tanggal: `${y}-08-17`, nama: 'Hari Kemerdekaan RI', cutiBersama: false, sumber: 'preset' },
    { tanggal: `${y}-12-25`, nama: 'Hari Raya Natal', cutiBersama: false, sumber: 'preset' },
  ];
}
