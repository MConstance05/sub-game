// What damage does to an aircraft carrier. shipparts.js keeps count of how badly each part is hurt, shipwreck.js of the water in it. Here is what that
// means: what the flight deck can still do, power, aircraft that burn where they stand, the magazine, water let in on the other side against a list,
// and what becomes of the helicopters when the ship is lost. The flight deck and the captain ask the functions at the top, and change nothing here.
import { CARRIER } from './constants.js';
import { DECK, HANGAR, CATS, SPOTS, PARKED, PARTS, STRIP, ELEVATORS, stripAt } from './carrierplan.js';
import { works, hurtParts, light, partNo } from './shipparts.js';
import { doom } from './shipwreck.js';
import { spotOf, lose } from './airwing.js';
import { fromShip } from './carrier.js';
import { down } from './air.js';
import { padHit } from './warship.js';

const C = CARRIER, FIT = 0.63, r0 = Math.round, r1 = (v) => Math.round(v * 10) / 10, among = (g, [a, b]) => a + (b - a) * g.random();
const water = (q) => q.holds.reduce((a, h) => a + h, 0) / 6;

// ---- what still works ------------------------------------------------------------
// Both reactors feed everything on board. With one of them gone it gets by, and with both only the emergency generators are left, which turn no catapult or elevator
export function power(q) { const a = works(q, 'engine1'), b = works(q, 'engine2'); return a + b <= 0 ? 0.25 : Math.min(1, 0.4 + 0.3 * (a + b)); }
const FED = /^(radar|comms|essm|cat|elev|wires|lights)/; // the guns and the short-range missiles have batteries of their own
export const fit = (q, name) => works(q, name) * (FED.test(name) ? power(q) : 1);
const running = (q) => !q.lost && power(q) > 0.3, level = (q, roll, pitch) => Math.abs(q.roll) < roll && Math.abs(q.pitch) < pitch;
// May catapult n (0 to 3) be used? 3 and 4 cross the landing strip, and are shut while something burns there
export const canLaunch = (q, n) => running(q) && works(q, CATS[n].name) >= FIT && works(q, n < 2 ? 'deck1' : 'deck2') >= 0.45 && level(q, 0.1, 0.06) && !(CATS[n].strip && q.foul);
export const canLand = (q) => running(q) && q.wires > 0 && works(q, 'deck3') >= 0.45 && level(q, 0.085, 0.05) && !q.foul;
export const canLift = (q, n) => running(q) && works(q, ELEVATORS[n].name) >= FIT;
export const canHover = (q) => !q.lost && level(q, 0.12, 0.08); // helicopters need no more than a level place to stand
// How fast weapons, fuel and repairs go on, from 1 down to 0. With its magazine flooded there is little to load
export const rearmPace = (q) => (q.lost ? 0 : (q.drowned ? 0.35 : 0.4 + 0.6 * works(q, 'magazine')) * (0.5 + 0.5 * works(q, 'hangar')) * power(q) * (q.fire > 0.5 ? 0.6 : 1));
// How it is doing, in a word
export function state(q) {
  if (q.lost) return 'lost'; const w = water(q); if (q.hull < 40 || w > 0.33 || power(q) <= 0.3) return 'crippled';
  return q.hull < 80 || w > 0.08 || [0, 1, 2, 3].every((n) => !canLaunch(q, n)) || !canLand(q) ? 'hurt' : 'sound';
}

// ---- aircraft on board --------------------------------------------------------------
const out = (g, q, x, y, z) => { const p = fromShip(q, { x, y, z }); return { x: r1(p.x), y: r1(p.y), z: r1(p.z) }; };
const onBoard = (q) => (q.movers ?? []).filter((o) => !o.dead); // those that roll about on deck, or wait on a catapult (flightdeck.js)
const onStrip = (x, z) => { const [a, b] = stripAt(0), s = (x - a) * Math.sin(STRIP.hdg) - (z - b) * Math.cos(STRIP.hdg), o = (x - a) * Math.cos(STRIP.hdg) + (z - b) * Math.sin(STRIP.hdg); return s > 0 && s < 240 && Math.abs(o) < STRIP.wide / 2 + 4; };
// Something went off at `p`, in the ship's own directions. Aircraft near it are hurt, and those in the hangar if it came in below the flight deck
export function hurtAboard(g, q, p, kind) {
  const [most, reach] = C.bite[kind] ?? [0, 0]; if (!reach) return; const at = (x, y, z) => { const d = Math.hypot(p.x - x, p.y - y, p.z - z); return d < reach ? most * (1 - (d / reach) ** 1.5) * (0.75 + 0.5 * g.random()) : 0; };
  if (p.y > DECK - 5) {
    for (const w of q.wing) if (w.at === 'deck' && !w.craft && w.spot) { const s = spotOf(w.spot), harm = at(s.x, DECK + 1, s.z); if (harm) injure(g, q, w, harm, s); }
    PARKED.forEach((s, i) => { if (q.parked[i] === 1 && at(s.x, DECK + 1, s.z) > 38) { q.parked[i] = 0; burn(g, q, { park: i, x: s.x, z: s.z, kind: s.kind }); } });
    for (const o of onBoard(q)) { const harm = at(o.x, DECK + 1, o.z); if (harm) hurtCraft(g, q, o, harm); }
  } else if (p.y > 1 && Math.abs(p.z - 20) < 110) for (const w of q.wing) if (w.at === 'hangar' && g.random() < 0.25) injure(g, q, w, most * 0.6 * g.random(), null);
}
function injure(g, q, w, harm, s) { // s: where it stands, or nothing in the hangar
  w.hp -= harm; w.ready = Math.min(w.ready, Math.max(0, w.hp / 100)); if (w.hp > 0) return;
  const { spot, kind } = w; lose(w); if (s) burn(g, q, { spot, x: s.x, z: s.z, kind }); else light(q, 0, HANGAR + 2, 20, 0.4);
}
function hurtCraft(g, q, o, harm) {
  const { w } = o; if ((w.hp -= harm) > 0) return; o.dead = true; lose(w); if (onStrip(o.x, o.z)) q.foul = g.time + C.burn; burn(g, q, { x: o.x, z: o.z, kind: o.kind });
}
// It burns where it stands. It may go off in a few seconds, and what is left is pushed over the side
function burn(g, q, o) {
  light(q, o.x, DECK + 1, o.z, 0.5); q.wrecks.push({ ...o, until: g.time + C.burn }); if (g.random() < C.cook) later(g, q, among(g, [2, 6]), { x: o.x, y: DECK + 1, z: o.z });
  g.emit({ e: 'deckLoss', i: q.id, k: o.kind, ...out(g, q, o.x, DECK + 1, o.z) });
}
const later = (g, q, s, p) => { (q.cooking ??= []).push({ at: g.time + s, ...p }); };
function cookOff(g, q, p) { // fuel or weapons go off in the heat
  g.emit({ e: 'boom', k: 'deck', ...out(g, q, p.x, p.y, p.z) }); if (q.lost) return; hurtParts(g, q, p, 'cook', 2.4, 0.35); hurtAboard(g, q, p, 'cook');
}
// Bullets hit an aircraft on deck (rake.js): one of the air wing, one that moves about, or one that only stands there
export function shotAboard(g, q, o, harm, by) {
  if (o.w) injure(g, q, o.w, harm, o.s); else if (o.m) hurtCraft(g, q, o.m, harm);
  else { q.pierced ??= PARKED.map(() => 100); if ((q.pierced[o.park] -= harm) <= 0 && q.parked[o.park] === 1) { q.parked[o.park] = 0; const s = PARKED[o.park]; burn(g, q, { park: o.park, x: s.x, z: s.z, kind: s.kind }); } }
  if ((o.w?.hp ?? o.m?.w.hp ?? q.pierced?.[o.park]) <= 0) g.emit({ e: 'raked', i: q.id, cl: 1, k: o.kind, own: by, ...out(g, q, o.box[0], DECK + 1, o.box[2]) });
}
// A nuclear blast or a great wave sweeps the whole deck
export function sweepDeck(g, q, harm) {
  if (harm < 15) return; const hit = () => harm * (0.6 + 1.4 * g.random());
  for (const w of q.wing) if (w.at === 'deck' && !w.craft && w.spot) injure(g, q, w, hit(), spotOf(w.spot));
  PARKED.forEach((s, i) => { if (q.parked[i] === 1 && hit() > 60) { q.parked[i] = 0; burn(g, q, { park: i, x: s.x, z: s.z, kind: s.kind }); } });
  for (const o of onBoard(q)) hurtCraft(g, q, o, hit());
}

// ---- the magazine -------------------------------------------------------------------
// Wrecked, it blows up seconds later. If it is only hurt the crew has time to flood it, which makes it safe and leaves the aircraft short of weapons
function magazine(g, q, s) {
  const M = C.magazine, h = q.parts[partNo('magazine', C)], [, x, , z] = PARTS.find((o) => o[0] === 'magazine');
  if (q.blows) { if (g.time < q.blows) return; q.blows = 0; q.blown = true;
    g.emit({ e: 'shipBang', i: q.id, ...out(g, q, x, DECK, z) }); q.hits.push([x, DECK, z, 9, 1]); if (q.hits.length > C.damage.most) q.hits.shift(); hurtParts(g, q, { x, y: 8, z }, 'magazine', 13, 1); hurtAboard(g, q, { x, y: DECK, z }, 'magazine');
    for (const k of [1, 2]) q.leaks[k] += M.leak; q.hull = Math.max(0, q.hull - M.harm); if (q.hull <= 0) { q.cut ??= z; doom(g, q); } return; }
  if (q.blown || q.drowned) return;
  if (h <= 0) { q.blows = g.time + among(g, M.fuse); g.emit({ e: 'shipFuse', i: q.id, ...out(g, q, x, DECK, z) }); return; }
  if (h < 0.6 || q.drown) q.drown = (q.drown ?? 0) + s; if (q.drown > M.drown) { q.drowned = true; q.holds[1] = Math.min(1, q.holds[1] + 0.12); }
}

// ---- every step -----------------------------------------------------------------------
export function workDamage(g, q, dt) {
  if (q.cooking?.length) q.cooking = q.cooking.filter((o) => { if (g.time < o.at) return true; if (q.y > -12) cookOff(g, q, o); return false; });
  if (q.lost) { sinking(g, q, dt); return; }
  if ((q.minds = (q.minds ?? 0) + dt) < 0.25) return; const s = q.minds; q.minds = 0;
  magazine(g, q, s); if (q.lost) return;
  // A launcher that is wrecked with missiles in it burns
  q.whole ??= new Set(['ram1', 'ram2', 'essm1', 'essm2']); for (const k of q.whole) if (works(q, k) === 0) { q.whole.delete(k); const [, x, y, z] = PARTS.find((o) => o[0] === k); light(q, x, y, z, 0.4); if (g.random() < 0.6) later(g, q, among(g, [1.5, 5]), { x, y, z }); }
  // What is left of burnt aircraft goes over the side
  q.wrecks = q.wrecks.filter((o) => { if (g.time < o.until) return true; if (o.park !== undefined) q.parked[o.park] = -1; g.emit({ e: 'overside', i: q.id, k: o.kind, ...out(g, q, o.x < 0 ? -44 : 40, 0, o.z) }); return false; });
  if (q.foul && g.time > q.foul) q.foul = 0;
  q.wires = works(q, 'wires') >= FIT ? 1 : 0;
  q.blocked = [...new Set([...q.wrecks.map((o) => o.spot).filter(Boolean), ...holed(q)])];
  // Water let in on the other side takes the list off her, until the pumps can hold no more of it
  const L = C.level, room = L.most - (q.levelled ?? 0), k = Math.min(Math.abs(q.lean), L.rate * s * power(q), Math.max(0, room)); if (k > 0 && Math.abs(q.lean) > 0.004) { q.lean -= Math.sign(q.lean) * k; q.levelled = (q.levelled ?? 0) + k; q.holds = q.holds.map((h) => Math.min(1, h + k * L.cost)); }
  const now = state(q); if (now !== q.word) { if (q.word && now !== 'sound') g.emit({ e: 'cvnState', i: q.id, s: now }, [...q.known]); q.word = now; }
}
// Spots with a hole in the deck, until that part of the deck is mended
const holed = (q) => SPOTS.filter((s) => { const part = s.z < -60 ? 'deck1' : s.x < -8 ? 'deck3' : 'deck2'; return works(q, part) < FIT && q.hits.some((h) => h[1] > DECK - 4 && h[3] > 3.5 && Math.hypot(h[0] - s.x, h[2] - s.z) < 9); }).map((s) => s.name);

// Lost: what stands on her goes down with her. A helicopter in the air goes to an escort that has room, or flies on until its fuel is gone. Jets are flightdeck.js's to bring down
function sinking(g, q, dt) {
  if (!q.left_) {
    q.left_ = true; q.blows = 0; q.jam = null; for (const o of onBoard(q)) { o.dead = true; lose(o.w); } for (const w of q.wing) if (w.at !== 'air') lose(w);
    for (const o of g.aircraft) if (o.home === q && o.kind === 'heli' && !o.dead && o.state !== 'fall') { q.orphans = [...(q.orphans ?? []), o]; o.home = null; o.orphan = true; if (['lift', 'land', 'home'].includes(o.state)) Object.assign(o, { state: 'move', power: 1, tx: o.x + 150, tz: o.z }); }
  }
  if (q.orphans?.length) q.orphans = q.orphans.filter((o) => { if (o.dead || o.state === 'fall' || takeIn(g, q, o)) return false; if (o.left > 0) return true; if (o.wing) lose(o.wing); down(g, o, null, 'fuel'); return false; });
  if (q.y > -8 && (q.nextBang = (q.nextBang ?? 5) - dt) < 0) { q.nextBang = 4 + g.random() * 9; const [x, y, z] = C.pyre[Math.floor(g.random() * C.pyre.length)]; cookOff(g, q, { x: x + g.random() * 14 - 7, y, z: z + g.random() * 40 - 20 }); } // fuel and weapons go on burning until the sea closes over them
}
// An escort whose own helicopter is gone for good has an empty pad
function takeIn(g, q, o) {
  const e = g.traffic.find((t) => t.war && !t.cls && !t.lost && t.hawk?.lost && !padHit(t) && g.sameSide(t.cid, o.owner) && !g.aircraft.some((a) => a.home === t)); if (!e) return false;
  if (o.wing) { lose(o.wing); o.wing = null; } e.hawk.lost = false; e.hawk.wait = 0; Object.assign(o, { orphan: false, home: e, owner: e.cid, state: 'home', cable: 0 }); return true;
}
