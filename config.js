/**
 * Konfigurasi Aplikasi Jurnal Belajar Kelas
 * -----------------------------------------
 * Untuk keamanan saat upload ke GitHub, simpan URL Web App Google Apps Script
 * di file `.env.local` (GOOGLE_SCRIPT_BASE_URL) lalu jalankan `node server.js`.
 *
 * Biarkan APPS_SCRIPT_URL kosong ("") di file ini agar URL asli tidak ikut
 * ter-push ke GitHub.
 */
window.JURNAL_CONFIG = {
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbwqQ3Gc0yncLjPI4FbYaNp6jBFZgvbSSd4fp_fLk2pPHqvd0PSj7EBmUYV2OhCSNuyh/exec',
  APP_TITLE: 'Jurnal Belajar Kelas',
  SCHOOL_NAME: 'Sistem Pencatatan KBM Harian',
  DEMO_ADMIN_PIN: 'admin123',
  CLASS_SUGGESTIONS: [
    'X-A', 'X-B', 'X-C',
    'XI-A', 'XI-B', 'XI-C',
    'XII-A', 'XII-B', 'XII-C',
    'X IPA 1', 'X IPS 1', 'XI IPA 1', 'XII IPA 1'
  ]
};
