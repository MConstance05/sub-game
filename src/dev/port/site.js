// Where the ports lie, and the sea floor they stand on. Everybody works both out from the same ground, so nothing of it has to be sent. The yard is levelled, the dock cut into it, and the floor dredged in front of it
import { LAYOUTS } from '../../sim/layouts.js';
import { MAPS } from '../../sim/maps.js';
import { setWorks } from '../../sim/terrain.js';
import { P } from './numbers.js';

const G = P.ground, smooth = (t) => t * t * (3 - 2 * t);
export const toWorld = (q, u, v) => ({ x: q.x + q.fx * u - q.fz * v, z: q.z + q.fz * u + q.fx * v });
export const toPort = (q, x, z) => { const a = x - q.x, b = z - q.z; return [a * q.fx + b * q.fz, b * q.fx - a * q.fz]; };
const facing = (x, z, hdg) => ({ x, z, hdg, fx: Math.sin(hdg), fz: -Math.cos(hdg) });
const outside = (u, v, u0, u1, w) => Math.hypot(Math.max(u0 - u, u - u1, 0), Math.max(Math.abs(v) - w, 0));
// What the height h becomes at a place of the port
export function levelled(u, v, h, road = false) { // road: of the modern base, that goes on for a little outside its gate (grounds.js)
  const basin = outside(u, v, G.shore + 20, G.out, G.wide), front = outside(u, v, G.shore, G.out, G.yard[2]), cut = outside(u, v, ...G.cut); let y = h;
  if (basin < G.slope) y = Math.min(y, h + (Math.min(h, G.basin) - h) * (1 - smooth(basin / G.slope))); if (front < 24) y = Math.min(y, y + (Math.min(y, G.front) - y) * (1 - smooth(front / 24)));
  const k = Math.hypot(Math.max(G.yard[0] - u, 0) / G.slope, Math.max(Math.abs(v) - G.yard[2], 0) / G.slope, Math.max(u - G.yard[1], 0) / 26); if (k < 1) y += (G.level - y) * (1 - smooth(k)); if (road) { const r = Math.hypot(Math.max(Math.abs(u + 192) - 7, 0) / 34, Math.max(G.yard[2] - v, v - 158, 0) / 40); if (r < 1) y += (G.level - y) * (1 - smooth(r)); }
  return cut < G.rim ? y + (G.pad - y) * (1 - smooth(cut / G.rim)) : y;
}
// The places are the bays that the islands were made with (bays in sim/layouts.js): the middle of a shore, and the way out. Which kind of dock stands there differs: 0 to 2 of the old dockyard (roof.js), 3 the modern base (modern.js), which a map has everywhere or nowhere
const ALL = new URLSearchParams(globalThis.location?.search ?? '').get('port') === 'modern' || /port-modern/.test(globalThis.location?.hash ?? ''), modern = (layout) => ALL || LAYOUTS[layout]?.port === 'modern'; // what stands there is said by the layout: `port: 'modern'`; with ?port=modern, or #port-modern where a page can't pass on its address (the trial), every map shows it
const FIRST = { classic: 0, trenches: 2, islands: 1, dropoff: 2 }, NONE = [], known = new Map();
function look(map, layout) {
  if (!P.maps.includes(map)) return NONE; const key = map + layout; if (!known.has(key)) known.set(key, (LAYOUTS[layout]?.land[map].bays ?? NONE).slice(0, G.ports).map(([x, z, hdg], i) => { const q = facing(x, z, hdg); return { ...facing(x - q.fx * G.shore, z - q.fz * G.shore, hdg), i, kind: modern(layout) ? 3 : ((FIRST[layout] ?? 0) + i) % 3 }; }));
  return known.get(key);
}
/** The ports of this ground: { x, z, hdg, fx, fz, i, kind }. hdg is the way out */
export const sitesOf = (terrain) => look(terrain.map, terrain.layout);
/** The one nearest to a place, or null where there is none */
export const nearest = (terrain, x, z) => sitesOf(terrain).reduce((best, q) => (!best || Math.hypot(q.x - x, q.z - z) < Math.hypot(best.x - x, best.z - z) ? q : best), null);
Object.assign(MAPS.large, { note: `A long hunt, rounds of ${P.minutes} minutes` }); MAPS.large.world.minutes = P.minutes; // the owner's word: time enough to use the port. Said here, because the page and the host of a match both read this file first
let tell = null;
/** The page hears of it each time the ground changes, before anything is put on it: cb(list of sites) */
export const onSite = (cb) => { tell = cb; };
const reach = Math.hypot(Math.max(G.out, -G.yard[0]), Math.max(G.wide, G.yard[2])) + G.slope + 5, AROUND = 30; // metres round the yard that no village may come nearer
/** What is made of the ground (setWorks in sim/terrain.js) */
export function works(map, layout) { const list = look(map, layout); tell?.(list); return list.map((q) => ({ x: q.x, z: q.z, reach, at: (x, z, h) => levelled(...toPort(q, x, z), h, q.kind === 3), sand: (x, z, s) => { const [u, v] = toPort(q, x, z); return s * smooth(Math.min(1, outside(u, v, G.yard[0], G.yard[1] + 20, G.yard[2]) / 30)); } /* the island's own turf grows between the buildings */, covers: (x, z) => { const [u, v] = toPort(q, x, z); return u > G.yard[0] - AROUND && u < G.out && Math.abs(v) < G.yard[2] + AROUND; } })); }
setWorks(works);
