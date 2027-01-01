// What moves on the flight deck of an aircraft carrier, and what stands there ready to go: landing gear and hook, the tugs, the catapults with their steam,
// the wires that stop a jet, smoke from its tyres, and its jet blast against the deflector. The rules of it are in sim/flightdeck.js.
// `stage` is the 3D view (stage.js). The ship and its moving parts are drawn by carrier.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { throughWater } from './seabed.js';
import { wreckGeo, wreckMat, WAYS } from './deckwreck.js';
import { carrierFiles } from './carriermodel.js';
import { jetView, jetReady, inBay } from './jetview.js';
import { castsFor, outline } from './sunshade.js';
import { airModel } from './airmodels.js';
import { DECK, HANGAR, STAND, STRIP, CATS, SPOTS, PARKED, stripAt } from '../sim/carrierplan.js';
import { newTraffic, drive } from './decktraffic.js';
import { newTugs, tugShown } from '../sim/decktugs.js';
import { TUG, tugAt } from '../sim/deckway.js';
import { loose, slideOn } from './deckslide.js';
import { wave } from './flags.js';
import { shared } from './water.js';
import { newCrew, crewStep, wearOf } from './deckcrew.js';
import { cutWings, hingeTop, HINGE, UPRIGHT } from './wingfold.js';
import { createPeople, outfit, peopleWarm } from './crewjobs.js';
import { createLamps, tipsOf, tipLamps, HELI_TIPS } from './lamps.js';
import { clamp, wrapAngle, WARSHIP } from '../sim/constants.js';

const j = (k) => (Math.random() - 0.5) * k, rand = (a, b) => a + Math.random() * (b - a), ease = (t) => t * t * (3 - 2 * t), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, 'YXZ'), m1 = new THREE.Matrix4(), Z = new THREE.Vector3(0, 0, 1);
const HOOK = [0, -1.95, 6.7], NOSE = -5.4; // where the hook of a jet touches the deck, and its nose wheel
let kit = null;
function build() {
  const f = carrierFiles(); if (!f) return null;
  const plain = throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })), rope = throughWater(new THREE.MeshStandardMaterial({ color: 0x191a1b, roughness: 0.6, metalness: 0.3 }));
  const burnt = throughWater(new THREE.MeshStandardMaterial({ color: 0x0e0d0c, roughness: 0.95 }));
  return (kit = { plain, burnt, gear: f.gear.getObjectByName('gear'), hook: f.gear.getObjectByName('hook'), tug: f.air.getObjectByName('tug'), cart: f.ship.getObjectByName('cart_tug'), bombs: f.ship.getObjectByName('cart_bombs'), rope, bar: towbar(), line: new THREE.CylinderGeometry(0.045, 0.045, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5) });
}
// A towbar one metre long, from the hook of the tug (0) back to the wheel it holds: a tube, the fork at its end and two small wheels it rolls on when nobody holds it
function towbar() {
  const paint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(c); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
  return mergeGeometries([paint(new THREE.CylinderGeometry(0.055, 0.055, 0.9, 7).rotateX(Math.PI / 2).translate(0, 0.42, 0.47), 0xb8912a), paint(new THREE.BoxGeometry(0.16, 0.1, 0.05).translate(0, 0.42, 0.02), 0x30302e), paint(new THREE.BoxGeometry(0.5, 0.09, 0.03).translate(0, 0.42, 0.92), 0xb8912a), ...[-0.23, 0.23].map((x) => paint(new THREE.BoxGeometry(0.05, 0.1, 0.09).translate(x, 0.4, 0.96), 0x8c8f90)), ...[-0.2, 0.2].map((x) => paint(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 10).rotateZ(Math.PI / 2).scale(1, 1, 0.3).translate(x, 0.2, 0.7), 0x141414)), paint(new THREE.BoxGeometry(0.42, 0.24, 0.02).translate(0, 0.3, 0.7), 0x5d5f5e)]);
}
const bare = (o) => { const c = o.clone(); for (const m of c.children.filter((k) => k.userData.patch)) c.remove(m); return c; }; // without the soft patch under it (contact.js)
const copy = (o) => { const c = bare(o); c.traverse((m) => { if (m.isMesh) m.material = kit.plain; }); return c; };

// ---- wheels and hook --------------------------------------------------------------------------
// The legs fold up into the body, the nose one forwards and the two others forwards as well. `down` and `hook` run from 0 to 1
function legs(o) {
  const g = copy(kit.gear), h = copy(kit.hook), part = {}; g.traverse((c) => { if (c.name) part[c.name] = c; }); o.add(g, h);
  const wheels = { down: 0, hook: 0, g, h, part, set(down, hook, bar) {
    g.visible = down > 0.02; h.visible = hook > 0.02; const up = 1 - ease(clamp(down, 0, 1));
    part.gear_nose.rotation.x = up * 1.75; part.gear_left.rotation.set(up * 1.35, 0, up * -0.35); part.gear_right.rotation.set(up * 1.35, 0, up * 0.35); for (const n of ['gear_nose', 'gear_left', 'gear_right']) { part[n].visible = up < 0.93; }
    h.rotation.x = ease(clamp(hook, 0, 1)) * 0.5; part.launchbar.rotation.x = bar ? 0 : -1.25;
  } };
  return wheels;
}
// Called for every jet that is drawn. Its legs are only made when it needs them for the first time
export function wheels(o, q, dt) {
  const u = o.userData; if (!u.legs) { if (!(q.g || q.hk) || !(kit ?? build())) return; u.legs = legs(o); u.legs.down = q.dk !== undefined || q.v > 150 ? 1 : 0; u.legs.hook = q.dk !== undefined && q.hk ? 1 : 0; }
  const L = u.legs, to = (v, want, s) => v + clamp(want - v, -dt / s, dt / s); L.down = to(L.down, q.g ? 1 : 0, 2.6); L.hook = to(L.hook, q.hk ? 1 : 0, 1.6);
  L.set(L.down, L.hook, !!q.lb); if (q.dk !== undefined && L.down > 0.98) L.part.gear_nose.rotation.y = -(q.nw ?? 0); else L.part.gear_nose.rotation.y = 0;
}

// A jet with running engines throws the shadow of one that stands ready, which is a single thing (sunshade.js), as long as it is on the deck and nothing is missing from it
export function deckShade(o, q) {
  const u = o.userData, as = q.dk !== undefined && !q.fa && !q.lo && !q.wo && !q.sc; if (as && !u.caster && standing('jet')) castsFor(o, outlineOf(standing('jet'))); if (u.caster) u.caster.visible = as;
}

// ---- where it stands ----------------------------------------------------------------------------
// The ship is drawn riding the sea, a little beside its place in the rules. An aircraft on deck rides with it, and one that comes in or has just left does so more and
// more the nearer it is, so that nothing jumps when wheels touch the deck
export function onShip(stage, o, q) {
  if (q.dk === undefined) shadeUnder(o, q, false);
  if (q.dk !== undefined) {
    const ship = stage.objects.get('q' + q.dk); if (!ship || !q.on) return; const a = q.on; ship.updateWorldMatrix(true, false); o.position.set(a.x, a.y, a.z).applyMatrix4(ship.matrixWorld); o.quaternion.copy(ship.quaternion).multiply(q1.setFromEuler(e1.set(a.p ?? 0, -a.h, -(a.r ?? 0)))); shadeUnder(o, q, true); if (q.stays) o.visible = false; return;
  }
  for (const s of [...(stage.carriers ?? []), ...(stage.pads ?? [])]) {
    const [far, full, high, low] = s.pad ? [260, 160, 70, 40] : [520, 300, 150, 90], d = Math.hypot(q.x - s.q.x, q.z - s.q.z); if (d > far || q.y > high) continue; const near = ease(clamp((far - d) / full, 0, 1)) * ease(clamp((high - q.y) / low, 0, 1)); if (near <= 0) continue;
    v1.set(q.x, q.y, q.z).applyMatrix4(s.back); const above = s.pad ? Math.abs(v1.x) < 14 && Math.abs(v1.z) < 82 : d < 190; if (s.pad) { const down = ease(clamp(1 - (v1.y - s.pad[1]) / 3, 0, 1)) * (Math.hypot(v1.x, v1.z - s.pad[0]) < 6 ? 1 : 0); if (down > 0) o.quaternion.slerp(q1.setFromEuler(e1.set(q.p ?? 0, wrapAngle(s.q.h - q.h), -(q.r ?? 0))).premultiply(s.o.quaternion), down); } // with its wheels on the pad it leans with the ship
    v1.applyMatrix4(s.o.matrixWorld); o.position.lerp(v1, near); o.userData.over = above ? s : null; return;
  }
  o.userData.over = null;
}

// ---- those that stand ready ------------------------------------------------------------------------
// A jet or helicopter that stands still is one shape for each of its paints, made from the real thing, wings spread. Everything that does not show is left out
const still = {};
function melt(g, skip) {
  g.updateMatrixWorld(true); const by = new Map(), back = g.matrixWorld.clone().invert();
  g.traverse((o) => { if (!o.isMesh || skip(o)) return; let p = o; while (p && p !== g) { if (!p.visible) return; p = p.parent; } const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); geo.applyMatrix4(m1.multiplyMatrices(back, o.matrixWorld)); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(geo); });
  return [...by].map(([mat, list]) => { const keep = Object.keys(list[0].attributes).filter((n) => list.every((l) => l.attributes[n])); for (const l of list) for (const [n, a] of Object.entries(l.attributes)) { if (!keep.includes(n)) { l.deleteAttribute(n); continue; } const size = n === 'color' ? 3 : a.itemSize; if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute && size === a.itemSize) continue; const f = new Float32Array(a.count * size); for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) f[i * size + k] = a.getComponent(i, k); l.setAttribute(n, new THREE.BufferAttribute(f, size)); } return [mergeGeometries(list), mat]; });
}
function standing(kind) {
  if (still[kind]) return still[kind]; if (!(kit ?? build())) return null; let list;
  if (kind === 'jet') { if (!jetReady()) return null; const { g, set } = jetView(); set({ thr: 0 }, 0); legs(g).set(1, 0, false); list = melt(g, (o) => inBay(o) || o.material.isShaderMaterial); }
  else { const m = airModel('helicopter'); if (!m) return null; m.part.sonar.visible = false; list = melt(m.g, () => false); }
  list.sort((a, b) => b[0].attributes.position.count - a[0].attributes.position.count); return (still[kind] = list);
}
// Beyond this many metres, where one is a dozen pixels wide, the plain far shape that the model has for those that never fly will do
const FAR = 900, plain = {};
function distant(kind) {
  if (plain[kind]) return plain[kind]; const geos = [], mat = kit.burnt.clone(); mat.onBeforeCompile = kit.burnt.onBeforeCompile; mat.customProgramCacheKey = kit.burnt.customProgramCacheKey; mat.color.setHex(kind === 'jet' ? 0x6b7072 : 0x7f878c); mat.roughness = 0.6;
  carrierFiles().air.getObjectByName(`${kind}_far`)?.traverse((m) => m.isMesh && geos.push([m.geometry, mat])); return (plain[kind] = geos);
}
// Burnt out and broken up (deckwreck.js)
function wreckOf(kind, way = 0) { const g = new THREE.Group(), geos = []; carrierFiles().air.getObjectByName(`${kind}_near`).traverse((m) => m.isMesh && geos.push(m.geometry)); g.add(new THREE.Mesh(wreckGeo(kind, way % WAYS, geos, STAND[kind]), wreckMat())); const d = shadow(kind); g.add(d); d.scale.set(1.5, 1, 1.35); return g; }
const parted = {}; // the jet in three: its body, and each outer wing
function parts(kind) {
  if (parted[kind]) return parted[kind]; const l = standing(kind); if (!l) return { body: [], left: [], right: [], top: 0 }; if (kind !== 'jet') return (parted[kind] = { body: l, left: [], right: [], top: 0 });
  const top = hingeTop(l), p = { body: [], left: [], right: [], top }; for (const [geo, mat] of l) { const c = cutWings(geo, top); for (const k of ['body', 'left', 'right']) if (c[k]) p[k].push([c[k], mat]); } return (parted[kind] = p);
}
const outlines = new Map(), outlineOf = (l) => { if (!outlines.has(l)) outlines.set(l, outline(l)); return outlines.get(l); };
const make = (kind) => {
  const g = new THREE.Group(), p = parts(kind), put = (to, l) => { for (const [geo, mat] of l) { const m = new THREE.Mesh(geo, mat); if (mat.transparent) m.renderOrder = 5.5; to.add(m); } if (l.length) castsFor(to, outlineOf(l)); }; put(g, p.body);
  if (p.left.length) { const w = [-1, 1].map((s) => { const o = new THREE.Group(); o.position.set(s * HINGE, p.top, 0); put(o, s < 0 ? p.left : p.right); g.add(o); return o; }); g.userData.wings = w; g.userData.fold = (k) => { g.userData.folded = k; const a = ease(clamp(k, 0, 1)) * UPRIGHT; w[0].rotation.z = -a; w[1].rotation.z = a; if (g.userData.dark) g.userData.dark.scale.x = 1 - 0.34 * ease(clamp(k, 0, 1)); }; g.userData.fold(0); }
  return g;
};

// The dark patch under an aircraft, without which it seems to float: its outline from above, blurred. `size` metres of deck across the picture
const SIZE = 26, shade = {};
function shadowOf(name, geos) {
  if (shade[name]) return shade[name]; const n = 128, c = document.createElement('canvas'), b = document.createElement('canvas'); c.width = c.height = b.width = b.height = n; const x = c.getContext('2d'), y = b.getContext('2d'), k = n / SIZE; x.fillStyle = '#000'; x.beginPath();
  for (const g of geos) { const P = g.attributes.position, I = g.index, at = (i) => (I ? I.getX(i) : i); for (let i = 0; i < (I ? I.count : P.count); i += 3) for (let e = 0; e < 3; e++) { const v = at(i + e); x[e ? 'lineTo' : 'moveTo'](n / 2 + P.getX(v) * k, n / 2 + P.getZ(v) * k); } }
  x.fill('nonzero'); x.strokeStyle = '#000'; x.lineWidth = 0.6; x.stroke(); y.filter = 'blur(2.2px)'; y.globalAlpha = 0.5; y.drawImage(c, 0, 0); y.filter = 'blur(1.5px)'; y.globalAlpha = 0.22; y.drawImage(c, 0, 0);
  const map = new THREE.CanvasTexture(b), mat = new THREE.MeshBasicMaterial({ map, color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  kit.quad ??= new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2); return (shade[name] = mat);
}
const shadow = (kind) => { const l = standing(kind); if (!l) return new THREE.Group(); const m = new THREE.Mesh(kit.quad ?? new THREE.BufferGeometry(), shadowOf(kind, l.filter(([, mat]) => !mat.transparent).map(([g]) => g))); m.geometry = kit.quad; m.renderOrder = 0.5; m.userData.shade = true; return m; };
const tugShade = () => { const l = []; kit.tug.traverse((m) => m.isMesh && l.push(m.geometry)); const m = new THREE.Mesh(kit.quad, shadowOf('tug', l)); m.geometry = kit.quad; m.position.y = 0.05; m.renderOrder = 0.5; m.userData.shade = true; return m; };
// Hung under one that moves on deck, and only there while it is low over it
function shadeUnder(o, q, on) {
  const u = o.userData, a = u.shade; if (!on) { if (a) a.visible = false; return; } const kind = q.ak === 2 ? 'jet' : 'heli'; if (!a) { if (!(kit ?? build())) return; u.shade = shadow(kind); o.add(u.shade); }
  u.shade.visible = true; u.shade.position.y = -STAND[kind] + 0.05;
}

// ---- one ship ---------------------------------------------------------------------------------------
const ends = {};
// The lamps at the ends of one that stands on deck. Those of a jet's wings go up with them
function tipped(m, kind) {
  const l = (ends[kind] ??= tipLamps(kind === 'heli' ? HELI_TIPS : tipsOf((standing(kind) ?? []).filter(([, mat]) => !mat.transparent).map(([geo]) => geo)), 0.9)), w = m.userData.wings; if (!w) { m.add(createLamps(l)); return; }
  m.add(createLamps([l[2]])); w.forEach((o, i) => { const [p, ...more] = l[i]; o.add(createLamps([[[p[0] - o.position.x, p[1] - o.position.y, p[2] - o.position.z], ...more]])); });
}
const beacon = (at = [0, 1.75, 0.6]) => createLamps([[at, 0xffa31f, -1.6, [0.9, 0.25, 0]]]);
function crew(o, i) { // everything here that belongs to one ship and lives as long as it does
  const g = new THREE.Group(), spots = SPOTS.map((s) => { const m = make(s.kind); tipped(m, s.kind); m.position.set(s.x, DECK + STAND[s.kind], s.z); m.rotation.y = -s.h; m.visible = false; const d = shadow(s.kind); d.position.y = -STAND[s.kind] + 0.05; m.add(d); m.userData.dark = d; m.userData.fold?.(1); const f = new THREE.Group(); for (const [geo, mat] of distant(s.kind)) f.add(new THREE.Mesh(geo, mat)); f.visible = false; m.userData.far = f; m.add(f); g.add(m); return m; }), wrecks = SPOTS.map(() => null);
  const tugs = newTugs().map(tugOf), row = alike(tugs); g.add(row);
  const ropes = [0, 1].map(() => { const m = new THREE.Mesh(kit.line, kit.rope); m.visible = false; g.add(m); return m; });
  const cats = CATS.map((c) => ({ c, s: 0, going: false, steam: 0 })), across = [Math.cos(STRIP.hdg), Math.sin(STRIP.hdg)];
  const wires = STRIP.wires.map((s) => { const [x, z] = stripAt(s); return { a: [x - across[0] * 14.2, z - across[1] * 14.2], b: [x + across[0] * 14.2, z + across[1] * 14.2], mid: [x, z], pull: null }; });
  const traffic = newTraffic(); for (const c of traffic.carts) { for (const e of c.tow ? [c, c.tow] : [c]) { e.o = copy(e === c ? kit.cart : kit.bombs); e.o.position.set(0, 0, 0); e.o.rotation.set(0, 0, 0, 'YXZ'); g.add(e.o); } c.lamp = beacon(); c.o.add(c.lamp); } const wheeled = traffic.carts.flatMap((c) => (c.tow ? [c, c.tow] : [c])); for (const m of wheeled) m.o.add(tugShade());
  const team = newCrew(), seats = [...traffic.carts, ...tugs], drivers = seats.map((s, n) => ({ n, act: 'sit', wear: outfit(wearOf(n % 3 ? 'blue' : 'yellow', n), n + 40), off: true })), people = createPeople(team.list.length + seats.length, { ship: i, kind: 'carrier' }); for (const p of team.list) p.wear = outfit(wearOf(p.color, p.n), p.n); if (people) g.add(people); const was = o.userData.dispose; o.userData.dispose = () => { people?.userData.dispose(); was?.(); }; // their places are free again once the ship is gone
  o.add(g); return { fresh: true, g, traffic, wheeled, team, seats, drivers, people, wrecks, spots, tugs, row, ropes, cats, wires, sp: '' };
}
const tugOf = (t) => { const m = copy(kit.tug), rod = new THREE.Mesh(kit.bar, kit.plain); m.rotation.order = 'YXZ'; const lamp = beacon([0.45, 1.24, -1.3]); rod.position.z = TUG.hook; rod.scale.z = 3.4; m.add(lamp, rod, tugShade()); return Object.assign(t, { o: m, lamp, rod }); };
const span = (m, x, y, z, X_, Y_, Z_) => { v1.set(X_ - x, Y_ - y, Z_ - z); m.position.set(x, y, z); m.scale.set(1, 1, v1.length()); m.quaternion.setFromUnitVectors(Z, v1.normalize()); };
// The tugs are all alike, so each part of them is drawn in one go for all. The tugs themselves only say where that is, until `end`, when each goes its own way
function alike(tugs) {
  const g = new THREE.Group(), leaves = tugs.map((t) => { const l = []; g.add(t.o); t.o.traverse((m) => m.isMesh && l.push(m)); return l; });
  const rows = leaves[0].map((m, k) => { const mat = m.material.clone(); mat.onBeforeCompile = m.material.onBeforeCompile; mat.customProgramCacheKey = m.material.customProgramCacheKey; const r = new THREE.InstancedMesh(m.geometry, mat, tugs.length); r.renderOrder = m.renderOrder; r.frustumCulled = false; for (const l of leaves) { l[k].layers.mask = 0; l[k].userData.apart = true; } g.add(r); return r; });
  g.userData.show = () => rows.forEach((r, k) => { let n = 0; for (const [i, t] of tugs.entries()) { const m = leaves[i][k]; if (!t.o.visible || !m.visible) continue; m.updateMatrix(); m1.copy(m.matrix); for (let p = m.parent; p !== g; p = p.parent) { p.updateMatrix(); m1.premultiply(p.matrix); } r.setMatrixAt(n++, m1); } r.count = n; r.visible = n > 0; r.instanceMatrix.needsUpdate = true; });
  g.userData.end = () => { for (const r of rows) { g.remove(r); r.dispose(); r.material.dispose(); } rows.length = 0; for (const m of leaves.flat()) { m.layers.mask = 1; delete m.userData.apart; } }; return g;
}
// Turns a place on the ship into one in the world
const world = (o, x, y, z, to = v2) => to.set(x, y, z).applyMatrix4(o.matrixWorld);

// Before any aircraft is drawn: which ships there are, and how to get from the place of one in the rules to the one where it is drawn
export function deckStart(stage, state) {
  stage.carriers = []; stage.pads = []; // pads: the destroyers, which have a helicopter on their stern
  for (const q of state.tr ?? []) if (q.cvn || q.w) { const o = stage.objects.get('q' + q.i); if (!o) continue; o.updateMatrixWorld(); const back = new THREE.Matrix4().compose(new THREE.Vector3(q.x, q.y, q.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(q.p ?? 0, -q.h, -(q.r ?? 0), 'YXZ')), new THREE.Vector3(1, 1, 1)).invert(); if (q.cvn) stage.carriers.push({ q, o, back }); else stage.pads.push({ q, o, back, pad: WARSHIP.hawk.pad }); }
}
export function drawDecks(stage, state, dt) {
  for (const { q, o } of stage.carriers) {
    const far = stage.camera.position.distanceTo(o.position), u = o.userData; if (far > 4200) { if (u.deck) u.deck.g.visible = false; continue; } if (!u.deck) { if (!(kit ?? build())) return; u.deck = crew(o, q.i); }
    const D = u.deck, gone = !!q.lo || q.br !== undefined, on = (state.ac ?? []).filter((a) => a.dk === q.i); D.g.visible = !gone; if (far < 1500 && u.part) wave(u.part, q, shared.uTime.value); if (gone) { u.hangar?.()?.userData.leave(); D.slide ??= { list: letGo(o, D, on) }; for (const a of on) a.stays = true; slideOn(stage, D.slide, o, q, dt); continue; }
    u.hangar?.()?.userData.show(q.cvn.hg, dt, far, stage.camera, q.i); if (q.cvn.sp !== D.sp) { D.sp = q.cvn.sp; D.spots.forEach((m, i) => { if (!m.userData.fold) m.visible = /\d/.test(D.sp[i] ?? '-'); const s = SPOTS[i], w = D.wrecks[i]; if (D.sp[i] === 'x' && !w) { const b = (D.wrecks[i] = wreckOf(s.kind, i)); b.position.set(s.x, DECK + STAND[s.kind], s.z); b.rotation.y = -s.h + 0.1; b.children.at(-1).position.y = 0.07 - STAND[s.kind]; D.g.add(b); } else if (w) w.visible = D.sp[i] === 'x'; }); }
    towed(D, on, dt); D.spots.forEach((m, i) => {
      const s = SPOTS[i], here = /\d/.test(D.sp[i] ?? '-'), u = m.userData; if (u.fold) { // wings up while it stands, and down before it leaves. Until they are, this one is drawn and not the one with running engines
        const a = here ? null : on.find((e) => e.ak === 2 && !e.tg && !e.ct && e.v < 0.05 && Math.hypot(e.on.x - s.x, e.on.z - s.z) < 0.3), was = u.folded, want = here ? 1 : a ? 1 - clamp((a.th / 0.35 - 0.08) / 0.7, 0, 1) : 0;
        if (here && !m.visible && D.last && Math.hypot(D.last.x - s.x, D.last.z - s.z) < 1) u.fold(D.last.k); if (m.visible || a) u.fold(was + clamp(want - was, -dt / 2.6, dt / 5)); else if (!here) u.fold(0); if (a && (want > 0 || u.folded > 0.01) && (m.visible || want > 0.5)) { a.stays = true; if (!m.visible) u.fold(want); } m.visible = here || !!a?.stays; if (D.fresh && here) u.fold(1);
      }
      if (m.visible) for (const c of m.children) c.visible = c === u.far ? far >= FAR : far < 700 || (far < FAR && (c === m.children[0] || !!u.wings?.includes(c)));
    }); D.fresh = false;
    const speed = [Math.sin(q.h) * q.v, -Math.cos(q.h) * q.v]; catapults(stage, o, D, q, on, dt, far, speed); arrest(o, D, on, dt); tractors(D, q.cvn, on, dt, far); D.row.userData.show(); carts(D, q, on, state, dt, far, stage.camera); if (D.people?.visible && u.fore?.userData.crew) u.fore.userData.crew.visible = false;
    if (far < 1500) for (const a of on) if (a.ak === 2) blast(stage, o, a, dt, speed, q);
  }
}

// The ship is lost: all that stands or drives on its deck is on its own now
function letGo(o, D, on) {
  const list = [], take = (body, x, z, h, up, r) => { body.traverse((m) => { if (m.isPoints) m.visible = false; }); list.push(loose(body, x, z, h, up, r)); }, open = (m) => { for (const c of m.children) c.visible = c !== m.userData.far; return m; };
  D.row.userData.end(); D.spots.forEach((m, i) => { const s = SPOTS[i]; if (m.visible) take(open(m), s.x, s.z, s.h, STAND[s.kind], s.kind === 'jet' ? 5.5 : 4.5); const w = D.wrecks[i]; if (w?.visible) take(w, s.x, s.z, s.h + 0.1, STAND[s.kind], 5); });
  for (const a of on) if (a.on.y > DECK - 1 && a.on.y < DECK + 4 && !a.stays) { const kind = a.ak === 2 ? 'jet' : 'heli'; take(make(kind), a.on.x, a.on.z, a.on.h, STAND[kind], kind === 'jet' ? 6 : 4.5); }
  for (const c of [...D.tugs.filter((t) => !t.low), ...D.wheeled]) take(c.o, c.x, c.z, c.h, 0, 1.6);
  for (const [n, m] of Object.entries(o.userData.part ?? {})) if (/^(cart_|fire_|forklift|crane)/.test(n) && !m.userData.gone) { const p = m.userData.home; take(bare(m), p.x, p.z, -2 * Math.atan2(m.quaternion.y, m.quaternion.w), 0, n === 'crane' ? 4 : 1.6); m.userData.gone = true; m.visible = false; } // the ones that stand about
  for (const [p, body] of o.userData.hand?.() ?? []) take(body, p.x, p.z, p.h, STAND[p.kind], p.kind === 'jet' ? 5 : 4); return list;
}

// The shuttle runs along its slot with the jet on it, and back again by itself. Steam leaks out of the slot behind it, and hangs over the deck
function catapults(stage, o, D, q, on, dt, far, [vx, vz]) {
  const fx = stage.effects; for (const [i, k] of D.cats.entries()) {
    const { c } = k, long = Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1]), dx = Math.sin(c.hdg), dz = -Math.cos(c.hdg), a = on.find((e) => e.ct === i + 1), at = a ? clamp((a.on.x - c.from[0]) * dx + (a.on.z - c.from[1]) * dz, 0, long) : null;
    const was = k.s; if (at !== null) { k.s = at; if (at > 1) k.going = true; } else if (k.going) { k.s = Math.min(long, k.s + 60 * dt); if (k.s >= long) k.going = false; } else k.s = Math.max(0, k.s - (k.rest > 0 ? 0 : 24) * dt); k.rest = k.going ? 1.6 : Math.max(0, (k.rest ?? 0) - dt);
    const part = o.userData.part?.['shuttle' + (i + 1)]; if (part?.userData.home) part.position.set(part.userData.home.x + dx * k.s, part.userData.home.y, part.userData.home.z + dz * k.s);
    if (at !== null && at < 1) k.steam = Math.max(k.steam, 0.35); if (k.going) k.steam = 1; k.steam = Math.max(0, k.steam - dt / 9); if (far > 1500 || k.steam <= 0) continue;
    const puff = (s, v, big, thick) => { const p = world(o, c.from[0] + dx * (s - NOSE) + j(0.5), DECK + 0.15, c.from[1] + dz * (s - NOSE) + j(0.5)); fx.emit('mist', p.x, p.y, p.z, vx * 0.55 + j(1.6), rand(0.4, v), vz * 0.55 + j(1.6), big, rand(1.6, 3.6), 1.5, thick); };
    if (k.going && k.s > was) for (let n = (k.s - was) * 9; Math.random() < n; n--) puff(was + Math.random() * (k.s - was), 3.2, rand(0.6, 1.7), 0.42); // right behind the shuttle
    else for (let n = dt * (k.rest > 0 || k.s > 1 ? 210 : 50) * k.steam; Math.random() < n; n--) puff(Math.random() * (k.rest > 0 || k.s > 1 ? long : 14), 1.8, rand(0.6, 1.5), 0.3 * k.steam + 0.06);
  }
}
// The jet of the engines hits the deflector and goes up. Where a jet has come down its tyres smoke, and the hook throws sparks
function blast(stage, o, a, dt, [vx, vz], q) {
  const up = a.ct ? o.userData.part?.[`jbd${a.ct}`] : null; a.shield = up?.visible && up.userData.a > 0.3 ? up : null; // its flames end there (jets.js)
  const fx = stage.effects, s = Math.sin(a.on.h), c = Math.cos(a.on.h), at = (x, y, z, to) => world(o, a.on.x + x * c - z * s, a.on.y + y, a.on.z + x * s + z * c, to), k = ((stage.landed ??= new Map()).get(a.i) ?? { v: a.v, was: a.v });
  if (a.ct && a.th > 0.6) { const p0 = at(0, 0, 15.5, v2).clone(), p1 = at(0, 1, 17, v3).clone().sub(p0); for (let n = dt * 70 * (a.th - 0.5) * (a.v < 4 ? 1 : 0); Math.random() < n; n--) fx.emit(Math.random() < 0.25 ? 'smoke' : 'mist', p0.x + j(5), p0.y + rand(-1, 1.6), p0.z + j(5), p1.x * 3 + vx + j(4), rand(8, 17), p1.z * 3 + vz + j(4), rand(0.8, 1.8), rand(0.7, 1.6), 2.4, 0.09); }
  if (a.hk && a.v > 6) { // it is on the strip: once, when it comes down, and then for as long as the hook drags
    if (!k.down) { k.down = true; for (const x of [-1.6, 1.6]) for (let n = 0; n < 34; n++) { const p = at(x + j(0.6), -1.9, 2.4 + j(1.5)); fx.emit('smoke', p.x, p.y, p.z, vx + j(5) + Math.sin(q.h) * rand(0, 16), rand(0.3, 2.6), vz + j(5) - Math.cos(q.h) * rand(0, 16), rand(0.35, 0.9), rand(0.9, 2.2), 2.2, 0.3); } }
    const p = at(...HOOK), w = Math.sin(q.h + a.on.h), e = -Math.cos(q.h + a.on.h); for (let n = dt * 150 * clamp(a.v / 40, 0, 1); Math.random() < n; n--) fx.emit('tracer', p.x + j(0.3), p.y, p.z + j(0.3), w * a.v * rand(0.2, 0.7) + j(7), rand(0.5, 5), e * a.v * rand(0.2, 0.7) + j(7), rand(0.05, 0.12), rand(0.12, 0.4), 0, 1);
  } else if (a.v < 1) k.down = false;
  stage.landed.set(a.i, k); if (stage.landed.size > 60) stage.landed.clear();
}
// The wire that is caught is pulled out into a V. When the jet has stopped it falls off the hook and is wound back in
function arrest(o, D, on, dt) {
  const a = on.find((e) => e.aw), i = a ? a.aw - 1 : D.held; D.ropes.forEach((r) => { r.visible = false; }); D.wires.forEach((w, n) => { const p = o.userData.part?.['wire' + (n + 1)]; if (p && (n === i)) p.visible = false; }); if (i === undefined) return; const w = D.wires[i];
  if (a) { D.held = i; const s = Math.sin(a.on.h), c = Math.cos(a.on.h); w.pull = [a.on.x + HOOK[0] * c - HOOK[2] * s, a.on.z + HOOK[0] * s + HOOK[2] * c]; }
  else if (w.pull) { const dx = w.mid[0] - w.pull[0], dz = w.mid[1] - w.pull[1], d = Math.hypot(dx, dz), step = Math.min(d, dt * (6 + d * 0.7)); if (d < 0.1) { w.pull = null; D.held = undefined; const p = o.userData.part?.['wire' + (i + 1)]; if (p) p.visible = true; return; } w.pull[0] += (dx / d) * step; w.pull[1] += (dz / d) * step; } else { D.held = undefined; return; }
  span(D.ropes[0], w.a[0], DECK + 0.09, w.a[1], w.pull[0], DECK + 0.1, w.pull[1]); span(D.ropes[1], w.b[0], DECK + 0.09, w.b[1], w.pull[0], DECK + 0.1, w.pull[1]); D.ropes[0].visible = D.ropes[1].visible = true;
}
// Tugs (sim/decktugs.js), each with its towbar. One that holds an aircraft is drawn where that one has it, so that the two never come apart
function tractors(D, cvn, on, dt, far) {
  D.tugs.forEach((t, i) => {
    const e = cvn.tu?.[i], a = e?.length === 1 ? on.find((o) => o.i === e[0]) : null, was = t.held; t.busy = !!e?.length; t.held = !!a; t.long = 3.4; let to = tugShown(e, t.home);
    if (a) { const g = tugAt({ ...a.on, b: a.nw, g: a.ta }, a.ak === 2 ? 'jet' : 'heli'); to = [g.x, g.z, g.h, wrapAngle(Math.atan2(g.hook[0] - g.from[0], g.from[1] - g.hook[1]) - g.h)]; t.long = Math.hypot(g.hook[0] - g.from[0], g.hook[1] - g.from[1]); }
    if (a && !was) { const d = Math.hypot(t.x - to[0], t.z - to[1]); t.gap = d < 3 ? [t.x - to[0], t.z - to[1], wrapAngle(t.h - to[2]), wrapAngle(t.bar - to[3])] : [0, 0, 0, 0]; } const k = a ? Math.exp(-1.6 * dt) : 0; t.gap = (t.gap ?? [0, 0, 0, 0]).map((v) => v * k); // what is left between the two when it takes hold goes away bit by bit
    [t.x, t.z, t.h, t.bar] = to.map((v, n) => v + t.gap[n]);
    t.o.visible = far < (t.low ? 500 : 1200); t.lamp.visible = t.busy; t.y = t.low ? HANGAR : DECK; t.o.position.set(t.x, t.y, t.z); t.o.rotation.y = -t.h; t.rod.visible = far < 500; t.rod.rotation.y = -t.bar; t.rod.scale.z = t.long;
  });
}
// A jet that a tug takes to the hangar or out of it has its wings folded up. It is drawn as those that stand ready are, for the one with engines can't fold them
function towed(D, on, dt) {
  const T = (D.towed ??= new Map()); for (const [id, t] of T) if (!on.some((a) => a.i === id)) { D.last = { x: t.m.position.x, z: t.m.position.z, k: t.m.userData.folded }; D.g.remove(t.m); T.delete(id); (D.shelf ??= []).push(t.m); }
  for (const a of on) if (a.ak === 2 && (a.fw || T.has(a.i)) && (a.tg || a.on.y < DECK + 1.9 || T.has(a.i) || a.v > 0)) {
    let t = T.get(a.i); if (!t) { const m = D.shelf?.pop() ?? make('jet'); if (!m.userData.fold) continue; if (!m.userData.dark) { const d = shadow('jet'); d.position.y = -STAND.jet + 0.05; m.add(d); m.userData.dark = d; } m.rotation.order = 'YXZ'; D.g.add(m); T.set(a.i, (t = { m })); m.userData.fold(D.drawn?.has(a.i) ? 0 : 1); }
    const u = t.m.userData, k = u.folded; u.fold(k + clamp((a.fw ? 1 : 0) - k, -dt / 5, dt / 5)); t.m.position.set(a.on.x, a.on.y, a.on.z); t.m.rotation.set(a.on.p ?? 0, -a.on.h, 0); a.stays = true;
  }
  D.drawn = new Set(on.filter((a) => a.ak === 2 && !a.fw).map((a) => a.i));
}

// Carts that go about their work while nothing flies (decktraffic.js)
const SEAT = [0, 0.2, -0.38]; // where one sits in a tug or cart: how much higher than standing, how far behind its middle, and how far to the right: at the wheel, on the left
function carts(D, q, on, state, dt, far, camera) {
  const show = far < 1200; for (const c of D.wheeled) c.o.visible = show; for (const c of D.traffic.carts) c.lamp.visible = !!c.way; if (!show) { if (D.people) D.people.visible = false; return; }
  const landing = (state.ac ?? []).some((a) => a.ak === 2 && a.g && a.dk === undefined && Math.hypot(a.x - q.x, a.z - q.z) < 1500), hurt = (q.ht?.length ?? 0) > 3 || !!q.ht?.some((h) => h[1] > 12) || Math.abs(q.r ?? 0) > 0.12; // holes far down leave the deck at work, one in the deck itself does not
 
  drive(D.traffic, { movers: on.map((a) => ({ ak: a.ak, ct: a.ct, z: a.on.z })), landing, sp: q.cvn.sp, shut: hurt || !!q.cvn.tu?.some((e, i) => e?.length > 1 && !D.tugs[i]?.low) }, Math.min(dt, 0.1)); for (const c of D.wheeled) { c.o.position.set(c.x, DECK, c.z); c.o.rotation.y = -c.h; }
  if (far < 800 && !hurt) crewStep(D.team, { movers: on.map((a) => ({ i: a.i, ak: a.ak, ct: a.ct, th: a.th, bu: a.bu, aw: a.aw, v: a.v, ...a.on })), landing, sp: q.cvn.sp, carts: D.wheeled, parked: PARKED.filter((_, i) => /\d/.test(q.cvn.pk?.[i] ?? '-')) }, Math.min(dt, 0.1)); if (!D.people) return; D.people.visible = far < 800 && !hurt; if (!D.people.visible) return; for (const c of D.traffic.carts) c.taken = !!c.way; for (const t of D.tugs) t.taken = !!t.busy;
  D.drivers.forEach((p, i) => { const s = D.seats[i]; p.off = !s.taken; p.h = s.h; p.x = s.x - Math.sin(s.h) * SEAT[1] + Math.cos(s.h) * SEAT[2]; p.y = (s.y ?? DECK) + SEAT[0]; p.z = s.z + Math.cos(s.h) * SEAT[1] + Math.sin(s.h) * SEAT[2]; }); D.people.userData.show([...D.team.list, ...D.drivers], dt, camera);
}

// All the shapes that throw a shadow for something else
export const decksOutlines = () => ['jet', 'heli'].flatMap((k) => { const p = parts(k); return [standing(k), p.body, p.left, p.right].filter((l) => l?.length).map(outlineOf); });
// One of each, for the warm-up
export function decksWarm() { if (!(kit ?? build())) return []; const g = new THREE.Group(); legs(g).set(1, 1, true); return [...peopleWarm(),  tugShade(), make('jet'), make('heli'), ...[0, 1, 2].flatMap((w) => [wreckOf('jet', w), wreckOf('heli', w)]), shadow('jet'), shadow('heli'), alike(newTugs().map(tugOf)), copy(kit.cart), new THREE.Mesh(kit.line, kit.rope), new THREE.Mesh(kit.bar, kit.plain), g]; }
