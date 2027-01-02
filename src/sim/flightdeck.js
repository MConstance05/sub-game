// Flight operations on an aircraft carrier. The deck crew does what the orders in `q.wing` say (carriercaptain.js writes them): it starts jets, sends them
// along the lanes to a catapult and fires them off, takes them back on the slanted strip with a hook and a wire, pushes them into their spots, arms
// and mends them, and does the same for helicopters without the running about.
//
// An aircraft is in one of three places. Standing on its spot or in the hangar it is only an entry of `q.wing`. While it moves on deck it is in
// `q.movers` as well, with its place in the ship's own directions, so that it stays on the ship whatever the ship does. In the air it is one of
// `g.aircraft`, like everybody else's, with `home` for its ship and `wing` for its entry.
import { JET, HELI, CARRIER, WORLD, clamp, wrapAngle, bearingTo } from './constants.js';
import { DECK, HANGAR, STAND, STRIP, CATS, ELEVATORS, RIDE, BAYS, LANES, stripAt, wayOver } from './carrierplan.js';
import { newTugs, tugsStep, tugReady, comesBy } from './decktugs.js';
import { wheelway, along, PACE } from './deckway.js';
import { car, room, meet, swept, needs, moving, touches, until, seconds, inStripAt, leavesStrip } from './deckroom.js';
import { spotOf, freeSpot, lose, liftAt, spotsSeen, parkedSeen } from './airwing.js';
import { hang, poseOf } from './hang.js';
import { steer } from './jet.js';
import { clearFor } from './carriercaptain.js';
import { inShip } from './shipwreck.js';
import { shoal } from './icebreak.js';
import { canLaunch, canLand, canLift, canHover, rearmPace } from './carrierdamage.js';

export const OPS = {
  start: 6, taxi: 7, tow: 3.2, aisle: 2.2, // seconds to start the engines; metres a second along the lanes, behind a tug, and behind one in the hangar
  jerk: 1.6, stand: 3, // metres a second squared that its push may change in a second, and the hardest it brakes for somebody
  hook: 4.5, shot: 92, // seconds from hooked on to fired; metres a second at the end of the catapult, beside what the ship makes
  gate: 1900, turnIn: 1500, land: 71, // metres astern where the way down begins, and where gear and hook come out; metres a second over the wires
  wide: 3.6, miss: 0.05, // metres off the middle at which it still lands; how often the hook of a sound jet misses the wires
  ring: 750, high: 240, step: 60, // the ring in which jets wait: how wide, how high the first one is, and metres between them
  reserve: 420, bingo: 45, // seconds of fuel left for the way home once its time is up; and how much sooner than need be it turns home
  worn: 45, below: 55, // an aircraft this badly hurt (of 100) comes home by itself, and one that is this badly hurt is mended in the hangar
  mend: 1.5, // mending from wreck to whole takes this many times as long as arming
  patience: 60, // seconds that one waits, ready and with a clear order, before those in the air have to let it go first
  lift: 9, spin: 7, stop: 6, climb: 4, aside: 85, // elevator: seconds for one way. Rotor: seconds to start and to stop, metres a second straight up, and metres out over the side
};
const O = OPS, G = 9.8, up1 = (v) => Math.min(1, Math.max(0, v)), r0 = Math.round, r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), HOVER = DECK + STAND.heli + 12;
export const newOps = () => ({ movers: [], final: null, next: null, steady: 0, landOn: null, steep: false, landTry: 0, recIn: 0, noLaunch: false, turnNo: 0 });
const LENGTH = Math.hypot(STRIP.to[0] - STRIP.from[0], STRIP.to[1] - STRIP.from[1]);

// ---- ways over the deck ----------------------------------------------------------
// Places beside the lanes: spots, and elevators, which work like one
const LIFTLANE = { elev1: 'd', elev2: 'a', elev3: null };
const placeOf = (name) => { const n = ELEVATORS.findIndex((o) => o.name === name); return n >= 0 ? { name, ...RIDE[n], lane: LIFTLANE[name] } : { ...spotOf(name), lane: LANES.spots[name] }; };
const laneX = (z) => { const L = Object.values(LANES.at).filter(([x]) => x > 5 && x < 12).sort((a, b) => a[1] - b[1]); let i = 0; while (i < L.length - 2 && L[i + 1][1] < z) i++; const [a, b] = [L[i], L[i + 1]], t = clamp((z - a[1]) / (b[1] - a[1]), 0, 1); return a[0] + (b[0] - a[0]) * t; };
// From one crossing to another, by name
function names(from, to) { const pts = wayOver(from, to); return pts?.map((p) => Object.keys(LANES.at).find((k) => LANES.at[k] === p)); }
const crosses = (list) => list.includes('aft') || list.includes('isle'); // these two lie in the strip
// Its spot, the lane, and on to a catapult. `stop`: where it waits while the deflector in front of it is up. 3 and 4 are for when those at the bow are out of action
const Q3 = [-14, 56], LINE = 16; // LINE: metres before a catapult from which it rolls straight along it
// Leaves out corners that are of no use: so close to the one before or after that there is no room to steer, or hardly beside the straight line between them
const plain = (list) => { const l = list.slice(); for (let i = 1; i < l.length - 1; ) { const [a, b, c] = l.slice(i - 1, i + 2), d = Math.hypot(c[0] - a[0], c[1] - a[1]), off = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / d; if (off < 1.1 || (i > 1 && Math.hypot(b[0] - a[0], b[1] - a[1]) < 14) || (i < l.length - 2 && Math.hypot(c[0] - b[0], c[1] - b[1]) < 14 && i > 1)) l.splice(i, 1); else i++; } return l; };
const kept = new Map(), once = (key, make) => { if (!kept.has(key)) kept.set(key, make()); return kept.get(key); }; // each way is worked out once
const toCat = (spot, n) => once(`${spot}>${n}`, () => outWay(spot, n)), fromStrip = (name) => once(`strip>${name}`, () => inWay(name)), between = (a, b) => once(`${a}>${b}`, () => tugWay(a, b));
function outWay(spot, n) {
  const p = placeOf(spot), c = CATS[n], own = LANES.at[p.lane], q = n === 0 ? 'q1' : n === 1 ? 'q2' : 'a', list = names(p.lane, q), mid = list.map((k) => LANES.at[k]).filter(([, z], i) => (n < 2 ? z < p.z - 10 : Math.abs(z - p.z) > 10 && i > 0)); if (n < 2) mid.pop();
  const line = [c.from[0] - Math.sin(c.hdg) * LINE, c.from[1] + Math.cos(c.hdg) * LINE], w = wheelway(plain([[p.x, p.z], [n === 0 && p.z < -10 ? 11 : laneX(p.z), p.z], ...mid, ...(n < 2 ? [] : [Q3]), line, c.from])); w.nodes = list; w.own = own; w.stop = n < 2 ? w.len - 33 : w.len - 40; return w;
}
// To a place beside the lanes: past it, and then pushed back into it by a tug. `from`: the first corners of its way, the last of them in the lane
const PAST = 14, besideStrip = (z) => STRIP.from[0] + Math.tan(STRIP.hdg) * (STRIP.from[1] - z) + (STRIP.wide / 2 + 6.5) / Math.cos(STRIP.hdg) + 0.3; // clear of those that land
function into(from, name, list, tug = null) {
  const p = placeOf(name), z0 = from.at(-1)[1], aft = p.z > z0 + 0.1, s = aft ? 1 : -1, zp = Math.min(149.7, p.z + s * PAST), past = [zp < 75 ? Math.max(laneX(zp), besideStrip(zp)) : laneX(zp), zp], mid = list.map((k) => LANES.at[k]).filter(([, z]) => (z - z0) * s > 12 && (p.z - z) * s > 8), way = plain([...from, ...mid, past]);
  const [cx, cz] = way.at(-2), t = (p.z - cz) / (past[1] - cz), a = wheelway(way, { tug }), b = wheelway([past, [cx + (past[0] - cx) * t, p.z], [p.x, p.z]], { back: true, tug: 0 }); a.nodes = b.nodes = list; return [a, b];
}
const OFF = LANES.at.off, START = stripAt(STRIP.stop);
function inWay(name) { const p = placeOf(name), z = p.z > 10 ? 1 : 6, list = names('off', p.lane); return into([START, [stripAt(STRIP.stop + 15 - z)[0], z], [laneX(z), z]], name, list.slice(1)); }
function tugWay(a, b) { const p = placeOf(a), q = placeOf(b), list = names(p.lane, q.lane); return into([[p.x, p.z], [laneX(p.z), p.z]], b, list, 0); }
// A helicopter with its rotor folded, from the elevator at the stern to its spot on the port side: along the open side, and forwards into the gap between its neighbours
function heliWay(name) { const p = placeOf(name), e = RIDE[2], x = -17.5; return wheelway([[e.x, e.z], [-6.5, e.z], [-6.5, e.z - 18], ...(p.z < 95 ? [[x, 118]] : []), [x, p.z + (p.z < 95 ? 23 : 12)], [p.x, p.z + 4], [p.x, p.z]], { kind: 'heli', tug: 0, room: 17 }); }
// Between a bay in the hangar and an elevator: out along the open lane and past it, and then pushed in tail first, just as on deck
const AISLE = 9.5, BY = 13, rides = (n, kind) => (n === 1 && kind === 'heli' ? spotOf('h4') : RIDE[n]);
function below(kind, bay, n, down) {
  const [bx, bz, bh] = BAYS[kind][bay], e = rides(n, kind), a = down ? [e.x, e.z] : [bx, bz], b = down ? [bx, bz] : [e.x, e.z], o = { kind, tug: 0, room: 10 }; let x = n === 2 ? 4 : AISLE, s = kind === 'heli' || b[1] < a[1] - 0.1 || Math.abs(b[1] - a[1]) < 0.1 ? -1 : 1;
  if (kind === 'heli' && bh === 0) { x = bx; if (n === 2 || bz < e.z) return [wheelway([a, [x, e.z], b], { ...o, back: true })]; } // that one looks along the aisle already
  const z = b[1] + s * BY; return [wheelway(plain([a, [x, a[1]], [x, z]]), o), wheelway([[x, z], [x, b[1]], b], { ...o, back: true })];
}
// Up on the elevator that a spot lies on: only a few metres forwards
const forward = (n, name) => { const p = spotOf(name), e = RIDE[n]; return p.kind === 'heli' ? null : wheelway([[e.x, e.z], [p.x, p.z]], { kind: p.kind, tug: 0 }); };
export const ways = { toCat, fromStrip, between, heliWay, forward, below, along };

// ---- who may go where ----------------------------------------------------------------
// Is the strip empty? Also while somebody crosses it on the way to a spot behind the island, or off the catapults that lie across it
const inStrip = (m) => m.y > DECK - 2 && inStripAt(m.x, m.z);
export const stripFree = (q, but = null) => !q.movers.some((m) => m !== but && !m.dead && (m.onStrip || (m.act !== 'start' && inStrip(m) && !(m.kind === 'heli' && m.x < -27))));
// Is nobody in the strip but one that has landed and has waited there for long, perhaps for `m` itself, with room to go by?
const byWaiting = (q, m, ...ways_) => q.movers.every((o) => o === m || o.dead || (!o.onStrip && (o.act === 'start' || !inStrip(o))) || (o.act === 'free' && o.t > 20 && ways_.every((w) => !touches(w, 0, needs(o), 1))));
const standing = (q, name) => q.wing.some((w) => w.at === 'deck' && !w.craft && w.spot === name);
const near = (q) => q.final && !q.final.dead && q.final.away < 1500; // somebody is about to land
// Seconds until one that comes down touches the deck: a little too short for one that still waits its turn (`soon`), a little too long for one that is on its way
const lands = (q, c) => (c.state === 'final' ? Math.max(0, c.away) / 74 : Math.max(0, gateFrom(q, c) - 420) / 120 + 1000 / 98 + 900 / 82);
const gateFrom = (q, c) => { const D = q.hdg + STRIP.hdg; return Math.hypot(q.x - Math.sin(D) * O.gate - c.x, q.z + Math.cos(D) * O.gate - c.z); };
const STOPS = 5.6, FETCH = 9; // seconds from the first touch until it rolls off the strip, and what a tug takes to come and take hold
// Seconds until it has left the strip for good, from the moment it sets off towards its place
const clearing = (ways_, s = 0) => { const [a, b] = ways_, x = leavesStrip(a), y = b ? leavesStrip(b) : 0; return y ? seconds(a, s, a.len, O.taxi) + FETCH + seconds(b, 0, y, O.tow) : Math.max(0, seconds(a, s, x, O.taxi)); };
const home_ = (w) => fromStrip(w.spot ?? 'j6');
// Seconds that one that rolls along `w` from `s` on has to wait for those before it, which still need the lane there until a tug has pushed them out of it. `x`: only as far as there
const queues = (q, me, w, s, x) => q.movers.reduce((t, o) => { if (o === me || o.dead || !['in', 'tug', 'push'].includes(o.act) || (me?.turn !== undefined && o.turn > me.turn)) return t; const hit = touches(w, s, o.then ? swept(o.then, 1) : needs(o)); return hit && hit[0] < x ? Math.max(t, parks(q, o) - seconds(w, s, Math.max(s, hit[0] - 6), O.taxi)) : t; }, 0);
// Seconds until one that has landed stands in its place
const parks = (q, m) => 2 + (m.act === 'push' ? seconds(m.way, m.s, m.way.len, O.tow) : (m.act === 'tug' ? FETCH - Math.min(6, m.t) : queues(q, m, m.way, m.s, m.way.len) + seconds(m.way, m.s, m.way.len, O.taxi) + FETCH) + seconds(m.then, 0, m.then.len, O.tow));
// Seconds until one that sets off along `ways_` in `t` seconds is out of the strip for good
const outOf = (q, me, ways_, t, s = 0) => { const x = leavesStrip(ways_[0]) + 3; return Math.max(t, s < x ? queues(q, me, ways_[0], s, x) : 0) + clearing(ways_, s); };
// Those that are in the strip, or cross it on their way: seconds until all of them are out of it
const emptyIn = (q) => q.movers.reduce((t, m) => {
  if (!m.dead && CATS[m.cat]?.strip && ['taxi', 'hook', 'shot'].includes(m.act) && canLaunch(q, m.cat)) return Infinity; // it takes off from there: only then may the next one come, or each would wait for the other
  if (m.dead || m.kind !== 'jet' || m.y < DECK - 1) return t; if (m.act === 'trap') return Math.max(t, outOf(q, m, home_(m.w), Math.max(0, 3 - m.t) + 2.6)); if (m.act === 'free') return Math.max(t, outOf(q, m, home_(m.w), Math.max(m.t > 3 ? 6 : 0, 2.6 - m.t))); if (m.act === 'bolt') return Math.max(t, 4); if (!m.way || m.act === 'start') return t;
  if (m.act === 'push' || !m.then) return Math.max(t, m.s < leavesStrip(m.way) ? seconds(m.way, m.s, leavesStrip(m.way), m.act === 'push' ? O.tow : O.taxi) : 0); return Math.max(t, m.act === 'tug' ? (leavesStrip(m.then) ? FETCH - Math.min(6, m.t) + seconds(m.then, 0, leavesStrip(m.then), O.tow) : 0) : m.s < leavesStrip(m.way) || leavesStrip(m.then) ? outOf(q, m, [m.way, m.then], 0, m.s) : 0);
}, 0);
// May it set off towards a catapult? Not when it would have to stop right away for one that comes the other way, and not when one that lands would find it in its way
function mayGo(q, m, w, wait = 0) {
  const far = until(q, m, w); if (far < Math.min(w.len, Math.max(26, m.crossing ? leavesStrip(w) + 3 : 0))) return false; if (m.crossing && (!stripFree(q, m) || (q.final && lands(q, q.final) < wait + 5 + seconds(w, 0, leavesStrip(w), O.taxi)))) return false;
  if (!(m.t > 150) && q.tugs.some((t) => !t.low && !t.on && t.busy !== null && !t.still && touches(w, 0, [[0, t.x, t.z, [car(t)]]]))) return false; // a tug waits there for one that has landed
  const comes = [...(q.final && !q.final.dead ? [[q.final.wing, lands(q, q.final) + STOPS]] : []), ...q.movers.filter((o) => !o.dead && (o.act === 'trap' || o.act === 'free')).map((o) => [o.w, o.act === 'trap' ? Math.max(0, 3 - o.t) + 2.4 : Math.max(0, 2.4 - o.t)])];
  return !!comes.every(([o, t]) => { const [a, b] = home_(o), hit = touches(w, 0, [...swept(a), ...swept(b, 1)]); return !hit || wait + 2 + seconds(w, 0, hit[1], O.taxi) < t + 3; });
}
const sets = (q, m) => { m.turn = m.order = q.turnNo++; m.far = until(q, m, m.way, 0, m.tug); m.look = 0; }; // from now on others keep out of its way
// Which catapult: one that works, isn't covered by parked aircraft, and has the shortest queue
function catFor(q, spot) {
  const queue = (n) => q.movers.filter((m) => m.cat === n && !m.dead).length, bow = q.parked.slice(0, 6).every((v) => v === -1);
  const list = [0, 1].filter((n) => canLaunch(q, n) && (n !== 1 || bow) && queue(n) < 2 && !(q.jbd[n] && queue(n) > 1)).sort((a, b) => queue(a) - queue(b)); if (list.length || [0, 1].some((n) => canLaunch(q, n) && (n !== 1 || bow))) return list[0] ?? null;
  return canLaunch(q, 2) && !queue(2) && !q.final && stripFree(q) ? 2 : null; // the slanted deck, when nobody is landing
}
const LOADS = { guard: 'air', patrol: 'ship', recon: 'air', hunt: 'bomb', strike: 'ship', support: 'air' };
const loadFor = (g, q, w) => { const l = w.job?.load ?? LOADS[w.job?.kind]; return Object.hasOwn(JET.loads, l ?? '') && (l !== 'nuke' || q.nukes) ? l : 'air'; };
const wanted = (w) => !!w.job && w.job.kind !== 'home';

// ---- every step ------------------------------------------------------------------------
export function runDeck(g, q, dt) {
  if (q.lost) return; q.now = g.time; q.tugs ??= newTugs(); const comes = (c) => (c && !c.dead && ['home', 'final'].includes(c.state) ? c : null); q.final = comes(q.final); q.next = comes(q.next); if (!q.final) { q.final = q.next; q.next = null; }
  if ((q.recIn -= dt) <= 0) { q.recIn = 1; recovers(g, q); }
  const pace = rearmPace(q); for (const w of q.wing) { if (w.at === 'lost') continue; readiness(q, w, dt, pace); if (w.at === 'deck' && !w.craft) leaves(g, q, w); else if (w.at === 'hangar' && !w.craft) comesUp(g, q, w); }
  for (const m of q.movers) if (!m.dead) moves(g, q, m, dt); q.movers = q.movers.filter((m) => !m.dead);
  tugsStep(q.tugs, q.movers.map((m) => ({ i: m.id, ak: m.kind === 'jet' ? 2 : 1, tg: m.tug, tw: m.wants, fw: m.folded, sets: m.act === 'start', v: m.v, ct: m.act === 'hook' || m.act === 'shot', th: m.th, on: m, nw: m.b, ta: m.ta, next: ahead(m), to: (m.then ?? (m.act === 'push' ? m.way : null))?.pts.at(-1) })), { sp: spotsSeen(q), pk: parkedSeen(q), soon: soon(q), lands: (!!q.final && lands(q, q.final) < 25) || q.movers.some((m) => m.act === 'trap'), taken: (me, t) => takenBut(q, me, t) }, dt);
  CATS.forEach((c, n) => { q.jbd[n] = q.movers.some((m) => m.cat === n && (m.act === 'hook' || m.act === 'shot')) ? 1 : 0; });
  for (let n = 0; n < 3; n++) { const m = q.movers.find((o) => o.lift === n && ['down', 'below', 'rise'].includes(o.act)); if (m || !canLift(q, n)) continue; const want = q.movers.some((o) => o.lift === n && o.act === 'wait') ? 1 : 0; q.el[n] += clamp(want - q.el[n], -dt / O.lift, dt / O.lift); } // back up when nobody needs it below
  const jets = [0, 1, 2].some((n) => canLaunch(q, n)), helis = canHover(q); q.noLaunch = !jets && !helis ? true : !jets ? 'jet' : !helis ? 'heli' : false;
}
// A tug sets out for a jet that is on its way down, so that it is there when the jet comes
const coming = (q) => [...(q.final && !q.final.dead ? [[q.final.id, q.final.wing, lands(q, q.final)]] : []), ...q.movers.filter((m) => !m.dead && (m.act === 'trap' || m.act === 'free')).map((m) => [m.id, m.w, 0])].filter(([, w]) => w.spot && !q.blocked.includes(w.spot)); // [who, its entry, seconds until it is down]
const soon = (q) => coming(q).filter(([, w, t]) => t < (spotOf(w.spot).z < 10 ? 14 : 8)).map(([i, w]) => { const p = along(fromStrip(w.spot)[1], 0); return { i, ak: 2, tw: [p.x, p.z, p.h, p.b, p.g], on: { x: 0, y: DECK + STAND.jet, z: 160, h: 0 }, v: 0 }; });
// A tug for one that goes to a place near the bow would have to cross in front of it: it lets it roll by first. Without the last metres, where it waits for the tug
const crossesNose = (q, me) => { const m = q.movers.find((o) => o.id === me), c = coming(q).find(([i]) => i === me), w = m?.act === 'in' ? m.way : c ? fromStrip(c[1].spot)[0] : null; return w && w.pts.at(-1)[1] < 0 ? swept(w).filter(([s]) => s > (m?.act === 'in' ? m.s - 1 : 0) && s < w.len - 12) : []; };
// Where a tug would be in the way that sets out for `me`, or for its own place (null): all that those need who go before that aircraft. Those behind it have to wait anyway
const takenBut = (q, me, t) => { const mine = q.movers.find((m) => m.id === me)?.turn ?? Infinity; return [...q.movers.filter((m) => m.id !== me && moving(m)).flatMap((m) => (m.turn < mine ? needs(m, m.act === 'push' ? 4 : 0) : [[0, m.x, m.z, room(m, { ...m, g: m.ta }, 0)]])), ...(me !== null ? crossesNose(q, me) : []), ...q.movers.filter((m) => m.cat !== undefined && !m.dead && (m.act === 'hook' || m.act === 'shot' || (m.act === 'taxi' && m.s > m.way.len - 60))).flatMap((m) => { const c = CATS[m.cat]; return [0, 12, 24, 36, 48, 60, 72, 84].map((k) => { const p = { x: c.from[0] + Math.sin(c.hdg) * k, z: c.from[1] - Math.cos(c.hdg) * k, h: c.hdg }; return [k, p.x, p.z, room({ kind: 'jet' }, p, 0)]; }); }), ...(me === null ? q.movers.filter((m) => m.act === 'start' && m.t > O.start - 5 && far(t, m) > 23 /* nearer, that one waits for it */).flatMap((m) => swept(m.way).filter(([s]) => s < 25)) : []), ...(me === null ? coming(q).filter(([, , t]) => t < 12).flatMap(([, w]) => { const [a, b] = fromStrip(w.spot); return [...swept(a), ...swept(b, 1)]; }) : [])]; };
// Arming, fuel and repairs on the spot or in the hangar. It is ready when all of it is done
function readiness(q, w, dt, pace) {
  if (w.craft || (w.ready >= 1 && w.hp >= 100)) return; const in_ = w.at === 'hangar' ? 1.4 : 1; w.arm = up1((w.arm ?? w.ready) + (dt / q.rearm) * pace);
  if (w.hp < 100) w.hp = Math.min(100, w.hp + ((dt * 100) / (q.rearm * O.mend)) * pace * in_); w.ready = w.arm >= 1 && w.hp >= 90 ? 1 : Math.min(0.99, w.arm, w.hp / 90);
}
const mover = (g, q, w, at, more) => { const m = { id: g.nextId++, w, kind: w.kind, x: at.x, y: DECK + STAND[w.kind], z: at.z, h: at.h, p: 0, v: 0, s: 0, t: 0, order: q.turnNo++, act: 'start', ...more }; w.craft = m; q.movers.push(m); return m; };
const place = (m, w, s) => { const p = along(w, s); m.x = p.x; m.z = p.z; m.h = p.h; m.b = p.b; m.ta = p.g; };

function leaves(g, q, w) {
  if (q.blocked.includes(w.spot)) return; const at = spotOf(w.spot);
  if (w.kind === 'jet' && w.hp < O.below) { const n = freeLift(q, [1, 0]); if (n !== null) goesBelow(g, q, w, n); return; }
  if (!(w.ready >= 1) || !wanted(w)) return;
  if (w.kind === 'heli') { if (canHover(q)) mover(g, q, w, at, { act: 'spin', rp: 0 }); return; }
  if (w.look > g.time) return; const n = catFor(q, w.spot); if (n === null) return; const route = toCat(w.spot, n), crossing = crosses(route.nodes), dir = n === 2 && at.z < 46 ? 'aft' : 'out'; /* to the slanted deck the lane is used the other way from here */ if (!mayGo(q, { kind: 'jet', dir, crossing }, route, O.start)) { w.due ??= g.time; w.look = g.time + 0.25; return; } w.due = undefined;
  mover(g, q, w, at, { act: 'start', cat: n, way: route, dir, load: loadFor(g, q, w), th: 0, crossing });
}
// ---- elevators: jets go below to be mended, and come up again when they are whole
const LIFTSPOT = { 0: 'j5', 1: 'h4' }; // an elevator can't be used while somebody stands on it
const freeLift = (q, list) => list.find((n) => canLift(q, n) && !q.movers.some((m) => m.lift === n || (m.w.spot === LIFTSPOT[n] && m.act !== 'taxi' && m.act !== 'hook' && m.act !== 'shot')) && !(LIFTSPOT[n] && (standing(q, LIFTSPOT[n]) || q.wing.some((w) => w.spot === LIFTSPOT[n] && w.at === 'air' && ['lift', 'home', 'land', 'final'].includes(w.craft?.state))))) ?? null;
const liftBusy = (q, spot, me) => q.movers.some((m) => m !== me && !m.dead && LIFTSPOT[m.lift] === spot && m.w.spot !== spot);
// Those behind a tug may come from either end, so nobody else is let into their part of the lane
function goesBelow(g, q, w, n) {
  const [a, b] = between(w.spot, ELEVATORS[n].name); const crossing = crosses(a.nodes); if (until(q, { dir: `tow${w.n}` }, a, 0, 1) < a.len || until(q, { dir: `tow${w.n}` }, b, 0, 1) < b.len || near(q) || (crossing && (q.final || !stripFree(q)))) return; const m = mover(g, q, w, spotOf(w.spot), { crossing, lift: n, way: a, then: b, dir: `tow${w.n}`, act: 'hitch', folded: 1, goes: 'below' }); sets(q, m);
}
function comesUp(g, q, w) {
  if (!(w.ready >= 1)) return; if (!w.spot) { const s = freeSpot(q, w.kind); if (!s || q.movers.some((m) => m.act === 'wait')) return; w.spot = s.name; }
  const port = w.kind === 'heli' && w.spot !== 'h4', onto = w.spot === 'h4' ? 1 : w.spot === 'j5' ? 0 : null, n = freeLift(q, port ? [2] : onto !== null ? [onto] : [1, 0]); if (n === null) { if (!w.craft && w.hold === undefined) w.hold = g.time; if (g.time - w.hold > 60) { w.spot = null; w.hold = undefined; } return; }
  if (q.movers.some((m) => m.act === 'wait' || m.act === 'below' || (m.act === 'down' && m.goes === 'below'))) return; // one at a time in the aisle of the hangar
  w.hold = undefined; const bay = w.bay ?? 0, [x, z, h] = BAYS[w.kind][bay], [out, in_] = below(w.kind, bay, n, false), m = mover(g, q, w, { x, z, h }, { act: 'wait', lift: n, folded: 1, bay, way: out, then: in_ ?? null, straight: onto !== null }); m.y = HANGAR + STAND[w.kind];
}
// Which place in the hangar one that comes down gets
const bayFor = (q, m) => { let n = 0; while (q.wing.some((o) => o !== m.w && o.kind === m.kind && (o.bay === n || o.craft?.bay === n)) && n < BAYS[m.kind].length - 1) n++; return n; };

// ---- one that moves on deck -----------------------------------------------------------
// How fast it may go: as the bends allow, and never closer to another one than it should be. Of two that see each other, the one that set off first goes first.
// How far it can go before it would touch `o`, up to `look` metres
const ahead = (m) => (m.act === 'hook' || m.act === 'shot' ? [15, 30, 45, 60, 80, 100].map((k) => ({ x: CATS[m.cat].from[0] + Math.sin(CATS[m.cat].hdg) * k, z: CATS[m.cat].from[1] - Math.cos(CATS[m.cat].hdg) * k, h: CATS[m.cat].hdg })) : m.v > 0.15 && m.way && m.kind === 'jet' && ['in', 'taxi', 'push', 'tow'].includes(m.act) ? [8, 16, 24].filter((k) => m.s + k < m.way.len + 6).map((k) => along(m.way, m.s + k)) : []);
const sweep = (o) => { const w = o.then ?? (o.act === 'push' ? o.way : null); return w ? swept(w, 1).filter(([d]) => o.then || d > o.s - 4).flatMap((e) => e[3]) : []; };
const sees = (m, o, look, under = false, tight = false) => { if (!m.way) return look; const them = o.home ? [car(o)] : room({ kind: o.act === 'rise' && o.kind === 'jet' ? 'folded' : o.kind, tug: tight ? 0 : o.tug }, { ...o, g: o.ta }, 0); if (!tight && !o.home && o.way && first(o, m)) them.push(...sweep(o)); /* also the room that one needs while a tug pushes it, or to get into the lane before it */ if (!tight && o.act === 'taxi' && o.s < 20 && m.act === 'taxi' && m.order > o.order) { const l = [4, 8, 12, 16, 20].flatMap((k) => room(o, along(o.way, o.s + k), 0)); if (!meet(room(m, along(m.way, m.s), 0), l)) them.push(...l); } for (let d = 1.5; d < look; d += 2.5) { if (m.s + d > m.way.len + 1) return look; if (meet(room(under ? { ...m, kind: 'body' } : m, along(m.way, m.s + d), under ? 0.2 : tight ? 0 : 1), them)) return d; } return look; };
// Before it pulls out: does anybody who comes along the lane need the room soon?
const pullsOut = (q, m) => !q.movers.some((o) => { if (o === m || o.dead || !o.way || ['start', 'hook', 'shot'].includes(o.act)) return false; const mine = [4, 8, 12, 16, 20, 24].map((d) => room(m, along(m.way, d), 1)); for (let d = 0; d < 46 && o.s + d <= o.way.len; d += 4) { const r = room(o, along(o.way, o.s + d), 0.5); if (mine.some((p) => meet(p, r))) return true; } return false; });
const heavy = (m) => (m.act === 'push' || m.act === 'tug' ? 0 : 1), first = (m, o) => (heavy(m) - heavy(o) || m.order - o.order) < 0; // one that is being pushed can't get out of the way
function hurry(q, m, most, stopAt) {
  m.slim = m.held > 25 ? 15 : m.slim ?? 0; // it has stood for long: from now on it goes by one that stands on an elevator as close as there is room, or the two would wait for each other for ever
  const look = 6 + m.v * 0.8 + (m.v * m.v) / (2 * PACE.brake); let free = look; for (const o of q.movers) if (o !== m && !o.dead && o.act !== 'shot' && o.act !== 'start' && Math.abs(o.y - m.y) < 6 && far(o, m) < 30 + look) { const d = sees(m, o, look, false, m.slim > 0 && o.act === 'rise'); if (d < free && !(first(m, o) && o.way && sees(o, m, look) < look)) free = d; }
  if (m.y > DECK - 1 && !(m.pushy > 0)) for (const t of q.tugs) if (!t.low && !t.on && !t.parked && (t.busy !== m.id || (t.stage === 0 && !t.still)) && far(t, m) < 14 + look) { const d0 = sees(m, t, look, t.still); free = Math.min(free, d0); if (d0 < 7 && m.v < 0.2 && (m.held ?? 0) > 3) t.shoo = [m.id, [0, 6, 12, 18, 24, 30, 36].filter((k) => m.s + k < m.way.len + 6).map((k) => ['jet', along(m.way, m.s + k)])]; } // a tug that has not got out of the way yet. After a while its driver has to look out
  const by = (d) => Math.sqrt(2 * PACE.brake * 0.8 * Math.max(0, d)), left = stopAt - m.s - m.v * 0.3; return Math.min(most, along(m.way, m.s + m.v * 0.4).v, free < look ? by(free - 3) : most, stopAt - m.s > 0.002 ? Math.min(Math.max(0, left) * 0.7 + 0.04, by(left) + 0.05) : 0);
}
// It weighs twenty tons: its push and its brakes come on bit by bit, and its nose dips a little when it brakes
function rolls(q, m, dt, most, stopAt) {
  if (m.far < Infinity) { if ((m.look -= dt) <= 0) { m.look = 0.3; m.far = until(q, m, m.way, m.s, m.tug); } stopAt = Math.min(stopAt, Math.max(m.s, m.far)); }
  const want = hurry(q, m, most, stopAt), hard = want < m.v - 1.2 ? O.stand : PACE.brake * 1.5, push = clamp((want - m.v) * 2.2, -hard, PACE.gain); m.a = (m.a ?? 0) + clamp(push - (m.a ?? 0), -O.jerk * (hard > 2 ? 4 : 1.6) * dt, O.jerk * dt);
  if (m.stood === undefined || Math.abs(m.s - m.stood) > 0.7) { m.stood = m.s; m.held = 0; } else m.held += dt; /* creeping by a hand's breadth isn't getting on */ if (m.held > 25) m.pushy = 6; else m.pushy = (m.pushy ?? 0) - dt; m.slim = Math.max(0, (m.slim ?? 0) - dt); m.v = Math.max(0, m.v + m.a * dt); if (m.v === 0 && m.a < 0) m.a = 0; m.s = m.s > stopAt ? m.s + m.v * dt : Math.min(stopAt, m.s + m.v * dt); if (Math.abs(stopAt - m.s) < 0.002) { m.s = stopAt; m.v = m.a = 0; } m.dip = (m.dip ?? 0) + ((m.kind === 'jet' ? 0.007 : 0.004) * m.a * (m.way.back ? -1 : 1) - (m.dip ?? 0)) * Math.min(1, dt * 3); m.p = m.dip; place(m, m.way, m.s);
}
const tugAtNose = (q, m) => tugReady(q.tugs, m.id) || m.t > 45; // nobody waits for ever
const rest = (m, dt) => { m.dip = (m.dip ?? 0) * (1 - Math.min(1, dt * 2)); m.p = m.dip; };
const goes = (m, act) => { m.act = act; m.t = 0; }, turns = (m) => { m.way = m.then; m.then = null; m.s = m.v = m.a = 0; }; // on to the second part of its way
const awaits = (m, w = m.way, s = 0) => { const p = along(w, s); m.wants = [p.x, p.z, p.h, p.b, p.g]; }; // where a tug has to come: where the aircraft will be, and how the bar and the tug stand to it then (and 1 for in the hangar)
function moves(g, q, m, dt) { m.t += dt; ACTS[m.act](g, q, m, dt); }
const settled = (q, m) => { m.dead = true; m.w.craft = null; m.w.at = 'deck'; };

const ACTS = {
  // ---- a jet on its way out
  start(g, q, m, dt) { // called off: the engines stop again
    if (!wanted(m.w)) { settled(q, m); return; } m.th = up1(m.t / O.start) * 0.35; if (m.t <= O.start || (m.look ?? 0) > m.t) return; m.look = m.t + 0.25; if (q.tugs.some((t) => !t.low && !t.parked && far(t, m) < (t.still || t.on ? 15 : 23) || comesBy(t, swept(m.way).filter(([s]) => s < 45))) && m.t < 150 /* nobody waits for a tug for ever */ || !pullsOut(q, m) || !mayGo(q, m, m.way)) return; sets(q, m); goes(m, 'taxi');
  },
  taxi(g, q, m, dt) { 
    m.th = 0.3 + 0.12 * up1(m.v / O.taxi); const taken = q.movers.some((o) => o !== m && o.cat === m.cat && ['hook', 'shot'].includes(o.act)) || q.movers.some((o) => o !== m && !o.dead && o.cat === m.cat && o.order < m.order && o.act === 'taxi' && o.s > o.way.stop - 1);
    const open = !taken && canLaunch(q, m.cat) && !(CATS[m.cat].strip && (q.final || !(stripFree(q, m) || (m.held > 20 && byWaiting(q, m, m.way))))) /* one that has landed may be waiting for the very place in the lane where this one stands */, wait = m.way.stop; rolls(q, m, dt, O.taxi, open || m.s + (m.v * m.v) / (2 * PACE.brake) > wait + 0.5 ? m.way.len : wait);
    if (m.s >= m.way.len) { goes(m, 'hook'); } else if (!open && m.s >= wait && !canLaunch(q, m.cat) && !(m.stuck > g.time)) { m.stuck = g.time + 5; reroute(q, m); }
  },
  hook(g, q, m) { // the deflector comes up behind it, the engines run up, and the catapult pulls it tight
    const strip = CATS[m.cat].strip; if (!canLaunch(q, m.cat)) m.t = Math.min(m.t, 1); if (strip && (q.final || !stripFree(q, m))) m.t = Math.min(m.t, 1.5);
    m.lb = 1; m.th = 0.35 + 0.65 * up1((m.t - 1.4) / 1.6); m.bu = up1((m.t - 2.8) / 0.6); m.p = -0.012 * up1((m.t - 1.4) / 0.6); if (m.t >= O.hook) { goes(m, 'shot'); g.emit({ e: 'catapult', i: q.id, n: m.cat, x: r0(q.x), z: r0(q.z) }, g.hearing({ ...q, y: -5, id: null }, 2200, false)); }
  },
  shot(g, q, m, dt) {
    const c = CATS[m.cat], long = Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1]), a = (O.shot * O.shot) / (2 * long); m.v += a * dt; m.s2 = (m.s2 ?? 0) + m.v * dt; const k = m.s2 / long;
    m.x = c.from[0] + (c.to[0] - c.from[0]) * k; m.z = c.from[1] + (c.to[1] - c.from[1]) * k; m.h = c.hdg; m.p = -0.012 + 0.02 * k; m.th = m.bu = 1; m.lb = k > 0.98 ? 0 : 1; if (k >= 1) airborne(g, q, m, 'lift');
  },
  // ---- and on its way in
  trap(g, q, m, dt) { // the hook has a wire
    const left = STRIP.stop - m.s, a = left > 0.05 ? (m.v * m.v) / (2 * left) : 99; m.v = Math.max(0, m.v - a * dt); m.s = Math.min(STRIP.stop, m.s + Math.max(m.v, 0.4) * dt); const [x, z] = stripAt(m.s), k = clamp((m.s - m.from) / 60, 0, 1); m.x = x + m.off * Math.cos(STRIP.hdg) * (1 - k); m.z = z + m.off * Math.sin(STRIP.hdg) * (1 - k); m.h = wrapAngle(STRIP.hdg + wrapAngle(m.h - STRIP.hdg) * (1 - Math.min(1, dt * 3)));
    m.p = 0.09 * Math.max(0, 1 - m.t / 0.35) - 0.03 * up1((m.t - 0.2) / 0.3) * up1(m.v / 25); m.y = DECK + STAND.jet; if (m.s >= m.wireAt && !m.wire) { m.wire = m.wireNo; } m.th = m.s >= m.wireAt && m.v < 40 ? Math.max(0.3, (m.th ?? 1) - dt * 0.9) : 1; if (m.s >= STRIP.stop - 0.001) { m.v = 0; goes(m, 'free'); }
  },
  free(g, q, m) { // the wire lets go, the hook comes up, and the crew waits for a way through
    m.th = 0.3; m.p = 0; if (m.t > 1.2) m.wire = 0; m.hook = m.t > 1.2 ? 0 : 1; if (m.t < 2.4) return;
    const w = m.w; if (!w.spot || q.blocked.includes(w.spot)) { const s = freeSpot(q, 'jet'); w.spot = s?.name ?? null; } if (w.spot && liftBusy(q, w.spot, m)) { const s = m.t > 20 && freeSpot(q, 'jet'); if (!s || liftBusy(q, s.name, m)) return; w.spot = s.name; } // rather another place than to keep the strip shut
    let route, lift; if (w.spot) route = fromStrip(w.spot); else { lift = freeLift(q, [1, 0]); if (lift === null) return; route = fromStrip(ELEVATORS[lift].name); } // nowhere to stand: straight down to the hangar
    if (until(q, { dir: 'in' }, route[0]) < Math.min(route[0].len, leavesStrip(route[0]) + 1)) return; if (lift !== undefined) { m.lift = lift; m.goes = 'below'; } m.way = route[0]; m.then = route[1]; m.dir = 'in'; m.s = 0; m.crossing = crosses(m.way.nodes); sets(q, m); m.a = 0; awaits(m, m.then); goes(m, 'in');
  },
  in(g, q, m, dt) { m.th = 0.3; if (m.onStrip && !inStrip(m)) m.onStrip = false; rolls(q, m, dt, O.taxi, m.way.len); if (m.s >= m.way.len) goes(m, 'tug'); },
  tug(g, q, m, dt) { rest(m, dt); m.th = 0.3 * Math.max(0, 1 - m.t / 2); if (!m.tug) { if (m.t < 3 || !tugAtNose(q, m)) return; m.wants = null; m.tug = 1; m.t = 3; } if (m.t < 4.5) return; m.th = 0; turns(m); goes(m, 'push'); },
  push(g, q, m, dt) {
    m.th = 0; if (m.s < m.way.len) { rolls(q, m, dt, O.tow, m.way.len); m.t = 0; return; } rest(m, dt); if (m.t < 1.2) return;
    if (m.goes === 'below') { m.tug = 0; if (m.t > 3 && q.el[m.lift] < 0.02) { m.bay = bayFor(q, m); { const e = rides(m.lift, m.kind); m.wants = [e.x, e.z, e.h, 0, 0, 1]; } goes(m, 'down'); } return; } settled(q, m);
  },
  hitch(g, q, m) { if (!m.wants) awaits(m); if (!m.tug) { if (!tugAtNose(q, m)) return; m.wants = null; m.tug = 1; m.t = 0; } if (m.t < 1.5) return; goes(m, 'tow'); }, // until a tug has come to its nose
  tow(g, q, m, dt) { if (m.goes !== 'below' && m.s > 16) m.lift = null; if (m.s < m.way.len) { rolls(q, m, dt, O.tow * 1.3, m.way.len); m.t = 0; return; } rest(m, dt); if (m.t < 1) return; if (!m.then) { settled(q, m); return; } turns(m); goes(m, 'push'); },
  // ---- on an elevator
  down(g, q, m, dt) { if (!canLift(q, m.lift)) return; q.el[m.lift] = up1(q.el[m.lift] + dt / O.lift); m.y = DECK + (HANGAR - DECK) * liftAt(q.el[m.lift]) + STAND[m.kind]; if (q.el[m.lift] < 1) { m.t = 0; return; } if (!tugAtNose(q, m)) return; m.wants = null; m.tug = 1; [m.way, m.then] = below(m.kind, m.bay, m.lift, true); m.s = m.v = m.a = 0; goes(m, 'below'); },
  below(g, q, m, dt) { // to its place in the hangar
    if (m.s < m.way.len) { rolls(q, m, dt, O.aisle, m.way.len); m.t = 0; return; } rest(m, dt); if (m.t < 1) return; if (m.then) { turns(m); m.t = 0; return; } m.dead = true; m.w.craft = null; m.w.at = 'hangar'; m.w.bay = m.bay;
  },
  wait(g, q, m, dt) { // from its place in the hangar to the elevator, and on to it when the platform is down
    if (!m.tug && m.s === 0 && m.wants !== null) { m.wants ??= [m.x, m.z, m.h, 0, 0, 1]; if (!tugAtNose(q, m)) return; m.wants = null; m.tug = 1; m.t = 0; }
        const last = !m.then, edge = last && q.el[m.lift] < 1 ? Math.max(0, m.way.len - 14) : m.way.len; if (m.s < m.way.len) { rolls(q, m, dt, O.aisle, edge); m.t = 0; return; } rest(m, dt); if (m.t < 1) return; if (!last) { turns(m); m.t = 0; return; }
    m.tug = 0; if (m.t < 3) return; m.bay = null; const p = m.straight ? forward(m.lift, m.w.spot) : m.kind === 'heli' ? heliWay(m.w.spot) : between(ELEVATORS[m.lift].name, m.w.spot)[0]; if (p) awaits(m, p); goes(m, 'rise');
  },
  rise(g, q, m, dt) {
    // One that rolls past can't get by its nose, and it can't leave the elevator because of that one: it goes down again until the other has passed
    const stuck = q.movers.some((o) => o !== m && !o.dead && o.kind === 'jet' && (o.act === 'taxi' || o.act === 'in') && far(o, m) < 32 && (m.duck > 0 || (o.held ?? 0) > 30)); if (m.kind === 'jet' && !(m.duck > 0) && q.el[m.lift] === 0 && m.t > 30 && stuck && canLift(q, m.lift)) { m.duck = 1; m.tug = 0; m.wants = null; }
    if (m.duck > 0) { if (!stuck) m.duck -= dt / 4; if (canLift(q, m.lift)) q.el[m.lift] = up1(q.el[m.lift] + dt / O.lift); m.y = DECK + (HANGAR - DECK) * liftAt(q.el[m.lift]) + STAND[m.kind]; m.t = 0; if (!(m.duck > 0) && !m.straight) awaits(m, between(ELEVATORS[m.lift].name, m.w.spot)[0]); return; }
    if (canLift(q, m.lift)) q.el[m.lift] = up1(q.el[m.lift] - dt / O.lift); m.y = DECK + (HANGAR - DECK) * liftAt(q.el[m.lift]) + STAND[m.kind]; if (q.el[m.lift] > 0) { m.t = 0; return; }
    m.w.at = 'deck'; if (m.wants) { if (m.t < 2 || !tugAtNose(q, m)) return; m.wants = null; m.tug = 1; m.t = 0; } if (m.straight) { const w = forward(m.lift, m.w.spot); if (!w) { settled(q, m); return; } if (m.t < 1.5) return; m.way = w; m.then = null; m.s = m.v = m.a = 0; goes(m, 'tow'); return; }
    if (m.lift === 2) { if (near(q) || !stripFree(q, m)) return; m.way = heliWay(m.w.spot); m.then = null; m.dir = 'in'; } else { const [a, b] = between(ELEVATORS[m.lift].name, m.w.spot); m.crossing = crosses(a.nodes); m.dir = `tow${m.w.n}`; if (until(q, m, a, 0, 1) < a.len || until(q, m, b, 0, 1) < b.len || near(q) || (m.crossing && (q.final || !(stripFree(q, m) || byWaiting(q, m, a, b))))) return; m.way = a; m.then = b; } if (m.t < 1.5) return; m.s = m.v = m.a = 0; if (m.lift !== 2) sets(q, m); goes(m, 'tow');
  },
  spin(g, q, m) { if (!wanted(m.w) && m.t < 1) { settled(q, m); return; } m.rp = up1(m.t / O.spin); if (m.rp >= 1 && canHover(q)) airborne(g, q, m, 'lift'); },
  stop(g, q, m, dt) { // the crew draws it on to its mark
    const s = spotOf(m.w.spot), k = Math.min(1, dt * 0.9); if (s) { m.x += (s.x - m.x) * k; m.z += (s.z - m.z) * k; m.h = wrapAngle(m.h + wrapAngle(s.h - m.h) * k); } m.rp = 1 - up1(m.t / O.stop); if (m.rp <= 0) settled(q, m); },
};
// Its catapult has been hit while it waited: to another one, if there is a way from where it is
function reroute(q, m) {
  const bow = q.parked.slice(0, 6).every((v) => v === -1), n = [0, 1].find((k) => k !== m.cat && canLaunch(q, k) && (k !== 1 || bow)); if (n === undefined) return; const c = CATS[n];
  m.cat = n; m.dir = 'out'; m.way = wheelway([[m.x, m.z], [m.x + Math.sin(m.h) * 10, m.z - Math.cos(m.h) * 10], [c.from[0] - Math.sin(c.hdg) * LINE, c.from[1] + Math.cos(c.hdg) * LINE], c.from]); m.way.stop = Math.max(0, m.way.len - 33); m.s = m.v = m.a = 0;
}
// Off the deck, and into the world
function airborne(g, q, m, state) {
  const w = m.w, p = hang(poseOf(q), m), j = w.job; m.dead = true; w.at = 'air';
  const c = { id: m.id, owner: q.cid, home: q, wing: w, born: g.time, x: p.x, y: p.y, z: p.z, hdg: p.h, pitch: p.p, roll: p.r, hp: w.hp, state, t: 0, cx: j?.x ?? q.x, cz: j?.z ?? q.z, left: m.kept?.left ?? (w.kind === 'jet' ? JET.stay : HELI.stay) };
  if (w.kind === 'jet') { const [weapon, n] = JET.loads[m.load] ?? JET.loads.air; Object.assign(c, { kind: 'jet', load: m.load, w: weapon, main: n, heat: JET.heat.count, rounds: JET.gun.rounds, flares: JET.flares.count, flareCd: 0, jamT: 0, jamCd: 0, wait: 0, think: 0, side: 1, v: m.v + q.v, pull: 0, burn: 1, th: 1, mark: null, goal: null, job: null, turning: g.random() < 0.5 ? 1 : -1, gear: 1, cat: m.cat, ...m.kept }); }
  else Object.assign(c, { kind: 'heli', v: q.v, cable: 0, tx: c.cx, tz: c.cz, fish: HELI.torpedo.count, darts: HELI.hellfire.count, dartIn: 0, flares: HELI.flares, power: 1, pad: w.spot });
  w.craft = c; g.aircraft.push(c); return c;
}
// Down on the deck: out of the world, and back among those that move on it
function aboard(g, q, c, l, more) {
  const w = c.wing; c.dead = true; const m = { id: c.id, w, kind: w.kind, x: l.x, y: DECK + STAND[w.kind], z: l.z, h: l.h, p: 0, v: 0, s: 0, t: 0, order: q.turnNo++, ...more }; w.at = 'deck'; w.craft = m; w.hp = Math.max(1, c.hp ?? 100); w.job = null; w.arm = w.ready = 0; q.movers.push(m); return m;
}

// ---- in the air: orders, and when to come home --------------------------------------------
// True while the way out or home is flown here. Otherwise it flies as every other jet or helicopter does, round the place its job names
export function wingJet(g, q, dt) {
  if (!q.home) return false; if (q.born === g.time) return true; const ship = q.home, j = q.wing?.job; // the deck has moved it this step already
  if (q.state === 'come' || q.state === 'on') {
    if (j && j.kind !== 'home') { if (q.job !== j.no) { q.job = j.no; q.goal = null; q.mark = j.target ?? null; if (Math.hypot(j.x - q.x, j.z - q.z) > (j.r ?? JET.patrol) + 400) q.state = 'come'; } q.cx = j.x; q.cz = j.z; q.r = j.r; }
    const back = far(q, ship) / JET.cruise + O.bingo + 30 * g.aircraft.filter((o) => o !== q && o.home === ship && ['home', 'final', 'wave'].includes(o.state) && o.kind === 'jet').length, empty = q.main <= 0 && q.heat <= 0 && q.rounds < 40;
    if (ship.lost) { if (q.left >= 1) return false; q.state = 'ditch'; q.t = 0; } else if (!j || j.kind === 'home' || q.left < Math.max(2, back - 100) || empty || (q.hp ?? 100) < O.worn || q.hurt?.engine.some((e) => e <= 0)) goHome(q); else return false;
  }
  if (q.state === 'fall') return false; q.t += dt; q.left -= dt * (q.burn ? JET.thirst : 1);
  if (q.state === 'go' || (ship.lost && q.left <= 0 && q.state !== 'ditch') || q.left < -O.reserve) { q.state = 'ditch'; q.t = 0; q.gear = q.hook = 0; }
  ({ lift: climbs, home: waits, final: comesDown, wave: goesRound, ditch }[q.state] ?? waits)(g, q, ship, dt); return true;
}
function goHome(q) { q.state = 'home'; q.goal = q.shoot = null; q.t = 0; if (q.wing) q.wing.job = { ...(q.wing.job ?? {}), kind: 'home' }; }
// It turns by `turn` radians a second and points its nose at `pitch`, going up or down at `climb` metres a second
function flies(q, dt, turn, pitch, v, climb, accel = 12) {
  q.v += clamp(v - q.v, -9 * dt, accel * dt); q.hdg = wrapAngle(q.hdg + turn * dt); q.roll += clamp(clamp(Math.atan((turn * q.v) / G), -1.1, 1.1) - q.roll, -1.6 * dt, 1.6 * dt); q.pitch += clamp(pitch - q.pitch, -0.35 * dt, 0.35 * dt);
  q.vy = (q.vy ?? 0) + clamp(climb - (q.vy ?? 0), -26 * dt, 26 * dt); q.y += q.vy * dt; const c = Math.sqrt(Math.max(0, q.v * q.v - q.vy * q.vy)); q.x += Math.sin(q.hdg) * c * dt; q.z -= Math.cos(q.hdg) * c * dt; q.pull = Math.min(1, Math.abs(turn * q.v) / (JET.load * G)); q.stick = [clamp((pitch - q.pitch) * 4, -1, 1), clamp((turn * q.v) / G - q.roll, -1, 1), 0];
}
function climbs(g, q, ship, dt) {
  if (q.t < dt * 1.5) q.vy = Math.max(q.vy ?? 0, 0); q.burn = q.t < 3 ? 1 : 0; q.th = 1; if (q.t > 1.6) q.gear = 0; const out = q.t > 1.4 && q.t < 3.4 ? (q.cat === 0 ? 0.14 : -0.14) : 0; // a turn away from the ship's course, to the side of its catapult
  flies(q, dt, out, q.t < 0.35 ? 0.1 : 0.24, 190, q.t < 0.5 ? 1.5 : 26, 24); if (q.t > 3.6 && q.y > 70) { q.state = 'come'; q.left = Math.max(q.left, 30); q.burn = 0; q.vy = 0; }
}
// Where it is as seen from the strip: metres astern of the place where it should touch down, metres to the right of the middle, and metres above the slope
// The way down: a gentle slope, and with hills astern (`ship.steep`) a steeper one before it. Metres above the deck, `d` metres from it
const downAt = (d, steep) => Math.max(0, d) * STRIP.slope + (steep ? Math.max(0, d - 900) * 0.16 : 0);
function onSlope(q, ship) {
  const [x, z] = stripAt(STRIP.touch), t = hang(poseOf(ship), { x, y: DECK + STAND.jet, z }), D = wrapAngle(ship.hdg + STRIP.hdg), dx = q.x - t.x, dz = q.z - t.z, away = -(dx * Math.sin(D) - dz * Math.cos(D));
  return { away, off: dx * Math.cos(D) + dz * Math.sin(D), up: q.y - t.y - downAt(away, ship.steep), D, t };
}
// Is the way down over water, for a ship at x, z that heads for `hdg`? 
function wayOverSea(g, x, z, hdg, steep) {
  const { D, t } = onSlope({ x: 0, z: 0, y: 0 }, { x, y: 0, z, hdg, pitch: 0, roll: 0 }), sn = Math.sin(D), c = Math.cos(D);
  for (let d = 180; d <= O.gate; d += 60) for (const s of d > 900 ? [-70, 0, 70] : [-35, 0, 35]) if (g.terrain.heightAt(t.x - sn * d + c * s, t.z + c * d + sn * s) > downAt(d, steep) - (d > 900 ? 25 : 12)) return false; return true;
}
// Metres of deep water straight ahead of the ship on that course
function straight(g, q, hdg) {
  const sn = Math.sin(hdg), c = Math.cos(hdg), low = -CARRIER.draught - CARRIER.room; for (let d = 80; d <= 1600; d += 80) { const x = q.x + sn * d, z = q.z - c * d; if (Math.hypot(x, z) > WORLD.battleRadius - 60 || [-70, 0, 70].some((s) => shoal(g.terrain, x + c * s, z + sn * s) > low)) return d - 80; } return 1600;
}
const wayClear = (g, ship) => { if (!(ship.lookAt > g.time)) { ship.lookAt = g.time + 1; ship.clear = wayOverSea(g, ship.x, ship.z, ship.hdg, ship.steep); } return ship.clear; };
// With jets on their way home the ship needs a straight course that has open sea ahead of it, and astern for those that come down. It takes the one nearest to where it heads,
// and stays on it until they are down. Only a torpedo or a submarine close by goes first (carriercaptain.js)
function recovers(g, q) {
  const home = g.aircraft.filter((o) => o.home === q && o.kind === 'jet' && !o.dead && ['home', 'final', 'wave'].includes(o.state) && far(o, q) < 4500); if (!home.length || !canLand(q)) { q.landOn = null; return; } if (q.fled > g.time) { q.landOn = null; return; }
  const busy = q.final && q.final.state === 'final'; if (q.landOn !== null && !busy && (Math.abs(wrapAngle(q.order.hdg - q.landOn)) > 0.02 || !(clearFor(g, q, q.landOn, CARRIER.patrol) > 45) || (Math.abs(wrapAngle(q.hdg - q.landOn)) < 0.1 && !wayClear(g, q)))) q.landOn = null;
  if (q.landOn === null && !busy) {
    if (q.landTry > g.time) return; q.landTry = g.time + 6;
    // The best one: a long way straight on, but it must not take too long to turn there
    let high = -Infinity; for (let k = 0; k < 32; k++) {
      const h = wrapAngle(q.hdg + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.2), run = straight(g, q, h), worth = Math.min(run, 1600) / CARRIER.patrol - (Math.abs(wrapAngle(h - q.hdg)) / CARRIER.turn) * 1.4; if (run < 500 || worth <= high || !(clearFor(g, q, h, CARRIER.patrol) > 50)) continue;
      for (const steep of [false, true]) if (worth - (steep ? 15 : 0) > high && [0, 200, 400].every((m) => wayOverSea(g, q.x + Math.sin(h) * m, q.z - Math.cos(h) * m, h, steep))) { high = worth - (steep ? 15 : 0); q.landOn = h; q.steep = steep; q.lookAt = 0; break; }
    }
    if (q.landOn === null) return; q.course = q.order.hdg = q.landOn;
  }
  q.steady = g.time + 3;
}
const settledShip = (g, q) => q.landOn !== null && Math.abs(wrapAngle(q.hdg - q.landOn)) < 0.22 && canTake(g, q);
const steadyShip = (q) => Math.abs(q.rud) < 0.45 && Math.abs(q.roll) < 0.1;
export const canTake = (g, q) => !q.lost && canLand(q) && steadyShip(q) && wayClear(g, q);
// The next one sets out as soon as the strip is sure to be empty when it arrives, also when somebody still has to cross it on the way to a spot behind the island
// Round the ship until it is its turn. The one with the least fuel comes first, and the next one sets out while the one before it is on the slope
// And now and then those that want to take off get their turn, unless somebody up there is short of fuel
const turnOut = (q, c) => c.left > -O.reserve * 0.5 && (q.movers.some((m) => m.act === 'start' && m.t > 32) || q.wing.some((w) => w.at === 'deck' && !w.craft && w.due !== undefined && q.now - w.due > O.patience));
const clearSoon = (q, c) => { const t = lands(q, c), f = q.final; return t > emptyIn(q) + 3 && (!f || f === c || t > outOf(q, null, home_(f.wing), lands(q, f) + STOPS) + 3); };
const soonClear = (g, ship, c) => { if (c.looks > g.time) return false; c.looks = g.time + 0.2; return clearSoon(ship, c); }; // five times a second is often enough
function waits(g, q, ship, dt) {
  const list = g.aircraft.filter((o) => o.home === ship && o.kind === 'jet' && o.state === 'home' && !o.dead).sort((a, b) => a.left - b.left), S = onSlope(q, ship); q.burn = 0; q.gear = q.hook = 0;
  if (!settledShip(g, ship)) handsOn(ship, q); // the ship still turns
  else if (ship.final !== q && ship.next !== q && !ship.lost && !(q.again > g.time) && list.find((o) => o !== ship.final && o !== ship.next && far(o, ship) < 3500 && !(o.again > g.time)) === q && soonClear(g, ship, q) && !turnOut(ship, q)) { if (!ship.final) ship.final = q; else if (!ship.next && ship.final.state === 'final') ship.next = q; }
  if (ship.final !== q && ship.next !== q) { const d = far(q, ship), R = O.ring, h = bearingTo(q.x, q.z, ship.x, ship.z) - clamp(((R * 1.9 - d) / R) * (Math.PI / 2), 0, 2.2), high = O.high + O.step * Math.max(0, list.indexOf(q)); steer(g, q, h, clamp((high - q.y) / 400, -0.3, 0.25), d > 2500 ? JET.quick : JET.slow + 25, dt); return; }
  q.away = S.away; const gx = S.t.x - Math.sin(S.D) * O.gate, gz = S.t.z + Math.cos(S.D) * O.gate, d = Math.hypot(gx - q.x, gz - q.z), high = STAND.jet + DECK + downAt(O.gate, ship.steep);
  const first = (!ship.final || ship.final === q) && stripFree(ship); // with somebody ahead of it, it comes the whole way round
  if (d < 420 || (S.away > (first ? 1000 : 1750) && S.away < 2600 && Math.abs(S.off) < S.away * 0.3 && Math.abs(wrapAngle(q.hdg - S.D)) < 0.7 && Math.abs(q.y - high) < 60)) { q.state = 'final'; q.t = 0; q.vy = Math.sin(q.pitch) * q.v; comesDown(g, q, ship, dt); return; }
  steer(g, q, bearingTo(q.x, q.z, gx, gz), clamp(((d > 1500 ? high + 60 : high) - q.y) / 300, -0.25, 0.25), d > 1100 ? JET.quick : JET.slow, dt);
}
function comesDown(g, q, ship, dt) {
  const S = onSlope(q, ship), { away, off, up, D } = S; q.away = away; q.gear = away < O.turnIn ? 1 : 0; q.hook = q.gear; q.burn = 0;
  const ground = g.terrain.heightAt(q.x + Math.sin(q.hdg) * 160, q.z - Math.cos(q.hdg) * 160), wrong = away < 700 && (Math.abs(off) > 14 + away * 0.12 || Math.abs(up) > 8 + away * 0.04), shut = away < 240 && (!stripFree(ship) || (away > 40 && !canTake(g, ship))) && (!stripFree(ship) || (away > 40 && !canTake(g, ship)));
  if (ship.lost || wrong || shut || q.t > 60 || (away < 1300 && ground > q.y - 12)) { again(g, q, ship); return; }
  // Sideways it closes in on the middle of the strip, which moves on with the ship at a slant
  const vs = ship.v * Math.sin(ship.hdg - D), most = 0.75 * q.v * clamp(away / 900, 0.12, 1), side = clamp(-off * (away < 700 ? 0.42 : 0.24), -most, most) + vs, h = D + Math.asin(clamp(side / Math.max(q.v, 50), -0.95, 0.95)), w = away > 900 ? 0.42 : 0.2;
  const v = away > 1000 ? 98 : O.land + ship.v * 0.98 + 14 * clamp((away - 350) / 650, 0, 1), close = q.v * Math.cos(q.hdg - D) - ship.v * Math.cos(ship.hdg - D), down = away > 1500 ? clamp(-up * 0.5, -14, 14) - (ship.steep ? q.v * 0.22 : 0) : -close * (STRIP.slope + (ship.steep && away > 900 ? 0.16 : 0)) * (away > 0 ? 1 : 0.6) - clamp(up * 0.7, -8, 14) + (away > 1300 && ground > q.y - 35 ? 16 : 0);
  flies(q, dt, clamp(wrapAngle(h - q.hdg) * 1.6, -w, w), away < 1300 ? 0.105 : 0.04, v, down); q.th = clamp(0.5 + (v - q.v) * 0.1, 0.25, 0.9); q.air = q.v > v + 6 ? 1 : 0;
  if (away > 0) return;
  if (Math.abs(off) > O.wide || Math.abs(q.y - S.t.y) > 3.5) { again(g, q, ship); return; }
  // On the deck. Mostly it takes a wire
  const l = inShip(ship, q), dx = l.x - STRIP.from[0], dz = l.z - STRIP.from[1], s0 = dx * Math.sin(STRIP.hdg) - dz * Math.cos(STRIP.hdg), sore = (q.hurt ? 0.08 : 0) + Math.abs(ship.roll) * 0.8, missed = !(ship.wires > 0) || (g.random() < O.miss + sore && q.left > 60 - O.reserve), n = g.random(), wire = n < 0.2 ? 0 : n < 0.75 ? 1 : 2, m = aboard(g, ship, q, { x: l.x, z: l.z, h: wrapAngle(q.hdg - ship.hdg) }, { act: 'trap', onStrip: true, hook: 1, th: 1, s: s0, from: s0, off: dx * Math.cos(STRIP.hdg) + dz * Math.sin(STRIP.hdg), v: close, wireNo: wire + 1, wireAt: Math.max(s0 + 1, STRIP.wires[wire] + 2) }); handsOn(ship, q); m.y += clamp(q.y - S.t.y, 0, 0.6);
  g.emit({ e: 'deckDown', i: ship.id, x: r0(q.x), z: r0(q.z), ...(missed && { m: 1 }) }, g.hearing({ ...ship, y: -5, id: null }, 1800, false));
  if (missed) { goes(m, 'bolt'); m.kept = { left: q.left, main: q.main, heat: q.heat, rounds: q.rounds, flares: q.flares, load: q.load, w: q.w, hurt: q.hurt }; }
}
// The hook has missed every wire: full power, and off the end of the strip
ACTS.bolt = (g, q, m, dt) => {
  m.v += 11 * dt; m.s += m.v * dt; m.th = 1; m.bu = m.t > 0.4 ? 1 : 0; const [x, z] = stripAt(m.s), k = Math.min(1, (m.s - m.from) / 120); m.x = x + m.off * Math.cos(STRIP.hdg) * (1 - k); m.z = z + m.off * Math.sin(STRIP.hdg) * (1 - k); m.h = STRIP.hdg; m.y = DECK + STAND.jet; m.p = 0.09 * Math.max(0, 1 - m.t / 0.35) + 0.1 * up1((m.s - 200) / 30);
  if (m.s >= LENGTH) { const c = airborne(g, q, m, 'wave'); c.load = m.kept.load; c.wing.job = { kind: 'home' }; c.hook = 1; c.vy = 1; }
};
// It is out of the row: the one behind it is the first now
function handsOn(ship, q) { if (ship.final === q) { ship.final = ship.next; ship.next = null; } if (ship.next === q) ship.next = null; }
function again(g, q, ship) { q.state = 'wave'; q.t = 0; handsOn(ship, q); q.again = g.time + 8; }
// Waved off: full power, up and away to port
function goesRound(g, q, ship, dt) {
  q.th = 1; q.burn = q.t < 2.5 ? 1 : 0; if (q.t > 1.5) q.gear = q.hook = 0; const D = ship.hdg + STRIP.hdg - (q.t > 1 ? 0.35 : 0); flies(q, dt, clamp(wrapAngle(D - q.hdg), -0.3, 0.3), 0.26, 170, q.t < 0.4 ? 6 : 27, 26); if (q.t > 6 && q.y > 90) { q.state = 'home'; q.t = 0; q.vy = 0; }
}
// No fuel, and nowhere to land: its pilot puts it into the sea, clear of everybody
function ditch(g, q, ship, dt) {
  q.burn = 0; q.th = 0; handsOn(ship, q); const near_ = !ship.down && far(q, ship) < 500, h = near_ ? bearingTo(ship.x, ship.z, q.x, q.z) : q.hdg; flies(q, dt, clamp(wrapAngle(h - q.hdg) * 0.6, -0.25, 0.25), 0.08, 72, q.y > 60 ? -16 : -5);
  const land = Math.max(0, g.terrain.heightAt(q.x, q.z)); if (q.y > land + 1.5) return; q.dead = true; if (q.wing) lose(q.wing); g.emit({ e: 'airDown', k: 'jet', own: q.owner, by: null, why: 'fuel', x: r0(q.x), y: r0(q.y), z: r0(q.z) }); g.emit({ e: 'crash', k: 'jet', x: r0(q.x), y: r0(land), z: r0(q.z), w: land > 0 ? 0 : 1 });
}

// ---- helicopters in the air ------------------------------------------------------------------
const padOn = (q, c) => { const s = spotOf(c.pad); return { l: s, side: s.x < 0 ? -1 : 1, p: hang(poseOf(q), { x: s.x, y: DECK + STAND.heli, z: s.z, h: s.h }) }; };
// Sideways over the ship, beside what the ship itself makes
function drifts(q, ship, dt, x, z, y, pace) {
  const l = inShip(ship, q), k = Math.hypot(x - l.x, z - l.z), v = Math.min(pace, k * 0.7), dx = k ? ((x - l.x) / k) * v : 0, dz = k ? ((z - l.z) / k) * v : 0, s = Math.sin(ship.hdg), c = Math.cos(ship.hdg), ease = Math.min(1, dt * 1.6); q.dx = (q.dx ?? 0) + (dx - (q.dx ?? 0)) * ease; q.dz = (q.dz ?? 0) + (dz - (q.dz ?? 0)) * ease;
  q.x += (s * ship.v + c * q.dx - s * q.dz) * dt; q.z += (-c * ship.v + s * q.dx + c * q.dz) * dt; q.y += clamp((y - q.y) * 1.1, -2.6, O.climb) * dt; q.v = ship.v; q.roll += (clamp(q.dx * 0.022, -0.16, 0.16) - q.roll) * Math.min(1, dt * 2); q.pitch += (0.03 + clamp(q.dz * 0.012, -0.1, 0.1) - q.pitch) * Math.min(1, dt * 2); return k;
}
// Every step while it belongs to a carrier. True when this has flown it
export function wingHeli(g, q, dt) {
  const ship = q.home; if (!ship?.cls || !q.wing) return false; if (q.born === g.time) return true; const w = q.wing, j = w.job; q.t += dt;
  if (ship.lost) { if (q.state === 'lift' || q.state === 'land' || q.state === 'home') q.state = 'move'; if (q.left < 1) { sinks(g, q, dt); return true; } q.t -= dt; return false; }
  if (q.state === 'lift') {
    const { l, side } = padOn(ship, q); q.power = 1; const out = q.y > HOVER - 4; q.out ||= out; if (!q.out) { drifts(q, ship, dt, l.x, l.z, HOVER, 1); return true; }
    const k = drifts(q, ship, dt, side * O.aside, l.z, HOVER, 13); q.hdg = wrapAngle(q.hdg + clamp(wrapAngle(ship.hdg + side * 0.9 - q.hdg), -0.5 * dt, 0.5 * dt)); if (k < 14) { q.state = 'move'; q.v = Math.max(0, ship.v); q.t = 0; q.job = undefined; } return true;
  }
  if (q.state === 'home') return false; // the way there is flown in air.js, to the place that padWay names
  if (q.state === 'land') {
    if (!canHover(ship) || ship.blocked.includes(q.pad)) { if (!anotherPad(ship, q)) q.state = 'home'; } const { l, side } = padOn(ship, q), turn = clamp(wrapAngle(ship.hdg + l.h - q.hdg), -0.7 * dt, 0.7 * dt); q.hdg = wrapAngle(q.hdg + turn);
    q.over ||= !liftBusy(ship, q.pad) && drifts(q, ship, 0, l.x, l.z, HOVER, 9) < 1 && Math.abs(turn) < 0.004; const k = drifts(q, ship, dt, l.x, l.z, q.over ? DECK + STAND.heli - 1 : HOVER, 9), low = inShip(ship, q); if (k > 2.5) q.over = false;
    if (q.over && low.y <= DECK + STAND.heli + 0.05) { aboard(g, ship, q, { x: low.x, z: low.z, h: wrapAngle(q.hdg - ship.hdg) }, { act: 'stop', rp: 1, fish: q.fish, darts: q.darts }); return true; } return true;
  }
  // On its job: a new place, or time to go
  const back = far(q, ship) / HELI.speed; if (!j || j.kind === 'home' || (q.hp ?? 100) < O.worn || q.left < Math.min(20, back * 0.5)) q.left = Math.min(q.left, 0); else if (q.job !== j.no || Math.hypot(q.asked.x - j.x, q.asked.z - j.z) > 300) { q.job = j.no; q.asked = { x: j.x, z: j.z }; q.mark = j.target?.kind ? j.target : null; q.newJob = { x: j.x, z: j.z }; }
  q.t -= dt; return false;
}
function anotherPad(ship, q) { const s = freeSpot(ship, 'heli'); if (!s) return false; q.pad = q.wing.spot = s.name; return true; }
// On the way home it makes for a place beside the ship, on the side of its spot, and well above the ship if it has to cross it
export function padWay(g, q) {
  const ship = q.home, { l, side } = padOn(ship, q), at = hang({ ...poseOf(ship), p: 0, r: 0 }, { x: side * O.aside, y: 0, z: l.z }), me = inShip(ship, q), d = Math.hypot(at.x - q.x, at.z - q.z), lead = ship.v / 0.42; q.back = (q.back ?? 0) + 1 / 30;
  if (q.wing.job?.kind !== 'home') q.wing.job = { kind: 'home' };
  if ((!canHover(ship) || ship.blocked.includes(q.pad)) && !(canHover(ship) && anotherPad(ship, q))) { if (q.back > 150) return null; } else if (d < 26 && Math.abs(q.y - ship.y - HOVER) < 14 && q.v < ship.v + 11) { const t = q.hdg - ship.hdg; q.state = 'land'; q.t = 0; q.over = false; q.dx = Math.sin(t) * q.v; q.dz = ship.v - Math.cos(t) * q.v; return null; } // it keeps the speed it came with, and loses it bit by bit
  return { x: at.x + Math.sin(ship.hdg) * lead, z: at.z - Math.cos(ship.hdg) * lead, high: me.x * side < 50 && Math.abs(me.z) < 260 ? 84 : d > 300 ? HELI.cruise + 12 : HOVER };
}
// Out of fuel: down on to the sea
export function sinks(g, q, dt) { q.v *= Math.exp(-dt); q.x += Math.sin(q.hdg) * q.v * dt; q.z -= Math.cos(q.hdg) * q.v * dt; q.y -= 5 * dt; const land = Math.max(0, g.terrain.heightAt(q.x, q.z)); if (q.y > land + 1.5) return; q.dead = true; if (q.wing) lose(q.wing); g.emit({ e: 'airDown', k: 'heli', own: q.owner, by: null, why: 'fuel', x: r0(q.x), y: r0(q.y), z: r0(q.z) }); g.emit({ e: 'crash', k: 'heli', x: r0(q.x), y: r0(land), z: r0(q.z), w: land > 0 ? 0 : 1 }); }
// Low over the sea it must not meet the ship
export const overCarrier = (g, q) => { for (const o of g.traffic) if (o.cls === 'carrier' && !o.down && far(o, q) < 520) { const l = inShip(o, q); if (Math.abs(l.x) < 95 && Math.abs(l.z) < 270) return 84; const f = inShip(o, { x: q.x + Math.sin(q.hdg) * q.v * 5, y: 0, z: q.z - Math.cos(q.hdg) * q.v * 5 }); if (Math.abs(f.x) < 95 && Math.abs(f.z) < 270) return 84; } return 0; };

// ---- what players are told ------------------------------------------------------------------
export function deckSeen(g, seen) {
  return g.traffic.filter((q) => q.movers?.length && !q.down && seen(q)).flatMap((q) => q.movers.map((m) => ({ i: m.id, dk: q.id, ak: m.kind === 'jet' ? 2 : 1, o: 0, x: r2(m.x), y: r2(m.y), z: r2(m.z), h: r3(m.h), p: r3(m.p), r: 0, v: r1(m.v), g: 1, ...(m.tug && { tg: 1, ta: r2(m.ta ?? 0) }), ...(m.b && { nw: r2(m.b) }), ...(m.folded && { fw: 1 }), ...(m.wants && { tw: m.wants.map(r2) }),
    ...(m.kind === 'jet' ? { th: r2(m.th ?? 0), bu: r1(m.bu ?? 0), pl: 0, ...(m.hook && { hk: 1 }), ...(m.lb && { lb: 1 }), ...(m.wire && { aw: m.wire }), ...(m.act === 'hook' || m.act === 'shot' ? { ct: m.cat + 1 } : {}) } : { rp: r2(m.rp ?? 0), tl: m.fish ?? HELI.torpedo.count, hl: m.darts ?? HELI.hellfire.count }) })));
}
