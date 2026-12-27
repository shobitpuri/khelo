import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2'
};
const COMPRESS = new Set(['.html', '.js', '.css', '.svg', '.txt', '.webmanifest']);

function filesIn(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesIn(full) : [full];
  });
}

function loadFile(full) {
  const ext = path.extname(full);
  const plain = fs.readFileSync(full);
  const gzip = COMPRESS.has(ext) ? zlib.gzipSync(plain, { level: 9 }) : null;
  return { plain, gzip, type: TYPES[ext] || 'application/octet-stream' };
}

export function loadSite(dir) {
  const site = new Map();
  for (const full of filesIn(dir)) {
    const urlPath = '/' + path.relative(dir, full).split(path.sep).join('/');
    site.set(urlPath, loadFile(full));
  }
  site.set('/', site.get('/index.html'));
  site.version = versionOf(site);
  return site;
}

/* Changes with any file, so a page knows when it is out of date. */
function versionOf(site) {
  const hash = crypto.createHash('sha256');
  for (const name of [...site.keys()].sort()) hash.update(name).update(site.get(name).plain);
  return hash.digest('hex').slice(0, 12);
}

function splitUrl(url) {
  const queryStart = url.indexOf('?');
  if (queryStart === -1) return [url, ''];
  return [url.slice(0, queryStart), url.slice(queryStart)];
}

function plainAnswer(res, status, text, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'text/plain', ...headers });
  res.end(text);
}

function serveFile(req, res, file) {
  const gzip = file.gzip && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const body = gzip ? file.gzip : file.plain;
  const headers = {
    'Content-Type': file.type,
    'Content-Length': body.length,
    'Cache-Control': 'private, no-cache',
    'Vary': 'Accept-Encoding',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  };
  if (gzip) headers['Content-Encoding'] = 'gzip';
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
}

export function serveSite(req, res, site, { leaving }) {
  const [pathname, search] = splitUrl(req.url);
  if (pathname === '/healthz') return leaving ? plainAnswer(res, 503, 'leaving') : plainAnswer(res, 200, 'ok', { 'X-Khelo-Version': site.version, 'Cache-Control': 'no-store' });
  if (req.method !== 'GET' && req.method !== 'HEAD') return plainAnswer(res, 405, '');
  const file = site.get(pathname);
  if (file) return serveFile(req, res, file);
  if (path.extname(pathname)) return plainAnswer(res, 404, 'Not found');
  res.writeHead(302, { Location: '/' + search });
  return res.end();
}
