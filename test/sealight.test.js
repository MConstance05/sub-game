// The light under water (view/sealight.js): the sun is bent as it goes in, and its red goes first
import test from 'node:test';
import assert from 'node:assert/strict';
import { shared, SUN } from '../src/view/water.js';
import { WATER, WIDE, REACH } from '../src/view/sealightshader.js';
import { bendSun } from '../src/view/sealight.js';

test('the sun under water stands higher than above it, on the same side, by the law of Snell', () => {
  const was = SUN.clone();
  for (const up of [0.05, 0.3, 0.7, 0.99]) {
    const flat = Math.sqrt(1 - up * up); SUN.set(flat * 0.6, up, flat * 0.8); bendSun(); const b = shared.uBent.value;
    assert.ok(Math.abs(b.length() - 1) < 1e-6); assert.ok(b.y >= up); assert.ok(Math.abs(Math.hypot(b.x, b.z) * WATER.index - flat) < 1e-6); assert.ok(Math.abs(b.x * 0.8 - b.z * 0.6) < 1e-6);
    assert.ok(b.y > 0.66); // however low the sun, never lower than this
  }
  SUN.copy(was); bendSun();
});
test('water takes red before green before blue, and the depths of the pictures go down', () => {
  const [r, g, b] = WATER.absorb; assert.ok(r > g && g > b && b >= 0);
  for (const list of [WIDE, REACH]) for (let i = 1; i < list.length; i++) assert.ok(list[i] > list[i - 1]);
});
