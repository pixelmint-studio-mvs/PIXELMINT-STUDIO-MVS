import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const TARGET_WIDTHS = [480, 800, 1200, 1800, 2400];
const hex = (rgb) => '#' + rgb.map(value => Math.round(value).toString(16).padStart(2, '0')).join('');
const open = ({ data, info }) => sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } });
const raw = (pipeline) => pipeline.raw().toBuffer({ resolveWithObject: true });

export function redactionBounds(rectangles, width, height) {
  if (!Array.isArray(rectangles)) throw new Error('redactions must be an array of percentage rectangles');
  return rectangles.map((rect, index) => {
    const x = rect?.x, y = rect?.y;
    const w = rect?.width ?? rect?.w, h = rect?.height ?? rect?.h;
    if (![x, y, w, h].every(Number.isFinite) || x < 0 || y < 0 || w <= 0 || h <= 0 ||
        x + w > 100.000001 || y + h > 100.000001) {
      throw new Error(`Redaction ${index + 1} must lie inside the image, with x, y, width and height expressed as percentages`);
    }
    const left = Math.floor(x * width / 100), top = Math.floor(y * height / 100);
    return {
      left, top,
      width: Math.min(width, Math.ceil((x + w) * width / 100)) - left,
      height: Math.min(height, Math.ceil((y + h) * height / 100)) - top
    };
  });
}

async function redact(image, rectangles) {
  const boxes = redactionBounds(rectangles, image.info.width, image.info.height);
  if (!boxes.length) return image;
  const overlays = [];
  for (const box of boxes) {
    // Discard fine detail before smoothing so every derivative shares the same irreversible blur.
    const sample = await open(image).extract(box)
      .flatten({ background: '#888888' })
      .resize(Math.min(4, box.width), Math.min(4, box.height), { fit: 'fill' }).png().toBuffer();
    const input = await sharp(sample).resize(box.width, box.height, { fit: 'fill' }).blur(1).png().toBuffer();
    overlays.push({ input, left: box.left, top: box.top });
  }
  return raw(open(image).composite(overlays));
}

async function maskDisc(image) {
  const sample = await raw(open(image).resize({ width: 384, height: 384, fit: 'inside', withoutEnlargement: true }));
  const { data, info: { width, height, channels } } = sample;
  const corners = [0, width - 1, width * (height - 1), width * height - 1];
  const background = [0, 1, 2].map(c => {
    const values = corners.map(i => data[i * channels + c]).sort((a, b) => a - b);
    return (values[1] + values[2]) / 2;
  });
  const rows = new Uint32Array(height), columns = new Uint32Array(width);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * channels;
      if (data[p + 3] > 96 && background.some((value, i) => Math.abs(value - data[p + i]) > 45)) {
        rows[y]++;
        columns[x]++;
      }
    }
  }
  const span = (counts, threshold) => {
    let first = 0, last = counts.length - 1;
    while (first <= last && counts[first] < threshold) first++;
    while (last >= first && counts[last] < threshold) last--;
    if (last <= first) throw new Error('Could not locate the Society disc against its background');
    return [first, last + 1];
  };
  const [x1, x2] = span(columns, Math.max(2, height * 0.02));
  const [y1, y2] = span(rows, Math.max(2, width * 0.02));
  const sx = image.info.width / width, sy = image.info.height / height;
  // One analysis pixel of inset removes JPEG fringing along the outside of the green rim.
  const size = Math.max(1, Math.floor(Math.min((x2 - x1 - 2) * sx, (y2 - y1 - 2) * sy)));
  const left = Math.max(0, Math.min(image.info.width - size, Math.round((x1 + x2) * sx / 2 - size / 2)));
  const top = Math.max(0, Math.min(image.info.height - size, Math.round((y1 + y2) * sy / 2 - size / 2)));
  const radius = size / 2;
  const circle = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${radius}" cy="${radius}" r="${radius}" fill="white"/></svg>`);
  return raw(open(image).extract({ left, top, width: size, height: size }).composite([{ input: circle, blend: 'dest-in' }]));
}

async function describe(image) {
  const { data, info: { channels } } = await raw(open(image).resize({ width: 96, height: 96, fit: 'inside', withoutEnlargement: true }));
  const palette = new Map();
  let weight = 0, luminance = 0;
  const linear = n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  for (let i = 0; i < data.length; i += channels) {
    const alpha = data[i + 3] / 255;
    if (!alpha) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const key = (r >> 4) * 256 + (g >> 4) * 16 + (b >> 4);
    const bin = palette.get(key) ?? [0, 0, 0, 0];
    bin[0] += alpha;
    bin[1] += r * alpha;
    bin[2] += g * alpha;
    bin[3] += b * alpha;
    palette.set(key, bin);
    weight += alpha;
    luminance += alpha * (0.2126 * linear(r / 255) + 0.7152 * linear(g / 255) + 0.0722 * linear(b / 255));
  }
  const ranked = [...palette.values()].sort((a, b) => b[0] - a[0]).map(bin => bin.slice(1).map(n => n / bin[0]));
  const dominant = ranked[0] ?? [0, 0, 0];
  const accent = ranked.find(rgb => Math.max(...rgb) - Math.min(...rgb) > 60) ?? dominant;
  const blur = await open(image).resize({ width: 24, height: 24, fit: 'inside', withoutEnlargement: true }).blur(0.6).webp({ quality: 44 }).toBuffer();
  return {
    dominantColor: hex(dominant), accent: hex(accent), luminance: Number((luminance / (weight || 1)).toFixed(4)),
    blurDataURL: 'data:image/webp;base64,' + blur.toString('base64')
  };
}

async function socialCrop(image, background, destination) {
  const width = Math.max(1, Math.min(1200, image.info.width, Math.floor(image.info.height * 1200 / 630)));
  const height = Math.max(1, Math.round(width * 630 / 1200));
  const crop = open(image).resize(width, height, { fit: 'cover', position: 'attention' });
  if (width === 1200) {
    await crop.webp({ quality: 84 }).toFile(destination);
    return;
  }
  const input = await crop.png().toBuffer();
  await sharp({ create: { width: 1200, height: 630, channels: 4, background } })
    .composite([{ input, gravity: 'center' }]).webp({ quality: 84 }).toFile(destination);
}

export async function renderImage(sourcePath, outputDir, publicBase, options = {}) {
  await mkdir(outputDir, { recursive: true });
  const url = filename => `${publicBase.replace(/\/$/, '')}/${filename}`;
  const source = await raw(sharp(sourcePath).rotate().toColourspace('srgb').ensureAlpha());
  let image = await redact(source, options.redactions ?? []);
  if (options.societyLogo) image = await maskDisc(image);
  const { width, height } = image.info;
  const { accent, ...description } = await describe(image);
  const result = { width, height, ...description, srcset: { webp: [], avif: [] } };
  const widths = new Set(TARGET_WIDTHS.map(target => Math.min(width, target)));
  for (const size of widths) {
    for (const format of ['webp', 'avif']) {
      const name = `${size}.${format}`;
      await open(image).resize({ width: size, withoutEnlargement: true })
        .toFormat(format, format === 'avif' ? { quality: 54, effort: 2 } : { quality: 84, effort: 3 }).toFile(path.join(outputDir, name));
      result.srcset[format].push({ width: size, url: url(name) });
    }
  }
  if (options.featured) {
    await socialCrop(image, result.dominantColor, path.join(outputDir, 'social.webp'));
    result.social = url('social.webp');
  }
  if (options.societyLogo) {
    result.roundel = {};
    result.accent = accent;
    for (const size of [64, 512, 1024]) {
      const name = `roundel-${size}.png`;
      await open(image).resize(size, size).png().toFile(path.join(outputDir, name));
      result.roundel[size] = url(name);
    }
  }
  return result;
}
