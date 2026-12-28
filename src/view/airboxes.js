// The launcher of the anti-air missiles: two boxes of six square cells on either side of a round column, on a turntable. Every cell is open right through, with rails that
// carry a missile with folded fins, a pressed cover on a hinge in front, and a thin one behind that the blast of the motor breaks. It looks along -z, and stands on y = 0. In metres.
import * as THREE from 'three';
import { AIRAT, AIRBOX } from '../sim/ports.js';
import { forge, at, box, rod, shape, plate, block, rounded, wire, grip, PAINTED, MATT, METAL, BLACK } from './defence.js';
import { createRounds, ROUND } from './missiles.js';

const V3 = THREE.Vector3, M4 = THREE.Matrix4, HALF = Math.PI / 2, UP = -HALF, TAU = Math.PI * 2, smooth = (k) => ((k = Math.min(1, Math.max(0, k))), k * k * (3 - 2 * k));
const lathe = (pts, n = 40) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n), GLASS = [22, 60], SHINY = [70, 215];
const TONE = 0x8a9395, PALE = 0x98a1a2, FRAME = 0x747e80, MID = 0x687173, DEEP = 0x4c5557, IRON = 0x596063, STEEL = 0xa3a7a6, RUBBER = 0x111314, YELLOW = 0xc9a632, ORANGE = 0xb4551c, SEAL = 0x24292b;
const PIN = AIRBOX.pin, X = 1.015, W = 0.98, H = 1.46, F = -1.94, B = 1.7, CELL = 0.205, MOUTH = -AIRBOX.reach, REST = -2.0 + ROUND.long / 2; // CELL: half as wide as the opening of a cell. REST: where the middle of a missile lies

const around = (n, r, put, from = 0) => { for (let i = 0; i < n; i++) { const a = from + (i / n) * TAU; put(Math.sin(a) * r, Math.cos(a) * r, a); } };
const quad = (a, b, c, d) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, a, c, d].flat(), 3)); g.computeVertexNormals(); return g; };
const pane = (w, h, d, n = 10) => new THREE.BoxGeometry(w, h, d, w > 0.3 ? 4 : 1, h > 0.3 ? 5 : 1, d > 0.3 ? n : 1);
// Bolts that stand out along x (s says which way), on a round washer
const boltX = (f, s, x, y, z, r = 0.01) => { f.add(rod(r * 1.6, 0.005, 8).rotateZ(HALF), IRON, at(x, y, z)); f.add(rod(r, 0.012, 6).rotateZ(HALF), STEEL, at(x + s * 0.006, y, z), METAL); };
const boltZ = (f, s, x, y, z, r = 0.008) => f.add(rod(r, 0.01, 6).rotateX(HALF), STEEL, at(x, y, z + s * 0.004), METAL);
// Light does not reach everywhere, and nothing at sea stays clean: every corner of a mesh gets darker or lighter by `k(x, y, z, normal)`
function shade(g, k) {
  const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, v = new V3(), u = new V3(); for (let i = 0; i < p.count; i++) { const q = k(v.fromBufferAttribute(p, i), u.fromBufferAttribute(n, i)); c.setXYZ(i, Math.min(1, c.getX(i) * q), Math.min(1, c.getY(i) * q), Math.min(1, c.getZ(i) * q)); } return g;
}
const wave = (x, y, z) => Math.sin(x * 5.1 + y * 3.3) * Math.sin(y * 4.7 - z * 2.9 + 1.3) * Math.sin(z * 3.7 + x * 2.1 + 0.6); // from -1 to 1, in blotches of half a metre
// A cover held by bolts on a dark seal. s: which side of the box it is on
function hatch(f, fine, s, x, y, z, w, h, tone = PALE, handle = true) {
  f.add(plate(rounded(w + 0.03, h + 0.03, 0.035), 0.008, 0.003), SEAL, at(x, y, z, 0, s * HALF), MATT); f.add(plate(rounded(w, h, 0.03), 0.022, 0.007, 2), tone, at(x, y, z, 0, s * HALF)); f.add(plate(rounded(w - 0.1, h - 0.1, 0.02), 0.028, 0.005), tone, at(x, y, z, 0, s * HALF));
  const across = Math.max(2, Math.round(w / 0.13)), high = Math.max(2, Math.round(h / 0.13)); for (let i = 0; i <= across; i++) for (const q of [-1, 1]) boltX(fine, s, x + s * 0.022, y + q * (h / 2 - 0.024), z - w / 2 + 0.03 + ((w - 0.06) * i) / across, 0.007); for (let i = 1; i < high; i++) for (const q of [-1, 1]) boltX(fine, s, x + s * 0.022, y - h / 2 + (h * i) / high, z + q * (w / 2 - 0.024), 0.007);
  if (handle) for (const q of w > 0.45 ? [-1, 1] : [0]) fine.add(grip(0.11, 0.04, 0.008), STEEL, at(x + s * 0.026, y, z + q * w * 0.3, 0, s * HALF, HALF), METAL);
}
// A round hollow with a bar across it that locks a missile on its rail
function lock(f, fine, s, x, y, z) {
  f.add(plate(rounded(0.2, 0.2, 0.02), 0.014, 0.005), PALE, at(x, y, z, 0, s * HALF)); f.add(new THREE.TorusGeometry(0.066, 0.009, 6, 24).rotateY(HALF), FRAME, at(x + s * 0.015, y, z)); f.add(rod(0.06, 0.004, 24).rotateZ(HALF), 0x15191b, at(x + s * 0.014, y, z), MATT); f.add(rod(0.022, 0.03, 12).rotateZ(HALF), STEEL, at(x + s * 0.018, y, z), METAL); f.add(block(0.014, 0.11, 0.024, 0.004), STEEL, at(x + s * 0.024, y, z, s * 0.6), METAL);
  for (const a of [-1, 1]) for (const b of [-1, 1]) boltX(fine, s, x + s * 0.014, y + a * 0.082, z + b * 0.082, 0.006);
}

// ---- what stands still, and what turns ------------------------------------------------
function standing() {
  const f = forge(), fine = forge(), r = 1.02;
  f.add(lathe([[r + 0.17, 0], [r + 0.17, 0.035], [r + 0.15, 0.05], [r + 0.03, 0.055], [r + 0.02, 0.07], [r + 0.02, 0.12], [r - 0.05, 0.12]], 72), MID); f.add(lathe([[r + 0.012, 0.12], [r + 0.012, 0.128], [r - 0.06, 0.13]], 72), SEAL, null, MATT);
  around(36, r + 0.1, (x, z) => { f.add(rod(0.026, 0.008, 10), IRON, at(x, 0.057, z)); f.add(rod(0.017, 0.028, 6), STEEL, at(x, 0.072, z), METAL); });
  around(18, r + 0.075, (x, z, a) => f.add(new THREE.ExtrudeGeometry(shape([[0, 0], [0.09, 0], [0, 0.065]]), { depth: 0.014, bevelEnabled: false }).translate(-0.045, 0.052, -0.007), MID, new M4().makeRotationY(a + 0.0873 - HALF).setPosition(Math.sin(a + 0.0873) * (r + 0.075), 0, Math.cos(a + 0.0873) * (r + 0.075))));
  for (const [a, l] of [[0.62, 0.3], [2.52, 0.24], [3.86, 0.32]]) { const x = Math.sin(a) * (r + 0.07), z = Math.cos(a) * (r + 0.07), M = at(x, 0.1, z, 0, a), q = (o, g, c, m, p) => o.add(g, c, M.clone().multiply(m), p); q(f, block(l, 0.12, 0.13, 0.014), IRON, at(0, 0, 0)); q(f, block(l - 0.05, 0.014, 0.09, 0.004), DEEP, at(0, 0.064, 0)); for (const s of [-1, 1]) { q(fine, rod(0.009, 0.014, 6).rotateX(HALF), STEEL, at(s * (l / 2 - 0.03), 0.03, 0.066), METAL); q(fine, rod(0.018, 0.05, 10).rotateX(HALF), RUBBER, at(s * l * 0.2, -0.015, 0.085), BLACK); } }
  return { main: shade(f.done(), (p) => 0.9 + 0.12 * wave(p.x, p.y, p.z)), fine: fine.done() };
}

function turning() {
  const f = forge(), fine = forge(), C = 0x7b8587, C2 = 0x869092;
  // The table with the teeth of its gear, a foot that sweeps up into the column, and gussets
  f.add(lathe([[0.99, 0.125], [1.0, 0.135], [1.0, 0.2], [0.985, 0.215], [0.93, 0.22], [0.92, 0.232], [0.6, 0.232]], 72), MID); f.add(lathe([[0.7, 0.23], [0.66, 0.25], [0.56, 0.36], [0.5, 0.5], [0.47, 0.68], [0.46, 0.8], [0.46, 0.96]], 48), C); f.add(lathe([[0.485, 0.94], [0.5, 0.95], [0.5, 0.985], [0.485, 0.995], [0.46, 1.0], [0.46, 1.4], [0.5, 1.43], [0.52, 1.46], [0.52, 1.52], [0.5, 1.54], [0, 1.54]], 48), C);
  around(72, 1.004, (x, z, a) => fine.add(box(0.03, 0.05, 0.016), DEEP, at(x, 0.167, z, 0, a), METAL)); around(24, 0.955, (x, z) => fine.add(rod(0.011, 0.018, 6), STEEL, at(x, 0.228, z), METAL)); around(24, 0.492, (x, z) => { fine.add(rod(0.009, 0.05, 6), STEEL, at(x, 0.967, z), METAL); });
  around(12, 0.8, (x, z, a) => { f.add(new THREE.ExtrudeGeometry(shape([[0.44, 0.225], [0.9, 0.225], [0.9, 0.265], [0.62, 0.52], [0.46, 0.86], [0.44, 0.86]]), { depth: 0.022, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, steps: 1 }).translate(0, 0, -0.011), 0x737d7f, new M4().makeRotationY(a)); }, 0.13);
  // The table is a deck to stand on: panels with a rough tread
  around(6, 0.76, (x, z, a) => { for (let i = -2; i <= 2; i++) for (let k = -1; k <= 1; k++) fine.add(box(0.035, 0.004, 0.007), C2, new M4().makeRotationY(a).multiply(at(i * 0.07 + (k % 2) * 0.035, 0.236, 0.76 + k * 0.045, 0, i % 2 ? 0.7 : -0.7)), MATT); });
  // The head: a cast block, and the drums on either side that the axle runs in, each with a ring of bolts and a turned cap
  f.add(block(0.64, 0.5, 0.78, 0.05), C, at(0, 1.77, 0.02)); f.add(rod(0.245, 0.62, 40).rotateZ(HALF), C, at(0, PIN, 0)); f.add(rod(0.1, 1.04, 28).rotateZ(HALF), STEEL, at(0, PIN, 0), SHINY);
  for (const s of [1, -1]) {
    f.add(lathe([[0, 0.005], [0.27, 0.005], [0.28, 0.012], [0.28, 0.055], [0.265, 0.07], [0.225, 0.07], [0.215, 0.09], [0.16, 0.094], [0.15, 0.112], [0.1, 0.114]], 40).rotateZ(-s * HALF), C2, at(s * 0.3, PIN, 0)); around(16, 0.248, (a, b) => fine.add(rod(0.01, 0.018, 6).rotateZ(HALF), STEEL, at(s * 0.377, PIN + a, b), METAL)); around(8, 0.188, (a, b) => fine.add(rod(0.007, 0.012, 6).rotateZ(HALF), STEEL, at(s * 0.4, PIN + a, b), METAL));
    f.add(block(0.09, 0.13, 0.6, 0.012), C2, at(s * 0.345, 1.6, 0.02)); for (const z of [-0.2, 0, 0.2, 0.24]) boltX(fine, s, s * 0.391, 1.6, z, 0.009);
    // A ram under each drum that holds the weight of the boxes: its boot, and its hoses
    f.add(rod(0.05, 0.36, 18), DEEP, at(s * 0.41, 1.2, 0.3, 0.1)); f.add(rod(0.058, 0.04, 18), IRON, at(s * 0.41, 1.37, 0.317, 0.1)); f.add(rod(0.028, 0.16, 14), STEEL, at(s * 0.41, 1.46, 0.326, 0.1), SHINY); f.add(block(0.07, 0.07, 0.12, 0.012), IRON, at(s * 0.41, 1.02, 0.28)); f.add(block(0.08, 0.06, 0.1, 0.012), IRON, at(s * 0.4, 1.55, 0.335));
    fine.add(wire([[s * 0.41, 1.08, 0.345], [s * 0.42, 1.1, 0.42], [s * 0.36, 0.96, 0.46], [s * 0.26, 0.86, 0.45]], 0.01, 18), RUBBER, null, BLACK); fine.add(wire([[s * 0.41, 1.33, 0.36], [s * 0.43, 1.36, 0.44], [s * 0.36, 1.2, 0.5], [s * 0.24, 0.9, 0.46]], 0.01, 20), RUBBER, null, BLACK);
  }
  // The motor that tilts them, on a gearbox in front, and the arc of teeth it works on
  f.add(block(0.34, 0.3, 0.2, 0.03), MID, at(0, 1.76, -0.46)); f.add(rod(0.095, 0.24, 24).rotateX(HALF), DEEP, at(0.03, 1.78, -0.66)); for (let i = 0; i < 9; i++) f.add(rod(0.106, 0.008, 24).rotateX(HALF), IRON, at(0.03, 1.78, -0.575 - i * 0.022)); f.add(lathe([[0, 0.05], [0.06, 0.05], [0.09, 0.03], [0.1, 0]], 24).rotateX(UP), IRON, at(0.03, 1.78, -0.775)); f.add(block(0.09, 0.05, 0.1, 0.01), IRON, at(0.03, 1.895, -0.66)); fine.add(wire([[0.03, 1.92, -0.66], [0.0, 1.97, -0.62], [-0.1, 1.93, -0.5], [-0.17, 1.75, -0.44], [-0.2, 1.45, -0.46], [-0.17, 1.2, -0.46]], 0.012, 26), RUBBER, null, BLACK);
  for (const x of [-0.13, 0.13]) for (const y of [1.65, 1.87]) boltZ(fine, -1, x, y, -0.562, 0.011);
  // A door in the column behind, with its catches, a smaller one in front, and boxes for the wiring
  for (const [y, h, w, z, way] of [[1.2, 0.36, 0.3, 0.44, 1], [0.7, 0.26, 0.3, 0.475, 1], [1.16, 0.34, 0.26, -0.44, -1]]) {
    const M = at(0, y, z, 0, way > 0 ? 0 : Math.PI), q = (o, g, c, m, p) => o.add(g, c, M.clone().multiply(m), p); q(f, block(w + 0.05, h + 0.05, 0.07, 0.008), C, at(0, 0, -0.012)); q(f, plate(rounded(w + 0.012, h + 0.012, 0.035), 0.006, 0.002), SEAL, at(0, 0, 0.022), MATT); q(f, plate(rounded(w, h, 0.03), 0.022, 0.006, 2), C2, at(0, 0, 0.024));
    for (const e of [-1, 1]) { for (const k of [-0.32, 0.32]) q(fine, block(0.05, 0.022, 0.014, 0.004), STEEL, at(e * (w / 2 - 0.004), k * h, 0.05), METAL); } q(fine, grip(0.1, 0.04, 0.008), STEEL, at(w * 0.22, 0, 0.046, 0, 0, HALF), METAL);
  }
  f.add(block(0.2, 0.26, 0.12, 0.014), C2, at(-0.4, 1.17, -0.26, 0, 0.98)); fine.add(plate(rounded(0.16, 0.2, 0.014), 0.012, 0.004), PALE, at(-0.45, 1.17, -0.293, 0, 0.98 + Math.PI)); f.add(rod(0.055, 0.3, 18), DEEP, at(0.42, 1.2, -0.28)); for (const y of [1.09, 1.31]) f.add(rod(0.06, 0.022, 18), IRON, at(0.42, y, -0.28)); f.add(new THREE.SphereGeometry(0.055, 18, 8, 0, TAU, 0, HALF).scale(1, 0.6, 1), DEEP, at(0.42, 1.35, -0.28));
  // Steps up the back, and hand rails
  for (const s of [1, -1]) f.add(wire([[s * 0.17, 0.24, 0.83], [s * 0.17, 0.3, 0.83], [s * 0.17, 0.9, 0.67], [s * 0.17, 0.96, 0.6], [s * 0.17, 0.98, 0.47]], 0.014, 26, 8), C2); for (let i = 0; i < 4; i++) { const y = 0.38 + i * 0.16, z = 0.83 - (y - 0.3) * 0.267; f.add(box(0.34, 0.012, 0.075), C2, at(0, y, z)); f.add(box(0.34, 0.03, 0.008), MID, at(0, y - 0.008, z + 0.037)); for (let k = -4; k <= 4; k++) fine.add(box(0.012, 0.004, 0.06), DEEP, at(k * 0.035, y + 0.008, z), MATT); }
  // Cables from the foot to the boxes, held together by clamps
  for (const [x, r, d] of [[0.27, 0.017, 0], [0.31, 0.013, 0.012], [0.235, 0.013, 0.01], [-0.27, 0.017, 0], [-0.31, 0.012, 0.012]]) f.add(wire([[x * 1.7, 0.225, 0.7], [x * 1.65, 0.3, 0.69], [x * 1.25, 0.52, 0.5 + d], [x, 0.8, 0.4 + d], [x, 1.35, 0.41 + d], [x, 1.55, 0.48 + d], [x, 1.75, 0.45 + d], [x * 1.05, 1.86, 0.36]], r, 44, 8), RUBBER, null, BLACK);
  for (const s of [1, -1]) for (const y of [0.92, 1.12, 1.3]) fine.add(block(0.12, 0.024, 0.05, 0.006), STEEL, at(s * 0.272, y, 0.405), METAL);
  return { main: shade(f.done(), (p, n) => (0.88 + 0.12 * wave(p.x, p.y, p.z)) * (0.72 + 0.28 * smooth((p.y - 0.15) / 0.5)) * (n.y < -0.5 ? 0.7 : 1)), fine: fine.done() };
}

// ---- what tilts: the two boxes and what joins them -----------------------------------------
function boxes() {
  const f = forge(), fine = forge(), inside = forge();
  // The faces at both ends: a deep frame with a square opening for every cell
  const face = (z, d) => { for (const s of [1, -1]) { const o = rounded(W, H, 0.025); for (const [x, y] of AIRAT) if (x * s > 0) { const h = new THREE.Path(), u = x - s * X, k = CELL; h.moveTo(u - k, y - k); h.lineTo(u - k, y + k); h.lineTo(u + k, y + k); h.lineTo(u + k, y - k); o.holes.push(h); } f.add(new THREE.ExtrudeGeometry(o, { depth: d - 0.016, bevelThickness: 0.008, bevelSize: 0.008, bevelOffset: -0.008, bevelSegments: 2 }), FRAME, at(s * X, 0, z)); } };
  face(F - 0.032, 0.085); face(B - 0.05, 0.085);
  for (const [x, y] of AIRAT) {
    // One cell, open from end to end: four walls, the hoops that stiffen them, the rail the missile hangs from, and two low ones that steady it
    const k = CELL, z0 = F, z1 = B - 0.02, l = z1 - z0, m = (z0 + z1) / 2, add = (g, a, b, z, c = 0x4a5051, p = MATT) => inside.add(g, c, at(x + a, y + b, z), p);
    for (let i = 0; i < 8; i++) { const a = z0 + (l * i) / 8, b = z0 + (l * (i + 1)) / 8; for (const [p, q, r, t] of [[-k, -k, k, -k], [k, -k, k, k], [k, k, -k, k], [-k, k, -k, -k]]) inside.add(quad([x + r, y + t, a], [x + p, y + q, a], [x + p, y + q, b], [x + r, y + t, b]), 0x4a5051, null, MATT); }
    for (const z of [z0 + 0.1, -1.2, -0.45, 0.3, 1.05, z1 - 0.06]) for (const [a, b, w, h] of [[k - 0.006, 0, 0.012, 2 * k], [-k + 0.006, 0, 0.012, 2 * k], [0, k - 0.006, 2 * k, 0.012], [0, -k + 0.006, 2 * k, 0.012]]) add(box(w, h, 0.035), a, b, z, 0x5a6162);
    add(box(0.05, 0.05, l - 0.3), 0, k - 0.022, m + 0.06, 0x4f5758); add(box(0.075, 0.012, l - 0.3), 0, k - 0.05, m + 0.06, 0x7b8283, METAL); for (const s of [1, -1]) { add(box(0.014, 0.055, l - 0.1).rotateZ(s * 0.785), s * (k - 0.106), -k + 0.106, m, 0x6b7374); add(box(0.012, 0.085, l - 0.1), s * (k - 0.09), -k + 0.045, m, 0x4f5758); add(box(0.06, 0.012, l - 0.1), s * (k - 0.09), -k + 0.01, m, 0x4f5758); }
  }
  const eye = (x, y, z, r = 0) => { fine.add(new THREE.TorusGeometry(0.036, 0.01, 7, 16), STEEL, at(x, y + 0.036, z, 0, r), METAL); fine.add(block(0.09, 0.014, 0.08, 0.004), IRON, at(x, y + 0.004, z)); };
  for (const s of [1, -1]) {
    const L = B - F - 0.02, m = (F + B) / 2, O = s * (X + W / 2), I = s * (X - W / 2), T = H / 2;
    // The skin, with its corner angles and flanges, and belts round it with their rivets
    for (const [x, y, w, h] of [[W / 2 - 0.011, 0, 0.016, H - 0.03], [-W / 2 + 0.011, 0, 0.016, H - 0.03], [0, T - 0.011, W - 0.03, 0.016], [0, -T + 0.011, W - 0.03, 0.016]]) f.add(pane(w, h, L), TONE, at(s * X + x, y, m));
    for (const a of [-1, 1]) for (const b of [-1, 1]) { f.add(block(0.012, 0.075, L, 0.004), FRAME, at(s * X + a * (W / 2 + 0.002), b * (T - 0.036), m)); f.add(block(0.075, 0.012, L, 0.004), FRAME, at(s * X + a * (W / 2 - 0.036), b * (T + 0.002), m)); for (let i = 0; i < 26; i++) fine.add(rod(0.006, 0.006, 6).rotateZ(HALF), PALE, at(s * X + a * (W / 2 + 0.01), b * (T - 0.04), F + 0.1 + i * 0.138)); if (b > 0) for (let i = 0; i < 26; i++) fine.add(rod(0.006, 0.006, 6), PALE, at(s * X + a * (W / 2 - 0.04), T + 0.01, F + 0.1 + i * 0.138)); }
    for (const z of [-1.56, -0.66, 0.66, 1.36]) { for (const q of [1, -1]) { f.add(block(0.03, H + 0.04, 0.07, 0.007), FRAME, at(s * X + q * (W / 2 + 0.004), 0, z)); f.add(block(W + 0.04, 0.03, 0.07, 0.007), FRAME, at(s * X, q * (T + 0.004), z)); } for (let i = 0; i < 9; i++) fine.add(rod(0.008, 0.008, 6).rotateZ(HALF), STEEL, at(O + s * 0.022, -0.6 + i * 0.15, z), METAL); }
    for (const y of [-0.235, 0.235]) for (const x of [O, I]) f.add(box(0.012, 0.014, L - 0.1), FRAME, at(x, y, m)); // the seams between the rows
    // Outer side: hatches to the wiring, three locks forward and three aft, a duct down the wall, louvres, and pipes along the foot
    hatch(f, fine, s, O, 0.0, 0.0, 0.86, 0.38); hatch(f, fine, s, O, 0.48, 0.18, 0.5, 0.36); hatch(f, fine, s, O, -0.47, 0.26, 0.42, 0.34); for (const r of [-0.47, 0, 0.47]) { lock(f, fine, s, O, r, -1.1); lock(f, fine, s, O, r, 1.0); }
    f.add(block(0.055, 1.0, 0.13, 0.012), PALE, at(O + s * 0.014, 0.2, -0.86 + 0.02)); f.add(block(0.075, 0.12, 0.17, 0.012), PALE, at(O + s * 0.014, -0.34, -0.84)); for (const y of [0.6, 0.3, 0.0, -0.2]) for (const z of [-0.915, -0.765]) boltX(fine, s, O + s * 0.012, y, z, 0.007);
    f.add(plate(rounded(0.4, 0.3, 0.02), 0.012, 0.004), FRAME, at(O, 0.48, -0.38, 0, s * HALF)); f.add(plate(rounded(0.34, 0.24, 0.01), 0.014, 0.002), 0x101314, at(O, 0.48, -0.38, 0, s * HALF), MATT); for (let i = 0; i < 7; i++) f.add(box(0.026, 0.005, 0.34), PALE, at(O + s * 0.022, 0.385 + i * 0.032, -0.38, 0, 0, -s * 0.65));
    f.add(plate(rounded(0.44, 0.34, 0.02), 0.012, 0.004), PALE, at(O, -0.47, -0.36, 0, s * HALF)); for (const [y, z] of [[-0.4, -0.48], [-0.4, -0.36], [-0.4, -0.24], [-0.54, -0.42], [-0.54, -0.3]]) { fine.add(rod(0.03, 0.03, 16).rotateZ(HALF), IRON, at(O + s * 0.022, y, z)); fine.add(rod(0.022, 0.05, 12).rotateZ(HALF), STEEL, at(O + s * 0.026, y, z), METAL); }
    fine.add(wire([[O + s * 0.045, -0.4, -0.48], [O + s * 0.072, -0.42, -0.5], [O + s * 0.06, -0.56, -0.62], [O + s * 0.045, -0.655, -0.8], [O + s * 0.045, -0.66, -1.3]], 0.013, 28), RUBBER, null, BLACK); fine.add(wire([[O + s * 0.045, -0.54, -0.3], [O + s * 0.072, -0.56, -0.28], [O + s * 0.06, -0.64, -0.1], [O + s * 0.045, -0.655, 0.1], [O + s * 0.045, -0.66, 1.2]], 0.013, 28), RUBBER, null, BLACK);
    f.add(rod(0.014, 2.95, 8).rotateX(HALF), MID, at(O + s * 0.03, -0.695, -0.12)); for (const z of [-1.42, -0.9, -0.2, 0.5, 1.1]) fine.add(block(0.04, 0.075, 0.03, 0.006), STEEL, at(O + s * 0.022, -0.675, z), METAL);
    // Signs: yellow for the blast behind, red and white for no step
    f.add(plate(rounded(0.26, 0.09, 0.006), 0.004, 0.001), YELLOW, at(O, 0.235 + 0.06, 1.0 + 0.0, 0, s * HALF)); for (let i = 0; i < 5; i++) fine.add(plate(shape([[-0.012, -0.04], [0.006, -0.04], [0.026, 0.04], [0.008, 0.04]]), 0.006, 0.001), 0x17191a, at(O, 0.295, 0.9 + i * 0.048, 0, s * HALF), MATT); f.add(plate(rounded(0.14, 0.06, 0.004), 0.004, 0.001), 0xc9ccc8, at(O, 0.68 - 0.06, -1.1, 0, s * HALF)); fine.add(plate(rounded(0.12, 0.012, 0.002), 0.006, 0.001), 0x8a2a1e, at(O, 0.632, -1.1, 0, s * HALF)); fine.add(plate(rounded(0.12, 0.008, 0.002), 0.006, 0.001), 0x33393b, at(O, 0.61, -1.1, 0, s * HALF));
    // Inner side: locks, the trunnion plate with its bolts, two stiff beams, wiring
    f.add(plate(rounded(0.95, 0.62, 0.06), 0.03, 0.008, 2), MID, at(I, 0, 0, 0, -s * HALF)); f.add(lathe([[0.1, 0.15], [0.17, 0.15], [0.18, 0.14], [0.19, 0.06], [0.26, 0.03], [0.27, 0]], 36).rotateZ(s * HALF), FRAME, at(I - s * 0.0, 0, 0)); around(12, 0.225, (a, b) => fine.add(rod(0.012, 0.03, 6).rotateZ(HALF), STEEL, at(I - s * 0.05, a, b), METAL)); for (const a of [-0.26, 0.26]) for (const b of [-0.42, -0.21, 0, 0.21, 0.42]) boltX(fine, -s, I - s * 0.03, a, b, 0.012);
    for (const r of [-0.47, 0, 0.47]) { lock(f, fine, -s, I, r, -1.1); lock(f, fine, -s, I, r, 1.0); } fine.add(wire([[I - s * 0.02, 0.5, 0.5], [I - s * 0.05, 0.48, 0.42], [I - s * 0.07, 0.3, 0.36], [s * 0.41, 0.06, 0.4], [s * 0.36, -0.1, 0.42]], 0.015, 26), RUBBER, null, BLACK); fine.add(wire([[I - s * 0.02, 0.5, 0.56], [I - s * 0.06, 0.46, 0.48], [I - s * 0.08, 0.26, 0.42], [s * 0.4, 0.02, 0.44], [s * 0.35, -0.12, 0.45]], 0.012, 26), RUBBER, null, BLACK); f.add(block(0.05, 0.14, 0.2, 0.012), IRON, at(I - s * 0.015, 0.54, 0.54));
    // On top: a raised spine, the hood over the cables, a vent, walkway strips, eyes to lift it by. Below: a tray, and orange locks for heavy weather
    f.add(block(0.3, 0.028, 2.2, 0.008), PALE, at(s * X, T + 0.016, 0.26)); for (let i = 0; i < 12; i++) for (const q of [-1, 1]) fine.add(rod(0.007, 0.008, 6), STEEL, at(s * X + q * 0.13, T + 0.032, -0.76 + i * 0.185), METAL);
    const hood = [[0.24, 0], [0.24, 0.05], [0.17, 0.16], [0.16, 0.165]], rim = (k) => [[-k, -k * 1.15], [k, -k * 1.15], [k, k * 1.15], [-k, k * 1.15]]; for (let i = 0; i < 3; i++) { const a = rim(hood[i][0]), b = rim(hood[i + 1][0]); for (let k = 0; k < 4; k++) { const q = (k + 1) % 4; f.add(quad([a[q][0], hood[i][1], a[q][1]], [a[k][0], hood[i][1], a[k][1]], [b[k][0], hood[i + 1][1], b[k][1]], [b[q][0], hood[i + 1][1], b[q][1]]), PALE, at(s * X, T + 0.03, 0.05)); } } f.add(box(0.32, 0.004, 0.368), PALE, at(s * X, T + 0.194, 0.05)); f.add(block(0.54, 0.014, 0.61, 0.004), FRAME, at(s * X, T + 0.036, 0.05)); for (const a of [-1, 1]) for (const b of [-1, 0, 1]) fine.add(rod(0.009, 0.012, 6), STEEL, at(s * X + a * 0.254, T + 0.048, 0.05 + b * 0.27), METAL); for (const a of [-1, 1]) fine.add(grip(0.1, 0.035, 0.007), STEEL, at(s * X + a * 0.2, T + 0.14, 0.05, 0, a * HALF, 0), METAL);
    f.add(lathe([[0.085, 0], [0.085, 0.06], [0.13, 0.07], [0.14, 0.085], [0.13, 0.105], [0.06, 0.125], [0, 0.128]], 26), PALE, at(s * X, T + 0.03, 1.12)); f.add(rod(0.088, 0.02, 26), 0x15191b, at(s * X, T + 0.08, 1.12), MATT);
    for (const q of [-1, 1]) f.add(box(0.13, 0.005, 2.4), 0x4b5254, at(s * X + q * 0.3, T + 0.006, 0.3), MATT); for (const z of [-1.76, 1.52]) for (const x of [-0.36, 0.36]) eye(s * X + x, T + 0.006, z);
    f.add(block(0.5, 0.05, 1.7, 0.01), MID, at(s * X, -T - 0.022, 0.1)); for (const [x, z] of [[O - s * 0.06, F + 0.05], [I + s * 0.06, F + 0.05], [O - s * 0.06, B - 0.06], [I + s * 0.06, B - 0.06]]) { f.add(block(0.055, 0.05, 0.07, 0.008), ORANGE, at(x, -T - 0.026, z)); fine.add(rod(0.011, 0.075, 8).rotateZ(HALF), STEEL, at(x, -T - 0.036, z), METAL); }
    // The frame in front: hinges at the side of each cover and catches across from them, and a gutter over the top row
    for (const [x, y] of AIRAT) if (x * s > 0) { const h = Math.sign(x) * (Math.abs(x) > X ? 1 : -1); for (const b of [-0.13, 0.13]) { fine.add(block(0.03, 0.07, 0.02, 0.004), DEEP, at(x + h * (CELL + 0.022), y + b, F - 0.042)); fine.add(block(0.022, 0.045, 0.034, 0.004), STEEL, at(x - h * (CELL + 0.02), y + b, F - 0.05), METAL); } for (const a of [-1, 1]) for (const b of [-1, 0, 1]) { boltZ(fine, 1, x + a * (CELL + 0.014), y + b * 0.17, B + 0.036, 0.006); } }
    f.add(block(W + 0.03, 0.018, 0.07, 0.005), FRAME, at(s * X, T + 0.012, F - 0.03));
  }
  // The bridge over the column: beams, a tray of cables, the lamp that lights up the target for the missiles, and beside it a camera
  for (const z of [-0.74, 0.74]) { f.add(block(1.08, 0.1, 0.16, 0.014), MID, at(0, 0.62, z)); f.add(block(1.08, 0.014, 0.22, 0.004), FRAME, at(0, 0.675, z)); for (const s of [1, -1]) for (const y of [0.59, 0.65]) fine.add(rod(0.01, 0.014, 6).rotateX(HALF), STEEL, at(s * 0.42, y, z + Math.sign(z) * 0.084), METAL); }
  for (const x of [-0.17, 0.17]) f.add(rod(0.03, 1.4, 12).rotateX(HALF), MID, at(x, 0.62, 0)); for (let i = 0; i < 7; i++) f.add(box(0.34, 0.012, 0.03), FRAME, at(0, 0.62, -0.54 + i * 0.18)); for (const x of [-0.05, 0.02, 0.08]) f.add(rod(0.016, 1.3, 8).rotateX(HALF), RUBBER, at(x, 0.644, 0), BLACK);
  const S = (g, c, x, y, z, p, ...r) => f.add(g, c, at(0, 0.86, -0.78).multiply(at(x, y, z, ...r)), p); S(rod(0.11, 0.07, 24), IRON, 0, -0.145, 0.03); S(block(0.4, 0.28, 0.4, 0.035), 0x434a4d, 0, 0.02, 0); S(block(0.42, 0.024, 0.5, 0.008), DEEP, 0, 0.172, -0.05); for (const x of [-0.206, 0.206]) { S(block(0.012, 0.2, 0.3, 0.004), DEEP, x, 0.02, 0.02); for (let i = 0; i < 5; i++) S(box(0.014, 0.008, 0.24), 0x23282a, x, -0.05 + i * 0.03, 0.03, MATT); }
  for (const [x, y, r] of [[-0.085, 0.02, 0.092], [0.11, 0.055, 0.052], [0.11, -0.065, 0.036]]) { S(lathe([[r, 0], [r + 0.012, 0], [r + 0.014, 0.01], [r + 0.014, 0.05], [r, 0.055], [r - 0.004, 0.02]], 28).rotateX(UP), 0x23282a, x, y, -0.2); S(new THREE.SphereGeometry(r, 24, 10, 0, TAU, 0, 0.75).rotateX(UP).scale(1, 1, 0.7), x < 0 ? 0x2a1c10 : 0x101c26, x, y, -0.165, GLASS); } fine.add(wire([[0.1, 0.8, -0.58], [0.12, 0.78, -0.5], [0.1, 0.68, -0.48], [0.06, 0.65, -0.4]], 0.013, 18), RUBBER, null, BLACK);
  // The arc of teeth under the axle
  const arc = []; for (let i = 0; i <= 12; i++) { const a = -0.55 + (i / 12) * 1.75; arc.push([Math.cos(a) * -0.33, Math.sin(a) * -0.33]); } for (let i = 12; i >= 0; i--) { const a = -0.55 + (i / 12) * 1.75; arc.push([Math.cos(a) * -0.27, Math.sin(a) * -0.27]); } f.add(new THREE.ExtrudeGeometry(shape(arc), { depth: 0.05, bevelEnabled: false }).rotateY(-HALF), STEEL, at(0.47, 0, 0), METAL);
  const gap = (p) => (Math.abs(p.x) < 0.56 && p.y < 0.6 ? 0.62 + 0.3 * smooth((Math.abs(p.z) - 0.4) / 1.4) : 1), soot = (p) => 1 - 0.5 * smooth((p.z - 1.25) / 0.5) * (0.75 + 0.25 * wave(p.x * 3, p.y * 3, 0));
  const main = shade(f.done(), (p, n) => gap(p) * soot(p) * (0.93 + 0.11 * wave(p.x, p.y, p.z)) * (n.y < -0.6 ? 0.62 : 1) * (1 - 0.13 * smooth((-p.y - 0.3) / 0.45) * (0.5 + 0.5 * Math.sin(p.z * 21) * Math.sin(p.z * 7.3)))), small = shade(fine.done(), (p) => gap(p) * soot(p));
  // Daylight only reaches a little way into a cell
  return { main, fine: small, inside: shade(inside.done(), (p) => 0.1 + 0.9 * Math.max(smooth(1 - (p.z - F) / 0.75), 0.8 * smooth(1 - (B - p.z) / 0.55)) ** 1.4) };
}

// ---- covers -----------------------------------------------------------------------------------
// Four faces pressed up to a blunt point, `out` high, with a flat rim round them, all in thin plate. Facing -z
function pressed(f, k, rim, out, tone, back) {
  const a = k - rim, tip = 0.018, lay = (r, z) => [[-r, -r, z], [r, -r, z], [r, r, z], [-r, r, z]], A = lay(k, 0), C = lay(a, 0), D = lay(a - 0.012, -0.014), E = lay(tip, -out), rings = [A, C, D, E];
  for (let i = 0; i < 3; i++) for (let q = 0; q < 4; q++) { const r = (q + 1) % 4, p = rings[i], n = rings[i + 1]; f.add(quad(p[r], p[q], n[q], n[r]), tone); f.add(quad(p[q].map((v, j) => (j === 2 ? 0.012 : v)), p[r].map((v, j) => (j === 2 ? 0.012 : v)), n[r].map((v, j) => (j === 2 ? v + 0.012 : v)), n[q].map((v, j) => (j === 2 ? v + 0.012 : v))), back, null, MATT); }
  f.add(quad(E[1], E[0], E[3], E[2]), tone); for (const [x, y, w, h] of [[0, k, 2 * k, 0.012], [0, -k, 2 * k, 0.012], [k, 0, 0.012, 2 * k], [-k, 0, 0.012, 2 * k]]) f.add(box(w, h, 0.03), tone, at(x, y, 0.008));
}
// The front one. Its hinge is at x = 0, and it reaches from there to +x
const DOOR = CELL + 0.018;
function door() {
  const f = forge(), O = new M4().makeTranslation(DOOR, 0, 0), own = forge(); pressed(own, DOOR - 0.006, 0.022, 0.125, 0x9aa3a3, 0x5e6667); const g = shade(own.done(), (p, n) => (p.z < -0.012 && n.z < 0 ? (1 + 0.22 * n.y + 0.07 * n.x) * (1.02 + 0.05 * wave(p.x * 4, p.y * 4, 0)) : 0.94));
  for (const y of [-0.13, 0.13]) { f.add(rod(0.011, 0.07, 10), STEEL, at(0, y, -0.004), METAL); f.add(block(0.07, 0.03, 0.012, 0.004), IRON, at(0.03, y, -0.01)); f.add(block(0.03, 0.03, 0.02, 0.004), STEEL, at(2 * DOOR - 0.012, y, -0.012), METAL); }
  f.add(new THREE.TorusGeometry(0.17, 0.007, 5, 4).rotateZ(Math.PI / 4).scale(1.1, 1.1, 1), RUBBER, at(DOOR, 0, 0.018), BLACK); f.add(plate(rounded(0.05, 0.02, 0.003), 0.003, 0.001), YELLOW, at(DOOR + 0.13, -0.185, -0.001, 0, Math.PI));
  const extra = f.done(); return [g.applyMatrix4(O), extra];
}
// The one behind: thinner, scored so that it breaks, and what is left of it in its frame afterwards
const back = () => { const f = forge(); pressed(f, CELL + 0.004, 0.02, 0.055, 0x8f9694, 0x4b5152); return shade(f.done(), (p, n) => (p.z < -0.012 && n.z < 0 ? 1 + 0.2 * n.y + 0.08 * n.x : 0.94)).applyMatrix4(new M4().makeRotationY(Math.PI).setPosition(0, 0, B + 0.036)); };
function torn() {
  const f = forge(), k = CELL + 0.004, EDGE = [[0.05, 0.012, 0.018, 0.009, 0.01, 0.02, 0.034, 0.014, 0.008, 0.011, 0.03, 0.062], [0.062, 0.03, 0.008, 0.01, 0.024, 0.01, 0.007, 0.012, 0.009, 0.022, 0.013, 0.02], [0.02, 0.008, 0.012, 0.04, 0.052, 0.016, 0.009, 0.01, 0.017, 0.008, 0.02, 0.055], [0.055, 0.021, 0.01, 0.007, 0.014, 0.011, 0.028, 0.012, 0.01, 0.036, 0.02, 0.05]];
  // What still hangs in the frame: a ragged strip all round, bent outwards where more of it is left
  for (let q = 0; q < 4; q++) { const M = new M4().makeRotationZ(q * HALF), e = EDGE[q], n = e.length - 1; for (let i = 0; i < n; i++) { const a = -k + (2 * k * i) / n, b = -k + (2 * k * (i + 1)) / n, z = B + 0.038; f.add(quad([a, -k, z], [b, -k, z], [b, -k + 0.02 + e[i + 1], z + e[i + 1] * 0.9], [a, -k + 0.02 + e[i], z + e[i] * 0.9]), i % 3 ? 0x333636 : 0x424646, M, MATT); } f.add(box(2 * k, 0.012, 0.01), 0x2b2d2d, M.clone().multiply(at(0, -k, B + 0.04)), MATT); }
  // The blast leaves soot round the opening at both ends
  for (const [z, w, c] of [[B + 0.0362, 0.03, 0x1b1c1c], [F - 0.0405, 0.012, 0x33383a]]) for (let q = 0; q < 4; q++) f.add(box(2 * CELL + 2 * w, w, 0.002), c, new M4().makeRotationZ(q * HALF).multiply(at(0, -CELL - w / 2, z)), MATT); return f.done();
}
const chip = () => { const f = forge(); f.add(new THREE.ExtrudeGeometry(shape([[-0.07, -0.05], [0.06, -0.06], [0.08, 0.03], [-0.01, 0.075]]), { depth: 0.004, bevelEnabled: false }), 0x8f9694); return f.done(); };

let made;
const PIECES = 14, READY = 3, OPEN = 2.35, NONE = new M4().makeScale(0, 0, 0);
// How far a cover swings, on its way from 0 to 1: it starts gently, runs a little past the end and settles
const swing = (v) => { const s = smooth(v); return s + 0.06 * Math.sin(s * Math.PI) * s; };
// The table that turns, and in it the boxes that tilt. `spent`: so many cells are empty. The covers of the next few cells stand open while it is up, and those of the empty ones stay so
export function createAirBoxes(mat) {
  made ??= { standing: standing(), turning: turning(), boxes: boxes(), door: door(), back: back(), torn: torn(), chip: chip() };
  const g = new THREE.Group(), turn = new THREE.Group(), tilt = new THREE.Group(), N = AIRAT.length, m = new M4(), small = [], many = (geo, n, to) => { const o = new THREE.InstancedMesh(geo, mat, n); o.frustumCulled = false; to.add(o); return o; }, still = (geo, to, fine) => { const o = new THREE.Mesh(geo, mat); to.add(o); if (fine) small.push(o); };
  g.add(turn); turn.add(tilt); tilt.position.y = PIN; for (const [k, to] of [[made.standing, g], [made.turning, turn], [made.boxes, tilt]]) { still(k.main, to); still(k.fine, to, true); if (k.inside) still(k.inside, to); }
  const doors = made.door.map((q) => many(q, N, tilt)), backs = many(made.back, N, tilt), tears = many(made.torn, N, tilt), chips = many(made.chip, PIECES, g), rounds = createRounds(READY + 1); tilt.add(rounds); small.push(doors[1]);
  const open = new Array(N).fill(0), bits = [], v = new V3(); let gone = -1, ahead = 0, sure = 0, stale = true, push = 0, pace = 0; chips.visible = false;
  const empty = () => (sure > 0 ? Math.max(gone, ahead) : gone);
  const lay = () => {
    const n = empty(); let k = 0; AIRAT.forEach(([x, y], i) => {
      const h = Math.sign(x) * (Math.abs(x) > X ? 1 : -1), a = swing(open[i]) * OPEN; m.makeRotationY(h > 0 ? -a : a); if (h > 0) m.multiply(w4.makeRotationZ(Math.PI)); m.setPosition(x + h * DOOR, y, F - 0.05); for (const d of doors) d.setMatrixAt(i, m);
      m.makeTranslation(x, y, 0); backs.setMatrixAt(i, i < n ? NONE : m); tears.setMatrixAt(i, i < n ? m : NONE); if (i >= n && open[i] > 0 && k <= READY) rounds.userData.put(k++, x, y, REST);
    });
    rounds.userData.show(k); for (const d of [...doors, backs, tears]) d.instanceMatrix.needsUpdate = true; stale = false;
  }, w4 = new M4();
  // Pieces of the cover behind, blown out over the deck
  const fly = (dt) => {
    if (!bits.length) return; for (const b of bits) { b.t += dt; b.v.y -= 9.8 * dt; b.v.multiplyScalar(Math.exp(-dt * 1.6)); b.p.addScaledVector(b.v, dt); if (b.p.y < 0.03) { b.p.y = 0.03; b.v.multiplyScalar(0.4); b.v.y = Math.abs(b.v.y) * 0.3; b.s.multiplyScalar(0.5); } b.r.addScaledVector(b.s, dt); }
    if (bits[0].t > 1.6) bits.length = 0; for (let i = 0; i < PIECES; i++) { const b = bits[i]; chips.setMatrixAt(i, b ? m.copy(at(b.p.x, b.p.y, b.p.z, b.r.x, b.r.y, b.r.z)).scale(v.setScalar(b.k * Math.min(1, (1.6 - b.t) * 4))) : NONE); } chips.instanceMatrix.needsUpdate = true; chips.visible = bits.length > 0;
  };
  g.userData = {
    recoils: true, point(yaw, el) { turn.rotation.y = -yaw; tilt.rotation.x = el + push * 0.35; tilt.position.set(0, PIN - push * Math.sin(el), push * Math.cos(el)); },
    spent(n) { if (n === gone) return; if (n >= ahead || n < gone) sure = 0; gone = n; stale = true; },
    // The motor of the missile in cell n has lit
    launch(n) {
      ahead = n + 1; sure = 0.7; open[n] = 1; stale = true; pace += 0.75; const [x, y] = AIRAT[n]; tilt.updateMatrix(); turn.updateMatrix(); bits.length = 0;
      for (let i = 0; i < PIECES; i++) { const a = Math.random() * TAU, q = Math.random(), r = Math.sqrt(q) * CELL, dir = v.set(Math.cos(a) * 3.2 * q, Math.sin(a) * 3.2 * q + 0.6, 7 + Math.random() * 13).transformDirection(tilt.matrix).transformDirection(turn.matrix).multiplyScalar(8 + Math.random() * 12); bits.push({ t: 0, k: 0.6 + Math.random() * 0.9, p: new V3(x + Math.cos(a) * r, y + Math.sin(a) * r, B + 0.05).applyMatrix4(tilt.matrix).applyMatrix4(turn.matrix), v: dir.clone(), r: new V3(a, q * 6, a * 2), s: new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(36) }); }
    },
    work(dt, far = 0, up = true) {
      for (const o of small) o.visible = far < 130; if (sure > 0 && (sure -= dt) <= 0) stale = true; const n = empty();
      for (let i = 0; i < N; i++) { const to = up && i < n + READY ? 1 : 0; if (open[i] !== to) { open[i] += Math.max(-dt / 0.45, Math.min(dt / 0.55, to - open[i])); stale = true; } } if (stale) lay(); fly(dt);
      for (let t = Math.min(dt, 0.1); t > 0; t -= 1 / 120) { const s = Math.min(t, 1 / 120); pace += (-380 * push - 22 * pace) * s; push += pace * s; } // the frame gives, and swings back once
    },
    mouth(n, p, way) { tilt.updateWorldMatrix(true, false); const [x, y] = AIRAT[n % N]; p.set(x, y, MOUTH).applyMatrix4(tilt.matrixWorld); way.set(0, 0, -1).transformDirection(tilt.matrixWorld); return true; },
    tail(n, p) { const [x, y] = AIRAT[n % N]; return p.set(x, y, B + 0.05).applyMatrix4(tilt.matrixWorld); }, rest: REST - MOUTH, dispose() { for (const o of [...doors, backs, tears, chips]) o.dispose(); rounds.userData.dispose(); },
  };
  g.userData.spent(0); lay(); return g;
}
