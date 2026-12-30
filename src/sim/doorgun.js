// The door guns of a helicopter with a player behind one of them. The helicopter then keeps its heading, and the gun on the side they look out
// of goes where they aim, as far as its mount lets it. Its rounds are real ones: they hit what is in their way. The other gun, and both of them
// when nobody aims, go on firing by themselves (air.js, jet.js)
import { boatOf } from '../boats/index.js';
import { HELI, MINE, SUB, clamp, wrapAngle } from './constants.js';
import { SIZE, hurt } from './jet.js';
import { shipAt, build } from './shipwreck.js';
import { inWay, strikes } from './rake.js';
import { endBuoy } from './air.js';

const M = HELI.manned;
export const DOOR = [1.22, -0.35, -1.9], BARREL = 1.15; // where the guns stand, to starboard, and how far their muzzles are from there. Noses point at -z

// From the world's directions into the helicopter's own, and back: it banks and tips, and its guns with it. `q` has h, p and r
export function intoHull(q, [x, y, z]) {
  const a = Math.sin(q.h), b = Math.cos(q.h), c = Math.sin(q.p), d = Math.cos(q.p), e = Math.sin(q.r), f = Math.cos(q.r);
  const X = x * b + z * a, Z = -x * a + z * b, Y = y * d + Z * c, W = -y * c + Z * d; return [X * f - Y * e, X * e + Y * f, W];
}
export function fromHull(q, [x, y, z]) {
  const a = Math.sin(q.h), b = Math.cos(q.h), c = Math.sin(q.p), d = Math.cos(q.p), e = Math.sin(q.r), f = Math.cos(q.r);
  const X = x * f + y * e, Y = -x * e + y * f, W = Y * d - z * c, Z = Y * c + z * d; return [X * b - Z * a, W, X * a + Z * b];
}
export const way = (yaw, pitch) => { const c = Math.cos(pitch); return [Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c]; };

// The gun for somebody who looks along yaw and pitch: which one (0 port, 1 starboard), the way it really points, where its muzzle is, and whether
// it can point there at all. Neither reaches the nose or the tail, nor up into the rotor
export function aimDoor(q, yaw, pitch) {
  const [x, y, z] = intoHull(q, way(yaw, pitch)), side = x >= 0 ? 1 : 0, e = side ? 1 : -1, off = Math.atan2(x * e, -z), up = Math.asin(clamp(y, -1, 1));
  const a = clamp(off, M.arc[0], M.arc[1]), u = clamp(up, -M.down, M.up), c = Math.cos(u), l = [Math.sin(a) * c * e, Math.sin(u), -Math.cos(a) * c], m = fromHull(q, [DOOR[0] * e + l[0] * BARREL, DOOR[1] + l[1] * BARREL, DOOR[2] + l[2] * BARREL]);
  return { side, dir: fromHull(q, l), at: { x: q.x + m[0], y: q.y + m[1], z: q.z + m[2] }, ok: Math.abs(off - a) < 0.03 && Math.abs(up - u) < 0.03 };
}
const pose = (q) => ({ x: q.x, y: q.y, z: q.z, h: q.hdg, p: q.pitch, r: q.roll });

// What the player sends while they are at a gun: where they look, and whether they hold the trigger
export function takeAim(q, d) {
  q.pilot.door = Array.isArray(d) && Number.isFinite(d[0]) && Number.isFinite(d[1]) ? { yaw: wrapAngle(d[0]), pitch: clamp(d[1], -1.5, 1.5), on: d[2] === 1 } : null;
}
// True when a player has the gun that looks towards `off`, an angle from the nose
export const manned = (q, off) => { const d = q.pilot?.door; return !!d && (Math.sin(off) >= 0 ? 1 : 0) === aimDoor(pose(q), d.yaw, d.pitch).side; };

// Every tick: both guns cool, and the one that is held down fires until it is too hot
export function manDoor(g, q, dt) {
  const guns = (q.doorGuns ??= [{ heat: 0 }, { heat: 0 }]), d = q.pilot?.door; let busy = -1; q.doorAim = null;
  if (d) {
    const w = aimDoor(pose(q), d.yaw, d.pitch), o = guns[w.side], fire = d.on && w.ok && !o.hot && !q.pilot.cut; q.doorAim = { side: w.side, yaw: Math.atan2(w.dir[0], -w.dir[2]), pitch: Math.asin(clamp(w.dir[1], -1, 1)), fire };
    if (fire) {
      busy = w.side; o.heat += dt / M.heat; if (o.heat >= 1) { o.heat = 1; o.hot = true; } o.due = (o.due ?? 0) + (dt * M.rate) / 2; q.fired = g.time;
      while (o.due >= 1) { // two rounds at a time. The gunner allows for the helicopter's own speed, so they go where the gun points
        o.due--; const j = () => (g.random() + g.random() - 1) * M.spread, [x, y, z] = w.dir, k = [x + j(), y + j(), z + j()], n = M.speed / Math.hypot(...k);
        g.slugs.push({ gun: 'door', by: q.owner, from: q, ...w.at, vx: k[0] * n, vy: k[1] * n, vz: k[2] * n, t: 0, gone: 0 });
      }
    }
  }
  guns.forEach((o, i) => { if (i === busy) return; o.due = 0; o.heat = Math.max(0, o.heat - dt / M.cool); if (o.hot && o.heat <= M.again) o.hot = false; });
}

// One pair of rounds on its way. It looks at everything along its path, for in one tick it flies further than a ship is wide
export function moveRound(g, b, dt) {
  const v = Math.hypot(b.vx, b.vy, b.vz), ux = b.vx / v, uy = b.vy / v, uz = b.vz / v; let L = v * dt, end = null; b.t += dt; if (b.gone + L >= M.range) { L = M.range - b.gone; b.dead = true; }
  const ours = (id) => id === b.by || g.sameSide(id, b.by), at = (t) => ({ x: b.x + ux * t, y: b.y + uy * t, z: b.z + uz * t }), nearer = (t, does) => { if (t <= L && (!end || t < end.t)) end = { t, does }; };
  for (const o of g.aircraft) {
    if (o.dead || o.state === 'fall' || o === b.from || ours(o.owner)) continue; const t = clamp((o.x - b.x) * ux + (o.y - b.y) * uy + (o.z - b.z) * uz, 0, L), p = at(t);
    if (Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z) < SIZE[o.kind]) nearer(t, () => { hurt(g, o, M.harm, b.by, o.kind === 'jet' ? [(g.random() - 0.5) * 8, (g.random() - 0.5) * 14] : null); return true; });
  }
  const war = inWay(g, b, ux, uy, uz, L); if (war) nearer(war.t, () => { strikes(g, b, war); return false; }); // the drawing finds by itself where on a warship each round lands
  const sea = uy < 0 ? -b.y / uy : Infinity, low = uy < 0 ? Math.max(0, (60 - b.y) / uy) : b.y < 60 ? 0 : Infinity;
  if (sea <= L) nearer(Math.max(0, sea), () => inSea(g, b, at(sea), ours));
  if (low < L) {
    const ships = g.traffic.filter((q) => q.kind === 'ship' && !q.war && !q.down && q.cid !== b.by && Math.hypot(q.x - b.x, q.z - b.z) < L + build(q).length), boats = [...g.subs.values()].filter((s) => s.alive && !ours(s.id) && -s.y <= SUB.surfaceDepth + 2 && Math.hypot(s.x - b.x, s.z - b.z) < L + SUB.halfLength + 8);
    for (let t = low, step = ships.length || boats.length ? 1.2 : 6; t <= Math.min(L, end?.t ?? L); t += step) {
      const p = at(t); if (p.y < g.terrain.heightAt(p.x, p.z)) { nearer(t, () => false); break; }
      const ship = ships.length ? shipAt(g, p) : null; if (ship && ships.includes(ship)) { nearer(t, () => onShip(ship)); break; }
      const s = boats.find((s) => g.hullPoint(s, p.x, p.y, p.z).d < boatOf(s).hull.radius); if (s) { nearer(t, () => pelt(g, b, s)); break; }
    }
  }
  if (!end) { Object.assign(b, at(L)); b.gone += L; return; }
  b.dead = true; if (end.does()) b.from.doorHit = { at: g.time, d: b.gone + end.t };
}
// A cargo ship hardly feels them, and they sink nobody. Warships are rake.js's
function onShip(ship) { ship.hull = Math.max(Math.min(ship.hull, M.spare), ship.hull - M.ship); return true; }
function pelt(g, b, s) { const R = (s.pelted ??= { n: 0, at: g.time }); R.n += M.sub; R.by = b.by; return true; }
// Into the water: what floats on it or hangs just under it is hit, and a boat whose back is awash
function inSea(g, b, p, ours) {
  for (const s of g.subs.values()) if (s.alive && !ours(s.id) && -s.y <= SUB.surfaceDepth + 2 && g.hullPoint(s, p.x, s.y + 4, p.z).d < 7) return pelt(g, b, s);
  for (const o of g.buoys) if (!o.dead && !ours(o.owner) && o.y > -1.5 && Math.hypot(o.x - p.x, o.z - p.z) < M.small) { if ((o.shot = (o.shot ?? 0) + 1) >= M.buoy) endBuoy(g, o, 'hit'); return true; }
  for (const m of g.mines) if (!m.dead && !ours(m.owner) && m.y > -M.deep && Math.hypot(m.x - p.x, m.z - p.z) < M.small) {
    if ((m.shot = (m.shot ?? 0) + 1) >= M.mine) { g.endMine(m); g.boom(m, 'mine'); g.emit({ e: 'mineEnd', own: m.owner, x: Math.round(m.x), y: Math.round(m.y), z: Math.round(m.z) }, [m.owner, b.by, ...m.known.keys()]); } return true;
  }
  return false;
}
// What a boat has taken is told about once a second or so, and not for each round
export function settleRounds(g) {
  for (const s of g.subs.values()) { const R = s.pelted; if (!R || g.time - R.at < M.every) continue; s.pelted = null; const n = Math.min(R.n, s.hull - M.spare); if (s.alive && n > 0.2) g.strike(s, n, R.by, 'doorgun', 0); }
}

// What everybody is sent: which gun, where it points, whether it fires, and how far off its rounds strike metal (0: they don't). And for the player at it, how hot both are
export const doorSeen = (g, q) => { const d = q.doorAim, r = (v) => Math.round(v * 1000) / 1000; return d ? { gn: [d.side, r(d.yaw), r(d.pitch), d.fire ? 1 : 0, d.fire && q.doorHit && g.time - q.doorHit.at < 0.15 ? Math.round(q.doorHit.d) : 0] } : {}; };
export const doorHeat = (q) => (q.doorGuns?.some((o) => o.heat > 0) ? { gh: q.doorGuns.map((o) => (o.hot ? -1 : 1) * Math.max(0.01, Math.round(o.heat * 100) / 100)) } : {});
