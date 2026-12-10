# Cek Deploy GAS (wajib untuk hilangkan Failed to fetch)

Saya sudah tes URL di `.env` Anda: responsnya **HTML login Google**, bukan JSON.  
Artinya Web App **belum publik** (`Anyone`) atau URL `/exec` sudah usang setelah deploy baru.

## Langkah wajib

1. Apps Script → **Deploy → Manage deployments → ✏️**
2. Settings:
   - Execute as: **Me**
   - Who has access: **Anyone** ← ini yang sering salah (Only myself)
3. Version: **New version** → **Deploy**
4. **Copy URL** yang baru (berakhiran `/exec`)
5. Paste ke `.env` → `VITE_GAS_API_URL=...`
6. Restart container:

```bash
cd /home/luthfi123/Documents/workspace
docker compose --profile catat up -d --force-recreate
```

## Tes cepat (harus JSON)

Di browser, buka (ganti key):

`https://script.google.com/macros/s/XXXX/exec?key=GAS_KEY`

Harus muncul teks JSON seperti:

```json
{"ok":true,"bridge":"website","version":3,...}
```

Kalau minta login Google / halaman HTML → access masih salah.

## Catatan

- `mulai()` / Run di editor = bot Telegram, **bukan** tes website.
- Setelah bridge: `doPost` harus memanggil `handleWebsiteRequest_` untuk `action=ping|laporan|simpan|scan|hapus`.
