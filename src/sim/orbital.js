// The orbital ship, an option of a match of your own. It hangs very high above the map and searches the sea with sheets of light:
// a strip here, a cross there, a different place each time, so that most of the map is covered in the end. They reach ORBITAL.sees
// metres down. When one of them passes over a boat the light goes out and a burning missile comes down where that boat was.
//
// A pass and a shot are never changed once made, and everything about them follows from the time, so the host and every player
// work out the same picture from the few numbers in a snapshot (`ob`).
import { ORBITAL, TIDE, WORLD, clamp, wrapAngle } from './constants.js';
import { wreckShip, waveHit } from './shipwreck.js';
import { nukeAir } from './air.js';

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
  // A narrower wall that runs a long way
  strip: { T: 19, reach: 700, at: (u) => { const d = -1000 + 2000 * u; return [[-230, d, 230, d]]; } },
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
const CELL = 200, COAST = 1.6; // seconds in which the ship gathers or loses most of its speed
export function startOrbital(g) {
  const a = g.random() * 2 * PI;
  g.orbital = { x: sin(a) * 700, z: cos(a) * 700, h: g.random() * 2 * PI, from: null, to: null, pass: null, shot: null, next: ORBITAL.first, vx: 0, vz: 0, n: 0, seen: new Set(), last: null, shocks: [] };
}
const cell = (x, z) => `${Math.round(x / CELL)},${Math.round(z / CELL)}`;

// The next place is the one of a few at random with the most sea around it that has not been searched yet, and not too far for the ship to go
function choose(g) {
  const o = g.orbital, kinds = SCANS.filter((k) => k !== o.last), k = kinds[Math.floor(g.random() * kinds.length)], reach = SHAPES[k].reach; let best = null;
  for (let i = 0; i < 26; i++) {
    const q = g.random() * 2 * PI, r = Math.sqrt(g.random()) * (WORLD.battleRadius - reach * 0.5), x = sin(q) * r, z = cos(q) * r; let fresh = 0;
    for (let a = -reach; a <= reach; a += CELL) for (let b = -reach; b <= reach; b += CELL) if (hypot(x + a, z + b) < WORLD.battleRadius && !o.seen.has(cell(x + a, z + b))) fresh++;
    const good = fresh - hypot(x - o.x, z - o.z) / 180; if (!best || good > best.good) best = { x, z, fresh, good };
  }
  if (best.fresh < 6) o.seen.clear(); // the whole map is done: begin again
  o.last = k; return { n: ++o.n, k, x: Math.round(best.x), z: Math.round(best.z), a: Math.round(g.random() * 628) / 100 };
}

// How far a place is from a sheet
export const awayFrom = ([x1, z1, x2, z2], x, z) => { const dx = x2 - x1, dz = z2 - z1, k = clamp(((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz), 0, 1); return hypot(x - x1 - dx * k, z - z1 - dz * k); };
// Submarines near enough to the surface, and warships. It takes no notice of cargo ships and whales
function targets(g) {
  return [...g.boats().filter((s) => s.alive && -s.y <= ORBITAL.sees), ...g.traffic.filter((q) => q.war && !q.down && !q.lost)];
}

// The place below which the ship wants to be: the middle of its sheets, so that they always come from straight under it
function over(p, now) {
  const S = sheetsAt(p, clamp(now, p.at, p.at + passTime(p.k))); let x = 0, z = 0, all = 0;
  for (const [a, b, c, d] of S) { const l = hypot(c - a, d - b); x += ((a + c) / 2) * l; z += ((b + d) / 2) * l; all += l; }
  return { x: x / all, z: z / all };
}

export function moveOrbital(g, dt) {
  const o = g.orbital, now = g.time; if (!o) return;
  for (const w of o.shocks) spread(g, w, w.r, w.r += ORBITAL.shock * dt);
  o.shocks = o.shocks.filter((w) => w.r < ORBITAL.edge + 100);
  // It goes to where its next sheets begin and then along with them. It is heavy: it gathers and loses speed over seconds
  const next = o.pass ?? (o.ahead && { ...o.ahead, at: now }), goal = next && !o.shot ? over(next, now) : null, k = 1 - exp(-dt / COAST); o.h = wrapAngle(o.h + ORBITAL.turn * dt);
  const dx = goal ? goal.x - o.x : 0, dz = goal ? goal.z - o.z : 0, d = hypot(dx, dz), v = min(ORBITAL.speed, d * 0.3);
  o.vx += ((d > 1 ? (dx / d) * v : 0) - o.vx) * k; o.vz += ((d > 1 ? (dz / d) * v : 0) - o.vz) * k; o.x += o.vx * dt; o.z += o.vz * dt;
  if (o.shot) {
    if (now >= lands(o.shot)) { const s = o.shot; o.shot = null; o.next = now + ORBITAL.rest; blast(g, s); }
    return;
  }
  if (o.pass) {
    const sheets = sheetsAt(o.pass, now);
    if (!sheets.length) { o.pass = null; o.next = now + ORBITAL.gap; return; }
    for (const [a, b, c, d] of sheets) { const n = Math.ceil(hypot(c - a, d - b) / 150); for (let i = 0; i <= n; i++) o.seen.add(cell(a + ((c - a) * i) / n, b + ((d - b) * i) / n)); }
    const found = targets(g).find((q) => sheets.some((s) => awayFrom(s, q.x, q.z) < ORBITAL.width));
    if (found && !g.over) find(g, found);
    return;
  }
  o.ahead ??= choose(g);
  if (now >= o.next && !g.over && d < ORBITAL.near) { o.pass = { ...o.ahead, at: Math.round(now * 1000) / 1000 }; o.ahead = null; }
}

function find(g, q) {
  const o = g.orbital, coast = COAST * (1 - exp(-ORBITAL.lock / COAST)); o.pass = null; // the missile leaves from where the ship will be by then
  o.shot = { at: Math.round(g.time * 1000) / 1000, x: Math.round(q.x), z: Math.round(q.z), y: max(0, Math.round(g.terrain.heightAt(q.x, q.z))), sx: Math.round(o.x + o.vx * coast), sz: Math.round(o.z + o.vz * coast) };
  const id = g.subs.has(q.id) ? q.id : q.cid ?? null; // a warship may have a player on its bridge
  for (const s of g.subs.values()) g.emit({ e: 'orbitLock', x: o.shot.x, z: o.shot.z, in: ORBITAL.lock + ORBITAL.fall, ...(s.id === id ? { you: 1 } : {}) }, [s.id]);
}

function blast(g, s) {
  g.emit({ e: 'boom', k: 'orbital', x: s.x, y: s.y, z: s.z });
  if (s.y <= 0) g.tides.push({ x: s.x, z: s.z, age: 0, by: null, hit: new Set(), size: ORBITAL.wave });
  g.orbital.shocks.push({ x: s.x, z: s.z, y: s.y, r: 0 });
}
// The shock front goes out over the sea, and does its harm as it passes
function spread(g, w, from, to) {
  const B = ORBITAL, passed = (q) => { const d = hypot(q.x - w.x, q.z - w.z); return d >= from && d < to ? d : -1; }, at = { x: w.x, y: w.y, z: w.z };
  if (from < B.core * 1.6) nukeAir(g, w, null, min(to, B.core * 1.6));
  for (const d of g.drones) { const r = passed(d); if (r >= 0 && orbitalDamage(r, -d.y) > 15) g.endDrone(d, 'wrecked'); }
  for (const q of g.mines) { const r = passed(q); if (r >= 0 && !q.dead && orbitalDamage(r, -q.y) > 15) { g.endMine(q); g.emit({ e: 'mineEnd', own: q.owner, x: Math.round(q.x), y: Math.round(q.y), z: Math.round(q.z) }, [q.owner, ...q.known.keys()]); } }
  for (const t of g.torpedoes) { const r = passed(t); if (r >= 0 && orbitalDamage(r, -t.y) > 15) t.dead = true; }
  for (const q of g.traffic) {
    const r = q.kind === 'ship' && !q.down && !q.lost ? passed(q) : -1; if (r < 0) continue;
    const harm = orbitalDamage(r, 0); if (harm >= 100) { q.cause = 'orbital'; wreckShip(g, q, null); } else if (harm >= 1) waveHit(g, q, harm, null, 'orbital');
  }
  for (const s of g.boats()) {
    const r = s.alive ? passed(s) : -1, damage = r < 0 ? 0 : orbitalDamage(r, -s.y);
    if (damage >= 1) g.strike(s, damage, null, 'orbital', damage > 80 ? 2 : damage > 40 ? 1 : 0, at);
  }
}

// What a snapshot says about it. The pass and the shot are never changed, so they can go as they are
export const orbitalSeen = (g) => { const o = g.orbital; return o ? { x: Math.round(o.x * 10) / 10, z: Math.round(o.z * 10) / 10, h: Math.round(o.h * 1e4) / 1e4, pass: o.pass, m: o.shot } : null; };

// Practice captains know about it too: most stay under its light while it searches nearby, and run deep when something comes down close by
export function shyOf(g, s) {
  const o = g.orbital; if (!o || s.backing > 0) return;
  const p = o.shot ?? o.pass; if (!p) return;
  if (s.shy?.n !== p.at) s.shy = { n: p.at, on: g.random() < (o.shot ? 0.8 : 0.65) };
  if (!s.shy.on || hypot(p.x - s.x, p.z - s.z) > (o.shot ? 1100 : 1000)) return;
  const floor = max(...[0, 60, 130].map((f) => g.terrain.heightAt(s.x + sin(s.hdg) * f, s.z - cos(s.hdg) * f)));
  s.orderY = min(s.orderY, max(o.shot ? -ORBITAL.under - 12 : -ORBITAL.sees - 14, floor + 20)); if (o.shot) s.thr = max(s.thr, 3);
}
