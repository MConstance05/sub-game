// The rules of the naval port, on the host: one dock, first come first served, open to every boat. Afloat it is filled up again, in the drained dock its hull comes back to whole.
// It is handed to the match with the rules of damage (src/sim/boatrules.js). What moves here moves by time alone, so that a page can draw it from the state and the level of the water
import { clamp, SUB, wrapAngle } from '../../sim/constants.js';
import { boatOf } from '../../boats/index.js';
import { setPort } from '../../sim/boatrules.js';
import { sitesOf, toPort, toWorld } from './site.js';
import { refit, ROOMIDS, yardmend } from '../damage/rules.js';
import { doneOf, finish, hatchFor, lacks, slotFor, yardTime, yardWork } from './work.js';
import { arm, armsSeen, defend, felt, fly, PORT } from './defence.js';
import { captain as sail } from './captain.js';
import { P, STATE } from './numbers.js';

const D = P.dock, r1 = (v) => Math.round(v * 10) / 10 + 0, r2 = (v) => Math.round(v * 100) / 100 + 0, ease = (t) => t * t * (3 - 2 * t), towards = (v, to, by) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));
const say = (g, s, ev) => g.emit({ e: 'port', ...ev }, [s.id]), alive = (g, p) => { const s = g.subs.get(p.who); return s?.alive ? s : null; }, to = (p, st) => { p.st = st; p.t = 0; };
const LOCKED = new Set(['closing', 'draining', 'inspect', 'repair', 'filling']), DRY = new Set(['draining', 'inspect', 'repair', 'filling']), INSIDE = new Set(['afloat', 'closing', 'draining', 'inspect', 'repair', 'filling', 'opening']);
/** Gives a match its ports, if its ground has any. `g.port` is the first of them, and says that there are some */
export function found(g) { g.ports = sitesOf(g.terrain).map((at, i) => ({ i, at, st: 'open', t: 0, level: 0, who: null, next: null, nextT: 0, want: false, work: null, p: 0, cargo: [null, null], mend: 0, arms: arm(at), foes: new Map(), tried: new Map() })); g.port = g.ports[0] ?? null; }
/** The port that has this boat in hand, or else the one whose gate is nearest to it */
export const portFor = (g, s) => { let best = null, least = Infinity; for (const p of g.ports ?? []) { if (p.who === s.id) return p; const w = toWorld(p.at, P.wait, 0), d = Math.hypot(w.x - s.x, w.z - s.z); if (d < least) { least = d; best = p; } } return best; };
const holder = (g, s) => (s.berth ? (g.ports ?? []).find((p) => p.who === s.id) : null) ?? null;
export const restY = (s, level) => Math.max(level - SUB.surfaceDepth, D.floor + D.block + boatOf(s).hull.radius);
const gateShut = (p) => (p.st === 'closing' ? p.t / P.gate : p.st === 'opening' ? 1 - p.t / (p.quick ? P.hurry : P.opens) : LOCKED.has(p.st) ? 1 : 0);
export { gateShut };

/** Seconds until the dock is free again, as far as anybody can tell */
export function busyFor(g, p) {
  const s = alive(g, p), T = s && p.want ? (p.total ?? yardTime(s)) : 0, rest = { lining: 60, entering: 45, afloat: 30, closing: P.gate, draining: P.drain, inspect: P.inspect, repair: T, filling: P.fill, opening: P.opens, leaving: 45, clear: P.clear }, order = Object.keys(rest), from = order.indexOf(p.st); if (from < 0) return 0;
  const way = p.want || LOCKED.has(p.st) ? order.slice(from, -1) : order.slice(from, -1).filter((k) => !DRY.has(k) && k !== 'closing' && k !== 'opening'); return Math.max(0, Math.round((p.st === 'clear' ? rest.clear : way.reduce((m, k) => m + rest[k], 0)) - (p.st === 'repair' ? p.p * T : p.t)));
}

/** An order of the captain: `do` is ask, repair, stop (the repair, the boat goes on being looked after) or leave. Returns null, or why not */
export function order(g, s, m) {
  const p = portFor(g, s); if (!p) return 'there is no port on this map'; const mine = p.who === s.id;
  if (m.do === 'ask') {
    if (mine) return null; const w = toWorld(p.at, P.wait, 0), d = Math.hypot(s.x - w.x, s.z - w.z);
    if (d > P.ask) return 'too far from the port'; if (p.who !== null || p.st !== 'open') { p.next ??= s.id; return `the dock is taken, about ${Math.ceil(busyFor(g, p) / 10) * 10} seconds`; } if (p.next !== null && p.next !== s.id && p.nextT > 0) return 'another boat is waiting for the dock';
    if (-s.y > P.deepest) return 'come up first'; if (Math.abs(s.v) > P.fastest) return 'slow down first'; if ([...g.subs.values()].some((o) => o !== s && o.alive && Math.hypot(o.x - p.at.x, o.z - p.at.z) < 150)) return 'another boat is in the way';
    Object.assign(p, { who: s.id, next: null, want: !!m.repair, quick: false, work: null, total: null, p: 0, cargo: [null, null], rig: null, mend: 0 }); s.quietOn = false; s.arrayOn = false; s.plunging = false; s.berth = true; to(p, 'lining'); say(g, s, { st: 'lining' }); return null;
  }
  if (!mine) return 'the boat is not in the port';
  if (m.do === 'repair') { if (!needsYard(s)) return 'the hull is whole'; p.want = true; return null; }
  if (m.do === 'stop') { p.want = false; if (p.st === 'repair') p.stop = true; return null; }
  if (m.do === 'leave') { p.want = false; if (p.st === 'lining') free(g, p); else if (p.st === 'entering') to(p, 'leaving'); else if (p.st === 'afloat') p.cast ??= P.cast; else if (p.st === 'closing') { const shut = p.t / P.gate; p.quick = false; to(p, 'opening'); p.t = (1 - shut) * P.opens; } else if (DRY.has(p.st)) { if (p.st !== 'filling' || !p.quick) { p.quick = true; p.from = p.level; to(p, 'filling'); } } return null; }
  return 'no such order';
}
const needsYard = (s) => s.hull < SUB.hull || s.scars.length > 0 || s.dents.length > 0 || (s.dmg && (s.dmg.holes.length > 0 || s.dmg.folded.size > 0 || ROOMIDS.some((r) => s.dmg.strength[r] < 100)));
function free(g, p) { const s = g.subs.get(p.who); if (s) { s.berth = false; s.sea = 0; s.orderY = -SUB.surfaceDepth; s.thr = 2; s.rudCmd = 0; if (s.alive) say(g, s, { st: 'open' }); } p.who = null; p.cast = null; p.nextT = P.first; to(p, 'open'); }

// The two gangs: the crane with the large missiles, and people with everything small
function load(g, p, s, dt) {
  const list = lacks(g, s), pace = p.st === 'afloat' ? 1 : P.inDry;
  for (const i of [0, 1]) { let c = p.cargo[i]; if (!c) { const q = list.filter((o) => o.big === !i).sort((a, b) => b.n - a.n)[0]; if (!q) continue; const far = q.k === 'm' || q.k === 'h'; c = p.cargo[i] = { k: q.k, t: i || p.rig === far ? 0 : -P.rig * pace, ...(!i && { n: slotFor(s, q.k) }) }; if (!i) p.rig = far; } c.t += dt * pace; const part = c.t / P.load[c.k]; if (!i && part > 0) hatchFor(s, c, part < 0.9); if (part < 1) continue; const q = list.find((o) => o.k === c.k); if (q) { const place = q.put(); say(g, s, { got: c.k, ...(place && { place }) }); } p.cargo[i] = null; }
  p.mend += dt; if (p.mend >= P.mend) { p.mend = 0; yardmend(g, s); } return list.length > 0;
}
function yard(g, p, s, dt) {
  if (!p.work) { p.work = yardWork(s); p.total = yardTime(s); p.h0 = s.hull; p.s0 = s.dmg && { ...s.dmg.strength }; p.ready = new Set(); p.p = 0; }
  p.p = Math.min(1, p.p + dt / p.total); s.hull = Math.max(s.hull, p.h0 + (SUB.hull - p.h0) * p.p); if (s.dmg) for (const r of ROOMIDS) s.dmg.strength[r] = Math.max(s.dmg.strength[r], p.s0[r] + (100 - p.s0[r]) * p.p);
  p.work.forEach((o, i) => { if (!p.ready.has(i) && doneOf(i, p.work.length, p.p) >= 1) { p.ready.add(i); finish(s, o); say(g, s, { made: i }); } });
  if (p.p >= 1) { s.hull = SUB.hull; s.scars = []; s.dents = []; if (s.dmg) { Object.assign(s.dmg, { holes: [], strength: Object.fromEntries(ROOMIDS.map((r) => [r, 100])) }); s.dmg.folded.clear(); s.dmg.gone.clear(); for (const o of s.dmg.doors.values()) if (o.st !== 'open' && o.st !== 'moving') Object.assign(o, { st: 'shut', t: 0, by: null }); if (P.people) for (const t of s.dmg.teams) if (t.lost) Object.assign(t, { lost: false, job: null, stage: 0, way: null }); } p.want = false; }
  if (s.dmg) refit(g, s);
}

/** One step of the ports, before the boats move */
export function step(g, dt) { for (const p of g.ports) turn(g, p, dt); }
function turn(g, p, dt) {
  defend(g, p, dt); p.t += dt; if (p.st === 'open') { if (p.next !== null && (p.nextT = Math.max(0, p.nextT - dt)) === 0) p.next = null; return; }
  const s = alive(g, p); if (!s && p.st !== 'clear') { const gone = g.subs.get(p.who); if (gone) { gone.berth = false; gone.sea = 0; } p.from = p.level; p.who = null; p.cargo = [null, null]; p.cast = null; to(p, 'clear'); }
  if (p.st === 'clear') { p.level = p.from * (1 - ease(Math.min(1, p.t / P.fill))); if (p.t >= P.clear) { p.level = 0; p.nextT = P.first; to(p, 'open'); } return; }
  guard(g, p, s, dt); const was = p.st;
  if (p.st === 'afloat') { const busy = load(g, p, s, dt); if (p.cast != null) { if ((p.cast -= dt) <= 0) { p.cast = null; to(p, 'leaving'); } } else if (p.want) to(p, 'closing'); else { p.rest = busy || s.dmg?.health.size && [...s.dmg.health.values()].some((h) => h > 0 && h < 100) ? 0 : (p.rest ?? 0) + dt; if (p.rest > P.idle) { p.rest = 0; to(p, 'leaving'); } } }
  else if (p.st === 'closing') { if (p.t >= P.gate) to(p, 'draining'); }
  else if (p.st === 'draining') { p.level = D.floor * ease(Math.min(1, p.t / P.drain)); if (p.t >= P.drain) to(p, 'inspect'); }
  else if (p.st === 'inspect') { if (p.t >= P.inspect) { p.work = null; p.stop = false; to(p, 'repair'); } }
  else if (p.st === 'repair') { load(g, p, s, dt); yard(g, p, s, dt); if (p.p >= 1 || p.stop) { p.stop = false; p.quick = false; p.from = p.level; to(p, 'filling'); } }
  else if (p.st === 'filling') { const T = p.quick ? P.quick : P.fill; p.level = p.from * (1 - ease(Math.min(1, p.t / T))); if (p.t >= T) { p.level = 0; to(p, 'opening'); } }
  else if (p.st === 'opening') { if (p.t >= (p.quick ? P.hurry : P.opens)) to(p, p.quick || !lacks(g, s).length ? 'leaving' : 'afloat'); }
  if (s.dmg && p.level < -6) for (const r of ROOMIDS) if (s.dmg.water[r] > 0) s.dmg.water[r] = Math.max(0, s.dmg.water[r] - 60 * dt); // what stood in the rooms runs out with the dock
  s.sea = p.level; if (p.st !== was) { say(g, s, { st: p.st }); if (p.st !== 'afloat' && p.st !== 'repair' && p.cargo[0]) { hatchFor(s, p.cargo[0], false); p.cargo[0] = null; } } // the crane leaves off: its hatch shuts
}

// What the port does for the boat in its dock: it hears who comes near
function guard(g, p, s, dt) {
  if (!INSIDE.has(p.st)) return; const q = p.at; p.hear = (p.hear ?? 0) - dt; if (p.hear <= 0) { p.hear = 1; const near = (o) => Math.hypot(o.x - q.x, o.z - q.z) < P.warn; for (const o of g.subs.values()) if (o !== s && o.alive && near(o)) g.reveal(s.id, o.id, 1.5); if (g.torpedoes.some((t) => !t.dead && t.owner !== s.id && near(t)) && !(p.warned > g.time)) { p.warned = g.time + 15; say(g, s, { warn: 'torpedo' }); } }
}

/** Moves the boat that the port has in hand. True when it did */
export function tow(g, s, dt) {
  const p = holder(g, s); if (!p) return false; const q = p.at, [u, v] = toPort(q, s.x, s.z), x = s.x, z = s.z; let nu = u, nv = v, hdg = s.hdg;
  if (p.st === 'lining') { const d = Math.hypot(P.wait - u, v), k = d > 0.01 ? Math.min(1, (Math.min(P.tug, 0.6 + d * 0.15) * dt) / d) : 0; nu += (P.wait - u) * k; nv -= v * k; const off = wrapAngle(q.hdg - hdg); hdg = wrapAngle(hdg + clamp(off, -P.turn * dt, P.turn * dt)); if (d < 1 && Math.abs(off) < 0.01) { to(p, 'entering'); say(g, s, { st: 'entering' }); } }
  else if (p.st === 'entering' || p.st === 'leaving') { const end = p.st === 'entering' ? 0 : P.wait, d = Math.abs(end - u); nu = towards(u, end, Math.min(P.astern, 0.4 + d * 0.12) * dt); nv = towards(v, 0, 0.5 * dt); hdg = wrapAngle(hdg + clamp(wrapAngle(q.hdg - hdg), -P.turn * dt, P.turn * dt)); if (d < 0.05 || (end && u > end - 15)) { if (end) { free(g, p); return true; } p.rest = 0; to(p, 'afloat'); say(g, s, { st: 'afloat' }); } }
  else { nu = towards(u, 0, 0.2 * dt); nv = towards(v, 0, 0.2 * dt); hdg = q.hdg; }
  const at = toWorld(q, nu, nv), y = restY(s, p.level); s.x = at.x; s.z = at.z; s.hdg = hdg; const was = s.y; s.y = towards(s.y, y, Math.max(P.rise, Math.abs(y - s.y)) * dt); s.vy = (s.y - was) / dt; s.v = ((s.x - x) * Math.sin(hdg) - (s.z - z) * Math.cos(hdg)) / dt; s.yaw = s.rud = 0; s.leap = 0;
  const firm = s.y > p.level - SUB.surfaceDepth + 0.3 ? 1 : 0.5; s.pitch += (firm === 1 ? 0 : (s.fit?.trim ?? 0) * 0.3) * dt - s.pitch * Math.min(1, dt * firm); s.roll += (firm === 1 ? 0 : (s.fit?.list ?? 0) * 0.3) * dt - s.roll * Math.min(1, dt * firm); s.orderY = -SUB.surfaceDepth; s.noise = 0.25; s.cav = false; return true;
}
/** What a captain can't do while the port has the boat */
const SHUT = new Set(['torpedo', 'missile', 'hyper', 'icbm', 'hatch', 'plan', 'rockets', 'decoy', 'mine', 'quiet', 'array', 'blow', 'plunge', 'scan']);
export const holds = (s, a) => s.berth === true && SHUT.has(a);
/** Is this point inside one of the port's walls, or its shut gate? */
export const wall = (g, x, y, z) => y <= D.top && g.ports.some((p) => inWall(p, x, y, z));
function inWall(p, x, y, z) {
  if ( Math.abs(x - p.at.x) > 200 || Math.abs(z - p.at.z) > 200) return false; const [u, v] = toPort(p.at, x, z), w = Math.abs(v);
  if (u < -D.half - D.wall || u > D.half + D.gate || w > D.wide + D.wall) return false; if (w > D.wide) return u < D.half + D.gate; return u < -D.half || (u > D.half && gateShut(p) > 0.5) || y < D.floor;
}
/** Nobody can be hurt or aimed at in the dock, from the moment it is moored until it is towed out again */
export const shelters = (g, s) => P.safe && INSIDE.has(holder(g, s)?.st);

/** What everybody is told: the state, how high the water stands in the dock (l), how far the gate is shut (g), and the boat in it what is being done to it */
export function seen(g, id) {
  const p = g.ports.find((q) => q.who === id), s = p && g.subs.get(id);
  return { po: g.ports.map((q) => ({ s: STATE.indexOf(q.st), l: r2(q.level), g: r2(gateShut(q)), a: armsSeen(q) })), ...(s ? { pd: { i: p.i, w: p.want ? 1 : 0, left: busyFor(g, p), ...(p.cargo.some(Boolean) && { c: p.cargo.map((c) => (c ? [c.k, r2(clamp(c.t / P.load[c.k], 0, 1)), ...(c.n >= 0 ? [c.n] : [])] : 0)) }), ...(p.st === 'repair' && p.work && { p: r2(p.p), y: p.work.map((o, i) => [r1(o.z), r2(o.a), r1(o.size), r2(doneOf(i, p.work.length, p.p))]) }) } } : { pd: null }) };
}
/** For pictures and trials: the boat at once in the dock, in this state, so many seconds into it */
export function moorNow(g, s, { st = 'afloat', t = 0, repair = false, used = false, no = 0 }) { const p = g.ports[no] ?? g.port; for (const q of g.ports) if (q !== p && q.who === s.id) { q.who = null; q.level = 0; to(q, 'open'); } if (used) { for (const q of s.silos) q.full = false; s.icbms = s.deeps = 0; for (const q of s.hatches) q.full = false; s.missiles = s.hypers = 0; g.loadout = { ...g.loadout, icbm: 8, deep: 8, missile: 8, hyper: 4 }; s.allMissiles = 8; s.allHypers = 4; } Object.assign(p, { who: s.id, want: repair, work: null, total: null, p: 0, cargo: [null, null], quick: false, from: D.floor, cast: null, rest: 0, level: ['inspect', 'repair', 'filling'].includes(st) ? D.floor : 0 }); s.berth = true; to(p, st); p.t = t; const w = toWorld(p.at, st === 'lining' ? P.wait + 120 : st === 'entering' ? P.wait : 0, 0); Object.assign(s, { x: w.x, z: w.z, y: restY(s, p.level), hdg: p.at.hdg, v: 0, vy: 0, pitch: 0, roll: 0, rud: 0 }); }
const blast = (g, ev) => { for (const p of g.ports) felt(g, p, ev); };
setPort({ found, step, tow, order, holds, wall, shelters, seen, fly, blast, captain: (g, s, dt) => sail(g, s, dt, order), PORT });
