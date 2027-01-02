// The destroyers that sail with a carrier. They are ordinary destroyers (warship.js) with a ship to look after: they keep their places round it, turn the
// ring towards whatever threatens it, look further out now and then, and leave it only one at a time and never far. The carrier's captain says who does what
// (screen); each of them finds its own way there without coming near another hull (keepStation).
import { WARSHIP, CARRIER, COMMAND, WORLD, clamp, wrapAngle, bearingTo } from './constants.js';
import { build } from './shipclass.js';
import { steerFor } from './warship.js';
import { shoal } from './icebreak.js';

const E = COMMAND.escort, W = WARSHIP, gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const escortsOf = (g, q) => g.traffic.filter((o) => o.escorts === q && !o.lost);
const lead = (e) => (e.escorts && !e.escorts.lost ? e.escorts : null);

// ---- who does what ------------------------------------------------------------
// Places round the carrier, as angles from its bow: ahead when there is one, on both bows with two, and one astern with three
const ringOf = (n) => (n === 1 ? [0.75] : [-E.spread, E.spread, Math.PI, 0, -2, 2].slice(0, n));
// Once a second. `threats`: places of submarines that somebody in the group knows of, the nearest to the carrier first
export function screen(g, q, threats, skill) {
  const all = escortsOf(g, q), near = threats.filter((t) => gap(t, q) < skill.leash); if (!all.length) return;
  // One of them hunts, the rest stay. A single escort only leaves for something that is close
  const most = all.length === 1 ? (near[0] && gap(near[0], q) < skill.leash * 0.75 ? 1 : 0) : all.length - 1; let sent = 0;
  for (const e of all) e.after = null;
  for (const t of near) {
    if (sent >= most) break; const e = all.filter((o) => !o.after && o.hull > 35).sort((a, b) => gap(a, t) - (a.hunts ? 250 : 0) - gap(b, t) + (b.hunts ? 250 : 0))[0]; if (!e) break;
    e.after = t; sent++; if (!e.datum || t.at > e.datum.at + 1) e.datum = { x: t.x, z: t.z, at: t.at };
  }
  for (const e of all) e.hunts = !!e.after;
  // The others share the ring between them, so that nobody's place stays empty, and it turns towards the threat
  const home = all.filter((e) => !e.hunts), way = threats[0] && gap(threats[0], q) < 2600 ? wrapAngle(bearingTo(q.x, q.z, threats[0].x, threats[0].z) - q.hdg) : null, was = q.ring ?? 0;
  if (way === null) q.ring = 0; else if (Math.abs(wrapAngle(way - was)) > 0.5) q.ring = home.length === 1 ? way - ringOf(1)[0] : way;
  const free = ringOf(home.length).map((a) => wrapAngle(a + (q.ring ?? 0)));
  for (const e of home) {
    const cost = (a) => { const p = placeOf(q, { a, d: E.ring }); return gap(p, e) - (e.place && Math.abs(wrapAngle(e.place.a - a)) < 0.3 ? 150 : 0); }, a = free.sort((x, y) => cost(x) - cost(y)).shift();
    e.place = { a, d: E.ring };
  }
  // With nothing about, one at a time goes to look further out
  const S = E.sweep; if (threats.length || q.steady > g.time) { q.sweep = null; return; }
  if (!q.sweep || g.time > q.sweep.to || q.sweep.of.lost) { const e = home[Math.floor(g.random() * home.length)]; if (!e) return; const from = g.time + S.every[0] + g.random() * (S.every[1] - S.every[0]); q.sweep = { of: e, from, to: from + S.last, a: (g.random() - 0.5) * 2.6 }; }
  if (g.time > q.sweep.from && !q.sweep.of.hunts) q.sweep.of.place = { a: q.sweep.a, d: Math.min(S.out, WORLD.battleRadius * 0.4) };
}
export const placeOf = (q, { a, d }, hdg = q.hdg) => ({ x: q.x + Math.sin(hdg + a) * d, z: q.z - Math.cos(hdg + a) * d });
// An escort only hunts when its turn has come, and comes back before it has gone too far
export function mayHunt(g, e) { const q = lead(e); return !q || (!!e.hunts && gap(e, q) < COMMAND.skills[q.skill].leash + 350); }

// ---- the way there --------------------------------------------------------------
// Where the ships around will be, step by step: straight on, but a carrier on its way round to a new course
function tracks(g, e) {
  const n = E.ahead / E.step; return g.traffic.filter((o) => o !== e && o.kind === 'ship' && o.y > -20 && gap(o, e) < 1300).map((o) => {
    const T = build(o), at = []; let { x, z, hdg } = o; const big = o.cls === 'carrier' && !o.lost;
    for (let i = 0; i < n; i++) { if (big) { const w = CARRIER.turn * clamp(o.v / 8, 0.35, 1) * E.step; hdg = wrapAngle(hdg + clamp(wrapAngle(o.order.hdg - hdg), -w, w)); } x += Math.sin(hdg) * o.v * E.step; z -= Math.cos(hdg) * o.v * E.step; at.push({ x, z, s: Math.sin(hdg), c: Math.cos(hdg), hdg }); }
    return { o, at, l: T.length / 2, w: (T.wide ?? T.beam) / 2 };
  });
}
// Free water between a place and the side of a ship
const room = (k, p, { l, w }) => { const dx = p.x - k.x, dz = p.z - k.z; return Math.hypot(Math.max(0, Math.abs(dx * k.s - dz * k.c) - l), Math.max(0, Math.abs(dx * k.c + dz * k.s) - w)); };
// How many of the places round its bow and sides are too shallow for it
const ashore = (g, x, z, hdg, spare) => { const c = Math.cos(hdg), s = Math.sin(hdg); let n = 0; for (const [f, o] of [[90, 0], [40, 50], [40, -50], [-30, 35], [-30, -35]]) if (shoal(g.terrain, x + s * f + c * o, z - c * f + s * o) > -W.draught - spare) n++; return n; };
// It tries courses and speeds in its head, follows each for a while beside the others, and takes the one that ends up in its place with room all round
export function keepStation(g, e) {
  const q = lead(e); if (e.datum) { (q.marks ??= []).push({ ...e.datum }); e.datum = null; } e.prey = null; // what it has noticed, the carrier's captain decides about
  if ((e.planIn = (e.planIn ?? 0) - 0.25) > 0) return; e.planIn = 0.5;
  const near = tracks(g, e), ship = near.find((t) => t.o === q), n = E.ahead / E.step, place = e.place ?? { a: ringOf(1)[0], d: E.ring }, goal = []; if (!ship) { const p = placeOf(q, place); e.keep = W.dash; steerFor(g, e, bearingTo(e.x, e.z, p.x, p.z)); return; } // too far off to plan it all: the way every ship takes round land
  for (const k of ship.at) goal.push(placeOf(k, place, k.hdg));
  const top = Math.max(e.v, W.dash * clamp(e.hull / 100, 0.3, 1)), b = bearingTo(e.x, e.z, goal[n - 1].x, goal[n - 1].z), courses = [q.hdg, b]; for (let i = 0; i < 16; i++) courses.push(wrapAngle(e.course + (i / 16) * 6.2832));
  let best = null, low = Infinity;
  for (const h of courses) for (const v of [Math.min(q.v, top), 3, top * 0.6, top]) {
    let x = e.x, z = e.z, hdg = e.hdg, s = e.v, cost = Math.abs(wrapAngle(h - e.course)) * 14 + Math.abs(v - (e.keep ?? e.v)) * 1.5;
    for (let i = 0; i < n && cost < low; i++) {
      const w = W.turn * clamp(s / 7, 0.45, 1) * E.step * 0.9; hdg = wrapAngle(hdg + clamp(wrapAngle(h - hdg), -w, w)); s += clamp(v - s, -W.accel * E.step, W.accel * E.step); x += Math.sin(hdg) * s * E.step; z -= Math.cos(hdg) * s * E.step;
      cost += Math.hypot(x - goal[i].x, z - goal[i].z) * (i === n - 1 ? 1.5 : 0.25); const p = { x, z }, late = 1 - i / n / 2;
      for (const t of near) { const r = room(t.at[i], p, t) - W.length / 2; if (r < E.room * 2) cost += r < E.room ? (4000 + (E.room - r) * 60) * late : (E.room * 2 - r) * 1.5; }
      cost += ashore(g, x, z, hdg, W.room) * 5000 * late;
      if (Math.hypot(x, z) > WORLD.battleRadius) cost += 600 * late;
    }
    if (cost < low) { low = cost; best = [h, v]; }
  }
  e.course = best[0]; e.keep = best[1];
}

// While it hunts or runs from a torpedo it goes its own way, but not through its own group: if that comes too close, the nearest course that does not, and slower if there is none
export function giveWay(g, e) {
  e.hold = Infinity; if (!lead(e) || !(e.hunting || e.dodge > 0)) return; const near = tracks(g, e); if (!near.length) return; const fast = e.dodge > 0 ? W.dash : W.hunt, n = 8;
  const least = (h, v) => { let { x, z, hdg, v: s } = e, r = Infinity; for (let i = 0; i < n; i++) { const w = W.turn * clamp(s / 7, 0.45, 1) * E.step * 0.9; hdg = wrapAngle(hdg + clamp(wrapAngle(h - hdg), -w, w)); s += clamp(v - s, -W.accel * E.step, W.accel * E.step); x += Math.sin(hdg) * s * E.step; z -= Math.cos(hdg) * s * E.step; for (const t of near) r = Math.min(r, room(t.at[i], { x, z }, t) - W.length / 2); if (ashore(g, x, z, hdg, 6)) r = Math.min(r, -20 + i); } return r; };
  let best = null, wide = -Infinity; for (const v of [fast, 3]) for (let k = 0; k < 20; k++) { const h = wrapAngle(e.course + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.31), r = Math.min(least(h, v), 50); if (r > wide) { wide = r; best = [h, v]; } if (r >= 50) { [e.course, e.hold] = [h, v]; return; } }
  [e.course, e.hold] = best;
}

// ---- cover for the carrier ----------------------------------------------------------
const close = (e) => { const q = lead(e); return q && gap(e, q) < E.cover ? q : null; };
const meant = (q, m) => m.target === q || (m.tx !== undefined && Math.hypot(m.tx - q.x, m.tz - q.z) < 190);
// Missiles on their way to the carrier, which the guns of an escort beside it fire at too, though less well
export function covered(g, e) { const q = close(e); return q ? [...g.missiles.filter((m) => !m.big && !m.sky && !m.dead && m.phase === 1 && meant(q, m)), ...[...g.fires, ...g.jetShots, ...g.bombs].filter((m) => !m.dead && m.target === q && m.w !== 'bomb' && m.w !== 'nuke')].filter((m) => !g.sameSide(m.owner, e.cid) && m.target !== e) : []; }
export const covers = (e, m) => { const q = lead(e); return q && m.target !== e && meant(q, m) && !(Math.hypot((m.tx ?? 1e9) - e.x, (m.tz ?? 1e9) - e.z) <= 130) ? E.aim : 1; };
// A torpedo that is after the carrier, for its rockets
export function stray(g, e) { const q = close(e); return q ? g.torpedoes.filter((t) => !t.dead && t.ship === q && !t.bait && !g.sameSide(t.owner, e.cid) && gap(t, e) < W.salvo.far && !g.salvos.some((s) => s.t === t) && !g.terrain.lineBlocked(e.x, -5, e.z, t.x, t.y, t.z)).sort((a, b) => gap(a, e) - gap(b, e))[0] ?? null : null; }
