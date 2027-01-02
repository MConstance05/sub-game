// Things in a room that can come loose: what stands or hangs there already, and nothing else. Each is a box round it, in the boat's metres. The room takes the triangles inside that box out of its own list when it is made
// (room.js) and draws them where they always were, all together, until the thing comes loose; then each by itself. How they move: damage/drift.js. No three.js here
//   kind: 'floats' (bottles, cushions, insulation, wood), 'sinks' (tins, tools, metal), 'soaks' (paper, cloth, bedding: it floats, fills with water and goes down)
// To add one: { id: 'mess.cup.1', zone: 'mess', box: [x0, y0, z0, x1, y1, z1], kind: 'sinks' }. The box has to hold the whole thing; what only reaches into it stays where it is (test/submarine-loose.test.js looks at that)
import { LOOSE_LIVING } from './loose-living.js';
const SHOWN = new Set(['bunks']); // the living quarters' other rooms follow when the owner has approved the damage in this one
export const LOOSE = [
  ...LOOSE_LIVING.filter((o) => SHOWN.has(o.zone)), // written by tools/boat/model/loose.py
  { id: 'cruise.2.extinguisher', zone: 'cruise.2', box: [1.50, 0.40, -24.30, 1.74, 1.00, -24.0752], kind: 'sinks' },
  { id: 'cruise.2.note.1', zone: 'cruise.2', box: [2.19, 1.60, -37.8035, 2.40, 1.88, -37.79], kind: 'soaks' },
  { id: 'cruise.2.note.2', zone: 'cruise.2', box: [2.435, 1.64, -37.8035, 2.64, 1.915, -37.79], kind: 'soaks' },
];
export const looseIn = (zone) => LOOSE.filter((o) => o.zone === zone);
// Surfaces of room.js that swim: plastic, lagging, wood; those that fill with water: vinyl, cloth. All others go down
export const kindOf = (surface) => (surface === 2 || surface === 5 || surface === 10 ? 'floats' : surface === 9 || surface === 3 ? 'soaks' : 'sinks');
/** Takes the shapes that lie wholly inside the box out of the list of a room; what only reaches into it stays. In their place are left triangles without size. { list, mid, size, flat: the side it lies on }, or null if nothing is there.
 * It goes through all triangles of a room, so it is done beside the page (unpack.js) */
export function pick({ box }, position, index, near = null) { // near: where the triangles start that can matter, if somebody knows
  const inside = (v) => { for (let k = 0; k < 3; k++) { const q = position[v * 3 + k]; if (q < box[k] || q > box[k + 3]) return false; } return true; }, up = new Map(), bad = new Set(), mine = [], key = (v) => `${Math.round(position[v * 3] * 4000)},${Math.round(position[v * 3 + 1] * 4000)},${Math.round(position[v * 3 + 2] * 4000)}`, root = (k) => { while (up.get(k) !== k) k = up.get(k); return k; };
  for (let c = 0, e = near ? near.length : index.length / 3; c < e; c++) { const i = near ? near[c] : c * 3; if (index[i] === index[i + 1]) continue; const n = [0, 1, 2].filter((j) => inside(index[i + j])); if (!n.length) continue; const l = n.map((j) => { const k = key(index[i + j]); if (!up.has(k)) up.set(k, k); return k; }); for (let j = 1; j < l.length; j++) up.set(root(l[j]), root(l[0])); if (n.length === 3) mine.push([i, l[0]]); else bad.add(l[0]); }
  const no = new Set([...bad].map(root)), out = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const [i, k] of mine) { if (no.has(root(k))) continue; for (let j = 0; j < 3; j++) { const v = index[i + j]; out.push(v); for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], position[v * 3 + q]); hi[q] = Math.max(hi[q], position[v * 3 + q]); } } index[i + 1] = index[i + 2] = index[i]; }
  if (!out.length) return null; const size = hi.map((v, k) => v - lo[k]); return { list: new Uint32Array(out), mid: lo.map((v, k) => (v + hi[k]) / 2), size, flat: size.indexOf(Math.min(...size)) };
}
/** For each box the triangles with a corner in it, found in one walk through the room: a room has up to 700,000 triangles and more than a hundred things. Boxes lie in a net of half metres */
function nearOf(list, position, index) {
  const net = new Map(), cell = (x, y, z) => (Math.floor(x * 2) + 512) * 1048576 + (Math.floor(y * 2) + 512) * 1024 + Math.floor(z * 2) + 512, near = list.map(() => []);
  list.forEach(({ box: b }, n) => { for (let x = Math.floor(b[0] * 2); x <= Math.floor(b[3] * 2); x++) for (let y = Math.floor(b[1] * 2); y <= Math.floor(b[4] * 2); y++) for (let z = Math.floor(b[2] * 2); z <= Math.floor(b[5] * 2); z++) { const k = cell(x / 2, y / 2, z / 2); if (!net.has(k)) net.set(k, []); net.get(k).push(n); } });
  for (let i = 0; i < index.length; i += 3) for (let j = 0; j < 3; j++) { const v = index[i + j] * 3, x = position[v], y = position[v + 1], z = position[v + 2], here = net.get(cell(x, y, z)); if (here) for (const n of here) { const b = list[n].box, l = near[n]; if (x >= b[0] && x <= b[3] && y >= b[1] && y <= b[4] && z >= b[2] && z <= b[5] && l[l.length - 1] !== i) l.push(i); } }
  return near;
}
/** All loose things of a zone, taken out of its room as read.js hands it over */
export function takeLoose(zone, room) { const list = looseIn(zone), p = room.a.position.array, index = room.a.index.array, near = nearOf(list, p, index); return list.map((o, n) => ({ ...o, ...pick(o, p, index, near[n]) })).filter((o) => o.list); }
