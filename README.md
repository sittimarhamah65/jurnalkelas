# Aplikasi Jurnal Belajar Kelas

Aplikasi web untuk mencatat dan memantau **Jurnal Belajar Kelas** dengan penyimpanan terpusat di **Google Spreadsheet** menggunakan **Google Apps Script (`gas/Code.gs`)** sebagai perantara.

## Fitur Utama

- **Input Jurnal Tanpa Login ([admin.html#input-jurnal](admin.html#input-jurnal)):**
  - Guru/pengisi jurnal dapat langsung menginput dan menyimpan data (**Kelas**, **Nama Guru**, **Tanggal**, **Hari**, **Materi**, **Keterangan**) ke Google Spreadsheet tanpa harus login terlebih dahulu.
- **Halaman Publik ([index.html](index.html)):**
  - Tampilan *read-only* untuk melihat data jurnal kelas, ringkasan statistik, pencarian kata kunci, filter **Kelas**, **Guru**, dan rentang **Tanggal**, serta **Ekspor CSV** dan **Cetak**.
- **Login Admin & Dashboard Kelola ([admin.html#login-admin](admin.html#login-admin)):**
  - Login Admin mengarahkan Anda ke **Dashboard Kelola Jurnal** untuk mengedit, menghapus data yang sudah tersimpan, dan mengatur koneksi Google Apps Script.
- **Keamanan Repository GitHub (`.gitignore`):**
  - File `.env.local` (berisi `GOOGLE_SCRIPT_BASE_URL`) dan seluruh file `.gs` (`*.gs`, folder `gas/`) otomatis diabaikan oleh Git agar tidak ikut ter-push ke GitHub.

---

## Struktur File

- `index.html` — Halaman Publik (lihat & filter jurnal).
- `admin.html` — Form Input Jurnal (tanpa login), Login Admin, dan Dashboard Kelola Data Admin.
- `styles.css` — Tata letak responsif dan siap cetak.
- `config.js` — Konfigurasi umum aplikasi (tanpa URL rahasia).
- `app.js` — Logika frontend, validasi, format tanggal Indonesia, dan integrasi API Apps Script.
- `server.js` — Server lokal Node.js yang membaca `.env.local` dan menyajikannya ke `/env-config.js`.
- `.env.local` — Menyimpan `GOOGLE_SCRIPT_BASE_URL` secara lokal (diabaikan Git).
- `.env.example` — Contoh template `.env.local`.
- `gas/Code.gs` — Kode Google Apps Script (diabaikan Git agar tidak ter-push ke GitHub).
- `tests/app.test.js` — Pengujian unit aplikasi dan server.

---

## Cara Menghubungkan ke Google Spreadsheet & Menjalankan Aplikasi

1. **Siapkan Google Spreadsheet & Apps Script**
   - Buat Google Spreadsheet baru → buka **Ekstensi** → **Apps Script**.
   - Salin isi `gas/Code.gs` ke editor Apps Script, ubah `DEFAULT_ADMIN_PIN`, lalu jalankan fungsi `setupSheet` sekali.
   - Klik **Terapkan (Deploy)** → **Deployment baru** → **Aplikasi web** (*Jalankan sebagai*: **Saya**, *Yang memiliki akses*: **Siapa saja**), lalu salin URL Web App.
2. **Simpan URL di `.env.local`**
   - Salin `.env.example` menjadi `.env.local` (jika belum ada) dan isi:
     ```env
     GOOGLE_SCRIPT_BASE_URL=https://script.google.com/macros/s/.../exec
     ```
3. **Jalankan Server Lokal**
   ```bash
   node server.js
   ```
   Lalu buka di browser:
   - Halaman Publik: `http://127.0.0.1:8080/index.html`
   - Input Jurnal & Login Admin: `http://127.0.0.1:8080/admin.html`

## Pengujian

```bash
node tests/app.test.js
```
