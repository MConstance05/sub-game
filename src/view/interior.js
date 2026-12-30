// What is inside the submarine, seen only where a weapon has opened the hull or it has broken apart. From
// the bow: sonar sphere, torpedo room, cruise missiles, control room and bunks, the two rows of nuclear missiles,
// reactor, engine room, shaft. The tubes stand where the hatches of the new hull are.
// It is one mesh, drawn only for a damaged boat, and the same holes and breaks are cut through it.
import * as THREE from 'three';
import { USUAL } from '../boats/index.js';
import { radiusAt } from './hull.js';
import { collector, random, box, tube, ring, HALF } from './fittings.js';

export const inner = (z) => radiusAt(z) - USUAL.hull.gap; // the pressure hull, inside the outer skin
const ROOMS = [...USUAL.rooms.map((r) => r.from), USUAL.rooms.at(-1).to]; // bulkheads
const LOW = -1.7, HIGH = 1.75; // the two decks

export function buildInterior() {
  const { add: put, done } = collector(), rnd = random(4711), pick = (...a) => a[Math.floor(rnd() * a.length)];
  // The reactor and the engines are drawn smaller and further aft, to make room for the missiles: K is how small, A on the old plan lies at B, D lower
  let K = 1, A = 0, B = 0, D = 0; const plan = (k, a, b, d) => { K = k; A = a; B = b; D = d; };
  const add = (geo, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => put(geo, col, x * K, y * K + D, (z - A) * K + B, rx, ry, rz, sx * K, sy * K, sz * K);
  const wide = (y, z) => Math.sqrt(Math.max(0.2, inner((z - A) * K + B) ** 2 - (y * K + D) ** 2)) / K; // half the room's width at a height
  // A tube at a slant: its mouth, the way out, and how far down it starts and ends
  const slant = (r, col, [x, y, z], [i, j, k], a, b, seg = 22) => { const g = new THREE.CylinderGeometry(r, r, b - a, seg), m = (a + b) / 2, d = new THREE.Vector3(i, j, k).normalize(); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); add(g, col, x + d.x * m, y + d.y * m, z + d.z * m); };
  const along = (r, col, x, y, z0, z1, seg = 10) => add(tube(r, r, seg), col, x, y, (z0 + z1) / 2, HALF, 0, 0, 1, z1 - z0, 1);
  const upright = (r, col, x, y0, y1, z, seg = 14) => add(tube(r, r, seg), col, x, (y0 + y1) / 2, z, 0, 0, 0, 1, y1 - y0, 1);
  const across = (r, col, x0, x1, y, z, seg = 10) => add(tube(r, r, seg), col, (x0 + x1) / 2, y, z, 0, 0, HALF, 1, x1 - x0, 1);
  const ball = (r, col, x, y, z, seg = 18) => add(new THREE.SphereGeometry(r, seg, seg / 2), col, x, y, z);
  const block = (col, x, y, z, w, h, l) => add(box, col, x, y, z, 0, 0, 0, w, h, l);
  const flange = (r, col, x, y, z) => add(tube(r * 1.3, r * 1.3, 12), col, x, y, z, HALF, 0, 0, 1, 0.16, 1);

  // Pressure hull: plating, ring frames, and pipes, cable trays and lamps running along the walls
  for (let z = -43.5; z < 45; z += 3) {
    const e = Math.min(45, z + 3);
    add(new THREE.CylinderGeometry(inner(e), inner(z), 1, 44, 1, true), 'wall', 0, 0, (z + e) / 2, HALF, 0, 0, 1, e - z, 1);
  }
  for (let z = -42.5; z < 45; z += 1.5) add(new THREE.TorusGeometry(inner(z) - 0.12, 0.09, 4, 40), 'zinc', 0, 0, z);
  for (let i = 0; i + 1 < ROOMS.length; i++) {
    const a = ROOMS[i], b = ROOMS[i + 1], m = Math.min(inner(a), inner(b));
    for (let k = 0; k < 15; k++) { // some runs stop short, some have valves. In the missile room they pass below the slanting tubes
      const t0 = 0.55 + rnd() * 1.75, t = i === 1 && t0 > 0.68 && t0 < 1.2 ? t0 + 0.52 : t0, s = rnd() < 0.5 ? -1 : 1, q = m - 0.32 - rnd() * 0.3, r = 0.05 + rnd() ** 2 * 0.17, z0 = a + 0.2, z1 = rnd() < 0.7 ? b - 0.2 : a + (b - a) * (0.4 + rnd() * 0.5);
      const x = s * Math.sin(t) * q, y = Math.cos(t) * q;
      along(r, pick('pipe', 'zinc', 'lagging', 'lagging', 'cable', 'machine'), x, y, z0, z1, 8);
      for (let z = z0 + 1; z < z1; z += 3.2) flange(r, 'zinc', x, y, z);
      if (k % 4 === 0) add(ring(0.24, 0.045, 14), 'valve', x * 0.9, y * 0.9, z0 + rnd() * (z1 - z0), 0, HALF, 0);
    }
    for (const s of [-1, 1]) block('cable', s * m * 0.42, m * 0.84, (a + b) / 2, 0.55, 0.12, b - a - 0.6);
    for (let z = a + 2; z < b - 1; z += 3.6) for (const y of [HIGH - 0.24, m * 0.86]) block('lamp', 0, y, z, 0.16, 0.06, 1.1);
  }

  // Bulkheads, each with a round door, stiffeners and pipes passing through
  for (const z of ROOMS) {
    const r = inner(z);
    add(tube(r, r, 44), 'wall', 0, 0, z, HALF, 0, 0, 1, 0.22, 1);
    for (const s of [-1, 1]) {
      for (let x = -r + 1; x < r; x += 1.25) { const h = Math.sqrt(r * r - x * x) * 1.9; block('zinc', x, 0, z + s * 0.17, 0.09, h, 0.16); }
      if (r > 3) { add(ring(0.78, 0.12, 24), 'dark', 0.9, LOW + 1.15, z + s * 0.2); add(tube(0.74, 0.74, 24), 'machine', 0.9, LOW + 1.15, z + s * 0.2, HALF, 0, 0, 1, 0.14, 1); add(ring(0.3, 0.05, 14), 'metal', 0.9, LOW + 1.15, z + s * 0.36); }
    }
  }

  // Decks, as plating over beams. The reactor space has none, and the engine room only side walkways
  const deck = (y, z0, z1) => {
    for (let z = z0; z < z1 - 0.1; z += 1.5) {
      const l = Math.min(1.5, z1 - z), w = wide(y, z + l / 2);
      block('deck', 0, y, z + l / 2, w * 1.98, 0.07, l - 0.03);
      block('zinc', 0, y - 0.19, z + 0.05, w * 1.94, 0.3, 0.09);
    }
    for (const x of [-1.8, 0, 1.8]) block('dark', x, y - 0.17, (z0 + z1) / 2, 0.1, 0.24, z1 - z0);
  };
  for (const y of [LOW, HIGH]) { deck(y, -43.3, -37.1); deck(y, -23.3, -6.2); }

  // Bow: the sonar sphere, studded with its sensors
  ball(2.75, 'rubber', 0, -0.3, -47.2, 28);
  for (let i = 0; i < 130; i++) { const y = 1 - (i / 129) * 2, a = i * 2.39996, q = Math.sqrt(1 - y * y); add(tube(0.13, 0.13, 8), 'zinc', Math.cos(a) * q * 2.78, y * 2.78 - 0.3, Math.sin(a) * q * 2.78 - 47.2, y > 0 ? Math.acos(y) * Math.sin(a) : -Math.acos(-y) * Math.sin(a), 0, y > 0 ? -Math.acos(y) * Math.cos(a) : Math.acos(-y) * Math.cos(a), 1, 0.12, 1); }

  // Torpedo room: the four tubes angle out through the sides of the bow, with the spare weapons on racks between them
  const weapon = (x, y, z, l) => { along(0.29, 'weapon', x, y, z, z + l, 14); ball(0.29, 'dark', x, y, z, 12); add(tube(0.13, 0.29, 12), 'metal', x, y, z + l + 0.3, HALF, 0, 0, 1, 0.6, 1); for (const q of [0.25, 0.72]) add(tube(0.305, 0.305, 14), 'white', x, y, z + l * q, HALF, 0, 0, 1, 0.12, 1); };
  const breech = (r, p, d, a, b) => { slant(r, 'zinc', p, d, a, b, 26); for (let q = a + 0.6; q < b; q += 2.1) slant(r * 1.12, 'bronze', p, d, q, q + 0.16, 26); slant(r * 0.93, 'metal', p, d, a - 0.16, a, 26); slant(r * 0.4, 'valve', p, d, a - 0.3, a - 0.16, 14); };
  for (const s of [-1, 1]) for (const [x, y] of [[5.285, 0.37], [5.107, -1.407]]) breech(0.7, [s * x, y, -45], [s * 0.1898, -0.0179, -0.9817], -12.8, -3.6);
  for (const s of [-1, 1]) for (const x of [0.45, 1.25, 2.05]) for (const y of [-1.2, -0.35, 0.5]) { weapon(s * x, y, -42.7, 4.4); if (y < 0.4) for (const z of [-41.9, -39.2]) block('machine', s * x, y - 0.36, z, 0.8, 0.12, 0.22); }
  for (const s of [-1, 1]) for (const x of [0.86, 2.48]) for (const z of [-41.9, -39.2]) block('machine', s * x, -0.4, z, 0.1, 2.5, 0.2);
  for (let i = 0; i < 8; i++) block(pick('machine', 'dark', 'wall'), (rnd() - 0.5) * 6, HIGH + 0.75, -42.7 + i * 0.72, 0.9 + rnd(), 1.4, 0.6); // stores above
  for (let i = 0; i < 5; i++) along(0.62, 'zinc', (i - 2) * 1.45, -3.1, -42.6, -37.6, 14); // air bottles under the deck

  // Cruise missile tubes, two rows of six under the square hatches, with the surface-to-air tubes leaning in beside them
  for (const x of [-0.982, 0.982]) for (let i = 0; i < 6; i++) {
    const z = -35.3 + i * 1.62; upright(0.71, 'wall', x, -2.95, 4.7, z, 24);
    for (const y of [-2.3, -0.4, 1.5, 3.4]) add(tube(0.78, 0.78, 24), 'zinc', x, y, z, 0, 0, 0, 1, 0.14, 1);
    upright(0.08, pick('pipe', 'valve', 'lagging'), x + Math.sign(x) * 0.62, -2.8, 4, z + 0.81, 8);
    if (i < 2 || x < 0 && i > 3) block('dark', Math.sign(x) * 2.25, 0.3, i > 3 ? z - 0.3 : z, 0.5, 1.5, 0.9); // cabinets, clear of the slanting tubes
  }
  for (const s of [-1, 1]) for (const z of [-31.9, -30.1, -28.3, -26.5]) { slant(0.3, 'wall', [s * 3.966, 3.966, z], [s * 0.342, 0.9397, 0], -3.6, -0.75); for (const q of [-3.3, -2.2]) slant(0.36, 'bronze', [s * 3.966, 3.966, z], [s * 0.342, 0.9397, 0], q, q + 0.12); }
  deck(LOW - 1.65, -36.7, -23.7);
  for (const s of [-1, 1]) block('deck', s * 3.3, HIGH - 0.2, -34.4, 1.7, 0.08, 4.4);
  breech(0.82, [5.434, -1.355, -33.4], [0.301, -0.07, -0.9511], -12.8, -3.4); // the SeaScan's tube, low on the right
  upright(0.84, 'wall', 0, 0.7, 5, -7.75, 24); for (const y of [1.4, 3.4]) add(tube(0.9, 0.9, 24), 'bronze', 0, y, -7.75, 0, 0, 0, 1, 0.12, 1); // the radio buoy

  // The nuclear missiles: two rows of eight tubes the full height of the boat, with walkways on both sides
  for (const x of [-1.5, 1.5]) for (let i = 0; i < 8; i++) {
    const z = -3.6 + i * 2.75, s = Math.sign(x); upright(1.1, 'wall', x, -4.6, 4.9, z, 30);
    for (const y of [-3.4, -0.9, 0.9, 2.8, 4.3]) add(tube(1.19, 1.19, 30), 'zinc', x, y, z, 0, 0, 0, 1, 0.16, 1);
    add(ring(0.42, 0.06, 20), 'valve', x + s * 1.1, -0.1, z, 0, HALF, 0); add(tube(0.38, 0.38, 20), 'machine', x + s * 1.08, -0.1, z, 0, 0, HALF, 1, 0.12, 1); // hatch for working on the missile
    upright(0.1, pick('pipe', 'valve', 'lagging'), x + s * 0.9, -4, 4.2, z + 1.3, 8); upright(0.06, 'cable', x + s * 1.05, -3, 4.2, z + 1.05, 6);
    block(pick('machine', 'dark', 'wall'), s * 4.35, LOW + 1, z, 0.55, 1.7, 1.5); block('dark', s * 4.05, HIGH + 0.75, z + 0.3, 0.5, 1.3, 1.3); block(i % 2 ? 'screen' : 'lamp', s * 3.78, HIGH + 1.05, z + 0.3, 0.04, 0.3, 0.6);
  }
  for (const s of [-1, 1]) { for (const y of [LOW, HIGH]) { block('deck', s * 3.6, y, 5.8, 1.7, 0.08, 23.2); along(0.03, 'metal', s * 2.85, y + 1.05, -5.7, 17.4, 6); for (let z = -5; z < 17; z += 2.75) upright(0.03, 'metal', s * 2.85, y, y + 1.05, z + 0.02, 6); } along(0.3, 'zinc', s * 3.3, -3, -5.6, 17.2, 14); }
  for (const x of [-0.74, 0.74]) for (const z of [19.55, 20.75, 21.95]) { upright(0.32, 'wall', x, 1.65, 5.2, z, 18); for (const y of [2.2, 3.6]) add(tube(0.38, 0.38, 18), 'bronze', x, y, z, 0, 0, 0, 1, 0.12, 1); } // anti-missile missiles
  block('machine', 0, 1.82, 26.2, 3.5, 0.2, 4.0); upright(0.64, 'metal', 0, 0.1, 1.8, 26.2, 28); for (const y of [0.3, 0.95, 1.6]) add(tube(0.72, 0.72, 28), 'zinc', 0, y, 26.2, 0, 0, 0, 1, 0.12, 1); // the lift under the canister launcher

  // Control room at the top, bunks and mess in the middle, batteries and tanks at the bottom
  for (const s of [-1, 1]) for (let z = -22.4; z < -9; z += 1.35) {
    const x = s * (wide(HIGH + 0.8, z) - 0.65);
    block('machine', x, HIGH + 0.55, z, 0.85, 1.05, 1.22); block('dark', x + s * 0.12, HIGH + 1.4, z, 0.5, 0.75, 1.2);
    block('screen', x - s * 0.15, HIGH + 1.42, z, 0.05, 0.42, 0.86); block('bunk', x - s * 1.1, HIGH + 0.5, z, 0.5, 0.12, 0.5); block('dark', x - s * 1.1, HIGH + 0.25, z, 0.12, 0.45, 0.12);
  }
  for (const z of [-15.6, -13.6]) { upright(0.17, 'metal', 0, LOW, 4.8, z, 14); add(tube(0.34, 0.34, 14), 'dark', 0, HIGH + 1.5, z, 0, 0, 0, 1, 0.7, 1); }
  block('machine', 0, HIGH + 0.5, -18.6, 1.7, 0.95, 2.4); block('screen', 0, HIGH + 1, -18.6, 1.4, 0.04, 2);
  for (const s of [-1, 1]) for (let z = -22; z < -13; z += 2.25) {
    if (s > 0 && z < -20) continue; // the SeaScan's tube ends here
    for (let k = 0; k < 3; k++) { block('wall', s * 3.6, LOW + 0.4 + k * 0.95, z, 1.1, 0.07, 2); block('bunk', s * 3.6, LOW + 0.52 + k * 0.95, z, 1, 0.17, 1.9); block('white', s * 3.6, LOW + 0.64 + k * 0.95, z - 0.75, 0.7, 0.12, 0.34); }
    block('machine', s * 3.55, LOW + 1.5, z + 1.08, 1.4, 2.9, 0.06);
  }
  for (let i = 0; i < 3; i++) { block('metal', -2.6, LOW + 0.8, -11.8 + i * 1.7, 1.7, 0.08, 1); block('dark', -2.6, LOW + 0.4, -11.8 + i * 1.7, 0.14, 0.75, 0.14); block('machine', 2.9, LOW + 1.05, -11.8 + i * 1.7, 1.3, 1.9, 1.3); }
  for (let z = -22.6; z < -7; z += 0.95) for (let x = -2.4; x < 2.5; x += 0.8) { block('dark', x, LOW - 1.15, z, 0.68, 1.15, 0.82); block('pipe', x, LOW - 0.54, z, 0.5, 0.06, 0.12); }

  plan(0.72, -4.2, 18.1, -1.2);
  // Reactor: the vessel, two steam generators, pumps and the thick pipes between them
  upright(1.62, 'machine', 0, -3.3, 1.3, 0.6, 30); ball(1.62, 'machine', 0, 1.3, 0.6, 28); add(tube(1.86, 1.86, 30), 'zinc', 0, 1.2, 0.6, 0, 0, 0, 1, 0.42, 1);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; upright(0.075, 'metal', Math.sin(a) * 1.73, 1.2, 1.65, 0.6 + Math.cos(a) * 1.73, 6); }
  for (let i = 0; i < 13; i++) { const a = i * 2.4, q = 0.28 * Math.sqrt(i); upright(0.085, i % 3 ? 'metal' : 'bronze', Math.sin(a) * q, 2.4, 3.9, 0.6 + Math.cos(a) * q, 8); }
  for (const s of [-1, 1]) {
    upright(0.98, 'lagging', s * 3.05, -2.3, 2.1, 4.7, 22); ball(0.98, 'lagging', s * 3.05, 2.1, 4.7); ball(0.98, 'lagging', s * 3.05, -2.3, 4.7);
    for (const y of [-1.5, 0, 1.5]) add(tube(1.03, 1.03, 22), 'zinc', s * 3.05, y, 4.7, 0, 0, 0, 1, 0.1, 1);
    for (const [y, x] of [[0.2, 1.3], [-1.5, 1.1]]) add(tube(0.36, 0.36, 14), 'lagging', s * (x + 3.05) / 2, y, 2.6, HALF, 0, -s * 0.44, 1, 4.1, 1);
    upright(0.52, 'machine', s * 3, -2.9, -0.8, -3, 16); upright(0.34, 'valve', s * 3, -0.8, 0.5, -3, 14); add(tube(0.3, 0.3, 12), 'lagging', s * 2.1, -1.9, -1.4, HALF, 0, s * 0.5, 1, 3.4, 1);
    along(0.3, 'lagging', s * 2.2, 3.1, 4.2, 12, 14); // steam to the turbines
  }
  upright(0.62, 'machine', -2.6, -1.2, 2.2, -1.2, 18); ball(0.62, 'machine', -2.6, 2.2, -1.2, 14);

  plan(0.62, 9.4, 28.6, 0);
  // Engine room: twin turbines on their condensers, gearbox, generators, switchboards and walkways
  for (const s of [-1, 1]) {
    const x = s * 1.75;
    add(tube(0.7, 1.25, 26), 'machine', x, 0.7, 12.4, HALF, 0, 0, 1, 3.4, 1); add(tube(1.25, 0.95, 26), 'machine', x, 0.7, 15.6, HALF, 0, 0, 1, 3, 1);
    for (const z of [10.75, 12.2, 14.1, 17.05]) add(tube(1.38, 1.38, 26), 'zinc', x, 0.7, z, HALF, 0, 0, z < 11 ? 0.62 : z < 13 ? 0.85 : 1, 0.16, z < 11 ? 0.62 : z < 13 ? 0.85 : 1);
    for (let i = 0; i < 9; i++) for (const y of [0.55, 0.85]) block('metal', x + s * 1.3, y, 11.4 + i * 0.62, 0.12, 0.1, 0.12);
    along(1.02, 'lagging', x, -2.05, 10.2, 18, 22); ball(1.02, 'lagging', x, -2.05, 10.2); ball(1.02, 'lagging', x, -2.05, 18);
    along(0.24, 'metal', x, 0.7, 17, 20, 12);
    add(tube(0.82, 0.82, 22), 'valve', s * 2.5, 0.2, 25, HALF, 0, 0, 1, 3.6, 1); for (const z of [23.2, 24.4, 25.6, 26.8]) add(tube(0.9, 0.9, 22), 'dark', s * 2.5, 0.2, z, HALF, 0, 0, 1, 0.12, 1);
    block('deck', s * 3.75, LOW, 19.5, 1.3, 0.08, 21); for (let z = 9.6; z < 30; z += 1.7) upright(0.03, 'metal', s * 3.12, LOW, LOW + 1.05, z, 6); along(0.03, 'metal', s * 3.12, LOW + 1.05, 9.4, 30, 6);
    for (let z = 19.6; z < 29.6; z += 1.1) { const q = s * (wide(2.2, z) - 0.55); block('wall', q, 2.1, z, 0.7, 1.7, 1); block('dark', q - s * 0.37, 2.4, z, 0.04, 0.5, 0.7); block(rnd() < 0.6 ? 'lamp' : 'screen', q - s * 0.4, 1.85, z, 0.04, 0.08, 0.3); }
    add(tube(0.3, 0.3, 14), 'lagging', s * 1.75, 2.4, 11.9, 0, 0, 0, 1, 1.7, 1);
  }
  block('machine', 0, 0.1, 21.2, 4.4, 2.9, 2.3); add(tube(1.5, 1.5, 28), 'zinc', 0, 0.1, 21.2, HALF, 0, 0, 1, 2.6, 1); block('dark', 0, -1.7, 21.2, 4.8, 0.7, 2.7);
  for (let i = 0; i < 7; i++) across(0.09 + rnd() * 0.12, pick('pipe', 'lagging', 'zinc'), -3.4, 3.4, 2.7 + rnd() * 0.7, 9.6 + i * 1.5, 10);
  for (let i = 0; i < 16; i++) { const z = 9.6 + rnd() * 20; block(pick('dark', 'machine', 'zinc'), (rnd() - 0.5) * 4.4, -3.4, z, 0.6 + rnd(), 0.7, 0.6 + rnd()); }

  plan(1, 0, 0, 0);
  // Shaft, thrust block and steering gear in the narrowing stern
  along(0.36, 'metal', 0, 0.05, 36.8, 51, 20);
  block('machine', 0, -0.35, 41.9, 1.7, 1.7, 1.1); for (const z of [44.4, 46.6, 48.8]) { block('machine', 0, -0.45, z, 1.2, 1.2, 0.7); add(tube(0.52, 0.52, 18), 'bronze', 0, 0.05, z, HALF, 0, 0, 1, 0.9, 1); }
  add(tube(0.95, 0.95, 26), 'valve', 0, 0.05, 43.3, HALF, 0, 0, 1, 1.4, 1); for (const z of [42.75, 43.3, 43.85]) add(tube(1.02, 1.02, 26), 'dark', 0, 0.05, z, HALF, 0, 0, 1, 0.1, 1);
  for (const [x, y] of [[-1.5, 0.9], [1.5, 0.9], [-1.5, -0.9], [1.5, -0.9]]) { along(0.15, 'zinc', x * 0.85, y * 0.85, 45.3, 47.2, 12); along(0.07, 'metal', x * 0.85, y * 0.85, 47.2, 48.8, 10); }
  return done();
}
