import { test } from 'node:test'; import assert from 'node:assert/strict';
import { meets, windowOf } from '../src/dev/aboard/mirrors.js';
const glass = (x0, x1) => ({ n: [0, 0, 1], p: [[x0, 1, 0], [x1, 1, 0], [x1, 2, 0], [x0, 2, 0]] });

test('the eye behind the glass lies as far behind it as the eye before it, and looks out through the glass', () => {
  const w = windowOf([0.5, 1.5, 2], [glass(-0.5, 0.5)]); assert.deepEqual(w.at, [0.5, 1.5, -2]); assert.equal(w.d, 2);
  const along = (c) => { const v = c.map((q, i) => q - w.at[i]); return [w.side, w.up].map((a) => a.reduce((s, q, i) => s + q * v[i], 0)); };
  for (const c of glass(-0.5, 0.5).p) { const [a, b] = along(c); assert.ok(a > w.r[0] - 1e-9 && a < w.r[1] + 1e-9 && b > w.r[2] - 1e-9 && b < w.r[3] + 1e-9); } assert.ok(Math.abs(w.r[1] - w.r[0] - 1) < 1e-9 && Math.abs(w.r[3] - w.r[2] - 1) < 1e-9);
});
test('mirrors in one plane share one window', () => { const w = windowOf([0, 1.5, 1], [glass(-0.5, 0), glass(0.2, 0.7)]); assert.ok(Math.abs(w.r[1] - w.r[0] - 1.2) < 1e-9); });
test('a wall between eye and glass hides it, one beside the line does not', () => {
  assert.ok(meets([0, 1, 2], [0, 1, 0], [0, 1, 1, 1, 2, 0.1])); assert.ok(!meets([0, 1, 2], [0, 1, 0], [2, 1, 1, 1, 2, 0.1])); assert.ok(!meets([0, 1, 2], [0, 1, 0], [0, 1, -1, 1, 2, 0.1]));
});
