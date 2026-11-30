# Dashboard Magang PRQ – Vercel + Neon

## Isi folder
| Berkas | Fungsi |
|---|---|
| `public/index.html` | Tampilan aplikasi (sama seperti aslinya) |
| `public/neon-shim.js` | Penghubung tampilan ke API |
| `api/*.js` | Backend (login, baca/tulis data, unggah file) |
| `lib/*.js` | Aturan akses & koneksi database |
| `schema.sql` | Tabel database (dijalankan sekali di Neon) |
| `src/`, `build.mjs` | Pembuat file unggah foto/video (otomatis saat deploy) |

## Langkah deploy
1. **Neon** (neon.tech): buat Project (region Singapore) → tombol **Connect** → salin *connection string* → buka **SQL Editor**, tempel isi `schema.sql`, klik **Run**.
2. **GitHub**: buat repository baru, unggah semua isi folder ini (jangan unggah `node_modules`).
3. **Vercel**: Add New → Project → pilih repository → Framework Preset: **Other** → buka **Environment Variables**, isi:
   - `DATABASE_URL` = connection string dari Neon
   - `SESSION_SECRET` = teks acak minimal 32 karakter
   lalu **Deploy**.
4. **Vercel Blob** (penyimpanan foto/video): di proyek Vercel buka tab **Storage** → Create → **Blob** → Connect ke proyek → **Redeploy**.
5. Buka alamat situs. Pada pembukaan pertama akan muncul form **Buat Admin**.

## Jalankan lokal (opsional)
```
npm install
npm i -g vercel
vercel link && vercel env pull .env.local
vercel dev
```
