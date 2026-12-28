// Draws the fighter jets and what they fire: engines, bay doors, vapour off the wings and tips, what happens at the speed of sound, damage, the gun, the
// missiles and the bombs.
// `stage` is the 3D view (stage.js), which calls these for whatever is in the snapshot.
import * as THREE from 'three';
import { JET, clamp, wrapAngle } from '../sim/constants.js';
import { ARMS, BOMBS, KINDS, vapour, enginePower } from '../sim/jetaim.js';
import { jetView, jetReady, jetLight, loadJet } from './jetview.js';
import { waveHeight } from './water.js';
import { createLamps, tipsOfModel, flyingLamps } from './lamps.js';
import { shine } from './nearlight.js';
import { onShip, wheels } from './deckops.js';
import { worn } from './jetwounds.js';
import { createJetArm, hangJetArm, jetArmsWarm, ARM } from './jetarms.js';

const j = (k) => (Math.random() - 0.5) * k, rand = (a, b) => a + Math.random() * (b - a), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), LIT = new THREE.Color(0.8, 0.83, 0.9), SHADE = new THREE.Color(0.42, 0.5, 0.62);
const heading = (m) => { const c = Math.cos(m.p); return [Math.sin(m.h) * c, Math.sin(m.p), -Math.cos(m.h) * c]; };
const ramp = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const loadJets = () => loadJet();

let jetLamps = null;
// Its lights sit where their glass is, a little outside the wing tips so that they show from above and below, and at the tail
const lampsOf = (view) => { const at = (n, out) => { const p = view.point[n].position; return [p.x + out, p.y, p.z]; }; return { left: at('tipL', -0.05), right: at('tipR', 0.05), tail: tipsOfModel(view.g).tail }; };
function create() {
  if (!jetReady()) { const g = new THREE.Group(); g.rotation.order = 'YXZ'; return g; }
  const view = jetView(hangJetArm), { g } = view; g.userData.view = view; g.userData.dispose = view.dispose; g.userData.tips = [{}, {}]; g.add((g.userData.lamps = createLamps((jetLamps ??= flyingLamps(lampsOf(view), [0, 1.25, 1.5], [0, -1.1, 0.5], -1.4))))); return g;
}
// One with everything showing, for the warm-up
export function jetsWarm() {
  const a = jetReady() ? [create()] : []; for (const g of a) g.userData.view.set({ thr: 1, fire: 1, load: 1, cone: 1, bays: 1, side: 1, stores: { kind: 'air', left: 4, heat: 2 } }, 10);
  if (jetReady()) { const g = create(); g.userData.view.set({ thr: 1, lost: 1, scars: '666666660000000' }, 10); a.push(g); } // and one that has been hit
  return [...a, ...jetArmsWarm()];
}

// A wing torn off in a collision turns over and over on its way down, on fire where it broke
function wings(stage, o, q, d) {
  const u = o.userData, torn = q.wo ?? 0, new_ = u.torn === undefined ? 0 : torn & ~u.torn; u.torn = torn; if (!new_) return; const fx = stage.effects;
  for (const i of [0, 1]) { const w = new_ & (1 << i) && u.view.wing(i); if (!w) continue; const side = i ? 1 : -1, away = rand(9, 17) * side, p = w.at, v = [d[0] * q.v * 0.7 - d[2] * away, d[1] * q.v * 0.7 + rand(5, 12), d[2] * q.v * 0.7 + d[0] * away];
    stage.debris.push({ o: stage.scene.add(w.o).children.at(-1), size: 1, big: true, burns: 7, tumble: [rand(1.2, 2), rand(0.3, 0.8) * side, rand(3.5, 5.5) * side], x: p.x, y: p.y, z: p.z, vx: v[0], vy: v[1], vz: v[2], h: q.h, p: q.p, r: q.r, t: 0 });
    for (let n = 0; n < 40; n++) fx.emit('tracer', p.x + j(3), p.y + j(1), p.z + j(3), v[0] + j(60), v[1] + j(50), v[2] + j(60), rand(0.08, 0.24), rand(0.3, 0.9), 0, 1); for (let n = 0; n < 16; n++) fx.emit('soot', p.x + j(3), p.y + j(1.5), p.z + j(3), v[0] * 0.85 + j(12), v[1] * 0.85 + j(10), v[2] * 0.85 + j(12), rand(0.8, 2.2), rand(0.8, 2), 2, 0.55); }
}
// Two aircraft touch: a burst of sparks and scraps, and with a full hit one ball of fire for both
export function jetClash(stage, e) {
  const fx = stage.effects, n = e.f ? 70 : 34; fx.flash(e.x, e.y, e.z, e.f ? 9000 : 3600, 0.16, 0xffd9a0); stage.scatter(e, e.f ? 12 : 5, 1.1, { x: 0, y: 0.3, z: 0 }, e.f ? 46 : 26);
  for (let i = 0; i < n; i++) fx.emit('tracer', e.x + j(2), e.y + j(2), e.z + j(2), j(120), j(90), j(120), rand(0.1, 0.3), rand(0.25, 0.8), 0, 1); for (let i = 0; i < n / 3; i++) fx.emit('soot', e.x + j(4), e.y + j(3), e.z + j(4), j(16), j(12), j(16), rand(1, 2.6), rand(1, 2.6), 2.2, 0.5);
}
// What has been shot off since the last look flies away from it, turning over, and falls into the sea
function pieces(stage, o, q, d) {
  wings(stage, o, q, d); const u = o.userData, lost = q.lo ?? 0, new_ = u.lost === undefined ? 0 : lost & ~u.lost; u.lost = lost; if (!new_) return; o.updateMatrixWorld();
  for (let i = 0; i < 8; i++) { const s = new_ & (1 << i) && u.view.shed(i); if (!s) continue; const p = s.from.getWorldPosition(v1), side = i % 2 ? 1 : -1, out = rand(6, 14) * side, fx = stage.effects;
    stage.debris.push({ o: stage.scene.add(s.o).children.at(-1), size: 1, x: p.x, y: p.y, z: p.z, vx: d[0] * q.v * 0.72 - d[2] * out, vy: d[1] * q.v * 0.72 + rand(3, 14), vz: d[2] * q.v * 0.72 + d[0] * out, h: q.h, p: q.p + rand(0, 3), t: 0 });
    for (let n = 0; n < 14; n++) fx.emit('tracer', p.x + j(1), p.y + j(1), p.z + j(1), d[0] * q.v * 0.7 + j(40), d[1] * q.v * 0.7 + j(40), d[2] * q.v * 0.7 + j(40), rand(0.08, 0.2), rand(0.2, 0.6), 0, 1); for (let n = 0; n < 5; n++) fx.emit('soot', p.x + j(1), p.y + j(1), p.z + j(1), d[0] * q.v * 0.6 + j(8), d[1] * q.v * 0.6 + j(8), d[2] * q.v * 0.6 + j(8), rand(0.5, 1.2), rand(0.6, 1.4), 2, 0.5); }
}
// It goes through the speed of sound: the cloud on it is left behind as a ring that spreads, and the shock runs on over the sea
export function jetMach(stage, e) {
  const o = stage.objects.get('A' + e.i), m = o ? { x: o.position.x, y: o.position.y, z: o.position.z, h: -o.rotation.y, p: o.rotation.x } : { ...e, h: 0, p: 0 }, d = heading(m);
  if (o) stage.shocks.leave([m.x - d[0] * 3, m.y - d[1] * 3, m.z - d[2] * 3], d, m.h, m.p, 7.5, JET.mach); stage.shocks.strike(m.x, m.y, m.z, 0.9);
}

// What comes out of a jet that has been hit: smoke from its worst holes, thin at first and then thick and black, fire in the end, fuel out of a tank, and
// soot out of an engine that is about to stop
function suffers(stage, o, q, d, dt, far, dark) {
  const u = o.userData, fx = stage.effects, bad = worn(q.sc), S = (u.sores ??= [{}, {}, {}, {}, {}]), at = u.view.sores; o.updateMatrixWorld();
  const smoke = (n, p, kind, k, back = 0.6) => { v1.set(p[0], p[1], p[2] + back).applyMatrix4(o.matrixWorld); stage.plumes.lay(S[n], v1.x, v1.y, v1.z, ...d, kind, k); };
  if (bad > 0.3 && at[0]) smoke(0, at[0], bad > 0.7 ? 'ablaze' : 'singed', bad > 0.7 ? 1 : ramp(0.25, 0.6, bad)); if (bad > 0.55 && at[1]) smoke(1, at[1], 'singed', ramp(0.45, 0.8, bad));
  if (+q.sc[14] || bad > 0.62) smoke(2, [q.i % 2 ? 2.7 : -2.7, -0.02, 5.4], 'fuel', 0.9, 0);
  for (const i of [0, 1]) if (+q.sc[12 + i] === 2) { const p = u.view.point[i ? 'nozzleR' : 'nozzleL'].position; smoke(3 + i, [p.x, p.y, p.z], 'singed', 0.55 + 0.45 * Math.sin(stage.time * 5 + i * 2)); }
  if (bad < 0.74 || far > 1500) return; const hot = ramp(0.7, 0.95, bad); // it burns: tongues that start at the edge of the hole and are drawn out by the wind
  for (const [n, p] of at.entries()) { if (n > (bad > 0.84 ? 1 : 0)) break; v1.set(p[0], p[1] + 0.06, p[2]).applyMatrix4(o.matrixWorld); const { x, y, z } = v1, big = 0.6 + p[3] * 0.7;
    for (let k = dt * 95 * hot; Math.random() < k; k--) { const b = Math.random() ** 1.5 * 0.018 * q.v, w = 0.35 * p[3]; fx.emit('fire', x - d[0] * b + j(w), y - d[1] * b + j(w * 0.4) + 0.05, z - d[2] * b + j(w), d[0] * q.v * 0.86 + j(3), d[1] * q.v * 0.86 + j(3), d[2] * q.v * 0.86 + j(3), rand(0.35, 0.8) * big, rand(0.10, 0.24), 1.3, 0.9); }
    if (!n) shine(x, y + 0.8, z, 0xff8a3a, 16, (0.35 + 0.65 * dark) * hot * (0.7 + 0.5 * Math.random())); }
}

export function drawJet(stage, q, dt, seen) {
  const o = stage.place('A' + q.i, create, q, seen), u = o.userData, fx = stage.effects, cam = stage.camera.position, d = heading(q); o.visible = cam.y > -20 || q.y < 60; onShip(stage, o, q); if (u.view) wheels(o, q, dt);
  if (!u.view) return; const was = (u.was ??= { r: q.r, p: q.p }), far = cam.distanceTo(o.position), rate = dt > 0 ? 1 / dt : 0;
  const roll = clamp((wrapAngle(q.r - was.r) * rate) / JET.rolls, -1, 1), nod = clamp((q.p - was.p) * rate * 1.6, -1, 1); was.r = q.r; was.p = q.p;
  const wet = q.fa ? 0 : vapour(q), wing = (side) => (wet > 0 ? clamp(wet + 0.2 * roll * side, 0, 1) : 0), dark = clamp(stage.night ?? 0, 0, 1); jetLight.sun.copy(stage.sun.position).normalize(); jetLight.lit.copy(LIT).multiplyScalar(1 - 0.85 * dark); jetLight.shade.copy(SHADE).multiplyScalar(1 - 0.85 * dark);
  // What the pilot asks of the control surfaces and nozzles. A little of how it really moves is mixed in, as that is smoother than the steps the snapshot comes in
  const [cp, cr, cy] = q.cs ?? [clamp(nod + q.pl * 0.35, -1, 1), roll, 0], [nl, nr] = q.nz ?? [cp, cp], mach = q.v / JET.mach, damp = 1 - 0.55 * ramp(250, 1000, q.y);
  pieces(stage, o, q, d);
  u.view.set({ thr: q.fa ? 0 : q.th ?? 0.6, fire: q.fa ? 0 : q.bu * (0.35 + 0.65 * enginePower(q.y)), vecL: q.fa ? 0 : nl, vecR: q.fa ? 0 : nr, brake: q.ab ?? 0, dead: q.fa ? 3 : q.ed ?? 0, lost: q.lo ?? 0, torn: q.wo ?? 0, holes: q.ho, scars: q.sc, id: q.i, cone: q.fa ? 0 : ramp(0.915, 0.985, mach) * (1 - ramp(1.0, 1.045, mach)) * damp,
    bays: q.do === 1 ? 1 : 0, side: q.do === 2 ? 1 : 0, pitch: clamp(cp * 0.85 + nod * 0.3, -1, 1), roll: q.fa ? 0.6 : clamp(cr * 0.8 + roll * 0.3, -1, 1), yaw: q.fa ? 0.3 : cy, load: wet, loadL: wing(1), loadR: wing(-1), night: dark, ...(q.ld !== undefined && { stores: { kind: KINDS[q.ld], left: q.mw, heat: q.hm } }) }, dt);
  u.view.details.visible = far < 380; u.lamps.visible = !q.fa && !q.lo && !q.ed && !q.wo; // hurt, it goes dark
  if (!q.fa && q.bu > 0.25 && q.y < 160) shine(q.x - d[0] * 11, q.y - d[1] * 11, q.z - d[2] * 11, 0xff9a50, 34, 1.3 * q.bu * (0.85 + 0.3 * Math.random())); // its flames light the deck and the sea under it
  if (q.fa) { // it tumbles down in flames, and leaves a rope of black smoke
    stage.plumes.lay(o, q.x, q.y, q.z, ...d, 'burnt'); o.rotation.z += (u.spin = (u.spin ?? 0) + dt * (q.wo === 2 ? -5.6 : q.wo ? 5.6 : 4.2)); // the side without a wing goes down first
    for (let n = dt * 110; Math.random() < n; n--) { const k = Math.random() * 0.03 * q.v; fx.emit('fire', q.x - d[0] * k + j(2), q.y - d[1] * k + j(1.5), q.z - d[2] * k + j(2), d[0] * q.v * 0.7 + j(5), d[1] * q.v * 0.7 + j(5), d[2] * q.v * 0.7 + j(5), rand(1.2, 3), rand(0.25, 0.5), 1.2, 0.95); }
    return;
  }
  for (const i of [0, 1]) if (q.ed & (1 << i)) { // a dead engine smokes. The flames in it belong to the model
    const p = u.view.point[i ? 'nozzleR' : 'nozzleL'].getWorldPosition(v1), s = ((u.dead ??= [{}, {}])[i]); stage.plumes.lay(s, p.x - d[0], p.y - d[1], p.z - d[2], ...d, 'stricken'); if (far > 900) continue;
    for (let n = dt * 60; Math.random() < n; n--) { const k = Math.random() * 0.02 * q.v + 0.6; fx.emit('soot', p.x - d[0] * k + j(0.4), p.y - d[1] * k + j(0.3), p.z - d[2] * k + j(0.4), d[0] * q.v * 0.72 + j(3), d[1] * q.v * 0.72 + j(3), d[2] * q.v * 0.72 + j(3), rand(0.4, 0.8), rand(0.35, 0.7), 2.6, 0.42); }
  }
  if (mach > 0.88 && q.y < 60 && far < 1500) for (let n = dt * 520 * (1 - q.y / 60); Math.random() < n; n--) { // so low and so fast, the shock tears the sea up behind it
    const k = rand(12, 60), s = Math.random() < 0.5 ? -1 : 1, off = s * (2 + k * 0.32) + j(3), x = q.x - d[0] * k - d[2] * off, z = q.z - d[2] * k + d[0] * off; if (stage.terrain.heightAt(x, z) > 0) continue; const wet_ = Math.random() < 0.6;
    fx.emit(wet_ ? 'spray' : 'mist', x, waveHeight(x, z, stage.time) + 0.6, z, d[0] * 26 - d[2] * s * 9, rand(4, 15), d[2] * 26 + d[0] * s * 9, wet_ ? rand(0.8, 2.2) : rand(2.6, 5.5), rand(0.8, 1.9), 1.7, wet_ ? 0.65 : 0.42);
  }
  if (q.sc) suffers(stage, o, q, d, dt, far, dark);
  // Thin white threads off the wing tips while it turns hard
  if (far < 1800) { o.updateMatrixWorld(); for (const [i, name] of ['tipL', 'tipR'].entries()) { const k = clamp((wing(i ? -1 : 1) - 0.4) / 0.45, 0, 1), p = u.view.point[name], t = u.tips[i]; if (p && k > 0.05) { p.getWorldPosition(v1); stage.plumes.lay(t, v1.x, v1.y, v1.z, ...d, 'tip', k); } else if (t.plume) stage.plumes.stop(t); } }
  if (q.gu) { // a stream of tracer from beside the cockpit
    const from = u.view.point.muzzle ? u.view.point.muzzle.getWorldPosition(v1) : v1.set(q.x, q.y, q.z), to = v2.set(q.x + d[0] * 900, q.y + d[1] * 900, q.z + d[2] * 900); u.gun ??= {};
    stage.tracers.fire('jet', from, to, { dt, hold: u.gun, speed: JET.gun.speed + q.v }); if (far < 140) stage.shake = Math.max(stage.shake, 0.24);
  } else u.gun = null;
}

// The wings of those that have them open once it has dropped clear
const unfold = (u, dt) => { if (u.spread && (u.wings ?? 0) < 1) { u.wings = Math.min(1, (u.wings ?? 0) + (u.t > 0.25 ? dt * 2.2 : 0)); u.spread(ramp(0, 1, u.wings)); } };
// Its missiles: they drop clear, the motor lights, and they leave a white line behind. The one for ships flies just over the waves
export function drawJetShot(stage, m, dt, seen) {
  const w = ARMS[m.w], K = ARM[w], o = stage.place('J' + m.i, () => createJetArm(w), m, seen), u = o.userData, fx = stage.effects, [dx, dy, dz] = heading(m); u.t = (u.t ?? 0) + dt; unfold(u, dt);
  const b = (K.len / 2) * K.size + 0.4, lit = !m.c && !!u.flame;
  if (u.flame) { u.flame.visible = lit; if (lit) { const s = 0.92 + Math.random() * 0.16; u.flame.scale.set(s, s, 0.8 + Math.random() * 0.4); } }
  if (lit && !u.lit) { u.lit = true; for (let i = 0; i < 12; i++) { const v = rand(3, 24); fx.emit('mist', m.x - dx * b, m.y - dy * b, m.z - dz * b, -dx * v + j(4), -dy * v + j(4), -dz * v + j(4), rand(0.4, 1), rand(0.9, 2), 2.6, 0.4); } fx.flash(m.x - dx * b, m.y - dy * b, m.z - dz * b, 900, 0.2, 0xffc890); }
  if (lit) { stage.plumes.lay(o, m.x - dx * (b + 1.4), m.y - dy * (b + 1.4), m.z - dz * (b + 1.4), dx, dy, dz, { heat: 'sting', ship: 'skimmer' }[w] ?? 'lance'); if (!stage.rocketOn) { stage.rocket.position.set(m.x - dx * 6, m.y - dy * 6, m.z - dz * 6); stage.rocketOn = 0.08; } }
  if (w !== 'ship') return;
  if (m.y < 16 && stage.camera.position.distanceTo(o.position) < 900) for (let n = dt * 430; Math.random() < n; n--) { // the air it pushes aside whips spray off the sea in a V behind it
    const k = Math.random() * 9 + 4, s = Math.random() < 0.5 ? -1 : 1, off = s * (0.5 + k * 0.1) + j(0.8), x = m.x - dx * k - dz * off, z = m.z - dz * k + dx * off, out = s * rand(2, 8), wet = Math.random() < 0.6;
    fx.emit(wet ? 'spray' : 'mist', x, waveHeight(x, z, stage.time) + (wet ? 0.5 : 1.8), z, -dz * out + dx * 18, rand(1, 5), dx * out + dz * 18, wet ? rand(0.7, 1.9) : rand(2.2, 4.4), rand(0.7, 1.5), 1.8, wet ? 0.7 : 0.5);
  }
}

// Its bombs. The nuclear one opens a parachute and hangs from it
export function drawJetBomb(stage, b, dt, seen) {
  const w = BOMBS[b.w], o = stage.place('J' + b.i, () => createJetArm(w), b, seen), u = o.userData; u.t = (u.t ?? 0) + dt; unfold(u, dt);
  if (u.chute) { u.open = clamp((u.open ?? 0) + (b.op ? dt * 1.6 : 0), 0, 1); u.chute.visible = u.open > 0.02; { const wide = 0.12 + 0.88 * ramp(0.25, 1, u.open); u.chute.scale.set(wide, wide, 0.3 + 0.7 * ramp(0, 0.5, u.open)); } if (u.open > 0) o.rotation.z += Math.sin(u.t * 1.3) * 0.08; }
}
// Rounds or fragments that strike an aircraft: sparks and a puff
export function jetHit(stage, e) {
  const fx = stage.effects; fx.flash(e.x, e.y, e.z, 2600, 0.12, 0xffd9a0); fx.emit('glow', e.x, e.y, e.z, 0, 0, 0, 3.4, 0.07, 0.3, 1);
  for (let i = 0; i < 9; i++) fx.emit('tracer', e.x + j(3), e.y + j(2), e.z + j(3), j(70), j(60), j(70), rand(0.14, 0.3), rand(0.15, 0.4), 0, 1); for (let i = 0; i < 4; i++) fx.emit('soot', e.x + j(3), e.y + j(2), e.z + j(3), j(6), j(4), j(6), rand(0.7, 1.5), rand(1.2, 2.6), 2.2, 0.5);
}
