// One full-screen pass: ray-traced sun, planets, moons and rings, lit by the sun alone, then
// dithered with a blue-noise threshold. Stars, galaxies, sprites and labels sit on a fixed
// 2-CSS-px pixel grid so everything reads as one pixel picture.

export const VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const MAXP = 8, MAXB = 12, MAXS = 6, NTYPES = 7;

export const FRAG = `#version 300 es
precision highp float;
#define MAXP ${MAXP}
#define MAXB ${MAXB}
#define MAXS ${MAXS}
#define NTYPES ${NTYPES}
uniform vec2 uRes;            // canvas size in pixels
uniform float uPx;            // canvas pixels per CSS pixel
uniform vec3 uCamPos, uCamR, uCamU, uCamF;
uniform float uFocal;
uniform vec4 uB[MAXB];        // bodies: planets first, then moons. xyz centre, w radius
uniform int uN, uNB;          // planet count, body count
uniform vec3 uPlCol[MAXP * 3];// per planet: dark, mid, light (from the app's own colours)
uniform vec4 uPlInfo[MAXP];   // x pattern, y has rings, z cloud cover, w seed
uniform float uOrbit[MAXP];
uniform vec3 uRingN;
uniform int uSel;             // selected planet, -1 for none
uniform float uCell;          // dither cell, CSS pixels
uniform float uTime;
uniform float uSunSpin, uSelSpin;
uniform vec3 uSunPole;         // the name band's axis, tilted so it crosses the sun's face
uniform vec3 uInk[4];
uniform sampler2D uNoise, uSunText, uSelText, uSprites, uLabels;
uniform vec4 uSp[MAXS];       // sprites: canvas x, y, depth, type
uniform vec4 uSpB[MAXS];      // angle, mirror, trail direction x, y (canvas, y up)
uniform int uNS;
uniform vec2 uSpSize[NTYPES];
uniform vec3 uSpCol[NTYPES * 3];
uniform vec4 uLab[MAXP];      // label: left, bottom (grid cells), width (texels), alpha
uniform int uHover;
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

// pick between three colours with the dither threshold
vec3 ramp3(float t, vec3 a, vec3 b, vec3 c, float th) {
  t = clamp(t, 0.0, 1.0) * 2.0;
  float i = floor(min(t, 1.999));
  float k = (t - i > th) ? i + 1.0 : i;
  return k < 0.5 ? a : (k < 1.5 ? b : c);
}

float hash(vec2 p) { // stays random for large inputs, unlike the sin() hash
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n = i.x + i.y * 57.0 + i.z * 113.0;
  #define H(o) fract(sin(n + o) * 43758.5453)
  return mix(mix(mix(H(0.0), H(1.0), f.x), mix(H(57.0), H(58.0), f.x), f.y),
             mix(mix(H(113.0), H(114.0), f.x), mix(H(170.0), H(171.0), f.x), f.y), f.z);
}
vec3 spin(vec3 n, float a) { return vec3(cos(a) * n.x - sin(a) * n.z, n.y, sin(a) * n.x + cos(a) * n.z); }

// surface pattern per planet, in its own frame, values ~[-1, 1]
float pattern(int kind, vec3 n, float seed) {
  if (kind == 0) return sin(n.y * 9.0 + vnoise(n * 3.0 + seed) * 2.5) * 0.9;            // bands
  if (kind == 1) return (vnoise(n * 4.0 + seed) + 0.5 * vnoise(n * 9.0 + seed)) * 1.3 - 1.0; // mottled
  return -smoothstep(0.62, 0.7, vnoise(n * 2.6 + seed)) * 1.2 + 0.2;                    // spots
}

// ring density at radius rr (in planet radii); 0 outside
float ringAt(float rr) {
  if (rr < 1.35 || rr > 2.15) return 0.0;
  float d = 0.62 + 0.3 * sin(rr * 31.0) + 0.15 * sin(rr * 83.0);
  d *= smoothstep(1.35, 1.45, rr) * smoothstep(2.15, 2.0, rr);
  return rr > 1.78 && rr < 1.85 ? 0.0 : d; // the gap
}

// cube-face coordinates for a direction, so stars sit still in the sky as the camera turns
vec3 cubeUV(vec3 d) {
  vec3 a = abs(d);
  if (a.x >= a.y && a.x >= a.z) return vec3(d.yz / a.x, d.x > 0.0 ? 0.0 : 1.0);
  if (a.y >= a.z) return vec3(d.xz / a.y, d.y > 0.0 ? 2.0 : 3.0);
  return vec3(d.xy / a.z, d.z > 0.0 ? 4.0 : 5.0);
}

// star colours by spectral class, O/B blue to M orange, weighted toward the common ones
vec3 starColor(float h) {
  if (h < 0.06) return vec3(0.61, 0.69, 1.0);
  if (h < 0.18) return vec3(0.67, 0.75, 1.0);
  if (h < 0.34) return vec3(0.79, 0.84, 1.0);
  if (h < 0.50) return vec3(0.97, 0.97, 1.0);
  if (h < 0.68) return vec3(1.0, 0.96, 0.92);
  if (h < 0.86) return vec3(1.0, 0.82, 0.63);
  return vec3(1.0, 0.8, 0.44);
}

// a galaxy at direction g: radius R (radians), tilt, position angle, spiral or not
float galaxy(vec3 rd, vec3 g, float R, float incl, float pa, float spiral) {
  if (dot(rd, g) < cos(R * 1.2)) return 0.0;
  vec3 t1 = normalize(cross(g, vec3(0.0, 1.0, 0.0)));
  vec3 t2 = cross(t1, g);
  vec2 v = vec2(dot(rd, t1), dot(rd, t2));
  v = mat2(cos(pa), -sin(pa), sin(pa), cos(pa)) * v;
  v.y /= incl;
  float r = length(v) / R;
  if (r > 1.0) return 0.0;
  float core = exp(-r * r * 70.0);
  float body = spiral > 0.5
    ? exp(-r * 3.2) * (0.3 + 0.7 * pow(0.5 + 0.5 * cos(2.0 * atan(v.y, v.x) - 7.0 * log(r + 0.04)), 2.0))
    : exp(-r * 4.5);
  return (body * 0.75 + core) * smoothstep(1.0, 0.6, r);
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  float cellPx = max(uCell * uPx, 1.0);
  vec2 cellId = floor(frag / cellPx);
  vec2 cellCentre = (cellId + 0.5) * cellPx;
  float th = clamp(texelFetch(uNoise, ivec2(mod(cellId, 64.0)), 0).r, 0.02, 0.98);
  // the fixed pixel grid for stars, sprites and labels
  float gPx = 2.0 * uPx;
  vec2 gId = floor(frag / gPx);
  float gth = clamp(texelFetch(uNoise, ivec2(mod(gId, 64.0)), 0).r, 0.02, 0.98);

  vec3 ro = uCamPos;
  vec3 rd = rayAt(cellCentre);   // shading ray: one per dither cell
  vec3 rdPx = rayAt(frag);       // lettering ray: one per pixel, so type stays crisp
  vec3 sunCol = uInk[2], paper = uInk[3], space = uInk[0], cool = uInk[1];

  // ---- nearest surface along the shading ray
  float tHit = 1e9; int hitId = -2; float tf;
  float ts = sphere(ro, rd, vec3(0.0), 1.0, tf);
  if (ts > 0.0) { tHit = ts; hitId = -1; }
  for (int i = 0; i < MAXB; i++) {
    if (i >= uNB) break;
    float t = sphere(ro, rd, uB[i].xyz, uB[i].w, tf);
    if (t > 0.0 && t < tHit) { tHit = t; hitId = i; }
  }

  vec3 col = space;

  if (hitId == -1) {
    // the sun: paper core, sun-ink limb
    vec3 n = normalize(ro + rd * tHit);
    float mu = max(dot(n, -rd), 0.0);
    col = ramp3(0.25 + 0.85 * pow(mu, 0.7), sunCol, sunCol, paper, th);
  } else if (hitId >= 0) {
    vec4 pl = uB[hitId];
    vec3 p = ro + rd * tHit;
    vec3 n = normalize(p - pl.xyz);
    vec3 L = normalize(-p);
    float diff = dot(n, L);
    for (int j = 0; j < MAXB; j++) {           // shadows cast by the other bodies
      if (j >= uNB) break;
      if (j == hitId) continue;
      float tj = sphere(p + n * 0.001, L, uB[j].xyz, uB[j].w, tf);
      if (tj > 0.0 && tj < length(p)) diff = min(diff, -0.2);
    }
    float mu = max(dot(n, -rd), 0.0);
    if (hitId < uN) {
      vec4 info = uPlInfo[hitId];
      vec3 ca = uPlCol[hitId * 3], cb = uPlCol[hitId * 3 + 1], cc = uPlCol[hitId * 3 + 2];
      // shadow of its own rings
      if (info.y > 0.5) {
        float tr = dot(pl.xyz - p, uRingN) / dot(L, uRingN);
        if (tr > 0.0 && ringAt(length(p + L * tr - pl.xyz) / pl.w) > 0.45) diff = min(diff, diff * 0.25);
      }
      float a = uTime * 0.05 + info.w;
      float pat = pattern(int(uPlInfo[hitId].x), spin(n, a), info.w * 7.3);
      float lit = smoothstep(-0.12, 0.95, diff);
      float tone = lit * (0.8 + 0.2 * pat);
      // clouds: a second, faster layer, bright where the sun reaches it
      vec3 cn = spin(n, uTime * 0.11 + info.w * 2.0);
      float cv = smoothstep(0.56, 0.78, vnoise(cn * 3.5 + info.w * 3.0) * 0.65 + vnoise(cn * 8.0 + info.w) * 0.35) * info.z;
      tone = mix(tone, lit * 1.05, cv);
      col = ramp3(tone, ca, cb, cc, th);
      // atmosphere: the sunlit limb glows in the planet's own colour; the night limb catches cool light
      float limb = pow(1.0 - mu, 3.0);
      if (limb * smoothstep(-0.2, 0.5, diff) * 1.6 > th) col = cb;
      else if (pow(1.0 - mu, 2.5) * (1.0 - lit) > th * 0.9 + 0.08) col = cool;
    } else {
      // moons: grey, cratered
      float lit = smoothstep(-0.1, 0.9, diff);
      float pat = vnoise(n * 6.0 + float(hitId)) * 0.5 + vnoise(n * 13.0) * 0.25;
      col = ramp3(lit * (0.7 + 0.4 * pat), space, cool, paper, th);
    }
  } else {
    // background: sun glow, stars, galaxies
    float b = dot(-ro, rd);
    float d = length(ro + rd * max(b, 0.0));
    float g = clamp(exp(-(d - 1.0) * 4.4) * 0.5, 0.0, 1.0);
    col = ramp3(g, space, sunCol, sunCol, th);
    // atmospheres seen past the edge of each planet
    for (int i = 0; i < MAXP; i++) {
      if (i >= uN) break;
      vec4 pl = uB[i];
      float bb = dot(pl.xyz - ro, rd);
      if (bb < 0.0) continue;
      vec3 q = ro + rd * bb;
      float dd = length(q - pl.xyz);
      if (dd > pl.w * 1.14) continue;
      float k = 1.0 - (dd - pl.w) / (pl.w * 0.14);
      float sunward = smoothstep(-0.3, 0.7, dot(normalize(q - pl.xyz), normalize(-pl.xyz)));
      if (k * k * sunward * 0.9 > th) col = uPlCol[i * 3 + 1];
    }
    if (col == space) {
      vec3 rg = rayAt((gId + 0.5) * gPx);
      // galaxies, dithered into faint dots
      float gal = galaxy(rg, vec3(0.292, -0.808, -0.511), 0.055, 0.55, 0.6, 1.0);
      gal = max(gal, galaxy(rg, vec3(-0.304, -0.643, -0.703), 0.03, 0.7, -0.4, 0.0));
      gal = max(gal, galaxy(rg, vec3(0.078, -0.593, -0.802), 0.024, 0.28, 0.2, 1.0));
      if (gal * 0.85 > gth) col = mix(space, mix(vec3(0.62, 0.7, 0.92), vec3(1.0, 0.9, 0.72), smoothstep(0.35, 0.9, gal)), 0.75);
      // stars: fixed in the sky, sized and coloured by brightness and class
      float ca = 2.0 * gPx / (uFocal * uRes.y);   // angle of one grid cell
      float N = 1.0 / (ca * 4.0);                 // star grid: 4 cells across
      vec3 cu = cubeUV(rg);
      vec2 sg = cu.xy * N;
      vec2 sid = floor(sg) + vec2(cu.z * 517.0, cu.z * 211.0);
      if (hash(sid) > 0.94) {
        vec2 jit = vec2(hash(sid + 1.3), hash(sid + 2.7)) * 0.4 + 0.3;
        vec2 dv = (fract(sg) - jit) / N / ca;     // offset in grid cells
        float m = hash(sid + 4.1);
        float bright = m * m * m;
        vec3 sc = starColor(hash(sid + 5.9));
        if (max(abs(dv.x), abs(dv.y)) < 0.5) col = mix(space, sc, 0.3 + 0.7 * bright);
        else if (bright > 0.82 && min(abs(dv.x), abs(dv.y)) < 0.5 && max(abs(dv.x), abs(dv.y)) < 1.5) col = mix(space, sc, 0.42);
      }
    }
  }

  // ---- rings, translucent by dither
  for (int i = 0; i < MAXP; i++) {
    if (i >= uN) break;
    if (uPlInfo[i].y < 0.5) continue;
    vec4 pl = uB[i];
    float tr = dot(pl.xyz - ro, uRingN) / dot(rd, uRingN);
    if (tr <= 0.0 || tr > tHit) continue;
    vec3 q = ro + rd * tr;
    float dens = ringAt(length(q - pl.xyz) / pl.w);
    if (dens > th) {
      float shade = sphere(q, normalize(-q), pl.xyz, pl.w, tf) > 0.0 ? 0.08 : 0.55 + 0.4 * dens;
      col = ramp3(shade, uPlCol[i * 3], uPlCol[i * 3 + 1], uPlCol[i * 3 + 2], th);
      tHit = tr;
    }
  }

  // ---- orbits on the plane y = 0, dashed, behind or in front as they should be
  if (abs(rd.y) > 1e-4) {
    float tp = -ro.y / rd.y;
    if (tp > 0.0 && tp < tHit) {
      vec3 q = ro + rd * tp;
      float R = length(q.xz);
      float pxWorld = tp / (uFocal * 0.5 * uRes.y) * cellPx;
      for (int i = 0; i < MAXP; i++) {
        if (i >= uN) break;
        if (abs(R - uOrbit[i]) < pxWorld * 0.55) {
          float dash = fract(atan(q.z, q.x) * uOrbit[i] * 7.0);
          if (dash < 0.5 && th < 0.85) col = cool;
        }
      }
    }
  }

  // ---- sprites: ships and the satellite, depth-tested against the scene
  float fz = dot(rd, uCamF);
  for (int s = 0; s < MAXS; s++) {
    if (s >= uNS) break;
    vec4 sp = uSp[s], sb = uSpB[s];
    if (sp.z / fz > tHit) continue;
    int type = int(sp.w);
    vec2 size = uSpSize[type];
    vec2 rel = gId + 0.5 - sp.xy / gPx;          // in grid cells, y up
    float reach = max(size.x, size.y) * 0.75 + 12.0;
    if (dot(rel, rel) > reach * reach) continue;
    vec2 r2 = mat2(cos(sb.x), -sin(sb.x), sin(sb.x), cos(sb.x)) * rel;
    if (sb.y > 0.5) r2.x = -r2.x;
    ivec2 tx = ivec2(floor(r2.x + size.x * 0.5), floor(size.y * 0.5 - r2.y));
    int v = 0;
    if (tx.x >= 0 && tx.y >= 0 && float(tx.x) < size.x && float(tx.y) < size.y)
      v = int(texelFetch(uSprites, ivec2(type * 16 + tx.x, tx.y), 0).r * 255.0 + 0.5) / 64;
    if (v > 0) { col = uSpCol[type * 3 + v - 1]; continue; }
    // engine trail, thinning out behind the ship
    vec2 dir = sb.zw;
    if (dot(dir, dir) > 0.0) {
      float along = -dot(rel, dir) - size.x * 0.4;
      float perp = abs(rel.x * dir.y - rel.y * dir.x);
      if (along > 0.0 && along < 11.0 && perp < 0.9 && (1.0 - along / 11.0) * 0.9 > gth) col = sunCol;
    }
  }

  // ---- lettering bands, traced per pixel
  {
    float shell = 1.13;
    float tn = sphere(ro, rdPx, vec3(0.0), shell, tf);
    float tBlock = 1e9;
    for (int i = 0; i < MAXB; i++) {
      if (i >= uNB) break;
      float t = sphere(ro, rdPx, uB[i].xyz, uB[i].w, tf);
      if (t > 0.0) tBlock = min(tBlock, t);
    }
    if (tn > 0.0 && tn < tBlock) {
      vec3 q = (ro + rdPx * tn) / shell;
      vec3 front = cross(vec3(1.0, 0.0, 0.0), uSunPole);
      float lat = asin(clamp(dot(q, uSunPole), -1.0, 1.0));
      if (abs(lat) < 0.2) {
        float u = fract(atan(q.x, dot(q, front)) / (2.0 * PI) + uSunSpin);
        if (texture(uSunText, vec2(u, 0.5 - lat / 0.4)).r > 0.5)
          col = sphere(ro, rdPx, vec3(0.0), 1.0, tf) > 0.0 ? space : paper;
      }
    }
  }
  if (uSel >= 0) {
    vec4 pl = uB[uSel];
    float shell = pl.w * 1.16;
    float tn = sphere(ro, rdPx, pl.xyz, shell, tf);
    if (tn > 0.0) {
      vec3 q = (ro + rdPx * tn - pl.xyz) / shell;
      float lat = asin(clamp(q.y, -1.0, 1.0));
      if (abs(lat) < 0.3) {
        float u = fract(atan(q.x, q.z) / (2.0 * PI) + uSelSpin);
        if (texture(uSelText, vec2(u, 0.5 - lat / 0.6)).r > 0.5) col = sunCol;
      }
    }
  }

  // ---- planet labels in pixel capitals, dissolving in and out by dither
  for (int i = 0; i < MAXP; i++) {
    if (i >= uN) break;
    vec4 lb = uLab[i];
    if (lb.w <= gth) continue;
    vec2 lc = gId - lb.xy;
    if (lc.x < 0.0 || lc.y < 0.0 || lc.x >= lb.z || lc.y >= 9.0) continue;
    float v = texelFetch(uLabels, ivec2(int(lc.x), i * 9 + 8 - int(lc.y)), 0).r;
    if (v > 0.6) col = i == uHover ? sunCol : paper;
    else if (v > 0.2) col = space;
  }

  outColor = vec4(col, 1.0);
}`;
