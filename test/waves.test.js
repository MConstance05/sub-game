import test from 'node:test';
import assert from 'node:assert/strict';
import { echoField, readyCoast, waveField, wayTo, merged } from '../src/sim/waves.js';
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
// A wall along x = 0, as steep as asked, with deep sea in front of it
const coast = (steep) => ({ heightAt: (x) => Math.max(-300, Math.min(80, x * steep)), lineBlocked: () => false });
const thrown = (terrain, x0 = -900) => { const f = waveField(terrain, x0, 0); f.step(); const e = echoField(terrain, f, x0, 0); e?.step(); return e; };
test('a cliff throws a weaker wave back the way light leaves a mirror, a beach hardly any', () => {
  const e = thrown(coast(3)), on = { ...wayTo(e, -900, 0, -500, 0) }, aside = { ...wayTo(e, -900, 0, -500, 700) };
  assert.ok(Math.abs(on.r - 1400) < 60, `${on.r}`); assert.ok(on.x < -0.95 && on.k > 0.3 && on.k <= 0.5, `${on.k}`);
  assert.ok(Math.abs(aside.r - Math.hypot(1400, 700)) < 80, `${aside.r}`); assert.ok(aside.z > 0.3, 'it goes on to the side it was going');
  const beach = thrown(coast(0.2)); assert.ok(!beach || wayTo(beach, -900, 0, -500, 0).k < 0.06);
});
test('the wave that comes back rocks a boat but does no harm', () => {
  const run = (terrain) => {
    const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain, random: () => 0.5 }); g.time = 1; g.traffic = []; const s = g.subs.get('a'); Object.assign(s, { x: -150, z: 0, y: -10, orderY: -10, v: 0, thr: 1, hdg: 0 }); Object.assign(g.subs.get('b'), { x: 0, z: 2000 });
    g.tides.push({ x: -260, z: 0, age: 0, by: 'b', hit: new Set() }); let hits = 0, far = 0; g.strike = () => hits++; const w = g.tides[0];
    for (let i = 0; i < TICK_RATE * 16; i++) { g.meet(); w.age += 1 / TICK_RATE; g.ride(s, w, 1 / TICK_RATE); far = Math.max(far, s.x); if (w.back) g.ride(s, w.back, 1 / TICK_RATE); } return { hits, back: far - s.x, thrown: !!w.back };
  };
  const cliff = run(coast(3)); assert.ok(cliff.thrown); assert.equal(cliff.hits, 1, 'only the wave itself harms it'); assert.ok(cliff.back > 2, `${cliff.back}`);
});
test('what all blasts share is ready beforehand, so the first one does not hold up a frame', () => {
  let asked = 0; const map = { data: {}, heightAt: (x, z) => { asked++; return island.heightAt(x, z); } }; readyCoast(map); assert.ok(asked > 0); asked = 0;
  const f = waveField(map, -1000, 0); f.step(); echoField(map, f, -1000, 0); assert.equal(asked, 0);
});
