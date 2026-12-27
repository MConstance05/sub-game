// Shapes the sea floor of a layout (layouts.js) the way real ones come about: the ground has a grain, valleys wind, branch and
// taper out, water has worn gullies down every slope, and what was too steep has slid down and lies at the foot.
// Everything is a sum over fixed numbers, so every player's computer makes the same floor. About 0.2 to 0.3 s for the largest map.
import { clamp } from './constants.js';
import { noise2, fbm, ridged, hash } from './noise.js';

const soft = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const bump = (d) => (d >= 1 ? 0 : (1 - d * d) ** 2);

// A valley's points with the corners rounded off, then pushed about, so that it winds. Each point: x, z, half width, depth
function wind(line, [sx, sz], much) {
  let p = line;
  for (let r = 0; r < 3; r++) { const q = [p[0]]; for (let i = 0; i < p.length - 1; i++) for (const f of [0.25, 0.75]) q.push(p[i].map((v, k) => v + (p[i + 1][k] - v) * f)); q.push(p.at(-1)); p = q; }
  return p.map(([x, z, w, d]) => { const u = (x + sx) / 520, v = (z + sz) / 520; return [x + much * (noise2(u, v, 701) + 0.45 * noise2(u * 2.3, v * 2.3, 719)), z + much * (noise2(u, v, 709) + 0.45 * noise2(u * 2.3, v * 2.3, 727)), w, d]; });
}
// How far a place is to the right of a line, looking along it. Negative to the left
function beside(line, x, z) {
  let best = Infinity, side = 1;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], dx = line[i + 1][0] - ax, dz = line[i + 1][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez;
    if (d < best) { best = d; side = dx * (z - az) - dz * (x - ax) < 0 ? -1 : 1; }
  }
  return Math.sqrt(best) * side;
}

// Broad shapes are worked out at every other place and drawn in between, in a quarter of the time
function broad(n, size, half, [sx, sz], f) {
  const m = (n >> 1) + 2, a = new Float32Array(m * m), out = new Float32Array(n * n);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) a[j * m + i] = f(i * 2 * size - half + sx, j * 2 * size - half + sz);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j >> 1) * m + (i >> 1), p = i & 1, q = j & 1; out[j * n + i] = (a[k] + a[k + p] + a[k + q * m] + a[k + q * m + p]) / 4; }
  return out;
}

export function shapeLand(land, n, size, half) {
  const [sx, sz] = land.shift, h = new Float32Array(n * n), bed = new Float32Array(n * n), gx = Math.cos(land.grain), gz = Math.sin(land.grain); // the grain: which way ridges, islands and hills are drawn out
  const line = land.drop && wind(land.drop.line.map((p) => [...p, 0, 0]), land.shift, 170);
  const warpX = broad(n, size, half, land.shift, (px, pz) => 150 * fbm(px / 520, pz / 520, 5, 3) + 120 * noise2(px / 1300, pz / 1300, 207)), warpZ = broad(n, size, half, land.shift, (px, pz) => 150 * fbm(px / 520, pz / 520, 91, 3) + 120 * noise2(px / 1300, pz / 1300, 311));
  const hills = broad(n, size, half, land.shift, (px, pz) => 165 * fbm(px / 1150, pz / 1150, 11, 4) + 58 * (ridged((px * gx + pz * gz) / 1300, (pz * gx - px * gz) / 520, 77, 3) - 0.52)); // along the grain and across it
  // 1. Plains, shelves, hills and islands
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * size - half, z = j * size - half, px = x + sx, pz = z + sz;
    const wx = x + warpX[j * n + i], wz = z + warpZ[j * n + i];
    let level = land.floor;
    if (line) { // the edge of the shelf: steep at the top, easing out towards the bottom
      const s = beside(line, wx, wz) / (land.drop.slope * (1 + 0.45 * noise2(px / 900, pz / 900, 223))), k = clamp(s, 0, 1); if (s < 0) level -= 34 * soft(1 + s * 1.2); else level += -34 + (land.drop.below - level + 34) * (1 - (1 - k) ** 2.1);
    }
    for (const [cx, cz, r, depth] of land.zones) { const d = Math.hypot(wx - cx, wz - cz) / r; if (d < 1) level += (depth - level) * soft((1 - d) * 1.25); }
    const calm = clamp(-level / 230, 0.42, 1);
    const base = level + calm * (hills[j * n + i] + 17 * fbm(px / 170, pz / 170, 23, 2));
    let y = base;
    for (const list of [land.seamounts, land.islands]) for (const [cx, cz, r, peak, long = 1.3] of list) {
      const dx = wx - cx, dz = wz - cz, far = r * 1.9; if (dx > far || dx < -far || dz > far || dz < -far) continue;
      const d = Math.hypot((dx * gx + dz * gz) / long, (dz * gx - dx * gz) * Math.sqrt(long)) / r * (1 + 0.3 * fbm(px / 560, pz / 560, 61, 2)); if (d >= 1.75) continue;
      const up = 0.76 * bump(d) ** 0.8 + 0.24 * bump(d / 1.75); // a broad foot under a steeper top
      const top = base + (peak - base) * up * (0.7 + 0.5 * ridged(px / 330, pz / 330, 41, 4)) + 60 * bump(d) * (ridged(px / 290, pz / 290, 43, 3) - 0.42); if (top > y) y = top + (y - top) * 0.12;
    }
    h[j * n + i] = y;
  }
  // 2. Valleys. Each is drawn on the grid piece by piece: how near its middle a place is, as a share of the width there, and how deep it is there
  for (const v of land.trenches) {
    const p = wind(v, land.shift, land.wind ?? 170), near = new Float32Array(n * n).fill(9), deep = new Float32Array(n * n), WIDE = 2.6; let I0 = n, I1 = 0, J0 = n, J1 = 0;
    for (let k = 0; k < p.length - 1; k++) {
      const [ax, az, aw, ad] = p[k], [bx, bz, bw, bd] = p[k + 1], dx = bx - ax, dz = bz - az, len = dx * dx + dz * dz || 1, far = Math.max(aw, bw) * WIDE * 1.5;
      const i0 = clamp(Math.floor((Math.min(ax, bx) - far + half) / size), 0, n), i1 = clamp(Math.ceil((Math.max(ax, bx) + far + half) / size), 0, n), j0 = clamp(Math.floor((Math.min(az, bz) - far + half) / size), 0, n), j1 = clamp(Math.ceil((Math.max(az, bz) + far + half) / size), 0, n);
      I0 = Math.min(I0, i0); I1 = Math.max(I1, i1); J0 = Math.min(J0, j0); J1 = Math.max(J1, j1);
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
        const x = i * size - half - ax, z = j * size - half - az, t = clamp((x * dx + z * dz) / len, 0, 1), ex = x - dx * t, ez = z - dz * t, w = aw + (bw - aw) * t, d = Math.sqrt(ex * ex + ez * ez) / w, c = j * n + i;
        if (d < near[c]) { near[c] = d; deep[c] = ad + (bd - ad) * t; }
      }
    }
    for (let j = J0; j < J1; j++) for (let i = I0; i < I1; i++) {
      const c = j * n + i; if (near[c] > WIDE * 1.5) continue; const px = i * size - half + sx, pz = j * size - half + sz;
      // One side is often gentler than the other, and nowhere is it as wide as a little further on
      const d = near[c] / (1.08 + 0.5 * noise2(px / 640, pz / 640, 401) + 0.24 * noise2(px / 260, pz / 260, 409)); if (d >= WIDE) continue;
      const y = h[c], bottom = deep[c] + 52 * noise2(px / 700, pz / 700, 503) + 9 * noise2(px / 110, pz / 110, 509), dry = clamp((-18 - y) / 70, 0, 1); // they stop short of land
      bed[c] = Math.max(bed[c], soft((0.6 - d) / 0.4) * dry); // sand lies on the floor: nothing is worn into it
      const sag = Math.max(0, y - bottom) * 0.28 * bump(d / WIDE); // the ground leans towards it from further away
      const cut = y - sag; h[c] = y + ((cut > bottom ? cut + (bottom - cut) * soft((1.16 - d) / 0.84) : cut) - y) * dry;
    }
  }
  // 3. Gullies, worn straight down every slope, large ones and then smaller ones that run into them
  for (const [cell, much, seed] of [[290, 46, 601], [150, 17, 607]]) {
    const from = h.slice();
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      if ((i * size - half) ** 2 + (j * size - half) ** 2 > half * half) continue; // the corners, where nobody can go
      const c = j * n + i, a = (from[c + 1] - from[c - 1]) / (2 * size), b = (from[c + n] - from[c - n]) / (2 * size), steep = Math.sqrt(a * a + b * b), k = soft((steep - 0.08) / 0.55) * (1 - bed[c]) * (from[c] > 0 ? 0.8 : 1); if (k <= 0) continue;
      const ax = -b / steep, az = a / steep, x = (i * size - half + sx) / cell, z = (j * size - half + sz) / cell, X = Math.floor(x), Z = Math.floor(z); let sum = 0, all = 0;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
        const ex = x - X - p - hash(X + p, Z + q, seed), ez = z - Z - q - hash(X + p, Z + q, seed + 1), w = 1 / (1 + 3 * (ex * ex + ez * ez)) ** 3;
        sum += w * Math.cos((ex * ax + ez * az) * 6.28319); all += w;
      }
      h[c] -= much * k * (0.55 + (0.75 * sum) / all);
    }
  }
  // 4. What is too steep to stay slides down. Rock stands a little steeper in air
  const most = size * 1.2;
  for (let r = 0; r < 6; r++) {
    const from = h.slice();
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const c = j * n + i, y = from[c]; let m = 0;
      for (const d of [1, -1, n, -n]) { const o = from[c + d]; const e = y - o, hold = Math.max(y, o) > 0 ? most * 1.2 : most; if (e > hold) m -= e - hold; else if (e < -hold) m -= e + hold; }
      h[c] = y + m * 0.22;
    }
  }
  for (let c = 0; c < h.length; c++) { const low = -392 - h[c]; h[c] = low > 0 ? -392 - (46 * low) / (low + 46) : Math.min(h[c], 260); } // the deepest places level out, never below 440 m
  return h;
}

// No needles: a rock only a few metres wide that sticks out of the sea is drawn as one sharp pyramid. Points are rounded off, and
// what is too small to be an island becomes a low mound well under the surface. For every map, also the ones not shaped above
const TINY = 16, FOOT = -45, TOP = -17, WIDE = 6; // places (20 m apart) of a rock; metres; how far around it the ground sinks with it
export function settle(h, n) {
  const round = [1, -1, n, -n, n + 1, n - 1, 1 - n, -n - 1];
  for (let r = 0; r < 3; r++) for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const c = j * n + i; if (h[c] < -30) continue; let m = -Infinity, sum = 0; for (const d of round) { m = Math.max(m, h[c + d]); sum += h[c + d]; }
    h[c] = Math.min(h[c], m + 4, Math.max(sum / 8 + 6, 8)); // a blunt top over what is around it, without taking a shore away
  }
  for (const awash of [-5, 0]) sink(h, n, round, awash); // rocks with shoals of their own, then those that stand on the shoal of an island
  return h;
}
function sink(h, n, round, awash) {
  const seen = new Uint8Array(n * n), rocks = [];
  for (let q = 0; q < h.length; q++) {
    if (seen[q] || h[q] <= awash) continue; const all = [q]; seen[q] = 1; let top = h[q];
    for (let k = 0; k < all.length; k++) { const p = all[k], x = p % n; top = Math.max(top, h[p]); for (const d of round) { const o = p + d; if (o >= 0 && o < h.length && Math.abs((o % n) - x) <= 1 && !seen[o] && h[o] > awash) { seen[o] = 1; all.push(o); } } }
    if (all.length < TINY) { rocks.push([all, top]); for (const p of all) seen[p] = 2; }
  }
  for (const [all, top] of rocks) {
    const much = 1 - (TOP - FOOT) / (top - FOOT), near = new Map();
    for (const p of all) for (let b = -WIDE; b <= WIDE; b++) for (let a = -WIDE; a <= WIDE; a++) {
      const i = (p % n) + a, j = Math.floor(p / n) + b, d = Math.hypot(a, b), c = j * n + i; if (i < 0 || j < 0 || i >= n || j >= n || d >= WIDE || seen[c] === 1) continue; near.set(c, Math.min(near.get(c) ?? WIDE, d));
    }
    for (const [c, d] of near) if (h[c] > FOOT) h[c] -= (h[c] - FOOT) * much * soft(1 - d / WIDE);
  }
}
