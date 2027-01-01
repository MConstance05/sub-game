// Every way in which people, water and light get from one place of the boat to another, and every opening in its hull, each with one name for everybody: rules, water, models, crew, blueprint, network.
// Worked out from the description, never written down a second time. docs/submarine-shared.md says who uses what.
//   id, kind       'door.<door>' watertight door, 'way.<door>' opening in a light wall, 'deck.<ladder>.<n>' opening of a ladder in a deck, 'hatch.<trunk>.low' and '.top' the two hatches of a way out, with the small lock 'trunk.<trunk>' between them (people: false, only for loads), 'port.<place>' mouth of a weapon
//   a, b           zones (zones.js) it joins; 'sea' is outside. rooms: the compartments of the two; equal where the water is one
//   at, sill, area middle, height of its lowest edge, square metres that water can take
//   tight          whether it can be shut against water
//   place, part, leaf   only weapons: name in the rules ('c3'), piece of the description ('cruise.3'), moving part of the hull model ('cruise.3')
import { ZONES, zoneAt } from '../aboard/zones.js';

const LEAF = { c: 'cruise', s: 'sam', a: 'anti', n: 'silo', t: 'torpedo', b: 'buoy', d: 'decoy', m: 'mine' };
export const leafOf = (place) => (place[0] === 'p' ? 'seascan' : place[0] === 'r' ? 'launcher' : `${LEAF[place[0]]}.${place.slice(1)}`);
const roomOf = (id) => (id.startsWith('trunk.') ? id : ZONES.find((z) => z.id === id)?.room ?? null), known = new WeakMap();

export function openings(boat) {
  if (known.has(boat)) return known.get(boat); const out = [], put = (o) => out.push({ ...o, rooms: [o.a === 'sea' ? 'sea' : roomOf(o.a), o.b === 'sea' ? 'sea' : roomOf(o.b)] });
  for (const d of boat.doors) { const [x, y, z] = d.at; if (zoneAt(x, y + 1, z - 0.1) === zoneAt(x, y + 1, z + 0.1)) continue; /* a doorway within one zone divides nothing */ const hatch = d.kind === 'hatch', low = y + (d.sill ?? 0); put({ id: `${hatch ? 'door' : 'way'}.${d.id}`, kind: hatch ? 'door' : 'way', of: d.id, a: zoneAt(x, y + 1, z - 0.1).id, b: zoneAt(x, y + 1, z + 0.1).id, at: [x, (low + y + d.top) / 2, z], sill: low, area: d.wide * (d.top - (d.sill ?? 0)), tight: hatch }); }
  for (const l of boat.ladders) for (let i = 0; i < l.joins.length - 1; i++) { const [x, z] = l.at, y = l.joins[i]; if (zoneAt(x, y + 0.6, z) === zoneAt(x, l.joins[i + 1] + 0.6, z)) continue; put({ id: `deck.${l.id}.${i}`, kind: 'deck', of: l.id, a: zoneAt(x, y + 0.6, z).id, b: zoneAt(x, l.joins[i + 1] + 0.6, z).id, at: [x, y, z], sill: y, area: 0.64, tight: false }); }
  for (const t of boat.trunks) { const [x, z] = t.at, area = Math.PI * (t.r - 0.08) ** 2, sail = t.to > 8, top = sail ? boat.casing.y + 0.25 : t.to, zone = zoneAt(x, boat.floors[0].y + 1, z).id, one = (w, a, b, y) => put({ id: `hatch.${t.id}.${w}`, kind: 'hatch', of: t.id, a, b, at: [x, y, z], sill: y, area, tight: true, people: t.id !== 'loading' }); one('low', zone, `trunk.${t.id}`, t.from); one('top', `trunk.${t.id}`, 'sea', top); }
  for (const [k, l] of Object.entries(boat.places)) l.forEach((at, n) => { const place = k + n, p = boat.parts.find((q) => q.for === place); put({ id: `port.${place}`, kind: 'port', of: place, a: p ? inside(boat, p) : 'sea', b: 'sea', at: [...at], sill: at[1], area: p?.tube ? Math.PI * p.tube[2] ** 2 : 1, tight: true, place, part: p?.id ?? null, leaf: leafOf(place) }); });
  known.set(boat, out); return out;
}
// The zone at the inner end of a weapon's tube: where its breech or foot is reached
function inside(boat, p) { const ends = p.tube ? p.tube.slice(0, 2) : [p.box.slice(0, 3)]; const [x, y, z] = ends.reduce((m, q) => (Math.hypot(q[0], q[1]) < Math.hypot(m[0], m[1]) ? q : m)); return zoneAt(x, Math.max(-5.9, Math.min(6.1, y)), z)?.id ?? 'sea'; }
export const opening = (boat, id) => openings(boat).find((o) => o.id === id) ?? null;
export const openingsOf = (boat, zone) => openings(boat).filter((o) => o.a === zone || o.b === zone);
// Compartments that water can pass between, when `open(id)` says which doors and hatches stand open, 'sea' included: [room, room, sill, area, id]
export const passages = (boat, open) => openings(boat).filter((o) => (o.kind === 'door' || o.kind === 'hatch') && open(o.id)).map((o) => [...o.rooms, o.sill, o.area, o.id]);
