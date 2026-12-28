// The aircraft and what goes with them: a four-engined radar plane with a turning disc on its back, a naval helicopter with a
// sonar on a cable, its torpedoes and missiles, and the radio buoy. Noses point at -z.
import * as THREE from 'three';
import { throughWater } from './seabed.js';
import { gather } from './traffic.js';
import { airModel } from './airmodels.js';
import { createHellfire } from './hellfire.js';
import { createTorpedo } from './submarine.js';
import { createLamps, tipsOfModel, flyingLamps, HELI_TIPS } from './lamps.js';
import { HELI } from '../sim/constants.js';

const M4 = THREE.Matrix4, place = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new M4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
let kit;
function build() {
  const box = new THREE.BoxGeometry(1, 1, 1), tube = (r, l, r2 = r, n = 18) => new THREE.CylinderGeometry(r2, r, l, n).rotateX(-Math.PI / 2);
  const metal = throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.25, side: THREE.DoubleSide }));

  const blur = new THREE.MeshBasicMaterial({ color: 0x20262a, vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  // Turning blades: thickest halfway out, and gone at the tips, so that there is no edge
  const sweep = (from, to, n, most) => { const g = new THREE.RingGeometry(from, to, n, 6).rotateX(-Math.PI / 2), P = g.attributes.position, c = []; for (let i = 0; i < P.count; i++) { const k = (Math.hypot(P.getX(i), P.getZ(i)) - from) / (to - from); c.push(1, 1, 1, most * Math.sin(Math.PI * Math.min(1, Math.max(0, k)) ** 0.8)); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); return g; };
  kit = { metal, blur, disc: sweep(0.6, 8.3, 56, 0.17), disk: sweep(0.1, 1.7, 28, 0.2), cable: new THREE.CylinderGeometry(0.045, 0.045, 1, 6).translate(0, -0.5, 0), wire: throughWater(new THREE.MeshStandardMaterial({ color: 0x0d0f10, roughness: 0.8 })) };
  // The guns in the doors: six barrels on a mount, pointing along -z
  const gun = gather(); for (let k = 0; k < 6; k++) gun.add(tube(0.022, 0.95, 0.022, 7), 0x23282b, place(Math.sin(k * 1.047) * 0.062, Math.cos(k * 1.047) * 0.062, -0.62));
  for (const z of [-0.45, -0.98]) gun.add(tube(0.092, 0.05), 0x2d3336, place(0, 0, z)); gun.add(box, 0x30363a, place(0, 0, 0.02, 0, 0, 0, 0.2, 0.22, 0.46)); gun.add(tube(0.075, 0.3), 0x3b4246, place(0, 0.02, 0.34)); gun.add(box, 0x434a3c, place(0.24, -0.06, 0.04, 0, 0, 0, 0.24, 0.26, 0.36));
  for (const s of [-1, 1]) gun.add(box, 0x15181a, place(s * 0.09, 0.02, 0.54, 0, 0, 0, 0.03, 0.16, 0.05)); gun.add(new THREE.CylinderGeometry(0.04, 0.055, 0.46, 10), 0x30363a, place(0, -0.32, 0.02)); gun.add(box, 0x30363a, place(0, -0.56, 0.02, 0, 0, 0, 0.3, 0.05, 0.34));
  kit.gun = gun.done();
  return kit;
}
// The radar plane: its disc goes round once in six seconds, and its fans turn with the engines
let planeLamps = null;
export function createPlane() {
  const m = airModel('awacs'); if (!m) return bare(); const { g, part, turn } = m; let a = 0, b = 0;
  const lamps = createLamps((planeLamps ??= flyingLamps(tipsOfModel(g), [0, 3.2, -8], [0, -2.6, -4], -2.2))); g.add(lamps);
  g.userData.trails = [1, 2, 3, 4].map((n) => part['engine_' + n].position);
  g.userData.animate = (dt, out, height, dead = false, fish, darts, far = 0) => {
    turn('rotodome', UP, (a = (a + dt * 1.05) % 6.28319)); b = (b + dt * (dead ? 5 : 19)) % 6.28319; for (let n = 1; n < 5; n++) turn('fan_' + n, UP, b + n); part.details.visible = far < 320; lamps.visible = !dead;
  };
  return g;
}
const haze = (geo) => { const o = new THREE.Mesh(geo, kit.blur); o.renderOrder = 6; return o; }; // drawn after the sea behind it
const DOOR = [1.22, -0.35, -1.9]; // where the guns stand
const UP = new THREE.Vector3(0, 1, 0), NOSE = new THREE.Vector3(1, 0, 0) /* as the files have it */, bare = () => { const g = new THREE.Group(); g.userData.animate = () => {}; return g; }; // no model could be fetched
export function createHeli() {
  kit ?? build(); const m = airModel('helicopter'); if (!m) return bare();
  const { g, part, turn } = m, hang = new THREE.Group(), line = new THREE.Mesh(kit.cable, kit.wire); let a = 0, b = 0, t = 0;
  const blurs = [haze(kit.disc), haze(kit.disk)]; part.main_rotor.add(blurs[0]); part.tail_rotor.add(blurs[1]); const darted = ['port', 'starboard'].map((s) => { const old = part[`hellfire_${s}_1`], o = createHellfire(); o.position.copy(old.position); g.add(o); old.removeFromParent(); part[`hellfire_${s}_2`].removeFromParent(); return o; }); // it carries two missiles, in place of the four plain ones of the file
  const guns = [-1, 1].map((s) => { const o = new THREE.Mesh(kit.gun, kit.metal); o.position.set(s * DOOR[0], DOOR[1], DOOR[2]); o.rotation.order = 'YXZ'; o.rotation.y = -s * 1.35; o.rotation.x = -0.18; g.add(o); return o; });
  // Red to port, green to starboard, white astern, and red beacons above and below that flash in turn
  const lamps = createLamps(flyingLamps(HELI_TIPS, [0, 1.35, 3.2], [0, -1.75, 1.8])); g.add(lamps);
  hang.position.copy(part.cable_top.position); hang.add(line, part.sonar); part.sonar.position.set(0, 0, 0); g.add(hang);
  for (const n of ['torpedo_port', 'torpedo_starboard']) { const o = slung(); if (!o) break; o.position.copy(part[n].position); part[n].parent.add(o); part[n].removeFromParent(); part[n] = o; }
  // Turns the gun on the side of `p` towards it, as far as the door lets it, and says where its muzzle is
  g.userData.shoot = (p, out) => {
    g.updateMatrixWorld(); const l = g.worldToLocal(out.copy(p)), s = l.x < 0 ? 0 : 1, o = guns[s]; l.sub(o.position); const side = s ? -1 : 1, a = Math.atan2(-l.x, -l.z);
    o.rotation.y = side * Math.min(2.75, Math.max(0.4, a * side)); o.rotation.x = Math.max(-0.9, Math.min(0.5, Math.atan2(l.y, Math.hypot(l.x, l.z)))); o.updateMatrixWorld(); return o.localToWorld(out.set(0, 0, -1.15));
  };
  g.userData.animate = (dt, out = 0, height = HELI.hover, dead = false, fish = 2, darts = 2, far = 0, power = 1) => {
    t += dt; turn('main_rotor', UP, (a = (a + dt * (dead ? 9 : 27 * power)) % 6.28319)); turn('tail_rotor', UP, (b = (b + dt * (dead ? 2 : 41 * power)) % 6.28319)); turn('camera', UP, Math.sin(t * 0.5) * 0.9 + Math.sin(t * 0.17) * 0.6);
    part.torpedo_port.visible = fish > 1; part.torpedo_starboard.visible = fish > 0; darted[0].visible = darts > 1; darted[1].visible = darts > 0; for (const o of darted) o.children[1].visible = o.children[2].visible = far < 420; part.details.visible = far < 260;
    blurs[0].visible = blurs[1].visible = power > 0.5; lamps.visible = power > 0 && !dead; hang.visible = out > 0.005; if (!hang.visible) return;
    const long = 0.4 + out * (height + HELI.dip - 1.5); line.scale.y = long; part.sonar.position.y = -long; hang.rotation.set(-g.rotation.x, 0, -g.rotation.z); // it hangs straight down however the helicopter leans
  };
  return g;
}
// The light torpedo that aircraft and destroyers drop. Slung under an aircraft, a can on its tail holds the parachute; once that opens the can
// is gone, and in the sea so is the strap the parachute hung from
function slung() { const m = airModel('torpedo'); if (!m) return null; for (const n of ['parachute', 'risers', 'harness', 'propeller_front', 'propeller_back']) m.part[n].visible = false; return m.g; }
export function createLightTorpedo() {
  const m = airModel('torpedo'); if (!m) return createTorpedo(); const { g, part, turn } = m; let a = 0;
  g.userData.animate = (dt, chute) => { // chute: how far it is open while the torpedo falls, or left out once it swims
    const falls = chute !== undefined; part.harness.visible = falls; part.pack.visible = falls && chute <= 0.02; part.propeller_front.visible = part.propeller_back.visible = !part.pack.visible;
    if (!falls) { a = (a + dt * 34) % 6.28319; turn('propeller_front', NOSE, a); turn('propeller_back', NOSE, -a); }
    if ((part.parachute.visible = part.risers.visible = chute > 0.02)) part.parachute.scale.set(0.5 + 0.5 * chute, 0.25 + 0.75 * chute, 0.25 + 0.75 * chute);
  };
  g.userData.animate(0); return g;
}
export function createBuoy() {
  const m = airModel('buoy'); if (!m) return bare(); const { g, part } = m; g.scale.setScalar(1.8); // over life size, so it can be found
  g.userData.animate = (t, up, afloat = up) => { part.whip.visible = up; part.lamp.visible = up && t % 1.6 < 0.25; part.collar.visible = afloat; }; return g;
}
