// The aircraft that belong to a carrier, and where each of them stands. This file only keeps the books: who has which spot, what is armed and what is lost.
// flightdeck.js moves them about, and whoever commands the ship gives each one its job.
import { SPOTS, PARKED, CATS } from './carrierplan.js';
import { tugsSeen } from './decktugs.js';

// One entry for each aircraft. at: hangar, deck, air or lost. ready: 1 is armed, repaired and refuelled. job: { kind, x, z, r, target } where it flies.
// craft: what flies in g.aircraft while it is away. An aircraft keeps its spot while it is up, so that no two come back to the same one
export function newWing({ jets, helis }) {
  const wing = [], free = SPOTS.map((s) => s.name);
  const add = (kind, n) => { for (let i = 0; i < n; i++) { const s = SPOTS.find((o) => o.kind === kind && free.includes(o.name)); if (s) free.splice(free.indexOf(s.name), 1); wing.push({ n: wing.length, kind, at: s ? 'deck' : 'hangar', spot: s?.name ?? null, ready: 1, hp: 100, job: null, craft: null }); } };
  add('jet', jets); add('heli', helis); return berths(wing);
}
export const spotOf = (name) => SPOTS.find((s) => s.name === name) ?? null;
// The spot of one that is lost, or that has gone below, is free for another
export const freeSpot = (q, kind) => SPOTS.find((s) => s.kind === kind && !q.wing.some((w) => w.at !== 'lost' && w.spot === s.name) && !q.blocked.includes(s.name)) ?? null;
// Below, each has a bay of its own (BAYS in carrierplan.js) for as long as it stands there: the first that is free, for those come first that the doors show
export function berths(wing) { for (const w of wing) if (w.at !== 'hangar' || w.craft) w.bay = null; for (const w of wing) if (w.at === 'hangar' && !w.craft) for (let n = 0; w.bay == null; n++) if (!wing.some((o) => o.kind === w.kind && o.bay === n)) w.bay = n; return wing; }
export const lose = (w) => { w.at = 'lost'; w.spot = null; w.craft = null; w.job = null; };
// Those that only stand there leave room for the ones that fly: behind the island for a large wing, and on the bow when the second catapult is wanted
export function newParked(jets) {
  const used = new Set(SPOTS.filter((s) => s.kind === 'jet').slice(0, jets).map((s) => s.name)); if (jets > 6) used.add('cat2');
  return PARKED.map((p) => (used.has(p.not) ? -1 : 1)); // -1 not there, 0 wrecked, 1 whole
}
export const spotsSeen = (q) => SPOTS.map((s) => { if (q.wrecks.some((o) => o.spot === s.name)) return 'x'; const w = q.wing.find((o) => o.spot === s.name && o.at === 'deck' && !o.craft); return w ? Math.floor(w.ready * 9) : '-'; }).join('');
export const parkedSeen = (q) => q.parked.map((v) => (v < 0 ? '-' : v)).join('');
// How far an elevator is on its way, for how long it has been going (0 to 1): it sets off and comes to rest gently
const GLIDE = 0.16; export const liftAt = (k) => { const e = GLIDE, v = 1 / (1 - e); return k < e ? (v * k * k) / (2 * e) : k > 1 - e ? 1 - (v * (1 - k) ** 2) / (2 * e) : v * (k - e / 2); };
export const newDeck = () => ({ el: [0, 0, 0], jbd: CATS.map(() => 0), wires: 1, blocked: [], wrecks: [] }); // elevators: 1 is down. jbd: the blast deflectors, 1 is up. blocked: spots with a wreck or a hole

// What a player's game needs to draw it. sp: for each spot, '-' nobody stands there, 0 to 9 how far that aircraft is armed, x a wreck. jm: its jammer runs. pk: those that never fly. tu: the tugs (decktugs.js). hg: those below: their bay, 0 for a jet and 1 for a helicopter, and 0 to 9 how whole they are
export function carrierSeen(q) {
  const hg = berths(q.wing).filter((w) => w.bay !== null).map((w) => [w.bay, w.kind === 'jet' ? 0 : 1, w.hp >= 100 ? 9 : Math.max(0, Math.min(8, Math.floor(w.hp / 11.2)))]);
  const tu = tugsSeen(q.tugs); return { cl: 1, cvn: { el: q.el.map((v) => Math.round(liftAt(v) * 1000) / 1000), jb: [...q.jbd], wr: q.wires, ...(tu && { tu }),
    ...(q.jam?.on && { jm: 1 }), ...(hg.length && { hg }), sp: spotsSeen(q), pk: parkedSeen(q) } };
}
