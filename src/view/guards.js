// What the destroyer uses against torpedoes: the decoy on its cable and the noisemakers it throws, both from model files, and the two launchers on the
// roof of its hangar with ten rockets each. Noses point at -z.
import * as THREE from 'three';
import { throughWater } from './seabed.js';
import { gather } from './traffic.js';
import { airModel } from './airmodels.js';

const M4 = THREE.Matrix4, at = (x, y, z, rx = 0, ry = 0, rz = 0) => new M4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
export const LAUNCHERS = [[-5.6, 13.75, 49.5], [5.6, 13.75, 49.5]], PIVOT = 1.35, LINKS = 16;
let kit;
function build() {
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), tube = (r, l, r2 = r, n = 20) => new THREE.CylinderGeometry(r2, r, l, n).rotateX(-Math.PI / 2), post = (r, h, n = 24) => new THREE.CylinderGeometry(r, r, h, n);
  const metal = throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 })), rope = throughWater(new THREE.LineBasicMaterial({ color: 0x20262a }));
  const GREY = 0x788086, DARK = 0x15191c, EDGE = 0x6d7479, ORANGE = 0xc8642a;
  // The launcher: a round base, a fork, and between its arms ten tubes in two rows
  const base = gather(), fork = gather(), tubes = gather();
  base.add(post(1.15, 0.3), GREY, at(0, 0.15, 0)); base.add(post(0.95, 0.12), DARK, at(0, 0.36, 0)); for (let k = 0; k < 10; k++) base.add(post(0.05, 0.08, 6), EDGE, at(Math.sin(k * 0.628) * 1.04, 0.33, Math.cos(k * 0.628) * 1.04));
  fork.add(post(0.85, 0.22), GREY, at(0, 0.52, 0)); fork.add(box(2.5, 0.2, 1.0), GREY, at(0, 0.62, 0)); for (const s of [-1, 1]) { fork.add(box(0.2, 1.05, 0.85), GREY, at(s * 1.18, 1.1, 0)); fork.add(post(0.2, 0.12), DARK, at(s * 1.32, PIVOT, 0, 0, 0, Math.PI / 2)); }
  tubes.add(box(2.1, 0.14, 1.5), EDGE, at(0, 0, 0.1)); tubes.add(box(2.12, 0.98, 0.12), GREY, at(0, 0, -0.55)); tubes.add(box(2.12, 0.98, 0.12), GREY, at(0, 0, 0.75));
  for (const y of [-0.27, 0.27]) for (let k = 0; k < 5; k++) { const x = (k - 2) * 0.41; tubes.add(tube(0.185, 2.7), GREY, at(x, y, 0)); tubes.add(new THREE.TorusGeometry(0.175, 0.022, 6, 18), EDGE, at(x, y, -1.35)); tubes.add(new THREE.CircleGeometry(0.155, 18), DARK, at(x, y, -1.356, 0, Math.PI, 0)); tubes.add(new THREE.CircleGeometry(0.155, 18), DARK, at(x, y, 1.356)); }
  return { metal, rope, base: base.done(), fork: fork.done(), tubes: tubes.done() };
}
const parts = () => (kit ??= build());
export const guardMetal = () => parts().metal;

const SIDES = 9, WIRE = Array.from({ length: SIDES }, (_, j) => [Math.cos((j * Math.PI * 2) / SIDES), Math.sin((j * Math.PI * 2) / SIDES)]);
function cable() { // round, one ring for each link; where it goes is up to `haul`
  const g = new THREE.BufferGeometry(), n = (LINKS + 1) * SIDES, nor = new Float32Array(n * 3), col = new Float32Array(n * 3).fill(0.02), idx = [];
  for (let i = 0; i <= LINKS; i++) for (let j = 0; j < SIDES; j++) { const a = i * SIDES + j, b = i * SIDES + ((j + 1) % SIDES); nor[a * 3] = WIRE[j][0]; nor[a * 3 + 1] = WIRE[j][1]; if (i < LINKS) idx.push(a, a + SIDES, b, b, a + SIDES, b + SIDES); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
export function createTowed() {
  const k = parts(), g = new THREE.Group(), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((LINKS + 1) * 3), 3));
  const line = new THREE.Line(geo, k.rope); line.frustumCulled = false; const thick = new THREE.Mesh(cable(), k.metal), P = thick.geometry.attributes.position; thick.frustumCulled = false; g.add(line, thick); const m = airModel('decoy'); if (m) g.add(m.g); const v = new THREE.Vector3(), a = geo.attributes.position;
  g.userData.haul = (stern) => { // its cable, from the stern down to the nose
    g.updateMatrixWorld(); const to = g.worldToLocal(v.copy(stern)), z0 = -1.46; // where the boot on its nose ends
    for (let i = 0; i <= LINKS; i++) { const f = i / LINKS; a.setXYZ(i, to.x * f, to.y * f ** 2.6, z0 + (to.z - z0) * f); } a.needsUpdate = true;
    for (let i = 0; i <= LINKS; i++) for (let j = 0; j < SIDES; j++) P.setXYZ(i * SIDES + j, a.getX(i) + WIRE[j][0] * 0.045, a.getY(i) + WIRE[j][1] * 0.045, a.getZ(i)); P.needsUpdate = true; // thick enough to see up close; far off the line does it
  };
  g.userData.dispose = () => { geo.dispose(); thick.geometry.dispose(); }; return g;
}
// The cable between a boat and its radio buoy. It trails behind the boat and climbs to the buoy at the end
export function createTether() {
  let pull = 0; const k = parts(), geo = new THREE.BufferGeometry(), N = 40; geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 3), 3)); const a = geo.attributes.position, o = new THREE.Line(geo, (k.fibre ??= throughWater(new THREE.LineBasicMaterial({ color: 0xd8a24a })))); o.frustumCulled = false;
  o.userData.haul = (s, b, taut = 0, dt = 0) => { pull += (taut - pull) * Math.min(1, dt); const bend = 2.2 - 0.9 * pull; for (let i = 0; i <= N; i++) { const f = i / N; a.setXYZ(i, s.x + (b.x - s.x) * f - o.position.x, s.y + (b.y - s.y) * f ** bend - o.position.y, s.z + (b.z - s.z) * f - o.position.z); } a.needsUpdate = true; };
  o.userData.dispose = () => geo.dispose(); return o;
}
// A noisemaker. Its float lies folded under a lid in the air, and fills with gas once it is in the sea
export function createBait() {
  const g = new THREE.Group(), m = airModel('noisemaker'); g.userData.can = m?.g ?? new THREE.Group(); g.add(g.userData.can); let full = 1;
  g.userData.fill = (dt, flying) => { if (!m) return; full = flying ? 0 : Math.min(1, full + dt * 1.6); const f = 1 - (1 - full) ** 3; m.part.lid.visible = !!flying; m.part.float.visible = !flying; m.part.float.scale.set(0.35 + 0.65 * f, 0.35 + 0.65 * f, 0.2 + 0.8 * f); };
  g.userData.fill(0); return g;
}
export function createLauncher() {
  const k = parts(), g = new THREE.Group(), turn = new THREE.Group(), tilt = new THREE.Group(); tilt.position.y = PIVOT; tilt.add(new THREE.Mesh(k.tubes, k.metal)); turn.add(new THREE.Mesh(k.fork, k.metal), tilt); g.add(new THREE.Mesh(k.base, k.metal), turn);
  g.userData.point = (a, up) => { turn.rotation.y = -a; tilt.rotation.x = up; };
  g.userData.muzzle = (n, out) => tilt.localToWorld(out.set(((n % 5) - 2) * 0.41, n < 5 ? 0.27 : -0.27, -1.7)); return g;
}
