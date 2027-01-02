// The sea floor. Built the same way for the simulation (collision, sonar shadows)
// and for the visible mesh, so what you see is what you hit.
import { WORLD, clamp } from './constants.js';
import { MAPS, USUAL, cleanMap } from './maps.js';
import { LAYOUTS } from './layouts.js';
import { fbm, ridged } from './noise.js';
import { shapeLand, settle } from './landform.js';
import { homesOf, COVES } from './homes.js';
import { makeIce, liveIce } from './icecover.js';
import { shapeIsles, workGround, BLOCK, PARTS, SIDE } from './isles.js';

function polylineDistance(line, x, z) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
const MOST = Object.keys(MAPS).length * Object.keys(LAYOUTS).length; // floors kept
const bump = (d) => (d >= 1 ? 0 : (1 - d * d) ** 2);

function rawHeight(x, z, { islands, seamounts, canyons, shift: [sx, sz] }) {
  const px = x + sx, pz = z + sz;
  const wx = x + 130 * fbm(px / 420, pz / 420, 5, 3);
  const wz = z + 130 * fbm(px / 420, pz / 420, 91, 3);
  const base = -285 + 95 * fbm(px / 1100, pz / 1100, 11, 4) + 26 * fbm(px / 190, pz / 190, 23, 3)
    + 26 * Math.max(0, ridged(px / 150, pz / 150, 77, 3) - 0.52) * 3;
  const gullies = 62 * (ridged(px / 135, pz / 135, 141, 3) - 0.5) + 26 * fbm(px / 62, pz / 62, 53, 2);
  let h = base;
  for (const [cx, cz, r, peak] of seamounts) {
    const b = bump(Math.hypot(wx - cx, wz - cz) / r);
    if (b > 0) h = Math.max(h, base + (peak - base) * b * (0.72 + 0.42 * ridged(px / 210, pz / 210, 41, 4)) + gullies * b * 0.8);
  }
  for (const [cx, cz, r, peak] of islands) {
    const b = bump(Math.hypot(wx - cx, wz - cz) / r);
    if (b > 0) {
      const crag = 0.78 + 0.34 * ridged(px / 240, pz / 240, 61, 4);
      h = Math.max(h, base + (peak - base) * Math.min(1.12, b * 1.12) * crag + gullies * Math.min(1, b * 1.6));
    }
  }
  // Canyons cut the floor but leave islands standing
  for (const line of canyons) {
    const d = polylineDistance(line, wx, wz) / 210;
    if (d < 1) h -= 150 * bump(d) * clamp((-60 - h) / 120, 0, 1);
  }
  return clamp(h, -440, 260);
}

// Large works that change the ground of an island: (map, layout) => [{ x, z, reach, at(x, z, h), sand(x, z, s), covers(x, z) }], metres; covers: where no village can stay. Nobody has any in the game as it is. Set it before the first use() of a map.
// They are done last, on a finished floor, because floors that were worked out in the background (floors.js) know nothing of them
let works = null;
export const setWorks = (f) => { works = f; };

// Two flat triangles to a cell, split the way the sea floor is drawn, so that what is seen, hit and lit by sonar is one surface
const between = (a, b, c, d, u, v) => (u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v));

// The sea floor of a match. use() changes it to another map, and WORLD with it. Everybody keeps the same object, so whoever holds it sees the
// new ground at once. Only what was made from it, such as meshes and charts, has to be made again
export function buildTerrain(map = USUAL) {
  let data, n, size, half, last, index, tiles, across; const made = new Map(); // floors already worked out, so that coming back to one takes no time
  const heightAt = (x, z) => {
    // The busiest function of the rules, so without a call or a branch more than it needs
    const fx = Math.max(0, Math.min(last, (x + half) / size)), fz = Math.max(0, Math.min(last, (z + half) / size)), i = fx | 0, j = fz | 0, t = index[((j / BLOCK) | 0) * across + ((i / BLOCK) | 0)];
    if (t >= 0) { // islands and their shores have a finer net (isles.js)
      const X = (fx % BLOCK) * PARTS, Z = (fz % BLOCK) * PARTS, p = X | 0, q = Z | 0, k = t * SIDE * SIDE + q * SIDE + p; return between(tiles[k], tiles[k + 1], tiles[k + SIDE], tiles[k + SIDE + 1], X - p, Z - q);
    }
    const k = j * n + i; return between(data[k], data[k + 1], data[k + n], data[k + n + 1], fx - i, fz - j);
  };
  const lineBlocked = (ax, ay, az, bx, by, bz) => {
    const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 30));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      if (heightAt(ax + (bx - ax) * t, az + (bz - az) * t) > ay + (by - ay) * t) return true;
    }
    return false;
  };
  // The same where ice hangs into the sea as well
  const iceBlocked = (ax, ay, az, bx, by, bz) => {
    const { ice } = terrain, steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 30));
    for (let s = 1; s < steps; s++) { const t = s / steps, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t; if (heightAt(x, z) > y || ice.blocks(x, y, z)) return true; }
    return false;
  };
  const terrain = {
    map: null, layout: null, ice: null, heightAt, lineBlocked,
    has: (key, layout) => made.has(key + layout), keep(key, layout, floor) { made.set(key + layout, floor); if (made.size > MOST) made.delete(made.keys().next().value); },
    // Returns whether the ground is new
    use(name, kind = 'classic') {
      const built = works?.(cleanMap(name), Object.hasOwn(LAYOUTS, kind) ? kind : 'classic') ?? [];
      const key = cleanMap(name), layout = Object.hasOwn(LAYOUTS, kind) ? kind : 'classic', land = LAYOUTS[layout].land[key], { world } = MAPS[key]; Object.assign(WORLD, world);
      if (key === terrain.map && layout === terrain.layout) return false;
      n = world.cells + 1; half = world.half; size = (half * 2) / world.cells; last = world.cells - 0.001; let floor = made.get(key + layout); if (floor) made.delete(key + layout);
      else {
        if (land.trenches) data = shapeLand(land, n, size, half);
        else { data = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[j * n + i] = rawHeight(i * size - half, j * size - half, land); }
        const homes = homesOf(key, layout); settle(data, n); floor = { data, fine: null, homes, ice: land.ice ? makeIce(land.ice, half) : null }; floor.fine = shapeIsles(data, n, size, half, land, homes, COVES[key + layout]);
      }
      if (built.length && !floor.built) { floor.built = true; workGround(floor.data, n, size, half, floor.fine, built); floor.homes = homesOf(key, layout, built); }
      terrain.keep(key, layout, floor); ({ data } = floor); ({ index, tiles, m: across } = floor.fine);
      Object.assign(terrain, { map: key, layout, data, fine: floor.fine, floor, homes: floor.homes, n, size, ice: floor.ice ? liveIce(floor.ice) : null, lineBlocked: floor.ice ? iceBlocked : lineBlocked }); return true;
    },
  };
  terrain.use(map);
  return terrain;
}
