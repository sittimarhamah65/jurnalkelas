# Aplikasi Jurnal Belajar Kelas

Aplikasi web untuk mencatat dan memantau **Jurnal Belajar Kelas** dengan penyimpanan terpusat di **Google Spreadsheet** menggunakan **Google Apps Script (`gas/Code.gs`)** sebagai perantara.

## Fitur Utama

- **Banner Halaman Depan 1920 × 1080 px ([index.html](index.html)):**
  - Menampilkan banner rasio 16:9 (`1920 × 1080 px`) yang gambarnya dapat diganti langsung menggunakan link Google Drive (disimpan di Google Spreadsheet).
- **Halaman Publik ([index.html](index.html)):**
  - Tampilan *read-only* untuk melihat data jurnal kelas, lengkap dengan kolom **Pengisi** (`@username` atau `Tamu`), statistik, filter **Kelas**, **Guru**, **Rentang Tanggal**, serta **Ekspor CSV** dan **Cetak**.
- **Input Jurnal Tanpa Login & Dengan Akun ([admin.html#input-jurnal](admin.html#input-jurnal)):**
  - Pengisi dapat langsung menyimpan jurnal tanpa login (tercatat sebagai `Tamu (Tanpa Login)`), atau login terlebih dahulu agar username pengisi tercatat otomatis pada setiap entri jurnal.
- **Sistem Role (`admin` & `guru`):**
  - **Role `admin`:** Hanya menginput jurnal (tercatat sesuai username-nya) dan **Rubah Password** akun sendiri.
  - **Role `guru`:** Dapat menginput jurnal, **Tambah User Baru** (role `admin` atau `guru`), **Rubah Password**, **Ganti Banner Halaman Depan (1920 × 1080 px)**, serta **Edit & Hapus** data jurnal.
- **Logout Langsung Keluar:**
  - Menekan tombol **Keluar** langsung menghapus sesi dan mengarahkan pengguna keluar ke Halaman Publik (`index.html`).
- **Keamanan Repository GitHub (`.gitignore`):**
  - File `.env.local` (berisi `GOOGLE_SCRIPT_BASE_URL`) dan seluruh file `.gs` (`*.gs`, folder `gas/`) diabaikan oleh Git agar tidak ikut ter-push ke GitHub.

---

## Cara Menghubungkan ke Google Spreadsheet & Menjalankan Aplikasi

1. **Siapkan Google Spreadsheet & Apps Script**
   - Buat Google Spreadsheet baru → buka **Ekstensi** → **Apps Script**.
   - Salin isi `gas/Code.gs` ke editor Apps Script, lalu jalankan fungsi **`setupSheet`** sekali.
   - `setupSheet()` otomatis membuat 3 sheet: `Jurnal`, `Users` (berisi akun awal `guru` dan `admin` sesuai konstanta di `Code.gs`), dan `Pengaturan` (untuk banner).
   - Klik **Terapkan (Deploy)** → **Deployment baru** (atau **Kelola deployment**) → **Aplikasi web** (*Jalankan sebagai*: **Saya**, *Yang memiliki akses*: **Siapa saja**), lalu salin URL Web App.
   - *Catatan:* Setelah masuk pertama kali, segera gunakan menu **Rubah Password Akun** untuk mengganti password awal.
2. **Simpan URL di `.env.local`**
   ```env
   GOOGLE_SCRIPT_BASE_URL=https://script.google.com/macros/s/.../exec
   ```
3. **Jalankan Server Lokal**
   ```bash
   node server.js
   ```
   Buka di browser:
   - Halaman Publik: `http://127.0.0.1:8080/index.html`
   - Input Jurnal, Login, Rubah Password, Tambah User & Ganti Banner: `http://127.0.0.1:8080/admin.html`

## Pengujian

```bash
node tests/app.test.js
```
