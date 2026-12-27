// The fittings on the hull of the orbital ship: armour plates, ribs, pipes, vents, hatches and floodlights. The shape under them is in orbitalship.js.
// Most of it is on the underside, because everybody sees the ship from below. Every piece is sunk a little into what it stands on, so nothing hangs loose.
// It all goes into the one mesh of the hull, so it costs no extra draw.
const mix = (a, b, t) => a + (b - a) * t;

// b: the builder of the hull, L: its lights, wingAt: the front beam of a wing. Returns the floodlights, as [x, y, z, strength], for bake()
export function addDetail(b, L, wingAt) {
  let seed = 91; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), floods = [];
  // A solid between two rings of points, closed at both ends. Its faces are turned outwards whatever way round the points go
  const solid = (A, B, k) => {
    const n = A.length, mid = [0, 1, 2].map((i) => [...A, ...B].reduce((s, p) => s + p[i], 0) / (2 * n));
    const tri = (p, q, r) => { const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], out = (u[1] * v[2] - u[2] * v[1]) * (p[0] - mid[0]) + (u[2] * v[0] - u[0] * v[2]) * (p[1] - mid[1]) + (u[0] * v[1] - u[1] * v[0]) * (p[2] - mid[2]); if (out < 0) b.tri(p, r, q, k); else b.tri(p, q, r, k); };
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(A[i], A[j], B[j]); tri(A[i], B[j], B[i]); }
    for (let i = 1; i + 1 < n; i++) tri(B[0], B[i], B[i + 1]); // the end that is sunk in, A, is never seen
  };
  // A straight bar from P to Q with a square section, r half its width
  const bar = (P, Q, r, k, tall = r) => { const d = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]], l = Math.hypot(...d) || 1, f = d.map((v) => v / l), h = Math.hypot(f[0], f[2]) > 0.05 ? [-f[2], 0, f[0]] : [1, 0, 0], hl = Math.hypot(...h), s = h.map((v) => v / hl), u = [f[1] * s[2] - f[2] * s[1], f[2] * s[0] - f[0] * s[2], f[0] * s[1] - f[1] * s[0]];
    const ring = (C) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, e]) => [0, 1, 2].map((i) => C[i] + s[i] * a * r + u[i] * e * tall)); solid(ring(P), ring(Q), k); };
  const pipe = (pts, r, k) => { for (let i = 0; i + 1 < pts.length; i++) bar(pts[i], pts[i + 1], r, k); };
  // A plate on a surface. at(u, v) is a point of the surface, out the way it faces: 1 up, -1 down. Its rim slopes in
  const plate = (at, u0, u1, v0, v1, t, out, k) => { const ring = (e, h) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => { const p = at(mix(u, (u0 + u1) / 2, e), mix(v, (v0 + v1) / 2, e)); return [p[0], p[1] + out * h, p[2]]; }); solid(ring(0, -0.02), ring(0.10, t), k); };
  const drum = (x, y, z, r, h, k, out = -1, top = 0.8, n = 10) => { const ring = (q, yy) => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * 6.2832; return [x + Math.cos(a) * q, yy, z + Math.sin(a) * q]; }); solid(ring(r, y - out * 0.02), ring(r * top, y + out * h), k); };
  const block = (x, y, z, w, h, d, k, top = 0.9) => { const s = Math.sign(h), ring = (f, yy) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [x + p * w * 0.5 * f, yy, z + q * d * 0.5 * f]); solid(ring(1, y - s * 0.02), ring(top, y + h), k); }; // h under 0 hangs down
  const flood = (x, y, z, k = 1) => { floods.push([x, y, z, k]); L.push([x, y, z, 0.034, 0.034, 3]); };

  // ---- the ring
  const under = (a, r) => [Math.cos(a) * r, r < 1.08 ? mix(-0.04, -0.15, (r - 0.98) / 0.10) : mix(-0.15, -0.17, (r - 1.08) / 0.22), Math.sin(a) * r], over = (a, r) => [Math.cos(a) * r, (0.17 + 0.05 * Math.max(0, -Math.sin(a))) * mix(1, 0.8, Math.max(0, (r - 1.12) / 0.18)), Math.sin(a) * r];
  for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.2832, w = 6.2832 / 40, c = Math.cos(a + w / 2), s = Math.sin(a + w / 2);
    if (i % 5 === 0) { bar([Math.cos(a) * 1.0, -0.10, Math.sin(a) * 1.0], [Math.cos(a) * 1.33, -0.185, Math.sin(a) * 1.33], 0.028, 0.75, 0.045); } // a rib across it
    plate(under, a + w * 0.10, a + w * 0.92, 1.09, 1.17, 0.014 + 0.018 * rnd(), -1, 0.78 + 0.3 * rnd()); if (rnd() < 0.8) plate(under, a + w * 0.10, a + w * (rnd() < 0.3 ? 0.5 : 0.92), 1.215, 1.295, 0.012 + 0.03 * rnd(), -1, 0.7 + 0.45 * rnd());
    plate(over, a + w * 0.08, a + w * 0.92, 1.135, 1.28, 0.012 + 0.02 * rnd(), 1, 0.8 + 0.25 * rnd());
    block(c * 1.345, 0.02 - 0.05 * rnd(), s * 1.345, 0.035, -0.09, 0.035, 0.7 + 0.3 * rnd()); // small lugs round the outside
    if (i % 5 === 2) { L.push([c * 1.05, -0.155, s * 1.05, 0.022, 0.022, i % 2 ? 1 : 0]); }
    if (i % 10 === 4) flood(c * 1.19, -0.285, s * 1.19, 1.0); if (i % 10 === 4) bar([c * 1.19, -0.15, s * 1.19], [c * 1.19, -0.27, s * 1.19], 0.010, 0.7); }
  { const P = [], Q = []; for (let i = 0; i <= 48; i++) { const a = (i / 48) * 6.2832; P.push([Math.cos(a) * 1.193, -0.178, Math.sin(a) * 1.193]); Q.push([Math.cos(a) * 1.055, -0.135, Math.sin(a) * 1.055]); } pipe(P, 0.014, 0.6); pipe(Q, 0.010, 1.15); }

  for (const m of [-1, 1]) {
    const X = (x) => m * x;
    // ---- the front beam. f: 0 at its front edge, 1 at its back
    const size = (s) => { const i = Math.min(25, Math.floor(s * 26)), q = (t) => (t > 0.36 && t < 0.55 ? 0.86 : t >= 0.55 ? 0.68 : 1) * wingAt(t).h; return mix(q(i / 26), q((i + 1) / 26), s * 26 - i); };
    const low = (s, f) => { const w = wingAt(s), u = size(s); return [X(w.x), w.y - u * (f < 0.5 ? mix(0.42, 0.52, f * 2) : mix(0.52, 0.36, f * 2 - 1)), w.z - 0.03 - (w.deep - 0.03) * f]; }, high = (s, f) => { const w = wingAt(s), u = size(s); return [X(w.x), w.y + u * (f < 0.55 ? mix(0.34, 0.42, f / 0.55) : mix(0.42, 0.30, (f - 0.55) / 0.45)), w.z - 0.05 - (w.deep - 0.05) * f]; };
    for (let i = 0; i < 34; i++) { const s0 = 0.03 + i * 0.0275, s1 = s0 + 0.0275, thin = 1 - 0.55 * s0, g = 0.0018, k = () => 0.72 + 0.42 * rnd();
      if (rnd() < 0.90) plate(low, s0 + g, s1 - g, 0.05, 0.27, (0.010 + 0.022 * rnd()) * thin, -1, k()); if (rnd() < 0.85) plate(low, s0 + g, mix(s0, s1, rnd() < 0.25 ? 0.55 : 0.93), 0.30, 0.45, (0.010 + 0.034 * rnd()) * thin, -1, k());
      if (rnd() < 0.90) plate(low, s0 + g, s1 - g, 0.56, 0.72, (0.010 + 0.026 * rnd()) * thin, -1, k()); if (rnd() < 0.80) plate(low, s0 + g, s1 - g, 0.75, 0.95, (0.008 + 0.030 * rnd()) * thin, -1, k());
      if (rnd() < 0.85) plate(high, s0 + g, s1 - g, 0.08, 0.50, (0.010 + 0.018 * rnd()) * thin, 1, k()); if (rnd() < 0.75) plate(high, s0 + g, s1 - g, 0.58, 0.92, (0.010 + 0.020 * rnd()) * thin, 1, k());
      if (i % 4 === 1) { const p = low(s0, 0.02), q = low(s0, 0.5), r = low(s0, 0.98), h = 0.020 * thin; bar(p, q, 0.020 * thin, 0.62, h + 0.018); bar(q, r, 0.020 * thin, 0.62, h + 0.018); } // ribs
      if (i % 3 === 0 && i < 27) { const p = high(s0, 1); bar([p[0], p[1] - 0.10 * thin, p[2] + 0.02], [p[0], p[1] - 0.10 * thin, p[2] - 0.05 * thin], 0.030 * thin, 0.65); } } // stubs along its back
    { const P = [], Q = []; for (let i = 0; i <= 30; i++) { const s = 0.02 + i * 0.0275, p = low(s, 0.505), q = low(s, 0.975); P.push([p[0], p[1] - 0.012, p[2]]); if (i < 24) Q.push([q[0], q[1] - 0.004, q[2]]); } pipe(P, 0.015, 0.95); pipe(Q, 0.011, 0.6); }
    for (const s0 of [0.075, 0.225, 0.43]) for (let j = 0; j < 9; j++) { const s = s0 + j * 0.0050, p = low(s, 0.10), q = low(s, 0.44), d = 0.052 * (1 - 0.5 * s); p[1] += 0.01; q[1] += 0.01; bar(p, q, 0.0085, 0.55, d); } // cooling vents
    for (const [s, f, r, h] of [[0.155, 0.62, 0.075, 0.075], [0.30, 0.30, 0.055, 0.060], [0.385, 0.62, 0.050, 0.060], [0.52, 0.45, 0.040, 0.050], [0.67, 0.5, 0.030, 0.040]]) { const p = low(s, f); drum(p[0], p[1], p[2], r * 1.35, 0.028, 0.7); drum(p[0], p[1] - 0.02, p[2], r, h, 1.05, -1, 0.62); } // domes under the wing
    for (const [s, f] of [[0.125, 0.52], [0.265, 0.52], [0.405, 0.52], [0.60, 0.50], [0.70, 0.50], [0.79, 0.50], [0.88, 0.50]]) { const p = low(s, f); bar([p[0], p[1] + 0.02, p[2]], [p[0], p[1] - 0.085, p[2]], 0.009, 0.7); flood(p[0], p[1] - 0.10, p[2], 0.9 - 0.4 * s); }
    for (let i = 0; i < 14; i++) { const s = 0.635 + i * 0.024 + 0.008 * rnd(), p = low(s, 0.02); if (rnd() < 0.8) L.push([p[0], p[1] + 0.03, p[2] + 0.02, 0.022, 0.018, rnd() < 0.6 ? 0 : 1]); } // cabin lights out to the tip
    { const p = low(0.93, 0.5); bar([p[0], p[1] + 0.02, p[2]], [p[0] + m * 0.10, p[1] - 0.10, p[2] - 0.03], 0.012, 0.8, 0.012); } // and a vane near the tip

    // ---- the rear spar, and the frame between it and the beam
    const spar = (x) => { const s = (x - 0.72) / 4.58, w = wingAt((x - 0.62) / 7.98); return { y: w.y, z: mix(-1.16, wingAt(0.5865).z - wingAt(0.5865).deep * 0.6, s ** 0.92), h: mix(0.30, 0.16, s), d: mix(0.40, 0.22, s) }; };
    const belly = (x, f) => { const w = spar(x); return [X(x), w.y - w.h * 0.45, w.z + w.d * (0.43 - 0.80 * f)]; }, back = (x, f) => { const w = spar(x); return [X(x), w.y + w.h * (f < 0.5 ? mix(0.35, 0.5, f * 2) : mix(0.5, 0.3, f * 2 - 1)), w.z + w.d * (0.5 - f)]; };
    for (let i = 0; i < 24; i++) { const x0 = 0.95 + i * 0.178, x1 = x0 + 0.178, g = 0.014, k = () => 0.72 + 0.42 * rnd(); if (rnd() < 0.9) plate(belly, x0 + g, x1 - g, 0.05, 0.42, 0.010 + 0.022 * rnd(), -1, k()); if (rnd() < 0.85) plate(belly, x0 + g, x1 - g, 0.56, 0.95, 0.010 + 0.026 * rnd(), -1, k()); if (rnd() < 0.85) plate(back, x0 + g, x1 - g, 0.10, 0.90, 0.010 + 0.012 * rnd(), 1, k()); if (i % 4 === 2) { const p = belly(x0, -0.03), q = belly(x0, 1.03); bar(p, q, 0.020, 0.62, 0.036); } }
    { const P = []; for (let i = 0; i <= 24; i++) { const p = belly(0.95 + i * 0.175, 0.49); P.push([p[0], p[1] - 0.010, p[2]]); } pipe(P, 0.013, 0.95); }
    // Thin braces from corner to corner, a rail beside each strut
    const front = (x) => { const w = wingAt((x - 0.62) / 7.98); return [X(x), w.y - 0.03, w.z - w.deep + 0.03]; }, rear = (x) => { const w = spar(x); return [X(x), w.y - 0.03, w.z + w.d * 0.42]; };
    for (const [p, q] of [[1.75, 2.25], [2.40, 2.00], [2.60, 3.05], [3.20, 2.55], [3.35, 3.80], [3.95, 3.30], [4.15, 4.45]]) bar(front(p), rear(q), 0.014, 0.8, 0.018);
    for (const x of [2.18, 2.42, 2.98, 3.22, 3.78, 4.02]) bar(front(x), rear(x), 0.010, 0.7, 0.014);

    // ---- the deck beside the ring
    const deck = (x, z) => [X(x), mix(-0.20, -0.13, (x - 1.0) / 0.62) + 0.03 * Math.max(0, -z) * (1 - (x - 1.0) / 0.62), z];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 9; j++) { const x0 = 1.02 + i * 0.185, z0 = -0.66 + j * 0.142; if (i === 1 && j > 3 && j < 7) continue; if (rnd() < 0.88) plate(deck, x0 + 0.010, x0 + 0.172, z0 + 0.008, z0 + 0.134, 0.012 + 0.030 * rnd(), -1, 0.7 + 0.45 * rnd()); }
    { const [x, y, z] = deck(1.295, 0.13); block(x, y, z, 0.17, -0.012, 0.40, 0.22, 1); for (const e of [-1, 1]) { block(x + e * 0.095, y, z, 0.030, -0.060, 0.46, 1.1); block(x, y, z + e * 0.215, 0.20, -0.060, 0.030, 1.1); L.push([x + e * 0.070, y - 0.030, z + 0.12, 0.022, 0.018, 1], [x + e * 0.070, y - 0.030, z - 0.12, 0.022, 0.018, 1]); } flood(x, y - 0.115, z, 0.8); bar([x + 0.095, y - 0.05, z], [x, y - 0.105, z], 0.008, 0.7); } // a hangar mouth, dark inside its raised frame
    for (const [px, pz, r] of [[1.16, -0.52, 0.085], [1.16, 0.62, 0.075], [1.44, -0.34, 0.065]]) { const [x, y, z] = deck(px, pz); drum(x, y, z, r * 1.25, 0.050, 0.65); drum(x, y - 0.03, z, r, 0.055, 1.1, -1, 0.9); drum(x, y - 0.07, z, r * 0.5, 0.045, 0.6, -1, 0.7); }

    // ---- the prong: bands round it, a cable down its back, a housing round the lamp
    const J = [[0.86, 0.02, 1.12, 0.26, 0.26, 0], [0.66, -0.12, 1.20, 0.26, 0.24, 0.10], [0.24, -0.78, 1.33, 0.15, 0.17, 0.10], [0.17, -0.98, 1.36, 0.10, 0.15, 0.03], [0.155, -1.46, 1.36, 0.085, 0.13, 0], [0.145, -1.78, 1.36, 0.05, 0.10, 0.03]];
    const arm = (t) => { const i = Math.min(4, Math.floor(t)), k = t - i; return J[i].map((v, n) => mix(v, J[i + 1][n], k)); }, band = (t0, t1, grow, k) => { const ring = (t, e) => { const [x, y, z, w, d, l] = arm(t); return [[X(x - w - e), y + l, z + d + e], [X(x + w + e), y - l, z + d + e], [X(x + w + e), y - l, z - d - e], [X(x - w - e), y + l, z - d - e]]; }; solid(ring(t0, grow), ring(t1, grow), k); };
    for (const [t, w, g, k] of [[1.08, 0.10, 0.022, 0.70], [1.47, 0.05, 0.016, 0.62], [1.80, 0.12, 0.020, 0.75]]) band(t, t + w, g, k);
    const panel = (t0, t1, c, half, grow, k) => { const ring = (t) => { const [x, y, z, w, d, l] = arm(t), a = c - half, e = c + half; return [[X(x + w * a), y - l * a, z + d + grow], [X(x + w * e), y - l * e, z + d + grow], [X(x + w * e), y - l * e, z - d - grow], [X(x + w * a), y - l * a, z - d - grow]]; }; solid(ring(t0), ring(t1), k); }; // plates on its front and back
    for (const [t0, t1] of [[1.21, 1.45], [1.55, 1.78], [1.95, 2.22]]) { panel(t0, t1, -0.55, 0.36, 0.008 + 0.012 * rnd(), 0.8 + 0.3 * rnd()); panel(t0, mix(t0, t1, 0.55), 0.10, 0.20, 0.018, 0.65); panel(mix(t0, t1, 0.62), t1, 0.10, 0.20, 0.010, 1.05); panel(t0, t1, 0.65, 0.26, 0.008 + 0.012 * rnd(), 0.8 + 0.3 * rnd()); }
    for (const [t, w, g, k] of [[2.25, 0.5, 0.016, 0.9], [3.08, 0.10, 0.020, 0.65], [3.52, 0.07, 0.014, 0.8], [3.93, 0.12, 0.022, 0.65], [4.50, 0.10, 0.018, 0.65], [4.72, 0.20, 0.016, 1.1]]) band(t, t + w, g, k);
    for (const [t0, t1, c, h] of [[3.22, 3.48, 0, 0.45], [3.62, 3.88, 0.2, 0.40], [4.10, 4.44, 0, 0.50]]) panel(t0, t1, c, h, 0.012, 1.0);
    { const P = []; for (let i = 0; i <= 14; i++) { const [x, y, z, , d] = arm(1.1 + i * 0.255); P.push([X(x), y, z - d - 0.004]); } pipe(P, 0.013, 0.6); }
    for (const t of [1.33, 1.61, 1.89, 3.13, 3.98]) { const [x, y, z, w, d] = arm(t); L.push([X(x), y, z + d + 0.035, 0.020, 0.020, t > 3 ? 0 : 1]); }
    { const [x, y, z, w, d] = arm(1.5); for (const e of [-1, 1]) L.push([X(x + e * w * 0.5), y - e * 0.05, z + d + 0.03, 0.05, 0.016, 0]); }
    // ---- on top: low houses and vents on the deck and the root of the wing
    for (let i = 0; i < 12; i++) { const z = -0.55 + 0.10 * i, x = 1.12 + 0.36 * rnd(); block(X(x), 0.10, z, 0.07 + 0.09 * rnd(), 0.03 + 0.05 * rnd(), 0.06 + 0.04 * rnd(), 0.7 + 0.4 * rnd(), 0.8); }
  }
  return floods;
}

// How much lamplight falls on each corner of the hull, worked out once: position and normal are flat arrays, floods as above
export function bake(pos, nor, floods, lights) {
  const out = new Float32Array(pos.length / 3), all = [...floods.map(([x, y, z, k]) => [x, y, z, k, 0.045]), ...lights.filter((l) => l[5] < 2).map(([x, y, z]) => [x, y, z + 0.02, 0.10, 0.004])], cells = new Map(), S = 0.5, key = (i, j) => i * 1000 + j;
  for (const q of all) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = key(Math.floor(q[0] / S) + i, Math.floor(q[2] / S) + j); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(q); }
  for (let i = 0; i < out.length; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], near = cells.get(key(Math.floor(x / S), Math.floor(z / S))); if (!near) continue; let sum = 0;
    for (const [a, b, c, k, r] of near) { const dx = a - x, dy = b - y, dz = c - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 0.25) continue; const d = Math.sqrt(d2) + 1e-4, face = (dx * nor[i * 3] + dy * nor[i * 3 + 1] + dz * nor[i * 3 + 2]) / d; if (face > 0) sum += (k * face * (1 - d2 * 4)) / (1 + d2 / r); } out[i] = Math.min(sum, 1.6); }
  return out;
}
