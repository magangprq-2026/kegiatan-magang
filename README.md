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


## Bot Telegram (notifikasi Mentor & Admin)
Setiap kali anak magang mengirim kegiatan, **mentor** dan **semua admin** yang sudah menghubungkan Telegram menerima pesan berisi
rincian kegiatan (sama seperti di dashboard) beserta foto/video dokumentasinya. Pesan untuk mentor punya tombol
**Setujui**, **Tolak**, dan **Beri / ubah catatan**. Admin hanya memantau (termasuk keputusan mentor).

1. Di Telegram buka **@BotFather** → `/newbot` → salin **token** dan **username** bot (berakhiran `bot`).
2. Di Vercel → Settings → Environment Variables, isi:
   - `TELEGRAM_BOT_TOKEN` = token dari BotFather
   - `TELEGRAM_BOT_USERNAME` = username bot **tanpa @**
   - `TELEGRAM_WEBHOOK_SECRET` = teks acak (huruf, angka, `_`, `-`; 20–60 karakter)
   lalu **Redeploy**.
3. Masuk sebagai **Admin** → klik nama/foto di pojok kanan atas → **Aktifkan / perbarui bot** (sekali saja; jalankan lagi bila domain berubah).
4. Setiap mentor/admin: klik nama/foto → **Hubungkan Telegram** → **Buka Telegram** → tekan **Start**.
   (Atau kirim `/start KODE` ke bot. Kode berlaku 10 menit.)
5. Catatan mentor lewat Telegram: tekan **Beri / ubah catatan**, lalu **balas (reply)** pesan yang muncul.

Tidak ada tabel baru: data tautan disimpan di tabel `docs` (koleksi `tg` dan `tgcode`) dan tidak pernah dikirim ke browser.

### Buka dashboard dari Telegram tanpa login
Setelah akun Mentor/Admin terhubung ke bot, ada tombol menu **📊 Dashboard** di chat bot (di samping kolom ketik), perintah `/dashboard`,
dan tombol **Buka Dashboard** di pesan kegiatan. Menekannya langsung membuka dashboard dalam keadaan sudah masuk, tanpa username/sandi.

- Keamanan: Telegram menandatangani identitas pengguna (`initData`, HMAC dengan token bot). Server memverifikasinya (maks. 24 jam) lalu
  mencocokkannya dengan akun yang sudah dihubungkan. Tidak ada token/sandi di URL, jadi tautan tidak bisa dibagikan atau dipakai orang lain.
- Pasang sekali: Admin klik **Aktifkan / perbarui bot** lagi (memasang tombol menu dan menyimpan alamat situs). Opsional: isi `APP_URL`
  (mis. `https://magang.contoh.com`) di Environment Variables bila memakai domain sendiri.
- Berjalan di aplikasi Telegram (HP & desktop). Telegram Web di browser belum didukung karena dashboard melarang ditampilkan dalam iframe.

