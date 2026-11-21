import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
const root = path.resolve('out');
if (!existsSync(path.join(root, 'index.html'))) throw Error('Run npm run build first.');
const port = Number(process.env.PORT || 3000),
  host = process.env.HOST || '127.0.0.1',
  origin = process.env.PUBLIC_ORIGIN || 'http://' + host + ':' + port;
const apiEnabled = process.env.COMMUNITY_ENABLED === '1';
let api;
if (apiEnabled) {
  if (!process.env.COMMUNITY_DATA_DIR) throw Error('Set COMMUNITY_DATA_DIR outside the site output.');
  const dir = path.resolve(process.env.COMMUNITY_DATA_DIR);
  const rel = path.relative(root, dir);
  if (!rel || !rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel)) throw Error('Use a private data directory outside out/.');
  const {
    createCommunity
  } = await import('../server/community.mjs');
  api = createCommunity({
    dir,
    configPath: process.env.COMMUNITY_CONFIG || 'server/programmes.json',
    origin
  });
}
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
  '.ico': 'image/x-icon'
};
const legacy = /^\/(about|services|work|showcase|contact)\.html$/;
http.createServer(async (req, res) => {
  try {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    const url = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    if (pathname.startsWith('/api/community/')) {
      if (api) return await api(req, res, url);
      res.writeHead(503, {
        'Content-Type': 'application/json'
      });
      return res.end('{"error":"Community services are offline."}');
    }
    if (!['HEAD', 'GET'].includes(req.method)) {
      res.writeHead(405);
      return res.end();
    }
    const match = pathname.match(legacy);
    if (match || pathname === '/index.html') {
      res.writeHead(301, {
        Location: (match ? '/' + match[1] + '/' : '/') + url.search
      });
      return res.end();
    }
    const resolved = path.resolve(root, '.' + pathname);
    if (resolved !== root && !resolved.startsWith(root + path.sep)) {
      res.writeHead(404);
      return res.end();
    }
    let file = resolved;
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    let status = 200;
    if (!existsSync(file) || !statSync(file).isFile()) {
      file = path.join(root, '404.html');
      status = 404;
    }
    let streamRange;
    if (status === 200 && path.extname(file) === '.mp4') {
      const size = statSync(file).size;
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Length', size);
      if (req.headers.range) {
        const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
        const start = range?.[1] ? Number(range[1]) : Math.max(0, size - Number(range?.[2]));
        const end = range?.[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
        if (!range || (!range[1] && !range[2]) || !Number.isSafeInteger(start) || start > end || start >= size) {
          res.writeHead(416, { 'Content-Range': 'bytes */' + size, 'Content-Length': 0 });
          return res.end();
        }
        streamRange = { start, end };
        status = 206;
        res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
        res.setHeader('Content-Length', end - start + 1);
      }
    }
    res.writeHead(status, {
      'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': pathname.startsWith('/_next/static/') ? 'public, max-age=31536000, immutable' : 'no-cache'
    });
    if (req.method === 'HEAD') res.end();else createReadStream(file, streamRange).on('error', () => res.destroy()).pipe(res);
  } catch {
    if (!res.headersSent) res.writeHead(400);
    res.end();
  }
}).listen(port, host, () => console.log('PixelMint Studio: ' + origin));
