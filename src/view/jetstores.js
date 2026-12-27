// The fighter jet's six weapons, made in code: two missiles for the air, one for ships, a heavy bomb, a small gliding bomb and the nuclear bomb.
// Each is one body with painted skin and one mesh for all that is fixed to it. Noses at -z, true size, the middle at 0. They all fit the weapon
// bays; the two that glide fold their wings in there and open them once they are clear.
import * as THREE from 'three';
import { finGeometry } from './fittings.js';
import { gather } from './traffic.js';
import { tools } from './missiles.js';

const { at, round, turned, body, nose, sheet, std, kit, common, mesh } = tools, HALF = Math.PI / 2, X4 = [0, 1, 2, 3].map((i) => Math.PI / 4 + i * HALF);
const GREY = 0xa9afaf, EDGE = 0x4a5256, DARK = 0x15181a, STEEL = 0x8d9293, BRASS = 0x9c8350;
const glass = () => kit('jet-glass', () => std({ vertexColors: true, roughness: 0.08, metalness: 0.35 }));

// A box whose ends slope down to the skin: covers, ducts and feet. It stands on y = 0
function duct(l, w, h, slope = h * 1.6, top = 0.78) {
  const g = new THREE.BoxGeometry(w, h, l, 1, 1, 3), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), end = Math.abs(z) > l * 0.4, up = p.getY(i) > 0; if (up || end) p.setX(i, p.getX(i) * (end ? 0.8 : 1) * (up ? top : 1)); p.setY(i, up && !end ? h : up ? -h * 0.05 : -h * 0.6); if (!end) p.setZ(i, Math.sign(z) * (l / 2 - slope)); }
  const q = g.toNonIndexed(); q.computeVertexNormals(); return q;
}
const wide = (line, z) => { let i = 1; while (line[i][0] < z) i++; const [a, r] = line[i - 1], [b, q] = line[i]; return r + ((q - r) * (z - a)) / (b - a); }; // the radius of a turned body at a place along it
const ring = (z, r, w, h = 0.004) => turned([[z - w / 2, r - 0.004], [z - w / 2 + h * 0.6, r + h], [z + w / 2 - h * 0.6, r + h], [z + w / 2, r - 0.004]], 32);
const fins = (f, o, r, z, color, turns = X4) => { for (const a of turns) f.add(finGeometry(o), color, round(a, at(0, r, z))); };
const feet = (f, l, w, h, r, z, color, turns = X4) => { for (const a of turns) f.add(duct(l, w, h), color, round(a, at(0, r, z))); };
const lug = (f, z, r, k = 1) => { f.add(duct(0.11 * k, 0.05 * k, 0.012 * k), EDGE, at(0, r - 0.002, z)); f.add(new THREE.BoxGeometry(0.022 * k, 0.034 * k, 0.05 * k), STEEL, at(0, r + 0.018 * k, z)); };
// A joint round the skin, with screws that suit the size of the thing
function seam(s, z, n, k) {
  const { g, X } = s, H = g.canvas.height, x = X(z), px = X(z + 1) - x; g.fillStyle = 'rgba(14,17,19,0.75)'; g.fillRect(x, 0, Math.max(1.6, 0.007 * k * px), H); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x + Math.max(1.6, 0.007 * k * px), 0, 1.4, H);
  for (let i = 0; i < n; i++) { g.fillStyle = 'rgba(25,29,32,0.7)'; g.beginPath(); g.arc(x + 0.036 * k * px, ((i + 0.5) / n) * H, Math.max(1.5, 0.0075 * k * px), 0, 7); g.fill(); }
}
// An air intake: half a tube that sinks back into the skin, with a rounded lip and a black mouth. It stands on y = 0, its mouth at z = 0
function scoop(f, l, w, h, color, m) {
  const pos = [], idx = [], N = 14, rows = [[0.03, 0.86, 0.80], [0.006, 0.93, 0.9], [0, 1, 1], [0.012, 1.03, 1.05], [0.05, 1.04, 1.07], ...[0.2, 0.4, 0.6, 0.8, 1].map((t) => [t * l, 1.04 - 0.4 * t * t, 1.07 * (1 - t * t * (3 - 2 * t)) - 0.12 * t])], q = 2 / 3.2;
  for (const [z, x, y] of rows) for (let i = 0; i <= N; i++) { const a = Math.PI * (1 - i / N), c = Math.cos(a), u = Math.sin(a), lean = z < 0.06 ? 0.35 * h * (1 - u) : 0; pos.push(Math.sign(c) * Math.abs(c) ** q * w * 0.5 * x, u ** q * h * y - 0.02 - (z / l) * 0.02, z - lean * 0.6); }
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < N; i++) { const a = r * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); f.add(g, color, m);
  const cap = [], uv = []; for (let i = 0; i < N; i++) for (const k of [-1, i, i + 1]) { cap.push(...(k < 0 ? [0, 0, 0.03] : pos.slice(k * 3, k * 3 + 3))); uv.push(0, 0); }
  const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.Float32BufferAttribute(cap, 3)); c.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); c.computeVertexNormals(); f.add(c, 0x050607, m);
}
// The open end of a motor: a dark lip round a nozzle that you can look into
const plug = (f, z) => f.add(new THREE.BoxGeometry(0.006, 0.006, 0.004), DARK, at(0, 0, z)); // closes the pinhole that a turned shape leaves in its middle
const motor = (f, z, r, throat = r * 0.36) => f.add(turned([[z - 0.03, r * 1.02], [z, r], [z, r * 0.86], [z - r * 0.9, r * 0.6], [z - r * 1.5, throat], [z - r * 1.9, throat * 1.1], [z - r * 1.9, 0]], 28), DARK) ?? plug(f, z - r * 1.9);

// ---- radar missile ----------------------------------------------------------
const radar = () => kit('jet-radar', () => {
  const R = 0.089, A = -1.83, B = 1.83, s = sheet(A, B, R, 2048, 320, '#aeb5b6', 311), { g, X } = s;
  s.band(A, 0.66, '#d9d6c9'); s.band(-1.17, 0.62, '#9aa0a0'); // the ceramic nose, and the bare section with the electronics
  for (let i = 0; i < 22; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '40,46,50'},0.10)`; g.fillRect(X(-0.95), (i / 22) * 320, X(-0.58) - X(-0.95), 4); }
  s.band(-0.5, 0.05, '#c69a26'); s.band(0.52, 0.05, '#6b4326'); // yellow: explosive, brown: rocket motor
  s.wear(0.9); for (const [z, n] of [[-1.17, 10], [-0.96, 8], [-0.55, 12], [-0.36, 8], [0.01, 12], [0.44, 10], [1.24, 12], [1.66, 0]]) seam(s, z, n, 0.5);
  for (const v of [0.27, 0.73]) { s.words('AIR INTERCEPT', -0.17, v, 0.034); s.words('GUIDED MISSILE', 0.95, v, 0.05); s.words('ROCKET MOTOR', 0.95, v - 0.09, 0.028, 'rgba(120,38,28,0.9)'); s.words('NO LIFT', 1.36, v + 0.02, 0.022, 'rgba(120,38,28,0.9)'); s.panel(-0.8, v + 0.03, 0.12, 0.13); s.panel(-0.32, v - 0.12, 0.09, 0.09); }
  s.slot(-0.47, 0.12, 0.09, 0.03); s.slot(-0.47, 0.88, 0.09, 0.03); s.slot(0.62, 0.02, 0.6, 0.012, 'rgba(20,24,26,0.5)'); s.soot(1.55, B, 0.6);
  const f = gather(); f.add(new THREE.SphereGeometry(0.006, 10, 8), STEEL, at(0, 0, A + 0.002));
  fins(f, { chord: 0.36, tip: 0.07, thick: 0.016, span: 0.158, sweep: 0.135, cap: 0.08 }, R - 0.004, 0.2, 0x868d8f); feet(f, 0.3, 0.026, 0.01, R - 0.002, 0.21, EDGE);
  fins(f, { chord: 0.27, tip: 0.15, thick: 0.018, span: 0.158, sweep: 0.075, cap: 0.08 }, R - 0.001, 1.47, 0x7d8486); for (const a of X4) f.add(new THREE.CylinderGeometry(0.028, 0.034, 0.018, 14), EDGE, round(a, at(0, R, 1.46)));
  for (const z of [-0.2, 0.36, 1.0]) lug(f, z, R, 0.62); for (const z of [-1.17, 1.24]) f.add(ring(z, R, 0.018, 0.002), STEEL); f.add(duct(0.7, 0.028, 0.011), GREY, round(Math.PI, at(0, R - 0.002, 0.85))); motor(f, B, 0.074);
  return { body: body([...nose(A, 0.66, R, 0.72, 0, 18), [1.66, R], [1.8, R * 0.9], [B, R * 0.86]], A, B, 40), skin: std({ map: s.done(), roughness: 0.42, metalness: 0.18 }), fixed: f.done(), parts: common().parts };
});

// ---- heat seeker ------------------------------------------------------------
const heat = () => kit('jet-heat', () => {
  const R = 0.0635, A = -1.51, B = 1.51, s = sheet(A, B, R, 2048, 256, '#c3c7c5', 517);
  s.band(A, 0.5, '#62696c'); s.band(-1.01, 0.12, '#8e9495'); s.band(1.02, 0.5, '#7b8285'); s.band(0.98, 0.045, '#a48b52'); s.band(-0.9, 0.02, '#a48b52');
  s.band(-0.66, 0.05, '#c69a26'); s.band(-0.05, 0.05, '#6b4326'); s.wear(0.9);
  for (const [z, n] of [[-1.36, 6], [-1.01, 8], [-0.89, 8], [-0.52, 10], [-0.32, 10], [1.0, 10], [1.18, 8], [1.44, 0]]) seam(s, z, n, 0.42);
  for (const v of [0.27, 0.73]) { s.words('SW-9  0417', 0.2, v, 0.05); s.words('ROCKET MOTOR', 0.62, v, 0.026, 'rgba(120,38,28,0.9)'); s.words('DO NOT TOUCH DOME', -1.16, v, 0.022, 'rgba(225,222,205,0.9)'); s.words('NO LIFT', 1.1, v, 0.024, 'rgba(225,200,190,0.9)'); s.panel(-0.8, v + 0.05, 0.08, 0.15); }
  for (let i = 0; i < 4; i++) s.slot(-0.47, 0.125 + i / 4, 0.045, 0.07, 'rgba(14,16,20,0.95)'); s.soot(1.3, B, 0.7); // the windows of the fuse
  const f = gather(); f.add(ring(-1.43, 0.047, 0.022, 0.003), BRASS);
  fins(f, { chord: 0.13, tip: 0.05, thick: 0.011, span: 0.075, sweep: 0.045, cap: 0.1 }, R - 0.003, -1.1, 0x4d5558);
  fins(f, { chord: 0.27, tip: 0.13, thick: 0.013, span: 0.142, sweep: 0.13, cap: 0.08 }, R - 0.002, 1.3, 0x6d7578); feet(f, 0.2, 0.03, 0.014, R - 0.002, 1.28, EDGE);
  for (const z of [-0.5, 0.05, 0.85]) lug(f, z, R, 0.62); f.add(duct(1.95, 0.026, 0.013), 0xaab0ae, round(Math.PI, at(0, R - 0.002, 0.02))); for (const z of [-0.75, -0.2, 0.35, 0.85]) f.add(ring(z, R + 0.0005, 0.012, 0.0015), STEEL);
  for (const a of X4) { const v = new THREE.BoxGeometry(0.022, 0.004, 0.03); f.add(v, DARK, round(a, at(0, 0.047, B - 0.018, 0.2))); } motor(f, B, 0.053); // little vanes that turn the jet of the motor
  const d = gather(); d.add(turned(Array.from({ length: 11 }, (_, i) => { const q = (i / 10) * HALF; return [A + 0.075 - 0.047 * 1.6 * Math.cos(q), 0.047 * Math.sin(q)]; }), 28), 0x1a1210);
  return { body: body([[A + 0.07, 0.046], [A + 0.08, 0.0475], [-1.25, 0.059], [-1.16, R], [1.44, R], [1.49, R * 0.93], [B, R * 0.86]], A, B, 36), skin: std({ map: s.done(), roughness: 0.4, metalness: 0.22 }), fixed: f.done(), parts: common().parts, dome: d.done() };
});

// ---- anti-ship missile --------------------------------------------------------
// Its body has flat sides that throw radar beams away. The distance of each side from the middle: the top, the bottom and two on either flank
const FLAT = [[HALF, 0.205], [-HALF, 0.215], [0.5, 0.232], [Math.PI - 0.5, 0.232], [-0.42, 0.232], [Math.PI + 0.42, 0.232]];
const around = (a, k = 1, up = 1) => { let n = 0; for (const [t, d] of FLAT) { const c = Math.cos(a - t); if (c > 0) n += (c / (d * (Math.sin(t) > 0.9 ? up : 1))) ** 22; } return k * n ** (-1 / 22); };
// A skin over rows of [z, size, height of its middle, how round it is]
function loft(rows, z0, z1, n = 60, flip = 0) {
  const pos = [], uv = [], idx = [];
  for (const [z, k, y = 0, soft = 0] of rows) for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2 - HALF, r = around(a, k) * (1 - soft) + 0.222 * k * soft; pos.push(Math.cos(a) * r, Math.sin(a) * r + y, z); uv.push((z - z0) / (z1 - z0), i / n); }
  for (let l = 0; l < rows.length - 1; l++) for (let i = 0; i < n; i++) { const a = l * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3(); for (let l = 0; l < rows.length; l++) { const a = l * (n + 1), b = a + n; v.fromBufferAttribute(N, a).add(w.fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); } // no seam along the keel
  return g;
}
const SHIP = { a: -2, b: 2, wing: { chord: 0.27, tip: 0.17, thick: 0.03, span: 0.62, sweep: 0.05, cap: 0.08 }, hinge: [0.09, -0.222, 0.02], open: 1.27 };
const ship = () => kit('jet-ship', () => {
  const { a: A, b: B } = SHIP, s = sheet(A, B, 0.225, 2048, 768, '#9aa1a3', 733), { g, X, Y } = s;
  s.band(A, 0.95, '#8b9294'); s.wear(1); for (const [z, n] of [[-1.05, 26], [-0.42, 30], [0.66, 28], [1.3, 24], [1.72, 0]]) seam(s, z, n, 0.85);
  for (const v of [0.28, 0.72]) { s.words('ANTI-SHIP  0-58', -0.05, v + (v < 0.5 ? 0.05 : -0.05), 0.075); s.words('NO STEP', 0.52, v + (v < 0.5 ? 0.05 : -0.05), 0.035, 'rgba(120,38,28,0.9)'); s.words('LIFT HERE', -0.6, v + (v < 0.5 ? 0.06 : -0.06), 0.032); s.panel(-0.9, v, 0.26, 0.13); s.panel(0.16, v - 0.03, 0.22, 0.11); s.panel(0.8, v + 0.02, 0.3, 0.12); s.words('▼', -0.48, v, 0.05, 'rgba(120,38,28,0.9)'); }
  s.panel(-0.35, 0.5, 0.85, 0.12, false); s.panel(-1.5, 0.5, 0.3, 0.1); s.band(-0.98, 0.035, '#c69a26'); s.band(0.72, 0.035, '#6b4326');
  g.strokeStyle = 'rgba(16,20,22,0.55)'; g.lineWidth = 2; for (const v of [0.4, 0.6]) { g.beginPath(); g.moveTo(X(-1.72), Y(v)); g.lineTo(X(1.7), Y(v)); g.stroke(); } s.soot(1.55, B, 0.55); // where the upper shell meets the lower one
  // A chisel nose that droops a little, and a tail that turns round where the engine blows out
  const rows = [[-1.97, 0.3, -0.045], [-1.93, 0.42, -0.04], [-1.8, 0.565, -0.03], [-1.6, 0.715, -0.02], [-1.35, 0.855, -0.011], [-1.05, 0.96, -0.004], [-0.7, 1], [0, 1], [0.7, 1], [1.05, 0.985, 0, 0.05], [1.35, 0.93, 0, 0.2], [1.6, 0.85, 0, 0.5], [1.8, 0.775, 0, 0.8], [1.93, 0.73, 0, 1], [1.965, 0.715, 0, 1]];
  const f = gather(), w = gather(), d = gather(), at_ = (z) => { let i = 1; while (rows[i][0] < z) i++; const p = rows[i - 1], q = rows[i], t = (z - p[0]) / (q[0] - p[0]); return [z, p[1] + (q[1] - p[1]) * t, (p[2] ?? 0) + ((q[2] ?? 0) - (p[2] ?? 0)) * t]; };
  // The dark window in the nose that the seeker looks through: a second skin a hair above the first, over the front and the lower half
  const eye = loft([[-2, 0.001, -0.05], [-1.998, 0.2, -0.048], [-1.975, 0.33, -0.045], ...[-1.93, -1.86, -1.8, -1.735].map((z) => { const q = at_(z); return [q[0], q[1] + 0.012, q[2]]; }), [-1.728, at_(-1.728)[1] - 0.01, at_(-1.728)[2]]], A, B); d.add(eye, 0x0a0d10);
  f.add(ring(1.955, 0.158, 0.03, 0.006), EDGE); f.add(turned([[1.96, 0.162], [B, 0.15], [B, 0.132], [1.78, 0.115], [1.78, 0]], 32), DARK); f.add(turned([[1.78, 0.062], [1.86, 0.056], [1.95, 0.008], [1.952, 0]], 20), 0x3a3532); for (let i = 0; i < 6; i++) f.add(new THREE.BoxGeometry(0.008, 0.07, 0.03), 0x2b2928, round((i / 6) * 6.2832, at(0, 0.09, 1.81)));
  // An air intake low on either flank: a lip, a black mouth and a fairing that runs back into the skin
  for (const q of [-1, 1]) { const m = (k) => round(-q * (HALF + 0.42), k); scoop(f, 0.6, 0.18, 0.085, 0x8b9294, m(at(0, 0.222, 0.88))); }
  for (const a of [Math.PI / 3.3, -Math.PI / 3.3, Math.PI - Math.PI / 3.6, Math.PI / 3.6 - Math.PI]) { f.add(finGeometry({ chord: 0.27, tip: 0.16, thick: 0.026, span: 0.225, sweep: 0.12, cap: 0.08 }), 0x7f878a, round(a, at(0, 0.178, 1.7))); f.add(duct(0.26, 0.05, 0.028), EDGE, round(a, at(0, 0.17, 1.69))); }
  for (const z of [-0.38, 0.38]) lug(f, z, 0.205, 1); f.add(duct(0.42, 0.29, 0.022, 0.05, 0.9), 0x7f878a, round(Math.PI, at(0, 0.214, 0))); // the plate the wings turn under
  w.add(finGeometry(SHIP.wing), 0x929a9c); w.add(new THREE.CylinderGeometry(0.05, 0.05, 0.036, 18), EDGE, at(0, 0, 0, 0, 0, HALF));
  return { body: loft(rows, A, B), skin: std({ map: s.done(), roughness: 0.5, metalness: 0.12 }), fixed: f.done(), parts: common().parts, dome: d.done(), wing: w.done() };
});

// ---- heavy bomb -----------------------------------------------------------------
const bomb = () => kit('jet-bomb', () => {
  const R = 0.229, A = -1.9, B = 1.9, s = sheet(A, B, R, 2048, 768, '#565d43', 919), { g, X } = s, rand = ((q) => () => ((q = (q * 16807) % 2147483647) / 2147483647))(77);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${rand() < 0.5 ? '20,24,14' : '190,190,150'},${0.05 + rand() * 0.08})`; g.fillRect(rand() * X(0.9), rand() * 768, 2 + rand() * 6, 2 + rand() * 4); } // its thick, rough coat against fire
  for (const z of [-1.55, -1.38]) s.band(z, 0.075, '#c69a26');
  s.band(0.86, 1.1, '#8f9698'); s.band(-0.72, 0.62, '#858c8e'); s.wear(1.3); for (const [z, n] of [[-1.74, 0], [0.86, 22], [1.12, 26], [1.62, 20]]) seam(s, z, n, 1); seam(s, -0.72, 0, 1); seam(s, -0.1, 0, 1);
  for (const v of [0.27, 0.73]) { s.words('2000 LB  HE', 0.32, v, 0.085, 'rgba(198,154,38,0.95)'); s.words('LOT 07-118', 0.33, v - 0.1, 0.04, 'rgba(210,205,180,0.8)'); s.words('GUIDED', 1.35, v, 0.055); s.words('NO STEP', 1.35, v - 0.07, 0.03, 'rgba(120,38,28,0.9)'); s.panel(1.16, v + 0.07, 0.16, 0.13); }
  const f = gather(); f.add(turned([[A, 0], [A, 0.034], [A + 0.012, 0.046], [A + 0.075, 0.052], [A + 0.08, 0.07], [A + 0.12, 0.074], [A + 0.12, 0]], 24), 0x6e7476); f.add(new THREE.BoxGeometry(0.056, 0.01, 0.004), DARK, at(0, 0, A - 0.0005)); // the plug where a fuse can go
  for (const z of [-0.66, -0.16, 0.9]) { f.add(ring(z, R, 0.05, 0.007), STEEL); f.add(duct(0.07, 0.06, 0.03), EDGE, round(2.5, at(0, R, z))); } // steel straps with their buckles
  for (const a of X4) { f.add(finGeometry({ chord: 1.25, tip: 1.0, thick: 0.02, span: 0.062, sweep: 0.06, cap: 0.3 }), 0x858c8e, round(a, at(0, R - 0.004, 0.14))); f.add(duct(0.5, 0.05, 0.02), 0x858c8e, round(a, at(0, R - 0.002, -0.41))); } // long strakes that give it lift
  fins(f, { chord: 0.4, tip: 0.26, thick: 0.03, span: 0.265, sweep: 0.11, cap: 0.06 }, 0.168, 1.6, 0x858c8e); feet(f, 0.4, 0.05, 0.03, 0.172, 1.58, EDGE);
  for (const z of [-0.36, 0.4]) lug(f, z, R, 1.35); f.add(duct(0.95, 0.036, 0.016), EDGE, round(0.22, at(0, R - 0.002, 0.42))); f.add(turned([[B - 0.05, 0.152], [B, 0.146], [B, 0.12], [B - 0.03, 0.115], [B - 0.03, 0]], 28), 0x5b6366); f.add(new THREE.CylinderGeometry(0.036, 0.036, 0.02, 16), 0xb5b9b2, at(0, 0.055, B - 0.022, HALF)); // the aerial that listens to the satellites
  return { body: body([...nose(A + 0.09, 1.12, R, 0.66, 0.06, 20), [0.86, R], [0.95, R * 1.005], [1.12, R * 0.985], [1.45, R * 0.85], [B - 0.04, R * 0.67]], A, B, 48), skin: std({ map: s.done(), roughness: 0.78, metalness: 0.06 }), fixed: f.done(), parts: common().parts };
});

// ---- small gliding bomb -----------------------------------------------------------
// Two pairs of blades joined at the tips, like a diamond. The front pair turns on a pin, the back pair's roots slide forward along the back
const DIA = { front: -0.42, a: 0.68, b: 0.56, open: 0.86, x: 0.036, y: 0.134 };
const sdb = () => kit('jet-sdb', () => {
  const R = 0.095, A = -0.9, B = 0.9, s = sheet(A, B, R, 1024, 320, '#8f9698', 1201);
  s.band(A, 0.11, '#7b5c40'); s.band(-0.5, 0.032, '#c69a26'); s.wear(0.9); for (const [z, n] of [[-0.46, 10], [0.36, 12], [0.62, 10]]) seam(s, z, n, 0.5);
  for (const v of [0.24, 0.76]) { s.words('250 LB', -0.22, v, 0.045); s.words('NO STEP', 0.2, v, 0.022, 'rgba(120,38,28,0.9)'); s.panel(0.4, v, 0.12, 0.2); }
  const f = gather(), KIT = 0x5d666a; f.add(duct(1.3, 0.168, 0.05, 0.1, 0.74), KIT, at(0, 0.066, 0.17)); f.add(duct(1.1, 0.06, 0.008, 0.02, 0.9), EDGE, at(0, 0.115, 0.15)); // the back with the folding wings
  fins(f, { chord: 0.15, tip: 0.11, thick: 0.013, span: 0.095, sweep: 0.05, cap: 0.08 }, 0.076, 0.78, 0x6c7578); feet(f, 0.15, 0.03, 0.02, 0.074, 0.77, EDGE);
  f.add(turned([[B - 0.045, 0.074], [B - 0.04, 0.0795], [B - 0.008, 0.077], [B, 0.072], [B, 0.055], [B - 0.03, 0.05], [B - 0.03, 0]], 24), DARK); plug(f, B - 0.03); f.add(new THREE.SphereGeometry(0.02, 12, 6, 0, 6.2832, 0, HALF), 0xb5b9b2, at(0, 0.112, 0.7)); for (const z of [-0.3, 0.42]) f.add(new THREE.BoxGeometry(0.024, 0.02, 0.05), STEEL, at(0, 0.125, z));
  const blade = (l, c) => { const w = gather(); w.add(finGeometry({ chord: c, tip: c * 0.86, thick: 0.011, span: l, sweep: 0, cap: 0.03 }), 0x747d80); w.add(new THREE.CylinderGeometry(0.02, 0.02, 0.016, 12), EDGE, at(0, 0, 0, 0, 0, HALF)); return w.done(); };
  return { body: body([...nose(A, 0.42, R, 0.74, 0.004, 16), [0.62, R], [0.8, R * 0.86], [B - 0.02, R * 0.8]], A, B, 40), skin: std({ map: s.done(), roughness: 0.48, metalness: 0.2 }), fixed: f.done(), parts: common().parts, wing: blade(DIA.a, 0.085), wing2: blade(DIA.b, 0.07) };
});

// ---- nuclear bomb --------------------------------------------------------------------
const nuke = () => kit('jet-nuke', () => {
  const R = 0.17, A = -1.8, B = 1.8, s = sheet(A, B, R, 2048, 512, '#aab0b1', 1409);
  s.band(A, 0.44, '#1d2022'); s.band(-1.36, 0.05, '#6f7678'); s.band(-0.62, 0.055, '#8a2c20'); s.band(-0.53, 0.018, '#8a2c20'); s.band(0.98, 0.9, '#8b9294');
  for (let i = 0; i < 24; i++) if (i % 2) s.slot(0.6, i / 24, 0.09, 0.046, 'rgba(28,32,34,0.88)'); s.wear(1.1); for (const [z, n] of [[-1.31, 16], [-0.75, 20], [0.12, 22], [0.5, 20], [0.78, 20], [0.98, 22], [1.66, 0]]) seam(s, z, n, 0.8);
  for (const v of [0.27, 0.73]) { s.words('W-61  0012', -0.25, v, 0.075); s.words('HANDLE WITH CARE', -0.24, v - 0.1, 0.034, 'rgba(138,44,32,0.95)'); s.words('LIFT HERE', 0.33, v, 0.032); s.words('PARACHUTE', 1.14, v + 0.07, 0.034); s.panel(-1.05, v, 0.2, 0.16); s.panel(0.2, v + 0.13, 0.2, 0.13); s.panel(1.05, v - 0.05, 0.17, 0.12); }
  const line = [...nose(A + 0.04, 0.98, R, 0.76, 0.014, 20), [0.98, R], [1.3, R * 0.955], [1.66, R * 0.86], [B - 0.03, R * 0.825]];
  const f = gather(); f.add(turned([[A, 0], [A + 0.003, 0.012], [A + 0.05, 0.018], [A + 0.05, 0]], 14), STEEL); for (const [z, w] of [[0.78, 0.035], [0.98, 0.025]]) f.add(ring(z, R, w, 0.004), STEEL); { const p = wide(line, -1.35), q = wide(line, -1.32); f.add(turned([[-1.352, p - 0.003], [-1.349, p + 0.003], [-1.321, q + 0.003], [-1.318, q - 0.003]], 40), STEEL); }
  for (let i = 0; i < 24; i++) f.add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 6), EDGE, round((i / 24) * 6.2832, at(0, R + 0.004, 0.78)));
  for (const a of [HALF, -HALF]) { f.add(duct(0.16, 0.05, 0.016), EDGE, round(a, at(0, R - 0.002, 0.88))); } // the two rockets that spin it
  fins(f, { chord: 0.5, tip: 0.27, thick: 0.026, span: 0.152, sweep: 0.13, cap: 0.08 }, R - 0.022, 1.42, 0x9aa1a2); feet(f, 0.44, 0.04, 0.02, R - 0.02, 1.4, EDGE);
  for (const z of [-0.38, 0.38]) lug(f, z, R, 1.1); f.add(duct(1.1, 0.034, 0.013), 0x949b9c, round(Math.PI, at(0, R - 0.002, 0.2)));
  f.add(turned([[B - 0.05, 0.14], [B, 0.136], [B, 0.118], [B - 0.035, 0.113], [B - 0.035, 0]], 32), 0x454c4f); f.add(new THREE.TorusGeometry(0.075, 0.008, 6, 24), 0xb3a487, at(0, 0, B - 0.03)); f.add(new THREE.TorusGeometry(0.035, 0.008, 6, 18), 0xb3a487, at(0, 0, B - 0.03)); // the packed lines of the parachute
  return { body: body(line, A, B, 48), skin: std({ map: s.done(), roughness: 0.36, metalness: 0.42 }), fixed: f.done(), parts: common().parts };
});

// Its parachute, held to the ring in its tail by four straps: a swivel, sixteen lines and a canopy of bands with narrow gaps between them
const CORD = 0xb9b3a0;
const rod = (f, a, b, r, color) => { const d = b.clone().sub(a), l = d.length(); f.add(new THREE.CylinderGeometry(r, r, l, 5, 1, true), color, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); };
export function jetChute() {
  const geo = kit('jet-chute', () => {
    const f = gather(), P = (r, a, z) => new THREE.Vector3(Math.sin(a) * r, Math.cos(a) * r, z), N = 16, S = 6, turn = (2 * Math.PI) / N, hub = 0.95, rim = 3.3, R = 1.36;
    for (const a of X4) { rod(f, P(0.1, a, -0.02), P(0.085, a, 0.3), 0.009, 0x3a3c38); rod(f, P(0.085, a, 0.3), P(0.012, a, hub), 0.009, 0x3a3c38); } f.add(new THREE.CylinderGeometry(0.028, 0.028, 0.1, 12), STEEL, at(0, 0, hub, HALF));
    const at_ = (t, u) => { const r = R * Math.cos(t * 1.42) * (1 - 0.10 * (1 - t) ** 6), bulge = Math.sin(Math.PI * u) * 0.055 * (1 - t * 0.6); return [r * (1 + bulge), rim + 1.12 * Math.sin(t * 1.42) + bulge * 0.3]; }; // t: from the rim to the vent on top, u: across one gore
    for (let g = 0; g < N; g++) {
      rod(f, P(0.02, g * turn, hub + 0.03), P(at_(0, 0)[0], g * turn, rim), 0.0055, CORD);
      for (let b = 0; b < 9; b++) { // the bands of one gore
        const pos = [], uv = [], t0 = b / 9, t1 = (b + 0.86) / 9, put = (t, u) => { const [r, z] = at_(t, u), v = P(r, (g + u) * turn, z); pos.push(v.x, v.y, v.z); uv.push(u, t); };
        for (let i = 0; i < S; i++) { const u = i / S, w = (i + 1) / S; put(t0, u); put(t1, w); put(t0, w); put(t0, u); put(t1, u); put(t1, w); }
        const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setAttribute('normal', new THREE.Float32BufferAttribute(pos.flatMap((_, i) => (i % 3 ? [] : new THREE.Vector3(pos[i], pos[i + 1], (pos[i + 2] - rim) * 1.2).normalize().toArray())), 3)); f.add(q, g % 2 ? 0xd9d5c8 : b === 0 || b === 8 ? 0xa8542a : 0xc4622f);
      }
      for (let b = 0; b < 6; b++) { const p = at_(b / 6, 0), q = at_((b + 1) / 6, 0); rod(f, P(p[0], g * turn, p[1]), P(q[0], g * turn, q[1]), 0.005, CORD); } // the seams, which hold the bands together
    }
    return f.done();
  });
  return new THREE.Mesh(geo, common().bare);
}

const MAKE = { radar, heat, ship, bomb, sdb, nuke };
// One of them. userData.spread(k), on those that have wings: 0 folded, as in the bay, 1 open
export function jetStore(kind) {
  const k = MAKE[kind](), g = new THREE.Group(); mesh(k.body, k.skin, g); mesh(k.fixed, k.parts, g); if (k.dome) mesh(k.dome, glass(), g);
  if (kind === 'ship') {
    const W = [-1, 1].map((q) => { const o = mesh(k.wing, k.parts, g); o.position.set(q * SHIP.hinge[0], SHIP.hinge[1] - (q > 0 ? 0.034 : 0), SHIP.hinge[2]); o.rotation.order = 'YXZ'; return [o, q]; });
    g.userData.spread = (t) => { for (const [o, q] of W) flat(o, q, 0.035 + t * SHIP.open); }; // folded, one lies under the other along the belly
  }
  if (kind === 'sdb') {
    const W = [-1, 1].map((q) => [mesh(k.wing, k.parts, g), mesh(k.wing2, k.parts, g), q]);
    g.userData.spread = (t) => { const a = 0.02 + t * DIA.open, out = DIA.a * Math.sin(a), z = DIA.front + DIA.a * Math.cos(a), back = Math.sqrt(DIA.b ** 2 - out ** 2), b = Math.atan2(out, back); for (const [o, p, q] of W) { o.position.set(q * DIA.x, DIA.y, DIA.front); p.position.set(q * DIA.x, DIA.y - 0.013, z + back); flat(o, q, a); flat(p, q, Math.PI - b); } };
  }
  g.userData.spread?.(0); return g;
}
// Lays a blade flat, its tip `a` round from straight back, out to the side `q`
const AX = new THREE.Vector3(), AY = new THREE.Vector3(), AZ = new THREE.Vector3(), BASE = new THREE.Matrix4();
function flat(o, q, a) { AY.set(q * Math.sin(a), 0, Math.cos(a)); AX.set(0, q, 0); AZ.crossVectors(AX, AY); if (AZ.z < 0) { AX.negate(); AZ.negate(); } o.quaternion.setFromRotationMatrix(BASE.makeBasis(AX, AY, AZ)); }
