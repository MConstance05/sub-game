// The vehicles on the flight deck of an aircraft carrier: tow tractors, crash crane, fire truck, forklift, power cart and the trailers with weapons.
// tools/vehicles builds them, in pieces that all wear one picture. Here they are put together: of each one a near and a far shape, which share their numbers on the graphics card.
// Most stand about for good (`parked`); those that drive have wheels of their own (`createTug`), which deckops.js draws for all of them at once.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { throughWater } from './seabed.js';
import { packAll } from './squeeze.js';
import { createLamps } from './lamps.js';
import { clamp, wrapAngle } from '../sim/constants.js';
import { DECK } from '../sim/carrierplan.js';
import file from '../assets/deckcars.glb?url';
import colourFile from '../assets/deckcars.webp?url';
import roughFile from '../assets/deckcars-rough.webp?url';

const DEG = Math.PI / 180, RADIUS = 0.37, BASE = 2.35; // the wheels of a tractor, and how far apart its axles are
export const DETAIL = 130; // metres: farther away the small things on them are less than a dot
// What each is put together from, besides its wheels
const MADE = { tug: ['tug'], power: ['cart_power'], bombs: ['trailer', 'load_bombs'], missiles: ['trailer', 'load_missiles'], crane: ['crane'], fire_truck: ['fire_truck'], forklift: ['forklift'] };
// Where they stand: [what, x, z, heading in degrees]. A name says to the rest of the ship that it can be blown away, and slides off when the ship lies over (carrier.js, deckops.js)
export const PLACES = {
  cart_bombs: ['bombs', 31.4, -34.5, 0], cart_bombs2: ['missiles', 32.9, -34.6, -4], cart_power: ['power', 32.4, -60.6, -4], cart_power2: ['power', 30, 149.4, -90],
  cart_tug: ['tug', 28.2, -61.2, -95], cart_tug2: ['tug', 28.4, -63.8, -88], cart_tug3: ['tug', 29.2, -66.4, -97], cart_tug5: ['tug', 25.4, 149.6, -92],
  crane: ['crane', 30.3, -44, -178], fire_truck: ['fire_truck', 28, -55.5, -160], forklift: ['forklift', 31.6, -30.4, 60],
};

let coming = null, cars = null;
const picture = async (url, colour) => { const t = await new THREE.TextureLoader().loadAsync(url); t.flipY = false; t.anisotropy = 8; if (colour) t.colorSpace = THREE.SRGBColorSpace; return t; };
export const loadDeckCars = () => (coming ??= Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(file), picture(colourFile, true), picture(roughFile)]).then(([{ scene, userData }, map, rough]) => {
  const piece = {}; scene.traverse((o) => { if (o.isMesh) piece[o.name] = o.geometry; }); const plan = scene.userData.wheels ?? userData.wheels, wheels = JSON.parse(plan), shapes = {};
  const spot = ([, x, y, z, wide], g) => g.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), x < 0 ? FLIP : NONE, new THREE.Vector3(wide, 1, 1)));
  const add = (name, parts, on = []) => { // first what shows from afar, then the small things, so that the far shape is the beginning of the near one
    const both = ['', '_fine'].map((s) => [...parts.map((n) => piece[n + s]), ...on.map((w) => piece[w[0] + s] && spot(w, piece[w[0] + s]))].filter(Boolean)), near = slim(mergeGeometries(both.flat())), far = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(near.attributes)) far.setAttribute(n, a); far.setIndex(near.index); far.setDrawRange(0, both[0].reduce((n, g) => n + g.index.count, 0)); for (const g of [near, far]) { g.computeBoundingBox(); g.computeBoundingSphere(); } shapes[name] = { near, far };
  };
  for (const [name, parts] of Object.entries(MADE)) add(name, parts, wheels[parts[0]]); add('body', ['tug']); add('wheel', ['wheel_tug']); add('bar', ['towbar']); add('hook', ['hook']);
  return (cars = { shapes, wheels: wheels.tug, hook: JSON.parse(scene.userData.hook ?? userData.hook), pane: piece.crane_glass, pictures: [map, rough], skin: null });
}));
// Directions in 8 bits and places on the picture in 16: a third less memory, and nobody can see it
const pressed = (a, T, most, n) => { const out = new T(a.count * n); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * n + k] = Math.round(clamp(a.getComponent(i, k), -1, 1) * most); return new THREE.BufferAttribute(out, n, true); };
const slim = (g) => { const { normal, uv } = g.attributes; g.setAttribute('normal', pressed(normal, Int8Array, 127, 4)); g.setAttribute('uv', pressed(uv, Uint16Array, 65535, 2)); return g; };
const NONE = new THREE.Quaternion(), FLIP = new THREE.Quaternion(0, 1, 0, 0), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), q1 = new THREE.Quaternion(), v1 = new THREE.Vector3();
// Once, with the graphics card at hand if there is one: the picture is packed there
export function paintDeckCars(renderer = null) {
  if (!cars || cars.skin) return; const [map] = packAll(renderer, [cars.pictures[0]], 'color'), [roughnessMap] = packAll(renderer, [cars.pictures[1]]); cars.pictures = null;
  cars.skin = throughWater(new THREE.MeshStandardMaterial({ map, roughnessMap, roughness: 1 })); cars.glass = throughWater(new THREE.MeshStandardMaterial({ color: 0x1b2624, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.38, depthWrite: false }));
}
export const deckCars = () => cars;
const mesh = (name, how = 'near') => { const m = new THREE.Mesh(cars.shapes[name][how], cars.skin); m.userData.car = name; return m; };

// One that stands. The hook of the crane hangs by itself
export function parked(what) {
  const g = new THREE.Group(); g.add(mesh(what)); if (what !== 'crane') return g;
  const hook = mesh('hook'), pane = new THREE.Mesh(cars.pane, cars.glass); hook.position.fromArray(cars.hook); hook.name = 'hanging'; pane.name = 'pane'; pane.userData.shadeless = true; g.add(hook, pane); return g;
}
export const parkedCars = () => Object.fromEntries(Object.entries(PLACES).map(([name, [what, x, z, h]]) => { const g = parked(what); g.name = name; g.position.set(x, DECK, z); g.rotation.y = -h * DEG; g.updateMatrixWorld(true); return [name, g]; }));
// near: whether the small things are drawn
export function detail(o, near) { if (o.userData.fineNow === near) return; o.userData.fineNow = near; for (const m of o.children) if (m.userData.car) m.geometry = cars.shapes[m.userData.car][near ? 'near' : 'far']; else if (m.name === 'pane') m.visible = near; }
// The ropes hang straight down while the ship leans, swing on a little, and the wind over the deck stirs them. `ship`: the way it lies, once the sea has leaned it
export function swing(o, ship, dt) {
  const hook = o.getObjectByName('hanging'); if (!hook) return; const s = (o.userData.sway ??= { a: 0, b: 0, va: 0, vb: 0, t: 0 }); v1.copy(Y).negate().applyQuaternion(q1.copy(ship).multiply(o.quaternion).invert()); const b = Math.asin(clamp(v1.x, -0.5, 0.5)), a = clamp(Math.atan2(-v1.z, -v1.y), -0.5, 0.5), t = Math.min(dt, 0.05);
  s.t += t; const gust = 0.008 * (0.6 + 0.4 * Math.sin(s.t * 0.31));
  s.va += ((a + gust * Math.sin(s.t * 1.7) - s.a) * 3.6 - s.va * 0.25) * t; s.vb += ((b + gust * 0.7 * Math.sin(s.t * 1.53 + 1) - s.b) * 3.6 - s.vb * 0.25) * t; s.a += s.va * t; s.b += s.vb * t; hook.rotation.set(s.a, 0, s.b);
}

// ---- those that drive
// A tractor: body in both shapes, towbar with its eye at the hook (userData.bar; it is 3.4 m long), wheels. It faces -z
export const BAR_LONG = 3.4;
const LAMPS = [[[0.8, 1.36, 0.7], 0xffa31f, -1.6, [0.9, 0.25, 0]], ...[-0.53, 0.53].map((x) => [[x, 0.745, -2], 0xfff0d2, -0.9, null, [0, -1, 0.1]]), ...[-0.55, 0.55].map((x) => [[x, 0.76, 1.99], 0xff2412, -0.45, null, [0, 1, 0]])];
export function createTug(hook) {
  const o = new THREE.Group(), body = new THREE.Group(), near = mesh('body'), far = mesh('body', 'far'), bar = mesh('bar'), lamp = createLamps(LAMPS), wheels = cars.wheels.map(([, x, y, z, wide]) => { const m = mesh('wheel'); m.position.set(x, y, z); m.scale.x = wide; if (x < 0) m.quaternion.copy(FLIP); return m; });
  o.rotation.order = 'YXZ'; body.add(near, far); far.visible = false; bar.position.z = hook; o.add(body, bar, ...wheels, lamp); o.userData = { body, near, far, bar, lamp, wheels, turned: 0, steer: 0, v: 0, lean: 0 }; return o;
}
// Its wheels turn as far as it goes, those in front point where it drives, and it leans back a little when it pulls. s: where it is on deck now {x, z, h}. Gives back how hard it pulls, in metres a second every second
export function rollTug(o, s, dt) {
  const u = o.userData, w = u.was; u.was = { x: s.x, z: s.z, h: s.h }; if (!w || dt <= 0) return 0; const dx = s.x - w.x, dz = s.z - w.z; if (Math.hypot(dx, dz) > 2) return 0; // put somewhere else
  const go = dx * Math.sin(s.h) - dz * Math.cos(s.h), turn = wrapAngle(s.h - w.h), v = go / dt, pull = (v - u.v) / Math.max(dt, 0.02); u.v += (v - u.v) * Math.min(1, dt * 6); u.turned = (u.turned + go / RADIUS) % (Math.PI * 2);
  if (Math.abs(go) > 0.002) u.steer += (clamp(Math.atan((BASE * turn) / go), -0.62, 0.62) - u.steer) * Math.min(1, dt * 5); u.lean += (clamp(pull * 0.006, -0.014, 0.014) - u.lean) * Math.min(1, dt * 4); u.body.rotation.x = u.lean;
  u.wheels.forEach((m, i) => { m.quaternion.setFromAxisAngle(Y, m.position.z < 0 ? -u.steer : 0).multiply(q1.setFromAxisAngle(X, -u.turned)); if (cars.wheels[i][1] < 0) m.quaternion.multiply(FLIP); }); return pull;
}
