// The screens of the outside cameras (aboard/cameras.js): on a slow computer they must not be drawn in every picture
import test from 'node:test'; import assert from 'node:assert/strict'; import { spare, waits } from '../src/dev/aboard/cameras.js';

test('at 60 pictures a second nothing is held back, at 20 two of three pictures are without a screen', () => {
  assert.equal(spare(1 / 60), 1); assert.equal(spare(1 / 144), 1); assert.equal(spare(1 / 40), 2); assert.equal(spare(1 / 20), 3); assert.equal(waits(1, 1, 1, 0), Infinity);
});
