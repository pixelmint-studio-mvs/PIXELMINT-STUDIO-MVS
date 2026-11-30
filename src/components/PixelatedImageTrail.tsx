'use client';

import { useEffect, useRef } from 'react';

function paintArtwork(source: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

type TrailPoint = { x: number; y: number; time: number };

export function PixelatedImageTrail({ sources }: { sources: string[] }) {
  const overlay = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const layer = overlay.current;
    const section = layer?.parentElement;
    if (!section || !layer || !sources.length) return;
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
    const cache = document.createElement('div');
    cache.hidden = true;
    layer.appendChild(cache);
    const pool: HTMLImageElement[] = [];
    const failed = new Set<string>();
    let cursor = 0;
    let pending: TrailPoint | null = null;
    let previous: TrailPoint | null = null;

    function advance(image: HTMLImageElement) {
      for (let i = 0; i < sources.length; i++) {
        const src = sources[cursor++ % sources.length];
        if (failed.has(src)) continue;
        image.dataset.source = src;
        image.src = src;
        return;
      }
    }

    function stamp() {
      if (!pending || !layer || !motion.matches) return;
      const index = pool.findIndex(image => image.complete && image.naturalWidth > 0);
      if (index < 0) return;
      const image = pool[index];
      const ratio = image.naturalWidth / image.naturalHeight;
      const width = Math.min(195, 220 * ratio, layer.clientWidth * .33);
      const height = width / ratio;
      const density = Math.min(window.devicePixelRatio || 1, 2);
      const detail = paintArtwork(image, width * density, height * density);
      if (!detail) return;
      const pixels = paintArtwork(detail, width / 4, height / 4);
      const print = document.createElement('div');
      print.className = 'folio-stamp';
      Object.assign(print.style, {
        left: pending.x - width / 2 + 'px', top: pending.y - height / 2 + 'px',
        width: width + 'px', height: height + 'px'
      });
      print.appendChild(detail);
      if (pixels) print.appendChild(pixels);
      // The first child is the hidden image pool. Keep at most eight visible prints.
      if (layer.childElementCount >= 9) cache.nextElementSibling?.remove();
      layer.appendChild(print);
      const dx = previous ? pending.x - previous.x : 0;
      const dy = previous ? pending.y - previous.y : 0;
      const drift = 'translate(' + Math.max(-18, Math.min(18, dx / 4)) + 'px,' + Math.max(-14, Math.min(14, dy / 4)) + 'px)';
      pixels?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'forwards' });
      const animation = print.animate([
        { opacity: 1, transform: 'scale(.96)' },
        { opacity: 1, transform: drift, offset: .58 },
        { opacity: 0, transform: drift + ' scale(.97)' }
      ], { duration: 740, easing: 'ease-out', fill: 'forwards' });
      animation.onfinish = () => print.remove();
      previous = pending;
      pending = null;
      pool.push(...pool.splice(index, 1));
      advance(image);
    }

    function warm() {
      if (!motion.matches || pool.length) return;
      for (let i = 0; i < Math.min(4, sources.length); i++) {
        const image = new Image();
        image.alt = '';
        image.decoding = 'async';
        image.onload = stamp;
        image.onerror = () => {
          if (image.dataset.source) failed.add(image.dataset.source);
          advance(image);
        };
        pool.push(image);
        cache.appendChild(image);
        advance(image);
      }
    }

    function reset() { previous = null; pending = null; }
    function move(event: PointerEvent) {
      if (!layer || !motion.matches || !event.isPrimary) return;
      warm();
      const rect = layer.getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top, time: event.timeStamp };
      if (event.type === 'pointerdown') reset();
      if (previous && (Math.hypot(point.x - previous.x, point.y - previous.y) < 48 || point.time - previous.time < 86)) return;
      pending = point;
      stamp();
    }

    function motionChanged() {
      reset();
      while (cache.nextElementSibling) cache.nextElementSibling.remove();
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) warm();
    }, { rootMargin: '180px' });
    observer.observe(section);
    section.addEventListener('pointermove', move, { passive: true });
    section.addEventListener('pointerdown', move, { passive: true });
    section.addEventListener('pointerleave', reset);
    section.addEventListener('pointercancel', reset);
    motion.addEventListener('change', motionChanged);
    return () => {
      observer.disconnect();
      section.removeEventListener('pointermove', move);
      section.removeEventListener('pointerdown', move);
      section.removeEventListener('pointerleave', reset);
      section.removeEventListener('pointercancel', reset);
      motion.removeEventListener('change', motionChanged);
      pool.forEach(image => { image.onload = null; image.onerror = null; });
      layer.replaceChildren();
    };
  }, [sources]);

  return <div ref={overlay} className="folio-trail" aria-hidden="true"/>;
}
