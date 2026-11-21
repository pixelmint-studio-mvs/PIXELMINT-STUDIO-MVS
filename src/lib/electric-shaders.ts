// The studio mark uses the supplied electric logo's gradient noise and strand falloff.
// Its fixed silhouette is baked into the RGB contour texture once.
export const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(corner.x, 1.0 - corner.y);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

export const fragment = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D contours;
uniform float time;
uniform vec2 pointer;
uniform vec3 filamentColor;
uniform vec3 haloColor;
in vec2 uv;
out vec4 pixel;

uint scramble(uint x) {
  x ^= x >> 16u;
  x *= 0x7feb352du;
  x ^= x >> 15u;
  x *= 0x846ca68bu;
  x ^= x >> 16u;
  return x;
}

vec4 corner(ivec2 c, uint seed) {
  uint h = scramble(uint(c.x) * 0x8da6b343u + uint(c.y) * 0xd8163841u + seed * 0xcb1ab31fu);
  return vec4(uvec4(h, h >> 8u, h >> 16u, h >> 24u) & 255u) / 127.5 - 1.0;
}

vec2 drift(vec2 p, uint seed, out mat2 jac) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  ivec2 c = ivec2(i);
  vec4 ga = corner(c, seed);
  vec4 gb = corner(c + ivec2(1, 0), seed);
  vec4 gc = corner(c + ivec2(0, 1), seed);
  vec4 gd = corner(c + ivec2(1, 1), seed);
  vec2 fb = f - vec2(1.0, 0.0);
  vec2 fc = f - vec2(0.0, 1.0);
  vec2 fd = f - vec2(1.0);
  vec2 va = vec2(dot(ga.xy, f), dot(ga.zw, f));
  vec2 vb = vec2(dot(gb.xy, fb), dot(gb.zw, fb));
  vec2 vc = vec2(dot(gc.xy, fc), dot(gc.zw, fc));
  vec2 vd = vec2(dot(gd.xy, fd), dot(gd.zw, fd));
  vec2 k = va - vb - vc + vd;
  vec4 g = ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd);
  jac = mat2(
    g.xy + du * (u.yx * k.x + vec2(vb.x - va.x, vc.x - va.x)),
    g.zw + du * (u.yx * k.y + vec2(vb.y - va.y, vc.y - va.y))
  );
  return va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * k;
}

float wobble(vec2 p, uint seed) {
  mat2 jac;
  return drift(p, seed, jac).x;
}

vec2 glowShape(float line, float spread, float w) {
  float x = abs(line);
  float y = abs(spread);
  return vec2(exp(-x * x / (w * w * 0.5)) + exp(-y / (w * 2.2)) * 0.6, exp(-y / (w * 4.5)) * 0.5);
}


void main() {
  vec3 field = texture(contours, uv).rgb;
  float distanceToEdge = (field.r - 0.5) * 128.0;
  float energy = 0.0;
  float halo = (field.g * 0.12 + field.b * 0.045);
  if (abs(distanceToEdge) < 22.0) {
    vec2 p = uv * 896.0;
    float focus = exp(-15.0 * length(uv - pointer));
    for (int i = 0; i < 3; ++i) {
      float strand = float(i);
      uint seed = 3u + uint(i) * 7u;
      mat2 jac;
      vec2 driftOffset = drift(p * 0.028 + vec2(time * 0.29, time * 0.21), seed, jac);
      vec2 crinkle = drift(p * 0.1 + driftOffset * 0.4 + vec2(-time, time * 0.6), seed + 1u, jac);
      vec2 offset = (driftOffset * (3.5 + strand * 4.0) + crinkle * 2.8) * (1.0 + focus);
      float line = (texture(contours, uv + offset / 896.0).r - 0.5) * 128.0;
      vec2 glow = glowShape(line, line, 1.25 + 0.4 * strand);
      float wave = 0.5 + 0.5 * wobble(p * 0.006 + vec2(time * 0.25, strand), seed);
      float gain = (i == 0 ? 1.0 : 0.55) * (wave + focus * 0.5);
      energy += glow.x * gain;
      halo += glow.y * gain;
    }
  }
  float alpha = 1.0 - exp(-energy - halo);
  vec3 tint = (filamentColor * energy + haloColor * halo) / max(0.0001, energy + halo);
  pixel = vec4(tint * alpha, alpha);
}`;
