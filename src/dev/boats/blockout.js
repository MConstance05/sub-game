// The grey full-size model of a submarine for the viewer: hull, frames, decks, doors, equipment and people, made from its description (proposed.js, today.js).
// Layers can be hidden or made see-through, one deck or room picked out, and the boat cut open along any of its three directions. Only the viewer has it.
import * as THREE from 'three';
import proposed, { DECK } from './proposed.js';
import closer from './closer.js';
import today from './today.js';
import * as S from './shapes.js';
import { bodyOf, overlaps, reach, space } from './fit.js';
import peopleFile from './people.bin?url';
await S.loadPeople(peopleFile);

export const BOATS = [proposed, today, closer], SYSTEMS = { 'weapons and stores': ['weapon', 'stores'], 'sonar and sensors': ['sensor'], 'control stations': ['control', 'seat'], 'crew and safety': ['crew', 'safety'], 'power and machinery': ['power', 'drive', 'machine', 'shield'], 'light walls': ['wall'], 'free for later': ['free'] };
// People where they work, and some on the way between
const WAYS = [[0, 0, -31.4 + 6, 1], [0, 0, -9.4, 2], [0, 0, 2, 2], [0, 0, 12.4, 1], [0, 0, 23, 2], [0, 0, 29.9, 0], [0, 1, -46, 2], [0, 1, -39.2, 0], [2.1, 1, -33, 2], [-2.2, 1, -29, 0], [0, 1, -18.6, 1], [0, 1, 6, 0], [4, 1, 1, 2], [-4, 1, 11, 1], [0, 1, 32, 1], [0, 1, 42.5, 2], [0, 2, -46, 2], [0, 2, -43, 0], [0, 2, -16, 1], [0, 2, 8, 2], [0, 2, 33, 1], [0, 2, 43, 0]];
export function crewOf(boat) {
  if (!boat.posts) return [{ at: [0, 1.75, -9.5], height: 1.79 }, { at: [0, 1.75, -21], height: 1.92 }, { at: [3.5, 1.75, 5], height: 1.79 }, { at: [3.5, -1.7, 9], height: 1.92 }, { at: [0, -1.7, -38], height: 1.79 }];
  const free = space(boat); return [...boat.posts.map((p, i) => ({ at: p.pose === 'sit' ? p.at : [p.at[0], p.at[1], p.at[2]], pose: p.pose === 'sit' ? 'sit' : 'talk', facing: p.facing, height: S.HEIGHTS[i % 3], post: p.name })), ...WAYS.map(([x, d, z, h], i) => ({ at: [x, DECK[d], z], height: S.HEIGHTS[h], pose: i % 3 === 1 ? 'walk' : 'stand', facing: i % 2 ? Math.PI : 0 })).filter((p) => !free.stops(...p.at, bodyOf(p.height)))];
}
// Room heights and ways that matter, measured in the model itself: { name, a, b }
export function measures(boat) {
  if (boat !== proposed) return []; const s = space(boat), up = (name, x, d, z) => { const y = DECK[d], h = s.roof(x, y, z); return { name: `${name} ${h.toFixed(2)} m`, a: [x, y, z], b: [x, y + h, z], v: h }; }, across = (name, x0, x1, y, z) => ({ name: `${name} ${(x1 - x0).toFixed(2)} m`, a: [x0, y, z], b: [x1, y, z], v: x1 - x0 });
  return [up('Control room', 0, 0, -20), up('Control room, at the seats', 2.26, 0, -18.5), across('Aisle beside the table', 0.7, 2.02, 4.4, -13.95), up('Forward missile room', 2.2, 1, -31), across('Beside the cruise tubes', 1.47, 2.96, 1.2, -32), up('Missile room, middle', 0, 0, 6), across('Between the silos', -0.75, 0.75, 4, 6.2), up('Missile room, side', 4, 1, 8), up('Over the reactor', 0, 0, 24), across('Over the reactor', -0.68, 0.68, 4, 22), up('Engine room', 0, 1, 43), across('Between the turbines', -1.22, 1.22, 1, 44), up('Torpedo room', 0, 2, -45), across('Loading aisle', -1.1, 1.1, -1.4, -44.5), up('Deck 1, torpedo room', 0, 0, -44)];
}

const LAYERS = ['outer', 'openings', 'pressure', 'frames', 'heads', 'decks', 'doors', 'ladders', 'tanks', ...Object.keys(SYSTEMS), 'people', 'measures', 'clash', 'reach'];
export function buildBlockout(boat) {
  const g = new THREE.Group(), cut = S.cutters(), solid = S.greyMaterial(cut), glass = S.greyMaterial(cut, { transparent: true, opacity: 0.2, depthWrite: false }), crowd = S.greyMaterial(cut, { whole: true }), red = new THREE.MeshStandardMaterial({ color: 0xff2a1a, emissive: 0x801008, depthTest: false, transparent: true, opacity: 0.8 }), layer = {}; g.name = boat.id;
  const put = (name, geo, mat = solid) => { if (!geo) return; const m = new THREE.Mesh(geo, mat); m.name = name; layer[name] = m; g.add(m); }; const make = { // each only when it is asked for
    outer: () => S.outerHull(boat), openings: () => S.openings(boat), pressure: () => S.pressureHull(boat), frames: () => S.frames(boat), heads: () => S.bulkheads(boat), decks: () => S.decks(boat), doors: () => { const l = [S.doorFrames(boat)]; for (const d of boat.doors) if (d.kind === 'hatch') { const [x, y, z] = S.hinge(d); l.push(S.doorLeaf(d).rotateY(-1.75).translate(x, y, z)); } return S.joined(l.filter(Boolean)); }, ladders: () => (boat.ladders ? S.ladders(boat) : null), tanks: () => S.tanks(boat),
    ...Object.fromEntries(Object.entries(SYSTEMS).map(([name, kinds]) => [name, () => { const l = boat.parts.filter((p) => kinds.includes(p.kind)); return l.length ? S.partShapes(boat, l) : null; }])),
    people: () => S.joined(crewOf(boat).map((p) => S.standing(boat, p).toNonIndexed())), measures: () => S.joined(measures(boat).flatMap(({ a, b }) => [S.tubeOf(a, b, 0.025, { round: 8 }), ...[a, b].map((c) => new THREE.SphereGeometry(0.06, 10, 8).translate(...c))].map((q) => S.paint(q, 0x18c8ff)))),
    reach: () => { const r = reach(boat, bodyOf(1.92)), p = []; for (const [x, y, z] of r.cells) { const e = 0.05, h = y + 0.012; p.push(x - e, h, z - e, x - e, h, z + e, x + e, h, z + e, x - e, h, z - e, x + e, h, z + e, x + e, h, z - e); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.computeVertexNormals(); return S.paint(q, 0x3fbf6a); },
    clash: () => { const l = overlaps(boat); return l.length ? S.joined(l.flatMap(({ a, b }) => [a, b]).filter((p, i, all) => all.indexOf(p) === i).flatMap(S.looks).map((q) => S.paint(q, 0xff2a1a))) : null; } };
  g.userData.set = (o) => { // what is seen: { layer: 0 hidden, 1 solid, 2 see-through }, low and high: the box that is left
    for (const n of LAYERS) { const want = o[n] ?? 0; if (want && !(n in layer)) { layer[n] = null; put(n, make[n](), n === 'clash' ? red : solid); } const m = layer[n]; if (!m) continue; m.visible = !!want; if (n !== 'clash') m.material = want === 2 ? glass : n === 'people' ? crowd : solid; m.renderOrder = want === 2 ? 2 : n === 'clash' ? 3 : 0; }
    cut.uLow.value.set(...(o.low ?? [-99, -99, -99])); cut.uHigh.value.set(...(o.high ?? [99, 99, 99])); cut.uRoom.value = o.room ?? 0; cut.uGrey.value = o.grey ? 1 : 0; };
  g.userData.dispose = () => { for (const m of Object.values(layer)) m?.geometry.dispose(); for (const m of [solid, glass, crowd, red]) m.dispose(); }; g.userData.layers = layer; return g;
}

const range = (k, name, min, max, d, step = 0.1) => ({ k, name, min, max, d, step }), pick = (k, name, names, d = 0) => ({ k, name, names, d }), flag = (k, name, d = 0) => ({ k, name, flag: true, d }), SEEN = ['hidden', 'solid', 'see-through'];
const OPTS = [
  pick('show', 'Boat', ['proposed, 130 m', 'today, 110 m', 'proposed, closer layout', 'proposed and today, side by side']), pick('outer', 'Outer hull', SEEN, 1), pick('pressure', 'Pressure hull', SEEN, 1), pick('deck', 'Only deck', ['all', 'deck 1', 'deck 2', 'deck 3']), range('x', 'Cut from starboard', -7, 9, 9), range('top', 'Cut from above', -7, 18, 18), range('fore', 'Cut from the bow', -66, 66, -66), range('aft', 'Cut from the stern', -66, 70, 70),
  pick('room', 'Room lit up', ['none', ...proposed.rooms.map((r) => r.name)]), pick('system', 'Equipment', ['all', ...Object.keys(SYSTEMS), 'none']), flag('frames', 'Frames', 1), flag('heads', 'Bulkheads', 1), flag('decks', 'Decks', 1), flag('ways', 'Doors and ladders', 1), flag('tanks', 'Ballast tanks', 1), flag('people', 'People: 1.66 m green, 1.79 m yellow, 1.92 m red', 1), flag('measures', 'Measurements'), flag('reach', 'Floor that a person of 1.92 m can reach'), flag('clash', 'What overlaps, in red'), flag('grey', 'Without colours'), pick('names', 'Names on', ['rooms', 'equipment', 'measurements', 'posts', 'doors and ladders']),
];
const cuts = (boat, o) => { const d = o.deck ?? 0, y = boat.posts ? DECK : [1.75, -1.7, -3.35], low = [-99, d ? y[d - 1] - 0.4 : -99, o.fore ?? -99], high = [o.x === undefined || o.x >= 9 ? 99 : o.x, d ? y[d - 1] + 1.75 : o.top === undefined || o.top >= 18 ? 99 : o.top, o.aft === undefined || o.aft >= 70 ? 99 : o.aft]; return { low, high }; };
const seen = (boat, o) => { const sys = o.system ?? 0, l = Object.keys(SYSTEMS); return { outer: o.outer ?? 1, openings: (o.outer ?? 1) === 1 ? 1 : 0, pressure: o.pressure ?? 1, frames: o.frames ?? 1, heads: o.heads ?? 1, decks: o.decks ?? 1, doors: o.ways ?? 1, ladders: o.ways ?? 1, tanks: o.tanks ?? 1, ...Object.fromEntries(l.map((n, i) => [n, sys === 0 || sys === i + 1 ? 1 : 0])), people: o.people ?? 1, measures: o.measures ?? 0, reach: o.reach ?? 0, clash: o.clash ?? 0, grey: o.grey, room: boat.posts ? o.room ?? 0 : 0, ...cuts(boat, o) }; };
const centre = (p) => (p.box ? p.box.slice(0, 3) : p.ball ? p.ball[0] : p.tube[0].map((v, i) => (v + p.tube[1][i]) / 2));
export const NAMES = [(b) => b.rooms.map((r) => ({ name: r.name, p: [0, b.hull.radius + 1.2, (r.from + r.to) / 2] })), (b) => { const l = new Map(); for (const p of b.parts) { const n = p.name.replace(/,.*| \d+$/g, ''); (l.get(n) ?? l.set(n, []).get(n)).push(centre(p)); } return [...l].map(([name, c]) => ({ name, p: c[0] })); }, (b) => measures(b).map((m) => ({ name: m.name, p: m.a.map((v, i) => (v + m.b[i]) / 2) })), (b) => b.posts.map((p) => ({ name: p.name, p: [p.at[0], p.at[1] + 1.2, p.at[2]] })), (b) => [...b.doors.map((d) => ({ name: d.id, p: [d.at[0], d.at[1] + 1, d.at[2]] })), ...(b.ladders ?? []).map((l) => ({ name: `ladder, ${l.id}`, p: [l.at[0], l.joins[0], l.at[1]] }))]];
const inside = (p, { low, high }) => p.every((v, i) => v >= low[i] - 0.01 && v <= high[i] + 0.01);

export const blockout = {
  id: 'blockout', name: 'Grey submarine: proposed and today', cat: 'submarines', kind: 'submarine', states: [['']], opts: OPTS,
  spots: [{ name: 'control room', az: 62, el: 46, spot: [0, 3.6, -17], r: 6, with: { set: { outer: 0, top: 4.6 } } }, { name: 'whole side cut', az: 90, el: 0, with: { ortho: true, set: { x: 0 } } }],
  make(ctx) {
    const g = new THREE.Group(), l = new Map(), get = (b) => { if (!l.has(b)) { const m = buildBlockout(b); l.set(b, m); g.add(m); } return l.get(b); }; let key = '', now = {};
    return { o: g, tick(dt, t, opt) { const k = JSON.stringify(opt); if (k === key) return; key = k; now = opt; const s = opt.show ?? 0; for (const [i, b] of BOATS.entries()) { const on = s === i || (s === 3 && i < 2); if (on) { const m = get(b); m.userData.set(seen(b, opt)); m.position.set(s === 3 ? (i ? 11 : -10) : 0, 0, 0); m.visible = true; } else if (l.has(b)) l.get(b).visible = false; } },
      points() { const s = now.show ?? 0; return BOATS.flatMap((b, i) => (s === i || (s === 3 && i < 2) ? NAMES[now.names ?? 0](b).filter((q) => (now.names ?? 0) === 0 || inside(q.p, cuts(b, now))).map((q) => ({ name: q.name, p: [q.p[0] + (s === 3 ? (i ? 11 : -10) : 0), q.p[1], q.p[2]] })) : [])); } };
  },
};
// The people by themselves, side by side with a bar of two metres
export const figures = { id: 'figures', name: 'People for the grey submarine', cat: 'people', kind: 'equipment', states: [['']], opts: [], spots: [], make() { const g = new THREE.Group(), cut = S.cutters(), l = []; S.HEIGHTS.forEach((h, i) => ['stand', 'walk', 'talk', 'reach', 'sit'].forEach((pose, j) => l.push(S.figure(h, pose).toNonIndexed().translate(j * 1.1 + i * 0.35 - 2.4, 0, i * 1.2)))); g.add(new THREE.Mesh(S.joined(l), S.greyMaterial(cut))); return { o: g, tick() {} }; } };
