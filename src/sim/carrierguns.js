// How an aircraft carrier defends itself: medium-range missiles from two launchers (ESSM), short-range ones from two more (RAM), three close-in guns, and a
// jammer. Each of them stands somewhere on the ship, covers its own side, runs short and can be shot to pieces, so that several missiles at once, from
// where a gun is gone, get through. Aircraft come under fire too, and so does a boat on the surface close by.
// Missiles that fall from far above, SLBMs and the one the orbital ship drops, get one shot from each medium-range launcher.
import { ANTI, CARRIER, HYPER, JET, WARSHIP, clamp, wrapAngle, bearingTo } from './constants.js';
import { PARTS } from './carrierplan.js';
import { inShip } from './shipwreck.js';
import { works } from './shipparts.js';
import { fromShip } from './carrier.js';
import { placeAt } from './flight.js';
import { fallAt, lands, stopShot, awayFrom } from './orbital.js';
import { jetsAt, hurt } from './jet.js';
import { fit, workDamage } from './carrierdamage.js';

const C = CARRIER, r0 = Math.round, AT = Object.fromEntries(PARTS.map(([n, x, y, z]) => [n, { x, y, z }]));
export const LOOKS = { ciws1: 0.6, ciws2: -1.57, ciws3: 3.1 }; // which way each gun looks when it is at rest
const GUNS = ['ciws1', 'ciws2', 'ciws3'], RACKS = [['essm', 0], ['essm', 1], ['ram', 0], ['ram', 1]];
const newArms = () => ({ essm: [0, 1].map(() => ({ n: C.essm.count, wait: 0, back: 0, air: 0 })), ram: [0, 1].map(() => ({ n: C.ram.count, wait: 0, back: 0, air: 0 })), ciws: [0, 0, 0] });
const afloat = (g) => g.traffic.filter((q) => q.cls === 'carrier' && !q.down);
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const muzzle = (q, name) => fromShip(q, AT[name]);
const eyes = (q) => 0.4 + 0.6 * fit(q, 'radar'); // how far off it makes anything out
const steers = (q) => 0.25 + 0.75 * fit(q, 'radar'); // how well it guides what it fires

export function workCarriers(g, dt) {
  for (const q of afloat(g)) { workDamage(g, q, dt); if (q.lost) continue; q.arms ??= newArms(); cool(q, dt); jam(g, q, dt); fromAbove(g, q); against(g, q); atAircraft(g, q); atBoats(g, q); }
}
function cool(q, dt) {
  for (const [k, i] of RACKS) { const a = q.arms[k][i], w = fit(q, k + (i + 1)); a.wait = Math.max(0, a.wait - dt); a.air = Math.max(0, a.air - dt); if (w > 0 && a.n < C[k].count && !q.drowned && (a.back += dt * w) > C[k].again) { a.back = 0; a.n++; } }
  q.arms.ciws = q.arms.ciws.map((v) => Math.max(0, v - dt));
}

// ---- the jammer --------------------------------------------------------------------
// It runs in bursts, whatever is going on, so that others can learn its rhythm. The worse its aerials are hurt the shorter they get
function jam(g, q, dt) {
  const J = C.jam; q.jam ??= { on: false, left: g.random() * J.off, n: 0 }; const j = q.jam, w = fit(q, 'comms');
  if ((j.left -= dt) <= 0) { j.on = !j.on && w > 0.2; j.left = j.on ? J.on * w : J.off; if (j.on) j.n++; } else if (j.on && w <= 0.2) { j.on = false; j.left = J.off; }
  if (!j.on) return;
  for (const m of g.jetShots) if (m.w === 'ship' && m.target === q && !m.dead && m.jammed !== j.n && gap(m, q) < J.near) { // a missile that looks for the ship by itself: led astray, it runs on beside it and falls into the sea
    m.jammed = j.n; if (g.random() >= J.chance) continue; const side = g.random() < 0.5 ? -1 : 1, b = bearingTo(q.x, q.z, m.x, m.z) + side * 1.57, off = 300 + g.random() * 150, x = q.x + Math.sin(b) * off, z = q.z - Math.cos(b) * off;
    m.target = { kind: 'ghost', x, y: 0, z, hdg: 0, v: 0 }; m.t = Math.max(m.t, JET.ship.life - Math.hypot(x - m.x, z - m.z) / JET.ship.speed); g.emit({ e: 'guarded', k: 'missile', how: 'jam', cl: 1 }, [m.owner]);
  }
}
export const jammed = (g, p) => afloat(g).some((q) => q.jam?.on && !q.lost && Math.hypot(q.x - p.x, q.z - p.z) < C.jam.reach);
// For the picture: where a sheet of light runs into jamming just now
export function jamsNear(g, sheets) {
  if (!sheets.length || !g.fleet?.count) return null; const list = afloat(g).filter((q) => q.jam?.on && !q.lost && sheets.some((s) => awayFrom(s, q.x, q.z) < C.jam.reach)).map((q) => [r0(q.x / 20) * 20, r0(q.z / 20) * 20]); return list.length ? { jz: list } : null;
}

// ---- missiles at missiles -------------------------------------------------------------
function launch(g, q, k, i, o) {
  const a = q.arms[k][i], name = k + (i + 1), p = muzzle(q, name); a.n--; a.wait = C[k].every / fit(q, name);
  const s = { id: g.nextId++, cvn: q, kind: k, x: p.x, y: p.y, z: p.z, hdg: bearingTo(p.x, p.z, o.target.x, o.target.z), pitch: k === 'essm' ? 1.25 : 0.5, v: 70, t: 0, ...o }; g.shields.push(s);
  g.emit({ e: 'cvnShot', i: q.id, w: name, x: r0(p.x), y: r0(p.y), z: r0(p.z), h: Math.round(s.hdg * 100) / 100 }, null); return s;
}
// The launcher that can fire soonest
const ready = (q, k, o, spare = 0) => [0, 1].filter((i) => q.arms[k][i].n > spare && q.arms[k][i].wait <= 0 && fit(q, k + (i + 1)) > 0.1).sort((a, b) => gap(muzzle(q, k + (a + 1)), o) - gap(muzzle(q, k + (b + 1)), o))[0];
// What is on its way to the ship. Those that go for a place are worked out from where the ship will be
function coming(g, q) {
  const list = g.fires.filter((m) => !m.dead && m.target === q);
  for (const m of g.missiles) {
    if (m.big || m.sky || m.dead || m.phase !== 1 || g.sameSide(m.owner, q.cid)) continue; const left = Math.max(0, m.flight.T - m.t), l = inShip(q, { x: m.tx - Math.sin(q.hdg) * q.v * left, y: 0, z: m.tz + Math.cos(q.hdg) * q.v * left });
    if (Math.abs(l.x) < 75 && Math.abs(l.z) < 215) list.push(m);
  }
  return [...list, ...jetsAt(g, q)];
}
function against(g, q) {
  const G = C.ciws, sees = eyes(q), all = coming(g, q).map((m) => [gap(m, { x: q.x, y: 12, z: q.z }), m]).sort((a, b) => a[0] - b[0]);
  for (const [d, m] of all) {
    const low = !!m.target && (m.w === 'sdb' || m.w === undefined), after = g.shields.some((o) => o.target === m && !o.dead); // Hellfires and small bombs are only made out close by
    if (!after && !m.hyper) for (const k of low ? ['ram'] : ['essm', 'ram']) { const M = C[k]; if (d > M.from * sees * (low ? 0.7 : 1) || d < M.near) continue; const i = ready(q, k, m); if (i === undefined) continue; launch(g, q, k, i, { target: m, chance: M.chance * steers(q) * fit(q, k + (i + 1)) }); break; }
    guns(g, q, m, d, m.hyper ? G.from + 1000 : (m.w === 'ship' || low ? G.low : G.from) * sees);
  }
}
// The close-in guns: a burst at one missile, and after a miss another
const points = (q, name, p) => { const l = inShip(q, p), o = AT[name]; return Math.abs(wrapAngle(Math.atan2(l.x - o.x, -(l.z - o.z)) - LOOKS[name])) < C.ciws.arc; };
function gunFor(q, p) { return GUNS.map((_, n) => n).filter((n) => q.arms.ciws[n] <= 0 && works(q, GUNS[n]) > 0 && points(q, GUNS[n], p)).sort((a, b) => gap(muzzle(q, GUNS[a]), p) - gap(muzzle(q, GUNS[b]), p))[0]; }
function burstAt(g, q, n, m, more = {}) { q.arms.ciws[n] = C.ciws.busy / works(q, GUNS[n]); g.emit({ e: 'guard', i: q.id, n, m: m.id, x: r0(m.x), y: r0(m.y), z: r0(m.z), ...more }); return works(q, GUNS[n]); }
function guns(g, q, m, d, reach) {
  const G = C.ciws, now = m.cvnAt; if (now && now.q === q) { if (g.time < now.at) return; m.cvnAt = null; if (g.random() < now.chance) { stopped(g, m); return; } }
  if (d > reach || d < G.near || (m.hyper && m.cvnTried)) return; const n = gunFor(q, m); if (n === undefined) return;
  m.cvnTried = true; const w = burstAt(g, q, n, m); m.cvnAt = { q, at: g.time + (m.hyper ? HYPER.aim : G.burst), chance: (m.hyper ? HYPER.burst : G.chance) * w };
}
function stopped(g, m) {
  m.dead = true; m.ot = g.time; g.emit({ e: 'boom', k: 'intercept', x: r0(m.x), y: r0(m.y), z: r0(m.z), h: m.hdg, ...(m.hyper && { hy: 1 }) }); g.emit({ e: 'guarded', k: 'missile', cl: 1 }, [m.owner]);
}
const puff = (g, o) => { o.dead = true; g.emit({ e: 'boom', k: 'puff', x: r0(o.x), y: r0(Math.max(1, o.y)), z: r0(o.z) }); };
// One of its missiles, every tick
export function flyGuard(g, o, dt) {
  o.t += dt; if (o.way) { rises(g, o); return; }
  const M = C[o.kind], m = o.target; if (m.dead || o.t > M.life) { puff(g, o); return; }
  o.v = Math.min(M.speed, o.v + M.boost * dt); const d = gap(m, o), T = d / (o.v + 180), vx = (m.x - (o.px ?? m.x)) / dt, vy = (m.y - (o.py ?? m.y)) / dt, vz = (m.z - (o.pz ?? m.z)) / dt; Object.assign(o, { px: m.x, py: m.y, pz: m.z });
  if (o.t > 0.45) { const w = M.turn * (1 + o.t) * dt, x = m.x + vx * T, y = Math.max(6, m.y + vy * T), z = m.z + vz * T; o.hdg = wrapAngle(o.hdg + clamp(wrapAngle(bearingTo(o.x, o.z, x, z) - o.hdg), -w, w)); o.pitch += clamp(Math.atan2(y - o.y, Math.hypot(x - o.x, z - o.z)) - o.pitch, -w, w); }
  const step = o.v * dt, c = Math.cos(o.pitch); o.x += Math.sin(o.hdg) * c * step; o.z -= Math.cos(o.hdg) * c * step; o.y = Math.max(3, o.y + Math.sin(o.pitch) * step);
  if (gap(m, o) > step + 22) return; if (g.random() < o.chance) { o.dead = true; stopped(g, m); } else puff(g, o);
}

// ---- what falls from above ----------------------------------------------------------------
// Each launcher sends one missile to a place on the way down, one a moment after the other
function fromAbove(g, q) {
  const S = C.sky, list = [], o = g.orbital, there = (left) => ({ x: q.x + Math.sin(q.hdg) * q.v * left, z: q.z - Math.cos(q.hdg) * q.v * left });
  if (o?.shot) { const left = lands(o.shot) - g.time, p = there(left); if (Math.hypot(o.shot.x - p.x, o.shot.z - p.z) < S.covers) list.push([o.shot, left, (t) => fallAt(o.shot, t)]); }
  for (const m of g.missiles) if (m.big && !m.sky && m.phase === 1 && !m.dead && !g.sameSide(m.owner, q.cid)) { const left = m.flight.T - m.t, p = there(left); if (Math.hypot(m.tx - p.x, m.tz - p.z) < S.big) list.push([m, left, (t) => placeAt(m, m.t + t - g.time)]); }
  for (const [m, left, at] of list) {
    const tried = (m.cvnTries ??= []); for (const i of [0, 1]) {
      const w = fit(q, `essm${i + 1}`), n = i; if (tried.some((k) => k[0] === q.id && k[1] === i) || left > S.meets[n] + S.way || left < S.meets[n] + S.way - 1) continue; tried.push([q.id, i]); if (w <= 0.1 || q.arms.essm[i].n <= 0) continue;
      const p = at(g.time + left - S.meets[n]), a = muzzle(q, `essm${i + 1}`), T = left - S.meets[n]; launch(g, q, 'essm', i, { target: m, chance: S.chance * w * steers(q), way: { a, b: { x: a.x + (p.x - a.x) * 0.15, y: a.y + (p.y - a.y) * 0.7, z: a.z + (p.z - a.z) * 0.15 }, c: { x: p.x, y: p.y, z: p.z }, T }, pitch: 1.5 });
    }
  }
}
function rises(g, o) {
  const { a, b, c, T } = o.way, k = clamp(o.t / T, 0, 1) ** 1.35, mix = (n) => (1 - k) ** 2 * a[n] + 2 * k * (1 - k) * b[n] + k * k * c[n], x = mix('x'), y = mix('y'), z = mix('z'), level = Math.hypot(x - o.x, z - o.z); if (level + Math.abs(y - o.y) > 0.01) { o.pitch = Math.atan2(y - o.y, level || 0.001); if (level > 0.05) o.hdg = Math.atan2(x - o.x, -(z - o.z)); }
  Object.assign(o, { x, y, z }); const m = o.target, orbital = m.sx !== undefined && m.flight === undefined, gone = orbital ? g.orbital?.shot !== m : m.dead; if (gone) { puff(g, o); return; }
  if (o.t < T) return; if (g.random() >= o.chance) { puff(g, o); g.emit({ e: 'skyMiss', o: orbital ? 1 : 0 }, orbital ? null : g.inTouch(m.owner)); return; }
  o.dead = true; g.emit({ e: 'boom', k: 'intercept', x: r0(x), y: r0(y), z: r0(z), h: 0, b: 1 });
  if (orbital) { stopShot(g, m); g.emit({ e: 'orbitStopped', x: m.x, z: m.z }); } else { m.dead = true; g.emit({ e: 'abmHit', own: m.owner, cl: 1 }, g.inTouch(m.owner)); }
}

// ---- aircraft, and boats on the surface --------------------------------------------------------
function atAircraft(g, q) {
  const eye = eyes(q), at = { x: q.x, y: 30, z: q.z }, list = g.aircraft.filter((o) => o.kind !== 'plane' && !o.dead && o.state !== 'fall' && !g.sameSide(o.owner, q.cid) && gap(o, at) < C.essm.air[0] * eye && !g.terrain.lineBlocked(o.x, o.y, o.z, q.x, 30, q.z)).sort((a, b) => gap(a, at) - gap(b, at)); if (!list.length) return;
  for (const o of list) {
    const d = gap(o, at); if (o.kind === 'jet' && d > JET.stealth) continue;
    if (!g.sams.some((m) => m.owner === q.cid && m.target === o && !m.dead && !m.flare)) for (const k of ['essm', 'ram']) {
      const M = C[k]; if (d > M.air[0] * eye || d < M.air[1]) continue; const i = ready(q, k, o, M.spare); if (i === undefined || q.arms[k][i].air > 0) continue;
      const a = q.arms[k][i], name = k + (i + 1), w = fit(q, name), p = muzzle(q, name); a.n--; a.wait = M.every / w; for (const s of q.arms[k]) s.air = M.airEvery / w; // both keep time together, so that an aircraft gets a chance to come in
      g.sams.push({ id: g.nextId++, owner: q.cid, target: o, x: p.x, y: p.y, z: p.z, hdg: bearingTo(p.x, p.z, o.x, o.z), pitch: k === 'essm' ? 1.2 : 0.5, v: 60, t: 0, air: true, ...(k === 'essm' && { radar: true }) });
      g.emit({ e: 'cvnShot', i: q.id, w: name, x: r0(p.x), y: r0(p.y), z: r0(p.z), h: 0 }); g.emit({ e: 'aaShot', x: r0(p.x), y: r0(p.y), z: r0(p.z), ...(o.kind === 'heli' && { to: o.owner }) }, [...new Set([...g.hearing({ ...q, y: -5, id: null }, ANTI.heard, false), ...g.inTouch(o.owner)])]); break;
    }
    const A = JET.ciws; if (d < A.from) { const n = gunFor(q, o); if (n !== undefined) { const w = burstAt(g, q, n, o); if (g.random() < (o.kind === 'jet' ? A.jet : A.chance) * w * clamp(1.6 - d / A.from, 0.6, 1.6)) hurt(g, o, A.harm[0] + g.random() * (A.harm[1] - A.harm[0]), q.cid, null, 'gun', A.counts); } }
  }
}
// A boat that it has in sight on the surface close by comes under fire from its guns
function atBoats(g, q) {
  if (g.time < WARSHIP.peace) return; const G = C.ciws;
  for (const s of g.subs.values()) {
    if (!s.alive || -s.y > WARSHIP.gun.awash || g.sameSide(s.id, q.cid) || Math.hypot(s.x - q.x, s.z - q.z) > G.sub || g.contact(q.cid, s.id).level !== 2) continue; const p = { id: 0, x: s.x, y: Math.max(1, s.y + 6), z: s.z }, n = gunFor(q, p); if (n === undefined || g.terrain.lineBlocked(q.x, 15, q.z, s.x, 6, s.z)) continue;
    const w = burstAt(g, q, n, p, { st: 1 }); g.strike(s, G.bite * w * (0.6 + 0.8 * g.random()), q.cid, 'gun', 0);
  }
}
