// The port as everybody sees it: what stands still (build.js), what moves (gear.js), the water in the dock, and its lamps. Everybody works out by themselves what the cranes do;
// from the host come the state, the height of the water, the gate and what is left of the defences
import * as THREE from 'three';
import { built, setDock, setLevel, setYards } from '../../view/docked.js';
import { keepClear } from '../../view/plants.js';
import { bake, lendLight } from '../../view/shiplight.js';
import { createLamps } from '../../view/lamps.js';
import { P } from './numbers.js';
import { nearest, onSite, sitesOf, toPort } from './site.js';
import { buildGate, buildPort, HEAD, O, YARD } from './build.js';
import { kit } from '../../view/shipkit.js';
import { buildRoof } from './roof.js';
import { WALLS, buildHall, buildQuays } from './modern.js';
import { buildTown } from './town.js';
import { coat, fields, slim, steelMat, stoneMat } from './coat.js';
import { createArms, createBridge, createCrane } from './gear.js';
import { createYard } from './yard.js';

const D = P.dock, W = D.wide, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), LOW = 15; // so far below its own sea level lies the floor of the room that the light is worked out for
const SEEN = { high: [900, 190], medium: [500, 110], low: [280, 60] }; // from how near small and very small things are drawn
// Does something large stand between a lamp and a place? Quays, head and houses
const SOLID = [[-O, -W, -20, D.top, -106, HEAD], [W, O, -20, D.top, -106, HEAD], [-W, W, -20, D.top, D.half, HEAD], [33.6, 40.1, D.top, D.top + 9, 14, 64], [-39, -19, D.top, D.top + 6, 105, 121], [8, 24, D.top, D.top + 4.2, 110, 120]];
const IN_HALL = [...SOLID.slice(0, 3), ...WALLS, [33.6, 40.1, D.top, D.top + 9, 12, 60], [-40, -19.5, D.top, D.top + 6, 105, 121]];
const blind = (at, hall) => (x, y, z) => { const b = [x, y - LOW, z]; for (const s of hall ? IN_HALL : SOLID) { let from = 0, to = 1; for (let i = 0; i < 3 && from < to; i++) { const d = b[i] - at[i], lo = s[i * 2] + 0.95, hi = s[i * 2 + 1] - 0.95; if (Math.abs(d) < 1e-6) { if (at[i] < lo || at[i] > hi) to = -1; continue; } const p = (lo - at[i]) / d, q = (hi - at[i]) / d; from = Math.max(from, Math.min(p, q)); to = Math.min(to, Math.max(p, q)); } if (from < to) return true; } return false; };
const kept = [null, null]; // the old dockyard and the modern base, each made once; a map has one of them, and the other is let go
function shapes(modern) {
  const n = +modern; if (kept[n]) return kept[n]; const was = kept[1 - n]; if (was) { for (const g of [was.stone, was.main, was.small, was.fine, was.gate, was.gateSmall, ...was.town.flat(), ...was.roofs.flatMap((r) => r?.parts ?? [])]) g.dispose(); for (const r of was.roofs) r?.light.dispose(); kept[1 - n] = null; }
  const k = buildPort(modern), g = buildGate(); if (modern) buildQuays(k); const c = buildTown(modern); return (kept[n] = { town: [slim(c.stone, false), slim(c.main), ...[c.small, c.fine].map((s, i) => (modern ? fields(slim(s), i ? 70 : 140) : [slim(s)]))], streets: c.lamps, plants: c.plants, pools: k.pools, roofs: [], stone: slim(k.stone, false), main: slim(k.main), small: slim(k.small), fine: slim(k.fine), gate: slim(g.main), gateSmall: slim(g.small), lamps: k.lamps });
}
// The roof of one kind of port and the light of all lamps by the dock, worked out when such a port is first seen
function roofOf(kind) { const K = shapes(kind === 3); if (!K.roofs[kind]) { const k = kind === 3 ? { stone: kit(), main: kit(), small: kit(), fine: kit(), lamps: [], pools: [] } : buildRoof(kind), c = new THREE.Color(); if (kind === 3) buildHall(k); K.roofs[kind] = { parts: k && [slim(k.stone, false), slim(k.main), slim(k.small), slim(k.fine)], lamps: [...K.lamps, ...K.streets, ...(k?.lamps ?? [])], light: bake([...K.pools, ...(k?.pools ?? [])].map((q) => ({ ...q, at: [q.at[0], q.at[1] + LOW, q.at[2]], c: c.set(q.hex).toArray(), blind: blind(q.at, kind === 3) }))).tex }; } return K.roofs[kind]; }
export function createPortView(stage) {
  let warming = false, group = null, gate = null, water = null, at = null, level = 0, shut = 0, arms = null, yard = null, cranes = [], near = [], close = [], roof = null; const room = new THREE.Object3D(), zones = new THREE.Vector4(1, 1, 1, 1), eye = new THREE.Vector3(), own = new THREE.Vector3(), tint = new THREE.Color(); let grown = [];
  const clear = () => { if (group) { stage.scene.remove(group); for (const o of grown) o.dispose(); grown = []; yard?.dispose(); } group = gate = water = at = arms = roof = yard = null; cranes = []; near = []; close = []; };
  const cut = (q) => setDock(q && { x: q.x, z: q.z, fx: q.fx, fz: q.fz, half: D.half, wide: D.wide, calm: [-P.ground.back, P.ground.out, P.ground.wide] }); let others = [], stood = null;
  const gateRoad = (x, z) => sitesOf(stage.terrain).some((q) => { if (q.kind !== 3) return false; const [u, v] = toPort(q, x, z); return Math.abs(u + 192) < 5.5 && v > YARD.wide && v < YARD.wide + 27; });
  const leave = () => { for (const o of others) stage.scene.remove(o.group); others = []; stood = null; };
  keepClear((x, z) => built(x, z) || gateRoad(x, z)); // (and the piece of road outside the gate of the modern base)
  onSite((list) => { if (list[0]?.kind === 3) roofOf(3); /* while the ground changes, not when the round has begun */ cut(list[0] ?? null); setYards(list.map((q) => ({ ...q, yard: [-YARD.back, D.half + 8, YARD.wide + 4] }))); });
  // The ports further away: only what stands still and is large, out of the same shapes, and their lamps. The nearest one is whole
  function stand(list) { leave(); stood = list; const K = shapes(list[0].kind === 3); others = list.map((q) => { const o = new THREE.Group(), r = roofOf(q.kind); o.position.set(q.x, 0, q.z); o.rotation.y = -q.hdg; for (const [geo, mat] of [[K.stone, stoneMat], [K.main, steelMat], [K.town[0], stoneMat], [K.town[1], steelMat], ...(r.parts ? [[r.parts[0], stoneMat], [r.parts[1], steelMat]] : [])]) put(geo, mat(), o, false); const g = new THREE.Mesh(K.gate, steelMat()); g.scale.setScalar(K.gate.userData.size ?? 1); o.add(g, createLamps(r.lamps)); stage.scene.add(o); return { q, group: o, gate: g }; }); }
  const put = (geo, mat, to, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.scale.setScalar(geo.userData.size ?? 1); m.castShadow = m.receiveShadow = shadow; to.add(m); return m; };
  const puff = (p) => { const fx = stage.effects, r = (k) => (Math.random() - 0.5) * k; fx.flash(p.x, p.y + 1, p.z, 9000, 0.4, 0xffd0a0); for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283, v = 3 + Math.random() * 11; fx.emit('mist', p.x + r(1.5), p.y + Math.random() * 1.5, p.z + r(1.5), Math.cos(a) * v, Math.random() * 3, Math.sin(a) * v, 1 + Math.random() * 1.6, 2 + Math.random() * 3, 2.2, 0.4); } }; // what the motor of a missile blows out behind it
  // Trees and hedges, in stretches of 90 m, of the leaves that the islands have
  function grow(list) {
    const leaves = list.length ? stage.seabed?.userData.plants?.garden() : null; if (!leaves) return; const bins = new Map(), m = new THREE.Matrix4(), r = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3(); for (const a of list) { const key = a[0] + Math.floor(a[1] / 90) + ',' + Math.floor(a[2] / 90); if (bins.has(key)) bins.get(key).push(a); else bins.set(key, [a]); }
    for (const bin of bins.values()) { const geo = leaves[bin[0][0]], first = new THREE.InstancedMesh(geo[0], leaves.mat, bin.length); bin.forEach(([what, x, z, y, size, turn, wide], i) => { first.setMatrixAt(i, m.compose(p.set(x, y, z), r.setFromAxisAngle(up, turn), what === 'hedge' ? s.set(1, size, size * wide) : s.set(size * wide, size, size * wide))); const v = 0.85 + 0.35 * Math.abs(Math.sin(x * 7.1 + z * 3.3)); first.setColorAt(i, tint.setRGB(v * 0.94, v, v * 0.9)); }); first.computeBoundingSphere(); const box = [...bin.reduce((b, [, x, z]) => [Math.min(b[0], x), Math.max(b[1], x), Math.min(b[2], z), Math.max(b[3], z)], [1e9, -1e9, 1e9, -1e9])];
      const far = new THREE.InstancedMesh(geo[1], leaves.mat, bin.length); far.instanceMatrix = first.instanceMatrix; far.instanceColor = first.instanceColor; far.boundingSphere = first.boundingSphere; for (const o of [first, far]) { o.castShadow = o.receiveShadow = true; o.userData.box = box; group.add(o); grown.push(o); } first.userData.near = true; }
  }
  function build(q) {
    clear(); at = q; const kind = q.kind ?? 0, K = shapes(kind === 3); coat.uNew.value = +(kind === 3); roof = roofOf(kind); group = new THREE.Group(); group.name = 'port'; group.position.set(q.x, 0, q.z); group.rotation.y = -q.hdg; put(K.stone, stoneMat(), group); put(K.main, steelMat(), group); near.push(put(K.small, steelMat(), group, false)); near[0].receiveShadow = true; close.push(put(K.fine, steelMat(), group, false)); near.push(group.add(createLamps(roof.lamps)).children.at(-1));
    gate = new THREE.Group(); put(K.gate, steelMat(), gate); near.push(put(K.gateSmall, steelMat(), gate, false)); group.add(gate); for (const l of [K.town, roof.parts]) if (l) { put(l[0], stoneMat(), group); put(l[1], steelMat(), group); for (const [i, to] of [[2, near], [3, close]]) for (const s of [l[i]].flat()) { const m = put(s, steelMat(), group, false); m.receiveShadow = i === 2 || kind === 3; m.userData.box = s.userData.box; to.push(m); } }
    grow(K.plants); const make = kind >= 2 ? createBridge : createCrane; cranes = [make(1, 1), make(-1, 2)]; cranes[0].put({ z: 6 }); cranes[1].put({ z: -31 }); for (const c of cranes) group.add(c.group); yard = createYard(stage, group, cranes, kind === 3); arms = createArms(group);
    water = stage.ocean.userData.dock(2 * D.half, 2 * D.wide); group.add(water, room); room.position.y = -LOW; stage.scene.add(group); coat.uWet.value = 0;
  }
  return {
    clear() { clear(); leave(); }, get group() { return group; }, get at() { return at; }, get cranes() { return cranes; }, get arms() { return arms; }, get yard() { return yard; },
    /** pos: for each port { s: state, l: level, g: how far the gate is shut, a: what is left of the defences } of the newest picture of the match; mine: what is being done to the boat of this player, in port i */
    update(dt, pos, mine = null) {
      const list = pos?.length ? sitesOf(stage.terrain) : null, c = stage.camera.position; if (!list?.length) { if (!warming) { if (group) clear(); if (others.length) leave(); } return; } if (list !== stood) stand(list);
      let q = nearest(stage.terrain, c.x, c.z); if (at && q !== at && list.includes(at) && Math.hypot(at.x - c.x, at.z - c.z) < Math.hypot(q.x - c.x, q.z - c.z) + 150) q = at; const po = pos[q.i]; if (!po) return; if (q !== at) { build(q); cut(q); level = po.l; shut = po.g; } const pd = mine?.i === q.i ? mine : null;
      for (const o of others) { o.group.visible = o.q !== q; o.gate.position.x = (1 - clamp(pos[o.q.i]?.g ?? 0, 0, 1)) * (2 * W - 0.15); }
      const k = Math.min(1, dt * 6); level += (po.l - level) * k; shut += (po.g - shut) * k; if (Math.abs(po.l - level) < 0.003) level = po.l; setLevel(level, level < D.floor + 0.05); water.visible = level > D.floor + 0.04; gate.position.x = (1 - clamp(shut, 0, 1)) * (2 * W - 0.15); coat.uLevel.value = level; coat.uWet.value = Math.max(level, coat.uWet.value - dt * 0.05);
      const far = (own.copy(group.worldToLocal(eye.copy(stage.camera.position))), eye).set(Math.max(0, Math.abs(eye.x) - (eye.z > YARD.front ? YARD.wide : O)), Math.max(0, eye.y - 20), Math.max(0, -eye.z - HEAD, eye.z - YARD.back)).length(), [a, b] = SEEN[stage.quality] ?? SEEN.high; const way_ = (o) => { const e = o.userData.box; return e ? Math.hypot(Math.max(e[0] - own.x, own.x - e[1], 0), Math.max(own.y - 30, 0), Math.max(e[2] - own.z, own.z - e[3], 0)) : far; }; for (const o of near) o.visible = way_(o) < a; for (const o of close) o.visible = way_(o) < b; for (const o of grown) o.visible = (way_(o) < (a * 90) / 900) === !!o.userData.near; for (const c of cranes) { c.step(dt); c.detail(far < a, far < b); }
      arms.update(stage, dt, po.a, far); yard.update(dt, po, pd, level, far); lendLight(room, roof.light, zones, far);
    },
    /** For the ear: where the nearest port lies, its state, the arcs that burn ([how many, and the place of one: u, v, y]) and how hard the cranes work */
    get noise() { if (!at || !yard) return null; const lit = yard.works.filter((o) => o.on && o.done > 0 && o.done < 1), o = lit[0]; return { at, arcs: o ? [lit.length, -o.z, o.x, yard.height + o.h] : null, moves: Math.max(...cranes.map((c) => c.busy)) }; },
    /** Under the loading screen: works out its shapes and its light, and has the graphics card build the programs, so that a round with a port begins without a stop */
    async warm() { if (group) return; warming = true; for (const k of [1, 2]) roofOf(k); build({ x: 0, z: 0, hdg: 0, fx: 0, fz: -1 }); const g = group; try { await stage.renderer.compileAsync(g, stage.camera, stage.scene); } finally { warming = false; if (group === g) clear(); } },
    /** What the host tells of its defences */
    heard(e) { const s = arms && at && e.e === 'portShot' && e.p === at.i ? arms.shot(e) : null; if (s && s.k !== 'ciws') puff(s.from); return s; },
  };
}
