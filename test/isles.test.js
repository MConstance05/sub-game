// The islands: one surface without gaps, the same for everybody, ways through that stay open, and buildings that stand on dry, level ground
import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD } from '../src/sim/constants.js';
import { MAPS } from '../src/sim/maps.js';
import { LAYOUTS } from '../src/sim/layouts.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { BLOCK, SIDE, PADS } from '../src/sim/isles.js';

const terrain = buildTerrain(), all = []; for (const map of Object.keys(MAPS)) for (const layout of Object.keys(LAYOUTS)) all.push([map, layout]);

test('the fine ground of two blocks meets at their edge, and where it ends it lies on the coarse ground', () => {
  for (const [map, layout] of all) {
    terrain.use(map, layout); const { fine: { index, tiles, m }, heightAt } = terrain, half = WORLD.half, wide = BLOCK * 20, E = 1e-7; let count = 0;
    for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) {
      const t = index[b * m + a]; if (t < 0) continue; count++; const at = (i, j) => tiles[t * SIDE * SIDE + j * SIDE + i];
      if (a + 1 < m) { const o = index[b * m + a + 1]; if (o >= 0) for (let j = 0; j < SIDE; j++) assert.equal(at(SIDE - 1, j), tiles[o * SIDE * SIDE + j * SIDE], `${map} ${layout}: blocks ${a}, ${b}`); }
      if (b + 1 < m) { const o = index[(b + 1) * m + a]; if (o >= 0) for (let i = 0; i < SIDE; i++) assert.equal(at(i, SIDE - 1), tiles[o * SIDE * SIDE + i], `${map} ${layout}: blocks ${a}, ${b}`); }
      const x0 = a * wide - half, z0 = b * wide - half;
      for (let q = 1; q < 40; q++) for (const [x, z, dx, dz] of [[x0, z0 + q * 7.3, 1, 0], [x0 + wide, z0 + q * 7.3, 1, 0], [x0 + q * 7.3, z0, 0, 1], [x0 + q * 7.3, z0 + wide, 0, 1]]) {
        const gap = Math.abs(heightAt(x - dx * E, z - dz * E) - heightAt(x + dx * E, z + dz * E)); assert.ok(gap < 0.02, `${map} ${layout}: a step of ${gap} at ${x}, ${z}`);
      }
    }
    assert.ok(count > 0, `${map} ${layout} has islands`);
  }
});

test('host and guests make the same islands, whatever map they had before', () => {
  for (const [map, layout] of [['small', 'islands'], ['medium', 'classic'], ['large', 'dropoff']]) {
    const a = buildTerrain(map, layout), b = buildTerrain('large'); b.use('small', 'trenches'); b.use(map, layout); a.use(map, layout);
    assert.deepEqual(a.data, b.data); assert.deepEqual(a.fine, b.fine); assert.deepEqual(a.homes, b.homes);
  }
});

test('all deep water is one sea: no island shuts a boat in', () => {
  for (const [map, layout] of all) {
    terrain.use(map, layout); const { data: h, n } = terrain, seen = new Uint8Array(n * n), sizes = [];
    for (let q = 0; q < h.length; q++) if (h[q] < -60 && !seen[q]) { const list = [q]; seen[q] = 1; for (let k = 0; k < list.length; k++) { const p = list[k], i = p % n; for (const d of [i ? -1 : 0, i < n - 1 ? 1 : 0, n, -n]) if (h[p + d] < -60 && !seen[p + d]) { seen[p + d] = 1; list.push(p + d); } } sizes.push(list.length); }
    const sum = sizes.reduce((a, c) => a + c, 0); assert.ok(Math.max(...sizes) > sum * 0.995, `${map} ${layout}: ${sizes.join(', ')}`);
  }
});

test('every building stands on dry and level ground, and every island of a village has lanes', () => {
  let houses = 0;
  for (const [map, layout] of all) {
    terrain.use(map, layout);
    for (const home of terrain.homes) {
      if (home.parts.filter((p) => p[0] === 'house').length > 1) assert.ok(home.roads.length, `${map} ${layout}: a village without a lane`);
      for (const [kind, x, z] of home.parts) {
        const P = PADS[kind]; if (!P) continue; houses++; const y = terrain.heightAt(x, z), r = P[0] * 0.6; assert.ok(y > (kind === 'boathouse' || kind === 'shed' ? 0.9 : 1.5), `${map} ${layout}: a ${kind} at ${y} m, ${x}, ${z}`);
        for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) assert.ok(Math.abs(terrain.heightAt(x + a, z + b) - y) < 1, `${map} ${layout}: a ${kind} on a slope, ${x}, ${z}`);
      }
    }
  }
  assert.ok(houses > 300, `${houses} buildings`);
});

test('large works level their own ground, clear the village there and leave the rest alone', async () => {
  const { buildTerrain: build, setWorks } = await import('../src/sim/terrain.js'), plain = build('small'), x = -971, z = -475, near = (a, b, r) => Math.hypot(a - x, b - z) < r; plain.use('large', 'islands');
  setWorks((map, layout) => (map === 'large' && layout === 'islands' ? [{ x, z, reach: 300, at: (a, b, h) => (near(a, b, 120) ? 3.2 : h), sand: (a, b, s) => (near(a, b, 120) ? 0 : s), covers: (a, b) => near(a, b, 130) }] : []));
  try {
    const t = build('small'); t.use('large', 'islands'); for (const [a, b] of [[0, 0], [60, 30], [-70, 40]]) assert.ok(Math.abs(t.heightAt(x + a, z + b) - 3.2) < 0.01);
    assert.ok(t.homes.every((h) => h.parts.every((p) => !near(p[1], p[2], 130)))); assert.ok(t.homes.length < plain.homes.length); for (const [a, b] of [[1826, -2259], [-1919, 2471], [-1746, -1500]]) assert.equal(t.heightAt(a, b), plain.heightAt(a, b));
  } finally { setWorks(null); terrain.use('medium', 'classic'); }
});
