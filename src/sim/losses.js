// Which of a submarine's weapon places are still there. A place is one hatch, silo, tube, door or launcher, named as in the lists of open hatches: 'c3' is
// the fourth cruise hatch, 'n0' the first silo. One that is blown away stays so until the round is over, whatever becomes of the hole that shows it:
// `s.razed` holds the names (not `lost`: on ships that means the whole ship), and nothing in the game takes one out again. Everything that fires asks here which place is next, and what is lost goes with it.
import { CRUISE, AIRDEFENCE, SILOS, COUNTERS, TUBES, DECOYS, MINEPORTS, BUOYHATCH, LAUNCHER, DECK } from './ports.js';
import { ANTI, HYPER, ICBM, MISSILE, SCAN, SUB, PODS } from './constants.js';

export const PLACES = { c: CRUISE, s: AIRDEFENCE, n: SILOS, a: COUNTERS, t: TUBES, d: DECOYS, m: MINEPORTS, b: [BUOYHATCH], p: [[SCAN.tube.x + 2.3, SCAN.tube.y, SCAN.tube.z]], r: [[0, DECK, LAUNCHER.z]] };
const HELD = { c: null, n: null, s: 'sams', a: 'antis' }; // the stock that lies in the places themselves. Silos and cruise hatches know what each one holds
export const isLost = (s, kind, n) => s.razed.has(kind + n);
export const soundOf = (s, kind) => PLACES[kind].map((_, n) => n).filter((n) => !isLost(s, kind, n));
export const allLost = (lost, kind) => PLACES[kind].every((_, n) => lost.has(kind + n));

// Places of a kind that are used in turn: the next one after `used` that is still there. Afterwards `used` counts from the one behind it. -1: none is left
export function inTurn(s, kind, key) {
  const n = PLACES[kind].length; for (let k = 0; k < n; k++) if (!isLost(s, kind, (s.used[key] + k) % n)) { s.used[key] += k; return s.used[key] % n; }
  return -1;
}
// Which of them hold a weapon: the first `left` in turn that are still there. For the rules and for the captain's panel
export function loadedIn(kind, used, left, lost) {
  const n = PLACES[kind].length, out = new Set(); for (let k = 0; k < n && out.size < left; k++) if (!lost.has(kind + ((used + k) % n))) out.add((used + k) % n);
  return out;
}
// How many can be put back when practice fills a boat again: no more than there are places for, where each has a place of its own
export const room = (s, kind, most) => { const n = soundOf(s, kind).length; return n === 0 ? 0 : most <= PLACES[kind].length ? Math.min(most, n) : most; };

// The places whose middle lies inside a hole [distance along the hull, angle, size]. The edge of a hole is ragged, between 0.34 and 0.68 of its size from the middle (hull.js): half way counts
export const REACH = 0.51;
const bow = (z) => Math.sqrt(Math.max(0, 1 - Math.min(1, (-39 - z) / 16) ** 2.3)), radius = (z) => SUB.radius * (z < -39 ? bow(z) : z < 17 ? 1 : 1 - 0.82 * ((z - 17) / 38) ** 1.75);
export function placesUnder([z, a, size]) {
  const x = Math.sin(a) * radius(z), y = Math.cos(a) * radius(z), out = [];
  for (const kind in PLACES) PLACES[kind].forEach(([u, v, w], n) => { if (Math.hypot(u - x, v - y, w - z) < REACH * size) out.push(kind + n); });
  return out;
}

// Takes a place away for good, with the weapon that lies in it. Nothing is lost twice
export function lose(g, s, names) {
  const fresh = names.filter((p) => !s.razed.has(p)); if (!fresh.length) return [];
  for (const p of fresh) {
    const kind = p[0], n = +p.slice(1);
    if (kind === 's' || kind === 'a') { const k = HELD[kind], used = kind === 's' ? 'sam' : 'anti'; if (loadedIn(kind, s.used[used], s[k], s.razed).has(n)) s[k]--; }
    if (kind === 'c') { const q = s.hatches[n]; if (q.full && q.k) { if (q.k === 'h') s.hypers--; else s.missiles--; } q.full = false; }
    if (kind === 'n') { const q = s.silos[n]; for (const b of [s.bay, ...s.bays]) if (b && b.n === n && !b.gone) g.shutBay(s, b); if (q.full && q.k) { if (q.k === 'd') s.deeps--; else s.icbms--; } q.full = q.open = false; }
    if (kind === 't') { if (s.tubes[n] === 0 && s.racks) s.racks[s.load]--; s.tubes[n] = -1; if (s.swap) s.swap.tubes[n] = -1; }
    s.razed.add(p);
  }
  // With the last place of a kind gone, whatever is left of it on board can't be used any more
  const none = (kind) => soundOf(s, kind).length === 0, holds = (k) => s.hatches.some((q, n) => q.k === k && !isLost(s, 'c', n)), silo = (k) => s.silos.some((q, n) => q.k === k && !isLost(s, 'n', n));
  if (!holds('m')) s.missiles = 0; if (!holds('h')) s.hypers = 0; if (!silo('n')) s.icbms = 0; if (!silo('d')) s.deeps = 0;
  if (none('s')) s.sams = 0; if (none('a')) s.antis = 0; if (none('m')) s.mines = 0; if (none('d')) s.decoys = 0; if (none('b')) s.buoys = 0;
  if (none('r')) { s.salvos = 0; s.podLeft = PODS.map(() => 0); }
  // In practice a kind that runs out is filled up again after a while: also when the last one was not fired but destroyed, as long as there are places to fill
  if (g.practice) {
    if (s.antis === 0 && !none('a')) s.antiRestock ||= ANTI.restock; if (s.missiles === 0 && holds('m')) s.restock ||= MISSILE.restock; if (s.hypers === 0 && holds('h')) s.hyperRestock ||= HYPER.restock;
    if (s.icbms === 0 && silo('n')) s.icbmRestock ||= ICBM.restock; if (s.deeps === 0 && silo('d')) s.deepRestock ||= ICBM.restock;
  }
  g.emit({ e: 'lost', p: fresh }, [s.id]); return fresh;
}
export const lostOf = (s) => (s.razed.size ? { xp: [...s.razed] } : null); // for a snapshot
// 'Surface-to-air hatches 3 and 4, decoy tube 1'
const CALLED = { c: 'cruise missile hatch', s: 'surface-to-air hatch', n: 'silo', a: 'anti-missile hatch', t: 'torpedo tube', d: 'decoy tube', m: 'mine hatch', b: 'radio buoy hatch', p: 'SeaScan door', r: 'launcher' };
export function lostNames(names) {
  const by = new Map(); for (const p of names) by.set(p[0], [...(by.get(p[0]) ?? []), +p.slice(1) + 1]);
  const text = [...by].map(([k, n]) => `${CALLED[k]}${n.length > 1 ? (CALLED[k].endsWith('h') ? 'es' : 's') : ''}${PLACES[k].length > 1 ? ` ${n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n[0]}` : ''}`).join(', ');
  return text[0].toUpperCase() + text.slice(1);
}
