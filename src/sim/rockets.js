// The canister launcher: raising it, turning it, firing twelve canisters, and their way through the air and down into the sea. What it does with its other
// loads, once it is up, is in skypod.js.
import { LAUNCHER, TUBEAT } from './ports.js';
import { flyTorpedo } from './warship.js';
import { shipAt, hitShip } from './shipwreck.js';
import { workSky, podLeft, cellOf } from './skypod.js';
import { ROCKETS, PODS, SKYPOD, clamp, wrapAngle, bearingTo, rocketTime } from './constants.js';

// Twelve places round the aim point, in shares of the spread, and the depths they are set to when no target's depth is known
const SPOTS = [[0.08, 0.05], [0.95, 0.25], [-0.5, 0.35], [0.3, -0.95], [-0.9, -0.35], [0.45, 0.45], [-0.3, -0.55], [0.15, 0.95], [0.55, -0.4], [-0.95, 0.3], [0.85, -0.55], [-0.45, 0.9]], DEPTHS = [100, 45, 80, 60, 25, 95, 70, 35, 90, 50, 100, 75];

const SPLASH = { v: 62, slow: 2.2, nose: 1.5, down: -1.45 }; // speed as it enters the sea, how quickly it slows down and noses over, and how steeply it sinks

export function raisePod(g, s, m) {
  const R = ROCKETS, kind = s.podLoad;
  if (kind) { raiseSky(g, s, kind); return; }
  if (!g.allowed('rockets')) return;
  if (m.hold) { holdPod(g, s); return; }
  const p = s.pod?.stage === 'up' ? s.pod : null;
  if (p?.aimed) { if (!p.n) { if (p.keep) p.aimed = false; else lowerPod(g, s); } return; } // a second press before it fires calls it off again
  if (s.salvos <= 0 || s.podCd > 0 || -s.y > R.awash || s.pod?.spent >= 2 * R.count || ![m.x, m.z].every(Number.isFinite)) return;
  const d = Math.hypot(m.x - s.x, m.z - s.z);
  if (d < R.minRange || d > R.maxRange) return;
  s.pod = { ...(s.pod ?? DOWN), stage: 'up', aimed: true, n: 0, spent: null, seen: null, wait: 0, x: m.x, z: m.z, lock: g.whoIs(s, m.lock), ship: g.shipNamed(s, m.lock), depth: Number.isFinite(m.depth) ? clamp(m.depth, 8, R.deepest) : null, turned: g.random() * 6.28 };
  if (!p) g.emit({ e: 'pod' }, [s.id]);
}
const DOWN = { open: 0, lift: 0, yaw: 0, el: 0 };
// Raised without an aim: it waits, tilted up and facing forward, until there is one, and stays up afterwards. The same again folds it away
function holdPod(g, s) {
  const p = s.pod; if (p?.stage === 'up') { if (!p.n) lowerPod(g, s); return; }
  if (p?.spent >= 2 * ROCKETS.count || s.salvos <= 0 || -s.y > ROCKETS.awash) return;
  s.pod = { ...(p ?? DOWN), stage: 'up', aimed: false, keep: true, n: 0, spent: null, wait: 0 }; g.emit({ e: 'pod', w: 1 }, [s.id]);
}
// A volley has flown. Twelve more are still in the box after the first, so one that is kept up stays. Empty, it goes down to be filled
function flown(g, s, p) {
  const R = ROCKETS, all = half(s) + p.n; s.salvos--; s.used.rockets++; s.podCd = R.reload; if (g.practice && s.salvos === 0) s.salvoRestock = R.restock;
  if (p.keep && s.salvos > 0 && all < 2 * R.count) Object.assign(p, { aimed: false, n: 0, seen: null, lock: null, ship: null, wait: 0 }); else { p.spent = all; p.stage = 'down'; } g.emit({ e: 'podDown', n: p.n || R.count, ...(p.stage === 'up' && { w: 1 }) }, [s.id]);
}
// With one of its other loads it needs no aim: it comes up and stays up until it is called back, runs dry or the boat dives
function raiseSky(g, s, kind) {
  if (s.pod?.stage === 'up') { lowerPod(g, s); return; }
  if (!g.allowed(PODS[kind]) || podLeft(s, kind) <= 0 || -s.y > ROCKETS.awash) return;
  s.pod = { ...(s.pod ?? { open: 0, lift: 0, yaw: 0, el: 0, n: cellOf(s, kind) }), stage: 'up', kind, wait: SKYPOD[PODS[kind]].ready ?? 0, scan: 0, look: 0, marks: [] }; g.emit({ e: 'pod', k: kind }, [s.id]);
}
export function lowerPod(g, s) {
  const p = s.pod; if (p.stage === 'down') return; p.stage = 'down';
  if (p.kind) { g.emit({ e: 'podDown', k: p.kind, left: podLeft(s, p.kind) > 0 ? 1 : 0 }, [s.id]); return; }
  if (p.n) { p.keep = false; flown(g, s, p); } else g.emit({ e: 'podDown', n: 0 }, [s.id]);
}

// How a canister goes on once it is in the sea: seconds and metres further on until it is so many metres down
const SINKING = [[0, 0]];
for (let t = 0, x = 0, y = 0, v = SPLASH.v, pitch = -ROCKETS.tilted, dt = 1 / 60; y < ROCKETS.deepest + 1;) {
  t += dt; v += (ROCKETS.sink - v) * (1 - Math.exp(-dt * SPLASH.slow)); pitch += (SPLASH.down - pitch) * (1 - Math.exp(-dt * SPLASH.nose)); x += Math.cos(pitch) * v * dt; y -= Math.sin(pitch) * v * dt;
  while (SINKING.length <= y) SINKING.push([t, x]);
}
// Keeps the launcher on a locked target it can see: where that will be once a canister fired now has flown there and sunk to it, if it
// holds its course, speed and climb. A target lost from sight is followed by its last known course
function lead(g, s, p) {
  const q = p.lock && g.contact(s.id, p.lock).level === 2 && g.subs.get(p.lock), o = q?.alive ? q : p.ship && !p.ship.lost && p.ship.known.has(s.id) ? p.ship : null, R = ROCKETS;
  if (o) p.seen = { x: o.x, z: o.z, y: o === p.ship ? 0 : o.y, hdg: o.hdg ?? o.h, v: o.v, vy: o === p.ship ? 0 : o.vy ?? 0, at: g.time };
  const k = p.seen; if (!k) return;
  let x = k.x, z = k.z, depth = 0;
  for (let i = 0; i < 5; i++) {
    const [sink, on] = SINKING[Math.round(Math.max(0, depth - 10))], way = bearingTo(s.x, s.z, x, z), t = g.time - k.at + rocketTime(Math.hypot(x - s.x, z - s.z)) + sink;
    depth = clamp(-(k.y + clamp(k.vy * t, -40, 40)), 0, R.deepest); x = k.x + Math.sin(k.hdg) * k.v * t - Math.sin(way) * on; z = k.z - Math.cos(k.hdg) * k.v * t + Math.cos(way) * on;
  }
  const d = Math.hypot(x - s.x, z - s.z) || 1, by = clamp(d, R.minRange, R.maxRange) / d; // as near to it as the launcher reaches
  p.x = s.x + (x - s.x) * by; p.z = s.z + (z - s.z) * by; if (p.lock) p.depth = clamp(depth, 8, R.deepest);
}

const go = (v, to, by) => v + clamp(to - v, -by, by);
export function workPod(g, s, dt) {
  const p = s.pod, R = ROCKETS;
  if (p.stage === 'up') {
    if (-s.y > R.fold) { lowerPod(g, s); return; }
    if (p.aimed) lead(g, s, p); p.open = Math.min(1, p.open + dt / R.open);
    if (p.open > 0.7) p.lift = Math.min(1, p.lift + dt / R.rise);
    if (p.lift < 1) return; // level and facing forward until it is clear of the flaps
    if (p.kind) { if (workSky(g, s, p, dt)) lowerPod(g, s); return; }
    if (!p.aimed) { p.yaw = go(p.yaw, 0, 0.5 * R.turn * dt); p.el = go(p.el, R.tilted, 0.5 * R.tilt * dt); return; }
    const want = wrapAngle(bearingTo(s.x, s.z, p.x, p.z) - s.hdg), off = wrapAngle(want - p.yaw);
    p.yaw = wrapAngle(p.yaw + clamp(off, -R.turn * dt, R.turn * dt)); p.el = go(p.el, R.tilted, R.tilt * dt);
    p.wait -= dt;
    if (p.wait <= 0 && p.el >= R.tilted - 0.01 && Math.abs(off) < 0.06) {
      if (p.n >= R.count) { flown(g, s, p); return; }
      launch(g, s, p); p.n++; p.wait = p.n >= R.count ? 1.6 : R.every + p.wait;
    }
    return;
  }
  p.el = go(p.el, 0, R.tilt * dt); p.yaw = go(p.yaw, 0, R.turn * dt);
  if (p.el === 0 && p.yaw === 0) p.lift = Math.max(0, p.lift - dt / R.rise);
  if (p.lift === 0) p.open = Math.max(0, p.open - dt / R.open);
  if (p.open === 0) s.pod = null;
}
// Which half of the tubes is next: the launcher is only filled again once both have flown
const half = (s) => (s.used.rockets % 2) * ROCKETS.count;
// [how far open, how far up, which way it faces, its tilt, tubes empty, which load it has], for drawing
export const podOf = (s) => (s.pod ? { pd: [s.pod.open, s.pod.lift, s.pod.yaw, s.pod.el, s.pod.kind ? s.pod.n : s.pod.spent ?? half(s) + s.pod.n, s.pod.kind ?? 0].map((v) => Math.round(v * 1000) / 1000) } : {});
// For its captain, with canisters: 1 raised and waiting for an aim, 2 aimed and about to fire, 3 firing, 4 folding away
export const podWaits = (s) => (s.pod && !s.pod.kind ? { ph: s.pod.stage === 'down' ? 4 : !s.pod.aimed ? 1 : s.pod.n ? 3 : 2 } : {});

function launch(g, s, p) {
  const R = ROCKETS, L = LAUNCHER, way = s.hdg + p.yaw, [side, up] = TUBEAT[half(s) + p.n], reach = L.reach * Math.cos(p.el) - up * Math.sin(p.el) - L.back;
  const x = s.x - Math.sin(s.hdg) * L.z + Math.sin(way) * reach + Math.cos(way) * side, z = s.z + Math.cos(s.hdg) * L.z - Math.cos(way) * reach + Math.sin(way) * side, y = s.y + L.up + L.reach * Math.sin(p.el) + up * Math.cos(p.el);
  const near = clamp(Math.hypot(p.x - s.x, p.z - s.z) / 300, R.close, 1), [u, v] = SPOTS[p.n], c = Math.cos(p.turned), k = Math.sin(p.turned), j = () => (g.random() - 0.5) * 0.3, a = (u + j()) * R.spread * near, b = (v + j()) * R.spread * near;
  const set = Math.min(R.deepest, p.depth === null ? DEPTHS[p.n] : p.depth + (p.n % 3) * 4), on = p.seen ? 0 : SINKING[Math.round(Math.max(0, set - 10))][1]; // at a spot on the map it comes down short, by as far as it will carry on under water
  const tx = p.x + a * c - b * k - Math.sin(way) * on, tz = p.z + a * k + b * c + Math.cos(way) * on, d = Math.hypot(tx - x, tz - z);
  g.rockets.push({ id: g.nextId++, owner: s.id, x, y, z, x0: x, y0: y, z0: z, tx, tz, d, T: rocketTime(d), t: 0, f: 0, hdg: bearingTo(x, z, tx, tz), pitch: p.el, set, v: 0, last: p.n === R.count - 1 });
  s.transient = Math.max(s.transient, 0.5); s.exposed = Math.max(s.exposed, 6);
  g.emit({ e: 'rocket', x: Math.round(x), y: Math.round(y), z: Math.round(z), own: s.id, n: p.n, g: half(s) + p.n, h: Math.round(way * 100) / 100 }, p.n ? null : g.hearing(s, R.heard, true));
}

// Height and distance along the arc, `k` of the way through its flight
export function rocketAt(r, k) {
  return { x: r.x0 + (r.tx - r.x0) * k, z: r.z0 + (r.tz - r.z0) * k, y: r.y0 * (1 - k) + r.d * Math.tan(ROCKETS.tilted) * k * (1 - k) };
}
export function moveRocket(g, r, dt) {
  if (r.war) { flyTorpedo(g, r, dt); return; }
  const R = ROCKETS; r.t += dt;
  if (r.f < 2) {
    const px = r.x, py = r.y, pz = r.z; Object.assign(r, rocketAt(r, Math.min(1, r.t / r.T)));
    r.pitch = Math.atan2(r.y - py, Math.hypot(r.x - px, r.z - pz) || 0.001); r.f = 1;
    const land = g.terrain.heightAt(r.x, r.z);
    if (land > Math.max(0, r.y)) { r.y = land; r.dead = true; g.boom(r, 'land'); return; }
    const ship = g.traffic.length && shipAt(g, r); if (ship) { r.dead = true; g.boom(r, 'pop'); hitShip(g, ship, r, 'rocket', r.owner); return; }
    if (r.t >= r.T) { Object.assign(r, { f: 2, y: 0, v: SPLASH.v, t: 0 }); g.emit({ e: 'splash', x: r.x, z: r.z, s: 1 }); warn(g, r); }
    return;
  }
  // Under water it slows down and noses over until it sinks almost straight down
  r.v += (R.sink - r.v) * (1 - Math.exp(-dt * SPLASH.slow)); r.pitch += (SPLASH.down - r.pitch) * (1 - Math.exp(-dt * SPLASH.nose));
  r.x += Math.sin(r.hdg) * Math.cos(r.pitch) * r.v * dt; r.z -= Math.cos(r.hdg) * Math.cos(r.pitch) * r.v * dt; r.y += Math.sin(r.pitch) * r.v * dt;
  let near = Infinity;
  for (const s of g.subs.values()) if (s.alive && !g.sameSide(s.id, r.owner)) near = Math.min(near, g.hullPoint(s, r.x, r.y, r.z).d);
  if (near > R.near && -r.y < r.set && g.terrain.heightAt(r.x, r.z) < r.y - 1) return;
  r.dead = true; r.y = Math.max(r.y, -R.deepest); g.boom(r, 'rocket');
  for (const s of g.subs.values()) {
    if (!s.alive || (s.id !== r.owner && g.sameSide(s.id, r.owner))) continue;
    const d = g.hullPoint(s, r.x, r.y, r.z).d;
    if (d < R.blast) g.strike(s, R.damage * (1 - 0.8 * (d / R.blast)), r.owner, 'rocket', d < 14 ? 0.3 : 0, r);
  }
}
// Whoever is under them hears the first ones hit the water
function warn(g, r) {
  for (const s of g.subs.values()) if (s.alive && !g.sameSide(s.id, r.owner) && Math.hypot(s.x - r.x, s.z - r.z) < 260 && !(g.time - (s.rained ?? -99) < 8)) { s.rained = g.time; g.emit({ e: 'rain' }, [s.id]); }
}
