// The orbital ship, an option of a match of your own. It hangs very high above the map and searches the sea with sheets of light:
// a strip here, a cross there, a different place each time, so that most of the map is covered in the end. They reach ORBITAL.sees
// metres down. When one of them passes over a boat the light goes out and a burning missile comes down where that boat was.
//
// A pass and a shot are never changed once made, and everything about them follows from the time, so the host and every player
// work out the same picture from the few numbers in a snapshot (`ob`).
import { sheltered } from './boatrules.js';
import { CARRIER, HYPER, JET, ORBITAL, TIDE, WORLD, clamp, wrapAngle } from './constants.js';
import { wreckShip, waveHit } from './shipwreck.js';
import { nukeAir } from './air.js';
import { climbAt, placeAt } from './flight.js';
import { planUp } from './hyper.js';
import { jammed, jamsNear } from './carrierguns.js';

const { sin, cos, exp, hypot, min, max, PI } = Math;
const ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

// Each shape: how long the pass lasts, how far from its middle it searches, and its sheets at `u` (0 to 1) of the pass, as
// [side, ahead, side, ahead] in metres. `ahead` is the way it moves
const SHAPES = {
  // One long wall that comes across, then breaks up into three with gaps between them
  wall: { T: 17, reach: 560, at: (u) => {
    const d = -500 + 1000 * u, v = ease((u - 0.5) / 0.12); if (v <= 0) return [[-560, d, 560, d]];
    return [[-560, d - 70 * v, -190 - 60 * v, d - 70 * v], [-190 + 40 * v, d + 60 * v, 190 - 40 * v, d + 60 * v], [190 + 60 * v, d - 20 * v, 560, d - 20 * v]];
  } },
  // A narrower wall that runs a longer way
  strip: { T: 16, reach: 560, at: (u) => { const d = -620 + 1240 * u; return [[-230, d, 230, d]]; } },
  // Two walls crossing, turning as they go
  cross: { T: 15, reach: 480, at: (u) => {
    const a = 0.5 + 1.5 * u, d = -240 + 480 * u, r = 400; return [a, a + PI / 2].map((q) => [-r * cos(q), d - r * sin(q), r * cos(q), d + r * sin(q)]);
  } },
  // Several short walls side by side, each going its own way, and a long one slanting across behind them
  pieces: { T: 16, reach: 560, at: (u) => {
    const out = [-440, -220, 0, 220, 440].map((x, i) => { const d = (i % 2 ? -1 : 1) * (-380 + 760 * u) + (i - 2) * 26; return [x - 82, d, x + 82, d]; });
    if (u > 0.3) { const d = -420 + 900 * (u - 0.3); out.push([-420, d - 230, 420, d + 230]); }
    return out;
  } },
  // One wall turning about its middle
  hand: { T: 16, reach: 600, at: (u) => { const a = PI * u, r = 620; return [[-r * cos(a), -r * sin(a), r * cos(a), r * sin(a)]]; } },
};
export const SCANS = Object.keys(SHAPES);
export const passTime = (k) => SHAPES[k].T;

// Where the sheets of a pass meet the sea at time `now`: [x1, z1, x2, z2] each. None before it starts or after it ends
export function sheetsAt(p, now) {
  const S = p && SHAPES[p.k], t = p ? now - p.at : -1; if (!S || t < 0 || t > S.T) return [];
  const s = sin(p.a), c = cos(p.a), place = (side, on) => [p.x + c * side + s * on, p.z + s * side - c * on];
  return S.at(t / S.T).map(([a, b, d, e]) => [...place(a, b), ...place(d, e)]);
}
// Where the missile of a shot is at `now`, and how far it is on its way (0 to 1). It leaves the ship ORBITAL.lock seconds after the find
export function fallAt(shot, now) {
  const k = clamp((now - shot.at - ORBITAL.lock) / ORBITAL.fall, 0, 1), over = ease(min(1, k * 1.15));
  return { x: shot.sx + (shot.x - shot.sx) * over, y: shot.y + (ORBITAL.high - shot.y) * (1 - k ** 1.4), z: shot.sz + (shot.z - shot.sz) * over, k };
}
export const lands = (shot) => shot.at + ORBITAL.lock + ORBITAL.fall;

// How deep the blast reaches `distance` metres from the middle: ORBITAL.under right below it, soon only ORBITAL.around, and at the edge of the map hardly more than the surface
export const blastReach = (distance) => { const B = ORBITAL; return (B.around + (B.under - B.around) * exp(-((distance / B.drop) ** 2))) * (1 - 0.75 * clamp((distance - 600) / (B.edge - 600), 0, 1)); };
// Hull lost there: all of it near the middle, a little at the edge of the map, nothing beyond
export function orbitalDamage(distance, depth) {
  const B = ORBITAL, down = max(0, depth) / blastReach(distance); if (distance >= B.edge + 100 || down >= 1) return 0;
  const top = distance < B.core ? B.damage - (B.damage - 110) * (distance / B.core) : B.slight + (110 - B.slight) * clamp(1 - (distance - B.core) / (B.edge - B.core), 0, 1) ** 2.3;
  return top * (1 - down * down) * clamp((B.edge + 100 - distance) / 100, 0, 1);
}

// ---- on the host -----------------------------------------------------------
const CELL = 200, COAST = 4; // seconds in which the ship gathers or loses most of its speed
export function startOrbital(g) {
  const a = g.random() * 2 * PI;
  g.orbital = { x: sin(a) * 700, z: cos(a) * 700, h: g.random() * 2 * PI, from: null, to: null, pass: null, shot: null, next: ORBITAL.first, blind: null, vx: 0, vz: 0, n: 0, seen: new Set(), last: null, shocks: [], shots: [], hunt: null, goal: null, heard: null, listen: 0, wreck: null };
}
const cell = (x, z) => `${Math.round(x / CELL)},${Math.round(z / CELL)}`;

// How much sea round a place has not been searched yet
function fresh(o, x, z, reach) { let n = 0; for (let a = -reach; a <= reach; a += CELL) for (let b = -reach; b <= reach; b += CELL) if (hypot(x + a, z + b) < WORLD.battleRadius && !o.seen.has(cell(x + a, z + b))) n++; return n; }
// How far the sheets of each shape ever get from its middle
const SPAN = Object.fromEntries(SCANS.map((k) => { let far = 0; for (let u = 0; u <= 1; u += 0.02) for (const [a, b, c, d] of SHAPES[k].at(u)) far = max(far, hypot(a, b), hypot(c, d)); return [k, far]; }));
// How far from the spot below it its light reaches, which depends on the map
export const lightRange = () => ORBITAL.range * WORLD.light;
const inReach = (o, k, x, z) => hypot(x - o.x, z - o.z) < lightRange() - SPAN[k];
// It hears a loud boat near the surface, but only knows a wide area that it is in somewhere. Its next pass goes there, as far as its light reaches
function listen(g, o) {
  if (g.time < o.listen || g.time < 0 || g.over || o.hunt || o.ahead) return; // its next pass is settled: it goes after what it hears once that has begun
  const B = ORBITAL, s = [...g.subs.values()].filter((q) => q.alive && !sheltered(g, q) && q.noise > B.loud && -q.y <= B.ear && hypot(q.x - o.x, q.z - o.z) < B.hears).sort((a, b) => b.noise - a.noise)[0]; if (!s) return;
  const a = g.random() * 2 * PI, r = B.rough * Math.sqrt(g.random()); o.listen = g.time + 20; o.heard = { x: s.x + sin(a) * r, z: s.z + cos(a) * r, until: g.time + 45 }; o.goal = { x: o.heard.x, z: o.heard.z };
  g.emit({ e: 'orbitHear' }, [s.id]);
}
// The ship drifts on, always towards the emptiest part of its map that is not too far
function wander(g, o) {
  let best = null; for (let i = 0; i < 30; i++) { const q = g.random() * 2 * PI, r = Math.sqrt(g.random()) * (WORLD.battleRadius - 500), x = sin(q) * r, z = cos(q) * r, far = hypot(x - o.x, z - o.z), good = fresh(o, x, z, 600) - far / 110; if (far > min(500, WORLD.battleRadius * 0.4) && (!best || good > best.good)) best = { x, z, good }; }
  if (best && fresh(o, best.x, best.z, 600) < 6) o.seen.clear(); // the whole map is done: begin again
  return best && { x: best.x, z: best.z };
}
// Where it will be `t` seconds from now if it goes on towards the same goal
function driftsTo(o, t) {
  let { x, z, vx, vz } = o; const dt = 0.25;
  for (; t > 0; t -= dt) { const dx = o.goal ? o.goal.x - x : 0, dz = o.goal ? o.goal.z - z : 0, d = hypot(dx, dz), v = min(ORBITAL.speed * WORLD.drift, d * 0.3), k = 1 - exp(-dt / COAST); vx += ((d > 1 ? (dx / d) * v : 0) - vx) * k; vz += ((d > 1 ? (dz / d) * v : 0) - vz) * k; x += vx * dt; z += vz * dt; }
  return { x, z };
}
// What the pass that is going on now has yet to search counts as searched
function withRest(o, now) {
  const seen = new Set(o.seen), p = o.pass; if (p) for (let t = max(now, p.at); t < p.at + SHAPES[p.k].T; t += 0.5) mark(seen, sheetsAt(p, t)); return { seen };
}
const mark = (seen, sheets) => { for (const [a, b, c, d] of sheets) { const n = Math.ceil(hypot(c - a, d - b) / 150); for (let i = 0; i <= n; i++) seen.add(cell(a + ((c - a) * i) / n, b + ((d - b) * i) / n)); } };
// The next place to search, `wait` seconds from now, is within reach of its light, with the most sea that is new to it. The ship drifts a little until then and during the pass, and that is allowed for
function choose(g, wait) {
  const o = g.orbital, map = withRest(o, g.time), kinds = SCANS.filter((k) => k !== o.last), k = kinds[Math.floor(g.random() * kinds.length)], T = SHAPES[k].T / 2, { x: ox, z: oz } = driftsTo(o, wait + T), reach = max(0, lightRange() - SPAN[k] - ORBITAL.speed * WORLD.drift * T), h = o.heard?.until > g.time ? o.heard : null; let best = null; o.heard = null;
  for (let i = 0; i < 26; i++) { const q = g.random() * 2 * PI, r = Math.sqrt(g.random()) * reach, x = ox + sin(q) * r, z = oz + cos(q) * r, n = h ? -hypot(x - h.x, z - h.z) : fresh(map, x, z, SHAPES[k].reach); if (!best || n > best.n) best = { x, z, n }; }
  o.last = k; return { n: ++o.n, k, x: Math.round(best.x), z: Math.round(best.z), a: Math.round(g.random() * 628) / 100 };
}

// How far a place is from a sheet
export const awayFrom = ([x1, z1, x2, z2], x, z) => { const dx = x2 - x1, dz = z2 - z1, k = clamp(((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz), 0, 1); return hypot(x - x1 - dx * k, z - z1 - dz * k); };
// How near the sheets of a pass ever come to a place
export const nearPass = (p, x, z) => { const T = SHAPES[p.k].T; let near = Infinity; for (let i = 0; i <= 32; i++) for (const q of sheetsAt({ ...p, at: 0 }, (T * i) / 32)) near = min(near, awayFrom(q, x, z)); return near; };
// Submarines near enough to the surface, and warships. It takes no notice of cargo ships and whales
function targets(g) {
  return [...[...g.subs.values()].filter((s) => s.alive && !sheltered(g, s) && -s.y <= ORBITAL.sees), ...g.traffic.filter((q) => q.war && !q.down && !q.lost)];
}

export function moveOrbital(g, dt) {
  const o = g.orbital, now = g.time; if (!o) return;
  o.shots = o.shots.filter((q) => now < q.at + q.T + 5);
  for (const w of o.shocks) spread(g, w, w.r, w.r += ORBITAL.shock * dt);
  o.shocks = o.shocks.filter((w) => w.r < ORBITAL.edge + 100);
  if (o.wreck) { fallen(g, o); return; }
  hunt(g, o); listen(g, o);
  // It drifts slowly from place to place, and goes faster only after a boat that opened a missile door. It is heavy: it gathers and loses speed over seconds
  if (!o.hunt && (!o.goal || (!o.ahead && hypot(o.goal.x - o.x, o.goal.z - o.z) < 150))) o.goal = wander(g, o); // not while a pass is settled, which has to be within its reach when it starts
  const goal = o.hunt ?? o.goal, k = 1 - exp(-dt / COAST); o.h = wrapAngle(o.h + ORBITAL.turn * dt);
  const dx = goal ? goal.x - o.x : 0, dz = goal ? goal.z - o.z : 0, d = hypot(dx, dz), v = min(o.hunt ? ORBITAL.chase : ORBITAL.speed * WORLD.drift, d * 0.3);
  o.vx += ((d > 1 ? (dx / d) * v : 0) - o.vx) * k; o.vz += ((d > 1 ? (dz / d) * v : 0) - o.vz) * k; o.x += o.vx * dt; o.z += o.vz * dt;
  if (o.blind && now >= o.blind.to) { o.blind = null; g.emit({ e: 'orbitBack' }); }
  if (o.shot) { land(g, o); return; }
  const due = o.pass ? o.pass.at + SHAPES[o.pass.k].T + ORBITAL.gap * WORLD.lull : starts(o);
  if (!o.ahead && !o.hunt && !g.over && now >= due - ORBITAL.lead) {
    if (o.goal && hypot(o.goal.x - o.x, o.goal.z - o.z) < 150 + ORBITAL.speed * WORLD.drift * (ORBITAL.lead + 9)) o.goal = wander(g, o); // it would get there before the pass is over, so it turns now
    o.ahead = { ...choose(g, max(0, due - now)), at: due }; // settled this early, so that a radar plane can show it
  }
  if (o.pass) {
    const sheets = sheetsAt(o.pass, now);
    if (!sheets.length) { o.next = o.pass.at + SHAPES[o.pass.k].T + ORBITAL.gap * WORLD.lull; o.pass = null; return; }
    mark(o.seen, sheets);
    const found = targets(g).filter((q) => !jammed(g, q)).find((q) => sheets.some((s) => awayFrom(s, q.x, q.z) < ORBITAL.width));
    if (found && !g.over) find(g, found);
    return;
  }
  if (now < starts(o) || g.over) return;
  o.ahead ??= choose(g, 0);
  if (!o.hunt || inReach(o, o.ahead.k, o.ahead.x, o.ahead.z)) { o.pass = { ...o.ahead, at: Math.round(now * 1000) / 1000 }; o.ahead = null; o.hunt = null; }
}
// Not before its light is back
const starts = (o) => max(o.next, o.blind ? o.blind.to + 0.5 : 0);
function land(g, o) { if (o.shot && g.time >= lands(o.shot)) { const s = o.shot; o.shot = null; o.next = g.time + ORBITAL.rest * max(1, WORLD.lull); blast(g, s); } }

// ---- a boat that opens a nuclear missile door, and a nuke sent at the ship -----------------
// It sees an open door from up there, leaves what it is doing and goes to search right around that boat. Once the door is shut it only knows where the boat was
const CLOSE = ['hand', 'cross', 'pieces'];
export function doorsSeen(g, s) {
  const o = g.orbital; if (!o || o.wreck) return;
  o.hunt = { id: s.id, x: s.x, z: s.z, on: false }; g.emit({ e: 'orbitHunt' }, [s.id]);
}
function hunt(g, o) {
  const h = o.hunt; if (!h) return;
  const s = g.subs.get(h.id); if (s?.alive && [s.bay, ...s.bays].some((b) => b?.open && !b.gone)) { h.x = s.x; h.z = s.z; }
  if (!h.on) { if (o.shot) return; h.on = true; o.pass = null; // whatever it had settled on is off, and a radar plane shows the new place
    o.next = min(o.next, g.time + 1.2); o.ahead = { n: ++o.n, k: CLOSE[Math.floor(g.random() * CLOSE.length)], a: Math.round(g.random() * 628) / 100 }; }
  o.ahead.x = Math.round(h.x); o.ahead.z = Math.round(h.z);
}

// The nuke goes for where the ship is, and the ship shoots at it. Whether and by which shot it is stopped is settled as it leaves the water
export function climb(g, m) {
  const o = g.orbital, B = ORBITAL, x = m.x, y = m.y, z = m.z;
  if (!o || o.wreck) { m.dead = true; g.emit({ e: 'boom', k: 'puff', x: Math.round(x), y: Math.round(y), z: Math.round(z) }); return; } // somebody else's got there first
  if (m.fate === undefined) { const r = g.random(); m.fate = r < B.saved ? Math.floor((r / B.saved) * B.meets.length) : -1; m.shots = 0; }
  m.tx = o.x; m.tz = o.z; const f = climbAt(m, m.t); m.stage = f.stage;
  m.x = f.x; m.y = f.y; m.z = f.z; const dx = m.x - x, dz = m.z - z, level = hypot(dx, dz); m.pitch = Math.atan2(m.y - y, level || 0.001); if (level > 0.05) m.hdg = Math.atan2(dx, -dz);
  const n = m.shots;
  if (n < B.meets.length && m.t >= B.meets[n] - B.dart) { const T = B.meets[n] - m.t; m.shots++; parry(g, climbAt({ ...m, tx: o.x + o.vx * T, tz: o.z + o.vz * T }, B.meets[n]), T, m.fate === n); }
  if (m.fate >= 0 && m.t >= B.meets[m.fate]) { m.dead = true; g.emit({ e: 'orbitSaved', own: m.owner, x: Math.round(m.x), y: Math.round(m.y), z: Math.round(m.z) }); return; }
  if (m.t >= m.flight.T) { m.dead = true; bringDown(g, m.owner); }
}
// It fires interceptors that meet something at `p` in `T` seconds
export function parry(g, p, T, hit) {
  const o = g.orbital; o.shots.push({ id: g.nextId++, at: Math.round(g.time * 1000) / 1000, T: Math.round(T * 1000) / 1000, sx: Math.round(o.x), sy: ORBITAL.high, sz: Math.round(o.z), x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z), hit }); if (o.shots.length > SALVOS) o.shots.shift();
  g.emit({ e: 'orbitGuard', x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z), in: Math.round(T * 100) / 100 });
}

// ---- smaller missiles, which only put its light out ------------------------------------------
// A hypersonic on its way up. As it leaves the water its way is settled, to where the lamps will be when it gets there; it is there in a few seconds, and what they stray from that is hardly anything
export function aimUp(g, m) {
  const o = g.orbital; if (!o || o.wreck) return m.flight; let f = m.flight; for (let i = 0; i < 3; i++) { const e = eyeOf(o, f?.T ?? 6); m.tx = e.x; m.tz = e.z; f = planUp(max(1, hypot(e.x - m.x, e.z - m.z)), e.y); } return f;
}
export function dash(g, m, dt) {
  const o = g.orbital, B = ORBITAL, { x, y, z } = m, gone = () => ({ x: Math.round(m.x), y: Math.round(m.y), z: Math.round(m.z) });
  if (!o || o.wreck) { m.dead = true; g.emit({ e: 'boom', k: 'puff', ...gone() }); return; } // it has been brought down meanwhile
  m.fate ??= g.random() < HYPER.caught; const e = eyeOf(o, m.flight.T - m.t), meet = B.dash * m.flight.T; m.tx = e.x; m.tz = e.z;
  if (!m.shots && m.t >= meet - B.dart) { m.shots = 1; parry(g, placeAt(m, meet), max(0.3, meet - m.t), m.fate); }
  Object.assign(m, placeAt(m, m.t)); const dx = m.x - x, dy = m.y - y, dz = m.z - z, level = hypot(dx, dz); if (hypot(level, dy) > 0.01) { m.pitch = Math.atan2(dy, level || 0.001); if (level > 0.05) m.hdg = Math.atan2(dx, -dz); }
  if (m.fate && m.t >= meet) { m.dead = true; g.emit({ e: 'orbitSaved', own: m.owner, k: 'hyper', ...gone() }); return; }
  if (m.t >= m.flight.T) { m.dead = true; blindShip(g, m.owner, 'hyper'); }
}
export const SALVOS = 6; // groups of interceptors in the air at once
// The lamps its light comes from, `t` seconds from now
export const eyeOf = (o, t = 0) => { const [low, on] = ORBITAL.eye; return { x: o.x + (o.vx ?? 0) * t - sin(o.h) * on, y: ORBITAL.high - low, z: o.z + (o.vz ?? 0) * t + cos(o.h) * on }; };
// Something hit its lamps: the light goes out, and it searches nothing for ORBITAL.blind seconds from now. Another hit starts that time again, it does not add to it. The pass that was going on
// is over and the next one is chosen afresh. A missile it has already sent for somebody still comes down. by: whose it was, k: what it was ('jet' and so on). True if there was a ship to hit
export function blindShip(g, by, k) {
  const o = g.orbital; if (!o || o.wreck) return false; const at = Math.round(g.time * 1000) / 1000, p = eyeOf(o);
  o.blind = { at, to: at + ORBITAL.blind }; if (o.pass) o.next = at; o.pass = null; if (!o.hunt) o.ahead = null;
  g.emit({ e: 'orbitBlind', own: by, k, x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z) }); return true;
}
// The way of a jet's missile up to the ship: it bends off its first course towards the lamps, wherever they have moved to
const RISE = { wait: 0.25, boost: 330, speed: 460 };
const gone = (v, t) => { const a = max(0, min(t - RISE.wait, (RISE.speed - v) / RISE.boost)); return v * min(t, RISE.wait + a) + (RISE.boost * a * a) / 2 + RISE.speed * max(0, t - RISE.wait - a); };
export function riseFrom(o, p) { // p: { x, y, z, hdg, pitch, v }
  const e = eyeOf(o), far = hypot(e.x - p.x, e.y - p.y, e.z - p.z), c = cos(p.pitch); let T = far / RISE.speed; for (let i = 0; i < 6; i++) T += (far * 1.02 - gone(p.v, T)) / RISE.speed;
  return { x: p.x, y: p.y, z: p.z, bx: p.x + sin(p.hdg) * c * far * 0.5, by: p.y + sin(p.pitch) * far * 0.5, bz: p.z - cos(p.hdg) * c * far * 0.5, v: p.v, T };
}
export function riseAt(w, e, t) { const k = clamp(gone(w.v, t) / gone(w.v, w.T), 0, 1), a = (1 - k) ** 2, b = 2 * k * (1 - k), c = k * k; return { x: a * w.x + b * w.bx + c * e.x, y: a * w.y + b * w.by + c * e.y, z: a * w.z + b * w.bz + c * e.z }; }
// Every tick of such a missile. Whether and by which shot it is stopped is settled as it leaves the jet
export function rise(g, m, dt) {
  const o = g.orbital, B = ORBITAL, { x, y, z } = m; m.t += dt;
  if (!o || o.wreck) { m.dead = true; g.emit({ e: 'boom', k: 'puff', x: Math.round(x), y: Math.round(y), z: Math.round(z) }); return; } // it has been brought down meanwhile
  if (m.fate === undefined) { const r = g.random(); m.fate = r < B.saved ? Math.floor((r / B.saved) * B.parry.length) : -1; m.shots = 0; }
  Object.assign(m, riseAt(m.way, eyeOf(o), m.t)); const dx = m.x - x, dy = m.y - y, dz = m.z - z, level = hypot(dx, dz); if (hypot(level, dy) > 0.01) { m.pitch = Math.atan2(dy, level || 0.001); if (level > 0.05) m.hdg = Math.atan2(dx, -dz); m.v = hypot(level, dy) / dt; }
  const n = m.shots, meet = B.parry[n] * m.way.T;
  if (n < B.parry.length && m.t >= meet - B.dart) { m.shots++; parry(g, riseAt(m.way, eyeOf(o, meet - m.t), meet), meet - m.t, m.fate === n); }
  if (m.fate >= 0 && m.t >= B.parry[m.fate] * m.way.T) { m.dead = true; g.emit({ e: 'orbitSaved', own: m.owner, k: 'jet', x: Math.round(m.x), y: Math.round(m.y), z: Math.round(m.z) }); return; }
  if (m.t >= m.way.T) { m.dead = true; blindShip(g, m.owner, 'jet'); }
}
// Where it will come down: open sea, not far from where it was
function bringDown(g, by) {
  const o = g.orbital, [near, far] = ORBITAL.astray; let at = { x: o.x * 0.7, z: o.z * 0.7 };
  for (let i = 0; i < 30; i++) { const a = g.random() * 2 * PI, r = near + g.random() * (far - near), x = o.x + sin(a) * r, z = o.z + cos(a) * r; if (hypot(x, z) < WORLD.battleRadius * 0.8 && g.terrain.heightAt(x, z) < -60) { at = { x, z }; break; } }
  o.pass = o.ahead = o.hunt = o.blind = null; if (o.shot && g.time < o.shot.at + ORBITAL.lock) o.shot = null; // its own missile, if it has already left, still comes down
  o.wreck = { at: Math.round(g.time * 1000) / 1000, x: Math.round(o.x), y: ORBITAL.high, z: Math.round(o.z), h: Math.round(o.h * 1e4) / 1e4, tx: Math.round(at.x), tz: Math.round(at.z) };
  g.emit({ e: 'orbitHit', own: by, x: o.wreck.x, y: ORBITAL.high, z: o.wreck.z });
}
function fallen(g, o) {
  land(g, o); const w = o.wreck; if (o.crashed || g.time < w.at + ORBITAL.down) return;
  o.crashed = true; g.emit({ e: 'boom', k: 'wreck', x: w.tx, y: 0, z: w.tz });
  g.tides.push({ x: w.tx, z: w.tz, age: 0, by: null, hit: new Set(), size: ORBITAL.wave * ORBITAL.crash }); o.shocks.push({ x: w.tx, z: w.tz, y: 0, r: 0, k: ORBITAL.crash });
}

function find(g, q) {
  const o = g.orbital, coast = ORBITAL.lock; o.pass = null; // the missile leaves from where the ship will be by then
  o.shot = { at: Math.round(g.time * 1000) / 1000, x: Math.round(q.x), z: Math.round(q.z), y: max(0, Math.round(g.terrain.heightAt(q.x, q.z))), sx: Math.round(o.x + o.vx * coast), sz: Math.round(o.z + o.vz * coast) };
  for (const s of g.subs.values()) g.emit({ e: 'orbitLock', x: o.shot.x, z: o.shot.z, in: ORBITAL.lock + ORBITAL.fall, ...(s.id === q.id ? { you: 1 } : {}) }, [s.id]);
}

function blast(g, s) {
  g.emit({ e: 'boom', k: 'orbital', x: s.x, y: s.y, z: s.z });
  if (s.y <= 0) g.tides.push({ x: s.x, z: s.z, age: 0, by: null, hit: new Set(), size: ORBITAL.wave });
  g.orbital.shocks.push({ x: s.x, z: s.z, y: s.y, r: 0 });
}
// What it does to an aircraft carrier `r` metres off, where another ship would lose `harm`: a direct hit is the end of it, and one close by cripples it
export const onCarrier = (r, harm) => { const O = CARRIER.orbit, [most, least] = O.harm; return r < O.direct ? 100 : r < O.core ? most + ((least - most) * (r - O.direct)) / (O.core - O.direct) : harm * O.beyond; };
// Something has stopped its missile on the way down. It waits as long as after a hit
export function stopShot(g, shot) { const o = g.orbital; if (o?.shot !== shot || !shot) return false; o.shot = null; o.next = g.time + ORBITAL.rest * max(1, WORLD.lull); return true; }
// Whether it searches near a ship, now or next
export const scanNear = (g, q) => !!g.orbital && !g.orbital.wreck && [g.orbital.pass, g.orbital.ahead].some((p) => Number.isFinite(p?.x) && nearPass(p, q.x, q.z) < JET.sky.close);
// The shock front goes out over the sea, and does its harm as it passes
function spread(g, w, from, to) {
  const B = ORBITAL, size = w.k ?? 1, harms = (r, depth) => orbitalDamage(r / size, depth / size), passed = (q) => { const d = hypot(q.x - w.x, q.z - w.z); return d >= from && d < to ? d : -1; }, at = { x: w.x, y: w.y, z: w.z };
  if (from < B.core * 1.6 * size) nukeAir(g, w, null, min(to, B.core * 1.6 * size));
  for (const d of g.drones) { const r = passed(d); if (r >= 0 && harms(r, -d.y) > 15) g.endDrone(d, 'wrecked'); }
  for (const q of g.mines) { const r = passed(q); if (r >= 0 && !q.dead && harms(r, -q.y) > 15) { g.endMine(q); g.emit({ e: 'mineEnd', own: q.owner, x: Math.round(q.x), y: Math.round(q.y), z: Math.round(q.z) }, [q.owner, ...q.known.keys()]); } }
  for (const t of g.torpedoes) { const r = passed(t); if (r >= 0 && harms(r, -t.y) > 15) t.dead = true; }
  for (const q of g.traffic) {
    const r = q.kind === 'ship' && !q.down && !q.lost ? passed(q) : -1; if (r < 0) continue;
    const harm = q.cls ? onCarrier(r / size, harms(r, 0)) : harms(r, 0); if (harm >= 100) wreckShip(g, q, null); else if (harm >= 1) waveHit(g, q, harm, null, 'orbital');
  }
  for (const s of g.subs.values()) {
    const r = s.alive ? passed(s) : -1, damage = r < 0 ? 0 : harms(r, -s.y);
    if (damage >= 1) g.strike(s, damage, null, 'orbital', damage > 80 ? 2 : damage > 40 ? 1 : 0, at);
  }
}

// jz: where a carrier jams the light just now, as [x, z] each.
// What a snapshot says about it. The pass and the shot are never changed, so they can go as they are. bl: its light is out, since when and until when. nx: its next pass, only for `ahead`, those
// with a radar plane. While it is after an open missile door that has no `at` yet, and moves with the boat
export const orbitalSeen = (g, ahead = false) => { const o = g.orbital; return o ? { x: Math.round(o.x * 10) / 10, z: Math.round(o.z * 10) / 10, h: Math.round(o.h * 1e4) / 1e4, pass: o.pass, m: o.shot, ...(o.shots.length && { sh: [...o.shots] }), ...(o.wreck && { w: o.wreck }), ...(o.blind && { bl: { ...o.blind } }), ...jamsNear(g, sheetsAt(o.pass, g.time)), ...(ahead && o.ahead && !o.shot && { nx: { ...o.ahead } }) } : null; };

// Practice captains know about it too: most stay under its light while it searches nearby, and run deep when something comes down close by
export function shyOf(g, s) {
  const o = g.orbital; if (!o || s.backing > 0) return;
  const p = o.shot ?? o.pass; if (!p) return;
  if (s.shy?.n !== p.at) s.shy = { n: p.at, on: g.random() < (o.shot ? 0.8 : 0.65) };
  if (!s.shy.on || hypot(p.x - s.x, p.z - s.z) > (o.shot ? 1100 : 1000)) return;
  const floor = max(...[0, 60, 130].map((f) => g.terrain.heightAt(s.x + sin(s.hdg) * f, s.z - cos(s.hdg) * f)));
  s.orderY = min(s.orderY, max(o.shot ? -ORBITAL.under - 12 : -ORBITAL.sees - 14, floor + 20)); if (o.shot) s.thr = max(s.thr, 3);
}
