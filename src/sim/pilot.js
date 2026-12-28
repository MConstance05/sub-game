// A player at the stick of their own helicopter. It is the one the computer flies (air.js), with the same weapons, sonar and time in
// the air, so its crew can take over from the player at any moment, and does when the radio link breaks or nobody holds the stick.
import { HELI, PILOT, WORLD, clamp, wrapAngle, bearingTo } from './constants.js';
import { linked, listenBelow, dropTorpedo, fireHellfire, headHome } from './air.js';
import { takeAim } from './doorgun.js';
import { afloat, build, inShip } from './shipwreck.js';

const P = PILOT, num = (v) => (Number.isFinite(v) ? clamp(v, -1, 1) : 0);
const ownHeli = (g, id) => g.aircraft.find((q) => q.owner === id && q.kind === 'heli' && q.state !== 'fall' && !q.dead);
export const flownBy = (g, id) => g.aircraft.find((q) => q.owner === id && q.pilot && !q.dead) ?? null;

// Nobody is at the helm of a boat whose captain flies, so its crew launches the decoys: at a torpedo that homes on it, that is near enough and not
// behind rock. Every decoy has one chance at every torpedo, so another only follows once this torpedo has let the last one go by
export function mindBoat(g, s) {
  if (s.captain || s.decoyCd > 0 || s.decoyUp <= 0 || s.decoys <= 0 || !g.allowed('decoy') || !flownBy(g, s.id)) return;
  const untried = (t) => g.decoys.some((d) => d.owner === s.id && !d.spent && d.life > 0 && !t.fooledBy.has(d.id));
  if (!g.torpedoes.some((t) => t.target === s.id && !t.dead && !t.decoy && Math.hypot(t.x - s.x, t.y - s.y, t.z - s.z) < P.decoy && !g.terrain.lineBlocked(t.x, t.y, t.z, s.x, s.y, s.z) && !untried(t))) return;
  g.dropDecoy(s); g.emit({ e: 'crewDecoy', n: Number.isFinite(s.decoys) ? s.decoys : -1 }, [s.id]);
}

export function pilotAction(g, s, m) {
  if (m.a === 'fly') { if (m.on) takeStick(g, s); else { const q = flownBy(g, s.id); if (q) leaveStick(g, q); } return true; }
  const q = ['flyDip', 'flyDrop', 'flyDart'].includes(m.a) ? flownBy(g, s.id) : undefined; if (q === undefined) return false;
  if (!q || q.state !== 'fly' || !linked(g, q.owner)) return true;
  if (m.a === 'flyDip') { const p = q.pilot; if (p.dip) p.dip = false; else if (canDip(g, q)) Object.assign(p, { dip: true, t: 0, pings: 0 }); } else if (m.a === 'flyDrop') letGo(g, s, q, m); else dart(g, s, q, m);
  return true;
}
function takeStick(g, s) {
  if (!g.allowed('heli') || flownBy(g, s.id)) return; const q = ownHeli(g, s.id);
  if (!q || !linked(g, q.owner) || q.left <= 0 || !['come', 'move', 'dip', 'reel', 'run'].includes(q.state)) return;
  q.pilot = { f: 0, s: 0, u: 0, h: q.hdg, at: g.time, cut: 0, dip: false, t: 0, pings: 0, vx: Math.sin(q.hdg) * q.v, vz: -Math.cos(q.hdg) * q.v, dropIn: 0 };
  q.state = 'fly'; g.emit({ e: 'flyOn' }, [s.id]);
}
// The crew has it again, and hunts from where it is now. `why`: it lost the link, ran out of time, or nobody held the stick
export function leaveStick(g, q, why) {
  if (!q.pilot) return; q.pilot = null; if (why) g.emit({ e: 'flyOff', why, ...(q.kind === 'jet' && { k: 'jet' }) }, [q.owner]);
  if (q.state !== 'fly') return; q.state = q.cable > 0 ? 'reel' : 'move'; q.after = 'moved'; q.t = 0;
  if (Math.hypot(q.x, q.z) <= WORLD.battleRadius && g.terrain.heightAt(q.x, q.z) <= -HELI.shallow) { q.cx = q.x; q.cz = q.z; } q.tx = q.cx; q.tz = q.cz;
  if (q.fish + q.darts <= 0 && q.cable === 0) headHome(g, q);
}
export function pilotInput(g, s, m) {
  const q = flownBy(g, s.id), o = m.fly; if (!q || !o || typeof o !== 'object') return;
  Object.assign(q.pilot, { f: num(o.f), s: num(o.s), u: num(o.u), at: g.time }); if (Number.isFinite(o.h)) q.pilot.h = wrapAngle(o.h);
  if (q.kind === 'heli') takeAim(q, o.d); // at one of its door guns
  if (q.kind === 'jet') { if (Number.isFinite(o.p)) q.pilot.p = clamp(o.p, -1.2, 1.2); q.pilot.g = o.g === 1; } // where its nose should point, and the trigger
}

const canDip = (g, q) => Math.hypot(q.pilot.vx, q.pilot.vz) < P.dip.speed && q.y <= P.dip.high && g.terrain.heightAt(q.x, q.z) <= -HELI.shallow && Math.hypot(q.x, q.z) <= WORLD.battleRadius;
// At the place aimed at, or at a boat whose place is known
function letGo(g, s, q, m) {
  if (![m.x, m.z].every(Number.isFinite) || q.fish <= 0 || q.pilot.dropIn > 0 || q.cable > 0 || q.y > P.drop.high || g.terrain.heightAt(q.x, q.z) > -HELI.shallow) return;
  const id = g.whoIs(s, m.lock), c = id && g.contact(s.id, id), b = c?.level === 2 ? g.subs.get(id) : null, d = Math.hypot(m.x - q.x, m.z - q.z), k = Math.min(1, P.drop.far / Math.max(d, 1));
  q.hit = b ? { x: b.x, y: clamp(b.y, -300, -8), z: b.z } : { x: q.x + (m.x - q.x) * k, y: -40, z: q.z + (m.z - q.z) * k }; q.found = b ? id : null; q.pilot.dropIn = P.drop.every; dropTorpedo(g, q);
}
function dart(g, s, q, m) {
  if (q.darts <= 0 || q.dartIn > 0) return; const id = g.whoIs(s, m.lock), b = id && g.contact(s.id, id).level === 2 && g.subs.get(id), o = b || g.shipNamed(s, m.lock);
  if (!canDart(g, q, o, b)) return;
  fireHellfire(g, q, o);
}
function canDart(g, q, o, b) {
  if (!o || (b ? !b.alive || g.sameSide(b.id, q.owner) || -b.y > HELI.hellfire.awash : o.kind !== 'ship' || o.lost)) return false;
  const F = HELI.hellfire, d = Math.hypot(o.x - q.x, o.z - q.z); return d < F.range && d > F.near && Math.abs(wrapAngle(bearingTo(q.x, q.z, o.x, o.z) - q.hdg)) < P.aim && !g.terrain.lineBlocked(q.x, q.y, q.z, o.x, b ? 5 : 12, o.z);
}

// True while the player has it.
export function flown(g, q, dt) {
  const p = q.pilot; if (!p) return false;
  p.cut = linked(g, q.owner) ? 0 : p.cut + dt; if (p.cut > P.grace) { leaveStick(g, q, 'link'); return false; }
  if (g.time - p.at > P.idle) { leaveStick(g, q, 'idle'); return false; }
  if (q.state !== 'fly') { q.state = 'fly'; p.vx = Math.sin(q.hdg) * q.v; p.vz = -Math.cos(q.hdg) * q.v; }
  if ((q.left -= dt) <= 0) { leaveStick(g, q, 'time'); return false; }
  q.dartIn = Math.max(0, q.dartIn - dt); p.dropIn = Math.max(0, p.dropIn - dt);
  dip(g, q, p, dt); steer(g, q, p.cut > 0 ? { ...p, f: 0, s: 0, u: 0, h: q.hdg } : p, dt);
  return true;
}
function dip(g, q, p, dt) {
  const H = HELI; if (!p.dip) { q.cable = Math.max(0, q.cable - dt / H.reel); return; }
  p.t += dt; q.cable = Math.min(1, q.cable + dt / H.lower); if (q.cable < 1 || p.t < H.lower + 0.6 + p.pings * H.every) return;
  p.pings++; const b = listenBelow(g, q, { x: q.x, y: -H.dip, z: q.z }); if (b) { q.found = b.id; q.foundAt = g.time; }
}
function steer(g, q, p, dt) {
  const H = HELI, own = q.pilot, still = q.cable > 0 || own.dip, sin = Math.sin(q.hdg), cos = Math.cos(q.hdg), f = still ? 0 : p.f * (p.f > 0 ? P.ahead : P.astern), s = still ? 0 : p.s * P.aside;
  let ax = sin * f + cos * s - own.vx, az = -cos * f + sin * s - own.vz; const a = Math.hypot(ax, az), most = (f || s ? H.accel : H.brake) * dt, k = a > most ? most / a : 1; ax *= k; az *= k; own.vx += ax; own.vz += az;
  const far = Math.hypot(q.x, q.z), out = far > WORLD.hardRadius ? (own.vx * q.x + own.vz * q.z) / far : 0; if (out > 0) { own.vx -= (q.x / far) * out; own.vz -= (q.z / far) * out; } // no further out than anybody else
  const x = q.x + own.vx * dt, z = q.z + own.vz * dt, floor = lowest(g, q, own, x, z);
  if (g.terrain.heightAt(x, z) + 5 > q.y) own.vx = own.vz = 0; else { const o = inTheWay(g, q, x, z); if (o) { own.vx = Math.sin(o.hdg) * o.v; own.vz = -Math.cos(o.hdg) * o.v; q.x += own.vx * dt; q.z += own.vz * dt; } else { q.x = x; q.z = z; } } // it stops short of a cliff and climbs
  const want = still ? H.hover : clamp(q.y + p.u * 40, floor, Math.max(floor, P.ceiling)); q.y += clamp((want - q.y) * 2, (p.u < 0 || still ? -P.sink : -4) * dt, P.climb * dt);
  q.hdg = wrapAngle(q.hdg + clamp(wrapAngle(p.h - q.hdg) * 3.5, -P.turn, P.turn) * dt);
  q.v = own.vx * Math.sin(q.hdg) - own.vz * Math.cos(q.hdg); const slip = own.vx * Math.cos(q.hdg) + own.vz * Math.sin(q.hdg);
  q.pitch += (clamp(-q.v * 0.0016 - ((ax * sin - az * cos) / dt) * 0.02, -0.3, 0.28) - q.pitch) * Math.min(1, dt * 2.5);
  q.roll += (clamp(slip * 0.006 + ((ax * cos + az * sin) / dt) * 0.014 + wrapAngle(p.h - q.hdg) * clamp(q.v / 60, 0, 1) * 0.6, -0.5, 0.5) - q.roll) * Math.min(1, dt * 2.5);
}
// A ship whose masts and funnels it would fly into. It waits beside them, going along with the ship, while it climbs
function inTheWay(g, q, x, z) {
  if (q.y > P.over - 4) return null;
  return g.traffic.find((o) => { if (!afloat(o) || Math.hypot(o.x - x, o.z - z) > Math.max(130, build(o).length / 2 + 40)) return false; const T = build(o), l = inShip(o, { x, y: 0, z }), was = inShip(o, { x: q.x, y: 0, z: q.z }); return Math.abs(l.x) < (T.wide ?? T.beam) / 2 + 7 && Math.abs(l.z) < T.length / 2 + 7 && Math.abs(l.z) + Math.abs(l.x) < Math.abs(was.z) + Math.abs(was.x); }) ?? null; // it can always back away
}
// How low it may go here: clear of the sea, of land under it and ahead of it, and of ships
function lowest(g, q, p, x, z) {
  let top = 0; for (const t of [0, 0.8, 1.8, 3]) top = Math.max(top, g.terrain.heightAt(x + p.vx * t, z + p.vz * t));
  let low = top + P.floor;
  for (const o of g.traffic) {
    if (!afloat(o) || Math.hypot(o.x - x, o.z - z) > Math.max(130, build(o).length / 2 + 40)) continue; const T = build(o), l = inShip(o, { x, y: 0, z }); if (Math.abs(l.x) < (T.wide ?? T.beam) / 2 + 10 && Math.abs(l.z) < T.length / 2 + 10) low = Math.max(low, T.over ?? P.over);
  }
  return low;
}

// ---- what the player sees from up there ------------------------------------------
export const seesFrom = (g, q, o, range) => Math.hypot(o.x - q.x, o.z - q.z) < range && !g.terrain.lineBlocked(q.x, q.y, q.z, o.x, 8, o.z);
// A boat on the surface, or its mast closer by
export function spotted(g, v, s) { const q = v.target ? null : flownBy(g, v.id); return !!q && !q.pilot.cut && s.alive && seesFrom(g, q, s, -s.y < 9 ? P.sees : g.mastUp(s) ? P.mast : 0); }
export const pilotSeen = (q) => (q.kind === 'jet' ? {} : { fd: q.pilot.dip ? (q.cable === 1 ? 2 : 1) : 0, fc: Math.ceil(q.pilot.dropIn), dc: Math.ceil(q.dartIn) });
