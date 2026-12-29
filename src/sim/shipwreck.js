// What weapons do to a cargo ship. The hull is six holds with watertight walls between them. A hole below the water floods
// the hold it opens, and the weight there pulls the ship down, over to one side, and down by the bow or the stern. Hits above
// the water wreck the cargo and start fires. Two torpedoes close together near the middle break its back.
import { clamp, wrapAngle, bearingTo } from './constants.js';
import { build } from './shipclass.js';
import { inCarrier, halfWide, onDeck, DECK } from './carrierplan.js';
import { carrierSeen } from './airwing.js';
import { hurtParts, shakeParts, burnAll, partsSeen } from './shipparts.js';
import { hurtAboard, sweepDeck } from './carrierdamage.js';

export { build };

export const whole = () => ({ hull: 100, pitch: 0, holds: [0, 0, 0, 0, 0, 0], leaks: [0, 0, 0, 0, 0, 0], hits: [], roll: 0, vy: 0, fire: 0, cut: null, fold: 0, lost: false, down: false, rest: 0, lean: 0 });
export const afloat = (q) => q.kind === 'ship' && !q.down && q.y > -14;

// A place in the ship's own directions: x to starboard, y up from the waterline, z from the bow (-) to the stern (+)
export function inShip(q, p) {
  const dx = p.x - q.x, dz = p.z - q.z, s = Math.sin(q.hdg), c = Math.cos(q.hdg), z = -(dx * s - dz * c);
  return { x: dx * c + dz * s, y: p.y - q.y + Math.sin(q.pitch) * z, z };
}
// How high the ship stands above the water at a place along it
const height = (q, z) => (q.war ? (z > -34 && z < 52 ? (z < 8 ? 24 : 17) : 9) : z > 48 && z < 72 ? 34 : z > 74 || z < -78 ? 14 : z < -60 ? 16 : 21);
// The ship a weapon has run into, if any
export function shipAt(g, p) {
  for (const q of g.traffic) {
    if (q.kind !== 'ship' || q.down) continue;
    if (q.cls === 'carrier') { if (Math.abs(p.x - q.x) < 180 && Math.abs(p.z - q.z) < 180 && inCarrier(inShip(q, p), 1)) return q; continue; }
    if (Math.abs(p.x - q.x) > 110 || Math.abs(p.z - q.z) > 110) continue;
    const T = build(q), HALF = T.length / 2, l = inShip(q, p), fore = clamp((l.z + HALF) / 32, 0, 1) ** 0.6; // narrow at the bow
    if (Math.abs(l.z) < HALF && Math.abs(l.x) < (T.beam / 2) * fore + 1 && l.y > -T.draught - 1.5 && l.y < height(q, l.z)) return q;
  }
  return null;
}

export function hitShip(g, q, p, kind, owner) {
  const T = build(q), D = T.damage, HALF = T.length / 2, WIDE = T.beam / 2;
  const l = inShip(q, p), low = kind === 'torpedo' || l.y < 0, big = D[kind], z = clamp(l.z, -HALF + 6, HALF - 6), fore = clamp((z + HALF) / 32, 0, 1) ** 0.6, flat = q.cls === 'carrier'; // flat: with a deck from end to end
  const side = Math.abs(l.x) > 1 ? Math.sign(l.x) : g.random() < 0.5 ? 1 : -1, x = flat ? (low ? side * halfWide(z, l.y) : l.y > DECK - 4 || onDeck(l.x, z) ? l.x : clamp(l.x, -halfWide(z, l.y), halfWide(z, l.y))) : low ? side * WIDE * fore : clamp(l.x, -WIDE + 3, WIDE - 3), y = flat && !low ? l.y : low ? clamp(l.y, 2 - T.draught, -2) : kind === 'rocket' || kind === 'hellfire' || kind === 'gun' || kind === 'sdb' ? l.y : Math.max(3, l.y - 6);
  if (q.hits.length >= D.most) q.hits.splice(q.hits.findIndex((h) => h[4] === 2) >= 0 ? q.hits.findIndex((h) => h[4] === 2) : 0, 1);
  q.hits.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(z * 10) / 10, big.hole, { torpedo: 0, missile: 1, rocket: 2, hellfire: 2, gun: 2, bomb: 1, sdb: 2 }[kind]]);
  q.hull = Math.max(0, q.hull - big.harm); q.lean += (low ? side : 0) * big.leak;
  const k = clamp(Math.floor((z + HALF) / (HALF / 3)), 0, 5), leak = big.leak * (low ? 1 : 0.35);
  q.leaks[k] += leak; if (k > 0) q.leaks[k - 1] += leak * 0.25; if (k < 5) q.leaks[k + 1] += leak * 0.25;
  if (q.war) hurtParts(g, q, { x, y, z }, kind, big.hole, low ? 0 : big.fire); if (!low) q.fire = Math.min(1, q.fire + big.fire);
  if (flat) hurtAboard(g, q, { x, y: l.y, z }, kind);
  const near = low && Math.abs(z) < (flat ? 100 : 48) && q.hits.filter((h) => h[4] === 0 && Math.abs(h[2] - z) < D.snap).length >= (D.breaks ?? 2);
  if (near && q.cut === null) { q.cut = Math.round(z); q.hull = 0; g.emit({ e: 'shipBreak', x: Math.round(q.x), z: Math.round(q.z), i: q.id, ...(q.war && { w: 1 }), ...(q.cls && { cl: 1 }) }); }
  q.noise = 0.85; // everyone hears it
  if (owner) q.by = owner;
  g.emit({ e: 'shipHit', i: q.id, ...(q.war && { w: 1 }), ...(q.cls && { cl: 1 }), own: owner, k: kind, x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z), hl: Math.round(q.hull) });
  if (q.hull <= 0) doom(g, q);
}
export function doom(g, q) {
  if (q.lost) return;
  q.lost = true; q.lostAt = g.time;
  g.emit({ e: 'shipLost', i: q.id, ...(q.war && { w: 1 }), ...(q.cls && { cl: 1 }), own: q.by ?? null });
}
export function wreckShip(g, q, by) { if (q.kind === 'ship' && !q.down) { q.by = by; q.cut ??= Math.round((g.random() - 0.5) * 40); q.hull = 0; q.leaks = q.leaks.map(() => 0.12); q.fire = 1; if (q.war) burnAll(q); doom(g, q); } }

// A great wave breaks over it: the hull is wrenched and cargo goes, and enough of that is the end of it
export function waveHit(g, q, harm, by, cause = 'tide', shake = 1) { // shake: how much harder it is on what stands on deck
  q.hull = Math.max(0, q.hull - harm); q.noise = 0.85; if (by) q.by = by; if (q.war) shakeParts(g, q, (harm * shake) / 100); if (q.cls) sweepDeck(g, q, harm);
  g.emit({ e: 'shipHit', i: q.id, ...(q.war && { w: 1 }), ...(q.cls && { cl: 1 }), own: by, k: cause, x: Math.round(q.x), y: 6, z: Math.round(q.z), hl: Math.round(q.hull) });
  if (q.hull <= 0) wreckShip(g, q, by);
}

// Water coming in, and what it does to how the ship lies
export function flood(g, q, dt) {
  const T = build(q), D = T.damage, middle = (k) => (k - 2.5) * (T.length / 6); // where a hold is, from the bow (-) to the stern (+)
  if (q.down) return;
  let sum = 0, pull = 0;
  for (let k = 0; k < 6; k++) {
    if (q.lost) q.leaks[k] = Math.max(q.leaks[k], D.doom * (q.cut === null ? 1 : 1.7) * (1 + 0.6 * Math.sign(q.trim ?? 0) * (k - 2.5) / 2.5)); // the walls give way one after another
    q.holds[k] = Math.min(q.lost || q.leaks[k] > 0.03 ? 1 : D.seep, q.holds[k] + q.leaks[k] * dt * (1 - 0.5 * q.holds[k])); sum += q.holds[k]; pull += q.holds[k] * middle(k);
  }
  const full = sum / 6; q.trim ??= 0; if (Math.abs(pull) > 1) q.trim = Math.sign(pull);
  if (!q.lost && full > D.sinks) { q.hull = 0; doom(g, q); }
  // Down by the end where the water is, and over to the side that was hit
  const over = full > D.sinks ? (full - D.sinks) / (1 - D.sinks) : 0, tip = clamp(pull * (D.tip ?? 0.00085), -0.16, 0.16) * (q.cut === null ? 1 : 0.3), lean = clamp(q.lean * 1.6, -0.3, 0.3) * Math.min(1, full * 4);
  const steep = q.cut === null ? q.trim * over ** 1.5 * 0.75 : 0;
  q.pitch += (tip + steep - q.pitch) * Math.min(1, dt * 0.35); q.roll += (lean * (1 + over * 2) - q.roll) * Math.min(1, dt * 0.25);
  if (q.cut !== null) q.fold = q.rest > 0 ? Math.max(0.12, q.fold - dt * 0.12) : q.fold < D.fold ? Math.min(D.fold, q.fold + dt * (D.folds ?? 0.035) * (1 + q.fold * 3)) : Math.min(D.fold + 0.36, q.fold + dt * 0.012); // past that it only tells how long the halves have been filling
  q.v = Math.max(0, q.v - (q.lost ? 0.35 : q.war ? 0 : Math.max(0, q.v - T.speed * clamp(q.hull / 100 - 0.15, 0, 1)) * 0.1) * dt);
  if (!q.war) q.fire = Math.max(0, q.fire - dt * (q.y < -9 ? 0.3 : 0.0035));
  if (!q.lost || q.y > -9 && over < 0.55) { q.y += (-full * (D.sag ?? 11) - q.y) * Math.min(1, dt * 0.3); q.vy = 0; }
  else { q.vy = Math.max(-D.fall, q.vy - 0.55 * dt); q.y += q.vy * dt; }
  if (!q.gone && q.y < -30) { q.gone = true; q.noise = 0; g.emit({ e: 'shipSunk', i: q.id, ...(q.war && { w: 1 }), ...(q.cls && { cl: 1 }), own: q.by ?? null, x: Math.round(q.x), z: Math.round(q.z) }); }
  const floor = g.terrain.heightAt(q.x, q.z);
  if (q.y < -20 && q.y - T.draught < floor + 2) { // it settles on the sea floor
    q.y = Math.max(q.y, floor + T.draught - 4); q.vy = 0; q.rest += dt; q.v = 0;
    const s = Math.sin(q.hdg), c = Math.cos(q.hdg), a = g.terrain.heightAt(q.x + s * 60, q.z - c * 60), b = g.terrain.heightAt(q.x - s * 60, q.z + c * 60);
    q.pitch += (clamp(Math.atan2(a - b, 120), -0.5, 0.5) - q.pitch) * Math.min(1, dt * 0.8);
    if (q.rest === dt || !q.thud) { q.thud = true; g.emit({ e: 'shipDown', x: Math.round(q.x), y: Math.round(floor), z: Math.round(q.z) }); }
    if (q.rest > 6) q.down = true;
  }
}

// Steers a torpedo that was fired at a ship: where it has to go to meet it
export function toShip(t) {
  const q = t.ship; if (!afloat(q)) { t.ship = null; return null; }
  const s = Math.sin(q.hdg), c = Math.cos(q.hdg), bx = q.x + s * t.spot, bz = q.z - c * t.spot;
  let x = bx, z = bz; for (let i = 0; i < 3; i++) { const w = Math.hypot(x - t.x, z - t.z) / Math.max(20, t.v); x = bx + s * q.v * w; z = bz - c * q.v * w; }
  const d = Math.hypot(x - t.x, z - t.z), b = bearingTo(t.x, t.z, x, z);
  if (d < 130 && d > 25 && Math.abs(wrapAngle(b - t.hdg)) > 1.5) { t.ship = null; return null; } // gone past
  return { hdg: b, pitch: Math.atan2(q.y - build(q).draught * 0.6 - t.y, d) };
}

// The part of it that a player's game needs for drawing: fv is the fire, ht the holes, br the break and fo how far it has folded
export const shipSeen = (q) => ({ ...(q.war ? { w: 1, gy: Math.round(q.gunAt * 100) / 100, ru: Math.round(q.rud * 100) / 100, ...(q.pad ? { hd: q.pad } : {}), ...(q.cls ? carrierSeen(q) : {}), ...partsSeen(q) } : {}), r: Math.round(q.roll * 1000) / 1000, hl: Math.round(q.hull), ...(q.hits.length ? { ht: [...q.hits] } : {}), ...(q.fire > 0 ? { fv: Math.round(q.fire * 20) / 20 } : {}), ...(q.cut !== null ? { br: q.cut, fo: Math.round(q.fold * 1000) / 1000 } : {}), ...(q.lost ? { lo: 1 } : {}) });
