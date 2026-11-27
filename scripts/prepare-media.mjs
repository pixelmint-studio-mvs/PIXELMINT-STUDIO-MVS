import { existsSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
const entries = [];
function visit(dir, filter) {
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir, {
    withFileTypes: true
  })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) visit(p, filter);
    else if (/\.(webp|png|jpe?g|avif)$/i.test(f.name)) {
      const rel = p.split(path.sep).slice(1).join('/');
      if (!filter || filter(rel)) entries.push(rel);
    }
  }
}
for (const d of ['showcase', 'projects', 'team', 'invitations']) visit(path.join('public', d));
visit(path.join('public', 'media'), rel => /(?:^|\/)(?:480|791|800)\.webp$/i.test(rel));
mkdirSync('src/generated', {
  recursive: true
});
writeFileSync('src/generated/media.json', JSON.stringify(entries.sort(), null, 2) + '\n');
