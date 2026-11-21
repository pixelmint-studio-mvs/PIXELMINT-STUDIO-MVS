import { existsSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
const entries = [];
function visit(dir) {
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir, {
    withFileTypes: true
  })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) visit(p);else if (/\.(webp|png|jpe?g|avif)$/i.test(f.name)) entries.push(p.split(path.sep).slice(1).join('/'));
  }
}
for (const d of ['showcase', 'projects', 'team']) visit(path.join('public', d));
mkdirSync('src/generated', {
  recursive: true
});
writeFileSync('src/generated/media.json', JSON.stringify(entries.sort(), null, 2) + '\n');
