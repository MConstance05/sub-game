// The aircraft and what goes with them: a four-engined radar plane with a turning disc on its back, a naval helicopter with a
// sonar on a cable, its torpedoes and missiles, and the radio buoy. Noses point at -z.
import * as THREE from 'three';
import { throughWater } from './seabed.js';
import { finGeometry } from './fittings.js';
import { gather } from './traffic.js';
import { airModel } from './airmodels.js';
import { createTorpedo } from './submarine.js';
import { HELI } from '../sim/constants.js';

const M4 = THREE.Matrix4, place = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new M4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
// A smooth body through a row of cross-sections [z, half width, bottom, top, squareness]; 2 is round, more is boxier
function loft(rows, n = 28) {
  const pos = [], idx = [], fine = [];
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < 5; k++) { const t = k / 5, at = (j) => rows[Math.max(0, Math.min(rows.length - 1, i + j))]; fine.push(rows[0].map((_, c) => { const [a, b, d, e] = [at(-1)[c], at(0)[c], at(1)[c], at(2)[c]]; return c === 0 ? b + (d - b) * t : Math.max(c === 1 ? 0.02 : -99, 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t ** 3)); })); }
  fine.push(rows.at(-1));
  for (const [z, w, lo, hi, q] of fine) for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), p = 2 / q; pos.push(Math.sign(s) * Math.abs(s) ** p * w, (lo + hi) / 2 + (Math.sign(c) * Math.abs(c) ** p * (hi - lo)) / 2, z); }
  for (let i = 0; i < fine.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n); idx.push(a, a + n, b, b, a + n, b + n); }
  const last = (fine.length - 1) * n; for (let j = 1; j < n - 1; j++) idx.push(0, j, j + 1, last, last + j + 1, last + j);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((v, i) => (i % 3 === 2 ? [] : [v])), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const wing = (o) => finGeometry({ n: 14, ...o });
let kit;
function build() {
  const box = new THREE.BoxGeometry(1, 1, 1), tube = (r, l, r2 = r, n = 18) => new THREE.CylinderGeometry(r2, r, l, n).rotateX(-Math.PI / 2), ball = new THREE.SphereGeometry(1, 20, 14);
  const metal = throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.25, side: THREE.DoubleSide }));

  // ---- the radar plane: 46 m long, 44 m across
  const GREY = 0x9ba3a8, PALE = 0xb4babd, DARK = 0x1a2025, p = gather();
  p.add(loft([[-23, 0.12, -0.5, -0.2, 2], [-22, 0.95, -1.2, 0.45, 2], [-20, 1.6, -1.8, 1.3, 2], [-17.5, 1.85, -1.95, 1.95, 2], [-10, 1.88, -2, 2, 2], [6, 1.88, -2, 2, 2], [13, 1.55, -1.1, 1.95, 2], [19, 0.85, 0.25, 1.75, 2], [23, 0.2, 1.1, 1.5, 2]]), GREY);
  for (const [x, z, ry] of [[0.55, -20.55, 0.5], [-0.55, -20.55, -0.5], [1.25, -19.75, 1.05], [-1.25, -19.75, -1.05]]) p.add(box, DARK, place(x, 0.98, z, -0.45, -ry, 0, 0.95, 0.5, 0.12));
  for (const s of [-1, 1]) {
    p.add(wing({ chord: 9.5, tip: 2.6, thick: 1.15, span: 22, sweep: 12.5 }), PALE, place(s * 1.2, -1.1, -2.2, 0, 0, -s * (Math.PI / 2 - 0.1)));
    p.add(wing({ chord: 4.4, tip: 1.8, thick: 0.5, span: 7.6, sweep: 4.2 }), PALE, place(s * 0.6, 1.1, 18.6, 0, 0, -s * (Math.PI / 2 - 0.1)));
    for (const [x, z, y] of [[8.4, -1.6, -1.75], [14.6, 2.1, -1.1]]) { // engines hang ahead of the wing on pylons
      p.add(tube(0.95, 3.4, 0.78), GREY, place(s * x, y, z)); p.add(tube(0.78, 0.5, 0.88), PALE, place(s * x, y, z - 1.8)); p.add(tube(0.74, 0.1), 0x0c0f12, place(s * x, y, z - 2.02)); p.add(tube(0.5, 1.2, 0.72), 0x3a3f42, place(s * x, y, z + 2.2)); p.add(box, GREY, place(s * x, y + 0.85, z + 0.6, 0, 0, 0, 0.22, 1, 3));
    }
  }
  p.add(wing({ chord: 6.6, tip: 2.6, thick: 0.62, span: 7.4, sweep: 4.8 }), PALE, place(0, 1.4, 17.2));
  for (const s of [-1, 1]) p.add(wing({ chord: 2.4, tip: 1.8, thick: 0.3, span: 3.5, sweep: 0.2 }), GREY, place(s * 0.75, 1.7, 7, 0, 0, -s * 0.12));
  const dish = gather(); dish.add(new THREE.LatheGeometry([[0.01, 0.92], [2, 0.86], [3.6, 0.62], [4.45, 0.24], [4.55, 0], [4.45, -0.24], [3.6, -0.62], [2, -0.86], [0.01, -0.92]].map(([x, y]) => new THREE.Vector2(x, -y)), 40), 0x2b3035); dish.add(box, 0xc4c8c8, place(0, 0, 0, 0, 0, 0, 9, 0.5, 1.5)); dish.add(box, 0xc4c8c8, place(0, 0, 0, 0, 0, 0, 5.4, 1.62, 1.5));

  const blur = new THREE.MeshBasicMaterial({ color: 0x20262a, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false });
  kit = { metal, plane: p.done(), dish: dish.done(), blur, disc: new THREE.RingGeometry(0.6, 8.1, 56, 1).rotateX(-Math.PI / 2), disk: new THREE.RingGeometry(0.1, 1.6, 28, 1).rotateX(-Math.PI / 2), cable: new THREE.CylinderGeometry(0.045, 0.045, 1, 6).translate(0, -0.5, 0), wire: throughWater(new THREE.MeshStandardMaterial({ color: 0x0d0f10, roughness: 0.8 })) };
  // The guns in the doors: six barrels on a mount, pointing along -z
  const gun = gather(); for (let k = 0; k < 6; k++) gun.add(tube(0.022, 0.95, 0.022, 7), 0x23282b, place(Math.sin(k * 1.047) * 0.062, Math.cos(k * 1.047) * 0.062, -0.62));
  for (const z of [-0.45, -0.98]) gun.add(tube(0.092, 0.05), 0x2d3336, place(0, 0, z)); gun.add(box, 0x30363a, place(0, 0, 0.02, 0, 0, 0, 0.2, 0.22, 0.46)); gun.add(tube(0.075, 0.3), 0x3b4246, place(0, 0.02, 0.34)); gun.add(box, 0x434a3c, place(0.24, -0.06, 0.04, 0, 0, 0, 0.24, 0.26, 0.36));
  for (const s of [-1, 1]) gun.add(box, 0x15181a, place(s * 0.09, 0.02, 0.54, 0, 0, 0, 0.03, 0.16, 0.05)); gun.add(new THREE.CylinderGeometry(0.04, 0.055, 0.46, 10), 0x30363a, place(0, -0.32, 0.02)); gun.add(box, 0x30363a, place(0, -0.56, 0.02, 0, 0, 0, 0.3, 0.05, 0.34));
  kit.gun = gun.done();
  return kit;
}
const body = (geo) => { const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.add(new THREE.Mesh(geo, kit.metal)); return g; };
export function createPlane() {
  kit ?? build(); const g = body(kit.plane), dish = new THREE.Mesh(kit.dish, kit.metal); dish.position.set(0, 5.5, 7.4); g.add(dish);
  g.userData.animate = (dt) => { dish.rotation.y += dt * 1.1; }; return g;
}
const haze = (geo) => { const o = new THREE.Mesh(geo, kit.blur); o.renderOrder = 6; return o; }; // drawn after the sea behind it
const DOOR = [1.22, -0.35, -1.9]; // where the guns stand
const UP = new THREE.Vector3(0, 1, 0), NOSE = new THREE.Vector3(1, 0, 0) /* as the files have it */, bare = () => { const g = new THREE.Group(); g.userData.animate = () => {}; return g; }; // no model could be fetched
export function createHeli() {
  kit ?? build(); const m = airModel('helicopter'); if (!m) return bare();
  const { g, part, turn } = m, hang = new THREE.Group(), line = new THREE.Mesh(kit.cable, kit.wire); let a = 0, b = 0, t = 0;
  const blurs = [haze(kit.disc), haze(kit.disk)]; part.main_rotor.add(blurs[0]); part.tail_rotor.add(blurs[1]); part.hellfire_port_2.visible = part.hellfire_starboard_2.visible = false; // it carries two missiles
  const guns = [-1, 1].map((s) => { const o = new THREE.Mesh(kit.gun, kit.metal); o.position.set(s * DOOR[0], DOOR[1], DOOR[2]); o.rotation.order = 'YXZ'; o.rotation.y = -s * 1.35; o.rotation.x = -0.18; g.add(o); return o; });
  hang.position.copy(part.cable_top.position); hang.add(line, part.sonar); part.sonar.position.set(0, 0, 0); g.add(hang);
  // Turns the gun on the side of `p` towards it, as far as the door lets it, and says where its muzzle is
  g.userData.shoot = (p, out) => {
    g.updateMatrixWorld(); const l = g.worldToLocal(out.copy(p)), s = l.x < 0 ? 0 : 1, o = guns[s]; l.sub(o.position); const side = s ? -1 : 1, a = Math.atan2(-l.x, -l.z);
    o.rotation.y = side * Math.min(2.75, Math.max(0.4, a * side)); o.rotation.x = Math.max(-0.9, Math.min(0.5, Math.atan2(l.y, Math.hypot(l.x, l.z)))); o.updateMatrixWorld(); return o.localToWorld(out.set(0, 0, -1.15));
  };
  g.userData.animate = (dt, out = 0, height = HELI.hover, dead = false, fish = 2, darts = 2, far = 0, power = 1) => {
    t += dt; turn('main_rotor', UP, (a = (a + dt * (dead ? 9 : 27 * power)) % 6.28319)); turn('tail_rotor', UP, (b = (b + dt * (dead ? 2 : 41 * power)) % 6.28319)); turn('camera', UP, Math.sin(t * 0.5) * 0.9 + Math.sin(t * 0.17) * 0.6);
    part.torpedo_port.visible = fish > 1; part.torpedo_starboard.visible = fish > 0; part.hellfire_port_1.visible = darts > 1; part.hellfire_starboard_1.visible = darts > 0; part.details.visible = far < 260;
    blurs[0].visible = blurs[1].visible = power > 0.5; hang.visible = out > 0.005; if (!hang.visible) return;
    const long = 0.4 + out * (height + HELI.dip - 1.5); line.scale.y = long; part.sonar.position.y = -long; hang.rotation.set(-g.rotation.x, 0, -g.rotation.z); // it hangs straight down however the helicopter leans
  };
  return g;
}
// The light torpedo that aircraft and rockets carry, with a parachute while it is in the air
export function createLightTorpedo() {
  const m = airModel('torpedo'); if (!m) return createTorpedo(); const { g, part, turn } = m; let a = 0;
  part.parachute.visible = false;
  g.userData.animate = (dt, chute = 0) => {
    if (!chute) { a = (a + dt * 34) % 6.28319; turn('propeller_front', NOSE, a); turn('propeller_back', NOSE, -a); }
    part.parachute.visible = chute > 0.02; part.parachute.scale.set(0.5 + 0.5 * chute, 0.25 + 0.75 * chute, 0.25 + 0.75 * chute);
  };
  return g;
}
export function createHellfire() { const m = airModel('hellfire'); if (!m) return bare(); m.g.userData.animate = () => {}; return m.g; }
export function createBuoy() {
  const m = airModel('buoy'); if (!m) return bare(); const { g, part } = m; g.scale.setScalar(1.8); // over life size, so it can be found
  g.userData.animate = (t, up, afloat = up) => { part.whip.visible = up; part.lamp.visible = up && t % 1.6 < 0.25; part.collar.visible = afloat; }; return g;
}
