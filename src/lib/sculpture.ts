// Orthographic software renderer. The same model works on devices without WebGL.
type V = [number, number, number];
type Cell = {
  at: V;
  size: number;
  tone: number;
  accent?: boolean;
};
const faceIndices = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]];
const normals: V[] = [[0, 0, -1], [0, 0, 1], [0, -1, 0], [0, 1, 0], [-1, 0, 0], [1, 0, 0]];
const vertices: V[] = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
const noise = (x: number, y: number) => {
  const a = Math.sin(x * 37.71 + y * 93.11) * 4723.33;
  return a - Math.floor(a);
};
function leaf(): Cell[] {
  const cells: Cell[] = [];
  for (let row = 0; row <= 21; row++) {
    const t = row / 21,
      width = Math.pow(Math.sin(Math.PI * t), .85) * (5.7 + 1.1 * t);
    for (let col = -7; col <= 7; col++) {
      if (Math.abs(col) > width + .19) continue;
      const branch = (row - 3 - Math.abs(col) * .96) % 5.1;
      if (col !== 0 && row > 3 && row < 18 && Math.abs(col) < width * .89 && branch >= 0 && branch < .82) continue;
      const ridge = 1 - Math.abs(col) / Math.max(width, 1);
      cells.push({
        at: [col * .97 + (t * t - .25) * 1.65, (row - 10.3) * .94, ridge * 1.9 + Math.sin(t * Math.PI) * .5],
        size: .95,
        tone: .2 + .57 * t + .13 * noise(row, col) + (col < 0 ? .08 : 0),
        accent: col === 0 || row > 4 && row < 18 && Math.abs(col) < width * .85 && branch >= .82 && branch < 1.6
      });
    }
  }
  for (let i = 1; i < 4; i++) cells.push({
    at: [-.5 - i * .10, -10 - i * .76, .75],
    size: .66,
    tone: .21
  });
  for (const [x, y, z, size] of [[6.5, 5, 1, 1.8], [8.5, 8.5, -1, 1.4], [9.6, 4.6, 1.6, 1.1], [-6.6, 5, -1, .8]]) cells.push({
    at: [x, y, z],
    size,
    tone: .55 + .35 * noise(x, y)
  });
  return cells;
}
function field(): Cell[] {
  const cells: Cell[] = [];
  for (let x = -4; x <= 4; x++) for (let y = -4; y <= 4; y++) {
    const r = Math.sqrt(x * x + y * y);
    if (r > 4.9) continue;
    cells.push({
      at: [x * 2.12, y * 1.97, Math.sin(r * .95) * 2.7],
      size: 1.1 + noise(x, y) * .45,
      tone: .28 + .63 * (y + 4) / 8
    });
  }
  return cells;
}
function system(): Cell[] {
  const cells: Cell[] = [];
  for (let x = -3; x <= 3; x++) for (let y = -3; y <= 3; y++) for (let z = -3; z <= 3; z++) {
    if ([x, y, z].filter(v => Math.abs(v) === 3).length < 2) continue;
    cells.push({
      at: [x * 1.85, y * 1.85, z * 1.85],
      size: 1.69,
      tone: .32 + (y + 3) * .08 + noise(x, z) * .12
    });
  }
  return cells;
}
export const models = [leaf(), field(), system()];
export function drawModel(ctx: CanvasRenderingContext2D, w: number, h: number, index: number, yaw: number, pitch: number) {
  ctx.clearRect(0, 0, w, h);
  const unit = Math.min(w / 27, h / 26),
    roll = index === 0 ? -.55 : index === 1 ? -.3 : -.12;
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cr = Math.cos(roll),
    sr = Math.sin(roll);
  function rotate(v: V): V {
    const x = v[0] * cy + v[2] * sy,
      z = -v[0] * sy + v[2] * cy,
      y = v[1] * cp - z * sp;
    return [x * cr - y * sr, x * sr + y * cr, v[1] * sp + z * cp];
  }
  const lights = normals.map(n => rotate(n));
  const list = models[index].map(cell => ({
    cell,
    pos: rotate(cell.at)
  })).sort((a, b) => a.pos[2] - b.pos[2]);
  const cx = w * .487,
    cy2 = h * .49;
  const gradient = ctx.createRadialGradient(cx, cy2, unit, cx, cy2, unit * 13);
  gradient.addColorStop(0, 'rgba(94,164,33,.105)');
  gradient.addColorStop(1, 'rgba(48,109,30,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  for (const {
    cell,
    pos
  } of list) {
    const size = cell.size / 2;
    const depth = 1 + pos[2] * .008;
    const points = vertices.map(v => {
      const p = rotate(v.map(k => k * size) as V);
      return [cx + (pos[0] + p[0]) * unit * depth, cy2 - (pos[1] + p[1]) * unit * depth];
    });
    faceIndices.forEach((face, f) => {
      const n = lights[f];
      if (n[2] < .001) return;
      const light = Math.max(0, -n[0] * .44 + n[1] * .79 + n[2] * .42);
      const glint = Math.pow(Math.max(0, -n[0] * .29 + n[1] * .48 + n[2] * .83), 12);
      const t = Math.max(0, Math.min(1, cell.tone + (cell.accent ? .11 : 0)));
      const value = .28 + light * .88;
      const red = (cell.accent ? 130 + 82 * t : 6 + 178 * Math.pow(t, 2)) * value + glint * 43;
      const green = (cell.accent ? 180 + 68 * t : 104 + 148 * t) * value + glint * 32;
      const blue = (cell.accent ? 79 + 32 * t : 89 - 63 * t) * value + glint * 25;
      ctx.beginPath();
      face.forEach((vi, i) => {
        const [x, y] = points[vi];
        if (i === 0) ctx.moveTo(x, y);else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = 'rgb(' + [red, green, blue].map(Math.round).join(',') + ')';
      ctx.fill();
      ctx.strokeStyle = 'rgba(214,255,170,' + (.09 + .21 * light) + ')';
      ctx.lineWidth = Math.min(1.05, unit * .047);
      ctx.lineJoin = 'round';
      ctx.stroke();
    });
  }
}
