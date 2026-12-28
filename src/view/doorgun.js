// The six-barrelled guns in a helicopter's doors, pointing along -z: a mount that turns, on it the gun, which tips, and in that the barrels, which go
// round. And what is seen from behind one: the camera at the gunner's eye, and the fire of a gun that somebody aims
import * as THREE from 'three';
import { gather } from './traffic.js';
import { DOOR, BARREL, intoHull, way, aimDoor } from '../sim/doorgun.js';
import { HELI } from '../sim/constants.js';

const M4 = THREE.Matrix4, V3 = THREE.Vector3, place = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new M4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(sx, sy, sz));
const STEEL = 0x24292c, DARK = 0x171a1c, PART = 0x262b2f, WORN = 0x474e53, GREEN = 0x454c3b, RUBBER = 0x121314;
let made = null;
function build() {
  const box = new THREE.BoxGeometry(1, 1, 1), rod = (r, l, n = 14, r2 = r, open = false) => new THREE.CylinderGeometry(r2, r, l, n, 1, open).rotateX(-Math.PI / 2), pin = (r, l, n = 10) => new THREE.CylinderGeometry(r, r, l, n), ring = (r, t, n = 24) => new THREE.TorusGeometry(r, t, 6, n);
  // The barrels, the plates that hold them, and the slotted ring round their muzzles
  const spin = gather(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, x = Math.sin(a) * 0.05, y = Math.cos(a) * 0.05; spin.add(rod(0.0155, 0.8, 10), STEEL, place(x, y, -0.72)); spin.add(rod(0.021, 0.16, 10), PART, place(x, y, -0.38)); spin.add(rod(0.009, 0.004, 8), 0x050505, place(x, y, -1.123)); }
  for (const [z, r, l] of [[-1.0, 0.076, 0.022], [-0.7, 0.074, 0.018], [-0.42, 0.08, 0.05]]) { spin.add(rod(r, l, 24), DARK, place(0, 0, z)); for (let k = 0; k < 6; k++) { const a = (k + 0.5) * Math.PI / 3; spin.add(rod(0.007, 0.006, 6), WORN, place(Math.sin(a) * r * 0.83, Math.cos(a) * r * 0.83, z + l / 2 + 0.002)); } spin.add(rod(r + 0.003, 0.005, 24), WORN, place(0, 0, z - l / 2)); }
  spin.add(rod(0.078, 0.07, 24, 0.078, true), DARK, place(0, 0, -1.115)); spin.add(ring(0.078, 0.004), WORN, place(0, 0, -1.15)); for (let k = 0; k < 6; k++) { const a = (k + 0.5) * Math.PI / 3; spin.add(box, PART, place(Math.sin(a) * 0.078, Math.cos(a) * 0.078, -1.06, 0, 0, -a, 0.018, 0.008, 0.11)); }
  // The housing with its cam cover and clamps, the motor on top, the feeder on the right with the belt chute that comes up out of the ammunition can
  const body = gather(); body.add(rod(0.09, 0.2, 24), PART, place(0, 0, -0.26)); body.add(rod(0.1, 0.03, 24), WORN, place(0, 0, -0.35)); body.add(rod(0.098, 0.22, 24), STEEL, place(0, 0, -0.05)); for (const z of [-0.16, -0.05, 0.05]) body.add(rod(0.104, 0.014, 24), PART, place(0, 0, z)); body.add(rod(0.07, 0.12, 20, 0.098), PART, place(0, 0, 0.12)); body.add(rod(0.05, 0.05, 16), DARK, place(0, 0, 0.2));
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.2; body.add(rod(0.007, 0.012, 6), WORN, place(Math.sin(a) * 0.083, Math.cos(a) * 0.083, -0.37)); }
  body.add(rod(0.047, 0.2, 18), DARK, place(-0.075, 0.115, -0.05)); body.add(rod(0.05, 0.02, 18), WORN, place(-0.075, 0.115, -0.155)); body.add(rod(0.03, 0.03, 12), PART, place(-0.075, 0.115, 0.065)); body.add(box, PART, place(-0.06, 0.08, -0.05, 0, 0, 0.5, 0.05, 0.05, 0.12));
  body.add(rod(0.062, 0.2, 18), PART, place(0.14, -0.02, -0.08)); body.add(box, STEEL, place(0.15, 0.035, -0.08, 0, 0, 0, 0.1, 0.06, 0.17)); body.add(box, WORN, place(0.15, 0.068, -0.08, 0, 0, 0, 0.07, 0.006, 0.12)); body.add(rod(0.034, 0.215, 12), DARK, place(0.14, -0.02, -0.08));
  const belt = new THREE.CubicBezierCurve3(new V3(0.2, 0.0, -0.08), new V3(0.36, 0.05, -0.08), new V3(0.4, -0.06, 0.0), new V3(0.34, -0.22, 0.06)), up = new V3(0, 1, 0), t = new V3(), at = new V3(), turn = new THREE.Quaternion(); for (let k = 0; k <= 15; k++) { belt.getPointAt(k / 15, at); belt.getTangentAt(k / 15, t); turn.setFromUnitVectors(up, t); body.add(box, k % 2 ? 0x5a5f58 : 0x3c413b, new M4().compose(at, turn, new V3(k % 2 ? 0.036 : 0.03, 0.024, k % 2 ? 0.105 : 0.095))); }
  body.add(box, GREEN, place(0.33, -0.34, 0.07, 0, 0, 0, 0.15, 0.22, 0.34)); body.add(box, 0x545c48, place(0.33, -0.226, 0.07, 0, 0, 0, 0.162, 0.014, 0.352)); for (const z of [-0.04, 0.18]) body.add(box, DARK, place(0.408, -0.3, z, 0, 0, 0, 0.01, 0.12, 0.022)); body.add(box, 0xb9a24a, place(0.4065, -0.35, 0.07, 0, 0, 0, 0.004, 0.02, 0.13)); body.add(box, PART, place(0.2, -0.3, 0.07, 0, 0, 0, 0.14, 0.03, 0.05));
  // Two grips to hold it by, with the trigger box between them, and the sights: a post in a ring in front, a small ring behind
  body.add(box, DARK, place(0, 0.02, 0.27, 0, 0, 0, 0.12, 0.09, 0.1)); body.add(box, 0x7a2a22, place(0, 0.068, 0.275, 0, 0, 0, 0.03, 0.01, 0.045)); for (const y of [0.05, -0.05]) body.add(box, PART, place(0, y, 0.33, 0, 0, 0, 0.27, 0.018, 0.022)); for (const s of [-1, 1]) { body.add(pin(0.0175, 0.13, 12), RUBBER, place(s * 0.125, 0, 0.335, 0.12)); body.add(box, WORN, place(s * 0.09, 0.03, 0.318, 0, 0, 0, 0.02, 0.03, 0.012)); }
  for (const s of [-1, 1]) body.add(rod(0.011, 0.16, 8), PART, place(s * 0.045, 0, 0.27)); body.add(box, PART, place(0, 0.13, -0.33, 0, 0, 0, 0.012, 0.07, 0.02)); body.add(ring(0.03, 0.0028), DARK, place(0, 0.193, -0.33)); body.add(pin(0.0022, 0.03, 6), DARK, place(0, 0.178, -0.33)); body.add(box, PART, place(0, 0.12, 0.12, 0, 0, 0, 0.012, 0.09, 0.016)); body.add(ring(0.016, 0.003), DARK, place(0, 0.18, 0.12));
  for (const s of [-1, 1]) { body.add(rod(0.006, 0.3, 6), RUBBER, place(-0.085 - 0.012 * s, 0.045, 0.13, 0.08 * s)); }
  // The cradle on its post, with the plate on the sill that it turns on
  const mount = gather(); for (const s of [-1, 1]) { mount.add(box, PART, place(s * 0.118, -0.08, -0.05, 0, 0, 0, 0.014, 0.24, 0.09)); mount.add(pin(0.026, 0.03, 12).rotateZ(Math.PI / 2), WORN, place(s * 0.124, 0, -0.05)); } mount.add(box, PART, place(0, -0.2, -0.05, 0, 0, 0, 0.25, 0.024, 0.1)); mount.add(pin(0.03, 0.34, 14), STEEL, place(0, -0.37, -0.05)); mount.add(pin(0.05, 0.05, 16), WORN, place(0, -0.24, -0.05)); mount.add(pin(0.085, 0.03, 20), PART, place(0, -0.54, -0.05)); mount.add(box, PART, place(0, -0.565, 0.0, 0, 0, 0, 0.26, 0.03, 0.34)); for (const x of [-0.1, 0.1]) for (const z of [-0.13, 0.13]) mount.add(pin(0.012, 0.014, 6), WORN, place(x, -0.545, z));
  return { spin: spin.done(), body: body.done(), mount: mount.done() };
}
// One gun on side s (-1 port, 1 starboard). `aim` turns it to a direction in the helicopter's own, and `run` lets the barrels go round
export function createDoorGun(s, metal) {
  made ??= build(); const g = new THREE.Group(), tilt = new THREE.Group(), spin = new THREE.Mesh(made.spin, metal), body = new THREE.Mesh(made.body, metal), u = g.userData; let fast = 0, a = 0, kick = 0;
  if (s < 0) body.scale.x = -1; g.add(new THREE.Mesh(made.mount, metal), tilt); tilt.add(body, spin); g.position.set(s * DOOR[0], DOOR[1], DOOR[2]);
  u.turn = (yaw, pitch) => { g.rotation.y = yaw; tilt.rotation.x = pitch; }; u.turn(-s * 1.35, -0.18);
  u.muzzle = (out) => { g.updateWorldMatrix(true, true); return tilt.localToWorld(out.set(0, 0, -BARREL)); };
  u.run = (dt, on) => { fast += ((on ? 1 : 0) - fast) * Math.min(1, dt * (on ? 14 : 1.6)); if (fast > 0.004) { a = (a + dt * 41 * fast) % 6.28319; spin.rotation.z = a; } kick = on ? 0.5 + Math.random() * 0.5 : kick * Math.exp(-dt * 30); tilt.position.z = kick * 0.012; };
  return g;
}

// ---- a gun that somebody aims ----
const dir = new V3(), muzzle = new V3(), aim = new V3(), cam = new V3();
// q: the helicopter as it is drawn now, o: its model. The player at the gun sees it go where they look at once, not where it was when the host last wrote
export function drawDoorGun(stage, q, o, dt) {
  const u = o.userData, mine = stage.fly?.i === q.i ? stage.door : null; if (!u.guns) return; let side = -1, fire = false;
  if (mine || q.gn) {
    const w = mine ? aimDoor(q, mine.yaw, mine.pitch) : { side: q.gn[0], dir: way(q.gn[1], q.gn[2]) }; side = w.side; fire = mine ? mine.fire && w.ok : !!q.gn[3];
    const l = intoHull(q, w.dir), G = u.guns[side].userData; G.turn(Math.atan2(-l[0], -l[2]), Math.asin(Math.max(-1, Math.min(1, l[1]))));
    if (fire) {
      dir.set(...w.dir); G.muzzle(muzzle); const metal = q.gn?.[0] === side && q.gn[4] ? q.gn[4] : 0, land = metal ? 0 : ashore(stage, muzzle, dir), far = metal || land || HELI.manned.range; u.burst ??= {};
      stage.tracers.fire('door', muzzle, aim.copy(dir).multiplyScalar(far).add(muzzle), { dt, hold: u.burst, spread: HELI.manned.spread, hits: metal || land ? 1 : 0, dust: land > 0, near: mine ? 0.25 : 1 }); if (stage.camera.position.distanceTo(muzzle) < 400) stage.near?.shine(muzzle.x, muzzle.y, muzzle.z, 0xffa050, 14, 0.5 + 0.7 * Math.random()); if (mine) stage.shake = Math.max(stage.shake, 0.3);
    }
  }
  if (!fire) u.burst = null; if (u.busy !== undefined && stage.time < u.busy) side = u.firing; u.guns.forEach((g, i) => g.userData.run(dt, i === side && (fire || (u.busy !== undefined && stage.time < u.busy))));
}
// How far off the ground is along a line, or 0
function ashore(stage, p, d) { for (let t = 8; t < HELI.manned.range; t += 8) { const y = p.y + d.y * t; if (y < 0) return 0; if (y < stage.terrain.heightAt(p.x + d.x * t, p.z + d.z * t)) return t - 4; } return 0; }

// The gunner's eye: over the gun and a little behind it, held level however the helicopter leans. They lean out to look along the side
const EYE = 0.37;
export function doorCamera(stage, dt, q, d) {
  const v = stage.view, c = stage.camera, o = stage.objects.get('A' + q.i), w = way(v.yaw, v.pitch), s = aimDoor(q, d.yaw, d.pitch).side ? 1 : -1, fov = 58 - 34 * v.zoom;
  if (Math.abs(fov - c.fov) > 0.05) { c.fov += (fov - c.fov) * Math.min(1, dt * 12); c.updateProjectionMatrix(); }
  if (o) { o.updateMatrixWorld(); { const along = intoHull(q, w)[2]; cam.set(s * (DOOR[0] + 0.06 + 0.5 * along * along), DOOR[1] + EYE, DOOR[2]); } cam.applyMatrix4(o.matrixWorld); } else cam.set(q.x, q.y, q.z);
  c.position.set(cam.x - w[0] * 0.12, cam.y - w[1] * 0.12, cam.z - w[2] * 0.12); c.rotation.set(v.pitch, -v.yaw, 0); stage.focusReady = stage.focusAir = false; stage.chaseFrom = null;
  if ((stage.shake = Math.max(0, stage.shake - dt * 1.3)) > 0) { const k = Math.min(1, stage.shake) ** 2 * 0.02; c.rotation.x += (Math.random() - 0.5) * k; c.rotation.y += (Math.random() - 0.5) * k; }
}
