// What the launcher in the deck does with its other loads: missiles against aircraft, missiles against missiles, or a close-in gun. Raised, each stays up for as
// long as the boat is on the surface, looks round, turns to whatever of its kind comes in, and fires by itself, at several targets one after the other.
import { SKYPOD, PODS, ROCKETS, ANTI, HYPER, JET, clamp, wrapAngle, bearingTo } from './constants.js';
import { TUBEAT, CELLAT, MOUNTS } from './ports.js';
import { UNLIMITED } from './rules.js';
import { seesAir } from './air.js';
import { hurt } from './jet.js';
import { lowerPod } from './rockets.js';

const r0 = Math.round, r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, CELLS = { podair: TUBEAT.length, podshield: CELLAT.length, podgun: 1e9 };
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// ---- which load it has ----------------------------------------------------------------
export function podKit(g) { return { podLoad: Math.max(0, PODS.findIndex((k) => g.allowed(k) && g.full(k) > 0)), podIn: 0, podWas: null, podLeft: PODS.map((k, i) => (i ? g.full(k) : 0)), podBack: PODS.map(() => 0) }; }
export const podLeft = (s, k) => (k ? s.podLeft[k] : s.salvos);
export const canPod = (g, s, k) => g.allowed(PODS[k]) && podLeft(s, k) > 0;
// The next load that there is any of, or load `k`. The launcher has to be folded away, and in silent running it is too noisy. Pressed again quickly it goes on
// to the next one, and back where it began nothing was unloaded yet
export function changePod(g, s, m = {}) {
  if (s.pod || s.quietOn || s.quiet > 0) return false;
  let k = s.podLoad; if (Number.isInteger(m.k)) { if (!PODS[m.k] || !canPod(g, s, m.k)) return false; k = m.k; } else do k = (k + 1) % PODS.length; while (k !== s.podLoad && !canPod(g, s, k));
  if (k === s.podLoad) return false; const was = s.podWas && g.time - s.podWas.at < SKYPOD.undo ? s.podWas : { load: s.podLoad, left: s.podIn };
  s.podLoad = k; if (k === was.load) { s.podIn = was.left; s.podWas = null; } else { s.podIn = SKYPOD.swap; s.podWas = { ...was, at: g.time }; } g.emit({ e: 'podLoad', k }, [s.id]); return true;
}
// Every tick: `work` is 0 while loading would be heard. In practice an empty load comes back
export function loadPod(g, s, work, dt) {
  if (s.podIn > 0) s.podIn = Math.max(0, s.podIn - work);
  for (let k = 1; k < PODS.length; k++) if (s.podBack[k] > 0 && (s.podBack[k] -= dt) <= 0) { s.podLeft[k] = g.full(PODS[k]); s.used[PODS[k]] = 0; }
}
function spend(g, s, p) { const k = p.kind; s.podLeft[k]--; s.used[PODS[k]]++; p.n = s.used[PODS[k]] % CELLS[PODS[k]]; if (g.practice && s.podLeft[k] <= 0) s.podBack[k] = SKYPOD.restock; }
const some = (n) => (n === Infinity ? UNLIMITED : n);
export const podStateOf = (s) => ({ lo: s.podLoad, la: s.podLeft.map(some), ...(s.podIn > 0 && { lw: r1(s.podIn) }), ...(s.pod?.kind && s.pod.on && { lt: s.pod.on }) }); // lt: how many targets it has

// ---- what it goes for --------------------------------------------------------------------
const friendly = (g, s, o) => !!o && (o === s || (o.id !== undefined && g.subs.get(o.id) === o ? g.sameSide(o.id, s.id) : !!o.cid && g.sameSide(o.cid, s.id)));
const clearTo = (g, s, o) => !g.terrain.lineBlocked(s.x, s.y + 8, s.z, o.x, Math.max(2, o.y), o.z);
// Missiles and bombs on their way to the boat, or to a friend close by. Nothing on board can stop a ballistic one
export function incoming(g, s, K) {
  const out = [], near = (x, z) => Math.hypot(x - s.x, z - s.z) < K.cover, add = (m, low) => { const d = gap(m, s); if (d > K.near && d < (low ? K.low : K.from) && clearTo(g, s, m)) out.push({ o: m, d }); };
  for (const m of g.missiles) if (m.phase === 1 && !m.big && !m.sky && !m.dead && !g.sameSide(m.owner, s.id) && (near(m.tx, m.tz) || g.threat(s, m) !== null)) add(m, false);
  for (const m of g.fires) if (!m.dead && friendly(g, s, m.target)) add(m, true);
  for (const m of g.jetShots) if (m.w === 'ship' && !m.dead && friendly(g, s, m.target)) add(m, true);
  for (const m of g.bombs) if (!m.dead && !g.sameSide(m.owner, s.id) && (friendly(g, s, m.target) || near(m.tx, m.tz))) add(m, m.w === 'sdb');
  return out;
}
function flying(g, s, K, from) {
  const out = []; for (const q of g.aircraft) { if (q.dead || q.state === 'fall' || g.sameSide(q.owner, s.id) || !seesAir(g, s, q)) continue; const d = gap(q, s); if (d < K.near || d > Math.min(from, q.kind === 'jet' ? K.jets ?? JET.stealth : from) || !clearTo(g, s, q)) continue; out.push({ o: q, d, air: true }); }
  return out;
}
function boats(g, s, K) {
  const out = []; for (const o of g.subs.values()) if (o !== s && o.alive && !g.sameSide(o.id, s.id) && -o.y <= ROCKETS.awash && g.contact(s.id, o.id).level === 2) { const d = gap(o, s); if (d < K.sub && clearTo(g, s, { x: o.x, y: 4, z: o.z })) out.push({ o, d, boat: true }); }
  return out;
}
const byNear = (a, b) => a.d - b.d;
const LOOK = { podair: (g, s, K) => flying(g, s, K, K.from).sort(byNear), podshield: (g, s, K) => incoming(g, s, K).sort(byNear), podgun: (g, s, K) => [...incoming(g, s, K).sort(byNear), ...flying(g, s, K, K.air).sort(byNear), ...boats(g, s, K).sort(byNear)] };
// Something of its own is already after it
const taken = (g, s, o) => g.shields.some((m) => m.target === o && m.owner === s.id && !m.dead) || g.sams.some((m) => m.target === o && m.owner === s.id && !m.dead && !m.flare);

// ---- every tick while it is up. True when it has nothing left to fire --------------------------------
export function workSky(g, s, p, dt) {
  const name = PODS[p.kind], K = SKYPOD[name], gun = name === 'podgun'; p.wait = Math.max(0, p.wait - dt);
  if (gun) telling(g, s, p, K);
  if (podLeft(s, p.kind) <= 0) return p.wait === 0 && !p.burst;
  if ((p.scan -= dt) <= 0) { p.scan = 0.1; p.marks = LOOK[name](g, s, K); }
  const up = p.marks.filter((q) => !q.o.dead && q.o.state !== 'fall' && (q.o.phase ?? 1) === 1), mark = (gun && p.burst && up.find((q) => q.o === p.burst.o)) || up.find((q) => (gun ? sees(s, p, K, q) : !(q.o.hyper && q.o.podTried === s.id) && !(q.air && g.time - (p.sent?.get(q.o.id) ?? -99) < K.again[q.o.kind === 'jet' ? 1 : 0]) && !taken(g, s, q.o))) || null; p.on = up.length;
  if (!mark) { search(p, K, up[0] && !gun ? aimAt(s, p, up[0]) : null, dt); return false; }
  p.look = 0; const [yaw, el] = aimAt(s, p, mark, gun ? dt : 0), off = wrapAngle(yaw - p.yaw), high = clamp(Math.abs(yaw) < 0.3 && !gun ? Math.max(el, 0.25) : el, ...K.el); // straight ahead stands the sail
  p.yaw = wrapAngle(p.yaw + clamp(off, -K.turn * dt, K.turn * dt)); p.el += clamp(high - p.el, -K.tilt * dt, K.tilt * dt);
  if (p.wait > 0 || Math.abs(wrapAngle(yaw - p.yaw)) > K.off) return false;
  if (gun) { if (!p.burst && Math.abs(high - p.el) < K.off) shoot(g, s, p, K, mark); return false; }
  const out = (name === 'podair' ? g.sams : g.shields).filter((m) => m.pod && m.owner === s.id && !m.dead).length; if (out < K.at) send(g, s, p, K, name, mark);
  return false;
}
// To and fro over the sea and up and down a little, without hurry
function search(p, K, to, dt) {
  const L = SKYPOD.look; if (to) { p.yaw = wrapAngle(p.yaw + clamp(wrapAngle(to[0] - p.yaw), -K.turn * dt, K.turn * dt)); p.el += clamp(clamp(to[1], ...K.el) - p.el, -K.tilt * dt, K.tilt * dt); return; }
  if (!p.look) p.look = Math.asin(clamp(p.yaw / L.wide, -1, 1)) / L.pace + 0.001; p.look += dt; const most = L.turn * Math.min(1, 0.3 + (p.calm = Math.min(1, (p.calm ?? 0) + dt))) * dt;
  p.yaw = wrapAngle(p.yaw + clamp(wrapAngle(L.wide * Math.sin(p.look * L.pace) - p.yaw), -most, most)); p.el += clamp(clamp(0.27 + 0.12 * Math.sin(p.look * 0.47), ...K.el) - p.el, -0.5 * dt, 0.5 * dt);
}
// Which way to point, from the bow and up. The gun aims ahead, where the target will be when its rounds get there
function aimAt(s, p, { o, d, boat }, dt = 0) {
  let x = o.x, y = boat ? 3 : o.y, z = o.z; const t = p.track;
  if (dt) { if (t?.o === o) { const e = Math.min(1, dt * 12); for (const k of ['x', 'y', 'z']) { t.v[k] += ((o[k] - t[k]) / dt - t.v[k]) * e; t[k] = o[k]; } const T = Math.min(1.2, d / 1100); x += t.v.x * T; z += t.v.z * T; if (!boat) y += t.v.y * T; } else p.track = { o, x: o.x, y: o.y, z: o.z, v: { x: 0, y: 0, z: 0 } }; }
  return [wrapAngle(bearingTo(s.x, s.z, x, z) - s.hdg), Math.atan2(y - s.y - 7, Math.hypot(x - s.x, z - s.z) || 1)];
}
// The gun cannot fire through the boat's own sail
const sees = (s, p, K, mark) => { const [yaw, el] = aimAt(s, p, mark); return Math.abs(yaw) > 0.13 || el > 0.2; };

// Where on the launcher something leaves: so far to the side of the pin and above it
export function mouthOf(s, p, name, [side, up]) {
  const L = MOUNTS[name], way = s.hdg + p.yaw, reach = L.reach * Math.cos(p.el) - up * Math.sin(p.el) - L.back;
  return { x: s.x - Math.sin(s.hdg) * L.z + Math.sin(way) * reach + Math.cos(way) * side, y: s.y + L.up + L.reach * Math.sin(p.el) + up * Math.cos(p.el), z: s.z + Math.cos(s.hdg) * L.z - Math.cos(way) * reach + Math.sin(way) * side, way };
}
function send(g, s, p, K, name, { o }) {
  const cell = p.n, { x, y, z, way } = mouthOf(s, p, name, (name === 'podair' ? TUBEAT : CELLAT)[cell]), it = { id: g.nextId++, owner: s.id, target: o, pod: true, x, y, z, hdg: wrapAngle(way), pitch: p.el, t: 0 };
  if (name === 'podair') (p.sent ??= new Map()).set(o.id, g.time);
  if (name === 'podair') g.sams.push({ ...it, v: 60, air: true }); else { g.shields.push({ ...it, v: 90, chance: o.hyper ? HYPER.caught : K.chance }); if (o.hyper) o.podTried = s.id; } // against a hypersonic there is only time for one
  spend(g, s, p); p.wait = K.every; s.transient = Math.max(s.transient, 0.4); s.flare = Math.max(s.flare, SKYPOD.flare);
  const fresh = !(g.time - (s.podFired ?? -99) < 12); s.podFired = g.time;
  g.emit({ e: 'podShot', own: s.id, k: p.kind, n: cell, x: r1(x), y: r1(y), z: r1(z), h: r2(way), u: r2(p.el), ...(fresh && { f: 1 }) }, [...new Set([...g.hearing(s, SKYPOD.heard, true), ...(o.owner ? g.inTouch(o.owner) : [])])]);
}
const puff = (g, o) => { o.dead = true; g.emit({ e: 'boom', k: 'puff', x: r0(o.x), y: r0(Math.max(1, o.y)), z: r0(o.z) }); };
// A missile stopped in the air. Its owner is told
function stopped(g, s, m) { m.dead = true; g.emit({ e: 'boom', k: 'intercept', x: r0(m.x), y: r0(m.y), z: r0(m.z), h: r2(m.hdg ?? 0), ...(m.hyper && { hy: 1 }) }); g.emit({ e: 'antiHit', own: s }, [...new Set([s, ...(g.subs.has(m.owner) ? [m.owner] : [])])]); }
// One of the missiles against missiles, every tick: it steers for where the other will be
export function flyDart(g, o, dt) {
  const K = SKYPOD.podshield, m = o.target; o.t += dt; if (m.dead || (m.phase ?? 1) !== 1 || o.t > K.life) { puff(g, o); return; }
  o.v = Math.min(K.speed, o.v + K.boost * dt); const d = gap(m, o), T = d / (o.v + 180), v = ['x', 'y', 'z'].map((k) => (m[k] - (o.p?.[k] ?? m[k])) / dt); o.p = { x: m.x, y: m.y, z: m.z };
  if (o.t > 0.12) { const w = K.steer * (1 + o.t) * dt, x = m.x + v[0] * T, y = Math.max(4, m.y + v[1] * T), z = m.z + v[2] * T; o.hdg = wrapAngle(o.hdg + clamp(wrapAngle(bearingTo(o.x, o.z, x, z) - o.hdg), -w, w)); o.pitch += clamp(Math.atan2(y - o.y, Math.hypot(x - o.x, z - o.z)) - o.pitch, -w, w); }
  const step = o.v * dt, c = Math.cos(o.pitch); o.x += Math.sin(o.hdg) * c * step; o.z -= Math.cos(o.hdg) * c * step; o.y = Math.max(3, o.y + Math.sin(o.pitch) * step);
  if (gap(m, o) > step + 20) return; if (g.random() < o.chance) { o.dead = true; stopped(g, o.owner, m); } else puff(g, o);
}

// ---- the gun ---------------------------------------------------------------------------------
// A burst takes a moment to get there, and only then tells
function shoot(g, s, p, K, { o, d, air, boat }) {
  p.burst = { o, at: g.time + K.burst, air, boat, d }; p.wait = K.busy; spend(g, s, p); s.transient = Math.max(s.transient, 0.5); s.flare = Math.max(s.flare, SKYPOD.flare);
  g.emit({ e: 'podGun', own: s.id, m: o.id, x: r0(o.x), y: r0(boat ? 3 : o.y), z: r0(o.z), at: [r0(s.x), r0(s.z)], ...(boat && { st: 1 }) }, null);
}
function telling(g, s, p, K) {
  const b = p.burst; if (!b || g.time < b.at) return; p.burst = null; const o = b.o; if (o.dead || o.state === 'fall') return;
  if (b.boat) { if (o.alive && -o.y <= ROCKETS.awash + 1) g.strike(o, K.bite * (0.6 + 0.8 * g.random()), s.id, 'podgun', 0); return; }
  if (b.air) { if (g.random() < K.airChance * clamp(1.6 - b.d / K.air, 0.6, 1.6) * (o.kind === 'heli' ? 1.5 : 1)) hurt(g, o, K.harm[0] + g.random() * (K.harm[1] - K.harm[0]), s.id); return; }
  if ((o.phase ?? 1) === 1 && g.random() < (o.hyper ? HYPER.burst : K.chance)) stopped(g, s.id, o);
}
// Called back, sunk or out of reach: for the captains of the computer
export const foldPod = (g, s) => { if (s.pod?.kind && s.pod.stage === 'up') lowerPod(g, s); };
