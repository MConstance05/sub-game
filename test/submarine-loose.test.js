// Things in the rooms that come loose (src/dev/aboard/loose.js, damage/drift.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LOOSE, pick, takeLoose } from '../src/dev/aboard/loose.js';
import { ZONES } from '../src/dev/aboard/zones.js';
import { createDrift } from '../src/dev/damage/drift.js';
import { unpack } from '../src/dev/aboard/read.js';
test('every loose thing is in the model of its room, whole, and alone in its box', async () => {
  assert.equal(new Set(LOOSE.map((o) => o.id)).size, LOOSE.length);
  for (const zone of new Set(LOOSE.map((o) => o.zone))) { assert.ok(ZONES.some((z) => z.id === zone), zone); const d = await unpack(`data:application/octet-stream;base64,${fs.readFileSync(new URL(`../src/assets/aboard/${zone}.bin`, import.meta.url)).toString('base64')}`), P = d.a.position.array, I = d.a.index.array;
    const at = (v) => `${Math.round(P[v * 3] * 4000)},${Math.round(P[v * 3 + 1] * 4000)},${Math.round(P[v * 3 + 2] * 4000)}`, own = new Map(), got = new Map(takeLoose(zone, d).map((o) => [o.id, o]));
    for (const o of LOOSE.filter((q) => q.zone === zone)) { assert.ok(['floats', 'sinks', 'soaks'].includes(o.kind), o.id); const q = got.get(o.id); assert.ok(q, `${o.id}: nothing there`); for (const v of q.list) own.set(at(v), o.id); }
    for (let i = 0; i < I.length; i += 3) if (I[i] !== I[i + 1]) for (let k = 0; k < 3; k++) { const id = own.get(at(I[i + k])); if (id) assert.fail(`${id}: its box cuts through something at ${at(I[i + k])}`); } }
});
test('a box takes its thing out of the list and leaves the rest', () => {
  const P = [0, 0, 0, 1, 0, 0, 0, 1, 0, 5, 5, 5, 6, 5, 5, 5, 6, 5], I = new Uint32Array([0, 1, 2, 3, 4, 5]), o = pick({ box: [4, 4, 4, 7, 7, 7] }, P, I); assert.deepEqual([...o.list], [3, 4, 5]); assert.deepEqual(o.mid, [5.5, 5.5, 5]); assert.equal(o.flat, 2); assert.deepEqual([...I], [0, 1, 2, 3, 3, 3]); assert.equal(pick({ box: [4, 4, 4, 7, 7, 7] }, P, I), null);
});
test('a thing stays on its shelf until the blow or the water takes it', () => {
  const it = (kind) => ({ kind, held: true, mid: [2, 1.5, 0], size: [0.1, 0.2, 0.1], flat: 0 }), make = () => createDrift([it('floats'), it('sinks')], { solid: () => false, deck: () => 0 }), go = (d, s, level) => { for (let i = 0; i < s * 30; i++) d.step(1 / 30, { level: () => level, t: i / 30 }); return d.list.map((o) => o.p[1]); };
  let d = make(); assert.deepEqual(go(d, 2, 0.5), [1.5, 1.5]); let [f, s] = go(d, 5, 2); assert.ok(f > 1.9); assert.equal(s, 1.5); d = make(); d.blow([4, 1.5, 0], 3); [f, s] = go(d, 4, -99); assert.ok(f < 0.2 && s < 0.2); d = make(); d.blow([9, 1.5, 0], 3); assert.deepEqual(go(d, 1, -99), [1.5, 1.5]);
});
