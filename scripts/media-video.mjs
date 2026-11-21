import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';

const execute = promisify(execFile);
const require = createRequire(import.meta.url);
const processOptions = { windowsHide: true, maxBuffer: 2 * 1024 * 1024 };
let encoder;

async function resolveEncoder() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  try {
    const binary = require('ffmpeg-static');
    if (binary && existsSync(binary)) return binary;
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
  }
  try {
    await execute('ffmpeg', ['-version'], processOptions);
    return 'ffmpeg';
  } catch {
    for (const python of ['python', 'python3']) {
      try {
        const { stdout } = await execute(python, ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'], processOptions);
        if (existsSync(stdout.trim())) return stdout.trim();
      } catch { /* Try the next available Python runtime. */ }
    }
  }
  throw new Error('Video ingestion requires ffmpeg-static, FFmpeg on PATH, or an executable specified by FFMPEG_PATH.');
}

async function ffmpeg(args, inspect = false) {
  encoder ??= resolveEncoder();
  return execute(await encoder, ['-hide_banner', '-nostdin', '-nostats', '-loglevel', inspect ? 'info' : 'error', '-y', ...args], processOptions);
}

async function inspectVideo(source) {
  // The output stream reports dimensions after FFmpeg applies the rotation matrix.
  const { stderr } = await ffmpeg(['-threads', '2', '-i', source, '-map', '0:V:0', '-frames:v', '1', '-an', '-f', 'null', '-'], true);
  const stream = stderr.split('Output #')[1]?.split(/\r?\n/).find(line => line.includes('Video:'));
  const dimensions = stream?.match(/\b(\d+)x(\d+)\b/);
  if (!dimensions) throw new Error(`No usable video stream in ${path.basename(source)}`);
  const sampleAspect = stream.match(/\bSAR (\d+):(\d+)/);
  const sar = sampleAspect && +sampleAspect[1] && +sampleAspect[2] ? +sampleAspect[1] / +sampleAspect[2] : 1;
  const time = stderr.match(/Duration:\s*(\d+):(\d+):([\d.]+)/);
  let duration = time && Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]);
  if (!(duration > 0)) {
    // Some WebM encoders omit the container duration.
    const { stdout } = await ffmpeg(['-threads', '2', '-i', source, '-map', '0:V:0', '-an', '-progress', 'pipe:1', '-f', 'null', '-']);
    const timestamps = [...stdout.matchAll(/^out_time_us=(\d+)/gm)];
    duration = Number(timestamps.at(-1)?.[1]) / 1e6;
    if (!(duration > 0)) throw new Error(`Unable to measure duration of ${path.basename(source)}`);
  }
  return { width: Number(dimensions[1]), height: Number(dimensions[2]), sar, duration };
}

function fit(width, height, longEdge, shortEdge) {
  const factor = Math.min(1, longEdge / Math.max(width, height), shortEdge / Math.min(width, height));
  const even = (value) => Math.max(2, Math.floor(value * factor / 2) * 2);
  return { width: even(width), height: even(height) };
}

function maskGraph(rectangles, input, output) {
  if (!Array.isArray(rectangles)) throw new Error('Video redactions must be an array of percentage rectangles.');
  const stages = [];
  let label = '0:V:0';
  if (rectangles.length) {
    stages.push('[0:V:0]format=yuv444p[maskInput]');
    label = 'maskInput';
  }
  rectangles.forEach((rect, index) => {
    const { x, y } = rect;
    const w = rect.width ?? rect.w, h = rect.height ?? rect.h;
    if (![x, y, w, h].every(Number.isFinite) || x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > 100.000001 || y + h > 100.000001) {
      throw new Error(`Invalid video redaction ${index + 1}. Use x, y, width and height percentages within the frame.`);
    }
    const left = Math.floor(input.width * x / 100), top = Math.floor(input.height * y / 100);
    const width = Math.min(input.width, Math.ceil(input.width * (x + w) / 100)) - left;
    const height = Math.min(input.height, Math.ceil(input.height * (y + h) / 100)) - top;
    const sigma = Math.max(8, Math.min(128, Math.min(width, height) / 3));
    stages.push(`[${label}]split[base${index}][crop${index}]`);
    stages.push(`[crop${index}]crop=w=${width}:h=${height}:x=${left}:y=${top}:exact=1,gblur=sigma=${sigma}:steps=3[blur${index}]`);
    label = `masked${index}`;
    stages.push(`[base${index}][blur${index}]overlay=x=${left}:y=${top}:format=yuv444[${label}]`);
  });
  stages.push(`[${label}]scale=${output.width}:${output.height}:flags=lanczos,setsar=1,format=yuv420p[asset]`);
  return stages.join(';');
}

async function describePoster(poster) {
  const sample = await sharp(poster).resize({ width: 32, withoutEnlargement: true }).removeAlpha().png().toBuffer();
  const { dominant } = await sharp(sample).stats();
  const pixels = await sharp(sample).toColourspace('srgb').raw().toBuffer();
  const linear = (value) => value <= 10 ? value / 3294.6 : ((value / 255 + 0.055) / 1.055) ** 2.4;
  let luminance = 0;
  for (let i = 0; i < pixels.length; i += 3) {
    luminance += 0.2126 * linear(pixels[i]) + 0.7152 * linear(pixels[i + 1]) + 0.0722 * linear(pixels[i + 2]);
  }
  const blur = await sharp(sample).resize({ width: 16, withoutEnlargement: true }).blur(1).webp({ quality: 40 }).toBuffer();
  return {
    dominantColor: '#' + [dominant.r, dominant.g, dominant.b].map(v => v.toString(16).padStart(2, '0')).join(''),
    luminance: Number((luminance / (pixels.length / 3)).toFixed(4)),
    blurDataURL: `data:image/webp;base64,${blur.toString('base64')}`
  };
}

export async function renderVideo(sourcePath, outputDir, publicBase, options = {}) {
  const input = await inspectVideo(sourcePath);
  const size = fit(input.width * Math.min(1, input.sar), input.height / Math.max(1, input.sar), 1920, 1080);
  const previewSize = fit(size.width, size.height, 854, 480);
  const filter = maskGraph(options.redactions ?? [], input, size);
  await mkdir(outputDir, { recursive: true });
  const file = name => path.join(outputDir, name);
  const url = name => publicBase.replace(/\/$/, '') + '/' + name;
  const strip = ['-map_metadata', '-1', '-map_chapters', '-1'];
  const h264 = ['-c:v', 'libx264', '-threads', '2', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', '23', '-movflags', '+faststart'];
  const mp4 = file('film.mp4');
  await ffmpeg(['-threads', '2', '-i', sourcePath, '-filter_complex_threads', '2', '-filter_complex', filter, '-map', '[asset]', '-map', '0:a:0?', ...strip, ...h264, '-c:a', 'aac', '-b:a', '128k', mp4]);

  // Derive every other public output from the masked master, including thumbnails and previews.
  const fromMaster = ['-threads', '2', '-i', mp4, '-map', '0:v:0'];
  await ffmpeg([...fromMaster, '-map', '0:a:0?', ...strip, '-c:v', 'libvpx-vp9', '-threads', '2', '-row-mt', '1', '-deadline', 'realtime', '-cpu-used', '6', '-crf', '33', '-b:v', '0', '-c:a', 'libopus', '-b:a', '112k', file('film.webm')]);
  const poster = file('poster.webp');
  const posterSeek = String(Math.min(1, input.duration / 2));
  await ffmpeg(['-ss', posterSeek, ...fromMaster, '-an', '-frames:v', '1', ...strip, '-c:v', 'libwebp', '-quality', '86', poster]);
  const previewSeek = String(Math.max(0, Math.min(1, input.duration - 3)));
  await ffmpeg(['-ss', previewSeek, ...fromMaster, '-an', '-t', '3', '-vf', `scale=${previewSize.width}:${previewSize.height}`, ...strip, ...h264, file('preview.mp4')]);
  const result = {
    ...size, duration: input.duration, ...await describePoster(poster),
    srcset: { avif: [], webp: [] }, poster: url('poster.webp'), preview: url('preview.mp4'),
    mp4: url('film.mp4'), webm: url('film.webm')
  };
  if (options.studioSting) {
    const trim = input.duration > 4 ? ['-t', '3'] : [];
    await ffmpeg([...fromMaster, '-an', ...trim, ...strip, ...h264, file('sting.mp4')]);
    result.sting = url('sting.mp4');
  }
  if (options.featured) {
    await sharp(poster).resize(1200, 630, { fit: 'cover', position: 'attention' }).webp({ quality: 82 }).toFile(file('social.webp'));
    result.social = url('social.webp');
  }
  return result;
}
