// A destroyer with a player on its bridge. The ship itself is the one the computer sails (warship.js), so it can do no more
// and no less. Its captain has an entry among the submarines too, which stands for them as a listener and as somebody to
// beat, and follows the ship about.
import { WARSHIP, THROTTLES, WORLD, clamp, wrapAngle, bearingTo } from './constants.js';
import { newWarship, turnShip, overSide, sendOver, shoot } from './warship.js';
import { throwBaits, fireSalvo, inbound } from './guards.js';
import { afloat, build, inShip, wreckShip } from './shipwreck.js';
import { sendHawk } from './air.js';
import { pilotAction } from './pilot.js';

const W = WARSHIP, r1 = (v) => Math.round(v * 10) / 10, FRAMES = [-74, -40, 0, 40, 74];
export const DEPTH = -5; // where its ears are

export function takeBridge(g, s) {
  const q = newWarship(g, s.id, s.x, s.z, s.hdg); Object.assign(q, { captain: s, v: 5, auto: true });
  Object.assign(s, { ship: q, y: DEPTH, orderY: DEPTH, v: 5, thr: 3, order: null }); g.traffic.push(q); return q;
}

// The captain's entry goes where the ship goes
export function follow(g, s, dt) {
  const q = s.ship; for (const k of ['pingCd', 'exposed']) s[k] = Math.max(0, s[k] - dt);
  if (!s.alive) return;
  Object.assign(s, { x: q.x, y: DEPTH, z: q.z, hdg: q.hdg, pitch: 0, roll: q.roll, v: q.v, vy: 0, rud: q.rud, hull: q.hull, noise: q.noise, cav: false, array: Math.abs(q.v) < W.tow ? 1 : 0 });
  s.sys.sonar = q.hull < 40 ? 1 : 0; q.auto = s.auto;
}

const aground = (g, x, z, hdg) => FRAMES.some((f) => g.terrain.heightAt(x + Math.sin(hdg) * f, z - Math.cos(hdg) * f) > -W.draught - 2);
const touching = (g, q, x, z, hdg) => g.traffic.find((o) => o !== q && afloat(o) && Math.hypot(o.x - x, o.z - z) < 170 && FRAMES.some((f) => { const T = build(o), l = inShip(o, { x: x + Math.sin(hdg) * f, y: 0, z: z - Math.cos(hdg) * f }); return Math.abs(l.x) < (T.beam + W.beam) / 2 && Math.abs(l.z) < T.length / 2 + 4; }));

// Every tick, in place of the thinking the computer does for its own
export function steerBridge(g, q, dt) {
  const s = q.captain, top = W.dash * clamp(q.hull / 100 - 0.05, 0.15, 1), want = THROTTLES[s.thr].f * top;
  turnShip(q, clamp(s.rudCmd, -1, 1), dt * (q.v < 0 ? -1 : 1), dt);
  q.v += clamp(want - q.v, -W.accel * 2 * dt, W.accel * 1.6 * dt);
  // It never gets onto land or into another ship: it stops short, and can only go astern or back the way it came
  const x = q.x + Math.sin(q.hdg) * q.v * dt, z = q.z - Math.cos(q.hdg) * q.v * dt, other = touching(g, q, x, z, q.hdg);
  if (aground(g, x, z, q.hdg) || (other && Math.hypot(other.x - x, other.z - z) <= Math.hypot(other.x - q.x, other.z - q.z))) {
    const hard = Math.abs(q.v); q.hdg = q.was ?? q.hdg; q.v = 0;
    if (hard > 1.5 && !(g.time - (q.bumped ?? -9) < 2.5)) { q.bumped = g.time; const harm = Math.min(12, hard * 0.8); q.hull = Math.max(1, q.hull - harm); g.emit({ e: 'bump', d: r1(harm) }, [s.id]); }
  }
  q.was = q.hdg;
  const far = Math.hypot(q.x, q.z); if (far > WORLD.hardRadius) { q.x *= WORLD.hardRadius / far; q.z *= WORLD.hardRadius / far; }
  q.noise = W.noise[0] + W.noise[1] * Math.abs(q.v);
  // The gun turns to where it is pointed, and fires for as long as the captain says so
  const o = s.order; q.aimed = !!o;
  if (o) { const at = aimed(g, s, o); shoot(g, q, at); }
}

// Where the captain's target is, and where it is going: a boat or a ship they have in sight, or else a spot
function aimed(g, s, m) {
  const id = g.whoIs(s, m.lock), c = id && g.contact(s.id, id), b = c?.level === 2 && g.subs.get(id), q = g.shipNamed(s, m.lock), t = b || q;
  if (t) return { x: t.x, y: b ? b.y : DEPTH, z: t.z, vx: Math.sin(t.hdg) * t.v, vz: -Math.cos(t.hdg) * t.v, id: b ? b.id : null, ship: q, sure: true };
  return { x: m.x, y: Number.isFinite(m.depth) ? clamp(-m.depth, -400, -8) : -40, z: m.z, vx: 0, vz: 0, id: null, ship: null, sure: false };
}

export function bridgeInput(g, s, m) {
  if (Number.isInteger(m.thr)) s.thr = clamp(m.thr, 0, THROTTLES.length - 1);
  if (Number.isFinite(m.rud)) s.rudCmd = clamp(m.rud, -1, 1);
  if (typeof m.auto === 'boolean') s.auto = m.auto;
  const o = m.gun; s.order = o && [o.x, o.z].every(Number.isFinite) && g.allowed('gun') ? { x: o.x, z: o.z, lock: o.lock } : null;
}

export const inWater = (g, q) => g.torpedoes.filter((t) => t.owner === q.cid && !t.chute).length + g.rockets.filter((r) => r.owner === q.cid).length;
export function bridgeAction(g, s, m) {
  const q = s.ship; if (q.lost) return;
  if (m.a === 'torpedo') {
    if (![m.x, m.z].every(Number.isFinite) || !g.allowed('torpedo') || inWater(g, q) >= W.torpedo.most) return;
    const h = aimed(g, s, m), d = Math.hypot(h.x - q.x, h.z - q.z);
    if (d < W.tubes.far) { if (q.tubeIn <= 0) overSide(g, q, h); } else if (d < W.rocket.far && q.rocketIn <= 0 && q.rockets > 0) sendOver(g, q, h, d);
  } else if (m.a === 'ping') g.ping(s);
  else if (m.a === 'decoy') { if (g.allowed('decoy')) throwBaits(g, q, inbound(g, q).sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z))[0]); }
  else if (m.a === 'salvo') { for (const t of inbound(g, q).sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z))) if (fireSalvo(g, q, t)) return; g.emit({ e: 'salvoNo' }, [s.id]); }
  else if (m.a === 'heli') sendHawk(g, q, m); else pilotAction(g, s, m);
}

// Whoever commands it goes down with it
export function loseBridge(g, q) {
  const s = q.captain; if (!s?.alive || g.over) return;
  s.hull = 0; s.alive = false; s.order = null;
  g.emit({ e: 'sunk', id: s.id, by: q.by && q.by !== s.id ? q.by : null, k: q.cause ?? 'torpedo', ship: q.id, h: q.hdg, p: 0, r: 0, v: r1(q.v), sc: [], x: r1(q.x), y: 0, z: r1(q.z) });
}
export const abandon = (g, q) => { q.cause = 'abandoned'; wreckShip(g, q, null); };

// What its captain is told about it
export function bridgeSeen(g, s) {
  const q = s.ship, out = g.aircraft.find((a) => a.home === q);
  return { wd: { i: q.id, rk: q.rockets, rc: r1(q.rocketIn), tb: r1(q.tubeIn), gc: r1(q.gunIn), wt: inWater(g, q), bt: q.baits, bc: r1(q.baitIn), sv: q.salvos, sc: r1(q.salvoIn), sh: q.shield, tw: q.tows, ti: Math.ceil(q.towIn), gn: [0, 1].filter((k) => !q.hits.some((h) => h[4] !== 0 && Math.abs(h[2] - W.guard.at[k]) < h[3] + 1)).length },
    hc: q.hawk.lost || q.hawk.wait > 0 || out ? 0 : 1, hcd: Math.ceil(q.hawk.wait), hx: q.hawk.lost && !out ? 1 : 0, lk: 1, mast: false };
}
