import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, PRACTICE } from '../src/sim/constants.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { Game } from '../src/sim/game.js';
import { BOTS } from '../src/sim/rules.js';
import { nextGoal } from '../src/sim/search.js';

const terrain = buildTerrain(), seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
function match(map) {
  terrain.use(map); const g = new Game({ players: [{ id: 'a' }], terrain, random: seeded(4242), targets: BOTS.slice(0, 3).map(([name, color, distance], i) => ({ id: `e${i}`, name, color, distance, captain: 'hunter' })) });
  return [g, [...g.subs.values()].filter((s) => s.target), g.subs.get('a')];
}
const places = (g, crew) => { crew.forEach((s) => nextGoal(g, s)); g.time = 400; g.random = seeded(99); return crew.map((s) => ({ ...nextGoal(g, s) })); };

test('enemies on one side search different places, set out one after the other and do not know where the player is', () => {
  const [g, crew, me] = match('large'), [h, other, you] = match('large'); Object.assign(you, { x: -me.x, z: -me.z });
  const a = places(g, crew); assert.deepEqual(a, places(h, other), 'the same wherever the player is');
  for (const q of a) { assert.ok(Math.hypot(q.x, q.z) < WORLD.battleRadius); for (const o of a) if (o !== q) assert.ok(Math.hypot(o.x - q.x, o.z - q.z) > 300); }
  const outs = crew.map((s) => s.setOut); assert.ok(outs[0] < outs[1] && outs[1] < outs[2]);
});
test('only one of them goes to look where they last heard the player', () => {
  const [g, crew, me] = match('large'); places(g, crew);
  for (const s of crew) g.contact(s.id, me.id).heard = { x: 500, y: -60, z: 700, at: g.time - 5 };
  assert.deepEqual(crew.map((s) => nextGoal(g, s)).filter((q) => q.x === 500 && q.z === 700).length, 1);
  crew[0].goal = null; g.time += PRACTICE.search.remember; g.contact(crew[0].id, me.id).heard.at = g.time - PRACTICE.search.remember - 1; crew[0].looked = -1e9;
  assert.ok(nextGoal(g, crew[0]).x !== 500, 'too long ago');
});
test('on the smallest map they do not search', () => {
  const [g, crew] = match('small'); for (let i = 0; i < 30 * 60; i++) g.tick(1 / 30); for (const s of crew) assert.equal(s.goal, undefined);
});
