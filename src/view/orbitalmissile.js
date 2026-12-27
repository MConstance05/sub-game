// The body of the missile the orbital ship drops: a plated dart with a blunt metal tip, heat tiles on the nose, strakes that run into four fins
// with moving flaps, and a bell nozzle. One mesh, nose down at y = -21 metres, in the paint of the nuclear missiles, so it needs no program of its
// own. Its fire and the glowing air round it are in orbitalship.js and are cut to this shape: the body stays within 3.4 m of the axis, the fins within 6.7.
import * as THREE from 'three';
import { paintMaterial } from './hull.js';

const FINE = [2.2, 0.42, 2.2]; // the shape is stored wider and shorter by this and drawn back to its true size, which draws the grime of the paint out into streaks along the hull
const TAU = Math.PI * 2, { sin, cos, min, max, hypot, PI } = Math, mix = (a, b, t) => a + (b - a) * t;
// colour, roughness, metalness
const TIP = [[0.20, 0.165, 0.135], 0.34, 0.9], TILE = [[0.030, 0.029, 0.030], 0.88, 0], PLATE = [[0.064, 0.067, 0.072], 0.52, 0.45], STEEL = [[0.22, 0.225, 0.23], 0.40, 0.8], DARK = [[0.014, 0.014, 0.015], 0.8, 0.2], BURNT = [[0.088, 0.071, 0.060], 0.45, 0.85], WHITE = [[0.46, 0.46, 0.44], 0.6, 0], RED = [[0.30, 0.030, 0.020], 0.6, 0], HOT = [[0.040, 0.034, 0.031], 0.7, 0.5];
// The radius of the hull along its length
const LINE = [[-21, 0.42], [-20.6, 0.62], [-19, 0.98], [-17, 1.37], [-15, 1.69], [-13, 1.95], [-11, 2.15], [-9, 2.29], [-7, 2.37], [-5, 2.4], [5.2, 2.4], [7.4, 2.62], [9.2, 2.92], [9.7, 2.92], [11, 2.34]];
const R = (y) => { let i = 0; while (i < LINE.length - 2 && y > LINE[i + 1][0]) i++; const [a, r] = LINE[i], [b, q] = LINE[i + 1]; return mix(r, q, max(0, min(1, (y - a) / (b - a)))); };
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function build() {
  const pos = [], nor = [], col = [], paint = [], idx = [];
  const vert = (p, n, [c, rough, metal], k) => { pos.push(...p); nor.push(...n); col.push(...c.map((v) => Math.round(min(1, v * k) * 65535)), 65535); paint.push(Math.round(rough * 255), Math.round(metal * 255), 0, 0); return pos.length / 3 - 1; };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = hypot(...v) || 1; return v.map((e) => e / l); }, at = (i) => pos.slice(i * 3, i * 3 + 3);
  // The corners go round so that the front of a triangle is where its normals point: the paint is drawn on both sides
  const tri = (a, b, c) => { const n = cross(sub(at(b), at(a)), sub(at(c), at(a))), m = nor.slice(a * 3, a * 3 + 3); if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) idx.push(a, c, b); else idx.push(a, b, c); };
  // A flat face. away: a point inside the piece, so that the face looks the other way
  const face = (P, away, m, k = 1) => { let n = unit(cross(sub(P[1], P[0]), sub(P[2], P[0]))); const mid = [0, 1, 2].map((e) => P.reduce((s, p) => s + p[e], 0) / P.length), d = sub(mid, away); if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0) n = n.map((e) => -e); const v = P.map((p) => vert(p, n, m, k)); for (let i = 1; i + 1 < v.length; i++) tri(v[0], v[i], v[i + 1]); };
  // A solid between two outlines with the same number of corners
  const solid = (A, B, m, k = 1, caps = [1, 1]) => { const all = [...A, ...B], mid = [0, 1, 2].map((e) => all.reduce((s, p) => s + p[e], 0) / all.length), n = A.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; face([A[i], A[j], B[j], B[i]], mid, m, k); } if (caps[0]) face(A, mid, m, k); if (caps[1]) face(B, mid, m, k); };
  // Turned round the axis from [y, r] points; each stretch has its own normals. out: 1 looks away from the axis, -1 towards it
  const turned = (pts, seg, m, k = 1, out = 1, x0 = 0, z0 = 0) => { for (let i = 0; i + 1 < pts.length; i++) { const [y0, r0] = pts[i], [y1, r1] = pts[i + 1], l = hypot(y1 - y0, r1 - r0) || 1, nr = ((y1 - y0) / l) * out, ny = (-(r1 - r0) / l) * out, b = pos.length / 3; for (let j = 0; j <= seg; j++) { const a = (j / seg) * TAU, c = cos(a), s = sin(a); vert([x0 + c * r0, y0, z0 + s * r0], [c * nr, ny, s * nr], m, k); vert([x0 + c * r1, y1, z0 + s * r1], [c * nr, ny, s * nr], m, k); } for (let j = 0; j < seg; j++) { const q = b + j * 2; tri(q, q + 1, q + 3); tri(q, q + 3, q + 2); } } };
  // A plate that follows the hull between two heights and two angles, `lift` metres proud of it, with sloping sides down to the dark hull under it
  const plate = (y0, y1, a0, a1, lift, m, k = 1, under = 0.0) => {
    const ys = [y0, ...LINE.map((p) => p[0]).filter((y) => y > y0 + 0.05 && y < y1 - 0.05), y1], n = max(1, Math.ceil((a1 - a0) / 0.14)), e = 0.022, b = pos.length / 3, P = (y, a, h) => [cos(a) * (R(y) + h), y, sin(a) * (R(y) + h)];
    ys.forEach((y, i) => { const s = (R(min(y + 0.2, y1)) - R(max(y - 0.2, y0))) / (min(y + 0.2, y1) - max(y - 0.2, y0)), l = hypot(1, s); for (let j = 0; j <= n; j++) { const a = mix(a0 + e / R(y), a1 - e / R(y), j / n); vert(P(i === 0 ? y + e : i === ys.length - 1 ? y - e : y, a, lift), [cos(a) / l, -s / l, sin(a) / l], m, k); } });
    for (let i = 0; i + 1 < ys.length; i++) for (let j = 0; j < n; j++) { const q = b + i * (n + 1) + j; tri(q, q + 1, q + n + 2); tri(q, q + n + 2, q + n + 1); }
    const am = (a0 + a1) / 2, ym = (y0 + y1) / 2, mid = P(ym, am, -0.4), rim = 1.35 * k;
    for (const [y, d] of [[y0, 1], [y1, -1]]) for (let j = 0; j < n; j++) { const a = mix(a0, a1, j / n), c = mix(a0, a1, (j + 1) / n), g = e / R(y), f = (v) => max(a0 + g, min(a1 - g, v)); face([P(y, a, under), P(y, c, under), P(y + e * d, f(c), lift), P(y + e * d, f(a), lift)], mid, m, rim); }
    for (const [a, d] of [[a0, 1], [a1, -1]]) for (let i = 0; i + 1 < ys.length; i++) { const f = (y) => max(y0 + e, min(y1 - e, y)); face([P(ys[i], a, under), P(ys[i + 1], a, under), P(f(ys[i + 1]), a + (e * d) / R(ys[i + 1]), lift), P(f(ys[i]), a + (e * d) / R(ys[i]), lift)], mid, m, rim); }
  };
  // Block on the hull at angle a: sizes round, along and out from it, narrower at the top. Follows the slope of the hull
  const block = (a, y, wide, long, high, m, k = 1, slope = 0.82) => { const c = cos(a), s = sin(a), P = (u, v, h, t) => { const Y = y + v * long * 0.5 * t, r = R(Y) + h; return [c * r - s * u * wide * 0.5 * t, Y, s * r + c * u * wide * 0.5 * t]; }, ring = (h, t) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => P(u, v, h, t)); solid(ring(-0.06, 1), ring(high, slope), m, k, [0, 1]); };
  const bolt = (a, y, h, r = 0.035) => { const c = cos(a), s = sin(a), g = R(y) + h; const ring = (H, t) => [0, 1, 2, 3, 4, 5].map((i) => { const q = (i / 6) * TAU, u = cos(q) * t; return [c * (g + H) - s * u, y + sin(q) * t, s * (g + H) + c * u]; }); solid(ring(-0.02, r), ring(0.022, r * 0.8), STEEL, 0.8, [0, 1]); };

  // ---- the dark hull that shows between the plates, and the tip
  turned(LINE.filter(([y]) => y >= -19).map(([y, r]) => [y, r - 0.012]), 56, DARK);
  turned([[-21.02, 0.001], [-21.005, 0.13], [-20.96, 0.25], [-20.88, 0.37], [-20.76, 0.48], [-20.6, 0.575], [-20.4, 0.665], [-20.1, 0.76], [-19.7, 0.865], [-19.2, 0.97], [-18.62, 1.09]], 40, TIP); turned([[-18.62, 1.09], [-18.60, 1.02]], 40, TIP, 0.5);
  turned([[-18.56, 1.06], [-18.52, 1.12], [-18.34, 1.155], [-18.30, 1.10]], 40, STEEL, 0.8);

  // ---- plates. Heat tiles on the nose, metal behind them. No two are quite the same tone, and it is sootier towards the nose
  const row = (y0, y1, n, off, lift, m, spread, skip) => { for (let i = 0; i < n; i++) { const g = 0.020 / R((y0 + y1) / 2), a0 = ((i + off) / n) * TAU + g, a1 = ((i + 1 + off) / n) * TAU - g; if (skip?.(i)) continue; plate(y0 + 0.02, y1 - 0.02, a0, a1, lift, m, 1 - spread / 2 + spread * rnd()); } };
  row(-18.25, -16.9, 8, 0, 0.045, TILE, 0.5); row(-16.9, -15.4, 12, 0.5, 0.045, TILE, 0.6); row(-15.4, -13.8, 12, 0, 0.045, TILE, 0.6); row(-13.8, -12.1, 16, 0.5, 0.045, TILE, 0.7); row(-12.1, -10.3, 16, 0, 0.045, TILE, 0.7);
  turned([[-10.24, R(-10.2) - 0.02], [-10.20, R(-10.2) + 0.085], [-9.86, R(-9.9) + 0.085], [-9.82, R(-9.9) - 0.02]], 56, STEEL, 0.62); for (let i = 0; i < 32; i++) bolt((i / 32) * TAU, -10.03, 0.085);
  row(-9.76, -7.3, 8, 0.5, 0.036, HOT, 0.4); row(-7.3, -4.2, 8, 0, 0.036, PLATE, 0.45); row(-4.2, -0.9, 8, 0.5, 0.036, PLATE, 0.45); row(-0.9, 0.0, 16, 0, 0.036, PLATE, 0.3);
  row(0.10, 0.62, 12, 0, 0.036, WHITE, 0.18); row(0.70, 0.88, 12, 0, 0.036, RED, 0.2);
  row(0.98, 4.4, 8, 0, 0.036, PLATE, 0.45); row(4.4, 7.4, 8, 0.5, 0.036, PLATE, 0.4); row(7.4, 9.62, 16, 0, 0.036, BURNT, 0.35);
  turned([[9.62, 2.90], [9.66, 3.0], [9.92, 2.94], [9.96, 2.80]], 56, STEEL, 0.6); row(9.98, 10.96, 16, 0.5, 0.03, BURNT, 0.5);

  // ---- what stands on the plates
  for (let q = 0; q < 4; q++) {
    const axis = (q / 4) * TAU, between = axis + PI / 4;
    // Four small thrusters that steer it, each with three dark mouths
    block(between, -5.75, 0.95, 1.25, 0.20, PLATE, 1.35, 0.80); for (const e of [-0.36, 0, 0.36]) { block(between, -5.75 + e, 0.40, 0.23, 0.225, STEEL, 0.7, 0.9); block(between, -5.75 + e, 0.29, 0.135, 0.235, DARK, 0.6, 0.95); } for (const u of [-0.17, 0.17]) for (const v of [-0.52, 0.52]) bolt(between + u * 0.92, -5.75 + v, 0.19, 0.03);
    // Hatches with bolts round them
    for (const [y0, y1, w, o] of [[-3.55, -2.15, 0.20, 0.0], [2.0, 3.5, 0.24, q % 2 ? 0.0 : 0.34], [-8.95, -8.15, 0.15, 0.40]]) { const a = between + o; if (y0 > 1 && q % 2 === 1) continue; plate(y0, y1, a - w, a + w, 0.072, PLATE, 1.25, 0.03); for (const u of [-0.86, 0, 0.86]) for (const v of [y0 + 0.11, y1 - 0.11]) bolt(a + u * w * 0.95, v, 0.072, 0.026); for (const u of [-0.86, 0.86]) bolt(a + u * w * 0.95, (y0 + y1) / 2, 0.072, 0.026); block(a, y0 + (y1 - y0) * 0.72, 0.30, 0.09, 0.115, STEEL, 0.6); }
    // A cable duct down two sides, in lengths, under straps
    if (q % 2) { const a = between; const Y = [-4.7, 0.98, 4.5, 8.9]; for (let i = 0; i + 1 < Y.length; i++) { const P = (y, t) => { const r = R(y), c = cos(a), s = sin(a); return [[-0.30, -0.05], [-0.30, 0.10], [-0.17, 0.21], [0.17, 0.21], [0.30, 0.10], [0.30, -0.05]].map(([u, h]) => [c * (r + h * t) - s * u, y, s * (r + h * t) + c * u]); }, cut = [Y[i] + 0.03, ...LINE.map((p) => p[0]).filter((y) => y > Y[i] + 0.1 && y < Y[i + 1] - 0.1), Y[i + 1] - 0.03]; for (let j = 0; j + 1 < cut.length; j++) solid(P(cut[j], 1), P(cut[j + 1], 1), PLATE, 0.95 + 0.15 * (i % 2), [j === 0, j + 2 === cut.length]); } for (const y of [-4.55, -2.9, -1.2, 1.2, 2.8, 4.3, 4.75, 6.4, 8.1, 8.75]) block(a, y, 0.80, 0.13, 0.245, STEEL, 0.6, 0.74); }
    // Low strakes in line with the fins, from the nose tiles to the root of each fin
    const c = cos(axis), s = sin(axis), put = (r, y, u) => [c * r - s * u, y, s * r + c * u], edge = [[-8.6, 0.03], [-6.4, 0.42], [-2.0, 0.62], [3.25, 0.80]];
    for (let i = 0; i + 1 < edge.length; i++) { const [ya, ha] = edge[i], [yb, hb] = edge[i + 1], cutA = (y, h) => [put(R(y) - 0.05, y, -0.15), put(R(y) + h, y, -0.035), put(R(y) + h, y, 0.035), put(R(y) - 0.05, y, 0.15)]; solid(cutA(ya, ha), cutA(yb, hb), i ? PLATE : HOT, 1.1, [i === 0, i === 2]); }
    // The fin: a tapering blade with a sharp front, plates on both sides and a flap of its own behind a gap
    const ROOT = 2.36, END = 6.6, lead = (r) => mix(1.9, 7.35, (r - ROOT) / (END - ROOT)), trail = (r) => mix(9.75, 10.55, (r - ROOT) / (END - ROOT)), thick = (r) => mix(0.27, 0.085, (r - ROOT) / (END - ROOT)), hinge = (r) => mix(7.75, 9.25, (r - ROOT) / (END - ROOT));
    const section = (r, y0, y1, w0, w1, w2, f = 0.22) => { const t = thick(r), ya = mix(y0, y1, f), yb = mix(y0, y1, 1 - f); return [put(r, y0, -t * w0), put(r, ya, -t * w1), put(r, yb, -t), put(r, y1, -t * w2), put(r, y1, t * w2), put(r, yb, t), put(r, ya, t * w1), put(r, y0, t * w0)]; };
    solid(section(ROOT, lead(ROOT) + 0.45, hinge(ROOT) - 0.05, 0.62, 1, 0.9), section(END, lead(END) + 0.30, hinge(END) - 0.05, 0.62, 1, 0.9), PLATE, 0.95);
    { const blade = (r) => { const t = thick(r), y = lead(r), d = mix(0.45, 0.30, (r - ROOT) / (END - ROOT)); return [put(r, y - 0.06, 0), put(r, y + d + 0.02, -t * 0.72), put(r, y + d + 0.02, t * 0.72)]; }; solid(blade(ROOT), blade(END), BURNT, 1.5); } // the front edge, blued by the heat
    solid(section(3.02, hinge(3.02) + 0.05, trail(3.02), 0.85, 1, 0.16, 0.12), section(END - 0.12, hinge(END - 0.12) + 0.05, trail(END - 0.12), 0.85, 1, 0.16, 0.12), PLATE, 1.25); // the flap
    solid(section(ROOT, hinge(ROOT) - 0.06, trail(ROOT) - 0.35, 0.95, 1, 0.5, 0.1), section(2.96, hinge(2.96) - 0.06, trail(2.96) - 0.25, 0.95, 1, 0.5, 0.1), PLATE, 0.85);
    { const rail = (y0, y1) => [put(END - 0.02, y0, 0), put(END - 0.02, mix(y0, y1, 0.2), -0.13), put(END - 0.02, y1, -0.13), put(END - 0.02, y1, 0.13), put(END - 0.02, mix(y0, y1, 0.2), 0.13)], up = rail(lead(END) - 0.15, hinge(END) - 0.02); solid(up, up.map(([x, y, z]) => [x + c * 0.09, y, z + s * 0.09]), STEEL, 0.7); } // a cap on the end
    for (const e of [-1, 1]) { const skin = (r0, r1, f0, f1, k) => { const Q = (r, f, h) => put(r, mix(lead(r) + 1.0 - 0.35 * ((r - ROOT) / (END - ROOT)), hinge(r) - 0.18, f), e * (thick(r) * 1.0 + h)), out = [Q(r0, f0, 0.028), Q(r1, f0, 0.028), Q(r1, f1, 0.028), Q(r0, f1, 0.028)], low = [Q(r0, f0, -0.06), Q(r1, f0, -0.06), Q(r1, f1, -0.06), Q(r0, f1, -0.06)]; solid(low, out, PLATE, k, [0, 1]); };
      skin(2.75, 4.02, 0.02, 0.48, 1.25); skin(2.75, 4.02, 0.51, 0.98, 1.05); skin(4.08, 5.25, 0.03, 0.97, 1.35); skin(5.31, 6.4, 0.05, 0.95, 1.1);
      for (const r of [3.45, 5.6]) solid([put(r - 0.16, hinge(r) - 0.34, e * 0.06), put(r + 0.16, hinge(r) - 0.34, e * 0.06), put(r + 0.16, hinge(r) + 0.42, e * 0.06), put(r - 0.16, hinge(r) + 0.42, e * 0.06)], [put(r - 0.09, hinge(r) - 0.26, e * (thick(r) + 0.085)), put(r + 0.09, hinge(r) - 0.26, e * (thick(r) + 0.085)), put(r + 0.09, hinge(r) + 0.30, e * (thick(r) + 0.075)), put(r - 0.09, hinge(r) + 0.30, e * (thick(r) + 0.075))], STEEL, 0.65, [0, 1]); } // hinges over the gap
    // A fairing along the root, where the machinery of the flap is
    { const F = (y, w, h) => [put(R(y) - 0.06, y, -w), put(R(y) + h * 0.7, y, -w * 0.8), put(R(y) + h, y, -w * 0.45), put(R(y) + h, y, w * 0.45), put(R(y) + h * 0.7, y, w * 0.8), put(R(y) - 0.06, y, w)], Y = [[2.3, 0.10, 0.04], [3.4, 0.42, 0.30], [5.2, 0.52, 0.40], [7.4, 0.52, 0.38], [9.0, 0.44, 0.24], [9.55, 0.30, 0.08]]; for (let i = 0; i + 1 < Y.length; i++) solid(F(...Y[i]), F(...Y[i + 1]), PLATE, 1.0 + 0.12 * (i % 2), [i === 0, i === 4]); }
  }

  // ---- the back: a plate with ribs and pipes, the bell in the middle and four small ones round it
  turned([[10.96, 2.33], [11.0, 2.24], [10.82, 2.16], [10.80, 0.9]], 56, STEEL, 0.38); turned([[10.80, 0.9], [10.80, 0.02]], 40, DARK);
  for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * TAU, c = cos(a), s = sin(a), P = (r, u, y) => [c * r - s * u, y, s * r + c * u]; if (i % 4 === 1 || i % 4 === 2) continue; solid([P(1.0, -0.05, 10.78), P(2.14, -0.05, 10.78), P(2.14, 0.05, 10.78), P(1.0, 0.05, 10.78)], [P(1.0, -0.03, 11.0), P(2.10, -0.03, 10.92), P(2.10, 0.03, 10.92), P(1.0, 0.03, 11.0)], STEEL, 0.5, [0, 1]); }
  const bell = [[10.70, 0.62], [10.95, 0.66], [11.25, 0.86], [11.65, 1.10], [12.10, 1.29], [12.50, 1.39]]; turned(bell, 40, BURNT, 1.1); turned(bell.map(([y, r]) => [y, r - 0.07]), 40, HOT, 0.9, -1); turned([[12.50, 1.39], [12.54, 1.36], [12.50, 1.32]], 40, STEEL, 0.9); turned([[10.74, 0.001], [10.72, 0.56]], 24, DARK, 0.7, -1);
  for (const y of [11.12, 11.45, 11.82, 12.20]) { const r = bell.reduce((v, [b, q], i) => (i && y >= bell[i - 1][0] && y <= b ? mix(bell[i - 1][1], q, (y - bell[i - 1][0]) / (b - bell[i - 1][0])) : v), 1); turned([[y - 0.045, r - 0.02], [y - 0.025, r + 0.045], [y + 0.025, r + 0.055], [y + 0.045, r]], 40, STEEL, 0.55); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4, x = cos(a) * 1.72, z = sin(a) * 1.72; turned([[10.76, 0.16], [11.02, 0.17], [11.35, 0.29], [11.55, 0.33]], 16, BURNT, 1.0, 1, x, z); turned([[10.80, 0.10], [11.02, 0.12], [11.35, 0.25], [11.55, 0.30]], 16, DARK, 1.0, -1, x, z); turned([[11.55, 0.33], [11.56, 0.30]], 16, STEEL, 0.8, 1, x, z); }

  // Soot: darker just behind the tip and round the nozzles, with streaks along the hull that the falling air has drawn
  for (let i = 0; i < pos.length / 3; i++) { const [x, y, z] = at(i), a = Math.atan2(z, x), s = 0.5 + 0.5 * sin(a * 9 + sin(a * 4 + 1) * 2 + y * 0.12) * sin(a * 23 + 2), near = max(0, 1 - max(0, y + 18.5) / 15), back = max(0, min(1, (y - 6.5) / 4.5)), k = 1 - 0.42 * near * (0.35 + 0.65 * s) - 0.35 * back * (0.3 + 0.7 * s) - 0.12 * s; for (let j = 0; j < 3; j++) col[i * 4 + j] = Math.round(col[i * 4 + j] * k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos.map((v, i) => v * FINE[i % 3]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor.map((v, i) => v / FINE[i % 3]), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Uint16Array(col), 4, true)); g.setAttribute('_paint', new THREE.BufferAttribute(new Uint8Array(paint), 4)); g.setIndex(idx); return g;
}

export function createDartBody() { const m = new THREE.Mesh(build(), paintMaterial()); m.scale.set(...FINE.map((v) => 1 / v)); return m; }
