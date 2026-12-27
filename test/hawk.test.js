// The destroyer's helicopter comes back to reload, or stays to scan, and goes up again
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { WARSHIP, HELI } from '../src/sim/constants.js';
import { addWarship, padOf } from '../src/sim/warship.js';
import { sendHawk } from '../src/sim/air.js';
import { Interpolator } from '../src/net/interp.js';

const flat = { heightAt: () => -300, lineBlocked: () => false, hit: () => null, floorCover: () => 0 };
const seeded = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function crew(seed = 3) {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: flat, random: seeded(seed) }); g.time = 0;
  const a = g.subs.get('a'), b = g.subs.get('b'), q = addWarship(g); Object.assign(q, { x: 0, z: 0, hdg: 0, course: 0 });
  Object.assign(a, { x: -2300, z: 1500, y: -200, orderY: -200, thr: 1, v: 0 }); Object.assign(b, { x: 2200, z: 1500, y: -200, orderY: -200, thr: 1, v: 0 });
  const seen = [], run = (s, f) => { for (let i = 0; i < s * 30; i++) { f?.(); q.hull = 100; g.over = null; g.tick(1 / 30); seen.push(...g.takeEvents().map((e) => e.ev)); } };
  return { g, a, b, q, seen, run, up: () => g.aircraft.find((o) => o.home === q), send: (x, z) => sendHawk(g, q, { x, z }) };
}
const until = (o, f, most = 120) => { let t = 0; while (!f() && t < most) { o.run(0.5); t += 0.5; } assert.ok(f(), `not within ${most} s`); return t; };
const empty = (h) => { h.fish = h.darts = 0; };

test('out of weapons it lands, reloads for two minutes with the weapons going on one by one, and flies again with all of them', () => {
  const o = crew(), { q } = o; o.run(1); o.send(500, 300); until(o, () => o.up()?.state === 'dip'); empty(o.up());
  until(o, () => o.up().state === 'home'); assert.ok(o.seen.some((e) => e.e === 'leaving'));
  until(o, () => o.up()?.state === 'land'); until(o, () => !o.up(), 40);
  assert.equal(WARSHIP.hawk.rearm, 120); assert.ok(q.hawk.wait > 119); const on = []; const t = until(o, () => { const w = q.pad - 1; if (on.at(-1) !== w) on.push(w); return q.hawk.wait === 0; }, 130); assert.ok(t > 118 && t < 122, `${t}`);
  assert.deepEqual(on, [0, 3, 6, 7, 8]); o.send(500, 300); assert.equal(o.up().fish, HELI.torpedo.count); assert.equal(o.up().darts, HELI.hellfire.count);
});
test('it cannot take off while it is reloaded', () => {
  const o = crew(); o.run(1); o.q.hawk.wait = 60; o.send(500, 300); assert.ok(!o.up()); o.run(30); assert.ok(!o.up()); o.run(31); o.send(500, 300); assert.ok(o.up());
});
test('it lands on a ship that runs and turns at full speed', () => {
  for (const rud of [0, 1, -1]) {
    const o = crew(5 + rud), go = () => { o.q.dodge = 6; o.q.course = rud * (o.g.time % 40 < 20 ? 1 : -0.6); if (Math.abs(o.q.rud) > 0.95) hard = true; }; let hard = false; o.run(1, go); o.send(400, 300); for (let t = 0; o.up().state !== 'dip' && t < 120; t++) o.run(1, go); empty(o.up()); let last = null, off = 0;
    for (let t = 0; o.up() && t < 200; t += 1 / 30) { o.run(1 / 30, go); const h = o.up(); if (h) { const p = padOf(o.q); last = h.state; if (h.state === 'land' && h.y <= p.y + 0.01) off = Math.max(off, Math.hypot(h.x - p.x, h.z - p.z)); } }
    assert.equal(last, 'land', `rudder ${rud}`); assert.ok(o.q.v > WARSHIP.dash * 0.9); assert.equal(hard, rud !== 0); assert.ok(off < 4, `${off} m beside the pad`);
  }
});
test('out of weapons it stays to scan when it has just found somebody the ship can shoot at, and goes back when time runs short', () => {
  const o = crew(), { b, q } = o; Object.assign(b, { x: 700, z: 0, y: -60, orderY: -60 }); o.run(1); o.send(650, 0); let found = 0;
  const live = () => { b.alive = true; b.hull = 100; q.rockets = 4; }; for (let i = 0; i < 80 && !o.up()?.foundAt; i++) o.run(0.5, live); empty(o.up()); o.run(12, live);
  assert.ok(!['home', 'land'].includes(o.up().state)); o.seen.length = 0; o.run(15, live); found = o.seen.filter((e) => e.e === 'dipFound').length; assert.ok(found > 0, 'still finds them');
  assert.ok(!o.seen.some((e) => e.e === 'heliDrop')); o.up().left = WARSHIP.hawk.least; for (let i = 0; i < 40 && o.up().state !== 'home'; i++) o.run(0.5, live); assert.equal(o.up().state, 'home');
  const p = crew(8); Object.assign(p.b, { x: 700, z: 0, y: -60, orderY: -60 }); p.run(1); p.send(650, 0); for (let i = 0; i < 80 && !p.up()?.foundAt; i++) p.run(0.5); p.q.rockets = 0; empty(p.up()); for (let i = 0; i < 40 && p.up().state !== 'home'; i++) p.run(0.5); assert.equal(p.up().state, 'home', 'a ship without rockets gets nothing out of it');
});
test('with the pad or the ship gone it does not land, and nothing breaks', () => {
  const pad = WARSHIP.parts.findIndex((p) => p[0] === 'pad');
  for (const at of ['lift', 'move', 'home', 'land']) for (const how of ['pad', 'ship']) {
    const o = crew(11), { g, q } = o; o.run(1); o.send(500, 300); if (at !== 'lift') until(o, () => o.up()?.state === 'move'); if (at === 'home' || at === 'land') { o.run(12); empty(o.up()); until(o, () => o.up()?.state === at, 60); }
    const h = o.up(); if (how === 'pad') q.parts[pad] = 0; else q.lost = true; for (let i = 0; i < 30 * 200; i++) { g.over = null; g.tick(1 / 30); g.takeEvents(); assert.ok(Number.isFinite(h.x + h.y + h.z)); if (h.dead) break; }
    assert.ok(h.dead, `${at} ${how}`); assert.ok(q.hawk.lost); assert.equal(q.pad, how === 'pad' ? 0 : q.pad); if (how === 'pad') { o.send(500, 300); assert.equal(g.aircraft.length, 0); }
  }
});
test('a spot that is no number does nothing', () => { const o = crew(); o.run(1); for (const m of [{}, { x: 'a', z: 1 }, { x: NaN, z: 0 }, { x: 1e9, z: 0 }]) sendHawk(o.g, o.q, m); assert.ok(!o.up()); });
test('the screen can glide between reports while it flies home, lands and stands on the deck', () => {
  const o = crew(), { g } = o, view = new Interpolator(), states = new Set(); o.run(1); o.a.alive = false; /* the sunk see everything */ o.send(500, 300); until(o, () => o.up()?.state === 'dip'); empty(o.up());
  for (let i = 0; i < 1600 && o.up(); i++) { o.run(0.05); view.push(structuredClone(g.snapshotFor('a')), g.time); const s = view.sample(g.time), h = s?.ac.find((q) => q.i === o.up()?.id); if (h) { assert.ok(Number.isFinite(h.x + h.y + h.z)); states.add(o.up().state); } }
  assert.ok(states.has('land') && states.has('home'), [...states].join());
});
