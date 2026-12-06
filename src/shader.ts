// One full-screen pass: ray-traced spheres, lit by the sun alone, then
// dithered into four inks with a blue-noise threshold.

export const VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG = `#version 300 es
precision highp float;
#define MAXP 10
uniform vec2 uRes;            // canvas size in pixels
uniform float uPx;            // canvas pixels per CSS pixel
uniform vec3 uCamPos, uCamR, uCamU, uCamF;
uniform float uFocal;
uniform vec4 uPl[MAXP];       // xyz centre, w radius
uniform vec4 uPlInfo[MAXP];   // xyz ink indices (dark, mid, light), w pattern
uniform float uOrbit[MAXP];
uniform int uN;
uniform int uSel;             // selected planet, -1 for none
uniform float uCell;          // dither cell, CSS pixels
uniform float uTime;
uniform float uSunSpin, uSelSpin;
uniform vec3 uInk[4];
uniform sampler2D uNoise, uSunText, uSelText;
out vec4 outColor;

const float PI = 3.14159265;

float sphere(vec3 ro, vec3 rd, vec3 c, float r, out float tFar) {
  vec3 oc = ro - c;
  float b = dot(oc, rd);
  float h = b * b - (dot(oc, oc) - r * r);
  if (h < 0.0) { tFar = -1.0; return -1.0; }
  h = sqrt(h);
  tFar = -b + h;
  return -b - h;
}

vec3 rayAt(vec2 frag) {
  vec2 p = (frag - 0.5 * uRes) / (0.5 * uRes.y);
  return normalize(uCamF * uFocal + uCamR * p.x + uCamU * p.y);
}

// pick between ramp stops a (t<.5 side) / b / c with the dither threshold
vec3 ramp(float t, vec3 inks, float th) {
  t = clamp(t, 0.0, 1.0) * 2.0;
  float i = floor(min(t, 1.999));
  float k = (t - i > th) ? i + 1.0 : i;
  int idx = int(k < 0.5 ? inks.x : (k < 1.5 ? inks.y : inks.z));
  return uInk[idx];
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n = i.x + i.y * 57.0 + i.z * 113.0;
  #define H(o) fract(sin(n + o) * 43758.5453)
  return mix(mix(mix(H(0.0), H(1.0), f.x), mix(H(57.0), H(58.0), f.x), f.y),
             mix(mix(H(113.0), H(114.0), f.x), mix(H(170.0), H(171.0), f.x), f.y), f.z);
}

// surface pattern per planet, in its own frame, values ~[-1, 1]
float pattern(int kind, vec3 n, float seed) {
  if (kind == 0) { // bands, like a gas giant
    return sin(n.y * 9.0 + vnoise(n * 3.0 + seed) * 2.5) * 0.9;
  } else if (kind == 1) { // mottled
    return (vnoise(n * 4.0 + seed) + 0.5 * vnoise(n * 9.0 + seed)) * 1.3 - 1.0;
  }
  // a few large dark spots
  float s = smoothstep(0.62, 0.7, vnoise(n * 2.6 + seed));
  return -s * 1.2 + 0.2;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  float cellPx = max(uCell * uPx, 1.0);
  vec2 cellId = floor(frag / cellPx);
  vec2 cellCentre = (cellId + 0.5) * cellPx;
  float th = texelFetch(uNoise, ivec2(mod(cellId, 64.0)), 0).r;
  th = clamp(th, 0.02, 0.98);

  vec3 ro = uCamPos;
  vec3 rd = rayAt(cellCentre);   // shading ray: one per dither cell
  vec3 rdPx = rayAt(frag);       // lettering ray: one per pixel, so type stays crisp

  // ---- nearest surface along the shading ray
  float tHit = 1e9; int hitId = -2; float tf;
  float ts = sphere(ro, rd, vec3(0.0), 1.0, tf);
  if (ts > 0.0) { tHit = ts; hitId = -1; }
  for (int i = 0; i < MAXP; i++) {
    if (i >= uN) break;
    float t = sphere(ro, rd, uPl[i].xyz, uPl[i].w, tf);
    if (t > 0.0 && t < tHit) { tHit = t; hitId = i; }
  }

  vec3 col = uInk[0];

  if (hitId == -1) {
    // the sun: paper core, sun-ink limb
    vec3 n = normalize(ro + rd * tHit);
    float mu = max(dot(n, -rd), 0.0);
    col = ramp(0.25 + 0.85 * pow(mu, 0.7), vec3(2.0, 2.0, 3.0), th);
  } else if (hitId >= 0) {
    vec4 pl = uPl[hitId];
    vec4 info = uPlInfo[hitId];
    vec3 p = ro + rd * tHit;
    vec3 n = normalize(p - pl.xyz);
    vec3 L = normalize(-p);
    float diff = dot(n, L);
    // shadow cast by the other planets
    for (int j = 0; j < MAXP; j++) {
      if (j >= uN) break;
      if (j == hitId) continue;
      float tj = sphere(p + n * 0.001, L, uPl[j].xyz, uPl[j].w, tf);
      if (tj > 0.0 && tj < length(p)) diff = min(diff, -0.2);
    }
    // planet-local frame turns slowly
    float a = uTime * 0.05 + float(hitId) * 1.7;
    vec3 ln = vec3(cos(a) * n.x - sin(a) * n.z, n.y, sin(a) * n.x + cos(a) * n.z);
    float pat = pattern(int(info.w), ln, float(hitId) * 7.3);
    float lit = smoothstep(-0.12, 0.95, diff);
    float tone = lit * (0.82 + 0.18 * pat);
    col = ramp(tone, info.xyz, th);
    // cool rim on the night side
    float mu = max(dot(n, -rd), 0.0);
    float rim = pow(1.0 - mu, 2.5) * (1.0 - lit);
    if (rim > th * 0.9 + 0.08) col = uInk[1];
  } else {
    // background: sun glow, orbits, stars
    float b = dot(-ro, rd);
    float d = length(ro + rd * max(b, 0.0)); // closest approach to the sun
    float glow = exp(-(d - 1.0) * 4.4);
    float g = clamp(glow * 0.5, 0.0, 1.0);
    col = ramp(g, vec3(0.0, 2.0, 2.0), th);
    if (col == uInk[0] && hash(cellId) > 0.9965) col = hash(cellId + 3.1) > 0.6 ? uInk[3] : uInk[1];
  }

  // ---- orbits on the plane y = 0, dashed, behind or in front as they should be
  if (abs(rd.y) > 1e-4) {
    float tp = -ro.y / rd.y;
    if (tp > 0.0 && tp < tHit) {
      vec3 q = ro + rd * tp;
      float R = length(q.xz);
      float pxWorld = tp / (uFocal * 0.5 * uRes.y) * cellPx; // world size of one cell here
      for (int i = 0; i < MAXP; i++) {
        if (i >= uN) break;
        if (abs(R - uOrbit[i]) < pxWorld * 0.55) {
          float ang = atan(q.z, q.x);
          float dash = fract(ang * uOrbit[i] * 7.0);
          if (dash < 0.5 && th < 0.85) col = uInk[1];
        }
      }
    }
  }

  // ---- lettering bands, traced per pixel
  // your name around the sun, letters cut out of whatever is behind them
  {
    float shell = 1.13;
    float tn = sphere(ro, rdPx, vec3(0.0), shell, tf);
    float tBlock = 1e9;
    for (int i = 0; i < MAXP; i++) {
      if (i >= uN) break;
      float t = sphere(ro, rdPx, uPl[i].xyz, uPl[i].w, tf);
      if (t > 0.0) tBlock = min(tBlock, t);
    }
    if (tn > 0.0 && tn < tBlock) {
      vec3 q = (ro + rdPx * tn) / shell;
      float lat = asin(clamp(q.y, -1.0, 1.0));
      float halfH = 0.2;
      if (abs(lat) < halfH) {
        float u = fract(atan(q.x, q.z) / (2.0 * PI) + uSunSpin);
        float v = 0.5 - lat / (2.0 * halfH);
        float ink = texture(uSunText, vec2(u, v)).r;
        if (ink > 0.5) {
          float tSun = sphere(ro, rdPx, vec3(0.0), 1.0, tf);
          col = tSun > 0.0 ? uInk[0] : uInk[3];
        }
      }
    }
  }
  // the selected planet's name on a ribbon around it
  if (uSel >= 0) {
    vec4 pl = uPl[uSel];
    float shell = pl.w * 1.16;
    float tn = sphere(ro, rdPx, pl.xyz, shell, tf);
    if (tn > 0.0) {
      vec3 q = (ro + rdPx * tn - pl.xyz) / shell;
      float lat = asin(clamp(q.y, -1.0, 1.0));
      float halfH = 0.3;
      if (abs(lat) < halfH) {
        float u = fract(atan(q.x, q.z) / (2.0 * PI) + uSelSpin);
        float v = 0.5 - lat / (2.0 * halfH);
        float ink = texture(uSelText, vec2(u, v)).r;
        if (ink > 0.5) col = uInk[2];
      }
    }
  }

  outColor = vec4(col, 1.0);
}`;
