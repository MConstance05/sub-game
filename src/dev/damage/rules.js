// The damage rules of the next submarine: what a hit does inside, water, doors, power, reserves, the repair teams, and what all of it means for sailing and firing. They run in the match on the host, for
// players and computer boats alike, and are handed to the game through src/sim/boatrules.js. Nothing of the page, no clock, no chance but the match's own. Places in the boat's metres (x starboard, y up, z astern).
import next from '../boats/next.js';
import { opening, openings } from '../boats/openings.js';
import { space, bodyOf } from '../boats/fit.js';
import { radiusAt } from '../../boats/shape.js';
import { clamp, crushDepthOf, KNOT, SUB } from '../../sim/constants.js';
import { setRules } from '../../sim/boatrules.js';
import { isLost, lose } from '../../sim/losses.js';
import { dentAt, facing } from '../../sim/hullmarks.js';
import { D, GROUP, SEALED, SHELL, VITAL, WANT, WEAPON } from './numbers.js';
import { LIST, ROWS, stopped } from './chain.js';
import { floorOf, levelOf, roomOfZone, upOf, vessels } from './rooms.js';
import { TRUNKS } from '../aboard/hatches.js';
import { along, way } from './ways.js';
import { createWays } from '../aboard/crew/ways.js';
import solids from '../aboard/solids.json' with { type: 'json' };
import { wayOf } from './tear.js';
import { H, driftHulk, hulksSeen, inTheWay, makeHulk } from './hulk.js';

const r1 = (v) => Math.round(v * 10) / 10 + 0, r2 = (v) => Math.round(v * 100) / 100 + 0, r3 = (v) => Math.round(v * 1000) / 1000 + 0;
const ROOMS = next.rooms, ids = ROOMS.map((r) => r.id), V = vessels(next), DOORS = openings(next).filter((o) => o.kind === 'door'), byPlace = new Map(next.parts.filter((p) => p.for).map((p) => [p.for, p.id])), placeOf = new Map([...byPlace].map(([a, b]) => [b, a]));
const LOCKERS = ['lockers.lobby', 'repair', 'repair.aft'], PARTS = LIST.filter((r) => r.damage.length > 1 && (r.repair || LOCKERS.includes(r.id))), HOMES = ['lockers.lobby', 'repair.aft'], S = space(next), WHO = bodyOf(1.79);
const roomAt = (z) => ROOMS.find((r) => z >= r.from && z < r.to)?.id ?? null, groupOf = (id) => GROUP.find(([t]) => t.test(id))[1];
// Where somebody can stand to reach a place: the nearest free spot of floor on each deck of its compartment, the best first. Asked once for each
const spots = new Map(); let floor = null; /* where the crew can walk, with everything that stands in the finished rooms: a team is only sent where its people get to. Worked out once (60 ms), before the first round */ const ground = () => (floor ??= createWays({ ...next, parts: [...next.parts, ...Object.values(solids).flat().map((box, i) => ({ id: `solid.${i}`, box }))] })), reached = (x, y, z) => ground().places(x, y, z, 1, 0.6, 4).length > 0; // or close beside it
// The last stretch of a way to a piece of work goes round what stands in the room, as the people do who are seen; to everything else the straight way is near enough. Remembered
const rounds = new Map(); function lastLeg(w) { if (!w) return w; const p = w.points, b = p.at(-1), a = p.at(-2), d = Math.hypot(b.at[0] - a.at[0], b.at[2] - a.at[2]); if (!(d > 1) || Math.abs(a.at[1] - b.at[1]) > 0.5) return w; const key = `${a.at.map((v) => v.toFixed(1))} ${b.at}`; let l = rounds.get(key); if (l === undefined) { if (rounds.size > 300) rounds.clear(); const r = ground().find(a.at, b.at); l = r && r.every((q) => q.kind === 'walk') ? r.flatMap((q) => q.pts) : null; rounds.set(key, l); } if (!l) return w;
  const pts = [[a.at[0], a.at[2]], ...l, [b.at[0], b.at[2]]], far = pts.map((q, i) => (i ? Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) : 0)), pace = d / (b.t - a.t); let t = a.t; const more = pts.slice(1).map(([x, z], i) => ({ at: [x, b.at[1], z], t: (t += far[i + 1] / pace), door: null })); return { points: [...p.slice(0, -1), ...more], seconds: t }; }
export function standBy(key, [x, y, z], room) {
  if (spots.has(key)) return spots.get(key); const q = ROOMS.find((r) => r.id === room) ?? ROOMS.find((r) => z >= r.from && z < r.to) ?? ROOMS[0], out = new Map();
  for (const f of S.floors) { let best = null, least = 14; if (f.to < q.from || f.from > q.to) continue; const up = Math.abs(y - f.y - 1.1) * 1.4; if (up > least) continue; for (let d = 0.3; d < 7 && d + up < least; d += 0.3) for (let i = 0, n = Math.ceil(d * 8); i < n; i++) { const a = (i / n) * Math.PI * 2, u = x + Math.sin(a) * d, w = z + Math.cos(a) * d; if (w < q.from + 0.35 || w > q.to - 0.35 || d + up >= least || S.stops(u, f.y, w, WHO) || !reached(u, f.y, w)) continue; { least = d + up; best = [r2(u), f.y, r2(w)]; } } if (best && !(out.get(f.y)?.[0] <= least)) out.set(f.y, [least, best]); }
  const l = [...out.values()].sort((p, q) => p[0] - q[0]).map(([, p]) => p); spots.set(key, l); return l;
}
const partSpots = (id) => standBy(id, ROWS.get(id).at, ROWS.get(id).room), partSpot = (id) => partSpots(id)[0];
const dist = ([x, y, z], b) => Math.hypot(x - clamp(x, b[0], b[3]), y - clamp(y, b[1], b[4]), z - clamp(z, b[2], b[5]));
const bell = (g) => { let n = 0; for (let i = 0; i < 6; i++) n += g.random(); return (n - 3) / Math.SQRT1_2; }; // about a normal distribution
const say = (g, s, ev) => g.emit({ ...ev, to: s.id }, [s.id]);

export function begin(g, s) {
  if (s.boat !== next.id) return; const last = g.wounds?.[s.id] ?? 1; // a new boat counts on where the lost one ended: every page knows a hole by its number, and the first hole of the new boat was drawn as that of the old one
  s.dmg = { water: Object.fromEntries(ids.map((r) => [r, 0])), inflow: {}, holes: [], next: last, health: new Map(), wet: new Map(), stop: new Set(), strength: Object.fromEntries(ids.map((r) => [r, 100])), doors: new Map(DOORS.map((o) => [o.id, { st: 'shut', t: 0 }])), gone: new Set(), folded: new Set(),
    teams: HOMES.map((home, n) => ({ n, home, at: [...partSpot(home)], job: null, stage: 0, way: null, t: 0, pause: 0, locker: null, lost: false })), jobs: new Map(), want: 'balanced', first: null, battery: 1, air: 1, dark: 0, res: {}, crush: 0, think: 0, state: 0, parts: null, shown: null, touched: false };
  s.fit = fitOf(g, s);
}
const healthOf = (d, id) => d.health.get(id) ?? 100;
const stuck = (o) => o.st === 'jammed shut' || o.st === 'jammed open' || o.st === 'torn', lets = (o) => o.st === 'open' || o.st === 'jammed open' || o.st === 'torn' || (o.st === 'moving' && !o.to);

// ---- a hit -------------------------------------------------------------
// Takes health from a part. What reaches zero is destroyed for the match; a weapon place goes with its weapon
function harm(g, s, id, much) {
  const d = s.dmg, was = healthOf(d, id); if (was <= 0 || much < 1) return null; const now = Math.max(0, was - much); d.health.set(id, now); d.parts = null; d.touched = true;
  if (now > 0) { if (was >= D.disabled && now < D.disabled) say(g, s, { e: 'part', id, state: 2 }); return now < D.disabled ? 'disabled' : 'damaged'; }
  const place = placeOf.get(id); if (place && !isLost(s, place[0], +place.slice(1))) lose(g, s, [place]); say(g, s, { e: 'part', id, state: 3 }); return 'destroyed';
}
function open(g, s, room, at, area, wall = null, by = 'h') {
  const d = s.dmg, hole = { n: d.next++, room, at, z: at[2], a: Math.atan2(at[0], at[1]), area, left: 1, wall, by, kind: area < D.seep ? 's' : area > D.close ? 'b' : 'l' }; d.holes.push(hole); (g.wounds ??= {})[s.id] = d.next; d.touched = true;
  say(g, s, { e: 'holed', n: hole.n, room, at: at.map(r1), kind: hole.kind }); for (const o of d.doors.values()) if (o.st === 'open' || o.st === 'moving') Object.assign(o, { st: 'moving', to: 0, t: D.doors, by: null }); return hole;
}
const room0 = (s, at) => (at ? roomAt(facing(s, at)[0]) : null);
/** What a weapon does inside. at: where it went off, in the world, or nothing if it shakes the whole boat; mark: the hole it left in the plating [z, angle, size]; flood: whether it opens the hull. Returns the names of what broke */
export function struck(g, s, { damage, cause, flood = 0, at = null, mark = null, fast = false, light = false }) {
  const d = s.dmg, far = !at || ['tide', 'deep', 'icbm', 'jetnuke', 'nuketorp', 'orbital'].includes(cause), W = far ? WEAPON.blast : fast ? WEAPON.needle : light ? WEAPON.light : WEAPON[cause] ?? WEAPON.gun, broken = [];
  const was = room0(s, at), sound = was ? d.strength[was] : 100, note = (id, much) => { const k = harm(g, s, id, much); if (k === 'disabled' || k === 'destroyed') broken.push(id); };
  if (far) { const k = Math.min(1, damage / 45); if (k > 0.1) { for (const p of PARTS) if (g.random() < 0.2 * k) note(p.id, W.force * k * (0.5 + g.random())); d.dark = Math.max(d.dark, k > 0.4 ? 3 + 5 * k * g.random() : 0); } }
  let z = 0, a = 0; if (at) [z, a] = mark ?? facing(s, at); /* the hole that is seen outside is the one the water comes in by */ const R = radiusAt(next.hull, z), p = [Math.sin(a) * R, Math.cos(a) * R, z], room = at ? roomAt(z) : null;
  if (!far) {
    for (const q of PARTS) { const l = (dist(p, q.bounds) + Math.hypot(...q.at.map((v, i) => v - p[i])) * D.middle) / (1 + D.middle); if (l >= W.reach) continue; const wall = q.room && room && q.room !== room ? D.behind : 1, guard = VITAL.test(q.id) ? D.guard : SHELL.test(q.id) ? D.shell : 1; note(q.id, W.force * Math.min(1, damage / 12) * (1 - l / W.reach) * wall * guard * (0.7 + 0.6 * g.random())); }
    for (const o of DOORS) { const q = d.doors.get(o.id); if (Math.hypot(...o.at.map((v, i) => v - p[i])) < D.doorNear + 2 && !stuck(q) && g.random() < D.doorJam) { q.st = lets(q) ? 'jammed open' : 'jammed shut'; d.touched = true; say(g, s, { e: 'door', id: o.id, state: q.st === 'jammed open' ? 2 : 3 }); } }
  }
  for (const n of s.razed) { const id = byPlace.get(n); if (id && healthOf(d, id) > 0) note(id, 200); } // what the hole in the plating took away is gone inside too
  if (room) d.strength[room] = Math.max(Math.min(D.least, d.strength[room]), d.strength[room] - D.strength * damage);
  // Teams near it are thrown back, patches near it open again
  if (at) { for (const t of d.teams) if (!t.lost && roomAt(t.at[2]) === room) { t.pause = D.pause; if (t.job) t.job.done *= 0.5; } for (const h of d.holes) if (h.left < 0.5 && Math.hypot(h.at[0] - p[0], h.at[1] - p[1], h.z - z) < D.patch) { h.left = 0.5; d.touched = true; } }
  if (flood && (W.hole > 0) && (!far || damage > 40)) {
    const into = room ?? null, by = wayOf(fast ? 'needle' : light ? 'light' : WEAPON[cause] ? cause : 'gun'), weak = sound < 50 ? D.weaker : 1, area = Math.min(D.mostHole, W.hole * weak * Math.exp(D.spread * bell(g)));
    if (far) { for (let i = 0; i < 1 + Math.floor(damage / 45); i++) { const q = ROOMS[Math.floor(g.random() * ROOMS.length)], b = (g.random() * 2 - 1) * 2.6, y = q.from + 0.5 + g.random() * (q.to - q.from - 1); open(g, s, q.id, [Math.sin(b) * 5.9, Math.cos(b) * 5.9, y], W.hole * (0.5 + g.random() * 0.9), null, 'f'); } }
    else if (into) { const q = ROOMS.find((r) => r.id === into), i = ROOMS.indexOf(q), side = z - q.from < D.wall ? i - 1 : q.to - z < D.wall ? i + 1 : -1, other = ROOMS[side], k = (v) => v * (V.get(into).high / R), c = [k(p[0]), k(p[1]), z]; open(g, s, into, c, other ? area / 2 : area, other ? other.id : null, by); if (other) open(g, s, other.id, [c[0], c[1], clamp(z, other.from + 0.05, other.to - 0.05)], area / 2, into, by); }
  }
  d.think = 0; return broken;
}

// ---- water -------------------------------------------------------------
// The ways out to the deck. The captain's page moves the hatches and says how far they stand open (order `lids`); how much sea comes in is counted here. It gets into a room when both stand open
const SHAFTS = Object.entries(TRUNKS).map(([k, t]) => ({ k, room: roomOfZone(t.into), area: t.area, at: [t.at[0], t.top, t.at[1]] })), LIDS = new Set(SHAFTS.flatMap(({ k }) => [`hatch.${k}.top`, `hatch.${k}.low`]));
const gapOf = (s, k) => { const l = s.dmg.lids; return l ? Math.min(l[`hatch.${k}.top`] ?? 0, l[`hatch.${k}.low`] ?? 0) : 0; }, seaIn = (s) => !!s.dmg.lids && SHAFTS.some((q) => gapOf(s, q.k) > 0 && worldY(s, q.at, upOf({ p: s.pitch, r: s.roll })) < 0);
const worldY = (s, [x, y, z], up) => s.y - (s.sea ?? 0) /* in a dock the water stands lower than the sea */ + x * up[0] + y * up[1] + z * up[2];
// The height of the water over a place inside, metres, 0 if it is dry there
function over(s, levels, room, [x, y, z], up) { const l = levels.get(room); return l === undefined ? 0 : Math.max(0, l - (x * up[0] + y * up[1] + (z - V.get(room).mid) * up[2])); }
function flow(g, s, dt) {
  const d = s.dmg, up = upOf({ p: s.pitch, r: s.roll }), levels = new Map(), full = (r) => V.get(r).holds, powered = s.fit.power; d.inflow = {}; let wet = false;
  for (const r of ids) if (d.water[r] > 0.01) { wet = true; levels.set(r, levelOf(r, d.water[r] / full(r), up, next) * up[1]); }
  const pour = (room, area, at, give = 1) => { const head = -worldY(s, at, up) - over(s, levels, room, at, up); if (head <= 0.05) return 0; const m = Math.min(D.flow * area * Math.sqrt(19.62 * head) * give, (full(room) - d.water[room]) / dt); if (m > 0) { d.water[room] += m * dt; d.inflow[room] = (d.inflow[room] ?? 0) + m; } return m; };
  for (const h of d.holes) if (h.left > 0) pour(h.room, h.area * h.left, h.at);
  d.down = {}; for (const q of SHAFTS) { const gap = gapOf(s, q.k); if (gap > 0) { const m = pour(q.room, q.area * gap, q.at); if (m > 0) d.down[q.k] = m; } }
  for (const o of DOORS) { // from the higher water to the lower, over the sill
    const q = d.doors.get(o.id), [a, b] = o.rooms, leak = !lets(q) && (q.st === 'jammed shut' ? 0.002 : 0) + (-s.y > 200 && (d.water[a] > full(a) * 0.95) !== (d.water[b] > full(b) * 0.95) ? 0.02 : 0); if (!lets(q) && !leak) continue;
    const sill = [o.at[0], o.sill, o.at[2]], ha = over(s, levels, a, sill, up), hb = over(s, levels, b, sill, up), diff = ha - hb; if (Math.abs(diff) < 0.01) continue; const from = diff > 0 ? a : b, to = diff > 0 ? b : a, area = leak || o.area * Math.min(1, Math.max(ha, hb) / 1.5), room = Math.abs(diff) * 0.3 * 30;
    const m = Math.min(D.flow * area * Math.sqrt(19.62 * Math.abs(diff)) * dt, room, d.water[from], full(to) - d.water[to]); if (m > 0) { d.water[from] -= m; d.water[to] += m; d.inflow[to] = (d.inflow[to] ?? 0) + m / dt; }
  }
  // Pumps: all of them work where there is water, most where it comes in and where people are
  if (wet && s.fit.pumps > 0 && !(s.quiet > 0 || s.quietOn)) { const l = ids.filter((r) => d.water[r] > 0 && !d.gone.has(r)), w = (r) => (d.first === r ? 4 : r === 'command' ? 2 : 1) * (d.inflow[r] ? 1.5 : 1), sum = l.reduce((m, r) => m + w(r), 0); for (const r of l) d.water[r] = Math.max(0, d.water[r] - (D.pumps * s.fit.pumps * w(r) * dt) / sum); }
  void powered; d.levels = levels; d.up = up;
  for (const r of ids) { const share = d.water[r] / full(r); if (share > 0.97 && !d.full?.has(r)) { (d.full ??= new Set()).add(r); say(g, s, { e: 'flooded', room: r }); } else if (share < 0.9) d.full?.delete(r); }
  return wet;
}
// Equipment under water stops, and comes back some time after it is dry again
function soak(s, dt) {
  const d = s.dmg; let changed = false; for (const p of PARTS) { if (!p.room) continue; const l = d.levels.get(p.room); let under = false; if (l !== undefined) { const top = SEALED.test(p.id) ? p.bounds[4] + 2.5 : p.id === 'battery' ? p.bounds[4] + 1 : (p.at[1] + p.bounds[1]) / 2 + 0.1; under = over(s, d.levels, p.room, [p.at[0], top, p.at[2]], d.up) > 0; }
    if (under) { if (!d.wet.has(p.id)) changed = true; d.wet.set(p.id, D.dry); } else if (d.wet.has(p.id)) { const t = d.wet.get(p.id) - dt; if (t <= 0) { d.wet.delete(p.id); changed = true; } else d.wet.set(p.id, t); } } if (changed) d.parts = null;
}

// ---- what still works --------------------------------------------------
const part = (d, id) => (d.stop.has(id) ? 0 : 0.6 + 0.4 * clamp((healthOf(d, id) - D.disabled) / (100 - D.disabled), 0, 1)), best = (d, ...l) => Math.max(...l.map((id) => part(d, id))), mean = (d, ...l) => l.reduce((m, id) => m + part(d, id), 0) / l.length;
function fitOf(g, s) {
  const d = s.dmg, bad = new Set(d.wet.keys()), run = (k, t) => (d.res[k] ?? 0) >= t; for (const [id, h] of d.health) if (h < D.disabled) bad.add(id);
  const shallow = -s.y <= SUB.periscopeDepth + 2; if (!shallow || !run('diesel', D.diesel)) bad.add('diesel'); if (d.battery <= 0) bad.add('battery'); d.stop = stopped(bad); const ok = (id) => !d.stop.has(id);
  const gens = (ok('generator.port') ? 0.5 : 0) + (ok('generator.star') ? 0.5 : 0), board = ok('switches') || ok('switches.aux'), power = d.dark > 0 || !board ? 0 : Math.min(1, gens + (gens < 0.5 ? (ok('diesel') ? 0.4 : ok('battery') ? 0.35 : 0) : 0)) * (ok('switches') && ok('switches.aux') ? 1 : 0.85);
  const shaft = part(d, 'shaft') * part(d, 'drive'), main = ok('gear') ? (part(d, 'turbine.port') + part(d, 'turbine.star')) / 2 : 0, motor = !main && ok('motor') && run('motor', D.motor) ? (D.motorSpeed * KNOT) / SUB.vmax : 0, speed = shaft ? shaft * Math.max(main > 0 ? 0.35 + 0.65 * main : 0, motor) : 0;
  const control = ok('helm') ? 1 : run('helm', D.helm) ? 0.7 : 0, turn = control * (healthOf(d, 'rudder') <= 0 ? 0.12 : Math.max(Math.min(part(d, 'rudder') || 0.4, part(d, 'rams.port')), run('hand', D.hand) ? 0.4 : 0)), stern = healthOf(d, 'planes') < D.disabled ? 0 : Math.max(part(d, 'rams.star') && part(d, 'planes'), run('hand', D.hand) ? D.byHand : 0), bow = part(d, 'bow') * (mean(d, 'rams.bow.port', 'rams.bow.star') > 0 ? 1 : 0), climb = control * Math.max(0.2, 0.55 * stern + 0.45 * bow);
  const pumps = (ok('pumps') ? part(d, 'pumps') : run('pump', D.emergencyPump) && healthOf(d, 'motor') >= D.disabled && !d.wet.has('motor') ? D.reserve : 0) * (power > 0.45 ? 1 : power > 0 ? 0.5 : 0);
  let water = 0, moment = 0, side = 0, air = 0; for (const r of ids) { const w = d.water[r]; if (w > 0) { water += w; moment += w * V.get(r).mid; } } for (const h of d.holes) { const q = V.get(h.room), k = d.water[h.room] / q.holds; side += Math.sign(Math.sin(h.a)) * Math.min(1, k * 4) * (1 - k); }
  for (const t of ['tank.fore', 'tank.aft']) if (healthOf(d, t) < D.disabled) { const w = healthOf(d, t) <= 0 ? 160 : 60; water += w; moment += w * ROWS.get(t).at[2]; } else air += 0.5;
  const balance = ok('pumps') ? 1 : 0.5, heavy = Math.max(0, water - D.trimTanks * balance), off = Math.sign(moment) * Math.max(0, Math.abs(moment) - D.level * balance), lift = (ok('blow') ? 1 : ok('flasks.port') || ok('flasks.star') ? 0.5 : 0) * air, carry = Math.min(D.planesMost, D.planes * Math.abs(s.v) / KNOT) * Math.min(1, climb * 2);
  const weak = Math.min(...ids.map((r) => (d.water[r] > V.get(r).holds * 0.95 || d.folded.has(r) ? 100 : d.strength[r]))), limit = Math.max(D.weakest, crushDepthOf(Math.min(s.hull, weak)));
  const sonar = part(d, 'sonar') * (ok('racks.bow') ? 1 : 0), flank = best(d, 'array.port', 'array.star'), sees = ok('computers') ? 1 : 0;
  return { speed, turn, climb, power, pumps, water: r1(water), heavy: r1(heavy), sink: Math.min(D.sinkMost, Math.max(0, heavy - carry) / D.sink), lift, blow: clamp((15 * (D.lift * lift * (-s.y > D.deepBlow ? 0.5 : 1) - heavy)) / D.lift, -D.sinkMost, 15), trim: clamp((D.trim * Math.PI) / 180 * Math.tanh(off / D.moment), -0.43, 0.43), list: clamp(((D.list * Math.PI) / 180) * side, -0.12, 0.12), limit, hear: sees * Math.max(sonar, flank * 0.55), ping: sees * sonar > 0, load: ok('hydraulics') && ok('tubes.panel') ? 1 : 0.35, loud: pumps > 0 && water > 1 ? 0.06 : 0, weapons: ok('computers') && power > 0.2 };
}
/** May this weapon place be used? null, or a word: 'gone', 'jammed', 'mending', 'power' */
export function canUse(s, place) {
  const id = byPlace.get(place); if (!id || !s.dmg) return null; const h = healthOf(s.dmg, id); if (h <= 0 || s.razed.has(place)) return 'gone'; if (h < D.disabled) return [...s.dmg.jobs.values()].some((j) => j.target === id && j.by > 0) ? 'mending' : 'jammed'; return s.dmg.stop.has(id) ? 'power' : null;
}
// Reserves start by themselves some time after what they replace has stopped. Only the diesel waits for an order
function reserves(g, s, dt) {
  const d = s.dmg, ok = (id) => !d.stop.has(id), want = { motor: !ok('gear') || (!ok('turbine.port') && !ok('turbine.star')), hand: !ok('rams.port') || !ok('rams.star'), helm: !ok('helm'), pump: !ok('pumps'), diesel: !!d.dieselOn || (!!s.target && !ok('generator.port') && !ok('generator.star')) };
  for (const k in want) { const was = d.res[k] ?? 0; d.res[k] = want[k] ? was + dt : 0; if (!want[k]) delete d.res[k]; }
  const main = ok('generator.port') || ok('generator.star'); d.battery = clamp(d.battery + (main ? dt / 300 : ok('battery') && !ok('diesel') ? -dt / D.battery : 0), 0, 1); d.dark = Math.max(0, d.dark - dt);
}

// ---- repair teams ------------------------------------------------------
function timeFor(j) { return j.kind === 'plug' ? D.plug[0] + j.hole.area * D.plug[1] /* a small one needs fewer parts, but each has to be carried and set too */ : j.kind === 'free' ? D.mend.door : D.mend[groupOf(j.target)] * (0.5 + (100 - j.health) / 100); }
function findJobs(s) {
  const d = s.dmg, keep = new Map(), put = (key, make) => keep.set(key, d.jobs.get(key) ?? { n: d.next++, key, done: 0, by: 0, ...make() });
  for (const h of d.holes) if (h.left > 0 && h.area >= D.seep && h.area <= D.close && !d.gone.has(h.room)) put(`h${h.n}`, () => ({ kind: 'plug', target: h.n, hole: h, room: h.room, spots: standBy(`${h.room} ${h.at.map(r1)}`, h.at, h.room) }));
  const hopeless = (r) => d.inflow[r] > 0 && d.holes.some((h) => h.room === r && h.left > 0 && h.area > D.close) && (V.get(r).holds - d.water[r]) / d.inflow[r] < 90; // too wide to close and soon full: nobody is sent in there
  if (!(s.quiet > 0 || s.quietOn)) {
    for (const [id, h] of d.health) { const r = ROWS.get(id); if (h <= 0 || h > 97 || (r.repair !== 'sea' && !placeOf.has(id) && id !== 'reactor') || !r.room || d.gone.has(r.room) || hopeless(r.room)) continue; put(`p${id}`, () => ({ kind: 'mend', target: id, health: h, room: r.room, spots: partSpots(id) })); keep.get(`p${id}`).health = Math.min(keep.get(`p${id}`).health, h); }
    for (const o of DOORS) if (['jammed shut', 'jammed open'].includes(d.doors.get(o.id).st)) for (const k of [-0.7, 0.7]) put(`d${o.id}${k}`, () => ({ kind: 'free', target: o.id, room: roomAt(o.at[2] + k), spots: [[o.at[0], floorOf(k < 0 ? o.a : o.b), o.at[2] + k]] })); // from either side
  }
  for (const [k, j] of keep) { j.at = j.by > 0 && deepAt(s, j.at) < 1.3 ? j.at : j.spots.find((p) => deepAt(s, p) < 0.8) ?? j.spots.find((p) => deepAt(s, p) < 1.3) ?? j.spots[0]; if (!j.at) keep.delete(k); } d.jobs = keep; for (const t of d.teams) if (t.job && !keep.has(t.job.key)) { t.job = null; t.way = null; t.stage = 0; }
}
// How pressing it is: danger to the boat, chance to win, and time. `want` and a click by the captain change only the order
function worth(s, j, seconds) {
  const d = s.dmg; let v = j.kind === 'plug' ? 40 + 400 * (d.inflow[j.room] ?? 0) / V.get(j.room).holds * (j.room === 'command' ? 2 : 1) : j.kind === 'free' ? 30 : (VITAL.test(j.target) ? 14 : placeOf.has(j.target) ? 6 : 3) * (j.health < D.disabled ? 2 : 0.6);
  const re = WANT[d.want]; if (re && (j.kind === 'mend' ? re.test(j.target) : d.want === 'flooding')) v *= 15; if (d.first !== null && (d.first === j.room || d.first === j.target || d.first === j.n)) v *= 20; const fills = j.kind === 'plug' && (d.inflow[j.room] ?? 0) > 0 ? (V.get(j.room).holds - d.water[j.room]) / d.inflow[j.room] : 99; if (fills < 60) v += 2000; return v / (4 + seconds);
}
const deepAt = (s, at) => { const r = roomAt(at[2]); return r ? over(s, s.dmg.levels ?? new Map(), r, at, s.dmg.up ?? [0, 1, 0]) : 0; };
// A door that water holds can't be opened by hand
const near = (at, id) => { const o = opening(next, id).at; return Math.hypot(at[0] - o[0], at[2] - o[2]) < 1 && Math.abs(at[1] - o[1]) < 2; };
const atSill = (s, o) => o.rooms.some((r) => over(s, s.dmg.levels ?? new Map(), r, [o.at[0], o.sill, o.at[2]], s.dmg.up ?? [0, 1, 0]) > 0.02);
function held(s, o) { const d = s.dmg, lv = d.levels ?? new Map(), up = d.up ?? [0, 1, 0], sill = [o.at[0], o.sill, o.at[2]]; return Math.abs(over(s, lv, o.rooms[0], sill, up) - over(s, lv, o.rooms[1], sill, up)) > D.held; }
const wayFor = (s, a, b) => way(a, b, { shut: (id) => { const o = opening(next, id), q = s.dmg.doors.get(id); return q.st === 'jammed shut' || s.dmg.gone.has(o.rooms[0]) || s.dmg.gone.has(o.rooms[1]) || (!lets(q) && held(s, o)); }, level: (at) => deepAt(s, at) });
function teams(g, s, dt) {
  const d = s.dmg, quiet = s.quiet > 0 || s.quietOn; d.think -= dt; if (d.think <= 0) { d.think = 0.5; if (d.touched || d.jobs.size) findJobs(s); for (const t of d.teams) if (!t.lost && !(t.pause > 0)) choose(s, t); }
  for (const j of d.jobs.values()) j.by = 0; for (const t of d.teams) if (!t.lost && t.stage === 3 && t.job) t.job.by++;
  for (const t of d.teams) {
    if (t.lost) continue; const room = roomAt(t.at[2]), fast = room && d.inflow[room] > 0 && (V.get(room).holds - d.water[room]) / d.inflow[room] < 8; if (room && ((fast && deepAt(s, t.at) > 1.2) || d.water[room] > V.get(room).holds * 0.97 || d.folded.has(room))) { t.lost = true; t.job = null; d.touched = true; say(g, s, { e: 'team', n: t.n, lost: 1 }); continue; }
    if (t.pause > 0) { t.pause -= dt; continue; } t.t += dt;
    if (t.stage === 1 && !t.way) { if (t.t >= D.fetch) { t.stage = 2; t.t = 0; t.way = t.job && lastLeg(wayFor(s, t.at, t.job.at)); if (!t.way) { t.job = null; t.stage = 0; } } continue; }
    if (t.way) { const q = along(t.way, t.t); t.at = q.at; if (q.door) { const o = d.doors.get(q.door); if (o.st === 'shut' || (o.st === 'moving' && o.by === t.n)) Object.assign(o, { st: 'open', by: t.n, t: D.doorKept }); else if (o.st === 'open' && o.by != null) Object.assign(o, { by: t.n, t: D.doorKept }); } if (!q.done) continue; t.way = null; t.t = 0; if (t.stage === 2) t.stage = 3; else if (t.stage === 4) t.stage = 0; continue; }
    if (t.stage !== 3 || !t.job) continue; const j = t.job, deep = deepAt(s, j.at), reach = deep < 0.3 ? 1 : deep < 0.9 ? 0.6 : deep < 1.5 ? 0.3 : 0, rate = (j.by > 1 ? D.twice / j.by : 1) * reach * (s.fit.power > 0.45 ? 1 : s.fit.power > 0 ? 0.7 : 0.5) * (quiet ? (j.kind === 'plug' ? 0.5 : 0) : 1);
    if (!reach || Math.hypot(...j.at.map((v, i) => v - t.at[i])) > 1) { t.job = null; t.stage = 0; continue; } const all = Math.max(4, timeFor(j)); j.done = Math.min(1, j.done + (rate * dt) / all); j.todo = (1 - j.done) * all / Math.max(0.05, rate * j.by); if (j.kind === 'plug') { j.hole.left = Math.min(j.hole.left, 1 - j.done); if (j.done >= 1) j.hole.left = 0; }
    if (j.done < 1) continue; if (j.kind === 'mend') { d.health.set(j.target, 100); d.health.delete(j.target); d.parts = null; say(g, s, { e: 'part', id: j.target, state: 0 }); } else if (j.kind === 'free') { Object.assign(d.doors.get(j.target), { st: 'shut', t: 0 }); say(g, s, { e: 'door', id: j.target, state: 0 }); } else say(g, s, { e: 'sealed', n: j.target, room: j.room });
    d.jobs.delete(j.key); for (const q of d.teams) if (q.job === j) { q.job = null; q.stage = 0; q.t = 0; } d.think = 0;
  }
}
function choose(s, t) {
  const d = s.dmg, anew = t.anew; t.anew = false; if (!anew && (t.stage === 1 || (t.stage === 2 && t.way && t.job && deepAt(s, t.job.at) < 1.4))) { if (t.stage === 2 && t.way.points.some((p) => p.t > t.t && p.door && d.doors.get(p.door).st === 'jammed shut')) { t.way = null; t.job = null; t.stage = 0; } else { /* the water has risen over the place they are going to, and the work is done from a higher deck now: there, and not first down into the water */ const e = t.stage === 2 && t.way.points.at(-1).at; if (e && Math.hypot(...e.map((v, i) => v - t.job.at[i])) > 1) { const w = lastLeg(wayFor(s, t.at, t.job.at)); if (w) { t.way = w; t.t = 0; } } return; } }
  let job = null, most = t.job ? worth(s, t.job, anew ? timeFor(t.job) : 0) * 1.5 : 0, path = null; for (const j of d.jobs.values()) { if (j === t.job || j.room === null) continue; const taken = d.teams.some((q) => q !== t && q.job === j); if (taken && j.kind !== 'plug') continue; if (deepAt(s, j.at) >= 1.4 || worth(s, j, 0) * (taken ? 0.6 : 1) <= most) continue; const w = wayFor(s, t.at, j.at); if (!w) continue; const v = worth(s, j, w.seconds + timeFor(j)) * (taken ? 0.6 : 1); if (v > most) { most = v; job = j; path = w; } }
  if (job) { const gear = LOCKERS.reduce((b, id) => (Math.hypot(...partSpot(id).map((v, i) => v - t.at[i])) < Math.hypot(...partSpot(b).map((v, i) => v - t.at[i])) ? id : b)), here = Math.hypot(...partSpot(gear).map((v, i) => v - t.at[i])) < 1.5; t.job = job; t.t = 0; if (!t.locker || here) { t.locker = gear; t.stage = 1; t.way = null; } else { t.stage = 2; t.way = lastLeg(path); } return; }
  if (t.job || t.stage) t.idle = 0; else t.idle = (t.idle ?? 0) + 0.5; // new work often follows at once, so they stay where they are for a while
  if (!t.job && t.stage === 0 && t.idle > D.linger) { const home = partSpot(t.home); if (Math.hypot(...home.map((v, i) => v - t.at[i])) > 1) { const w = wayFor(s, t.at, home); if (w) { t.stage = 4; t.way = w; t.t = 0; } } else t.locker = null; }
}

// ---- pressure, and the end ---------------------------------------------
function press(g, s, dt) {
  const d = s.dmg, past = -s.y - s.limit, near = Math.round(clamp((-s.y / s.limit - 0.82) / 0.23, 0, 1) * 10) / 10; d.near = near; if (near > 0) d.touched = true; if (past <= 0) { d.crush = 0; return; } const l = ids.filter((r) => !d.folded.has(r) && d.water[r] < V.get(r).holds * 0.95); if (!l.length) return; const r = l.reduce((a, b) => (d.strength[b] < d.strength[a] ? b : a)), q = ROOMS.find((o) => o.id === r);
  d.strength[r] = Math.max(0, d.strength[r] - clamp(D.crush.slow + past * 0.08, D.crush.slow, D.crush.fast) * dt); d.crush += dt; d.touched = true;
  if (d.crush > D.crush.every) { d.crush = 0; const b = (g.random() * 2 - 1) * 2.8, z = q.from + 0.6 + g.random() * (q.to - q.from - 1.2); dentAt(g, s, z, b, 0.25 + 0.5 * (1 - d.strength[r] / 100)); /* a buckle that stays */ if (g.random() < 0.5) open(g, s, r, [Math.sin(b) * 5.9, Math.cos(b) * 5.9, z], 0.02 + g.random() * 0.06); else { const o = PARTS.filter((p) => p.room === r); if (o.length) harm(g, s, o[Math.floor(g.random() * o.length)].id, 15 + g.random() * 15); } }
  if (d.strength[r] <= 0) { d.folded.add(r); say(g, s, { e: 'folded', room: r }); open(g, s, r, [0, -5.9, q.from + (q.to - q.from) / 2], V.get(r).holds / D.crush.room / 40); if (r === 'command' || d.folded.size > 1) end(g, s, s.fit.heavy > D.planesMost / 2 ? 'flooding' : 'crush depth', 4); else g.hurt(s, D.crush.fold, null, 'crush depth'); }
}
function end(g, s, why, state) { if (!s.alive) return; s.dmg.state = state; say(g, s, { e: 'boat', st: state, why }); g.hurt(s, 0, null, why, true); }
function command(g, s) { const d = s.dmg, v = V.get('command'), share = d.water.command / v.holds, wide = d.holes.some((h) => h.room === 'command' && h.left > 0 && h.area > D.close); d.state = wide && share > 0.02 && d.inflow.command > s.fit.pumps * D.pumps ? 1 : 0; if (d.state) d.left = Math.min(99, Math.ceil((D.command * v.holds - d.water.command) / Math.max(0.1, d.inflow.command - s.fit.pumps * D.pumps))); if ((wide && share >= D.command) || share > 0.93) end(g, s, 'command room', 2); }

/** The boat is lost (game.js, hurt). What the others are told of how: `st` as in read.js: 2 its people are lost, 3 broken by weapons, 4 crushed by the sea. `wh`: it is still whole and goes on by itself (hulk.js); `fz`: where along it the sea folds it first; `wa`: [from, to, how full] of each room with water in it, for the pieces */
const WHOLE = new Set(['command room', 'abandoned', 'grounding', 'collision']);
export function lost(g, s, cause) {
  const d = s.dmg, deep = -s.y > s.limit, whole = WHOLE.has(cause) && !deep, st = d.state > 1 ? d.state : deep || cause === 'crush depth' ? 4 : 3; d.state = st; d.touched = true;
  const weak = ids.filter((r) => d.folded.has(r) || d.water[r] < V.get(r).holds * 0.95).reduce((a, b) => (d.folded.has(a) || (!d.folded.has(b) && d.strength[a] <= d.strength[b]) ? a : b), ids[0]), q = ROOMS.find((o) => o.id === weak);
  if (whole) { if (cause !== 'command room') { const r = cause === 'abandoned' ? ['cruise', 'auxiliary'] : ['torpedo']; for (const id of r) { const o = ROOMS.find((p) => p.id === id); open(g, s, id, [0, -5.9, (o.from + o.to) / 2], 1.2); } } makeHulk(g, s, cause); }
  return { st, ...(whole && { wh: 1 }), fz: r1((q.from + q.to) / 2), wa: ROOMS.filter((o) => d.water[o.id] > 1).map((o) => [o.from, o.to, r2(d.water[o.id] / V.get(o.id).holds)]) };
}
/** All of those left over, one step */
export function adrift(g, dt) {
  const strike = (h, t) => { const [z, a] = facing(h, t), r = roomAt(clamp(z, ROOMS[0].from + 0.1, ROOMS.at(-1).to - 0.1)); if (r) open(g, h, r, [Math.sin(a) * 5.9, Math.cos(a) * 5.9, z], 0.35); h.scars = [...h.scars, [r1(z), r2(a), 4.8]].slice(-6); h.done = false; h.age = Math.min(h.age, H.lasts - 40); };
  for (const h of g.hulks) {
    if (!h.gone) inTheWay(g, h, strike); if (h.done) continue; const d = h.dmg; h.age += dt; h.slow = (h.slow ?? 0) + dt; if (h.age > H.dark) d.dark = 9; flow(g, h, dt);
    if (h.slow >= 0.2) { soak(h, h.slow); h.fit = { ...fitOf(g, h), pumps: 0, speed: 0 }; h.slow = 0; } h.fit.pumps = 0;
    const was = d.folded.size, want = h.fit.limit; h.limit = want > h.limit ? h.limit : Math.max(want, h.limit - SUB.weak.give * dt); press(g, h, dt);
    if (d.folded.size > was) { const o = ROOMS.find((q) => q.id === [...d.folded].at(-1)); h.done = h.gone = true; g.emit({ e: 'hulk', i: h.i, k: 'implode', x: r1(h.x), y: r1(h.y), z: r1(h.z), h: r3(h.hdg), p: r3(h.pitch), r: r3(h.roll), sc: [...h.scars], fz: r1((o.from + o.to) / 2) }); }
    else { driftHulk(g, h, dt, { water: ids.reduce((m, r) => m + d.water[r], 0), lift: D.lift * h.fit.lift, trim: h.fit.trim, list: h.fit.list }); if (h.age > H.lasts || h.still > 20) h.done = true; }
    if (h.of.dmg === d) Object.assign(h.of, { x: h.x, y: h.y, z: h.z, hdg: h.hdg, pitch: h.pitch, roll: h.roll, v: h.v, vy: h.vy }); // who was in it stays with it
  }
}
export const wrecks = (g, near) => hulksSeen(g, near, (h) => ({ ...shown(h), fl: Object.keys(h.dmg.inflow).length ? 1 : 0, st: h.still > 2 ? 5 : h.dmg.state, wa: Object.fromEntries(ids.filter((r) => h.dmg.water[r] > 1).map((r) => [r, r2(h.dmg.water[r] / V.get(r).holds)])) }));

/** A captain of the computer looks after the boat as a player can: it may do nothing that a player can't. Once a second */
export function captain(g, s, dt) {
  const d = s.dmg; if (d.touched) {
    d.look = (d.look ?? 0) - dt; const F = s.fit, full = ids.reduce((m, r) => m + (d.inflow[r] ?? 0), 0), danger = d.state === 1 || (F.heavy > 250 && full > 1) || -s.y > s.limit;
    if (d.look <= 0) { d.look = 1; const first = ids.filter((r) => d.inflow[r] > 0.05 && !d.gone.has(r)).sort((a, b) => (b === 'command') - (a === 'command') || d.inflow[b] - d.inflow[a])[0] ?? null, want = first ? 'flooding' : F.power < 0.5 ? 'power' : F.speed < 0.5 ? 'propulsion' : F.hear < 0.5 ? 'sensors' : 'balanced'; if (first !== d.first || want !== d.want) order(g, s, { a: 'dc', first, want }); }
    if (danger) { s.orderY = Math.max(s.orderY, -12); if ((d.state === 1 || -s.y > s.limit + 5 || F.sink > 2) && -s.y > 30) g.blow(s); } else if (full > 0.3) s.orderY = Math.max(s.orderY, Math.min(-25, s.y + 20)); // less depth, less water
    if (F.power < 0.45 && d.battery < 0.5) s.orderY = Math.max(s.orderY, -SUB.periscopeDepth); // the diesel needs air
  }
  s.orderY = Math.max(s.orderY, 25 - s.limit);
}

/** One step of a boat, before the game moves it. Costs next to nothing for one that is whole */
export function step(g, s, dt) {
  const d = s.dmg; if (d.touched || (d.touched = seaIn(s))) { const wet = flow(g, s, dt); if (!s.alive) return; d.slow = (d.slow ?? 0) + dt; if (d.slow >= 0.2) { soak(s, d.slow); reserves(g, s, d.slow); s.fit = fitOf(g, s); d.slow = 0; void wet; } command(g, s); teams(g, s, dt); }
  for (const [id, o] of d.doors) if (o.t > 1.5 && o.st === 'open' && o.by != null && !d.teams.some((t) => t.way && !t.lost && near(t.at, id)) && atSill(s, opening(next, id))) o.t = 1.5; // water is there: shut it behind them
  for (const [id, o] of d.doors) if (o.t > 0 && (o.t -= dt) <= 0) { o.t = 0; if (o.st === 'moving') { o.st = o.to ? 'open' : 'shut'; say(g, s, { e: 'door', id, state: o.to ? 1 : 0 }); } else if (o.st === 'open' && o.by != null) Object.assign(o, { st: 'moving', to: 0, t: 1, by: null }); }
  const want = s.fit.limit; s.limit = want > s.limit ? s.limit : Math.max(want, s.limit - SUB.weak.give * dt); if (s.alive) press(g, s, dt);
  // What the rest of the game still reads of the old systems: 0, or something over it while it doesn't work
  s.flood = Object.keys(d.inflow).length ? Math.min(3, Object.values(d.inflow).reduce((a, b) => a + b, 0) / 4) : 0; const F = s.fit; s.sys.engine = F.speed < 0.5 ? 20 : 0; s.sys.sonar = F.hear < 0.5 ? 20 : 0; s.sys.tubes = F.load < 1 ? 20 : 0; s.sys.rudder = F.turn < 0.5 ? 20 : 0;
}
/** An order of the captain or of one of the crew. Returns null, or why not, in words */
export function order(g, s, m) {
  const d = s.dmg; if (m.a === 'way') return door(g, s, m); if (m.a === 'lids') { if (!m.open || typeof m.open !== 'object') return 'no such hatch'; d.lids = Object.fromEntries(Object.entries(m.open).slice(0, 12).filter(([k, v]) => LIDS.has(k) && Number.isFinite(v)).map(([k, v]) => [k, clamp(v, 0, 1)])); return null; } if (m.want !== undefined) { if (!(m.want in WANT)) return 'no such priority'; d.want = m.want; }
  if (m.first !== undefined) { const known = m.first === null || ids.includes(m.first) || ROWS.has(m.first) || DOORS.some((o) => o.id === m.first) || d.holes.some((h) => h.n === m.first); if (!known) return 'no such place'; d.first = m.first; } if (m.diesel !== undefined) d.dieselOn = !!m.diesel;
  if (m.give !== undefined) { if (!ids.includes(m.give) || m.give === 'command') return 'that room can\'t be given up'; if (!d.gone.has(m.give)) { d.gone.add(m.give); for (const o of DOORS) if (o.rooms.includes(m.give)) { const q = d.doors.get(o.id); if (!stuck(q)) Object.assign(q, { st: 'shut', t: 0, by: null }); } } } d.touched = true; d.think = 0; for (const t of d.teams) t.anew = true; return null;
}
function door(g, s, m) {
  const d = s.dmg, q = d.doors.get(m.id), o = opening(next, m.id); if (!q || !o) return 'no such door'; if (stuck(q)) return q.st === 'torn' ? 'the door is torn off' : 'the door is jammed'; if (o.rooms.some((r) => d.gone.has(r))) return 'that room has been given up'; const to = m.open ? 1 : 0; if (to && held(s, o)) return 'water holds the door'; if ((q.st === 'open' && to) || (q.st === 'shut' && !to)) return null;
  Object.assign(q, { st: 'moving', to, t: 1.2, by: null }); d.touched = true; return null;
}

// What the sea does to the plating: where it is pressed in between the frames, and the length that has folded
const weakest = (d) => ids.filter((r) => !d.folded.has(r) && d.water[r] < V.get(r).holds * 0.95).reduce((a, b) => (a === null || d.strength[b] < d.strength[a] ? b : a), null), span = (r) => { const q = ROOMS.find((o) => o.id === r); return [r1((q.from + q.to) / 2), r1((q.to - q.from) / 2)]; };
const plating = (d) => { const w = d.near > 0 ? weakest(d) : null; return { pr: w ? [...span(w), d.near] : undefined, fo: d.folded.size ? span([...d.folded][0]) : undefined }; };

// ---- messages ----------------------------------------------------------
const KIND = { shut: 0, open: 1, 'jammed open': 2, 'jammed shut': 3, torn: 4, moving: 5 }, some = (o) => (Object.keys(o).length ? o : undefined), put = (o) => { for (const k in o) if (o[k] === undefined) delete o[k]; return o; };
/** `dm` for the boat's own people, or nothing while it is whole */
export function seen(s) {
  const d = s.dmg; if (!d.touched) return null; const F = s.fit; if (!d.parts) { const p = {}; for (const [id, h] of d.health) p[id] = h <= 0 ? 3 : h < D.disabled ? 2 : 1; d.only = []; for (const id of d.wet.keys()) if (!(p[id] >= 2)) { p[id] = 2; d.only.push(id); } d.parts = p; } const p = { ...d.parts }; for (const j of d.jobs.values()) if (j.by > 0 && j.kind === 'mend' && p[j.target]) p[j.target] = p[j.target] === 1 ? 5 : 4;
  const RES = { motor: D.motor, hand: D.hand, helm: D.helm, pump: D.emergencyPump, diesel: D.diesel };
  const dm = put({ ...plating(d), w: some(Object.fromEntries(ids.filter((r) => d.water[r] > 0.5).map((r) => [r, r3(d.water[r] / V.get(r).holds)]))), f: some(Object.fromEntries(Object.entries(d.inflow).filter(([, v]) => v > 0.005).map(([r, v]) => [r, Math.round(v * 100) * 10]))), i: some(Object.fromEntries(Object.entries(d.down ?? {}).map(([k, v]) => [k, Math.round(v * 100) * 10]))), h: d.holes.length ? d.holes.map((h) => [h.n, h.room, r1(h.z), r2(h.a), r2(h.area), r2(h.left), h.kind, ...(h.wall || h.by !== 'h' ? [h.wall ?? 0, h.by] : [])]) : undefined, p: some(p), wo: d.only?.length ? [...d.only] : undefined, r: some(Object.fromEntries(Object.entries(d.res).map(([k, t]) => [k, t < RES[k] ? 1 : 2]))),
    d: some(Object.fromEntries([...d.doors].filter(([, o]) => o.st !== 'shut').map(([id, o]) => [id, o.st === 'moving' && !o.to ? 6 : KIND[o.st]]))), t: d.teams.some((t) => t.stage || t.lost) ? d.teams.filter((t) => !t.lost).map((t) => [t.n, ...t.at.map(r2), t.job?.n ?? 0, t.stage === 3 ? Math.round(t.job?.todo ?? 0) : 0, t.stage, t.locker ?? '']) : undefined, j: d.jobs.size ? [...d.jobs.values()].map((j) => [worth(s, j, 20 + timeFor(j)), j]).sort((p, q) => q[0] - p[0]).map(([, j]) => j) /* the most pressing first, as the teams see it */.map((j) => [j.n, j.kind, j.target, ...j.at]) : undefined,
    lo: d.state === 1 ? d.left : undefined, /* seconds until the command room is lost at this rate */ tr: r3(F.trim) || undefined, li: r3(F.list) || undefined, wt: F.heavy ? Math.round(F.heavy) : undefined, bt: d.battery < 1 ? r2(d.battery) : undefined, pw: F.power < 1 ? r2(F.power) : undefined, s: some(Object.fromEntries(ids.filter((r) => d.strength[r] < 100).map((r) => [r, Math.round(d.strength[r])]))), g: d.gone.size ? [...d.gone] : undefined, q: d.want !== 'balanced' ? d.want : undefined, st: d.state || undefined });
  return Object.keys(dm).length ? { dm } : null;
}
/** `dv`: what anybody who sees the boat can see of it */
export function shown(s) {
  const d = s.dmg; if (!d.touched) return null; const dv = put({ ...plating(d), h: d.holes.length ? d.holes.map((h) => [r1(h.z), r2(h.a), r2(h.area), d.water[h.room] < V.get(h.room).holds * 0.97 ? r1(h.left) : 0, ...(h.left === 0 ? [1] : [])]) : undefined, s: some(Object.fromEntries(ids.filter((r) => d.strength[r] < 60).map((r) => [r, Math.round(d.strength[r] / 10) * 10]))), st: d.state || undefined }); return Object.keys(dv).length ? { dv } : null;
}
/** For the yard of the port (src/dev/port): what works now and how deep the boat may go, after its hull has become better */
export const ROOMIDS = ids;
export function refit(g, s) { s.fit = fitOf(g, s); s.limit = Math.max(s.limit, s.fit.limit); }
/** One damaged part is put right by the people of the yard, what matters most first. What is destroyed stays so */
export function yardmend(g, s) {
  const d = s.dmg; if (!d) return null; const id = [...d.health].filter(([, h]) => h > 0 && h < 100).sort(([a, x], [b, y]) => VITAL.test(b) - VITAL.test(a) || x - y)[0]?.[0]; if (!id) return null;
  d.health.delete(id); d.parts = null; d.think = 0; say(g, s, { e: 'part', id, state: 0 }); return id;
}
export const RULES = { begin, struck, step, order, seen, shown, canUse, lost, adrift, wrecks, captain };
setRules(RULES);
