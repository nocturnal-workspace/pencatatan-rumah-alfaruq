import { tebakKategori } from '../utils/parser.js';

const BULAN = {
  jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, jun: 6,
  jul: 7, agu: 8, ags: 8, sep: 9, okt: 10, nov: 11, des: 12,
};

function barisBank(teks) {
  return /^(bank\b|bca\b|bri\b|bni\b|btn\b|doku\b|cimb\b|permata\b|ocbc\b|mandiri\b|seabank\b|jenius\b)/i.test(teks)
    || /^\d{8,}$/.test(teks);
}

function angkaKeluar(teks) {
  const mentah = String(teks || '').trim();
  if (!mentah.startsWith('-')) return 0;
  const n = Number(mentah.replace(/[^\d]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function tanggalIso(tgl, jam) {
  const m = String(tgl || '').match(/^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})$/);
  if (!m) return null;
  const bulan = BULAN[m[2].slice(0, 3).toLowerCase()];
  if (!bulan) return null;
  const pecah = String(jam || '').match(/^(\d{2})[.:](\d{2})$/);
  const hh = pecah ? pecah[1] : '00';
  const mm = pecah ? pecah[2] : '00';
  return `${m[3]}-${String(bulan).padStart(2, '0')}-${String(m[1]).padStart(2, '0')} ${hh}:${mm}`;
}

export function susunMutasiJago(items) {
  const teks = items.map((it) => it.str).join('\n');
  const mutasiJago = /kantong utama|pocket transactions|riwayat transaksi jago|main pocket/i.test(teks);
  if (!mutasiJago) return null;

  const titik = items
    .filter((it) => it.str && String(it.str).trim())
    .map((it) => ({
      str: String(it.str).trim(),
      x: it.x != null ? it.x : it.transform[4],
      y: it.y != null ? it.y : it.transform[5],
    }));

  const jangkar = titik
    .filter((it) => it.x < 75 && /^\d{1,2}\s+[A-Za-z]{3,}\s+\d{4}$/.test(it.str))
    .sort((a, b) => b.y - a.y);

  const hasil = [];
  for (let i = 0; i < jangkar.length; i++) {
    const atas = jangkar[i].y + 2;
    const berikut = i + 1 < jangkar.length ? jangkar[i + 1].y + 3 : -Infinity;
    const bawah = Math.max(berikut, jangkar[i].y - 46);
    const blok = titik.filter((it) => it.y <= atas && it.y >= bawah);
    const jam = blok.find((it) => it.x < 75 && /^\d{2}[.:]\d{2}$/.test(it.str));
    const merchant = blok
      .filter((it) => it.x >= 75 && it.x < 175 && !barisBank(it.str))
      .sort((a, b) => b.y - a.y)
      .map((it) => it.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    const catatan = blok
      .filter((it) => it.x >= 270 && it.x < 430)
      .sort((a, b) => b.y - a.y)
      .map((it) => it.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    const jumlah = blok
      .filter((it) => it.x >= 430 && it.x < 520 && angkaKeluar(it.str) > 0)
      .sort((a, b) => b.y - a.y)[0];
    const harga = jumlah ? angkaKeluar(jumlah.str) : 0;
    if (!merchant || !(harga > 0)) continue;
    hasil.push({
      nama: merchant,
      total: harga,
      harga,
      tanggal: tanggalIso(jangkar[i].str, jam && jam.str),
      kategori: tebakKategori(`${catatan} ${merchant}`) || null,
    });
  }

  return hasil;
}
