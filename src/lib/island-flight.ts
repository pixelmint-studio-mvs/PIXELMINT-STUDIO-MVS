import { islandChapters } from '@/config/island';

const lastStop = islandChapters.length - 1;
const bound = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
function ease(start: number, end: number, value: number) {
  const t = bound((value - start) / (end - start), 0, 1);
  return t * t * (3 - 2 * t);
}

// Each leg first steers toward the physical landmark, then dissolves into
// the matching closer photograph. Copy becomes visible after the handoff.
export function islandFrame(index: number, position: number, w: number, h: number, portrait: boolean) {
  const { home, exit } = islandChapters[index];
  const outgoing = bound(position - index, 0, 1);
  const incoming = bound(position - index + 1, 0, 1);
  const approach = ease(.04, .81, outgoing);
  const landing = index === 0 ? 1 : ease(.51, .81, incoming);
  const zoom = 1 + (index > 0 ? .12 * landing : 0) + (exit.zoom - 1) * approach;
  const focalX = home.x + (exit.x - home.x) * approach;
  const focalY = home.y + (exit.y - home.y) * approach;
  const cover = Math.max(w / 16, h / 9);
  const width = cover * 16;
  const height = cover * 9;
  let cameraX = w * (portrait ? .50 : .67) - width * zoom * focalX;
  let cameraY = h * .47 - height * zoom * focalY;
  if (index < lastStop) {
    // Keep the pole and its label in frame on tall phones and shallow widescreens.
    const poleX = width * zoom * exit.x;
    const poleY = height * zoom * exit.y;
    cameraX = bound(cameraX, 28 - poleX, w - 28 - poleX);
    cameraY = bound(cameraY, 82 - poleY, h - 12 - poleY);
  }
  const x = bound(cameraX, w - width * zoom, 0);
  const y = bound(cameraY, h - height * zoom, 0);
  const opacity = index === 0 ? 1 : ease(.54, .81, incoming);
  const copy = (index === 0 ? 1 : ease(.83, .985, incoming)) * (1 - ease(.005, .21, outgoing));
  return { width, height, x, y, zoom, opacity, copy, pinX: x + width * zoom * exit.x, pinY: y + height * zoom * exit.y };
}

function guide(root: HTMLElement) {
  const stage = root.querySelector<HTMLElement>('.island-window')!;
  const shots = Array.from(stage.querySelectorAll<HTMLElement>('.island-shot'));
  const stops = Array.from(stage.querySelectorAll<HTMLAnchorElement>('.island-rail a'));
  const nextLink = stage.querySelector<HTMLAnchorElement>('[data-tour-next]')!;
  const nextText = nextLink.querySelector('span')!;
  const media = shots[0].querySelector<HTMLElement>('.island-media')!;
  const nextLabels = ['Scroll to the terrace', 'Scroll inside the studio', 'Continue to selected work'];
  root.dataset.guided = 'true';

  let raf = 0;
  let unit = 1;
  let stickyTop = 0;
  let width = 0;
  let height = 0;
  let visible = true;
  let current = -1;
  let lastArrival = -Infinity;
  let portrait = false;
  let flight: { from: number; to: number; start: number; duration: number; focus: boolean } | null = null;
  const origin = () => scrollY + root.getBoundingClientRect().top - stickyTop;
  const position = () => bound((scrollY - origin()) / unit, 0, lastStop);

  function paint(p: number) {
    const nearest = Math.round(p);
    for (const [index, shot] of shots.entries()) {
      const frame = islandFrame(index, p, width, height, portrait);
      // Keep the outgoing shot opaque under the incoming layer until the dissolve finishes.
      const showing = p > index - 1 && p < index + 1;
      shot.style.visibility = showing ? 'visible' : 'hidden';
      const locked = frame.copy < .5 || !showing;
      if (shot.inert !== locked) shot.inert = locked;
      if (!showing) continue;
      const style = shot.style;
      style.setProperty('--shot-opacity', String(frame.opacity));
      style.setProperty('--shot-transform', 'translate3d(' + frame.x.toFixed(2) + 'px,' + frame.y.toFixed(2) + 'px,0) scale(' + frame.zoom.toFixed(4) + ')');
      style.setProperty('--copy-opacity', String(frame.copy));
      style.setProperty('--detail-opacity', String(ease(.14, .78, frame.copy)));
      style.setProperty('--action-opacity', String(ease(.32, 1, frame.copy)));
      style.setProperty('--copy-y', (16 * (1 - frame.copy)).toFixed(1) + 'px');
      style.setProperty('--pin-x', frame.pinX.toFixed(1) + 'px');
      style.setProperty('--pin-y', frame.pinY.toFixed(1) + 'px');
      style.setProperty('--pin-label-offset', bound(0, 68 - frame.pinX, width - 68 - frame.pinX).toFixed(1) + 'px');
    }
    if (current === nearest) return;
    current = nearest;
    stops.forEach((stop, i) => {
      if (i === nearest) stop.setAttribute('aria-current', 'step');
      else stop.removeAttribute('aria-current');
    });
    nextText.textContent = nextLabels[nearest];
    nextLink.href = nearest < lastStop ? '#island-' + islandChapters[nearest + 1].id : '#selected-work';
  }

  function tick(now: number) {
    raf = 0;
    if (flight) {
      const journey = flight;
      const elapsed = Math.min(1, (now - journey.start) / journey.duration);
      const p = journey.from + (journey.to - journey.from) * ease(0, 1, elapsed);
      window.scrollTo({ top: origin() + p * unit, behavior: 'instant' });
      paint(p);
      if (elapsed < 1) schedule();
      else {
        flight = null;
        lastArrival = now;
        if (journey.focus) shots[journey.to].querySelector<HTMLElement>('h1,h2')?.focus({ preventScroll: true });
      }
    } else if (visible) paint(position());
  }
  function schedule() { if (!raf && (visible || flight)) raf = requestAnimationFrame(tick); }
  function measure() {
    stickyTop = parseFloat(getComputedStyle(stage).top) || 0;
    unit = (root.offsetHeight - stage.offsetHeight) / lastStop;
    width = media.clientWidth;
    height = media.clientHeight;
    portrait = height < stage.clientHeight - 2;
    const cover = Math.max(width / 16, height / 9);
    stage.style.setProperty('--image-width', cover * 16 + 'px');
    stage.style.setProperty('--image-height', cover * 9 + 'px');
    if (unit > 0) paint(position());
  }
  function fly(to: number, focus = false) {
    const from = position();
    const image = shots[to].querySelector('img');
    if (image) image.loading = 'eager';
    flight = { from, to, start: performance.now(), duration: 950 + 180 * Math.abs(to - from), focus };
    schedule();
  }
  function nextStop(direction: number) {
    const raw = (scrollY - origin()) / unit;
    if (raw < -.015 || raw > lastStop + .015) return null;
    const next = direction > 0 ? Math.floor(raw + .015) + 1 : Math.ceil(raw - .015) - 1;
    return next >= 0 && next <= lastStop ? next : null;
  }
  function settle() {
    if (!visible || flight) return;
    const p = position();
    const nearest = Math.round(p);
    if (Math.abs(p - nearest) > .025) fly(nearest);
  }

  let wheelAt = -Infinity;
  let wheelSum = 0;
  let wheelUsed = false;
  let lastDirection = 0;
  function wheel(e: WheelEvent) {
    if (e.ctrlKey || !e.cancelable || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const direction = Math.sign(e.deltaY);
    const now = performance.now();
    if (now - wheelAt > 170 || direction !== lastDirection) { wheelSum = 0; wheelUsed = false; }
    lastDirection = direction;
    wheelAt = now;
    const next = nextStop(direction);
    if (flight || (wheelUsed && (next !== null || now - lastArrival < 250))) { e.preventDefault(); return; }
    if (next === null) return;
    e.preventDefault();
    wheelSum += Math.abs(e.deltaY) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? unit : 1);
    if (wheelSum >= 6) { wheelUsed = true; fly(next); }
  }
  let touch: { x: number; y: number; used: boolean } | null = null;
  function touchStart(e: TouchEvent) {
    touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, used: false } : null;
  }
  function touchMove(e: TouchEvent) {
    if (!touch || e.touches.length !== 1 || !e.cancelable) return;
    const dy = touch.y - e.touches[0].clientY;
    if (Math.abs(dy) <= Math.abs(touch.x - e.touches[0].clientX)) return;
    if (flight || touch.used) { e.preventDefault(); return; }
    const next = nextStop(Math.sign(dy));
    if (next === null) return;
    e.preventDefault();
    if (Math.abs(dy) >= 20) { touch.used = true; fly(next); }
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') { flight = null; return; }
    if (!visible || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (document.activeElement !== document.body && !root.contains(document.activeElement)) return;
    const space = e.key === ' ' && document.activeElement === document.body;
    const dir = space ? (e.shiftKey ? -1 : 1) : ['PageDown', 'ArrowDown'].includes(e.key) ? 1 : ['PageUp', 'ArrowUp'].includes(e.key) ? -1 : 0;
    if (!dir) return;
    if (flight) { e.preventDefault(); return; }
    const next = nextStop(dir);
    if (next !== null) { e.preventDefault(); fly(next, root.contains(document.activeElement)); }
  }
  function click(e: MouseEvent) {
    if (e.button !== 0 || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || !(e.target instanceof Element)) return;
    const link = e.target.closest<HTMLAnchorElement>('a');
    if (!link) return;
    const to = islandChapters.findIndex(chapter => link.hash === '#island-' + chapter.id);
    if (to < 0) { flight = null; return; }
    e.preventDefault();
    history.replaceState(history.state, '', link.hash);
    fly(to, e.detail === 0 || link.classList.contains('island-waypoint'));
  }
  function openHash() {
    const index = islandChapters.findIndex(chapter => location.hash === '#island-' + chapter.id);
    if (index < 0) return;
    flight = null;
    window.scrollTo({ top: origin() + index * unit, behavior: 'instant' });
    paint(index);
  }
  measure();
  openHash();
  const resize = new ResizeObserver(measure);
  resize.observe(stage);
  resize.observe(media);
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) schedule(); });
  observer.observe(root);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('scrollend', settle);
  window.addEventListener('hashchange', openHash);
  window.addEventListener('keydown', key);
  stage.addEventListener('click', click);
  stage.addEventListener('wheel', wheel, { passive: false });
  stage.addEventListener('touchstart', touchStart, { passive: true });
  stage.addEventListener('touchmove', touchMove, { passive: false });
  return () => {
    cancelAnimationFrame(raf);
    resize.disconnect();
    observer.disconnect();
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('scrollend', settle);
    window.removeEventListener('hashchange', openHash);
    window.removeEventListener('keydown', key);
    stage.removeEventListener('click', click);
    stage.removeEventListener('wheel', wheel);
    stage.removeEventListener('touchstart', touchStart);
    stage.removeEventListener('touchmove', touchMove);
    delete root.dataset.guided;
    shots.forEach(shot => { shot.removeAttribute('style'); shot.inert = false; });
    stage.removeAttribute('style');
  };
}

export function mountIslandFlight(root: HTMLElement) {
  const preference = matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 560px)');
  let stop: (() => void) | undefined;
  function sync() {
    stop?.();
    stop = preference.matches ? guide(root) : undefined;
  }
  sync();
  preference.addEventListener('change', sync);
  return () => { preference.removeEventListener('change', sync); stop?.(); };
}
