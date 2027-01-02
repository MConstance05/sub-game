// Where the port lies, and the sea floor it stands on. Everybody works both out from the same ground, so nothing of it has to be sent. It is looked for at the side of an island, about half way out,
// where the least has to be moved; then the yard is levelled, the dock cut into it, and the floor dredged in front of it
import { MAPS } from '../../sim/maps.js';
import { setGround } from '../../sim/terrain.js';
import { P } from './numbers.js';

const G = P.ground, sites = new WeakMap(), smooth = (t) => t * t * (3 - 2 * t);
export const toWorld = (q, u, v) => ({ x: q.x + q.fx * u - q.fz * v, z: q.z + q.fz * u + q.fx * v });
export const toPort = (q, x, z) => { const a = x - q.x, b = z - q.z; return [a * q.fx + b * q.fz, b * q.fx - a * q.fz]; };
const facing = (x, z, hdg) => ({ x, z, hdg, fx: Math.sin(hdg), fz: -Math.cos(hdg) });
const outside = (u, v, u0, u1, w) => Math.hypot(Math.max(u0 - u, u - u1, 0), Math.max(Math.abs(v) - w, 0));
// What the height h becomes at a place of the port
export function levelled(u, v, h) {
  const basin = outside(u, v, G.shore + 20, G.out, G.wide), front = outside(u, v, G.shore, G.out, G.yard[2]), cut = outside(u, v, ...G.cut); let y = h;
  if (basin < G.slope) y = Math.min(y, h + (Math.min(h, G.basin) - h) * (1 - smooth(basin / G.slope))); if (front < 24) y = Math.min(y, y + (Math.min(y, G.front) - y) * (1 - smooth(front / 24)));
  const k = Math.hypot(Math.max(G.yard[0] - u, 0) / G.slope, Math.max(Math.abs(v) - G.yard[2], 0) / G.slope, Math.max(u - G.yard[1], 0) / 26); if (k < 1) y += (G.level - y) * (1 - smooth(k));
  return cut < G.rim ? y + (G.pad - y) * (1 - smooth(cut / G.rim)) : y;
}
function look(terrain) {
  const H = terrain.heightAt, most = MAPS[terrain.map].world.battleRadius; let best = null, least = Infinity;
  for (let r = most * 0.3; r <= most * 0.62; r += 60) for (let i = 0, n = Math.round(r / 10); i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = Math.sin(a) * r, z = -Math.cos(a) * r, here = H(x, z); if (here > 60 || here < -70) continue;
    for (let k = 0; k < 16; k++) {
      const q = facing(x, z, (k * Math.PI) / 8), at = (u, v) => { const p = toWorld(q, u, v); return H(p.x, p.z); }; if (at(420, 0) > -45 || at(600, 0) > -60) continue;
      let moved = 0; for (let u = -260; u <= 320; u += 40) for (const v of [-110, -40, 40, 110]) { const h = at(u, v); moved += Math.abs(levelled(u, v, h) - h); if (moved / 60 > least) break; }
      moved /= 60; if (moved < least) { least = moved; best = { ...q, moved }; }
    }
  }
  if (best) best.kind = { classic: 0, trenches: 2, islands: 1, dropoff: 2 }[terrain.layout] ?? 0; return best; // which of the three kinds of dock stands here (roof.js)
}
/** The port of this ground, or null where there is none: { x, z, hdg, fx, fz }. hdg is the way out */
export const siteOf = (terrain) => sites.get(terrain.data) ?? null;
/** Finds it and levels the ground, once for each ground */
export function prepare(terrain) {
  if (!P.maps.includes(terrain.map) || sites.has(terrain.data)) return; const q = look(terrain), { data, n, size } = terrain, half = ((n - 1) * size) / 2; sites.set(data, q); if (!q) return;
  const far = G.out + G.slope + size; for (let j = Math.max(0, Math.floor((q.z - far + half) / size)); j <= Math.min(n - 1, (q.z + far + half) / size); j++) for (let i = Math.max(0, Math.floor((q.x - far + half) / size)); i <= Math.min(n - 1, (q.x + far + half) / size); i++) { const [u, v] = toPort(q, i * size - half, j * size - half), k = j * n + i; data[k] = levelled(u, v, data[k]); }
}
Object.assign(MAPS.large, { note: `A long hunt, rounds of ${P.minutes} minutes` }); MAPS.large.world.minutes = P.minutes; // the owner's word: time enough to use the port. Said here, because the page and the host of a match both read this file first
let tell = null;
/** The page hears of it each time the ground changes, before anything is put on it: cb(site or null) */
export const onSite = (cb) => { tell = cb; };
setGround((terrain) => { prepare(terrain); tell?.(siteOf(terrain)); });
