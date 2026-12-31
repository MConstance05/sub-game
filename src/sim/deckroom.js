// Who may go where on the deck of an aircraft carrier, and when. There is one lane beside the landing strip, and jets use it both ways. Whoever sets off is told how far it can go without standing
// in the way of those that set off before it: it rolls up to there and waits, so nobody ever meets another nose to nose, and nobody waits for one that needs a different piece of the deck.
// The same ways also say how long somebody will be in the strip, so that the next one can already be on its way down.
import { DECK, STRIP } from './carrierplan.js';
import { along, tugAt, PACE } from './deckway.js';

// The room an aircraft takes up on deck: its body and its wings, as boxes [ahead, half across, half along], and whether two of them meet
const BODY = { jet: [[0, 1.8, 8.8], [3.2, 7, 2.2], [7.2, 4.4, 1.6]], heli: [[2.5, 1.6, 9]], body: [[0, 1.8, 8.8]], folded: [[0, 1.8, 8.8], [3.2, 4.5, 2.2], [7.2, 4.4, 1.6]] }; // body: without the wings, which pass over a tug. folded: as it comes up on an elevator
const box = (x, z, h, w, l) => ({ x, z, s: Math.sin(h), c: Math.cos(h), w, l, r: Math.hypot(w, l) });
export const car = (t, more = 0) => box(t.x, t.z, t.h, 1.2 + more, 2.3 + more); // a tug
export const room = (m, p, more) => { const s = Math.sin(p.h), c = Math.cos(p.h), l = BODY[m.kind].map(([b, w, l]) => box(p.x - b * s, p.z + b * c, p.h, w + more * 0.6, l + more * 1.6)); if (m.tug) l.push(car(tugAt(p, m.kind === 'heli' ? 'heli' : 'jet'))); return l; };
// Two boxes are apart when there is a gap between them along a side of either
const apart = (a, b, dx, dz) => { const k = Math.abs(a.s * b.s + a.c * b.c), q = Math.abs(a.s * b.c - a.c * b.s); return Math.abs(dx * a.c + dz * a.s) > a.w + b.w * k + b.l * q || Math.abs(dz * a.c - dx * a.s) > a.l + b.l * k + b.w * q || Math.abs(dx * b.c + dz * b.s) > b.w + a.w * k + a.l * q || Math.abs(dz * b.c - dx * b.s) > b.l + a.l * k + a.w * q; };
export function meet(p, q) { for (const a of p) for (const b of q) { const dx = a.x - b.x, dz = a.z - b.z, r = a.r + b.r; if (dx * dx + dz * dz < r * r && !apart(a, b, dx, dz)) return true; } return false; }

// ---- by place -----------------------------------------------------------------------
const EVERY = 3, WIDE = 32; // metres between two places that are looked at, and how far apart two aircraft with their tugs surely don't touch
// The room somebody needs all along a way, worked out once for each way: [metres, x, z, boxes]. `more`: with room to spare
export function swept(w, tug = 0, more = 0) { const key = `sweep${tug}${more}`; if (!w[key]) { w[key] = []; for (let s = 0; ; s += EVERY) { const e = Math.min(s, w.len), p = along(w, e); w[key].push([e, p.x, p.z, room({ kind: w.kind, tug }, p, more)]); if (e >= w.len) break; } } return w[key]; }
// All that `o` still needs until it is where it wants to be. `soon`: without what it will have left behind in so many seconds
export const needs = (o, soon = 0) => [...(o.way ? swept(o.way, o.tug ? 1 : 0).filter(([s]) => s > o.s - 1 + o.v * soon) : []), ...(o.then ? swept(o.then, 1) : []), ...(soon && o.v > 1 ? [] : [[0, o.x, o.z, room(o, { ...o, g: o.ta }, 0)]])];
// Where along `w`, from `s` on, somebody is in the way of `list`: the first and the last place, or null
export function touches(w, s, list, tug = 0) {
  if (!list.length) return null; let a = null, b = null; for (const [d, x, z, l] of swept(w, tug, 1)) { if (d < s) continue; for (const o of list) { const dx = o[1] - x, dz = o[2] - z; if (dx * dx + dz * dz < WIDE * WIDE && meet(l, o[3])) { a ??= d; b = d; break; } } } return a === null ? null : [a, b];
}
export const moving = (o) => !o.dead && o.turn !== undefined && o.y > DECK - 1 && !['hook', 'shot'].includes(o.act);
// How far `m` can go along `w` before it is in the way of somebody that set off before it and comes the other way
export function until(q, m, w, s = 0, tug = 0) {
  let far = Infinity; for (const o of q.movers) if (o !== m && moving(o) && o.dir !== m.dir && (m.turn === undefined || o.turn < m.turn)) { const t = touches(w, s, needs(o), tug); if (t) far = Math.min(far, t[0] - EVERY); } return far;
}

// ---- by time ------------------------------------------------------------------------
// Seconds from the beginning of a way to each of its places, as somebody rolls who sets off from there
function clock(w, most) { if (!w.clock) { w.clock = [0]; const n = w.pts.length - 1, ds = w.len / n; let v = 0.5; for (let i = 1; i <= n; i++) { v = Math.min(Math.sqrt(v * v + 2 * PACE.gain * 0.8 * ds), most, Math.max(0.5, w.pts[i][5])); w.clock.push(w.clock[i - 1] + ds / v); } } return w.clock; }
export const seconds = (w, from, to, most) => { const c = clock(w, most), at = (s) => c[Math.min(c.length - 1, Math.max(0, Math.round((s / w.len) * (c.length - 1))))]; return at(to) - at(from); };
const LENGTH = Math.hypot(STRIP.to[0] - STRIP.from[0], STRIP.to[1] - STRIP.from[1]), sn = Math.sin(STRIP.hdg), cs = Math.cos(STRIP.hdg);
// Is that place in the strip, or so near that a wing would be?
export const inStripAt = (x, z) => { const dx = x - STRIP.from[0], dz = z - STRIP.from[1], s = dx * sn - dz * cs; return Math.abs(dx * cs + dz * sn) < STRIP.wide / 2 + 6.5 && s > -10 && s < LENGTH; };
// The metres of a way after which it is out of the strip for good, 0 when it never is in it
export const leavesStrip = (w) => { if (w.out === undefined) { w.out = 0; w.pts.forEach(([x, z], i) => { if (inStripAt(x, z)) w.out = ((i + 1) / (w.pts.length - 1)) * w.len; }); } return w.out; };
