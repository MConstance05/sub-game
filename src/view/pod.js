// The rocket pod on the after deck: a low housing with two flaps, and under them a box of six rockets that rises on a
// column, turns and tilts. Everything is measured from the middle of the boat at the housing, up from the keel line.
import * as THREE from 'three';
import { ROCKETS, clamp, wrapAngle } from '../sim/constants.js';
import { throughWater } from './seabed.js';
import { collector, box, tube, ring, HALF } from './fittings.js';

const TOP = 5.66, LONG = 2.75, WIDE = 1.4, RISE = 2.95, PIVOT = 1.02, WIDEST = 2.62; // the opening is 2 x LONG by 2 x WIDE; the flaps open 150 degrees
const BOX = { w: 2.36, h: 1.56, l: 3.7, back: 1.3 }, MID = BOX.back - BOX.l / 2;
const PLACES = [0, 1, 2, 3, 4, 5].map((i) => [((i % 3) - 1) * 0.76, i < 3 ? 0.36 : -0.36]);

// A solid with rounded corners from its outline at several heights: [half width, half length, height]
function hump(rows, round = 0.5, n = 6) {
  const pos = [], idx = [], loop = (w, l, y) => { for (const [sx, sz, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k < n; k++) { const t = (a + k / (n - 1)) * HALF; pos.push(sx * (w - round) + round * Math.cos(t), y, sz * (l - round) + round * Math.sin(t)); } };
  for (const r of rows) loop(...r);
  const m = n * 4;
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < m; i++) { const a = j * m + i, b = j * m + ((i + 1) % m); idx.push(a, a + m, b, b, a + m, b + m); }
  for (let i = 1; i < m - 1; i++) { const o = (rows.length - 1) * m; idx.push(o, o + i + 1, o + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const flat = g.toNonIndexed(); flat.computeVertexNormals(); return flat;
}
export function addPodHousing(add) { // part of the hull's own fittings, so it takes damage like them; the opening is cut by the hull shader
  add(hump([[2.25, 4.8, 3.6], [2.13, 4.55, 5.26], [2.03, 4.4, 5.4], [1.55, 3.9, 5.62], [1.5, 3.82, TOP]]), 'plain', 0, 0, ROCKETS.z);
}

function buildPit() {
  const { add, done } = collector(), deep = 2.05, y = TOP - deep / 2 - 0.02;
  for (const s of [-1, 1]) { // set just outside the opening, so its edge is always clean
    add(box, 'dark', s * (WIDE + 0.05), y, 0, 0, 0, 0, 0.1, deep, 2 * LONG + 0.2); add(box, 'dark', 0, y, s * (LONG + 0.05), 0, 0, 0, 2 * WIDE + 0.2, deep, 0.1);
    for (let i = 0; i < 7; i++) add(box, 'plain', s * (WIDE - 0.03), y - 0.15, -LONG + 0.4 + i * 0.82, 0, 0, 0, 0.06, deep - 0.4, 0.09);
    add(box, 'lamp', 0.9 * s, TOP - 0.42, s * (LONG - 0.02), 0, 0, 0, 0.3, 0.07, 0.06);
  }
  add(box, 'deck', 0, TOP - deep, 0, 0, 0, 0, 2 * WIDE, 0.1, 2 * LONG); add(tube(0.8, 0.8, 28), 'plain', 0, TOP - 2, 0, 0, 0, 0, 1, 0.3, 1);
  return done();
}
function buildRim() { // the rubber seal round the opening, which stays put
  const { add, done } = collector();
  for (const s of [-1, 1]) { add(box, 'rubber', s * (WIDE + 0.045), TOP + 0.01, 0, 0, 0, 0, 0.09, 0.05, 2 * LONG + 0.18); add(box, 'rubber', 0, TOP + 0.01, s * (LONG + 0.045), 0, 0, 0, 2 * WIDE, 0.05, 0.09); }
  return done();
}
function buildFlap() { // hinged at x = 0 and reaching to -x
  const { add, done } = collector(), l = 2 * LONG + 0.16, w = WIDE + 0.06, x = -w / 2;
  add(box, 'plain', x, 0, 0, 0, 0, 0, w, 0.13, l); add(box, 'deck', x, -0.075, 0, 0, 0, 0, w - 0.2, 0.05, l - 0.24); add(box, 'deck', x, -0.125, 0, 0, 0, 0, 0.09, 0.08, l - 0.5);
  for (let i = 0; i < 6; i++) add(box, 'deck', x, -0.13, -l / 2 + 0.45 + (i * (l - 0.9)) / 5, 0, 0, 0, w - 0.3, 0.09, 0.09);
  for (const z of [-2, 0, 2]) { add(tube(0.07, 0.07, 12), 'metal', 0, -0.02, z, HALF, 0, 0, 1, 0.44, 1); add(box, 'zinc', -0.18, 0.075, z, 0, 0, 0, 0.42, 0.03, 0.3); }
  return done();
}
function buildTable() {
  const { add, done } = collector();
  add(tube(0.62, 0.62, 32), 'chrome', 0, -1.55, 0, 0, 0, 0, 1, 2.9, 1); add(tube(1.12, 1.12, 48), 'deck', 0, -0.045, 0, 0, 0, 0, 1, 0.19, 1); add(ring(1.06, 0.06, 48), 'metal', 0, -0.03, 0, HALF);
  for (let i = 0; i < 18; i++) add(tube(0.045, 0.045, 6), 'metal', Math.cos(i * 0.349) * 1, 0.065, Math.sin(i * 0.349) * 1, 0, 0, 0, 1, 0.05, 1);
  const cheek = new THREE.Shape([[-0.62, 0], [0.75, 0], [0.3, PIVOT + 0.12], [0.12, PIVOT + 0.28], [-0.12, PIVOT + 0.28], [-0.3, PIVOT + 0.12]].map(([a, b]) => new THREE.Vector2(a, b)));
  const plate = new THREE.ExtrudeGeometry(cheek, { depth: 0.12, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.015, bevelSegments: 2 });
  for (const s of [-1, 1]) {
    add(plate, 'deck', s > 0 ? 1.255 : -1.375, 0, 0, 0, -HALF, 0); // its length runs aft along +z
    add(box, 'deck', s * 1.16, 0.02, 0.06, 0, 0, 0, 0.42, 0.1, 1.2);
    add(tube(0.19, 0.19, 24), 'metal', s * 1.29, PIVOT, 0, 0, 0, HALF, 1, 0.36, 1); add(tube(0.12, 0.12, 20), 'dark', s * 1.45, PIVOT, 0, 0, 0, HALF, 1, 0.08, 1);
    add(tube(0.1, 0.1, 16), 'metal', s * 0.55, 0.3, 0.5, 0, 0, 0, 1, 0.6, 1); // the rams that tilt it
  }
  return done();
}
function buildBox() {
  const { add, done } = collector(), { w, h, l } = BOX, front = MID - l / 2, back = MID + l / 2;
  const face = new THREE.Shape([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([a, b]) => new THREE.Vector2(a, b)));
  for (const [x, y] of PLACES) face.holes.push(new THREE.Path().absarc(x, y, 0.32, 0, 6.2832, true));
  const slab = (g, depth) => new THREE.ExtrudeGeometry(g, { depth, bevelEnabled: false, curveSegments: 28 });
  add(slab(face, l), 'crate', 0, 0, front);
  for (const q of [0.04, 0.28, 0.58, 0.88]) for (const s of [-1, 1]) { add(box, 'crate', s * (w / 2 + 0.02), 0, front + l * q, 0, 0, 0, 0.06, h + 0.1, 0.1); add(box, 'crate', 0, s * (h / 2 + 0.02), front + l * q, 0, 0, 0, w + 0.1, 0.06, 0.1); }
  for (const s of [-1, 1]) {
    for (const q of [0.43, 0.73]) add(box, 'plain', s * (w / 2 + 0.02), 0, front + l * q, 0, 0, 0, 0.05, 0.9, 0.62);
    for (let i = 0; i < 4; i++) add(box, 'mark', s * (w / 2 + 0.002), 0.1, front + 0.36 + i * 0.15, 0.45, 0, 0, 0.012, 0.3, 0.07);
  }
  for (const [x, y] of PLACES) {
    add(new THREE.CylinderGeometry(0.32, 0.32, l - 0.04, 28, 1, true).scale(-1, 1, 1), 'plain', x, y, MID, HALF); // the inside of the tube
    add(ring(0.335, 0.035, 32), 'metal', x, y, front - 0.01); add(tube(0.34, 0.34, 28), 'rubber', x, y, back - 0.02, HALF, 0, 0, 1, 0.08, 1);
  }
  add(box, 'plain', 0, h / 2 + 0.1, MID + 0.18, 0, 0, 0, 0.5, 0.12, 1.5); add(tube(0.1, 0.1, 18), 'dark', 0, h / 2 + 0.14, front + 0.3, HALF, 0, 0, 1, 0.4, 1); add(tube(0.075, 0.075, 18), 'signal', 0, h / 2 + 0.14, front + 0.095, HALF, 0, 0, 1, 0.02, 1);
  return done();
}

// ---- the rocket itself, nose at -z ------------------------------------------
let rocketKit;
const turned = (line) => new THREE.LatheGeometry(line.map(([z, r]) => new THREE.Vector2(Math.max(0.001, r), z)), 32).rotateX(Math.PI / 2);
export function rocketParts() {
  if (rocketKit) return rocketKit;
  const m = (o) => throughWater(new THREE.MeshStandardMaterial(o)), r = 0.27, nose = [];
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * 1.5; nose.push([-1.1 - 0.64 * Math.sin(a), r * Math.cos(a) ** 0.8]); }
  const { add, done } = collector(), fin = new THREE.ExtrudeGeometry(new THREE.Shape([[0.05, 0.22], [0.62, 0.22], [0.36, 0.63], [0.05, 0.63]].map(([a, b]) => new THREE.Vector2(-a, b))), { depth: 0.03, bevelEnabled: false });
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * HALF; const f = fin.clone().translate(1.7, 0, -0.015).rotateY(-HALF).rotateZ(a); add(f, 'zinc'); }
  rocketKit = {
    body: turned([[1.7, 0], [1.7, 0.2], [1.68, 0.232], [1.36, 0.232], [1.3, r], [-0.3, r], [-0.32, 0.258], [-0.35, 0.258], [-0.37, r], [-1.1, r]]), nose: turned([...nose, [-1.76, 0.065], [-1.8, 0.04], [-1.81, 0]]),
    yellow: turned([[-0.66, r - 0.01], [-0.66, r + 0.006], [-0.78, r + 0.006], [-0.78, r - 0.01]]), red: turned([[-0.52, r - 0.01], [-0.52, r + 0.006], [-0.56, r + 0.006], [-0.56, r - 0.01]]), end: turned([[1.66, 0], [1.66, 0.13], [1.8, 0.2], [1.8, 0.21], [1.62, 0.21]]), fins: done(),
    paint: m({ color: 0x8b9186, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide }), tip: m({ color: 0x6d7568, roughness: 0.45, metalness: 0.25, side: THREE.DoubleSide }), gold: m({ color: 0xc99a24, roughness: 0.6, side: THREE.DoubleSide }), blood: m({ color: 0x96301f, roughness: 0.6, side: THREE.DoubleSide }), dark: m({ color: 0x17191a, roughness: 0.7, metalness: 0.3, side: THREE.DoubleSide }), steel: m({ color: 0x8f9693, roughness: 0.4, metalness: 0.6, side: THREE.DoubleSide }),
  };
  return rocketKit;
}
export function rocketBody(finned) {
  const k = rocketParts(), g = new THREE.Group();
  for (const [a, b] of [['body', 'paint'], ['nose', 'tip'], ['yellow', 'gold'], ['red', 'blood'], ['end', 'dark'], ...(finned ? [['fins', 'steel']] : [])]) g.add(new THREE.Mesh(k[a], k[b]));
  return g;
}
export function createRocket(flame) {
  const g = new THREE.Group(); g.add(rocketBody(true), flame); for (const o of flame.children) o.renderOrder = 3; // drawn over the smoke it stands in
  flame.position.z = 1.85; g.rotation.order = 'YXZ'; let size = 1;
  g.userData.animate = (dt, stage) => {
    size = Math.min(1.7, size + dt * 0.9); g.scale.setScalar(size); flame.visible = stage === 0;
    const j = 0.8 + Math.random() * 0.4; flame.scale.set(0.5 * j, 0.5 * j, 0.5 * j); flame.userData.halo.scale.setScalar(5 * j);
  };
  return g;
}

// ---- on the boat --------------------------------------------------------------
let kit;
export function createPod(material) {
  const k = (kit ??= { pit: buildPit(), rim: buildRim(), flap: buildFlap(), table: buildTable(), crate: buildBox(), strut: tube(0.055, 0.055, 12) });
  const g = new THREE.Group(), mesh = (geo, to = g, mat = material) => { const o = new THREE.Mesh(geo, mat); to.add(o); return o; };
  g.position.z = ROCKETS.z; mesh(k.rim);
  const inner = new THREE.Group(), table = new THREE.Group(), crate = new THREE.Group(); g.add(inner); mesh(k.pit, inner); inner.add(table); mesh(k.table, table); table.add(crate); crate.position.y = PIVOT; mesh(k.crate, crate);
  const rockets = PLACES.map(([x, y]) => { const o = rocketBody(false); o.position.set(x, y, MID - 0.1); crate.add(o); return o; });
  const flaps = [1, -1].map((s) => { const o = new THREE.Group(), f = mesh(k.flap, o); if (s < 0) f.rotation.y = Math.PI; o.position.set(s * (WIDE + 0.06), TOP + 0.1, 0); g.add(o); return o; });
  const struts = []; for (const s of [1, -1]) for (const z of [-LONG + 0.5, LONG - 0.5]) { const o = mesh(k.strut, inner); o.userData = { s, z }; struts.push(o); }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), at = [0, 0, 0, 0]; let still = null;
  // [how far open, how far up, which way it faces, its tilt, rockets gone]
  g.userData.pose = (p, dt = 1) => {
    if (!p && still === true) return;
    const want = p ?? [0, 0, 0, 0, 0], e = 1 - Math.exp(-dt * 14); // eases between the host's reports
    for (let i = 0; i < 4; i++) { const d = i === 2 ? wrapAngle(want[2] - at[2]) : want[i] - at[i]; at[i] = Math.abs(d) < 0.0008 ? want[i] : i === 2 ? wrapAngle(at[2] + d * e) : at[i] + d * e; }
    const ease = (v) => v * v * (3 - 2 * v), open = ease(clamp(at[0], 0, 1)) * WIDEST, lift = ease(clamp(at[1], 0, 1));
    still = !p && at.every((v) => v === 0); inner.visible = at[0] > 0;
    flaps[0].rotation.z = -open; flaps[1].rotation.z = open;
    table.position.y = TOP - 1.95 + lift * RISE; table.rotation.y = -at[2]; crate.rotation.x = at[3];
    if (p) rockets.forEach((o, i) => { o.visible = i >= p[4]; }); else if (still) for (const o of rockets) o.visible = true;
    const c = Math.cos(open), n = Math.sin(open), reach = 0.86;
    for (const o of struts) { // from the shoulder of the housing to the underside of the flap
      const { s, z } = o.userData; a.set(s * (WIDE + 0.7), TOP - 0.36, z); b.set(s * (WIDE + 0.06 - reach * c + 0.1 * n), TOP + 0.1 + reach * n + 0.1 * c, z); o.visible = open > 2.1;
      o.position.copy(a).add(b).multiplyScalar(0.5); o.scale.set(1, a.distanceTo(b), 1); o.quaternion.setFromUnitVectors(up, b.sub(a).normalize());
    }
  };
  g.userData.pose(null);
  return g;
}
