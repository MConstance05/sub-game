// The submarine: about 110 m long, bow at -Z, from its model files. Every weapon has its own hatch or shutter, which are
// separate parts that only show while something of that kind is open. The skin and what is bolted to it are single meshes in
// the hull's own coordinates, so that holes, dents and breaks can be worked out from the place on the hull.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clamp, wrapAngle } from '../sim/constants.js';
import { TUBES, DECOYS, DECK, LAUNCHER, ARRAYPORT } from '../sim/ports.js';
import { AWAY } from '../sim/pods.js';
import { throughWater } from './seabed.js';
import { takeOutline } from './lapping.js';
import { MAX_SCARS, MAX_DENTS, measureSkin, hullPoint, hullMaterial, paintMaterial, tornPlates, bendAt, sunkAt, RIDES } from './hull.js';
import { SAIL_Z, tileTexture, buildLooseEnds } from './fittings.js';
import { buildInterior } from './interior.js';
import { slim } from './lean.js';
import { refined, refinedNear, letGo } from './refine.js';
import { createDefence } from './defence.js';
import { createAirBoxes } from './airboxes.js';
import { createDeckGun, loadCiws } from './ciws.js';
import { hasTube, tubeShape, coverShape, lidShape } from './silo.js';
import plan from '../assets/submarine.json';
import first from '../boats/multipurpose.js';
import boat from '../assets/boat.pack?url';
import launcher from '../assets/launcher.pack?url';
import canister from '../assets/canister.pack?url';

const models = {};
// The files are packed with gzip, which makes them a quarter of the size to fetch
async function fetchModel(url) {
  const reply = await fetch(url); if (!reply.ok) throw new Error(`${url}: ${reply.status}`);
  const raw = await reply.arrayBuffer(), head = new Uint8Array(raw, 0, 2), packed = head[0] === 0x1f && head[1] === 0x8b; // some servers unpack them on the way
  return packed ? new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw;
}
// The model has a capsule lying in each decoy tube. The game draws its own, so that the tube is empty once they have left
function emptyDecoyTubes(o) {
  const p = o.geometry.attributes.position;
  for (const [x, y, z] of DECOYS) {
    const [ax, ay, az] = [Math.sign(x) * AWAY[0], AWAY[1], AWAY[2]];
    for (let i = 0; i < p.count; i++) {
      const dx = p.getX(i) + o.position.x - x, dy = p.getY(i) + o.position.y - y, dz = p.getZ(i) + o.position.z - z, s = dx * ax + dy * ay + dz * az;
      if (s < -0.2 && s > -1 && Math.hypot(dx - s * ax, dy - s * ay, dz - s * az) < 0.135) p.setXYZ(i, x - ax * 1.5 - o.position.x, y - ay * 1.5 - o.position.y, z - az * 1.5 - o.position.z); // folded away to nothing at the bottom
    }
  }
  p.needsUpdate = true;
}
let other = null; export const takeModel = (make) => { other = make; }; // another submarine in place of this one, for the developers who build the next (docs/new-submarine.md)
export async function loadSubmarine() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  await Promise.all([loadCiws(), ...Object.entries({ boat, launcher, canister }).map(async ([name, url]) => {
    const data = await fetchModel(url).catch(() => fetchModel(url)); // once more if the line dropped
    models[name] = (await loader.parseAsync(data, '')).scene;
  })]);
  models.boat.traverse((o) => { if (o.name === 'fittings') emptyDecoyTubes(o); });
  models.launcher.getObjectByName('podpost').traverse((o) => { const p = o.geometry?.attributes._paint; if (p) for (let i = 0; i < p.count; i++) p.setW(i, RIDES); });
}

// What each letter in a snapshot's list of open ports stands for: the model's shut doors, and the door for each number
const both = (list) => list.flatMap((n) => [n, `-${n}`]);
const KINDS = {
  c: ['cruise', (n) => `cruise${n + 1}`], s: ['sam', (n) => `sam${n + 1}`], a: ['anti', (n) => `anti${n + 1}`], n: ['nuke', (n) => `silo${n + 1}`],
  t: ['torpedo', (n) => `torpedo${TUBES[n][0] < 0 ? '-' : ''}${n < 2 ? '186' : '1105'}`], b: ['buoy', () => 'buoy'], p: ['drone', () => 'drone'],
  d: ['decoy', (n) => `decoy${both([10, 11, 12, 13, 14])[n]}`], m: ['mine', (n) => (n ? 'mine-1' : 'mine1')],
};
const COUNT = { c: 12, s: 8, a: 6, n: 16, t: 4, b: 1, p: 1, d: 10, m: 2 };
const OPENS = 1.7, SHUTS = 0.8; // how much of the way a hatch moves in a second
const LOWERED = -4.2; // the masts, inside the sail
const PIN = plan.parts.podbox, POST = plan.parts.podpost.at[1], RISE = 1.8, FLUSH = 1.78; // FLUSH: how far the platform slides on up the piston, to end level with the deck

const ease = (k) => k * k * (3 - 2 * k), T = new THREE.Vector3(), A = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4();
let kit;
function shared() {
  if (kit) return kit;
  const m = (o) => throughWater(new THREE.MeshStandardMaterial(o));
  return (kit = {
    loose: hullMaterial({ map: tileTexture(), vertexColors: true, roughness: 0.75, metalness: 0 }, null, 'loose'), // never damaged itself
    ripped: m({ color: 0x262828, roughness: 0.7, metalness: 0.35, side: THREE.DoubleSide }),
    rooms: { vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.4 },
  });
}
// The same shapes with enough corners to bend, for a boat that has been hit. Made the first time, under the loading screen (warm.js), and shared
const supple = new Map(), most = (x, y) => (y > 7 ? 4 : y > 2.5 ? 0.75 : 1.5);
const bendable = (geo) => { let g = supple.get(geo); if (!g) { supple.set(geo, (g = geo.userData.supple?.(most) ?? refined(geo, most))); supple.set(g, g); } return g; };
export const rippedMetal = () => shared().ripped;

function parts(model, fixed, moving) { // copies of the model's parts by name
  const part = {}, root = models[model].clone();
  root.traverse((o) => { if (!o.isMesh) return; part[o.name] = o; o.material = o.geometry.attributes._rest ? moving : fixed; o.userData = { at: o.position.clone() }; });
  return { part, list: [...root.children] };
}
// The launcher's doors, and in a group of its own what stands between them, which `settle` lets down and tilts with the deck where that has been pushed in
function launcherParts(moving) {
  const { part, list } = parts('launcher', moving, moving), home = first.places.r[0], stand = new THREE.Group(), z = LAUNCHER.z, damage = moving.userData.damage; stand.userData.stands = true;
  stand.position.set(0, DECK, z); part.podpost.position.sub(T.fromArray(home)); /* where it stands in its model file */ stand.add(part.podpost); const base = part.podpost.position.y - POST;
  const settle = () => {
    const at = (x, dz) => sunkAt(damage, x, DECK, z + dz), l = at(-1.3, 0), r = at(1.3, 0), f = at(0, -1.8), b = at(0, 1.8);
    stand.position.y = DECK - (at(0, 0) * 2 + l + r + f + b) / 6; stand.rotation.set(Math.atan2(b - f, 3.6), 0, Math.atan2(l - r, 2.6));
  };
  return { part, list: [stand, ...(other ? [] : list.filter((o) => o !== part.podpost))], base, settle }; // another submarine has doors of its own
}
function pose(o, moves, v) { // one after the other, each over its own share of the way
  o.position.copy(o.userData.at); o.quaternion.identity();
  for (const { slide, turn, axis, during: [a, b] } of moves) {
    const k = ease(clamp((v - a) / (b - a), 0, 1));
    if (slide) o.position.add(T.fromArray(slide).multiplyScalar(k).applyQuaternion(o.quaternion));
    else o.quaternion.multiply(Q.setFromAxisAngle(A.fromArray(axis), THREE.MathUtils.degToRad(turn) * k));
  }
}

const TURRETS = { 1: 'air', 2: 'defence', 3: 'gun' }, MAKE = { air: createAirBoxes, defence: createDefence, gun: createDeckGun }; // by the number of the load (PODS)
// The plain platform of the launcher, for what stands on it: without the collar round the piston
let bare; function platform(geo) {
  if (bare) return bare; const g = geo.index ? geo.toNonIndexed() : geo.clone(), p = g.attributes.position, keep = []; for (let i = 0; i < p.count; i += 3) { let up = 0, wide = 9; for (const k of [0, 1, 2]) { up = Math.max(up, p.getY(i + k) + 2.54); wide = Math.min(wide, Math.hypot(p.getX(i + k), p.getZ(i + k))); } if (!(up > 0.285 && wide < 1.3)) keep.push(i, i + 1, i + 2); }
  g.setIndex(keep); return (bare = g);
}
// The canister launcher. It lies folded under its two doors, and is only made for a boat that uses it
function createLauncher(moving) {
  const { part, list, base, settle } = launcherParts(moving), can = models.canister.children[0], tubes = plan.canisters;
  const cans = new THREE.InstancedMesh(can.geometry, paintMaterial(), tubes.length); cans.frustumCulled = false; part.podbox.add(cans);
  const at = [0, 0, 0, 0]; let gone = -1, kick = 0;
  const load = (n) => { if (n === gone) return; if (n > gone && gone >= 0) kick = 0.07; gone = n; tubes.forEach((p, i) => cans.setMatrixAt(i, i < n ? M.makeScale(0, 0, 0) : M.makeTranslation(...p))); cans.instanceMatrix.needsUpdate = true; };
  load(0);
  return {
    list, settle, open: () => at[0], mat: cans.material, dispose: () => cans.dispose(),
    mouth(n, p, way) { part.podbox.updateWorldMatrix(true, false); p.fromArray(plan.canisters[n % 24]); p.z -= 0.18; p.applyMatrix4(part.podbox.matrixWorld); way.set(0, 0, -1).transformDirection(part.podbox.matrixWorld); return true; },
    // [how far open, how far up, which way it faces, its tilt, tubes empty], easing between the host's reports. Says if it is still out
    pose(p, dt) {
      const want = p ?? [0, 0, 0, 0, gone], e = 1 - Math.exp(-dt * 14);
      for (let i = 0; i < 4; i++) { const d = i === 2 ? wrapAngle(want[2] - at[2]) : want[i] - at[i]; at[i] = Math.abs(d) < 0.0008 ? want[i] : i === 2 ? wrapAngle(at[2] + d * e) : at[i] + d * e; }
      const fold = THREE.MathUtils.degToRad(160) * ease(clamp(at[0], 0, 1)), up = RISE * ease(clamp(at[1], 0, 1)); kick *= Math.exp(-dt * 9);
      part.podleaf1.rotation.z = fold; part['podleaf-1'].rotation.z = -fold;
      part.podpost.position.y = base + POST + up; part.podlift.position.y = up; part.podplat.position.y = up * (FLUSH / RISE); part.podlift.rotation.y = -at[2];
      part.podbox.rotation.x = at[3]; part.podbox.position.set(0, PIN.at[1] - POST - kick * Math.sin(at[3]), PIN.at[2] - plan.parts.podpost.at[2] + kick * Math.cos(at[3]));
      if (p) load(p[4]);
      return !!p || at[0] > 0;
    },
  };
}

// What stands on the platform instead of the canisters: the anti-air launcher, the missile defence launcher or the close-in gun. The platform carries it up out of the deck
const HEAVY = 18; // how quickly the boxes of the anti-air launcher follow: they weigh tonnes, so they gather way and slow down without a jerk
const FLOOR = -2.32; // the top of the platform, from the head of its piston
function createTurret(moving, make) {
  const { part, list, base, settle } = launcherParts(moving), mat = paintMaterial(), body = make(mat), d = body.userData, at = [0, 0, 0, 0], speed = [0, 0]; let kick = 0, gone = -1;
  part.podlift.removeFromParent(); part.podplat.geometry = platform(part.podplat.geometry); part.podplat.add(body); body.position.y = FLOOR;
  return {
    list, settle, open: () => at[0], mat, body, dispose: d.dispose, tail: d.tail, launch: d.launch, rest: d.rest, mouth: (n, p, way) => d.mouth(n, p, way),
    pose(p, dt, far) {
      const want = p ?? [0, 0, 0, 0, gone], e = 1 - Math.exp(-dt * 14);
      for (let i = 0; i < 4; i++) { const w = i === 2 ? wrapAngle(want[2] - at[2]) : want[i] - at[i]; if (i > 1 && d.recoils) { const v = speed[i - 2], c = v - w * HEAVY, s = Math.exp(-HEAVY * dt); at[i] = wrapAngle(want[i] + (c * dt - w) * s); speed[i - 2] = (v - c * HEAVY * dt) * s; } else at[i] = Math.abs(w) < 0.0008 ? want[i] : i === 2 ? wrapAngle(at[2] + w * e) : at[i] + w * e; }
      const fold = THREE.MathUtils.degToRad(160) * ease(clamp(at[0], 0, 1)), up = ease(clamp(at[1], 0, 1)); kick *= Math.exp(-dt * 9);
      part.podleaf1.rotation.z = fold; part['podleaf-1'].rotation.z = -fold; part.podpost.position.y = base + POST + up * RISE; part.podplat.position.y = up * FLUSH;
      d.point(at[2], at[3], kick); d.work?.(dt, far, !!p && p[1] > 0.86);
      if (p && p[4] !== gone) { if (gone >= 0 && p[4] > gone) kick = 0.02; gone = p[4]; d.spent?.(gone); }
      return !!p || at[0] > 0;
    },
  };
}

// For a submarine with a hull of its own: what stands in the launcher, by the number of the load
export const podKind = (p) => TURRETS[p[5]] ?? 'cans', createPod = (kind, moving) => Object.assign(kind === 'cans' ? createLauncher(moving) : createTurret(moving, MAKE[kind]), { kind });

// Where the towed array leaves the boat: the open tube on the outer edge of the starboard tail fin, part of the boat model
export const ARRAY_PORT = ARRAYPORT;

export const looseKey = (z, s) => `${z}/${s}`, looseEnds = (z, s) => buildLooseEnds(z, s, Math.abs(Math.round(z)) + 1);

// Everything drawn is shared between boats; only the damage on the skin belongs to each one
export function createSubmarine() {
  shared(); if (other) return other(); // what is common to all is made for another one too: the canisters use it
  const k = shared(), g = new THREE.Group();
  const skin = hullMaterial({ vertexColors: true }), damage = skin.userData.damage; damage.uHull.value = g.matrixWorld; const fixed = hullMaterial({ vertexColors: true }, damage, 'fixed'), moving = hullMaterial({ vertexColors: true }, damage, 'moving');
  const { part, list } = parts('boat', fixed, moving); part.skin.material = skin; takeOutline(part.skin.geometry); g.add(...list);
  const doors = {}; for (const [kind, [system, name]] of Object.entries(KINDS)) doors[kind] = Array.from({ length: COUNT[kind] }, (_, n) => part[name(n)]);
  for (const o of Object.values(doors).flat()) o.visible = false;
  for (const n in part) if (n.startsWith('cap_')) part[n].visible = false;
  part.wells.visible = false; part.masts.position.y = LOWERED;

  let soft = false; // it has been hit, and is drawn with the shapes that can bend
  let rooms = null, furnished = '', inside; // the rooms inside are only there once something has opened the hull
  const holed = () => { if (inside) return; k.interior ??= slim(refined(buildInterior(), () => 1.3)); inside = new THREE.Mesh(k.interior, hullMaterial(k.rooms, damage, 'inside')); g.add(inside); fit(); };
  const add = (geo, mat) => { const o = new THREE.Mesh(soft && geo.attributes._paint ? bendable(geo) : geo, mat); g.add(o); return o; };

  let fine = null, own = null; // the skin that can bend everywhere, and the one that can near the marks only, which is much less to draw
  const supplen = (top) => { if (!top.userData.stands) top.traverse((o) => { if (o.isMesh && o.geometry.attributes._paint && (o.visible || !o.userData.well)) o.geometry = bendable(o.geometry); }); }; // the insides of a silo that is shut wait until it opens: sixteen of them at once would hold up the frame of the hit
  const soften = () => {
    if (!soft) { soft = true; for (const o of g.children) supplen(o); fine = part.skin.geometry; measureSkin(fine); }
  };
  let behind = null; // the rooms behind another hole follow in the next frame: until then they only bend a little more coarsely, and both at once would hold up the frame of the hit
  let hold = false, late = false; // while several kinds of damage are told together, so that the skin is worked out once
  const fit = () => {
    if (hold) { late = true; return; } if (!soft && !inside) return; const marks = []; for (const v of damage.uScars.value) if (v.w > 0) marks.push([v.x, v.y, v.z, v.w * 2.5, 1]); for (let i = 0; i < damage.uDented.value; i++) { const v = damage.uDents.value[i]; marks.push([v.x, v.y, v.z, v.w * 1.6]); }
    const was = own, whole = damage.uCrush.value > 0 || damage.uBend.value.y !== 0; if (soft) { own = whole ? null : refinedNear(fine, marks); part.skin.geometry = own ?? fine; if (was) letGo(was); }
    const holes = marks.filter((m) => m[4]), now = holes.join('|'); // the rooms only change with the holes
    if (inside && (!rooms || now !== furnished)) { behind = () => { behind = null; const old = rooms; furnished = now; inside.geometry = rooms = refinedNear(k.interior, holes.map(([x, y, z, r]) => [x, y, z, r * 0.6])); if (old) letGo(old); }; if (!rooms) behind(); }
  };
  // Hits: [distance along the hull, angle, size]. The hull shader cuts the holes, plates go round them
  let known = 0, plates = [];
  const u = g.userData; u.water = damage;
  u.scars = (hits = []) => {
    if (hits.length === known && hits.at(-1)?.[0] === u.newest) return;
    known = hits.length; u.newest = hits.at(-1)?.[0];
    for (const p of plates) { g.remove(p); p.geometry.dispose(); }
    if (hits.length) soften();
    plates = hits.map((q) => { const o = tornPlates(q, k.ripped); o.userData.z = q[0]; return o; });
    for (let i = 0; i < MAX_SCARS; i++) { const q = hits[i], v = damage.uScars.value[i]; if (q) { const p = hullPoint(q[0], q[1]); v.set(p.x, p.y, p.z, q[2]); } else v.set(0, 0, 0, 0); }
    for (const q of Object.values(pods)) q.settle();
    if (plates.length) g.add(...plates); if (plates.length && !inside) holed(); else fit();
  };
  // Dents: [distance along the hull, angle, size, how deep, 0 to 1]. The hull shader presses them in
  let dented = '', lately = null; // every message brings a list of its own, so what is in it has to be compared: working out the skin again takes milliseconds
  u.dents = (list = []) => {
    if (list === lately) return; lately = list; const now = list.join('|'); if (now === dented) return; dented = now; if (list.length) soften(); damage.uDented.value = Math.min(MAX_DENTS, list.length);
    list.slice(0, MAX_DENTS).forEach(([z, a, r, deep], i) => { const p = hullPoint(z, a); damage.uDents.value[i].set(p.x, p.y, p.z, r); damage.uDeep.value[i] = deep; }); for (const q of Object.values(pods)) q.settle(); fit();
  };
  // All of its damage: hits, dents and destroyed places
  u.hurt = (sc, dt, xp) => { behind?.(); hold = true; u.scars(sc); u.dents(dt); hold = false; if (late) { late = false; fit(); } u.lost(xp); };
  // 0 is whole, 1 is crushed flat
  u.crush = (c) => { damage.uCrush.value = c; if (c > 0 && own) fit(); if (c > 0.3) part.masts.visible = false; };
  // A back that is about to break: up in the middle when `amount` is above zero, sagging below it
  u.bend = (z0, amount) => { damage.uBend.value.set(z0, amount); if (amount && own) fit(); for (const o of plates) o.position.y = bendAt(o.userData.z, z0, amount); };
  // Keep only the part of the hull between two places, with its insides showing at the broken ends
  u.slice = (from, to, sailToo = true, ends = null) => { // `ends`: loose ends made earlier, by looseKey
    damage.uCut.value.set(from, to); holed(); behind?.();
    for (const o of plates) o.visible = o.userData.z > from && o.userData.z < to;
    if (!sailToo) { damage.uSail.value = 1; part.masts.visible = part.sailplane1.visible = part['sailplane-1'].visible = false; }
    for (const [z, s] of [[from, -1], [to, 1]]) if (Math.abs(z) < 50) add(ends?.get(looseKey(z, s)) ?? looseEnds(z, s), k.loose).userData.own = true;
  };

  // Hatches. `list` names the ones standing open, like 'c3'; `bays`: up to two of [which silo, how far open, whether its missile has gone]
  const open = new Map(), stand = (kind, n, v) => pose(doors[kind][n], plan.parts[doors[kind][n].name].moves, v);
  const showing = {}, gone = new Set(), silos = new Map(); // the silos in use now, and whether their missile has gone
  // What is seen down an open tube, made the first time it opens: its walls or the cover over its missile, and the lid that keeps the sea out
  const wells = new Map(), inWell = (geo, mat) => { const o = add(geo, mat); o.userData.well = true; return o; }; let dry = null;
  const well = (p, loaded) => {
    const kind = p[0], n = +p.slice(1); let w = wells.get(p); if (!w) wells.set(p, (w = {}));
    if (!w.lid) { if (!dry) { dry = hullMaterial({ vertexColors: true }, damage, 'fixed'); dry.colorWrite = false; } w.lid = inWell(lidShape(kind, n), dry); w.lid.renderOrder = 4; } // after all that is solid, before the sea
    if (loaded) w.cover ??= inWell(coverShape(n), fixed); else w.tube ??= inWell(tubeShape(kind, n), fixed);
    w.lid.visible = true; if (w.cover) w.cover.visible = loaded; if (w.tube) w.tube.visible = !loaded; if (soft) for (const o of Object.values(w)) if (o.visible) o.geometry = bendable(o.geometry); // it was shut when the boat was hit
  };
  const unwell = (p) => { const w = wells.get(p); if (w) for (const o of Object.values(w)) o.visible = false; };
  // Places that are destroyed (sim/losses.js): no lid any more, and an empty tube open to the sea, whatever becomes of the hole beside it
  u.lost = (names = []) => {
    if (names.length === gone.size) return; for (const p of gone) if (!names.includes(p)) { gone.delete(p); const o = doors[p[0]]?.[+p.slice(1)]; if (o) o.visible = true; } // a new boat in a new round
    for (const p of names) if (doors[p[0]]) gone.add(p); u.ports([], undefined, 0);
  };
  u.ports = (names = [], bays, dt = 1) => {
    if (!names.length && !bays?.length && !open.size && !gone.size) return;
    for (const p of gone) open.set(p, 1); for (const p of names) if (!open.has(p)) open.set(p, 0);
    for (const p of silos.keys()) if (!bays?.some((b) => `n${b[0]}` === p)) silos.delete(p);
    for (const b of bays ?? []) { silos.set(`n${b[0]}`, b[2]); open.set(`n${b[0]}`, b[1]); }
    for (const [p, was] of open) {
      const kind = p[0], v = gone.has(p) ? 1 : silos.has(p) ? was : clamp(was + (names.includes(p) ? OPENS : -SHUTS) * dt, 0, 1);
      if (v === 0 && !silos.has(p)) open.delete(p); else open.set(p, v);
      if (hasTube(kind)) { if (v > 0) well(p, kind === 'n' && !gone.has(p) && silos.has(p) && !silos.get(p)); else unwell(p); }
      stand(kind, +p.slice(1), v);
    }
    for (const kind in KINDS) {
      let any = false; for (const p of open.keys()) if (p[0] === kind) any = true;
      if (any === !!showing[kind]) continue;
      showing[kind] = any; part[`shut_${KINDS[kind][0]}`].visible = !any;
      doors[kind].forEach((o, n) => { o.visible = any; if (any && !open.has(kind + n)) stand(kind, n, 0); });
    }
    for (const p of gone) doors[p[0]][+p.slice(1)].visible = false;
    part.wells.visible = open.size > 0;
  };
  // The canister launcher, posed as the host reports it. `tubeAt` is where a tube's mouth is now
  const pods = {}; let pod = null, out = false;
  u.pod = (p, dt = 1, far = 0) => {
    if (!p && !out) return;
    const kind = p ? TURRETS[p[5]] ?? 'cans' : null;
    if (kind && (!pod || pod.kind !== kind)) { if (pod) for (const o of pod.list) o.visible = false; if (!pods[kind]) { pods[kind] = kind === 'cans' ? createLauncher(moving) : createTurret(moving, MAKE[kind]); pods[kind].kind = kind; g.add(...pods[kind].list); if (soft) pods[kind].list.forEach(supplen); pods[kind].settle(); } pod = pods[kind]; out = null; }
    const now = pod.pose(p, dt, far); if (now !== out) { out = now; for (const o of pod.list) o.visible = now; part.shut_launcher.visible = !now; }
  };
  u.tubeAt = (n, p, way) => (pod ? pod.mouth(n, p, way) : false); u.turret = () => (out ? pod : null);
  u.burn = (v) => { damage.uBurn.value = v; };
  u.dispose = () => { if (own) letGo(own); if (rooms) letGo(rooms); own = rooms = behind = null; for (const m of [skin, fixed, moving, dry, inside?.material, ...Object.values(pods).map((q) => q.mat)]) m?.dispose(); for (const q of Object.values(pods)) q.dispose?.(); for (const o of g.children) if (o.userData.own) o.geometry.dispose(); for (const p of plates) p.geometry.dispose(); };

  g.rotation.order = 'YXZ';
  const turn = (name, a) => part[name].quaternion.setFromAxisAngle(A.fromArray(plan.parts[name].axis), a);
  let spin = 0, helm = 0, dive = 0;
  u.animate = (dt, { speed = 0, rudder = 0, climb = 0, depth = 100 }) => {
    const e = 1 - Math.exp(-dt * 5); helm += (rudder - helm) * e; dive += (climb - dive) * e; // the planes take a moment to turn
    turn('rotor', (spin -= dt * speed * 0.55));
    turn('flap0', helm * 0.5); turn('flap180', -helm * 0.5); turn('flap90', -dive * 0.4); turn('flap-90', dive * 0.4); turn('sailplane-1', dive * 0.35); turn('sailplane1', -dive * 0.35);
    part.masts.position.y += ((depth < 17 ? 0 : LOWERED) - part.masts.position.y) * Math.min(1, dt * 0.9); u.mastsUp = 1 - part.masts.position.y / LOWERED;
  };
  return g;
}

// The sail on its own, for when it is blown off
export function createSail() {
  const g = new THREE.Group(), skin = hullMaterial({ vertexColors: true }), damage = skin.userData.damage, moving = hullMaterial({ vertexColors: true }, damage, 'moving'); damage.uSail.value = 2; damage.uHull.value = g.matrixWorld;
  const { part } = parts('boat', hullMaterial({ vertexColors: true }, damage, 'fixed'), moving); part.skin.material = skin;
  for (const n of ['skin', 'fittings', 'sailplane1', 'sailplane-1']) { const o = part[n]; o.position.add(T.set(0, -9, -SAIL_Z)); g.add(o); }
  g.rotation.order = 'YXZ';
  return g;
}

export const createCanister = () => { const g = new THREE.Group(); g.add(new THREE.Mesh(models.canister.children[0].geometry, (kit.can ??= paintMaterial()))); g.children[0].position.z = -0.5; g.rotation.order = 'YXZ'; return g; };
