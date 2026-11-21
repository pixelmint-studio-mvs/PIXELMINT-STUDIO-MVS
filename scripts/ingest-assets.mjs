import path from 'node:path';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { renderImage } from './media-images.mjs';
import { renderVideo } from './media-video.mjs';
import { applyCardPairs, categories, complete, content, digest, outputFolder, project, readJSON, references, scanSources } from './media-catalog.mjs';

const sourceRoot = path.resolve(process.env.ASSET_SOURCE_DIR || path.join(project, '..'));
const manifestPath = path.join(content, 'media.manifest.json');
const lock = path.join(content, '.ingest.lock');
const fields = ['title','caption','alt','tags','client','year','tools','order','featured','hidden','clientApproved','pairWith','beforeAfter','brief','arena','society'];
const renderFields = ['width','height','dominantColor','luminance','blurDataURL','srcset','social','roundel','accent','duration','poster','preview','mp4','webm','sting'];
function collect(files, overrides) {
  const groups = new Map();
  for (const file of files) {
    if (!groups.has(file.sha1)) groups.set(file.sha1, []);
    groups.get(file.sha1).push(file);
  }
  const seen = new Set();
  const records = [];
  for (const group of groups.values()) {
    const file = group[0];
    if (seen.has(file.slug)) throw new Error('Duplicate slug: ' + file.slug);
    seen.add(file.slug);
    const edits = group.map(entry => overrides[entry.sourceFile] ?? overrides[entry.slug] ?? {});
    const metadata = Object.assign({}, ...[...edits].reverse().map(edit => Object.fromEntries(fields.filter(key => key in edit).map(key => [key, edit[key]]))));
    if (edits.some(edit => edit.clientApproved === false)) metadata.clientApproved = false;
    metadata.hidden = metadata.clientApproved === false || edits.some(edit => edit.hidden === true);
    const options = { featured: !!metadata.featured, redactions: edits.flatMap(edit => edit.redactions || []),
      societyLogo: file.role === 'society-logo', studioSting: file.role === 'studio-sting' };
    records.push({ file, options, metadata, duplicates: group.slice(1).map(entry => entry.sourceFile) });
  }
  return records;
}
async function ingest(stage) {
  const files = await scanSources(sourceRoot);
  if (!files.length) throw new Error('No mapped media found in ' + sourceRoot + '. Set ASSET_SOURCE_DIR to the source folder.');
  const overrides = await readJSON(path.join(content, 'media.overrides.json'));
  const old = await readJSON(manifestPath, {items: []});
  const existing = new Map(old.items.map(item => [item.slug,item]));
  const encoders = await Promise.all(['media-images.mjs', 'media-video.mjs'].map(name => readFile(new URL(name, import.meta.url)).then(digest)));
  const items = [], changed = new Map(), touched = new Map();
  let reused = 0;
  for (const {file, options, metadata, duplicates} of collect(files, overrides)) {
    const {slug, category, sha1, sourceFile, kind, role, bytes} = file;
    const recipe = digest(JSON.stringify([category, slug, sha1, options, encoders[kind === 'video' ? 1 : 0]]));
    const previous = existing.get(slug);
    let rendered = {};
    if (!metadata.hidden) {
      if (previous?.recipe === recipe && !previous.hidden && await complete(previous)) {
        rendered = Object.fromEntries(renderFields.filter(key => previous[key] != null).map(key => [key, previous[key]]));
        reused++;
      } else {
        const folder = path.join(stage, 'new', category, slug);
        const renderer = kind === 'image' ? renderImage : renderVideo;
        const result = await renderer(file.source, folder, '/media/' + category + '/' + slug, options);
        rendered = Object.fromEntries(renderFields.filter(key => result[key] != null).map(key => [key,result[key]]));
        changed.set(outputFolder(file), folder);
        console.log('Prepared ' + sourceFile);
      }
    }
    const {width = 0,height = 0} = rendered;
    const aspect = height ? width / height : 0;
    const orientation = !aspect ? null : aspect === 1 ? 'square' : aspect > 1 ? 'landscape' : 'portrait';
    items.push({ id: sha1, slug, title: file.title, category, subcategory: category === 'thumbnails' && aspect ? (aspect > 1.5 ? 'youtube' : 'instagram') : null,
      role, kind, sourceFile, sha1, bytes, modifiedAt: file.modifiedAt, duplicates, duration: null, ...metadata,
      ...rendered, width,height,aspect,orientation,recipe });
  }
  applyCardPairs(items);
  const visible = new Set(items.filter(item => !item.hidden).map(item => item.slug));
  for (const item of items.filter(item => !item.hidden)) {
    for (const ref of references(item)) if (!visible.has(ref)) throw new Error(item.slug + ' references hidden or missing ' + ref);
  }
  for (const previous of old.items) {
    if (!items.some(item => item.slug === previous.slug && item.category === previous.category && !item.hidden)) changed.set(outputFolder(previous), null);
  }
  const manifest = {version:1, overridesHash:digest(JSON.stringify(overrides)), items};
  const json = JSON.stringify(manifest,null,2) + '\n';
  try {
    for (const [dest, prepared] of changed) {
      let backup = null;
      if (existsSync(dest)) {
        backup = path.join(stage,'old',String(touched.size));
        await mkdir(path.dirname(backup),{recursive:true}); await rename(dest,backup);
      }
      touched.set(dest,backup);
      if (prepared) { await mkdir(path.dirname(dest),{recursive:true}); await rename(prepared,dest); }
    }
    if (json !== JSON.stringify(old,null,2) + '\n') {
      const next = path.join(stage,'manifest.json'); await writeFile(next,json); await rename(next,manifestPath);
    }
  } catch (error) {
    for (const [dest,backup] of [...touched].reverse()) {
      if (existsSync(dest)) await rename(dest,path.join(stage,'rollback-' + path.basename(dest)));
      if (backup) await rename(backup,dest);
    }
    throw error;
  }
  for (const category of categories) console.log(category + ': ' + items.filter(item => item.category === category).length);
  const report = (label, selected) => console.log(label + ' (' + selected.length + '): ' + (selected.join(', ') || 'none'));
  report('Duplicates',items.flatMap(item => item.duplicates));
  report('Missing editorial alt',items.filter(item => !item.alt).map(item => item.slug));
  report('Sources under 1200px wide',items.filter(item => item.width && item.width < 1200).map(item => item.slug));
  report('Video sources over 25 MiB',items.filter(item => item.kind === 'video' && item.bytes > 25*1024*1024).map(item => item.slug));
  report('Hidden',items.filter(item => item.hidden).map(item => item.slug));
  console.log(files.length + ' sources, ' + reused + ' reused, ' + visible.size + ' visible.');
}
await mkdir(content,{recursive:true});
const guard = await open(lock,'wx').catch(error => { if (error.code === 'EEXIST') throw new Error('Another ingest holds ' + lock); throw error; });
let stage;
try {
  await guard.writeFile(String(process.pid));
  stage = await mkdtemp(path.join(project,'.asset-work-'));
  await ingest(stage);
} finally {
  if (stage && path.dirname(stage) === path.resolve(project) && path.basename(stage).startsWith('.asset-work-')) await rm(stage,{recursive:true,force:true});
  await guard.close(); await rm(lock);
}
