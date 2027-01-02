// Rooms seen from the sea come to the graphics card bit by bit (src/dev/aboard/ready.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeReady } from '../src/dev/aboard/ready.js';

const room = (log, id, steps = 4) => ({ fresh: true, room: { stale: true, hand() { log.push(`hand ${id}`); return --steps <= 0; }, mirror(_, slow) { assert.equal(slow, true); log.push(`side ${id}`); this.side = (this.side ?? 0) + 1; if (this.side < 6) return false; this.side = 0; this.stale = false; return true; } } });
test('one step in each picture, drawn once it is handed over, and quiet when all is done', () => {
  const log = [], asked = [], made = new Map([['a', room(log, 'a')], ['b', room(log, 'b')]]), seen = []; let quiet = 0;
  for (let i = 0; i < 40; i++) { const n = log.length, out = makeReady(made, ['a', 'b', 'c'], (id) => asked.push(id), null); assert.ok(log.length - n <= 1, 'never two in one picture'); if (log.length === n) quiet++; seen.push([...out].join('')); }
  assert.equal(seen[2], ''); assert.equal(seen[3], 'a'); assert.equal(seen.at(-1), 'ab'); assert.ok(asked.every((id) => id === 'c')); assert.equal(log.length, 4 + 6 + 4 + 6); assert.equal(quiet, 20);
  made.get('a').room.stale = true; assert.deepEqual([...makeReady(made, ['a', 'b'], () => {}, null)], ['a', 'b'], 'a change of light does not hide it'); assert.equal(log.at(-1), 'side a');
});
