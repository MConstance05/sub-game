import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD } from '../src/sim/constants.js';
import { MAPS } from '../src/sim/maps.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { drawGrid, squares, fineStep } from '../src/ui/mapgrid.js';

const terrain = buildTerrain();
// Upright lines that were drawn, in pixels, by colour
function drawn(w, zoom, mid) {
  const s = (w / (WORLD.hardRadius * 2)) * zoom, X = (x) => (x - mid) * s + w / 2, all = []; let now = [];
  const g = { beginPath() { now = []; }, moveTo(x, y) { if (y === 0) now.push(x); }, lineTo() {}, stroke() { all.push([...now]); }, fillText() {}, measureText: () => ({ width: 30 }) };
  drawGrid(g, { X, Y: X, s, w, big: true, font: 'x' }); return { s, fine: all[0], km: all[1] };
}
for (const map of Object.keys(MAPS)) test(`${map}: the clear lines of the map are a kilometre apart at every zoom, and the fine ones divide it`, () => {
  terrain.use(map); assert.equal(squares(), { small: 2, medium: 5, large: 8 }[map]);
  for (const [w, zoom, mid] of [[660, 1, 0], [660, 2.7, 340], [1200, 4, -500], [420, 1, 0]]) {
    const { s, fine, km } = drawn(w, zoom, mid), step = fineStep(s); assert.equal(1000 % step, 0);
    for (let i = 1; i < km.length; i++) assert.ok(Math.abs(km[i] - km[i - 1] - 1000 * s) <= 1.01, `${km[i] - km[i - 1]} for ${1000 * s}`);
    assert.ok(fine.length > km.length / 2); for (const x of fine) assert.ok(!km.includes(x));
  }
  assert.equal(drawn(660, 1, 0).km.length, squares() + 1, 'whole squares fill the battle area');
});
