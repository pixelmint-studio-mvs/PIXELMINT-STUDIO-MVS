import path from 'node:path';
import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { complete, content, derivatives, digest, outputFile, outputFolder, publicMedia, readJSON, references } from './media-catalog.mjs';

const manifest = await readJSON(path.join(content,'media.manifest.json'));
const overrides = await readJSON(path.join(content,'media.overrides.json'));
const errors = [], approvals = [], slugs = new Set(), expected = new Set();
if (manifest.overridesHash !== digest(JSON.stringify(overrides))) errors.push('Overrides changed. Run npm run assets:ingest.');
const visible = new Set(manifest.items.filter(item => !item.hidden && item.clientApproved !== false).map(item => item.slug));
for (const item of manifest.items) {
  if (slugs.has(item.slug)) errors.push('Duplicate slug: ' + item.slug);
  slugs.add(item.slug);
  if (typeof item.clientApproved !== 'boolean') approvals.push(item.slug);
  if (!await complete(item)) errors.push('Incomplete derivatives: ' + item.slug);
  if (!visible.has(item.slug) && existsSync(outputFolder(item))) errors.push('Hidden asset has public files: ' + item.slug);
  for (const url of derivatives(item)) expected.add(outputFile(item,url));
  if (visible.has(item.slug)) for (const ref of references(item)) if (!visible.has(ref)) errors.push(item.slug + ' references hidden or missing ' + ref);
}
async function checkDirectory(dir) {
  for (const entry of await readdir(dir, {withFileTypes:true})) {
    const full = path.join(dir,entry.name);
    if (entry.isDirectory()) await checkDirectory(full);
    else if (!expected.has(full)) errors.push('Unlisted public file: ' + path.relative(publicMedia,full));
  }
}
if (existsSync(publicMedia)) await checkDirectory(publicMedia);
if (approvals.length) console.warn('Client approval unspecified (' + approvals.length + '): ' + approvals.join(', '));
for (const error of errors) console.error(error);
if (errors.length) process.exitCode = 1;
else console.log('Validated ' + visible.size + ' visible records and ' + expected.size + ' public derivatives.');
