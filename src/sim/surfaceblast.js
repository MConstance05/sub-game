// What a nuclear blast on the surface does to ships and aircraft: an SLBM that comes down, or a jet's nuclear bomb. Within ICBM.radius it is the blast
// itself, at once. Beyond that its shockwave runs on across the sea, weaker and weaker, and does a little as it passes, out to ICBM.shock.reach.
import { ICBM, clamp } from './constants.js';
import { build } from './shipclass.js';
import { waveHit, wreckShip } from './shipwreck.js';
import { hurt } from './jet.js';

const S = ICBM.shock, fades = (d) => clamp((S.reach - d) / (S.reach - ICBM.radius), 0, 1) ** S.bend;
// Hull that a ship loses with its nearest side `d` metres away. 100: it goes down at once
export const shipHarm = (d, carrier = false) => (d <= ICBM.wreck ? 100 : (carrier ? S.carrier : 1) * (d <= ICBM.radius ? S.near[0] + ((S.near[1] - S.near[0]) * (d - ICBM.wreck)) / (ICBM.radius - ICBM.wreck) : S.ship * fades(d)));
// The same for a boat that far away and `depth` metres down, beyond the blast itself
export const shockHarm = (d, depth) => (d <= ICBM.radius ? 0 : S.boat * fades(d) * clamp(1 - depth / S.deep, 0, 1));
// How far a place is from the nearest point of a ship, along its whole length
export function hullGap(q, p) {
  const T = build(q), half = T.length / 2, dx = p.x - q.x, dz = p.z - q.z, s = Math.sin(q.hdg), c = Math.cos(q.hdg), along = clamp(dx * s - dz * c, -half, half);
  return Math.max(0, Math.hypot(dx - s * along, dz + c * along) - T.beam / 2);
}
export function blastShips(g, p, by) {
  for (const q of g.traffic) if (q.kind === 'ship' && !q.down) {
    const d = hullGap(q, p); if (d > ICBM.radius) continue; const harm = shipHarm(d, q.cls === 'carrier');
    if (harm >= 100) wreckShip(g, q, by); else if (!q.lost) waveHit(g, q, harm, by, 'icbm');
  }
  g.shocks.push({ x: p.x, z: p.z, r: S.from, by });
}
// The shockwaves, on their way
export function moveShocks(g, dt) {
  for (const w of g.shocks) {
    const from = w.r; w.r += S.speed * dt; const passed = (d) => d > Math.max(from, ICBM.radius) && d <= w.r; // nearer than that the blast itself has done it
    for (const q of g.traffic) if (q.kind === 'ship' && !q.down && !q.lost) { const d = hullGap(q, w), harm = shipHarm(d, q.cls === 'carrier'); if (passed(d) && harm >= 1) waveHit(g, q, harm, w.by, 'shock', S.parts); }
    for (const s of g.subs.values()) if (s.alive && (s.id === w.by || !g.sameSide(s.id, w.by))) { const d = Math.hypot(s.x - w.x, s.z - w.z), harm = passed(d) ? shockHarm(d, -s.y) : 0; if (harm >= 1) g.strike(s, harm, w.by, 'shock', 0, { x: w.x, y: 0, z: w.z }); }
    for (const q of g.aircraft) if (q.state !== 'fall' && !q.dead) { const d = Math.hypot(q.x - w.x, q.y, q.z - w.z); if (passed(d)) { const much = S.air * fades(d); for (let i = 0, n = q.kind === 'jet' ? 4 : 1; much >= 3 && i < n && q.state !== 'fall'; i++) hurt(g, q, much / n, w.by, null, 'shock'); } }
  }
  g.shocks = g.shocks.filter((w) => w.r < S.reach);
}
