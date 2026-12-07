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
Setiap kali Peserta Magang mengirim kegiatan, **mentor** dan **semua admin** yang sudah menghubungkan Telegram menerima pesan berisi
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

**Peserta Magang** juga bisa menghubungkan Telegram (klik nama/foto → **Hubungkan Telegram**) dan akan menerima notifikasi:
- ✅ saat kegiatan yang ia kirim berhasil terkirim (menunggu mentor),
- ✅ / ❌ saat mentor menyetujui atau menolak (lewat dashboard maupun lewat tombol di Telegram),
- 💬 saat mentor memberi atau mengubah catatan.

Peserta tidak mendapat tautan masuk tanpa login (`/dashboard` hanya untuk Mentor dan Admin).

Tidak ada tabel baru: data tautan disimpan di tabel `docs` (koleksi `tg` dan `tgcode`) dan tidak pernah dikirim ke browser.

### Buka dashboard dari Telegram (di browser, tanpa login)
Mentor/Admin yang sudah menghubungkan Telegram dapat mengetik `/dashboard` (ada di menu "/" bot) atau menekan tombol **📊 Buka Dashboard**
di pesan kegiatan. Bot membalas tombol **🌐 Buka di Browser**; dashboard terbuka di browser dan langsung masuk tanpa username/sandi.

- Keamanan: tautan berisi token acak 256-bit, **sekali pakai dan berlaku 5 menit**; yang disimpan di database hanya hash-nya.
  Halaman penukaran memakai JavaScript agar pratinjau tautan oleh Telegram tidak menghabiskan token. Jangan teruskan tautan ke orang lain.
- Pasang sekali: Admin klik **Aktifkan / perbarui bot** lagi (menyimpan alamat situs dan menambah perintah `/dashboard`).
  Opsional: isi `APP_URL` (mis. `https://magang.contoh.com`) di Environment Variables bila memakai domain sendiri.
- Telegram dapat membuka tautan di browser internalnya (pengaturan "Open links in in-app browser" di Telegram). Untuk browser biasa,
  matikan opsi itu atau pilih "Buka di browser" dari menu ⋮ pada halaman.

## Keamanan kelola akun (konfirmasi kata sandi Admin)
Menambah, mengubah (peran, mentor, periode, reset sandi), dan menghapus akun mewajibkan Admin memasukkan ulang **kata sandinya** di popup.
Pemeriksaan dilakukan **di server** (`lib/service.js`), jadi tidak bisa dilewati lewat API. Ganti foto profil sendiri tidak memerlukan sandi.
