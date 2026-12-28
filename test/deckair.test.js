// The aircraft that stand on the carrier's deck have a plain shape for far away. Making it plain once threw corners 60 m out to the side, which drew long black lines across the ship
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the far shape of every parked aircraft stays inside its near shape', () => {
  const f = readFileSync(new URL('../src/assets/deckair.glb', import.meta.url)), J = JSON.parse(f.subarray(20, 20 + f.readUInt32LE(12)));
  const box = (name) => { const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (const p of J.meshes[J.nodes.find((o) => o.name === name).mesh].primitives) { const [step, start] = p.extras.q; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], start[k]); hi[k] = Math.max(hi[k], start[k] + step[k] * 65535); } } return [lo, hi]; };
  for (const kind of ['jet', 'heli']) { const [a, b] = box(`${kind}_near`), [c, d] = box(`${kind}_far`); for (let k = 0; k < 3; k++) assert.ok(c[k] > a[k] - 0.7 && d[k] < b[k] + 0.7, `${kind}: ${c} to ${d}`); }
});
