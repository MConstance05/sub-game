// The two ballistic missiles, life size, nose at -z and the middle at the origin: 'regular' has a pale nose, 'deep' a black one. Each comes apart where
// it does in flight: a first stage that burns out, a second one that carries it on, and the front, which comes down alone. The paint runs over all three.
import * as THREE from 'three';
import { glows } from './glow.js';
import { shared } from './water.js';
import { tools } from './missiles.js';
import { glareMaterial } from './submarine.js';

const { at, round, turned, body, sheet, std, kit, common, mesh } = tools, HALF = Math.PI / 2, TAU = Math.PI * 2, { sin, cos } = Math;
const NOSE = -5, CAP = -4.64, FAIRING = -2.92, FRONT = -2.05, JOINT = 0.24, TAIL = 4.93, R = 0.845, SIDES = 72; // where each part begins, and the radius
const W = 3072, H = 1536;
// Seconds after burnout: the first stage's flame dies and it is let go, the second lights, burns out and is let go
const CUT = 0.4, BURN = [0.8, 4], DROP = 4.55;
const STEEL = 0x8b9092, DARK = 0x17191a, PRIMER = 0x5b6157, FOIL = 0x9a7a3a, SOOT = 0x0c0d0e;
// Bands of paint from the tail to the nose, [from, to, colour]. A 'case' is a motor wound from black fibre, or painted over it
const LIVERY = {
  regular: { base: '#d9d8d1', cases: [[1.05, 4.42, '#1c1c1d'], [-1.98, -0.28, '#1c1c1d']], nose: null, tail: '#232526', number: '07', at: 2.42 },
  deep: { base: '#d9d8d1', cases: [[2.0, 4.1, '#8e2a1c'], [-1.1, 0.16, '#8e2a1c']], nose: [NOSE, -3.96, '#191a1b'], tail: '#d2d1ca', number: '12', at: 1.28 },
};
const HOOPS = [[4.28, 0.11], [2.92, 0.09], [1.32, 0.11], [-0.42, 0.09], [-1.72, 0.10]]; // where the motor cases are wound thicker
const hoop = (z) => HOOPS.reduce((s, [h, w]) => s + 0.012 * Math.min(1, Math.max(0, (w - Math.abs(z - h)) / 0.03)), R);
const along = (z0, z1) => { const zs = [z0, z1]; for (const [h, w] of HOOPS) for (const d of [-w, 0.03 - w, w - 0.03, w]) if (h + d > z0 && h + d < z1) zs.push(h + d); return zs.sort((a, b) => a - b).map((z) => [z, hoop(z)]); };
const noseAt = (z) => { const k = Math.min(1, Math.max(0, (z - CAP) / (FAIRING - CAP))); return 0.475 + (R - 0.475) * sin(k * HALF); };
const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---- paint -----------------------------------------------------------------
// Fibre wound to and fro round a motor case, `gap` apart. It meets itself on the other side
function weave(g, x0, x1, h, gap, style, width) {
  g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, h); g.clip(); g.strokeStyle = style; g.lineWidth = width; g.beginPath(); const n = Math.round(h / gap), long = x1 - x0;
  for (const s of [1.5, -1.5]) for (let i = -Math.ceil((long * 1.5) / h) * n; i < n + Math.ceil((long * 1.5) / h) * n; i++) { const y = ((i + 0.5) * h) / n; g.moveTo(x0, y); g.lineTo(x1, y + s * long); }
  g.stroke(); g.restore();
}
const COVERS = [[-2.48, 0.10, 0.36, 0.42], [-2.48, 0.38, 0.30, 0.30], [-2.48, 0.60, 0.36, 0.42], [-2.50, 0.86, 0.26, 0.30], [4.62, 0.13, 0.26, 0.36], [4.62, 0.63, 0.26, 0.36], [0.54, 0.42, 0.26, 0.34], [0.54, 0.92, 0.26, 0.34]]; // [middle, way round, long, high]
const SEAMS = [[CAP, 0], [FAIRING, 60], [FRONT, 0], [JOINT, 0], [0.98, 48], [4.47, 48], [-0.24, 48], [-2.02, 48]]; // each with its rivets
const DUCTS = [0.18, 0.68]; // the cable ducts, as shares of the way round

function skin(kind) {
  const L = LIVERY[kind], s = sheet(NOSE, TAIL, R, W, H, L.base, kind === 'deep' ? 91 : 37), { g, X, Y } = s, px = X(1) - X(0), py = H / (TAU * R), rand = random(kind === 'deep' ? 77 : 41);
  s.wear(0.75);
  for (let i = 0; i < 120; i++) { const x = rand() * W, l = (0.1 + rand() * 0.7) * px; g.fillStyle = `rgba(70,64,54,${0.03 + rand() * 0.07})`; g.fillRect(x, rand() * H, l, 1 + rand() * 5); } // rubbed as it slid past the pads of its tube
  s.band(4.47, TAIL - 4.47, L.tail);
  for (const [a, b, color] of L.cases) {
    const x0 = X(a), x1 = X(b), black = kind === 'regular'; s.band(a, b - a, color); weave(g, x0, x1, H, 13, black ? 'rgba(150,138,120,0.075)' : 'rgba(30,4,0,0.10)', 3); weave(g, x0, x1, H, 13, 'rgba(0,0,0,0.13)', 1.2);
    g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, H); g.clip();
    for (let i = 0; i < 70; i++) { const q = (0.1 + rand() * 0.4) * px, x = x0 + rand() * (x1 - x0), y = rand() * H, tone = i % 3 ? (black ? '134,112,84' : '205,120,90') : '0,0,0', d = g.createRadialGradient(0, 0, 0, 0, 0, q); d.addColorStop(0, `rgba(${tone},0.10)`); d.addColorStop(1, `rgba(${tone},0)`); for (const o of [-H, 0, H]) { g.save(); g.translate(x, y + o); g.scale(0.4, 1.5); g.fillStyle = d; g.fillRect(-q, -q, 2 * q, 2 * q); g.restore(); } } // resin that dried in uneven bands
    for (let i = 0; i < 16; i++) { const y = ((i + 0.5) / 16) * H; for (let k = 0; k < 9; k++) { g.fillStyle = `rgba(${black ? '172,164,150' : '238,190,170'},${0.02 + rand() * 0.06})`; g.fillRect(x0 + rand() * (x1 - x0) * 0.7, y - 26 + rand() * 52, (0.2 + rand() * 0.9) * px, 1 + rand() * 4); } } // the marks of the sixteen pads
    g.restore();
    for (const [h, w] of HOOPS) if (h > a && h < b) { g.fillStyle = black ? 'rgba(4,4,5,0.55)' : 'rgba(40,6,2,0.28)'; g.fillRect(X(h - w), 0, 2 * w * px, H); g.fillStyle = 'rgba(255,240,220,0.13)'; g.fillRect(X(h - w), 0, 2, H); g.fillRect(X(h + w) - 2, 0, 2, H); }
    for (const z of [a, b]) { g.fillStyle = 'rgba(10,10,10,0.45)'; g.fillRect(X(z) - 1.5, 0, 3, H); }
  }
  if (L.nose) { s.band(NOSE - 0.1, L.nose[1] - NOSE + 0.1, L.nose[2]); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(190,190,186,${0.02 + rand() * 0.05})`; g.fillRect(X(CAP) + rand() * 0.6 * px, rand() * H, (0.05 + rand() * 0.25) * px, 1 + rand() * 3); } }
  // Joints with their rivets, the two halves of the fairing, and covers with a screw every few centimetres
  const ink = (z) => (L.cases.some(([a, b]) => z > a && z < b) || (L.nose && z < L.nose[1]) || (z > 4.47 && kind === 'regular') ? 'rgba(216,215,206,0.92)' : 'rgba(26,28,30,0.9)');
  const rivet = (x, y, r = 2.6) => { g.fillStyle = 'rgba(20,22,24,0.55)'; g.beginPath(); g.arc(x + 0.8, y + 0.8, r, 0, 7); g.fill(); g.fillStyle = 'rgba(205,205,200,0.6)'; g.beginPath(); g.arc(x, y, r * 0.7, 0, 7); g.fill(); };
  for (const [z, n] of SEAMS) { g.fillStyle = 'rgba(14,16,18,0.8)'; g.fillRect(X(z) - 2, 0, 4, H); g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(X(z) + 2, 0, 1.5, H); for (const d of [-0.055, 0.055]) for (let i = 0; i < n; i++) rivet(X(z + d), ((i + 0.5) / n) * H); }
  for (const v of [0.43, 0.93]) { g.fillStyle = 'rgba(14,16,18,0.7)'; g.fillRect(X(CAP), Y(v) - 1.5, X(FAIRING) - X(CAP), 3); for (let z = CAP + 0.1; z < FAIRING - 0.05; z += 0.085) for (const d of [-13, 13]) rivet(X(z), Y(v) + d, 2.2); }
  for (const [z, v, l, h] of COVERS) { s.panel(z - l / 2, v, l, h, false); const x = X(z), y = Y(v); for (let i = 0; i <= 5; i++) for (const e of [-1, 1]) { rivet(x + (i / 5 - 0.5) * (l - 0.05) * px, y + e * (h / 2 - 0.025) * py, 2); if (i && i < 5) rivet(x + e * (l / 2 - 0.025) * px, y + (i / 5 - 0.5) * (h - 0.05) * py, 2); } }
  for (let i = 0; i < 12; i++) s.slot(-2.86, (i + 0.5) / 12, 0.022, 0.022); // vents
  // What is written on it. Its number is a made-up one
  for (const v of [0.30, 0.80]) {
    s.words(L.number, L.at, v, 0.52, ink(L.at)); s.words('SECOND STAGE', -0.8, v, 0.06, ink(-0.8)); s.words('FIRST STAGE MOTOR', 3.4, v, 0.075, ink(3.4)); s.words('NO STEP', 4.62, v - 0.05, 0.06, ink(4.62)); s.words('EQUIPMENT SECTION', -2.5, v - 0.04, 0.045, ink(-2.5));
    s.words('NO HOIST FORWARD OF THIS LINE', -3.42, v, 0.042, ink(-3.42)); s.words('CAUTION', 0.54, v + 0.012, 0.065, '#8e1f16'); s.words('EXPLOSIVE BOLTS', 0.54, v - 0.004, 0.034, '#8e1f16'); s.words('GROUND HERE', 0.54, v - 0.035, 0.034, ink(0.54));
  }
  for (const v of [0.43, 0.93]) { for (const [a, b] of kind === 'deep' ? [[2.12, 3.98]] : [[1.55, 2.7], [3.05, 4.05]]) { g.fillStyle = 'rgba(214,213,205,0.9)'; g.fillRect(X(a), Y(v) - 0.03 * py, (b - a) * px, 0.06 * py); } } // lines that show in film how it turns
  for (let i = 0; i < 16; i++) if (i % 2) { g.fillStyle = 'rgba(24,25,26,0.95)'; g.fillRect(X(0.76), (i / 16) * H, 0.14 * px, H / 16); } // and a ring of squares
  s.soot(4.2, TAIL, 0.7, '14,12,11'); const t = s.done(); t.anisotropy = 16; return t;
}

// Red: how high the skin stands. Green: how rough it is. Both missiles are built alike, so they share it
function relief() {
  const c = document.createElement('canvas'), w = 2048, h = 1024; c.width = w; c.height = h; const g = c.getContext('2d'), px = w / (TAIL - NOSE), py = h / (TAU * R), X = (z) => (z - NOSE) * px, Y = (v) => (1 - v) * h, rand = random(5);
  g.fillStyle = 'rgb(128,105,0)'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(128,${rand() < 0.5 ? 60 : 170},0,0.10)`; g.fillRect(rand() * w, rand() * h, 20 + rand() * 220, 1 + rand() * 7); } // handled, wiped and rained on
  for (const [a, b] of LIVERY.regular.cases) { g.fillStyle = 'rgb(128,122,0)'; g.fillRect(X(a), 0, (b - a) * px, h); weave(g, X(a), X(b), h, 8.7, 'rgb(142,104,0)', 2.4); for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(128,${rand() < 0.5 ? 80 : 165},0,0.14)`; g.fillRect(X(a) + rand() * (b - a) * px, rand() * h, 4 + rand() * 40, 20 + rand() * 160); } }
  for (const [z, n] of SEAMS) { g.fillStyle = 'rgb(108,170,0)'; g.fillRect(X(z) - 1.5, 0, 3, h); for (const d of [-0.055, 0.055]) for (let i = 0; i < n; i++) { g.fillStyle = 'rgb(146,95,0)'; g.beginPath(); g.arc(X(z + d), ((i + 0.5) / n) * h, 2, 0, 7); g.fill(); } }
  for (const v of [0.43, 0.93]) { g.fillStyle = 'rgb(108,170,0)'; g.fillRect(X(CAP), Y(v) - 1, X(FAIRING) - X(CAP), 2); }
  for (const [z, v, l, q] of COVERS) { g.fillStyle = 'rgb(108,160,0)'; g.fillRect(X(z - l / 2) - 1.5, Y(v) - (q / 2) * py - 1.5, l * px + 3, q * py + 3); g.fillStyle = 'rgb(133,95,0)'; g.fillRect(X(z - l / 2) + 1, Y(v) - (q / 2) * py + 1, l * px - 2, q * py - 2); }
  const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

// ---- shapes ----------------------------------------------------------------
// A cable duct that lies on the body from z0 to z1, with ends that slope down to it
function duct(z0, z1, wide, high) {
  const p = [], uv = [], idx = [], N = 12, rows = [[z0, 0], [z0 + 0.05, 0.55], [z0 + 0.11, 0.9], [z0 + 0.17, 1], [z1 - 0.17, 1], [z1 - 0.11, 0.9], [z1 - 0.05, 0.55], [z1, 0]];
  rows.forEach(([z, k]) => { for (let i = 0; i <= N; i++) { const u = (i / N) * 2 - 1, a = (u * wide * (0.62 + 0.38 * k)) / 2 / R, r = R - 0.012 + (0.012 + high * k) * (1 - Math.abs(u) ** 5) ** 0.7; p.push(sin(a) * r, cos(a) * r, z); uv.push(0, 0); } });
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < N; i++) { const q = j * (N + 1) + i; idx.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const rod = (r, long, n = 8, r2 = r) => new THREE.CylinderGeometry(r2, r, long, n), box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const sharp = (line) => line.flatMap((p, i) => (i && i < line.length - 1 ? [p, p] : [p])); // each place given twice, which keeps its edge sharp
const between = (a, b) => { const d = b.clone().sub(a); return new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), new THREE.Vector3(1, d.length(), 1)); };
const strut = (f, r, color, a, b, n = 8) => f.add(rod(r, 1, n), color, between(new THREE.Vector3(...a), new THREE.Vector3(...b)));
const ring = (f, z, w, high, color) => f.add(turned(sharp([[z - w, R - 0.01], [z - w + 0.006, R + high], [z + w - 0.006, R + high], [z + w, R - 0.01]]), SIDES), color);
const bolts = (f, z, n, r, out, color = STEEL) => { for (let i = 0; i < n; i++) f.add(rod(r, 0.016, 6), color, round(((i + 0.5) / n) * TAU, at(0, out, z))); };
// A nozzle from its throat at z to its mouth `len` behind, with the rings that stiffen it, dark inside
function nozzle(f, z, len, throat, mouth) {
  const wall = (k) => throat + (mouth - throat) * sin(k * HALF * 0.86) / sin(HALF * 0.86), out = [], inn = []; for (let i = 0; i <= 14; i++) { out.push([z + (len * i) / 14, wall(i / 14) + 0.022]); inn.push([z + len * (1 - i / 14), wall(1 - i / 14)]); }
  f.add(turned([[z - 0.12, throat * 1.5], [z - 0.02, throat * 1.35], ...out], 56), 0x37322d); f.add(turned(sharp([out.at(-1), [z + len + 0.012, mouth + 0.016], [z + len + 0.012, mouth + 0.004], inn[0]]), 56), 0x6f6a62); f.add(turned([...inn, [z - 0.03, 0]], 56), 0x15120f);
  for (const k of [0.35, 0.62, 0.86]) f.add(turned(sharp([[z + len * k - 0.018, wall(k) + 0.012], [z + len * k - 0.012, wall(k) + 0.042], [z + len * k + 0.012, wall(k) + 0.046], [z + len * k + 0.018, wall(k) + 0.02]]), 56), 0x57514a);
}
function ducts(f, z0, z1, wide = 0.21, high = 0.05) {
  for (const v of DUCTS) { const a = v * TAU - Math.PI; f.add(duct(z0, z1, wide, high), 0xcfcec6, round(a, at(0, 0, 0))); const n = Math.max(1, Math.round((z1 - z0) / 0.85)); for (let i = 0; i < n; i++) { const z = z0 + ((i + 0.5) / n) * (z1 - z0); f.add(box(wide + 0.05, 0.007, 0.035), 0x9a9c98, round(a, at(0, R + high - 0.002, z))); for (const s of [-1, 1]) f.add(box(0.03, high + 0.012, 0.035), 0x9a9c98, round(a, at(s * (wide / 2 + 0.012), R + high / 2 - 0.006, z))); } }
}

function front() { // the fairing over what it carries, and the section that steers it
  const f = tools.gather(), dome = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * 1.22; return [NOSE + (0.352 * (1 - cos(a))) / (1 - cos(1.22)), (0.468 * sin(a)) / sin(1.22)]; }), line = [...dome, [CAP - 0.002, 0.462], [CAP + 0.002, 0.462], [CAP + 0.008, 0.478]];
  for (let i = 1; i <= 22; i++) { const z = CAP + ((FAIRING - CAP) * i) / 22; line.push([z, noseAt(z)]); } line.push([FRONT, R]);
  bolts(f, FRONT - 0.045, 40, 0.012, R + 0.012); ring(f, FRONT - 0.045, 0.045, 0.012, 0xb9b9b2);
  for (let i = 0; i < 8; i++) f.add(rod(0.026, 0.014, 12), 0xaeb0ac, round(((i + 0.25) / 8) * TAU, at(0, R + 0.001, FAIRING + 0.17)));
  for (let i = 0; i < 4; i++) f.add(box(0.15, 0.014, 0.075), 0x3d4143, round((i / 4) * TAU + 0.35, at(0, R - 0.002, -2.2)));
  // Its back, seen once the second stage has gone: a deck let into the rim, tanks in foil, and small engines to steer by
  f.add(turned(sharp([[FRONT, R], [FRONT, 0.79], [FRONT - 0.2, 0.79]]), SIDES), 0x9b9d99); f.add(turned([[FRONT - 0.2, 0.8], [FRONT - 0.2, 0]], SIDES), 0x4b4f4d);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; f.add(new THREE.SphereGeometry(0.17, 20, 12), FOIL, round(a, at(0, 0.47, FRONT - 0.17))); f.add(box(0.2, 0.17, 0.1), PRIMER, round(a + 0.785, at(0, 0.56, FRONT - 0.15))); for (const x of [-0.07, 0.07]) f.add(turned([[0, 0.016], [0.09, 0.036], [0.09, 0.036], [0.088, 0.031], [0.01, 0]], 14), 0x2b2a28, round(a + 0.785, at(x, 0.71, FRONT - 0.13))); strut(f, 0.012, STEEL, [cos(a) * 0.12, sin(a) * 0.12, FRONT - 0.17], [cos(a) * 0.68, sin(a) * 0.68, FRONT - 0.17], 6); }
  f.add(turned([[FRONT - 0.21, 0.1], [FRONT - 0.12, 0.09], [FRONT - 0.02, 0.17], [FRONT - 0.02, 0.17], [FRONT - 0.025, 0.155], [FRONT - 0.11, 0.05], [FRONT - 0.11, 0]], 28), 0x2f2b27);
  ducts(f, -2.72, FRONT - 0.12, 0.17, 0.035); return [line, f.done()];
}
function second() {
  const f = tools.gather(); for (const z of [FRONT + 0.045, JOINT - 0.045]) { ring(f, z, 0.045, 0.012, 0xb9b9b2); bolts(f, z, 40, 0.012, R + 0.012); }
  f.add(turned(sharp([[FRONT + 0.2, 0.79], [FRONT, 0.79], [FRONT, R]]), SIDES), 0x9b9d99); f.add(turned([[FRONT + 0.03, 0], [FRONT + 0.05, 0.3], [FRONT + 0.11, 0.56], [FRONT + 0.21, 0.8]], SIDES), 0x24221f); // the dome of its motor
  f.add(turned(sharp([[JOINT, R], [JOINT, 0.8], [JOINT - 0.28, 0.8]]), SIDES), 0x9b9d99); f.add(turned([[JOINT - 0.29, 0.81], [JOINT - 0.12, 0.6], [JOINT - 0.02, 0.36], [JOINT + 0.01, 0.17]], SIDES), 0x24221f); nozzle(f, JOINT - 0.02, 0.46, 0.11, 0.36);
  for (let i = 0; i < 2; i++) { const a = i * HALF + 0.5; strut(f, 0.028, 0x777c7d, [cos(a) * 0.68, sin(a) * 0.68, JOINT - 0.1], [cos(a) * 0.29, sin(a) * 0.29, JOINT + 0.13]); }
  ducts(f, FRONT + 0.13, JOINT - 0.13); return [along(FRONT, JOINT), f.done()];
}
function first() {
  const f = tools.gather(); ring(f, JOINT + 0.045, 0.045, 0.012, 0xb9b9b2); bolts(f, JOINT + 0.045, 40, 0.012, R + 0.012);
  f.add(turned(sharp([[1.14, 0.8], [JOINT, 0.8], [JOINT, R]]), SIDES), 0x9b9d99); f.add(turned([[0.88, 0], [0.9, 0.3], [0.97, 0.56], [1.15, 0.81]], SIDES), 0x24221f); for (let i = 0; i < 12; i++) f.add(box(0.03, 0.03, 0.72), 0x7f8380, round((i / 12) * TAU, at(0, 0.79, 0.66))); // the hollow joint between the stages, stiffened by ribs
  // The tail: a rim, the blanket that keeps the heat out, and the nozzle with the two rams that swing it
  f.add(turned(sharp([[4.80, R - 0.01], [4.812, R + 0.014], [4.925, R + 0.014], [4.965, R - 0.012], [4.965, 0.79], [4.74, 0.79]]), SIDES), 0x4a4d4e); bolts(f, 4.87, 28, 0.013, R + 0.016, 0x2a2c2d);
  f.add(turned([[4.74, 0.8], [4.81, 0.745], [4.77, 0.7], [4.83, 0.645], [4.785, 0.6], [4.83, 0.55], [4.77, 0.5], [4.72, 0.42], [4.6, 0.34]], SIDES), 0x35322e); nozzle(f, 4.62, 0.58, 0.19, 0.53);
  for (let i = 0; i < 2; i++) { const a = i * HALF + 0.3; strut(f, 0.036, 0x6d7273, [cos(a) * 0.72, sin(a) * 0.72, 4.76], [cos(a) * 0.45, sin(a) * 0.45, 4.93]); }
  for (let i = 0; i < 2; i++) { const a = i * Math.PI + 1.15, m = (o) => round(a, o); f.add(box(0.2, 0.03, 0.15), PRIMER, m(at(0, R + 0.004, 4.62))); f.add(box(0.14, 0.02, 0.09), DARK, m(at(0, R + 0.024, 4.62))); for (const x of [-0.04, 0, 0.04]) f.add(rod(0.011, 0.012, 8), 0xa88a45, m(at(x, R + 0.036, 4.62))); } // the plugs that joined it to the boat
  for (let i = 0; i < 4; i++) f.add(rod(0.04, 0.018, 14), 0x8b8d8a, round((i / 4) * TAU + 0.62, at(0, R + 0.002, 0.44))); // where the crane takes hold
  ducts(f, JOINT + 0.13, 4.42); return [along(JOINT, 4.92), f.done()];
}
const PARTS = { front, second, first };
const shapes = () => kit('ballistic', () => { const o = { relief: relief() }; for (const [name, make] of Object.entries(PARTS)) { const [line, fixed] = make(); o[name] = [body(line, NOSE, TAIL, SIDES), fixed]; } return o; });
const paint = (kind) => kit('ballistic-' + kind, () => { const k = shapes(); return std({ map: skin(kind), bumpMap: k.relief, bumpScale: 1.1, roughnessMap: k.relief, roughness: 1, metalness: 0.04 }); });
function part(name, kind) { const g = new THREE.Group(), [skinned, fixed] = shapes()[name]; mesh(skinned, paint(kind), g); mesh(fixed, common().parts, g); return g; }

// The air in front of the nose on the way down, squeezed until it glows, and torn away along the body behind it
let heatKit;
function heat() {
  heatKit ??= {
    shape: turned([[-5.16, 0], [-5.14, 0.16], [-5.07, 0.34], [-4.9, 0.54], [-4.5, 0.74], [-3.8, 0.94], [-2.6, 1.08], [-0.5, 1.1], [2.5, 0.98], [6, 0.7], [10, 0.3], [13, 0.02]], 40),
    mat: glows(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uHeat: { value: 0 } },
      vertexShader: 'varying vec3 vN, vV, vP; void main() { vP = position; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec3 vN, vV, vP; uniform float uTime, uHeat;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float back = vP.z + 5.16, a = atan(vP.x, vP.y), run = back * 0.35 - uTime * 30.0, streak = n(vec2(sin(a) * 5.0 + 9.0, run)) * 0.55 + n(vec2(cos(a) * 9.0, run * 1.9)) * 0.45;
          float edge = abs(dot(normalize(vN), normalize(vV))), nose = exp(-back * 1.15), tail = exp(-back * 0.17) * smoothstep(0.12, 0.85, streak + 0.3 * exp(-back * 0.4));
          float f = nose * (0.55 + 0.45 * edge) + tail * 0.85 * smoothstep(0.0, 0.9, edge) * smoothstep(18.0, 9.0, back);
          vec3 c = mix(vec3(1.0, 0.40, 0.12), vec3(1.0, 0.68, 0.30), smoothstep(0.1, 0.5, f)); c = mix(c, vec3(1.0, 0.93, 0.78), smoothstep(0.5, 0.95, f));
          gl_FragColor = vec4(c * (1.0 + 0.8 * nose), clamp(f * uHeat, 0.0, 0.96));
        }`,
    })),
  };
  const o = new THREE.Mesh(heatKit.shape, heatKit.mat.clone()); o.material.uniforms.uTime = shared.uTime; o.material.glows = true; o.renderOrder = 6.2; return o; // over the sea, which is drawn at 5
}

// What falls away: the 'first' stage or the 'second'
export function createStage(kind = 'regular', name = 'first') { const g = new THREE.Group(), o = part(name, kind); o.position.z = name === 'first' ? -2.6 : 0.9; g.add(o); g.rotation.order = 'YXZ'; return g; } // turns over about its own middle
export const STAGE_AT = { first: 2.6, second: -0.9 }; // where the middle of each is on the whole missile

export function createIcbm(kind = 'regular') {
  const g = new THREE.Group(), nose = part('front', kind), two = part('second', kind), one = part('first', kind), flames = [[5.1, 1], [0.6, 0.6]].map(([z, size]) => { const o = nukeFlame(), halo = new THREE.Sprite(glareMaterial()); halo.position.z = 3; halo.renderOrder = 6.1; o.add(halo); o.position.z = z; o.userData = { halo, size }; return o; }), hot = heat();
  const spark = new THREE.Sprite(glareMaterial()); spark.position.z = -4.9; spark.renderOrder = 6.25; g.add(nose, two, one, ...flames, hot, spark); g.rotation.order = 'YXZ';
  const u = g.userData; let alone = -1, heated = 0; u.burning = false;
  // stage as in the snapshots. dy: how steeply it climbs, 1 straight up. Gives the name of a stage that has just been let go
  u.animate = (dt, stage, dy = 1) => {
    let gone; const was = two.visible; if (stage === 3) { if (alone < 0) alone = dy > 0.6 ? 0 : 99; else alone += dt; }
    const had = one.visible; one.visible = stage < 3 || (stage === 3 && alone < CUT); two.visible = stage < 3 || (stage === 3 && alone < DROP); if (was && !two.visible && alone < 90 && stage === 3) gone = 'second'; if (had && !one.visible) gone = 'first';
    const ends = stage === 3 ? Math.max(0, 1 - alone / CUT) ** 1.3 : stage === 2 ? 1 : 0, second = stage === 3 ? Math.max(0, Math.min(1, (alone - BURN[0]) / 0.3, (BURN[1] - alone) / 0.45)) : 0; // a motor takes a moment to catch, and to die
    u.lit = !u.burning && second > 0 && alone < BURN[0] + 0.3; u.burning = second > 0; u.thrust = Math.max(ends, second); u.alone = alone; [ends, second].forEach((k, i) => { flames[i].visible = k > 0.03; flames[i].userData.power = k; });
    for (const o of flames) if (o.visible) { const k = o.userData.power, j = (0.92 + Math.random() * 0.16) * o.userData.size * (0.45 + 0.55 * k), long = (0.92 + Math.random() * 0.2) * o.userData.size * k; o.scale.set(j, j, long); o.userData.halo.scale.setScalar(30 * k * (0.92 + Math.random() * 0.16)); }
    heated += ((stage === 3 && dy < 0 ? Math.min(1, -dy * 1.5) : 0) - heated) * Math.min(1, dt * 1.2); hot.visible = spark.visible = heated > 0.02; if (hot.visible) { hot.material.uniforms.uHeat.value = heated * (0.92 + Math.random() * 0.08); spark.scale.setScalar((9 + Math.random() * 1.5) * heated); }
    return gone;
  };
  return g;
}

// Burning solid fuel: a blinding core that swells as it leaves the bell, inside a ragged sheath of yellow fire
let flameKit;
function nukeFlame() {
  flameKit ??= (() => {
    const cone = (rows, seg = 28) => { const geo = new THREE.LatheGeometry(rows.map(([r, z]) => new THREE.Vector2(r, z)), seg); return geo.rotateX(Math.PI / 2); };
    const fire = (hot, cool, long, rough, edge) => glows(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.uTime, uHot: { value: new THREE.Vector3(...hot) }, uCool: { value: new THREE.Vector3(...cool) } },
      vertexShader: `varying float vL; varying vec3 vN, vV, vP; uniform float uTime;
        void main() {
          vL = clamp(position.z / ${long.toFixed(1)}, 0.0, 1.0); vP = position; vec3 q = position;
          q.xy *= 1.0 + ${rough.toFixed(2)} * vL * (sin(uTime * 61.0 - q.z * 1.7) + 0.6 * sin(uTime * 97.0 - q.z * 3.1 + q.x * 2.0));
          vec4 p = modelViewMatrix * vec4(q, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `varying float vL; varying vec3 vN, vV, vP; uniform float uTime; uniform vec3 uHot, uCool;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float a = atan(vP.x, vP.y) * 3.0, z = vP.z * 0.55 - uTime * 26.0, licks = n(vec2(sin(a) * 1.6, z)) * 0.6 + n(vec2(cos(a) * 2.9 + 7.0, z * 2.3)) * 0.4;
          float face = pow(abs(dot(normalize(vN), normalize(vV))), ${edge.toFixed(1)}), f = face * smoothstep(1.0, 0.25, vL + (licks - 0.5) * 0.7 * vL) * (0.65 + 0.7 * licks) * smoothstep(0.0, 0.012, vL);
          gl_FragColor = vec4(mix(uHot, uCool, smoothstep(0.05, 0.8, vL + 0.2 * (0.5 - licks))) * f, 1.0);
        }`,
    }));
    return {
      core: cone([[0.42, 0], [0.62, 1], [0.78, 2.6], [0.8, 5], [0.66, 9], [0.3, 13], [0.02, 15]]), sheath: cone([[0.5, 0], [1.0, 1.4], [1.45, 4], [1.8, 9], [1.9, 15], [1.5, 22], [0.5, 28]]),
      hot: fire([2.6, 2.3, 1.75], [1.7, 1.0, 0.35], 15, 0.05, 0.9), warm: fire([1.35, 0.78, 0.3], [0.75, 0.24, 0.05], 28, 0.1, 1.5),
    };
  })();
  const g = new THREE.Group(); g.add(new THREE.Mesh(flameKit.sheath, flameKit.warm), new THREE.Mesh(flameKit.core, flameKit.hot)); for (const o of g.children) o.renderOrder = 6.2; // over the sea (5), which hid it, and over the smoke it stands in
  return g;
}


// The charge that cuts a stage free: a ring of sparks and a flat ring of gas thrown out from the joint. d: the way the missile points. v: its speed
export function cutFree(fx, x, y, z, d, v, big) {
  const side = Math.hypot(d.x, d.z) || 1, a = side < 0.02 ? [1, 0, 0] : [-d.z / side, 0, d.x / side], b = [a[1] * d.z - a[2] * d.y, a[2] * d.x - a[0] * d.z, a[0] * d.y - a[1] * d.x];
  const ring = (kind, n, r, out, along, size, life, growth, alpha) => { for (let i = 0; i < n; i++) {
    const t = (i + Math.random()) / n * TAU, c = Math.cos(t), s = Math.sin(t), q = out * (0.55 + Math.random() * 0.7), w = v + (Math.random() - 0.6) * along, o = [0, 1, 2].map((k) => a[k] * c + b[k] * s);
    fx.emit(kind, x + o[0] * r, y + o[1] * r, z + o[2] * r, d.x * w + o[0] * q, d.y * w + o[1] * q, d.z * w + o[2] * q, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.8), growth, alpha);
  } };
  const k = big ? 1 : 0.7; fx.flash(x, y, z, 2600 * k, 0.16, 0xffe0b8);
  ring('tracer', 130 * k, 1, 19, 8, 0.2, 0.7, 0, 1); ring('glow', 14 * k, 0.9, 5, 1, 1.5, 0.12, 0.6, 0.8); ring('smoke', 70 * k, 1.1, 13, 6, 0.9, 1.5, 3.4, 0.4);
}
