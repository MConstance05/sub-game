// The sixteen silos on the back: which kind of nuclear missile each one holds, whether it is still there, and how far its hatch is open.
// The captain can open them by hand at launch depth, which nobody else is told of and which makes its launch a little quicker, also while that is already being prepared.
import { SILOS } from './ports.js';
import { isLost } from './losses.js';
import { ICBM, PLAN, SUB, clamp } from './constants.js';

const N = SILOS.length, HALF = N / 2, r3 = (v) => Math.round(v * 1000) / 1000;
// Each kind has a row of its own, and once that is full it goes on along the other row from the far end
export const rowOf = (deep) => Array.from({ length: N }, (_, i) => (i < HALF ? i * 2 + (deep ? 1 : 0) : (N - 1 - i) * 2 + (deep ? 0 : 1)));
const baysOf = (s) => [s.bay, ...s.bays].filter(Boolean);

// How they are filled at the start. A kind without a limit takes what the other leaves of its own row, and at least one silo
export function layOut(icbms, deeps) {
  const list = Array.from({ length: N }, () => ({ k: null, full: false, open: false, v: 0 })), kinds = [['n', icbms], ['d', deeps]].sort((a, b) => a[1] - b[1]);
  kinds.forEach(([k, most], i) => {
    const keep = i === 0 && kinds[1][1] > 0 ? 1 : 0; let left = Math.min(most, most === Infinity ? HALF : N - keep);
    for (const n of rowOf(k === 'd')) if (left > 0 && !list[n].k) { list[n].k = k; list[n].full = true; left--; }
  });
  return list;
}
// Puts missiles back in empty silos that nothing is using, as many as are on board
export function refill(s) {
  const busy = new Set(baysOf(s).map((b) => b.n));
  for (const [k, has] of [['n', s.icbms], ['d', s.deeps]]) {
    let left = has - s.silos.filter((q) => q.k === k && q.full).length;
    for (const n of rowOf(k === 'd')) { const q = s.silos[n]; if (left > 0 && q.k === k && !q.full && !busy.has(n) && !isLost(s, 'n', n)) { q.full = true; left--; } }
  }
}
// How many of a kind there are silos left for
export const roomFor = (s, k, most) => { const n = s.silos.filter((q, i) => q.k === k && !isLost(s, 'n', i)).length; return n ? (most === Infinity ? most : Math.min(most, n)) : 0; };
// The next one of its kind to be used: one that stands open first. -1: there is none
export function siloFor(s, deep) {
  const busy = new Set(baysOf(s).map((b) => b.n)), row = rowOf(deep).filter((n) => !busy.has(n) && !isLost(s, 'n', n)), k = deep ? 'd' : 'n', ready = row.filter((n) => s.silos[n].k === k && s.silos[n].full);
  return ready.find((n) => isOpen(s, n)) ?? ready.sort((a, b) => s.silos[b].v - s.silos[a].v)[0] ?? row.find((n) => s.silos[n].k === k) ?? row[0] ?? -1;
}
export const isOpen = (s, n) => s.silos[n].open && s.silos[n].v === 1;
// The captain opens or shuts one, or all sixteen
export function orderHatch(s, m) {
  if (!Number.isInteger(m.n) || !s.silos[m.n] || (m.on && -s.y > SUB.missileDepth)) return;
  s.silos.forEach((q, n) => { if ((m.all === true || n === m.n) && !isLost(s, 'n', n)) q.open = m.on === true; });
}
// Settles how far each nuclear missile being prepared has got, `t`. One whose silo stands open, or is ordered open by hand before its own last
// seconds have begun, is further along, once, but never leaves before its hatch is fully open. Shutting it again before it stood open undoes that.
// They leave a few seconds apart, the one that is ready soonest first
export function lineUp(s, fresh = false) {
  const all = baysOf(s), wait = all.filter((b) => !b.gone && !b.open); let changed = fresh;
  for (const b of wait) { b.stood ||= isOpen(s, b.n); const early = b.stood || s.silos[b.n].open; if (early !== b.early) { b.early = early; changed = true; } }
  if (!changed || !wait.length) return;
  const own = (b) => b.base + (b.early ? ICBM.saves : 0), rest = all.filter((b) => !wait.includes(b)); wait.sort((p, q) => own(q) - own(p) || q.t - p.t);
  let last = Math.min(Infinity, ...rest.filter((b) => !b.kept).map((b) => b.t));
  for (const b of wait) { last = b.t = Math.min(own(b), last - PLAN.apart, b.early ? ICBM.prepare - ICBM.open * (1 - s.silos[b.n].v) : Infinity); b.all = fresh ? ICBM.prepare - b.t : Math.max(b.all, ICBM.prepare - b.t); }
  const list = [...rest, ...wait]; if (s.bay) s.bay = list.shift(); s.bays = list;
}
export function workSilos(s, dt) {
  const deep = -s.y > ICBM.abort, bays = baysOf(s);
  s.silos.forEach((q, n) => {
    if (deep) q.open = false;
    const on = q.open || bays.some((b) => b.n === n && b.open && b.t < b.end);
    if (on ? q.v < 1 : q.v > 0) q.v = clamp(q.v + (on ? dt / ICBM.open : -dt / ICBM.shut), 0, 1);
  });
}
// For drawing: [which silo, how far open, whether it is empty], for the launches under way and for those opened by hand
export function bayOf(s) {
  const at = (b) => [b.n, r3(s.silos[b.n].v), b.gone && !b.kept ? 1 : 0], bays = baysOf(s).filter((b) => b.open), hand = [];
  s.silos.forEach((q, n) => { if (q.v > 0 && !bays.some((b) => b.n === n)) hand.push([n, r3(q.v), q.full ? 0 : 1]); });
  return { ...(s.bay?.open && { bay: at(s.bay) }), ...(s.bays.some((b) => b.open) && { bays: s.bays.filter((b) => b.open).map(at) }), ...(hand.length && { hs: hand }) };
}
// For the captain's own panel: a letter for each silo, n or d with a missile in it, N or D once that has gone, and a dot where there
// never was one. Then the hatches ordered open, as bits, and how many have left by the hatches of the other kinds
export const portState = (s) => ({ si: s.silos.map((q) => (q.k ? (q.full ? q.k : q.k.toUpperCase()) : '.')).join(''), so: s.silos.reduce((a, q, n) => a | (q.open ? 1 << n : 0), 0), hu: [s.used.missile, s.used.sam, s.used.anti] });
