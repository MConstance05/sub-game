import test from 'node:test';
import assert from 'node:assert/strict';
import { loading, createMoves, ROWS, SIDES } from '../src/dev/aboard/moves.js';
import { TORPEDO } from '../src/sim/constants.js';

test('a torpedo only goes into an open tube, and the door only shuts behind it', () => {
  for (let p = 0; p <= 1; p += 0.005) { const q = loading(p); if (q.ahead > 0.01 && !q.home) { assert.ok(q.door > 0.99, `door at ${p}`); assert.ok(q.strap && q.aside > 0.99); } if (q.door > 0.01) assert.ok(q.ring > 0.99, `ring at ${p}`); if (q.home) assert.equal(q.ahead, 1); }
  const end = loading(1); assert.deepEqual([end.ring, end.door, end.back], [0, 0, 1]);
});

test('a reload in the match takes one torpedo from the right rack, and the rack is full again after the last', () => {
  const at = new Map(), room = { movers: new Map(), move: (id, by, along, to, gone) => at.set(id, { by, to, gone }) }, state = { me: { tubes: [0, 0, 0, 0], v: 5 } }, moves = createMoves({ room: () => room, see: new Map([['torpedo.3', 1]]) }, state);
  const fire = (i) => { for (let left = TORPEDO.reload; left >= 0; left -= 0.25) { state.me.tubes[i] = Math.max(0, left); moves.step(0.25); } state.me.tubes[i] = 0; for (let k = 0; k < 10; k++) moves.step(0.25); };
  fire(0); assert.equal(at.get(`torpedo.${SIDES[0]}.${ROWS[0][0]}`).gone, true); assert.equal(at.get(`torpedo.${SIDES[0]}.${ROWS[0][1]}`).gone, false); assert.equal(at.get('torpedo.star.1').gone, false); assert.equal(at.get('tube.0.door').by, 0);
  fire(0); fire(0); for (const k of ROWS[0]) assert.equal(at.get(`torpedo.port.${k}`).gone, false);
});
