// How a sheet of ice breaks over a boat. The cracks come one after the other and each stops at an older one, so the pieces differ in size and shape and fit together
// exactly. Where they end up is worked out once, for the eye only; the graphics card moves them there (ice.js), from one number. Everybody gets the same pieces from the
// same seed. It is done a little at a time (`function*`), while the ice still groans, so that no frame has to wait for it.
import { ShapeUtils, Vector2 } from 'three';
import { noise2 } from '../sim/noise.js';

const clamp01 = (k) => Math.min(1, Math.max(0, k)), soft = (k) => { k = clamp01(k); return k * k * (3 - 2 * k); };
const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; s += p[i][0] * q[1] - q[0] * p[i][1]; } return s / 2; };
const middle = (p) => { let x = 0, y = 0, s = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length], w = p[i][0] * q[1] - q[0] * p[i][1]; s += w; x += (p[i][0] + q[0]) * w; y += (p[i][1] + q[1]) * w; } return [x / (3 * s), y / (3 * s)]; };
const dice = (seed) => { let r = (seed * 7919 + 13) % 2147483647; const rnd = () => ((r = (r * 48271) % 2147483647) / 2147483647); for (let i = 0; i < 5; i++) rnd(); return rnd; };
const SAIL = [15, 7, 2]; // how far ahead of the boat's middle the sail is, half its length, half its width

// The edge of the opening round a hull that is `A` by `B` metres from its middle, in metres along and across it. h: how thick the ice is
export function outline(seed, h, A, B, rnd = dice(seed)) {
  const ell = (5e9 * Math.max(0.5, h) ** 3 / (12 * 0.91 * 1.005e4)) ** 0.25, size = 0.3 * ell, out = [], m = 84; // how far from the load a floating sheet breaks by bending
  for (let i = 0; i < m; i++) { const t = (i / m) * 6.28318, c = Math.cos(t), s = Math.sin(t), a = Math.sign(c) * Math.abs(c) ** 0.55 * A, b = Math.sign(s) * Math.abs(s) ** 0.8 * B, w = size * (0.45 + 1.1 * (0.5 + 0.5 * noise2(a / 9 + seed * 3, b / 9, seed)) + 0.35 * rnd()), l = Math.hypot(c, s * 1.4); out.push([a + (c / l) * w * 0.9, b + (s * 1.4 / l) * w]); }
  return { out, size };
}
// Metres from that edge, less than 0 inside it
export function fromEdge(out, a, b) {
  let n = 0, m = 1e9; for (let k = 0, g = out.length - 1; k < out.length; g = k++) { const p = out[k], q = out[g]; if (p[1] > b !== q[1] > b && a < ((q[0] - p[0]) * (b - p[1])) / (q[1] - p[1]) + p[0]) n ^= 1; const ex = q[0] - p[0], ez = q[1] - p[1], t = clamp01(((a - p[0]) * ex + (b - p[1]) * ez) / (ex * ex + ez * ez || 1)); m = Math.min(m, (a - p[0] - ex * t) ** 2 + (b - p[1] - ez * t) ** 2); }
  return (n ? -1 : 1) * Math.sqrt(m);
}

function shatter({ seed, h, A, B, round }) {
  const rnd = dice(seed), { out, size } = outline(seed, h, A, B, rnd), sail = round ? [0, 1, 1] : SAIL, pieces = [], cracks = [], near = (a, b) => Math.hypot(Math.max(0, Math.abs(a - sail[0]) - sail[1]), Math.max(0, Math.abs(b) - sail[2]));
  const jagged = (p, q) => { const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.9)), l = [], nx = -(q[1] - p[1]), ny = q[0] - p[0], k = Math.hypot(nx, ny) || 1, amp = Math.min(0.9, k * 0.085); let d = 0; for (let i = 1; i < n; i++) { d = d * 0.35 + (rnd() - 0.5) * 2 * amp * (rnd() < 0.2 ? 1.5 : 0.7); const u = i / n; l.push([p[0] + (q[0] - p[0]) * u + (nx / k) * d, p[1] + (q[1] - p[1]) * u + (ny / k) * d]); } return l; };
  const cut = (p, x, y, dx, dy) => {
    const side = p.map((v) => (v[0] - x) * dy - (v[1] - y) * dx), hits = []; for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length; if (side[i] > 0 !== side[j] > 0) { const t = side[i] / (side[i] - side[j]); hits.push([i, [p[i][0] + (p[j][0] - p[i][0]) * t, p[i][1] + (p[j][1] - p[i][1]) * t]]); } } if (hits.length !== 2) return null;
    const [[i, P], [j, Q]] = hits, w = jagged(P, Q), one = [P, ...p.slice(i + 1, j + 1), Q, ...w.slice().reverse()], two = [Q, ...p.slice(j + 1), ...p.slice(0, i + 1), P, ...w]; return Math.abs(area(one)) < 0.25 || Math.abs(area(two)) < 0.25 ? null : [one, two, [P, ...w, Q]];
  };
  const go = (p, depth, t) => {
    const [x, y] = middle(p), S = Math.sqrt(Math.abs(area(p))), d = near(x, y), want = size * (round ? 0.8 * Math.max(1, B / 18) : 0.36 + 0.5 * soft(d / 16)) * Math.exp(0.62 * (rnd() + rnd() + rnd() - 1.5) * 1.6); if (S < want || depth > 11) { pieces.push({ p, x, y, S, d }); return; }
    let xx = 0, xy = 0, yy = 0; for (const v of p) { const a = v[0] - x, b = v[1] - y; xx += a * a; xy += a * b; yy += b * b; } let w = 0.5 * Math.atan2(2 * xy, xx - yy) + 1.5708 + (rnd() - 0.5) * 0.9;
    if (depth === 0) w = 0.03; else if (Math.hypot(xx - yy, 2 * xy) < 0.55 * (xx + yy) && d < size * 2.2 && rnd() < 0.7) w = Math.atan2(y, x - sail[0]) + (rnd() - 0.5) * 0.5; // the first along the boat, then out from the sail
    for (let n = 0; n < 7; n++) { const q = (rnd() - 0.5) * S * 0.45, c = cut(p, x + Math.cos(w + 1.57) * q, y + Math.sin(w + 1.57) * q, Math.cos(w), Math.sin(w)); if (c) { const at = t + 0.05 + 0.07 * rnd(); cracks.push({ l: c[2], t: at, w: 1 / (1 + depth * 0.6) }); go(c[0], depth + 1, at); go(c[1], depth + 1, at); return; } w += 0.5; }
    pieces.push({ p, x, y, S, d });
  };
  go(out, 0, 0);
  // Cracks that run on into the ice that stays whole
  const run = (x, y, w, L, k, t) => { const l = [[x, y]]; let s = 0; while (s < L) { const q = 0.6 + rnd() * 1.5, kink = (rnd() - 0.5) * 0.9; w += (rnd() - 0.5) * 0.2 + kink; s += q; x += Math.cos(w) * q; y += Math.sin(w) * q; w -= kink * 0.85; l.push([x, y]); if (k < 2 && rnd() < 0.055) run(x, y, w + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.6), (L - s) * 0.6, k + 1, t); } cracks.push({ l, t, w: 0.5 / (1 + k), out: true }); };
  for (let i = 0; i < 17; i++) { const v = out[Math.floor(((i + rnd() * 0.8) / 17) * out.length)]; run(v[0], v[1], Math.atan2(v[1] * 1.6, v[0] * (round ? 1.6 : 0.28)) + (rnd() - 0.5) * 0.5, 9 + 46 * rnd() ** 2.2, 0, 0.5 + 0.5 * rnd()); }
  return { pieces, cracks, out, size, rnd, sail, h, A, B, round };
}

// Where the pieces end up: off the boat, apart from each other, some pushed up on the edge
function* settle(F) {
  const { pieces: P, rnd, A, B, round } = F, wide = round ? B * 0.8 : 6.4, L = A + 1, inside = (a) => wide * Math.sqrt(Math.max(0, 1 - Math.max(0, (Math.abs(a) - L * (round ? 0 : 0.62)) / (L * (round ? 1 : 0.42))) ** 2));
  for (const q of P) { q.X = q.x; q.Y = q.y; const s = Math.sign(q.y) || 1, w = inside(q.x); if (w && Math.abs(q.y) < w + q.S * 0.5) q.Y = s * (w + q.S * 0.5 + (Math.abs(q.y) / (w + 2)) * 2.5); q.R = q.S * 0.56; }
  for (let n = 0; n < 30; n++) {
    for (let i = 0; i < P.length; i++) { const a = P[i]; for (let j = i + 1; j < P.length; j++) { const b = P[j], dx = b.X - a.X, dy = b.Y - a.Y, R = (a.R + b.R) * 0.96; if (Math.abs(dx) > R || Math.abs(dy) > R) continue; const d = Math.hypot(dx, dy) || 0.01; if (d >= R) continue; const k = ((R - d) / d) * 0.3, m = a.S / (a.S + b.S); a.X -= dx * k * (1 - m); a.Y -= dy * k * (1 - m); b.X += dx * k * m; b.Y += dy * k * m; } const w = inside(a.X); if (w && Math.abs(a.Y) < w + a.R * 0.85) a.Y = (Math.sign(a.Y) || 1) * (w + a.R * 0.85); }
    if (n % 5 === 4) yield;
  }
  for (const q of P) {
    const e = -fromEdge(F.out, q.X, q.Y), s = Math.sign(q.Y) || 1, up = e < q.R * 0.55 && q.S < F.size * 0.9, lean = up ? 0.14 + rnd() * 0.5 : 0.03 + 0.2 * rnd() ** 2; q.turn = (rnd() - 0.5) * (up ? 1.1 : 0.5);
    q.tilt = up ? [(rnd() - 0.5) * 0.3, s * lean * (rnd() < 0.8 ? 1 : -0.7)] : [(rnd() - 0.5) * 2 * lean, (rnd() - 0.5) * 2 * lean]; q.Z = up ? 0.25 + Math.sin(lean) * q.R * 0.75 : 0;
  }
}

// One piece as a closed body round its own middle: rings of its outline, height 1 at the top and 0 below
const RINGS = [[1, 1.7, 0.12], [0.93, 0.5, 0.05], [0.62, 0, 0.16], [0.3, 1.2, 0.2], [0, 3.2, 0.25]];
function body(q, rnd, put, tri) {
  const p = area(q.p) > 0 ? q.p : q.p.slice().reverse(), n = p.length, k = Math.min(0.28, 0.16 / q.S + 0.02), rings = [];
  for (const [y, i, j] of RINGS) rings.push(p.map((v) => { const t = i * k + (rnd() - 0.5) * j * Math.min(0.35, 0.8 / q.S); return put(v[0] + (q.x - v[0]) * t - q.x, y + (y < 1 && y > 0 ? (rnd() - 0.5) * 0.13 : 0), v[1] + (q.y - v[1]) * t - q.y); }));
  for (let g = 0; g < 4; g++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = rings[g][i], b = rings[g][j], c = rings[g + 1][i], d = rings[g + 1][j]; tri(a, b, c); tri(b, d, c); }
  const shape = ShapeUtils.triangulateShape(p.map((v) => new Vector2(v[0], v[1])), []); for (const [a, b, c] of shape) { tri(rings[0][c], rings[0][b], rings[0][a]); tri(rings[4][a], rings[4][b], rings[4][c]); }
}

// What a vertex belongs to (the fourth number of `bit`): a piece that moves, the edge that stays, a crack inside the opening or one that runs on beyond it
export const PIECE = 0, RIM = 1, CRACK = 2, RUN = 3;
export const ROW = 12, MOST = { points: 60000, corners: 260000, pieces: 800 };

// Fills `to` ({ pos, bit, index, rows }) with one opening: { seed, h: metres of ice, A, B: half length and half width, round }. Yields between parts of the work, and returns how much there is.
// pos: metres along, share of the thickness (or metres, for what stays), metres across. bit: row, share from bottom to top, extra, what it is
// rows: for each piece where it was [along, across], where it gets to, how far up, how it leans and turns, when it starts, how far from the sail, its size
export function* pieces(spec, to) {
  const F = shatter({ round: false, ...spec }), { rnd, h } = F; yield; yield* settle(F); let n = 0, c = 0, row = 0;
  const point = (x, y, z, id, share, extra, what) => { if (n >= MOST.points) return -1; to.pos.set([x, y, z], n * 3); to.bit.set([id, share, extra, what], n * 4); return n++; };
  const tri = (a, b, d) => { if (a < 0 || b < 0 || d < 0 || c + 3 > MOST.corners) return; to.index[c++] = a; to.index[c++] = b; to.index[c++] = d; };
  const free = 0.11 * h, { out } = F, last = Math.max(...F.cracks.map((k) => (k.out ? 0 : k.t)), 0.01);
  for (const q of F.pieces) {
    if (row >= MOST.pieces) break; const id = row++; to.rows.set([q.x, q.y, q.X, q.Y, q.Z, q.tilt[0], q.tilt[1], q.turn, Math.min(0.55, q.d / (F.round ? 90 : 60)), q.d, q.S, rnd()], id * ROW);
    body(q, rnd, (x, y, z) => point(x, y, z, id, y, 0, PIECE), tri); if (id % 24 === 23) yield;
  }
  // The small stuff between them
  for (let i = 0, got = 0; i < 2600 && got < 330 && row < MOST.pieces; i++) {
    const a = (rnd() - 0.5) * 2 * (F.A + 9), b = (rnd() - 0.5) * 2 * (F.B + 11); if (fromEdge(out, a, b) > -0.4 || (!F.round && Math.abs(b) < 6.8 && Math.abs(a) < 52)) continue; got++; const r = 0.14 + 0.75 * rnd() ** 3, id = row++;
    to.rows.set([a, b, a, b, 0, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5, rnd() * 6.3, 0.25 + 0.3 * rnd(), 99, r, rnd()], id * ROW); const m = 6, first = n; // a flat stone with six corners
    for (const [y, k] of [[0.95, 0.7], [0.62, 1], [0.1, 0.6]]) for (let j = 0; j < m; j++) { const t = (j / m) * 6.283 + y, e = r * k * (0.75 + 0.5 * rnd()); point(Math.cos(t) * e, 0.5 + ((y - 0.5) * r * 1.1) / h, Math.sin(t) * e, id, 0.52 + 0.1 * y, 1, PIECE); }
    for (let g = 0; g < 2; g++) for (let j = 0; j < m; j++) { const k = (j + 1) % m, A = first + g * m; tri(A + j, A + k, A + m + j); tri(A + k, A + m + k, A + m + j); } for (let j = 1; j < m - 1; j++) tri(first, first + j + 1, first + j);
  }
  yield;
  // The edge of the ice that stays: a lip on top of it and a broken face down to its bottom
  const turn = area(out) > 0 ? 1 : -1, m = out.length, rim = [];
  for (let i = 0; i < m; i++) { const p = out[i], a = out[(i + m - 1) % m], b = out[(i + 1) % m], nx = (b[1] - a[1]) * turn, ny = -(b[0] - a[0]) * turn, l = Math.hypot(nx, ny) || 1, at = (o, y, share) => point(p[0] + (nx / l) * o, y, p[1] + (ny / l) * o, 0, share, 0, RIM); rim.push([at(0.9, 0.02, 1), at(0.05, 0.05, 0.99), at(-0.05 + 0.25 * rnd(), free - 0.25 * h, 0.75), at(0.1 + 0.35 * rnd(), free - 0.65 * h, 0.4), at(0.7, free - h, 0)]); }
  for (let i = 0; i < m; i++) for (let k = 0; k < 4; k++) { const a = rim[i], b = rim[(i + 1) % m]; tri(a[k], b[k], a[k + 1]); tri(b[k], b[k + 1], a[k + 1]); }
  // Cracks, as dark ribbons on the ice. extra: when they come, row: how far to each side of the line
  for (const q of F.cracks) {
    const l = q.l, count = l.length, when = q.out ? q.t : 0.08 + (0.9 * q.t) / last; let was = null;
    for (let i = 0; i < count; i++) { const a = l[Math.max(0, i - 1)], b = l[Math.min(count - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, w = (0.22 * q.w * (q.out ? 1 - i / count : 1) + 0.02) * (0.6 + 0.8 * rnd()), t = when + (q.out ? 0.25 : 0.1) * (i / count), at = [1, -1].map((s) => point(l[i][0] - (dy / d) * w * s, 0.04, l[i][1] + (dx / d) * w * s, 0, 0, t, q.out ? RUN : CRACK)); if (was) { tri(was[0], at[0], was[1]); tri(at[0], at[1], was[1]); } was = at; }
  }
  return { points: n, corners: c, pieces: row, free };
}
