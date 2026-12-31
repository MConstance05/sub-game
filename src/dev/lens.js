// Where the camera has to stand. Plain numbers, no three.js: the viewer, the tool that takes pictures and the tests use it.
// The model has its nose at -z, starboard at +x and up at +y.
const { sin, cos, tan, abs, max, hypot, PI, atan2, sqrt } = Math, RAD = PI / 180;
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); };
// From the model to the camera
export const towards = (az, el) => { const a = az * RAD, e = Math.min(89.9, max(-89.9, el)) * RAD; return [sin(a) * cos(e), sin(e), -cos(a) * cos(e)]; };
export const anglesOf = (d) => { const u = unit(d); return [atan2(u[0], -u[2]) / RAD, Math.asin(Math.min(1, max(-1, u[1]))) / RAD]; };
// right, up and back of a camera that looks from `eye` to `to`, turned about its axis by `roll` degrees
export function axes(eye, to, roll = 0) {
  const back = unit(sub(eye, to)); let right = cross([0, 1, 0], back); if (hypot(...right) < 1e-6) right = [1, 0, 0]; right = unit(right); const up = cross(back, right), c = cos(roll * RAD), s = sin(roll * RAD);
  return { back, right: right.map((v, i) => v * c + up[i] * s), up: up.map((v, i) => v * c - right[i] * s) };
}
// How far away all of a box is in the picture. half: half its size, wide: width of the picture by its height
export function fit(half, dir, fov, wide, margin = 1.08) {
  const { right, up, back } = axes(dir, [0, 0, 0]), ty = tan((fov * RAD) / 2) / margin, tx = ty * wide; let d = 0, flat = 0;
  for (let i = 0; i < 8; i++) { const p = [i & 1 ? half[0] : -half[0], i & 2 ? half[1] : -half[1], i & 4 ? half[2] : -half[2]], x = abs(dot(p, right)), y = abs(dot(p, up)), z = dot(p, back); d = max(d, x / tx + z, y / ty + z); flat = max(flat, y, x / wide); }
  return { d, flat: flat * margin }; // flat: half the height of the picture without perspective
}
// The same from places on the model itself, which is tighter than a box, and puts it in the middle of the picture. Gives `to` as well: the place to look at
export function fitPoints(points, mid, dir, fov, wide, flatOnly = false, margin = 1.07) {
  const { right, up, back } = axes(dir, [0, 0, 0]), ty = Math.tan((fov * Math.PI) / 360) / margin, tx = ty * wide; let a = -Infinity, b = a, c = a, e = a; // the four edges of the view, each pushed out until it touches
  for (const p of points) { const v = p.map((x, i) => x - mid[i]), on = (q) => v[0] * q[0] + v[1] * q[1] + v[2] * q[2], x = on(right) / tx, y = on(up) / ty, z = flatOnly ? 0 : on(back); a = Math.max(a, x + z); b = Math.max(b, z - x); c = Math.max(c, y + z); e = Math.max(e, z - y); }
  const x0 = ((a - b) / 2) * tx, y0 = ((c - e) / 2) * ty, d = Math.max((a + b) / 2, (c + e) / 2, 1e-3); return { d, flat: d * ty * margin, to: mid.map((m, i) => m + right[i] * x0 + up[i] * y0) };
}
// End on, something long would reach into the camera. Then a longer lens from farther back, as a photographer would do it; `fov` is the lens that was needed
export function fitClear(points, mid, dir, fov, wide, flatOnly = false, margin = 1.07) {
  const u = unit(dir), z = points.map((q) => dot(sub(q, mid), u)), front = z.reduce((a, b) => max(a, b), -Infinity), room = (front - z.reduce((a, b) => Math.min(a, b), Infinity)) * 0.3; /* a ship with its crew has more points than a call can take */ let f = fov, r = fitPoints(points, mid, dir, f, wide, flatOnly, margin);
  for (let i = 0; i < 60 && !flatOnly && r.d < front + room; i++) { f *= 0.92; r = fitPoints(points, mid, dir, f, wide, flatOnly, margin); } return { ...r, fov: f };
}
export const fitBall = (r, fov, wide, margin = 1.04) => { const t = tan((fov * RAD) / 2) * Math.min(1, wide); return { d: (r * margin) / t, flat: (r * margin) / Math.min(1, wide) }; };
// Where a place is in the picture: 0,0 is the top left corner and 1,1 the bottom right one
export function seenAt(p, { eye, to, roll = 0, fov, wide }) { const a = axes(eye, to, roll), q = sub(p, eye), z = -dot(q, a.back), t = tan((fov * RAD) / 2); return [0.5 + dot(q, a.right) / (z * t * wide) / 2, 0.5 - dot(q, a.up) / (z * t) / 2, z]; }

// The camera a photograph was taken with, from places that can be told on both: pairs of { model: [x, y, z] in metres, photo: [u, v] from 0 to 1 }.
// wide: width of the photograph by its height. Four pairs are the least, six or more spread over the whole thing are better. fov: given, when it is known
export function matchCamera(pairs, wide, { fov = null, size = null } = {}) {
  if (pairs.length < 4) throw new Error('At least four places are needed'); const mid = [0, 1, 2].map((i) => pairs.reduce((s, p) => s + p.model[i], 0) / pairs.length), reach = size ?? (max(...pairs.map((p) => hypot(...sub(p.model, mid)))) || 1);
  const lens = (v) => { const [az, el, logd, tx, ty, roll, f] = v, F = fov ?? Math.min(110, max(2, f)), back = towards(az, el), a = axes(back, [0, 0, 0]), to = mid.map((m, i) => m + (a.right[i] * tx + a.up[i] * ty) * reach), d = Math.exp(logd) * reach; return { eye: to.map((m, i) => m + back[i] * d), to, roll, fov: F, wide }; };
  const off = (v) => { const c = lens(v), out = []; for (const p of pairs) { const [x, y, z] = seenAt(p.model, c); if (z <= 0) out.push(9, 9); else out.push((x - p.photo[0]) * wide, y - p.photo[1]); } out.push(v[5] * 2e-5, abs(v[1]) > 89 ? 1 : 0); return out; }, sum = (r) => r.reduce((s, q) => s + q * q, 0);
  const n = fov ? 6 : 7, STEP = [0.05, 0.05, 1e-3, 1e-3, 1e-3, 0.05, 0.05]; let best = null;
  for (const el of [5, 35, -25]) for (let az = -165; az <= 180; az += 30) { // from all round, as it is easy to end up behind the thing
    const F = fov ?? 30; let v = [az, el, Math.log(1.2 / tan((F * RAD) / 2)), 0, 0, 0, F], r = off(v), e = sum(r), damp = 1e-2;
    for (let k = 0; k < 60 && damp < 1e9; k++) { // Levenberg and Marquardt
      const Jt = Array.from({ length: n }, (_, i) => { const w = [...v]; w[i] += STEP[i]; const q = off(w); return q.map((a, j) => (a - r[j]) / STEP[i]); }), A = Jt.map((a, i) => Jt.map((b, j) => a.reduce((s, q, m) => s + q * b[m], 0) * (i === j ? 1 + damp : 1) + (i === j ? 1e-12 : 0))), b = Jt.map((a) => -a.reduce((s, q, m) => s + q * r[m], 0)), d = solve(A, b); if (!d) break;
      const w = v.map((q, i) => (i < n ? q + d[i] : q)), q = off(w), f = sum(q); if (f < e) { const gain = e - f; v = w; r = q; e = f; damp *= 0.3; if (gain < 1e-14) break; } else damp *= 5;
    }
    if (!best || e < best.e) best = { v, e };
  }
  const c = lens(best.v), miss = pairs.map((p) => { const [x, y] = seenAt(p.model, c); return hypot((x - p.photo[0]) * wide, y - p.photo[1]); }); return { ...c, miss, error: sqrt(miss.reduce((s, m) => s + m * m, 0) / miss.length) }; // as a part of the height of the picture
}
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (abs(M[j][i]) > abs(M[p][i])) p = j; if (abs(M[p][i]) < 1e-18) return null; [M[i], M[p]] = [M[p], M[i]]; for (let j = i + 1; j < n; j++) { const k = M[j][i] / M[i][i]; for (let q = i; q <= n; q++) M[j][q] -= k * M[i][q]; } }
  const x = new Array(n); for (let i = n - 1; i >= 0; i--) { x[i] = M[i][n]; for (let j = i + 1; j < n; j++) x[i] -= M[i][j] * x[j]; x[i] /= M[i][i]; } return x;
}
