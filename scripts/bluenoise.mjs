// Void-and-cluster blue noise, 64x64, written as raw bytes (one per texel).
// Run once: node scripts/bluenoise.mjs  ->  public/bluenoise.bin
import { writeFileSync } from 'node:fs';
const N = 64, S = 1.9, total = N * N;
const kernel = [];
const R = 7;
for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++)
  kernel.push([dx, dy, Math.exp(-(dx * dx + dy * dy) / (2 * S * S))]);
const energy = new Float64Array(total);
const on = new Uint8Array(total);
const rank = new Int32Array(total).fill(-1);
function splat(i, sign) {
  const x = i % N, y = (i / N) | 0;
  for (const [dx, dy, w] of kernel) energy[((y + dy + N) % N) * N + ((x + dx + N) % N)] += sign * w;
}
function extreme(wantOn, max) {
  let best = -1, bv = max ? -Infinity : Infinity;
  for (let i = 0; i < total; i++) if (on[i] === (wantOn ? 1 : 0)) {
    const e = energy[i]; if (max ? e > bv : e < bv) { bv = e; best = i; }
  }
  return best;
}
// seed with a random 10% and relax into an even pattern
let rnd = 12345; const rand = () => (rnd = (rnd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const seedCount = Math.floor(total * 0.1);
while ([...on].filter(Boolean).length < seedCount) { const i = Math.floor(rand() * total); if (!on[i]) { on[i] = 1; splat(i, 1); } }
for (;;) {
  const c = extreme(true, true); on[c] = 0; splat(c, -1);
  const v = extreme(false, false);
  if (v === c) { on[c] = 1; splat(c, 1); break; }
  on[v] = 1; splat(v, 1);
}
// phase 1: remove tightest clusters from the seed
const proto = on.slice(), protoE = energy.slice();
let ones = seedCount;
while (ones > 0) { const c = extreme(true, true); on[c] = 0; splat(c, -1); ones--; rank[c] = ones; }
// phase 2 and 3: fill the largest voids
on.set(proto); energy.set(protoE); ones = seedCount;
while (ones < total) { const v = extreme(false, false); on[v] = 1; splat(v, 1); rank[v] = ones; ones++; }
const out = new Uint8Array(total);
for (let i = 0; i < total; i++) out[i] = Math.floor((rank[i] + 0.5) / total * 256);
writeFileSync(new URL('../public/bluenoise.bin', import.meta.url), out);
console.log('wrote', total, 'bytes');
