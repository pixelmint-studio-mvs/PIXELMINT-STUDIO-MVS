import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const project = fileURLToPath(new URL('../', import.meta.url));
export const content = path.join(project, 'content');
export const publicMedia = path.join(project, 'public', 'media');
export const categories = ['logos', 'posters', 'thumbnails', 'cards', 'motion', 'brand'];
const mediaExtension = /\.(?:jpe?g|png|webp|avif|svg|mp4|mov|webm)$/i;
export const digest = data => createHash('sha1').update(data).digest('hex');
export async function fileHash(file) {
  const hash = createHash('sha1');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
export function slugify(name) {
  return name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/graohic/g, 'graphic').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
export async function readJSON(file, fallback) {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT' && fallback !== undefined) return fallback; throw error; }
}
export async function scanSources(root) {
  const files = [];
  const folders = { logos: 'logos', posters: 'posters', 'thumbnails-yt-insta': 'thumbnails', 'visiting-cards': 'cards' };
  const special = { 'pixelmint-society-logo.jpeg': 'society-logo', 'pixelmint-studio-logo-video.mp4': 'studio-sting' };
  async function add(relative, category, role = null) {
    const source = path.join(root, relative);
    const stem = path.basename(source, path.extname(source));
    const slug = slugify(stem);
    if (!slug) throw new Error('Provide an ASCII name for ' + relative);
    const info = await stat(source);
    files.push({ source, sourceFile: relative.split(path.sep).join('/'), category, role, slug,
      title: stem.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^./, c => c.toUpperCase()),
      kind: /\.(mp4|mov|webm)$/i.test(source) ? 'video' : 'image',
      sha1: await fileHash(source), bytes: info.size, modifiedAt: info.mtime.toISOString() });
  }
  async function walk(folder, category) {
    for (const entry of await readdir(path.join(root, folder), { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name.toLowerCase() === 'studio-site') continue;
      const relative = path.join(folder, entry.name);
      if (entry.isDirectory()) await walk(relative, category);
      if (entry.isFile() && mediaExtension.test(entry.name)) await add(relative, category);
    }
  }
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const key = slugify(entry.name);
    const category = key.startsWith('motion') ? 'motion' : folders[key];
    if (entry.isDirectory() && category) await walk(entry.name, category);
    const role = special[entry.name.toLowerCase().replace(/\s+/g, '-')];
    if (entry.isFile() && role) await add(entry.name, role === 'studio-sting' ? 'motion' : 'brand', role);
  }
  return files.sort((a, b) => Number(!!b.role) - Number(!!a.role) || a.sourceFile.localeCompare(b.sourceFile, 'en'));
}
export function derivatives(item) {
  return [...(item.srcset?.webp || []), ...(item.srcset?.avif || [])].map(size => size.url)
    .concat([item.poster, item.preview, item.mp4, item.webm, item.sting, item.social],
      Object.values(item.roundel || {})).filter(Boolean);
}
export function outputFolder(item) {
  if (!categories.includes(item.category) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug)) {
    throw new Error('Invalid media output path for ' + item.slug);
  }
  return path.join(publicMedia, item.category, item.slug);
}
export function outputFile(item, url) {
  const base = '/media/' + item.category + '/' + item.slug + '/';
  if (!url.startsWith(base) || !/^[\w.-]+$/.test(url.slice(base.length)) || url.slice(base.length).includes('..')) {
    throw new Error('Invalid derivative for ' + item.slug + ': ' + url);
  }
  return path.join(outputFolder(item), url.slice(base.length));
}
export async function complete(item) {
  const urls = derivatives(item);
  if (item.hidden || item.clientApproved === false) return urls.length === 0;
  if (!urls.length || !item.blurDataURL || !(item.width > 0 && item.height > 0)) return false;
  if (item.kind === 'video' && !(item.mp4 && item.webm && item.poster && item.preview && item.duration > 0)) return false;
  if (item.kind === 'image' && !(item.srcset?.avif?.length && item.srcset?.webp?.length)) return false;
  if (item.featured && !item.social) return false;
  if (item.role === 'society-logo' && ![64, 512, 1024].every(size => item.roundel?.[size])) return false;
  if (item.role === 'studio-sting' && !item.sting) return false;
  for (const url of urls) {
    try { if (!(await stat(outputFile(item, url))).size) return false; }
    catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  }
  return true;
}
export function references(item) {
  const beforeAfter = item.beforeAfter;
  const entries = Array.isArray(beforeAfter) ? beforeAfter : Object.values(beforeAfter || {});
  return [item.pairWith, ...entries].filter(value => typeof value === 'string' && value);
}
export function applyCardPairs(items) {
  const groups = new Map();
  for (const item of items.filter(item => item.category === 'cards' && !item.hidden)) {
    const side = item.slug.match(/^(.*?)(?:-(front|back)|-?([12]))$/);
    if (!side) continue;
    const group = groups.get(side[1]) || [[], []];
    group[side[2] === 'back' || side[3] === '2' ? 1 : 0].push(item);
    groups.set(side[1], group);
  }
  for (const [front, back] of groups.values()) {
    if (front.length !== 1 || back.length !== 1) continue;
    if (!front[0].pairWith && !back[0].pairWith) {
      front[0].pairWith = back[0].slug;
      back[0].pairWith = front[0].slug;
    }
  }
}
