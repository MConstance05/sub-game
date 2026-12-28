import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { PODS, SKYPOD } from '../src/sim/constants.js';
import { incoming, mouthOf } from '../src/sim/skypod.js';
import { CELLAT, MOUNTS, TUBEAT } from '../src/sim/ports.js';
import { buildTerrain } from '../src/sim/terrain.js';

const terrain = buildTerrain(), NAMES = ['podair', 'podshield', 'podgun'];
function match(k = 0, depth = 3) {
  const g = new Game({ players: [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Bo' }], terrain: { ...terrain, heightAt: () => -400, lineBlocked: () => false } }); g.time = 5;
  const a = g.subs.get('a'), b = g.subs.get('b');
  Object.assign(a, { x: 0, z: 0, y: -depth, orderY: -depth, hdg: 0, v: 0, thr: 1, podLoad: k }); Object.assign(b, { x: 2600, z: 0, y: -60, orderY: -60, v: 0, thr: 1 }); return { g, a, b };
}
const run = (g, s, each = () => {}) => { const ev = []; for (let i = 0; i < s * 30; i++) { g.tick(1 / 30); ev.push(...g.takeEvents().map((e) => e.ev)); each(); } return ev; };
const cruise = (g, b) => { b.y = b.orderY = -20; b.missiles = 9; b.missileCd = 0; g.fireMissile(b, { x: 0, z: 0, depth: 2, lock: 'a' }); }; // a real one, launched by the other boat

test('changing the load takes time, and can be taken back while it is fresh', () => {
  const { g, a } = match(); g.action('a', { a: 'podLoad' }); assert.equal(PODS[a.podLoad], 'podair'); assert.equal(a.podIn, SKYPOD.swap);
  g.action('a', { a: 'rockets' }); assert.equal(a.pod, null, 'not while it is loading');
  g.action('a', { a: 'podLoad', k: 0 }); assert.equal(a.podLoad, 0); assert.equal(a.podIn, 0, 'nothing was unloaded yet');
  g.action('a', { a: 'podLoad', k: 2 }); run(g, SKYPOD.swap + 1); assert.equal(a.podIn, 0); assert.equal(g.snapshotFor('a').me.lo, 2);
  g.action('a', { a: 'rockets' }); assert.ok(a.pod); g.action('a', { a: 'podLoad', k: 1 }); assert.equal(a.podLoad, 2, 'not while it is up');
});
test('raised, each load stays up and looks round without firing, until it is called back or the boat dives', () => {
  NAMES.forEach((name, i) => {
    const { g, a } = match(i + 1), seen = new Set(); g.action('a', { a: 'rockets' }); const ev = run(g, 25, () => a.pod && seen.add(Math.round(a.pod.yaw * 2)));
    assert.equal(a.pod?.stage, 'up', name); assert.ok(seen.size > 4, `${name} looks round`); assert.ok(!ev.some((e) => e.e === 'podShot' || e.e === 'podGun')); assert.equal(a.podLeft[i + 1], SKYPOD[name].count);
    if (i) g.action('a', { a: 'rockets' }); else a.y = a.orderY = -30; run(g, 8); assert.equal(a.pod, null, `${name} is folded away`);
  });
  const { g, a } = match(1, 12); g.action('a', { a: 'rockets' }); assert.equal(a.pod, null, 'only on the surface');
});
test('missile defence and the gun shoot down cruise missiles by themselves, and anti-air leaves them alone', () => {
  const stops = [1, 2, 3].map((k) => { let n = 0; for (let i = 0; i < 12; i++) { const { g, a, b } = match(k); a.hull = 1e5; g.action('a', { a: 'rockets' }); run(g, 3); cruise(g, b); n += run(g, 40).some((e) => e.e === 'antiHit'); assert.ok(k === 1 || a.podLeft[k] < SKYPOD[NAMES[k - 1]].count); } return n; });
  assert.equal(stops[0], 0); assert.ok(stops[1] >= 7, `${stops}`); assert.ok(stops[2] >= 1, `${stops}`);
});
test('none of them goes for an SLBM or for a missile of a friend', () => {
  const { g, a, b } = match(2); cruise(g, b); assert.equal(g.missiles.length, 1); Object.assign(g.missiles[0], { x: 700, y: 30, z: 0, phase: 1 }); assert.equal(incoming(g, a, SKYPOD.podshield).length, 1);
  g.missiles[0].big = true; assert.equal(incoming(g, a, SKYPOD.podshield).length, 0); g.missiles[0].big = false; g.missiles[0].owner = 'a'; assert.equal(incoming(g, a, SKYPOD.podshield).length, 0);
});
test('missiles leave where the model has its cells', () => {
  assert.equal(CELLAT.length, SKYPOD.podshield.count); assert.equal(TUBEAT.length >= SKYPOD.podair.count, true);
  const s = { x: 0, y: 0, z: 0, hdg: 0 }, m = mouthOf(s, { yaw: 0, el: 0 }, 'podshield', CELLAT[0]), L = MOUNTS.podshield; assert.ok(Math.abs(m.z - (L.z - L.reach)) < 0.01); assert.ok(Math.abs(m.y - (L.up + CELLAT[0][1])) < 0.01); assert.ok(Math.abs(m.x - CELLAT[0][0]) < 0.01);
});
test('a load that is switched off cannot be chosen', () => {
  const { g, a } = match(); g.allowed = (k) => k !== 'podair' && k !== 'podgun'; g.action('a', { a: 'podLoad' }); assert.equal(PODS[a.podLoad], 'podshield'); g.action('a', { a: 'podLoad', k: 3 }); assert.equal(PODS[a.podLoad], 'podshield');
});
