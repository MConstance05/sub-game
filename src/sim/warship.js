// The destroyer. The computer sails it, and it plays by the same sonar rules as everyone else: it listens, works out from
// bearings where a sound comes from, pings when it is on to something, and can be fooled by quiet, by rock and by decoys. It is
// nobody's friend. It sends torpedoes through the air on rockets, drops them from its tubes close by, shells boats on
// the surface, and defends itself. It can be hit and sunk like the cargo ships (shipwreck.js).
import { portOf, sheltered } from './boatrules.js';
import { WARSHIP, HYPER, HELI, WORLD, TORPEDO, SIGHT, COVER, PING, clamp, wrapAngle, bearingTo } from './constants.js';
import { whole, shipAt, hitShip } from './shipwreck.js';
import { identify } from './traffic.js';
import { sendHawk } from './air.js';
import { jetsAt } from './jet.js';
import { guards, workGuards, workBaits } from './guards.js';
import { newParts, works } from './shipparts.js';
import { build } from './shipclass.js';
import { workCarriers, flyGuard } from './carrierguns.js';
import { flyDart } from './skypod.js';
import { mayHunt, giveWay, keepStation, covered, covers } from './escort.js';

const W = WARSHIP, r0 = Math.round, between = (g, [a, b]) => a + (b - a) * g.random();
export const warships = (g) => g.traffic.filter((q) => q.war && !q.cls && !q.lost); // destroyers. A carrier is a warship too, with a class of its own
export const isWar = (id) => String(id).startsWith(W.id);
// Where the wheels of its helicopter stand, on the pad at its stern
export const padOf = (q) => ({ x: q.x - Math.sin(q.hdg) * W.hawk.pad[0], y: q.y + W.hawk.pad[1], z: q.z + Math.cos(q.hdg) * W.hawk.pad[0] });
// The pad is torn up: nothing lands there until the crew has patched it, or ever if it is wrecked
export const padHit = (q) => works(q, 'pad') < 0.63;
// The weapons on the one on deck, as 3 x torpedoes + Hellfires. While it is reloaded they go on one after the other
function aboard(h) {
  const n = Math.floor(4 * (1 - h.wait / W.hawk.rearm)), F = HELI.torpedo.count, D = HELI.hellfire.count; if (h.wait <= 0) return 3 * F + D;
  return 3 * Math.max(h.fish ?? 0, Math.min(F, n)) + Math.max(h.darts ?? 0, Math.min(D, n - F), 0);
}
export const warship = (g) => warships(g)[0] ?? null;

function newWarship(g, cid, x, z, hdg) {
  return { id: g.nextId++, cid, kind: 'ship', war: true, x, y: 0, z, hdg, v: W.patrol, left: 1, noise: 0.6, known: new Set(), heard: new Map(), ...whole(), ...newParts(), course: hdg, rud: 0, goal: null, prey: null, aware: 0, lookIn: 0, pingIn: 8, rocketIn: 0, tubeIn: 0, gunIn: 0, gunAt: 0, rockets: W.rocket.count, cell: 0, datum: null, seen: new Set(), dodge: 0, ciws: [0, 0], shield: W.shield.count, ...guards(), hawk: { wait: 0, lost: false } };
}
// `by`: an escort starts near its place beside the carrier
export function addWarship(g, by = null) {
  for (let k = 0; k < 300; k++) { // out of everyone's way to begin with
    const a = g.random() * 6.283, d = by ? k * 2 : (0.25 + 0.6 * g.random()) * WORLD.battleRadius, x = Math.sin(a) * d + (by?.x ?? 0), z = -Math.cos(a) * d + (by?.z ?? 0);
    const far = Math.min(1e4, ...[...g.subs.values()].filter((s) => s.alive).map((s) => Math.hypot(s.x - x, s.z - z)));
    if (g.traffic.some((o) => o.kind === 'ship' && Math.hypot(o.x - x, o.z - z) < (!by ? 450 - k : o.cls ? 380 - k * 0.5 : 230)) || (by ? Math.hypot(x, z) > WORLD.battleRadius : far < (1700 - k * 4) * WORLD.apart)) continue;
    const cid = ['', 2, 3, 4, 5, 6, 7, 8, 9].map((n) => W.id + n).find((c) => !warships(g).some((o) => o.cid === c)); // each has its own ears and answers for its own weapons
    const q = newWarship(g, cid, x, z, by?.hdg ?? g.random() * 6.283 - 3.1416);
    if ([0, 80, 160].some((r) => [0, 1, 2, 3, 4, 5, 6, 7].some((n) => g.terrain.heightAt(x + Math.sin(n * 0.785) * r, z - Math.cos(n * 0.785) * r) > -W.draught - W.room))) continue;
    g.contacts.set(q.cid, new Map()); g.traffic.push(q); return q;
  }
  return null;
}

// ---- what it hears and sees -------------------------------------------------
const ears = (q) => ({ x: q.x, y: -5, z: q.z, hdg: q.hdg, v: q.v, quiet: 0, array: q.v < W.tow && works(q, 'stern') > 0.4 ? 1 : 0, sys: { sonar: q.hull < 40 || works(q, 'sonar') < 0.5 ? 1 : 0 } });
export function listen(g, q, dt) {
  const T = build(q), v = ears(q), far = 0.35 + 0.65 * works(q, 'radar');
  for (const s of g.subs.values()) {
    const c = g.contact(q.cid, s.id); if (!s.alive || g.sameSide(q.cid, s.id) || sheltered(g, s)) { c.level = c.solved = 0; c.heard = null; continue; }
    const d = Math.hypot(s.x - q.x, s.y - v.y, s.z - q.z), r = g.passiveRange(v, s) * (T.hears ?? 1), blocked = () => g.terrain.lineBlocked(q.x, v.y, q.z, s.x, s.y, s.z);
    const sight = (-s.y < W.gun.awash ? SIGHT.lookout.hull : g.mastUp(s) ? SIGHT.lookout.mast : 0) * far, near = g.sureOf(s);
    if ((d < sight && !g.terrain.lineBlocked(q.x, 14, q.z, s.x, 12, s.z)) || d < Math.min(near, COVER.close) || (d < near && !blocked())) c.until = Math.max(c.until, g.time + 2.5);
    if (c.until > g.time) { c.level = 2; c.solved = 1; c.heard = { x: s.x, y: s.y, z: s.z, vx: Math.sin(s.hdg) * s.v, vz: -Math.cos(s.hdg) * s.v, at: g.time }; } else if (d < r) g.workOut(v, c, s, d, r, dt); else c.level = c.solved = 0;
  }
  // A missile that leaves the sea shows roughly where a boat is
  for (const m of g.missiles) if (m.phase === 1 && !q.seen.has(m.id)) {
    q.seen.add(m.id); if (m.t < 1 && Math.hypot(m.x - q.x, m.z - q.z) < W.spots * far) hint(g, q, m.x + (g.random() - 0.5) * 120, m.z + (g.random() - 0.5) * 120);
  }
}
const hint = (g, q, x, z) => { q.datum = { x, z, at: g.time }; };
// A captain who pings tells the destroyer as well
export function warHears(g, s) {
  for (const q of g.traffic) {
    if (!q.war || q.lost || g.sameSide(q.cid, s.id)) continue; const d = Math.hypot(q.x - s.x, q.z - s.z); if (d < PING.range * 1.8 && !g.terrain.lineBlocked(s.x, s.y, s.z, q.x, -5, q.z)) g.delayed.push({ at: g.time + d / PING.soundSpeed, viewer: q.cid, target: s.id, hold: 9 });
  }
}
function ping(g, q) {
  const P = W.ping, to = [];
  for (const s of g.subs.values()) {
    if (!s.alive) continue; const d = Math.hypot(s.x - q.x, s.y + 5, s.z - q.z);
    if (d > P.range * 1.8 || g.terrain.lineBlocked(q.x, -5, q.z, s.x, s.y, s.z)) continue;
    to.push(s.id); identify(g, s.id, q); // nothing else sounds like that
    if (d < P.range * (g.acrossLayer({ y: -5 }, s) ? 0.75 : 1) * (1 - (1 - COVER.ping) * g.floorCover(s))) g.delayed.push({ at: g.time + (2 * d) / PING.soundSpeed, viewer: q.cid, target: s.id, hold: 7 });
  }
  if (to.length) g.emit({ e: 'warPing', x: r0(q.x), y: -6, z: r0(q.z) }, to);
}

// ---- where it goes ------------------------------------------------------------
const LOOK = { from: 90, to: 620, step: 65, side: 60 };
export const openWater = (g, q, a) => open(g, q, a);
function open(g, q, a) {
  const T = build(q), L = T.look ?? LOOK, most = Math.min(L.to, WORLD.battleRadius * 0.62), low = -T.draught - T.room, more = Math.max(0, T.length - 190) / 2;
  for (let f = L.from; f <= most; f += L.step) {
    const s = Math.sin(a), c = Math.cos(a), x = q.x + s * f, z = q.z - c * f; if (Math.hypot(x, z) > WORLD.battleRadius) return false;
    for (const w of [-L.side, 0, L.side]) if (g.terrain.heightAt(x + c * w, z + s * w) > low) return false;
    for (const o of g.traffic) if (o !== q && !(q.cls && o.escorts === q) && o.kind === 'ship' && o.y > -20 && Math.hypot(o.x + Math.sin(o.hdg) * o.v * f / 9 - x, o.z - Math.cos(o.hdg) * o.v * f / 9 - z) < 190 + more + Math.max(0, build(o).length - 190) / 2) return false;
  }
  return true;
}
export function steerFor(g, q, a) {
  for (let k = 0; k < 24; k++) { const b = wrapAngle(a + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.26); if (open(g, q, b)) { q.course = b; return; } }
  let low = Infinity; // hemmed in: towards the deepest water
  for (let k = 0; k < 20; k++) { const b = (k / 20) * 6.283 - 3.1416, h = Math.max(...[100, 180, 260, 340].map((f) => g.terrain.heightAt(q.x + Math.sin(b) * f, q.z - Math.cos(b) * f))) + Math.abs(wrapAngle(b - q.hdg)) * 8; if (h < low) { low = h; q.course = b; } }
}

// Whom it is after: the nearest boat whose place it has worked out
function choose(g, q) {
  let best = null, low = Infinity;
  for (const s of g.subs.values()) { const c = g.contact(q.cid, s.id); if (!s.alive || !c.heard || c.solved < 0.6 || g.time - c.heard.at > 6) continue; const d = Math.hypot(c.heard.x - q.x, c.heard.z - q.z) * (s.id === q.prey ? 0.7 : 1); if (d < low) { low = d; best = s.id; } }
  if (best) { q.prey = best; const h = g.contact(q.cid, best).heard; hint(g, q, h.x, h.z); }
  return best;
}

export function sailWarship(g, q, dt) {
  if (g.time < 0) return;
  q.hawk.wait = Math.max(0, q.hawk.wait - dt); if (!q.hawk.lost && padHit(q) && !g.aircraft.some((o) => o.home === q)) q.hawk.lost = true; // hit where it stands
  q.pad = q.hawk.lost || g.aircraft.some((o) => o.home === q) ? 0 : 1 + aboard(q.hawk); // it is standing there
  for (const k of ['rocketIn', 'tubeIn', 'gunIn', 'dodge']) q[k] = Math.max(0, q[k] - dt);
  if ((q.lookIn -= dt) <= 0) { q.lookIn += 0.25; listen(g, q, 0.25); think(g, q); }
  turnShip(q, clamp(wrapAngle(q.course - q.hdg) * 2.2, -1, 1), dt);
  const shoal = [90, 150, 210].some((f) => g.terrain.heightAt(q.x + Math.sin(q.hdg) * f, q.z - Math.cos(q.hdg) * f) > -W.draught - 5); // backs its engines
  const top = W.dash * Math.min(clamp(q.hull / 100 - 0.05, 0.15, 1), 0.3 + 0.7 * works(q, 'engines'), 0.6 + 0.2 * works(q, 'funnel1') + 0.2 * works(q, 'funnel2')), speed = shoal ? 0 : Math.min(top, q.hold ?? top, q.dodge > 0 ? W.dash : q.hunting ? W.hunt : q.escorts && !q.escorts.lost ? q.keep ?? W.patrol : W.patrol);
  q.v += clamp(speed - q.v, -W.accel * (shoal ? 3 : 1) * dt, W.accel * dt); q.noise = W.noise[0] + W.noise[1] * q.v;
}
// The rudder, and how it leans in a turn
function turnShip(q, want, dt) {
  q.rud += clamp(want - q.rud, -dt * 0.8, dt * 0.8);
  q.hdg = wrapAngle(q.hdg + q.rud * W.turn * (0.4 + 0.6 * works(q, 'stern')) * clamp(q.v / 7, 0.45, 1) * dt);
  if (!q.hits.length) q.roll += (-q.rud * 0.05 * (q.v / W.dash) - q.roll) * Math.min(1, dt);
}
function think(g, q) {
  const id = choose(g, q); q.aware = id ? Math.min(20, q.aware + 0.25 * (0.3 + 0.7 * works(q, 'bridge'))) : Math.max(0, q.aware - 0.1);
  const was = q.hunting; q.hunting = !!q.datum && g.time - q.datum.at < W.forget && mayHunt(g, q); if (q.hunting && !was) q.pingIn = Math.min(q.pingIn, 5);
  const inbound = g.torpedoes.find((t) => t.ship === q || (!t.dead && !isWar(t.owner) && Math.hypot(t.x - q.x, t.z - q.z) < 750 && Math.abs(wrapAngle(bearingTo(t.x, t.z, q.x, q.z) - t.hdg)) < 0.25));
  if (inbound && Math.hypot(inbound.x - q.x, inbound.z - q.z) < 1100 && !g.terrain.lineBlocked(q.x, -5, q.z, inbound.x, inbound.y, inbound.z)) {
    if (!q.hunting) hint(g, q, inbound.x - Math.sin(inbound.hdg) * 500, inbound.z + Math.cos(inbound.hdg) * 500); // it came from over there
    if (q.dodge <= 0) steerFor(g, q, inbound.hdg + (Math.sin(inbound.hdg - q.hdg) > 0 ? -0.35 : 0.35)); // turns its stern to it and runs
    q.dodge = 6;
  }
  if (q.dodge > 0) { if (!open(g, q, q.course)) steerFor(g, q, q.course); } else if (q.hunting) {
    const d = Math.hypot(q.datum.x - q.x, q.datum.z - q.z), b = bearingTo(q.x, q.z, q.datum.x, q.datum.z), old = g.time - q.datum.at;
    steerFor(g, q, old > 12 && d < 420 ? q.hdg + 0.7 : b + (d > 1000 ? 0.3 : d > 520 ? 0.75 : 1.8)); // closes in at an angle, then circles, and searches in circles once it has lost it
    if ((q.pingIn -= 0.25) <= 0) { q.pingIn = between(g, W.ping.every); ping(g, q); }
  } else if (q.escorts && !q.escorts.lost) { // in its place beside the carrier
    keepStation(g, q);
  } else {
    q.datum = null; q.prey = null;
    if (!q.goal || Math.hypot(q.goal.x - q.x, q.goal.z - q.z) < 350) { const a = g.random() * 6.283, d = Math.sqrt(g.random()) * (WORLD.battleRadius - 450); q.goal = { x: Math.sin(a) * d, z: Math.cos(a) * d }; }
    steerFor(g, q, bearingTo(q.x, q.z, q.goal.x, q.goal.z));
  }
  if (q.escorts) giveWay(g, q);
  if (q.hunting && g.time > W.peace && g.time - q.datum.at < 15) { const d = Math.hypot(q.datum.x - q.x, q.datum.z - q.z); if (d > W.hawk.near && d < W.hawk.far) sendHawk(g, q, q.datum); }
  fire(g, q, id);
}

// ---- weapons ------------------------------------------------------------------------
function fire(g, q, id) {
  const s = id && g.subs.get(id), c = s && g.contact(q.cid, id), h = c?.heard; if (!s?.alive || !h || g.time < W.peace) { q.aimed = false; return; }
  const d = Math.hypot(h.x - q.x, h.z - q.z), sure = c.level === 2;
  gun(g, q, s, sure, d);
  if (q.aware < W.react || c.solved < 1 || g.torpedoes.filter((t) => t.owner === q.cid).length + g.rockets.filter((r) => r.owner === q.cid).length >= W.torpedo.most) return;
  const o = { x: h.x, y: h.y, z: h.z, vx: h.vx ?? 0, vz: h.vz ?? 0, id, sure };
  if (d < W.tubes.far && q.tubeIn <= 0 && works(q, Math.sin(bearingTo(q.x, q.z, h.x, h.z) - q.hdg) > 0 ? 'tubes2' : 'tubes1')) overSide(g, q, o); else if (d > W.rocket.near && d < W.rocket.far && q.rocketIn <= 0 && q.rockets > 0 && cellsOf(q)) sendOver(g, q, o, d);
}
// Over the side, on whichever side the target is
function overSide(g, q, h) {
  const b = bearingTo(q.x, q.z, h.x, h.z), side = Math.sin(b - q.hdg) > 0 ? 1 : -1, out = W.beam / 2 + 6, x = q.x + Math.cos(q.hdg) * side * out - Math.sin(q.hdg) * 30, z = q.z + Math.sin(q.hdg) * side * out + Math.cos(q.hdg) * 30;
  q.tubeIn = W.tubes.reload / works(q, side > 0 ? 'tubes2' : 'tubes1'); drop(g, x, z, b, h, h.id, q.cid); g.emit({ e: 'warTube', i: q.id, sd: side }, g.hearing({ ...q, id: null }, 1800, false));
}
// The missile cells: most are forward, the rest on the hangar. It fires from the forward ones while they work, and more slowly the more of all of them is hurt
export function cellsOf(q) {
  const a = works(q, 'cells'), b = works(q, 'cells2'); if (!a && !b) return null;
  const at = a ? 40 : -49; return { rate: 0.7 * a + 0.3 * b, x: q.x + Math.sin(q.hdg) * at, y: a ? 9 : 14, z: q.z - Math.cos(q.hdg) * at, next: () => { q.cell = (q.cell + 5) % 24; return a ? q.cell : 48 + q.cell; } };
}
// A torpedo on a rocket, to where the target will be
function sendOver(g, q, h, d) {
  const R = W.rocket, T = 2 + d / R.speed, j = () => (g.random() - 0.5) * 2 * R.spread * (h.sure ? 0.6 : 1.4), from = cellsOf(q), x0 = from.x, z0 = from.z;
  const tx = h.x + h.vx * T + j(), tz = h.z + h.vz * T + j(); if (g.terrain.heightAt(tx, tz) > -25) return;
  q.rocketIn = (R.reload * (0.85 + 0.3 * g.random())) / Math.max(0.3, from.rate); q.rockets--; if (g.practice && !q.rockets) q.rockets = R.count;
  g.rockets.push({ id: g.nextId++, owner: q.cid, war: true, x: x0, y: from.y, z: z0, x0, z0, tx, tz, T, t: 0, f: 0, hdg: bearingTo(x0, z0, tx, tz), pitch: 1.5, prey: h.id, deep: h.y < -8 ? h.y : -40 });
  g.emit({ e: 'asroc', i: q.id, n: from.next(), x: r0(x0), y: from.y, z: r0(z0) }, g.hearing({ ...q, id: null }, 2600, false));
}
// A torpedo that comes down from above: from the destroyer, or under a parachute from a helicopter
export function drop(g, x, z, hdg, h, id, owner, kind = W.torpedo) {
  g.torpedoes.push({ id: g.nextId++, owner, x, y: -3, z, hdg, pitch: -0.5, v: 18, age: 0, run: TORPEDO.enableRun - 40, cmd: hdg, depthY: Math.min(-8, h.y ?? -40), lock: id, mine: null, ship: null, spot: 0, to: null, slope: null, target: null, decoy: null, pod: 0, fooledBy: new Set(), lost: 0, held: 0, wire: false, fast: false, lit: false, harm: kind.harm, until: kind.life });
  g.emit({ e: 'splash', x: r0(x), z: r0(z), s: 1 }); g.emit({ e: 'warDrop', x: r0(x), z: r0(z), ...(!isWar(owner) && { own: owner }) }, g.hearing({ x, y: -5, z }, 1800, false));
}
// The rocket that carries a torpedo: straight up out of its cell, over in an arc, and a splash where the torpedo comes down
export function flyTorpedo(g, r, dt) {
  r.t += dt; const k = Math.min(1, r.t / r.T), u = k * k * (0.35 + 0.65 * k) * 0.45 + k * 0.55 * k ** 0.35, d = Math.hypot(r.tx - r.x0, r.tz - r.z0), px = r.x, py = r.y, pz = r.z;
  r.x = r.x0 + (r.tx - r.x0) * u; r.z = r.z0 + (r.tz - r.z0) * u; r.y = Math.max(0, 9 * (1 - k) + (40 + d * 0.42) * Math.sin(Math.PI * k ** 0.62)); r.f = r.t < 3.2 ? 0 : 1;
  r.pitch = Math.atan2(r.y - py, Math.hypot(r.x - px, r.z - pz) || 1e-3);
  if (k < 1 && g.terrain.heightAt(r.x, r.z) <= r.y) return;
  r.dead = true; if (g.terrain.heightAt(r.x, r.z) > 0) { g.boom(r, 'land'); return; }
  const c = g.contacts.get(r.owner)?.get(r.prey), h = c?.heard && g.time - c.heard.at < 15 ? c.heard : { x: r.tx, y: r.deep, z: r.tz };
  drop(g, r.x, r.z, Math.hypot(h.x - r.x, h.z - r.z) > 40 ? bearingTo(r.x, r.z, h.x, h.z) : r.hdg, { y: r.deep }, r.prey, r.owner);
}
function gun(g, q, s, sure, d) {
  const G = W.gun, up = sure && -s.y <= G.awash && d < G.far && d > G.near; q.aimed = up; if (up) shoot(g, q, { x: s.x, z: s.z, vx: Math.sin(s.hdg) * s.v, vz: -Math.cos(s.hdg) * s.v });
}
// Turns the gun to a target, and fires as soon as it points there
function shoot(g, q, s) {
  const fit = works(q, 'gun'); if (!fit) return;
  const G = W.gun, d = Math.hypot(s.x - q.x, s.z - q.z), b = bearingTo(q.x, q.z, s.x, s.z), T = d / G.speed + 0.2, x = s.x + s.vx * T, z = s.z + s.vz * T; q.gunWant = wrapAngle(bearingTo(q.x, q.z, x, z) - q.hdg);
  if (q.gunIn > 0 || Math.abs(wrapAngle(q.gunWant - q.gunAt)) > 0.05 || Math.abs(q.gunWant) > 2.55 || d < G.near || d > G.far || g.terrain.lineBlocked(q.x, 14, q.z, s.x, 8, s.z)) return;
  q.gunIn = G.every / fit; const e = () => (g.random() + g.random() - 1) * d * G.spread * (3.2 - 1.6 * fit), m = [q.x + Math.sin(q.hdg) * 50 + Math.sin(b) * 9, q.z - Math.cos(q.hdg) * 50 - Math.cos(b) * 9];
  const o = { x: x + e(), z: z + e(), at: g.time + T, by: q.cid }; g.shells.push(o);
  g.emit({ e: 'gun', i: q.id, x: r0(m[0]), y: 11, z: r0(m[1]), tx: r0(o.x), tz: r0(o.z), t: Math.round(T * 100) / 100 });
}

// Two big missiles a round against ballistic ones. It keeps them for those that would reach it
function shield(g, q) {
  const S = W.shield, from = cellsOf(q); if (q.shield <= 0 || q.hull < 10 || !from) return;
  for (const m of g.missiles) {
    if (!m.big || m.sky || m.phase !== 1 || m.dead || m.t < S.after || g.shields.some((o) => o.target === m && !o.cvn)) continue;
    const left = m.flight.T - m.t, x = q.x + Math.sin(q.hdg) * q.v * left, z = q.z - Math.cos(q.hdg) * q.v * left; if (left < S.spare || Math.hypot(m.tx - x, m.tz - z) > S.near) continue;
    q.shield--; const o = { id: g.nextId++, target: m, chance: S.chance * (0.3 + 0.7 * Math.min(1, works(q, 'radar'))) * (0.5 + 0.5 * from.rate), x: from.x, y: from.y, z: from.z, hdg: bearingTo(q.x, q.z, m.x, m.z), pitch: 1.5, v: 40, t: 0 }; g.shields.push(o);
    g.emit({ e: 'abm', i: q.id, n: from.next(), x: r0(o.x), y: from.y, z: r0(o.z) }, g.inTouch(o.target.owner)); return;
  }
}
// Straight up out of its cell, then after the ballistic missile, whose warhead does not go off if it is hit
function flyShield(g, o, dt) {
  const S = W.shield, m = o.target; o.t += dt; o.v = Math.min(S.speed, o.v + S.boost * dt);
  if (m.dead) { o.dead = true; g.emit({ e: 'boom', k: 'puff', x: r0(o.x), y: r0(o.y), z: r0(o.z) }); return; }
  const d = Math.hypot(m.x - o.x, m.y - o.y, m.z - o.z);
  if (o.t > S.up) {
    const w = S.turn * (1 + o.t * 0.5) * dt, T = d / (o.v + 120), k = Math.min(T, 4), vx = (m.x - (o.px ?? m.x)) / dt, vy = (m.y - (o.py ?? m.y)) / dt, vz = (m.z - (o.pz ?? m.z)) / dt, x = m.x + vx * k, y = Math.max(20, m.y + vy * k), z = m.z + vz * k;
    o.hdg = wrapAngle(o.hdg + clamp(wrapAngle(bearingTo(o.x, o.z, x, z) - o.hdg), -w * 2, w * 2)); o.pitch += clamp(Math.atan2(y - o.y, Math.hypot(x - o.x, z - o.z)) - o.pitch, -w, w);
  }
  o.px = m.x; o.py = m.y; o.pz = m.z; const step = o.v * dt, c = Math.cos(o.pitch); o.x += Math.sin(o.hdg) * c * step; o.z -= Math.cos(o.hdg) * c * step; o.y = Math.max(2, o.y + Math.sin(o.pitch) * step);
  if (d > step + 28) return;
  o.dead = true; if (g.random() >= o.chance) { g.emit({ e: 'boom', k: 'puff', x: r0(o.x), y: r0(o.y), z: r0(o.z) }); g.emit({ e: 'abmMiss', own: m.owner }, g.inTouch(m.owner)); return; }
  m.dead = true; m.ot = g.time; g.emit({ e: 'boom', k: 'intercept', x: r0(m.x), y: r0(m.y), z: r0(m.z), h: m.hdg, ...(m.hyper && { hy: 1 }) }); g.emit({ e: 'abmHit', own: m.owner }, g.inTouch(m.owner));
}

// Every tick: its shells in the air, the guns that guard it, and what it has against torpedoes
export function warArms(g, dt) {
  const G = W.gun;
  g.shells = g.shells.filter((o) => {
    if (o.at > g.time) return true;
    let hit = false; for (const s of g.subs.values()) if (s.alive && -s.y <= G.awash + 2 && g.hullPoint(s, o.x, Math.min(0, s.y + 4), o.z).d < G.blast) { hit = true; g.strike(s, G.harm, o.by, 'gun', g.random() < 0.12 ? 1 : 0, { x: o.x, y: s.y + 4, z: o.z }); }
    const struck = !hit && shipAt(g, { x: o.x, y: 2, z: o.z }); if (struck && struck.cid !== o.by) { hit = true; hitShip(g, struck, { x: o.x, y: 9, z: o.z }, 'gun', o.by); }
    g.emit({ e: 'shell', x: r0(o.x), z: r0(o.z), ...(hit ? { h: 1 } : {}), ...(g.terrain.heightAt(o.x, o.z) > 0 ? { y: r0(g.terrain.heightAt(o.x, o.z)) } : {}) }); return false;
  });
  for (const o of g.shields) (o.port ? portOf(g).fly : o.pod ? flyDart : o.cvn ? flyGuard : flyShield)(g, o, dt); g.shields = g.shields.filter((o) => !o.dead);
  for (const q of warships(g)) defend(g, q, dt);
  workCarriers(g, dt);
  workBaits(g, dt);
}
export const ciwsOf = (q, n) => works(q, n ? 'ciws2' : 'ciws1');
function defend(g, q, dt) {
  const G = W.gun;
  if (!q.aimed) q.gunWant = 0; q.gunAt = wrapAngle(q.gunAt + clamp(wrapAngle((q.gunWant ?? 0) - q.gunAt), -G.turn * dt, G.turn * dt) * works(q, 'gun'));
  shield(g, q);
  // Two close-in guns, nearest threat first. Each fires a burst at one missile, and after a miss either gun goes on firing at it. A hurt
  // gun misses more and takes longer, and a wrecked one is out of action. Without the radar they see what is coming later
  const K = W.guard, up = q.hull < 10 || q.lost ? [] : [0, 1].filter((k) => ciwsOf(q, k)), sees = 0.45 + 0.55 * works(q, 'radar'), off = (m) => Math.hypot(m.x - q.x, m.y - 12, m.z - q.z);
  for (let n = 0; n < 2; n++) q.ciws[n] = Math.max(0, q.ciws[n] - dt);
  const coming = up.length ? [...g.missiles.filter((m) => !m.big && !m.sky && !m.dead && m.phase === 1 && Math.hypot(m.tx - q.x, m.tz - q.z) <= 130), ...g.fires.filter((m) => !m.dead && m.target === q), ...jetsAt(g, q), ...covered(g, q)].filter((m) => off(m) < K.from + (m.hyper ? 1000 : 100)).sort((a, b) => off(a) - off(b)) : [];
  for (const m of coming) {
    if (m.fired) {
      if (g.time < m.fired) continue; m.fired = 0;
      if (g.random() < (m.hyper ? HYPER.burst : K.chance) * (m.aimed ?? 1)) {
        m.dead = true; m.ot = g.time; g.emit({ e: 'boom', k: 'intercept', x: r0(m.x), y: r0(m.y), z: r0(m.z), h: m.hdg, ...(m.hyper && { hy: 1 }) }); g.emit({ e: 'guarded', k: 'missile' }, [m.owner]); continue;
      }
    }
    const d = off(m), n = d > (m.hyper ? K.from + 1000 : m.w === 'ship' || m.w === 'sdb' ? K.low : K.from) * sees || d < K.near ? undefined : up.find((k) => q.ciws[k] <= 0); if (n === undefined) continue;
    if (m.hyper && m.shot) continue; m.shot = true; // a hypersonic is past before a gun can try again
    const fit = ciwsOf(q, n); q.ciws[n] = K.busy / fit; m.aimed = fit * covers(q, m); m.fired = g.time + (m.hyper ? HYPER.aim : K.burst); g.emit({ e: 'guard', i: q.id, n, m: m.id, x: r0(m.x), y: r0(m.y), z: r0(m.z) });
  }
  workGuards(g, q, dt);
}
