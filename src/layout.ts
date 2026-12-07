// Shared by the build (flat map) and the browser (scene, labels, picking).
// Planets sit in the y = 0 plane; the sun is at the origin.

export type Project = {
  id: string; name: string; line: string; stage: 'Live' | 'Prototype' | 'Finished'; status: string; updated: string;
  url: string; repo: string; size: number; inks: [number, number, number]; pattern: number;
};
export type Site = { name: string; intro: string; socials: { label: string; url: string }[]; projects: Project[] };
export type Planet = Project & { orbit: number; radius: number; phase: number; speed: number };

export const SUN_R = 1;
const FIRST_ORBIT = 2.0;
const ORBIT_GAP = 0.85;
const BASE_R = 0.4;
// starting angles spread so labels never stack, whatever the count
const PHASES = [0.35, 2.45, 4.2, 1.4, 3.3, 5.3, 0.9, 2.9, 4.8, 5.8];

/** Newest project closest to the sun; size from how finished it is. */
export function planets(projects: Project[]): Planet[] {
  return [...projects]
    .sort((a, b) => b.updated.localeCompare(a.updated) || b.size - a.size)
    .map((p, i) => {
      const orbit = FIRST_ORBIT + i * ORBIT_GAP;
      return { ...p, orbit, radius: BASE_R * p.size, phase: PHASES[i % PHASES.length], speed: 0.06 / Math.pow(orbit, 1.5) };
    });
}

export function fitRadius(ps: Planet[]): number {
  const last = ps[ps.length - 1];
  return last ? last.orbit + last.radius + 0.15 : 2.5;
}

export function planetPos(p: Planet, t: number): [number, number, number] {
  const a = p.phase + t * p.speed;
  return [Math.cos(a) * p.orbit, 0, Math.sin(a) * p.orbit];
}

/** Fraction of the short screen side the system spans in the flat map. */
export const FIT = 0.92;

// ---- camera ---------------------------------------------------------------
export const FOCAL = 1 / Math.tan((30 * Math.PI) / 360); // 30° vertical field of view

export type Cam = { pos: number[]; r: number[]; u: number[]; f: number[] };

const sub = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a: number[]) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** elev: radians above the plane (π/2 = straight down). */
export function camera(target: number[], dist: number, elev: number, az: number): Cam {
  const e = Math.min(elev, Math.PI / 2 - 1e-4);
  const pos = [target[0] + dist * Math.cos(e) * Math.sin(az), target[1] + dist * Math.sin(e), target[2] + dist * Math.cos(e) * Math.cos(az)];
  const f = norm(sub(target, pos));
  const r = norm(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  return { pos, r, u, f };
}

/** Camera distance that makes the straight-down view match the flat map exactly. */
export function flatDistance(w: number, h: number, fitR: number): number {
  const scale = (Math.min(w, h) * FIT) / (2 * fitR); // px per world unit
  return (FOCAL * h) / (2 * scale);
}

/** World point to CSS pixels. Returns null behind the camera. */
export function project(p: number[], cam: Cam, w: number, h: number): [number, number, number] | null {
  const d = sub(p, cam.pos);
  const z = dot(d, cam.f);
  if (z <= 0.01) return null;
  const k = (FOCAL * h) / 2 / z;
  return [w / 2 + dot(d, cam.r) * k, h / 2 - dot(d, cam.u) * k, z];
}

/** Ray through a CSS pixel. */
export function ray(x: number, y: number, cam: Cam, w: number, h: number): number[] {
  const px = (x - w / 2) / (h / 2), py = -(y - h / 2) / (h / 2);
  return norm([0, 1, 2].map((i) => cam.f[i] * FOCAL + cam.r[i] * px + cam.u[i] * py));
}

export function hitSphere(ro: number[], rd: number[], c: number[], r: number): number {
  const oc = sub(ro, c);
  const b = dot(oc, rd);
  const h = b * b - (dot(oc, oc) - r * r);
  return h < 0 ? -1 : -b - Math.sqrt(h);
}
