/**
 * Satu-satunya file Apps Script untuk aplikasi web.
 * Hapus file .gs lain di project, tempel isi ini, lalu Deploy → New version.
 * Cek: buka URL /exec?key=GAS_KEY — harus {"version":11}.
 */

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

const MODEL_GEMINI = [
  "gemini-3.8-flash",
  "gemini-3.7-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash",
  "gemini-flash-latest",
  "gemini-3.5-flash-lite",
];

const LABEL_RINGKASAN = "Ringkasan per kategori";
const POLA_SHEET = "Pola";
const POLA_CACHE = "pola_v1";

const KATEGORI = {
  "Kebutuhan": ["kebutuhan", "butuh", "keb"],
  "Keinginan": ["keinginan", "ingin", "kei"],
  "Utang/Cicilan": ["utang", "cicilan", "utg"],
  "Tabungan & Investasi": ["tabungan", "investasi", "tab"],
  "Ibadah/Sedekah": ["ibadah", "sedekah", "ibd"],
};

const KATA_KUNCI = {
  "Utang/Cicilan": ["cicilan", "kpr", "kredit", "angsuran", "pinjaman", "paylater", "utang"],
  "Ibadah/Sedekah": ["zakat", "infaq", "infak", "sedekah", "donasi", "wakaf", "masjid", "kajian"],
  "Tabungan & Investasi": ["tabung", "tabungan", "investasi", "reksadana", "saham", "emas", "deposito"],
  "Kebutuhan": [
    "beras", "sabun", "listrik", "token", "air", "gas", "telur", "minyak", "gula", "susu",
    "bensin", "pulsa", "obat", "sewa", "kontrakan", "sayur", "ayam", "ikan", "detergen",
    "sembako", "popok",
  ],
  "Keinginan": ["kopi", "jajan", "nonton", "game", "netflix", "spotify", "boba"],
};

function prop_(nama) {
  const nilai = PropertiesService.getScriptProperties().getProperty(nama);
  if (!nilai) throw new Error("Script Property " + nama + " belum diisi.");
  return nilai;
}

function denganKunci_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  if (!e || !e.parameter || e.parameter.key !== prop_("GAS_KEY")) {
    return jsonOut_({ error: "forbidden" });
  }
  if (e.parameter.action === "laporan" && e.parameter.bulan) {
    try {
      return jsonOut_(laporanUntukWebsite_(e.parameter.bulan));
    } catch (err) {
      return jsonOut_({ error: String(err.message || err) });
    }
  }
  return jsonOut_({
    ok: true,
    bridge: "website",
    version: 11,
    hint: "doPost aktif. Auth Supabase; data Excel via GAS. Support notify + analisis_anggaran.",
  });
}

function doPost(e) {
  if (!e || !e.parameter || e.parameter.key !== prop_("GAS_KEY")) {
    return jsonOut_({ error: "forbidden" });
  }

  let body = {};
  try {
    body = e.postData && e.postData.contents ? JSON.parse(e.postData.contents) : {};
  } catch (err) {
    return jsonOut_({ error: "Body JSON tidak valid" });
  }

  if (body.action || (body.data && body.mimeType)) {
    return handleWebsiteRequest_(body);
  }

  return jsonOut_({
    error: "Aksi tidak dikenal. Kirim action=ping|scan|simpan|laporan|hapus|ubah|notify|analisis_anggaran.",
  });
}

function handleWebsiteRequest_(body) {
  if (!body || typeof body !== "object") {
    return jsonOut_({ error: "Body kosong" });
  }

  if (body.action === "ping") {
    return jsonOut_({ ok: true, bridge: "website", version: 11 });
  }

  if (body.action === "scan" || (body.data && body.mimeType)) {
    try {
      return jsonOut_(scanUntukWebsite_(body));
    } catch (err) {
      return jsonOut_({ error: String(err.message || err) });
    }
  }

  if (body.action === "simpan" && Array.isArray(body.items)) {
    try {
      const items = body.items.map(normalisasiItemWebsite_);
      const hasil = denganKunci_(() => {
        const simpan = simpan_(items);
        catatPola_(items);
        return simpan;
      });
      return jsonOut_({ ok: true, bulan: hasil.bulan, total: hasil.total, bridge: "website" });
    } catch (err) {
      return jsonOut_({ error: String(err.message || err) });
    }
  }

  if (body.action === "laporan" && body.bulan) {
    try {
      return jsonOut_(laporanUntukWebsite_(body.bulan));
    } catch (err) {
      return jsonOut_({ error: String(err.message || err) });
    }
  }

  if (body.action === "hapus" && body.bulan && body.row) {
    try {
      return jsonOut_(hapusBarisWebsite_(body.bulan, Number(body.row)));
    } catch (err) {
      return jsonOut_({ error: String(err.message || err) });
    }
  }

  if (body.action === "ubah" && body.bulan && body.row) {
    try {
      return jsonOut_(ubahBarisWebsite_(body.bulan, Number(body.row), body));
    } catch (err) {
      return jsonOut_({ error: String(err.message || err) });
    }
  }

  if (body.action === "notify") {
    try {
      return jsonOut_(notifyPasanganWebsite_(body));
    } catch (err) {
      return jsonOut_({ error: String(err.message || err) });
    }
  }

  if (body.action === "analisis_anggaran") {
    try {
      return jsonOut_(analisisAnggaranWebsite_(body));
    } catch (err) {
      return jsonOut_({ error: String(err.message || err) });
    }
  }

  return jsonOut_({ error: "Aksi tidak dikenal: " + (body.action || "(kosong)") });
}

function notifyPasanganWebsite_(body) {
  const toEmail = String(body.toEmail || "").trim();
  if (!toEmail || toEmail.indexOf("@") < 0) {
    throw new Error("toEmail pasangan tidak valid");
  }

  const subject = String(body.subject || "Catatan pengeluaran baru");
  const bodyText = String(body.body || "Pasangan baru saja mencatat pengeluaran.");

  GmailApp.sendEmail(toEmail, subject, bodyText, {
    name: "Catat Pengeluaran Rumah",
    replyTo: String(body.fromEmail || ""),
  });

  return { ok: true, emailed: toEmail, bridge: "website" };
}

function batasiKata_(teks, maks) {
  const kata = String(teks || "").trim().split(/\s+/).filter(Boolean);
  if (kata.length <= maks) return kata.join(" ");
  return kata.slice(0, maks).join(" ");
}

function geminiTeks_(prompt) {
  const payload = JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
  });

  let pesanTerakhir = "";
  for (let m = 0; m < MODEL_GEMINI.length; m++) {
    const model = MODEL_GEMINI[m];
    for (let coba = 1; coba <= 2; coba++) {
      const res = UrlFetchApp.fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent",
        {
          method: "post",
          contentType: "application/json",
          headers: { "x-goog-api-key": prop_("GEMINI_API_KEY") },
          payload: payload,
          muteHttpExceptions: true,
        }
      );

      const kode = res.getResponseCode();
      const json = JSON.parse(res.getContentText());
      if (json.error) {
        pesanTerakhir = json.error.message;
        const sibuk = kode === 429 || kode === 503 || kode === 500 ||
          json.error.status === "UNAVAILABLE" || json.error.status === "RESOURCE_EXHAUSTED";
        const modelDitolak = kode === 404 || /no longer available|not found|not enabled|not supported/i.test(pesanTerakhir);
        if (sibuk) {
          Utilities.sleep(3000 * coba);
          continue;
        }
        if (modelDitolak) break;
        throw new Error("Gemini: " + pesanTerakhir);
      }

      const kandidat = (json.candidates || [])[0];
      const bagian = kandidat && kandidat.content && kandidat.content.parts;
      if (!bagian || !bagian[0] || !bagian[0].text) {
        throw new Error("Gemini tidak memberi jawaban analisis.");
      }
      return JSON.parse(bagian[0].text);
    }
  }

  throw new Error("Gemini sedang sibuk, coba lagi beberapa menit lagi. (" + pesanTerakhir + ")");
}

function analisisAnggaranWebsite_(body) {
  const payload = body && body.payload;
  if (!payload || typeof payload !== "object") {
    throw new Error("Payload analisis anggaran kosong");
  }
  if (!payload.periode || !(Number(payload.pendapatan) > 0)) {
    throw new Error("Periode dan pendapatan wajib ada di payload analisis");
  }

  const prompt =
    "Anda Perencana Keuangan Keluarga. Pakai HANYA angka dan ringkasan pada JSON ini. " +
    "Jangan menghitung ulang total dari transaksi mentah; angka sudah diagregasi aplikasi.\n" +
    "JSON agregat:\n" + JSON.stringify(payload) + "\n" +
    "Balas HANYA JSON dengan kunci:\n" +
    "{\n" +
    '  "skor_kesehatan": number 0-100,\n' +
    '  "status_rasio": string,\n' +
    '  "diagnosa_kebocoran": string[],\n' +
    '  "simulasi_pemangkasan": object kategori -> rupiah bulat yang disarankan dipangkas,\n' +
    '  "rencana_aksi_bulan_depan": string[3],\n' +
    '  "memori_ringkas": string padat maksimal 150 kata berisi Status Tren Utama, Pos Kritis/Bocor, dan 1 Target Evaluasi Bulan Depan\n' +
    "}\n" +
    "Aturan:\n" +
    "- skor dan status harus konsisten dengan sisa_cashflow, rasio kategori, utang, dan kewajiban sinking fund.\n" +
    "- bandingkan sisa_cashflow dengan kewajiban_bulanan (target_utama_per_bulan + sinking_fund_per_bulan = total_kewajiban_bulanan) dan sebutkan angka pasti sisa_uang_aman yang benar-benar bebas dipakai atau ditabung bulan ini.\n" +
    "- simulasi_pemangkasan memakai Rupiah pasti, bukan persen saja.\n" +
    "- rencana_aksi_bulan_depan tepat 3 langkah konkret.\n" +
    "- manfaatkan memori_bulan_lalu jika ada, tanpa mengarang riwayat lain.\n" +
    "- jika catatan_khusus ada, perlakukan sebagai anomali bulan ini.";

  const hasil = geminiTeks_(prompt) || {};
  const diagnosa = Array.isArray(hasil.diagnosa_kebocoran)
    ? hasil.diagnosa_kebocoran.map((x) => String(x))
    : [String(hasil.diagnosa_kebocoran || "")].filter(Boolean);
  const aksi = Array.isArray(hasil.rencana_aksi_bulan_depan)
    ? hasil.rencana_aksi_bulan_depan.map((x) => String(x)).slice(0, 3)
    : [];
  const potong = {};
  const sumberPotong = hasil.simulasi_pemangkasan && typeof hasil.simulasi_pemangkasan === "object"
    ? hasil.simulasi_pemangkasan
    : {};
  Object.keys(sumberPotong).forEach((kat) => {
    potong[kat] = Math.max(0, Math.round(Number(sumberPotong[kat]) || 0));
  });

  return {
    ok: true,
    bridge: "website",
    hasil: {
      skor_kesehatan: Math.max(0, Math.min(100, Math.round(Number(hasil.skor_kesehatan) || 0))),
      status_rasio: String(hasil.status_rasio || hasil.status || "").trim(),
      diagnosa_kebocoran: diagnosa,
      simulasi_pemangkasan: potong,
      rencana_aksi_bulan_depan: aksi,
      memori_ringkas: batasiKata_(hasil.memori_ringkas || "", 150),
    },
  };
}

function gemini_(bytes, mime, namaFile) {
  const berkas = namaFile ? " Nama berkas: " + namaFile + "." : "";
  const prompt =
    "Anda petugas pencatat pengeluaran rumah tangga. " +
    "Berkas bisa foto struk, bukti transfer, atau PDF mutasi rekening/pocket (termasuk Jago Main Pocket)." +
    berkas +
    " Balas HANYA JSON:\n" +
    '{"nama": string atau null, "total": number atau null, "tanggal": "YYYY-MM-DD HH:mm" atau null, "kategori": string atau null, "bukan_struk": boolean, "items": array}\n' +
    "Struk atau bukti SATU transaksi:\n" +
    "- isi nama, total, tanggal, kategori. items boleh array kosong.\n" +
    "- nama: toko/merchant atau penerima, singkat, maks 5 kata.\n" +
    "- total: rupiah bulat, jumlah akhir yang keluar (setelah diskon, termasuk biaya admin).\n" +
    "PDF mutasi / banyak transaksi:\n" +
    "- bukan_struk tetap false selama ada transaksi uang.\n" +
    "- items: satu objek per UANG KELUAR / debet saja. Abaikan uang masuk, top up, saldo, bunga, dan ringkasan.\n" +
    '- tiap item: {"nama": string, "total": number, "tanggal": "YYYY-MM-DD HH:mm" atau null, "kategori": string atau null}.\n' +
    "- total tiap item angka bulat positif. Jangan taruh saldo akhir di total.\n" +
    "- kategori: salah satu dari " + Object.keys(KATEGORI).join(", ") + ", atau null kalau ragu.\n" +
    "- bukan_struk: true hanya jika bukan struk, bukti bayar, maupun mutasi rekening.\n" +
    "- Jika merchant/penerima ada di keputusan yang sudah dipelajari, pakai kategori itu." +
    teksPolaUntukPrompt_();

  const payload = JSON.stringify({
    contents: [{ parts: [
      { inline_data: { mime_type: mime, data: Utilities.base64Encode(bytes) } },
      { text: prompt },
    ] }],
    generationConfig: { responseMimeType: "application/json", temperature: 0 },
  });

  let pesanTerakhir = "";
  for (let m = 0; m < MODEL_GEMINI.length; m++) {
    const model = MODEL_GEMINI[m];
    for (let coba = 1; coba <= 2; coba++) {
      const res = UrlFetchApp.fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent",
        {
          method: "post",
          contentType: "application/json",
          headers: { "x-goog-api-key": prop_("GEMINI_API_KEY") },
          payload: payload,
          muteHttpExceptions: true,
        }
      );

      const kode = res.getResponseCode();
      const json = JSON.parse(res.getContentText());
      if (json.error) {
        pesanTerakhir = json.error.message;
        const sibuk = kode === 429 || kode === 503 || kode === 500 ||
          json.error.status === "UNAVAILABLE" || json.error.status === "RESOURCE_EXHAUSTED";
        const modelDitolak = kode === 404 || /no longer available|not found|not enabled|not supported/i.test(pesanTerakhir);
        if (sibuk) {
          Utilities.sleep(3000 * coba);
          continue;
        }
        if (modelDitolak) break;
        throw new Error("Gemini: " + pesanTerakhir);
      }

      const kandidat = (json.candidates || [])[0];
      const bagian = kandidat && kandidat.content && kandidat.content.parts;
      if (!bagian || !bagian[0] || !bagian[0].text) {
        throw new Error("Gemini tidak memberi jawaban. Coba kirim ulang berkasnya.");
      }
      return JSON.parse(bagian[0].text);
    }
  }

  throw new Error("Gemini sedang sibuk, coba kirim ulang beberapa menit lagi. (" + pesanTerakhir + ")");
}

function bacaHasilGemini_(bytes, mime, namaFile) {
  const baca = gemini_(bytes, mime, namaFile);
  const daftar = Array.isArray(baca && baca.items) ? baca.items : [];
  const items = [];
  for (let i = 0; i < daftar.length; i++) {
    const item = itemScan_(daftar[i]);
    if (item) items.push(item);
  }
  if (!items.length) {
    const satu = itemScan_({
      nama: baca && baca.nama,
      total: baca && baca.total,
      tanggal: baca && baca.tanggal,
      kategori: baca && baca.kategori,
    });
    if (satu && !(baca && baca.bukan_struk)) items.push(satu);
  }
  if (!items.length) {
    const jenis = String(mime).indexOf("pdf") >= 0 || /\.pdf$/i.test(namaFile || "") ? "PDF" : "foto";
    throw new Error(
      "Nominal tidak terbaca dari " + jenis +
      ". Mutasi perlu baris uang keluar; struk perlu nominal yang jelas, atau ketik manual."
    );
  }
  return items;
}

function scanUntukWebsite_(body) {
  let mime = body.mimeType || "";
  const namaFile = String(body.filename || "");
  if ((!mime || mime === "application/octet-stream") && /\.pdf$/i.test(namaFile)) {
    mime = "application/pdf";
  }
  if (!mime) mime = "image/jpeg";

  const b64 = String(body.data || "").replace(/^data:[^;]+;base64,/, "");
  if (!b64) throw new Error("data base64 kosong");

  const items = bacaHasilGemini_(Utilities.base64Decode(b64), mime, namaFile);
  if (items.length === 1) return items[0];
  return { items: items, bukan_struk: false };
}

function itemScan_(raw) {
  if (!raw || typeof raw !== "object") return null;
  const nama = raw.nama || raw.keterangan || "Struk";
  const total = Math.round(Number(raw.total != null ? raw.total : raw.harga));
  if (!(total > 0)) return null;

  const dariGemini = KATEGORI[raw.kategori] ? raw.kategori : null;
  const dariPola = kategoriDariPola_(nama);
  const kategori = dariPola.pasti || dariGemini || tebakKategori_(nama) || dariPola.mirip || null;
  let tanggal = raw.tanggal || null;
  if (tanggal && !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(String(tanggal))) tanggal = null;

  return {
    nama: nama,
    total: total,
    harga: total,
    tanggal: tanggal,
    kategori: kategori,
    dari_pola: Boolean(dariPola.pasti || (!dariGemini && dariPola.mirip)),
    bukan_struk: false,
  };
}

function normalkanKunciPola_(nama) {
  return String(nama || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sheetPola_(ss) {
  const doc = ss || SpreadsheetApp.openById(prop_("SPREADSHEET_ID"));
  let sheet = doc.getSheetByName(POLA_SHEET);
  if (!sheet) {
    sheet = doc.insertSheet(POLA_SHEET);
    sheet.getRange(1, 1, 1, 5).setValues([["kunci", "nama", "kategori", "jumlah", "terakhir"]]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function bacaPola_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get(POLA_CACHE);
  if (hit) {
    try {
      const daftar = JSON.parse(hit);
      if (Array.isArray(daftar)) return daftar;
    } catch (err) {
      /* cache rusak */
    }
  }

  const values = sheetPola_().getDataRange().getValues();
  const daftar = [];
  for (let i = 1; i < values.length; i++) {
    const kunci = normalkanKunciPola_(values[i][0] || values[i][1]);
    const kategori = String(values[i][2] || "");
    if (kunci.length < 3 || !KATEGORI[kategori]) continue;
    daftar.push({
      kunci: kunci,
      nama: String(values[i][1] || kunci),
      kategori: kategori,
      jumlah: Number(values[i][3]) || 1,
    });
  }
  cache.put(POLA_CACHE, JSON.stringify(daftar), 300);
  return daftar;
}

function kategoriDariPola_(nama) {
  const kunci = normalkanKunciPola_(nama);
  const kosong = { pasti: null, mirip: null };
  if (kunci.length < 3) return kosong;

  let daftar = [];
  try {
    daftar = bacaPola_();
  } catch (err) {
    return kosong;
  }

  const pasti = daftar.find((p) => p.kunci === kunci);
  if (pasti) return { pasti: pasti.kategori, mirip: null };

  let mirip = null;
  for (let i = 0; i < daftar.length; i++) {
    const pola = daftar[i];
    if (pola.kunci.length < 6) continue;
    if (kunci.indexOf(pola.kunci) < 0 && pola.kunci.indexOf(kunci) < 0) continue;
    if (!mirip || pola.jumlah > mirip.jumlah || (pola.jumlah === mirip.jumlah && pola.kunci.length > mirip.kunci.length)) {
      mirip = pola;
    }
  }
  return { pasti: null, mirip: mirip ? mirip.kategori : null };
}

function teksPolaUntukPrompt_() {
  try {
    const daftar = bacaPola_().slice().sort((a, b) => b.jumlah - a.jumlah).slice(0, 40);
    if (!daftar.length) return "";
    return (
      "\nKeputusan rumah tangga yang sudah dipelajari. Jika merchant/penerima sama, pakai kategori ini:\n" +
      daftar.map((p) => "- " + p.nama + " → " + p.kategori).join("\n")
    );
  } catch (err) {
    return "";
  }
}

function catatPola_(items, ss) {
  try {
    const sheet = sheetPola_(ss);
    const values = sheet.getDataRange().getValues();
    const baris = {};
    for (let i = 1; i < values.length; i++) {
      const kunci = normalkanKunciPola_(values[i][0] || values[i][1]);
      if (kunci) baris[kunci] = i + 1;
    }

    const sekarang = new Date();
    items.forEach((item) => {
      const kunci = normalkanKunciPola_(item.nama);
      if (kunci.length < 3 || !KATEGORI[item.kategori]) return;
      const ada = baris[kunci];
      if (ada) {
        const jumlah = (Number(values[ada - 1][3]) || 0) + 1;
        sheet.getRange(ada, 1, 1, 5).setValues([[kunci, item.nama, item.kategori, jumlah, sekarang]]);
        values[ada - 1][3] = jumlah;
      } else {
        sheet.appendRow([kunci, item.nama, item.kategori, 1, sekarang]);
        baris[kunci] = sheet.getLastRow();
      }
    });
    CacheService.getScriptCache().remove(POLA_CACHE);
  } catch (err) {
    console.error(err);
  }
}

function cariKategori_(teks) {
  const t = teks.toLowerCase().trim();
  return Object.keys(KATEGORI).find((kat) => kat.toLowerCase() === t || KATEGORI[kat].indexOf(t) !== -1) || null;
}

function tebakKategori_(nama) {
  const kata = nama.toLowerCase().split(/[^a-z0-9]+/);
  return Object.keys(KATA_KUNCI).find((kat) => KATA_KUNCI[kat].some((k) => kata.indexOf(k) !== -1)) || null;
}

function normalisasiItemWebsite_(raw) {
  const nama = raw.nama || "Struk";
  const harga = Math.round(Number(raw.harga != null ? raw.harga : raw.total));
  if (!(harga > 0)) throw new Error('Item "' + nama + '" harga tidak valid');

  let kategori = raw.kategori || null;
  if (kategori && !KATEGORI[kategori]) kategori = cariKategori_(String(kategori));
  if (!kategori) kategori = tebakKategori_(nama);
  if (!kategori) throw new Error('Item "' + nama + '" belum punya kategori');

  let tanggal = null;
  if (raw.tanggal) {
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(String(raw.tanggal))) {
      tanggal = new Date(String(raw.tanggal).replace(" ", "T") + ":00+07:00");
    } else {
      tanggal = new Date(raw.tanggal);
    }
    if (isNaN(tanggal.getTime())) tanggal = null;
  }

  return { nama: nama, harga: harga, kategori: kategori, tanggal: tanggal };
}

function simpan_(items) {
  const ss = SpreadsheetApp.openById(prop_("SPREADSHEET_ID"));
  const sekarang = new Date();
  const sheet = sheetBulan_(ss, sekarang);
  const awal = barisRingkasan_(sheet);
  sheet.insertRowsBefore(awal, items.length);
  sheet.getRange(awal, 1, items.length, 4)
    .setValues(items.map((i) => [i.tanggal || sekarang, i.nama, i.harga, i.kategori]));
  sheet.getRange(awal, 1, items.length, 1).setNumberFormat("dd/mm/yyyy HH:mm");
  sheet.getRange(awal, 3, items.length, 1).setNumberFormat('"Rp"#,##0');
  const awalRingkasanBaru = awal + items.length;
  tulisRingkasan_(sheet, awalRingkasanBaru);
  SpreadsheetApp.flush();
  const barisTotal = awalRingkasanBaru + Object.keys(KATEGORI).length + 1;
  return { bulan: sheet.getName(), total: sheet.getRange(barisTotal, 3).getValue() };
}

function sheetBulan_(ss, tanggal) {
  const bulan = Number(Utilities.formatDate(tanggal, "Asia/Jakarta", "M"));
  const tahun = Utilities.formatDate(tanggal, "Asia/Jakarta", "yyyy");
  const nama = BULAN[bulan - 1] + " " + tahun;
  let sheet = ss.getSheetByName(nama);
  if (sheet) return sheet;
  sheet = ss.insertSheet(nama, 0);
  sheet.getRange(1, 1, 1, 4)
    .setValues([["Tanggal", "Nama", "Harga", "Kategori"]])
    .setFontWeight("bold")
    .setFontColor("#ffffff")
    .setBackground("#1e3a8a");
  sheet.setFrozenRows(1);
  sheet.setColumnWidth(1, 140);
  sheet.setColumnWidth(2, 200);
  sheet.setColumnWidth(3, 120);
  sheet.setColumnWidth(4, 170);
  tulisRingkasan_(sheet, 2);
  return sheet;
}

function barisRingkasan_(sheet) {
  const kolomA = sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), 1).getValues();
  const idx = kolomA.findIndex((r) => r[0] === LABEL_RINGKASAN);
  if (idx !== -1) return idx + 1;
  const baris = sheet.getLastRow() + 1;
  tulisRingkasan_(sheet, baris);
  return baris;
}

function tulisRingkasan_(sheet, awal) {
  const akhirData = awal - 1;
  const adaData = akhirData >= 2;
  const kolom = (huruf) => huruf + "2:" + huruf + akhirData;
  const isi = [[LABEL_RINGKASAN, "", "", ""]];
  Object.keys(KATEGORI).forEach((kat) => {
    isi.push(["", kat, adaData ? '=SUMIF(' + kolom("D") + ',"' + kat + '",' + kolom("C") + ")" : 0, ""]);
  });
  isi.push(["TOTAL", "", adaData ? "=SUM(" + kolom("C") + ")" : 0, ""]);
  const blok = sheet.getRange(awal, 1, isi.length, 4);
  blok.setValues(isi).setBackground("#f3f4f6").setFontWeight("normal");
  sheet.getRange(awal, 3, isi.length, 1).setNumberFormat('"Rp"#,##0');
  sheet.getRange(awal, 1, 1, 4).setFontWeight("bold");
  sheet.getRange(awal + isi.length - 1, 1, 1, 4).setFontWeight("bold").setBackground("#fde68a");
}

function namaSheetDariBulan_(ym) {
  const m = String(ym || "").match(/^(\d{4})-(\d{2})$/);
  if (!m) throw new Error("Format bulan harus YYYY-MM");
  const tahun = m[1];
  const bulan = Number(m[2]);
  if (bulan < 1 || bulan > 12) throw new Error("Bulan tidak valid");
  return BULAN[bulan - 1] + " " + tahun;
}

function laporanUntukWebsite_(ym) {
  const nama = namaSheetDariBulan_(ym);
  const ss = SpreadsheetApp.openById(prop_("SPREADSHEET_ID"));
  const sheet = ss.getSheetByName(nama);
  if (!sheet) return { ok: true, bulan: nama, items: [], total: 0 };

  const awalRingkas = barisRingkasan_(sheet);
  const items = [];
  let total = 0;
  if (awalRingkas > 2) {
    const values = sheet.getRange(2, 1, awalRingkas - 1, 4).getValues();
    for (let i = 0; i < values.length; i++) {
      const tgl = values[i][0];
      const namaItem = values[i][1];
      const harga = Number(values[i][2]) || 0;
      const kategori = values[i][3];
      if (!namaItem && !harga) continue;

      let tanggalIso = null;
      if (tgl instanceof Date && !isNaN(tgl.getTime())) tanggalIso = tgl.toISOString();
      else if (tgl) {
        const d = new Date(tgl);
        tanggalIso = isNaN(d.getTime()) ? String(tgl) : d.toISOString();
      }
      items.push({
        id: i + 2,
        tanggal: tanggalIso,
        nama: String(namaItem || ""),
        harga: harga,
        kategori: String(kategori || ""),
      });
      total += harga;
    }
  }

  items.reverse();
  return { ok: true, bulan: nama, items: items, total: total };
}

function hapusBarisWebsite_(ym, row) {
  const nama = namaSheetDariBulan_(ym);
  const ss = SpreadsheetApp.openById(prop_("SPREADSHEET_ID"));
  const sheet = ss.getSheetByName(nama);
  if (!sheet) throw new Error("Sheet " + nama + " tidak ada");

  const awalRingkas = barisRingkasan_(sheet);
  if (row < 2 || row >= awalRingkas) throw new Error("Baris " + row + " bukan data transaksi");

  sheet.deleteRow(row);
  const awalBaru = barisRingkasan_(sheet);
  tulisRingkasan_(sheet, awalBaru);
  SpreadsheetApp.flush();
  return { ok: true, bulan: nama, deletedRow: row };
}

function ubahBarisWebsite_(ym, row, raw) {
  const nama = namaSheetDariBulan_(ym);
  const ss = SpreadsheetApp.openById(prop_("SPREADSHEET_ID"));
  const sheet = ss.getSheetByName(nama);
  if (!sheet) throw new Error("Sheet " + nama + " tidak ada");

  const awalRingkas = barisRingkasan_(sheet);
  if (row < 2 || row >= awalRingkas) throw new Error("Baris " + row + " bukan data transaksi");

  const item = normalisasiItemWebsite_(raw);
  const range = sheet.getRange(row, 2, 1, 3);
  const lama = range.getValues()[0];
  range.setValues([[item.nama, item.harga, item.kategori]]);
  if (String(lama[0] || "") !== item.nama || String(lama[2] || "") !== item.kategori) {
    catatPola_([item], ss);
  }
  return { ok: true, bulan: nama, row: row };
}
