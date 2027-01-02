// What grows and what lies about on the islands: conifers, broad-leaved trees, gorse and grass, and the stones at the foot of cliffs and along rocky shores.
// Each is placed once, from the shape of the ground, and then drawn as many copies in square tiles: in full close by, simpler further off, and the small things not at all
import * as THREE from 'three';
import { WORLD } from '../sim/constants.js';
import { noise2 } from '../sim/noise.js';
import { BLOCK, PARTS, SIDE, PADS, halfOf, natureAt } from '../sim/isles.js';
import { shared } from './water.js';

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
// Where large works stand (terrain.js, setWorks) nothing grows: keepClear((x, z) => true there). Set it before the first map
let taken = () => false; export const keepClear = (f) => { taken = f; };
// How thick the woods are at a place, 0 to 1. Some islands have many, others hardly any (the ground under them is darker: seabed.js)
export const woods = (x, z, y, slope, more = 0) => (y < 3.5 || y > 105 || slope > 1.05 ? 0 : smooth(-0.10, 0.34, noise2(x / 120, z / 120, 3) + noise2(x / 37, z / 37, 8) * 0.45 + noise2(x / 720, z / 720, 71) * 0.35 + more) * smooth(3.5, 7, y) * smooth(105, 50, y) * smooth(1.05, 0.75, slope));

// Where olives stand in rows on terraces (south). The ground there has walls that follow the slope: seabed.js
export const groves = (x, z, y, slope) => smooth(0.02, 0.22, noise2(x / 190, z / 190, 53) + 0.3 * noise2(x / 60, z / 60, 57)) * smooth(5, 9, y) * smooth(90, 60, y) * smooth(0.06, 0.13, slope) * smooth(0.62, 0.5, slope);

// Places that have to stay free: buildings, lanes, fields
function kept(homes) {
  const S = 24, map = new Map(), add = (x, z, r) => { for (let j = Math.floor((z - r) / S); j <= Math.floor((z + r) / S); j++) for (let i = Math.floor((x - r) / S); i <= Math.floor((x + r) / S); i++) { const k = i * 4096 + j; if (!map.has(k)) map.set(k, []); map.get(k).push([x, z, r]); } };
  for (const h of homes) {
    for (const [kind, x, z, deg, v, w] of h.parts) { const fx = Math.sin((deg * Math.PI) / 180), fz = -Math.cos((deg * Math.PI) / 180); if (kind === 'field') for (let b = -w / 2; b <= w / 2; b += 5) for (let a = -v / 2; a <= v / 2; a += 5) add(x - fz * a + fx * b, z + fx * a + fz * b, 5); else if (kind === 'quay') for (let a = -v / 2; a <= v / 2; a += 6) for (let b = -w; b <= 4; b += 6) add(x - fz * a + fx * b, z + fx * a + fz * b, 5); else if (kind === 'jetty') for (let d = -8; d < v; d += 5) add(x + fx * d, z + fz * d, 7); else if (PADS[kind]) { add(x, z, PADS[kind][0] + 1.5); add(x + fx * 9, z + fz * 9, 5); } }
    for (const [e, r] of h.roads.entries()) for (let i = 0; i + 3 < r.length; i += 2) { const n = Math.ceil(Math.hypot(r[i + 2] - r[i], r[i + 3] - r[i + 1]) / 3); for (let k = 0; k <= n; k++) add(r[i] + ((r[i + 2] - r[i]) * k) / n, r[i + 1] + ((r[i + 3] - r[i + 1]) * k) / n, halfOf(h, e) + 1); }
  }
  return (x, z, r) => taken(x, z) || (map.get(Math.floor(x / S) * 4096 + Math.floor(z / S)) ?? []).some(([a, b, q]) => Math.hypot(a - x, b - z) < q + r);
}
// Every place on the fine ground, 5 m apart: f(x, z, height, slope, how much the ground rises within 15 m)
function walk(terrain, f) {
  const { index, tiles, m } = terrain.fine, step = terrain.size / PARTS, n = SIDE * SIDE;
  for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) { const t = index[b * m + a]; if (t < 0) continue; const H = (i, j) => tiles[t * n + Math.min(SIDE - 1, Math.max(0, j)) * SIDE + Math.min(SIDE - 1, Math.max(0, i))], x0 = a * BLOCK * terrain.size - WORLD.half, z0 = b * BLOCK * terrain.size - WORLD.half;
    for (let j = 0; j < SIDE - 1; j++) for (let i = 0; i < SIDE - 1; i++) { const y = H(i, j); if (y < -3) continue; const s = Math.hypot(H(i + 1, j) - H(i - 1, j), H(i, j + 1) - H(i, j - 1)) / (2 * step); f(x0 + i * step, z0 + j * step, y, s, (Math.max(H(i + 3, j), H(i - 3, j), H(i, j + 3), H(i, j - 3)) - y) / (3 * step)); } }
}

// Shapes. Colour in rgb, and in a how near the ragged end of a branch or the rim of a leafy ball a place is
function sheet() {
  const pos = [], nor = [], col = [], V = new THREE.Vector3(); return { tri(a, b, c, na, nb, nc, ca, cb, cc) { pos.push(...a, ...b, ...c); for (const n of [na, nb, nc]) nor.push(...V.set(...n).normalize().toArray()); col.push(...ca, ...cb, ...cc); },
    done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor.map((v) => v * 127)), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(col.map((v) => Math.min(1, v) * 255)), 4, true)); g.computeBoundingSphere(); return g; } };
}
const BARK = [0.20, 0.155, 0.115, 0];
function trunk(s, points, n) { for (let i = 0; i + 1 < points.length; i++) { const [x0, y0, z0, r0] = points[i], [x1, y1, z1, r1] = points[i + 1]; for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832, b = ((k + 1) / n) * 6.2832, A = [Math.cos(a), 0, Math.sin(a)], B = [Math.cos(b), 0, Math.sin(b)], p = (c, x, y, z, r) => [x + c[0] * r, y, z + c[2] * r]; s.tri(p(A, x0, y0, z0, r0), p(A, x1, y1, z1, r1), p(B, x0, y0, z0, r0), A, A, B, BARK, BARK, BARK); s.tri(p(B, x0, y0, z0, r0), p(A, x1, y1, z1, r1), p(B, x1, y1, z1, r1), B, A, B, BARK, BARK, BARK); } } }
function conifer(level) { // 14 m high: branches in rings that hang at their ends, thinner towards the top
  const s = sheet(), rnd = seeded(91), rings = [11, 6, 3][level], n = [9, 7, 6][level]; trunk(s, [[0, -1, 0, 0.3], [0, 13, 0, 0.05]], [6, 4, 3][level]);
  for (let i = 0; i < rings; i++) { const t = i / rings, y = 1.9 + t * 11.3, r = (2.75 * (1 - t) ** 0.8 + 0.25) * (level ? 1.06 : 1), turn = i * 2.4; for (let k = 0; k < n; k++) {
    const a = turn + ((k + (rnd() - 0.5) * 0.5) / n) * 6.2832, q = r * (0.78 + rnd() * 0.36), w = (6.2832 / n) * (level ? 0.62 : 0.56), drop = (level ? 1.0 : 0.62) * (0.7 + 0.5 * rnd()) * (0.5 + 0.5 * (1 - t)), C = (b, f, h) => [Math.cos(a + b) * f, y + h, Math.sin(a + b) * f], N = (b, u) => [Math.cos(a + b), u, Math.sin(a + b)], dark = [0.040, 0.062, 0.030, 0], mid = [0.085, 0.125, 0.052, 0.25], tip = [0.135, 0.185, 0.078, 0.9];
    const top = C(0, 0.02, level === 2 ? 3.9 : level ? 2.3 : 1.15), L = C(-w, q * 0.62, 0.12), R = C(w, q * 0.62, 0.12), E = C(0, q * 1.08, -drop), l = C(-w * 0.72, q * 0.96, -drop * 0.7), e = C(w * 0.72, q * 0.96, -drop * 0.7);
    if (level) { s.tri(top, R, L, N(0, 0.9), N(w, 0.5), N(-w, 0.5), dark, mid, mid); s.tri(L, R, E, N(-w, 0.5), N(w, 0.5), N(0, 0.3), mid, mid, tip); continue; }
    s.tri(top, R, L, N(0, 0.9), N(w, 0.55), N(-w, 0.55), dark, mid, mid); s.tri(L, R, e, N(-w, 0.55), N(w, 0.55), N(w, 0.3), mid, mid, tip); s.tri(L, e, l, N(-w, 0.55), N(w, 0.3), N(-w, 0.3), mid, tip, tip); s.tri(l, e, E, N(-w, 0.3), N(w, 0.3), N(0, 0.2), tip, tip, [...tip.slice(0, 3), 1]);
  } } return s.done();
}
function ball(s, [cx, cy, cz, rx, ry], detail, seed, low, high) { // a ball of leaves
  const g = new THREE.IcosahedronGeometry(1, detail), P = g.attributes.position, v = new THREE.Vector3(), all = [], col = []; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const k = 1 + 0.24 * noise2(v.x * 2.1 + seed, v.z * 2.1 + v.y * 1.7, 5) + 0.12 * noise2(v.x * 5 + v.y * 4, v.z * 5 + seed, 9), u = v.y * 0.5 + 0.5; all.push([[cx + v.x * rx * k, cy + v.y * ry * k, cz + v.z * rx * k], [v.x, v.y * 0.9 + 0.25, v.z]]); col.push([0, 1, 2].map((e) => low[e] + (high[e] - low[e]) * u).concat(0.55)); }
  for (let i = 0; i < all.length; i += 3) s.tri(all[i][0], all[i + 1][0], all[i + 2][0], all[i][1], all[i + 1][1], all[i + 2][1], col[i], col[i + 1], col[i + 2]);
}
function broad(level) { // bent by the wind, 8 m high
  const s = sheet(), low = [0.045, 0.065, 0.026], high = [0.175, 0.215, 0.075]; trunk(s, [[0, -0.8, 0, 0.28], [0.15, 1.6, 0, 0.2], [0.7, 3.6, 0.1, 0.13], [1.5, 5.6, 0.1, 0.05]], [6, 4, 3][level]); if (!level) trunk(s, [[0.2, 1.9, 0, 0.13], [-0.9, 3.9, 0.7, 0.05]], 5);
  const balls = [[0.9, 5.3, 0, 2.5, 1.7], [-0.9, 4.3, 0.8, 1.7, 1.2], [2.4, 4.9, -0.7, 1.7, 1.15], [0.6, 4.5, -1.6, 1.6, 1.15], [1.5, 6.6, 0.3, 1.5, 1.0]]; (level === 2 ? [[0.9, 5, -0.1, 2.9, 2.0]] : level ? balls.slice(0, 3) : balls).forEach((b, i) => ball(s, b, [3, 1, 1][level], i * 7.3, low, high)); return s.done();
}
function round(level) { // stands in the lee, 9 m high, its crown reaching almost to the ground
  const s = sheet(), low = [0.036, 0.056, 0.022], high = [0.150, 0.200, 0.066]; trunk(s, [[0, -0.8, 0, 0.32], [0, 2.4, 0.1, 0.22], [0.2, 5.5, 0, 0.1]], [6, 4, 3][level]);
  const balls = [[0, 3.9, 0, 2.7, 2.5], [0.5, 6.4, 0.3, 1.9, 1.9], [-1.6, 3.1, 1.0, 1.7, 1.6], [1.7, 3.3, -0.9, 1.8, 1.7], [-0.7, 5.3, -1.2, 1.7, 1.6], [0.3, 8.0, 0, 1.0, 1.1]]; (level === 2 ? [[0.1, 4.6, 0, 2.7, 3.5]] : level ? balls.slice(0, 2) : balls).forEach((b, i) => ball(s, b, [3, 1, 1][level], i * 5.3 + 1, low, high)); return s.done();
}
// A crown of leaves: close by, twigs with leaves that stand out from a dark middle; further off balls, and in the end a single one
function crown(s, level, balls, far, low, high, n, size) {
  if (level) { (level === 2 ? far : balls.slice(0, Math.min(3, balls.length))).forEach((b, i) => ball(s, b, 1, i * 5.3 + 1, low, high)); return; }
  const rnd = seeded(n + 7), deep = low.map((v) => v * 0.62), sum = balls.reduce((a, b) => a + b[3] * b[4], 0), y0 = Math.min(...balls.map((b) => b[1] - b[4])), y1 = Math.max(...balls.map((b) => b[1] + b[4]));
  balls.forEach(([x, y, z, r, h], i) => { ball(s, [x, y, z, r * 0.8, h * 0.8], 1, i * 5.3 + 1, deep, low); for (let k = Math.round((n * r * h) / sum); k > 0; k--) {
    const u = rnd() * 2 - 1, a = rnd() * 6.2832, w = Math.sqrt(1 - u * u), D = [Math.cos(a) * w, u, Math.sin(a) * w], f = 0.74 + rnd() * 0.36, C = [x + D[0] * r * f, y + D[1] * h * f, z + D[2] * r * f]; if (balls.some((o, j) => j !== i && Math.hypot((C[0] - o[0]) / o[3], (C[1] - o[1]) / o[4], (C[2] - o[2]) / o[3]) < 0.72)) continue;
    twig(s, C, D, size * (0.7 + rnd() * 0.7), rnd, low.map((v, e) => v + (high[e] - v) * Math.min(1, (0.25 + 0.75 * ((C[1] - y0) / (y1 - y0))) * (0.55 + 0.75 * rnd()) * (f > 0.9 ? 1.15 : 0.75)))); } });
}
// A handful of leaves: three narrow blades that fan out, lit as the crown is at that place
function twig(s, C, D, size, rnd, colour) {
  const j = () => (rnd() - 0.5) * 1.5, N = [D[0] + j(), D[1] + 0.35 + j(), D[2] + j()], l = Math.hypot(...N), n = N.map((v) => v / l), t = [n[1] - n[2], n[2] - n[0], n[0] - n[1]], q = Math.hypot(...t) || 1, U = t.map((v) => v / q), V = [n[1] * U[2] - n[2] * U[1], n[2] * U[0] - n[0] * U[2], n[0] * U[1] - n[1] * U[0]], at = (a, r, h) => [0, 1, 2].map((i) => C[i] + (U[i] * Math.cos(a) + V[i] * Math.sin(a)) * r * size + n[i] * h * size), L = [D[0], D[1] + 0.25, D[2]], dark = [...colour.map((v) => v * 0.7), 0], tip = [...colour, 0.35], a0 = rnd() * 6.2832;
  for (let k = 0; k < 4; k++) { const a = a0 + k * 1.5708 + (rnd() - 0.5) * 0.6; s.tri(at(a, 0.05, 0), at(a - 0.38, 0.62, 0.12), at(a + 0.38, 0.62, 0.12), L, L, L, dark, tip, tip); s.tri(at(a - 0.38, 0.62, 0.12), at(a, 1.12, 0.02), at(a + 0.38, 0.62, 0.12), L, L, L, tip, tip, tip); }
}
function maple(level) { // the tree of American streets and gardens: 10 m, a clear stem and a broad crown
  const s = sheet(), low = [0.044, 0.074, 0.022], high = [0.160, 0.225, 0.066]; trunk(s, [[0, -0.8, 0, 0.34], [0, 1.2, 0, 0.24], [0.1, 3.2, 0, 0.19], [0.2, 6.5, 0.1, 0.08]], [8, 5, 3][level]); if (!level) for (const [a, r] of [[0.6, 1.9], [2.7, 1.8], [4.6, 2.0]]) trunk(s, [[0.05, 2.4, 0, 0.13], [Math.cos(a) * r, 5.0, Math.sin(a) * r, 0.05]], 5);
  crown(s, level, [[0, 6.0, 0, 2.5, 2.3], [1.6, 4.9, 0.7, 1.8, 1.5], [-1.5, 5.0, 0.9, 1.8, 1.5], [0.1, 4.8, -1.7, 1.8, 1.5], [0.3, 7.9, 0.2, 1.6, 1.4]], [[0.1, 5.9, 0, 2.9, 3.0]], low, high, 620, 0.55); return s.done();
}
function cypress(level) { // 11 m high and narrow as a flame
  const s = sheet(), low = [0.026, 0.044, 0.020], high = [0.088, 0.118, 0.046]; trunk(s, [[0, -0.6, 0, 0.2], [0, 1.4, 0, 0.16]], [6, 4, 3][level]); const g = [[0, 0.5], [0.55, 1.2], [0.86, 2.8], [0.92, 4.6], [0.78, 7], [0.5, 9.2], [0.2, 10.6], [0, 11.2]], n = [14, 8, 5][level], list = level === 2 ? [g[0], g[2], g[4], g[7]] : g, P = (i, k) => { const [r, y] = list[i], a = (k / n) * 6.2832 + i * 0.4, q = r * (1 + 0.16 * noise2(Math.cos(a) * 2 + i * 1.7, Math.sin(a) * 2 + y, 5)); return [[Math.cos(a) * q, y, Math.sin(a) * q], [Math.cos(a), 0.35, Math.sin(a)], low.map((v, e) => v + (high[e] - v) * (0.25 + 0.75 * (y / 11)) * (0.75 + 0.25 * Math.cos(a * 3 + i))).concat(0)]; }; if (!level) { const rnd = seeded(19); for (let i = 0; i < 620; i++) { const y = 0.7 + rnd() ** 1.15 * 10.3, a = rnd() * 6.2832, k = g.findIndex((q) => q[1] > y), [r0, y0] = g[k - 1], [r1, y1] = g[k], r = (r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)) * (1 + 0.16 * noise2(Math.cos(a) * 2, Math.sin(a) * 2 + y, 5)) * (0.9 + rnd() * 0.2), D = [Math.cos(a), 1.1, Math.sin(a)]; twig(s, [Math.cos(a) * r, y, Math.sin(a) * r], D, 0.24 + rnd() * 0.16, rnd, low.map((v, e) => v + (high[e] - v) * (0.3 + 0.9 * rnd()) * (0.55 + 0.5 * (y / 11)))); } }
  for (let i = 0; i + 1 < list.length; i++) for (let k = 0; k < n; k++) { const a = P(i, k), b = P(i, k + 1), c = P(i + 1, k), d = P(i + 1, k + 1); s.tri(a[0], c[0], b[0], a[1], c[1], b[1], a[2], c[2], b[2]); s.tri(b[0], c[0], d[0], b[1], c[1], d[1], b[2], c[2], d[2]); } return s.done();
}
function olive(level) { // 4.5 m, an old twisted trunk that forks low, silver leaves
  const s = sheet(), low = [0.082, 0.098, 0.062], high = [0.285, 0.315, 0.215]; trunk(s, [[0, -0.5, 0, 0.36], [0.12, 0.7, 0.05, 0.24], [0.5, 1.7, 0.2, 0.13], [0.9, 2.7, 0.3, 0.05]], [7, 4, 3][level]); if (!level) { trunk(s, [[0.1, 0.6, 0, 0.2], [-0.5, 1.6, -0.25, 0.11], [-0.9, 2.6, -0.3, 0.05]], 6); trunk(s, [[0.1, 0.8, 0, 0.14], [0, 1.9, 0.7, 0.07]], 5); }
  const balls = [[0.9, 3.1, 0.3, 1.5, 1.05], [-0.9, 3.0, -0.3, 1.4, 1.0], [0.1, 3.0, 1.1, 1.15, 0.85], [0, 3.8, 0, 1.25, 0.8], [0.3, 2.8, -1.1, 1.05, 0.8]]; crown(s, level, balls, [[0, 3.1, 0, 1.95, 1.35]], low, high, 300, 0.44); return s.done();
}
function umbrella(level) { // a stone pine: 10 m, bare below, its crown a flat cushion
  const s = sheet(), low = [0.036, 0.055, 0.018], high = [0.150, 0.198, 0.062]; trunk(s, [[0, -0.7, 0, 0.3], [0.2, 3.5, 0, 0.22], [0.1, 6.8, 0.1, 0.16], [0.9, 8.6, 0.2, 0.07]], [7, 4, 3][level]); if (!level) for (const [a, r] of [[2.4, 1.7], [4.3, 1.5], [1.1, 1.4]]) trunk(s, [[0.1, 6.4, 0.1, 0.13], [Math.cos(a) * r, 8.5, Math.sin(a) * r, 0.05]], 5);
  const balls = [[0.2, 9.3, 0, 2.5, 1.0], [-1.7, 8.9, 1.0, 1.9, 0.8], [1.8, 9.0, -0.9, 1.9, 0.8], [0.9, 8.9, 1.7, 1.7, 0.75], [-1.2, 9.1, -1.5, 1.7, 0.75]]; crown(s, level, balls, [[0.1, 9.1, 0, 3.5, 1.1]], low, high, 420, 0.5); return s.done();
}
function palm(level) { // 7 m, its dead leaves cut back to a rough collar
  const s = sheet(), rnd = seeded(37), n = [22, 13, 8][level]; trunk(s, [[0, -0.5, 0, 0.34], [0.05, 0.6, 0, 0.24], [0.12, 4, 0, 0.21], [0.1, 6.4, 0, 0.3], [0.1, 6.9, 0, 0.18]], [9, 5, 3][level]);
  for (let i = 0; i < n; i++) { const a = i * 2.39996, up = 1.15 - (i / n) * 1.75, L = 2.9 + rnd() * 0.5, m = [7, 4, 2][level], c = Math.cos(a), d = Math.sin(a), P = (t) => { const h = L * t * Math.cos(up) * (1 - 0.15 * t), y = 6.8 + L * (Math.sin(up) * t - 0.55 * t * t); return [0.1 + c * h, y, d * h]; }; for (let j = 0; j < m; j++) { const t0 = j / m, t1 = (j + 1) / m, p = P(t0), q = P(t1), w = (t) => 0.5 * Math.sin(Math.min(1, t * 1.25 + 0.12) * 3.0) + 0.03, lo = [0.055, 0.085, 0.030, 0.1], hi = [0.165, 0.205, 0.075, 0.75], N = [c * 0.3, 1, d * 0.3]; for (const e of [-1, 1]) { const A = [p[0] - d * w(t0) * e, p[1] - w(t0) * 0.55, p[2] + c * w(t0) * e], B = [q[0] - d * w(t1) * e, q[1] - w(t1) * 0.55, q[2] + c * w(t1) * e]; s.tri(p, q, A, N, N, N, lo, lo, hi); s.tri(q, B, A, N, N, N, lo, hi, hi); } } } return s.done();
}
function birch(level) { // 10 m, a white stem, light leaves
  const s = sheet(), low = [0.060, 0.085, 0.026], high = [0.215, 0.270, 0.088]; const white = [0.50, 0.49, 0.45, 0], was = BARK.slice(); BARK.splice(0, 4, ...white); trunk(s, [[0, -0.6, 0, 0.17], [0.1, 3, 0, 0.13], [0.3, 7, 0.1, 0.06]], [7, 4, 3][level]); if (!level) { trunk(s, [[0.1, -0.5, 0.25, 0.13], [-0.5, 3.4, 0.5, 0.09], [-0.9, 6.4, 0.6, 0.04]], 6); } BARK.splice(0, 4, ...was);
  const balls = [[0.3, 7.6, 0.1, 1.35, 2.0], [-0.7, 6.3, 0.6, 1.25, 1.6], [0.9, 5.7, -0.3, 1.25, 1.4], [0.1, 4.7, -0.7, 1.1, 1.1], [0.3, 9.3, 0.1, 0.75, 1.1]]; crown(s, level, balls, [[0.1, 6.7, 0.1, 1.55, 3.0]], low, high, 320, 0.5); return s.done();
}
function bush(level) { const s = sheet(); [[0, 0.5, 0, 1.15, 0.8], [0.9, 0.35, 0.5, 0.8, 0.6], [-0.6, 0.3, 0.7, 0.75, 0.5]].slice(0, level ? 1 : 3).forEach((b, i) => ball(s, b, level ? 1 : 3, i * 5.1 + 2, [0.040, 0.052, 0.020], [0.155, 0.175, 0.052])); return s.done(); }
function tuft() { const s = sheet(), rnd = seeded(17); for (let i = 0; i < 26; i++) { const a = rnd() * 6.283, r = rnd() * 0.32, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.45 + rnd() * 0.5, o = 0.18 + rnd() * 0.3, w = 0.022, c = Math.cos(a), d = Math.sin(a), low = [0.10, 0.105, 0.045, 0], mid = [0.24, 0.23, 0.11, 0], top = [0.44, 0.39, 0.22, 0], n = [c * 0.4, 1, d * 0.4], A = [x - d * w, -0.05, z + c * w], B = [x + d * w, -0.05, z - c * w], M = [x + c * o * 0.4 - d * w * 0.7, h * 0.65, z + d * o * 0.4 + c * w * 0.7], N = [x + c * o * 0.4 + d * w * 0.7, h * 0.65, z + d * o * 0.4 - c * w * 0.7], T = [x + c * o, h, z + d * o]; s.tri(A, B, M, n, n, n, low, low, mid); s.tri(B, N, M, n, n, n, low, mid, mid); s.tri(M, N, T, n, n, n, mid, mid, top); } return s.done(); }

// Pillars of old lava, as they stand out of a cliff: six-sided, packed close, each broken off at a height of its own. The top is at 0, the front looks to -z
function pillars(seed, level) {
  const pos = [], rnd = seeded(seed), n = 6; for (let row = 0; row < (level ? 1 : 2); row++) for (let k = 0; k < 5; k++) {
    const w = 0.38 + rnd() * 0.5, x = (k - 2 + (row ? 0.5 : 0)) * 1.1 + (rnd() - 0.5) * 0.7, z = row * 1.0 - 0.3 + (rnd() - 0.5) * 0.9 + Math.abs(k - 2) * 0.3, top = -(rnd() ** 1.2) * (row ? 2.4 : 6), lean = (rnd() - 0.5) * 0.3, at = (q, y, r) => { const a = (q / n) * 6.2832 + 0.3 + seed; return [x + Math.cos(a) * w * r + lean * y * 0.1, y, z + Math.sin(a) * w * r]; };
    for (let q = 0; q < n; q++) { const A = at(q, -10, 1.04), B = at(q + 1, -10, 1.04), C = at(q, top - 0.12, 1), D = at(q + 1, top - 0.12, 1), c = at(q, top, 0.82), d = at(q + 1, top, 0.82), T = [x + lean * top * 0.1, top + 0.05, z]; pos.push(...A, ...C, ...B, ...B, ...C, ...D, ...c, ...T, ...d); if (!level) pos.push(...C, ...c, ...D, ...D, ...c, ...d); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}

function leaves(throughWater) {
  const mat = throughWater(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.5, side: THREE.DoubleSide })), was = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    was(s, r); s.uniforms.uNoise = shared.uNoise; s.uniforms.uTime = shared.uTime; const has = (src, name) => new RegExp(`uniform[^;]*\\b${name}\\b`).test(src);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vLeaf; ${has(s.vertexShader, 'uTime') ? '' : 'uniform float uTime;'}`).replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
      vLeaf = position; { vec3 o = instanceMatrix[3].xyz; float t = uTime * 1.3 + o.x * 0.11 + o.z * 0.07, k = position.y * position.y * 0.0011; transformed.x += (sin(t) + 0.5 * sin(t * 2.3 + position.y)) * k; transformed.z += cos(t * 0.8 + position.x) * k * 0.7; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLeaf; ${has(s.fragmentShader, 'uNoise') ? '' : 'uniform sampler2D uNoise;'}`).replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      { float away = length(vViewPosition), close = smoothstep(260.0, 60.0, away), near_ = smoothstep(45.0, 10.0, away), a1 = texture2D(uNoise, vLeaf.xy / 2.9 + vLeaf.z * 0.21).r, a2 = texture2D(uNoise, vLeaf.zy / 1.1 + vLeaf.x * 0.33).g, a3 = texture2D(uNoise, (vLeaf.xy + vLeaf.zx * 0.7) / 0.34).r, leaf = mix(a1 * 0.5 + a2 * 0.5, a1 * 0.15 + a2 * 0.30 + a3 * 0.55, near_); leaf = mix(leaf, leaf * 0.45 + 0.55 * texture2D(uNoise, (vLeaf.xy + vLeaf.zx * 0.7) / 0.085).r, smoothstep(14.0, 4.0, away)); if (vColor.a > 0.01 && leaf < 0.20 + 0.28 * vColor.a * mix(0.55, 1.0, close)) discard; diffuseColor.rgb *= mix(1.0, 0.55 + 0.9 * smoothstep(0.25, 0.75, leaf), 0.4 + 0.6 * close); diffuseColor.a = 1.0; }`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;')); // leaves are lit alike from both sides
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n      material.specularF90 = 0.1; material.specularColor *= 0.5; material.specularColorBlended *= 0.5;'); // a crown is no mirror, however low the moon stands
  }; mat.customProgramCacheKey = () => 'leaves'; return mat;
}

// Copies in square tiles. Each tile has one mesh for each distance, and they share the places. Three by three tiles that are all seen from afar are drawn as one
function tiled(group, shapes, mat, list, size, until) {
  const bins = new Map(); for (const q of list) { const k = Math.floor(q.x / size) * 4096 + Math.floor(q.z / size); if (bins.has(k)) bins.get(k).push(q); else bins.set(k, [q]); }
  const wide = new Map(), m = new THREE.Matrix4(), p = new THREE.Vector3(), r = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
  for (const [key, bin] of bins) {
    const first = new THREE.InstancedMesh(shapes[0], mat, bin.length), c = new Float32Array(bin.length * 3); bin.forEach((q, i) => { first.setMatrixAt(i, m.compose(p.set(q.x, q.y, q.z), r.setFromEuler(e.set(q.ax ?? 0, q.a, q.az ?? 0)), s.set(q.s * (q.w ?? 1), q.s * (q.h ?? 1), q.s * (q.w ?? 1)))); c.set(q.c, i * 3); }); first.instanceColor = new THREE.InstancedBufferAttribute(c, 3); first.computeBoundingSphere();
    const all = shapes.map((g, i) => { if (!i) return first; const o = new THREE.InstancedMesh(g, mat, 1); o.instanceMatrix = first.instanceMatrix; o.instanceColor = first.instanceColor; o.count = bin.length; o.boundingSphere = first.boundingSphere; return o; }); for (const o of all) { o.visible = false; o.userData.level = all; } group.add(...all); const set = { all, until, c: first.boundingSphere.center, r: first.boundingSphere.radius, on: -1 }; group.userData.sets.push(set);
    const j = ((key % 4096) + 6144) % 4096 - 2048, i = (key - j) / 4096, k = Math.floor(i / 3) * 4096 + Math.floor(j / 3); if (wide.has(k)) wide.get(k).push(set); else wide.set(k, [set]);
  }
  for (const sets of wide.values()) {
    if (sets.length < 2) continue; const firsts = sets.map((q) => q.all[0]), n = firsts.reduce((a, o) => a + o.count, 0), one = new THREE.InstancedMesh(shapes.at(-1), mat, n), places = one.instanceMatrix.array, colours = new Float32Array(n * 3); let at = 0;
    for (const o of firsts) { places.set(o.instanceMatrix.array, at * 16); colours.set(o.instanceColor.array, at * 3); at += o.count; } one.instanceColor = new THREE.InstancedBufferAttribute(colours, 3); one.computeBoundingSphere(); one.visible = false; one.userData.level = [one]; group.add(one); group.userData.joined.push({ one, sets });
  }
}

// These run in every frame for hundreds of tiles: nothing in them may leave memory behind that has to be cleared away. That is why they are so plain, without Math.hypot and small functions
const gap = (a, b) => { const x = a.x - b.x, y = a.y - b.y, z = a.z - b.z; return Math.sqrt(x * x + y * y + z * z); };
function choose({ sets, joined }, camera, reach, under) {
  for (let n = 0; n < sets.length; n++) {
    const q = sets[n], { all, until } = q, last = all.length - 1, d = Math.max(0, gap(q.c, camera) - q.r) / reach; let on = -1; for (let i = 0; i < until.length; i++) if (d < until[i]) { on = i; break; }
    if (on < 0 && until[last] > 5000) on = last; if (under && d > 220) on = -1; q.on = on; for (let i = 0; i <= last; i++) all[i].visible = i === on;
  }
  for (let n = 0; n < joined.length; n++) {
    const { one, sets: own } = joined[n]; let far = true; for (let i = 0; i < own.length; i++) if (own[i].on !== own[i].all.length - 1) { far = false; break; }
    one.visible = far; if (far) for (let i = 0; i < own.length; i++) own[i].all[own[i].all.length - 1].visible = false;
  }
}

export function createPlants(terrain, { throughWater, boulder, rockMaterial }) {
  const group = new THREE.Group(), stones = new THREE.Group(), mat = leaves(throughWater), TREES = { conifer, broad, round, maple, cypress, olive, umbrella, palm, birch }, grown = {}, tree = (name) => (grown[name] ??= [0, 1, 2].map(TREES[name])), C = [0, 1].map(bush), D = [tuft()], rocks = [13, 59, 101].map((k) => [5, 2, 1].map((d) => boulder(k * 67, d))), crags = [31, 77].map((k) => [0, 1].map((d) => pillars(k, d))); for (const g of [group, stones]) { g.userData.sets = []; g.userData.joined = []; }
  const clear = (g) => { for (const o of g.children) o.dispose(); g.clear(); g.userData.sets.length = g.userData.joined.length = 0; };
  const fill = () => {
    clear(group); clear(stones); const rnd = seeded(777), busy = kept(terrain.homes), south = terrain.style === 'south', west = terrain.style === 'west', stands = Object.fromEntries(Object.keys(TREES).map((k) => [k, []])), low = [], grass = [], lie = rocks.map(() => []), stand = crags.map(() => []), most = 15000 * Math.max(1, WORLD.wide); let sum = 0;
    const { index, m, sand } = terrain.fine, step = terrain.size / PARTS, sandAt = (x, z) => { const i = (x + WORLD.half) / step, j = (z + WORLD.half) / step, w = BLOCK * PARTS, t = index[Math.floor(j / w) * m + Math.floor(i / w)]; return t < 0 ? 0 : sand[t * SIDE * SIDE + Math.round(j % w) * SIDE + Math.round(i % w)] / 255; };
    const one = (x, z, n) => (((Math.floor(x / 220) * 7 + Math.floor(z / 220) * 3) % n) + n) % n; // one shape of stone to a tile: turned and stretched as they are nobody tells them apart, and each more would be one more thing to draw
    const like = {}, grows = (x, z) => natureAt(terrain.fine.isles, x, z, like).wood;
    walk(terrain, (x, z, y, s) => { if (y > 3.5) sum += woods(x, z, y, s, grows(x, z)); }); const thick = Math.min(0.72, most / Math.max(1, sum));
    walk(terrain, (X, Z, y, s, up) => {
      const x = X + (rnd() - 0.5) * 4.8, z = Z + (rnd() - 0.5) * 4.8, roll = rnd(), wood = y > 3.5 ? woods(x, z, y, s, grows(x, z)) : 0, H = () => terrain.heightAt(x, z), tint = (v, a, b) => [v * (1 + (rnd() - 0.5) * a), v, v * (1 + (rnd() - 0.5) * b)];
      if (roll < wood * thick && !busy(x, z, 2)) { const leafs = noise2(x / 210, z / 210, 77) + (14 - y) * 0.02 + (rnd() - 0.5) * 0.5 > 0.12, big = (leafs ? 0.42 + rnd() ** 1.3 * 1.05 : 0.30 + rnd() ** 1.6 * 0.85) * (1 - y / 190) * (0.7 + 0.3 * wood), q = { x, z, y: H() - 0.2, s: big * (leafs ? 1.15 : 1), a: leafs ? noise2(x / 300, z / 300, 5) * 1.5 + (rnd() - 0.5) * 1.6 : rnd() * 6.283, ax: (rnd() - 0.5) * 0.1, az: (rnd() - 0.5) * 0.1, w: 0.85 + rnd() * 0.35, h: 0.85 + rnd() * 0.4, c: tint(0.75 + rnd() * 0.55, 0.45, 0.3) }; if (south) { q.s *= 0.9; stands[leafs || roll < wood * thick * 0.8 ? 'umbrella' : 'cypress'].push(q); } else if (west) stands[leafs && y < 26 ? (q.a % 1 < 0.35 ? 'birch' : 'maple') : 'conifer'].push(q); else stands[leafs ? (q.a % 1 < 0.35 ? 'broad' : 'round') : 'conifer'].push(q); return; }
      // Olives in rows, as far apart as their roots need
      if (south) { const g = groves(x, z, y, s); if (g > 0.5 && (Math.round(X / 5) + 2 * Math.round(Z / 5)) % 3 === 0 && rnd() < 0.86 && !busy(X, Z, 2)) { const a = X + (rnd() - 0.5) * 1.4, b = Z + (rnd() - 0.5) * 1.4; stands.olive.push({ x: a, z: b, y: terrain.heightAt(a, b) - 0.1, s: 0.72 + rnd() * 0.42, a: rnd() * 6.283, w: 0.9 + rnd() * 0.3, h: 0.85 + rnd() * 0.3, c: tint(0.8 + rnd() * 0.4, 0.15, 0.2) }); return; } if (g > 0.3) { if (roll > 0.9 && y > 3 && !busy(x, z, 0)) grass.push({ x, z, y: H(), s: 0.5 + rnd() * 0.5, a: rnd() * 6.283, c: tint(1.0 + rnd() * 0.4, 0.15, 0.3) }); return; } if (rnd() < 0.0012 && y > 5 && s < 0.5 && !busy(x, z, 2)) { stands.cypress.push({ x, z, y: H() - 0.2, s: 0.5 + rnd() * 0.45, a: rnd() * 6.283, c: tint(0.9 + rnd() * 0.3, 0.1, 0.2) }); return; } }
      // Cliffs: pillars of rock that stand out of the face
      if (s > 1.05 && y > 3.5 && !south && !west) { const e = 2.5, gx = terrain.heightAt(x + e, z) - terrain.heightAt(x - e, z), gz = terrain.heightAt(x, z + e) - terrain.heightAt(x, z - e), l = Math.hypot(gx, gz) || 1, size = 0.75 + rnd() * 0.6, up_ = (d) => terrain.heightAt(x + (gx / l) * d, z + (gz / l) * d), top = up_(2.2); if (l / (2 * e) > 1.05 && up_(14) - up_(5) < 5.6 && top - up_(-5) > 6 && noise2(x / 83, z / 83, 19) > 0.16 && rnd() < 0.8 && !busy(x, z, 3)) { stand[one(x, z, stand.length)].push({ x: x + (gx / l) * 1.1, z: z + (gz / l) * 1.1, y: top - 0.1 - rnd() ** 2 * 3.5, s: size * (0.8 + rnd() * 0.5), h: 0.8 + rnd() * 0.5, ax: (rnd() - 0.5) * 0.16, az: (rnd() - 0.5) * 0.14, a: Math.atan2(gx, gz) + (rnd() - 0.5) * 0.35, c: [0, 0, 0].fill(0.55 + rnd() * 0.085) }); return; } }
      // Gorse: at the edge of woods and in the lee of slopes
      const edge = y > 3.5 && s < 1.1 ? smooth(0.05, 0.5, noise2(x / 47, z / 47, 21) + 0.5 * noise2(x / 13, z / 13, 33) + 0.5 * wood) : 0; if (roll > 1 - edge * (south ? 0.42 : 0.20) - (wood > 0.3 ? 0.06 : 0) - (south && y > 3.5 ? (s > 0.3 ? 0.17 : 0.07) : 0) && !busy(x, z, 1)) { low.push({ x, z, y: H() - 0.1, s: 0.55 + rnd() ** 2 * 1.1, a: rnd() * 6.283, h: 0.7 + rnd() * 0.5, c: tint(0.75 + rnd() * 0.6, 0.5, 0.4) }); return; }
      const dune = smooth(2.6, 3.6, y) * smooth(7, 4.5, y) * smooth(0.5, 0.2, s); if (roll > 0.80 - dune * 0.45 && roll < 0.80 + (y > 3.2 ? 0.16 : 0.04) && y > 2.7 && s < 0.75 && !busy(x, z, 0)) { for (let k = 0; k < 2; k++) { const a = x + (rnd() - 0.5) * 2.5, b = z + (rnd() - 0.5) * 2.5; grass.push({ x: a, z: b, y: terrain.heightAt(a, b), s: 0.7 + rnd() * 0.6, a: rnd() * 6.283, c: tint(0.7 + rnd() * 0.5, 0.3, 0.3) }); } return; }
      // Stones
      const foot = s < 0.95 && up > 0.85 ? 0.42 : s < 0.8 && up > 0.68 ? 0.12 : 0, soft = sandAt(X, Z), shore = y < 2.6 && y > -1.6 ? (1 - soft) * (0.10 + 0.25 * smooth(0.12, 0.5, s)) : 0, out = 0, lone = 0.005 * smooth(-0.2, 0.5, noise2(x / 60, z / 60, 41)), stack = y < -0.8 && y > -3 && up > 0.7 ? 0.02 : 0, t = rnd();
      if (t < foot + shore + out + lone + stack && !busy(x, z, 1.5)) { const tall = t < stack, size = tall ? 2.6 + rnd() * 2.6 : out && !foot ? 1.4 + rnd() ** 2 * 3 : 0.35 + rnd() ** 3 * (foot || shore ? 2.9 : 1.3); lie[one(x, z, lie.length)].push({ x, z, y: H() + size * (tall ? 0.5 : -0.12), s: size, a: rnd() * 6.283, ax: tall ? (rnd() - 0.5) * 0.3 : rnd() * 6, az: tall ? (rnd() - 0.5) * 0.3 : rnd() * 6, h: tall ? 1.7 + rnd() * 0.9 : 0.6 + rnd() * 0.5, c: [0.66 + rnd() * 0.3, 1, 1].map((v, i, l) => l[0]) }); }
    });
    for (const h of terrain.homes) for (const [name, x, z, size, a = (x * 7.3) % 6.283] of h.trees ?? []) stands[name].push({ x, z, y: terrain.heightAt(x, z) - 0.1, s: size, a, c: [0.95, 1, 0.95] }); // planted by people
    for (const [name, list] of Object.entries(stands)) if (list.length) tiled(group, tree(name), mat, list, 240, name === 'conifer' ? [110, 480, 9000] : [90, 420, 9000]); tiled(group, C, mat, low, 200, [90, 800]); tiled(group, D, mat, grass, 120, [170]); rocks.forEach((g, i) => tiled(stones, g, rockMaterial, lie[i], 220, [110, 420, 1800])); const others = stones.userData.sets.length; crags.forEach((g, i) => tiled(stones, g, rockMaterial, stand[i], 220, [300, 1500])); for (const q of stones.userData.sets.slice(others)) q.flat = true; /* they lie against the cliff, whose own shadow is enough */ group.userData.many = { firs: stands.conifer.length, trees: Object.values(stands).reduce((a, l) => a + l.length, 0), low: low.length, grass: grass.length, stones: lie.reduce((a, b) => a + b.length, 0), pillars: stand.reduce((a, b) => a + b.length, 0) };
  };
  const show = (under, camera, quality = 'high') => {
    group.visible = !under; if (!camera) return; const reach = { high: 1, medium: 0.7, low: 0.45 }[quality] ?? 1;
    if (!under) choose(group.userData, camera, reach, false); choose(stones.userData, camera, under ? 1 : reach, under);
  };
  const closest = (sets, c, least) => { for (let i = 0; i < sets.length; i++) { const q = sets[i], d = gap(q.c, c) - q.r; if (d < least) least = d; } return least; }, near = (c) => closest(stones.userData.sets, c, closest(group.userData.sets, c, Infinity)), casters = (x, z, r) => [group, stones].flatMap((g) => g.userData.sets.filter((q) => !q.flat && (q.until[0] !== 170 || q.all.length > 1)).filter((q) => Math.hypot(q.c.x - x, q.c.z - z) < q.r + r).map((q) => q.all[Math.min(1, q.all.length - 1)])); // the simpler shapes will do for a shadow
  return { group, stones, fill, show, near, casters };
}
