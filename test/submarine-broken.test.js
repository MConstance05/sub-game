// Which rooms of a broken or lost boat are drawn for somebody in the sea (src/dev/damage/broken.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/dev/aboard/sailnext.js';
import { B, roomsOf } from '../src/dev/damage/broken.js';
const at = (x, y, z) => ({ x, y, z });
test('a half shows the rooms at its open end, from the side that looks into it, and only from close by', () => {
  const fore = roomsOf([-99, 20], [], at(5, 2, 60)); assert.ok(fore.includes('reactor') && fore.includes('silos.1') && !fore.includes('control') && !fore.includes('engine'), `${fore}`);
  assert.deepEqual(roomsOf([-99, 20], [], at(40, 2, -20)), [], 'beside it'); assert.deepEqual(roomsOf([-99, 20], [], at(0, 0, 20 + B.near + 5)), []); const aft = roomsOf([20, 99], [], at(0, 3, -10)); assert.ok(aft.includes('reactor') && aft.includes('auxiliary.1') && !aft.includes('control') && !aft.includes('engine'), `${aft}`);
});
test('a whole boat shows only what lies behind its holes', () => {
  assert.deepEqual(roomsOf([-99, 99], [], at(20, 0, 0)), []); const h = [{ z: -17, a: 1.2, area: 1 }]; assert.deepEqual(roomsOf([-99, 99], h, at(20, 2, -17)), ['control', 'mess'], 'between two decks'); assert.deepEqual(roomsOf([-99, 99], h, at(-20, 2, -17)), [], 'from the other side');
});
test('what floats out of a broken boat rises and stays at the surface for a while, the rest lies on the sea floor', async () => {
  const { driftPiece, ESC } = await import('../src/dev/damage/escape.js'), go = (kind, s) => { const b = { kind, x: 0, y: -60, z: 0, vx: 1, vy: 0, vz: 0, k: 1, s: 1, a: 0, t: 0 }; let on = true; for (let i = 0; i < s * 30 && on; i++) on = driftPiece(b, 1 / 30, () => -100, () => 0.3); return { b, on }; };
  const up = go(0, 90); assert.ok(up.on && Math.abs(up.b.y - 0.24) < 0.01); assert.equal(go(0, 75 + ESC.floats + 20).on, false); const down = go(5, 60); assert.ok(down.on && down.b.lies && down.b.y < -99.8);
});
