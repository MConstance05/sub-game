import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import next from '../src/dev/boats/next.js';
import { bodyOf, reach } from '../src/dev/boats/fit.js';
import { LIFE } from '../src/dev/aboard/life-aft.js';

test('the people of the after end stand where there is room, and no machine is in their way on their rounds', () => {
  const solids = JSON.parse(fs.readFileSync(new URL('../src/dev/aboard/solids.json', import.meta.url))), boat = { ...next, parts: [...next.parts, ...Object.values(solids).flat().map((box, i) => ({ id: `solid.${i}`, box }))] }, free = reach(boat, bodyOf(1.79, 0.22));
  for (const p of LIFE) {
    const y = p.at ? p.at[1] : p.y, at = p.round ? p.round.map(([x, z]) => [x, z]) : [[p.at[0], p.at[2]]];
    for (let i = 0; i < at.length; i++) { const a = at[i], b = at[(i + 1) % at.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2)); for (let k = 0; k <= n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n; assert.ok(free.near(x, y, z, 0.12), `${p.zone} ${p.job}: ${x.toFixed(2)}, ${z.toFixed(2)}`); } }
  }
});
