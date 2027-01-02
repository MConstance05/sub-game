// The hull of the new submarine as tools/boat/model/hull.py wrote it: what the drawing (src/dev/aboard/outer.js) and the bow wave take for granted about its parts
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { unpack } from '../src/dev/aboard/read.js';

const real = globalThis.fetch; globalThis.fetch = async () => new Response(fs.readFileSync(new URL('../src/assets/aboard/hull.bin', import.meta.url)));
const { a, parts } = await unpack('hull.bin'); globalThis.fetch = real;
const P = a.position.array, each = a.position.each, I = a.index.array, highest = (t) => Math.max(P[I[t] * each + 1], P[I[t + 1] * each + 1], P[I[t + 2] * each + 1]);

test('the skin of the hull lies in the part that stands still, and not in one that moves', () => {
  const skin = parts.filter((p) => !p.kind); assert.equal(skin.length, 1); let wide = 0; for (let i = skin[0].from_; i < skin[0].from_ + skin[0].count; i++) wide = Math.max(wide, Math.abs(P[I[i] * each])); assert.ok(wide > 6, `${wide} m`);
  assert.ok(parts.find((p) => p.kind === 'plug').count / 3 < 4000, 'the shutters beside the bow planes hold things that are not theirs');
});
test('each part that lies still has first what can be seen, and the skin first of all what the sea can mirror', () => {
  for (const p of parts) if (p.seen !== undefined) assert.ok(p.seen > 0 && p.seen <= p.count && p.seen % 3 === 0, p.name);
  const [skin] = parts.filter((p) => !p.kind); assert.ok(skin.high > 0 && skin.high < skin.seen && skin.seen < skin.count); for (let i = skin.from_; i < skin.from_ + skin.seen; i += 3) if (i < skin.from_ + skin.high) assert.ok(highest(i) > 2.4); else assert.ok(highest(i) < 2.6);
});
