// One body of the crew aboard: what is laid over the recorded movements of src/view/crewmotion.js so that somebody belongs to the boat. Feet stand on a place of the deck and leave it only in a step. Hands
// go to things and stay on them while the body sways. Sitting down, getting up and getting out of a berth are ways with a beginning and an end that can be turned round at any moment, and nobody can walk
// before such a way is finished. And everybody keeps their balance in their own manner when the boat leans, turns or is hit.
// What somebody does is decided in mind.js; here it is only done. Places are metres of the boat; `h` is where somebody looks, 0 the bow, pi / 2 starboard.
import * as THREE from 'three';
import { basis, createLimbs } from './limbs.js';
import { lieDown } from '../life.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, smooth = (t) => { t = clamp(t, 0, 1); return t * t * t * (t * (6 * t - 15) + 10); }, near = (a) => Math.atan2(Math.sin(a), Math.cos(a)), part = (t, a, b) => ease((t - a) / (b - a)), R = Math.PI / 180;
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), FINGERS = ['index', 'middle', 'ring', 'pinky'], SIDES = ['l', 'r'], a1 = V(), a2 = V(), a3 = V(), a4 = V(), r1 = Q(), r2 = Q(), r3 = Q();
// Movements in which both feet stand still and somebody is upright: from these one can walk off
const UPRIGHT = new Set(['idle', 'look', 'ease', 'hips', 'talk', 'reach', 'point', 'halt', 'thumbs_up']), GAIT = new Set(['walk', 'run', 'bag']), LOW = new Set(['kneel', 'work', 'rise', 'squat', 'fix', 'crank', 'ready', 'launch']);
export const SEATED = 0, EDGE = 1, UP = 2; // how far somebody has got up: 0 at the desk or lying, 1 turned to where they get out, 2 standing
const quintic = (x, v, T) => { const a = (-8 * v * T - 20 * x) / (T * T); return { x, v, T, a: Math.max(0, a), t: 0 }; };
const left = (k) => { const { x, v, T } = k, t = Math.min(k.t, T); if (t >= T) return 0; const a = k.a, T2 = T * T, T3 = T2 * T, A = -(a * T2 + 6 * v * T + 12 * x) / (2 * T3 * T2), B = (3 * a * T2 + 16 * v * T + 30 * x) / (2 * T2 * T2), C = -(3 * a * T2 + 12 * v * T + 20 * x) / (2 * T3); return ((((A * t + B) * t + C) * t + a / 2) * t + v) * t + x; };

export function createFigure(body, { size = 1, seed = 0.3 } = {}) {
  const limbs = createLimbs(body), { rig, q, D, P } = body, { B, N } = rig, k = 1 / size, own = body.pose, dice = (n) => { const v = Math.sin((seed + 0.37) * 91.7 * n + n * 5.3) * 43758.5453; return v - Math.floor(v); };
  const at = (i, o) => o.fromArray(P, i * 3), fingers = {}; for (const s of SIDES) fingers[s] = FINGERS.map((f) => [1, 2, 3].map((j) => { const i = B[`${f}_0${j}_${s}`], a = rig.bones[i].axes; return { i, axis: V(1, 0, 0).applyQuaternion(r1.set(...a)).clone() }; }));
  const thumbs = Object.fromEntries(SIDES.map((s) => [s, [1, 2, 3].map((j) => { const i = B[`thumb_0${j}_${s}`]; return { i, axis: V(1, 0, 0).applyQuaternion(r1.set(...rig.bones[i].axes)).clone() }; })]));
  const pelvis = B.pelvis * 4, turnBone = (n, axis, a) => r1.setFromAxisAngle(axis, a).multiply(r2.fromArray(q, B[n] * 4)).toArray(q, B[n] * 4);
  const me = {
    body, limbs, size, x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0, t: seed * 50, hands: { l: null, r: null }, lean: 0, stoop: 0, squeeze: 0, seat: null, lies: null, rise: UP, wantUp: true, quick: false, knock: 0, look: null, stance: 0, hold: 0,
    sway: [0, 0], swayV: [0, 0], off: [0, 0], stepping: 0, gives: 0,
    // Whoever sits or lies, or is down on a knee, has to get up first
    get free() { return me.rise >= UP - 1e-6 && !me.low && me.stoopNow < 0.25; }, get low() { return LOW.has(body.clip) || (LOW.has(me.before) && body.blending); }, get sits() { return !!me.seat && me.rise < UP; },
    play(name, o) { if (name !== body.clip) me.before = body.clip; body.play(name, { ...o, steps: true }); return me; }, // the feet belong to footwork, not to the recorded way from one movement into the next
  };
  me.stoopNow = 0; const now = { lean: 0, leanV: 0, stoop: 0, stoopV: 0, squeeze: 0, squeezeV: 0, stance: 0, stanceV: 0, slump: 0, slumpV: 0 }, spring = (n, aim, w, dt) => { const v = `${n}V`, x = now[n] - aim, c = now[v] + w * x, d = Math.exp(-w * dt); now[n] = aim + (x + c * dt) * d; now[v] = (now[v] - w * c * dt) * d; return now[n]; };

  // ---- from the boat into the figure's own room and back. One metre of the boat is `k` of the figure
  const into = (v, o) => { const dx = v.x - me.x, dz = v.z - me.z, c = Math.cos(me.h), s = Math.sin(me.h); return o.set((dx * c + dz * s) * k, (v.y - me.y) * k, (-dx * s + dz * c) * k); }, outOf = (v, o) => { const c = Math.cos(me.h), s = Math.sin(me.h), x = v.x * size, z = v.z * size; return o.set(me.x + x * c - z * s, me.y + v.y * size, me.z + x * s + z * c); };
  const turnIn = (d, o) => { const c = Math.cos(me.h), s = Math.sin(me.h); return o.set(d.x * c + d.z * s, d.y, -d.x * s + d.z * c); };
  me.toBoat = outOf; me.ofBone = (name, o = V()) => outOf(at(B[name], a4), o);

  // ---- feet. on: it stands at `at` (the ball of the foot, metres of the boat) turned to `yaw`. go: how far through a step, from -> to
  const feet = SIDES.map((s, i) => ({ s, i, L: limbs.legs[s], at: V(), yaw: 0, on: false, go: null, set: false, carry: V(), carryYaw: 0, fade: 1, aimed: V(), aimYaw: 0, pitch: 0 }));
  const yawOf = (turn, L) => { a3.copy(L.toe).applyQuaternion(turn); return Math.atan2(a3.x, -a3.z); }, yaw0 = feet.map((f) => Math.atan2(f.L.toe.x, -f.L.toe.z));
  const ankle = V(), ball = V(), turn = Q(), ahead = V(), hips = V(), knee = V(), goal = V(), tilt = Q();
  let stepDt = 0; const needs = (f) => Math.hypot(f.at.x - f.aimed.x, f.at.z - f.aimed.z) + Math.abs(near(f.yaw - f.aimYaw)) * 0.18;
  function footwork(dt) { // in the figure's room the movement has its feet somewhere; here they get their place on the deck
    const gait = GAIT.has(body.clip), clip = rig.clips[body.clip], n = clip.n, f0 = body.time * clip.fps, frame = clip.loop ? ((Math.floor(f0) % n) + n) % n : Math.min(n - 1, Math.floor(f0)), bits = clip.on[frame], seat = me.seat && me.rise < UP;
    for (const f of feet) {
      const { L } = f, g = f.i ? 1 : -1; at(L.c, ankle); at(L.d, ball); turn.fromArray(D, L.c * 4); let yaw = yawOf(turn, L);
      if (seat) { const w = 1 - part(me.rise, 1.15, 1.9), sitsAt = me.seat.high * k - 0.47, far = (me.lies ? 0.36 : 0.40) + sitsAt * 0.3; a1.set(g * (0.115 + 0.02 * Math.sin(seed * 9 + g)), 0, -far - 0.145 + 0.05 * Math.sin(seed * 31 + g * 2)); ball.x += (a1.x - ball.x) * w; ball.z += (a1.z - ball.z) * w; yaw += (g * 7 * R - yaw) * w; }
      else if (!gait) { const wide = now.stance; ball.x += g * 0.075 * wide; ball.z += (f.i === (dice(3) > 0.5 ? 1 : 0) ? -1 : 1) * 0.07 * wide; if (now.lean > 3) { const w = Math.min(1, now.lean / 24), fore = dice(5) > 0.5 ? f.i === 0 : f.i === 1; ball.z += (fore ? -0.07 : 0.20) * w; ball.x += g * 0.02 * w; yaw += fore ? 0 : g * 9 * R * w; } }
      outOf(ball, f.aimed); f.aimYaw = yaw + me.h; f.ballY = Math.max(0, ball.y - (rig.rest[L.d * 3 + 1] - 0.0)); f.lifted = gait && !(bits & (f.i + 1));
      if (!f.set) { f.set = true; f.on = true; f.at.copy(f.aimed); f.yaw = f.aimYaw; f.go = null; f.fade = 1; }
    }
    const other = (f) => feet[1 - f.i]; me.stepping = 0;
    for (const f of feet) {
      if (gait && !f.go) { // the recorded walk lifts and lands them: between landing and lifting they don't move
        if (f.lifted) { if (f.on) { f.on = false; f.carry.copy(f.at).sub(f.aimed); f.carryYaw = near(f.yaw - f.aimYaw); f.fade = 0; } f.fade = Math.min(1, f.fade + dt * 3.4 * Math.max(0.6, me.rate ?? 1)); const w = 1 - ease(f.fade); f.at.copy(f.aimed).addScaledVector(f.carry, w); f.yaw = f.aimYaw + f.carryYaw * w; }
        else if (!f.on) { f.on = true; f.fade = 1; } else { const far = Math.hypot(f.at.x - f.aimed.x, f.at.z - f.aimed.z); if (far > 0.30 * size && !other(f).go && other(f).on) start(f, 0.24); }
      } else if (!f.go) {
        if (!f.on) { f.on = true; if (needs(f) > 0.02) start(f, 0.26, true); } // the walk has ended while this one was in the air
      }
    }
    if (!gait && !feet.some((f) => f.go)) { const most = needs(feet[0]) > needs(feet[1]) ? feet[0] : feet[1], limit = me.hold > 0.5 ? 0.16 : 0.085; if (needs(most) > limit || (needs(most) > 0.035 && most.follow)) { most.follow = false; start(most, clamp(0.30 + needs(most) * 0.35, 0.3, 0.52) * (me.quick || me.knock > 0.2 || Math.hypot(me.vx, me.vz) > 0.5 ? 0.62 : 1)); other(most).follow = needs(other(most)) > 0.035; } }
    for (const f of feet) if (f.go) { const s = f.go; s.t += dt / s.long; me.stepping = 1; const t = Math.min(1, s.t), w = smooth(t); a1.copy(f.aimed); a1.x += me.vx * s.long * 0.5 * (1 - t); a1.z += me.vz * s.long * 0.5 * (1 - t); f.at.x = s.x + (a1.x - s.x) * w; f.at.z = s.z + (a1.z - s.z) * w; f.at.y = me.y; f.yaw = s.yaw + near(f.aimYaw - s.yaw) * w; f.up = Math.sin(Math.PI * t) * s.high; f.pitch = Math.sin(Math.PI * Math.min(1, t * 1.25)) * s.high * 2.6; if (s.t >= 1) { f.go = null; f.on = true; f.up = 0; f.pitch = 0; } } else { f.up = 0; f.pitch = 0; }
  }
  function start(f, long, air = false) { const far = Math.hypot(f.at.x - f.aimed.x, f.at.z - f.aimed.z); f.go = { t: 0, long, x: f.at.x, z: f.at.z, yaw: f.yaw, high: air ? 0.02 : clamp(0.035 + far * 0.16, 0.035, 0.09) }; f.on = false; }
  const put = (f) => { const gait = GAIT.has(body.clip); const { L } = f; into(f.at, goal); turn.fromArray(D, L.c * 4); const was = yawOf(turn, L), lift = (f.up ?? 0) * k; r3.setFromAxisAngle(Y, -near(f.yaw - me.h - was)); turn.premultiply(r3); const seat = me.seat && me.rise < UP ? 1 - part(me.rise, 1.15, 1.9) : 0; if (seat > 0) { r3.setFromAxisAngle(Y, -near(f.yaw - me.h - yaw0[f.i])); turn.slerp(r3, seat); } if (f.pitch) { ahead.set(Math.cos(f.yaw - me.h), 0, Math.sin(f.yaw - me.h)); turn.premultiply(tilt.setFromAxisAngle(ahead, -f.pitch * 0.8)); }
      const floor = rig.rest[L.d * 3 + 1], y = (gait && !f.go ? Math.max(floor - 0.004, P[L.d * 3 + 1]) : LOW.has(body.clip) || me.low ? P[L.d * 3 + 1] : floor + (P[L.d * 3 + 1] - floor) * (body.blending ? 1 : 0)) * (1 - seat) + floor * seat; a2.copy(L.toe).applyQuaternion(turn); f.ankle ??= V(); f.ankle.set(goal.x - a2.x, y + lift - a2.y, goal.z - a2.z); f.turn ??= Q(); f.turn.copy(turn); };
  function legs() {
    let drop = 0; // the hips come down when a leg would not reach
    for (const f of feet) { put(f); const L = f.L; at(L.a, hips); const dx = f.ankle.x - hips.x, dz = f.ankle.z - hips.z, l = (L.l1 + L.l2) * 0.992, flat = Math.hypot(dx, dz), high = flat < l ? f.ankle.y + Math.sqrt(l * l - flat * flat) : f.ankle.y + 0.2; drop = Math.max(drop, hips.y - high); } if (!now.stoop && !LOW.has(body.clip) && !me.seat) drop = Math.min(drop, GAIT.has(body.clip) ? 0.065 : 0.10);
    if (me.seat) drop *= part(me.rise - 1, 0.35, 1); { const was = me.drop ?? 0, d = Math.max(0, drop) - was; me.drop = was + (d > 0 ? (me.seat ? d : Math.min(d, stepDt * 1.1)) : d * 0.2); } if (me.drop > 1e-4) for (let i = 1; i < N; i++) P[i * 3 + 1] -= me.drop;
    for (const f of feet) { const { L } = f; settle(f, 'floor', stepDt); at(L.a, hips); at(L.b, knee); a1.copy(f.ankle).sub(hips).normalize(); a2.copy(knee).sub(hips); a2.addScaledVector(a1, -a2.dot(a1)); const bent = a2.length(), yaw = f.yaw - me.h; ahead.set(Math.sin(yaw), 0, -Math.cos(yaw)); const seat = me.seat && me.rise < UP ? 1 - part(me.rise, 1.2, 1.9) : 0; if (seat > 0) ahead.y += 0.9 * seat; const own2 = me.seat ? 0 : me.ownKnee; if (bent > 0.02 && own2 > 0) ahead.addScaledVector(a2, (clamp((bent - 0.02) / 0.06, 0, 1) * 2 * own2) / bent); limbs.leg(f.s, f.ankle, f.turn, ahead.normalize()); }
  }
  // Feet that change from one way of standing to another (the floor, a rung, the side of a berth) go there and don't jump
  function settle(f, how, dt) { f.gap ??= V(); f.last ??= V(); f.lastTurn ??= Q(); if (f.how !== how) { if (f.how && !f.fresh) { outOf(f.ankle, a1); f.gap.copy(f.last).sub(a1); f.gapT = f.gap.length() > 1 ? 0 : 1; f.gapFor = clamp(f.gap.length() / 1.8, 0.16, 0.45); } else f.gapT = 0; f.how = how; } f.fresh = false; if (f.gapT > 0) { f.gapT = Math.max(0, f.gapT - dt / f.gapFor); const w = smooth(f.gapT), c = Math.cos(me.h), n = Math.sin(me.h); f.ankle.x += (f.gap.x * c + f.gap.z * n) * w * k; f.ankle.z += (-f.gap.x * n + f.gap.z * c) * w * k; f.ankle.y += f.gap.y * w * k + Math.sin(Math.PI * f.gapT) * Math.min(0.09, f.gap.length() * 0.3); } outOf(f.ankle, f.last); }
  me.feet = feet; me.plant = (all = true) => { for (const f of feet) { f.set = false; f.go = null; if (all) f.fresh = true; } };

  // ---- hands. A target: { p: [x, y, z] the wrist, x: [..] where the fingers point, y: [..] where the thumb side looks } in the boat; or in: 'place' with the old numbers of life.js (x, y, z, tip, turn, roll)
  // before the place of work; or in: 'head', 'chest', 'thigh' of the body itself. curl 0 to 1, or [index, middle, ring, little]
  const hand = Object.fromEntries(SIDES.map((s) => [s, { s, key: undefined, p: V(), t: Q(), shown: V(), turned: Q(), v: V(), off: V(), gap: null, rest: Q(), since: 1, long: 0.4, curl: [0, 0, 0, 0], closed: 0, set: false, prev: V() }])), E = new THREE.Euler();
  const angles = (o, g, x, y) => { E.set(-o.tip * R, g * o.turn * R, 0, 'YXZ'); x.set(0, 0, -1).applyEuler(E); y.set(-g, 0, 0).applyEuler(E).applyAxisAngle(x, g * o.roll * R); };
  function aim(s, o, H) { // where the wrist has to be now, in the figure's room: H.p and H.t
    const g = s === 'l' ? -1 : 1;
    if (o.p) { into(a1.set(...o.p), H.p); turnIn(a1.set(...o.x), a2); turnIn(a1.set(...o.y), a3); basis(a2, a3, H.t); if (o.slide) H.p.addScaledVector(a3, o.slide * k * Math.sin(me.t * (o.pace ?? 2.2) + g)); return; }
    angles(o, g, a2, a3); const roll = (o.rolls ?? 0) * 0.008, wave = (o.steers ?? 0) * 0.012, x = o.x + roll * Math.sin(me.t * 1.9) + wave * Math.sin(me.t * 0.7), y = o.y, z = o.z + roll * Math.cos(me.t * 1.3) + wave * Math.sin(me.t * 0.43 + 1);
    if (o.in === 'head') { r1.fromArray(D, B.head * 4); H.p.set(x, y, z).applyQuaternion(r1).add(at(B.head, a1)); a2.applyQuaternion(r1); a3.applyQuaternion(r1); basis(a2, a3, H.t); return; }
    if (o.in === 'chest') { r1.fromArray(D, B.spine_03 * 4); H.p.set(x, y, z).applyQuaternion(r1).add(at(B.spine_03, a1)); a2.applyQuaternion(r1); a3.applyQuaternion(r1); basis(a2, a3, H.t); return; }
    if (o.in === 'thigh') { const L = limbs.legs[s]; at(L.a, a1); at(L.b, hips); a4.copy(hips).sub(a1); H.p.copy(a1).addScaledVector(a4, o.z); H.p.y += o.y; H.p.x += g * o.x; a4.normalize(); a2.copy(a4); a2.y -= 0.12; a2.x -= g * 0.25; a3.set(-g, 0.1, -0.1); basis(a2, a3, H.t); return; }
    if (o.in === 'edge') { at(B.pelvis, a1); H.p.set(a1.x + g * 0.27, me.seat ? me.seat.high * k + 0.05 : a1.y - 0.1, a1.z - 0.06); a2.set(g * 0.25, -0.25, -1); a3.set(-g, 0, -0.2); basis(a2, a3, H.t); return; }
    const w = me.home; if (w && o.in !== 'body') { const c = Math.cos(w.h), n = Math.sin(w.h); into(a1.set(w.x + x * c - z * n, w.y + y, w.z + x * n + z * c), H.p); const e = near(w.h - me.h); r1.setFromAxisAngle(Y, -e); a2.applyQuaternion(r1); a3.applyQuaternion(r1); } else H.p.set(x, y, z).multiplyScalar(k); basis(a2, a3, H.t);
  }
  const EDGE_HAND = { in: 'edge', curl: 0.35, id: 'edge' }, RUNG_HAND = { curl: 0.9, thumb: 0.9 };
  const THIGH = { in: 'thigh', x: 0.005, y: 0.085, z: 0.62, tip: 0, turn: 0, roll: 0, curl: 0.22, id: 'thigh' };
  // No wrist goes through the trunk on its way from one thing to another
  const inTrunk = (v) => { r3.fromArray(D, B.spine_03 * 4); a4.copy(v).sub(at(B.spine_02, a1)).applyQuaternion(r1.copy(r3).conjugate()); return Math.abs(a4.y) > 0.34 ? 9 : Math.hypot(a4.x / 0.17, (a4.z + 0.01) / 0.145); };
  const clear = (v) => { const d = inTrunk(v); if (d >= 1) return false; const w = ease((1 - d) / 0.35) * Math.min(1, (0.34 - Math.abs(a4.y)) / 0.06), e = Math.max(d, 0.25); a4.x += a4.x * (1 / e - 1) * w; a4.z += (a4.z + 0.01) * (1 / e - 1) * w; v.copy(a4.applyQuaternion(r3)).add(at(B.spine_02, a1)); return true; };
  function arms(dt) {
    me.gives = 0; for (const s of SIDES) {
      const H = hand[s], sitting = me.sits || me.lies, pushes = me.seat && !me.lies && me.rise > 0.02 && me.rise < 1.5; let o = me.hands[s]; if (pushes && !(o && o.p)) o = THIGH; if (me.lies && me.rise > 0.4 && me.rise < 1.45) o = EDGE_HAND; else if (me.lies && me.rise >= 0.28) o = null; if (!o && sitting && me.rise < 1.5 && !me.lies) o = THIGH; const A = limbs.arms[s], key = o ? (o.id ?? o) : null, i = A.h * 3; a1.fromArray(P, i); if (o) aim(s, o, H); else { H.p.copy(a1); limbs.handTurn(s, H.t); }
      if (!H.set) { H.set = true; H.key = key; H.shown.copy(H.p); H.turned.copy(H.t); H.since = 1; H.v.set(0, 0, 0); H.closed = o ? 1 : 0; }
      if (key !== H.key) { H.key = key; H.off.copy(H.shown).sub(H.p); const far = H.off.length(); H.long = clamp(far / (me.quick || me.knock > 0.15 ? 2.4 : 1.25) + 0.16, 0.22, 1.0); if (far > 1e-4) { a2.copy(H.off).divideScalar(far); H.gap = quintic(far, Math.min(0, H.v.dot(a2)), H.long); H.off.copy(a2); } else H.gap = null; r1.copy(H.t).conjugate().premultiply(H.turned); H.rest.copy(r1); if (H.rest.w < 0) H.rest.set(-H.rest.x, -H.rest.y, -H.rest.z, -H.rest.w); H.since = 0; H.far = far; a3.copy(H.p).add(H.shown).multiplyScalar(0.5); H.round = far > 0.15 && inTrunk(a3) < 1.15 ? 0.24 : 0; }
      let moving = false; goal.copy(H.p); turn.copy(H.t); if (H.since < 1) { H.since = Math.min(1, H.since + dt / H.long); if (H.gap) { H.gap.t += dt; const l = left(H.gap); goal.addScaledVector(H.off, l); if (H.round) goal.z -= H.round * Math.sin(Math.PI * ease(H.since)); if (H.far > 0.12) { const b = Math.sin(Math.PI * ease(H.since)) * Math.min(0.09, H.far * 0.16); goal.y += b * 0.8; goal.z += b * (o && !o.in ? 0.9 : 0.3); } } r1.identity().slerp(H.rest, 1 - smooth(H.since)); turn.premultiply(r1); moving = H.since < 1; }
      a2.copy(goal).sub(H.prev).divideScalar(Math.max(dt, 1e-3)); if (a2.length() < 6) H.v.copy(a2); H.prev.copy(goal); H.closed += ((o ? 1 : 0) - H.closed) * (1 - Math.exp(-dt * 7)); if (o) for (let f = 0; f < 4; f++) { const c = Array.isArray(o.curl) ? o.curl[f] : o.curl ?? 0.22; H.curl[f] += (c - H.curl[f]) * (1 - Math.exp(-dt * 8)); } H.o = o ?? H.o;
      if (!o && !moving) { goal.fromArray(P, i); limbs.handTurn(s, turn); } const free = o || moving || clear(goal); if (o && moving) clear(goal); if (free) { me.gives = Math.max(me.gives, limbs.reach(s, goal, turn, dt, { own: !o })); H.shown.copy(goal); H.turned.copy(turn); } else { limbs.mend(s, dt); H.shown.fromArray(P, i); limbs.handTurn(s, H.turned); }
    }
  }
  function curl(s) { // the fingers, before the arm is laid: they hang on the hand
    const H = hand[s], w = ease(H.closed); if (w < 0.01 || !H.o) return; const o = H.o, t = me.t; fingers[s].forEach((l, i) => { const c = H.curl[i] * (o.points && i === 0 ? 0.15 : 1), tap = (o.taps ?? 0) * Math.max(0, Math.sin(t * (7.3 + i * 1.7) + i * 2.1 + (s === 'l' ? 0 : 1.3)) - 0.55) * 26 * Math.max(0, Math.sin(t * 0.9 + (s === 'l' ? 0.4 : 0))) * (H.since >= 1 ? 1 : 0); l.forEach(({ i: b, axis }, j) => { r2.fromArray(q, b * 4); r1.identity().slerp(r2, 0.3).multiply(r3.setFromAxisAngle(axis, ([58, 66, 40][j] * c + (j === 0 ? tap : 0)) * R)); r2.slerp(r1, w).toArray(q, b * 4); }); });
    if (o.thumb) thumbs[s].forEach(({ i: b, axis }, j) => { r2.fromArray(q, b * 4); r1.copy(r2).multiply(r3.setFromAxisAngle(axis, [10, 24, 22][j] * o.thumb * R)); r2.slerp(r1, w).toArray(q, b * 4); });
  }

  // ---- getting up and sitting down. The hips stay on the seat while somebody turns on it, and leave it only once the weight is over the feet
  const seatOf = () => { const s = me.seat, u = me.rise; if (!s) return; if (u >= UP) { return; } const yaw = s.h + near(s.out - s.h) * ease(u), t = clamp(u - 1, 0, 1), go = part(t, 0.22, 0.92); me.h = yaw; me.x = s.x + (s.stand[0] - s.x) * go; me.z = s.z + (s.stand[1] - s.z) * go; };
  me.sitAt = (s) => { me.seat = s; }; // { x, z, h, high, back, out: where they look when they get up, stand: [x, z] }
  body.edit = (_, hip) => {
    const s = me.seat, u = me.rise, l = now.lean, up = s ? part(u - 1, 0.20, 1) : 1, sit = (1 - up) * (me.lies ? part(u, 0.25, 1) : 1), rests = 1 - sit, t = s ? clamp(u - 1, 0, 1) : 1, fore = s ? Math.sin(Math.PI * part(t, 0, 0.86)) * (me.lies ? 20 : 36) : 0, bow = l * 0.35;
    if (sit > 0) { const high = (s.high + 0.13) * k; hip[0] *= 0.15 + 0.85 * rests; hip[1] = hip[1] * rests + high * sit; const back = (s.back ?? 0.055) * k * sit; hip[2] = hip[2] * rests + back; r2.fromArray(q, pelvis); r1.identity().slerp(r2, 0.35).premultiply(r3.setFromAxisAngle(X, (15 - l * 0.6) * R)); r2.slerp(r1, sit).toArray(q, pelvis); }
    if (up > 0) { const w = Math.min(1, Math.max(0, l) / 24) * up; hip[1] -= 0.035 * w * k; hip[2] += 0.10 * w * k; turnBone('pelvis', X, -l * 0.5 * up * R); }
    if (fore > 0.001) { turnBone('pelvis', X, -fore * 0.75 * R); hip[2] += 0.05 * Math.sin(Math.PI * part(t, 0, 0.86)) * k; }
    const st = now.stoop; if (st > 0.01) { hip[1] -= 0.17 * st * k; hip[2] += 0.13 * st * k; turnBone('pelvis', X, -24 * st * R); } const sl = now.slump; if (sl > 0.01) { hip[1] -= 0.10 * sl * k; }
    const mix = (a, b) => a * up + b * sit, pitch = (n, d) => turnBone(n, X, d * R); pitch('spine_01', -mix(bow, 3 + l * 0.45) - fore * 0.15 - st * 6); pitch('spine_02', -mix(l * 0.2, 4 + l * 0.35) - fore * 0.1 - st * 5); pitch('spine_03', -mix(l * 0.1, 4 + l * 0.2) - st * 4); pitch('neck_01', mix(l * 0.4, 1 + l * 0.35) + fore * 0.35 + st * 14);
    // passing somebody in a narrow way: shoulders turned across it, the eyes still ahead
    const z = now.squeeze; if (Math.abs(z) > 0.01) { turnBone('pelvis', Y, -z * 0.35); turnBone('spine_01', Y, -z * 0.15); turnBone('spine_02', Y, -z * 0.2); turnBone('spine_03', Y, -z * 0.2); turnBone('neck_01', Y, z * 0.4); turnBone('head', Y, z * 0.4); }
    // the upper body keeps its own balance above the hips: what the ankles do not do (sway.js, below)
    const [sx, sz] = me.off; if (Math.abs(sx) + Math.abs(sz) > 2e-3) { const w = sit > 0.5 ? 0.42 : 0.26; for (const n of ['spine_01', 'spine_02']) { turnBone(n, Z, sx * w); turnBone(n, X, sz * w); } turnBone('neck_01', Z, -sx * w); turnBone('neck_01', X, -sz * w); turnBone('head', Z, -sx * w * 0.6); if (sit > 0.5) { turnBone('pelvis', Z, sx * 0.1); } }
    for (const s2 of SIDES) curl(s2);
  };
  const SLOW = { swivel: 0.85, rise: 1.15, fall: 1.25, bed: 1.5 }, QUICK = { swivel: 0.5, rise: 0.72, fall: 0.9, bed: 0.95 };
  me.step = (dt, sway = null) => {
    me.t += dt; me.ownKnee = me.seat ? 0 : Math.min(1, (me.ownKnee ?? 1) + dt * 2); const pace = me.quick ? QUICK : SLOW; me.moved = false;
    if (me.seat) { const to = me.wantUp ? UP : SEATED, d = to - me.rise; if (d) { const turns = Math.abs(near(me.seat.out - me.seat.h)), long = me.rise < 1 || (me.rise === 1 && d < 0) ? (me.lies ? pace.bed * 1.3 : Math.max(0.3, pace.swivel * (0.35 + turns / 1.6))) : d > 0 ? (me.lies ? pace.bed : pace.rise) : pace.fall; const was = me.rise; let n = was + (Math.sign(d) * dt) / long; if ((was - to) * (n - to) <= 0) n = to; if ((was < 1 && n > 1) || (was > 1 && n < 1)) n = 1; me.rise = n; if (n === UP) { seatOf(); [me.x, me.z] = me.seat.stand; me.h = me.seat.out; me.seat = null; me.lies = null; } } seatOf(); }
    me.stoopNow = spring('stoop', me.stoop, 7, dt); spring('lean', me.seat && me.rise > 0.05 ? 0 : me.lean, 6.2, dt); spring('squeeze', me.squeeze, 6, dt); spring('stance', me.stance, 5, dt); spring('slump', me.slump ?? 0, 9, dt); balance(dt, sway);
    if (me.lies) { me.lies.w = 1 - part(me.rise, 0.05, 1); body.blink = me.rise < 0.05 && !me.wantUp ? 1 : null; }
    body.step(dt); return me;
  };
  // ---- balance. Everybody follows the lean of the boat in their own time and overshoots a little; quick pushes throw them the other way first. Returns nothing: me.sway is the lean of the whole body about
  // its ankles, me.off what the back does besides
  const late = 2.4 + 2.2 * dice(7), soft = 0.62 + 0.3 * dice(8), much = 0.72 + 0.36 * dice(9), ripple = 0.5 + dice(10);
  function balance(dt, s) {
    if (!s) { for (let i = 0; i < 2; i++) { me.sway[i] *= Math.exp(-dt * 3); me.off[i] *= Math.exp(-dt * 3); } return; }
    const c = Math.cos(me.h), n = Math.sin(me.h), [dx, , dz] = s.down, lx = dx * c + dz * n, lz = -dx * n + dz * c, [px, , pz] = s.push, qx = px * c + pz * n, qz = -px * n + pz * c, rest = me.sits ? 0.35 : 1 - me.hold * 0.25;
    const aimS = clamp(lx, -0.45, 0.45) * much * rest, aimB = clamp(-lz, -0.45, 0.45) * much * rest, wob = (Math.abs(aimS) + Math.abs(aimB)) * 0.10; // side: to the figure's left positive; bow: backwards positive
    for (const [i, a, f] of [[0, aimS + wob * Math.sin(me.t * 1.7 * ripple), -qx], [1, aimB + wob * Math.sin(me.t * 1.3 * ripple + 2), -qz * -1]]) { const w = late, acc = w * w * (a - me.sway[i]) - 2 * soft * w * me.swayV[i] - f * 0.16; me.swayV[i] = clamp(me.swayV[i] + acc * dt, -1.6, 1.6); me.sway[i] = clamp(me.sway[i] + me.swayV[i] * dt, -0.42, 0.42); }
    me.off[0] += ((me.sits ? me.sway[0] * 1.3 : aimS - me.sway[0] * 0.9) - me.off[0]) * (1 - Math.exp(-dt * 7)); me.off[1] += ((me.sits ? me.sway[1] * 1.3 : aimB - me.sway[1] * 0.9) - me.off[1]) * (1 - Math.exp(-dt * 7)); body.lean = me.sits ? null : me.sway;
  }
  let last = 0, unseen = 0; me.advance = (dt) => { last += dt; unseen += dt; };
  body.pose = (fine, bare) => { own(fine, bare); if (bare) return body; if (unseen > 0.3) { me.plant(); for (const s of SIDES) hand[s].set = false; } unseen = 0; const dt = Math.min(last, 0.1); stepDt = dt; last = 0; if (me.climbs) { onLadder(dt); return body; } if (me.lies && me.rise < 1) { abed(dt); return body; } footwork(dt); legs(); arms(dt); return body; };
  // In a berth, and the way out of it to its edge: the body turns as one piece, the legs come round and over the side
  const lying = [V(), V()], lie = (s, g2, pole) => { turn.fromArray(D, limbs.legs[s].c * 4); limbs.leg(s, g2, turn, pole.normalize()); };
  function abed(dt) { me.plant(false); footwork(dt); const w = part(me.rise, 0.25, 1); const early = me.rise < 0.28; for (const f of feet) put(f); if (early) arms(dt); lieDown(rig, D, P, me.lies, size, lie); if (early) for (const s of SIDES) { const H = hand[s]; H.shown.fromArray(P, limbs.arms[s].h * 3); limbs.handTurn(s, H.turned); H.prev.copy(H.shown); H.v.set(0, 0, 0); } for (const f of feet) { const L = f.L; at(L.c, lying[f.i]); if (w > 0) { turn.fromArray(D, L.c * 4).slerp(f.turn, w); ankle.copy(lying[f.i]).lerp(f.ankle, w); ankle.y += Math.sin(Math.PI * w) * 0.12; at(L.a, hips); at(L.b, knee); ahead.copy(knee).sub(hips); a1.copy(ankle).sub(hips).normalize(); ahead.addScaledVector(a1, -ahead.dot(a1)).setLength(1 - w).add(a2.set(0, 0.8, -0.8).multiplyScalar(w)); limbs.leg(f.s, ankle, turn, ahead.normalize()); } f.ankle.copy(at(L.c, ankle)); settle(f, 'bed', 0); } if (!early) arms(dt); }
  // ---- on a ladder. climbs: { x, z: its rungs, nx, nz: from the rungs to the climber, y0: height of the floor the rungs are counted from, each: between rungs, top, y: where the feet would stand }
  const grabs = SIDES.map((s, i) => ({ s, i, hand: null, foot: null })), rung = V(), put3 = V();
  function onLadder(dt) { me.drop = (me.drop ?? 0) * Math.exp(-dt * 7); for (let i = 1; i < N; i++) P[i * 3 + 1] -= me.drop; const c = me.climbs, yy = (n) => c.y0 + n * c.each, go = (g, k, aim, far, long) => { let o = g[k]; if (!o) o = g[k] = { y: aim, from: aim, t: 1 }; if (o.t >= 1 && Math.abs(aim - o.y) > far && !grabs.some((q) => q !== g && q[k] && q[k].t < 1)) { o.from = o.y; o.y = aim; o.t = 0; } o.t = Math.min(1, o.t + dt / Math.max(long, Math.abs(o.y - o.from) / 2.2)); return o.from + (o.y - o.from) * smooth(o.t); };
    const lift = 0.02, hip = B.pelvis * 3; void lift; void hip; for (const g of grabs) { const side = g.i ? 1 : -1, L = limbs.legs[g.s], up = c.v >= 0 ? 1 : -1, low = Math.round((me.y - c.y0 + 0.10 + (g.i ? c.each / 2 : 0)) / c.each), fy = go(g, 'foot', yy(Math.max(0, low)), c.each * 0.6, 0.34 / c.pace), o = g.foot, out = Math.sin(Math.PI * o.t) * 0.07; put3.set(c.x + c.nx * (0.03 + out) + c.nz * side * 0.10, fy, c.z + c.nz * (0.03 + out) - c.nx * side * 0.10); into(put3, rung); rung.y = Math.max(0, rung.y); a3.set(side * 0.05, 0, -1).normalize(); r3.setFromAxisAngle(Y, -side * 0.06 + yaw0[g.i]); turn.copy(r3); if (fy <= c.y0 + 0.01) rung.z = Math.min(rung.z, 0.02); a2.copy(L.toe).applyQuaternion(turn); ankle.set(rung.x - a2.x, rung.y + rig.rest[L.d * 3 + 1] - a2.y, rung.z - a2.z); ahead.set(side * 0.35, 0.2, -1).normalize(); const f = feet[g.i]; f.ankle ??= V(); f.ankle.copy(ankle); settle(f, 'rung', dt); limbs.leg(g.s, f.ankle, turn, ahead); void up; }
    for (const g of grabs) { const side = g.i ? 1 : -1, reachUp = me.y + 1.36 * size + (g.i ? 0 : c.each / 2), n = Math.round((reachUp - c.y0) / c.each), y = Math.min(yy(n), c.top + 0.95), hy = go(g, 'hand', y, c.each * 0.6, 0.30 / c.pace), out = Math.sin(Math.PI * g.hand.t) * 0.08, H = hand[g.s]; put3.set(c.x + c.nx * (0.045 + out) + c.nz * side * (hy > c.top + 0.03 ? 0.26 : 0.13), hy, c.z + c.nz * (0.045 + out) - c.nx * side * (hy > c.top + 0.03 ? 0.26 : 0.13)); into(put3, goal); const over = hy > c.top + 0.03; if (over) { a2.set(0, 0, -1); a3.set(0, 1, 0); } else { a2.set(0, 0.85, -0.5); a3.set(-side, 0, 0); } goal.addScaledVector(a2.normalize(), -0.075); basis(a2, a3, turn); if (H.key !== 'rung' || !H.set) { H.key = 'rung'; H.set = true; H.off.copy(H.shown).sub(goal); H.since = 0; H.long = clamp(H.off.length() / 1.9, 0.2, 0.5); H.gap = null; } if (H.since < 1) { H.since = Math.min(1, H.since + dt / H.long); const w = 1 - smooth(H.since); goal.addScaledVector(H.off, w); r1.copy(turn); turn.copy(H.turned).slerp(r1, H.since * H.since); } limbs.reach(g.s, goal, turn, dt); H.shown.copy(goal); H.turned.copy(turn); H.prev.copy(goal); H.v.set(0, 0, 0); H.o = RUNG_HAND; H.closed += (1 - H.closed) * 0.2; for (let f = 0; f < 4; f++) H.curl[f] += (0.9 - 0.5 * Math.sin(Math.PI * g.hand.t) - H.curl[f]) * 0.4; } me.plant(false); }
  me.grabs = () => { for (const g of grabs) g.hand = g.foot = null; };
  // Where the walk begins: with the foot that is further behind, at the moment that one leaves the floor
  me.firstStep = (x, z) => { const w = rig.clips.walk, on = w.on, of = (b) => { for (let i = 1; i < w.n; i++) if (!(on[i] & b) && on[i - 1] & b) return i / w.fps; return 0; }, [l, r] = feet, back = (l.at.x - r.at.x) * x + (l.at.z - r.at.z) * z; return of(Math.abs(back) < 0.03 ? (dice(11 + Math.floor(me.t)) > 0.5 ? 1 : 2) : back < 0 ? 1 : 2); };
  me.GAIT = GAIT; me.UPRIGHT = UPRIGHT; return me;
}
// The wrist for a hand that closes round a bar, or lies flat on a surface. point: { at, face, along? }; from: where the shoulder is. Returns a target for hands.l or hands.r
export function holdOf(pt, side, size = 1, from = null) {
  const at = V(...pt.at), face = V(...pt.face).normalize(), g = side === 'l' ? -1 : 1; let x = V(), y = V();
  if (pt.along) { y.fromArray(pt.along).normalize(); if (Math.abs(y.y) > 0.6) { if (y.y < 0) y.negate(); } else { const way = from ? at.clone().sub(from).setY(0).normalize() : face.clone().negate(), right = V(-way.z, 0, way.x); if (y.dot(right) * -g < 0) y.negate(); } x.copy(y).cross(face).multiplyScalar(-g); if (pt.long) { const h = Math.max(0, pt.long / 2 - 0.05); if (from) at.addScaledVector(y, clamp(from.clone().sub(at).dot(y) + (pt.slip ?? 0), -h, h)); } const r = (pt.size ?? 0.03) / 2; at.addScaledVector(x, -0.082 * size).addScaledVector(face, (0.018 + r) * size); return { p: at.toArray(), x: x.toArray(), y: y.toArray(), curl: clamp(0.95 - r * 9, 0.5, 0.9), thumb: 0.9, id: pt.id }; }
  const flat = Math.abs(face.y) > 0.6; if (flat) { const way = from ? at.clone().sub(from).setY(0).normalize() : V(0, 0, -1); x.copy(way).addScaledVector(face, -way.dot(face)).normalize(); y.copy(x).cross(face).multiplyScalar(g); } else { x.set(0, 1, 0).addScaledVector(face, -face.y); const right = V().copy(face).cross(Y); x.addScaledVector(right, g * 0.25).normalize(); y.copy(x).cross(face).multiplyScalar(g); }
  at.addScaledVector(x, -0.085 * size).addScaledVector(face, 0.03 * size); return { p: at.toArray(), x: x.toArray(), y: y.toArray(), curl: 0.08, id: pt.id };
}
