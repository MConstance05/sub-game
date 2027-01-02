// What a hit does to the next submarine (src/dev/damage/rules.js), played in the real match rules
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/dev/aboard/sailnext.js'; // first: everything else works out its sizes from the boat
import next from '../src/dev/boats/next.js';
import { begin } from '../src/sim/boatrules.js';
import { RULES, canUse } from '../src/dev/damage/rules.js';
import { VITAL } from '../src/dev/damage/numbers.js';
import { vessels } from '../src/dev/damage/rooms.js';
import * as R from '../src/dev/damage/read.js';
import { along, way } from '../src/dev/damage/ways.js';
import { duel, receiver, run, seeded } from './helpers.js';

const start = ({ depth = 60, seed = 1, thr = 3, ...more } = {}) => { const { g, a, b } = duel({ seed, ...more }); Object.assign(a, { y: -depth, orderY: -depth, v: 8, thr }); return { g, a, b }; };
// A torpedo on the hull: z along it, angle from the top to starboard
const hit = (g, s, z, angle = 1.2, damage = 37) => { const c = Math.cos(s.hdg), n = Math.sin(s.hdg), x = Math.sin(angle) * 6.4; g.strike(s, damage, 'b', 'torpedo', 1, { x: s.x + x * c - z * n, y: s.y + Math.cos(angle) * 6.4, z: s.z + x * n + z * c }); };
const hole = (s, area) => { const h = s.dmg.holes.at(-1); h.area = area; h.kind = area > 0.5 ? 'b' : area < 0.05 ? 's' : 'l'; return h; };
const wet = (s) => Object.entries(s.dmg.water).filter(([, v]) => v > 0.5).map(([k]) => k);

test('a whole boat costs no message, and the boat of the public game has no such rules', () => { const { g, a, b } = start(); run(g, 3); b.boat = 'multipurpose'; delete b.dmg; begin(g, b); assert.equal(b.dmg, undefined); const m = g.snapshotFor('a').me; assert.equal(m.dm, undefined); assert.equal('dm' in g.snapshotFor('b').me, false); assert.equal(a.hull, 100); });
test('one compartment: hit, flooding, shut off, sealed, pumped out', () => {
  const { g, a } = start(); hit(g, a, -31); hole(a, 0.35); const hull = a.hull; let most = 0, sealed = 0, dry = 0, lean = 0; const look = receiver(g, 'a');
  for (let t = 1; t <= 150; t++) { run(g, 1); most = Math.max(most, a.dmg.water.cruise); lean = Math.min(lean, a.pitch); if (!sealed && a.dmg.holes[0].left === 0) sealed = t; if (sealed && !dry && a.dmg.water.cruise < 1) dry = t; assert.deepEqual(wet(a).filter((r) => r !== 'cruise'), [], 'the doors hold'); assert.ok(a.hull <= hull, 'hull never comes back'); const me = look().me; if (t === 20) { assert.ok(R.shareOf(me, 'cruise') > 0.05 && R.holesOf(me).length === 1 && R.teamsOf(me).length === 2); assert.ok(R.stateOf(me, 'cruise.0')); } }
  assert.ok(sealed > 20 && sealed < 63, `sealed after ${sealed}`); assert.ok(dry > sealed && dry < 120, `dry after ${dry}`); assert.ok(most > 50 && most < 300, `${most} t`); assert.ok(a.y > -62); assert.equal(a.hull, hull); assert.ok(a.limit < 250, 'the strength that was lost stays lost'); assert.equal(R.holesOf(g.snapshotFor('a').me)[0].left, 0);
});
test('a door stays open behind a repair team while it is dry, and shuts when water comes to it', () => {
  const at = (flood) => { const { g, a } = start(); hit(g, a, -31); hole(a, 0.35); let from = null, to = null; for (let i = 0; i < 1800 && to === null; i++) { run(g, 1 / 30); const q = a.dmg.doors.get('door.cruise-command'); if (q.st === 'open') { from ??= i / 30; if (flood && i / 30 > from + 7) a.dmg.water.cruise = 0.7 * vessels().get('cruise').holds; } else if (from !== null) to = i / 30; } return to - from; };
  const dry = at(false), wet_ = at(true); assert.ok(dry > 18 && dry < 26, `dry ${dry}`); assert.ok(wet_ < 10, `wet ${wet_}`);
});
test('deeper is faster, and nobody at work means the room fills', () => {
  const at = (depth, secs) => { const { g, a } = start({ depth }); hit(g, a, -31); hole(a, 0.35); a.dmg.teams.forEach((t) => { t.lost = true; }); run(g, secs); return a; }; assert.ok(at(200, 20).dmg.water.cruise > 1.6 * at(60, 20).dmg.water.cruise); const a = at(60, 320); assert.ok(a.alive, `${a.y} ${a.limit} ${JSON.stringify(a.dmg.water)}`); assert.ok(a.dmg.water.cruise > 0.95 * vessels().get('cruise').holds, `${a.dmg.water.cruise}`); assert.ok(a.pitch < -0.06, 'bow down'); assert.ok(a.alive);
});
test('water goes through a door that stands open, and water holds one that is shut', () => {
  const { g, a } = start(); hit(g, a, -31); hole(a, 0.5); a.dmg.teams.forEach((t) => { t.lost = true; }); run(g, 3); g.action('a', { a: 'way', id: 'door.cruise-command', open: true }); run(g, 110); assert.ok(a.dmg.water.command > 1, 'into the command compartment'); assert.ok(wet(a).every((r) => r === 'cruise' || r === 'command'));
  const two = start(); hit(two.g, two.a, -31); hole(two.a, 0.5); two.a.dmg.teams.forEach((t) => { t.lost = true; }); run(two.g, 150); two.g.action('a', { a: 'way', id: 'door.cruise-command', open: true }); const no = two.g.takeEvents().find((e) => e.ev.e === 'refused'); assert.equal(no.ev.why, 'water holds the door'); run(two.g, 5); assert.equal(two.a.dmg.water.command, 0);
});
test('water forward puts the bow down, water aft the stern, and the boat grows heavy', () => {
  const lean = (z) => { const { g, a } = start({ thr: 1 }); a.v = 0; hit(g, a, z); hole(a, 0.5); a.dmg.teams.forEach((t) => { t.lost = true; }); run(g, 140); return a; }; const f = lean(-31), q = lean(45); assert.ok(f.pitch < -0.05 && q.pitch > 0.05); assert.ok(f.y < -60.5, `stopped and heavy it sinks: ${f.y}`); assert.ok(f.fit.heavy > 300);
});
test('player and computer are hurt and mended alike, and the same chance gives the same damage', () => {
  const play = (bot) => { const { g, a } = start({ seed: 5 }); g.random = seeded(77); if (bot) Object.assign(a, { target: { id: 'a' }, captain: 'ghost' }); hit(g, a, -15, 1.4); for (let i = 0; i < 1800; i++) { RULES.step(g, a, 1 / 30); g.time += 1 / 30; } return JSON.stringify([a.hull, [...a.dmg.health], a.dmg.water, a.dmg.holes.map((h) => [h.area, h.left]), a.dmg.teams.map((t) => t.at), a.fit]); }; assert.equal(play(false), play(true));
});
test('a place that is destroyed can not be used, whatever lies in it', () => { const { g, a } = start({ depth: 15 }); hit(g, a, -31, 0.5); for (const p of a.razed) assert.equal(canUse(a, p), 'gone'); a.dmg.health.set('cruise.4', 0); assert.equal(canUse(a, 'c4'), 'gone'); a.dmg.health.set('cruise.2', 20); assert.equal(canUse(a, 'c2'), 'jammed'); });
test('about one torpedo in seven costs something vital, and few holes are too wide to close', () => {
  const { g, a } = start(), r = seeded(9); let vital = 0, big = 0, all = 0; const N = 400; for (let i = 0; i < N; i++) { Object.assign(a, { hull: 100, alive: true, scars: [], dents: [], razed: new Set(), y: -60, pitch: 0, roll: 0 }); begin(g, a); hit(g, a, -50 + r() * 93, r() * 6.283); if ([...a.dmg.health].some(([id, h]) => h <= 0 && VITAL.test(id))) vital++; for (const h of a.dmg.holes) { all++; if (h.area > 0.5) big++; } g.takeEvents(); }
  assert.ok(vital / N > 0.1 && vital / N < 0.21, `vital ${vital / N}`); assert.ok(big / all > 0.05 && big / all < 0.16, `too wide ${big / all}`);
});
test('the command room: too wide a hole ends the boat while its hull still holds; going up can save it', () => {
  const { g, a } = start({ depth: 120 }); hit(g, a, -17, 1.6); hole(a, 0.9); run(g, 3); const left = g.snapshotFor('a').me.dm.lo; assert.ok(left > 8 && left < 90, `${left}`); const ev = run(g, 90); assert.equal(a.alive, false); assert.ok(a.hull > 50); assert.ok(ev.some((e) => e.e === 'sunk' && e.k === 'command room')); assert.equal(g.snapshotFor('a').me.dm.st, 2);
  const up = start({ depth: 30, far: 3000 }); hit(up.g, up.a, -17, 0.4); hole(up.a, 0.7); up.g.action('a', { a: 'blow' }); const news = run(up.g, 90); assert.ok(up.a.alive, `at the surface the hole is out of the water: ${JSON.stringify(news.filter((e) => e.e === 'sunk'))}`);
});
test('no power: the battery carries the boat for a while, the motor starts after a delay', () => {
  const { g, a } = start(); a.dmg.touched = true; for (const k of ['generator.port', 'generator.star']) a.dmg.health.set(k, 0); a.dmg.health.set('gear', 0); run(g, 2); assert.ok(a.fit.power > 0.2 && a.fit.power < 0.5); assert.equal(a.fit.speed, 0); run(g, 10); assert.ok(a.fit.speed > 0.1 && a.fit.speed < 0.3, `${a.fit.speed}`); assert.equal(R.reserveOf(g.snapshotFor('a').me, 'motor'), 'running'); run(g, 200); assert.equal(a.fit.power, 0);
});
test('the way of a team is walked at the speed of people, through doors and down ladders', () => {
  const w = way([2.3, 2.9, -8.6], [2, 0.35, -31]); assert.ok(w.seconds > 20 && w.seconds < 34); assert.ok(w.points.some((p) => p.door?.startsWith('door.cruise-command'))); assert.deepEqual(along(w, 999).at, [2, 0.35, -31]); assert.equal(way([2.3, 2.9, -8.6], [2, 0.35, -31], { shut: () => true }), null);
  for (const a of next.posts) for (const b of [[0, 0.35, -40], [2, 0.35, 35]]) assert.ok(way([a.at[0], a.at[1], a.at[2]], b), `${a.id}`);
});
test('wanting one thing first changes the order of work', () => {
  const first = (want) => { const { g, a } = start(); a.dmg.touched = true; a.dmg.health.set('sonar', 90); a.dmg.health.set('racks.bow', 20); a.dmg.health.set('turbine.port', 20); a.dmg.health.set('turbine.star', 20); a.dmg.health.set('racks.sonar', 20); g.action('a', { a: 'dc', want }); run(g, 2); return a.dmg.teams.map((t) => t.job.target); }; for (const [want, like] of [['propulsion', 'turbine'], ['sensors', 'racks']]) { const l = first(want); assert.ok(l.every((t) => t.startsWith(like)), `${want}: ${l}`); }
});
test('the list of work that is sent stands in the order of what is wanted', () => {
  const list = (want) => { const { g, a } = start(); a.dmg.touched = true; for (const k of ['cruise.0', 'switches.aux', 'racks.sonar']) a.dmg.health.set(k, 20); g.action('a', { a: 'dc', want }); run(g, 2); return g.snapshotFor('a').me.dm.j.map((j) => j[2]); };
  assert.equal(list('power')[0], 'switches.aux'); assert.equal(list('weapons')[0], 'cruise.0'); assert.equal(list('sensors')[0], 'racks.sonar');
});
test('a way out left open floods the room below when the sea is over it, and only while both its hatches stand open', () => {
  const water = (y, open) => { const { g, a } = start({ depth: -y }); g.action('a', { a: 'lids', open }); run(g, 4); return [a.dmg.water.torpedo, g.snapshotFor('a').me.dm]; }, both = { 'hatch.fore.top': 1, 'hatch.fore.low': 1 };
  const [w, dm] = water(-20, both); assert.ok(w > 5, `${w}`); assert.ok(dm.i.fore > 0); assert.ok(dm.f.torpedo > 0); assert.equal(water(-20, { 'hatch.fore.top': 1 })[0], 0); assert.equal(water(-20, { 'hatch.fore.low': 1 })[0], 0);
  assert.equal(water(-20, { 'hatch.fore.top': NaN, 'hatch.fore.low': 1, x: 1 })[0], 0); assert.equal(water(-20, null)[0], 0); assert.equal(water(-3, both)[0], 0, 'the deck is dry');
  const { g, a } = start({ depth: 20 }); g.action('a', { a: 'lids', open: both }); run(g, 2); g.action('a', { a: 'lids', open: {} }); run(g, 0.1); assert.equal(g.snapshotFor('a').me.dm?.i, undefined);
});
test('a boat that lost its command room goes on by itself: it fills, leans, sinks, and the sea folds it or the ground stops it; the next boat is another one', () => {
  const { g, a } = start({ depth: 60, far: 3000 }); hit(g, a, -17, 1.6); hole(a, 1.2); const ev = run(g, 60), sunk = ev.find((e) => e.e === 'sunk'); assert.equal(sunk.wh, 1); assert.equal(sunk.st, 2); const h = g.hulks[0], y = h.y; assert.ok(h.dmg.water.command > 500);
  const s1 = g.snapshotFor('a'); assert.equal(s1.hk.length, 1); assert.equal(s1.hk[0].k, 'a'); assert.ok(s1.hk[0].wa.command > 0.7); assert.equal(s1.me.y, s1.hk[0].y, 'its people stay with it');
  const more = run(g, 170); assert.ok(h.y < y - 20, `it sinks: ${y} ${h.y}`); assert.ok(h.done); assert.ok(h.gone ? more.some((e) => e.e === 'hulk' && e.k === 'implode') : h.y > -2000); assert.ok(!more.some((e) => e.e === 'sunk'), 'lost once');
});
test('one that reached the surface floats there first, and goes down when the air has left its tanks', () => {
  const { g, a } = start({ depth: 9, far: 3000 }); a.dmg.touched = true; a.dmg.water.command = 600; a.dmg.state = 1; RULES.lost(g, a, 'command room'); a.alive = false; const h = g.hulks[0]; h.air = 1; run(g, 15); assert.ok(h.y > -13, `${h.y}`); run(g, 90); assert.ok(h.y < -30, `${h.y}`);
});
test('weapons break it, the sea crushes it: neither leaves a whole boat, and both say where', () => {
  const end = (f) => { const { g, a } = start(); f(g, a); return [run(g, 1).find((e) => e.e === 'sunk'), g]; }, [w, g] = end((g, a) => { a.hull = 5; hit(g, a, 20); }); assert.equal(w.st, 3); assert.equal(w.wh, undefined); assert.equal(g.hulks, undefined); assert.equal(g.snapshotFor('a').hk, undefined);
  const [c] = end((g, a) => { a.y = -600; a.dmg.touched = true; a.dmg.strength.reactor = 0.1; a.dmg.folded.add('engine'); }); assert.ok(c.crushed && c.st === 4, JSON.stringify(c)); assert.ok(Number.isFinite(c.fz));
});
test('a captain of the computer comes up when its command room floods, and looks after what is broken', () => {
  const { g, a } = start({ depth: 90, far: 3000 }); hit(g, a, -17, 0.4); hole(a, 0.7); const ev = run(g, 20, () => RULES.captain(g, a, 1 / 30)); assert.ok(a.y > -60, `${a.y}`); assert.ok(ev.some((e) => e.e === 'blow')); assert.equal(a.dmg.first, 'command'); assert.equal(a.dmg.want, 'flooding');
});
test('near its limit the plating of the weakest room is pressed in, beyond it buckles that stay, and one room folding is not the end', () => {
  const { g, a } = start({ depth: 60, far: 3000 }); a.dmg.strength.auxiliary = 40; a.dmg.touched = true; run(g, 120); a.y = -a.limit * 0.97; a.orderY = a.y; run(g, 0.3); const pr = g.snapshotFor('a').me.dm.pr; assert.equal(pr[0], 33.5); assert.ok(pr[2] > 0.5); assert.equal(a.dents.length, 0);
  a.y = a.orderY = -a.limit - 12; run(g, 9); assert.ok(a.dents.length > 0 && a.dents.every((d) => d[0] > 28 && d[0] < 39), JSON.stringify(a.dents)); a.y = a.orderY = -a.limit - 12; for (let i = 0; i < 40 && !a.dmg.folded.size; i++) { a.y = a.orderY = -a.limit - 12; run(g, 0.5); } assert.ok(a.dmg.folded.has('auxiliary')); assert.ok(a.alive); assert.deepEqual(g.snapshotFor('a').me.dm.fo, [33.5, 5.5]); const n = a.dents.length; a.y = a.orderY = -40; run(g, 10); assert.ok(a.alive); assert.ok(a.dents.length >= n, 'what the sea has broken stays broken');
});
test('a lost boat is still in the way: a torpedo goes off at it and opens it, and who runs into it is hurt', () => {
  const { g, a, b } = start({ depth: 60, far: 3000 }); a.dmg.touched = true; a.dmg.state = 2; g.hurt(a, 0, null, 'command room', true); const h = g.hulks[0]; h.v = 0; const n = h.dmg.holes.length;
  g.action('b', { a: 'torpedo', hdg: 0, depth: 60 }); const t = g.torpedoes.at(-1); Object.assign(t, { hold: 0, run: 500, out: 99, x: h.x + 3, y: h.y, z: h.z + 10, age: 20 }); run(g, 0.1); assert.ok(t.dead || !g.torpedoes.includes(t)); assert.equal(h.dmg.holes.length, n + 1);
  Object.assign(b, { x: h.x + 11, y: h.y, z: h.z, hdg: h.hdg, v: 12, bumpCd: 0 }); const was = b.hull; run(g, 0.07, () => { g.over = null; }); assert.ok(b.hull < was);
});
test('a new boat does not give its holes the numbers of the lost one: every page knows a hole by its number', () => { const { g, a } = start(); hit(g, a, -31); const old = a.dmg.holes.map((h) => h.n); assert.ok(old.length); begin(g, a); assert.equal(a.dmg.holes.length, 0); hit(g, a, -26); assert.ok(a.dmg.holes.length && a.dmg.holes.every((h) => !old.includes(h.n)), `${old} and ${a.dmg.holes.map((h) => h.n)}`); });
