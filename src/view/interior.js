// What is inside the submarine, seen only where a weapon has opened the hull or it has broken apart. From
// the bow: sonar sphere, torpedo room, missile tubes, control room and bunks, reactor, engine room, shaft.
// It is one mesh, drawn only for a damaged boat, and the same holes and breaks are cut through it.
import * as THREE from 'three';
import { radiusAt } from './hull.js';
import { collector, random, box, tube, ring, HALF } from './fittings.js';

export const inner = (z) => radiusAt(z) - 0.62; // the pressure hull, inside the outer skin
const ROOMS = [-43.5, -34, -23.5, -6, 8.5, 31, 45]; // bulkheads
const LOW = -1.7, HIGH = 1.75; // the two decks

export function buildInterior() {
  const { add, done } = collector(), rnd = random(4711), pick = (...a) => a[Math.floor(rnd() * a.length)];
  const wide = (y, z) => Math.sqrt(Math.max(0.2, inner(z) ** 2 - y * y)); // half the room's width at a height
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
    for (let k = 0; k < 15; k++) { // some runs stop short, some have valves
      const t = 0.55 + rnd() * 1.75, s = rnd() < 0.5 ? -1 : 1, q = m - 0.32 - rnd() * 0.3, r = 0.05 + rnd() ** 2 * 0.17, z0 = a + 0.2, z1 = rnd() < 0.7 ? b - 0.2 : a + (b - a) * (0.4 + rnd() * 0.5);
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
  for (const y of [LOW, HIGH]) { deck(y, -43.3, -34.1); deck(y, -23.3, -6.2); }

  // Bow: the sonar sphere, studded with its sensors
  ball(2.75, 'rubber', 0, -0.3, -47.2, 28);
  for (let i = 0; i < 130; i++) { const y = 1 - (i / 129) * 2, a = i * 2.39996, q = Math.sqrt(1 - y * y); add(tube(0.13, 0.13, 8), 'zinc', Math.cos(a) * q * 2.78, y * 2.78 - 0.3, Math.sin(a) * q * 2.78 - 47.2, y > 0 ? Math.acos(y) * Math.sin(a) : -Math.acos(-y) * Math.sin(a), 0, y > 0 ? -Math.acos(y) * Math.cos(a) : Math.acos(-y) * Math.cos(a), 1, 0.12, 1); }

  // Torpedo room: four tubes with their doors, and weapons on racks
  const weapon = (x, y, z, l) => { along(0.29, 'weapon', x, y, z, z + l, 14); ball(0.29, 'dark', x, y, z, 12); add(tube(0.13, 0.29, 12), 'metal', x, y, z + l + 0.3, HALF, 0, 0, 1, 0.6, 1); for (const q of [0.25, 0.72]) add(tube(0.305, 0.305, 14), 'white', x, y, z + l * q, HALF, 0, 0, 1, 0.12, 1); };
  for (const x of [-1.15, 1.15]) for (const y of [-0.75, 0.55]) {
    along(0.44, 'zinc', x, y, -45, -40.4, 18); flange(0.44, 'bronze', x, y, -40.5); flange(0.44, 'bronze', x, y, -42.4);
    add(tube(0.4, 0.4, 18), 'metal', x, y, -40.28, HALF, 0, 0, 1, 0.12, 1); add(ring(0.2, 0.04, 12), 'valve', x, y, -40.1);
  }
  for (const s of [-1, 1]) for (const x of [2.1, 2.95, 3.8]) for (const y of [-1.2, -0.35, 0.5]) {
    if (x < wide(y, -37) - 0.4) weapon(s * x, y, -39.6, 4.6);
    if (y < 0.4) for (const z of [-38.9, -35.8]) block('machine', s * x, y - 0.36, z, 0.86, 0.12, 0.22);
  }
  for (const s of [-1, 1]) for (const x of [1.65, 4.2]) for (const z of [-38.9, -35.8]) block('machine', s * x, -0.4, z, 0.12, 2.5, 0.2);
  for (let i = 0; i < 9; i++) block(pick('machine', 'dark', 'wall'), (rnd() - 0.5) * 6, HIGH + 0.75, -42.5 + i, 0.9 + rnd(), 1.4, 0.7); // stores above
  for (let i = 0; i < 5; i++) along(0.62, 'zinc', (i - 2) * 1.45, -3.1, -42.6, -34.6, 14); // air bottles under the deck

  // Missile tubes, standing the full height of the boat
  for (const x of [-1.55, 1.55]) for (const z of [-32, -29.9, -27.8, -25.7]) {
    upright(0.86, 'wall', x, -3.3, 4.35, z, 22);
    for (const y of [-2.6, -0.6, 1.4, 3.3]) add(tube(0.95, 0.95, 22), 'zinc', x, y, z, 0, 0, 0, 1, 0.16, 1);
    for (const s of [-1, 1]) upright(0.09, pick('pipe', 'valve', 'lagging'), x + s * 0.55, -3, 4, z + 0.98, 8);
    block('dark', x + Math.sign(x) * 1.25, 0.4, z, 0.45, 1.3, 0.8);
  }
  deck(LOW - 1.65, -33.8, -23.7);
  for (const s of [-1, 1]) block('deck', s * 3.45, HIGH - 0.2, -28.8, 1.6, 0.08, 9.8);

  // Control room at the top, bunks and mess in the middle, batteries and tanks at the bottom
  for (const s of [-1, 1]) for (let z = -22.4; z < -9; z += 1.35) {
    const x = s * (wide(HIGH + 0.8, z) - 0.65);
    block('machine', x, HIGH + 0.55, z, 0.85, 1.05, 1.22); block('dark', x + s * 0.12, HIGH + 1.4, z, 0.5, 0.75, 1.2);
    block('screen', x - s * 0.15, HIGH + 1.42, z, 0.05, 0.42, 0.86); block('bunk', x - s * 1.1, HIGH + 0.5, z, 0.5, 0.12, 0.5); block('dark', x - s * 1.1, HIGH + 0.25, z, 0.12, 0.45, 0.12);
  }
  for (const z of [-15.6, -13.6]) { upright(0.17, 'metal', 0, LOW, 4.8, z, 14); add(tube(0.34, 0.34, 14), 'dark', 0, HIGH + 1.5, z, 0, 0, 0, 1, 0.7, 1); }
  block('machine', 0, HIGH + 0.5, -18.6, 1.7, 0.95, 2.4); block('screen', 0, HIGH + 1, -18.6, 1.4, 0.04, 2);
  for (const s of [-1, 1]) for (let z = -22; z < -13; z += 2.25) {
    for (let k = 0; k < 3; k++) { block('wall', s * 3.6, LOW + 0.4 + k * 0.95, z, 1.1, 0.07, 2); block('bunk', s * 3.6, LOW + 0.52 + k * 0.95, z, 1, 0.17, 1.9); block('white', s * 3.6, LOW + 0.64 + k * 0.95, z - 0.75, 0.7, 0.12, 0.34); }
    block('machine', s * 3.55, LOW + 1.5, z + 1.08, 1.4, 2.9, 0.06);
  }
  for (let i = 0; i < 3; i++) { block('metal', -2.6, LOW + 0.8, -11.8 + i * 1.7, 1.7, 0.08, 1); block('dark', -2.6, LOW + 0.4, -11.8 + i * 1.7, 0.14, 0.75, 0.14); block('machine', 2.9, LOW + 1.05, -11.8 + i * 1.7, 1.3, 1.9, 1.3); }
  for (let z = -22.6; z < -7; z += 0.95) for (let x = -2.4; x < 2.5; x += 0.8) { block('dark', x, LOW - 1.15, z, 0.68, 1.15, 0.82); block('pipe', x, LOW - 0.54, z, 0.5, 0.06, 0.12); }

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

  // Shaft, thrust block and steering gear in the narrowing stern
  along(0.36, 'metal', 0, 0.05, 22.4, 51, 20);
  block('machine', 0, -0.35, 28.4, 1.9, 1.9, 1.5); for (const z of [33, 36.5, 40, 43.4]) { block('machine', 0, -0.45, z, 1.2, 1.2, 0.7); add(tube(0.52, 0.52, 18), 'bronze', 0, 0.05, z, HALF, 0, 0, 1, 0.9, 1); }
  add(tube(1.15, 1.15, 26), 'valve', 0, 0.05, 34.8, HALF, 0, 0, 1, 1.7, 1); for (const z of [34.1, 34.8, 35.5]) add(tube(1.22, 1.22, 26), 'dark', 0, 0.05, z, HALF, 0, 0, 1, 0.1, 1);
  for (const [x, y] of [[-1.5, 0.9], [1.5, 0.9], [-1.5, -0.9], [1.5, -0.9]]) { along(0.17, 'zinc', x, y, 37, 40.5, 12); along(0.08, 'metal', x, y, 40.5, 42.6, 10); }
  return done();
}
