import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { ROCKETS } from '../src/sim/constants.js';

function match(depth = 0, over = {}) {
  const g = new Game({ players: [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Bo' }], terrain: { ...terrain, heightAt: () => -400 } }); g.time = 5;
  const a = g.subs.get('a'), b = g.subs.get('b');
  Object.assign(a, { x: 0, z: 0, y: -depth, orderY: -depth, hdg: 0, v: 0, thr: 1 }); Object.assign(b, { x: 700, z: 0, y: -60, orderY: -60, hdg: 0, v: 0, thr: 1, ...over });
  return { g, a, b };
}
import { buildTerrain } from '../src/sim/terrain.js';
const terrain = buildTerrain();
const run = (g, s, each = () => {}) => { const ev = []; for (let i = 0; i < s * 30; i++) { g.tick(1 / 30); ev.push(...g.takeEvents().map((e) => e.ev)); each(); } return ev; };

test('twelve canisters go up from the surface, sink and explode no deeper than 100 m', () => {
  const { g, a } = match(3); let most = 0;
  g.action('a', { a: 'rockets', x: 0, z: -900 });
  const ev = run(g, 45, () => { most = Math.max(most, g.rockets.length); }), booms = ev.filter((e) => e.e === 'boom' && e.k === 'rocket');
  assert.equal(ev.filter((e) => e.e === 'rocket').length, 12); assert.equal(booms.length, 12); assert.ok(most > 3);
  for (const e of booms) { assert.ok(e.y >= -100.5 && e.y < -15, `${e.y}`); assert.ok(Math.hypot(e.x, e.z + 900) < 125); }
  assert.equal(a.salvos, ROCKETS.salvos - 1); assert.equal(a.pod, null); assert.ok(a.podCd > 0); assert.ok(g.snapshotFor('a').me.pdc > 0);
});
test('the pod does nothing under water, out of range, or while it reloads', () => {
  for (const [depth, z] of [[7, -900], [3, -100], [3, -1600]]) { const { g, a } = match(depth); g.action('a', { a: 'rockets', x: 0, z }); assert.equal(a.pod, null); }
  const { g, a } = match(3); a.podCd = 5; g.action('a', { a: 'rockets', x: 0, z: -900 }); assert.equal(a.pod, null);
});
test('diving folds the pod away and keeps the canisters', () => {
  const { g, a } = match(3); g.action('a', { a: 'rockets', x: 0, z: -900 }); run(g, 2); assert.ok(a.pod);
  a.y = a.orderY = -30; run(g, 8); assert.equal(a.pod, null); assert.equal(a.salvos, ROCKETS.salvos); assert.equal(a.podCd, 0);
});
test('the box only turns once it is all the way up, and is level and straight before it goes down', () => {
  const { g, a } = match(3); g.action('a', { a: 'rockets', x: 900, z: 0 });
  run(g, 30, () => { if (a.pod && a.pod.lift < 1) assert.ok(a.pod.yaw === 0 && a.pod.el === 0); if (a.pod && a.pod.lift > 0) assert.ok(a.pod.open > 0.69); });
});
test('a salvo hurts a submarine under it, and one deep below is safe', () => {
  for (const [y, hurt] of [[-60, true], [-170, false]]) {
    const { g, b } = match(3, { y, orderY: y }); g.action('a', { a: 'rockets', x: 700, z: 0 }); run(g, 45); assert.equal(b.hull < 100, hurt, `${y} ${b.hull}`);
  }
});
