import test from 'node:test';
import assert from 'node:assert/strict';
import { blastGlow, bubbleSize } from '../src/view/seablast.js';

test('the bubble of a torpedo swells, is squeezed and swells again without a jump', () => {
  let was = bubbleSize(0); for (let t = 0; t < 2; t += 0.005) { const r = bubbleSize(t); assert.ok(r > 0 && r <= 1.001 && Math.abs(r - was) < 0.04, `at ${t}`); was = r; }
  assert.ok(bubbleSize(0.26) > 0.99); assert.ok(bubbleSize(0.72) < 0.5); assert.ok(bubbleSize(1.4) > 0.9);
});
test('its light is brightest at once, flares as the bubble is squeezed, and is gone after three seconds', () => {
  assert.ok(blastGlow(0) > 1.2); assert.ok(blastGlow(0.72) > blastGlow(0.5)); assert.ok(blastGlow(3) < 0.01);
});
