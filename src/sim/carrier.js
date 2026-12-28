// The aircraft carrier and the group that sails with it. Commanding it and carrying the commands out are kept apart: whoever is in command only writes
// `order` (a course and a speed) and gives each aircraft its job, and what is here does the rest. Today that is always the computer (carriercaptain.js).
// A player could write the same orders.
import { CARRIER, WORLD, clamp, wrapAngle, bearingTo } from './constants.js';
import { whole } from './shipwreck.js';
import { newParts, works } from './shipparts.js';
import { newWing, newParked, newDeck } from './airwing.js';
import { addWarship, listen, openWater } from './warship.js';
import { carrierCaptain } from './carriercaptain.js';
import { runDeck, newOps } from './flightdeck.js';

const C = CARRIER;
export const carriers = (g) => g.traffic.filter((q) => q.cls === 'carrier' && !q.lost);
// A place in the ship's own directions, in the world. The deck leans and pitches with the ship
export function fromShip(q, { x, y, z }) {
  const s = Math.sin(q.hdg), c = Math.cos(q.hdg), sp = Math.sin(q.pitch), cp = Math.cos(q.pitch), sr = Math.sin(q.roll), cr = Math.cos(q.roll);
  const X = x * cr + y * sr, u = y * cr - x * sr, Y = u * cp - z * sp, Z = z * cp + u * sp; return { x: q.x + X * c - Z * s, y: q.y + Y, z: q.z + X * s + Z * c };
}

function newCarrier(g, cid, x, z, hdg, f) {
  return { id: g.nextId++, cid, cls: 'carrier', kind: 'ship', war: true, x, y: 0, z, hdg, v: C.patrol, left: 1, noise: 0.7, known: new Set(), heard: new Map(), ...whole(), ...newParts(C), rud: 0, gunAt: 0, lookIn: 0, seen: new Set(), prey: null,
    group: cid, order: { hdg, v: C.patrol }, course: hdg, goal: null, wing: newWing(f), parked: newParked(f.jets), ...newDeck(), ...newOps(), rearm: f.rearm, skill: f.skill, nukes: f.nukes && g.allowed('jetnuke') };
}
// On which side it is: everyone's enemy, or with the enemy submarines or the players
const sideFor = (g, cid, f) => (f.side === 'all' || g.ffa || !g.targets.length ? cid : f.side);
// It sets out as far from every submarine as the map lets it
export function addCarrier(g) {
  const f = g.fleet, cid = ['', 2, 3].map((n) => C.id + n).find((c) => !carriers(g).some((o) => o.cid === c)); let best = null, most = -1;
  for (let k = 0; k < 160; k++) {
    const a = g.random() * 6.283, d = (0.2 + 0.55 * g.random()) * WORLD.battleRadius, x = Math.sin(a) * d, z = -Math.cos(a) * d, hdg = g.random() * 6.283 - 3.1416, q = { x, z, hdg, cls: 'carrier', war: true };
    if ([-160, -80, 0, 80, 160].some((r) => [-40, 0, 40].some((w) => g.terrain.heightAt(x + Math.sin(hdg) * r + Math.cos(hdg) * w, z - Math.cos(hdg) * r + Math.sin(hdg) * w) > -C.draught - C.room)) || !openWater(g, q, hdg)) continue;
    const far = Math.min(C.apart * WORLD.apart, ...[...g.subs.values()].filter((s) => s.alive && !(f.side !== 'all' && g.sideOf(s.id) === f.side)).map((s) => Math.hypot(s.x - x, s.z - z)), ...g.traffic.filter((o) => o.kind === 'ship' && !o.down).map((o) => Math.hypot(o.x - x, o.z - z) * 2));
    if (far > most) { most = far; best = { x, z, hdg }; } if (far >= C.apart * WORLD.apart) break;
  }
  if (!best) return null; const q = newCarrier(g, cid, best.x, best.z, best.hdg, f); g.sides.set(cid, sideFor(g, cid, f)); g.contacts.set(cid, new Map()); g.traffic.push(q);
  for (let n = 0; n < f.escorts; n++) { const e = addWarship(g, stationOf(q, n)); if (e) { e.escorts = q; e.station = n; e.group = q.group; g.sides.set(e.cid, g.sides.get(cid)); } }
  return q;
}
// Where an escort belongs, and which way it should look there
export function stationOf(q, n) { const [x, z] = C.stations[n % C.stations.length]; return { ...fromShip({ ...q, pitch: 0, roll: 0 }, { x, y: 0, z }), hdg: q.hdg }; }

// Every step: the captain decides now and then, and the ship follows the orders as well as its engines and rudders still can
export function sailCarrier(g, q, dt) {
  if (g.time < 0) return;
  if ((q.lookIn -= dt) <= 0) { q.lookIn += 0.25; listen(g, q, 0.25); carrierCaptain(g, q, 0.25); }
  const o = q.order, power = 0.15 + 0.85 * works(q, 'screws') * (0.2 + 0.4 * works(q, 'engine1') + 0.4 * works(q, 'engine2')), top = C.dash * power * clamp(q.hull / 100 + 0.1, 0.3, 1) * clamp(1 - q.holds.reduce((a, h) => a + h, 0) / 5, 0.3, 1);
  const shoal = [230, 320, 420].some((f) => g.terrain.heightAt(q.x + Math.sin(q.hdg) * f, q.z - Math.cos(q.hdg) * f) > -C.draught - 5), want = shoal ? 0 : clamp(o.v, 0, top); // backs its engines
  q.rud += clamp(clamp(wrapAngle(o.hdg - q.hdg) * 1.6, -1, 1) - q.rud, -dt * C.helm, dt * C.helm);
  const turn = q.rud * C.turn * (0.25 + 0.75 * works(q, 'rudders')) * clamp(q.v / 8, 0.35, 1); q.hdg = wrapAngle(q.hdg + turn * dt); q.course = o.hdg;
  if (!q.hits.length) q.roll += (-q.rud * 0.045 * (q.v / C.dash) - q.roll) * Math.min(1, dt * 0.4); // it heels outwards, slowly
  q.v += clamp(want - q.v, -C.accel * (shoal ? 4 : 1) * dt, C.accel * dt); q.noise = C.noise[0] + C.noise[1] * q.v;
  runDeck(g, q, dt);
}
// Practice: another group sails in some time after the last one was lost
export function moreCarriers(g, dt) {
  if (!g.fleet?.count || !g.practice || carriers(g).length >= g.fleet.count) return; if ((g.fleetIn = (g.fleetIn ?? C.again) - dt) > 0) return; g.fleetIn = null; addCarrier(g);
}
export const headFor = (q, p) => bearingTo(q.x, q.z, p.x, p.z);
