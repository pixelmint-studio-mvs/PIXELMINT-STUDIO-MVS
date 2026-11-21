import { writeFileSync, existsSync, copyFileSync } from 'node:fs';
const pages = ['about', 'services', 'work', 'showcase', 'contact'];
for (const p of pages) {
  writeFileSync('out/' + p + '.html', '<!doctype html><html lang="en"><meta charset="utf-8"><title>Redirecting</title><meta http-equiv="refresh" content="0;url=/' + p + '/"><link rel="canonical" href="/' + p + '/"><a href="/' + p + '/">Continue to ' + p + '</a><script>location.replace("/' + p + '/" + location.search + location.hash)</script></html>');
}
writeFileSync('out/_redirects', pages.map(p => '/' + p + '.html /' + p + '/ 301').concat(['/index.html / 301']).join('\n') + '\n');
writeFileSync('out/_headers', '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: SAMEORIGIN\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n/_next/static/*\n  Cache-Control: public, max-age=31536000, immutable\n');
if (!existsSync('out/404.html') && existsSync('out/404/index.html')) copyFileSync('out/404/index.html', 'out/404.html');
