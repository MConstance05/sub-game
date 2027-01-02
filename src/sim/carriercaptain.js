// The computer in command of a carrier. It only writes orders: q.order for the ship, the job of each aircraft in q.wing, and which escort does what
// (escort.js). Everything it goes by is what the ship, its escorts, its aircraft and submarines on its side have found out (`picture`), and it forgets.
//
// A job is { no, kind, x, z, r, load, target }: fly round x, z this wide, go for `target` first, with this loadout if it is a jet. The place moves along in
// the same job; a new job has a new `no`. A job for an aircraft on deck sends it up, and none, or 'home', brings it back. It can change at any time.
import { sheltered } from './boatrules.js';
import { CARRIER, COMMAND, HELI, WORLD, clamp, wrapAngle, bearingTo } from './constants.js';
import { linked } from './air.js';
import { works } from './shipparts.js';
import { escortsOf, screen } from './escort.js';

const M = COMMAND, gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), most = (l, f) => l.reduce((a, o) => (f(o) > f(a ?? o) || a === undefined ? o : a), undefined);
export const skillOf = (q) => M.skills[q.skill] ?? M.skills.usual;

export function carrierCaptain(g, q, dt = 0.25) {
  const m = (q.mind ??= newMind(g, q));
  if ((m.look -= dt) <= 0) { m.look += 1; picture(g, q, m); share(g, q, m); screen(g, q, threats(g, q, m), skillOf(q)); assign(g, q, m); }
  steerShip(g, q, m);
}

// ---- what it knows ------------------------------------------------------------------
// subs: where each submarine was last placed. marks: places where something was noticed, but not whom. air, ships: what is up there and what sails there. sea: when each piece of the map was last looked over
function newMind(g, q) {
  const R = WORLD.battleRadius, step = Math.max(380, R * 0.34), sea = [];
  for (let i = -4; i <= 4; i++) for (let k = -4; k <= 4; k++) { const x = (i + (k % 2) / 2) * step, z = k * step * 0.87; if (Math.hypot(x, z) < R * 0.92 && g.terrain.heightAt(x, z) < 5) sea.push({ x, z, r: step * 0.6, seen: g.time - 40 - g.random() * 80 }); }
  return { look: 0.5, subs: new Map(), marks: [], air: [], ships: [], sea, areas: [], links: new Map(), up: -99, no: 0, hot: [], nukeAt: 0, zig: 1, zigAt: 0, group: q.group };
}
// What one of them knows by itself, and not because it was told a moment ago
const own = (g, m, id, k, c) => !!c?.heard && g.time - c.heard.at < 3 && (c.level === 2 ? c.until > (m.links.get(`${id}|${k}`) ?? -1) + 0.01 : c.solved > M.solved);
const friends = (g, q) => [...g.subs.values()].filter((s) => s.alive && g.sameSide(s.id, q.cid) && linked(g, s.id)); // submarines on its side that it can talk to
const eyes = (g, q) => [q.cid, ...escortsOf(g, q).map((e) => e.cid), ...friends(g, q).map((s) => s.id)];
const flyers = (g, q) => q.wing.filter((w) => w.at === 'air' && w.craft && w.craft.state !== 'fall' && !w.craft.dead);

function picture(g, q, m) {
  for (const s of g.subs.values()) {
    if (g.sameSide(s.id, q.cid)) continue; if (!s.alive || sheltered(g, s)) { m.subs.delete(s.id); continue; }
    let best = null; for (const id of eyes(g, q)) { const c = g.contacts.get(id)?.get(s.id); if (own(g, m, id, s.id, c) && (!best || c.level > best.level || (c.level === best.level && c.solved > best.solved))) best = c; }
    const old = m.subs.get(s.id); if (!best) { if (old && g.time - old.at > M.forget) m.subs.delete(s.id); continue; }
    const h = best.heard, sure = best.level === 2; m.subs.set(s.id, { id: s.id, s, x: h.x, z: h.z, y: sure ? h.y : old?.y ?? null, vx: h.vx ?? 0, vz: h.vz ?? 0, at: h.at, sure, first: old && g.time - old.at < 40 ? old.first : g.time });
  }
  // Something noticed: a missile leaving the sea, or a torpedo that has to come from somewhere
  for (const d of [...(q.marks ?? []), ...(q.datum ? [q.datum] : [])]) { const o = m.marks.find((k) => gap(k, d) < 350); if (o) { if (d.at > o.at) Object.assign(o, d); } else m.marks.push({ ...d, first: g.time, no: ++m.no }); } q.marks = []; q.datum = null;
  m.marks = m.marks.filter((k) => g.time - k.at < M.forget * 0.6 && ![...m.subs.values()].some((s) => s.at > k.at - 5 && gap(s, k) < 500)).slice(-5);
  // Where it has lost an aircraft it doesn't send the next one straight away
  for (const w of q.wing) if (w.at === 'air' && w.craft) w.last = { x: w.craft.x, z: w.craft.z }; else { if (w.at === 'lost' && w.last) m.hot.push({ ...w.last, at: g.time }); w.last = null; } m.hot = m.hot.filter((h) => g.time - h.at < M.wary[1]);
  const eye = works(q, 'radar'), group = [q, ...escortsOf(g, q)], radar = (o, range) => group.some((p) => gap(p, o) < range * (p === q ? eye : 0.8 * works(p, 'radar')) && !g.terrain.lineBlocked(p.x, 45, p.z, o.x, o.y, o.z)) || flyers(g, q).some((w) => w.kind === 'jet' && gap(w.craft, o) < 1300);
  m.air = g.aircraft.filter((o) => o.state !== 'fall' && !o.dead && !g.sameSide(o.owner, q.cid) && radar(o, o.kind === 'jet' ? M.stealth : M.radar));
  for (const o of g.traffic) if (o.war && !o.lost && !g.sameSide(o.cid, q.cid) && radar({ x: o.x, y: 25, z: o.z }, CARRIER.mast)) { const k = m.ships.find((p) => p.o === o); if (k) Object.assign(k, { x: o.x, z: o.z, at: g.time }); else m.ships.push({ o, x: o.x, z: o.z, at: g.time, first: g.time }); }
  m.ships = m.ships.filter((k) => !k.o.lost && g.time - k.at < 180);
  for (const [list, far] of [[group, M.sees.ship], [flyers(g, q).filter((w) => w.kind === 'jet').map((w) => w.craft), M.sees.jet], [flyers(g, q).filter((w) => w.kind === 'heli').map((w) => w.craft), M.sees.heli]]) for (const p of list) for (const c of m.sea) if (gap(p, c) < far) c.seen = g.time;
}
// Over the radio everybody in the group, and submarines on its side that can listen, see what one of them sees
function share(g, q, m) {
  if (!skillOf(q).share) return; const all = eyes(g, q);
  for (const p of m.subs.values()) if (p.sure && g.time - p.at < 1.5) for (const id of all) { const c = g.contacts.get(id)?.get(p.id); if (own(g, m, id, p.id, c) && c.level === 2) continue; m.links.set(`${id}|${p.id}`, Math.max(c?.until ?? -1, g.time + 1.2)); g.reveal(id, p.id, 1.2); }
}
// Submarines that matter to the ship, the nearest first. It takes a moment to act on a new one
function threats(g, q, m) {
  const slow = skillOf(q).react; return [...m.subs.values(), ...m.marks].filter((t) => g.time - t.first >= slow && g.time - t.at < 90).sort((a, b) => gap(a, q) - gap(b, q));
}

// ---- the ship -------------------------------------------------------------------------
// How long the ship can go before it meets land, the edge or another ship, if it turns to heading `h` now: so long a hull has to be followed round its bend. Its own escorts keep clear by themselves
export function clearFor(g, q, h, v) {
  const L = CARRIER.length / 2, low = -CARRIER.draught - CARRIER.room, dt = 5, all = 80, others = g.traffic.filter((o) => o !== q && o.kind === 'ship' && o.escorts !== q && o.y > -20 && gap(o, q) < 2200); let { x, z, hdg } = q; const s = Math.max(q.v, v);
  for (let t = dt; t <= all; t += dt) {
    const w = CARRIER.turn * clamp(s / 8, 0.35, 1) * dt * 0.9 * (t < 10 ? 0.6 : 1); hdg = wrapAngle(hdg + clamp(wrapAngle(h - hdg), -w, w)); const sn = Math.sin(hdg), c = Math.cos(hdg); x += sn * s * dt; z -= c * s * dt;
    if (Math.hypot(x + sn * L, z - c * L) > WORLD.battleRadius) return t;
    for (const [f, o] of [[L + 60, 0], [L, 55], [L, -55], [0, 45], [0, -45], [-L, 45], [-L, -45]]) if (g.terrain.heightAt(x + sn * f + c * o, z - c * f + sn * o) > low) return t;
    for (const o of others) if (Math.hypot(o.x + Math.sin(o.hdg) * o.v * t - x, o.z - Math.cos(o.hdg) * o.v * t - z) < L + 110 + (o.cls ? 110 : 0)) return t;
  }
  return Infinity;
}
// Sets the course nearest to `a` that is free all the way, or else the one that is free for longest, and gives back for how long
function setCourse(g, q, a, v) {
  let best = a, long = -1; for (let k = 0; k < 24; k++) { const b = wrapAngle(a + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.27), t = clearFor(g, q, b, v); if (t > long) { long = t; best = b; } if (t === Infinity) break; }
  q.course = best; return long;
}
const brake = (v, long) => (long < 8 ? 0 : Math.min(v, long * CARRIER.accel * 1.4)); // slow enough to stop in the water that is left, and turn there
const free = (g, q, v) => clearFor(g, q, q.course, v) > 40;
const LANDS = ['home', 'final', 'wave', 'land']; // what an aircraft does that is coming back
function steerShip(g, q, m) {
  const wet = q.holds.reduce((a, h) => a + h, 0), slow = wet > 1.2 ? M.limp : 99, go = (a, v) => { const long = setCourse(g, q, a, v); q.order = { hdg: q.course, v: brake(Math.min(v, slow), long) }; };
  const t = g.torpedoes.filter((o) => !o.dead && !g.sameSide(o.owner, q.cid) && gap(o, q) < M.torpedo && (o.ship === q || Math.abs(wrapAngle(bearingTo(o.x, o.z, q.x, q.z) - o.hdg)) < 0.4)).sort((a, b) => gap(a, q) - gap(b, q))[0];
  if (t) { // it shows its stern and runs. So long a ship turns slowly, so it picks a side and stays with it
    if (!(q.fled > g.time) || !free(g, q, CARRIER.dash)) { go(bearingTo(t.x, t.z, q.x, q.z), CARRIER.dash); q.fled = g.time + 6; if (![...m.subs.values(), ...m.marks].some((k) => g.time - k.at < 30)) (q.marks ??= []).push({ x: t.x - Math.sin(t.hdg) * 500, z: t.z + Math.cos(t.hdg) * 500, at: g.time }); }
    m.goal = null; return;
  }
  if (q.fled > g.time) { if (!free(g, q, CARRIER.dash)) go(q.course, CARRIER.dash); return; }
  const near = threats(g, q, m)[0], d = near ? gap(near, q) : Infinity, range = Math.min(M.near, WORLD.battleRadius * 0.65) * (q.hull < 50 ? 1.4 : 1);
  // Aircraft on their way down need a ship that doesn't turn. The longer they have waited, the nearer a submarine may be before the ship gives up its course for it
  const due = q.wing.some((w) => w.at === 'air' && LANDS.includes(w.craft?.state) && gap(w.craft, q) < 2500); if (!due) m.due = g.time; const long = g.time - m.due > 40;
  if (q.steady > g.time && d > (long ? 300 : Math.min(700, range * 0.6))) { const v = Math.min(Math.max(CARRIER.patrol, q.order.v), slow); if (!(clearFor(g, q, q.course, v) > (q.final?.state === 'final' ? 22 : 40))) go(q.course, v); return; } // somebody is about to land
  if (d < range) { // away from it, with a bend now and then so that nobody can aim far ahead of it
    m.goal = null; if (due && Math.abs(wrapAngle(q.course - bearingTo(near.x, near.z, q.x, q.z))) < (long ? 2.4 : 1.4) && free(g, q, M.convoy)) { q.order = { hdg: q.course, v: Math.min(M.convoy, slow) }; return; }
    if (g.time > m.zigAt) { m.zigAt = g.time + M.zig[0] * (0.7 + 0.6 * g.random()); m.zig = -m.zig; }
    const out = bearingTo(near.x, near.z, q.x, q.z), rim = Math.hypot(q.x, q.z) / WORLD.battleRadius, side = Math.sign(wrapAngle(bearingTo(q.x, q.z, 0, 0) - out)) || 1; // near the edge of the map it turns along it and not into it
    go(out + m.zig * M.zig[1] + side * clamp((rim - 0.6) * 3.5, 0, 1.3), M.convoy); return;
  }
  if (!m.goal || gap(m.goal, q) < 450 || (near && gap(near, m.goal) < range) || g.time > m.goal.until) m.goal = nextGoal(g, q, m, near, range);
  go(bearingTo(q.x, q.z, m.goal.x, m.goal.z), CARRIER.patrol);
}
// Somewhere in open, deep water that is not too near what it knows of, preferably without turning right round
function nextGoal(g, q, m, near, range) {
  const R = WORLD.battleRadius, known = [...m.subs.values(), ...m.marks, ...m.ships.map((k) => ({ ...k, at: g.time - 60 }))], deep = -CARRIER.draught - CARRIER.room; let best = null, high = -Infinity;
  for (let i = 0; i < 28; i++) {
    const a = g.random() * 6.283, d = Math.sqrt(g.random()) * R * 0.75, p = { x: Math.sin(a) * d, z: Math.cos(a) * d }; if ([0, 1, 2, 3, 4, 5, 6, 7].some((k) => g.terrain.heightAt(p.x + Math.sin(k * 0.785) * 230, p.z + Math.cos(k * 0.785) * 230) > deep)) continue;
    const far = gap(p, q), score = -Math.abs(wrapAngle(bearingTo(q.x, q.z, p.x, p.z) - q.hdg)) * 0.35 - Math.max(0, 700 - far) / 350 - known.reduce((s, k) => s + clamp(1 - gap(k, p) / range, 0, 1) * 2 * clamp(1 - (g.time - k.at) / M.forget, 0, 1), 0) + g.random() * 0.7;
    if (score > high) { high = score; best = p; }
  }
  return { ...(best ?? { x: 0, z: 0 }), until: g.time + 240 };
}

// ---- its aircraft ------------------------------------------------------------------------
const weapons = (w) => { const c = w.craft; return w.kind === 'jet' ? (c.main ?? 1) + (c.load === 'air' ? c.heat ?? 0 : 0) : (c.fish ?? 1) + (c.darts ?? 1); };
// Fuel, damage or nothing left to fire: time to go back
function spent(g, q, w) {
  const c = w.craft, [spare, pace] = M.fuel[w.kind]; if (!c) return false;
  return (c.left ?? 99) < spare + gap(c, q) / pace || (c.hp ?? 100) < M.hurt || weapons(w) <= 0;
}
const home = (m) => ({ no: ++m.no, kind: 'home', x: 0, z: 0, r: 0, load: null, target: null });
// The nearest place to p over which a helicopter can lower its sonar, and inside the battle area
function wetNear(g, p) {
  const k = Math.min(1, (WORLD.battleRadius * 0.96) / Math.max(1, Math.hypot(p.x, p.z))), x = p.x * k, z = p.z * k;
  for (let i = 0; i < 25; i++) { const a = i * 2.4, r = i * 22, o = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r }; if (g.terrain.heightAt(o.x, o.z) < -HELI.shallow - 5 && Math.hypot(o.x, o.z) < WORLD.battleRadius) return o; } return null;
}
const inside = (p) => { const k = Math.min(1, (WORLD.battleRadius * 0.96) / Math.max(1, Math.hypot(p.x, p.z))); return { x: p.x * k, z: p.z * k }; };

// Everything there is to do, and how much each is worth. jet and heli: how well either suits it, 0 not at all. for: how many at most. now: worth a launch out of turn
function wanted(g, q, m, S) {
  const out = [], add = (key, kind, p, o) => out.push({ key, kind, x: p.x, z: p.z, r: 600, pri: 50, jet: 0, heli: 0, for: 1, load: 'sdb', target: null, ...o }), small = Math.min(1, WORLD.battleRadius / 2600), slow = S.react, group = [q, ...escortsOf(g, q)];
  const axis = threats(g, q, m)[0], way = axis && gap(axis, q) < 2600 ? bearingTo(q.x, q.z, axis.x, axis.z) : q.hdg, ahead = (d) => ({ x: q.x + Math.sin(way) * d, z: q.z - Math.cos(way) * d });
  // Aircraft that come close to the group, or to the carrier's own helicopters
  const raid = m.air.filter((o) => gap(o, q) < 2600).sort((a, b) => gap(a, q) - gap(b, q)); if (raid.length) m.raid = g.time;
  for (const o of raid.slice(0, 3)) add(`air${o.id}`, 'strike', o, { pri: 92 - gap(o, q) / 150, jet: 1, load: 'air', target: o, r: 500, for: o.kind === 'jet' && S.pack > 1 ? 2 : 1, now: true });
  // Round the ship: a jet high up, less needed when the sky has been quiet for long, and a helicopter that listens on the side where something may be
  const quiet = g.time - (m.raid ?? -60) > 120; add('guard', 'guard', ahead(250), { pri: quiet ? 56 : 66, jet: 1, load: 'air', r: 700 * small, for: 1 }); add('screen', 'guard', ahead(750 * small), { pri: axis && gap(axis, q) < 1800 ? 64 : 48, heli: 1, r: 350 });
  // Submarines. Near the surface they are the jets' business, deep down the helicopters'. The older the news, the wider the search
  for (const p of [...m.subs.values(), ...m.marks]) {
    const age = g.time - p.at, k = p.id ?? `mark${p.no}`; if (g.time - p.first < slow) continue; const t = Math.min(age, 30), at = { x: p.x + (p.vx ?? 0) * t, z: p.z + (p.vz ?? 0) * t }, up = p.y ?? -99, far = gap(at, q);
    if (age < M.strike && -up <= M.shallow) { add(`hit${k}`, 'strike', at, { pri: 86 - far / 400, jet: 1, heli: -up <= M.awash ? 0.9 : 0.6, load: -up <= M.awash && far > 1200 ? 'ship' : 'bomb', target: p.s, r: 450, for: S.pack, now: true }); continue; }
    add(`find${k}`, 'hunt', at, { pri: 82 - age * 0.22 - Math.max(0, far - 900) / 90, heli: far < M.far.heli ? 1 : 0, r: 180 + age * 5, for: age < 45 ? S.pack : 1, target: p.s ?? null, now: far < 1500 }); add(`over${k}`, 'hunt', at, { pri: 60 - age * 0.12, jet: 1, load: 'bomb', r: 500, target: p.s ?? null });
    const N = M.nuke; if (q.nukes && p.sure && age < 10 && -up <= N.deep && g.time > Math.max(N.from, m.nukeAt) && [...group, ...friends(g, q)].every((o) => gap(o, at) > N.clear)) { if (m.nukeOn === undefined || m.nukeOn.id !== p.id) m.nukeOn = { id: p.id, yes: g.random() < N.chance }; if (m.nukeOn.yes) add(`big${k}`, 'strike', at, { pri: 88, jet: 1, load: 'nuke', only: true, target: p.s, r: 450, now: true }); }
  }
  // Warships of the other side
  if (g.time > 60) for (const k of m.ships) if (g.time - k.first > slow * 3) add(`ship${k.o.id}`, 'strike', k, { pri: S.ships + (gap(k, q) < 2200 ? 8 : 0), jet: 1, load: 'ship', target: k.o, r: 700, for: S.pack });
  // Friends in trouble, or on to something: an escort far from the ship, another carrier's group, a submarine on its side
  for (const o of g.traffic) if (o.war && !o.lost && o !== q && g.sameSide(o.cid, q.cid) && (o.dodge > 0 || o.hunting || o.fled > g.time || o.hull < 60) && gap(o, q) > 500) add(`help${o.id}`, 'support', o, { pri: 57 + (o.dodge > 0 || o.fled > g.time ? 8 : 0), jet: 0.95, heli: gap(o, q) < M.far.heli ? 1 : 0, r: 500, load: 'bomb' });
  for (const s of friends(g, q)) if (s.hull < 60 || [...m.subs.values()].some((p) => gap(p, s) < 1300)) add(`help${s.id}`, 'support', s, { pri: 56, jet: 1, heli: gap(s, q) < M.far.heli ? 0.9 : 0, r: 600, load: 'bomb' });
  for (const a of m.areas) add(`area${a.no}`, a.kind, a, { pri: a.kind === 'recon' ? 51 : 50, jet: 1, heli: gap(a, q) < M.far.heli * 0.8 ? 0.8 : 0, r: a.kind === 'recon' ? 350 * small : 750 * small, load: a.load });
  return out;
}
// Areas to watch, all over the map and far from one another. Patrols stay a while, recon goes on as soon as a place has been looked over
function areas(g, q, m, n) {
  m.areas = m.areas.filter((a) => g.time < a.to && !(a.kind === 'recon' && a.at.seen > a.since + 1 && g.time > a.since + 12));
  if (m.areas.length > n) m.areas.length = n;
  while (m.areas.length < n && m.sea.length) {
    const kind = m.areas.filter((a) => a.kind === 'recon').length <= m.areas.filter((a) => a.kind === 'patrol').length && g.random() < 0.75 ? 'recon' : 'patrol', R = WORLD.battleRadius, last = kind === 'recon' && m.last;
    const warm = (c) => [...m.subs.values(), ...m.marks].reduce((s, p) => s + clamp(1 - gap(p, c) / (R * 0.4), 0, 1), 0);
    const at = most(m.sea.filter((c) => !m.areas.some((a) => a.at === c)).map((c) => ({ c, v: Math.min(1.6, (g.time - c.seen) / 90) + Math.min(0.8, warm(c)) - m.areas.reduce((s, a) => s + 1.6 * clamp(1 - gap(a, c) / (R * 0.75), 0, 1), 0) - (gap(c, q) < R * 0.3 ? 0.8 : 0) - (last ? gap(last, c) / (R * 2.5) : 0) + g.random() * 0.5 })), (o) => o.v)?.c; if (!at) return;
    const [a, b] = M.dwell; m.areas.push({ no: ++m.no, kind, at, x: at.x, z: at.z, since: g.time, to: g.time + (kind === 'recon' ? 60 : a + g.random() * (b - a)), load: ['bomb', 'ship', 'sdb'][m.no % 3] }); if (kind === 'recon') m.last = at;
  }
}
// How much it is worth to give this job to this aircraft now
function worth(g, q, m, w, t) {
  const c = w.craft; let v = t[w.kind]; if (!v || (t.only && c && c.load !== t.load)) return -1; if (w.kind === 'jet' && c) { const air = !!t.target && t.load === 'air'; if (c.load === 'nuke' && t.load !== 'nuke') v *= 0.8; if (air !== (c.load === 'air')) v *= air ? 0.8 : t.kind === 'strike' || t.kind === 'hunt' ? 0.45 : t.kind === 'guard' ? 1 : 0.9; if (t.kind === 'guard' && c.load !== 'air') v *= 0.85; }
  const same = w.task === t.key, far = gap(c ?? q, t) / (w.kind === 'jet' ? 220 : 110); const risk = m.hot.reduce((a, h) => a + M.wary[2] * clamp(1 - gap(h, t) / M.wary[0], 0, 1), 0); const flak = w.kind === 'heli' ? m.ships.reduce((a, k) => a + M.flak[1] * clamp((M.flak[0] - gap(k, t)) / 500, 0, 1), 0) : 0; // a helicopter doesn't live long near a warship
  return t.pri * v - flak - far - (gap(t, q) > 700 ? risk : 0) + (same ? M.stick : 0) + (!c && !same ? (w.at === 'hangar' ? -12 : -3) : 0);
}
function assign(g, q, m) {
  const S = skillOf(q), stop = q.noLaunch, whole = q.wing.filter((w) => w.at !== 'lost'); // from here on w.task is only this captain's note of which of its wishes the job came from
  for (const w of whole) { if (!w.job || w.job.kind === 'home') w.task = null; if (w.craft && w.job?.kind !== 'home' && spent(g, q, w)) { w.job = home(m); w.task = null; } }
  const away = (w) => w.at === 'air' || !!w.craft, going = (w) => w.job && w.job.kind !== 'home', idle = (w) => !away(w) && !going(w) && w.ready >= 1 && stop !== true && stop !== w.kind, use = whole.filter((w) => (going(w) && (away(w) || w.ready >= 1)) || idle(w));
  const jets = whole.filter((w) => w.kind === 'jet').length, helis = whole.length - jets; areas(g, q, m, use.length ? Math.max(1, Math.min(S.up[0], jets - (jets > 1 ? 1 : 0)) + (helis > 1 ? 1 : 0)) : 0);
  const tasks = wanted(g, q, m, S), pairs = [], took = new Map(), done = new Set(), up = { jet: use.filter((w) => w.kind === 'jet' && going(w)).length, heli: use.filter((w) => w.kind === 'heli' && going(w)).length }, spare = { jet: Math.min(S.up[0], jets - Math.floor(jets / 4)), heli: Math.min(S.up[1], helis) };
  for (const w of use) for (const t of tasks) { const v = worth(g, q, m, w, t); if (v > 0) pairs.push([v, w, t]); } pairs.sort((a, b) => b[0] - a[0]);
  for (const [v, w, t] of pairs) {
    if (done.has(w) || (took.get(t) ?? 0) >= t.for) continue; const fresh = idle(w);
    if (fresh) { if (v < 22 || g.time < m.up + (t.now ? S.gap / 3 : S.gap) || (up[w.kind] >= spare[w.kind] && !t.now) || g.time < 4) continue; }
    else if (w.task && w.task !== t.key && !t.now && g.time - w.since < M.least && tasks.some((o) => o.key === w.task)) continue; // it has only just been sent there
    const p = w.kind === 'heli' ? wetNear(g, t) : inside(t); if (!p) continue; done.add(w); took.set(t, (took.get(t) ?? 0) + 1);
    if (fresh) { m.up = g.time; up[w.kind]++; if (t.load === 'nuke') m.nukeAt = g.time + M.nuke.every; }
    if (w.task === t.key && w.job) { Object.assign(w.job, { x: p.x, z: p.z, r: t.r }); continue; }
    w.task = t.key; w.since = g.time; w.job = { no: ++m.no, kind: t.kind, x: p.x, z: p.z, r: t.r, load: w.kind === 'jet' ? loadFor(g, t) : null, target: t.target };
  }
  for (const w of use) if (!done.has(w) && going(w) && !tasks.some((t) => t.key === w.task)) { if (w.craft) { w.job = home(m); } else w.job = null; w.task = null; } // nothing left to do for it
}
const loadFor = (g, t) => (t.load === 'nuke' && !g.allowed('jetnuke') ? 'bomb' : t.load);
