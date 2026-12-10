const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = __dirname;
const PORT = Number(process.env.PORT) || 8080;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

/**
 * Membaca file .env.local secara aman dan mengembalikan pasangan key-value.
 */
function parseEnvFile(filePath) {
  const result = {};
  if (!fs.existsSync(filePath)) return result;

  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.charAt(0) === '#') continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;

    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.charAt(0) === '"' && val.charAt(val.length - 1) === '"') ||
      (val.charAt(0) === "'" && val.charAt(val.length - 1) === "'")
    ) {
      val = val.slice(1, -1);
    }
    result[key] = val;
  }

  return result;
}

/**
 * Membangun konten JS dinamis untuk /env-config.js dari .env.local.
 */
function buildEnvConfigScript(envMap) {
  const payload = {
    APPS_SCRIPT_URL: String(envMap.GOOGLE_SCRIPT_BASE_URL || '').trim()
  };
  return 'window.__ENV_LOCAL__ = ' + JSON.stringify(payload) + ';\n';
}

/**
 * Menyinkronkan file env-config.js di disk dari .env.local (tetap di-gitignore)
 * agar tetap terbaca meski halaman dibuka lewat Live Server / server statis lain.
 */
function syncEnvConfigFile(rootDir) {
  const dir = rootDir || ROOT_DIR;
  const envPath = path.join(dir, '.env.local');
  const outPath = path.join(dir, 'env-config.js');
  const envMap = parseEnvFile(envPath);
  const nextScript = buildEnvConfigScript(envMap);

  try {
    const prev = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf8') : '';
    if (prev !== nextScript) {
      fs.writeFileSync(outPath, nextScript, 'utf8');
    }
  } catch (_) {
    // Abaikan jika direktori read-only; /env-config.js tetap disajikan dinamis via HTTP.
  }

  return {
    script: nextScript,
    url: String(envMap.GOOGLE_SCRIPT_BASE_URL || '').trim()
  };
}

/**
 * Memastikan path request tidak mengakses file sensitif (.env*, .git, *.gs, server.js).
 */
function isBlockedPath(relPath) {
  const normalized = relPath.replace(/\\/g, '/').toLowerCase();
  if (normalized.indexOf('..') !== -1) return true;
  if (normalized.indexOf('.env') !== -1) return true;
  if (normalized.indexOf('.git') === 0 || normalized.indexOf('/.git') !== -1) return true;
  if (normalized.indexOf('gas/') === 0 || normalized.slice(-3) === '.gs') return true;
  if (normalized === 'server.js' || normalized === 'package.json') return true;
  return false;
}

function createAppServer(rootDir) {
  const dir = rootDir || ROOT_DIR;
  syncEnvConfigFile(dir);

  return http.createServer(function (req, res) {
    const reqUrl = (req.url || '/').split('?')[0];

    if (reqUrl === '/env-config.js') {
      const synced = syncEnvConfigFile(dir);
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(synced.script);
      return;
    }

    let relPath = reqUrl === '/' ? 'index.html' : reqUrl.replace(/^\/+/, '');
    if (isBlockedPath(relPath)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Akses ditolak.');
      return;
    }

    const fullPath = path.resolve(dir, relPath);
    if (fullPath.indexOf(path.resolve(dir)) !== 0) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Akses ditolak.');
      return;
    }

    fs.readFile(fullPath, function (err, data) {
      if (err) {
        res.writeHead(err.code === 'ENOENT' ? 404 : 500, {
          'Content-Type': 'text/plain; charset=utf-8'
        });
        res.end(err.code === 'ENOENT' ? 'File tidak ditemukan.' : 'Kesalahan server.');
        return;
      }

      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream'
      });
      res.end(data);
    });
  });
}

if (require.main === module) {
  const server = createAppServer(ROOT_DIR);
  server.listen(PORT, '127.0.0.1', function () {
    console.log('Server Jurnal Belajar Kelas berjalan di http://127.0.0.1:' + PORT);
  });
}

module.exports = {
  parseEnvFile: parseEnvFile,
  buildEnvConfigScript: buildEnvConfigScript,
  syncEnvConfigFile: syncEnvConfigFile,
  isBlockedPath: isBlockedPath,
  createAppServer: createAppServer
};
