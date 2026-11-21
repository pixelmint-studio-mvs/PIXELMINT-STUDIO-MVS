'use client';

import { useEffect, useRef, useState } from 'react';
import { Box, RotateCcw, Move, Pause, Play, ChevronLeft, ChevronRight } from 'lucide-react';
import { drawModel } from '@/lib/sculpture';
const names = ['Mint leaf', 'Pixel field', 'Open system'];
export function Specimen() {
  const canvas = useRef<HTMLCanvasElement>(null),
    rot = useRef({
      y: -.53,
      x: .30
    }),
    drag = useRef<{
      x: number;
      y: number;
      ox: number;
      oy: number;
    } | null>(null);
  const [model, setModel] = useState(0),
    [playing, setPlaying] = useState(false),
    [grabbed, setGrabbed] = useState(false);
  const repaint = useRef<() => void>(() => {});
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    let width = 1,
      height = 1,
      frame = 0,
      visible = true,
      last = 0;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    function draw() {
      if (ctx) drawModel(ctx, width, height, model, rot.current.y, rot.current.x);
    }
    function tick(now: number) {
      frame = 0;
      if (!visible || document.hidden) return;
      if (playing && !drag.current) {
        rot.current.y += Math.min(now - last, 50) * .00027;
        draw();
      }
      last = now;
      if (playing) frame = requestAnimationFrame(tick);
    }
    function start() {
      cancelAnimationFrame(frame);
      draw();
      if (playing && visible && !document.hidden) frame = requestAnimationFrame(tick);
    }
    const resize = new ResizeObserver(() => {
      const box = el.getBoundingClientRect(),
        ratio = Math.min(devicePixelRatio || 1, 2);
      width = box.width;
      height = box.height;
      el.width = Math.round(width * ratio);
      el.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      start();
      el.parentElement?.setAttribute('data-rendered', 'true');
    });
    const obs = new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      start();
    });
    obs.observe(el);
    resize.observe(el);
    repaint.current = draw;
    const motionChanged = () => { if (media.matches) setPlaying(false); };
    media.addEventListener('change', motionChanged);
    document.addEventListener('visibilitychange', start);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      obs.disconnect();
      media.removeEventListener('change', motionChanged);
      document.removeEventListener('visibilitychange', start);
    };
  }, [model, playing]);
  const select = (n: number) => {
    rot.current = {
      y: n === 2 ? -.65 : -.53,
      x: n === 2 ? .48 : .30
    };
    setModel(n);
    repaint.current();
  };
  return <figure className="specimen">
    <div className="frame-marks" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </div>
    <div className="spec-head mono">
      <span><Box size={15} /> Interactive 3D</span>
      <span>PM / OBJ—0{model + 1}</span>
    </div>
    <div className="scene-grid" aria-hidden="true" />
    <div className="scene-poster" aria-hidden="true" />
    <canvas ref={canvas} className={'scene ' + (grabbed ? 'grabbing' : '')} tabIndex={0} role="img" aria-label={'Interactive 3D model: ' + names[model] + '. Drag, or use arrow keys to rotate. Press Home to reset.'} onKeyDown={e => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'].includes(e.key)) {
        e.preventDefault();
        if (e.key === 'Home') select(model);else {
          if (e.key === 'ArrowLeft') rot.current.y -= .16;
          if (e.key === 'ArrowRight') rot.current.y += .16;
          if (e.key === 'ArrowUp') rot.current.x -= .11;
          if (e.key === 'ArrowDown') rot.current.x += .11;
          repaint.current();
        }
      }
    }} onPointerDown={e => {
      drag.current = {
        x: e.clientX,
        y: e.clientY,
        ox: rot.current.x,
        oy: rot.current.y
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      setGrabbed(true);
    }} onPointerMove={e => {
      const d = drag.current;
      if (!d) return;
      rot.current.y = d.oy + (e.clientX - d.x) * .013;
      rot.current.x = Math.max(-1.3, Math.min(1.3, d.ox + (e.clientY - d.y) * .009));
      repaint.current();
    }} onPointerUp={() => {
      drag.current = null;
      setGrabbed(false);
    }} onPointerCancel={() => {
      drag.current = null;
      setGrabbed(false);
    }}>A three-dimensional emerald mint leaf with a silver midrib and branching veins.</canvas>
    <div className="scene-floor" aria-hidden="true" />
    <figcaption>
      <div>
        <strong>{names[model]}</strong>
        <small className="mono"><Move size={12} /> Drag to rotate</small>
      </div>
      <div className="scene-tools">
        <button aria-label="Previous model" onClick={() => select((model + 2) % 3)}>
          <ChevronLeft />
        </button>
        <button aria-label={playing ? 'Pause rotation' : 'Play rotation'} onClick={() => setPlaying(!playing)}>{playing ? <Pause /> : <Play />}</button>
        <button aria-label="Next model" onClick={() => select((model + 1) % 3)}>
          <ChevronRight />
        </button>
        <button aria-label="Reset model orientation" onClick={() => select(model)}>
          <RotateCcw />
        </button>
      </div>
    </figcaption>
  </figure>;
}
