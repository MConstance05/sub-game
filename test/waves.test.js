import test from 'node:test';
import assert from 'node:assert/strict';
import { waveField, wayTo, merged } from '../src/sim/waves.js';
import { Game } from '../src/sim/game.js';
import { TIDE, TICK_RATE } from '../src/sim/constants.js';

const island = { heightAt: (x, z) => 60 - Math.max(0, Math.hypot(x, z) - 250) * 1.2, lineBlocked: () => false }, open = { heightAt: () => -300, lineBlocked: () => false };

test('a wave goes round an island and leaves a shadow that closes again', () => {
  const f = waveField(island, -1000, 0); f.step(); const way = (x, z) => ({ ...wayTo(f, -1000, 0, x, z) });
  const front = way(-450, 0), side = way(0, 1200), back = way(420, 120), far = way(2400, 100);
  assert.ok(front.r - front.far < 30 && front.k > 0.95 && front.x > 0.95); assert.ok(side.r - side.far < 15 && side.k > 0.99);
  assert.ok(back.r - back.far > 60, `${back.r - back.far}`); assert.ok(back.k < 0.7, `${back.k}`); assert.ok(back.z < -0.3, 'it runs in behind the island'); assert.ok(far.k > 0.95 && far.x > 0.9);
  const up = way(420, 200), low = way(420, -200); assert.ok(Math.abs(up.r - low.r) < 25 && up.z * low.z < 0, 'alike on both sides');
});
test('nothing changes over open water, and it can be worked out bit by bit', () => {
  assert.equal(waveField(open, 0, 0), null); assert.equal(wayTo(null, 0, 0, 300, 400).r, 500);
  const a = waveField(island, 900, 700), b = waveField(island, 900, 700); a.step(); let n = 0; while (!b.step(1500)) n++; assert.ok(n > 10); assert.deepEqual(a.data, b.data);
});
test('crests that meet make a higher one, but not twice as high', () => { assert.equal(merged(24, 24), 24); const two = merged(24, 48); assert.ok(two > 32 && two < 40); assert.ok(merged(24, 240) < 24 * 1.61); assert.equal(merged(0, 0), 0); });
test('a boat behind an island is hardly rocked, and two waves at once do not carry it twice as far', () => {
  const drift = (terrain, x, blasts) => {
    const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain, random: () => 0.5 }); g.time = 1; const s = g.subs.get('a'); g.traffic = []; Object.assign(s, { x, z: 0, y: -10, orderY: -10, v: 0, thr: 1, hdg: 0 }); Object.assign(g.subs.get('b'), { x: 0, z: 2500, y: -10 });
    for (const z of blasts) g.tides.push({ x: -1000, z, age: 0, by: 'b', hit: new Set() });
    for (let i = 0; i < TICK_RATE * 45; i++) { g.meet(); for (const w of g.tides) { w.age += 1 / TICK_RATE; g.ride(s, w, 1 / TICK_RATE); } } return s.x - x;
  };
  const free = drift(open, 480, [0]), hidden = drift(island, 480, [0]), both = drift(open, 480, [0, 0]); assert.ok(free > 3, `${free}`); assert.ok(hidden < free * 0.6, `${hidden} of ${free}`); assert.ok(both > free * 1.2 && both < free * 1.7, `${both} of ${free}`);
});
