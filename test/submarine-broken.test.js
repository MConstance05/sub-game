// Which rooms of a broken or lost boat are drawn for somebody in the sea (src/dev/damage/broken.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/dev/aboard/sailnext.js';
import { B, roomsOf, stretches } from '../src/dev/damage/broken.js';
const at = (x, y, z) => ({ x, y, z });
test('a half shows the rooms at its open end, from the side that looks into it, and only from close by', () => {
  const fore = roomsOf([-99, 20], [], at(5, 2, 60)); assert.ok(fore.includes('reactor') && fore.includes('silos.1') && !fore.includes('control') && !fore.includes('engine'), `${fore}`);
  assert.deepEqual(roomsOf([-99, 20], [], at(40, 2, -20)), [], 'beside it'); assert.deepEqual(roomsOf([-99, 20], [], at(0, 0, 20 + B.near + 5)), []); const aft = roomsOf([20, 99], [], at(0, 3, -10)); assert.ok(aft.includes('reactor') && aft.includes('auxiliary.1') && !aft.includes('control') && !aft.includes('engine'), `${aft}`);
});
test('a whole boat shows only what lies behind its holes', () => {
  assert.deepEqual(roomsOf([-99, 99], [], at(20, 0, 0)), []); const h = [{ z: -17, a: 1.2, area: 1 }]; assert.deepEqual(roomsOf([-99, 99], h, at(20, 2, -17)), ['control', 'mess'], 'between two decks'); assert.deepEqual(roomsOf([-99, 99], h, at(-20, 2, -17)), [], 'from the other side');
});
test('of a piece only what belongs to it is drawn, and on slower computers only what one can look into', () => {
  assert.deepEqual(stretches([-99, 20], [], undefined), [[-102, 23, true]]); assert.deepEqual(stretches([-2, 99], [], 6), [[-5, 4], [93, 102]]); assert.deepEqual(stretches([-99, 99], [{ z: -17 }], 6), [[-23, -11]]);
});
