// Who is torn from their sleep: those whose own compartment is in danger, and not those elsewhere
import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTeams } from '../src/dev/aboard/crew/teams.js';

const teams = () => createTeams({ places: () => [], decks: [] });
test('a hole, water or a machine torn apart threatens its own compartment only', () => {
  const t = teams(); assert.deepEqual([...t.threats({}, 0.25).keys()], []); assert.deepEqual([...t.threats({ dm: { h: [[1, 'cruise', -31, 1.2, 0.3, 1, 'b']] } }, 0.25).keys()], ['cruise']); assert.deepEqual([...teams().threats({ dm: { w: { command: 0.01 } } }, 0.25).keys()], ['command']);
  const m = teams(), me = { dm: { p: { 'desk.sonar': 3 } } }; assert.equal(m.threats(me, 0.25).size, 1); for (let i = 0; i < 480; i++) m.threats(me, 0.25); assert.equal(m.threats(me, 0.25).size, 0, 'the smoke is gone after a while');
});
test('water next door counts once the door between stands open', () => {
  const w = { cruise: 0.3 }; assert.ok(!teams().threats({ dm: { w } }, 0.25).has('torpedo')); assert.ok(teams().threats({ dm: { w, d: { 'door.torpedo-cruise': 2 } } }, 0.25).has('torpedo'));
});
test('a compartment is safe again only after a quiet while', () => {
  const t = teams(); t.threats({ dm: { w: { command: 0.1 } } }, 0.25); for (let i = 0; i < 40; i++) t.threats({ dm: {} }, 0.25); assert.ok(t.threats({ dm: {} }, 0.25).has('command')); for (let i = 0; i < 80; i++) t.threats({ dm: {} }, 0.25); assert.ok(!t.threats({ dm: {} }, 0.25).has('command'));
});
test('what one part of the crew remembers of a person is not overwritten by another: p.backs is that of somebody who fell (crew.js), and the picture stood still when it was a number', () => {
  const dir = new URL('../src/dev/aboard/', import.meta.url); for (const f of fs.readdirSync(new URL('crew/', dir)).filter((n) => n.endsWith('.js'))) assert.doesNotMatch(fs.readFileSync(new URL(`crew/${f}`, dir), 'utf8'), /\bp\.backs = /, f);
});
