// The flight of a cruise missile after it leaves the water: it coasts clear, the booster lights, and it
// follows one smooth arc over to the target, higher the further it goes. It enters the water at the angle
// of that arc, just short of the target, and curves down to it. It does not steer round land: an island
// that reaches up into the arc stops it (see hitsLand).
import { ICBM, MISSILE, TOMAHAWK, clamp, wrapAngle, bearingTo, missileFlightTime } from './constants.js';
import { hyperAt } from './hyper.js';

export const IGNITION = 0.45; // seconds between leaving the water and the booster lighting
export const SINK = 48; // average speed downwards under water, metres a second
const RISE = 0.65, PEAK = (RISE / (1 + RISE)) ** RISE / (1 + RISE); // the arc's shape: steep off the water, long and even on the way down

// A ballistic missile climbs almost straight up, far higher, and falls steeply onto its spot, where it goes off
const planArc = (d) => ({ big: true, d, T: ICBM.flight, reach: d, burnout: 6, top: clamp(900 + d * 0.15, 900, 1500), sinkTime: 0 });
const CLIMB = 1.6, OUT = 2.2; // how slowly it sets off upwards, and outwards

export function planFlight(x0, z0, x1, z1, depth = 60, big = false) {
  const d = Math.hypot(x1 - x0, z1 - z0), T = missileFlightTime(d);
  if (big) return planArc(d);
  const burnout = IGNITION + Math.min(2.9, T * 0.3);
  const plan = (reach) => {
    const speed = reach / (T - IGNITION - (burnout - IGNITION) / 2); // steady speed once the booster is spent
    const boosted = (speed * (burnout - IGNITION)) / 2;
    const top = clamp(d * 0.2, 90, 620);
    return { d, T, reach, burnout, speed, boosted, top, slope: (top / PEAK + 9) / reach };
  };
  const slope = plan(d).slope, run = Math.min(70, (0.6 * depth) / slope); // how far it travels forward under water
  return { ...plan(d - run), depth, run, sinkTime: depth / SINK };
}

// The lower of two heights, with the corner between them rounded off over `k` metres
const blend = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4; };
// The last part of a Tomahawk's flight: level, then one smooth tip over into a straight dive, `left` metres from the water entry
const dive = (level, left) => blend(level, left * TOMAHAWK.dive, 60);

// A Tomahawk climbs once, flies level and dives once. Its height is worked out for the whole way when it leaves
// the water: high enough for the land on the way, without ever sinking only to climb again.
// It comes out of the sea with its booster already burning: `out` is how fast it moves along then, and how steeply it rises.
export function planCruise(x0, z0, x1, z1, depth, terrain, out = { v: 26, rise: 1.3 }) {
  const K = TOMAHAWK, d = Math.hypot(x1 - x0, z1 - z0), slope = K.dive, run = Math.min(70, (0.6 * depth) / slope), reach = d - run;
  const burnout = K.boost + K.push, speed = K.speed, slow = out.v, boosted = ((slow + speed) / 2) * burnout;
  const T = burnout + Math.max(0, reach - boosted) / speed;
  const n = Math.max(60, Math.ceil(reach / 6)), step = reach / n, wide = Math.ceil(70 / step);
  const level = []; for (let i = 0; i <= n; i++) { const k = (i * step) / d, h = terrain.heightAt(x0 + (x1 - x0) * k, z0 + (z1 - z0) * k); level.push(h > 0 ? Math.max(K.low, h + K.clear) : K.low); }
  // Fill the dips between two rises, then make the slopes gentle, then round them off
  const right = [...level]; for (let i = n - 1; i >= 0; i--) right[i] = Math.max(right[i], right[i + 1]);
  for (let i = 0, left = 0; i <= n; i++) { left = Math.max(left, level[i]); level[i] = Math.min(left, right[i]); }
  for (let i = 1; i <= n; i++) level[i] = Math.max(level[i], level[i - 1] - 0.15 * step);
  for (let i = n - 1; i >= 0; i--) level[i] = Math.max(level[i], level[i + 1] - 0.4 * step);
  const at = (a, i) => a[clamp(i, 0, n)];
  let prof = level.map((_, i) => { let h = 0; for (let q = -2 * wide; q <= 2 * wide; q++) h = Math.max(h, at(level, i + q)); return h; });
  for (let pass = 0; pass < 2; pass++) { const from = prof; prof = from.map((_, i) => { let sum = 0; for (let q = -wide; q <= wide; q++) sum += at(from, i + q); return sum / (2 * wide + 1); }); }
  prof = prof.map((h, i) => Math.max(0, dive(blend(h, 1 + i * step * out.rise, 60), reach - i * step)));
  return { d, T, reach, burnout, speed, slow, boosted, slope, depth, run, sinkTime: depth / SINK, prof };
}

// Both of the next two begin where the missile was a moment ago (t0), so that it does not stand still while they are worked out again.
// A Tomahawk that has locked on: from where it is now it turns towards the target and dives on it. `aim` is the
// target now, with its speed. The whole way is worked out ahead, so that others can meet the missile on it.
export function planHoming(m, aim, terrain) {
  const K = TOMAHAWK, dt = 1 / 30, depth = Math.max(2, -aim.y), slope = K.dive, run = Math.min(70, (0.6 * depth) / slope), way = [];
  let { x, y, z, hdg, pitch } = m, level = Math.max(K.low, y), t = 0;
  for (; t < K.chase && y > 0; t += dt) {
    way.push({ x, y, z, hdg, pitch });
    const wait = t + depth / SINK, left0 = Math.hypot(aim.x - x, aim.z - z) / K.speed; // meets it where it will be
    const tx = aim.x + aim.vx * (wait + left0), tz = aim.z + aim.vz * (wait + left0), left = Math.hypot(tx - x, tz - z) - run, off = wrapAngle(bearingTo(x, z, tx, tz) - hdg);
    hdg = wrapAngle(hdg + clamp(off * 4, -K.turn, K.turn) * dt);
    let land = 0; for (let s = 20; s <= 320; s += 50) if (s < left + run) land = Math.max(land, terrain.heightAt(x + Math.sin(hdg) * s, z - Math.cos(hdg) * s));
    if (land > 0) level = Math.max(level, land + K.clear);
    const want = Math.abs(off) < 0.5 ? dive(level, left) : level, next = Math.abs(off) < 0.5 ? dive(level, left - 15) : level; // here, and a tenth of a second on
    const climb = clamp(Math.atan2(next - want, 15) + (want - y) * 0.02, -0.85, 0.6);
    pitch += clamp(climb - pitch, -1.6 * dt, 1.6 * dt);
    const v = K.speed * dt; x += Math.sin(hdg) * Math.cos(pitch) * v; z -= Math.cos(hdg) * Math.cos(pitch) * v; y += Math.sin(pitch) * v;
    if (t > K.chase - 3) level = 0; // out of fuel
  }
  way.push({ x, y: Math.min(y, 0), z, hdg, pitch });
  return { t0: m.t - dt, T: m.t + (way.length - 2) * dt, reach: 0, run, depth, slope: Math.tan(clamp(-pitch, 0.3, 1.2)), sinkTime: depth / SINK, way, step: dt, end: { x, z, hdg } };
}

// A cruise missile from the hatches that has found a boat on its way in: it bends straight towards it, at the speed it has
export function planTurn(m, aim) {
  const K = MISSILE, dt = 1 / 30, depth = Math.max(2, -aim.y), way = [], v = Math.min(260, m.flight.speed ?? m.speed ?? K.speed); let { x, y, z, hdg, pitch } = m, t = 0;
  for (; t < 12 && y > 0; t += dt) {
    way.push({ x, y, z, hdg, pitch });
    const on = Math.hypot(aim.x - x, aim.z - z, y) / v, wait = t + on + depth / SINK, tx = aim.x + aim.vx * wait, tz = aim.z + aim.vz * wait, far = Math.hypot(tx - x, tz - z), run = Math.min(70, 0.6 * depth);
    const off = wrapAngle(bearingTo(x, z, tx, tz) - hdg), missed = Math.abs(off) > 1.4; // past it by now: straight on and down
    if (!missed) hdg = wrapAngle(hdg + clamp(off * 5, -K.turn, K.turn) * dt);
    pitch += clamp((missed ? -0.9 : -clamp(Math.atan2(y, Math.max(4, far - run)), 0.05, 1.3)) - pitch, -K.turn * dt, K.turn * dt);
    x += Math.sin(hdg) * Math.cos(pitch) * v * dt; z -= Math.cos(hdg) * Math.cos(pitch) * v * dt; y += Math.sin(pitch) * v * dt;
  }
  way.push({ x, y: Math.min(y, 0), z, hdg, pitch });
  const slope = Math.tan(clamp(-pitch, 0.15, 1.2)); return { t0: m.t - dt, T: m.t + (way.length - 2) * dt, speed: v, reach: 0, run: Math.min(70, (0.6 * depth) / slope), depth, slope, sinkTime: depth / SINK, way, step: dt, end: { x, z, hdg } };
}

// In the sea a Tomahawk that sees a boat swims at it, turning only so fast. The way is worked out ahead again and again as the boat moves
export function planSwim(m, aim) {
  const K = TOMAHAWK, dt = 1 / 30, way = []; let { x, y, z, hdg, pitch } = m, best = Infinity;
  for (let t = 0; m.t + t < K.last; t += dt) {
    way.push({ x, y, z, hdg, pitch });
    const ex = aim.x + aim.vx * t, ey = aim.y + aim.vy * t, ez = aim.z + aim.vz * t, d = Math.hypot(ex - x, ey - y, ez - z); if (d < 5 || d > best + 25) break; best = Math.min(best, d);
    const v = 46 + 34 * Math.exp(-(m.t + t) * 1.2), on = d / v, tx = ex + aim.vx * on, tz = ez + aim.vz * on, ty = ey + aim.vy * on, turn = K.swim * dt;
    hdg = wrapAngle(hdg + clamp(wrapAngle(bearingTo(x, z, tx, tz) - hdg), -turn, turn)); pitch += clamp(Math.atan2(ty - y, Math.hypot(tx - x, tz - z)) - pitch, -turn * 1.5, turn * 1.5);
    x += Math.sin(hdg) * Math.cos(pitch) * v * dt; z -= Math.cos(hdg) * Math.cos(pitch) * v * dt; y = clamp(y + Math.sin(pitch) * v * dt, -K.dives, -0.5);
  }
  return { t0: m.t, step: dt, way };
}
// Where missile `m` is t seconds after it went into the sea
export function underAt(m, t) {
  const u = m.flight.under; if (!u) { const f = sinkAt(m.flight, t); return { ...along(m, f.s), y: f.y, pitch: f.pitch }; }
  return u.way[clamp(Math.round((t - u.t0) / u.step), 0, u.way.length - 1)];
}

// A nuclear missile on its way to the orbital ship at tx, ty, tz: straight up at first, then leaning over towards it, faster and faster
export function climbAt(m, t) {
  const k = clamp(t / m.flight.T, 0, 1), over = k ** 2.2;
  return { x: m.sx + (m.tx - m.sx) * over, y: 1 + (m.ty - 1) * k ** 1.7, z: m.sz + (m.tz - m.sz) * over, stage: t < IGNITION ? 1 : 2 };
}
// Where missile `m` is t seconds after it left the water, and `stage` as in flightAt
export function placeAt(m, t) {
  if (m.sky && !m.hyper) return climbAt(m, t);
  const w = m.flight.way;
  if (!w) { const f = flightAt(m.flight, t); return { ...along(m, f.s), y: f.y, stage: f.stage }; }
  const q = clamp((t - m.flight.t0) / m.flight.step, 0, w.length - 1), i = Math.min(w.length - 2, Math.floor(q)), k = q - i, a = w[i], b = w[i + 1], mix = (n) => a[n] + (b[n] - a[n]) * k;
  return { x: mix('x'), y: mix('y'), z: mix('z'), hdg: b.hdg, stage: 3 };
}
// The point `s` metres along its way. Once it has locked on, that is counted from where it enters the water
export function along(m, s) {
  const { end, d } = m.flight;
  if (end) return { x: end.x + Math.sin(end.hdg) * s, z: end.z - Math.cos(end.hdg) * s };
  const k = s / d; return { x: m.sx + (m.tx - m.sx) * k, z: m.sz + (m.tz - m.sz) * k };
}

// Distance covered and height at time t. stage: 1 coasting, 2 booster burning, 3 cruising. A Tomahawk drops its
// booster part of the way, and its second stage (6) takes it up to speed. Under water with its booster lit it is at stage 5
export function flightAt(f, t) {
  if (f.fast) return hyperAt(f, t);
  if (f.big) {
    const k = clamp(t / f.T, 0, 1);
    return { s: f.reach * k ** OUT, y: (1 + 6 * Math.sin(Math.min(1, t / 0.9) * 1.57)) * (1 - k) + f.top * Math.sin(Math.PI * k ** CLIMB), stage: t < IGNITION ? 1 : t < f.burnout ? 2 : 3 };
  }
  if (f.prof) {
    const s = t < f.burnout ? f.slow * t + ((f.speed - f.slow) * t * t) / (2 * f.burnout) : Math.min(f.reach, f.boosted + f.speed * (t - f.burnout));
    const q = (s / f.reach) * (f.prof.length - 1), i = Math.min(f.prof.length - 2, Math.floor(q));
    return { s, y: f.prof[i] + (f.prof[i + 1] - f.prof[i]) * (q - i), stage: t < TOMAHAWK.boost ? 2 : t < f.burnout ? 6 : 3 };
  }
  const burn = f.burnout - IGNITION, stage = t < IGNITION ? 1 : t < f.burnout ? 2 : 3;
  const b = clamp((t - IGNITION) / burn, 0, 1);
  const s = t < f.burnout ? (f.speed * burn * b * b) / 2 : Math.min(f.reach, f.boosted + f.speed * (t - f.burnout));
  const u = s / f.reach, y = (1 + 8 * Math.sin(Math.min(1, t / 0.9) * 1.57)) * (1 - u) + (f.top / PEAK) * u ** RISE * (1 - u);
  return { s, y, stage };
}

// The path under water, t seconds after the splash: fast at first and slowing, ending steeply over the target
export function sinkAt(f, t) {
  const k = clamp(t / f.sinkTime, 0, 1), u = 1.5 * k - 0.5 * k * k;
  const bx = 0.75 * f.run, by = Math.min(0.8 * f.depth, bx * f.slope); // the dive's own line, which the curve starts along
  const s = f.reach + 2 * u * (1 - u) * bx + u * u * f.run, y = -(2 * u * (1 - u) * by + u * u * f.depth);
  const ds = (1 - u) * bx + u * (f.run - bx), dy = (1 - u) * by + u * (f.depth - by);
  return { s, y, pitch: -Math.atan2(dy, ds) };
}

// The first place where the flight between two points meets land after time t0, or null
export function hitsLand(terrain, f, x0, z0, x1, z1, t0 = 0, t1 = f.T) {
  for (let t = t0, n = Math.max(1, Math.ceil((t1 - t0) * (f.fast ? 260 : 90))), i = 1; i <= n; i++) {
    const p = flightAt(f, t + ((t1 - t0) * i) / n), k = p.s / f.d, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k, ground = terrain.heightAt(x, z);
    if (p.s > 30 && ground > 0 && ground > p.y) return { x, y: ground, z };
  }
  return null;
}
