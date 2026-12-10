(function (root) {
  'use strict';

  const DAYS_ID = [
    'Minggu',
    'Senin',
    'Selasa',
    'Rabu',
    'Kamis',
    'Jumat',
    'Sabtu'
  ];

  const MONTHS_ID = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember'
  ];

  const STORAGE_KEYS = {
    DEMO_ENTRIES: 'jurnalkelas_demo_entries_v2',
    DEMO_USERS: 'jurnalkelas_demo_users_v1',
    DEMO_OTP: 'jurnalkelas_demo_otp_v1',
    DEMO_BANNER: 'jurnalkelas_demo_banner_v1',
    CUSTOM_GS_URL: 'jurnalkelas_custom_gs_url',
    CUSTOM_GS_ENV_BASE: 'jurnalkelas_custom_gs_env_base',
    AUTH_SESSION: 'jurnalkelas_auth_session_v1'
  };

  function getTodayISO(now) {
    const d = now instanceof Date ? now : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getIndonesianDayName(dateStr) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr).trim())) {
      return '';
    }
    const parts = String(dateStr).trim().split('-').map(Number);
    const localDate = new Date(parts[0], parts[1] - 1, parts[2]);
    if (isNaN(localDate.getTime())) return '';
    return DAYS_ID[localDate.getDay()] || '';
  }

  function formatIndonesianDate(dateStr) {
    if (!dateStr) return '-';
    const match = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return String(dateStr);
    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    const day = Number(match[3]);
    const monthName = MONTHS_ID[monthIndex];
    if (!monthName) return String(dateStr);
    return `${day} ${monthName} ${year}`;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Mengonversi link sharing Google Drive menjadi URL gambar langsung (lebar 1920px).
   * Mendukung format:
   * - https://drive.google.com/file/d/FILE_ID/view?usp=sharing
   * - https://drive.google.com/open?id=FILE_ID
   * - https://drive.google.com/uc?id=FILE_ID&export=view
   * - https://drive.google.com/thumbnail?id=FILE_ID&sz=w1920
   */
  function normalizeGoogleDriveImageUrl(rawUrl) {
    const clean = String(rawUrl || '').trim();
    if (!clean) {
      return { primaryUrl: '', fallbackUrl: '', fileId: '', isDrive: false };
    }

    if (/drive\.google\.com/i.test(clean)) {
      let fileId = '';
      const pathMatch = clean.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      if (pathMatch && pathMatch[1]) {
        fileId = pathMatch[1];
      } else {
        const idMatch = clean.match(/[?&]id=([a-zA-Z0-9_-]+)/);
        if (idMatch && idMatch[1]) {
          fileId = idMatch[1];
        }
      }

      if (fileId) {
        return {
          primaryUrl: 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1920',
          fallbackUrl: 'https://lh3.googleusercontent.com/d/' + fileId + '=w1920',
          fileId: fileId,
          isDrive: true
        };
      }
    }

    if (/^https?:\/\//i.test(clean)) {
      return { primaryUrl: clean, fallbackUrl: '', fileId: '', isDrive: false };
    }

    return { primaryUrl: '', fallbackUrl: '', fileId: '', isDrive: false };
  }

  function validateJournalInput(raw) {
    const data = {
      id: raw && raw.id ? String(raw.id).trim() : '',
      kelas: String((raw && raw.kelas) || '').trim(),
      namaGuru: String((raw && raw.namaGuru) || '').trim(),
      materi: String((raw && raw.materi) || '').trim(),
      hari: String((raw && raw.hari) || '').trim(),
      tanggal: String((raw && raw.tanggal) || '').trim(),
      keterangan: String((raw && raw.keterangan) || '').trim()
    };

    const errors = [];
    if (!data.kelas) errors.push('Kelas wajib diisi.');
    if (!data.namaGuru) errors.push('Nama guru wajib diisi.');
    if (!data.materi) errors.push('Materi pembelajaran wajib diisi.');
    if (!data.hari) errors.push('Hari wajib diisi.');
    if (!data.tanggal || !/^\d{4}-\d{2}-\d{2}$/.test(data.tanggal)) {
      errors.push('Tanggal wajib diisi dengan format yang valid.');
    }

    return {
      valid: errors.length === 0,
      errors: errors,
      data: data
    };
  }

  function filterEntries(entries, filters) {
    const list = Array.isArray(entries) ? entries : [];
    const f = filters || {};
    const query = String(f.query || '').trim().toLowerCase();
    const kelas = String(f.kelas || '').trim();
    const guru = String(f.guru || '').trim();
    const dateFrom = String(f.dateFrom || '').trim();
    const dateTo = String(f.dateTo || '').trim();

    return list.filter(function (item) {
      if (kelas && item.kelas !== kelas) return false;
      if (guru && item.namaGuru !== guru) return false;
      if (dateFrom && item.tanggal && item.tanggal < dateFrom) return false;
      if (dateTo && item.tanggal && item.tanggal > dateTo) return false;

      if (query) {
        const haystack = [
          item.kelas,
          item.namaGuru,
          item.materi,
          item.hari,
          item.tanggal,
          item.keterangan,
          item.filledBy
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });
  }

  function computeStats(entries, todayIso) {
    const list = Array.isArray(entries) ? entries : [];
    const today = todayIso || getTodayISO();
    const classes = new Set();
    const teachers = new Set();
    let todayCount = 0;

    list.forEach(function (item) {
      if (item.kelas) classes.add(item.kelas);
      if (item.namaGuru) teachers.add(item.namaGuru);
      if (item.tanggal === today) todayCount += 1;
    });

    return {
      totalEntries: list.length,
      totalClasses: classes.size,
      totalTeachers: teachers.size,
      todayCount: todayCount
    };
  }

  function entriesToCsv(entries) {
    const headers = ['Tanggal', 'Hari', 'Kelas', 'Nama Guru', 'Materi', 'Keterangan', 'Pengisi'];
    const safeCell = function (val) {
      let str = String(val == null ? '' : val);
      if (/^[=+\-@\t\r]/.test(str)) {
        str = "'" + str;
      }
      return '"' + str.replace(/"/g, '""') + '"';
    };

    const rows = [headers.map(safeCell).join(',')];
    (entries || []).forEach(function (item) {
      rows.push([
        item.tanggal || '',
        item.hari || '',
        item.kelas || '',
        item.namaGuru || '',
        item.materi || '',
        item.keterangan || '',
        item.filledBy || '-'
      ].map(safeCell).join(','));
    });

    return '\uFEFF' + rows.join('\r\n');
  }

  function sortEntriesDesc(entries) {
    return entries.slice().sort(function (a, b) {
      if ((a.tanggal || '') !== (b.tanggal || '')) {
        return (b.tanggal || '').localeCompare(a.tanggal || '');
      }
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }

  // --- Config & Storage ---

  function getConfig() {
    return (root.JURNAL_CONFIG) || {};
  }

  function getEnvConfig() {
    return (root.__ENV_LOCAL__) || {};
  }

  function getActiveScriptInfo() {
    const envUrl = String(getEnvConfig().APPS_SCRIPT_URL || '').trim();
    const cfgUrl = String(getConfig().APPS_SCRIPT_URL || '').trim();

    if (typeof localStorage !== 'undefined') {
      const override = String(localStorage.getItem(STORAGE_KEYS.CUSTOM_GS_URL) || '').trim();
      if (override) {
        const savedBase = localStorage.getItem(STORAGE_KEYS.CUSTOM_GS_ENV_BASE);
        // Jika .env.local berubah (atau cache lama belum punya base), bersihkan cache lama agar .env.local langsung dipakai
        if (envUrl && savedBase !== envUrl) {
          localStorage.removeItem(STORAGE_KEYS.CUSTOM_GS_URL);
          localStorage.removeItem(STORAGE_KEYS.CUSTOM_GS_ENV_BASE);
        } else {
          return { url: override, source: 'cache' };
        }
      }
    }

    if (envUrl) return { url: envUrl, source: 'env' };
    if (cfgUrl) return { url: cfgUrl, source: 'config' };
    return { url: '', source: 'demo' };
  }

  function getActiveScriptUrl() {
    return getActiveScriptInfo().url;
  }

  function setCustomScriptUrl(url) {
    if (typeof localStorage === 'undefined') return;
    const clean = String(url || '').trim();
    const envUrl = String(getEnvConfig().APPS_SCRIPT_URL || '').trim();
    if (clean) {
      localStorage.setItem(STORAGE_KEYS.CUSTOM_GS_URL, clean);
      localStorage.setItem(STORAGE_KEYS.CUSTOM_GS_ENV_BASE, envUrl);
    } else {
      localStorage.removeItem(STORAGE_KEYS.CUSTOM_GS_URL);
      localStorage.removeItem(STORAGE_KEYS.CUSTOM_GS_ENV_BASE);
    }
  }

  // --- Demo Data Helpers ---

  function getInitialDemoEntries() {
    const today = getTodayISO();
    const todayDay = getIndonesianDayName(today) || 'Kamis';
    return [
      {
        id: 'DEMO-001',
        tanggal: today,
        hari: todayDay,
        kelas: 'X IPA 1',
        namaGuru: 'Budi Santoso, S.Pd.',
        materi: 'Persamaan Kuadrat dan Diskriminan',
        keterangan: 'Siswa aktif mengerjakan 5 soal latihan di papan tulis.',
        filledBy: 'guru',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      {
        id: 'DEMO-002',
        tanggal: today,
        hari: todayDay,
        kelas: 'XI IPS 1',
        namaGuru: 'Siti Aminah, M.Pd.',
        materi: 'Teks Eksplanasi Fenomena Sosial',
        keterangan: 'Tugas kelompok membuat kerangka karangan dikumpulkan minggu depan.',
        filledBy: 'admin',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    ];
  }

  function getInitialDemoUsers() {
    const nowIso = new Date().toISOString();
    return [
      {
        username: 'guru',
        nama: 'Guru Utama',
        password: String(getConfig().DEMO_GURU_PASS || 'guru123'),
        role: 'guru',
        email: 'guru@sekolah.sch.id',
        createdBy: 'system',
        createdAt: nowIso
      },
      {
        username: 'admin',
        nama: 'Admin Input',
        password: String(getConfig().DEMO_ADMIN_PASS || getConfig().DEMO_ADMIN_PIN || 'admin123'),
        role: 'admin',
        email: 'admin@sekolah.sch.id',
        createdBy: 'system',
        createdAt: nowIso
      }
    ];
  }

  function readDemoEntries() {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STORAGE_KEYS.DEMO_ENTRIES);
    if (!raw) {
      const seeded = getInitialDemoEntries();
      localStorage.setItem(STORAGE_KEYS.DEMO_ENTRIES, JSON.stringify(seeded));
      return seeded;
    }
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? sortEntriesDesc(parsed) : [];
    } catch (_) {
      return [];
    }
  }

  function writeDemoEntries(entries) {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.DEMO_ENTRIES, JSON.stringify(sortEntriesDesc(entries)));
  }

  function readDemoUsers() {
    if (typeof localStorage === 'undefined') return getInitialDemoUsers();
    const raw = localStorage.getItem(STORAGE_KEYS.DEMO_USERS);
    if (!raw) {
      const seeded = getInitialDemoUsers();
      localStorage.setItem(STORAGE_KEYS.DEMO_USERS, JSON.stringify(seeded));
      return seeded;
    }
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : getInitialDemoUsers();
    } catch (_) {
      return getInitialDemoUsers();
    }
  }

  function writeDemoUsers(users) {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.DEMO_USERS, JSON.stringify(users));
  }

  function readDemoBanner() {
    if (typeof localStorage === 'undefined') return { url: '', title: '' };
    const raw = localStorage.getItem(STORAGE_KEYS.DEMO_BANNER);
    if (!raw) return { url: '', title: '' };
    try {
      const parsed = JSON.parse(raw);
      return {
        url: String((parsed && parsed.url) || '').trim(),
        title: String((parsed && parsed.title) || '').trim()
      };
    } catch (_) {
      return { url: '', title: '' };
    }
  }

  function writeDemoBanner(banner) {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.DEMO_BANNER, JSON.stringify({
      url: String((banner && banner.url) || '').trim(),
      title: String((banner && banner.title) || '').trim()
    }));
  }

  function authenticateDemoUser(auth) {
    if (!auth || !auth.username || !auth.password) {
      throw new Error('Username dan password wajib diisi.');
    }
    const uname = String(auth.username).trim().toLowerCase();
    const pass = String(auth.password);
    const users = readDemoUsers();
    const found = users.find(function (u) {
      return u.username.toLowerCase() === uname && u.password === pass;
    });
    if (!found) {
      throw new Error('Username atau password salah.');
    }
    return {
      username: found.username,
      nama: found.nama,
      role: found.role,
      email: found.email || ''
    };
  }

  function maskEmailLocal(email) {
    const clean = String(email || '').trim();
    const at = clean.indexOf('@');
    if (at <= 1) return clean;
    return clean.slice(0, 2) + '***' + clean.slice(at);
  }

  // --- Network Calls (Google Apps Script) ---

  async function requestGasGet(params) {
    const baseUrl = getActiveScriptUrl();
    const url = new URL(baseUrl);
    Object.keys(params || {}).forEach(function (k) {
      url.searchParams.set(k, params[k]);
    });

    const response = await fetch(url.toString(), {
      method: 'GET',
      redirect: 'follow'
    });
    if (!response.ok) {
      throw new Error('Gagal terhubung ke Google Apps Script (HTTP ' + response.status + ').');
    }
    const json = await response.json();
    if (!json.ok) {
      throw new Error(json.error || 'Terjadi kesalahan pada Google Apps Script.');
    }
    return json;
  }

  function getShortScriptLabel(url) {
    const clean = String(url || '').trim();
    if (!clean) return '-';
    return clean.length > 26 ? '...' + clean.slice(-22) : clean;
  }

  async function requestGasPost(payload) {
    const info = getActiveScriptInfo();
    const baseUrl = info.url;
    const response = await fetch(baseUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify(payload)
    });
    if (!response.ok) {
      throw new Error('Gagal mengirim data ke Google Apps Script (HTTP ' + response.status + ').');
    }
    const json = await response.json();
    if (!json.ok) {
      const errMsg = json.error || 'Operasi gagal pada Google Apps Script.';
      if (/PIN Admin/i.test(errMsg)) {
        throw new Error(
          errMsg +
          ' Deployment Google Apps Script di endpoint (' + info.source + ': ' + getShortScriptLabel(baseUrl) +
          ') masih memakai Code.gs versi lama — salin ulang gas/Code.gs ke Apps Script lalu deploy versi baru, atau klik Lupa/Reset -> Reset Cache Koneksi Browser.'
        );
      }
      throw new Error(errMsg);
    }
    return json;
  }

  // --- API Layer ---

  const Api = {
    getMode: function () {
      return getActiveScriptUrl() ? 'spreadsheet' : 'demo';
    },

    listWithBanner: async function () {
      if (getActiveScriptUrl()) {
        const res = await requestGasGet({ action: 'list' });
        return {
          entries: sortEntriesDesc(Array.isArray(res.data) ? res.data : []),
          banner: res.banner || { url: '', title: '' }
        };
      }
      return {
        entries: readDemoEntries(),
        banner: readDemoBanner()
      };
    },

    listEntries: async function () {
      const res = await Api.listWithBanner();
      return res.entries;
    },

    getBanner: async function () {
      if (getActiveScriptUrl()) {
        const res = await requestGasGet({ action: 'banner' });
        return res.banner || { url: '', title: '' };
      }
      return readDemoBanner();
    },

    login: async function (username, password) {
      const auth = {
        username: String(username || '').trim(),
        password: String(password || '')
      };
      if (!auth.username || !auth.password) {
        throw new Error('Username dan password wajib diisi.');
      }

      if (getActiveScriptUrl()) {
        const res = await requestGasPost({
          action: 'login',
          auth: auth
        });
        return res.user;
      }

      return authenticateDemoUser(auth);
    },

    resetBrowserConnection: function () {
      setCustomScriptUrl('');
      writeAuthSession(null);
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(STORAGE_KEYS.DEMO_USERS);
        localStorage.removeItem(STORAGE_KEYS.DEMO_OTP);
      }
      return true;
    },

    requestPasswordReset: async function (username) {
      const cleanUser = String(username || '').trim().toLowerCase();
      if (!cleanUser) {
        throw new Error('Username wajib diisi untuk mengirim kode reset ke email.');
      }

      if (getActiveScriptUrl()) {
        const res = await requestGasPost({
          action: 'requestPasswordReset',
          username: cleanUser
        });
        return {
          maskedEmail: res.maskedEmail || '',
          message: res.message || 'Kode reset password telah dikirim ke email terdaftar.'
        };
      }

      const users = readDemoUsers();
      const found = users.find(function (u) { return u.username.toLowerCase() === cleanUser; });
      if (!found) {
        throw new Error('Username "' + cleanUser + '" tidak ditemukan.');
      }
      const targetEmail = found.email || (cleanUser + '@sekolah.sch.id');
      const code = String(Math.floor(100000 + Math.random() * 900000));
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEYS.DEMO_OTP, JSON.stringify({
          username: found.username.toLowerCase(),
          code: code,
          expiresAt: Date.now() + 15 * 60 * 1000
        }));
      }
      return {
        maskedEmail: maskEmailLocal(targetEmail),
        demoOtp: code,
        message: 'Simulasi Mode Demo: Kode reset untuk ' + maskEmailLocal(targetEmail) + ' adalah ' + code
      };
    },

    confirmPasswordReset: async function (username, code, newPassword) {
      const cleanUser = String(username || '').trim().toLowerCase();
      const cleanCode = String(code || '').trim();
      const cleanNew = String(newPassword || '').trim();
      if (!cleanUser) throw new Error('Username wajib diisi.');
      if (!cleanCode) throw new Error('Kode verifikasi email wajib diisi.');
      if (cleanNew.length < 4) throw new Error('Password baru minimal 4 karakter.');

      if (getActiveScriptUrl()) {
        const res = await requestGasPost({
          action: 'confirmPasswordReset',
          username: cleanUser,
          code: cleanCode,
          newPassword: cleanNew
        });
        return res.message || 'Password berhasil direset.';
      }

      const rawOtp = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.DEMO_OTP) : null;
      if (!rawOtp) throw new Error('Tidak ada kode reset aktif. Silakan kirim kode ulang.');
      const otp = JSON.parse(rawOtp);
      if (otp.username !== cleanUser) throw new Error('Username tidak cocok dengan permintaan reset.');
      if (Date.now() > Number(otp.expiresAt || 0)) throw new Error('Kode reset kedaluwarsa.');
      if (String(otp.code) !== cleanCode) throw new Error('Kode reset tidak sesuai.');

      const users = readDemoUsers();
      const idx = users.findIndex(function (u) { return u.username.toLowerCase() === cleanUser; });
      if (idx === -1) throw new Error('User tidak ditemukan.');
      users[idx].password = cleanNew;
      writeDemoUsers(users);
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(STORAGE_KEYS.DEMO_OTP);
      }
      return 'Password berhasil direset.';
    },

    updateEmail: async function (auth, email) {
      const cleanEmail = String(email || '').trim();
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw new Error('Format email tidak valid.');
      }

      if (getActiveScriptUrl()) {
        const res = await requestGasPost({
          action: 'updateEmail',
          auth: auth,
          email: cleanEmail
        });
        return res.email || cleanEmail;
      }

      const verified = authenticateDemoUser(auth);
      const users = readDemoUsers();
      const idx = users.findIndex(function (u) {
        return u.username.toLowerCase() === verified.username.toLowerCase();
      });
      if (idx === -1) throw new Error('User tidak ditemukan.');
      users[idx].email = cleanEmail;
      writeDemoUsers(users);
      return cleanEmail;
    },

    changePassword: async function (auth, newPassword) {
      const cleanNew = String(newPassword || '').trim();
      if (cleanNew.length < 4) {
        throw new Error('Password baru minimal 4 karakter.');
      }

      if (getActiveScriptUrl()) {
        await requestGasPost({
          action: 'changePassword',
          auth: auth,
          newPassword: cleanNew
        });
        return true;
      }

      const verified = authenticateDemoUser(auth);
      const users = readDemoUsers();
      const idx = users.findIndex(function (u) {
        return u.username.toLowerCase() === verified.username.toLowerCase();
      });
      if (idx === -1) throw new Error('User tidak ditemukan.');
      users[idx].password = cleanNew;
      writeDemoUsers(users);
      return true;
    },

    listUsers: async function (auth) {
      if (getActiveScriptUrl()) {
        const res = await requestGasPost({
          action: 'listUsers',
          auth: auth
        });
        return Array.isArray(res.users) ? res.users : [];
      }

      const user = authenticateDemoUser(auth);
      if (user.role !== 'guru') {
        throw new Error('Akses ditolak. Hanya role guru yang dapat melihat daftar user.');
      }
      return readDemoUsers().map(function (u) {
        return {
          username: u.username,
          nama: u.nama,
          role: u.role,
          email: u.email || '',
          createdBy: u.createdBy || '',
          createdAt: u.createdAt || ''
        };
      });
    },

    addUser: async function (userData, auth) {
      const newUsername = String((userData && userData.username) || '').trim().toLowerCase();
      const newNama = String((userData && userData.nama) || '').trim();
      const newPassword = String((userData && userData.password) || '').trim();
      const newRole = String((userData && userData.role) || 'admin').trim().toLowerCase();
      const newEmail = String((userData && userData.email) || '').trim();

      if (!newUsername || !/^[a-z0-9_.-]{3,30}$/.test(newUsername)) {
        throw new Error('Username wajib 3-30 karakter (huruf kecil, angka, titik, garis bawah, atau strip).');
      }
      if (!newNama) throw new Error('Nama lengkap wajib diisi.');
      if (newPassword.length < 4) throw new Error('Password minimal 4 karakter.');
      if (newRole !== 'admin' && newRole !== 'guru') {
        throw new Error('Role harus "admin" atau "guru".');
      }
      if (newEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
        throw new Error('Format email tidak valid.');
      }

      if (getActiveScriptUrl()) {
        const res = await requestGasPost({
          action: 'addUser',
          auth: auth,
          data: {
            username: newUsername,
            nama: newNama,
            password: newPassword,
            role: newRole,
            email: newEmail
          }
        });
        return res.user;
      }

      const actor = authenticateDemoUser(auth);
      if (actor.role !== 'guru') {
        throw new Error('Akses ditolak. Hanya role guru yang dapat menambah user baru.');
      }
      const users = readDemoUsers();
      if (users.some(function (u) { return u.username.toLowerCase() === newUsername; })) {
        throw new Error('Username "' + newUsername + '" sudah digunakan.');
      }

      const created = {
        username: newUsername,
        nama: newNama,
        password: newPassword,
        role: newRole,
        email: newEmail,
        createdBy: actor.username,
        createdAt: new Date().toISOString()
      };
      users.push(created);
      writeDemoUsers(users);
      return {
        username: created.username,
        nama: created.nama,
        role: created.role,
        email: created.email,
        createdBy: created.createdBy,
        createdAt: created.createdAt
      };
    },

    deleteUser: async function (targetUsername, auth) {
      const target = String(targetUsername || '').trim().toLowerCase();
      if (!target) throw new Error('Username wajib diisi.');

      if (getActiveScriptUrl()) {
        await requestGasPost({
          action: 'deleteUser',
          auth: auth,
          username: target
        });
        return true;
      }

      const actor = authenticateDemoUser(auth);
      if (actor.role !== 'guru') {
        throw new Error('Akses ditolak. Hanya role guru yang dapat menghapus user.');
      }
      if (actor.username.toLowerCase() === target) {
        throw new Error('Tidak dapat menghapus akun yang sedang digunakan.');
      }
      const users = readDemoUsers();
      const filtered = users.filter(function (u) { return u.username.toLowerCase() !== target; });
      if (filtered.length === users.length) throw new Error('User tidak ditemukan.');
      writeDemoUsers(filtered);
      return true;
    },

    saveBanner: async function (bannerData, auth) {
      const url = String((bannerData && bannerData.url) || '').trim();
      const title = String((bannerData && bannerData.title) || '').trim();
      if (url && !/^https?:\/\//i.test(url)) {
        throw new Error('Link banner harus berupa URL http/https yang valid.');
      }

      if (getActiveScriptUrl()) {
        const res = await requestGasPost({
          action: 'saveBanner',
          auth: auth,
          data: { url: url, title: title }
        });
        return res.banner;
      }

      const actor = authenticateDemoUser(auth);
      if (actor.role !== 'guru') {
        throw new Error('Akses ditolak. Hanya role guru yang dapat mengganti banner.');
      }
      writeDemoBanner({ url: url, title: title });
      return { url: url, title: title };
    },

    createEntry: async function (entryData, auth) {
      const check = validateJournalInput(entryData);
      if (!check.valid) {
        throw new Error(check.errors.join(' '));
      }
      if (!auth || !auth.username || !auth.password) {
        throw new Error('Silakan login terlebih dahulu untuk menginput data jurnal.');
      }

      if (getActiveScriptUrl()) {
        const res = await requestGasPost({
          action: 'create',
          auth: auth,
          data: check.data
        });
        return res.data;
      }

      const verified = authenticateDemoUser(auth);
      const filledBy = verified.username;

      const list = readDemoEntries();
      const nowIso = new Date().toISOString();
      const newEntry = Object.assign({}, check.data, {
        id: 'DEMO-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
        filledBy: filledBy,
        createdAt: nowIso,
        updatedAt: nowIso
      });
      list.unshift(newEntry);
      writeDemoEntries(list);
      return newEntry;
    },

    updateEntry: async function (entryData, auth) {
      const check = validateJournalInput(entryData);
      if (!check.valid) {
        throw new Error(check.errors.join(' '));
      }
      if (!check.data.id) {
        throw new Error('ID jurnal tidak ditemukan.');
      }

      if (getActiveScriptUrl()) {
        const res = await requestGasPost({
          action: 'update',
          auth: auth,
          data: check.data
        });
        return res.data;
      }

      const actor = authenticateDemoUser(auth);
      if (actor.role !== 'guru') {
        throw new Error('Akses ditolak. Hanya role guru yang dapat mengedit data jurnal.');
      }
      const list = readDemoEntries();
      const idx = list.findIndex(function (item) { return item.id === check.data.id; });
      if (idx === -1) throw new Error('Data jurnal tidak ditemukan.');
      const updated = Object.assign({}, list[idx], check.data, {
        updatedAt: new Date().toISOString()
      });
      list[idx] = updated;
      writeDemoEntries(list);
      return updated;
    },

    deleteEntry: async function (id, auth) {
      const cleanId = String(id || '').trim();
      if (!cleanId) throw new Error('ID jurnal tidak valid.');

      if (getActiveScriptUrl()) {
        await requestGasPost({
          action: 'delete',
          auth: auth,
          id: cleanId
        });
        return true;
      }

      const actor = authenticateDemoUser(auth);
      if (actor.role !== 'guru') {
        throw new Error('Akses ditolak. Hanya role guru yang dapat menghapus data jurnal.');
      }
      const list = readDemoEntries();
      const filtered = list.filter(function (item) { return item.id !== cleanId; });
      writeDemoEntries(filtered);
      return true;
    }
  };

  // --- Session Helpers ---

  function readAuthSession() {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.username && parsed.password && parsed.role) {
        return parsed;
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  function writeAuthSession(session) {
    if (typeof sessionStorage === 'undefined') return;
    if (!session) {
      sessionStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
    } else {
      sessionStorage.setItem(STORAGE_KEYS.AUTH_SESSION, JSON.stringify(session));
    }
  }

  function performLogoutRedirect(targetPage) {
    writeAuthSession(null);
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
      sessionStorage.removeItem('jurnalkelas_admin_pin_session');
    }
    if (typeof window !== 'undefined' && window.location) {
      const dest = targetPage || 'index.html';
      const currentPath = (window.location.pathname || '').split('/').pop() || 'index.html';
      if (currentPath === dest && !window.location.hash) {
        window.location.reload();
      } else {
        window.location.replace(dest);
      }
    }
  }

  // --- UI Helpers ---

  function showToast(message, type) {
    if (typeof document === 'undefined') return;
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = 'toast toast-' + (type || 'info');
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(function () {
      toast.classList.add('toast-hide');
      setTimeout(function () {
        toast.remove();
      }, 250);
    }, 3500);
  }

  function updateModeBadge(badgeEl, bannerEl) {
    const info = getActiveScriptInfo();
    const mode = info.url ? 'spreadsheet' : 'demo';
    if (badgeEl) {
      if (mode === 'spreadsheet') {
        const suffix = info.url.slice(-10);
        const sourceLabel = info.source === 'env' ? '.env.local' : (info.source === 'cache' ? 'Koneksi GS' : 'config.js');
        badgeEl.textContent = 'Spreadsheet (' + sourceLabel + ' • ...' + suffix + ')';
        badgeEl.className = 'status-pill status-connected';
        badgeEl.title = info.url;
      } else {
        badgeEl.textContent = 'Mode Demo Lokal';
        badgeEl.className = 'status-pill status-demo';
        badgeEl.title = '';
      }
    }
    if (bannerEl) {
      bannerEl.hidden = mode === 'spreadsheet';
    }
  }

  function populateSelectOptions(selectEl, values, placeholder) {
    if (!selectEl) return;
    const current = selectEl.value;
    selectEl.innerHTML = '';
    const firstOpt = document.createElement('option');
    firstOpt.value = '';
    firstOpt.textContent = placeholder;
    selectEl.appendChild(firstOpt);

    values.forEach(function (val) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = val;
      selectEl.appendChild(opt);
    });

    if (values.indexOf(current) !== -1) {
      selectEl.value = current;
    }
  }

  function renderBannerPreview(imgEl, placeholderEl, captionEl, bannerData) {
    const rawUrl = bannerData && bannerData.url ? bannerData.url : '';
    const title = bannerData && bannerData.title ? bannerData.title : '';
    const norm = normalizeGoogleDriveImageUrl(rawUrl);

    if (captionEl) {
      captionEl.textContent = title || '';
      captionEl.hidden = !title;
    }

    if (!imgEl || !placeholderEl) return;

    if (!norm.primaryUrl) {
      imgEl.hidden = true;
      imgEl.removeAttribute('src');
      placeholderEl.hidden = false;
      return;
    }

    imgEl.dataset.fallbackUsed = '';
    imgEl.onerror = function () {
      if (norm.fallbackUrl && !imgEl.dataset.fallbackUsed) {
        imgEl.dataset.fallbackUsed = '1';
        imgEl.src = norm.fallbackUrl;
        return;
      }
      imgEl.hidden = true;
      placeholderEl.hidden = false;
    };
    imgEl.onload = function () {
      imgEl.hidden = false;
      placeholderEl.hidden = true;
    };
    imgEl.alt = title || 'Banner Jurnal Belajar Kelas (1920 x 1080 px)';
    imgEl.src = norm.primaryUrl;
  }

  function renderJournalRows(tbodyEl, cardsEl, entries, options) {
    const opts = options || {};
    const isAdmin = Boolean(opts.isAdmin);
    const list = Array.isArray(entries) ? entries : [];

    if (tbodyEl) {
      if (list.length === 0) {
        tbodyEl.innerHTML =
          '<tr><td colspan="' + (isAdmin ? 7 : 6) + '" class="empty-cell">' +
          'Belum ada data jurnal belajar yang sesuai filter.' +
          '</td></tr>';
      } else {
        tbodyEl.innerHTML = list.map(function (item) {
          const filledBy = String(item.filledBy || '').trim();
          const userBadge = filledBy && filledBy !== '-'
            ? '<span class="badge-user">@' + escapeHtml(filledBy) + '</span>'
            : '<span class="muted">-</span>';

          const actionsHtml = isAdmin
            ? '<td class="col-actions">' +
              '<button type="button" class="btn-icon btn-edit" data-action="edit" data-id="' + escapeHtml(item.id) + '" title="Edit entri">Edit</button>' +
              '<button type="button" class="btn-icon btn-delete" data-action="delete" data-id="' + escapeHtml(item.id) + '" title="Hapus entri">Hapus</button>' +
              '</td>'
            : '';

          return (
            '<tr>' +
            '<td class="col-date">' +
              '<div class="date-primary">' + escapeHtml(formatIndonesianDate(item.tanggal)) + '</div>' +
              '<div class="date-day">' + escapeHtml(item.hari) + '</div>' +
            '</td>' +
            '<td><span class="badge-kelas">' + escapeHtml(item.kelas) + '</span></td>' +
            '<td class="col-teacher">' + escapeHtml(item.namaGuru) + '</td>' +
            '<td class="col-materi">' + escapeHtml(item.materi) + '</td>' +
            '<td class="col-notes">' + (item.keterangan ? escapeHtml(item.keterangan) : '<span class="muted">-</span>') + '</td>' +
            '<td>' + userBadge + '</td>' +
            actionsHtml +
            '</tr>'
          );
        }).join('');
      }
    }

    if (cardsEl) {
      if (list.length === 0) {
        cardsEl.innerHTML = '<div class="empty-card">Belum ada data jurnal belajar yang sesuai filter.</div>';
      } else {
        cardsEl.innerHTML = list.map(function (item) {
          const filledBy = String(item.filledBy || '').trim();
          const filledByDisplay = filledBy && filledBy !== '-' ? '@' + filledBy : '-';
          const actionsHtml = isAdmin
            ? '<div class="card-actions">' +
              '<button type="button" class="btn-sm btn-secondary" data-action="edit" data-id="' + escapeHtml(item.id) + '">Edit</button>' +
              '<button type="button" class="btn-sm btn-danger" data-action="delete" data-id="' + escapeHtml(item.id) + '">Hapus</button>' +
              '</div>'
            : '';

          return (
            '<article class="journal-card">' +
              '<div class="journal-card-top">' +
                '<span class="badge-kelas">' + escapeHtml(item.kelas) + '</span>' +
                '<span class="card-date">' + escapeHtml(item.hari) + ', ' + escapeHtml(formatIndonesianDate(item.tanggal)) + '</span>' +
              '</div>' +
              '<h3 class="card-materi">' + escapeHtml(item.materi) + '</h3>' +
              '<p class="card-teacher"><strong>Guru:</strong> ' + escapeHtml(item.namaGuru) + '</p>' +
              '<p class="card-notes"><strong>Keterangan:</strong> ' + (item.keterangan ? escapeHtml(item.keterangan) : '-') + '</p>' +
              '<p class="card-filler"><strong>Pengisi:</strong> ' + escapeHtml(filledByDisplay) + '</p>' +
              actionsHtml +
            '</article>'
          );
        }).join('');
      }
    }
  }

  // --- Page Controllers ---

  function initPublicPage() {
    const cfg = getConfig();
    const titleEl = document.getElementById('app-title');
    const subtitleEl = document.getElementById('app-subtitle');
    if (titleEl && cfg.APP_TITLE) titleEl.textContent = cfg.APP_TITLE;
    if (subtitleEl && cfg.SCHOOL_NAME) subtitleEl.textContent = cfg.SCHOOL_NAME;

    const badgeEl = document.getElementById('connection-badge');
    const bannerEl = document.getElementById('demo-banner');
    updateModeBadge(badgeEl, bannerEl);

    // Info sesi aktif di header publik jika sedang login
    const session = readAuthSession();
    const publicUserChip = document.getElementById('public-user-chip');
    const publicLogoutBtn = document.getElementById('btn-public-logout');
    const navInputLink = document.getElementById('nav-input-jurnal');
    const navBannerLink = document.getElementById('nav-change-banner');
    const navLoginLink = document.getElementById('nav-login-link');
    if (publicLogoutBtn) {
      publicLogoutBtn.addEventListener('click', function () {
        performLogoutRedirect('index.html');
      });
    }
    if (session) {
      if (publicUserChip) {
        publicUserChip.textContent = '@' + session.username + ' (' + session.role + ')';
        publicUserChip.hidden = false;
      }
      if (publicLogoutBtn) {
        publicLogoutBtn.hidden = false;
      }
      if (navInputLink) navInputLink.hidden = false;
      if (navBannerLink && session.role === 'guru') {
        navBannerLink.hidden = false;
      }
      if (navLoginLink) navLoginLink.hidden = true;
    }

    const frontBannerImg = document.getElementById('front-banner-img');
    const frontBannerPlaceholder = document.getElementById('front-banner-placeholder');
    const frontBannerCaption = document.getElementById('front-banner-caption');

    const searchInput = document.getElementById('filter-query');
    const kelasSelect = document.getElementById('filter-kelas');
    const guruSelect = document.getElementById('filter-guru');
    const dateFromInput = document.getElementById('filter-date-from');
    const dateToInput = document.getElementById('filter-date-to');
    const resetBtn = document.getElementById('btn-reset-filter');
    const refreshBtn = document.getElementById('btn-refresh');
    const exportBtn = document.getElementById('btn-export-csv');
    const printBtn = document.getElementById('btn-print');

    const tbodyEl = document.getElementById('journal-tbody');
    const cardsEl = document.getElementById('journal-cards');
    const countInfoEl = document.getElementById('result-count');
    const loadingEl = document.getElementById('loading-indicator');

    let allEntries = [];
    let filteredEntries = [];

    function renderStats(entries) {
      const stats = computeStats(entries, getTodayISO());
      const setTxt = function (id, val) {
        const el = document.getElementById(id);
        if (el) el.textContent = String(val);
      };
      setTxt('stat-total', stats.totalEntries);
      setTxt('stat-today', stats.todayCount);
      setTxt('stat-classes', stats.totalClasses);
      setTxt('stat-teachers', stats.totalTeachers);
    }

    function applyFilterAndRender() {
      filteredEntries = filterEntries(allEntries, {
        query: searchInput ? searchInput.value : '',
        kelas: kelasSelect ? kelasSelect.value : '',
        guru: guruSelect ? guruSelect.value : '',
        dateFrom: dateFromInput ? dateFromInput.value : '',
        dateTo: dateToInput ? dateToInput.value : ''
      });

      renderJournalRows(tbodyEl, cardsEl, filteredEntries, { isAdmin: false });
      if (countInfoEl) {
        countInfoEl.textContent = 'Menampilkan ' + filteredEntries.length + ' dari ' + allEntries.length + ' entri';
      }
    }

    async function loadData() {
      if (loadingEl) loadingEl.hidden = false;
      try {
        const res = await Api.listWithBanner();
        allEntries = res.entries;
        renderBannerPreview(frontBannerImg, frontBannerPlaceholder, frontBannerCaption, res.banner);

        const kelasList = Array.from(new Set(allEntries.map(function (e) { return e.kelas; }).filter(Boolean))).sort();
        const guruList = Array.from(new Set(allEntries.map(function (e) { return e.namaGuru; }).filter(Boolean))).sort();
        populateSelectOptions(kelasSelect, kelasList, 'Semua Kelas');
        populateSelectOptions(guruSelect, guruList, 'Semua Guru');
        renderStats(allEntries);
        applyFilterAndRender();
      } catch (err) {
        showToast(err.message || 'Gagal memuat data jurnal.', 'error');
      } finally {
        if (loadingEl) loadingEl.hidden = true;
      }
    }

    [searchInput, kelasSelect, guruSelect, dateFromInput, dateToInput].forEach(function (el) {
      if (!el) return;
      el.addEventListener('input', applyFilterAndRender);
      el.addEventListener('change', applyFilterAndRender);
    });

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        if (searchInput) searchInput.value = '';
        if (kelasSelect) kelasSelect.value = '';
        if (guruSelect) guruSelect.value = '';
        if (dateFromInput) dateFromInput.value = '';
        if (dateToInput) dateToInput.value = '';
        applyFilterAndRender();
      });
    }

    if (refreshBtn) {
      refreshBtn.addEventListener('click', function () {
        loadData().then(function () {
          showToast('Data diperbarui.', 'success');
        });
      });
    }

    if (exportBtn) {
      exportBtn.addEventListener('click', function () {
        if (filteredEntries.length === 0) {
          showToast('Tidak ada data untuk diekspor.', 'info');
          return;
        }
        const csv = entriesToCsv(filteredEntries);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'jurnal-belajar-kelas-' + getTodayISO() + '.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      });
    }

    if (printBtn) {
      printBtn.addEventListener('click', function () {
        window.print();
      });
    }

    loadData();
  }

  function initAdminPage() {
    const cfg = getConfig();
    const badgeEl = document.getElementById('connection-badge');
    const bannerEl = document.getElementById('demo-banner');
    updateModeBadge(badgeEl, bannerEl);

    const loginPanel = document.getElementById('admin-login-panel');
    const inputSection = document.getElementById('input-jurnal');
    const navInputLink = document.getElementById('nav-admin-input');
    const navBannerLink = document.getElementById('nav-admin-banner');
    const navUsersLink = document.getElementById('nav-admin-users');
    const navPasswordLink = document.getElementById('nav-admin-password');
    const navLoginLink = document.getElementById('nav-admin-login');
    const loginForm = document.getElementById('login-form');
    const loginUsernameInput = document.getElementById('login-username-input');
    const loginPasswordInput = document.getElementById('login-password-input');
    const togglePassBtn = document.getElementById('btn-toggle-pin');
    const loginConnectionInfoEl = document.getElementById('login-connection-info');
    const loginErrorEl = document.getElementById('login-error');
    const resetLoginFormBtn = document.getElementById('btn-reset-login-form');
    const toggleResetPanelBtn = document.getElementById('btn-toggle-reset');
    const loginResetPanel = document.getElementById('login-reset-panel');
    const resetBrowserStateBtn = document.getElementById('btn-reset-browser-state');
    const resetRequestOtpForm = document.getElementById('reset-request-otp-form');
    const resetOtpUsernameInput = document.getElementById('reset-otp-username');
    const resetOtpStatusEl = document.getElementById('reset-otp-status');
    const resetConfirmOtpForm = document.getElementById('reset-confirm-otp-form');
    const resetOtpCodeInput = document.getElementById('reset-otp-code');
    const resetOtpNewPassInput = document.getElementById('reset-otp-new-password');
    const resetOtpConfirmPassInput = document.getElementById('reset-otp-confirm-password');

    const logoutBtn = document.getElementById('btn-logout');
    const sessionUserBadge = document.getElementById('session-user-badge');
    const inputFillerBadge = document.getElementById('input-filler-badge');
    const saveSuccessBox = document.getElementById('save-success-box');

    // Role panels
    const accountPanel = document.getElementById('account-panel');
    const adminOnlyNotice = document.getElementById('admin-only-notice');
    const guruWorkspace = document.getElementById('guru-workspace');

    // Rubah Password & Email Akun
    const changePasswordForm = document.getElementById('change-password-form');
    const oldPasswordInput = document.getElementById('old-password-input');
    const newPasswordInput = document.getElementById('new-password-input');
    const confirmPasswordInput = document.getElementById('confirm-password-input');
    const updateEmailForm = document.getElementById('update-email-form');
    const accountEmailInput = document.getElementById('account-email-input');

    // Kelola User (Khusus Role Guru)
    const addUserForm = document.getElementById('add-user-form');
    const newUserUsername = document.getElementById('new-user-username');
    const newUserName = document.getElementById('new-user-name');
    const newUserEmail = document.getElementById('new-user-email');
    const newUserPassword = document.getElementById('new-user-password');
    const newUserRole = document.getElementById('new-user-role');
    const usersTbody = document.getElementById('users-tbody');

    // Ganti Banner (Khusus Role Guru)
    const bannerForm = document.getElementById('banner-form');
    const bannerUrlInput = document.getElementById('banner-url-input');
    const bannerTitleInput = document.getElementById('banner-title-input');
    const resetBannerBtn = document.getElementById('btn-reset-banner');
    const previewBannerImg = document.getElementById('preview-banner-img');
    const previewBannerPlaceholder = document.getElementById('preview-banner-placeholder');
    const previewBannerCaption = document.getElementById('preview-banner-caption');

    // Settings URL GS
    const gsUrlInput = document.getElementById('gs-url-input');
    const saveGsBtn = document.getElementById('btn-save-gs-url');
    const resetGsBtn = document.getElementById('btn-reset-gs-url');
    const toggleSettingsBtn = document.getElementById('btn-toggle-settings');
    const settingsPanel = document.getElementById('gs-settings-panel');

    function renderLoginConnectionInfo() {
      if (!loginConnectionInfoEl) return;
      const info = getActiveScriptInfo();
      const labels = {
        env: '.env.local (GOOGLE_SCRIPT_BASE_URL)',
        cache: 'Cache Browser (Koneksi GS)',
        config: 'config.js',
        demo: 'Mode Demo Lokal'
      };
      const sourceLabel = labels[info.source] || info.source;
      if (info.url) {
        loginConnectionInfoEl.textContent =
          'Koneksi aktif: ' + sourceLabel + ' (' + getShortScriptLabel(info.url) + ')';
      } else {
        loginConnectionInfoEl.textContent =
          'Koneksi aktif: Mode Demo Lokal (.env.local / env-config.js belum termuat).';
      }
    }

    if (gsUrlInput) {
      gsUrlInput.value = getActiveScriptUrl();
    }
    renderLoginConnectionInfo();

    // Form Jurnal
    const journalForm = document.getElementById('journal-form');
    const formTitleEl = document.getElementById('form-title');
    const editIdInput = document.getElementById('entry-id');
    const kelasInput = document.getElementById('input-kelas');
    const guruInput = document.getElementById('input-guru');
    const materiInput = document.getElementById('input-materi');
    const tanggalInput = document.getElementById('input-tanggal');
    const hariSelect = document.getElementById('input-hari');
    const keteranganInput = document.getElementById('input-keterangan');
    const submitBtn = document.getElementById('btn-submit-entry');
    const cancelEditBtn = document.getElementById('btn-cancel-edit');
    const classDatalist = document.getElementById('kelas-suggestions');

    const adminSearchInput = document.getElementById('admin-search');
    const tbodyEl = document.getElementById('admin-journal-tbody');
    const cardsEl = document.getElementById('admin-journal-cards');
    const countEl = document.getElementById('admin-entry-count');

    let allEntries = [];
    let activeSession = readAuthSession();

    if (classDatalist && Array.isArray(cfg.CLASS_SUGGESTIONS)) {
      classDatalist.innerHTML = cfg.CLASS_SUGGESTIONS.map(function (c) {
        return '<option value="' + escapeHtml(c) + '"></option>';
      }).join('');
    }

    function setDefaultDateAndDay() {
      const today = getTodayISO();
      if (tanggalInput && !tanggalInput.value) {
        tanggalInput.value = today;
      }
      if (tanggalInput && hariSelect) {
        const autoDay = getIndonesianDayName(tanggalInput.value);
        if (autoDay) hariSelect.value = autoDay;
      }
    }

    if (tanggalInput) {
      tanggalInput.addEventListener('change', function () {
        const autoDay = getIndonesianDayName(tanggalInput.value);
        if (autoDay && hariSelect) {
          hariSelect.value = autoDay;
        }
      });
    }

    function resetJournalForm() {
      if (journalForm) journalForm.reset();
      if (editIdInput) editIdInput.value = '';
      if (formTitleEl) formTitleEl.textContent = 'Input Jurnal Belajar Baru';
      if (submitBtn) submitBtn.textContent = 'Simpan Data Jurnal';
      if (cancelEditBtn) cancelEditBtn.hidden = true;
      setDefaultDateAndDay();
    }

    function enterEditMode(entry) {
      if (!entry) return;
      editIdInput.value = entry.id || '';
      kelasInput.value = entry.kelas || '';
      guruInput.value = entry.namaGuru || '';
      materiInput.value = entry.materi || '';
      tanggalInput.value = entry.tanggal || getTodayISO();
      hariSelect.value = entry.hari || getIndonesianDayName(tanggalInput.value) || 'Senin';
      keteranganInput.value = entry.keterangan || '';

      formTitleEl.textContent = 'Edit Jurnal (' + entry.kelas + ')';
      submitBtn.textContent = 'Perbarui Data';
      cancelEditBtn.hidden = false;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function renderAdminList() {
      const filtered = filterEntries(allEntries, {
        query: adminSearchInput ? adminSearchInput.value : ''
      });
      renderJournalRows(tbodyEl, cardsEl, filtered, { isAdmin: true });
      if (countEl) {
        countEl.textContent = filtered.length + ' entri tersimpan';
      }
    }

    function renderUsersList(users) {
      if (!usersTbody) return;
      const list = Array.isArray(users) ? users : [];
      if (list.length === 0) {
        usersTbody.innerHTML = '<tr><td colspan="5" class="empty-cell">Belum ada user terdaftar.</td></tr>';
        return;
      }
      const currentUsername = activeSession ? activeSession.username.toLowerCase() : '';
      usersTbody.innerHTML = list.map(function (u) {
        const isSelf = u.username.toLowerCase() === currentUsername;
        const roleBadge = u.role === 'guru'
          ? '<span class="badge-role badge-role-guru">guru (Kelola &amp; Tambah User)</span>'
          : '<span class="badge-role badge-role-admin">admin (Hanya Input)</span>';
        const emailCell = u.email ? escapeHtml(u.email) : '<span class="muted">-</span>';
        const actionBtn = isSelf
          ? '<span class="muted">Akun aktif</span>'
          : '<button type="button" class="btn-icon btn-delete" data-user-action="delete" data-username="' + escapeHtml(u.username) + '">Hapus</button>';

        return (
          '<tr>' +
          '<td><strong>@' + escapeHtml(u.username) + '</strong></td>' +
          '<td>' + escapeHtml(u.nama) + '</td>' +
          '<td>' + emailCell + '</td>' +
          '<td>' + roleBadge + '</td>' +
          '<td>' + actionBtn + '</td>' +
          '</tr>'
        );
      }).join('');
    }

    async function loadGuruData() {
      if (!activeSession || activeSession.role !== 'guru') return;
      const auth = { username: activeSession.username, password: activeSession.password };
      try {
        const results = await Promise.all([
          Api.listWithBanner(),
          Api.listUsers(auth)
        ]);
        allEntries = results[0].entries;
        renderAdminList();
        renderUsersList(results[1]);

        const banner = results[0].banner || { url: '', title: '' };
        if (bannerUrlInput) bannerUrlInput.value = banner.url || '';
        if (bannerTitleInput) bannerTitleInput.value = banner.title || '';
        renderBannerPreview(previewBannerImg, previewBannerPlaceholder, previewBannerCaption, banner);
      } catch (err) {
        showToast(err.message || 'Gagal memuat data pengelola.', 'error');
      }
    }

    function applySessionUI(session) {
      activeSession = session;
      const loggedIn = Boolean(session);
      const isGuru = Boolean(session && session.role === 'guru');
      const isAdminRole = Boolean(session && session.role === 'admin');

      if (loginPanel) loginPanel.hidden = loggedIn;
      if (inputSection) inputSection.hidden = !loggedIn;
      if (navInputLink) navInputLink.hidden = !loggedIn;
      if (navBannerLink) navBannerLink.hidden = !isGuru;
      if (navUsersLink) navUsersLink.hidden = !isGuru;
      if (navPasswordLink) navPasswordLink.hidden = !loggedIn;
      if (toggleSettingsBtn) toggleSettingsBtn.hidden = !loggedIn;
      if (!loggedIn && settingsPanel) settingsPanel.hidden = true;
      if (navLoginLink) navLoginLink.hidden = loggedIn;
      if (logoutBtn) logoutBtn.hidden = !loggedIn;
      if (accountPanel) accountPanel.hidden = !loggedIn;
      if (adminOnlyNotice) adminOnlyNotice.hidden = !isAdminRole;
      if (guruWorkspace) guruWorkspace.hidden = !isGuru;

      if (sessionUserBadge) {
        if (loggedIn) {
          sessionUserBadge.textContent = '@' + session.username + ' • Role: ' + session.role;
          sessionUserBadge.hidden = false;
        } else {
          sessionUserBadge.hidden = true;
        }
      }

      if (inputFillerBadge) {
        if (loggedIn) {
          inputFillerBadge.textContent = 'Pengisi: @' + session.username + ' (' + session.role + ')';
          inputFillerBadge.className = 'badge-open badge-logged';
        } else {
          inputFillerBadge.textContent = '';
        }
      }

      if (accountEmailInput) {
        accountEmailInput.value = (session && session.email) ? session.email : '';
      }

      if (isGuru) {
        loadGuruData();
      } else if (editIdInput && editIdInput.value) {
        resetJournalForm();
      }
    }

    resetJournalForm();

    if (togglePassBtn && loginPasswordInput) {
      togglePassBtn.addEventListener('click', function () {
        const isHidden = loginPasswordInput.type === 'password';
        loginPasswordInput.type = isHidden ? 'text' : 'password';
        togglePassBtn.textContent = isHidden ? 'Sembunyikan' : 'Tampilkan';
      });
    }

    if (toggleSettingsBtn && settingsPanel) {
      toggleSettingsBtn.addEventListener('click', function () {
        settingsPanel.hidden = !settingsPanel.hidden;
      });
    }

    if (saveGsBtn && gsUrlInput) {
      saveGsBtn.addEventListener('click', function () {
        const val = gsUrlInput.value.trim();
        if (val && !/^https:\/\/script\.google\.com\//i.test(val)) {
          showToast('URL harus berupa URL Web App Google Apps Script (https://script.google.com/...).', 'error');
          return;
        }
        setCustomScriptUrl(val);
        updateModeBadge(badgeEl, bannerEl);
        renderLoginConnectionInfo();
        showToast(val ? 'URL Google Apps Script disimpan.' : 'Beralih ke Mode Demo Lokal.', 'success');
        if (activeSession) {
          writeAuthSession(null);
          applySessionUI(null);
        }
      });
    }

    if (resetGsBtn && gsUrlInput) {
      resetGsBtn.addEventListener('click', function () {
        gsUrlInput.value = '';
        setCustomScriptUrl('');
        updateModeBadge(badgeEl, bannerEl);
        renderLoginConnectionInfo();
        showToast('Kembali menggunakan konfigurasi default.', 'info');
      });
    }

    if (loginForm) {
      loginForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (loginErrorEl) loginErrorEl.hidden = true;
        const username = loginUsernameInput ? loginUsernameInput.value.trim() : '';
        const password = loginPasswordInput ? loginPasswordInput.value : '';
        const btn = loginForm.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;

        try {
          const user = await Api.login(username, password);
          const sessionObj = {
            username: user.username,
            nama: user.nama,
            role: user.role,
            email: user.email || '',
            password: password
          };
          writeAuthSession(sessionObj);
          if (loginPasswordInput) loginPasswordInput.value = '';
          applySessionUI(sessionObj);
          showToast('Selamat datang, @' + user.username + ' (' + user.role + ').', 'success');
        } catch (err) {
          if (loginErrorEl) {
            loginErrorEl.textContent = err.message || 'Username atau password salah.';
            loginErrorEl.hidden = false;
          }
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    let pendingResetUsername = '';

    if (resetLoginFormBtn) {
      resetLoginFormBtn.addEventListener('click', function () {
        if (loginForm) loginForm.reset();
        if (loginErrorEl) {
          loginErrorEl.textContent = '';
          loginErrorEl.hidden = true;
        }
        if (loginUsernameInput) loginUsernameInput.focus();
      });
    }

    if (toggleResetPanelBtn && loginResetPanel) {
      toggleResetPanelBtn.addEventListener('click', function () {
        loginResetPanel.hidden = !loginResetPanel.hidden;
      });
    }

    if (resetBrowserStateBtn) {
      resetBrowserStateBtn.addEventListener('click', function () {
        Api.resetBrowserConnection();
        if (gsUrlInput) gsUrlInput.value = getActiveScriptUrl();
        updateModeBadge(badgeEl, bannerEl);
        renderLoginConnectionInfo();
        if (loginErrorEl) {
          loginErrorEl.textContent = '';
          loginErrorEl.hidden = true;
        }
        showToast('Koneksi browser, sesi, dan cache lokal berhasil direset.', 'success');
      });
    }

    if (resetRequestOtpForm) {
      resetRequestOtpForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        const username = resetOtpUsernameInput ? resetOtpUsernameInput.value.trim() : '';
        const btn = resetRequestOtpForm.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        if (resetOtpStatusEl) resetOtpStatusEl.hidden = true;

        try {
          const res = await Api.requestPasswordReset(username);
          pendingResetUsername = username.toLowerCase();
          if (resetOtpStatusEl) {
            resetOtpStatusEl.textContent = res.message;
            resetOtpStatusEl.hidden = false;
          }
          if (resetConfirmOtpForm) resetConfirmOtpForm.hidden = false;
          showToast('Kode reset password dikirim ke email.', 'success');
        } catch (err) {
          showToast(err.message || 'Gagal mengirim kode reset ke email.', 'error');
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    if (resetConfirmOtpForm) {
      resetConfirmOtpForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        const username = pendingResetUsername || (resetOtpUsernameInput ? resetOtpUsernameInput.value.trim() : '');
        const code = resetOtpCodeInput ? resetOtpCodeInput.value.trim() : '';
        const newPass = resetOtpNewPassInput ? resetOtpNewPassInput.value : '';
        const confirmPass = resetOtpConfirmPassInput ? resetOtpConfirmPassInput.value : '';

        if (newPass.length < 4) {
          showToast('Password baru minimal 4 karakter.', 'error');
          return;
        }
        if (newPass !== confirmPass) {
          showToast('Konfirmasi password baru tidak sama.', 'error');
          return;
        }

        const btn = resetConfirmOtpForm.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          const msg = await Api.confirmPasswordReset(username, code, newPass);
          resetConfirmOtpForm.reset();
          resetConfirmOtpForm.hidden = true;
          if (resetRequestOtpForm) resetRequestOtpForm.reset();
          if (resetOtpStatusEl) resetOtpStatusEl.hidden = true;
          if (loginResetPanel) loginResetPanel.hidden = true;
          if (loginErrorEl) loginErrorEl.hidden = true;
          if (loginUsernameInput) loginUsernameInput.value = username;
          showToast(msg, 'success');
        } catch (err) {
          showToast(err.message || 'Gagal memverifikasi kode reset.', 'error');
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    // Saat tekan Keluar / Logout -> langsung keluar ke Halaman Publik (index.html)
    if (logoutBtn) {
      logoutBtn.addEventListener('click', function () {
        performLogoutRedirect('index.html');
      });
    }

    // Form Update Email Akun (Admin & Guru)
    if (updateEmailForm) {
      updateEmailForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (!activeSession) return;
        const emailVal = accountEmailInput ? accountEmailInput.value.trim() : '';
        const btn = updateEmailForm.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          const savedEmail = await Api.updateEmail(
            { username: activeSession.username, password: activeSession.password },
            emailVal
          );
          activeSession.email = savedEmail;
          writeAuthSession(activeSession);
          showToast('Email pemulihan akun berhasil disimpan.', 'success');
        } catch (err) {
          showToast(err.message || 'Gagal menyimpan email akun.', 'error');
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    // Form Rubah Password (berlaku untuk role admin maupun guru)
    if (changePasswordForm) {
      changePasswordForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (!activeSession) return;
        const oldPass = oldPasswordInput ? oldPasswordInput.value : '';
        const newPass = newPasswordInput ? newPasswordInput.value : '';
        const confirmPass = confirmPasswordInput ? confirmPasswordInput.value : '';

        if (oldPass !== activeSession.password) {
          showToast('Password lama tidak sesuai.', 'error');
          return;
        }
        if (newPass.length < 4) {
          showToast('Password baru minimal 4 karakter.', 'error');
          return;
        }
        if (newPass !== confirmPass) {
          showToast('Konfirmasi password baru tidak sama.', 'error');
          return;
        }

        const btn = changePasswordForm.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          await Api.changePassword(
            { username: activeSession.username, password: oldPass },
            newPass
          );
          activeSession.password = newPass;
          writeAuthSession(activeSession);
          changePasswordForm.reset();
          showToast('Password berhasil diubah.', 'success');
        } catch (err) {
          showToast(err.message || 'Gagal mengubah password.', 'error');
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    // Form Tambah User Baru (Khusus Role Guru)
    if (addUserForm) {
      addUserForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (!activeSession || activeSession.role !== 'guru') return;
        const btn = addUserForm.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;

        try {
          await Api.addUser(
            {
              username: newUserUsername.value,
              nama: newUserName.value,
              email: newUserEmail ? newUserEmail.value : '',
              password: newUserPassword.value,
              role: newUserRole.value
            },
            { username: activeSession.username, password: activeSession.password }
          );
          addUserForm.reset();
          showToast('User baru berhasil ditambahkan.', 'success');
          await loadGuruData();
        } catch (err) {
          showToast(err.message || 'Gagal menambah user baru.', 'error');
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    if (usersTbody) {
      usersTbody.addEventListener('click', async function (e) {
        const btn = e.target.closest('button[data-user-action="delete"]');
        if (!btn || !activeSession) return;
        const target = btn.getAttribute('data-username');
        if (!window.confirm('Hapus akun @' + target + '?')) return;
        try {
          await Api.deleteUser(target, {
            username: activeSession.username,
            password: activeSession.password
          });
          showToast('User @' + target + ' dihapus.', 'success');
          await loadGuruData();
        } catch (err) {
          showToast(err.message || 'Gagal menghapus user.', 'error');
        }
      });
    }

    // Live Preview & Simpan Banner 1920x1080 (Khusus Role Guru)
    if (bannerUrlInput || bannerTitleInput) {
      const updatePreview = function () {
        renderBannerPreview(previewBannerImg, previewBannerPlaceholder, previewBannerCaption, {
          url: bannerUrlInput ? bannerUrlInput.value : '',
          title: bannerTitleInput ? bannerTitleInput.value : ''
        });
      };
      if (bannerUrlInput) bannerUrlInput.addEventListener('input', updatePreview);
      if (bannerTitleInput) bannerTitleInput.addEventListener('input', updatePreview);
    }

    if (bannerForm) {
      bannerForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (!activeSession || activeSession.role !== 'guru') return;
        const btn = bannerForm.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          await Api.saveBanner(
            {
              url: bannerUrlInput ? bannerUrlInput.value : '',
              title: bannerTitleInput ? bannerTitleInput.value : ''
            },
            { username: activeSession.username, password: activeSession.password }
          );
          showToast('Banner halaman depan berhasil disimpan.', 'success');
        } catch (err) {
          showToast(err.message || 'Gagal menyimpan banner.', 'error');
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    if (resetBannerBtn) {
      resetBannerBtn.addEventListener('click', async function () {
        if (!activeSession || activeSession.role !== 'guru') return;
        if (!window.confirm('Kembalikan banner halaman depan ke tampilan default?')) return;
        try {
          await Api.saveBanner(
            { url: '', title: '' },
            { username: activeSession.username, password: activeSession.password }
          );
          if (bannerUrlInput) bannerUrlInput.value = '';
          if (bannerTitleInput) bannerTitleInput.value = '';
          renderBannerPreview(previewBannerImg, previewBannerPlaceholder, previewBannerCaption, { url: '', title: '' });
          showToast('Banner dikembalikan ke default.', 'info');
        } catch (err) {
          showToast(err.message || 'Gagal mereset banner.', 'error');
        }
      });
    }

    // Form Input / Edit Jurnal
    if (journalForm) {
      journalForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (saveSuccessBox) saveSuccessBox.hidden = true;
        const payload = {
          id: editIdInput ? editIdInput.value.trim() : '',
          kelas: kelasInput.value,
          namaGuru: guruInput.value,
          materi: materiInput.value,
          hari: hariSelect.value,
          tanggal: tanggalInput.value,
          keterangan: keteranganInput.value
        };

        if (!activeSession) {
          showToast('Silakan login terlebih dahulu untuk menginput data jurnal.', 'error');
          return;
        }
        const auth = { username: activeSession.username, password: activeSession.password };

        submitBtn.disabled = true;
        const originalText = submitBtn.textContent;
        submitBtn.textContent = 'Menyimpan...';

        try {
          if (payload.id) {
            await Api.updateEntry(payload, auth);
            showToast('Data jurnal berhasil diperbarui.', 'success');
          } else {
            const saved = await Api.createEntry(payload, auth);
            showToast('Jurnal baru berhasil disimpan (@' + saved.filledBy + ').', 'success');
            if (saveSuccessBox) saveSuccessBox.hidden = false;
          }
          resetJournalForm();
          if (activeSession && activeSession.role === 'guru') {
            await loadGuruData();
          }
        } catch (err) {
          showToast(err.message || 'Gagal menyimpan data jurnal.', 'error');
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = originalText;
        }
      });
    }

    if (cancelEditBtn) {
      cancelEditBtn.addEventListener('click', resetJournalForm);
    }

    if (adminSearchInput) {
      adminSearchInput.addEventListener('input', renderAdminList);
    }

    async function handleListClick(e) {
      const btn = e.target.closest('button[data-action]');
      if (!btn || !activeSession) return;
      const action = btn.getAttribute('data-action');
      const id = btn.getAttribute('data-id');
      const targetEntry = allEntries.find(function (item) { return item.id === id; });

      if (action === 'edit' && targetEntry) {
        enterEditMode(targetEntry);
      } else if (action === 'delete' && targetEntry) {
        const ok = window.confirm('Hapus jurnal kelas ' + targetEntry.kelas + ' (' + formatIndonesianDate(targetEntry.tanggal) + ')?');
        if (!ok) return;
        try {
          await Api.deleteEntry(id, {
            username: activeSession.username,
            password: activeSession.password
          });
          showToast('Entri jurnal dihapus.', 'success');
          await loadGuruData();
        } catch (err) {
          showToast(err.message || 'Gagal menghapus data.', 'error');
        }
      }
    }

    if (tbodyEl) tbodyEl.addEventListener('click', handleListClick);
    if (cardsEl) cardsEl.addEventListener('click', handleListClick);

    // Cek sesi tersimpan saat halaman dibuka
    if (activeSession) {
      applySessionUI(activeSession);
      Api.login(activeSession.username, activeSession.password)
        .then(function (verifiedUser) {
          const refreshed = {
            username: verifiedUser.username,
            nama: verifiedUser.nama,
            role: verifiedUser.role,
            password: activeSession.password
          };
          writeAuthSession(refreshed);
        })
        .catch(function () {
          writeAuthSession(null);
          applySessionUI(null);
        });
    } else {
      applySessionUI(null);
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      const page = document.body.getAttribute('data-page');
      if (page === 'public') initPublicPage();
      if (page === 'admin') initAdminPage();
    });
  }

  const exported = {
    DAYS_ID: DAYS_ID,
    MONTHS_ID: MONTHS_ID,
    getTodayISO: getTodayISO,
    getIndonesianDayName: getIndonesianDayName,
    formatIndonesianDate: formatIndonesianDate,
    escapeHtml: escapeHtml,
    normalizeGoogleDriveImageUrl: normalizeGoogleDriveImageUrl,
    validateJournalInput: validateJournalInput,
    filterEntries: filterEntries,
    computeStats: computeStats,
    entriesToCsv: entriesToCsv,
    sortEntriesDesc: sortEntriesDesc,
    getActiveScriptInfo: getActiveScriptInfo,
    Api: Api
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.JurnalApp = exported;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : global));
