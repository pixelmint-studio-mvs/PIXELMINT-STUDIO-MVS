// Botanical surface mesh with studio lighting, plus a canvas fallback for devices without WebGL.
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
// T and u identify a point on the blade: base to tip, then left to right.
type Material = 'blade' | 'edge' | 'midrib' | 'vein' | 'drop' | 'chip';
type Point = {
  position: V;
  normal: V;
};
type Facet = {
  corners: [Point, Point, Point];
  normal: V;
  material: Material;
  tone: number;
};
const TAU = 2 * Math.PI;
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const subtract = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function unit(v: V): V {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}
function bladePosition(t: number, u: number): V {
  const arch = Math.pow(Math.max(0, Math.sin(Math.PI * t)), .82);
  const a = Math.abs(u);
  const tooth = Math.cos(TAU * 16 * t);
  const width = arch * (6.35 - 1.35 * t);
  const margin = width * (.11 * tooth * Math.pow(a, 4));
  const offset = u * width + Math.sign(u) * margin;
  const warp = .76 * (t - .45) + .23 * Math.sin(TAU * t);
  const crown = arch * (1.45 * (1 - a) - .58 * a * a + .32 * Math.sin(a * Math.PI));
  const fold = .22 * arch * Math.sin(TAU * (7 * t - .92 * a)) * Math.sin(Math.PI * a);
  const z = crown + fold;
  return [.7 * Math.sin(Math.PI * t) - .62 * t + offset * Math.cos(warp) + z * Math.sin(warp), -9.1 + 19.65 * t + a * a * arch * (.45 - .28 * Math.sin(TAU * 16 * t)), .9 * Math.sin(Math.PI * t) - .58 * Math.cos(TAU * t) + z * Math.cos(warp) - offset * Math.sin(warp)];
}
function bladePoint(t: number, u: number): Point {
  const position = bladePosition(t, u);
  const du = subtract(bladePosition(t, clamp(u + .002, -1, 1)), bladePosition(t, clamp(u - .002, -1, 1)));
  const dt = subtract(bladePosition(clamp(t + .001, .0001, .9999), u), bladePosition(clamp(t - .001, .0001, .9999), u));
  return {
    position,
    normal: unit(cross(du, dt))
  };
}
function leafMesh(compact = false): Facet[] {
  const facets: Facet[] = [];
  function triangle(a: Point, b: Point, c: Point, material: Material, tone: number) {
    const face = cross(subtract(b.position, a.position), subtract(c.position, a.position));
    if (Math.hypot(...face) < 1e-7) return;
    facets.push({
      corners: [a, b, c],
      normal: unit(face),
      material,
      tone
    });
  }
  const rows = compact ? 32 : 48,
    columns = compact ? 8 : 12;
  const blade: Point[][] = Array.from({
    length: rows + 1
  }, (_, row) => {
    const t = clamp(row / rows, .0002, .9998);
    return Array.from({
      length: columns + 1
    }, (_, col) => bladePoint(t, 2 * col / columns - 1));
  });
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const a = blade[r][c],
      b = blade[r][c + 1],
      d = blade[r + 1][c],
      e = blade[r + 1][c + 1];
    const tone = .23 + .33 * r / rows + .17 * Math.abs(2 * c / columns - 1) + noise(c, r) * .16;
    triangle(a, b, d, 'blade', tone);
    triangle(b, e, d, 'blade', tone + noise(r, c) * .07);
  }
  // Polygonal tubes give the veins volume even when the blade turns edge-on.
  function tube(points: V[], radius: (t: number) => number, material: Material, sides: number, tone: number) {
    if (compact) {
      points = points.filter((_, i) => i === 0 || i === points.length - 1 || i % 2 === 0);
      sides = Math.min(sides, 4);
    }
    let previous: Point[] = [];
    for (let i = 0; i < points.length; i++) {
      const centre = points[i],
        t = i / (points.length - 1);
      const tangent = unit(subtract(points[Math.min(i + 1, points.length - 1)], points[Math.max(0, i - 1)]));
      const across = unit(cross(tangent, Math.abs(tangent[2]) > .92 ? [0, 1, 0] : [0, 0, 1]));
      const up = cross(across, tangent);
      const ring = Array.from({
        length: sides
      }, (_, j): Point => {
        const angle = TAU * j / sides;
        const n: V = [0, 1, 2].map(k => across[k] * Math.cos(angle) + up[k] * Math.sin(angle)) as V;
        return {
          position: [centre[0] + radius(t) * n[0], centre[1] + radius(t) * n[1], centre[2] + radius(t) * n[2]],
          normal: n
        };
      });
      if (i > 0) for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        triangle(previous[j], ring[j], previous[k], material, tone);
        triangle(previous[k], ring[j], ring[k], material, tone);
      }
      previous = ring;
    }
  }
  function raised(t: number, u: number, height: number): V {
    const p = bladePoint(clamp(t, .0002, .9998), u);
    return p.position.map((v, k) => v + height * p.normal[k]) as V;
  }
  const axis: V[] = [];
  for (let i = 0; i < 6; i++) {
    const p = bladePosition(.0002, 0),
      v = 1 - i / 6;
    axis.push([p[0] - .85 * v * v, p[1] - 2.9 * v, p[2] - .6 * v]);
  }
  for (let i = 0; i <= 32; i++) axis.push(raised(i / 32, 0, .12 * (1 - i / 32)));
  tube(axis, t => .045 + .21 * (1 - t), 'midrib', 7, .84);
  for (const side of [-1, 1]) {
    const edge = blade.map(row => row[side < 0 ? 0 : columns].position);
    tube(edge, t => .035 + .036 * Math.sin(Math.PI * t), 'edge', 4, .80);
    for (let i = 0; i < 8; i++) {
      const root = .048 + i * .103 + (side < 0 ? .012 : 0);
      const path = (s: number) => [root + (.163 - .065 * root) * s + .037 * s * s, side * s * .985] as const;
      const branch: V[] = Array.from({
        length: 11
      }, (_, j) => {
        const [t, u] = path(j / 10);
        return raised(t, u, .055);
      });
      tube(branch, t => .015 + .087 * (1 - t) * (1 - .5 * root), 'vein', 4, .70);
      for (const start of [.43, .67]) {
        const [t, u] = path(start);
        const fork = Array.from({
          length: 5
        }, (_, j) => raised(t + .115 * j / 4, u + side * .18 * j / 4, .043));
        tube(fork, t => .010 + .030 * (1 - t), 'vein', 3, .36);
      }
    }
  }
  // Small, sharply faceted gems remain visibly separate from the organic silhouette.
  for (const [cx, cy, cz, size] of [[2.4, 10.4, .6, .83], [4.15, 10.95, -.4, .5], [3.5, 12.3, .2, .46], [5.0, 12.85, -.15, .28]]) {
    const verts = vertices.map(([x, y, z]): V => [cx + size * (x * .91 + y * .18), cy + size * (y * .88 - x * .19 + z * .19), cz + size * (z * .85 - y * .25)]);
    faceIndices.forEach(face => {
      const n = unit(cross(subtract(verts[face[1]], verts[face[0]]), subtract(verts[face[2]], verts[face[0]])));
      const p = face.map(i => ({
        position: verts[i],
        normal: n
      }));
      triangle(p[0], p[1], p[2], 'chip', .64);
      triangle(p[2], p[3], p[0], 'chip', .70);
    });
  }
  for (const [t, u, r] of [[.30, -.48, .19], [.47, .48, .32], [.70, -.4, .24], [.53, -.72, .12], [.82, .34, .13]]) {
    const p = raised(t, u, r * .75);
    function sample(i: number, j: number): Point {
      const a = i * Math.PI / 4,
        b = j * TAU / 8;
      const n: V = [Math.cos(b) * Math.sin(a), Math.sin(b) * Math.sin(a), Math.cos(a)];
      return {
        position: [p[0] + r * n[0], p[1] + r * n[1], p[2] + r * n[2]],
        normal: n
      };
    }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) {
      const a = sample(i, j),
        b = sample(i + 1, j),
        c = sample(i, j + 1),
        d = sample(i + 1, j + 1);
      triangle(a, b, c, 'drop', .85);
      triangle(c, b, d, 'drop', .85);
    }
  }
  return facets;
}
const materialIndex: Record<Material, number> = {
  blade: 0,
  edge: 1,
  midrib: 2,
  vein: 3,
  drop: 4,
  chip: 5
};
const leaf = leafMesh();
let compactLeaf: Facet[] | undefined;
const vertexShader = `
attribute vec3 position;
attribute vec3 normal;
attribute vec2 finish;
uniform mat3 rotation;
uniform vec2 scale;
varying vec3 surfaceNormal;
varying vec3 objectPosition;
varying vec2 material;
void main(){
  vec3 p=rotation*position;
  gl_Position=vec4(p.xy*scale,-p.z*.032,1.0-p.z*.009);
  surfaceNormal=rotation*normal;
  objectPosition=position;
  material=finish;
}`;
const fragmentShader = `
precision mediump float;
varying vec3 surfaceNormal;
varying vec3 objectPosition;
varying vec2 material;
float strip(vec3 direction,vec3 axis,float spread,float exponent){
  return pow(max(0.0,1.0-abs(dot(direction,normalize(axis)))*spread),exponent);
}
void main(){
  vec3 n=normalize(surfaceNormal);
  if(n.z<0.0)n=-n;
  vec3 view=vec3(0.0,0.0,1.0);
  vec3 r=reflect(-view,n);
  vec3 key=normalize(vec3(-.54,.70,.59));
  float light=max(dot(n,key),0.0);
  float rim=pow(1.0-abs(n.z),2.9);
  float tone=material.y;
  float m=material.x;
  float rail=strip(r,vec3(.87,.49,.11),3.7,2.2);
  float narrow=strip(r,vec3(-.26,.94,-.27),8.0,3.1);
  float hotspot=pow(max(dot(r,normalize(vec3(-.5,.67,.55))),0.0),25.0);
  float tiny=sin(objectPosition.y*13.1+objectPosition.x*9.5)*sin(objectPosition.x*27.0)*.009;
  vec3 pigment=mix(vec3(.007,.105,.047),vec3(.16,.73,.18),tone);
  vec3 c=pigment*(.45+1.0*light+tiny);
  c+=vec3(.12,.33,.13)*rail+vec3(.18,.30,.18)*narrow;
  c+=rim*vec3(.36,.65,.16)+.62*hotspot*vec3(.90,1.0,.83);
  if(m>.5 && m<1.5)c=mix(c,vec3(.46,.82,.37),.43)+rail*.23;
  if(m>1.5 && m<2.5){
    c=vec3(.075,.12,.10)+vec3(.22,.30,.26)*light+vec3(.84,.87,.82)*rail+vec3(.52,.55,.52)*narrow+rim*.33;
  }
  if(m>2.5 && m<3.5)c=mix(c,vec3(.46,.76,.36)*(.40+.66*light),.74)+rail*.22;
  if(m>3.5 && m<4.5)c=vec3(.015,.13,.09)+vec3(.61,.81,.73)*rim+vec3(.90,1.0,.96)*(hotspot+rail*.43);
  if(m>4.5)c=vec3(.21,.46,.015)*(.38+light)+vec3(.73,.91,.23)*(rail*.56+rim*.43)+hotspot*.35;
  gl_FragColor=vec4(c,1.);
}`;
type LeafRenderer = (ctx: CanvasRenderingContext2D, width: number, height: number, scale: number, matrix: Float32Array) => boolean;
let hardwareRenderer: LeafRenderer | null | undefined;
function createLeafRenderer(): LeafRenderer | null {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false
  });
  if (!gl) return null;
  const program = gl.createProgram();
  if (!program) return null;
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertexShader], [gl.FRAGMENT_SHADER, fragmentShader]] as const) {
    const shader = gl.createShader(kind);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      gl.deleteProgram(program);
      return null;
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const data = new Float32Array(leaf.length * 3 * 8);
  let offset = 0;
  for (const facet of leaf) for (const point of facet.corners) {
    const mixed = point.normal.map((k, i) => k * .80 + facet.normal[i] * .20) as V;
    data.set([...point.position, ...unit(mixed), materialIndex[facet.material], facet.tone], offset);
    offset += 8;
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  for (const [name, length, offset] of [['position', 3, 0], ['normal', 3, 12], ['finish', 2, 24]] as const) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, length, gl.FLOAT, false, 32, offset);
  }
  const rotation = gl.getUniformLocation(program, 'rotation'),
    scale = gl.getUniformLocation(program, 'scale');
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);
  return (ctx, width, height, unit, matrix) => {
    if (gl.isContextLost()) return false;
    const ratio = Math.min(1.65, ctx.canvas.width / Math.max(1, width));
    const w = Math.max(1, Math.round(width * ratio)),
      h = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(rotation, false, matrix);
    gl.uniform2f(scale, 2 * unit / width, 2 * unit / height);
    gl.drawArrays(gl.TRIANGLES, 0, data.length / 8);
    ctx.drawImage(canvas, 0, 0, width, height);
    return true;
  };
}
function rotationMatrix(yaw: number, pitch: number, roll: number): Float32Array {
  const y = Math.cos(yaw),
    s = Math.sin(yaw),
    p = Math.cos(pitch),
    a = Math.sin(pitch),
    r = Math.cos(roll),
    b = Math.sin(roll);
  return new Float32Array([y * r - s * a * b, y * b + s * a * r, -s * p, -p * b, p * r, a, s * r + y * a * b, s * b - y * a * r, y * p]);
}
function transform(v: V, m: Float32Array): V {
  return [v[0] * m[0] + v[1] * m[3] + v[2] * m[6], v[0] * m[1] + v[1] * m[4] + v[2] * m[7], v[0] * m[2] + v[1] * m[5] + v[2] * m[8]];
}
function paintLeaf(ctx: CanvasRenderingContext2D, w: number, h: number, yaw: number, pitch: number) {
  const scale = Math.min(w / 24, h / 25.5);
  const matrix = rotationMatrix(yaw, pitch, -.60);
  if (hardwareRenderer === undefined) hardwareRenderer = createLeafRenderer();
  if (hardwareRenderer?.(ctx, w, h, scale, matrix)) return;
  // A software pass keeps touch and keyboard rotation usable without a GPU context.
  compactLeaf ??= leafMesh(true);
  const list = compactLeaf.map(f => {
    const vertices = f.corners.map(p => transform(p.position, matrix));
    return {
      f,
      vertices,
      z: vertices[0][2] + vertices[1][2] + vertices[2][2]
    };
  }).sort((a, b) => a.z - b.z);
  const palette: Record<Material, V> = {
    blade: [25, 137, 55],
    edge: [119, 198, 101],
    midrib: [155, 180, 158],
    vein: [117, 180, 83],
    drop: [82, 158, 132],
    chip: [121, 194, 29]
  };
  for (const {
    f,
    vertices
  } of list) {
    const n = transform(f.normal, matrix),
      sign = n[2] < 0 ? -1 : 1;
    const light = clamp(sign * (-.52 * n[0] + .72 * n[1] + .58 * n[2]));
    const glint = clamp(1 - Math.abs(.92 * n[0] + .32 * n[1] + .28 * n[2]) * 3);
    const tone = .34 + light * .7 + f.tone * .25;
    const rgb = palette[f.material].map(v => Math.round(v * tone + glint * glint * 51));
    ctx.beginPath();
    vertices.forEach(([x, y, z], i) => {
      const zoom = scale / (1 - z * .009),
        sx = w / 2 + x * zoom,
        sy = h / 2 - y * zoom;
      if (i === 0) ctx.moveTo(sx, sy);else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.fillStyle = 'rgb(' + rgb.join(',') + ')';
    ctx.fill();
    if (f.material === 'blade') {
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = .45;
      ctx.stroke();
    }
  }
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
export const models = [[], field(), system()];
export function drawModel(ctx: CanvasRenderingContext2D, w: number, h: number, index: number, yaw: number, pitch: number) {
  ctx.clearRect(0, 0, w, h);
  if (w <= 0 || h <= 0) return;
  if (index === 0) {
    paintLeaf(ctx, w, h, yaw, pitch);
    return;
  }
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
