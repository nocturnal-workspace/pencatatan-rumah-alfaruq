export const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

export const KATEGORI = {
  "Kebutuhan": ["kebutuhan", "butuh", "keb"],
  "Keinginan": ["keinginan", "ingin", "kei"],
  "Utang/Cicilan": ["utang", "cicilan", "utg"],
  "Tabungan & Investasi": ["tabungan", "investasi", "tab"],
  "Ibadah/Sedekah": ["ibadah", "sedekah", "ibd"],
};

export const KATA_KUNCI = {
  "Utang/Cicilan": ["cicilan", "kpr", "kredit", "angsuran", "pinjaman", "paylater", "utang"],
  "Ibadah/Sedekah": ["zakat", "infaq", "infak", "sedekah", "donasi", "wakaf", "masjid", "kajian"],
  "Tabungan & Investasi": ["tabung", "tabungan", "investasi", "reksadana", "saham", "emas", "deposito"],
  "Kebutuhan": [
    "beras", "sabun", "listrik", "token", "air", "gas", "telur", "minyak", "gula", "susu",
    "bensin", "pulsa", "obat", "sewa", "kontrakan", "sayur", "ayam", "ikan", "detergen",
    "sembako", "popok"
  ],
  "Keinginan": ["kopi", "jajan", "nonton", "game", "netflix", "spotify", "boba"],
};

export function parseHarga(teks) {
  const m = teks.toLowerCase().replace(/^rp\.?/, "").match(/^(\d+(?:[.,]\d+)*)(rb|ribu|k|jt|juta)?$/);
  if (!m) return null;

  const kali = { rb: 1000, ribu: 1000, k: 1000, jt: 1000000, juta: 1000000 }[m[2]];
  const nilai = kali
    ? Number(m[1].replace(",", ".")) * kali
    : Number(m[1].replace(/[.,]/g, ""));
  return Number.isFinite(nilai) ? Math.round(nilai) : null;
}

export function cariKategori(teks) {
  const t = teks.toLowerCase().trim();
  return Object.keys(KATEGORI).find(kat => kat.toLowerCase() === t || KATEGORI[kat].includes(t)) || null;
}

export function tebakKategori(nama) {
  const kata = nama.toLowerCase().split(/[^a-z0-9]+/);
  return Object.keys(KATA_KUNCI).find(kat => KATA_KUNCI[kat].some(k => kata.includes(k))) || null;
}

export function parseBaris(baris, nomor) {
  const kata = baris.trim().split(/\s+/);
  let posisi = -1;
  let harga = null;

  for (let i = kata.length - 1; i >= 1; i--) {
    harga = parseHarga(kata[i]);
    if (harga !== null) {
      posisi = i;
      break;
    }
  }

  if (posisi === -1 || harga <= 0) {
    return { valid: false, error: `Baris ${nomor}: harga tidak ditemukan ("${baris}")` };
  }

  const nama = kata.slice(0, posisi).join(" ");
  const teksKategori = kata.slice(posisi + 1).join(" ");
  const kategori = teksKategori ? cariKategori(teksKategori) : tebakKategori(nama);

  if (!kategori) {
    return {
      valid: false,
      error: teksKategori
        ? `Baris ${nomor}: kategori "${teksKategori}" tidak dikenal.`
        : `Baris ${nomor}: kategori "${nama}" belum bisa ditebak (tambahkan keb/kei/utg/tab/ibd).`
    };
  }

  return { valid: true, nama, harga, kategori };
}

export function parseMultiBaris(teks) {
  return teks
    .split("\n")
    .map(b => b.trim())
    .filter(Boolean)
    .map((baris, idx) => parseBaris(baris, idx + 1));
}

export function formatRupiah(n) {
  return "Rp" + String(n || 0).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
