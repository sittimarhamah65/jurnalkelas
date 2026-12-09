const assert = require('assert');
const JurnalApp = require('../app.js');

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

test('Api CRUD works in demo localStorage mode', async function () {
  const store = {};
  global.localStorage = {
    getItem: function (k) { return (k in store ? store[k] : null); },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; }
  };
  global.JURNAL_CONFIG = { APPS_SCRIPT_URL: '', DEMO_ADMIN_PIN: 'admin123' };

  assert.strictEqual(JurnalApp.Api.getMode(), 'demo');

  const initial = await JurnalApp.Api.listEntries();
  assert.ok(initial.length >= 2);

  let rejected = false;
  try {
    await JurnalApp.Api.verifyAdminPin('salah');
  } catch (err) {
    rejected = /PIN Admin demo salah/.test(err.message);
  }
  assert.strictEqual(rejected, true);

  const created = await JurnalApp.Api.createEntry({
    kelas: 'XII IPA 2',
    namaGuru: 'Dewi Lestari',
    materi: 'Bioteknologi Modern',
    hari: 'Kamis',
    tanggal: '2026-12-10',
    keterangan: 'Kuis singkat selesai'
  }, 'admin123');

  assert.ok(created.id.startsWith('DEMO-'));
  const afterCreate = await JurnalApp.Api.listEntries();
  assert.strictEqual(afterCreate.length, initial.length + 1);

  const updated = await JurnalApp.Api.updateEntry({
    id: created.id,
    kelas: 'XII IPA 2',
    namaGuru: 'Dewi Lestari',
    materi: 'Bioteknologi Konvensional & Modern',
    hari: 'Kamis',
    tanggal: '2026-12-10',
    keterangan: 'Kuis + praktikum'
  }, 'admin123');

  assert.strictEqual(updated.materi, 'Bioteknologi Konvensional & Modern');

  await JurnalApp.Api.deleteEntry(created.id, 'admin123');
  const afterDelete = await JurnalApp.Api.listEntries();
  assert.strictEqual(afterDelete.length, initial.length);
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
