// The boat in zones: one deck of one compartment, or a part of it behind a light wall. Each finished zone is a model of its own (src/assets/aboard/<zone>.bin); one without such a file is
// still drawn in grey. Zones are joined by portals: doors, and the openings of the ladders. What is drawn is only what can be seen through them, so everything else costs nothing.
const Y = { 1: [2.84, 6.2], 2: [0.29, 2.84], 3: [-6, 0.29], 0: [-6, 6.2] };
const zone = (id, room, deck, from, to) => ({ id, room, deck, box: [-6, 6, ...Y[deck], from, to] });
// The ways out: a round trunk between its two hatches, and the foot of the sail over the one that leads up to the bridge. They come first, because they lie within the heights of other zones
export const OUTWAYS = { fore: [-42.5, 0.64, 5.3, 6.87], sail: [-18.9, 0.54, 5.47, 7.95], aft: [29.2, 0.64, 5.17, 6.87] }; // z, half width, from, to
const way = (k) => { const [z, r, y0, y1] = OUTWAYS[k]; return { id: `trunk.${k}`, room: `trunk.${k}`, deck: 1, out: true, box: [-r, r, y0, y1, z - r, z + r] }; };
export const ZONES = [
  way('fore'), way('sail'), way('aft'), { id: 'sail', room: 'sail', deck: 1, out: true, box: [-1.6, 1.6, 7.95, 12.28, -20.3, -12.6] }, // out: nobody of the crew lives or works there; the water in the sail is the sea's
  zone('torpedo.1', 'torpedo', 1, -53, -38), zone('torpedo.2', 'torpedo', 2, -53, -38), zone('torpedo.3', 'torpedo', 3, -53, -38),
  zone('cruise.1', 'cruise', 1, -38, -24), zone('cruise.2', 'cruise', 2, -38, -24), zone('cruise.3', 'cruise', 3, -38, -24),
  zone('control', 'command', 1, -24, -12.9), zone('lobby', 'command', 1, -12.9, -7.6), zone('mess', 'command', 2, -24, -15.25), zone('cabins', 'command', 2, -15.25, -7.6), zone('bunks', 'command', 3, -24, -7.6),
  zone('silos.1', 'silos', 1, -7.6, 18.5), zone('silos.2', 'silos', 2, -7.6, 18.5), zone('silos.3', 'silos', 3, -7.6, 18.5),
  zone('reactor', 'reactor', 0, 18.5, 28), zone('auxiliary.1', 'auxiliary', 1, 28, 39), zone('auxiliary.2', 'auxiliary', 2, 28, 39), zone('auxiliary.3', 'auxiliary', 3, 28, 39), zone('engine', 'engine', 0, 39, 54),
];
export const zoneAt = (x, y, z, near = null) => ZONES.find((q) => q.box[4] <= z && z < q.box[5] && q.box[2] <= y && y < q.box[3] && (!q.out || (q.box[0] <= x && x <= q.box[1]))) ?? near;
// What people call them, for the words on doors and ladders
export const NAMES = { 'torpedo.1': 'office and stores', 'torpedo.2': 'forward berths', 'torpedo.3': 'torpedo room', 'cruise.1': 'forward missile room', 'cruise.2': 'forward missile room, middle deck', 'cruise.3': 'forward missile room, lower deck', control: 'control room', lobby: 'lobby', mess: 'mess', cabins: 'cabins', bunks: 'berths', 'silos.1': 'missile room', 'silos.2': 'missile room, middle deck', 'silos.3': 'missile room, lower deck', reactor: 'reactor passage', 'auxiliary.1': 'machinery control', 'auxiliary.2': 'auxiliary machinery', 'auxiliary.3': 'pumps and tanks', engine: 'engine room' };
export const placeAt = (x, y, z) => { const q = zoneAt(x, y, z); return q && { id: q.id, name: NAMES[q.id] ?? q.id }; };
// Each: { id, a, b (names of zones), p: four corners, door: the door's name or null }
export function portalsOf(boat) {
  const out = [], put = (id, p, u, v, door = null) => { const a = zoneAt(...u), b = zoneAt(...v); if (a && b && a !== b) out.push({ id, a: a.id, b: b.id, p, door }); };
  for (const d of boat.doors) { const [x, y, z] = d.at, w = d.wide / 2, l = y + (d.sill ?? 0), h = y + d.top; put(d.id, [[x - w, l, z], [x + w, l, z], [x + w, h, z], [x - w, h, z]], [x, y + 1, z - 0.1], [x, y + 1, z + 0.1], d.kind === 'hatch' ? d.id : null); }
  for (const l of boat.ladders) for (let i = 0; i < l.joins.length - 1; i++) { const [x, z] = l.at, y = l.joins[i], e = 0.47; /* a little wider than the opening */ put(`${l.id}.${i}`, [[x - e, y, z - e], [x + e, y, z - e], [x + e, y, z + e], [x - e, y, z + e]], [x, y + 0.6, z], [x, l.joins[i + 1] + 0.6, z]); }
  for (const [k, [z, r, low, top]] of Object.entries(OUTWAYS)) { const e = r - 0.02, hatch = (w, y, b) => { const a = `trunk.${k}`; out.push({ id: `hatch.${k}.${w}`, a, b, p: [[-e, y, z - e], [e, y, z - e], [e, y, z + e], [-e, y, z + e]], door: `hatch.${k}.${w}` }); }; hatch('low', low, zoneAt(0, low - 0.3, z).id); if (k === 'sail') hatch('top', top, 'sail'); }
  return out;
}
const mul = (m, [x, y, z]) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[3] * x + m[7] * y + m[11] * z + m[15]];
// The part of the picture, -1 to 1, that a portal takes; null if none. Cut at the plane of the eye, so that one right beside it is not lost
export function windowOf(m, p) {
  const q = p.map((v) => mul(m, v)), e = 0.02, out = []; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; if (a[2] > e) out.push(a); if (a[2] > e !== b[2] > e) { const k = (e - a[2]) / (b[2] - a[2]); out.push(a.map((v, j) => v + (b[j] - v) * k)); } }); if (!out.length) return null;
  const x = out.map((v) => v[0] / v[2]), y = out.map((v) => v[1] / v[2]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
}
// Which zones can be seen: from `eye` with the matrix `m` (projection times view, as three.js lists it), through doors that are open. Returns name -> its window in the picture
export function seen(portals, eye, m, open) {
  const start = zoneAt(...eye), out = new Map(); if (!start) return out; const go = (id, r, path) => {
    const o = out.get(id); out.set(id, o ? [Math.min(o[0], r[0]), Math.min(o[1], r[1]), Math.max(o[2], r[2]), Math.max(o[3], r[3])] : r);
    for (const q of portals) { const to = q.a === id ? q.b : q.b === id ? q.a : null; if (!to || path.includes(to) || (q.door && !open(q.door))) continue; const lo = [0, 1, 2].map((i) => Math.min(...q.p.map((v) => v[i])) - 0.3), hi = [0, 1, 2].map((i) => Math.max(...q.p.map((v) => v[i])) + 0.3), inIt = eye.every((v, i) => v > lo[i] && v < hi[i]), w = inIt ? [-1, -1, 1, 1] : windowOf(m, q.p); if (!w) continue;
      const c = [Math.max(r[0], w[0]), Math.max(r[1], w[1]), Math.min(r[2], w[2]), Math.min(r[3], w[3])]; if (c[0] < c[2] && c[1] < c[3]) go(to, c, [...path, to]); }
  }; go(start.id, [-1, -1, 1, 1], [start.id]); return out;
}
export const beside = (portals, id) => portals.filter((q) => q.a === id || q.b === id).map((q) => (q.a === id ? q.b : q.a));
