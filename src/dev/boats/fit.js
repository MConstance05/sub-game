// Whether people and things fit into a described submarine (proposed.js, src/boats/multipurpose-inside.js): what stands in somebody's way, where they can get to, how
// much room there is, and what lies in something else. The walk (src/dev/walk) uses the same sums to keep people out of walls, so it can't say anything else than this.
import { pressureAt, boundsOf, insideOf, shared, widthAt } from '../../boats/shape.js';

export const WALL = 0.06; // half of a bulkhead
// A person as an upright post: as wide as the shoulders, thin at the head. Heights with boots on, from the baked figures (people.bin)
export const bodyOf = (height, r = 0.27) => ({ height, h: height + 0.02, r, neck: height * 0.84, head: 0.11 });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// How near an upright line at x, z between two heights comes to the axis of a tube
function gap(t, x, y0, y1, z) {
  const [ax, ay, az, dx, dy, dz, l2] = t; let best = Infinity, y = clamp(ay, y0, y1); // taking turns between the nearest place on either line soon ends at the nearest pair
  for (let i = 0; i < 12; i++) { const k = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / l2, 0, 1), py = ay + dy * k, d = Math.hypot(x - ax - dx * k, z - az - dz * k); y = clamp(py, y0, y1); const e = Math.hypot(d, py - y); if (best - e < 1e-5) return Math.min(best, e); best = e; } return best;
}
const DECKHOLE = 0.42;
// Everything that can be in the way, sorted by where along the boat it is, so that only a few have to be asked
export function space(boat) {
  const solids = (boat.parts ?? []).filter((p) => p.solid !== false && p.kind !== 'free').map((p) => { const b = boundsOf(p); if (!p.tube) return { p, b }; const [a, c, r] = p.tube, d = c.map((v, i) => v - a[i]), l = Math.hypot(...d), cut = Math.min(r, l * 0.45) / l, at = a.map((v, i) => v + d[i] * cut), e = d.map((v) => v * (1 - 2 * cut)); return { p, b, t: [...at, ...e, e[0] ** 2 + e[1] ** 2 + e[2] ** 2], r }; });
  const rows = new Map(); for (const s of solids) for (let i = Math.floor(s.b[2] - 1); i <= Math.floor(s.b[5] + 1); i++) (rows.get(i) ?? rows.set(i, []).get(i)).push(s);
  const heads = boat.rooms.slice(1).map((q) => ({ z: q.from, r: 99 })), light = (boat.walls ?? []).map((w) => ({ z: w.z, y: w.y })), doors = boat.doors ?? [], ladders = boat.ladders ?? [], ends = [boat.rooms[0].from, boat.rooms.at(-1).to];
  const frame = boat.pressure?.frame ?? 0.2, skin = (z) => pressureAt(boat, z) - frame, floors = boat.floors ?? [];
  const on = (f, x, z) => z >= f.from && z <= f.to && (!f.x || (Math.abs(x) >= f.x[0] && Math.abs(x) <= f.x[1])) && Math.abs(x) < widthAt(skin(z), f.y), hole = (y, x, z, wide = DECKHOLE) => ladders.find((l) => l.joins.includes(y) && l.joins[l.joins.length - 1] !== y && Math.abs(x - l.at[0]) < wide && Math.abs(z - l.at[1]) < wide);
  const me = {
    boat, floors, doors, ladders, skin, on, hole,
    floorAt: (x, y, z) => floors.find((f) => Math.abs(f.y - y) < 0.02 && on(f, x, z)) ?? null,
    // The lowest thing over somebody's head, metres above the floor: beams of the next deck, or the hull
    roof(x, y, z) { let top = widthAt(skin(z), x) - y; for (const f of floors) if (f.y > y + 0.5 && on(f, x, z) && !hole(f.y, x, z)) top = Math.min(top, f.y - (f.beams ?? 0.3) - y); return top; },
    // What stops somebody at this place, or null. open: (door) => whether it is open
    stops(x, y, z, who, open = () => true, floor = true) {
      if (floor) { if (!floors.some((f) => f.y === y && on(f, x, z))) return { what: 'no floor' }; if (hole(y, x, z, DECKHOLE + 0.08)) return { what: 'ladder' }; }
      const wide = Math.abs(x), R = skin(z); if (Math.hypot(wide + who.r, y + who.neck) > R || Math.hypot(wide + who.head, y + who.h) > R || Math.hypot(wide + who.r, y + 0.1) > R) return { what: 'hull' };
      for (const f of floors) if (f.y > y + 0.5 && f.y - (f.beams ?? 0.3) < y + who.h && on(f, x, z)) return { what: 'deck above' };
      if (z - who.r < ends[0] || z + who.r > ends[1]) return { what: 'bulkhead' };
      for (const list of [heads, light]) for (const w of list) if (Math.abs(z - w.z) < who.r + WALL && (w.y === undefined || w.y === y)) { const d = doors.find((q) => q.at[2] === w.z && q.at[1] === y && Math.abs(x - q.at[0]) + who.r <= (q.wide ?? 1) / 2 && who.h <= (q.top ?? 9)); if (!d) return { what: 'bulkhead' }; if (!open(d)) return { what: 'door', door: d }; }
      for (const s of rows.get(Math.floor(z)) ?? []) { const { b } = s; if (y + who.h <= b[1] || y + 0.12 >= b[4] || x + who.r <= b[0] || x - who.r >= b[3] || z + who.r <= b[2] || z - who.r >= b[5]) continue; // up to 12 cm one steps over
        if (s.p.box) { const r = y + who.neck < b[1] ? who.head : who.r; if (Math.hypot(x - clamp(x, b[0], b[3]), z - clamp(z, b[2], b[5])) < r) return { what: 'part', part: s.p }; }
        else if (s.p.tube) { if (gap(s.t, x, y + 0.12, y + who.neck, z) < s.r + who.r || gap(s.t, x, y + who.neck, y + who.h - who.head, z) < s.r + who.head) return { what: 'part', part: s.p }; }
        else { const [m, r] = s.p.ball; if (Math.hypot(x - m[0], z - m[2], clamp(m[1], y, y + who.h) - m[1]) < r + who.r) return { what: 'part', part: s.p }; } }
      return null;
    },
  };
  return me;
}

// Everywhere somebody can walk to from one place, over the decks, through the doors and up the ladders, in steps of 10 cm. Returns has(x, y, z), rooms, metres of floor and the ladders used
export function reach(boat, who, { from, step = 0.1, shut = [] } = {}) {
  const s = space(boat), ys = [...new Set(s.floors.map((f) => f.y))], key = (x, y, z) => `${Math.round(x / step)} ${ys.indexOf(y)} ${Math.round(z / step)}`, start = from ?? boat.posts[0].at, seen = new Map(), used = new Set(), todo = [], open = (d) => !shut.includes(d.id);
  const put = (x, y, z) => { x = Math.round(x / step) * step; z = Math.round(z / step) * step; const k = key(x, y, z); if (seen.has(k)) return; const ok = !s.stops(x, y, z, who, open); seen.set(k, ok); if (ok) todo.push([x, y, z]); };
  for (let i = -5; i <= 5 && !todo.length; i++) for (let j = -5; j <= 5 && !todo.length; j++) put(start[0] + i * step, start[1], start[2] + j * step);
  while (todo.length) { const [x, y, z] = todo.pop(); put(x + step, y, z); put(x - step, y, z); put(x, y, z + step); put(x, y, z - step); for (const l of s.ladders) if (!used.has(l.id) && l.joins.includes(y) && Math.hypot(x - l.at[0] - l.off[0], z - l.at[1] - l.off[1]) < 0.15) { if (Math.max(who.r, 0.27) > DECKHOLE) continue; used.add(l.id); for (const q of l.joins) put(l.at[0] + l.off[0], q, l.at[1] + l.off[1]); } }
  const near = (x, y, z, far = 0.45) => { for (let i = -Math.ceil(far / step); i <= far / step; i++) for (let j = -Math.ceil(far / step); j <= far / step; j++) if (Math.hypot(i, j) * step <= far && seen.get(key(x + i * step, y, z + j * step))) return true; return false; };
  const cells = [...seen].filter(([, ok]) => ok).map(([k]) => { const [a, b, c] = k.split(' ').map(Number); return [a * step, ys[b], c * step]; }), places = new Set(cells.map(([, y, z]) => `${boat.rooms.find((r) => z >= r.from && z < r.to)?.id} ${ys.indexOf(y) + 1}`));
  return { near, cells, places: [...places].sort(), ladders: [...used], area: cells.length * step * step };
}
// How wide the narrowest place on the way to each room and deck is, for somebody of this height: the widest post that still gets there
export function narrowest(boat, height, widths = [0.54, 0.6, 0.7, 0.8, 0.9, 1.0]) { const out = {}; for (const w of widths) for (const p of reach(boat, bodyOf(height, w / 2)).places) out[p] = w; return out; }

// Things that lie in one another. Pieces of one thing (the same name before the comma) may touch. Returns [name, name, litres]
export function overlaps(boat, least = 0.002) {
  const l = boat.parts.filter((p) => p.kind !== 'free'), stem = (p) => p.id.split('.').slice(0, 2).join('.').replace(/^(screen|seat)\./, 'desk.'), out = []; const b = l.map(boundsOf);
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { if (stem(l[i]) === stem(l[j]) || [0, 1, 2].some((k) => b[i][k] >= b[j][k + 3] || b[j][k] >= b[i][k + 3])) continue; const v = shared(l[i], l[j], 0.05); if (v > least) out.push({ a: l[i], b: l[j], m3: v }); }
  return out;
}
// What sticks through the pressure hull (or, for `skin`, into its frames) although it isn't meant to: metres. Weapons and sensors have their mouths outside
export function outside(boat, may = ['weapon', 'sensor']) {
  const s = space(boat), out = []; for (const p of boat.parts) { if (may.includes(p.kind) || p.id === 'shaft') continue; const [x0, y0, z0, x1, y1, z1] = boundsOf(p), inn = insideOf(p); let most = 0;
    for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) for (const z of [z0 + 0.01, (z0 + z1) / 2, z1 - 0.01]) { const x = x0 + ((x1 - x0) * (i * 0.998 + 0.012)) / 12, y = y0 + ((y1 - y0) * (j * 0.998 + 0.012)) / 12; if (inn([x, y, z])) most = Math.max(most, Math.hypot(x, y) - s.skin(z)); } if (most > 0.005) out.push({ part: p, by: most }); }
  return out;
}
// Parts that go through a deck or a bulkhead. Decks are cut round silos and engines on purpose, so this is a list to look at, not a list of faults
export function through(boat) {
  const out = []; for (const p of boat.parts) { const [x0, y0, z0, x1, y1, z1] = boundsOf(p); for (const f of boat.floors) { const X = f.x ? [f.x[0], f.x[1]] : [0, 9], hit = [[x0, x1], [-x1, -x0]].some(([a, b]) => Math.max(a, X[0]) < Math.min(b, X[1]) - 0.01); if (hit && y0 < f.y - 0.02 && y1 > f.y - (f.thick ?? 0.05) + 0.02 && z0 < f.to - 0.01 && z1 > f.from + 0.01) out.push([p.id, f.id]); }
    for (const q of boat.rooms.slice(1)) if (z0 < q.from - 0.05 && z1 > q.from + 0.05) out.push([p.id, `bulkhead ${q.id}`]); } return out;
}
// Litres between the outer hull and the pressure hull, and inside the pressure hull, in cubic metres
export function volumes(boat, step = 0.1) { let all = 0, dry = 0; const h = boat.hull.half; for (let z = -h + step / 2; z < h; z += step) { const w = widthAt; void w; const r = hullAt(boat, z), p = pressureAt(boat, z); all += Math.PI * r * r * step; dry += Math.PI * p * p * step; } return { all, dry, between: all - dry }; }
import { radiusAt } from '../../boats/shape.js';
const hullAt = (boat, z) => radiusAt(boat.hull, z);
