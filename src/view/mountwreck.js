// What is left of a gun, launcher, radar or satellite dome that has been destroyed: it stands where it stood, burnt black, its casing blown open with the edges bent
// outwards, its barrels hanging, its insides showing. Made from the shape of the whole one, once for each kind and way of breaking. What the blast took off are
// pieces by themselves, which fly away. The steel is that of the burnt aircraft (deckwreck.js), so no shader is added.
import * as THREE from 'three';
import { lumpy } from './tornplate.js';
import { wreckMat } from './deckwreck.js';
import { slim, welded } from './lean.js';

const chance = (seed) => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), soft = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
// at: where the blast opens it, from -1 to 1 across the length, height and width of its box; its barrels, tubes or bar point along +x. open: how large the hole is, against its size.
// lean: how far the upper part tips over (radians), sink: metres it comes down. bend: how far barrels hang at their end, against their length. fine: longest edge, metres. bare: how much paint is left
const HOW = {
  ciws: { at: [[0.05, 0.75, 0.55], [-0.35, 0.55, -0.7]], open: 0.29, lean: [0.2, -0.26], sink: 0.12, bend: 0.45, fine: 0.2, dents: 0.08, bare: 1, near: 0.75, ribs: true },
  box: { at: [[0.45, 0.7, 0.5], [0.3, 0.75, -0.6]], open: 0.42, lean: [-0.24, 0.3], sink: 0.2, bend: 0, fine: 0.3, dents: 0.2, bare: 0.55, ribs: true },
  dome: { at: [[0, 0, 0]], open: 0.5, lean: [0], sink: 0, bend: 0, fine: 0.2, dents: 0.05, bare: 0.9, near: 0.95 },
  bar: { at: [[0.9, 0.5, 0.1], [-0.9, 0.5, -0.1]], open: 0.3, lean: [0.25, -0.25], sink: 0, bend: 0, fine: 0.2, dents: 0.06, bare: 0.7, few: true },
  dish: { at: [[0.5, 0.7, 0.5], [0.5, 0.6, -0.6], [0.3, 0.8, 0.4]], open: 0.36, lean: [0.35, -0.4, 0.3], sink: 0.08, bend: 0, fine: 0.2, dents: 0.09, bare: 0.8, few: true },
  turret: { at: [[-0.45, 0.6, 0.6]], open: 0.24, lean: [0.05], sink: 0.1, bend: 0.2, fine: 0.4, dents: 0.2, bare: 0.7, ribs: true },
  tubes: { at: [[0.5, 0.6, 0.4], [0.4, 0.7, -0.4]], open: 0.3, lean: [0.15, -0.15], sink: 0.15, bend: 0, fine: 0.3, dents: 0.16, bare: 0.6 },
};
const made = new Map(), CABLE = [0.02, 0.019, 0.018], BARE = [0.2, 0.19, 0.18], RUST = [0.075, 0.043, 0.027], STEEL = [0.06, 0.057, 0.054];

// Every corner of a shape, in the shape's own directions, with its colour. Barrels are told apart by their names
function corners(o) {
  const P = [], C = [], B = [], v = new THREE.Vector3(), m = new THREE.Matrix4(), own = new THREE.Matrix4(); o.updateWorldMatrix(true, true); own.copy(o.matrixWorld).invert();
  o.traverse((x) => { if (!x.isMesh || x.userData.patch || /_near$/.test(x.name)) return; const { position: p, color: k } = x.geometry.attributes, I = x.geometry.index, tint = k ? { r: 1, g: 1, b: 1 } : x.material.color, barrel = /barrel/.test(x.name) ? 1 : 0; m.multiplyMatrices(own, x.matrixWorld);
    for (let i = 0, n = I ? I.count : p.count; i < n; i++) { const j = I ? I.getX(i) : i; v.fromBufferAttribute(p, j).applyMatrix4(m); P.push(v.x, v.y, v.z); C.push((k ? k.getX(j) : 1) * tint.r, (k ? k.getY(j) : 1) * tint.g, (k ? k.getZ(j) : 1) * tint.b); if (i % 3 === 0) B.push(barrel); } });
  return { P, C, B };
}
// Long triangles cannot bend: each is halved until no edge is longer than `most`
function fine({ P, C, B }, most) {
  const out = { P: [], C: [], B: [] }, cut = (a, b, c, tag, deep) => {
    const l = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2, ab = l(a, b), bc = l(b, c), ca = l(c, a), top = Math.max(ab, bc, ca); if (top <= most * most || deep > 11) { for (const p of [a, b, c]) { out.P.push(p[0], p[1], p[2]); out.C.push(p[3], p[4], p[5]); } out.B.push(tag); return; }
    if (top !== ab) if (top === bc) return cut(b, c, a, tag, deep); else return cut(c, a, b, tag, deep); const m = a.map((x, i) => (x + b[i]) / 2); cut(a, m, c, tag, deep + 1); cut(m, b, c, tag, deep + 1);
  };
  for (let t = 0; t < B.length; t++) { const p = [0, 1, 2].map((k) => { const i = (t * 3 + k) * 3; return [P[i], P[i + 1], P[i + 2], C[i], C[i + 1], C[i + 2]]; }); cut(p[0], p[1], p[2], B[t], 0); } return out;
}
// A shape out of loose corners, round where the faces meet softly
function shape(pos, col, hole) {
  const n = pos.length / 3, N = new Float32Array(pos.length), F = new Float32Array(n), near = new Map(), key = (i) => Math.round(pos[i] * 200) * 73856093 ^ Math.round(pos[i + 1] * 200) * 19349663 ^ Math.round(pos[i + 2] * 200) * 83492791;
  for (let t = 0; t < n; t += 3) { const i = t * 3, ax = pos[i + 3] - pos[i], ay = pos[i + 4] - pos[i + 1], az = pos[i + 5] - pos[i + 2], bx = pos[i + 6] - pos[i], by = pos[i + 7] - pos[i + 1], bz = pos[i + 8] - pos[i + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1; F[t] = x / l; F[t + 1] = y / l; F[t + 2] = z / l; for (let k = 0; k < 3; k++) { const h = key(i + k * 3); let a = near.get(h); if (!a) near.set(h, (a = [])); a.push(t); } }
  for (let t = 0; t < n; t += 3) for (let k = 0; k < 3; k++) { const i = (t + k) * 3; let x = 0, y = 0, z = 0; for (const s of near.get(key(i))) if (F[s] * F[t] + F[s + 1] * F[t + 1] + F[s + 2] * F[t + 2] > 0.6) { x += F[s]; y += F[s + 1]; z += F[s + 2]; } const l = Math.hypot(x, y, z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; }
  const g = new THREE.BufferGeometry(); for (const [name, a, w] of [['position', new Float32Array(pos), 3], ['normal', N, 3], ['color', new Float32Array(col), 3], ['aHole', new Float32Array(hole), 1]]) g.setAttribute(name, new THREE.BufferAttribute(a, w)); const s = slim(welded(g)); s.computeBoundingBox(); s.computeBoundingSphere(); return s;
}
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
// `o`: the whole one, standing up. `kind`: one of HOW. `way`: how it breaks. Returns { stay, off }: the wreck, and the pieces that fly, each { geo, mid }, all in its own directions
export function mountWreck(name, kind, o, way = 0) {
  const id = name + way; if (made.has(id)) return made.get(id); const K = HOW[kind], r = chance(way * 733 + name.length * 97 + name.charCodeAt(0)), up = (a, b) => a + (b - a) * r(), src = fine(corners(o), K.fine), { P, C, B } = src;
  const box = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < P.length; i += 3) if (!B[Math.floor(i / 9)]) box.expandByPoint(v.set(P[i], P[i + 1], P[i + 2])); const mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), floor = box.min.y, a = [...K.at[way % K.at.length]], lean = K.lean[way % K.lean.length], S = Math.max(size.x, size.y, size.z);
  if (kind === 'bar' && size.z > size.x) a.reverse();
  let blast = new THREE.Vector3(mid.x + (a[0] * size.x) / 2, mid.y + (a[1] * size.y) / 2, mid.z + (a[2] * size.z) / 2), R = S * K.open, heart = mid.clone(), ball = 0, foot = floor + size.y * 0.22;
  if (kind === 'dome') { // only the ball on its ring breaks; the bracket under it is bent. It opens upwards and away from the island
    const top = box.max.y, l = new THREE.Box3(); for (let i = 0; i < P.length; i += 3) if (P[i + 1] > top - 1.6) l.expandByPoint(v.set(P[i], P[i + 1], P[i + 2])); l.getCenter(heart); ball = Math.max(l.max.x - l.min.x, l.max.z - l.min.z) / 2; heart.y = top - ball * 1.05; const g = up(-1, 1) + way * 0.9; blast.set(heart.x + Math.sin(g) * ball * 0.62, heart.y + ball * 0.85, heart.z + Math.cos(g) * ball * 0.62); R = ball * 1.04; foot = heart.y - ball * 1.25;
  }
  const jag = (x, y, z) => 1 + (lumpy(x * 2.1 + way * 7, y * 2.1, z * 2.1) - 0.5) * 0.9 + (lumpy(x * 6, y * 6 + 3, z * 6) - 0.5) * 0.35, far = (x, y, z) => Math.hypot(x - blast.x, y - blast.y, z - blast.z) / R;
  let root = -1e9, tip = -1e9; for (let i = 0; i < P.length; i += 3) if (B[Math.floor(i / 9)]) { tip = Math.max(tip, P[i]); root = root < -1e8 ? P[i] : Math.min(root, P[i]); } const long = tip - root, axle = B.some(Boolean) ? (() => { let s = 0, n = 0; for (let i = 0; i < P.length; i += 3) if (B[Math.floor(i / 9)] && P[i] < root + long * 0.2) { s += P[i + 1]; n++; } return s / n; })() : 0, short = root + long * up(0.72, 0.95);
  const roots = [], pos = [], col = [], hole = [], loose = [[], [], []], turn = up(0, 6.28), cs = Math.cos(lean), sn = Math.sin(lean), nod = Math.abs(lean) * up(-0.6, 0.2), cn = Math.cos(nod), sd = Math.sin(nod);
  const paint = (x, y, z, i, d, out) => { // soot, and what is left of the paint far from the blast
    const n = lumpy(x * 1.7, y * 1.7 + 5, z * 1.7), f = lumpy(x * 5.3 + 2, y * 5.3, z * 5.3), left = K.bare * clamp(soft(K.near ?? 1.1, K.near ? 1.45 : 1.9, d + (n - 0.5) * (kind === 'dome' ? 0.8 : 1.2)) + soft(0.35, 0, (y - floor) / size.y) * 0.5, 0, 1) * soft(0.25, 0.62, n * 0.7 + f * 0.3), dark = 0.016 + 0.03 * f, rust = clamp((0.42 - n) * 1.6, 0, 0.45);
    for (let c = 0; c < 3; c++) out.push(mix(mix(dark * [1, 0.97, 0.94][c], RUST[c] * (0.5 + f), rust), C[i + c] * (0.3 + 0.35 * f), left));
  };
  const put = (x, y, z) => { // where a corner ends up
    const h = soft(foot, foot + size.y * 0.35, y), d = far(x, y, z), n1 = lumpy(x * 1.9 + 3, y * 1.9, z * 1.9) - 0.5, n2 = lumpy(x * 1.9, y * 1.9 + 11, z * 1.9) - 0.5, n3 = lumpy(x * 1.9, y * 1.9, z * 1.9 + 7) - 0.5, near = soft(2.4, 0.9, d), k = K.dents * (0.35 + near * 1.5) * (0.25 + h), rim = soft(1.65, 0.95, d) * (kind === 'dome' ? 0.22 * ball : 0.16 * S) * (0.4 + 1.2 * lumpy(x * 3, y * 3, z * 3 + 2)); v.set(x - heart.x, y - heart.y, z - heart.z).normalize();
    x += n1 * k * 2 + v.x * rim; y += n2 * k * 2 + v.y * rim * 0.7; z += n3 * k * 2 + v.z * rim; const Y = y - foot, Z = z - mid.z, X = x - mid.x; if (Y > 0 || h > 0) { const t = h; const y1 = Y * cs - Z * sn, z1 = Y * sn + Z * cs, x1 = X * cn + y1 * sd, y2 = y1 * cn - X * sd; x = mid.x + mix(X, x1, t); y = foot + mix(Y, y2, t) - K.sink * t; z = mid.z + mix(Z, z1, t); } y = Math.max(y, floor + 0.01); return [x, y, z];
  };
  // Which faces go with the blast. What then hangs on nothing goes too: small cells, filled from the foot upwards
  const gone = new Int8Array(B.length).fill(-1), cell = kind === 'bar' ? 0.4 : 0.16, cells = new Map(), code = (x, y, z) => (Math.floor(x / cell) + 512) * 1048576 + (Math.floor(y / cell) + 512) * 1024 + Math.floor(z / cell) + 512, sector = (cx, cz) => Math.floor(((Math.atan2(cz - blast.z, cx - blast.x) + turn + 12.6) % 6.283) / 2.0945) % 3;
  for (let t = 0; t < B.length; t++) {
    const i = t * 9, cx = (P[i] + P[i + 3] + P[i + 6]) / 3, cy = (P[i + 1] + P[i + 4] + P[i + 7]) / 3, cz = (P[i + 2] + P[i + 5] + P[i + 8]) / 3;
    if (B[t] ? cx > short + (lumpy(cx * 9, cy * 9, cz * 9) - 0.5) * 0.3 : cy > foot && far(cx, cy, cz) < jag(cx, cy, cz)) { gone[t] = B[t] ? 0 : sector(cx, cz); continue; }
    for (const [x, y, z] of [[cx, cy, cz], ...[0, 3, 6].map((k) => [P[i + k], P[i + k + 1], P[i + k + 2]])]) { const c = code(x, y, z); let l = cells.get(c); if (!l) cells.set(c, (l = { low: y < floor + 0.3, on: false, list: [] })); l.low ||= y < floor + 0.3; l.list.push(t); }
  }
  const edge = [...cells].filter(([, l]) => l.low).map(([c, l]) => { l.on = true; return c; }); while (edge.length) { const c = edge.pop(); for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) { const n = c + x * 1048576 + y * 1024 + z, l = cells.get(n); if (l && !l.on) { l.on = true; edge.push(n); } } }
  for (const l of cells.values()) if (!l.on) for (const t of l.list) if (gone[t] < 0) gone[t] = sector(P[t * 9], P[t * 9 + 2]);
  for (let t = 0; t < B.length; t++) {
    const i = t * 9, cx = (P[i] + P[i + 3] + P[i + 6]) / 3, cy = (P[i + 1] + P[i + 4] + P[i + 7]) / 3, cz = (P[i + 2] + P[i + 5] + P[i + 8]) / 3, d = far(cx, cy, cz) / jag(cx, cy, cz);
    if (gone[t] >= 0) { loose[gone[t]].push(t); continue; }
    for (let k = 0; k < 9; k += 3) {
      let [x, y, z] = [P[i + k], P[i + k + 1], P[i + k + 2]]; const D = far(x, y, z); paint(x, y, z, i + k, B[t] ? 1.3 : D, col); hole.push(B[t] ? 0 : clamp(soft(1.75, 0.95, D) * 0.95, 0, 0.92));
      if (B[t]) { const s = clamp((x - root) / long, 0, 1.2), way2 = (lumpy(y * 40, z * 40, 1) - 0.5) * 2; y -= K.bend * long * s * s * (1 + way2 * 0.25); z += (0.16 * lean * 5 + way2 * 0.14) * long * s * s; x -= 0.22 * K.bend * long * s * s; }
      const p = put(x, y, z); pos.push(p[0], p[1], p[2]);
    }
    if (!B[t] && d < 1.12 && cy > foot) roots.push([pos.length - 9, cx, cy, cz]);
  }
  // What shows inside, and what hangs out of it
  const add = (g, tone, place = null) => { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position; for (let i = 0; i < p.count; i++) { let q = [p.getX(i), p.getY(i), p.getZ(i)]; if (!place) q = put(...q); const f = 0.6 + 0.8 * lumpy(q[0] * 6, q[1] * 6, q[2] * 6); pos.push(q[0], Math.max(floor + 0.01, q[1]), q[2]); col.push(tone[0] * f, tone[1] * f, tone[2] * f); hole.push(0); } }, set = (g, x, y, z, a1 = 0, b1 = 0, c1 = 0) => g.applyMatrix4(m4.compose(v.set(x, y, z), q4.setFromEuler(e3.set(a1, b1, c1)), ONE));
  const cable = (x, y, z, l) => { const a1 = up(0, 6.28), w = up(0.15, 0.4) * l, pts = [0, 0.35, 0.7, 1].map((s) => new THREE.Vector3(x + Math.cos(a1) * w * Math.sin(s * 2.2), y - l * s * s + 0.12 * Math.sin(s * 5), z + Math.sin(a1) * w * Math.sin(s * 2.2))); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 7, up(0.012, 0.026), 5), CABLE, true); };
  if (kind === 'dome') { // the aerial that the dome kept dry: a dish on a mount, bent and burnt, with its feed on three struts
    const pts = Array.from({ length: 7 }, (_, i) => new THREE.Vector2((i / 6) * ball * 0.68, (i / 6) ** 2 * ball * 0.2)), dish = new THREE.LatheGeometry(pts, 22), a1 = up(0.5, 1.1), b1 = up(0, 6.28), p = dish.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), n = lumpy(x * 3 + way * 5, 1, z * 3) - 0.5, k = Math.hypot(x, z) / ball; p.setY(i, p.getY(i) + n * k * 0.55 * ball); } const seat = heart.y - ball * 0.05; let g = dish.index ? dish.toNonIndexed() : dish; set(g, heart.x, seat, heart.z, a1, b1, 0); add(g, [0.15, 0.145, 0.135], true);
    for (let i = 0; i < 3; i++) { const t = i * 2.09, s = new THREE.CylinderGeometry(0.014, 0.014, ball * 0.72, 5); s.translate(0, ball * 0.36, 0); s.rotateZ(0.65); s.rotateY(t); s.translate(-Math.cos(t) * -ball * 0.42, ball * 0.07, Math.sin(t) * -ball * 0.42); if (i === way % 3) continue; add(set(s, heart.x, seat, heart.z, a1, b1, 0), STEEL, true); }
    add(set(new THREE.CylinderGeometry(0.1, 0.17, ball * 1.1, 10), heart.x, heart.y - ball * 0.62, heart.z, 0.08, 0, 0.05), STEEL, true); add(set(new THREE.BoxGeometry(0.34, 0.3, 0.4), heart.x + 0.08, heart.y - ball * 0.35, heart.z, 0.1, b1, 0.1), RUST, true); for (let i = 0; i < 4; i++) add(set(new THREE.BoxGeometry(up(0.15, 0.3), up(0.1, 0.25), up(0.15, 0.3)), heart.x + up(-0.4, 0.4) * ball, heart.y - ball * 0.98, heart.z + up(-0.4, 0.4) * ball, up(-0.3, 0.3), up(0, 3), 0), STEEL, true);
    for (let i = 0; i < 4; i++) { const t = up(0, 6.28); cable(heart.x + Math.cos(t) * ball * 0.5, heart.y - ball * 0.2, heart.z + Math.sin(t) * ball * 0.5, up(0.4, 0.8)); }
  } else if (K.ribs) { // frames, boxes and cables behind the hole
    const at = mid.clone().lerp(blast, 0.45); for (let i = -1; i <= 1; i++) add(set(new THREE.TorusGeometry(R * up(0.5, 0.66), 0.024, 4, 10, Math.PI * up(0.8, 1.3)), at.x + i * R * 0.33, at.y - R * 0.12, at.z, 0, Math.PI / 2 + up(-0.15, 0.15), up(-0.3, 0.3)), r() < 0.4 ? RUST : STEEL);
    for (let i = 0; i < 9; i++) { const l = up(0.14, 0.38) * R; add(set(new THREE.BoxGeometry(l, l * up(0.4, 0.9), l * up(0.5, 1)), at.x + up(-0.5, 0.5) * R, at.y - up(0.15, 0.6) * R, at.z + up(-0.4, 0.4) * R, up(-0.3, 0.3), up(0, 3), up(-0.3, 0.3)), r() < 0.25 ? BARE.map((c) => c * 0.5) : r() < 0.3 ? RUST : STEEL); }
  }
  // Torn strips of the casing that stand out round the hole
  const O = kind === 'dome' ? heart : mid, dir = blast.clone().sub(O).normalize(), base = new THREE.Vector3(), out = new THREE.Vector3(), want = K.few ? 3 : kind === 'dome' ? 11 : 12, taken = [];
  for (let i = 0; i < 90 && taken.length < want && roots.length; i++) { // each grows out of the very edge
    const [n, cx, cy, cz] = roots[Math.floor(r() * roots.length)]; base.set(pos[n] + pos[n + 3] + pos[n + 6], pos[n + 1] + pos[n + 4] + pos[n + 7], pos[n + 2] + pos[n + 5] + pos[n + 8]).divideScalar(3); if (taken.some((p) => p.distanceTo(base) < R * 0.3)) continue; taken.push(base.clone());
    out.set(cx - blast.x, cy - blast.y, cz - blast.z); out.addScaledVector(dir, -out.dot(dir)); if (out.lengthSq() < 1e-4) continue; out.normalize(); const l = up(0.2, 0.5) * Math.min(R, 1.1), w = up(0.14, 0.34) * Math.min(R, 1.1), cross = out.clone().cross(dir).normalize(), g = new THREE.PlaneGeometry(1, 1, 2, 4), p = g.attributes.position, curl = up(0.5, 1.9);
    for (let k = 0; k < p.count; k++) { const s = p.getY(k) + 0.5, c = p.getX(k) * w * (1 - 0.65 * s * s); v.copy(base).addScaledVector(cross, c).addScaledVector(dir, (l * Math.sin(s * curl)) / curl * 1.3 - 0.06 * R * (1 - s)).addScaledVector(out, (l * (1 - Math.cos(s * curl))) / curl * 1.3 + (lumpy(k * 3.3, i * 1.7, 1) - 0.5) * 0.12 * w); p.setXYZ(k, v.x, v.y, v.z); } add(g, r() < 0.3 ? BARE : r() < 0.5 ? RUST : STEEL, true);
  }
  if (K.ribs) for (const p of taken.slice(0, 6)) cable(p.x, p.y, p.z, up(0.25, 0.7));
  const off = loose.filter((l) => l.length > 5).map((l) => { // each piece of the casing, crumpled, about its own middle
    const p = [], c = [], h = [], b = new THREE.Box3(); for (const t of l) for (let k = 0; k < 9; k += 3) { const i = t * 9 + k, [x, y, z] = [P[i], P[i + 1], P[i + 2]], n = K.dents * 1.8; p.push(x + (lumpy(x * 2.2, y * 2.2, z * 2.2) - 0.5) * n, y + (lumpy(x * 2.2 + 4, y * 2.2, z * 2.2) - 0.5) * n, z + (lumpy(x * 2.2, y * 2.2 + 8, z * 2.2) - 0.5) * n); paint(x, y, z, i, 1.5, c); h.push(B[t] ? 0 : 0.5 * soft(0.55, 1.05, far(x, y, z))); b.expandByPoint(v.fromArray(p, p.length - 3)); }
    const g = shape(p, c, h), at = b.getCenter(new THREE.Vector3()); g.translate(-at.x, -at.y, -at.z); return { geo: g, mid: at, big: b.getSize(v).length() };
  });
  const W = { stay: shape(pos, col, hole), off, blast, size: S }; made.set(id, W); return W;
}
// Puts the wreck in the place of a mount that is a part by itself. It stays the same thing to whoever turns, hides or moves it
export function ruin(o, name, kind, way) {
  if (o.userData.ruin) return o.userData.ruin; const W = mountWreck(name, kind, o, way), was = new THREE.Group(), mesh = new THREE.Mesh(W.stay, wreckMat()); was.visible = false; for (const c of [...o.children]) if (!c.userData.patch) was.add(c); if (o.isMesh) { o.geometry = W.stay; o.material = wreckMat(); o.add(was); } else o.add(was, mesh); o.userData.gun = null; return (o.userData.ruin = W);
}

const v1 = new THREE.Vector3(), q1 = new THREE.Quaternion(), rnd = (a, b) => a + Math.random() * (b - a), jolt = (k) => (Math.random() - 0.5) * k;
// It goes up: a flash, a ball of fire, sparks, bits of metal everywhere, some of them burning, and the pieces of its casing, which are seen for what they are.
// at: the middle of the blast, turn: how the mount stands, both in the ship's own directions
export function burstMount(stage, ship, W, at, turn, base, q) {
  ship.updateMatrixWorld(); const half = ship.userData.partAt?.(at.z) ?? ship, big = Math.min(1.5, Math.max(0.7, W.size / 3.6)), p = v1.copy(at).applyMatrix4(half.matrixWorld).clone(); if (p.y < 0.5) return; const fx = stage.effects, few = stage.few ?? 1, vx = Math.sin(q.h) * (q.v ?? 0), vz = -Math.cos(q.h) * (q.v ?? 0);
  fx.flash(p.x, p.y + 1, p.z, 7000 * big, 0.3, 0xffc070); fx.emit('glow', p.x, p.y, p.z, 0, 0, 0, 15 * big, 0.09, 0.6, 1); stage.fireballs.ball(p.x, p.y + 0.4, p.z, { size: 3.5 * big, life: 2, heat: 0.52, dark: 1.5, rise: 3.2, torn: 1.35, vx, vz }); stage.fireballs.sparks(p.x, p.y, p.z, Math.round(46 * few), 34, 0.8);
  const n = stage.scraps.length, bits = Math.round(26 * few * big), out = v1.copy(at).setY(0).normalize().multiplyScalar(0.45).setY(0.9).applyQuaternion(ship.getWorldQuaternion(q1)); stage.scatter(p, bits, 0.42, out, 17); stage.scraps.slice(n).forEach((s, i) => { s.x = p.x + jolt(1.6); s.y = p.y + jolt(1.2); s.z = p.z + jolt(1.6); s.vx += vx; s.vz += vz; s.o.scale.multiplyScalar(rnd(0.45, 1.1)); if (i % 7 === 0) s.burn = rnd(0.9, 2.4); });
  for (let i = 0; i < 16 * few; i++) { const a = Math.random() * 6.283, s = rnd(5, 17); fx.emit(i % 3 ? 'soot' : 'smoke', p.x, p.y, p.z, Math.cos(a) * s + vx, rnd(1, 11), Math.sin(a) * s + vz, rnd(0.5, 1.2) * big, rnd(1.4, 3.4), 2.4, 0.5); }
  const debris = stage.shipDebris(); for (const { geo, mid } of W.off) { const c = new THREE.Group(), m = new THREE.Mesh(geo, wreckMat()); m.quaternion.copy(turn); c.add(m); const l = mid.clone().applyQuaternion(turn).add(base); c.position.copy(l); debris.tear(half, 98, c, l, q); const b = debris.list.at(-1); b.v.set(l.x - at.x, 0, l.z - at.z).normalize().multiplyScalar(rnd(3, 8)); b.v.x += Math.sign(at.x || 1) * rnd(1, 6); b.v.y = rnd(7, 14); b.v.applyQuaternion(ship.getWorldQuaternion(q1)); b.v.x += vx; b.v.z += vz; b.rate = rnd(3, 8); }
}
