import test from 'node:test';
import assert from 'node:assert/strict';
import { slide, loose } from '../src/view/deckslide.js';
import { comers } from '../src/view/gunwatch.js';
import { airOver } from '../src/view/flags.js';
import { onDeck } from '../src/sim/carrierplan.js';

const down = (roll) => [Math.sin(roll), -Math.cos(roll), 0]; // the way down on a deck that leans to starboard

test('what stands on deck holds on a level ship, and slides off one that leans over', () => {
  const list = [loose({}, 24, 20, 0, 2, 5, () => 0.5), loose({}, 0, -60, 0, 0, 1.6, () => 0.5), loose({}, -20, 60, 0, 0, 1.6, () => 0.9)], at = list.map((o) => [o.x, o.z]);
  for (let i = 0; i < 300; i++) assert.equal(slide(list, down(0.05), 1 / 30).length, 0); assert.deepEqual(list.map((o) => [o.x, o.z]), at);
  const off = new Set(); for (let i = 0; i < 1800 && off.size < 3; i++) for (const o of slide(list.filter((e) => !off.has(e)), down(0.45), 1 / 30)) { assert.ok(!onDeck(o.x, o.z)); assert.ok(o.x > 0, 'over the low side'); off.add(o); }
  assert.equal(off.size, 3);
});

test('guns turn to a missile on its way in, and not to one that leaves or passes far off', () => {
  const S = { seen: new Map() }, ship = [{ x: 0, z: 0 }]; let seen; const fly = (t) => [{ i: 1, x: 1200 - 250 * t, y: 60, z: 20 }, { i: 2, x: -400 - 250 * t, y: 60, z: 0 }, { i: 3, x: 1200 - 250 * t, y: 60, z: 900 }];
  for (let i = 0; i < 30; i++) seen = comers(S, fly(i / 30), ship, 1 / 30); assert.deepEqual(seen[0].map((e) => e.m.i), [1]);
});

test('flags stream aft on a fast ship, whichever way it heads', () => {
  for (const h of [0, 1, 2.5, -2]) { const a = airOver(h, 40); assert.ok(Math.abs(a.to) < 0.25, `${a.to}`); assert.ok(a.speed > 30); }
});
