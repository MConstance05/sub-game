// Things in a room that can come loose: what stands or hangs there already, and nothing else. Each is a box round it, in the boat's metres. The room takes the triangles inside that box out of its own list when it is made
// (room.js) and draws them where they always were, all together, until the thing comes loose; then each by itself. How they move: damage/drift.js. No three.js here
//   kind: 'floats' (bottles, cushions, insulation, wood), 'sinks' (tins, tools, metal), 'soaks' (paper, cloth, bedding: it floats, fills with water and goes down)
// To add one: { id: 'mess.cup.1', zone: 'mess', box: [x0, y0, z0, x1, y1, z1], kind: 'sinks' }. The box has to hold the whole thing; what only reaches into it stays where it is (test/submarine-loose.test.js looks at that)
import { LOOSE_LIVING } from './loose-living.js';
const SHOWN = new Set(['mess', 'bunks']); // the living quarters' other rooms follow when the owner has approved the damage in the mess; the berths lie below it, and its water runs there
export const LOOSE = [
  ...LOOSE_LIVING.filter((o) => SHOWN.has(o.zone)), // written by tools/boat/model/loose.py
  // what is left on the tables of the mess: the racks with their bottles, cutlery, plates. Left out of the list above, and then they stood upright beside the jet
  { id: 'mess.set.1', zone: 'mess', box: [-1.682, 1.1095, -21.923, -1.426, 1.146, -21.667], kind: 'sinks' },
  { id: 'mess.set.2', zone: 'mess', box: [-1.764, 1.1095, -21.890, -1.704, 1.118, -21.704], kind: 'sinks' },
  { id: 'mess.set.3', zone: 'mess', box: [-4.659, 1.1095, -21.658, -4.301, 1.317, -21.474], kind: 'sinks' },
  { id: 'mess.set.4', zone: 'mess', box: [-2.710, 1.1095, -21.648, -2.350, 1.317, -21.462], kind: 'sinks' },
  { id: 'mess.set.5', zone: 'mess', box: [-2.474, 1.1095, -21.451, -2.410, 1.118, -21.262], kind: 'sinks' },
  { id: 'mess.set.6', zone: 'mess', box: [-2.012, 1.1095, -19.957, -1.896, 1.207, -19.873], kind: 'sinks' },
  { id: 'mess.set.7', zone: 'mess', box: [-4.597, 1.1095, -19.922, -4.189, 1.317, -19.512], kind: 'sinks' },
  { id: 'mess.set.8', zone: 'mess', box: [-2.706, 1.1095, -19.904, -2.354, 1.297, -19.737], kind: 'sinks' },
  { id: 'mess.set.9', zone: 'mess', box: [-4.500, 1.1095, -18.423, -4.199, 1.207, -18.122], kind: 'sinks' },
  { id: 'mess.set.10', zone: 'mess', box: [-4.578, 1.1095, -18.389, -4.555, 1.116, -18.202], kind: 'sinks' },
  { id: 'mess.set.11', zone: 'mess', box: [-4.551, 1.1095, -18.388, -4.523, 1.118, -18.232], kind: 'sinks' },
  { id: 'mess.set.12', zone: 'mess', box: [-1.722, 1.1095, -18.387, -1.647, 1.118, -18.197], kind: 'sinks' },
  { id: 'mess.set.13', zone: 'mess', box: [-2.432, 1.1095, -18.206, -1.904, 1.317, -17.727], kind: 'sinks' },
  { id: 'mess.set.14', zone: 'mess', box: [-4.131, 1.1095, -18.142, -3.773, 1.317, -17.727], kind: 'sinks' },
  { id: 'mess.set.15', zone: 'mess', box: [-1.678, 1.1095, -18.027, -1.377, 1.207, -17.727], kind: 'sinks' },
  { id: 'mess.set.16', zone: 'mess', box: [-3.760, 1.1095, -17.953, -3.681, 1.118, -17.763], kind: 'sinks' },
  { id: 'mess.set.17', zone: 'mess', box: [-1.358, 1.1095, -17.951, -1.292, 1.118, -17.762], kind: 'sinks' },
  { id: 'mess.set.18', zone: 'mess', box: [-1.888, 1.1095, -17.944, -1.814, 1.118, -17.758], kind: 'sinks' },
  { id: 'mess.set.19', zone: 'mess', box: [-4.602, 1.1095, -16.485, -4.191, 1.307, -15.977], kind: 'sinks' },
  { id: 'mess.set.20', zone: 'mess', box: [-2.715, 1.1095, -16.469, -2.199, 1.317, -16.199], kind: 'sinks' },
  { id: 'mess.set.21', zone: 'mess', box: [-4.030, 1.1095, -16.277, -3.914, 1.207, -16.193], kind: 'sinks' },
  { id: 'mess.set.22', zone: 'mess', box: [-5.077, 1.1095, -16.233, -4.821, 1.138, -15.977], kind: 'sinks' },
  { id: 'mess.set.23', zone: 'mess', box: [-2.175, 1.1095, -16.233, -1.919, 1.145, -15.977], kind: 'sinks' },
  { id: 'mess.set.24', zone: 'mess', box: [-4.193, 1.1095, -16.201, -4.160, 1.116, -16.014], kind: 'sinks' },
  { id: 'mess.set.25', zone: 'mess', box: [-1.863, 1.1095, -16.198, -1.842, 1.116, -16.012], kind: 'sinks' },
  { id: 'mess.set.26', zone: 'mess', box: [-4.804, 1.1095, -16.195, -4.734, 1.118, -16.008], kind: 'sinks' },
  { id: 'mess.set.27', zone: 'mess', box: [-1.896, 1.1095, -16.168, -1.868, 1.118, -16.012], kind: 'sinks' },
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
