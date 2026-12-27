// The sea floor. Built the same way for the simulation (collision, sonar shadows)
// and for the visible mesh, so what you see is what you hit.
import { WORLD, clamp } from './constants.js';
import { MAPS, USUAL, cleanMap } from './maps.js';

function hash(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);

export function noise2(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const u = smooth(x - ix), v = smooth(z - iz);
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed);
  const c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
function fbm(x, z, seed, octaves) {
  let sum = 0, amp = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x * f, z * f, seed + i * 17);
    f *= 2.03; amp *= 0.5;
  }
  return sum;
}
function ridged(x, z, seed, octaves) {
  let sum = 0, amp = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(noise2(x * f, z * f, seed + i * 31));
    sum += amp * n * n;
    f *= 2.07; amp *= 0.5;
  }
  return sum;
}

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

// The sea floor of a match. use() changes it to another map, and WORLD with it. Everybody keeps the same object, so whoever holds it sees the
// new ground at once. Only what was made from it, such as meshes and charts, has to be made again
export function buildTerrain(map = USUAL) {
  let data, n, size, half, last;
  const heightAt = (x, z) => {
    const fx = clamp((x + half) / size, 0, last), fz = clamp((z + half) / size, 0, last);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * n + i;
    const a = data[k], b = data[k + 1], c = data[k + n], d = data[k + n + 1];
    // Two flat triangles to a cell, split the way the sea floor is drawn, so that what is seen, hit and lit by sonar is one surface
    return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  };
  const lineBlocked = (ax, ay, az, bx, by, bz) => {
    const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 30));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      if (heightAt(ax + (bx - ax) * t, az + (bz - az) * t) > ay + (by - ay) * t) return true;
    }
    return false;
  };
  const terrain = {
    map: null, heightAt, lineBlocked,
    // Returns whether the ground is new
    use(name) {
      const key = cleanMap(name), { world, land } = MAPS[key]; Object.assign(WORLD, world);
      if (key === terrain.map) return false;
      n = world.cells + 1; half = world.half; size = (half * 2) / world.cells; last = world.cells - 0.001; data = new Float32Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[j * n + i] = rawHeight(i * size - half, j * size - half, land);
      Object.assign(terrain, { map: key, data, n, size }); return true;
    },
  };
  terrain.use(map);
  return terrain;
}
