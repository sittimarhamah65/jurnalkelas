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
    DEMO_ENTRIES: 'jurnalkelas_demo_entries_v1',
    CUSTOM_GS_URL: 'jurnalkelas_custom_gs_url',
    ADMIN_PIN_SESSION: 'jurnalkelas_admin_pin_session'
  };

  /**
   * Mengembalikan tanggal hari ini dalam format YYYY-MM-DD (waktu lokal).
   */
  function getTodayISO(now) {
    const d = now instanceof Date ? now : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  /**
   * Menghitung nama hari dalam bahasa Indonesia dari string tanggal YYYY-MM-DD.
   */
  function getIndonesianDayName(dateStr) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr).trim())) {
      return '';
    }
    const parts = String(dateStr).trim().split('-').map(Number);
    const localDate = new Date(parts[0], parts[1] - 1, parts[2]);
    if (isNaN(localDate.getTime())) return '';
    return DAYS_ID[localDate.getDay()] || '';
  }

  /**
   * Memformat YYYY-MM-DD menjadi "10 Desember 2026".
   */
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

  /**
   * Sanitasi teks untuk mencegah XSS saat merender HTML.
   */
  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Validasi input jurnal kelas sebelum dikirim ke Apps Script.
   */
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

  /**
   * Filter daftar entri jurnal berdasarkan kata kunci, kelas, guru, dan rentang tanggal.
   */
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
          item.keterangan
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });
  }

  /**
   * Menghitung statistik ringkas dari daftar entri jurnal.
   */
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

  /**
   * Mengonversi array entri jurnal ke format CSV aman (RFC 4180 + anti formula injection).
   */
  function entriesToCsv(entries) {
    const headers = ['Tanggal', 'Hari', 'Kelas', 'Nama Guru', 'Materi', 'Keterangan'];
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
        item.keterangan || ''
      ].map(safeCell).join(','));
    });

    return '\uFEFF' + rows.join('\r\n');
  }

  /**
   * Mengurutkan entri dari tanggal terbaru.
   */
  function sortEntriesDesc(entries) {
    return entries.slice().sort(function (a, b) {
      if ((a.tanggal || '') !== (b.tanggal || '')) {
        return (b.tanggal || '').localeCompare(a.tanggal || '');
      }
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }

  // --- Data & API Client (Google Apps Script + Demo LocalStorage Fallback) ---

  function getConfig() {
    return (root.JURNAL_CONFIG) || {};
  }

  function getEnvConfig() {
    return (root.__ENV_LOCAL__) || {};
  }

  function getActiveScriptUrl() {
    if (typeof localStorage !== 'undefined') {
      const override = localStorage.getItem(STORAGE_KEYS.CUSTOM_GS_URL);
      if (override && override.trim()) return override.trim();
    }
    const envUrl = String(getEnvConfig().APPS_SCRIPT_URL || '').trim();
    if (envUrl) return envUrl;
    return String(getConfig().APPS_SCRIPT_URL || '').trim();
  }

  function setCustomScriptUrl(url) {
    if (typeof localStorage === 'undefined') return;
    const clean = String(url || '').trim();
    if (clean) {
      localStorage.setItem(STORAGE_KEYS.CUSTOM_GS_URL, clean);
    } else {
      localStorage.removeItem(STORAGE_KEYS.CUSTOM_GS_URL);
    }
  }

  function isAppsScriptConnected() {
    const url = getActiveScriptUrl();
    return Boolean(url && /^https:\/\/script\.google\.com\//i.test(url));
  }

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
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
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

  async function requestGasPost(payload) {
    const baseUrl = getActiveScriptUrl();
    // Menggunakan text/plain agar browser tidak mengirim preflight OPTIONS ke Google Apps Script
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
      throw new Error(json.error || 'Operasi gagal pada Google Apps Script.');
    }
    return json;
  }

  const Api = {
    getMode: function () {
      return getActiveScriptUrl() ? 'spreadsheet' : 'demo';
    },

    listEntries: async function () {
      if (getActiveScriptUrl()) {
        const res = await requestGasGet({ action: 'list' });
        return sortEntriesDesc(Array.isArray(res.data) ? res.data : []);
      }
      return readDemoEntries();
    },

    verifyAdminPin: async function (pin) {
      const cleanPin = String(pin || '').trim();
      if (!cleanPin) throw new Error('PIN Admin wajib diisi.');

      if (getActiveScriptUrl()) {
        await requestGasPost({ action: 'verify', adminPin: cleanPin });
        return true;
      }

      const expected = String(getConfig().DEMO_ADMIN_PIN || 'admin123');
      if (cleanPin !== expected) {
        throw new Error('PIN Admin yang dimasukkan salah.');
      }
      return true;
    },

    createEntry: async function (entryData) {
      const check = validateJournalInput(entryData);
      if (!check.valid) {
        throw new Error(check.errors.join(' '));
      }

      if (getActiveScriptUrl()) {
        const res = await requestGasPost({
          action: 'create',
          data: check.data
        });
        return res.data;
      }

      const list = readDemoEntries();
      const nowIso = new Date().toISOString();
      const newEntry = Object.assign({}, check.data, {
        id: 'DEMO-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
        createdAt: nowIso,
        updatedAt: nowIso
      });
      list.unshift(newEntry);
      writeDemoEntries(list);
      return newEntry;
    },

    updateEntry: async function (entryData, adminPin) {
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
          adminPin: adminPin,
          data: check.data
        });
        return res.data;
      }

      await Api.verifyAdminPin(adminPin);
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

    deleteEntry: async function (id, adminPin) {
      const cleanId = String(id || '').trim();
      if (!cleanId) throw new Error('ID jurnal tidak valid.');

      if (getActiveScriptUrl()) {
        await requestGasPost({
          action: 'delete',
          adminPin: adminPin,
          id: cleanId
        });
        return true;
      }

      await Api.verifyAdminPin(adminPin);
      const list = readDemoEntries();
      const filtered = list.filter(function (item) { return item.id !== cleanId; });
      writeDemoEntries(filtered);
      return true;
    }
  };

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
    const mode = Api.getMode();
    if (badgeEl) {
      if (mode === 'spreadsheet') {
        badgeEl.textContent = 'Terhubung ke Google Spreadsheet';
        badgeEl.className = 'status-pill status-connected';
      } else {
        badgeEl.textContent = 'Mode Demo Lokal';
        badgeEl.className = 'status-pill status-demo';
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

  function renderJournalRows(tbodyEl, cardsEl, entries, options) {
    const opts = options || {};
    const isAdmin = Boolean(opts.isAdmin);
    const list = Array.isArray(entries) ? entries : [];

    if (tbodyEl) {
      if (list.length === 0) {
        tbodyEl.innerHTML =
          '<tr><td colspan="' + (isAdmin ? 6 : 5) + '" class="empty-cell">' +
          'Belum ada data jurnal belajar yang sesuai filter.' +
          '</td></tr>';
      } else {
        tbodyEl.innerHTML = list.map(function (item) {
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
        allEntries = await Api.listEntries();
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
    const managePanel = document.getElementById('admin-manage-panel');
    const loginForm = document.getElementById('login-form');
    const pinInput = document.getElementById('admin-pin-input');
    const togglePinBtn = document.getElementById('btn-toggle-pin');
    const loginErrorEl = document.getElementById('login-error');
    const logoutBtn = document.getElementById('btn-logout');
    const saveSuccessBox = document.getElementById('save-success-box');

    // Settings URL GS
    const gsUrlInput = document.getElementById('gs-url-input');
    const saveGsBtn = document.getElementById('btn-save-gs-url');
    const resetGsBtn = document.getElementById('btn-reset-gs-url');
    const toggleSettingsBtn = document.getElementById('btn-toggle-settings');
    const settingsPanel = document.getElementById('gs-settings-panel');

    if (gsUrlInput) {
      gsUrlInput.value = getActiveScriptUrl();
    }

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
    let activePin = sessionStorage.getItem(STORAGE_KEYS.ADMIN_PIN_SESSION) || '';

    // Isi datalist kelas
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
      if (submitBtn) submitBtn.textContent = 'Simpan ke Spreadsheet';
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

    async function loadAdminData() {
      try {
        allEntries = await Api.listEntries();
        renderAdminList();
      } catch (err) {
        showToast(err.message || 'Gagal mengambil data.', 'error');
      }
    }

    function showAdminManagement(unlocked) {
      if (loginPanel) loginPanel.hidden = unlocked;
      if (managePanel) managePanel.hidden = !unlocked;
      if (logoutBtn) logoutBtn.hidden = !unlocked;
      if (unlocked) {
        loadAdminData();
      } else {
        if (editIdInput && editIdInput.value) {
          resetJournalForm();
        }
      }
    }

    resetJournalForm();

    if (togglePinBtn && pinInput) {
      togglePinBtn.addEventListener('click', function () {
        const isHidden = pinInput.type === 'password';
        pinInput.type = isHidden ? 'text' : 'password';
        togglePinBtn.textContent = isHidden ? 'Sembunyikan' : 'Tampilkan';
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
        showToast(val ? 'URL Google Apps Script disimpan.' : 'Beralih ke Mode Demo Lokal.', 'success');
        if (activePin) {
          sessionStorage.removeItem(STORAGE_KEYS.ADMIN_PIN_SESSION);
          activePin = '';
          showAdminManagement(false);
        }
      });
    }

    if (resetGsBtn && gsUrlInput) {
      resetGsBtn.addEventListener('click', function () {
        gsUrlInput.value = '';
        setCustomScriptUrl('');
        updateModeBadge(badgeEl, bannerEl);
        showToast('Kembali menggunakan konfigurasi default.', 'info');
      });
    }

    if (loginForm) {
      loginForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (loginErrorEl) loginErrorEl.hidden = true;
        const pin = pinInput ? pinInput.value.trim() : '';
        const btn = loginForm.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;

        try {
          await Api.verifyAdminPin(pin);
          activePin = pin;
          sessionStorage.setItem(STORAGE_KEYS.ADMIN_PIN_SESSION, pin);
          if (pinInput) pinInput.value = '';
          showAdminManagement(true);
          showToast('Berhasil masuk ke Dashboard Kelola Admin.', 'success');
          if (managePanel) {
            managePanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        } catch (err) {
          if (loginErrorEl) {
            loginErrorEl.textContent = err.message || 'PIN Admin tidak valid.';
            loginErrorEl.hidden = false;
          }
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    if (logoutBtn) {
      logoutBtn.addEventListener('click', function () {
        activePin = '';
        sessionStorage.removeItem(STORAGE_KEYS.ADMIN_PIN_SESSION);
        showAdminManagement(false);
        showToast('Sesi Admin ditutup.', 'info');
      });
    }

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

        submitBtn.disabled = true;
        const originalText = submitBtn.textContent;
        submitBtn.textContent = 'Menyimpan...';

        try {
          if (payload.id) {
            await Api.updateEntry(payload, activePin);
            showToast('Data jurnal berhasil diperbarui.', 'success');
          } else {
            await Api.createEntry(payload);
            showToast('Jurnal baru berhasil disimpan.', 'success');
            if (saveSuccessBox) saveSuccessBox.hidden = false;
          }
          resetJournalForm();
          if (activePin) {
            await loadAdminData();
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
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const id = btn.getAttribute('data-id');
      const targetEntry = allEntries.find(function (item) { return item.id === id; });

      if (action === 'edit' && targetEntry) {
        enterEditMode(targetEntry);
      } else if (action === 'delete' && targetEntry) {
        const ok = window.confirm('Hapus jurnal kelas ' + targetEntry.kelas + ' (' + formatIndonesianDate(targetEntry.tanggal) + ')?');
        if (!ok) return;
        try {
          await Api.deleteEntry(id, activePin);
          showToast('Entri jurnal dihapus.', 'success');
          await loadAdminData();
        } catch (err) {
          showToast(err.message || 'Gagal menghapus data.', 'error');
        }
      }
    }

    if (tbodyEl) tbodyEl.addEventListener('click', handleListClick);
    if (cardsEl) cardsEl.addEventListener('click', handleListClick);

    // Cek sesi PIN tersimpan saat reload
    if (activePin) {
      Api.verifyAdminPin(activePin)
        .then(function () {
          showAdminManagement(true);
        })
        .catch(function () {
          activePin = '';
          sessionStorage.removeItem(STORAGE_KEYS.ADMIN_PIN_SESSION);
          showAdminManagement(false);
        });
    } else {
      showAdminManagement(false);
    }
  }

  // Auto-init saat berada di browser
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
    validateJournalInput: validateJournalInput,
    filterEntries: filterEntries,
    computeStats: computeStats,
    entriesToCsv: entriesToCsv,
    sortEntriesDesc: sortEntriesDesc,
    Api: Api
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.JurnalApp = exported;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : global));
