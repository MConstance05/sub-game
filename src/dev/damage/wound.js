// A hole in the pressure hull as it is seen from inside: plating torn open and bent inwards in tongues, the cut ends of the frames, pipes and cables hanging into the gap, all rooted in the wall round it. Made once for
// each hole from its number, so it stays the same all match and for everybody. Metres of the boat; the sea lies to the outside of it. The shader of the room (soaked.js) has taken away what stood there
import * as THREE from 'three';
import { seeded } from './chance.js';

const IRON = [0.19, 0.185, 0.18], BARE = [0.40, 0.395, 0.385], PAINT = [0.36, 0.38, 0.36], RUBBER = [0.03, 0.03, 0.033], COPPER = [0.27, 0.13, 0.065];
/** hole: { n, z, a, area }; R: radius of the pressure hull there. Returns { geometry, r: how wide it is torn, at: its middle on the wall, into: the way inwards } */
export function createWound({ n, z, a, area }, R) {
  const rnd = seeded(7919 * n + Math.round(z * 10)), r = Math.max(0.16, Math.sqrt(area / Math.PI) * 2.0), pos = [], col = [], idx = [];
  const wall = (u, v, deep = 0) => { const t = a + u / R, q = R - deep; return [Math.sin(t) * q, Math.cos(t) * q, z + v]; }; // u round the hull, v along it, deep: metres inwards
  const point = (p, c) => { pos.push(...p); const k = 0.82 + rnd() * 0.3; col.push(c[0] * k, c[1] * k, c[2] * k); return pos.length / 3 - 1; };
  const mix = (p, q, k) => p.map((v, i) => v + (q[i] - v) * k);
  // tongues of plating: narrow strips from the edge, each bent in its own way and torn to its own length, with a back and an edge as thick as the plate
  const many = Math.max(7, Math.round(6 + r * 9)), THICK = 0.032; let at = rnd() * 6.28;
  for (let i = 0; i < many; i++) {
    const wide = (6.283 / many) * (0.75 + rnd() * 0.6), long = r * (0.35 + rnd() * 0.75), bend = 0.5 + rnd() * 1.5, twist = (rnd() - 0.5) * 0.9, rows = 6, cols = 4, grid = [];
    for (let side = 0; side < 2; side++) for (let y = 0; y <= rows; y++) for (let x = 0; x <= cols; x++) {
      const k = y / rows, s = x / cols - 0.5, jag = y === rows ? (rnd() - 0.5) * 0.3 * long : 0, w = wide * (1 - k * (0.55 + 0.2 * Math.sin(i * 5))) * s + twist * k * k * 0.35, t = at + w, l = k * long + jag, turn = bend * k, out = r * 1.18 - (Math.sin(turn) / bend) * (l / Math.max(k, 0.01)) * (k > 0 ? 1 : 0), deep = ((1 - Math.cos(turn)) / bend) * (k > 0 ? l / k : 0) + side * THICK + 0.012 * Math.sin(w * 40 + i) * k;
      grid.push(point(wall(Math.cos(t) * out, Math.sin(t) * out, deep), y === rows ? BARE : mix(side ? PAINT : IRON, k > 0.5 ? BARE : IRON, Math.min(1, k * 1.5) * (0.4 + rnd() * 0.4))));
    }
    const W = cols + 1, H = (rows + 1) * W; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const p = y * W + x; idx.push(...[p, p + 1, p + W, p + 1, p + W + 1, p + W].map((v) => grid[v]), ...[p, p + W, p + 1, p + 1, p + W, p + W + 1].map((v) => grid[v + H])); }
    for (const x of [0, cols]) for (let y = 0; y < rows; y++) { const p = y * W + x; idx.push(grid[p], grid[p + W], grid[p + H], grid[p + W], grid[p + W + H], grid[p + H]); } for (let x = 0; x < cols; x++) { const p = rows * W + x; idx.push(grid[p], grid[p + 1], grid[p + H], grid[p + 1], grid[p + H + 1], grid[p + H]); }
    at += 6.283 / many;
  }
  const box = (c, ax, ay, az, color, end = color) => { const q = []; for (let i = 0; i < 8; i++) q.push(point(c.map((v, j) => v + ax[j] * (i & 1 ? 1 : -1) + ay[j] * (i & 2 ? 1 : -1) + az[j] * (i & 4 ? 1 : -1)), i & 1 ? end : color)); for (const f of [[0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]]) idx.push(q[f[0]], q[f[1]], q[f[2]], q[f[0]], q[f[2]], q[f[3]]); };
  // frames run round the hull every 0.8 m: of those that cross the hole both stumps stand out into it, bent, with a bright broken end
  for (let f = Math.ceil((z - r) / 0.8) * 0.8; f <= z + r; f += 0.8) for (const s of [-1, 1]) {
    const v = f - z, half = Math.sqrt(Math.max(0, r * r - v * v)), from = half + r * 0.35 + 0.2, to = half * (0.35 + rnd() * 0.45), steps = 4, kick = (rnd() - 0.3) * 0.35; let last = null;
    for (let i = 0; i <= steps; i++) { const k = i / steps, u = s * (from + (to - from) * k), p = wall(u, v + kick * k * k, -0.1 + 0.19 * Math.min(1, k * 2.5) + kick * 0.6 * k * k); if (last) { const m = mix(last, p, 0.5), d = p.map((q, j) => (q - last[j]) / 2), up = wall(u, 0, 0).map((q, j) => (j < 2 ? -q / R : 0)); box(m, d, up.map((q) => q * 0.085), [0, 0, 0.008], IRON, i === steps ? BARE : IRON); box(m.map((q, j) => q + up[j] * 0.085), d, up.map((q) => q * 0.007), [0, 0, 0.05], IRON, i === steps ? BARE : IRON); } last = p; }
  }
  // pipes and cables along the boat, torn apart: the ends sag and point into the room
  const tube = (pts, rad, color, tip) => { let ring = null; pts.forEach((p, i) => { const q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)], d = new THREE.Vector3(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize(), e = new THREE.Vector3(0, 1, 0.001).cross(d).normalize(), g = d.clone().cross(e), now = []; for (let j = 0; j < 7; j++) { const t = (j / 7) * 6.283, c = Math.cos(t) * rad, s = Math.sin(t) * rad; now.push(point([p[0] + e.x * c + g.x * s, p[1] + e.y * c + g.y * s, p[2] + e.z * c + g.z * s], i === pts.length - 1 ? tip : color)); } if (ring) for (let j = 0; j < 7; j++) { const k = (j + 1) % 7; idx.push(ring[j], ring[k], now[j], ring[k], now[k], now[j]); } ring = now; }); const m = point(pts.at(-1), tip); for (let j = 0; j < 7; j++) idx.push(ring[j], ring[(j + 1) % 7], m); };
  const lines = Math.round(3 + r * 5); for (let i = 0; i < lines; i++) for (const s of [-1, 1]) {
    const pipe = rnd() > 0.55, u = (i / lines - 0.5) * 1.7 * r + rnd() * 0.05, rad = pipe ? 0.018 + rnd() * 0.03 : 0.006 + rnd() * 0.007, far = Math.sqrt(Math.max(0.01, r * r * 1.1 - u * u)), long = far * (0.3 + rnd() * 0.8), sag = (pipe ? 0.25 : 1.1) * (0.3 + rnd()), pts = []; for (let j = 0; j <= 8; j++) { const k = j / 8, p = wall(u, s * (far + r * 0.3 + 0.15 - (long + r * 0.3 + 0.15) * k), 0.04 + 0.1 * Math.min(1, k * 2.2) + (pipe ? 0.25 * k * k * rnd() : 0.1 * k)); p[1] -= sag * long * k * k; pts.push(p); } tube(pts, rad, pipe ? (rnd() > 0.7 ? COPPER : PAINT) : RUBBER, pipe ? BARE : COPPER);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); const flat = g.toNonIndexed(); flat.computeVertexNormals(); g.dispose(); flat.computeBoundingSphere();
  // The pressure hull round the hole, which only shows from outside, where the outer skin is open wider than this
  pos.length = col.length = idx.length = 0; const N = 48, ring = []; for (let i = 0; i < N; i++) { const t = (i / N) * 6.283, edge = r * (1.02 + 0.16 * Math.sin(t * 5 + n) + 0.1 * (rnd() - 0.5)); for (const k of [edge, r * 1.3, r * (2.9 + 0.3 * Math.sin(t * 3 + n))]) ring.push(point(wall(Math.cos(t) * k * (k > r * 2 ? 1.25 : 1), Math.sin(t) * k, k === edge ? 0.03 : -0.02), k === edge ? BARE : IRON)); }
  for (let f = Math.ceil((z - r * 2.9) / 0.8) * 0.8; f <= z + r * 2.9; f += 0.8) { const v = f - z, gone = Math.sqrt(Math.max(0, (r * 1.15) ** 2 - v * v)), far = Math.sqrt(Math.max(0.01, (r * 3.1) ** 2 - v * v)); for (const s of [-1, 1]) { const from = gone ? gone + 0.05 + rnd() * 0.2 * r : 0; let last = null; for (let i = 0; i <= 8; i++) { const k = i / 8, u = s * (from + (far - from) * k), bent = (1 - k) ** 3 * (gone ? 0.2 : 0), p = wall(u, v + bent * (rnd() - 0.5), -0.07 + bent * 0.3); if (last) { const m = mix(last, p, 0.5), d = p.map((q, j) => ((q - last[j]) / 2) * 1.04), up = wall(u, 0, 0).map((q, j) => (j < 2 ? q / R : 0)); box(m, d, up.map((q) => q * 0.09), [0, 0, 0.011], i === 1 && gone ? BARE : IRON); box(m.map((q, j) => q + up[j] * 0.09), d, up.map((q) => q * 0.01), [0, 0, 0.055], i === 1 && gone ? BARE : IRON); } last = p; } } } // the ribs of the pressure hull, between it and the skin
  for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) { const p = i * 3 + j, q = ((i + 1) % N) * 3 + j; idx.push(ring[p], ring[q], ring[p + 1], ring[q], ring[q + 1], ring[p + 1]); }
  const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); c.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); c.setIndex(idx); const collar = c.toNonIndexed(); collar.computeVertexNormals(); c.dispose();
  const up = wall(0, 0), into = [-up[0] / R, -up[1] / R, 0]; return { geometry: flat, collar, r, at: up, into };
}
// What a repair team sets over it: a curved steel plate on a rubber seal, bolts round its edge, and two strongbacks with screws that press it on. Drawn where the hole is, moved into place by flood.js
/** How much of the closing the plates take, the rest is braces and nuts */
export const PLATED = 0.6;
/** What a repair team puts over a hole. blocked(x, y, z): a machine stands there; a plate behind one lies flat on the hull, and the braces end before it. aOn: when each piece comes, and how long it takes, in shares of the closing (0 to 1) */
export function createPatch({ z, a }, R, r, blocked = () => false) {
  let on = [0, 0], back = 0; const pos = [], col = [], ons = [], idx = [], wall = (u, v, deep) => { const t = a + u / R, q = R - deep; return [Math.sin(t) * q, Math.cos(t) * q, z + v]; }, point = (p, c) => { pos.push(...p); col.push(...c); ons.push(...on); return pos.length / 3 - 1; }, W = r * 1.32 + 0.1, LINING = 0.25;
  const block = (u0, u1, v0, v1, d0, d1, c, n = 1, round = 0) => { const g = []; for (let i = 0; i <= n; i++) for (const [v, d] of [[v0, d0], [v1, d0], [v1, d1], [v0, d1]]) { const u = u0 + (u1 - u0) * (i / n), e = Math.max(0, Math.abs((i / n) * 2 - 1) - 1 + round) / (round || 1), k = round ? 1 - round * (1 - Math.sqrt(Math.max(0, 1 - e * e))) : 1, m = (v0 + v1) / 2; g.push(point(wall(u, m + (v - m) * k, d + LINING - back), c)); } for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const p = i * 4 + j, q = i * 4 + ((j + 1) % 4); idx.push(g[p], g[q], g[p + 4], g[q], g[q + 4], g[p + 4]); } for (const o of [0, n * 4]) idx.push(g[o], g[o + 1], g[o + 2], g[o], g[o + 2], g[o + 3]); };
  // Plates that one person can carry, from the top down, so that the water still gets out below them; each is bolted before the next one comes. Then the braces across all of them, and their nuts
  const n = Math.max(1, Math.round((W * 2) / 0.42)), top = Math.sin(a) < 0 ? 1 : -1, wide = (W * 2) / n, sides = Math.max(3, Math.round(18 / n));
  let from = W, to = -W; // what of it is free, for the braces
  for (let i = 0; i < n; i++) {
    const m = top * (W - wide * (i + 0.5)), u0 = m - wide / 2, u1 = m + wide / 2, grey = 0.19 + 0.035 * ((i * 7) % 3); on = [(PLATED * i) / n, (PLATED * 0.8) / n];
    const hid = [-0.6, -0.3, 0, 0.3, 0.6].filter((q) => blocked(...wall(m, q * W, LINING + 0.33 /* as far as the nuts of the braces */))).length > 2; back = hid ? 0.2 : 0; if (!hid) { from = Math.min(from, u0); to = Math.max(to, u1); }
    block(u0 - 0.01, u1 + 0.01, -W - 0.02, W + 0.02, 0.0, 0.10, RUBBER, sides); block(u0 + 0.006, u1 - 0.006, -W, W, 0.10, 0.125, [grey, grey * 0.96, grey * 0.88], sides);
    on = [(PLATED * (i + 0.8)) / n, (PLATED * 0.2) / n]; const few = Math.max(1, Math.round(W * 3)); for (const u of [m - wide * 0.34, m + wide * 0.34]) for (let q = 0; q <= few; q++) { const v = (q / few) * 2 - 1; block(u - 0.022, u + 0.022, v * (W - 0.06) - 0.022, v * (W - 0.06) + 0.022, 0.125, 0.15, [0.36, 0.35, 0.33]); }
  }
  const stuck = (u) => [-0.45, 0.45].some((q) => [0.1, 0.2, 0.3].some((d) => blocked(...wall(u, q * W, LINING + d)))); let best = [0, 0], start = null; // the longest stretch where nothing stands in the way, from foot to foot
  for (let u = from - 0.17; u <= to + 0.19; u += 0.02) { if (stuck(u)) start = null; else { start ??= u; if (u - start > best[1] - best[0]) best = [start, u]; } } from = Math.max(from, best[0] + 0.17); to = Math.min(to, best[1] - 0.17);
  back = 0; if (to - from > 0.2) for (const [q, v] of [-W * 0.45, W * 0.45].entries()) {
    on = [PLATED + 0.02 + q * 0.12, 0.11]; block(from - 0.16, to + 0.16, v - 0.05, v + 0.05, 0.19, 0.285, [0.40, 0.19, 0.025], 10); for (const u of [from - 0.13, to + 0.13]) block(u - 0.03, u + 0.03, v - 0.05, v + 0.05, -0.1, 0.2, [0.2, 0.19, 0.18]);
    for (const [k, u] of [0.25, 0.75].map((k) => from + (to - from) * k).entries()) { on = [0.85 + 0.03 * (q * 2 + k), 0.05]; block(u - 0.02, u + 0.02, v - 0.02, v + 0.02, 0.125, 0.33, [0.36, 0.35, 0.33]); block(u - 0.045, u + 0.045, v - 0.045, v + 0.045, 0.285, 0.305, [0.3, 0.29, 0.27]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aOn', new THREE.Float32BufferAttribute(ons, 2)); g.setIndex(idx); const flat = g.toNonIndexed(); flat.computeVertexNormals(); g.dispose(); return flat;
}
