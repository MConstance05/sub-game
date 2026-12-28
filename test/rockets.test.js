import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { workPod } from '../src/sim/rockets.js';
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
  const { g, a } = match(3); g.action('a', { a: 'rockets', x: 0, z: -900 }); run(g, 1); assert.ok(a.pod);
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
test('locked on, the launcher aims ahead of a moving target, also once it has lost sight of it, and ahead of a ship', () => {
  const volley = (over, see = () => 2, lock = 'b') => {
    const { g, a, b } = match(3, over), real = g.contact.bind(g); g.contact = (x, y) => (x === 'a' && y === 'b' ? { ...real(x, y), level: see(g) } : real(x, y)); b.hull = 1000;
    g.action('a', { a: 'rockets', x: b.x, z: b.z, depth: -b.y, lock }); run(g, 40, () => { b.v = over.v; }); return { g, a, lost: 1000 - b.hull };
  };
  for (const hdg of [0, 1.6, 3.1]) assert.ok(volley({ v: 16, thr: 5, hdg }).lost > 45, `at full speed on course ${hdg}`);
  assert.ok(volley({ v: 16, thr: 5 }, (g) => (g.time < 7 ? 2 : 0)).lost > 45, 'by its last known course');
  assert.ok(volley({ v: 16, thr: 5 }, () => 0).lost < 10, 'never seen, so it goes where it was told');
  const { g, a } = match(3), q = { id: 900, x: 800, z: 0, hdg: 0, v: 6.5, known: new Set(['a']) }; g.shipNamed = (s, n) => (n === 'f900' ? q : null);
  g.action('a', { a: 'rockets', x: 800, z: 0, lock: 'f900' }); for (let i = 0; i < 30 * 4; i++) workPod(g, a, 1 / 30); assert.ok(a.pod.z < -40 && Math.abs(a.pod.x - 800) < 5, `aims at ${a.pod.x}, ${a.pod.z}`);
});

const raised = (over) => { const m = match(3, over); m.g.action('a', { a: 'rockets', hold: true }); run(m.g, 4); return m; }, shots = (ev) => ev.filter((e) => e.e === 'rocket').length, me = (g) => g.snapshotFor('a').me;
test('raised without an aim it comes up and waits, for as long as it takes, and never fires by itself', () => {
  const { g, a } = raised({ x: 300, y: -10, orderY: -10 }); const ev = run(g, 60); assert.equal(shots(ev), 0); assert.equal(a.pod.lift, 1); assert.ok(a.pod.el > 0.5); assert.equal(me(g).ph, 1); assert.equal(a.salvos, ROCKETS.salvos);
  g.action('a', { a: 'rockets', hold: true }); run(g, 4); assert.equal(a.pod, null); assert.equal(a.salvos, ROCKETS.salvos); assert.equal(me(g).ph, undefined);
  g.action('a', { a: 'rockets', hold: true }); run(g, 4); a.y = a.orderY = -30; run(g, 6); assert.equal(a.pod, null, 'diving folds it away');
  const deep = match(9); deep.g.action('a', { a: 'rockets', hold: true }); assert.equal(deep.a.pod, null, 'only on the surface');
});
test('from the raised launcher the canisters leave sooner, whichever way they go', () => {
  const first = (m, x, z) => { m.g.action('a', { a: 'rockets', x, z }); let n = 0; while (n < 300 && !shots(run(m.g, 1 / 30))) n++; return n / 30; };
  for (const [x, z] of [[0, -900], [900, 0], [0, 900]]) { const slow = first(match(3), x, z), fast = first(raised(), x, z); assert.ok(slow - fast > 1.5, `${slow} ${fast}`); assert.ok(fast < 1.2); }
});
test('it stays up with the second twelve, then goes down to be filled', () => {
  const { g, a } = raised(); g.action('a', { a: 'rockets', x: 900, z: 0 }); assert.equal(shots(run(g, 8)), 12); assert.equal(a.pod.stage, 'up'); assert.deepEqual([me(g).ph, me(g).pd[4]], [1, 12]); assert.equal(a.salvos, ROCKETS.salvos - 1);
  g.action('a', { a: 'rockets', x: 900, z: 0 }); assert.equal(shots(run(g, 3)), 0, 'not before it is loaded'); run(g, ROCKETS.reload); assert.equal(a.pod.stage, 'up');
  g.action('a', { a: 'rockets', x: 900, z: 0 }); let most = 0; const ev = run(g, 8, () => { if (a.pod) { most = Math.max(most, me(g).pd[4]); if (most === 24) assert.equal(me(g).pd[4], 24, 'its tubes stay empty until it is down'); } }); assert.equal(shots(ev), 12); assert.equal(most, 24); assert.equal(a.pod, null);
});
test('a second order before they fly calls them off, and a raised launcher stays up', () => {
  const { g, a } = raised(); g.action('a', { a: 'rockets', x: 0, z: 900 }); run(g, 0.3); assert.equal(me(g).ph, 2); g.action('a', { a: 'rockets' }); assert.equal(shots(run(g, 5)), 0); assert.equal(me(g).ph, 1); assert.equal(a.salvos, ROCKETS.salvos);
  const m = match(3); m.g.action('a', { a: 'rockets', x: 0, z: 900 }); run(m.g, 0.5); m.g.action('a', { a: 'rockets' }); run(m.g, 5); assert.equal(m.a.pod, null); assert.equal(m.a.salvos, ROCKETS.salvos);
});
test('with canisters raised, missiles and a strike plan leave, and it still waits', () => {
  const { g, a } = raised(), was = [a.missiles, a.icbms]; g.action('a', { a: 'missile', x: 0, z: -1200, depth: 20 }); run(g, 3); g.action('a', { a: 'plan', shots: [{ k: 'm', x: 0, z: -1200 }, { k: 'n', x: 1500, z: 0 }] }); assert.ok(a.plan && a.bay); run(g, 45, () => { a.hull = 100; });
  assert.deepEqual([a.missiles, a.icbms], [was[0] - 2, was[1] - 1]); assert.equal(me(g).ph, 1);
});
