// Smooths snapshots from the host. Everything is drawn a tenth of a second in the past, between
// two known positions, so uneven network timing does not show.
import { wrapAngle } from '../sim/constants.js';
import { hang } from '../sim/hang.js';

export const DELAY = 0.11;
const mix = (a, b, t) => a + (b - a) * t;
const mixAngle = (a, b, t) => a + wrapAngle(b - a) * t;

// Straight lines between two snapshots turn a long hull in small steps, which shows at its bow. With the speeds at both ends (va, vb, a second) it follows a curve
let span = 0.05; // seconds between the two snapshots in hand
function curve(a, b, va, vb, gap, t) {
  if (t > 1) return b + vb * gap * (t - 1); const u = t * t * (3 - 2 * t), w = t * (1 - t);
  return a + (b - a) * u + gap * w * (va * (1 - t) - vb * t);
}

// `f` is the stage that a weapon has got to, a number that means nothing halfway: mixed, it made the view and the flames jump
function blend(a, b, t) {
  const o = { ...b };
  for (const k of ['x', 'y', 'z', 'v', 'vy', 'rud', 'age', 'lp']) if (a[k] !== undefined && b[k] !== undefined) o[k] = mix(a[k], b[k], t);
  for (const k of ['h', 'p', 'r', 'nw', 'ta']) if (a[k] !== undefined && b[k] !== undefined) o[k] = mixAngle(a[k], b[k], t);
  if (a.tip !== undefined && b.tip !== undefined) { o.y = curve(a.y, b.y, a.vy, b.vy, span, t); o.p = curve(a.p, b.p, a.tip, b.tip, span, t); } // a boat that bursts out of the sea
  if (b.cvn && a.cvn) o.cvn = { ...b.cvn, el: b.cvn.el.map((v, i) => mix(a.cvn.el[i], v, t)), ...(b.cvn.tu && a.cvn.tu && { tu: b.cvn.tu.map((v, i) => { const u = a.cvn.tu[i]; return v?.length > 1 && u?.length > 1 ? [mix(u[0], v[0], t), mix(u[1], v[1], t), mixAngle(u[2], v[2], t), mix(u[3], v[3], t)] : v; }) }) }; // the elevators and tugs of a carrier
  if (b.gn && a.gn?.[0] === b.gn[0]) o.gn = [b.gn[0], mixAngle(a.gn[1], b.gn[1], t), mix(a.gn[2], b.gn[2], t), b.gn[3], b.gn[4]]; // the door gun somebody aims
  if (b.ht !== undefined && b.ht !== a.ht) struck(a, b, o);
  blendDoors(a, b, t, o);
  return o;
}
// An aircraft that is hit between the two snapshots shows nothing of it until the moment itself (`ht`), and is thrown aside only from then on
const HARM = ['fa', 'wo', 'lo', 'ho', 'sc', 'ed', 'mh', 'hu']; let clock = 0, from = 0; // the moment that is being drawn, and that of the snapshot before it
function struck(a, b, o) {
  if (clock < b.ht) for (const k of HARM) if (a[k] === undefined) delete o[k]; else o[k] = a[k];
  if (Math.abs(wrapAngle(b.r - a.r)) > 0.25) o.r = mixAngle(a.r, b.r, Math.min(1.5, Math.max(0, (clock - b.ht) / Math.max(0.01, from + span - b.ht))));
}
// Missiles. One that has gone off (`ot` says when) flies all the way to that place, and then it is gone
function flights(a, b, t) {
  if (!b.some((e) => e.ot !== undefined)) return blendList(a, b, 'i', t); const before = new Map(a.map((e) => [e.i, e]));
  return b.filter((e) => !(clock >= e.ot)).map((e) => { const p = before.get(e.i); return p ? blend(p, e, e.ot === undefined ? t : Math.max(0, (clock - from) / Math.max(0.001, e.ot - from))) : e; });
}
// The silo doors, each [which silo, how far open, whether it is empty], in up to three lists: one that starts a launch while it stands
// open moves from one list to another. And the canister launcher: how far open, how far up, which way it faces, its tilt, tubes empty, its load
const DOORS = ['bay', 'bays', 'hs'], none = [];
function blendDoors(a, b, t, o) {
  if (Array.isArray(b.pd)) o.pd = b.pd.map((v, i) => (i > 3 ? v : (i === 2 ? mixAngle : mix)(a.pd?.[i] ?? 0, v, t)));
  if (!Array.isArray(b.bay ?? b.bays ?? b.hs)) return; // only boats have doors
  const was = new Map([a.bay, ...(a.bays ?? none), ...(a.hs ?? none)].filter(Boolean).map((d) => [d[0], d[1]])), door = (d) => [d[0], Math.min(1, Math.max(0, mix(was.get(d[0]) ?? 0, d[1], t))), d[2]];
  for (const k of DOORS) if (b[k]) o[k] = k === 'bay' ? door(b[k]) : b[k].map(door);
}
function blendList(a, b, key, t) {
  const before = new Map(a.map((e) => [e[key], e]));
  return b.map((e) => { const p = before.get(e[key]); return p && e.l !== 1 && p.l !== 1 && p.dk === e.dk ? blend(p, e, t) : e; });
}

// Aircraft that move on the deck of a ship are sent (as `da`) with their places in the ship's own directions, so they lie as smoothly as the ship does. From here
// on they are in the world like the others, and keep `dk`, the ship's number, and `on`, their place on it. One that leaves the deck or comes down on
// it between two snapshots is blended in the world, where nothing jumps
const inWorld = (q, ships) => { const s = q.dk !== undefined && ships.find((o) => o.i === q.dk); return s ? { ...q, ...hang(s, q), on: { x: q.x, y: q.y, z: q.z, h: q.h, p: q.p, r: q.r } } : q; };
function blendAir(a, b, t, ships) {
  const now = [...(b.ac ?? none), ...(b.da ?? none)]; if (!b.da?.length && !a.da?.length) return blendList(a.ac ?? none, now, 'i', t);
  const before = new Map([...(a.ac ?? none), ...(a.da ?? none)].map((q) => [q.i, q]));
  return now.map((q) => { const p = before.get(q.i); if (!p) return inWorld(q, ships); if (p.dk === q.dk) return inWorld(blend(p, q, t), ships); const { dk, on, ...o } = blend(inWorld(p, a.tr ?? none), inWorld(q, b.tr ?? none), t); return o; }).filter((q) => q.dk === undefined || q.on);
}

export class Interpolator {
  constructor() { this.reset(); }
  reset() { this.snaps = []; this.offset = this.shown = null; }

  push(snap, local) {
    const o = snap.now - local;
    // Trust the fastest delivery seen, but drift back slowly in case the clocks differ
    this.offset = this.offset === null || Math.abs(o - this.offset) > 1 ? o : Math.max(this.offset - 0.0015, o);
    this.snaps.push(snap);
    if (this.snaps.length > 30) this.snaps.shift();
  }

  get latest() { return this.snaps.at(-1); }

  sample(local) {
    const s = this.snaps;
    if (!s.length) return null;
    // The estimate above hops by a few milliseconds many times a second, which would show as a jerk in everything that moves. The clock follows it gently
    const off = this.offset - (this.shown ?? this.offset); this.shown = this.shown === null || Math.abs(off) > 0.4 ? this.offset : this.shown + off * (1 - Math.exp(-Math.max(0, local - this.asked) * 3)); this.asked = local;
    const at = local + this.shown - DELAY;
    while (s.length > 2 && s[1].now <= at) s.shift();
    const a = s[0], b = s[1] ?? a;
    const t = b === a ? 1 : Math.min(1.5, Math.max(0, (at - a.now) / (b.now - a.now || 1)));
    span = b.now - a.now; clock = at; from = a.now; let me = b.me && (a.me ? blend(a.me, b.me, t) : b.me);
    if (a.me?.fy && me && !me.fy && b.ac?.some((q) => q.i === a.me.fy && q.ht > at)) me = { ...a.me, ...me }; // you have it until you see it hit
    const tr = blendList(a.tr ?? [], b.tr ?? [], 'i', t);
    return {
      now: at, who: b.who, pr: b.pr, nb: b.nb, ic: b.ic ? blendList(a.ic ?? [], b.ic, 'i', t) : undefined, ...(b.ob && { ob: a.ob ? blend(a.ob, b.ob, t) : b.ob }), me,
      c: blendList(a.c, b.c, 'k', t), tp: blendList(a.tp, b.tp, 'i', t), ml: flights(a.ml, b.ml, t), an: flights(a.an, b.an, t), rk: blendList(a.rk ?? [], b.rk ?? [], 'i', t), dc: blendList(a.dc, b.dc, 'i', t), sd: blendList(a.sd, b.sd, 'i', t), tr, by: blendList(a.by ?? [], b.by ?? [], 'i', t), ac: blendAir(a, b, t, tr), sa: flights(a.sa ?? [], b.sa ?? [], t), ch: blendList(a.ch ?? [], b.ch ?? [], 'i', t), hf: flights(a.hf ?? [], b.hf ?? [], t), jm: flights(a.jm ?? [], b.jm ?? [], t), jb: blendList(a.jb ?? [], b.jb ?? [], 'i', t), bt: blendList(a.bt ?? [], b.bt ?? [], 'i', t), mn: blendList(a.mn, b.mn, 'i', t),
    };
  }
}
