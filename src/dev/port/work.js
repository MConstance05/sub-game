// What a boat in the port lacks, and what the yard has to do on it: both worked out from the boat itself, so that nothing is mended or loaded that isn't there
import { BUOY, LOADS, PODS, SUB, clamp } from '../../sim/constants.js';
import { isLost, room, soundOf } from '../../sim/losses.js';
import { roomIn } from '../../sim/hyper.js';
import { refill, roomFor, rowOf } from '../../sim/silos.js';
import { openPort } from '../../sim/ports.js';
import { P } from './numbers.js';

const short = (has, most) => Number.isFinite(most) && Number.isFinite(has) && has < most;
/** The next things to be loaded: [{ k, big, put }]. `big`: the crane does it, everything else is carried by people. A place that is destroyed gets nothing */
export function lacks(g, s) {
  const out = [], add = (k, big, has, most, put) => { if (short(has, most)) out.push({ k, big, n: most - has, put }); };
  const hatch = (k, key) => () => { const i = s.hatches.findIndex((q, n) => q.k === k && !q.full && !isLost(s, 'c', n)); if (i >= 0) s.hatches[i].full = true; s[key]++; return i < 0 ? null : `c${i}`; };
  const silo = (key) => () => { const was = s.silos.map((q) => q.full); s[key]++; refill(s); const i = s.silos.findIndex((q, n) => q.full && !was[n]); return i < 0 ? null : `n${i}`; };
  add('n', true, s.icbms, roomFor(s, 'n', g.full('icbm')), silo('icbms')); add('d', true, s.deeps, roomFor(s, 'd', g.full('deep')), silo('deeps'));
  add('m', true, s.missiles, roomIn(s, 'm', s.allMissiles), hatch('m', 'missiles')); add('h', true, s.hypers, roomIn(s, 'h', s.allHypers), hatch('h', 'hypers'));
  if (soundOf(s, 't').length) { if (s.racks) { const full = s.stores ?? s.racks; LOADS.forEach((k, i) => add('torpedo', false, s.racks[i], full[i], () => { s.racks[i]++; return null; })); } }
  for (const [k, key, place, of] of [['anti', 'antis', 'a', 'anti'], ['sam', 'sams', 's', 'sam'], ['decoy', 'decoys', 'd', 'decoy'], ['mine', 'mines', 'm', 'mine'], ['buoy', 'buoys', 'b', null], ['rockets', 'salvos', 'r', 'rockets']]) add(k, false, s[key], room(s, place, of ? g.full(of) : BUOY.count), () => { s[key]++; return null; });
  PODS.forEach((k, i) => { if (i) add('pod', false, s.podLeft[i], room(s, 'r', g.full(k)), () => { s.podLeft[i]++; return null; }); });
  return out;
}

/** Which place the crane is going to fill, as its number among its kind, or -1. In the order that `lacks` fills them */
export const slotFor = (s, k) => (k === 'm' || k === 'h' ? s.hatches.findIndex((q, n) => q.k === k && !q.full && !isLost(s, 'c', n)) : rowOf(k === 'd').find((n) => s.silos[n].k === k && !s.silos[n].full && !isLost(s, 'n', n)) ?? -1);
/** Its hatch stands open while the crane is at it */
export function hatchFor(s, c, on) { if (!c || !(c.n >= 0)) return; if (c.k === 'm' || c.k === 'h') { if (on) openPort(s, `c${c.n}`, 0.5); } else s.silos[c.n].open = on; }

/** The list of the yard: [{ z, a, size, holes: [numbers] }], one for each place on the hull, from the bow aft. Holes, the marks of hits and dents that lie together are one piece of work */
export function yardWork(s) {
  const list = [], put = (z, a, size, n = null) => { const q = list.find((o) => Math.abs(o.z - z) < 2.2 && Math.abs(Math.atan2(Math.sin(o.a - a), Math.cos(o.a - a))) < 0.4); if (q) { q.size = Math.max(q.size, size); if (n !== null) q.holes.push(n); } else list.push({ z, a, size, holes: n === null ? [] : [n] }); };
  for (const h of s.dmg?.holes ?? []) put(h.z, h.a, Math.sqrt(h.area) * 2, h.n); for (const [z, a, size] of s.scars) put(z, a, size ?? 1); for (const [z, a] of s.dents) put(z, a, 1);
  return list.sort((p, q) => p.z - q.z);
}
export const yardTime = (s) => clamp(P.repair.base + P.repair.point * (SUB.hull - s.hull) + P.repair.hole * (s.dmg?.holes.length ?? 0), P.repair.least, P.repair.most);
/** How far a piece of work has got, 0 to 1, when the whole repair is at p. As many as `places` are worked on at once */
export function doneOf(i, n, p) { const groups = Math.ceil(n / P.repair.places); return clamp(p * groups - Math.floor(i / P.repair.places), 0, 1); }
const same = (o, z, a) => Math.abs(o.z - z) < 2.3 && Math.abs(Math.atan2(Math.sin(o.a - a), Math.cos(o.a - a))) < 0.41;
/** One place is finished: hole, mark and dent are gone for good. New lists, because the old ones may still be on their way to somebody */
export function finish(s, o) { s.scars = s.scars.filter(([z, a]) => !same(o, z, a)); s.dents = s.dents.filter(([z, a]) => !same(o, z, a)); if (s.dmg) { s.dmg.holes = s.dmg.holes.filter((h) => !o.holes.includes(h.n)); s.dmg.think = 0; } }
