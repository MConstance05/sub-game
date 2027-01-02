// The outside of the new submarine, from the file tools/boat/model/hull.py writes: one skin, and each door, fin, mast and the rotor as a part that moves about its own axis. It wears the
// game's own coat (hullMaterial), so water, wetness, light under water, dents and holes work on it as on today's boat.
import * as THREE from 'three';
import { hullMaterial, takeCoat, takeLines } from '../../view/hull.js';
import { takeOutline } from '../../view/lapping.js'; import { takeSteel } from '../../view/lapshader.js';
import { takeModel, createPod, podKind } from '../../view/boat.js';
import { hasTube, hasLid, tubeShape, coverShape, lidShape } from '../../view/silo.js';
import { HOLD, LAUNCHER, DECK } from '../../sim/ports.js';
import { takeWet } from '../../view/wetshader.js';
import { layOut } from '../../view/wetness.js';
import { takeSea } from '../../view/subsea.js';
import { shared, SKY } from '../../view/water.js';
import { SUB } from '../../sim/constants.js';
import { radiusAt as thick } from '../../boats/shape.js';
import { bowFlow } from './bowflow.js';
import { COAT } from './coat.js';
import next from '../boats/next.js';
import { unpack as readRoom } from './read.js';
import file from '../../assets/aboard/hull.bin?url';

let shape = null;
export const loadOuter = async () => (shape ??= slices(await readRoom(file)));
export const FLOATS = next.floats;
// The sea, the wet hull and the bow wave are made for today's hull. Where the next submarine takes its place they have to be told its lines, before the first boat is made
export function takeSeaway() { const h = next.hull, { from, to, top, wide } = next.sail; takeLines(h); takeSteel({ ends: h.half - 0.5, sail: [from - 0.6, 3, to + 0.2, 8, wide], fin: [54, 60], soft: true }); takeOutline(shape.lines(), { kinds: null, under: 7.3 }); takeCoat(0.30); takeWet({ long: h.half * 2 + 2, over: 7.15, from: from - 1, to: to + 0.6 }, { fore: from, aft: to, foot: 7, top, half: (z) => wide * Math.sqrt(Math.max(0, Math.min(1, (z - from + 0.6) / 3))) * Math.min(1, Math.max(0, (to + 0.2 - z) / 8)) ** 0.75 }); layOut((z) => (z > -52 && z < 46 ? 7 : 0)); takeSea(h.half - 1.6, 114, FLOATS, bowFlow(shape.lines(), h.half - 1.6, FLOATS)); }
const ease = (k) => k * k * (3 - 2 * k), V = new THREE.Vector3(), DOORS = new Set(['n', 'c', 'a', 's', 'd', 'm', 'p', 'r', 't', 'b', 'hatch', 'saildoor', 'bridge', 'mastdoor', 'uav']);

function slices({ a, parts }) { // the parts as geometries: the skin, all doors shut as one, and each door by itself for when it moves
  const cut = (l, pivot) => { // some stretches of the triangles, with only the points they use
    const to = new Map(), idx = [], use = []; for (const q of l) for (let i = q.from_; i < q.from_ + q.count; i++) { const k = a.index.array[i]; let n = to.get(k); if (n === undefined) { to.set(k, (n = use.length)); use.push(k); } idx.push(n); }
    const g = new THREE.BufferGeometry(), take = (src, T, each, f = (v) => v) => { const o = new T(use.length * each), w = src.each; use.forEach((k, i) => { for (let c = 0; c < each; c++) o[i * each + c] = f(src.array[k * w + c], c); }); return o; };
    g.setAttribute('position', new THREE.BufferAttribute(take(a.position, Float32Array, 3, (v, c) => v - (pivot?.[c] ?? 0)), 3)); if (pivot) g.setAttribute('_rest', new THREE.BufferAttribute(take(a.position, Float32Array, 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(take(a.normal, Int8Array, 3), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(take(a.color, Float32Array, 3, (v) => (v / 65535) ** 2), 3)); g.setAttribute('_paint', new THREE.BufferAttribute(take(a.paint, Uint8Array, 4), 4)); g.setIndex(use.length > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1)); g.computeBoundingSphere(); return g;
  };
  const doors = parts.filter((p) => DOORS.has(p.kind)); let at = 0; const spans = new Map(doors.map((p) => [p.name, [at, (at += p.count), at - p.count + (p.seen ?? p.count)]]));
  // The file has the triangles of each part sorted (tools/boat/model/seen.py), and here the skin goes together in this order: what the sea can mirror, the rest of what is seen from outside, what only an open door shows
  const still = parts.filter((p) => !p.kind), piece = (p, a, b) => ({ from_: p.from_ + a, count: b - a }), [hull, ...kit] = still, skin = cut([piece(hull, 0, hull.high), piece(hull, hull.high, hull.seen), ...kit.map((p) => piece(p, 0, p.seen)), ...still.map((p) => piece(p, p.seen, p.count))]);
  return { spans, parts, high: hull.high, seen: still.reduce((n, p) => n + p.seen, 0), lines: () => cut([hull]), skin, shut: cut(doors), each: new Map(parts.filter((p) => p.kind).map((p) => [p.name, { ...p, geometry: cut([p], p.pivot) }])) };
}

// The pane of the bridge: clear, with the sky in it where one looks along it, and dried salt at its lower edge. It hangs on the screen's frame (bridge() in tools/boat/model/hull.py), which goes up and down with it
let pane = null; const glass = () => {
  if (!pane) { const P = [], U = [], I = [], y = 0.07 - 1.22; // the frame is drawn stowed, 1.22 m down
     for (let i = 0; i <= 12; i++) { const t = -0.48 + 0.08 * i; for (const h of [0, 0.335]) { P.push(t, y + h, -0.53 + 0.105 * (t / 0.48) ** 2); U.push(t, h / 0.335); } if (i < 12) I.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3); }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    pane = [g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: shared, vertexShader: 'varying vec3 vP, vN; varying vec2 vU; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * normal; vU = uv; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vP, vN; varying vec2 vU; uniform sampler2D uNoise; uniform float uTime, uFogDensity; uniform vec3 uSun, uFog; ${SKY} void main() { vec3 v = normalize(cameraPosition - vP), N = normalize(vN); if (dot(N, v) < 0.0) N = -N; float F = 0.05 + 0.95 * pow(1.0 - dot(N, v), 5.0), salt = 0.10 * smoothstep(0.35, 0.0, vU.y + 0.08 * sin(vU.x * 31.0) + 0.05 * sin(vU.x * 73.0)); vec3 r = reflect(-v, N); r.y = abs(r.y) + 0.03; gl_FragColor = vec4(mix(skyColor(normalize(r)), vec3(0.55) * uAir, salt / (salt + F)), min(F + salt + 0.03, 0.9)); }` })]; }
  const o = new THREE.Mesh(...pane); o.renderOrder = 6; return o;
};

export function createOuter() {
  if (!shape) throw new Error('loadOuter first'); const g = new THREE.Group(), skin = hullMaterial({ vertexColors: true }, null, false, COAT), damage = skin.userData.damage, moving = hullMaterial({ vertexColors: true }, damage, 'moving', COAT); damage.uHull.value = g.matrixWorld;
  const own = (geo) => Object.assign(new THREE.BufferGeometry(), { attributes: { ...geo.attributes }, index: geo.index, boundingSphere: geo.boundingSphere }), body = new THREE.Mesh(own(shape.skin), skin), shut = new THREE.Mesh(shape.shut, skin), made = new Map(); g.add(body, shut); g.rotation.order = 'YXZ';
  const part = (n) => { let o = made.get(n); if (!o) { const p = shape.each.get(n); o = new THREE.Mesh(p.geometry, moving); o.position.fromArray(p.pivot); o.userData = { ...p, geometry: undefined, v: 0 }; made.set(n, o); g.add(o); } return o; };
  const pose = (o, v) => { const p = o.userData, k = ease(Math.min(1, Math.max(0, v))); o.position.fromArray(p.pivot); if (p.slide?.length) { const n = p.slide.length; p.slide.forEach((s, i) => o.position.addScaledVector(V.fromArray(s), ease(Math.min(1, Math.max(0, v * n - i))))); } if (p.angle) o.quaternion.setFromAxisAngle(V.fromArray(p.axis), p.angle * k); p.v = v; };
  for (const p of shape.parts) if (p.kind && !DOORS.has(p.kind)) part(p.name); part('mast.bridge').add(glass());
  const names = shape.parts.filter((p) => DOORS.has(p.kind)).map((p) => p.name), leaves = (id) => names.filter((n) => n === id || n.startsWith(`${id}.`));
  let spin = 0; const u = g.userData; u.water = damage; u.names = names; u.parts = shape.parts;
  // How far doors stand open: { 'silo.3': 0 to 1 }. Those that are shut are one mesh together; a door is drawn by itself only while it stands open, or has been torn off (`off`)
  const loose = new Set(), whole = shape.shut.index.array; let key = '', hurt = false, within = false;
  // The undersides of shut doors, their hinges and the rims they lie in are a third of all triangles, and nobody can see them. They are drawn only once a door for a weapon or a person stands open, the boat has been hit, or somebody looks out from inside
  const bare = () => { if (hurt || within) return true; for (const n of loose) if (!/^(mastdoor|bridge)/.test(n)) return true; return false; }, skinned = () => body.geometry.setDrawRange(0, bare() ? Infinity : shape.seen);
  u.mirrored = (on) => { if (on) body.geometry.setDrawRange(0, shape.high); else skinned(); }; const harm = () => { if (!hurt) { hurt = true; settle(); } };
  const settle = () => { const all = hurt || within, k = `${all} ${[...loose].sort().join(' ')}`; if (k === key) return; key = k; skinned(); const g = shut.geometry === shape.shut ? (shut.geometry = shape.shut.clone().setIndex(new THREE.BufferAttribute(whole.slice(), 1)), Object.assign(shut.geometry.attributes, shape.shut.attributes), shut.geometry) : shut.geometry, o = g.index.array; let n = 0; for (const [name, [a, b, seen]] of shape.spans) if (!loose.has(name)) { const e = all ? b : seen; o.set(whole.subarray(a, e), n); n += e - a; } g.index.needsUpdate = true; g.setDrawRange(0, n); };
  // A destroyed door: still on its hinges, bent, burnt, and stuck where the blow left it. The same one on every computer, as its bends come from its name
  const ruins = new Map(), ruin = (n) => {
    let o = ruins.get(n); if (!o) {
      const p = shape.each.get(n), geo = p.geometry.clone(), P = geo.attributes.position, C = geo.attributes.color, s = [...n].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7), ax = new THREE.Vector3().fromArray(p.axis), slid = p.slide?.length > 1; geo.computeBoundingBox(); geo.computeBoundingSphere();
      const mid = geo.boundingBox.getCenter(new THREE.Vector3()), R = geo.boundingSphere.radius, x = p.pivot[0] + mid.x, y = p.pivot[1] + mid.y, out = new THREE.Vector3(x, Math.max(0, y), 0); if (y > 6) out.x *= 0.1; out.normalize(); const from = slid ? new THREE.Vector3(0, 0, geo.boundingBox.max.z) : V.set(0, 0, 0).clone(), q = new THREE.Vector3();
      const N = geo.attributes.normal, n_ = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), a_ = new THREE.Vector3(), b_ = new THREE.Vector3(); let far = 0, k = 0, b = 0;
      // Where a point of the whole door lies now: one side bent up, the rest nearly flat, as thick steel is. far: how far from the hinge, b: where along it
      const bend = (q, to) => { const a = q.dot(ax); far = slid ? -q.z / (2 * R) : Math.sqrt(Math.max(0, q.lengthSq() - a * a)) / (1.7 * R); k = Math.min(1, far); b = a / R;
        const up = R * (0.30 * k * k * Math.max(0, Math.sin(b * 1.6 + s)) ** 2 + 0.05 * k * Math.sin(b * 4.7 + s * 1.7 + k * 3) + (slid ? 0.22 * k * k : 0)) + R * 0.012 * Math.sin(q.x * 17 + s) * Math.sin(q.z * 15 + q.y * 13); to.copy(q).addScaledVector(out, up); if (!slid) to.z -= k * k * R * 0.10 * Math.sin(s + b); return to; };
      for (let i = 0; i < P.count; i++) { q.fromBufferAttribute(P, i).sub(from); n_.fromBufferAttribute(N, i); t1.set(Math.abs(n_.x) < 0.8 ? 1 : 0, Math.abs(n_.x) < 0.8 ? 0 : 1, 0).cross(n_).normalize(); t2.crossVectors(n_, t1); const e = 0.02; bend(a_.copy(q).addScaledVector(t1, e), t1); bend(b_.copy(q).addScaledVector(t2, e), t2); bend(q, a_); t1.sub(a_); t2.sub(a_); b_.crossVectors(t1, t2).normalize(); N.setXYZ(i, b_.x, b_.y, b_.z); P.setXYZ(i, a_.x + from.x, a_.y + from.y, a_.z + from.z);
        const c = 0.16 + 0.34 * (0.5 + 0.5 * Math.sin(q.x * 6 + q.y * 5 + s) * Math.sin(q.z * 7 + s)) * (1 - 0.5 * k), torn = Math.max(0, Math.min(1, (far - 0.80 + 0.10 * Math.sin(b * 11 + s)) * 14)) * 0.7; C.setXYZ(i, C.getX(i) * c * 1.15 * (1 - torn) + 0.16 * torn, C.getY(i) * c * (1 - torn) + 0.125 * torn, C.getZ(i) * c * 0.9 * (1 - torn) + 0.10 * torn); }
      o = new THREE.Mesh(geo, moving); o.position.fromArray(p.pivot); if (slid) o.position.addScaledVector(V.fromArray(p.slide[0]), 1).addScaledVector(V.fromArray(p.slide[1]), 0.25 + (s % 5) * 0.08); else { o.quaternion.setFromAxisAngle(ax, p.angle * (0.35 + (s % 7) * 0.07)); o.rotateOnAxis(V.set(0, 1, 0), ((s % 5) - 2) * 0.07); o.rotateOnAxis(V.set(0, 0, 1), ((s % 3) - 1) * 0.08); } ruins.set(n, o); g.add(o);
    } o.visible = true;
  };
  u.doors = (list, off = []) => { const want = new Map(); for (const [n, o] of ruins) o.visible = false; for (const [id, v] of Object.entries(list)) if (v > 0) for (const n of leaves(id)) want.set(n, v); for (const id of off) for (const n of leaves(id)) want.set(n, -1); for (const n of loose) if (!want.has(n)) { loose.delete(n); part(n).visible = false; } for (const [n, v] of want) { loose.add(n); const o = part(n); o.visible = v > 0; if (v > 0) pose(o, v); else ruin(n); } settle(); };
  u.masts = (list) => { for (const [n, o] of made) if (o.userData.kind === 'mast') { const v = list[n.slice(5)] ?? 0; pose(o, v); o.visible = v > 0.001; } };
  u.steer = ({ rudder = 0, dive = 0, folded = 0 }) => { for (const o of made.values()) { const p = o.userData, s = p.name.endsWith('port') || p.name.endsWith('down') ? -1 : 1; if (p.kind === 'rudder') o.quaternion.setFromAxisAngle(V.fromArray(p.axis), rudder * p.angle * s); else if (p.kind === 'stern') o.quaternion.setFromAxisAngle(V.fromArray(p.axis), -dive * p.angle * s); else if (p.kind === 'plug') o.visible = folded < 0.01; else if (p.kind === 'bow') { o.quaternion.setFromAxisAngle(V.fromArray(p.axis), dive * p.angle * s * (1 - folded)); o.position.fromArray(p.pivot).addScaledVector(V.fromArray(p.slide[0]), folded); o.visible = folded < 0.99; } } };
  u.turn = (dt, speed) => { spin -= dt * speed * 0.7; part('rotor').rotation.z = spin; };
  // ---- what the game asks of a boat (src/view/boat.js), so that it can sail in the real sea: address of the game with the word nextboat, only for developers
  const spot = (z, a) => { const r = thick(next.hull, z); return [Math.sin(a) * r, Math.cos(a) * r, z]; };
  u.scars = (l = []) => { if (l.length) harm(); for (let i = 0; i < damage.uScars.value.length; i++) { const q = l[i]; if (q) damage.uScars.value[i].set(...spot(q[0], q[1]), q[2]); else damage.uScars.value[i].set(0, 0, 0, 0); } };
  u.dents = (l = []) => { if (l.length) harm(); damage.uDented.value = Math.min(l.length, damage.uDents.value.length); l.slice(0, damage.uDents.value.length).forEach(([z, a, r, deep], i) => { damage.uDents.value[i].set(...spot(z, a), r); damage.uDeep.value[i] = deep; }); };
  u.crush = (c) => { damage.uCrush.value = c; }; u.fold = (z, wide) => { harm(); damage.uFold.value.set(z, wide); };
  // What the sea has done to the whole boat (damage/rules.js): `pr` the plating pressed in between the frames, `fo` the one length that has folded
  u.pressed = (d) => { const p = d?.pr, f = d?.fo, was = damage.uPress.value; was.set(p?.[0] ?? was.x, p?.[1] ?? was.y, was.z + ((p?.[2] ?? 0) - was.z) * 0.03); if (was.z < 0.004) was.z = 0; if (f) { harm(); damage.uFold.value.set(f[0], f[1] + 3); damage.uCrush.value = Math.min(0.5, damage.uCrush.value + 0.05); } else if (damage.uFold.value.y < 50) { damage.uFold.value.set(-4, 55); damage.uCrush.value = 0; } }; u.bend = (z, much) => { harm(); damage.uBend.value.set(z, much); }; u.burn = (v) => { damage.uBurn.value = v; }; u.slice = (a, b, sail = true) => { harm(); damage.uCut.value.set(a, b); if (!sail) damage.uSail.value = 1; };
  const OF = { c: 'cruise', s: 'sam', a: 'anti', n: 'silo', t: 'torpedo', b: 'buoy', d: 'decoy', m: 'mine' }, named = (p) => (p[0] === 'p' ? 'seascan' : p[0] === 'r' ? 'launcher' : `${OF[p[0]]}.${p.slice(1)}`), open = new Map(), gone = new Set(); let raised = 0, lift = 0, watch = 0, lids = '', helm = 0, dive = 0;
  // What is seen in an open tube (src/view/silo.js): its lining, and as long as the missile is in it the cover it breaks through. `dry`: a lid that only keeps the sea out of the hole where the tube is open above the water
  const wells = new Map(), lining = hullMaterial({ vertexColors: true }, damage, 'fixed'), dry = hullMaterial({ vertexColors: true }, damage, 'fixed'); dry.colorWrite = false; const burnt = hullMaterial({ vertexColors: true, color: 0x3a3430 }, damage, 'fixed'); let pool = null;
  const keepsOut = (geo) => { const o = new THREE.Mesh(geo, dry); o.renderOrder = 4; g.add(o); return o; }, inside = (geo) => { const o = new THREE.Mesh(geo, lining); g.add(o); return o; };
  const well = (p, loaded) => { const kind = p[0], n = +p.slice(1); let w = wells.get(p); if (!w) wells.set(p, (w = {})); if (hasLid(kind)) (w.lid ??= keepsOut(lidShape(kind, n))).visible = true; (w.tube ??= inside(tubeShape(kind, n))).visible = true; w.tube.material = gone.has(p) ? burnt : lining; if (loaded) w.cover ??= inside(coverShape(n, kind)); if (w.cover) w.cover.visible = loaded; };
  const unwell = (p) => { const w = wells.get(p); if (w) for (const o of Object.values(w)) o.visible = false; }, since = new Map();
  const LETTER = Object.fromEntries(Object.entries({ ...OF, p: 'seascan' }).map(([k, v]) => [v, k])); u.code = (n) => { const [k, i = 0] = n.split('.'); if (k === 'launcher') return 'r0'; return LETTER[k] && LETTER[k] + i; }; u.peek = (list, loaded) => { const want = new Set(list.map((n) => { const [k, i = 0] = n.split('.'); return LETTER[k] && hasTube(LETTER[k]) ? LETTER[k] + i : ''; })); for (const p of wells.keys()) if (!want.has(p)) unwell(p); for (const p of want) if (p) well(p, loaded && (p[0] === 'n' || p[0] === 'c')); }; // for the model viewer
  const pods = {}; let pod = null, out = false;
  // What lies behind a door for people ('saildoor', 'bridge', 'hatch.fore', 'hatch.aft') steps aside while the real room behind it is drawn
  u.leaf = (n) => (shape.each.has(n) ? part(n) : null); // one door as it is drawn now: the mask of an open hatch is cut by it (deck.js)
  u.wells = (shown = {}) => { for (const o of made.values()) if (o.userData.kind === 'well') o.visible = shown[o.userData.name.slice(5)] !== false; };
  // How far the hatches for people stand open, told by deck.js: { 'hatch.fore': 0 to 1, 'hatch.aft', saildoor }
  let ways = {}; u.ways = (q, inside = false) => { if (inside !== within) { within = inside; settle(); } const k = JSON.stringify(q); if (k !== JSON.stringify(ways)) { ways = { ...q }; showDoors(); } };
  const showDoors = () => { const l = Object.fromEntries([...open].map(([p, v]) => [named(p), v])); if (raised > 0) l.launcher = raised; const a = Math.min(1, lift * 4), w = Math.min(1, watch * 4); if (a > 0) for (const id of ABOVE) if (UP[id] > 0) l[`mastdoor.${id}`] = a; if (w > 0) l.bridge = w; Object.assign(l, ways); u.doors(l, [...gone].map(named)); };
  u.lost = (l = []) => { if (l.length === gone.size) return; gone.clear(); for (const p of l) if (OF[p[0]] || 'pr'.includes(p[0])) { gone.add(p); open.set(p, 1); } showDoors(); };
  u.hurt = (sc, dt, xp) => { u.scars(sc); u.dents(dt); u.lost(xp); };
  u.ports = (l = [], bays, dt = 1) => { if (!l.length && !bays?.length && !open.size && !raised) return; for (const p of l) if (!open.has(p)) open.set(p, 0); for (const b of bays ?? []) open.set(`n${b[0]}`, b[1]); for (const [p, v] of open) { if (gone.has(p) || bays?.some((b) => `n${b[0]}` === p)) continue; const w = Math.min(1, Math.max(0, v + (l.includes(p) ? 1.7 : -0.8) * dt)); if (w === 0) open.delete(p); else open.set(p, w); } for (const p of since.keys()) if (!open.has(p)) { since.delete(p); unwell(p); } for (const p of open.keys()) { const t = (since.get(p) ?? -dt) + dt; since.set(p, t); const bay = p[0] === 'n' && bays?.find((b) => `n${b[0]}` === p); if (hasTube(p[0])) well(p, !gone.has(p) && (bay ? !bay[2] : p[0] === 'c' && t < HOLD.cruise)); } showDoors(); };
  u.mastsUp = 0;
  // The launcher in the deck: the same lift, canisters and weapons as in today's boat, between this boat's own doors
  u.pod = (p, dt = 1, far = 0) => {
    if (!p && !out) return; const kind = p ? podKind(p) : null; if (kind && pod?.kind !== kind) { if (pod) for (const o of pod.list) o.visible = false; if (!pods[kind]) { pods[kind] = createPod(kind, moving); g.add(...pods[kind].list); } pod = pods[kind]; out = null; }
    const now = pod.pose(p, dt, far), v = pod.open(); if (now !== out) { out = now; for (const o of pod.list) o.visible = now; (pool ??= keepsOut(new THREE.PlaneGeometry(3.06, 3.66).rotateX(-Math.PI / 2).translate(0, DECK - 0.3, LAUNCHER.z))).visible = now; } if (v !== raised) { raised = v; showDoors(); }
  };
  u.tubeAt = (n, p, way) => (pod ? pod.mouth(n, p, way) : false); u.turret = () => (out ? pod : null);
  u.animate = (dt, { speed = 0, rudder = 0, climb = 0, depth = 100 }) => { const e = 1 - Math.exp(-dt * 5); helm += (rudder - helm) * e; dive += (climb - dive) * e; lift += ((depth < UPTO ? 1 : 0) - lift) * Math.min(1, dt * 0.9); watch += ((depth < AWASH ? 1 : 0) - watch) * Math.min(1, dt * 0.9); u.mastsUp = lift; u.turn(dt, speed); u.steer({ rudder: helm, dive, folded: 0 }); if (lift < 0.01) lift = depth < UPTO ? lift : 0; if (watch < 0.01) watch = depth < AWASH ? watch : 0; const k = `${lift.toFixed(2)} ${watch.toFixed(2)}`; if (k !== lids) { lids = k; showDoors(); } /* the lids open first, then the mast comes through */ const up = (v) => Math.max(0, (v - 0.25) / 0.75), a = up(lift), w = up(watch), k_ = Math.min(1, Math.max(0, (depth - 7) / 6)), rise = (id) => UP[id] + (1 - UP[id]) * k_; u.masts(a > 0 ? { 'scope.0': a * rise('scope.0'), 'scope.1': a * rise('scope.1'), radar: a * rise('radar'), radio: a * rise('radio'), bridge: w } : {}); };
  settle(); u.masts({}); u.dispose = () => { for (const o of ruins.values()) o.geometry.dispose(); for (const m of [skin, moving, lining, dry, burnt, ...Object.values(pods).map((q) => q.mat)]) m?.dispose(); for (const q of Object.values(pods)) q.dispose?.(); for (const q of [body.geometry, shut.geometry]) if (q !== shape.shut) { if (q.index === shape.skin.index) q.index = null; for (const k of Object.keys(q.attributes)) q.deleteAttribute(k); q.dispose(); } }; /* the points belong to all boats and stay */ return g;
}

// How far each mast goes up while the boat is at the surface. As it goes down they rise to their full height, which at periscope depth (SUB.periscopeDepth) stands 1 to 1.5 m out of a calm sea. The
// screen of the bridge is there only while the boat is at the surface with a watch on top
const UP = { 'scope.0': 0.55, 'scope.1': 0.36, radar: 0.48, radio: 0.60 }, ABOVE = Object.keys(UP), AWASH = 7, UPTO = SUB.periscopeDepth + 2;

const range = (k, name, min, max, d) => ({ k, name, min, max, d, step: 0.01 }), pick = (k, name, names) => ({ k, name, names, d: 0 });
const KINDS = [['none'], ['all of them', () => true], ['ballistic', (n) => n.startsWith('silo')], ['cruise', (n) => n.startsWith('cruise')], ['torpedo', (n) => n.startsWith('torpedo')], ['deck launcher', (n) => n.startsWith('launcher')], ['for people', (n) => /^(hatch|bridge|saildoor)/.test(n)]];
// For the model viewer (src/dev/catalogue.js)
export const outer = {
  id: 'newsub', name: 'New submarine, outside', cat: 'submarines', kind: 'submarine', states: [['']], spots: [
    { name: 'sail close', az: 40, el: 16, spot: [0, 10, -16], r: 6 }, { name: 'sail top', az: 60, el: 48, spot: [0, 13, -17], r: 4.5 }, { name: 'bow close', az: 28, el: 14, spot: [0, 0, -56], r: 8 }, { name: 'missile deck', az: 60, el: 38, spot: [0, 6.5, 5], r: 10 }, { name: 'stern close', az: 140, el: 18, spot: [0, 0, 59], r: 8 }, { name: 'propulsor', az: 168, el: 8, spot: [0, 0, 63.5], r: 4 }, { name: 'deck close', az: 70, el: 30, spot: [0, 6.8, -41], r: 5 }, { name: 'from the bridge', az: 180, el: 12, spot: [0, 7, -40], r: 16 }],
  opts: [pick('doors', 'Doors', KINDS.map(([n]) => n)), range('open', 'How far open', 0, 1, 1), pick('hit', 'These doors', ['whole', 'destroyed']), pick('gone', 'Missiles', ['in their tubes', 'fired']), pick('pod', 'Deck launcher', ['down', 'canisters', 'anti-air', 'missile defence', 'gun']), range('masts', 'Masts', 0, 1, 0), range('rud', 'Rudder', -1, 1, 0), range('dive', 'Planes', -1, 1, 0), range('fold', 'Bow planes folded in', 0, 1, 0), range('v', 'Speed', 0, 20, 5)],
  make() { const g = createOuter(), u = g.userData; return { o: g, tick(dt, t, opt) { const f = KINDS[opt.doors ?? 0][1], l = {}; if (f) for (const n of u.names) if (f(n)) l[n] = opt.open ?? 1; if (opt.hit) { u.lost([...new Set(Object.keys(l).map(u.code).filter(Boolean))]); u.ports([], null, 0); return; } u.lost([]); u.doors(l); u.peek(opt.open > 0 || opt.open === undefined ? Object.keys(l) : [], !opt.gone); u.pod(opt.pod ? [1, 1, 0.5, 0.35, 0, opt.pod - 1] : null, dt); u.masts(Object.fromEntries(['scope.0', 'scope.1', 'radar', 'radio', 'snorkel', 'bridge'].map((k) => [k, opt.masts ?? 0]))); u.steer({ rudder: opt.rud ?? 0, dive: opt.dive ?? 0, folded: opt.fold ?? 0 }); u.turn(dt, opt.v ?? 5); } }; },
};
// From now on the game sails this one (main.js, before anything is built)
export async function sail() { await loadOuter(); takeSeaway(); takeModel(createOuter); }
