// Where weapons have marked a submarine's hull: holes, and dents where the blast was too weak or too far off to break it open
import { DENT, clamp } from './constants.js';
import { boatOf } from '../boats/index.js';
import { lose, placesUnder } from './losses.js';

const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
const HOLES = 6; // MAX_SCARS in hull.js
const NUKES = ['icbm', 'jetnuke', 'deep', 'nuketorp'];
// The place on the hull that faces a blast: distance along it (bow negative), angle from the top (growing to starboard)
export function facing(s, at) {
  const [fore, aft] = boatOf(s).probes.marks, cp = Math.cos(s.pitch), dx = at.x - s.x, dy = at.y - s.y, dz = at.z - s.z, ahead = dx * Math.sin(s.hdg) - dz * Math.cos(s.hdg);
  return [clamp(-(ahead * cp + dy * Math.sin(s.pitch)), fore, aft), Math.atan2(dx * Math.cos(s.hdg) + dz * Math.sin(s.hdg), dy * cp - ahead * Math.sin(s.pitch))];
}
// A boat with rooms of its own (src/sim/boatrules.js) may be opened on deck as well; only the sail is spared
const offSail = (g, a, least, more, s, z) => (s.dmg && (z < boatOf(s).sail.from - 2 || z > boatOf(s).sail.to + 2) ? a : Math.abs(a) < least ? (a < 0 ? -1 : 1) * (least + g.random() * more) : a); // clear of the sail and the hatches
const apart = (s, [z, a], [y, b]) => Math.hypot(z - y, boatOf(s).hull.radius * Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export function hole(g, s, at, cause) {
  const [z, b] = facing(s, at), a = offSail(g, b, 0.75, 0.35, s, z), size = (NUKES.includes(cause) ? 6 : cause === 'missile' ? 5.4 : 4.6) + g.random() * 0.9;
  // Weapon places inside it are gone for good. There can be six holes: the oldest that shows no lost place makes room, and if all of them do the seventh blast only leaves a dent
  const mark = [r1(z), r2(a), r1(size)], full = s.scars.length >= HOLES, old = full ? s.scars.findIndex((q) => !placesUnder(q, s).length) : -1;
  if (full && old < 0) return dent(g, s, at, 1);
  if (full) s.scars.splice(old, 1); s.scars.push(mark); lose(g, s, placesUnder(mark, s)); s.dents = s.dents.filter((d) => apart(s, d, [z, a]) > size * 0.45); return z;
}
// much: 0 to 1, how hard it was pressed in. Struck in the same place again, a dent gets deeper and wider instead of there being two
export const dent = (g, s, at, much, wide = 0) => dentAt(g, s, ...facing(s, at), much, wide);
export function dentAt(g, s, z, b, much, wide = 0) { // by its place on the hull
  const a = offSail(g, b, 0.7, 0.2, s, z), m = clamp(much, 0.12, 1), size = 2.7 + 2.6 * m + wide + g.random() * 0.8, old = s.dents.find((d) => apart(s, d, [z, a]) < Math.max(d[2], size) * 0.55);
  if (old) { s.dents = s.dents.map((d) => (d === old ? [d[0], d[1], r1(Math.min(8, Math.max(d[2], size) + 0.5)), r2(Math.min(1, Math.max(d[3], m) + Math.min(d[3], m) * 0.4))] : d)); return z; }
  s.dents = [...s.dents, [r1(z), r2(a), r1(size), r2(m)]].slice(-DENT.most); return z;
}
export const dentOf = (g, s, at, damage, cause) => dent(g, s, at, 0.2 + damage / 45, NUKES.includes(cause) ? 2.2 : 0);
// A torpedo or a mine that went off beside boats: at a decoy, against the sea bed, or stopped on its way
export function nearBlast(g, p, but) {
  for (const s of g.subs.values()) if (s.alive && s !== but) { const d = g.hullPoint(s, p.x, p.y, p.z).d - boatOf(s).hull.radius; if (d < DENT.near && !g.terrain.lineBlocked(p.x, p.y + 2, p.z, s.x, s.y, s.z)) dent(g, s, p, 0.85 * (1 - Math.max(0, d) / DENT.near) ** 1.3); }
}
export const dentsOf = (s) => (s.dents.length ? { dt: s.dents } : null); // for a snapshot
