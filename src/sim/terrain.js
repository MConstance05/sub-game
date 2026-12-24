// The sea floor. Built the same way for the simulation (collision, sonar shadows)
// and for the visible mesh, so what you see is what you hit.
import { WORLD, clamp } from './constants.js';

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

// x, z, radius, peak height above sea level (negative = submerged peak)
export const ISLANDS = [
  [-820, -560, 620, 150],
  [980, 420, 560, 115],
  [260, -1500, 430, 62],
  [-420, 1330, 480, 88],
  [1750, -900, 330, 34],
];
const SEAMOUNTS = [
  [120, 60, 520, -58], [-1650, 420, 520, -70], [820, -640, 430, -95],
  [-1180, 1560, 420, -90], [1500, 1350, 520, -64], [-1500, -1450, 520, -80],
  [350, 900, 360, -120], [2150, 250, 380, -85], [-250, -2250, 420, -100],
];
// Two winding canyons, each a polyline
const CANYONS = [
  [[-2600, -200], [-1500, -150], [-700, 260], [-150, 560], [500, 480], [900, 1000], [1000, 1900], [1300, 2700]],
  [[-900, -2700], [-700, -1700], [-150, -900], [420, -320], [1250, -260], [2700, -500]],
];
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

function rawHeight(x, z) {
  const wx = x + 130 * fbm(x / 420, z / 420, 5, 3);
  const wz = z + 130 * fbm(x / 420, z / 420, 91, 3);
  const base = -285 + 95 * fbm(x / 1100, z / 1100, 11, 4) + 26 * fbm(x / 190, z / 190, 23, 3)
    + 26 * Math.max(0, ridged(x / 150, z / 150, 77, 3) - 0.52) * 3;
  const gullies = 62 * (ridged(x / 135, z / 135, 141, 3) - 0.5) + 26 * fbm(x / 62, z / 62, 53, 2);
  let h = base;
  for (const [cx, cz, r, peak] of SEAMOUNTS) {
    const b = bump(Math.hypot(wx - cx, wz - cz) / r);
    if (b > 0) h = Math.max(h, base + (peak - base) * b * (0.72 + 0.42 * ridged(x / 210, z / 210, 41, 4)) + gullies * b * 0.8);
  }
  for (const [cx, cz, r, peak] of ISLANDS) {
    const b = bump(Math.hypot(wx - cx, wz - cz) / r);
    if (b > 0) {
      const crag = 0.78 + 0.34 * ridged(x / 240, z / 240, 61, 4);
      h = Math.max(h, base + (peak - base) * Math.min(1.12, b * 1.12) * crag + gullies * Math.min(1, b * 1.6));
    }
  }
  // Canyons cut the floor but leave islands standing
  for (const line of CANYONS) {
    const d = polylineDistance(line, wx, wz) / 210;
    if (d < 1) h -= 150 * bump(d) * clamp((-60 - h) / 120, 0, 1);
  }
  return clamp(h, -440, 260);
}

export function buildTerrain() {
  const n = WORLD.cells + 1;
  const size = (WORLD.half * 2) / WORLD.cells;
  const data = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) data[j * n + i] = rawHeight(i * size - WORLD.half, j * size - WORLD.half);
  }
  const heightAt = (x, z) => {
    const fx = clamp((x + WORLD.half) / size, 0, WORLD.cells - 0.001);
    const fz = clamp((z + WORLD.half) / size, 0, WORLD.cells - 0.001);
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
  return { data, n, size, heightAt, lineBlocked };
}
