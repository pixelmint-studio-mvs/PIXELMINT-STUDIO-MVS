import { writeFileSync, existsSync, copyFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

function flattenNextRscTrees(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith('__next.')) {
      const walkSub = (subDir, parts) => {
        for (const sub of readdirSync(subDir, { withFileTypes: true })) {
          const subPath = path.join(subDir, sub.name);
          if (sub.isDirectory()) {
            walkSub(subPath, [...parts, sub.name]);
          } else if (sub.name.endsWith('.txt')) {
            const flatName = [...parts, sub.name].join('.');
            const dest = path.join(dir, flatName);
            if (!existsSync(dest)) copyFileSync(subPath, dest);
          }
        }
      };
      walkSub(full, [entry.name]);
    } else {
      flattenNextRscTrees(full);
    }
  }
}

const pages = ['about', 'services', 'work', 'showcase', 'contact'];
for (const p of pages) {
  writeFileSync('out/' + p + '.html', '<!doctype html><html lang="en"><meta charset="utf-8"><title>Redirecting</title><meta http-equiv="refresh" content="0;url=/' + p + '/"><link rel="canonical" href="/' + p + '/"><a href="/' + p + '/">Continue to ' + p + '</a><script>location.replace("/' + p + '/" + location.search + location.hash)</script></html>');
}
writeFileSync('out/_redirects', pages.map(p => '/' + p + '.html /' + p + '/ 301').concat(['/index.html / 301']).join('\n') + '\n');
writeFileSync('out/_headers', '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: SAMEORIGIN\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n/_next/static/*\n  Cache-Control: public, max-age=31536000, immutable\n');
if (!existsSync('out/404.html') && existsSync('out/404/index.html')) copyFileSync('out/404/index.html', 'out/404.html');
if (existsSync('out')) flattenNextRscTrees('out');
