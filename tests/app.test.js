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

test('filterEntries filters by query, kelas, guru, and date range', function () {
  const sample = [
    {
      id: '1',
      tanggal: '2026-12-10',
      hari: 'Kamis',
      kelas: 'X IPA 1',
      namaGuru: 'Budi',
      materi: 'Fisika Dasar',
      keterangan: 'Praktikum'
    },
    {
      id: '2',
      tanggal: '2026-12-08',
      hari: 'Selasa',
      kelas: 'XI IPS 1',
      namaGuru: 'Siti',
      materi: 'Ekonomi Mikro',
      keterangan: 'Diskusi kelompok'
    }
  ];

  assert.strictEqual(JurnalApp.filterEntries(sample, { kelas: 'X IPA 1' }).length, 1);
  assert.strictEqual(JurnalApp.filterEntries(sample, { guru: 'Siti' }).length, 1);
  assert.strictEqual(JurnalApp.filterEntries(sample, { query: 'praktikum' }).length, 1);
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

test('entriesToCsv prevents formula injection and escapes quotes', function () {
  const csv = JurnalApp.entriesToCsv([
    {
      tanggal: '2026-12-10',
      hari: 'Kamis',
      kelas: 'X IPA 1',
      namaGuru: 'Budi "Pak" Guru',
      materi: '=SUM(A1:A2)',
      keterangan: 'Catatan aman'
    }
  ]);

  assert.ok(csv.includes('"Budi ""Pak"" Guru"'));
  assert.ok(csv.includes('"\'=SUM(A1:A2)"'));
});

test('escapeHtml neutralizes HTML special characters', function () {
  assert.strictEqual(
    JurnalApp.escapeHtml('<script>alert("xss")</script>'),
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'
  );
});

test('Api allows createEntry without login while update/delete require admin PIN', async function () {
  const store = {};
  global.localStorage = {
    getItem: function (k) { return (k in store ? store[k] : null); },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; }
  };
  global.__ENV_LOCAL__ = { APPS_SCRIPT_URL: '' };
  global.JURNAL_CONFIG = { APPS_SCRIPT_URL: '', DEMO_ADMIN_PIN: 'admin123' };

  assert.strictEqual(JurnalApp.Api.getMode(), 'demo');

  const initial = await JurnalApp.Api.listEntries();
  assert.ok(initial.length >= 2);

  // Create tanpa adminPin harus berhasil
  const created = await JurnalApp.Api.createEntry({
    kelas: 'XII IPA 2',
    namaGuru: 'Dewi Lestari',
    materi: 'Bioteknologi Modern',
    hari: 'Kamis',
    tanggal: '2026-12-10',
    keterangan: 'Kuis singkat selesai'
  });

  assert.ok(created.id.startsWith('DEMO-'));
  const afterCreate = await JurnalApp.Api.listEntries();
  assert.strictEqual(afterCreate.length, initial.length + 1);

  // Verify PIN salah tidak membocorkan default password
  let rejected = false;
  let leakedDefault = false;
  try {
    await JurnalApp.Api.verifyAdminPin('salah');
  } catch (err) {
    rejected = /PIN Admin/.test(err.message);
    leakedDefault = /admin123/.test(err.message);
  }
  assert.strictEqual(rejected, true);
  assert.strictEqual(leakedDefault, false);

  // Update tanpa PIN harus ditolak
  let updateBlocked = false;
  try {
    await JurnalApp.Api.updateEntry({
      id: created.id,
      kelas: 'XII IPA 2',
      namaGuru: 'Dewi Lestari',
      materi: 'Perubahan tanpa izin',
      hari: 'Kamis',
      tanggal: '2026-12-10'
    }, '');
  } catch (_) {
    updateBlocked = true;
  }
  assert.strictEqual(updateBlocked, true);

  // Update & Delete dengan PIN valid berhasil
  const updated = await JurnalApp.Api.updateEntry({
    id: created.id,
    kelas: 'XII IPA 2',
    namaGuru: 'Dewi Lestari',
    materi: 'Bioteknologi Konvensional & Modern',
    hari: 'Kamis',
    tanggal: '2026-12-10',
    keterangan: 'Kuis + praktikum'
  }, 'admin123');

  assert.equal(updated.materi, 'Bioteknologi Konvensional & Modern');

  await JurnalApp.Api.deleteEntry(created.id, 'admin123');
  const afterDelete = await JurnalApp.Api.listEntries();
  assert.strictEqual(afterDelete.length, initial.length);
});

test('Api.getMode detects GOOGLE_SCRIPT_BASE_URL from __ENV_LOCAL__', function () {
  global.__ENV_LOCAL__ = {
    APPS_SCRIPT_URL: 'https://script.google.com/macros/s/TEST/exec'
  };
  assert.strictEqual(JurnalApp.Api.getMode(), 'spreadsheet');
  global.__ENV_LOCAL__ = { APPS_SCRIPT_URL: '' };
});

test('server.js parses .env.local, builds /env-config.js, and blocks sensitive paths', function () {
  const tmpFile = path.join(os.tmpdir(), 'jurnalkelas-env-' + Date.now() + '.local');
  fs.writeFileSync(
    tmpFile,
    '# comment\nGOOGLE_SCRIPT_BASE_URL="https://script.google.com/macros/s/ABC/exec"\n',
    'utf8'
  );

  const parsed = Server.parseEnvFile(tmpFile);
  fs.unlinkSync(tmpFile);

  assert.strictEqual(
    parsed.GOOGLE_SCRIPT_BASE_URL,
    'https://script.google.com/macros/s/ABC/exec'
  );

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
