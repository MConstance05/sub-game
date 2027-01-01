// The insides of the weapon tubes, with enough corners to bend (src/view/silo.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { tubeShape, coverShape, lidShape } from '../src/view/silo.js';
import { refined } from '../src/view/refine.js';

const most = (x, y) => (y > 7 ? 4 : y > 2.5 ? 0.75 : 1.5);
test('a tube that can bend is the same whether it is worked out for its place or moved there, and the work is shared', () => {
  const all = [...[0, 1, 5, 15].map((n) => tubeShape('n', n)), ...[0, 1, 11].map((n) => tubeShape('c', n)), ...[0, 1, 2, 7].map((n) => tubeShape('s', n)), ...[0, 5].map((n) => tubeShape('a', n)), tubeShape('b', 0), coverShape(3), lidShape('n', 2), lidShape('s', 3)];
  for (const g of all) {
    const own = refined(g, most), moved = g.userData.supple(most); assert.deepEqual(moved.index.array, own.index.array);
    for (const k of ['position', 'normal', 'color', '_paint']) { const a = own.attributes[k].array, b = moved.attributes[k].array; assert.equal(b.length, a.length); let worst = 0; for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i] - b[i])); assert.ok(worst < 2e-5, `${k} differs by ${worst}`); }
  }
  const [a, b] = [0, 1].map((n) => tubeShape('n', n).userData.supple(most)); assert.equal(a.index, b.index); assert.equal(a.attributes.color, b.attributes.color);
});
