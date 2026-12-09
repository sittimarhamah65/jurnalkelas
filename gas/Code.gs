/**
 * Google Apps Script - Perantara Aplikasi Jurnal Belajar Kelas
 * ------------------------------------------------------------
 * Menyimpan dan membaca data Jurnal Belajar Kelas di Google Spreadsheet.
 *
 * Cara pasang singkat:
 * 1. Buka Google Spreadsheet baru -> Ekstensi -> Apps Script.
 * 2. Salin seluruh kode ini ke file Code.gs.
 * 3. Ubah ADMIN_PIN (atau set melalui Script Properties) sesuai kebutuhan.
 * 4. Jalankan fungsi setupSheet() sekali untuk membuat sheet & header.
 * 5. Klik Terapkan (Deploy) -> Deployment baru -> Aplikasi Web (Web App):
 *    - Jalankan sebagai: Saya (Me)
 *    - Yang memiliki akses: Siapa saja (Anyone)
 * 6. Salin URL Aplikasi Web lalu tempel ke config.js (atau Pengaturan di admin.html).
 */

const SHEET_NAME = 'Jurnal';
const DEFAULT_ADMIN_PIN = 'admin123'; // Segera ganti sebelum digunakan di produksi!

const HEADERS = [
  'ID',
  'Tanggal',
  'Hari',
  'Kelas',
  'Nama Guru',
  'Materi',
  'Keterangan',
  'Dibuat Pada',
  'Diperbarui Pada'
];

/**
 * Menambahkan menu khusus di Google Spreadsheet saat file dibuka.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Jurnal Kelas')
    .addItem('Inisialisasi Sheet Jurnal', 'setupSheet')
    .addToUi();
}

/**
 * Membuat sheet "Jurnal" beserta header jika belum ada.
 */
function setupSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#1e3a8a');
    headerRange.setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    sheet.autoResizeColumns(1, HEADERS.length);
  }

  return sheet;
}

/**
 * Mengambil PIN Admin dari Script Properties atau fallback ke DEFAULT_ADMIN_PIN.
 */
function getAdminPin_() {
  const props = PropertiesService.getScriptProperties();
  return props.getProperty('ADMIN_PIN') || DEFAULT_ADMIN_PIN;
}

/**
 * Helper opsional untuk mengubah ADMIN_PIN melalui Script Editor.
 */
function setAdminPin(newPin) {
  if (!newPin || String(newPin).trim().length < 4) {
    throw new Error('PIN Admin minimal 4 karakter.');
  }
  PropertiesService.getScriptProperties().setProperty('ADMIN_PIN', String(newPin).trim());
}

/**
 * Mengambil sheet Jurnal (otomatis inisialisasi bila belum ada).
 */
function getJournalSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet || sheet.getLastRow() === 0) {
    return setupSheet();
  }
  return sheet;
}

/**
 * Membuat response JSON standar untuk Web App.
 */
function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Mengonversi nilai sel tanggal Spreadsheet ke format YYYY-MM-DD.
 */
function formatCellDate_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(value || '').trim();
}

/**
 * Membaca seluruh baris jurnal dari Spreadsheet menjadi array objek.
 */
function readAllEntries_() {
  const sheet = getJournalSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return [];
  }

  const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  const entries = [];

  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const id = String(row[0] || '').trim();
    const tanggal = formatCellDate_(row[1]);
    const hari = String(row[2] || '').trim();
    const kelas = String(row[3] || '').trim();
    const namaGuru = String(row[4] || '').trim();
    const materi = String(row[5] || '').trim();
    const keterangan = String(row[6] || '').trim();
    const createdAt = row[7] ? String(row[7]) : '';
    const updatedAt = row[8] ? String(row[8]) : '';

    if (!id && !kelas && !materi) continue;

    entries.push({
      id: id,
      tanggal: tanggal,
      hari: hari,
      kelas: kelas,
      namaGuru: namaGuru,
      materi: materi,
      keterangan: keterangan,
      createdAt: createdAt,
      updatedAt: updatedAt
    });
  }

  // Urutkan terbaru dulu berdasarkan tanggal lalu createdAt
  entries.sort(function (a, b) {
    if (a.tanggal !== b.tanggal) {
      return b.tanggal.localeCompare(a.tanggal);
    }
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });

  return entries;
}

/**
 * Validasi field input jurnal.
 */
function validateEntry_(data) {
  const tanggal = String(data.tanggal || '').trim();
  const hari = String(data.hari || '').trim();
  const kelas = String(data.kelas || '').trim();
  const namaGuru = String(data.namaGuru || '').trim();
  const materi = String(data.materi || '').trim();
  const keterangan = String(data.keterangan || '').trim();

  if (!kelas) throw new Error('Kelas wajib diisi.');
  if (!namaGuru) throw new Error('Nama guru wajib diisi.');
  if (!materi) throw new Error('Materi pembelajaran wajib diisi.');
  if (!hari) throw new Error('Hari wajib diisi.');
  if (!tanggal) throw new Error('Tanggal wajib diisi.');

  return {
    tanggal: tanggal,
    hari: hari,
    kelas: kelas,
    namaGuru: namaGuru,
    materi: materi,
    keterangan: keterangan
  };
}

/**
 * Endpoint GET: mengambil daftar jurnal atau cek koneksi.
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    const action = params.action || 'list';

    if (action === 'health') {
      const sheet = getJournalSheet_();
      return jsonResponse_({
        ok: true,
        status: 'connected',
        sheetName: sheet.getName(),
        totalRows: Math.max(0, sheet.getLastRow() - 1)
      });
    }

    if (action === 'list') {
      const entries = readAllEntries_();
      return jsonResponse_({
        ok: true,
        data: entries,
        total: entries.length
      });
    }

    return jsonResponse_({
      ok: false,
      error: 'Aksi GET tidak dikenal: ' + action
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err.message || String(err)
    });
  }
}

/**
 * Endpoint POST:
 * - create: terbuka tanpa login agar guru/pengisi jurnal dapat langsung menyimpan data.
 * - verify, update, delete: wajib menyertakan PIN Admin yang valid.
 * Menggunakan text/plain atau application/json pada body JSON agar aman dari CORS preflight browser.
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    if (!e || !e.postData || !e.postData.contents) {
      throw new Error('Payload permintaan kosong.');
    }

    const body = JSON.parse(e.postData.contents);
    const action = String(body.action || '').trim();
    const sheet = getJournalSheet_();
    const nowIso = new Date().toISOString();

    if (action === 'create') {
      const entry = validateEntry_(body.data || {});
      const id = 'JRN-' + Utilities.getUuid().slice(0, 8).toUpperCase();

      sheet.appendRow([
        id,
        entry.tanggal,
        entry.hari,
        entry.kelas,
        entry.namaGuru,
        entry.materi,
        entry.keterangan,
        nowIso,
        nowIso
      ]);

      // Pastikan kolom Tanggal diformat sebagai teks agar tidak bergeser timezone
      const newRow = sheet.getLastRow();
      sheet.getRange(newRow, 2).setNumberFormat('@');
      sheet.getRange(newRow, 2).setValue(entry.tanggal);

      return jsonResponse_({
        ok: true,
        message: 'Jurnal berhasil disimpan ke Spreadsheet.',
        data: Object.assign({ id: id, createdAt: nowIso, updatedAt: nowIso }, entry)
      });
    }

    // Aksi di bawah ini khusus Admin (wajib PIN Admin)
    const adminPin = String(body.adminPin || '').trim();
    if (adminPin !== getAdminPin_()) {
      return jsonResponse_({
        ok: false,
        code: 'UNAUTHORIZED',
        error: 'PIN Admin salah atau tidak valid.'
      });
    }

    if (action === 'verify') {
      return jsonResponse_({
        ok: true,
        message: 'PIN Admin terverifikasi.'
      });
    }

    if (action === 'update') {
      const id = String((body.data && body.data.id) || body.id || '').trim();
      if (!id) throw new Error('ID entri wajib diisi untuk mengubah data.');

      const entry = validateEntry_(body.data || {});
      const rowIndex = findRowById_(sheet, id);
      if (rowIndex === -1) {
        throw new Error('Data jurnal dengan ID ' + id + ' tidak ditemukan.');
      }

      const createdAt = String(sheet.getRange(rowIndex, 8).getValue() || nowIso);
      sheet.getRange(rowIndex, 2).setNumberFormat('@');
      sheet.getRange(rowIndex, 1, 1, HEADERS.length).setValues([[
        id,
        entry.tanggal,
        entry.hari,
        entry.kelas,
        entry.namaGuru,
        entry.materi,
        entry.keterangan,
        createdAt,
        nowIso
      ]]);

      return jsonResponse_({
        ok: true,
        message: 'Data jurnal berhasil diperbarui.',
        data: Object.assign({ id: id, createdAt: createdAt, updatedAt: nowIso }, entry)
      });
    }

    if (action === 'delete') {
      const id = String(body.id || (body.data && body.data.id) || '').trim();
      if (!id) throw new Error('ID entri wajib diisi untuk menghapus data.');

      const rowIndex = findRowById_(sheet, id);
      if (rowIndex === -1) {
        throw new Error('Data jurnal dengan ID ' + id + ' tidak ditemukan.');
      }

      sheet.deleteRow(rowIndex);

      return jsonResponse_({
        ok: true,
        message: 'Data jurnal berhasil dihapus.',
        id: id
      });
    }

    return jsonResponse_({
      ok: false,
      error: 'Aksi POST tidak dikenal: ' + action
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err.message || String(err)
    });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Mencari nomor baris (1-based) berdasarkan ID pada kolom A.
 */
function findRowById_(sheet, id) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return -1;

  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === id) {
      return i + 2;
    }
  }
  return -1;
}
