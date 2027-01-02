// Draws the missiles that are not nuclear in flight, with what they do to the water and the air on their way: the way up through the sea, the
// motor lighting over it, the trail, the parts they drop. `stage` is the 3D view (stage.js), which calls these for whatever is in the snapshot.
import * as THREE from 'three';
import { WARSHIP } from '../sim/constants.js';

import { createMissile, createCapsule, createBooster, createDart, createRound, ROUND, createSeaRocket, createSalvoRocket, hellfireFire } from './missiles.js';
import { createCanister } from './boat.js';
import { createHellfire } from './hellfire.js';

import { SIZES } from '../sim/ports.js';

// A boat whose weapons keep one size from the tube to the target (`sizes` in its description). Otherwise they grow to a little over life size once they are out, so that they can be seen from afar
const FULL = 1.25, sizeOf = (m) => (SIZES ? (m.k ? SIZES.tomahawk : SIZES.cruise) : FULL);
const SALVO = WARSHIP.salvo, j = (k) => (Math.random() - 0.5) * k, rand = (a, b) => a + Math.random() * (b - a);
const heading = (m) => { const c = Math.cos(m.p); return [Math.sin(m.h) * c, Math.sin(m.p), -Math.cos(m.h) * c]; };
// The last smoke of a motor that has just burnt out: full strength while it burns, then gone in a third of a second
const fades = (u, burning, dt) => (u.smoke = burning ? 1 : Math.max(0, (u.smoke ?? 0) - dt * 3));
function light(stage, m, d, back, k) { if (stage.rocketOn) return; stage.rocket.position.set(m.x - d[0] * back, m.y - d[1] * back, m.z - d[2] * back); stage.rocketOn = k; }

// The thick white smoke of solid fuel, driven down on the sea: it spreads over the water in a heap, stays there and drifts off slowly
export function billows(fx, x, y, z, d, n, s) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, q = Math.random(), v = rand(3, 24) * s * q, up = q < 0.35 ? Math.random() * Math.min(16, Math.max(2, y)) : rand(1, 4) * s; // some of it hangs in the way down, the rest runs out over the water
    fx.emit('billow', x + Math.cos(a) * 2 * s - d[0] * (y - up), up, z + Math.sin(a) * 2 * s - d[2] * (y - up), Math.cos(a) * v, rand(0.5, 5) * (1.3 - q), Math.sin(a) * v, rand(5, 9.5) * s, rand(9, 20), rand(1.1, 1.8), 0.78);
  }
}
// A motor lights low over the sea: its jet flattens the water, boils it white and drives it outwards. k: how strong it is
export function lights(stage, x, y, z, d, k = 1) {
  const fx = stage.effects, low = Math.max(0, 1 - y / 40), s = Math.sqrt(k); fx.flash(x, y, z, 3600 * k, 0.45, 0xffc27a); fx.emit('glow', x, y, z, 0, 0, 0, 13 * s, 0.09, 0.4, 0.9);
  for (let i = 0; i < 34 * k; i++) { const v = rand(8, 40); fx.emit('mist', x + j(1.5), y + j(1.5), z + j(1.5), -d[0] * v + j(7), -d[1] * v + j(7), -d[2] * v + j(7), rand(1.2, 2.6) * s, rand(1.6, 3.6), 2.4, 0.42); }
  if (low <= 0 || y < 0) return;
  for (let i = 0; i < 45 * k * low; i++) { const a = Math.random() * 6.283, v = rand(9, 34) * s, q = rand(1, 5); fx.emit('mist', x + Math.cos(a) * q, rand(0.4, 2.6), z + Math.sin(a) * q, Math.cos(a) * v, rand(0, 5), Math.sin(a) * v, rand(1.6, 4.6) * s, rand(2.4, 6), 2.4, 0.4 * low); }
  for (let i = 0; i < 90 * k * low; i++) { const a = Math.random() * 6.283, v = rand(8, 26) * s; fx.emit('spray', x + Math.cos(a) * 2, 0.2, z + Math.sin(a) * 2, Math.cos(a) * v, rand(3, 12), Math.sin(a) * v, rand(0.3, 1), rand(0.8, 1.7), 1.2, 0.45); }
  billows(fx, x, y, z, d, Math.round(80 * k * low), s); fx.foamPatch(x, z, 15 * s, Math.round(40 * k));
}
// Water it has carried up with it, running off the skin and falling behind
export function streams(stage, m, d, dt, len, k = 1) {
  const fx = stage.effects; for (let n = dt * 230 * k; Math.random() < n; n--) { const s = rand(-0.5, 0.6) * len; fx.emit('sheet', m.x + d[0] * s + j(1.2), m.y + d[1] * s, m.z + d[2] * s + j(1.2), d[0] * 6 + j(2.5), 5 + j(5), d[2] * 6 + j(2.5), rand(0.5, 1.7) * k, rand(0.5, 1.2), 0.8, 0.5); if (Math.random() < 0.22) fx.emit('mist', m.x + d[0] * s, m.y + d[1] * s, m.z + d[2] * s, d[0] * 5 + j(3), 4 + j(3), d[2] * 5 + j(3), rand(0.8, 1.7) * k, rand(0.9, 1.9), 2, 0.28); }
}
// Bubbles along the way it has come since the last frame, however long that frame was
export function wake(stage, u, m, d, gap, back, one) {
  const q = u.last, len = Math.min(120, Math.hypot(m.x - q.x, m.y - q.y, m.z - q.z)); u.trail += len / gap; const n = Math.min(260, Math.floor(u.trail)); u.trail -= Math.floor(u.trail);
  for (let i = 0; i < n; i++) { const k = (i + Math.random()) / n; one(stage.effects, q.x + (m.x - q.x) * k - d[0] * back, q.y + (m.y - q.y) * k - d[1] * back, q.z + (m.z - q.z) * k - d[2] * back, i); } return len;
}

// The cruise missile and the Tomahawk. m.f: 0 rising under water, 1 clear of the sea, 2 booster burning, 3 cruising, 4 warhead sinking, and for
// a Tomahawk 5 booster burning under water, 6 second stage burning
export function flyMissile(stage, m, dt, seen) {
  const shell = m.k && m.f === 0, fx = stage.effects, k = sizeOf(m) / FULL, d = heading(m), [dx, dy, dz] = d, ax = dx * k, ay = dy * k, az = dz * k; // ax, ay, az: a metre along it, as large as it is drawn. shell: a Tomahawk still in its capsule
  const o = stage.place((shell ? 'k' : 'm') + m.i, shell ? createCapsule : () => createMissile(m.k ? 'tomahawk' : 'cruise'), m, seen), u = o.userData;
  if (u.stage === undefined) {
    u.stage = m.f; u.last = { x: m.x, y: m.y, z: m.z };
    if (m.k && m.f === 5) {
      fx.burst('bubble', 150, m.x - dx * 5, m.y - dy * 5, m.z - dz * 5, 12, 1.5, 3, { up: 6, alpha: 0.8, spread: 2 }); fx.burst('cloud', 16, m.x - dx * 6, m.y - dy * 6, m.z - dz * 6, 9, 3, 2, { growth: 1.7, up: 4, alpha: 0.4, spread: 2 }); fx.flash(m.x - dx * 8, m.y - dy * 8, m.z - dz * 8, 1500, 0.5, 0xffd2a0); stage.onIgnite?.(m);
      for (const [part, up, out] of [['cap', 5, 7], ['tube', -2, -1.5]]) stage.debris.push({ o: stage.scene.add(createCapsule(part)).children.at(-1), x: m.x, y: m.y, z: m.z, vx: Math.cos(m.h) * out + dx * 9, vy: up + dy * 6, vz: Math.sin(m.h) * out + dz * 9, h: m.h, p: m.p, t: 0, cold: true, wet: true, size: FULL * k }); // the capsule falls open: the cap is knocked aside, the empty tube drops away behind
    }
    if (m.f === 0 && !m.k) fx.eject(m.x, m.y, m.z);
  }
  if (m.f !== u.stage) {
    if (m.f === 2) { if (u.stage !== 5) { lights(stage, m.x - ax * 8, m.y - ay * 8, m.z - az * 8, d); stage.onIgnite?.(m); } else lights(stage, m.x - dx * 8, Math.max(1, m.y - dy * 8), m.z - dz * 8, d, 0.7); }
    if (m.f === 6) { for (let i = 0; i < 16; i++) { const v = rand(4, 30); fx.emit('mist', m.x - dx * 6, m.y - dy * 6, m.z - dz * 6, -dx * v + j(8), -dy * v + j(8), -dz * v + j(8), rand(0.9, 2), rand(1.2, 2.6), 2.4, 0.4); } fx.flash(m.x - dx * 8, m.y - dy * 8, m.z - dz * 8, 1800, 0.3, 0xffc27a); stage.onIgnite?.(m); }
    if ((m.f === 3 || m.f === 6) && u.stage === 2) stage.debris.push({ o: stage.scene.add(createBooster()).children.at(-1), x: m.x - ax * 5, y: m.y - ay * 5, z: m.z - az * 5, size: FULL * k, vx: dx * (m.k ? 48 : 95), vy: m.k ? dy * 48 : 12, vz: dz * (m.k ? 48 : 95), h: m.h, p: m.p, t: 0, smokes: true });
    if (m.f === 4) stage.plumes.stop(o); u.was = u.stage; u.stage = m.f;
  }
  u.animate?.(dt, m.f, stage.camera);
  if (SIZES) o.scale.setScalar(FULL * k); else if (!m.k) { u.size ??= m.f === 0 ? 0.8 : 1.25; if (m.f > 0 || u.size > 0.8 || m.y > u.last.y) u.size = Math.min(1.25, u.size + dt * 0.4); o.scale.setScalar(u.size); } // it fits its tube, and grows a little over life size on the way up
  const burning = m.f === 2 || m.f === 5 || m.f === 6, smoke = fades(u, m.f === 2, dt), second = m.f === 6 ? 1 : 0;
  if (smoke > 0 && m.f !== 6 && m.f !== 4) { if (m.y - ay * 11 > 0) stage.plumes.lay(o, m.x - ax * 11, m.y - ay * 11, m.z - az * 11, dx, dy, dz, 'booster', smoke); } else if (second) stage.plumes.lay(o, m.x - ax * 6.5, m.y - ay * 6.5, m.z - az * 6.5, dx, dy, dz, 'second');
  else if (m.f === 3) stage.plumes.lay(o, m.x - ax * 5, m.y - ay * 5, m.z - az * 5, dx, dy, dz, 'turbine'); // the jet engine leaves only haze
  if (m.f === 5 && m.y < 0) for (let n = dt * 260; Math.random() < n; n--) { const b = rand(8, 13); fx.emit(Math.random() < 0.4 ? 'cloud' : 'bubble', m.x - dx * b + j(1.6), Math.min(-0.6, m.y - dy * b + j(1.6)), m.z - dz * b + j(1.6), dx * 26 + j(9), dy * 26 + j(9), dz * 26 + j(9), rand(0.7, 1.9), rand(0.35, 0.8), 2.4, 0.55); } // steam boiling round the flame
  if (m.f === 5) wake(stage, u, m, d, 0.09, 4, (f, x, y, z) => { if (y < 0) f.emit(Math.random() < 0.16 ? 'cloud' : 'bubble', x - dx * 5 + j(2.6), y - dy * 5 + j(2.6), z - dz * 5 + j(2.6), j(5) - dx * 9, 2 + j(5) - dy * 9, j(5) - dz * 9, 0.7 + Math.random() * 1.8, 3.2, 1.8, 0.6); }); // a roaring column of gas and steam under water
  else if (m.f === 0 || m.f === 4) {
    const len = wake(stage, u, m, d, m.f === 0 && m.k ? 0.7 : 0.16, 6, (f, x, y, z) => f.emit('bubble', x + j(4), y + j(5), z + j(4), j(5), 2, j(5), 0.7 + Math.random() * 1.3, 2.5, 0.6, 0.7)), q = u.last;
    if (m.f === 4 && m.y > -26) for (let i = len * 5; Math.random() < i; i--) { // the sheath of air it drags in with it
      const k = Math.random(), big = i % 6 < 1; fx.emit(big ? 'cloud' : 'bubble', q.x + (m.x - q.x) * k - dx * 5 + j(3), Math.min(-0.5, q.y + (m.y - q.y) * k - dy * 5 + j(3)), q.z + (m.z - q.z) * k - dz * 5 + j(3), dx * 9 + j(7), dy * 9 + 3 + j(5), dz * 9 + j(7), big ? 3 : 0.6 + Math.random() * 1.6, 3, 1.2, big ? 0.2 : 0.7);
    }
  }
  if (m.f === 2 && m.y < 80 && m.y > 0) for (let n = dt * 46 * (1 - m.y / 80); Math.random() < n; n--) billows(fx, m.x, m.y, m.z, d, 1, 1); // its jet still reaches the water
  if (m.f === 1 || (m.f === 2 && u.was === 5 && m.y < 45)) streams(stage, m, d, dt, 9);
  Object.assign(u.last, { x: m.x, y: m.y, z: m.z }); if (burning) light(stage, m, d, 15, m.f === 6 ? 0.16 : 0.3);
}

// A canister from the launcher in the air or sinking, or the destroyer's torpedo on its rocket (w). rf: 0 burning, 1 coasting, 2 sinking
export function flyRocket(stage, m, dt, seen) {
  const o = stage.place('r' + m.i, m.w ? createSeaRocket : createCanister, m, seen), u = o.userData, d = heading(m), [dx, dy, dz] = d; u.last ??= { x: m.x, y: m.y, z: m.z };
  if (m.w) { u.animate(dt, m.rf, stage.camera); const k = fades(u, m.rf === 0, dt); if (k > 0 && m.rf < 2) stage.plumes.lay(o, m.x - dx * 8, m.y - dy * 8, m.z - dz * 8, dx, dy, dz, 'asroc', k); if (m.rf === 0) light(stage, m, d, 12, 0.3); }
  else { u.size = SIZES ? SIZES.canister : Math.min(2.4, (u.size ?? 1) + dt * 1.1); o.scale.setScalar(u.size); } // it has no motor, so it leaves nothing behind
  if (m.rf === 2) wake(stage, u, m, d, 0.14, m.w ? 6 : 3, (f, x, y, z, i) => { if (y < -0.5) f.emit(i % 14 ? 'bubble' : 'cloud', x + j(1), y + j(1), z + j(1), j(2), 2 + j(2), j(2), i % 14 ? 0.35 + Math.random() * 0.8 : 1.4, 2.4 + Math.random() * 1.6, 0.7, i % 14 ? 0.65 : 0.25); });
  Object.assign(u.last, { x: m.x, y: m.y, z: m.z });
}

// Missiles against things in the air. w: still under water. kind: see createDart
export function flyDart(stage, m, dt, seen, kind, size) {
  const o = stage.place('a' + m.i, () => createDart(kind), m, seen), u = o.userData, fx = stage.effects, d = heading(m), [dx, dy, dz] = d;
  if (!u.last) { u.last = { x: m.x, y: m.y, z: m.z }; if (m.w) { fx.burst('cloud', 14, m.x, m.y, m.z, 7, 3, 2, { growth: 1.7, up: 8, alpha: 0.35, spread: 1 }); fx.burst('bubble', 90, m.x, m.y, m.z, 9, 1, 3, { up: 12, alpha: 0.8, spread: 1.5 }); } }
  if (u.wet && !m.w) lights(stage, m.x - dx * 3, m.y - dy * 3, m.z - dz * 3, d, 0.3); u.wet = !!m.w; u.animate(!m.w, dt, size, stage.camera); if (SIZES && (kind === 'anti' || kind === 'sam')) o.scale.setScalar(SIZES.dart); else if (SIZES && kind === 'slim') o.scale.setScalar(0.7); /* as it lies in its cell */
  if (m.w) wake(stage, u, m, d, 0.35, 3, (f, x, y, z) => f.emit('bubble', x + j(1.2), y + j(1.5), z + j(1.2), j(2.5), 2, j(2.5), 0.35 + Math.random() * 0.6, 2.2, 0.6, 0.7));
  else { const b = 2.1 * o.scale.x + (kind === 'shield' ? 7 : 2.5), deck = m.pa || m.rm; if (deck && !u.dry) { u.dry = 9; } if (m.y - dy * b > 0) stage.plumes.lay(o, m.x - dx * b, m.y - dy * b, m.z - dz * b, dx, dy, dz, kind === 'shield' || kind === 'slim' ? kind : 'dart'); u.dry = (u.dry ?? 0) + dt; if (kind !== 'shield' && u.dry < 0.35) streams(stage, m, d, dt, 4, 0.6); light(stage, m, d, 9, 0.12); }
  Object.assign(u.last, { x: m.x, y: m.y, z: m.z });
}

// ---- out of the anti-air launcher ----
// The host only says that one has left (an event), and a tenth of a second later where it is. Until then, and for a moment after, it is drawn as it slides out of the
// very cell it lay in, along the axis of that cell, and from there it goes over to where the host has it. Its fins swing out once the tail is clear
const PULL = 300, LIGHTS = 0.05, soft = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
export function flyRound(stage, m, dt, seen) {
  const q = stage.rounds.get(m.i), at = { ...m }; let out = 1, along = 400, burning = 1, tail = true;
  if (q) {
    const pod = stage.objects.get(q.own)?.userData.turret?.(), t = Math.max(0, q.t - LIGHTS), s = -(pod?.rest ?? 1.8) + 0.5 * PULL * t * t; if (s < 2 || !q.set) { if (pod?.launch && pod.mouth(q.n, q.p, q.d)) q.set = true; }
    const k = q.real ? soft(0.2, 0.95, q.t - q.real + 0.12) : 0, a = [q.p.x + q.d.x * s, q.p.y + q.d.y * s, q.p.z + q.d.z * s], h = heading(m), mix = (u, v) => u + (v - u) * k; at.x = mix(a[0], m.x ?? a[0]); at.y = mix(a[1], m.y ?? a[1]); at.z = mix(a[2], m.z ?? a[2]);
    const v = m.x === undefined ? [q.d.x, q.d.y, q.d.z] : [mix(q.d.x, h[0]), mix(q.d.y, h[1]), mix(q.d.z, h[2])]; at.h = Math.atan2(v[0], -v[2]); at.p = Math.atan2(v[1], Math.hypot(v[0], v[2])); along = Math.hypot(at.x - q.p.x, at.y - q.p.y, at.z - q.p.z) * (s < 0 ? 0 : 1);
    out = soft(2, 11, s); tail = s > 2.2; burning = 0.35 + 0.65 * soft(0, 0.12, q.t); if (q.t > 6) stage.rounds.delete(m.i);
  }
  const o = stage.place('a' + m.i, createRound, at, seen), u = o.userData, d = heading(at), size = SIZES ? SIZES.round : 1 + 1.4 * soft(30, 260, along), b = ROUND.long * size * 0.5 + 2.4 * size; u.fly(out, size, burning, stage.camera);
  if (tail && at.y - d[1] * b > 0) stage.plumes.lay(o, at.x - d[0] * b, at.y - d[1] * b, at.z - d[2] * b, ...d, 'dart'); light(stage, at, d, 4 + 3 * size, 0.12);
}
// White smoke: it bursts out behind while the motor burns in the cell, follows the tail out in front, and then drifts from both ends of the empty cell for a while
function cellSmoke(stage, q, dt) {
  const fx = stage.effects, pod = stage.objects.get(q.own)?.userData.turret?.(), a = (stage.tmp21 ??= new THREE.Vector3()), t = q.t, { p, d } = q; if (t > 2.2 || !pod?.tail) return; pod.tail(q.n, a);
  const puff = (o, way, n, v0, v1, size, life, alpha) => { for (let i = n * dt; Math.random() < i; i--) { const v = rand(v0, v1) * way, s = rand(0, 0.06) * v; fx.emit('billow', o.x + d.x * s + j(0.25), o.y + d.y * s + j(0.25), o.z + d.z * s + j(0.25), d.x * v + j(1.6 + v0 * 0.2), d.y * v + rand(0, 1.4), d.z * v + j(1.6 + v0 * 0.2), rand(0.5, 1) * size, rand(0.6, 1.2) * life, 2.8, alpha); } };
  if (t < 0.24) puff(a, -1, 520, 9, 42, 1.0, 2.1, 0.5); if (t > 0.17 && t < 0.42) puff(p, 1, 460, 4, 30, 0.9, 2.0, 0.5);
  if (t > 0.2) { const k = 1 - t / 2.2; puff(p, 1, 46 * k, 0.3, 1.6, 0.4, 1.4, 0.3 * k); puff(a, -1, 46 * k, 0.3, 1.4, 0.4, 1.4, 0.3 * k); }
}
// Those that have left their cells and are not in the host's reports yet
export function startRounds(stage, state, dt, seen) {
  for (const [i, q] of stage.rounds) { q.t += dt; if (q.set) cellSmoke(stage, q, dt); if ((state.sa ?? []).some((m) => m.i === i)) { q.real ??= q.t; continue; } if (q.real || q.t > 0.9) { stage.rounds.delete(i); continue; } flyRound(stage, { i, h: 0, p: 0 }, 0, seen); }
}

export function flyHellfire(stage, m, dt, seen) {
  const o = stage.place('h' + m.i, createHellfire, m, seen), u = o.userData, d = heading(m), [dx, dy, dz] = d, fx = stage.effects; o.scale.setScalar(1.6);
  if (!u.fire) { u.fire = hellfireFire(o); for (let i = 0; i < 14; i++) { const v = rand(3, 22); fx.emit('mist', m.x - dx * 2, m.y - dy * 2, m.z - dz * 2, -dx * v + j(4), -dy * v + j(4), -dz * v + j(4), rand(0.4, 1), rand(0.9, 2), 2.6, 0.4); } fx.flash(m.x - dx * 3, m.y - dy * 3, m.z - dz * 3, 500, 0.2, 0xffc890); } // blown back past the helicopter as it leaves its rail
  u.fire(stage.camera, 1.6); stage.plumes.lay(o, m.x - dx * 3.2, m.y - dy * 3.2, m.z - dz * 3.2, dx, dy, dz, 'hellfire'); light(stage, m, d, 7, 0.05);
}

// Ten rockets of the destroyer against a torpedo: the launcher swings round, they leave one after the other and come down spread out
export function flyVolleys(stage, dt) {
  const fx = stage.effects, v = (stage.tmp13 ??= new THREE.Vector3());
  stage.volleys = stage.volleys.filter((s) => {
    s.t += dt; const o = stage.objects.get('q' + s.i); let left = 0; const tube = o?.userData.rockets?.(s.n, Math.atan2(s.x - o.position.x, -(s.z - o.position.z)) + o.rotation.y, 0.62, Math.min(1, dt * 7));
    for (const [k, m] of s.shots.entries()) {
      const f = (s.t - m.t0) / (s.T - SALVO.ready + 0.25); if (m.done) continue; left++; if (f < 0) continue;
      if (!m.from) {
        m.from = (tube ? tube(k, v) : v.set(s.x, 12, s.z)).clone(); m.x = m.from.x; m.y = m.from.y; m.z = m.from.z; const d = Math.hypot(s.x - m.x, s.z - m.z) || 1, a = (s.x - m.x) / d, b = (s.z - m.z) / d; m.o = createSalvoRocket(); stage.scene.add(m.o); m.o.position.copy(m.from);
        fx.emit('glow', m.x, m.y, m.z, 0, 0, 0, 3.4, 0.06, 0.4, 1); for (let i = 0; i < 9; i++) { const w = rand(5, 20); fx.emit('mist', m.x, m.y, m.z, -a * w + j(4), -w * 0.4 + j(3), -b * w + j(4), rand(0.5, 1.1), rand(1.1, 2.6), 2.6, 0.38); }
      }
      if (f >= 1) { m.done = true; stage.scene.remove(m.o); fx.splash(s.x + m.dx, s.z + m.dz, 0.2); fx.burst('bubble', 40, s.x + m.dx, Math.max(-14, s.y), s.z + m.dz, 14, 1, 3, { up: 6, alpha: 0.7, spread: 4 }); continue; }
      const d = Math.hypot(s.x - m.from.x, s.z - m.from.z), x = m.from.x + (s.x + m.dx - m.from.x) * f, z = m.from.z + (s.z + m.dz - m.from.z) * f, y = m.from.y * (1 - f) + d * 0.62 * f * (1 - f);
      const ax = s.x + m.dx - m.from.x, az = s.z + m.dz - m.from.z, ay = -m.from.y + d * 0.62 * (1 - 2 * f), n = Math.hypot(ax, ay, az) || 1, burn = f < 0.4; m.o.position.set(x, y, z); m.o.rotation.set(Math.asin(ay / n), -Math.atan2(ax, -az), f * 14); m.o.userData.animate(burn, stage.camera);
      const e = fades(m, burn, dt); if (e > 0) stage.plumes.lay(m, x - (ax / n) * 2.4, y - (ay / n) * 2.4, z - (az / n) * 2.4, ax / n, ay / n, az / n, 'salvo', e); Object.assign(m, { x, y, z });
    }
    return left > 0;
  });
}
export const dropVolleys = (stage) => { for (const s of stage.volleys) for (const m of s.shots) if (m.o) stage.scene.remove(m.o); };
