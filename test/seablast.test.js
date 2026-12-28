import test from 'node:test';
import assert from 'node:assert/strict';
import { blastGlow, bubbleSize, bubbleLift, hazeSpan } from '../src/view/seablast.js';

test('the bubble of a torpedo swells, is squeezed and swells again without a jump', () => {
  let was = bubbleSize(0); for (let t = 0; t < 2; t += 0.005) { const r = bubbleSize(t); assert.ok(r > 0 && r <= 1.001 && Math.abs(r - was) < 0.04, `at ${t}`); was = r; }
  assert.ok(bubbleSize(0.26) > 0.99); assert.ok(bubbleSize(0.72) < 0.5); assert.ok(bubbleSize(1.4) > 0.6);
});
test('its light is brightest at once, flares as the bubble is squeezed, and is gone after three seconds', () => {
  assert.ok(blastGlow(0) > 1.2); assert.ok(blastGlow(0.72) > blastGlow(0.5)); assert.ok(blastGlow(3) < 0.01);
});
test('what is left of it only rises: neither the bubble nor the haze ever grows downwards once it has been squeezed', () => {
  const low = (t) => bubbleLift(t) - bubbleSize(t); for (let t = 0.27; t < 1.9; t += 0.01) assert.ok(low(t + 0.01) >= low(t) - 1e-9, `bubble at ${t}`);
  for (let t = 0; t < 4.2; t += 0.05) { const a = hazeSpan(t), b = hazeSpan(t + 0.05); assert.ok(b[0] > a[0] && b[1] > a[1] && a[1] > a[0], `haze at ${t}`); }
});
