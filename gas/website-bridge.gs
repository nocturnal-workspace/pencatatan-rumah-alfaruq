/**
 * File: WebsiteBridge.gs
 *
 * Error "Fungsi skrip tidak ditemukan: doPost" = di project tidak ada function doPost.
 * File ini MENYEDIAKAN doPost + doGet. Jangan hapus doPost bot kecuali sudah diganti ini.
 *
 * Jika masih ada doPost di file lain → HAPUS yang lama (dobel = error),
 * atau jangan pakai doPost di file ini dan sisipkan handleWebsiteRequest_ ke doPost lama.
 *
 * Deploy: Manage deployments → ✏️ → Who has access: Anyone → New version → Deploy
 * Lalu update VITE_GAS_API_URL jika URL berubah, restart docker.
 */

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
    version: 6,
    hint: "doPost aktif. Auth Supabase; data Excel via GAS. Support notify.",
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

  // Request dari website Vue
  if (body.action || (body.data && body.mimeType)) {
    return handleWebsiteRequest_(body);
  }

  // Telegram update (bot lama)
  if (body.update_id != null) {
    const cache = CacheService.getScriptCache();
    const kunci = "upd_" + body.update_id;
    if (cache.get(kunci)) return ContentService.createTextOutput("dup");
    cache.put(kunci, "1", 21600);
    if (body.message) balas_(body.message);
    return ContentService.createTextOutput("ok");
  }

  return jsonOut_({
    error: "Bukan aksi website dan bukan update Telegram. Kirim action=ping|scan|simpan|laporan|hapus|notify.",
  });
}

function handleWebsiteRequest_(body) {
  if (!body || typeof body !== "object") {
    return jsonOut_({ error: "Body kosong" });
  }

  if (body.action === "ping") {
    return jsonOut_({ ok: true, bridge: "website", version: 6 });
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

  if (body.action === "notify") {
    try {
      return jsonOut_(notifyPasanganWebsite_(body));
    } catch (err) {
      return jsonOut_({ error: String(err.message || err) });
    }
  }

  return jsonOut_({ error: "Aksi tidak dikenal: " + (body.action || "(kosong)") });
}

/**
 * Kirim email (Gmail akun pemilik GAS) ke pasangan.
 * Opsional: Script Property TELEGRAM_CHAT_ID_PASANGAN + TELEGRAM_BOT_TOKEN → kirim Telegram juga.
 */
function notifyPasanganWebsite_(body) {
  const toEmail = String(body.toEmail || "").trim();
  if (!toEmail || toEmail.indexOf("@") < 0) {
    throw new Error("toEmail pasangan tidak valid");
  }

  const subject = String(body.subject || "Catatan pengeluaran baru");
  const bodyText = String(body.body || "Pasangan baru saja mencatat pengeluaran.");
  const fromLabel = String(body.fromLabel || body.fromEmail || "Pasangan");

  GmailApp.sendEmail(toEmail, subject, bodyText, {
    name: "Catat Pengeluaran Rumah",
    replyTo: String(body.fromEmail || ""),
  });

  let telegram = null;
  const botToken = prop_("TELEGRAM_BOT_TOKEN") || prop_("BOT_TOKEN") || "";
  const chatId = prop_("TELEGRAM_CHAT_ID_PASANGAN") || "";
  if (botToken && chatId) {
    try {
      const teks =
        "📒 " + fromLabel + " mencatat pengeluaran\n" +
        bodyText;
      const url =
        "https://api.telegram.org/bot" + botToken + "/sendMessage";
      UrlFetchApp.fetch(url, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify({
          chat_id: chatId,
          text: teks,
        }),
        muteHttpExceptions: true,
      });
      telegram = { ok: true };
    } catch (err) {
      telegram = { error: String(err.message || err) };
    }
  }

  return {
    ok: true,
    emailed: toEmail,
    telegram: telegram,
    bridge: "website",
  };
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
  if (!sheet) {
    return { ok: true, bulan: nama, items: [], total: 0 };
  }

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
      if (tgl instanceof Date && !isNaN(tgl.getTime())) {
        tanggalIso = tgl.toISOString();
      } else if (tgl) {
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
  if (row < 2 || row >= awalRingkas) {
    throw new Error("Baris " + row + " bukan data transaksi");
  }

  sheet.deleteRow(row);
  const awalBaru = barisRingkasan_(sheet);
  tulisRingkasan_(sheet, awalBaru);
  SpreadsheetApp.flush();
  return { ok: true, bulan: nama, deletedRow: row };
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

  const bytes = Utilities.base64Decode(b64);
  const baca = gemini_(bytes, mime, namaFile);
  const daftar = Array.isArray(baca && baca.items) ? baca.items : [];
  const items = [];
  for (let i = 0; i < daftar.length; i++) {
    const item = itemScan_(daftar[i]);
    if (item) items.push(item);
  }
  if (items.length) {
    return { items: items, bukan_struk: false };
  }

  const total = Math.round(Number(baca && baca.total));
  if (!baca || baca.bukan_struk || !(total > 0)) {
    const jenis = mime.indexOf("pdf") >= 0 || /\.pdf$/i.test(namaFile) ? "PDF" : "foto";
    throw new Error(
      "Nominal tidak terbaca dari " + jenis +
      ". Mutasi perlu baris uang keluar; struk perlu nominal yang jelas, atau ketik manual."
    );
  }

  return itemScan_({
    nama: baca.nama,
    total: total,
    tanggal: baca.tanggal,
    kategori: baca.kategori,
  });
}

function itemScan_(raw) {
  if (!raw || typeof raw !== "object") return null;
  const nama = raw.nama || raw.keterangan || "Struk";
  const total = Math.round(Number(raw.total != null ? raw.total : raw.harga));
  if (!(total > 0)) return null;

  const dariGemini = KATEGORI[raw.kategori] ? raw.kategori : null;
  const dariPola = kategoriDariPola_(nama);
  const kategori = dariPola.pasti || dariGemini || tebakKategori_(nama) || dariPola.mirip || null;

  return {
    nama: nama,
    total: total,
    harga: total,
    tanggal: raw.tanggal || null,
    kategori: kategori,
    dari_pola: Boolean(dariPola.pasti || (!dariGemini && dariPola.mirip)),
    bukan_struk: false,
  };
}

const POLA_SHEET = "Pola";
const POLA_CACHE = "pola_v1";

function normalkanKunciPola_(nama) {
  return String(nama || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sheetPola_() {
  const ss = SpreadsheetApp.openById(prop_("SPREADSHEET_ID"));
  let sheet = ss.getSheetByName(POLA_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(POLA_SHEET);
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
      /* cache rusak, baca sheet */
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

function catatPola_(items) {
  try {
    const sheet = sheetPola_();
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

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
