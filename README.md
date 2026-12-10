# Catat Pengeluaran

Website pribadi (Vue 3 + Vite) untuk Anda & istri. Pemakaian sama bot Telegram: **ketik cepat** atau **foto/PDF struk** → Gemini → **Excel/Sheet**.

## Pembagian peran (penting)

| Layanan | Fungsi |
|---------|--------|
| **Supabase** | **Login saja** (Google OAuth + whitelist 2 email). Bukan tempat menyimpan pengeluaran. |
| **Google Sheet + GAS** | **Sumber data** — `simpan_()` / `gemini_()` yang sama dengan bot Telegram. |
| **GitHub Pages** | Host UI Vue (static). |

## Jawaban singkat

| Pertanyaan | Jawaban |
|------------|---------|
| Vue bisa di GitHub Pages? | **Ya** (static build). |
| Kenapa pakai Supabase? | Supaya **hanya Anda & istri** yang bisa buka web (bukan penyimpanan transaksi). |
| Data ke mana? | **Excel/Sheet** via GAS — sama seperti bot. |
| Secret GAS aman? | `VITE_GAS_SECRET_KEY` ikut bundle frontend. Untuk app pribadi OK. |

## Mapping Telegram → Website

| Dulu (Telegram) | Sekarang (Website) |
|-----------------|--------------------|
| Chat ketik `beras 75000` | Textarea + parser yang sama (`src/utils/parser.js`) |
| Kirim foto/PDF struk | Tombol Scan Struk → **GAS `gemini_()` yang sama** → antrian konfirmasi |
| Jawab “ya / batal” | Tombol ✅ Ya, Simpan / 🗑️ Batal |
| Sheet Excel | **Satu-satunya penyimpanan** — GAS `simpan_()` / baca laporan |
| Siapa yang boleh pakai | Supabase Google login + whitelist 2 email |

Yang **tidak** diganti: parser + Gemini + Sheet. Website = UI + pintu login.

## Sambungkan Gemini + Excel (wajib untuk scan/Sheet)

1. Buka project Apps Script bot Telegram Anda.
2. Tempel isi [`gas/website-bridge.gs`](gas/website-bridge.gs) — **ganti `doPost` lama** dengan versi bridge (fungsi `gemini_` / `simpan_` tetap).
3. **Deploy → New deployment → Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
4. Copy URL `/exec` → `.env`:

```
VITE_GAS_API_URL=https://script.google.com/macros/s/XXXX/exec
VITE_GAS_SECRET_KEY=...   # sama dengan Script Property GAS_KEY
```

5. Restart Docker / `npm run dev`.

Website memanggil:
- `action: "scan"` → `gemini_()` (AI baca struk)
- `action: "simpan"` → `simpan_()` (tulis sheet bulanan seperti bot)

> URL Worker Cloudflare untuk Telegram **bukan** otomatis sama dengan Web App `/exec`. Pakai URL deployment Web App untuk `VITE_GAS_API_URL`.

## Setup lokal / Docker

```bash
cp .env.example .env
# isi URL + anon key Supabase + 2 email Google
```

```bash
# lokal
npm install && npm run dev
# → http://localhost:5173/pencatatan-rumah-alfaruq/

# atau Docker workspace
cd /home/luthfi123/Documents/workspace
docker compose --profile catat up -d
# → http://localhost:3008/pencatatan-rumah-alfaruq/
```

`.env`:

```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_ALLOWED_EMAILS=email.anda@gmail.com,email.istri@gmail.com
VITE_GAS_API_URL=          # opsional, untuk scan struk
VITE_GAS_SECRET_KEY=       # opsional
```

## Supabase (wajib sebelum login)

1. Buat project free di [supabase.com](https://supabase.com).
2. **Authentication → Providers → Google** — aktifkan, isi Client ID/Secret dari Google Cloud.
3. **Authentication → URL Configuration** — Redirect URLs:
   - `http://localhost:3008/pencatatan-rumah-alfaruq/`
   - `http://localhost:5173/pencatatan-rumah-alfaruq/`
   - `https://<user>.github.io/pencatatan-rumah-alfaruq/`
4. SQL Editor → jalankan [`supabase/schema.sql`](supabase/schema.sql) — **ganti 2 email** di fungsi `is_family_member`.
5. Database → Replication → centang tabel `transaksi` (Realtime).
6. Copy Project URL + `anon` key ke `.env`.

Tanpa RLS, data bisa dibaca siapa saja yang punya anon key. **Jangan skip schema.sql.**

## Deploy GitHub Pages (gratis)

1. Repo nama **`pencatatan-rumah-alfaruq`** (sesuai `base` di `vite.config.js`).
2. Settings → Pages → Source: **GitHub Actions**.
3. Secrets repo:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_ALLOWED_EMAILS`
   - `VITE_GAS_API_URL` / `VITE_GAS_SECRET_KEY` (opsional)
4. Push ke `main` → workflow build & publish.
5. Pastikan redirect OAuth Supabase include URL Pages.

## Format input (sama Telegram)

```
beras 75000
kopi 25k kei
reksadana 1,5jt tab
zakat 100rb ibd
```

Singkatan: `keb` / `kei` / `tab` / `ibd`.

## Yang perlu Anda isi sendiri (di luar kode)

1. Kredensial `.env` + secrets GitHub
2. Email asli di `schema.sql` + `VITE_ALLOWED_EMAILS`
3. Endpoint GAS OCR (jika ingin scan struk) — body JSON: `{ key, mimeType, filename, data }`  
   Respons boleh: `{ teks: "..." }` / `{ items: [...] }` / `{ nama, total, kategori }`


## Deploy URL

Repo: https://github.com/nocturnal-workspace/pencatatan-rumah-alfaruq

Pages (setelah Actions sukses):
https://nocturnal-workspace.github.io/pencatatan-rumah-alfaruq/
