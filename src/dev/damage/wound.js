// A hole in the pressure hull as it is seen from inside: plating torn open and bent inwards in tongues, the cut ends of the frames, pipes and cables hanging into the gap, all rooted in the wall round it. Made once for
// each hole from its number, so it stays the same all match and for everybody. Metres of the boat; the sea lies to the outside of it. The shader of the room (soaked.js) has taken away what stood there
import * as THREE from 'three';
import { seeded } from './chance.js';

const IRON = [0.19, 0.185, 0.18], BARE = [0.46, 0.45, 0.43], PAINT = [0.50, 0.53, 0.50], RUBBER = [0.03, 0.03, 0.033], COPPER = [0.42, 0.22, 0.12];
/** hole: { n, z, a, area }; R: radius of the pressure hull there. Returns { geometry, r: how wide it is torn, at: its middle on the wall, into: the way inwards } */
export function createWound({ n, z, a, area }, R) {
  const rnd = seeded(7919 * n + Math.round(z * 10)), r = Math.max(0.16, Math.sqrt(area / Math.PI) * 1.35), pos = [], col = [], idx = [];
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
    const v = f - z, half = Math.sqrt(Math.max(0, r * r - v * v)), from = half + 0.25, to = half * (0.35 + rnd() * 0.45), steps = 4, kick = (rnd() - 0.3) * 0.35; let last = null;
    for (let i = 0; i <= steps; i++) { const k = i / steps, u = s * (from + (to - from) * k), p = wall(u, v + kick * k * k, 0.09 + kick * 0.6 * k * k); if (last) { const m = mix(last, p, 0.5), d = p.map((q, j) => (q - last[j]) / 2), up = wall(u, 0, 0).map((q, j) => (j < 2 ? -q / R : 0)); box(m, d, up.map((q) => q * 0.085), [0, 0, 0.008], IRON, i === steps ? BARE : IRON); box(m.map((q, j) => q + up[j] * 0.085), d, up.map((q) => q * 0.007), [0, 0, 0.05], IRON, i === steps ? BARE : IRON); } last = p; }
  }
  // pipes and cables along the boat, torn apart: the ends sag and point into the room
  const tube = (pts, rad, color, tip) => { let ring = null; pts.forEach((p, i) => { const q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)], d = new THREE.Vector3(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize(), e = new THREE.Vector3(0, 1, 0.001).cross(d).normalize(), g = d.clone().cross(e), now = []; for (let j = 0; j < 7; j++) { const t = (j / 7) * 6.283, c = Math.cos(t) * rad, s = Math.sin(t) * rad; now.push(point([p[0] + e.x * c + g.x * s, p[1] + e.y * c + g.y * s, p[2] + e.z * c + g.z * s], i === pts.length - 1 ? tip : color)); } if (ring) for (let j = 0; j < 7; j++) { const k = (j + 1) % 7; idx.push(ring[j], ring[k], now[j], ring[k], now[k], now[j]); } ring = now; }); const m = point(pts.at(-1), tip); for (let j = 0; j < 7; j++) idx.push(ring[j], ring[(j + 1) % 7], m); };
  const lines = Math.round(3 + r * 5); for (let i = 0; i < lines; i++) for (const s of [-1, 1]) {
    const pipe = rnd() > 0.55, u = (i / lines - 0.5) * 1.7 * r + rnd() * 0.05, rad = pipe ? 0.018 + rnd() * 0.03 : 0.006 + rnd() * 0.007, far = Math.sqrt(Math.max(0.01, r * r * 1.1 - u * u)), long = far * (0.3 + rnd() * 0.8), sag = (pipe ? 0.25 : 1.1) * (0.3 + rnd()), pts = []; for (let j = 0; j <= 8; j++) { const k = j / 8, p = wall(u, s * (far + 0.3 - (long + 0.3) * k), 0.16 + (pipe ? 0.25 * k * k * rnd() : 0.1 * k)); p[1] -= sag * long * k * k; pts.push(p); } tube(pts, rad, pipe ? (rnd() > 0.7 ? COPPER : PAINT) : RUBBER, pipe ? BARE : COPPER);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); const flat = g.toNonIndexed(); flat.computeVertexNormals(); g.dispose(); flat.computeBoundingSphere();
  const up = wall(0, 0), into = [-up[0] / R, -up[1] / R, 0]; return { geometry: flat, r, at: up, into };
}
