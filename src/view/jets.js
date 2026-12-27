// Draws the fighter jets and what they fire: burners, bay doors, vapour off the wings and tips, the gun, the missiles and the bombs.
// `stage` is the 3D view (stage.js), which calls these for whatever is in the snapshot.
import * as THREE from 'three';
import { JET, clamp, wrapAngle } from '../sim/constants.js';
import { ARMS, BOMBS, KINDS, vapour, enginePower } from '../sim/jetaim.js';
import { jetView, jetReady, jetLight, loadJet } from './jetview.js';
import { waveHeight } from './water.js';
import { createJetArm, hangJetArm, loadJetArms, jetArmsWarm, ARM } from './jetarms.js';

const j = (k) => (Math.random() - 0.5) * k, rand = (a, b) => a + Math.random() * (b - a), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), LIT = new THREE.Color(0.8, 0.83, 0.9), SHADE = new THREE.Color(0.42, 0.5, 0.62);
const heading = (m) => { const c = Math.cos(m.p); return [Math.sin(m.h) * c, Math.sin(m.p), -Math.cos(m.h) * c]; };
export const loadJets = () => Promise.all([loadJet(), loadJetArms()]);

function create() {
  if (!jetReady()) { const g = new THREE.Group(); g.rotation.order = 'YXZ'; return g; }
  const view = jetView(hangJetArm), { g } = view; g.userData.view = view; g.userData.dispose = view.dispose; g.userData.tips = [{}, {}]; return g;
}
// One with everything showing, for the warm-up
export function jetsWarm() {
  const a = jetReady() ? [create()] : []; for (const g of a) g.userData.view.set({ burn: 1, load: 1, bays: 1, side: 1, stores: { kind: 'air', left: 4, heat: 2 } }, 10); return [...a, ...jetArmsWarm()];
}

export function drawJet(stage, q, dt, seen) {
  const o = stage.place('A' + q.i, create, q, seen), u = o.userData, fx = stage.effects, cam = stage.camera.position, d = heading(q); o.visible = cam.y > -20 || q.y < 60;
  if (!u.view) return; const was = (u.was ??= { r: q.r, p: q.p }), far = cam.distanceTo(o.position), rate = dt > 0 ? 1 / dt : 0;
  const roll = clamp((wrapAngle(q.r - was.r) * rate) / JET.rolls, -1, 1), nod = clamp((q.p - was.p) * rate * 1.6, -1, 1); was.r = q.r; was.p = q.p;
  const wet = q.fa ? 0 : vapour(q), wing = (side) => (wet > 0 ? clamp(wet + 0.2 * roll * side, 0, 1) : 0), dark = clamp(stage.night ?? 0, 0, 1); jetLight.sun.copy(stage.sun.position).normalize(); jetLight.lit.copy(LIT).multiplyScalar(1 - 0.85 * dark); jetLight.shade.copy(SHADE).multiplyScalar(1 - 0.85 * dark);
  u.view.set({ burn: q.fa ? 0 : (0.25 + 0.75 * q.bu) * (0.35 + 0.65 * enginePower(q.y)), bays: q.do === 1 ? 1 : 0, side: q.do === 2 ? 1 : 0, pitch: clamp(nod + q.pl * 0.35, -1, 1), roll: q.fa ? 0.6 : roll, yaw: 0, load: wet, loadL: wing(1), loadR: wing(-1), night: dark, ...(q.ld !== undefined && { stores: { kind: KINDS[q.ld], left: q.mw, heat: q.hm } }) }, dt);
  u.view.details.visible = far < 380;
  if (q.fa) { // it tumbles down in flames, and leaves a rope of black smoke
    stage.plumes.lay(o, q.x, q.y, q.z, ...d, 'burnt'); o.rotation.z += (u.spin = (u.spin ?? 0) + dt * 4.2);
    for (let n = dt * 110; Math.random() < n; n--) { const k = Math.random() * 0.03 * q.v; fx.emit('fire', q.x - d[0] * k + j(2), q.y - d[1] * k + j(1.5), q.z - d[2] * k + j(2), d[0] * q.v * 0.7 + j(5), d[1] * q.v * 0.7 + j(5), d[2] * q.v * 0.7 + j(5), rand(1.2, 3), rand(0.25, 0.5), 1.2, 0.95); }
    return;
  }
  if (q.mh) { if (!u.hurt) u.hurt = {}; stage.plumes.lay(u.hurt, q.x - d[0] * 7, q.y - d[1] * 7, q.z - d[2] * 7, ...d, 'wreck', 0.7); } // it has been hit
  // Thin white threads off the wing tips while it turns hard
  if (far < 1800) { o.updateMatrixWorld(); for (const [i, name] of ['tipL', 'tipR'].entries()) { const k = clamp((wing(i ? -1 : 1) - 0.4) / 0.45, 0, 1), p = u.view.point[name], t = u.tips[i]; if (p && k > 0.05) { p.getWorldPosition(v1); stage.plumes.lay(t, v1.x, v1.y, v1.z, ...d, 'tip', k); } else if (t.plume) stage.plumes.stop(t); } }
  if (q.gu) { // a stream of tracer from beside the cockpit
    const from = u.view.point.muzzle ? u.view.point.muzzle.getWorldPosition(v1) : v1.set(q.x, q.y, q.z), to = v2.set(q.x + d[0] * 900, q.y + d[1] * 900, q.z + d[2] * 900); u.gun ??= {};
    stage.tracers.fire('jet', from, to, { dt, hold: u.gun, speed: JET.gun.speed + q.v }); if (far < 140) stage.shake = Math.max(stage.shake, 0.24);
  } else u.gun = null;
}

// Its missiles: they drop clear, the motor lights, and they leave a white line behind. The one for ships flies on a small jet engine, just over the waves
export function drawJetShot(stage, m, dt, seen) {
  const w = ARMS[m.w], K = ARM[w], o = stage.place('J' + m.i, () => createJetArm(w), m, seen), u = o.userData, fx = stage.effects, [dx, dy, dz] = heading(m); u.t = (u.t ?? 0) + dt;
  const b = (K.len / 2) * K.size + 0.4, lit = !m.c && !!u.flame;
  if (u.flame) { u.flame.visible = lit; if (lit) { const s = 0.92 + Math.random() * 0.16; u.flame.scale.set(s, s, 0.8 + Math.random() * 0.4); } }
  if (lit && !u.lit) { u.lit = true; for (let i = 0; i < 12; i++) { const v = rand(3, 24); fx.emit('mist', m.x - dx * b, m.y - dy * b, m.z - dz * b, -dx * v + j(4), -dy * v + j(4), -dz * v + j(4), rand(0.4, 1), rand(0.9, 2), 2.6, 0.4); } fx.flash(m.x - dx * b, m.y - dy * b, m.z - dz * b, 900, 0.2, 0xffc890); }
  if (lit) { stage.plumes.lay(o, m.x - dx * (b + 1.4), m.y - dy * (b + 1.4), m.z - dz * (b + 1.4), dx, dy, dz, w === 'heat' ? 'sting' : 'lance'); if (!stage.rocketOn) { stage.rocket.position.set(m.x - dx * 6, m.y - dy * 6, m.z - dz * 6); stage.rocketOn = 0.08; } }
  if (w !== 'ship') return;
  stage.plumes.lay(o, m.x - dx * b, m.y - dy * b, m.z - dz * b, dx, dy, dz, 'turbine');
  if (m.y < 16 && stage.camera.position.distanceTo(o.position) < 900) for (let n = dt * 430; Math.random() < n; n--) { // the air it pushes aside whips spray off the sea in a V behind it
    const k = Math.random() * 9 + 4, s = Math.random() < 0.5 ? -1 : 1, off = s * (0.5 + k * 0.1) + j(0.8), x = m.x - dx * k - dz * off, z = m.z - dz * k + dx * off, out = s * rand(2, 8), wet = Math.random() < 0.6;
    fx.emit(wet ? 'spray' : 'mist', x, waveHeight(x, z, stage.time) + (wet ? 0.5 : 1.8), z, -dz * out + dx * 18, rand(1, 5), dx * out + dz * 18, wet ? rand(0.7, 1.9) : rand(2.2, 4.4), rand(0.7, 1.5), 1.8, wet ? 0.7 : 0.5);
  }
}

// Its bombs. The nuclear one opens a parachute and hangs from it
export function drawJetBomb(stage, b, dt, seen) {
  const w = BOMBS[b.w], o = stage.place('J' + b.i, () => createJetArm(w), b, seen), u = o.userData; u.t = (u.t ?? 0) + dt;
  if (u.chute) { u.open = clamp((u.open ?? 0) + (b.op ? dt * 1.6 : 0), 0, 1); u.chute.visible = u.open > 0.02; u.chute.scale.set(1.5 * (0.6 + 0.4 * u.open), 1.5 * (0.2 + 0.8 * u.open), 1.5 * (0.2 + 0.8 * u.open)); if (u.open > 0) o.rotation.z += Math.sin(u.t * 1.3) * 0.08; }
}
// Rounds or fragments that strike an aircraft: sparks and a puff
export function jetHit(stage, e) {
  const fx = stage.effects; fx.flash(e.x, e.y, e.z, 2600, 0.12, 0xffd9a0); fx.emit('glow', e.x, e.y, e.z, 0, 0, 0, 3.4, 0.07, 0.3, 1);
  for (let i = 0; i < 9; i++) fx.emit('tracer', e.x + j(3), e.y + j(2), e.z + j(3), j(70), j(60), j(70), rand(0.14, 0.3), rand(0.15, 0.4), 0, 1); for (let i = 0; i < 4; i++) fx.emit('soot', e.x + j(3), e.y + j(2), e.z + j(3), j(6), j(4), j(6), rand(0.7, 1.5), rand(1.2, 2.6), 2.2, 0.5);
}
