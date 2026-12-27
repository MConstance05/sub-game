// The destroyer's helicopter comes back to reload, or stays to scan, and goes up again
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { WARSHIP, HELI } from '../src/sim/constants.js';
import { padOf } from '../src/sim/warship.js';
import { Interpolator } from '../src/net/interp.js';

const flat = { heightAt: () => -300, lineBlocked: () => false, hit: () => null, floorCover: () => 0 };
const seeded = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function crew(seed = 3) {
  const g = new Game({ players: [{ id: 'a', craft: 'destroyer' }, { id: 'b' }], terrain: flat, random: seeded(seed) }); g.time = 0;
  const a = g.subs.get('a'), b = g.subs.get('b'), q = a.ship; Object.assign(q, { x: 0, z: 0, hdg: 0 }); Object.assign(b, { x: 2200, z: 1500, y: -200, orderY: -200, thr: 1, v: 0 }); a.thr = 3;
  const seen = [], run = (s, f) => { for (let i = 0; i < s * 30; i++) { f?.(); q.hull = 100; g.over = null; g.tick(1 / 30); seen.push(...g.takeEvents().map((e) => e.ev)); } };
  const up = () => g.aircraft.find((o) => o.home === q), me = () => g.snapshotFor('a');
  return { g, a, b, q, seen, run, up, me };
}
const until = (o, f, most = 120) => { let t = 0; while (!f() && t < most) { o.run(0.5); t += 0.5; } assert.ok(f(), `not within ${most} s`); return t; };
const empty = (h) => { h.fish = h.darts = 0; };

test('out of weapons it lands, reloads for two minutes with the weapons going on one by one, and flies again with all of them', () => {
  const o = crew(), { g, q } = o; o.run(1); g.action('a', { a: 'heli', x: 500, z: 300 }); until(o, () => o.up()?.state === 'dip'); empty(o.up());
  until(o, () => o.up().state === 'home'); assert.ok(o.seen.some((e) => e.e === 'leaving' && e.d === 2)); assert.equal(o.me().ac.find((h) => h.o).left, 0);
  until(o, () => o.up()?.state === 'land'); assert.equal(o.me().ac.find((h) => h.o).ho, 4); until(o, () => !o.up(), 40);
  assert.equal(WARSHIP.hawk.rearm, 120); assert.ok(q.hawk.wait > 119); const on = []; const t = until(o, () => { const w = q.pad - 1; if (on.at(-1) !== w) on.push(w); return q.hawk.wait === 0; }, 130); assert.ok(t > 118 && t < 122, `${t}`);
  assert.deepEqual(on, [0, 3, 6, 7, 8]); g.action('a', { a: 'heli', x: 500, z: 300 }); assert.equal(o.up().fish, HELI.torpedo.count); assert.equal(o.up().darts, HELI.hellfire.count);
});
test('it cannot take off while it is reloaded', () => {
  const o = crew(); o.run(1); o.q.hawk.wait = 60; o.g.action('a', { a: 'heli', x: 500, z: 300 }); assert.ok(!o.up()); assert.equal(o.me().me.hc, 0); assert.equal(o.me().me.hcd, 60);
});
test('it lands on a ship that runs and turns at full speed', () => {
  for (const rud of [0, 1, -1]) {
    const o = crew(5 + rud); o.a.thr = 5; o.a.rudCmd = rud; o.run(1); o.g.action('a', { a: 'heli', x: 400, z: 300 }); until(o, () => o.up()?.state === 'dip'); empty(o.up()); let last = null, off = 0;
    for (let t = 0; o.up() && t < 200; t += 1 / 30) { o.a.rudCmd = rud; o.run(1 / 30); const h = o.up(); if (h) { const p = padOf(o.q); last = h.state; if (h.state === 'land' && h.y <= p.y + 0.01) off = Math.max(off, Math.hypot(h.x - p.x, h.z - p.z)); } }
    assert.equal(last, 'land', `rudder ${rud}`); assert.ok(off < 1.5, `${off} m beside the pad`);
  }
});
test('out of weapons it stays to scan when it has just found somebody the ship can shoot at, and goes back when time runs short', () => {
  const o = crew(), { g, b, q } = o; Object.assign(b, { x: 700, z: 0, y: -60, orderY: -60 }); o.run(1); g.action('a', { a: 'heli', x: 650, z: 0 }); let found = 0;
  const live = () => { b.alive = true; b.hull = 100; }; for (let i = 0; i < 80 && !o.up()?.foundAt; i++) o.run(0.5, live); empty(o.up()); o.run(12, live);
  assert.ok(!['home', 'land'].includes(o.up().state)); assert.ok(o.seen.some((e) => e.e === 'hawkScans')); assert.equal(o.me().ac.find((h) => h.o).ho, 1); o.seen.length = 0; o.run(15, live); found = o.seen.filter((e) => e.e === 'dipFound').length; assert.ok(found > 0, 'still finds them');
  assert.ok(!o.seen.some((e) => e.e === 'heliDrop')); o.up().left = WARSHIP.hawk.least; for (let i = 0; i < 40 && o.up().state !== 'home'; i++) o.run(0.5, live); assert.equal(o.up().state, 'home');
  const p = crew(8); Object.assign(p.b, { x: 700, z: 0, y: -60, orderY: -60 }); p.run(1); p.g.action('a', { a: 'heli', x: 650, z: 0 }); for (let i = 0; i < 80 && !p.up()?.foundAt; i++) p.run(0.5); p.q.rockets = 0; empty(p.up()); for (let i = 0; i < 30 && p.up().state !== 'home'; i++) p.run(0.5); assert.equal(p.up().state, 'home', 'a ship without rockets gets nothing out of it');
});
test('its captain calls it back, sends it out again on the way, or has it scan without weapons', () => {
  const o = crew(), { g, q } = o; o.run(1); g.action('a', { a: 'heli', x: 700, z: 300 }); until(o, () => o.up()?.state === 'dip');
  g.action('a', { a: 'heli', x: q.x + 20, z: q.z }); until(o, () => o.up().state === 'home', 10); assert.equal(o.me().ac.find((h) => h.o).ho, 2);
  g.action('a', { a: 'heli', x: -600, z: 200 }); assert.equal(o.up().state, 'move'); assert.equal(o.up().cx, -600); empty(o.up()); o.run(20); assert.ok(!['home', 'land'].includes(o.up().state), 'told to go there, it scans there');
  g.action('a', { a: 'heli', x: q.x, z: q.z }); until(o, () => !o.up(), 90); assert.ok(q.hawk.wait > 0);
});
test('with the pad or the ship gone it does not land, and nothing breaks', () => {
  const hole = [0, 2, WARSHIP.hawk.pad[0], 9, 0];
  for (const at of ['lift', 'move', 'home', 'land']) for (const how of ['pad', 'ship']) {
    const o = crew(11), { g, q } = o; o.run(1); g.action('a', { a: 'heli', x: 500, z: 300 }); if (at !== 'lift') until(o, () => o.up()?.state === 'move'); if (at === 'home' || at === 'land') { o.run(12); empty(o.up()); until(o, () => o.up()?.state === at, 60); }
    const h = o.up(); if (how === 'pad') q.hits.push(hole); else q.lost = true; for (let i = 0; i < 30 * 200; i++) { g.over = null; g.tick(1 / 30); g.takeEvents(); assert.ok(Number.isFinite(h.x + h.y + h.z)); if (h.dead) break; }
    assert.ok(h.dead, `${at} ${how}`); assert.ok(q.hawk.lost); assert.equal(q.pad, how === 'pad' ? 0 : q.pad); if (how === 'pad') { g.action('a', { a: 'heli', x: 500, z: 300 }); assert.equal(g.aircraft.length, 0); }
  }
});
test('a spot that is no number does nothing', () => { const o = crew(); o.run(1); for (const m of [{}, { x: 'a', z: 1 }, { x: NaN, z: 0 }, { x: 1e9, z: 0 }]) o.g.action('a', { a: 'heli', ...m }); assert.ok(!o.up()); });
test('the screen can glide between reports while it flies home, lands and stands on the deck', () => {
  const o = crew(), { g } = o, view = new Interpolator(), states = new Set(); o.run(1); g.action('a', { a: 'heli', x: 500, z: 300 }); until(o, () => o.up()?.state === 'dip'); empty(o.up());
  for (let i = 0; i < 1600 && o.up(); i++) { o.run(0.05); view.push(structuredClone(o.me()), g.time); const s = view.sample(g.time), h = s?.ac.find((q) => q.o); if (h) { assert.ok(Number.isFinite(h.x + h.y + h.z)); states.add(h.ho); } }
  assert.ok(states.has(4) && states.size > 1, [...states].join());
});
