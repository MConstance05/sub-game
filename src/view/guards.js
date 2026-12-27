// What the destroyer uses against torpedoes: the decoy on its cable, the noisemakers it throws, and the two launchers on the
// roof of its hangar with ten rockets each. Noses point at -z.
import * as THREE from 'three';
import { throughWater } from './seabed.js';
import { gather } from './traffic.js';

const M4 = THREE.Matrix4, at = (x, y, z, rx = 0, ry = 0, rz = 0) => new M4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
export const LAUNCHERS = [[-5.6, 13.75, 49.5], [5.6, 13.75, 49.5]], PIVOT = 1.35, LINKS = 16;
let kit;
function build() {
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), tube = (r, l, r2 = r, n = 20) => new THREE.CylinderGeometry(r2, r, l, n).rotateX(-Math.PI / 2), post = (r, h, n = 24) => new THREE.CylinderGeometry(r, r, h, n);
  const metal = throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 })), rope = throughWater(new THREE.LineBasicMaterial({ color: 0x20262a }));
  const GREY = 0x788086, DARK = 0x15191c, EDGE = 0x6d7479, ORANGE = 0xc8642a, PALE = 0xb9bfc1;
  // The towed body: 2.6 m long, with a blunt nose, a ring round its tail and four fins
  const d = gather();
  d.add(tube(0.3, 1.7), ORANGE, at(0, 0, 0)); d.add(new THREE.SphereGeometry(0.3, 20, 12), ORANGE, at(0, 0, -0.85)); d.add(tube(0.3, 0.75, 0.13), DARK, at(0, 0, 1.22, Math.PI, 0, 0));
  d.add(tube(0.305, 0.14), PALE, at(0, 0, -0.35)); d.add(tube(0.305, 0.06), DARK, at(0, 0, 0.5));
  for (let k = 0; k < 4; k++) d.add(box(0.035, 0.5, 0.42), GREY, at(Math.sin(k * 1.5708 + 0.785) * 0.38, Math.cos(k * 1.5708 + 0.785) * 0.38, 1.25, 0, 0, -(k * 1.5708 + 0.785)));
  d.add(new THREE.TorusGeometry(0.62, 0.035, 8, 28), GREY, at(0, 0, 1.36));
  // A noisemaker: a canister that hangs upright under a small float
  const c = gather();
  c.add(post(0.16, 1.1), PALE, at(0, 0, 0)); c.add(post(0.165, 0.1), ORANGE, at(0, 0.28, 0)); c.add(post(0.165, 0.1), DARK, at(0, -0.2, 0)); c.add(new THREE.SphereGeometry(0.26, 18, 12), ORANGE, at(0, 0.72, 0));
  for (let k = 0; k < 3; k++) c.add(box(0.03, 0.34, 0.2), GREY, at(Math.sin(k * 2.094) * 0.2, -0.42, Math.cos(k * 2.094) * 0.2, 0, k * 2.094, 0));
  // The launcher: a round base, a fork, and between its arms ten tubes in two rows
  const base = gather(), fork = gather(), tubes = gather();
  base.add(post(1.15, 0.3), GREY, at(0, 0.15, 0)); base.add(post(0.95, 0.12), DARK, at(0, 0.36, 0)); for (let k = 0; k < 10; k++) base.add(post(0.05, 0.08, 6), EDGE, at(Math.sin(k * 0.628) * 1.04, 0.33, Math.cos(k * 0.628) * 1.04));
  fork.add(post(0.85, 0.22), GREY, at(0, 0.52, 0)); fork.add(box(2.5, 0.2, 1.0), GREY, at(0, 0.62, 0)); for (const s of [-1, 1]) { fork.add(box(0.2, 1.05, 0.85), GREY, at(s * 1.18, 1.1, 0)); fork.add(post(0.2, 0.12), DARK, at(s * 1.32, PIVOT, 0, 0, 0, Math.PI / 2)); }
  tubes.add(box(2.1, 0.14, 1.5), EDGE, at(0, 0, 0.1)); tubes.add(box(2.12, 0.98, 0.12), GREY, at(0, 0, -0.55)); tubes.add(box(2.12, 0.98, 0.12), GREY, at(0, 0, 0.75));
  for (const y of [-0.27, 0.27]) for (let k = 0; k < 5; k++) { const x = (k - 2) * 0.41; tubes.add(tube(0.185, 2.7), GREY, at(x, y, 0)); tubes.add(new THREE.TorusGeometry(0.175, 0.022, 6, 18), EDGE, at(x, y, -1.35)); tubes.add(new THREE.CircleGeometry(0.155, 18), DARK, at(x, y, -1.356, 0, Math.PI, 0)); tubes.add(new THREE.CircleGeometry(0.155, 18), DARK, at(x, y, 1.356)); }
  return { metal, rope, body: d.done(), can: c.done(), base: base.done(), fork: fork.done(), tubes: tubes.done() };
}
const parts = () => (kit ??= build());
export const guardMetal = () => parts().metal;

function cable() { // five-sided, one ring for each link; where it goes is up to `haul`
  const g = new THREE.BufferGeometry(), n = (LINKS + 1) * 5, nor = new Float32Array(n * 3), col = new Float32Array(n * 3).fill(0.02), idx = [];
  for (let i = 0; i <= LINKS; i++) for (let j = 0; j < 5; j++) { nor[(i * 5 + j) * 3] = Math.cos(j * 1.2566); nor[(i * 5 + j) * 3 + 1] = Math.sin(j * 1.2566); if (i < LINKS) { const a = i * 5 + j, b = i * 5 + ((j + 1) % 5); idx.push(a, b, a + 5, b, b + 5, a + 5); } }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
export function createTowed() {
  const k = parts(), g = new THREE.Group(), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((LINKS + 1) * 3), 3));
  const line = new THREE.Line(geo, k.rope); line.frustumCulled = false; const thick = new THREE.Mesh(cable(), k.metal), P = thick.geometry.attributes.position; thick.frustumCulled = false; g.add(new THREE.Mesh(k.body, k.metal), line, thick); const v = new THREE.Vector3(), a = geo.attributes.position;
  g.userData.haul = (stern) => { // its cable, from the stern down to the nose
    g.updateMatrixWorld(); const to = g.worldToLocal(v.copy(stern)), z0 = -1.1;
    for (let i = 0; i <= LINKS; i++) { const f = i / LINKS; a.setXYZ(i, to.x * f, to.y * f ** 2.6, z0 + (to.z - z0) * f); } a.needsUpdate = true;
    for (let i = 0; i <= LINKS; i++) for (let j = 0; j < 5; j++) P.setXYZ(i * 5 + j, a.getX(i) + Math.cos(j * 1.2566) * 0.045, a.getY(i) + Math.sin(j * 1.2566) * 0.045, a.getZ(i)); P.needsUpdate = true; // thick enough to see up close; far off the line does it
  };
  g.userData.dispose = () => { geo.dispose(); thick.geometry.dispose(); }; return g;
}
// The cable between a boat and its radio buoy. It trails behind the boat and climbs to the buoy at the end
export function createTether() {
  let pull = 0; const k = parts(), geo = new THREE.BufferGeometry(), N = 40; geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 3), 3)); const a = geo.attributes.position, o = new THREE.Line(geo, (k.fibre ??= throughWater(new THREE.LineBasicMaterial({ color: 0xd8a24a })))); o.frustumCulled = false;
  o.userData.haul = (s, b, taut = 0, dt = 0) => { pull += (taut - pull) * Math.min(1, dt); const bend = 2.2 - 0.9 * pull; for (let i = 0; i <= N; i++) { const f = i / N; a.setXYZ(i, s.x + (b.x - s.x) * f - o.position.x, s.y + (b.y - s.y) * f ** bend - o.position.y, s.z + (b.z - s.z) * f - o.position.z); } a.needsUpdate = true; };
  o.userData.dispose = () => geo.dispose(); return o;
}
export function createBait() { const k = parts(), g = new THREE.Group(), o = new THREE.Mesh(k.can, k.metal); g.add(o); g.userData.can = o; return g; }
export function createLauncher() {
  const k = parts(), g = new THREE.Group(), turn = new THREE.Group(), tilt = new THREE.Group(); tilt.position.y = PIVOT; tilt.add(new THREE.Mesh(k.tubes, k.metal)); turn.add(new THREE.Mesh(k.fork, k.metal), tilt); g.add(new THREE.Mesh(k.base, k.metal), turn);
  g.userData.point = (a, up) => { turn.rotation.y = -a; tilt.rotation.x = up; };
  g.userData.muzzle = (n, out) => tilt.localToWorld(out.set(((n % 5) - 2) * 0.41, n < 5 ? 0.27 : -0.27, -1.7)); return g;
}
