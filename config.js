/**
 * Konfigurasi Aplikasi Jurnal Belajar Kelas
 * -----------------------------------------
 * Tempelkan URL Web App Google Apps Script Anda di APPS_SCRIPT_URL
 * setelah melakukan Deploy pada file gas/Code.gs.
 *
 * Jika APPS_SCRIPT_URL dibiarkan kosong (""), aplikasi otomatis berjalan
 * dalam Mode Demo Lokal (menggunakan localStorage browser) untuk pratinjau.
 */
window.JURNAL_CONFIG = {
  APPS_SCRIPT_URL: 'https://script.google.com/a/macros/guru.smp.belajar.id/s/AKfycbzyzlJCbEwR_GYZz2vza-8CnOFAXCtZM7rHz3Y70UlqfvZScaRLKIg7blR9oDXyytOW/exec',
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
