'use strict';
/*
 * Zero-dependency Node server: serves /public and mounts the same /api handlers that Vercel runs.
 *   npm start        -> http://localhost:3000
 * Settings come from environment variables or a local .env file (see .env.example).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// tiny .env loader (no dotenv needed)
try {
  fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/).forEach(function (line) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
} catch (e) { /* no .env, fine */ }

const PUBLIC = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT) || 3000;
const routes = {
  '/api/chat': require('./api/chat'),
  '/api/contact': require('./api/contact'),
  '/api/visitor': require('./api/visitor'),
  '/api/config': require('./api/config')
};

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml'
};
const COMPRESS = new Set(['.html', '.css', '.js', '.json', '.svg', '.txt', '.xml']);

function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) { res.statusCode = 403; return res.end('Forbidden'); }
  fs.stat(file, function (err, st) {
    if (err || !st.isFile()) {
      // single-page fallback for extension-less paths
      if (!path.extname(rel)) return serveStatic(req, res, '/');
      res.statusCode = 404; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end('Not found');
    }
    const ext = path.extname(file).toLowerCase();
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
    const isAsset = /\/assets\//.test(file) && ext !== '.pdf';
    res.setHeader('Cache-Control', isAsset ? 'public, max-age=31536000, immutable' : (ext === '.pdf' ? 'public, max-age=3600' : 'no-cache'));
    if (ext === '.pdf' && /Resume/i.test(file)) res.setHeader('Content-Disposition', 'inline; filename="Surya_Deep_Roy_Resume.pdf"');
    const accepts = String(req.headers['accept-encoding'] || '');
    if (COMPRESS.has(ext) && /\bgzip\b/.test(accepts)) {
      res.setHeader('Content-Encoding', 'gzip'); res.setHeader('Vary', 'Accept-Encoding');
      return fs.createReadStream(file).pipe(zlib.createGzip()).pipe(res);
    }
    res.setHeader('Content-Length', st.size);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer(function (req, res) {
  securityHeaders(res);
  const url = new URL(req.url, 'http://localhost');
  // Vercel-style helpers
  res.status = function (c) { res.statusCode = c; return res; };
  res.json = function (o) { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); };
  const handler = routes[url.pathname];
  if (handler) {
    Promise.resolve(handler(req, res)).catch(function (e) {
      console.error('[api error]', e);
      if (!res.headersSent) res.status(500).json({ ok: false, error: 'server_error' }); else res.end();
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.statusCode = 405; return res.end('Method not allowed'); }
  serveStatic(req, res, url.pathname);
});

server.listen(PORT, function () { console.log('Portfolio running at http://localhost:' + PORT); });
