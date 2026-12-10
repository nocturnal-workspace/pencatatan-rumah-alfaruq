/**
 * ========== CARA PASANG (jangan jalankan mulai() untuk ini) ==========
 *
 * 1. Apps Script → buat file baru: WebsiteBridge.gs
 * 2. Tempel SELURUH isi file gas/website-bridge.gs KE WebsiteBridge.gs
 *    TAPI HAPUS fungsi doPost dan doGet dari file itu dulu
 *    (biar tidak dobel dengan doPost Telegram).
 * 3. Di file bot utama, cari:  function doPost(e) {
 * 4. SISIPKAN blok di bawah ini PERSIS di baris pertama dalam doPost
 *    (sebelum logic Telegram).
 * 5. Deploy → Manage deployments → ikon pensil ✏️
 *    - Execute as: Me
 *    - Who has access: Anyone   ← wajib "Anyone", bukan "Only myself"
 *    - Version: New version
 *    - Deploy
 * 6. Jangan pakai tombol Run / mulai() untuk tes website.
 * 7. Tes dari terminal/browser setelah deploy:
 *    POST body {"action":"ping"} + ?key=GAS_KEY
 *    Harus JSON: {"ok":true,"bridge":"website",...}
 *    Kalau masih "ok" / "dup" → New version belum dipakai URL itu.
 * ====================================================================
 */

// ---- SALIN BLOK INI KE DALAM doPost(e) ANDA, PALING ATAS ----
  // [website] deteksi request dari Vue, jangan jatuh ke alur Telegram
  try {
    if (e && e.postData && e.postData.contents) {
      var __webBody = JSON.parse(e.postData.contents);
      if (__webBody && (__webBody.action || (__webBody.data && __webBody.mimeType))) {
        return handleWebsiteRequest_(__webBody);
      }
    }
  } catch (__webErr) {
    // body bukan JSON website → lanjut Telegram
  }
// ---- HABIS BLOK INI, kode Telegram Anda tetap jalan ----
