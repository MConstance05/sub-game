// From descriptions to plain grey shapes, in the boat's own metres, for the grey hull in the viewer (blockout.js) and the walk through it (src/dev/walk). Everything
// of one layer becomes one mesh; a colour for each point, and in `room` the number of its room, so that one of them can be lit up without a mesh of its own
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { radiusAt, pressureAt, widthAt } from '../../boats/shape.js';

export const INK = { weapon: 0xb9695a, stores: 0xc79a7a, sensor: 0x7f9fc4, control: 0x7fb5a5, seat: 0x5e7f78, crew: 0xc2b48c, power: 0xc9a44a, drive: 0xb58a55, machine: 0x9c9c7a, shield: 0x8c8c94, safety: 0xd2703c, free: 0x8fc27f, wall: 0xc8cdd0, pipe: 0xa7adb0, duct: 0xb9bfc1, cable: 0x4e565b, fitting: 0x7f8a90, hull: 0x9aa3a8, pressure: 0xaeb6ba, frame: 0x8b9498, head: 0xc8cdd0, deck: 0xa9afb2, door: 0xd9a441, ladder: 0xe0b85a, trunk: 0xd9a441, tank: 0x5f9cc4, casing: 0x8d979c, opening: 0x59636a };
const C = new THREE.Color(), steps = (a, b, d) => { const n = Math.max(1, Math.ceil((b - a) / d)); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
// Gives a geometry its colour and room and leaves out what the grey shapes don't need
export function paint(g, colour, room = 0) { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, c = new Float32Array(n * 3), r = new Float32Array(n).fill(room); C.set(colour); for (let i = 0; i < n; i++) C.toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('room', new THREE.BufferAttribute(r, 1)); return g; }
export const joined = (l) => (l.length ? mergeGeometries(l) : null);
export const roomNo = (boat, z) => boat.rooms.findIndex((q) => z >= q.from && z < q.to) + 1;

const Y = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), v = new THREE.Vector3(), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
export const boxOf = ([x, y, z, w, h, l]) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);
export function tubeOf(a, b, r, { open = 0, round = 28 } = {}) { // open: thickness of the wall, for one that is hollow
  v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = v.length(); m.compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q.setFromUnitVectors(Y, v.normalize()), one); if (!open) return new THREE.CylinderGeometry(r, r, l, round).applyMatrix4(m);
  const i = r - open, h = l / 2; return new THREE.LatheGeometry([[i, -h], [r, -h], [r, h], [i, h], [i, -h]].map(([x, y]) => new THREE.Vector2(x, y)), round).toNonIndexed().applyMatrix4(m);
}
const flat = (g) => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g; };
// A skin of rings: at(z, i) gives [x, y] for the i-th of n points round it
function skin(zs, n, at, inside = false) {
  const p = []; const put = (a, b, c) => { for (const t of inside ? [a, b, c] : [a, c, b]) p.push(...t); }; const rings = zs.map((z) => Array.from({ length: n + 1 }, (_, i) => [...at(z, i % n), z])); for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < n; i++) { const [a, b, c, d] = [rings[j][i], rings[j][i + 1], rings[j + 1][i + 1], rings[j + 1][i]]; put(a, b, c); put(a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2)); return smooth(g);
}
function smooth(g) { // soft along the round, from points that lie on each other
  g.computeVertexNormals(); const P = g.attributes.position, N = g.attributes.normal, sum = new Map(), key = (i) => `${P.getX(i).toFixed(3)} ${P.getY(i).toFixed(3)} ${P.getZ(i).toFixed(3)}`; for (let i = 0; i < P.count; i++) { const k = key(i), s = sum.get(k) ?? sum.set(k, [0, 0, 0]).get(k); s[0] += N.getX(i); s[1] += N.getY(i); s[2] += N.getZ(i); }
  for (let i = 0; i < P.count; i++) { const s = sum.get(key(i)), l = Math.hypot(...s) || 1, d = (s[0] * N.getX(i) + s[1] * N.getY(i) + s[2] * N.getZ(i)) / l; if (d > 0.75) N.setXYZ(i, s[0] / l, s[1] / l, s[2] / l); } return g;
}
const ring = (r, n = 72) => (z, i) => { const a = (i / n) * Math.PI * 2; return [Math.sin(a) * r(z), Math.cos(a) * r(z)]; };

// ---- the hulls
export const CAP = 0.05; // plating of the pressure hull as it is drawn
export function outerHull(boat) {
  const { hull, casing: k, sail: s } = boat, h = hull.half, zs = [...steps(-h, hull.nose.from, 0.5), ...steps(hull.nose.from, hull.tail.from, 3).slice(1), ...steps(hull.tail.from, h, 0.8).slice(1)], n = 144, out = [];
  const at = (z, i) => { let a = (i / n) * Math.PI * 2; const r = radiusAt(hull, z); let x = Math.sin(a) * r, y = Math.cos(a) * r; if (k && y > 0) { const on = Math.min(1, Math.max(0, Math.min(z - (k.from - k.ends), k.to + k.ends - z) / k.ends)), u = on * on * (3 - 2 * on), w = Math.abs(x), top = w < k.wide ? k.y : k.y + (w - k.wide) * -1.6; if (u > 0 && top > y) y += (top - y) * u; } return [x, y]; };
  out.push(paint(skin(zs, n, at), INK.hull)); const tail = radiusAt(hull, h); if (tail > 0.05) out.push(paint(new THREE.CylinderGeometry(0.15, tail, 1.6, 48).rotateX(Math.PI / 2).translate(0, 0, h + 0.8), INK.hull));
  const L = s.to - s.from, mid = (s.from + s.to) / 2, wing = (y) => { const f = (y - 5) / (s.top - 5), l = L * (1.05 - 0.07 * f), w = s.wide * (1.12 - 0.12 * f); return Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2, c = Math.cos(a), t = Math.sin(a); return [Math.sign(t) * Math.abs(t) ** 0.8 * w * (c > 0 ? 1 - 0.35 * c ** 2 : 1 - 0.1 * c ** 2), y, mid + 0.1 * f * L - c * (l / 2)]; }); };
  const ys = [hull.radius - 0.2, 6.6, 9, 11.5, s.top - 0.35, s.top - 0.08, s.top], R = ys.map(wing); R[5] = R[5].map(([x, y, z]) => [x * 0.95, y, mid + (z - mid) * 0.985]); R[6] = R[6].map(([x, y, z]) => [x * 0.86, y, mid + (z - mid) * 0.96]); const p = []; for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < 40; i++) { const e = (i + 1) % 40; p.push(...R[j][i], ...R[j + 1][i], ...R[j + 1][e], ...R[j][i], ...R[j + 1][e], ...R[j][e]); } for (let i = 1; i < 39; i++) p.push(...R[6][0], ...R[6][i + 1], ...R[6][i]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2)); out.push(paint(smooth(g), INK.casing));
  for (const f of boat.fins ?? []) for (const e of [-1, 1]) { const o = new THREE.Shape(f.shape.map(([z, d]) => new THREE.Vector2(z, d))), t = f.at, b = new THREE.ExtrudeGeometry(o, { depth: t * 0.4, bevelEnabled: true, bevelThickness: t * 0.3, bevelSize: t * 0.45, bevelOffset: -t * 0.45, bevelSegments: 3 }).translate(0, 0, -t * 0.2); // drawn in z and outwards, then stood up
    const M = new THREE.Matrix4(); if (f.up) M.set(0, 0, 1, 0, 0, e, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1); else M.set(0, e, 0, 0, 0, 0, 1, f.y ?? 0, 1, 0, 0, 0, 0, 0, 0, 1); const w = b.toNonIndexed().applyMatrix4(M); if (M.determinant() < 0) turnRound(w); out.push(paint(w, INK.casing)); }
  const d = boat.drive; if (d) { if (d.duct) out.push(paint(flat(new THREE.LatheGeometry([[d.radius + 0.1, d.duct[0]], [d.radius + 0.42, d.duct[0] + 0.5], [d.radius + 0.3, d.duct[1]], [d.radius + 0.08, d.duct[1] - 0.05], [d.radius + 0.1, d.duct[0]]].map(([x, y]) => new THREE.Vector2(x, y)), 64).rotateX(Math.PI / 2)), INK.casing));
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; out.push(paint(new THREE.BoxGeometry(0.75, d.radius, 0.09).rotateY(0.7).translate(0, d.radius / 2, 0).rotateZ(a).translate(0, 0, d.z), INK.opening)); } }
  for (const t of boat.masts ?? []) out.push(paint(tubeOf([t.at[0], s.top - 0.5, t.at[1]], [t.at[0], s.top + 3.4, t.at[1]], t.r), INK.casing));
  return joined(out);
}
function turnRound(g) { for (const a of Object.values(g.attributes)) for (let i = 0; i < a.count; i += 3) for (let k = 0; k < a.itemSize; k++) { const t = a.getComponent(i + 1, k); a.setComponent(i + 1, k, a.getComponent(i + 2, k)); a.setComponent(i + 2, k, t); } const N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); }
// Lids and doors in the outer hull, where the description says a weapon leaves
export function openings(boat) {
  const out = [], P = boat.places, of = (k) => boat.parts.find((p) => p.for === k); for (const [k, l] of Object.entries(P)) l.forEach(([x, y, z], i) => { const p = of(k + i); if (p?.box) { out.push(paint(boxOf([x, y + 0.02, z, p.box[3], 0.12, p.box[5]]), INK.opening)); return; } if (!p?.tube) return; const [a, b, r] = p.tube, near = Math.hypot(a[0] - x, a[1] - y, a[2] - z) < Math.hypot(b[0] - x, b[1] - y, b[2] - z), [e, f] = near ? [b, a] : [a, b], l2 = Math.hypot(...f.map((c, j) => c - e[j])), u = f.map((c, j) => (c - e[j]) / l2); out.push(paint(tubeOf([x, y, z].map((c, j) => c - u[j] * 0.35), [x, y, z].map((c, j) => c + u[j] * 0.06), r * 1.06), INK.opening)); });
  return joined(out);
}
export function pressureHull(boat) {
  const { rooms, pressure: p } = boat, a = p?.from ?? rooms[0].from, b = p?.to ?? rooms.at(-1).to, zs = [...(p ? steps(a + 0.02, a + p.cap, 0.25) : [a]), ...steps(p ? a + p.cap : a, b, 1).slice(1)], r = (z) => pressureAt(boat, z), out = [paint(skin(zs, 72, ring(r)), INK.pressure), paint(skin(zs, 72, ring((z) => Math.max(0, r(z) - CAP)), true), INK.pressure)];
  for (const [z, s] of p ? [[b, 1]] : [[a, -1], [b, 1]]) out.push(paint(new THREE.CylinderGeometry(r(z), r(z), 0.1, 72).rotateX(Math.PI / 2).translate(0, 0, z - s * 0.05), INK.pressure)); return joined(out);
}
// Only what one sees of the pressure hull from inside, for one room
export function lining(boat, a, b) {
  const p = boat.pressure, z0 = Math.max(a, p.from + 0.05), z1 = Math.min(b, p.to), r = (z) => Math.max(0, pressureAt(boat, z) - CAP), n = roomNo(boat, (a + b) / 2), out = [paint(skin(steps(z0, z1, z0 < p.from + p.cap ? 0.25 : 1.5), 72, ring(r), true), INK.pressure, n)];
  if (b >= p.to) out.push(paint(new THREE.CircleGeometry(r(p.to), 64).rotateY(Math.PI).translate(0, 0, p.to - 0.05), INK.pressure, n)); return joined(out);
}
export function frames(boat, from = -99, to = 99) { const p = boat.pressure, out = []; if (!p) return null; for (let z = p.from + p.cap; z < p.to; z += p.step) { if (z < from || z > to || boat.rooms.some((q) => Math.abs(q.from - z) < 0.12)) continue; const r = pressureAt(boat, z) - 0.02, i = r - p.frame + 0.06; out.push(paint(flat(new THREE.LatheGeometry([[i, -0.02], [r, -0.02], [r, 0.02], [i, 0.02], [i, -0.02]].map(([x, y]) => new THREE.Vector2(x, y)), 64).rotateX(Math.PI / 2).translate(0, 0, z)), INK.frame, roomNo(boat, z)), paint(flat(new THREE.LatheGeometry([[i - 0.02, -0.07], [i, -0.07], [i, 0.07], [i - 0.02, 0.07], [i - 0.02, -0.07]].map(([x, y]) => new THREE.Vector2(x, y)), 64).rotateX(Math.PI / 2).translate(0, 0, z)), INK.frame, roomNo(boat, z))); } return joined(out); }

// ---- inside
const doorShape = (d, S = THREE.Path, more = 0) => { const w = d.wide / 2 + more, y0 = d.at[1] + (d.sill ?? 0) - more, y1 = d.at[1] + d.top + more, x = d.at[0], c = d.kind === 'hatch' ? 0.2 + more : 0.02, p = new S(); p.moveTo(x - w + c, y0); p.lineTo(x + w - c, y0); p.quadraticCurveTo(x + w, y0, x + w, y0 + c); p.lineTo(x + w, y1 - c); p.quadraticCurveTo(x + w, y1, x + w - c, y1); p.lineTo(x - w + c, y1); p.quadraticCurveTo(x - w, y1, x - w, y1 - c); p.lineTo(x - w, y0 + c); p.quadraticCurveTo(x - w, y0, x - w + c, y0); return p; };
const roundDoor = (d) => { const p = new THREE.Path(); p.absellipse(d.at[0], d.at[1], d.wide / 2, d.high / 2, 0, Math.PI * 2); return p; };
export function bulkheads(boat, near = () => true) {
  const out = []; for (const q of boat.rooms.slice(1)) { if (!near(q.from)) continue; const s = new THREE.Shape(), r = pressureAt(boat, q.from) - 0.03; s.absarc(0, 0, r, 0, Math.PI * 2); for (const d of boat.doors.filter((e) => Math.abs(e.at[2] - q.from) < 0.4 && e.kind !== 'opening')) s.holes.push(d.high ? roundDoor(d) : doorShape(d, THREE.Path, 0.03)); out.push(paint(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false, curveSegments: 48 }).translate(0, 0, q.from - 0.06), INK.head)); }
  for (const w of boat.walls ?? []) { if (!near(w.z)) continue; const r = pressureAt(boat, w.z) - 0.05, x = widthAt(r, w.y), s = new THREE.Shape(), a = Math.asin(w.y / r); s.moveTo(-x, w.y); s.absarc(0, 0, r, Math.PI - a, a, true); s.lineTo(-x, w.y); for (const d of boat.doors.filter((e) => e.at[2] === w.z)) s.holes.push(doorShape({ ...d, sill: 0.01 })); out.push(paint(new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false, curveSegments: 32 }).translate(0, 0, w.z - 0.03), INK.head, roomNo(boat, w.z))); }
  return joined(out);
}
// From which height to which there is floor: what lies in its way is cut out only where people come up a ladder; silos and tubes simply stand through it
export function decks(boat, near = () => true) { // near(z, floor)
  const out = []; for (const f of boat.floors) { if (!near((f.from + f.to) / 2, f)) continue; const w = (z) => widthAt(pressureAt(boat, z) - 0.06, f.y) - 0.01, thick = f.thick ?? 0.06, room = roomNo(boat, (f.from + f.to) / 2); for (const s of f.x && f.x[0] > 0 ? [-1, 1] : [0]) {
    const zs = steps(f.from, f.to, 0.5), hi = (z) => Math.min(w(z), f.x?.[1] ?? 99), edge = s ? [...zs.map((z) => [f.x[0], z]), ...zs.slice().reverse().map((z) => [Math.max(hi(z), f.x[0]), z])].map(([x, z]) => [x * s, z]) : [...zs.map((z) => [-hi(z), z]), ...zs.slice().reverse().map((z) => [hi(z), z])], o = new THREE.Shape(edge.map(([x, z]) => new THREE.Vector2(x, -z)));
    for (const l of boat.ladders ?? []) if (l.joins.includes(f.y) && l.joins.at(-1) !== f.y && l.at[1] > f.from && l.at[1] < f.to && !s) { const e = 0.4, h = new THREE.Path(); h.moveTo(l.at[0] - e, -l.at[1] - e); h.lineTo(l.at[0] + e, -l.at[1] - e); h.lineTo(l.at[0] + e, -l.at[1] + e); h.lineTo(l.at[0] - e, -l.at[1] + e); h.lineTo(l.at[0] - e, -l.at[1] - e); o.holes.push(h); }
    out.push(paint(new THREE.ExtrudeGeometry(o, { depth: thick, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, f.y - thick, 0), INK.deck, room));
    if (f.beams) for (let z = Math.ceil(f.from / 1.5) * 1.5 + 0.4; z < f.to - 0.1; z += 1.5) { if ((boat.ladders ?? []).some((l) => l.joins.includes(f.y) && Math.abs(l.at[1] - z) < 0.5)) continue; const x = hi(z) - 0.04, [a, b] = s ? [f.x[0], x] : [-x, x]; if (b - a < 0.2) continue; const h = f.beams - thick, mid = ((a + b) / 2) * (s || 1); out.push(paint(boxOf([mid, f.y - thick - h / 2, z, b - a, h, 0.04]), INK.frame, room), paint(boxOf([mid, f.y - f.beams + 0.01, z, b - a, 0.02, 0.14]), INK.frame, room)); }
  } } return joined(out);
}
export function doorFrames(boat, near = () => true) { const out = []; for (const d of boat.doors) { if (d.kind === 'opening' || !near(d.at[2])) continue; const s = d.high ? new THREE.Shape() : doorShape(d, THREE.Shape, 0.07); if (d.high) { s.absellipse(d.at[0], d.at[1], d.wide / 2 + 0.07, d.high / 2 + 0.07, 0, Math.PI * 2); s.holes.push(roundDoor(d)); } else s.holes.push(doorShape(d)); out.push(paint(new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, d.at[2] - 0.12), INK.door)); } return joined(out); }
// The leaf of a watertight door, hinged on its port side: turn it about y. It opens towards the stern
export function doorLeaf(d) { const s = doorShape({ ...d, at: [d.wide / 2 + 0.05, 0, 0] }, THREE.Shape, 0.05), wheel = new THREE.TorusGeometry(0.17, 0.02, 8, 24).translate(d.wide / 2 + 0.05, 1.05, 0.08); return joined([paint(new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, 0), INK.door), paint(wheel, INK.opening), paint(tubeOf([d.wide / 2 + 0.05, 1.05, 0.03], [d.wide / 2 + 0.05, 1.05, 0.09], 0.025), INK.opening), ...[0, 1, 2].map((i) => paint(new THREE.BoxGeometry(0.34, 0.025, 0.02).rotateZ((i * Math.PI) / 3).translate(d.wide / 2 + 0.05, 1.05, 0.08), INK.opening))]); }
export const hinge = (d) => [d.at[0] - d.wide / 2 - 0.05, d.at[1], d.at[2] + 0.12];
export function ladders(boat, near = () => true) { const out = []; for (const l of boat.ladders ?? []) { if (!near(l.at[1])) continue; const y0 = Math.min(...l.joins), y1 = Math.max(...l.joins) + 1, x = l.at[0] - Math.sign(l.off[0]) * 0.22, z = l.at[1]; for (const s of [-1, 1]) out.push(paint(tubeOf([x, y0, z + s * 0.22], [x, y1, z + s * 0.22], 0.025, { round: 10 }), INK.ladder, roomNo(boat, z))); for (let y = y0 + 0.28; y < y1; y += 0.28) out.push(paint(tubeOf([x, y, z - 0.22], [x, y, z + 0.22], 0.016, { round: 8 }), INK.ladder, roomNo(boat, z))); }
  for (const t of boat.trunks ?? []) if (near(t.at[1])) out.push(paint(tubeOf([t.at[0], t.from, t.at[1]], [t.at[0], t.to, t.at[1]], t.r, { open: 0.05 }), INK.trunk)); return joined(out); }
export function tanks(boat) { const out = []; for (const t of boat.tanks ?? []) { const zs = steps(t.from, t.to, 0.5), r = (z) => Math.max(t.inner + 0.05, radiusAt(boat.hull, z) - 0.12); out.push(paint(skin(zs, 72, ring(r)), INK.tank), paint(skin(zs, 72, ring(() => t.inner), true), INK.tank)); for (const [z, s] of [[t.from, -1], [t.to, 1]]) { const g = new THREE.RingGeometry(t.inner, r(z), 72).toNonIndexed(); if (s < 0) g.rotateY(Math.PI); out.push(paint(g.translate(0, 0, z), INK.tank)); } } return joined(out); }

// ---- things: what a part looks like, always inside the solid that the description gives it
export function looks(p) {
  if (p.ball) return [new THREE.SphereGeometry(p.ball[1], 40, 24).translate(...p.ball[0])]; if (p.tube) return [tubeOf(...p.tube, p.look === 'pipe' ? { round: 8 } : {})]; const [x, y0, z, w, h0, l] = p.box, y = y0 + 0.003, h = h0 - 0.006, lo = y - h / 2, /* a little off the floor, so that the two don't flicker */ B = (...a) => boxOf(a);
  if (p.look === 'seat') { const s = Math.sin(p.facing ?? 0), c = Math.cos(p.facing ?? 0), a = [B(x, lo + h - 0.04, z, w, 0.08, l), tubeOf([x, lo, z], [x, lo + h - 0.08, z], 0.05), B(x, lo + 0.02, z, w * 0.8, 0.04, l * 0.8)], b = new THREE.BoxGeometry(0.42, 0.5, 0.06).translate(0, lo + h + 0.28, 0.21).rotateY(-Math.atan2(s, c)).translate(x, 0, z); return [...a, b]; }
  if (p.look === 'valve') return [new THREE.TorusGeometry(0.09, 0.014, 5, 14).rotateX(Math.PI / 2).translate(x, y0 - 0.17, z), tubeOf([x, y0 - 0.18, z], [x, y0, z], 0.018, { round: 6 }), B(x, y0, z, 0.12, 0.12, 0.14), new THREE.BoxGeometry(0.17, 0.012, 0.02).translate(x, y0 - 0.17, z)];
  if (p.look === 'bunk') return [0, 1, 2].flatMap((i) => [B(x, lo + 0.3 + i * 0.66, z, w, 0.06, l), B(x, lo + 0.38 + i * 0.66, z, w * 0.9, 0.1, l * 0.96)]).concat([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => B(x + a * (w / 2 - 0.03), y, z + b * (l / 2 - 0.03), 0.05, h, 0.05)));
  if (p.look === 'mess') return [B(x, lo + h - 0.03, z, w, 0.05, l * 0.42), ...[-1, 1].flatMap((s) => [B(x, lo + 0.43, z + s * l * 0.38, w, 0.05, l * 0.2), B(x - w * 0.3, lo + 0.2, z + s * l * 0.38, 0.06, 0.4, l * 0.16), B(x + w * 0.3, lo + 0.2, z + s * l * 0.38, 0.06, 0.4, l * 0.16)]), B(x, lo + h / 2, z, 0.12, h, 0.12)];
  if (p.look === 'table') return [B(x, lo + h - 0.07, z, w, 0.14, l), B(x, lo + (h - 0.14) / 2, z, w * 0.7, h - 0.14, l * 0.8), B(x, lo + 0.05, z, w * 0.8, 0.1, l * 0.9)];
  if (p.look === 'desk') { const s = Math.sign(x); return [B(x, lo + h - 0.03, z, w, 0.06, l), B(x + s * 0.1, y - 0.03, z, w - 0.2, h - 0.06, l)]; }
  if (p.look === 'screen') { const s = Math.sign(x); return [0, 1].map((i) => new THREE.BoxGeometry(0.05, h * 0.94, l * 0.48).rotateZ(s * (p.lean ?? 0.2)).translate(x, y, z + (i - 0.5) * l * 0.5)); }
  if (p.look === 'helm') return [B(x, lo + 0.78, z + l * 0.1, w, 0.06, l * 0.8), B(x, lo + 0.35, z - l * 0.25, w, 0.7, l * 0.3), ...[-1, 1].map((s) => new THREE.BoxGeometry(w * 0.47, 0.34, 0.05).rotateX(0.35).translate(x + s * w * 0.25, lo + h - 0.17, z - l * 0.2))];
  return [B(x, y, z, w, h, l)];
}
export const partShapes = (boat, list) => joined(list.flatMap((p) => { const z = p.box?.[2] ?? p.ball?.[0][2] ?? (p.tube[0][2] + p.tube[1][2]) / 2; return looks(p).map((g) => paint(g, INK[p.kind] ?? INK.machine, roomNo(boat, z))); }));

// ---- people
let folk = null; const HUE = [[0.80, 0.60, 0.48], [0.9, 0.9, 0.88], [0.16, 0.12, 0.10], [0.20, 0.33, 0.45], [0.10, 0.10, 0.11]];
export const HEIGHTS = [1.66, 1.79, 1.92], CLOTH = { 1.66: [0.14, 0.42, 0.40], 1.79: [0.62, 0.42, 0.10], 1.92: [0.55, 0.20, 0.13] }; // overalls in a colour for each height, so that they can be told apart in a drawing
export async function loadPeople(url) { const raw = url instanceof ArrayBuffer ? url : url.startsWith?.('data:') ? Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer /* the walk as one file (tools/boat/page.mjs) may fetch nothing */ : await (await fetch(url)).arrayBuffer(); const n = new DataView(raw).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), four = (v) => (v + 3) & ~3; let at = 4 + n; const index = new Uint16Array(raw, at, J.triangles * 3); at = four(at + index.byteLength); const kinds = new Uint8Array(raw, at, J.points); at = four(at + kinds.length); folk = { index, kinds, list: J.figures.map((f, i) => ({ ...f, p: new Int16Array(raw, at + i * four(J.points * 6), J.points * 3) })), made: new Map() }; return folk.list; }
export function figure(height, pose, room = 0) { // looks to the bow, feet at 0
  const id = `${height} ${pose}`; if (!folk.made.has(id)) { const f = folk.list.find((e) => e.height === height && e.pose === pose), g = new THREE.BufferGeometry(), c = new Float32Array(f.p.length); for (let i = 0; i < folk.kinds.length; i++) { const k = folk.kinds[i], h = k === 3 ? CLOTH[height] : HUE[k]; c.set(h, i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(f.p, (v) => v / 1000), 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(new THREE.BufferAttribute(folk.index, 1)); g.computeVertexNormals(); folk.made.set(id, g); }
  const g = folk.made.get(id).clone(); g.setAttribute('room', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(room), 1)); return g;
}
export const standing = (boat, { at: [x, y, z], pose = 'stand', height = 1.79, facing = 0 }) => { const g = figure(height, pose, roomNo(boat, z)).rotateY(-facing).translate(x, y, z), b = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < b.length; i += 3) { b[i] = x; b[i + 1] = y + 0.9; b[i + 2] = z; } g.setAttribute('base', new THREE.BufferAttribute(b, 3)); return g; }; // base: people are cut away whole or not at all

// ---- one material for all of it. It can be cut away: `see` is the box that is left, in metres of the boat. What is cut shows its inside in one flat colour, so that a cut reads as a cut
export function cutters() { return { uLow: { value: new THREE.Vector3(-99, -99, -99) }, uHigh: { value: new THREE.Vector3(99, 99, 99) }, uRoom: { value: 0 }, uGrey: { value: 0 }, uHole: { value: new THREE.Vector4(0, 0, 0, 0) } }; }
export function greyMaterial(cut, { whole = false, ...o } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xc4c8ca, vertexColors: true, roughness: 0.78, metalness: 0, side: THREE.DoubleSide, ...o }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, cut); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float room;${whole ? ' attribute vec3 base;' : ''} varying vec3 vBoat; varying float vRoom;`).replace('#include <begin_vertex>', `#include <begin_vertex>\n vBoat = ${whole ? 'base' : 'position'}; vRoom = room;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLow, uHigh; uniform float uRoom, uGrey; uniform vec4 uHole; varying vec3 vBoat; varying float vRoom;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (any(lessThan(vBoat, uLow)) || any(greaterThan(vBoat, uHigh)) || distance(vBoat, uHole.xyz) < uHole.w) discard;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), uGrey); if (uRoom > 0.5 && abs(vRoom - uRoom) > 0.5) diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.333))), vec3(0.4), 0.7) * 0.55;')
      .replace('#include <opaque_fragment>', ' if (!gl_FrontFacing) outgoingLight = diffuseColor.rgb * 0.42;\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => `grey hull ${whole}`; return m;
}
