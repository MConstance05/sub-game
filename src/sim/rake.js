// Gunfire from aircraft against a warship: a jet's cannon, and a helicopter's door gun. Bullets do next to nothing to the hull and never sink it. They
// wreck what stands in the open: close-in guns, missile launchers, radars, masts, and aircraft on deck. What a wrecked part no longer does is up to
// whoever uses it (`works` in shipparts.js). jet.js asks `rake` about every round for every step of its way; a round that hits a ship goes no further.
import { clamp } from './constants.js';
import { build, inShip, afloat } from './shipwreck.js';
import { inCarrier, DECK, STAND, PARKED, SPOTS } from './carrierplan.js';
import { hurt as hurtPart, partNo, pierce, light, works } from './shipparts.js';
import { shotAboard } from './carrierdamage.js';

// How many hits by a pair of cannon rounds each part takes until it is a wreck, and for some how much of it bullets always leave. Parts that are not here are out of reach, below the deck or behind armour
export const TOUGH = {
  carrier: { ciws1: 20, ciws2: 20, ciws3: 20, ram1: 20, ram2: 20, essm1: 26, essm2: 26, radar1: 14, radar2: 14, radar3: 16, dome1: 24, dome2: 24, dome3: 24, lights: 20, radar: [130, 0.5], bridge: [130, 0.4] },
  destroyer: { ciws1: 16, ciws2: 16, radar1: 14, dir1: 14, dir2: 14, dir3: 14, radar: [130, 0.5], mortars1: 18, mortars2: 18, tubes1: 30, tubes2: 30, gun: 70, cells: 55, cells2: 45, bridge: [130, 0.4], funnel1: [130, 0.5], funnel2: [130, 0.5] },
};
const POLE = { carrier: [23.5, 52, 90, 2, 11, 2.2], destroyer: [0, 29, -11.5, 0.8, 7, 0.8] }; // the mast by itself: a blast takes in all that stands on it, a bullet does not
export const RAKE = { hull: 0.003, floor: 10, craft: 3.6, door: 0.3, holes: 0.5 }; // hull: per cent of the hull for each hit, and never below `floor`; craft: per cent of an aircraft on deck; door: how much a round of a door gun does against a pair of the cannon's; holes: how many hits leave one that is drawn
const BLOCKS = [[0, 11, -20, 8, 7, 12], [0, 9.5, 14, 6.5, 2.5, 22], [0, 11.5, 45, 7, 4, 9]]; // the destroyer above its deck, where it stops a bullet: as in `parts`, middle and half its size
const CRAFT = { jet: [4.4, 2, 8.6], heli: [1.7, 1.9, 7] }, ROOM = 0.5, SKIN = 3; // SKIN: a part this close behind the plating is what the round was meant for; half the width, height and length of an aircraft with folded wings. ROOM: metres that a hit may miss a part by

// Where a line from `p` along `u` enters a box, in metres, or Infinity. h: which way the box looks
export function enters(p, u, [x, y, z, a, b, c], h = 0, room = 0) {
  const s = Math.sin(h), k = Math.cos(h), dx = p.x - x, dz = p.z - z, o = [dx * k + dz * s, p.y - y, dz * k - dx * s], d = [u.x * k + u.z * s, u.y, u.z * k - u.x * s], half = [a + room, b + room, c + room]; let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) { if (Math.abs(d[i]) < 1e-9) { if (Math.abs(o[i]) > half[i]) return Infinity; continue; } const m = (-half[i] - o[i]) / d[i], n = (half[i] - o[i]) / d[i]; t0 = Math.max(t0, Math.min(m, n)); t1 = Math.min(t1, Math.max(m, n)); }
  return t0 <= t1 ? t0 : Infinity;
}
// The aircraft that stand on a carrier, as boxes: parked: which of those that never fly are whole, spots: on which spots one of the air wing stands
export const craftBox = (kind, x, z, y = DECK + STAND[kind]) => [x, y, z, ...CRAFT[kind]];
function standing(q) {
  if (q.cls !== 'carrier') return q.pad ? [{ hawk: true, kind: 'heli', h: 0, box: [0, 11, 65, ...CRAFT.heli] }] : [];
  const list = []; PARKED.forEach((s, i) => { if (q.parked[i] === 1) list.push({ park: i, kind: s.kind, h: s.h, box: craftBox(s.kind, s.x, s.z) }); });
  for (const w of q.wing) if (w.at === 'deck' && !w.craft && w.spot) { const s = SPOTS.find((o) => o.name === w.spot); list.push({ w, s, kind: w.kind, h: s.h, box: craftBox(w.kind, s.x, s.z) }); }
  for (const m of q.movers ?? []) if (!m.dead) list.push({ m, kind: m.kind, h: m.h, box: craftBox(m.kind, m.x, m.z, m.y) }); return list;
}
// The plating itself. The carrier's shape is in carrierplan.js; the destroyer is its hull and the blocks on it, and between them a bullet flies on
function plating(q, p, u, far) {
  let best = Infinity; const T = build(q), H = T.length / 2, big = q.cls === 'carrier'; if (!big) for (const b of BLOCKS) best = Math.min(best, enters(p, u, b));
  const solid = big ? (l) => inCarrier(l) : (l) => Math.abs(l.z) < H && l.y < 7 && l.y > -T.draught && Math.abs(l.x) < (T.beam / 2) * clamp((l.z + H) / 32, 0, 1) ** 0.6;
  for (let t = 0; t < Math.min(far, best); t += 1.2) if (solid({ x: p.x + u.x * t, y: p.y + u.y * t, z: p.z + u.z * t })) return t; return best;
}
// What a round meets first on ship `q`, on its way from `b` along (ux, uy, uz) for `L` metres, or null when it flies past
function meetsFirst(q, b, ux, uy, uz, L) {
  const T = build(q); if (Math.hypot(b.x + (ux * L) / 2 - q.x, b.z + (uz * L) / 2 - q.z) > T.length / 2 + L / 2 + 12 || Math.min(b.y, b.y + uy * L) > 66) return null;
  const p = inShip(q, b), e = inShip(q, { x: b.x + ux * L, y: b.y + uy * L, z: b.z + uz * L }), u = { x: (e.x - p.x) / L, y: (e.y - p.y) / L, z: (e.z - p.z) / L }, kind = q.cls ?? 'destroyer', tough = TOUGH[kind]; let t = L, what = null;
  for (const o of standing(q)) { const d = enters(p, u, o.box, o.h); if (d < t) { t = d; what = o; } }
  T.parts.forEach((o, i) => { if (!tough[o[0]] || q.parts[i] <= 0) return; const d = enters(p, u, o[0] === 'radar' ? POLE[kind] : o.slice(1), 0, ROOM); if (d < t) { t = d; what = { part: i, name: o[0] }; } });
  const d = plating(q, p, u, t); if (d < t - SKIN) { t = d; what = {}; }
  return what && { q, t, what, u, p: { x: p.x + u.x * t, y: p.y + u.y * t, z: p.z + u.z * t } };
}
// The first warship in the way of the round `b`, which flies from b.x, b.y, b.z along (ux, uy, uz) for `L` metres, or null. t: how far off. b.gun: 'door' for a door gun, otherwise the cannon
export function inWay(g, b, ux, uy, uz, L) {
  let hit = null; for (const q of g.traffic) if (q.war && q.cid !== b.by && afloat(q)) { const o = meetsFirst(q, b, ux, uy, uz, L); if (o && (!hit || o.t < hit.t)) hit = o; } return hit;
}
// The same, and it does its harm. True when a warship stopped it
export function rake(g, b, ux, uy, uz, L) { const hit = inWay(g, b, ux, uy, uz, L); if (hit) strikes(g, b, hit); return !!hit; }
export function strikes(g, b, { q, what, p, u }) {
  if (q.lost || g.sameSide(q.cid, b.by)) return; const k = b.gun === 'door' ? RAKE.door : 1, big = q.cls === 'carrier'; if (q.hull > RAKE.floor) q.hull = Math.max(RAKE.floor, q.hull - RAKE.hull * k); q.struck = g.time;
  if (g.random() < RAKE.holes * k && !what.kind) pierce(q, p, u);
  if (what.kind) { if (big) shotAboard(g, q, what, RAKE.craft * k, b.by); else hawkHit(g, q, RAKE.craft * k, b.by); return; }
  if (what.part === undefined) return; const [n, least = 0] = [TOUGH[q.cls ?? 'destroyer'][what.name]].flat(); hurtPart(q, what.part, k / n, least);
  if (q.parts[what.part] > 0) return; const [, x, y, z] = build(q).parts[what.part]; light(q, x, y, z, 0.02); wrecked(g, q, what.name, x, y, z, b.by);
}
const r1 = (v) => Math.round(v * 10) / 10;
function wrecked(g, q, k, x, y, z, by) { const s = Math.sin(q.hdg), c = Math.cos(q.hdg); g.emit({ e: 'raked', i: q.id, k, own: by, x: r1(q.x + x * c - z * s), y: r1(q.y + y), z: r1(q.z + x * s + z * c), ...(q.cls && { cl: 1 }) }); }
// The destroyer's own helicopter, where it stands on its pad. It burns there, and the pad with it until the crew has mended it
function hawkHit(g, q, harm, by) { q.hawkHp = (q.hawkHp ?? 100) - harm; if (q.hawkHp > 0) return; q.hawkHp = 100; q.hawk.lost = true; q.pad = 0; hurtPart(q, partNo('pad'), 0.5, 0.45); light(q, 0, 9, 65, 0.6); wrecked(g, q, 'heli', 0, 10, 65, by); }

// What the computer's jets aim at when only their guns are left: a weapon or radar that still works, or an aircraft on deck. A place in the ship's own directions
export function softSpot(g, q) {
  const T = build(q), tough = TOUGH[q.cls ?? 'destroyer'], list = T.parts.filter((o) => tough[o[0]] && !Array.isArray(tough[o[0]]) && works(q, o[0]) > 0).map((o) => ({ x: o[1], y: o[2], z: o[3] }));
  for (const o of standing(q)) list.push({ x: o.box[0], y: o.box[1], z: o.box[2] }); return list.length ? list[Math.floor(g.random() * list.length)] : null;
}
