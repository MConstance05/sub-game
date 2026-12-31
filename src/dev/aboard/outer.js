// The outside of the new submarine, from the file tools/boat/model/hull.py writes: one skin, and each door, fin, mast and the rotor as a part that moves about its own axis. It wears the
// game's own coat (hullMaterial), so water, wetness, light under water, dents and holes work on it as on today's boat.
import * as THREE from 'three';
import { hullMaterial } from '../../view/hull.js';
import { readRoom } from './room.js';
import file from '../../assets/aboard/hull.bin?url';

let shape = null;
export const loadOuter = async () => (shape ??= slices(await readRoom(file)));
const ease = (k) => k * k * (3 - 2 * k), V = new THREE.Vector3(), DOORS = new Set(['n', 'c', 'a', 's', 'd', 'm', 'p', 'r', 't', 'b', 'hatch', 'saildoor', 'bridge', 'mastdoor', 'uav']);

function slices({ a, parts }) { // the parts as geometries: the skin, all doors shut as one, and each door by itself for when it moves
  const cut = (l, pivot) => { // some stretches of the triangles, with only the points they use
    const to = new Map(), idx = [], use = []; for (const q of l) for (let i = q.from_; i < q.from_ + q.count; i++) { const k = a.index.array[i]; let n = to.get(k); if (n === undefined) { to.set(k, (n = use.length)); use.push(k); } idx.push(n); }
    const g = new THREE.BufferGeometry(), take = (src, T, each, f = (v) => v) => { const o = new T(use.length * each), w = src.each; use.forEach((k, i) => { for (let c = 0; c < each; c++) o[i * each + c] = f(src.array[k * w + c], c); }); return o; };
    g.setAttribute('position', new THREE.BufferAttribute(take(a.position, Float32Array, 3, (v, c) => v - (pivot?.[c] ?? 0)), 3)); if (pivot) g.setAttribute('_rest', new THREE.BufferAttribute(take(a.position, Float32Array, 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(take(a.normal, Int8Array, 3), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(take(a.color, Float32Array, 3, (v) => (v / 65535) ** 2), 3)); g.setAttribute('_paint', new THREE.BufferAttribute(take(a.paint, Uint8Array, 4), 4)); g.setIndex(use.length > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1)); g.computeBoundingSphere(); return g;
  };
  const doors = parts.filter((p) => DOORS.has(p.kind)); return { parts, skin: cut(parts.filter((p) => !p.kind)), shut: cut(doors), each: new Map(parts.filter((p) => p.kind).map((p) => [p.name, { ...p, geometry: cut([p], p.pivot) }])) };
}

export function createOuter() {
  if (!shape) throw new Error('loadOuter first'); const g = new THREE.Group(), skin = hullMaterial({ vertexColors: true }), damage = skin.userData.damage, moving = hullMaterial({ vertexColors: true }, damage, 'moving'); damage.uHull.value = g.matrixWorld;
  const body = new THREE.Mesh(shape.skin, skin), shut = new THREE.Mesh(shape.shut, skin), made = new Map(); g.add(body, shut); g.rotation.order = 'YXZ';
  const part = (n) => { let o = made.get(n); if (!o) { const p = shape.each.get(n); o = new THREE.Mesh(p.geometry, moving); o.position.fromArray(p.pivot); o.userData = { ...p, geometry: undefined, v: 0 }; made.set(n, o); g.add(o); } return o; };
  const pose = (o, v) => { const p = o.userData, k = ease(Math.min(1, Math.max(0, v))); o.position.fromArray(p.pivot); if (p.slide?.length) { const n = p.slide.length; p.slide.forEach((s, i) => o.position.addScaledVector(V.fromArray(s), ease(Math.min(1, Math.max(0, v * n - i))))); } if (p.angle) o.quaternion.setFromAxisAngle(V.fromArray(p.axis), p.angle * k); p.v = v; };
  for (const p of shape.parts) if (p.kind && !DOORS.has(p.kind)) part(p.name);
  const names = shape.parts.filter((p) => DOORS.has(p.kind)).map((p) => p.name), leaves = (id) => names.filter((n) => n === id || n.startsWith(`${id}.`));
  let any = false, spin = 0; const u = g.userData; u.water = damage; u.names = names; u.parts = shape.parts;
  // How far doors stand open: { 'silo.3': 0 to 1 }. As long as all are shut they are one mesh with the rest
  u.doors = (list) => { const on = Object.values(list).some((v) => v > 0); if (!on && !any) return; if (on !== any) { any = on; shut.visible = !on; for (const n of names) part(n).visible = on; } for (const n of names) pose(part(n), 0); for (const [id, v] of Object.entries(list)) for (const n of leaves(id)) pose(part(n), v); };
  u.masts = (list) => { for (const [n, o] of made) if (o.userData.kind === 'mast') { const v = list[n.slice(5)] ?? 0; pose(o, v); o.visible = v > 0.001; } };
  u.steer = ({ rudder = 0, dive = 0, folded = 0 }) => { for (const o of made.values()) { const p = o.userData, s = p.name.endsWith('port') || p.name.endsWith('down') ? -1 : 1; if (p.kind === 'rudder') o.quaternion.setFromAxisAngle(V.fromArray(p.axis), rudder * p.angle * s); else if (p.kind === 'stern') o.quaternion.setFromAxisAngle(V.fromArray(p.axis), -dive * p.angle * s); else if (p.kind === 'bow') { o.quaternion.setFromAxisAngle(V.fromArray(p.axis), dive * p.angle * s * (1 - folded)); o.position.fromArray(p.pivot).addScaledVector(V.fromArray(p.slide[0]), folded); o.visible = folded < 0.99; } } };
  u.turn = (dt, speed) => { spin -= dt * speed * 0.7; part('rotor').rotation.z = spin; };
  u.dents = (l) => { damage.uDented.value = l.length; l.forEach(([x, y, z, r, deep], i) => { damage.uDents.value[i].set(x, y, z, r); damage.uDeep.value[i] = deep; }); };
  u.masts({}); u.dispose = () => { skin.dispose(); moving.dispose(); }; return g;
}

const range = (k, name, min, max, d) => ({ k, name, min, max, d, step: 0.01 }), pick = (k, name, names) => ({ k, name, names, d: 0 });
const KINDS = [['none'], ['all of them', () => true], ['ballistic', (n) => n.startsWith('silo')], ['cruise', (n) => n.startsWith('cruise')], ['torpedo', (n) => n.startsWith('torpedo')], ['deck launcher', (n) => n.startsWith('launcher')], ['for people', (n) => /^(hatch|bridge|saildoor)/.test(n)]];
// For the model viewer (src/dev/catalogue.js)
export const outer = {
  id: 'newsub', name: 'New submarine, outside', cat: 'submarines', kind: 'submarine', states: [['']], spots: [
    { name: 'sail close', az: 40, el: 16, spot: [0, 10, -16], r: 6 }, { name: 'sail top', az: 60, el: 48, spot: [0, 13, -17], r: 4.5 }, { name: 'bow close', az: 28, el: 14, spot: [0, 0, -56], r: 8 }, { name: 'missile deck', az: 60, el: 38, spot: [0, 6.5, 5], r: 10 }, { name: 'stern close', az: 140, el: 18, spot: [0, 0, 59], r: 8 }, { name: 'propulsor', az: 168, el: 8, spot: [0, 0, 63.5], r: 4 }, { name: 'deck close', az: 70, el: 30, spot: [0, 6.8, -41], r: 5 }, { name: 'from the bridge', az: 180, el: 12, spot: [0, 7, -40], r: 16 }],
  opts: [pick('doors', 'Doors', KINDS.map(([n]) => n)), range('open', 'How far open', 0, 1, 1), range('masts', 'Masts', 0, 1, 0), range('rud', 'Rudder', -1, 1, 0), range('dive', 'Planes', -1, 1, 0), range('fold', 'Bow planes folded in', 0, 1, 0), range('v', 'Speed', 0, 20, 5)],
  make() { const g = createOuter(), u = g.userData; return { o: g, tick(dt, t, opt) { const f = KINDS[opt.doors ?? 0][1], l = {}; if (f) for (const n of u.names) if (f(n)) l[n] = opt.open ?? 1; u.doors(l); u.masts(Object.fromEntries(['scope.0', 'scope.1', 'radar', 'radio', 'snorkel'].map((k) => [k, opt.masts ?? 0]))); u.steer({ rudder: opt.rud ?? 0, dive: opt.dive ?? 0, folded: opt.fold ?? 0 }); u.turn(dt, opt.v ?? 5); } }; },
};
