// The computer in command of a carrier. It only writes orders: q.order for the ship, and the job of each aircraft in q.wing. This is the simplest captain
// there can be, who keeps to deep water and turns away from what is near.
import { CARRIER, WORLD, bearingTo } from './constants.js';
import { steerFor, openWater } from './warship.js';

export function carrierCaptain(g, q) {
  const danger = g.torpedoes.find((t) => !t.dead && !g.sameSide(t.owner, q.cid) && Math.hypot(t.x - q.x, t.z - q.z) < 1100) ?? [...g.contacts.get(q.cid) ?? []].filter(([id, c]) => c.heard && c.solved > 0.6 && g.time - c.heard.at < 20 && !g.sameSide(id, q.cid)).map(([, c]) => c.heard).sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z))[0];
  if (danger && Math.hypot(danger.x - q.x, danger.z - q.z) < 1600) { q.goal = null; if (!(q.fled > g.time) || !openWater(g, q, q.course)) { steerFor(g, q, bearingTo(danger.x, danger.z, q.x, q.z)); q.fled = g.time + 6; } q.order = { hdg: q.course, v: CARRIER.dash }; return; }
  if (!q.goal || Math.hypot(q.goal.x - q.x, q.goal.z - q.z) < 450) { const a = g.random() * 6.283, d = Math.sqrt(g.random()) * WORLD.battleRadius * 0.7; q.goal = { x: Math.sin(a) * d, z: Math.cos(a) * d }; }
  steerFor(g, q, bearingTo(q.x, q.z, q.goal.x, q.goal.z)); q.order = { hdg: q.course, v: CARRIER.patrol };
}
