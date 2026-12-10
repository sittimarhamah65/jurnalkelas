const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const JurnalApp = require('../app.js');
const Server = require('../server.js');

const tests = [];
function test(name, fn) {
  tests.push({ name: name, fn: fn });
}

function createMemoryStorage() {
  const store = {};
  return {
    getItem: function (k) { return (k in store ? store[k] : null); },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; }
  };
}

test('getIndonesianDayName returns accurate day names for YYYY-MM-DD', function () {
  assert.strictEqual(JurnalApp.getIndonesianDayName('2026-12-10'), 'Kamis');
  assert.strictEqual(JurnalApp.getIndonesianDayName('2026-12-14'), 'Senin');
  assert.strictEqual(JurnalApp.getIndonesianDayName('2026-12-13'), 'Minggu');
  assert.strictEqual(JurnalApp.getIndonesianDayName('invalid'), '');
});

test('formatIndonesianDate formats ISO date into Indonesian readable string', function () {
  assert.strictEqual(JurnalApp.formatIndonesianDate('2026-12-10'), '10 Desember 2026');
  assert.strictEqual(JurnalApp.formatIndonesianDate('2026-01-05'), '5 Januari 2026');
  assert.strictEqual(JurnalApp.formatIndonesianDate(''), '-');
});

test('normalizeGoogleDriveImageUrl converts Google Drive links to w1920 image URLs', function () {
  const shareUrl = 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing';
  const res1 = JurnalApp.normalizeGoogleDriveImageUrl(shareUrl);
  assert.strictEqual(res1.isDrive, true);
  assert.strictEqual(res1.fileId, '1AbCdEfGhIjKlMnOpQrStUvWxYz');
  assert.strictEqual(res1.primaryUrl, 'https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQrStUvWxYz&sz=w1920');
  assert.strictEqual(res1.fallbackUrl, 'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz=w1920');

  const openUrl = 'https://drive.google.com/open?id=987654321XYZ';
  const res2 = JurnalApp.normalizeGoogleDriveImageUrl(openUrl);
  assert.strictEqual(res2.fileId, '987654321XYZ');

  const directUrl = 'https://example.com/banner.jpg';
  const res3 = JurnalApp.normalizeGoogleDriveImageUrl(directUrl);
  assert.strictEqual(res3.isDrive, false);
  assert.strictEqual(res3.primaryUrl, directUrl);
});

test('validateJournalInput enforces required fields and trims input', function () {
  const validResult = JurnalApp.validateJournalInput({
    kelas: '  X IPA 1 ',
    namaGuru: ' Budi Santoso ',
    materi: ' Aljabar Linear ',
    hari: 'Kamis',
    tanggal: '2026-12-10',
    keterangan: ' Hadir semua '
  });

  assert.strictEqual(validResult.valid, true);
  assert.strictEqual(validResult.errors.length, 0);
  assert.strictEqual(validResult.data.kelas, 'X IPA 1');
  assert.strictEqual(validResult.data.keterangan, 'Hadir semua');

  const invalidResult = JurnalApp.validateJournalInput({
    kelas: '',
    namaGuru: '',
    materi: 'Materi',
    hari: '',
    tanggal: '10-12-2026'
  });

  assert.strictEqual(invalidResult.valid, false);
  assert.strictEqual(invalidResult.errors.length, 4);
});

test('filterEntries filters by query, kelas, guru, filledBy, and date range', function () {
  const sample = [
    {
      id: '1',
      tanggal: '2026-12-10',
      hari: 'Kamis',
      kelas: 'X IPA 1',
      namaGuru: 'Budi',
      materi: 'Fisika Dasar',
      keterangan: 'Praktikum',
      filledBy: 'pak_budi'
    },
    {
      id: '2',
      tanggal: '2026-12-08',
      hari: 'Selasa',
      kelas: 'XI IPS 1',
      namaGuru: 'Siti',
      materi: 'Ekonomi Mikro',
      keterangan: 'Diskusi kelompok',
      filledBy: 'bu_siti'
    }
  ];

  assert.strictEqual(JurnalApp.filterEntries(sample, { kelas: 'X IPA 1' }).length, 1);
  assert.strictEqual(JurnalApp.filterEntries(sample, { guru: 'Siti' }).length, 1);
  assert.strictEqual(JurnalApp.filterEntries(sample, { query: 'bu_siti' }).length, 1);
  assert.strictEqual(JurnalApp.filterEntries(sample, { dateFrom: '2026-12-09' }).length, 1);
  assert.strictEqual(JurnalApp.filterEntries(sample, { dateTo: '2026-12-08' }).length, 1);
});

test('computeStats calculates totals and today count', function () {
  const entries = [
    { kelas: 'X IPA 1', namaGuru: 'Budi', tanggal: '2026-12-10' },
    { kelas: 'X IPA 1', namaGuru: 'Siti', tanggal: '2026-12-10' },
    { kelas: 'XI IPS 1', namaGuru: 'Budi', tanggal: '2026-12-09' }
  ];
  const stats = JurnalApp.computeStats(entries, '2026-12-10');
  assert.deepStrictEqual(stats, {
    totalEntries: 3,
    totalClasses: 2,
    totalTeachers: 2,
    todayCount: 2
  });
});

test('entriesToCsv prevents formula injection and includes Pengisi column', function () {
  const csv = JurnalApp.entriesToCsv([
    {
      tanggal: '2026-12-10',
      hari: 'Kamis',
      kelas: 'X IPA 1',
      namaGuru: 'Budi "Pak" Guru',
      materi: '=SUM(A1:A2)',
      keterangan: 'Catatan aman',
      filledBy: 'pak_budi'
    }
  ]);

  assert.ok(csv.includes('"Pengisi"'));
  assert.ok(csv.includes('"Budi ""Pak"" Guru"'));
  assert.ok(csv.includes('"\'=SUM(A1:A2)"'));
  assert.ok(csv.includes('"pak_budi"'));
});

test('escapeHtml neutralizes HTML special characters', function () {
  assert.strictEqual(
    JurnalApp.escapeHtml('<script>alert("xss")</script>'),
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'
  );
});

test('Role permissions: guest input blocked, admin inputs, guru adds user/edits/deletes/sets banner, and changePassword works', async function () {
  global.localStorage = createMemoryStorage();
  global.__ENV_LOCAL__ = { APPS_SCRIPT_URL: '' };
  global.JURNAL_CONFIG = { APPS_SCRIPT_URL: '' };

  const guruAuth = { username: 'guru', password: 'guru123' };
  const adminAuth = { username: 'admin', password: 'admin123' };

  // Login verifikasi role
  const loggedGuru = await JurnalApp.Api.login('guru', 'guru123');
  assert.strictEqual(loggedGuru.role, 'guru');
  const loggedAdmin = await JurnalApp.Api.login('admin', 'admin123');
  assert.strictEqual(loggedAdmin.role, 'admin');

  // Input jurnal tanpa login harus DITOLAK
  let guestBlocked = false;
  try {
    await JurnalApp.Api.createEntry({
      kelas: 'X-A',
      namaGuru: 'Pak Andi',
      materi: 'Aljabar',
      hari: 'Kamis',
      tanggal: '2026-12-10',
      keterangan: 'Tanpa login'
    });
  } catch (err) {
    guestBlocked = /login/i.test(err.message);
  }
  assert.strictEqual(guestBlocked, true);

  // Input jurnal dengan akun admin berhasil dan mencatat username pengisi
  const adminEntry = await JurnalApp.Api.createEntry({
    kelas: 'X-A',
    namaGuru: 'Pak Andi',
    materi: 'Aljabar',
    hari: 'Kamis',
    tanggal: '2026-12-10',
    keterangan: 'Tercatat dari admin'
  }, adminAuth);
  assert.strictEqual(adminEntry.filledBy, 'admin');

  // Role admin TIDAK boleh tambah user baru
  let adminAddBlocked = false;
  try {
    await JurnalApp.Api.addUser({
      username: 'user_ilegal',
      nama: 'User Ilegal',
      password: 'pass123',
      role: 'admin'
    }, adminAuth);
  } catch (err) {
    adminAddBlocked = /guru/i.test(err.message);
  }
  assert.strictEqual(adminAddBlocked, true);

  // Role guru BISA tambah user baru (misal role admin baru bernama 'piketan')
  const addedUser = await JurnalApp.Api.addUser({
    username: 'piketan',
    nama: 'Petugas Piket',
    password: 'piket123',
    role: 'admin'
  }, guruAuth);
  assert.strictEqual(addedUser.username, 'piketan');
  assert.strictEqual(addedUser.role, 'admin');

  // User baru 'piketan' login lalu input jurnal -> filledBy tercatat 'piketan'
  const piketLogin = await JurnalApp.Api.login('piketan', 'piket123');
  assert.strictEqual(piketLogin.role, 'admin');
  const piketEntry = await JurnalApp.Api.createEntry({
    kelas: 'XII IPA 2',
    namaGuru: 'Dewi Lestari',
    materi: 'Bioteknologi',
    hari: 'Kamis',
    tanggal: '2026-12-10',
    keterangan: 'Hadir semua'
  }, { username: 'piketan', password: 'piket123' });
  assert.strictEqual(piketEntry.filledBy, 'piketan');

  // Rubah password untuk user 'piketan'
  await JurnalApp.Api.changePassword({ username: 'piketan', password: 'piket123' }, 'baru456');
  const piketRelogin = await JurnalApp.Api.login('piketan', 'baru456');
  assert.strictEqual(piketRelogin.username, 'piketan');

  // Role admin TIDAK boleh edit atau hapus jurnal atau ganti banner
  let adminUpdateBlocked = false;
  try {
    await JurnalApp.Api.updateEntry(Object.assign({}, piketEntry, { materi: 'Diubah Admin' }), adminAuth);
  } catch (err) {
    adminUpdateBlocked = /guru/i.test(err.message);
  }
  assert.strictEqual(adminUpdateBlocked, true);

  let adminBannerBlocked = false;
  try {
    await JurnalApp.Api.saveBanner({ url: 'https://drive.google.com/file/d/XYZ/view', title: 'Test' }, adminAuth);
  } catch (err) {
    adminBannerBlocked = /guru/i.test(err.message);
  }
  assert.strictEqual(adminBannerBlocked, true);

  // Role guru BISA ganti banner, edit jurnal, hapus jurnal, dan hapus user
  const savedBanner = await JurnalApp.Api.saveBanner({
    url: 'https://drive.google.com/file/d/XYZ123/view?usp=sharing',
    title: 'Banner Sekolah'
  }, guruAuth);
  assert.strictEqual(savedBanner.title, 'Banner Sekolah');
  const fetchedBanner = await JurnalApp.Api.getBanner();
  assert.strictEqual(fetchedBanner.url, 'https://drive.google.com/file/d/XYZ123/view?usp=sharing');

  const updatedEntry = await JurnalApp.Api.updateEntry(
    Object.assign({}, piketEntry, { materi: 'Bioteknologi Modern' }),
    guruAuth
  );
  assert.strictEqual(updatedEntry.materi, 'Bioteknologi Modern');

  await JurnalApp.Api.deleteEntry(piketEntry.id, guruAuth);
  await JurnalApp.Api.deleteUser('piketan', guruAuth);
});

test('Email password reset flow and updateEmail work cleanly', async function () {
  global.localStorage = createMemoryStorage();
  global.sessionStorage = createMemoryStorage();
  global.__ENV_LOCAL__ = { APPS_SCRIPT_URL: '' };
  global.JURNAL_CONFIG = { APPS_SCRIPT_URL: '' };

  localStorage.setItem('jurnalkelas_custom_gs_url', 'https://script.google.com/macros/s/OLD/exec');
  assert.strictEqual(JurnalApp.Api.getMode(), 'spreadsheet');

  JurnalApp.Api.resetBrowserConnection();
  assert.strictEqual(JurnalApp.Api.getMode(), 'demo');

  // Update email akun admin
  const savedEmail = await JurnalApp.Api.updateEmail(
    { username: 'admin', password: 'admin123' },
    'admin_baru@gmail.com'
  );
  assert.strictEqual(savedEmail, 'admin_baru@gmail.com');

  // Minta kode reset password ke email
  const reqRes = await JurnalApp.Api.requestPasswordReset('admin');
  assert.strictEqual(reqRes.maskedEmail, 'ad***@gmail.com');
  assert.ok(/^\d{6}$/.test(reqRes.demoOtp));

  // Kode OTP salah harus ditolak
  let wrongCodeRejected = false;
  try {
    await JurnalApp.Api.confirmPasswordReset('admin', '000000', 'passbaru99');
  } catch (err) {
    wrongCodeRejected = /tidak sesuai/i.test(err.message);
  }
  assert.strictEqual(wrongCodeRejected, true);

  // Kode OTP benar berhasil mengganti password
  await JurnalApp.Api.confirmPasswordReset('admin', reqRes.demoOtp, 'passbaru99');
  const loggedReset = await JurnalApp.Api.login('admin', 'passbaru99');
  assert.strictEqual(loggedReset.username, 'admin');
  assert.strictEqual(loggedReset.email, 'admin_baru@gmail.com');
});

test('Api.getMode detects GOOGLE_SCRIPT_BASE_URL from __ENV_LOCAL__ and clears stale localStorage URL', function () {
  global.localStorage = createMemoryStorage();
  // Simulasikan cache URL lama dari Koneksi GS sebelum .env.local diperbarui
  localStorage.setItem('jurnalkelas_custom_gs_url', 'https://script.google.com/macros/s/OLD_URL/exec');
  global.__ENV_LOCAL__ = {
    APPS_SCRIPT_URL: 'https://script.google.com/macros/s/NEW_ENV_URL/exec'
  };

  const info = JurnalApp.getActiveScriptInfo();
  assert.strictEqual(info.url, 'https://script.google.com/macros/s/NEW_ENV_URL/exec');
  assert.strictEqual(info.source, 'env');
  assert.strictEqual(localStorage.getItem('jurnalkelas_custom_gs_url'), null);
  assert.strictEqual(JurnalApp.Api.getMode(), 'spreadsheet');
  global.__ENV_LOCAL__ = { APPS_SCRIPT_URL: '' };
});

test('server.js parses .env.local, syncs env-config.js, builds script, and blocks sensitive paths', function () {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jurnalkelas-env-'));
  const tmpFile = path.join(tmpDir, '.env.local');
  const tmpOut = path.join(tmpDir, 'env-config.js');
  fs.writeFileSync(
    tmpFile,
    '# comment\nGOOGLE_SCRIPT_BASE_URL="https://script.google.com/macros/s/ABC/exec"\n',
    'utf8'
  );

  const parsed = Server.parseEnvFile(tmpFile);
  assert.strictEqual(
    parsed.GOOGLE_SCRIPT_BASE_URL,
    'https://script.google.com/macros/s/ABC/exec'
  );

  const synced = Server.syncEnvConfigFile(tmpDir);
  assert.strictEqual(synced.url, 'https://script.google.com/macros/s/ABC/exec');
  assert.ok(fs.existsSync(tmpOut));
  const diskScript = fs.readFileSync(tmpOut, 'utf8');
  assert.ok(diskScript.includes('window.__ENV_LOCAL__'));
  assert.ok(diskScript.includes('https://script.google.com/macros/s/ABC/exec'));

  fs.unlinkSync(tmpOut);
  fs.unlinkSync(tmpFile);
  fs.rmdirSync(tmpDir);

  const script = Server.buildEnvConfigScript(parsed);
  assert.ok(script.includes('window.__ENV_LOCAL__'));
  assert.ok(script.includes('https://script.google.com/macros/s/ABC/exec'));

  assert.strictEqual(Server.isBlockedPath('.env.local'), true);
  assert.strictEqual(Server.isBlockedPath('gas/Code.gs'), true);
  assert.strictEqual(Server.isBlockedPath('Code.gs'), true);
  assert.strictEqual(Server.isBlockedPath('.git/config'), true);
  assert.strictEqual(Server.isBlockedPath('index.html'), false);
});

async function run() {
  let passed = 0;
  for (let i = 0; i < tests.length; i++) {
    const t = tests[i];
    try {
      await t.fn();
      console.log('PASS:', t.name);
      passed += 1;
    } catch (err) {
      console.error('FAIL:', t.name);
      console.error(err);
      process.exitCode = 1;
    }
  }
  console.log('\nTotal: ' + passed + '/' + tests.length + ' tests passed.');
}

run();
