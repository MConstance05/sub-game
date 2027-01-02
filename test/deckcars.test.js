// The vehicles on the carrier's deck: the routes of the tugs, their hook and the room they turn in belong to the rules, so a new model must not be larger than they allow
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TUG } from '../src/sim/deckway.js';

const f = readFileSync(new URL('../src/assets/deckcars.glb', import.meta.url)), J = JSON.parse(f.subarray(20, 20 + f.readUInt32LE(12)));
const box = (...names) => { const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (const o of J.nodes.filter((o) => names.includes(o.name))) for (const p of J.meshes[o.mesh].primitives) { const a = J.accessors[p.attributes.POSITION]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a.min[k]); hi[k] = Math.max(hi[k], a.max[k]); } } return [lo, hi]; };

// The hook at its front may stand out a little
test('a tractor is as large as the rules think it is', () => {
  const [lo, hi] = box('tug', 'tug_fine'); assert.ok(lo[0] > -TUG.wide - 0.06 && hi[0] < TUG.wide + 0.06, `wide ${lo[0]} to ${hi[0]}`); assert.ok(lo[2] > -TUG.front - 0.18 && hi[2] < TUG.hook + 0.05, `long ${lo[2]} to ${hi[2]}`); assert.ok(hi[1] < 1.6);
});
test('the towbar begins at the hook and is 3.4 m long, as deckcars.js says', () => { const [lo, hi] = box('towbar', 'towbar_fine'); assert.ok(lo[2] > -0.35 && lo[2] < 0.1 && Math.abs(hi[2] - 3.4) < 0.25, `${lo[2]} to ${hi[2]}`); });
test('every vehicle and every wheel has both its shapes, and wheels stand on the deck', () => {
  const names = new Set(J.nodes.map((o) => o.name)), wheels = JSON.parse(J.scenes[0].extras.wheels);
  for (const [car, list] of Object.entries(wheels)) { assert.ok(names.has(car) && names.has(`${car}_fine`), car); for (const [w, , y] of list) { assert.ok(names.has(w), w); assert.ok(Math.abs(box(w)[0][1] + y) < 0.03, `${w} ends at ${box(w)[0][1] + y}`); } }
});
