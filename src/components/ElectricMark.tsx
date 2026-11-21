'use client';

import { useEffect, useRef } from 'react';
import { fragment, vertex } from '@/lib/electric-shaders';

function startFilaments(host: HTMLDivElement) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', {
    alpha: true, antialias: false, depth: false, powerPreference: 'low-power'
  });
  if (!gl) return;

  const program = gl.createProgram();
  if (!program) return;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) continue;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return;
  }
  gl.useProgram(program);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.uniform1i(gl.getUniformLocation(program, 'contours'), 0);
  const styles = getComputedStyle(host);
  for (const [variable, uniform] of [['--lime', 'filamentColor'], ['--green', 'haloColor']]) {
    const color = parseInt(styles.getPropertyValue(variable).trim().slice(1), 16);
    gl.uniform3f(gl.getUniformLocation(program, uniform), (color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255);
  }
  const time = gl.getUniformLocation(program, 'time');
  const pointer = gl.getUniformLocation(program, 'pointer');
  gl.uniform2f(pointer, -2, -2);
  let visible = false;
  let ready = false;
  let frame = 0;
  let lastDraw = 0;
  let elapsed = 0;
  let playUntil = 0;

  function draw(now: number) {
    frame = 0;
    if (!ready || !visible || document.hidden) return;
    if (now - lastDraw >= 32 || lastDraw === 0) {
      elapsed += Math.min((now - lastDraw) / 1000, 0.05);
      lastDraw = now;
      gl!.uniform1f(time, elapsed);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    }
    if (now < playUntil) frame = requestAnimationFrame(draw);
  }
  function wake() {
    playUntil = performance.now() + 4400;
    if (ready && visible && !document.hidden && !frame) frame = requestAnimationFrame(draw);
  }
  function aim(event: PointerEvent) {
    const bounds = host.getBoundingClientRect();
    gl!.uniform2f(pointer, (event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height);
    wake();
  }
  function leave() {
    gl!.uniform2f(pointer, -2, -2);
    wake();
  }
  const size = new ResizeObserver(() => {
    const pixels = Math.max(1, Math.min(896, Math.round(host.clientWidth * devicePixelRatio)));
    canvas.width = canvas.height = pixels;
    gl.viewport(0, 0, pixels, pixels);
    wake();
  });
  size.observe(host);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) wake();
  });
  visibility.observe(host);
  document.addEventListener('visibilitychange', wake);
  host.addEventListener('pointermove', aim);
  host.addEventListener('pointerleave', leave);
  const bitmap = new Image();
  bitmap.onload = () => {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bitmap);
    ready = true;
    host.appendChild(canvas);
    wake();
  };
  bitmap.src = '/brand/pixelmint-electric-field.png';

  return () => {
    ready = false;
    bitmap.onload = null;
    cancelAnimationFrame(frame);
    size.disconnect();
    visibility.disconnect();
    document.removeEventListener('visibilitychange', wake);
    host.removeEventListener('pointermove', aim);
    host.removeEventListener('pointerleave', leave);
    canvas.remove();
    gl.deleteTexture(texture);
    gl.deleteProgram(program);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
}

export function ElectricMark() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    let stop: (() => void) | undefined;
    function update() {
      stop?.();
      stop = preference.matches ? undefined : startFilaments(element!);
    }
    update();
    preference.addEventListener('change', update);
    return () => {
      preference.removeEventListener('change', update);
      stop?.();
    };
  }, []);
  return <div ref={host} className="electric-contour" />;
}
