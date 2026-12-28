import test from 'node:test';
import assert from 'node:assert/strict';
import { reading, spread } from '../src/ui/depthmeter.js';

test('names beside the depth meter keep their distance and stay on it', () => {
  for (const at of [[20, 28, 45, 110], [300, 305, 310, 318], [16, 17, 18, 19, 318, 319, 320]]) {
    const ys = spread(at.map((q) => ({ at: q })), 15, 12, 328).map((n) => n.y);
    ys.forEach((y, i) => { assert.ok(y >= 11.99 && y <= 328.01, `${y}`); if (i) assert.ok(y - ys[i - 1] >= 14.99, `${ys}`); });
  }
  assert.deepEqual(spread([{ at: 100 }, { at: 50 }], 15, 12, 328).map((n) => n.y), [50, 100]); // nothing is moved without need
});

test('the depth meter reads depth, target, floor and limit in whole metres', () => {
  assert.deepEqual(reading({ y: -60.4, oy: -118.4, cr: 200 }, 315.3), { depth: 60, target: 118, floor: 315, limit: 200 });
  assert.equal(reading({ y: -3, oy: -3 }, -40).floor, 0); // over land
});
