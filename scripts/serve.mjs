import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
const root = path.resolve('out');
const dev = process.argv.includes('--dev');
if (!dev && !existsSync(path.join(root, 'index.html'))) throw Error('Run npm run build first.');
const port = Number(process.env.PORT || 3000),
  host = process.env.HOST || '127.0.0.1',
  origin = process.env.PUBLIC_ORIGIN || 'http://' + host + ':' + port;
const loopback = ['127.0.0.1', 'localhost'].includes(host) && ['127.0.0.1', 'localhost'].includes(new URL(origin).hostname);
const apiEnabled = process.env.COMMUNITY_ENABLED === undefined ? loopback : process.env.COMMUNITY_ENABLED === '1';
let api;
if (apiEnabled) {
  if (!loopback && !process.env.COMMUNITY_DATA_DIR) throw Error('Set COMMUNITY_DATA_DIR to a private persistent directory.');
  const dir = path.resolve(process.env.COMMUNITY_DATA_DIR || '../.mint-helpers/community-data');
  for (const base of [root, path.resolve('public'), path.resolve('.next')]) {
    const rel = path.relative(base, dir);
    if (!rel || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel))) throw Error('Use a private directory outside the web root.');
  }
  const {
    createCommunity
  } = await import('../server/community.mjs');
  api = createCommunity({
    dir,
    configPath: process.env.COMMUNITY_CONFIG || (loopback ? undefined : 'server/programmes.json'),
    origin, local: loopback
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
  '.webm': 'video/webm',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
  '.ico': 'image/x-icon'
};
const legacy = /^\/(about|services|work|showcase|contact)\.html$/;
const nextApp = dev ? (await import('next')).default({dev: true, webpack: true, hostname: host, port}) : null;
await nextApp?.prepare();
const nextHandler = nextApp?.getRequestHandler();
const server = http.createServer(async (req, res) => {
  try {
    if (loopback && !['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host)) {
      res.writeHead(403);
      return res.end();
    }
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
    if (nextHandler) return await nextHandler(req, res);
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
    if (status === 200 && ['.mp4', '.webm'].includes(path.extname(file))) {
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
});
if (nextApp) server.on('upgrade', nextApp.getUpgradeHandler());
server.listen(port, host, () => console.log('PixelMint Studio: ' + origin));
