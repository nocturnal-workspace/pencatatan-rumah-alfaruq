/**
 * Ganti function gemini_ yang lama di project Apps Script dengan isi file ini.
 * Jangan biarkan dua function gemini_ — Apps Script akan menolak project dobel.
 *
 * Butuh fungsi di WebsiteBridge.gs: teksPolaUntukPrompt_().
 * MODEL_GEMINI, KATEGORI, dan prop_ tetap dari file bot.
 */

function gemini_(bytes, mime) {
  const prompt =
    "Anda petugas pencatat pengeluaran rumah tangga. " +
    "Ini foto struk belanja atau bukti transfer/pembayaran di Indonesia. Balas HANYA JSON:\n" +
    '{"nama": string, "total": number, "tanggal": "YYYY-MM-DD HH:mm" atau null, "kategori": string atau null, "bukan_struk": boolean}\n' +
    "- nama: nama toko/merchant, atau nama penerima untuk transfer (singkat, maks 5 kata).\n" +
    "- total: jumlah akhir yang dibayar dalam rupiah, angka bulat tanpa titik/koma (setelah diskon, termasuk biaya admin).\n" +
    "- tanggal: tanggal dan jam transaksi yang tertulis di struk.\n" +
    "- kategori: salah satu dari " + Object.keys(KATEGORI).join(", ") + ", atau null kalau ragu.\n" +
    "- bukan_struk: true kalau gambar bukan struk/bukti transaksi.\n" +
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
  for (const model of MODEL_GEMINI) {
    for (let coba = 1; coba <= 2; coba++) {
      const res = UrlFetchApp.fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
          method: "post",
          contentType: "application/json",
          headers: { "x-goog-api-key": prop_("GEMINI_API_KEY") },
          payload: payload,
          muteHttpExceptions: true,
        });

      const kode = res.getResponseCode();
      const json = JSON.parse(res.getContentText());

      if (json.error) {
        pesanTerakhir = json.error.message;
        const sibuk = kode === 429 || kode === 503 || kode === 500 ||
                      json.error.status === "UNAVAILABLE" || json.error.status === "RESOURCE_EXHAUSTED";
        const modelDitolak = kode === 404 || /no longer available|not found|not enabled|not supported/i.test(pesanTerakhir);

        if (sibuk) { Utilities.sleep(3000 * coba); continue; }
        if (modelDitolak) break;
        throw new Error("Gemini: " + pesanTerakhir);
      }

      const kandidat = (json.candidates || [])[0];
      const bagian = kandidat && kandidat.content && kandidat.content.parts;
      if (!bagian || !bagian[0] || !bagian[0].text) throw new Error("Gemini tidak memberi jawaban. Coba kirim ulang fotonya.");
      return JSON.parse(bagian[0].text);
    }
  }

  throw new Error("Gemini sedang sibuk, coba kirim ulang fotonya beberapa menit lagi. (" + pesanTerakhir + ")");
}
