import site from '../projects.json';
import { planets, fitRadius, planetPos, camera, flatDistance, project, ray, hitSphere, FOCAL, type Planet, type Site } from './layout';
import { VERT, FRAG } from './shader';

const INKS = ['#0A0F1F', '#6F8FD8', '#FF8A3D', '#F1E9DA'];
const S = site as Site;
const PS: Planet[] = planets(S.projects);
const FIT_R = fitRadius(PS);

const body = document.body;
const $ = (id: string) => document.getElementById(id)!;
const canvas = $('scene') as HTMLCanvasElement;
const labelsEl = $('labels');
const card = $('card');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const saveData = (navigator as any).connection?.saveData === true;

type Scene = { onSelect(i: number): void; setPaused(p: boolean): void };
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
const fromHash = () => select(PS.findIndex((p) => '#' + p.id === location.hash), true);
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
const labels = PS.map((p, i) => {
  const b = document.createElement('button');
  b.className = 'label';
  b.type = 'button';
  b.textContent = p.name;
  b.addEventListener('click', () => select(selected === i ? -1 : i));
  labelsEl.appendChild(b);
  return b;
});
function placeLabels(cam: ReturnType<typeof camera>, w: number, h: number, t: number) {
  PS.forEach((p, i) => {
    const c = planetPos(p, t);
    const s = project(c, cam, w, h);
    if (!s) return;
    const rpx = (p.radius * FOCAL * h) / 2 / s[2];
    const l = labels[i];
    l.style.setProperty('--x', `${(s[0] + rpx + 8).toFixed(1)}px`);
    l.style.setProperty('--y', `${s[1].toFixed(1)}px`);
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
  gl.uniform1i(U('uNoise'), 0);
  gl.uniform1i(U('uSunText'), 1);
  gl.uniform1i(U('uSelText'), 2);

  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  gl.uniform3fv(U('uInk'), INKS.flatMap(rgb));
  gl.uniform1i(U('uN'), PS.length);
  gl.uniform1fv(U('uOrbit'), new Float32Array(10).map((_, i) => PS[i]?.orbit ?? 0));
  gl.uniform4fv(U('uPlInfo'), new Float32Array(40).map((_, k) => {
    const p = PS[(k / 4) | 0]; if (!p) return 0;
    return k % 4 === 3 ? p.pattern : p.inks[k % 4];
  }));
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
    selEase = lerp(selEase, goal, Math.min(dt * 5, 1));
    if (Math.abs(selEase - goal) > 0.001) moving = true; else selEase = goal;
    if (selected >= 0) selFrom = planetPos(PS[selected], simT);
    // the look-at point glides, so hopping between planets is one smooth move
    const goalT = selected >= 0 ? selFrom : [0, 0, 0];
    const kT = Math.min(dt * 5, 1);
    target = target.map((v, i) => v + (goalT[i] - v) * kT);
    if (Math.hypot(...target.map((v, i) => v - goalT[i])) > 0.002) moving = true;

    if (selected >= 0) {
      // look from beside the sun-planet line so the planet is mostly lit and the sun stays in frame
      const goalAz = Math.atan2(-selFrom[0], -selFrom[2]) + 1.25;
      // turn the short way round, eased, when hopping between planets
      const dAz = Math.atan2(Math.sin(goalAz - selAz), Math.cos(goalAz - selAz));
      selAz = prevEase < 0.02 ? goalAz : selAz + dAz * Math.min(dt * 5, 1);
      if (Math.abs(dAz) > 0.002) moving = true;
      selR = PS[selected].radius;
    }
    const cam = currentCam();

    gl.uniform3fv(U('uCamPos'), cam.pos);
    gl.uniform3fv(U('uCamR'), cam.r);
    gl.uniform3fv(U('uCamU'), cam.u);
    gl.uniform3fv(U('uCamF'), cam.f);
    gl.uniform4fv(U('uPl'), new Float32Array(40).map((_, k) => {
      const i = (k / 4) | 0, p = PS[i]; if (!p) return 0;
      if (k % 4 === 3) return p.radius;
      return planetPos(p, simT)[k % 4];
    }));
    gl.uniform1i(U('uSel'), selEase > 0.02 ? selected : -1);
    gl.uniform1f(U('uCell'), cell);
    gl.uniform1f(U('uTime'), simT);
    gl.uniform1f(U('uSunSpin'), reduce.matches ? 0.08 : now / 1000 * 0.012);
    gl.uniform1f(U('uSelSpin'), reduce.matches ? 0 : now / 1000 * 0.02);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    placeLabels(cam, w, h, simT);
    dirty = false;

    // the name band always turns unless motion is reduced
    if (!reduce.matches) moving = true;
    if (moving || prevEase !== selEase) loop();
  };
  const loop = () => { if (!running) { running = true; requestAnimationFrame(frame); } };

  scene = {
    onSelect(i) {
      gl.activeTexture(gl.TEXTURE2);
      if (selTex) gl.deleteTexture(selTex);
      selTex = i >= 0 ? textTexture(gl, PS[i].name.toUpperCase(), 1536, 168, 3) : null;
      loop();
    },
    setPaused(p) { paused = p; if (!p) { lastNow = performance.now(); loop(); } },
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
  canvas.addEventListener('pointermove', (e) => { canvas.style.cursor = pick(e.clientX, e.clientY) >= 0 ? 'pointer' : 'default'; });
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
