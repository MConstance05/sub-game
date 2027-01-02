// Where the port lies, and the sea floor it stands on. Everybody works both out from the same ground, so nothing of it has to be sent. It is looked for at the side of an island, about half way out,
// where the least rock has to be moved; then the floor is levelled under the dock and dredged in front of it
import { clamp } from '../../sim/constants.js';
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
  const pad = outside(u, v, -G.back, 112, G.side), basin = outside(u, v, 112, G.out, G.wide); let y = h;
  if (basin < G.slope) y = Math.min(y, h + (Math.min(h, G.basin) - h) * (1 - smooth(basin / G.slope)));
  return pad < G.slope ? y + (G.pad - y) * (1 - smooth(pad / G.slope)) : y;
}
function look(terrain) {
  const H = terrain.heightAt, most = MAPS[terrain.map].world.battleRadius; let best = null, least = Infinity;
  for (let r = most * 0.3; r <= most * 0.62; r += 60) for (let i = 0, n = Math.round(r / 10); i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = Math.sin(a) * r, z = -Math.cos(a) * r, here = H(x, z); if (here > 15 || here < -70) continue;
    for (let k = 0; k < 16; k++) {
      const q = facing(x, z, (k * Math.PI) / 8), at = (u, v) => { const p = toWorld(q, u, v); return H(p.x, p.z); }; if (at(420, 0) > -45 || at(600, 0) > -60) continue;
      let moved = 0; for (let u = -120; u <= 320; u += 40) for (const v of [-50, 0, 50]) { const h = at(u, v); moved += Math.abs(levelled(u, v, h) - h); if (moved / 36 > least) break; }
      const shore = Math.max(at(-170, 0), at(-170, -60), at(-170, 60)), cost = moved / 36 + Math.abs(clamp(shore, -40, 60) - 8) * 0.25; if (cost < least) { least = cost; best = { ...q, moved: moved / 36, shore }; }
    }
  }
  return best;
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
