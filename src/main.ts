import site from '../projects.json';
import { planets, fitRadius, planetPos, moons, camera, flatDistance, project, ray, hitSphere, FOCAL, RING_N, type Planet, type Site } from './layout';
import { VERT, FRAG, MAXP, MAXB, MAXS } from './shader';
import { SPRITES, SATELLITE, spriteAtlas, labelAtlas, LABEL_H } from './sprites';

const INKS = ['#0A0F1F', '#6F8FD8', '#FF8A3D', '#F1E9DA'];
const S = site as Site;
const PS: Planet[] = planets(S.projects);
const FIT_R = fitRadius(PS);

const body = document.body;
const $ = (id: string) => document.getElementById(id)!;
const canvas = $('scene') as HTMLCanvasElement;
const labelsEl = $('labels');
const card = $('card');
// dev only: ?motion overrides the system's reduce-motion setting for testing
const reduce = import.meta.env.DEV && location.search.includes('motion') ? { matches: false } : matchMedia('(prefers-reduced-motion: reduce)');
const saveData = (navigator as any).connection?.saveData === true;

type Scene = { onSelect(i: number): void; setPaused(p: boolean): void; wake(): void };
let scene: Scene | null = null;

// ---- selection, card, address ------------------------------------------------
let selected = -1;
const fmt = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function select(i: number, fromHash = false) {
  if (i === selected) return;
  selected = i;
  body.classList.toggle('has-selection', i >= 0);
  labels.forEach((l, j) => l.setAttribute('aria-current', String(j === i)));
  if (i < 0) {
    card.hidden = true;
    if (!fromHash && location.hash) history.pushState(null, '', location.pathname);
  } else {
    const p = PS[i];
    const stage = $('card-stage');
    stage.textContent = p.stage;
    stage.dataset.stage = p.stage.toLowerCase();
    $('card-name').textContent = p.name;
    $('card-line').textContent = p.line;
    $('card-meta').textContent = `${p.status} Updated ${fmt(p.updated)}.`;
    const open = $('card-open') as HTMLAnchorElement;
    open.textContent = `Open ${p.name}`;
    open.href = p.url;
    ($('card-repo') as HTMLAnchorElement).href = p.repo;
    card.hidden = false;
    if (!fromHash && location.hash !== '#' + p.id) history.pushState(null, '', '#' + p.id);
  }
  scene?.onSelect(i);
}
const fromHash = () => {
  if (location.hash === '#credits') { toggleList(true); $('credits').scrollIntoView(); return; }
  select(PS.findIndex((p) => '#' + p.id === location.hash), true);
};
addEventListener('popstate', fromHash);
$('card-close').addEventListener('click', () => select(-1));

addEventListener('keydown', (e) => {
  if (body.classList.contains('list-on')) { if (e.key === 'Escape') toggleList(false); return; }
  if (e.key === 'Escape') select(-1);
  else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { select((selected + 1) % PS.length); labels[selected]?.focus(); e.preventDefault(); }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { select((selected - 1 + PS.length) % PS.length); labels[selected]?.focus(); e.preventDefault(); }
});

// flat-map planets select instead of navigating
document.querySelectorAll<SVGAElement>('.flat-planet').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  select(PS.findIndex((p) => p.id === a.dataset.id));
}));

// ---- list view ---------------------------------------------------------------
const toggle = $('toggle');
function toggleList(on: boolean) {
  body.classList.toggle('list-on', on);
  toggle.setAttribute('aria-pressed', String(on));
  toggle.textContent = on ? 'See as a map' : 'See as a list';
  if (on) select(-1);
  scene?.setPaused(on);
}
toggle.addEventListener('click', () => toggleList(!body.classList.contains('list-on')));

// ---- labels: real buttons, positioned over the planets ----------------------
// the scene draws them in pixel capitals; the buttons stay for taps, keys and screen readers
const LAB = labelAtlas(PS.map((p) => p.name));
const labGrid = PS.map(() => [0, 0]);
let hover = -1;
const labels = PS.map((p, i) => {
  const b = document.createElement('button');
  b.className = 'label';
  b.type = 'button';
  b.textContent = p.name;
  b.style.setProperty('--w', `${LAB.widths[i] * 2}px`);
  b.addEventListener('click', () => select(selected === i ? -1 : i));
  b.addEventListener('pointerenter', () => { hover = i; scene?.wake(); });
  b.addEventListener('pointerleave', () => { if (hover === i) hover = -1; scene?.wake(); });
  labelsEl.appendChild(b);
  return b;
});
function placeLabels(cam: ReturnType<typeof camera>, w: number, h: number, t: number) {
  PS.forEach((p, i) => {
    const c = planetPos(p, t);
    const s = project(c, cam, w, h);
    if (!s) return;
    const rpx = (p.radius * (p.extra === 'rings' ? 2.2 : 1.15) * FOCAL * h) / 2 / s[2];
    // snap to the 2-px grid the scene draws on
    const lw = LAB.widths[i] * 2;
    // right of the planet, or under it when the screen edge is too close
    const right = s[0] + rpx + 6 + lw <= w - 8;
    const lx = right ? s[0] + rpx + 6 : Math.min(Math.max(s[0] - lw / 2, 8), w - 8 - lw);
    const ly = right ? s[1] : s[1] + (p.radius * FOCAL * h) / 2 / s[2] + 14;
    const gx = Math.round(lx / 2), gy = Math.round((h - ly) / 2 - LABEL_H / 2);
    labGrid[i] = [gx, gy];
    const l = labels[i];
    l.style.setProperty('--x', `${gx * 2}px`);
    l.style.setProperty('--y', `${h - (gy + LABEL_H) * 2}px`);
  });
}
// before the scene, labels follow the flat map
function placeFlatLabels() {
  const w = innerWidth, h = innerHeight;
  const cam = camera([0, 0, 0], flatDistance(w, h, FIT_R), Math.PI / 2, 0);
  placeLabels(cam, w, h, 0);
}
placeFlatLabels();
addEventListener('resize', () => { if (!scene) placeFlatLabels(); });
requestAnimationFrame(() => body.classList.add('labels-on'));
fromHash();

// ---- the scene ---------------------------------------------------------------

const ease = (x: number) => 1 - Math.pow(1 - Math.min(Math.max(x, 0), 1), 3);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

function textTexture(gl: WebGL2RenderingContext, text: string, w: number, h: number, repeat: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff';
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  let size = h * 0.78;
  const font = (s: number) => `800 ${s}px Archivo, "Archivo fallback", sans-serif`;
  (g as any).fontStretch = 'ultra-expanded';
  g.font = font(size);
  const slot = w / repeat;
  const maxW = slot * 0.8;
  const mw = g.measureText(text).width;
  if (mw > maxW) { size *= maxW / mw; g.font = font(size); }
  for (let i = 0; i < repeat; i++) g.fillText(text, slot * (i + 0.5), h * 0.53);
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, toRed(g.getImageData(0, 0, w, h)));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}
function toRed(img: ImageData) {
  const out = new Uint8Array(img.width * img.height);
  for (let i = 0; i < out.length; i++) out[i] = img.data[i * 4];
  return out;
}

async function startScene() {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return;
  const [noise] = await Promise.all([
    fetch('/bluenoise.bin').then((r) => r.arrayBuffer()),
    document.fonts.load('800 40px Archivo').catch(() => null),
  ]);

  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
  gl.useProgram(prog);
  const U = (n: string) => gl.getUniformLocation(prog, n);

  // textures: 0 noise, 1 name, 2 selected planet
  const nt = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, nt);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 64, 64, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(noise));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.activeTexture(gl.TEXTURE1);
  textTexture(gl, S.name.toUpperCase(), 2048, 112, 3);
  let selTex: WebGLTexture | null = null;
  const r8 = (unit: number, w: number, h: number, data: Uint8Array) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  };
  const atlas = spriteAtlas();
  r8(3, atlas.w, atlas.h, atlas.data);
  r8(4, LAB.w, LAB.h, LAB.data);
  ['uNoise', 'uSunText', 'uSelText', 'uSprites', 'uLabels'].forEach((n, i) => gl.uniform1i(U(n), i));
  gl.uniform2fv(U('uSpSize'), atlas.sizes);

  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  gl.uniform3fv(U('uInk'), INKS.flatMap(rgb));
  gl.uniform3fv(U('uSpCol'), SPRITES.flatMap((sp) => sp.colors.flatMap(rgb)));
  const NP = Math.min(PS.length, MAXP);
  gl.uniform1i(U('uN'), NP);
  gl.uniform1fv(U('uOrbit'), PS.slice(0, NP).map((p) => p.orbit));
  gl.uniform3fv(U('uPlCol'), PS.slice(0, NP).flatMap((p) => p.colors.flatMap(rgb)));
  gl.uniform4fv(U('uPlInfo'), PS.slice(0, NP).flatMap((p, i) => [p.pattern, p.extra === 'rings' ? 1 : 0, p.clouds, 1.7 * i + 0.3]));
  gl.uniform3fv(U('uRingN'), RING_N);
  gl.uniform1f(U('uFocal'), FOCAL);

  // ---- sizing: one canvas pixel per CSS pixel; the dither cell is 2 CSS px
  let w = 0, h = 0, px = 1;
  const resize = () => {
    w = innerWidth; h = innerHeight;
    px = 1; // one canvas pixel per CSS pixel keeps the cost flat on high-density screens
    canvas.width = Math.round(w * px); canvas.height = Math.round(h * px);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U('uRes'), canvas.width, canvas.height);
    gl.uniform1f(U('uPx'), px);
    dirty = true;
  };

  // ---- camera state, eased toward targets
  const finalElev = () => (innerWidth / innerHeight < 0.8 ? 1.12 : 0.86); // portrait: steeper view uses the height
  const zoom = () => (innerWidth / innerHeight > 1.2 ? 0.8 : innerWidth / innerHeight < 0.8 ? 0.97 : 0.9); // the tilt frees vertical room on wide screens
  let elev = Math.PI / 2, distK = 1, target = [0, 0, 0];
  let morphStart = -1;
  let simT = 0, simRate = reduce.matches ? 0 : 1, lastNow = performance.now();
  let cell = 8;
  let paused = false, dirty = true, running = false;
  const FLY = 3.4; // camera ease rate; lower is a slower fly-to (the card keeps its own speed)
  const t0 = performance.now();
  let labA = 0;
  let selEase = 0, selFrom = [0, 0, 0], selAz = 0, selR = 0.4;
  const currentCam = () => {
    const k = ease(selEase);
    const baseD = flatDistance(w, h, FIT_R) * distK;
    const dist = lerp(baseD, Math.min(selR * 17, baseD), k);
    return camera(target, dist, lerp(elev, 0.5, k), selAz * k);
  };

  const frame = (now: number) => {
    running = false;
    if (paused || document.hidden) return;
    const dt = Math.min((now - lastNow) / 1000, 0.1);
    lastNow = now;

    // morph: straight-down map → tilted, lit scene; dither settles coarse → fine
    let moving = false;
    if (morphStart >= 0) {
      const k = (now - morphStart) / 1100;
      const e = ease(k);
      elev = lerp(Math.PI / 2, finalElev(), e);
      distK = lerp(1, zoom(), e);
      cell = lerp(8, 2, ease(k * 1.4));
      if (k >= 1) morphStart = -1; else moving = true;
    }

    // orbit time stops while a planet is selected
    const wantRate = selected >= 0 || reduce.matches ? 0 : 1;
    simRate = lerp(simRate, wantRate, Math.min(dt * 4, 1));
    simT += dt * simRate;
    if (simRate > 0.001) moving = true;

    // fly to the selected planet
    const goal = selected >= 0 ? 1 : 0;
    const prevEase = selEase;
    selEase = lerp(selEase, goal, Math.min(dt * FLY, 1));
    if (Math.abs(selEase - goal) > 0.001) moving = true; else selEase = goal;
    if (selected >= 0) selFrom = planetPos(PS[selected], simT);
    // the look-at point glides, so hopping between planets is one smooth move
    const goalT = selected >= 0 ? selFrom : [0, 0, 0];
    const kT = Math.min(dt * FLY, 1);
    target = target.map((v, i) => v + (goalT[i] - v) * kT);
    if (Math.hypot(...target.map((v, i) => v - goalT[i])) > 0.002) moving = true;

    if (selected >= 0) {
      // look from beside the sun-planet line so the planet is mostly lit and the sun stays in frame
      const goalAz = Math.atan2(-selFrom[0], -selFrom[2]) + 1.25;
      // turn the short way round, eased, when hopping between planets
      const dAz = Math.atan2(Math.sin(goalAz - selAz), Math.cos(goalAz - selAz));
      selAz = prevEase < 0.02 ? goalAz : selAz + dAz * Math.min(dt * FLY, 1);
      if (Math.abs(dAz) > 0.002) moving = true;
      selR = PS[selected].radius;
    }
    const cam = currentCam();
    placeLabels(cam, w, h, simT);

    gl.uniform3fv(U('uCamPos'), cam.pos);
    gl.uniform3fv(U('uCamR'), cam.r);
    gl.uniform3fv(U('uCamU'), cam.u);
    gl.uniform3fv(U('uCamF'), cam.f);
    const bodies = PS.slice(0, NP).map((p) => [...planetPos(p, simT), p.radius]);
    PS.slice(0, NP).forEach((p) => bodies.push(...moons(p, simT)));
    bodies.length = Math.min(bodies.length, MAXB);
    gl.uniform4fv(U('uB'), bodies.flat());
    gl.uniform1i(U('uNB'), bodies.length);
    const sp = sprites(simT, cam);
    gl.uniform1i(U('uNS'), sp.length / 8);
    if (sp.length) {
      gl.uniform4fv(U('uSp'), sp.filter((_, k) => k % 8 < 4));
      gl.uniform4fv(U('uSpB'), sp.filter((_, k) => k % 8 >= 4));
    }
    const labGoal = selected >= 0 || !body.classList.contains('labels-on') ? 0 : 1;
    labA = lerp(labA, labGoal, Math.min(dt * 6, 1));
    if (Math.abs(labA - labGoal) > 0.01) moving = true; else labA = labGoal;
    gl.uniform4fv(U('uLab'), PS.slice(0, NP).flatMap((_, i) => [labGrid[i][0], labGrid[i][1], LAB.widths[i], labA]));
    gl.uniform1i(U('uHover'), hover);
    gl.uniform1i(U('uSel'), selEase > 0.02 ? selected : -1);
    gl.uniform1f(U('uCell'), cell);
    // tilt the name band so the default camera sees it from ~17° above, like a globe logo
    const tilt = finalElev() - 0.3;
    gl.uniform3f(U('uSunPole'), 0, Math.cos(tilt), -Math.sin(tilt));
    gl.uniform1f(U('uTime'), simT);
    // a copy of the name faces the default view; it sways a little instead of turning away
    gl.uniform1f(U('uSunSpin'), 1 / 6 + (reduce.matches ? 0 : Math.sin((now - t0) / 1000 * 0.25) * 0.035));
    gl.uniform1f(U('uSelSpin'), reduce.matches ? 0 : now / 1000 * 0.02);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    dirty = false;

    // the name band always turns unless motion is reduced
    if (!reduce.matches) moving = true;
    if (moving || prevEase !== selEase) loop();
  };
  const loop = () => { if (!running) { running = true; requestAnimationFrame(frame); } };

  // ---- ships: film-ship sprites flying between planets along arcs round the sun
  type Ship = { type: number; a: Planet; b: Planet; t0: number; dur: number; h: number };
  const shipTypes = SPRITES.map((_, i) => i).filter((i) => i !== SATELLITE);
  let nextType = Math.floor(Math.random() * shipTypes.length);
  const ships: (Ship | null)[] = [null, null];
  const spawnAt = [2, 7];
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  const shipPos = (s: Ship, t: number, e: number) => {
    const pa = planetPos(s.a, t), pb = planetPos(s.b, t);
    const aA = Math.atan2(pa[2], pa[0]), ang = aA + wrap(Math.atan2(pb[2], pb[0]) - aA) * e;
    const R = lerp(s.a.orbit, s.b.orbit, e);
    return [Math.cos(ang) * R, Math.sin(Math.PI * e) * s.h, Math.sin(ang) * R];
  };
  const smooth = (x: number) => x * x * (3 - 2 * x);
  const sprites = (t: number, cam: ReturnType<typeof camera>): number[] => {
    const out: number[] = [];
    const put = (pos: number[], type: number, next: number[] | null) => {
      const s = project(pos, cam, w, h);
      if (!s) return;
      let ang = 0, mir = 0, dx = 0, dy = 0;
      if (next) {
        const n = project(next, cam, w, h);
        if (n) { dx = n[0] - s[0]; dy = s[1] - n[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; }
        const mode = SPRITES[type].mode;
        if (mode === 1) ang = Math.atan2(dy, dx);
        if (mode === 2) mir = dx < 0 ? 1 : 0;
      }
      out.push(s[0] * px, (h - s[1]) * px, s[2], type, ang, mir, dx, dy);
    };
    if (PS.length > 1) ships.forEach((s, k) => {
      if (!s && t >= spawnAt[k]) {
        const a = PS[Math.floor(Math.random() * PS.length)];
        const others = PS.filter((p) => p !== a);
        ships[k] = s = { type: shipTypes[nextType++ % shipTypes.length], a, b: others[Math.floor(Math.random() * others.length)], t0: t, dur: 10 + Math.random() * 6, h: (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.4) };
      }
      if (!s) return;
      const k01 = (t - s.t0) / s.dur;
      if (k01 >= 1) { ships[k] = null; spawnAt[k] = t + 2 + Math.random() * 5; return; }
      const e = smooth(k01);
      put(shipPos(s, t, e), s.type, shipPos(s, t, smooth(Math.min(k01 + 0.01, 1))));
    });
    const sat = PS.find((p) => p.extra === 'satellite');
    if (sat) {
      const c = planetPos(sat, t), a = t * 0.45, R = sat.radius * 1.6;
      put([c[0] + Math.cos(a) * R, Math.sin(a) * R * 0.35, c[2] + Math.sin(a) * R], SATELLITE, null);
    }
    return out.slice(0, MAXS * 8);
  };

  scene = {
    onSelect(i) {
      gl.activeTexture(gl.TEXTURE2);
      if (selTex) gl.deleteTexture(selTex);
      selTex = i >= 0 ? textTexture(gl, PS[i].name.toUpperCase(), 1536, 168, 3) : null;
      loop();
    },
    setPaused(p) { paused = p; if (!p) { lastNow = performance.now(); loop(); } },
    wake() { loop(); },
  };
  if (selected >= 0) scene.onSelect(selected);

  resize();
  addEventListener('resize', () => { resize(); loop(); });
  document.addEventListener('visibilitychange', () => { lastNow = performance.now(); loop(); });

  // ---- measure: draw a few frames at the final cost; a weak GPU keeps the map
  const probeStart = performance.now();
  cell = 2;
  for (let i = 0; i < 4; i++) frame(performance.now());
  gl.finish();
  const perFrame = (performance.now() - probeStart) / 4;
  cell = 8;
  if (perFrame > 28) { console.info('[scene] staying on the flat map:', perFrame.toFixed(1), 'ms/frame'); scene = null; return; }

  // ---- picking: tap a planet; a moving pointer is not a tap
  let down: [number, number] | null = null;
  canvas.style.cursor = 'default';
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) { down = null; return; }
    down = null;
    select(pick(e.clientX, e.clientY));
  });
  canvas.addEventListener('pointermove', (e) => {
    const i = pick(e.clientX, e.clientY);
    canvas.style.cursor = i >= 0 ? 'pointer' : 'default';
    if (i !== hover) { hover = i; loop(); }
  });
  const pick = (x: number, y: number) => {
    const cam = currentCam();
    const rd = ray(x, y, cam, w, h);
    let best = -1, bt = 1e9;
    PS.forEach((p, i) => {
      const t = hitSphere(cam.pos, rd, planetPos(p, simT), p.radius * 1.35); // generous target
      if (t > 0 && t < bt) { bt = t; best = i; }
    });
    return best;
  };
  canvas.style.pointerEvents = 'auto';

  // ---- reveal
  const early = performance.now() < 300; // since navigation start
  body.classList.add('scene-on');
  if (early) body.classList.add('scene-early');
  if (reduce.matches) { elev = finalElev(); distK = zoom(); cell = 2; }
  else morphStart = performance.now() + (early ? 0 : 200);
  loop();
}

if (!saveData) {
  // wait for the page to be idle so the map and list paint first
  const go = () => startScene().catch((e) => console.warn('[scene] not started:', e));
  'requestIdleCallback' in window ? (window as any).requestIdleCallback(go, { timeout: 400 }) : setTimeout(go, 50);
}
