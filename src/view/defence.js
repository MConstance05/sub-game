// The missile defence launcher that rises out of the deck: a long housing with 21 cells, open at both ends so that the blast of a missile goes out at the
// back, held between two tall arms on a turntable that stands on coiled springs. It looks along -z, and stands on y = 0. In metres.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CELLAT, DEFENCE } from '../sim/ports.js';

const V3 = THREE.Vector3, M4 = THREE.Matrix4, E = new THREE.Euler(), Q = new THREE.Quaternion(), HALF = Math.PI / 2;
export const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new M4().compose(new V3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), new V3(sx, sy, sz));
const PALE = 0xa09f95, ARM = 0x8c918f, HATCH = 0x757c7c, REAR = 0xb0a797, DARK = 0x1b1e20, WELL = 0x4a5051, IRON = 0x63686a, STEEL = 0xa3a7a6, RUBBER = 0x111314, RIB = 0x83877f, BASE = 0x5a605c;
// roughness and metalness of each, from 0 to 255
export const PAINTED = [150, 20], MATT = [215, 10], METAL = [95, 190], BLACK = [235, 0];

// Collects pieces into one mesh with a colour and a paint for every corner, as the paint of the hull wants them (hull.js)
export function forge() {
  const parts = [], c = new THREE.Color();
  const f = {
    add(geo, color, m, paint = PAINTED) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); if (m) g.applyMatrix4(m);
      const n = g.attributes.position.count, col = new Uint8Array(n * 3), p = new Uint8Array(n * 4); c.set(color); const rgb = [c.r, c.g, c.b].map((v) => Math.round(v * 255)); for (let i = 0; i < n; i++) { col.set(rgb, i * 3); p[i * 4] = paint[0]; p[i * 4 + 1] = paint[1]; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3, true)); g.setAttribute('_paint', new THREE.BufferAttribute(p, 4)); parts.push(g); return f;
    },
    done: () => mergeGeometries(parts),
  };
  return f;
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), rod = (r, l, n = 10) => new THREE.CylinderGeometry(r, r, l, n), shape = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
// A plate of any outline, flat on the xy plane with its face towards +z, its edges bevelled
export const plate = (s, thick, edge = 0.008, n = 1) => new THREE.ExtrudeGeometry(s, { depth: Math.max(0.0001, thick - edge), bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: n, steps: 1, curveSegments: 6 });
// A box with its edges taken off
export function block(w, h, d, e = 0.02) { return new THREE.ExtrudeGeometry(shape([[-w / 2 + e, -h / 2 + e], [w / 2 - e, -h / 2 + e], [w / 2 - e, h / 2 - e], [-w / 2 + e, h / 2 - e]]), { depth: d - 2 * e, bevelThickness: e, bevelSize: e, bevelSegments: 1, steps: 1 }).translate(0, 0, -d / 2 + e); }
export function rounded(w, h, r) { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s; }
export const wire = (pts, r, n = 24, k = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p))), n, r, k);
// A handle of bent rod, standing out along +z
export const grip = (w, out, r = 0.011) => mergeGeometries([rod(r, w, 7).rotateZ(HALF).translate(0, 0, out), rod(r, out, 7).rotateX(HALF).translate(-w / 2, 0, out / 2), rod(r, out, 7).rotateX(HALF).translate(w / 2, 0, out / 2)]);

// ---- the housing --------------------------------------------------------------------
// The outline of the housing at one place along it: chamfered below, with long sloping shoulders, and between z1 and z2 let in at the sides
const W = 0.645, LOW = -0.68, FRONT = -1.62, BACK = 1.4, INNER = 0.5, GRID = [-0.93, 0.88], BAND = [-0.5, 0.31];
function outline(top, side = W, low = LOW) { return [[0.5, low], [W, low + 0.13], [W, BAND[0]], [side, BAND[0]], [side, BAND[1]], [W, BAND[1]], [W, 0.36], [0.4, top]]; }
// Takes the corners off, so that an edge catches the light
function soften(half, r) {
  const all = [...half, ...half.map(([x, y]) => [-x, y]).reverse()], out = [];
  for (let i = 0; i < all.length; i++) { const p = all[i], a = all[(i + all.length - 1) % all.length], b = all[(i + 1) % all.length]; for (const q of [a, b]) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, k = Math.min(r, d * 0.45) / d; out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); } }
  return out;
}
// A skin over outlines one behind the other
function loft(rings) {
  const pos = []; for (let i = 0; i + 1 < rings.length; i++) { const [z0, a] = rings[i], [z1, b] = rings[i + 1], n = a.length; for (let k = 0; k < n; k++) { const q = (k + 1) % n, A = [...a[k], z0], B = [...a[q], z0], C = [...b[q], z1], D = [...b[k], z1]; pos.push(...A, ...B, ...C, ...A, ...C, ...D); } }
  const keep = [], u = new V3(), v = new V3(); for (let i = 0; i < pos.length; i += 9) { u.set(pos[i + 3] - pos[i], pos[i + 4] - pos[i + 1], pos[i + 5] - pos[i + 2]); v.set(pos[i + 6] - pos[i], pos[i + 7] - pos[i + 1], pos[i + 8] - pos[i + 2]); if (u.cross(v).length() > 1e-7) keep.push(...pos.slice(i, i + 9)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); g.computeVertexNormals(); return g;
}
const R = 0.103;
function face(top, r = 0.03) { const s = shape(soften(outline(top), r)); for (const [x, y] of CELLAT) { const h = new THREE.Path(); h.absarc(x, y, R, 0, Math.PI * 2, true); s.holes.push(h); } return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 9 }); }

function housing() {
  const f = forge(), S = (top, side, low) => soften(outline(top, side, low), 0.022), T0 = 0.665, T1 = 0.7, T2 = 0.735;
  // From the muzzle end to the back: a collar, a ramp down to the long middle with its sides let in, another ramp, and the rear collar
  f.add(loft([[FRONT + 0.03, S(T2 - 0.012)], [FRONT + 0.05, S(T2)], [-1.02, S(T2)], [GRID[0], S(T1)], [GRID[0], S(T1, INNER)], [GRID[1], S(T1, INNER)], [GRID[1], S(T1)], [1.02, S(T0)], [BACK - 0.05, S(T0)], [BACK - 0.03, S(T0 - 0.012)]]), PALE);
  f.add(face(T2 - 0.02), PALE, at(0, 0, FRONT)); f.add(face(T0 - 0.02), REAR, at(0, 0, BACK - 0.03));
  // The cells: dark tubes open at both ends
  const bore = new THREE.CylinderGeometry(R, R, 1, 16, 1, true).rotateX(HALF).scale(-1, 1, 1); bore.computeVertexNormals(); const plug = new THREE.CircleGeometry(R, 16);
  for (const [x, y] of CELLAT) { f.add(bore, 0x24282a, at(x, y, FRONT + 0.27, 0, 0, 0, 1, 1, 0.5), BLACK); f.add(bore, 0x24282a, at(x, y, BACK - 0.27, 0, 0, 0, 1, 1, 0.5), BLACK); f.add(plug, 0x050606, at(x, y, FRONT + 0.5, 0, Math.PI), BLACK); f.add(plug, 0x050606, at(x, y, BACK - 0.5), BLACK); }
  const rivet = new THREE.CylinderGeometry(0.009, 0.011, 0.012, 6).rotateX(HALF);
  for (const [z, s, top] of [[BACK, 1, T0], [FRONT, -1, T2]]) { const ring = soften(outline(top - 0.055).map(([x, y]) => [x * 0.93, y * 0.955]), 0.02), n = ring.length; for (let i = 1; i < n; i += 2) { const a = ring[i], b = ring[(i + 1) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(d / 0.16)); for (let k = 0; k < m; k++) f.add(rivet, s > 0 ? 0x8f877a : 0x7d817e, at(a[0] + ((b[0] - a[0]) * (k + 0.5)) / m, a[1] + ((b[1] - a[1]) * (k + 0.5)) / m, z)); } }
  for (const s of [1, -1]) {
    // The open grid along each side: thin shelves one above the other and uprights between them, over dark panels
    const len = GRID[1] - GRID[0], mid = (GRID[0] + GRID[1]) / 2, high = BAND[1] - BAND[0], x = s * INNER;
    f.add(box(0.006, high - 0.02, len - 0.02), WELL, at(x + s * 0.004, (BAND[0] + BAND[1]) / 2, mid), MATT);
    for (let i = 0; i <= 5; i++) { const y = BAND[0] + 0.008 + ((high - 0.016) * i) / 5; f.add(box(W - INNER + 0.012, 0.013, len), RIB, at(s * (INNER + (W - INNER) / 2), y, mid)); f.add(box(0.01, 0.02, len), RIB, at(s * (W + 0.002), y, mid)); }
    for (let i = 0; i <= 8; i++) { const z = GRID[0] + 0.01 + ((len - 0.02) * i) / 8; f.add(box(W - INNER, high, 0.013), RIB, at(s * (INNER + (W - INNER) / 2), (BAND[0] + BAND[1]) / 2, z)); f.add(box(0.01, high, 0.018), RIB, at(s * (W + 0.001), (BAND[0] + BAND[1]) / 2, z)); }
    for (let i = 0; i < 8; i++) for (const k of [0, 2, 4]) f.add(rivet, STEEL, at(s * (W + 0.01), BAND[0] + 0.008 + ((high - 0.016) * (k + (i % 2))) / 5, GRID[0] + 0.01 + ((len - 0.02) * (i + 0.5)) / 8, 0, HALF), METAL);
    for (const [y, z] of [[-0.28, 0.62], [0.13, -0.72]]) { f.add(block(0.05, 0.07, 0.12, 0.01), IRON, at(s * (W - 0.01), y, z)); f.add(rod(0.012, 0.16, 7).rotateX(HALF), STEEL, at(s * (W + 0.03), y, z), METAL); }
    // Catches at the edges of both ends, with a dark bracket behind each, and eyes to lift it by
    for (const [y, z] of [[0.27, BACK - 0.05], [-0.42, BACK - 0.05], [0.27, FRONT + 0.06], [-0.42, FRONT + 0.06]]) { const q = z > 0 ? 1 : -1; f.add(block(0.045, 0.075, 0.1, 0.01), 0x7b807f, at(s * (W + 0.018), y, z - q * 0.03)); f.add(rod(0.016, 0.1, 8), STEEL, at(s * (W + 0.045), y, z), METAL); f.add(box(0.012, 0.03, 0.1), IRON, at(s * (W + 0.03), y - 0.055, z - q * 0.07)); f.add(grip(0.07, 0.04, 0.008), STEEL, at(s * W, y + 0.02, z - q * 0.17, HALF, s * HALF, 0), METAL); }
    for (const z of [-1.3, 1.18]) { f.add(new THREE.TorusGeometry(0.035, 0.009, 6, 12), STEEL, at(s * 0.47, z < 0 ? 0.71 : 0.65, z, 0, 0, s * -0.9), METAL); f.add(block(0.07, 0.014, 0.07, 0.004), IRON, at(s * 0.485, z < 0 ? 0.665 : 0.61, z, 0, 0, s * -0.97)); }
    // The seams of its plates
    for (const z of [-1.32, 1.12]) f.add(box(0.004, 0.72, 0.008), 0x5d6160, at(s * (W + 0.001), -0.09, z), MATT);
    f.add(plate(rounded(0.2, 0.11, 0.015), 0.012, 0.004), 0x92958f, at(s * W, -0.12, -1.18, 0, s * HALF)); f.add(plate(rounded(0.14, 0.05, 0.006), 0.006, 0.002), 0xb9b04e, at(s * W, 0.06, 1.2, 0, s * HALF));
    // The hub on either side, where the arm holds it
    f.add(rod(0.2, 0.09, 28).rotateZ(HALF), IRON, at(s * (W + 0.02), 0, 0)); f.add(rod(0.13, 0.14, 24).rotateZ(HALF), STEEL, at(s * (W + 0.03), 0, 0), METAL);
  }
  for (const z of [-0.35, 0.35]) f.add(box(0.78, 0.008, 0.022), 0x8b8f8a, at(0, 0.702, z), MATT);
  f.add(plate(rounded(0.42, 0.3, 0.03), 0.014, 0.005), 0x969993, at(0, 0.7, 0.02, -HALF)); for (const x of [-0.17, 0.17]) for (const z of [-0.09, 0.13]) f.add(rod(0.011, 0.012, 6), STEEL, at(x, 0.717, z), METAL);
  // Below: the long electronics box under the muzzle end, cut away to the front, its conduit, and a smaller one at the back
  const low = new THREE.ExtrudeGeometry(shape([[-1.5, -0.03], [-0.42, -0.03], [-0.42, -0.21], [-1.0, -0.23], [-1.36, -0.17], [-1.5, -0.09]]), { depth: 0.6, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, steps: 1 }).rotateY(-HALF).translate(0.3, 0, 0);
  f.add(low, IRON, at(0, LOW, 0)); f.add(box(0.66, 0.02, 1.02), 0x7d8281, at(0, LOW - 0.012, -0.93)); for (const s of [1, -1]) { f.add(rod(0.022, 0.85, 8).rotateX(HALF), 0x3a3e40, at(s * 0.34, LOW - 0.09, -0.86)); for (const z of [-1.2, -0.85, -0.5]) f.add(block(0.05, 0.075, 0.05, 0.008), 0x50565a, at(s * 0.335, LOW - 0.09, z)); f.add(plate(rounded(0.32, 0.1, 0.012), 0.01, 0.003), 0x767b7a, at(s * 0.305, LOW - 0.13, -0.72, 0, s * HALF)); }
  f.add(block(0.5, 0.2, 0.34, 0.02), IRON, at(0, LOW - 0.09, 0.66)); f.add(block(0.22, 0.1, 0.12, 0.012), 0x3d4244, at(0.1, LOW - 0.2, 0.7));
  // Loose cables: from the back down to the box below it, in loops
  for (const [x, b, r] of [[0.5, 0.36, 0.013], [0.42, 0.26, 0.01], [-0.5, 0.3, 0.012]]) f.add(wire([[x, -0.5, BACK + 0.005], [x, -0.52, BACK + 0.06], [x * 0.95, LOW - 0.1, BACK + 0.05], [x * 0.8, LOW - b, BACK - 0.25], [x * 0.55, LOW - b * 0.8, 1.0], [x * 0.4, LOW - 0.12, 0.8]], r, 30), RUBBER, null, BLACK);
  for (const x of [0.5, -0.5]) f.add(rod(0.03, 0.035, 10).rotateX(HALF), 0x8a7f62, at(x, -0.5, BACK + 0.012), METAL);
  return f.done();
}
// The cover over a cell, for both ends at once: a thin disc in a ring
function cover() {
  const f = forge(), r = R - 0.002, disc = (z, s, tone, rim) => { f.add(new THREE.CylinderGeometry(r - 0.012, r - 0.007, 0.008, 22).rotateX(s * HALF), tone, at(0, 0, z + s * 0.004)); f.add(new THREE.TorusGeometry(r - 0.004, 0.006, 5, 22), rim, at(0, 0, z + s * 0.001)); };
  disc(FRONT + 0.006, -1, 0x9b9a90, 0x8f8f86); disc(BACK - 0.006, 1, 0xaea595, 0xa39a8a); return f.done();
}

// ---- the arms and the table they stand on ---------------------------------------------------
const TABLE = 0.44, PIN = DEFENCE.pin;
function turning() {
  const f = forge(), H = PIN - TABLE + 0.42, base = TABLE;
  // The table: a thick ring with a lip, and bolts all round
  f.add(new THREE.LatheGeometry([[0, 0.38], [1.0, 0.38], [1.02, 0.36], [1.02, 0.3], [1.06, 0.29], [1.06, 0.25], [0.6, 0.25]].reverse().map(([x, y]) => new THREE.Vector2(x, y)), 48), ARM); f.add(rod(0.94, 0.05, 48), 0x969a97, at(0, 0.4, 0));
  for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; f.add(rod(0.018, 0.03, 6), STEEL, at(Math.sin(a) * 0.98, 0.392, Math.cos(a) * 0.98), METAL); }
  // The dark column between the arms, its machinery and the pipe that tilts the housing
  f.add(new THREE.CylinderGeometry(0.42, 0.62, 0.5, 4, 1).rotateY(Math.PI / 4), DARK, at(0, base + 0.22, 0.05), MATT); f.add(block(0.6, 0.16, 0.5, 0.03), 0x24282a, at(0, base + 0.5, 0.0), MATT); f.add(block(0.34, 0.24, 0.24, 0.02), 0x2c3133, at(0.1, base + 0.12, -0.5)); f.add(rod(0.1, 0.4, 16).rotateZ(HALF), 0x33383a, at(-0.12, base + 0.12, 0.56)); f.add(rod(0.035, 0.62, 10), 0x2a2e30, at(-0.33, base + 0.3, -0.42, -0.35)); f.add(rod(0.02, 0.4, 10), STEEL, at(-0.33, base + 0.58, -0.52, -0.35), METAL);
  for (const s of [1, -1]) {
    // One arm: straight sides below, drawn in towards the top, with broad chamfers down both edges of its outer face
    const side = [[-0.5, 0], [0.5, 0], [0.5, 0.74], [0.3, H], [-0.3, H], [-0.5, 0.74]], c = 0.1, big = shape(side), small = side.map(([x, y]) => [x * 0.8, y < 0.01 ? 0 : y > 1 ? y - 0.07 : y]), X0 = W + 0.075, X1 = X0 + 0.24, X2 = X1 + c;
    const slab = new THREE.ExtrudeGeometry(big, { depth: X1 - X0, bevelThickness: 0.012, bevelSize: 0.012, bevelOffset: -0.012, bevelSegments: 1, steps: 1 }), skin = loft([[X1, side], [X2 - 0.012, small], [X2, small.map(([x, y]) => [x * 0.985, y])]]), lid = new THREE.ShapeGeometry(shape(small.map(([x, y]) => [x * 0.985, y]))).translate(0, 0, X2);
    const M = at(0, base, 0, 0, s * HALF); // its face turned outwards
    f.add(slab, ARM, M.clone().multiply(at(0, 0, X0))); f.add(skin, ARM, M); f.add(lid, ARM, M);
    const on = (x, y, z = X2, rx = 0, ry = 0, rz = 0) => M.clone().multiply(at(x, y, z, rx, ry, rz));
    // Four covers one above the other, each on a dark seal, held by bolts, with a handle
    for (const [y, w, h, turn] of [[H - 0.31, 0.44, 0.34, 1], [H - 0.74, 0.4, 0.42, 0], [0.66, 0.4, 0.34, 1], [0.22, 0.4, 0.38, 1]]) {
      f.add(plate(rounded(w + 0.03, h + 0.03, 0.05), 0.012, 0.004), 0x3c4143, on(0, y), MATT); f.add(plate(rounded(w, h, 0.045), 0.034, 0.008), HATCH, on(0, y)); f.add(grip(turn ? 0.17 : 0.2, 0.05), STEEL, on(turn ? w * 0.24 : 0, y, X2 + 0.03, 0, 0, turn ? HALF : 0), METAL);
      const nut = rod(0.011, 0.014, 6).rotateX(HALF); for (let i = 0; i < 4; i++) for (const q of [-1, 1]) { f.add(nut, STEEL, on(-w / 2 + 0.05 + (i * (w - 0.1)) / 3, y + q * (h / 2 - 0.028), X2 + 0.037), METAL); if (i < 3) f.add(nut, STEEL, on(q * (w / 2 - 0.028), y - h / 2 + 0.09 + (i * (h - 0.18)) / 2, X2 + 0.037), METAL); }
    }
    // Brackets and rungs up the edges, the guard over the top, feet
    for (const q of [-1, 1]) {
      f.add(grip(0.2, 0.09, 0.013), IRON, on(q * 0.405, 1.36, X1 + 0.03, 0, q * 0.9)); f.add(grip(0.2, 0.09, 0.013), IRON, on(q * 0.49, 0.1, X1 + 0.02, 0, q * 0.8)); f.add(block(0.08, 0.09, 0.07, 0.01), IRON, on(q * 0.5, 0.74, X1 + 0.02)); f.add(rod(0.022, 0.12, 8).rotateX(HALF), STEEL, on(q * 0.5, 0.74, X1 + 0.05), METAL);
      f.add(new THREE.ExtrudeGeometry(shape([[0, 0], [0.24, 0], [0.2, 0.05], [0, 0.42]]), { depth: 0.03, bevelEnabled: false }), ARM, on(q * 0.5, 0, X0 + 0.12 + (q < 0 ? 0.03 : 0), 0, q < 0 ? Math.PI : 0)); f.add(block(0.09, 0.12, 0.09, 0.012), 0x7a807f, on(q * 0.37, 0.07, X2 + 0.02)); f.add(rod(0.024, 0.09, 8), STEEL, on(q * 0.37, 0.16, X2 + 0.02), METAL);
      f.add(block(0.06, 0.05, 0.05, 0.008), IRON, on(q * 0.3, 1.02, X2 - 0.03)); f.add(rod(0.02, 0.05, 8).rotateX(HALF), 0x2a2e30, on(q * 0.3, 1.02, X2 + 0.01));
    }
    f.add(block(0.62, 0.035, 0.36, 0.012), 0x969a97, on(0, H + 0.004, X0 + 0.13)); f.add(new THREE.ExtrudeGeometry(shape([[-0.2, 0], [0.2, 0], [0.14, 0.08], [-0.1, 0.11]]), { depth: 0.05, bevelEnabled: false }), 0x7c8180, on(0.02, H + 0.02, X0 + 0.06)); f.add(plate(rounded(0.09, 0.035, 0.004), 0.006, 0.002), 0xc9b43a, on(0.24, H - 0.68, X2));
  }
  // Cables from the arm's foot over the edge of the table
  for (const [x, z, r] of [[0.95, 0.42, 0.014], [0.9, 0.5, 0.011], [-0.95, 0.44, 0.013]]) f.add(wire([[x, base + 0.5, z - 0.02], [x * 1.02, base + 0.42, z + 0.12], [x * 0.96, base + 0.12, z + 0.2], [x * 0.8, base + 0.01, z + 0.24], [x * 0.5, base + 0.02, z + 0.2], [x * 0.3, base + 0.06, z + 0.1]], r, 26), RUBBER, null, BLACK);
  return f.done();
}
// What stays as it is: the base under the table on its coiled springs, two at each corner of all four sides, and a box with cables
class Coil extends THREE.Curve { constructor(r, len, n) { super(); Object.assign(this, { r, len, n }); } getPoint(t, out = new V3()) { const a = t * this.n * Math.PI * 2; return out.set((t - 0.5) * this.len, Math.cos(a) * this.r, Math.sin(a) * this.r); } }
function standing() {
  const f = forge(), oct = shape([[-1.12, -0.6], [-0.6, -1.12], [0.6, -1.12], [1.12, -0.6], [1.12, 0.6], [0.6, 1.12], [-0.6, 1.12], [-1.12, 0.6]]), spring = new THREE.TubeGeometry(new Coil(0.062, 0.44, 9), 9 * 9, 0.0135, 5), core = rod(0.03, 0.46, 8).rotateZ(HALF);
  f.add(plate(oct, 0.14, 0.02), BASE, at(0, 0.115, 0, -HALF)); f.add(new THREE.CylinderGeometry(1.04, 1.07, 0.05, 48), 0x6b716d, at(0, 0.255, 0)); f.add(plate(oct, 0.03, 0.006), 0x4e5355, at(0, 0, 0, -HALF, 0, 0, 1.03, 1.03, 1), MATT);
  for (let k = 0; k < 4; k++) for (const q of [-1, 1]) {
    const M = new M4().makeRotationY(k * HALF), put = (g, c, x, y, z, p, ...r) => f.add(g, c, M.clone().multiply(at(x, y, z, ...r)), p); put(spring, STEEL, q * 0.78, 0.09, 1.2, METAL); put(core, 0x2b2f31, q * 0.78, 0.09, 1.2, MATT);
    for (const e of [-1, 1]) put(block(0.035, 0.17, 0.15, 0.008), IRON, q * 0.78 + e * 0.235, 0.09, 1.2); put(block(0.56, 0.03, 0.2, 0.008), BASE, q * 0.78, 0.19, 1.16); for (const e of [0.56, 0.67, 0.78, 0.89, 1.0]) put(block(0.055, 0.05, 0.15, 0.008), 0x666c68, q * e, 0.225, 1.13); put(block(0.2, 0.07, 0.12, 0.012), 0x4f5552, q * 0.36, 0.28, 1.02); put(rod(0.018, 0.05, 6), STEEL, q * 0.36, 0.32, 1.02, METAL);
    put(rod(0.016, 0.04, 6), STEEL, q * 0.7, 0.215, 1.22, METAL); put(rod(0.016, 0.04, 6), STEEL, q * 0.86, 0.215, 1.22, METAL);
  }
  for (const s of [1, -1]) { f.add(block(0.2, 0.15, 0.3, 0.015), 0x6d7372, at(s * 1.32, 0.075, 1.55)); f.add(rod(0.05, 0.3, 14).rotateX(HALF), 0x858a87, at(s * 1.05, 0.06, 1.66)); f.add(rod(0.06, 0.03, 14).rotateX(HALF), IRON, at(s * 1.05, 0.06, 1.5)); }
  for (const [x, w, r] of [[1.28, 0.2, 0.013], [1.34, 0.3, 0.011], [-1.3, 0.24, 0.013]]) f.add(wire([[x, 0.12, 1.42], [x, 0.16, 1.32], [x * 0.96, 0.02, 1.3 - w * 0.2], [x * 0.75, 0.02, 1.36 + w * 0.3], [x * 0.5, 0.03, 1.4], [x * 0.35, 0.14, 1.14]], r, 26), RUBBER, null, BLACK);
  return f.done();
}

let made;
// Base, a part that turns about y with the arms, and a part in it that tilts about x. `spent`: so many cells are empty
export function createDefence(mat) {
  made ??= { standing: standing(), turning: turning(), housing: housing(), cover: cover() };
  const g = new THREE.Group(), turn = new THREE.Group(), tilt = new THREE.Group(), covers = new THREE.InstancedMesh(made.cover, mat, CELLAT.length), m = new M4(); covers.frustumCulled = false; let gone = -1;
  g.add(new THREE.Mesh(made.standing, mat), turn); turn.add(new THREE.Mesh(made.turning, mat), tilt); tilt.add(new THREE.Mesh(made.housing, mat), covers); tilt.position.y = PIN;
  g.userData = { point(yaw, el, kick) { turn.rotation.y = -yaw; tilt.rotation.x = el; tilt.position.z = kick; }, spent(n) { if (n === gone) return; gone = n; CELLAT.forEach(([x, y], i) => covers.setMatrixAt(i, i < n ? m.makeScale(0, 0, 0) : m.makeTranslation(x, y, 0))); covers.instanceMatrix.needsUpdate = true; }, 
    mouth(n, p, way) { tilt.updateWorldMatrix(true, false); const [x, y] = CELLAT[n % CELLAT.length]; p.set(x, y, FRONT).applyMatrix4(tilt.matrixWorld); way.set(0, 0, -1).transformDirection(tilt.matrixWorld); return true; },
    tail(n, p) { const [x, y] = CELLAT[n % CELLAT.length]; return p.set(x, y, BACK).applyMatrix4(tilt.matrixWorld); }, dispose: () => covers.dispose() };
  g.userData.spent(0); return g;
}
