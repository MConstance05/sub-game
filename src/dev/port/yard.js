// The work in the port, as everybody sees it: people on the quays and on the hull, the gangway, missiles that go down into their hatches out of a tube that a crane holds over them, and the
// scaffolds, plates and welding at the places that are mended. In the port's frame (build.js), which is also the boat's own while it lies in the dock. Only for looks: work.js and rules.js settle what happens when
import * as THREE from 'three';
import { SUB } from '../../sim/constants.js';
import { CRUISE, LIES, SILOS, SIZES } from '../../sim/ports.js';
import { USUAL } from '../../boats/index.js';
import { radiusAt } from '../../boats/shape.js';
import { createPeople } from '../../view/crewjobs.js';
import { folkStep, newFolk } from '../../view/shipcrew.js';
import { glareMaterial } from '../../view/submarine.js';
import { createIcbm } from '../../view/ballistic.js';
import { createMissile } from '../../view/missiles.js';
import { createHyper } from '../../view/hyper.js';
import { kit } from '../../view/shipkit.js';
import { packed, steelMat } from './coat.js';
import { P, STATE } from './numbers.js';

const D = P.dock, T = D.top, PI = Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ramp = (a, b, v) => clamp((v - a) / (b - a), 0, 1), ease = (k) => k * k * (3 - 2 * k), rnd = (a, b) => a + Math.random() * (b - a);
const GALV = 0x93999a, PLANK = 0x7d6a4c, YELLOW = 0xd39a12, WHITE = 0xc4c6be, DARK = 0x23282b, PRIMER = 0x6a3326, R = USUAL.hull.radius, DECK = SILOS[0][1];
// ---- people. In orange, as the rest of those who work at sea without being soldiers; their hard hats tell who they are
const suit = { on: 'hard' }, SHORE = [
  { wear: { ...suit, job: 'bosun' }, round: [[17.6, -12, -PI / 2, 'point', 7], [17.6, -12, -PI / 2, 'hips', 12], [17.8, 2, -PI / 2, 'talk', 10], [17.8, 2, -PI / 2, 'idle', 9]] },
  { wear: { ...suit, job: 'seaman' }, round: [[17.5, 0.6, 2.6, 'talk', 12], [17.5, 0.6, -PI / 2, 'ease', 14]] },
  { wear: { ...suit, job: 'fitter' }, holds: 'toolbag', carries: true, round: [[18.2, 38, -PI / 2, 'squat', 12], [18.2, 64], [18.2, 70, PI / 2, 'fix', 15], [18.2, 64]] },
  { wear: { ...suit, job: 'fitter' }, holds: 'toolbag', carries: true, round: [[-18.0, 24, PI / 2, 'ease', 10], [-18.0, -20], [-18.2, -34, PI / 2, 'fix', 17], [-18.0, -20]] },
  { wear: { ...suit, job: 'seaman' }, round: [[-17.6, -4, PI / 2, 'binos', 14], [-17.6, -4, PI / 2, 'hips', 10], [-18, 8, PI / 2, 'idle', 9]] },
  { wear: { ...suit, job: 'ordinary seaman' }, round: [[30.5, -40, 0, 'sweep', 15], [30.6, -43, 0.3, 'sweep', 14], [30.4, -46, -0.2, 'sweep', 15], [30.0, -40, PI, 'idle', 7]] },
  { wear: { ...suit, job: 'bosun' }, round: [[-24, 96, 0.4, 'talk', 14], [-24, 96, 0.4, 'hips', 9], [-24, 60], [-24, 40, PI / 2, 'point', 8], [-24, 60]] },
];
// Who works and lives in the modern base besides: in the hall, at the stores, at the ring of a hull that waits on its carrier, at the gate, before the houses. They keep to paving and paths (grounds.js)
const who = (job, ...round) => ({ wear: { ...suit, job }, round }), BASE = [
  { ...who('fitter', [22.1, -32, PI / 2, 'fix', 16], [19.9, -35, PI / 2, 'squat', 12]), holds: 'toolbag' }, who('fitter', [-22.1, 27, -PI / 2, 'fix', 18], [-19.6, 30.6, -PI / 2, 'squat', 10]), who('seaman', [23.6, 44], [23.6, 20, 0, 'idle', 5], [23.6, -24], [23.6, -48, PI / 2, 'hips', 8], [23.6, -24], [23.6, 20]), who('bosun', [-19.4, -58, 0.4, 'talk', 14], [-19.4, -58, 0, 'hips', 8]), who('seaman', [-19.0, -59.3, 3.5, 'talk', 12], [-19.0, -59.3, 3.5, 'ease', 12]),
  who('bosun', [60.6, 78.6, PI / 2, 'point', 7], [60.6, 78.6, PI, 'talk', 12]), who('seaman', [60.8, 80, 0.1, 'talk', 10], [60.8, 80, 0.1, 'idle', 9]), who('seaman', [63.3, 69.4], [63.3, 99, PI / 2, 'hips', 9], [63.3, 116, 2.6, 'idle', 8], [63.3, 99]),
  who('bosun', [74, -24.2, 0.5, 'point', 8], [74, -24.2, 0.4, 'hips', 12]), { ...who('fitter', [83.9, -33.4, -PI / 2, 'fix', 16], [84, -29, -PI / 2, 'reach', 9]), holds: 'toolbag' }, who('seaman', [88.5, -29.4, -PI / 2, 'come', 9], [88.5, -29.4, -PI / 2, 'idle', 9]),
  who('seaman', [115.2, 197.1, PI / 2, 'ease', 20], [115.2, 199.5, PI / 2, 'idle', 12]), who('bosun', [-1.2, 164], [-1.2, 141.5, 0.3, 'talk', 9], [-1.2, 150], [-1.2, 141.5]), who('seaman', [1.1, 140.6, -1.3, 'talk', 14], [1.1, 140.6, 0, 'hips', 9]), who('ordinary seaman', [12, 161.6, PI / 2, 'sweep', 15], [16, 161.8, PI / 2, 'sweep', 15], [20, 161.6, -PI / 2, 'idle', 6]), who('seaman', [-22, 199], [-22, 228], [-22, 199]), who('seaman', [24, 228], [24, 199, 0, 'idle', 6]),
  who('fitter', [72.6, 211, PI, 'hips', 12], [74, 211.4, 0, 'idle', 10]), { ...who('fitter', [103.9, 88, PI / 2, 'fix', 15], [103.9, 79, PI / 2, 'idle', 6]), holds: 'toolbag' }, who('fitter', [-101, 30], [-120, 30, 0, 'idle', 9], [-101, 30], [-88, 30, PI / 2, 'hips', 8]), who('seaman', [-60.9, 48.6, 2.7, 'ease', 14], [-61.8, 46.2, PI / 2, 'point', 7]), { ...who('fitter', [-57.0, 47.6, -1.9, 'squat', 18], [-57.0, 47.6, -1.9, 'idle', 8]), holds: 'toolbag' },
];
// On the hull: two who guide the tube down, and a welder with a helper at each of the places worked on at once
const HANDS = [...[0, 1].map((n) => ({ hand: n, job: n ? 'seaman' : 'bosun' })), ...Array.from({ length: P.repair.places }, (_, n) => ({ weld: n, job: n % 2 ? 'fitter' : 'seaman' }))].map((o) => ({ ...o, wear: { ...suit, job: o.job }, round: [[0, 0, 0, 'idle', 9]] }));

// ---- what stands and hangs
const LEVELS = 9, TUBE = { n: { r: 1.42, long: 13.6, over: 1.5, m: SILOS }, c: { r: 0.72, long: 8.6, over: 0.9, m: CRUISE } }, SLING = 2.2;
let kept = null;
function shapes() {
  if (kept) return kept; const tower = Array.from({ length: LEVELS }, (_, n) => { // n + 1 storeys of scaffold, 2 m each: x -1.1 to 1.1 away from the hull, z -1.6 to 1.6
    const k = kit(); for (let i = 0; i <= n; i++) { const y = i * 2; for (const x of [-1.1, 1.1]) for (const z of [-1.6, 1.6]) { k.bar(GALV, [x, y, z], [x, y + 2, z], 0.035, 5); if (!i) k.span(DARK, x - 0.14, x + 0.14, 0, 0.04, z - 0.14, z + 0.14); } for (const h of [1, 2]) { for (const x of [-1.1, 1.1]) k.bar(GALV, [x, y + h, -1.6], [x, y + h, 1.6], 0.026, 4); for (const z of [-1.6, 1.6]) k.bar(GALV, [-1.1, y + h, z], [1.1, y + h, z], 0.026, 4); } const s = i % 2 ? 1 : -1; k.bar(GALV, [1.1, y, -1.6 * s], [1.1, y + 2, 1.6 * s], 0.022, 4); k.ladder(GALV, [0.75, y, -1.72], [0.75, y + 2, -1.72], [1, 0, 0], 0.4); }
    return packed(k); });
  const stage = kit(); stage.span(PLANK, -2.2, 1.15, -0.05, 0, -1.75, 1.75); stage.rail(YELLOW, [[-1.9, 0, -1.7], [1.1, 0, -1.7], [1.1, 0, 1.7], [-1.9, 0, 1.7]], 1.05, 1.5); stage.span(0x8c2f22, 0.55, 1.0, 0, 0.75, 0.8, 1.35); for (const z of [-1.2, -0.95]) stage.turned(z < -1 ? 0x2c4a63 : 0x7a6a2c, [0.8, 0, z], [[0.11, 0], [0.11, 1.1], [0.05, 1.25], [0.05, 1.38], [0, 1.38]], 10); stage.hose(0x17191a, [[0.6, 0.5, 1.0], [0.1, 0.05, 0.8], [-0.7, 0.03, 0.9], [-1.4, 0.03, 0.4], [-1.8, 0.35, 0.1]], 0.022, 5);
  const way = kit(), LONG = 13.4; for (const z of [-0.65, 0.65]) { way.rail(GALV, [[0, 0, z], [LONG, 0, z]], 1.05, 1.4); way.bar(GALV, [0, -0.05, z], [LONG, -0.05, z], 0.07, 5); } way.span(0x6d777b, 0, LONG, -0.05, 0, -0.62, 0.62); for (let x = 0.3; x < LONG; x += 0.45) way.span(GALV, x, x + 0.05, 0, 0.025, -0.6, 0.6); way.span(0x8b2b20, 3.4, 10.2, 0.28, 0.98, 0.69, 0.71); // with a cloth along its side
  const tube = Object.fromEntries(Object.entries(TUBE).map(([n, { r, long }]) => { const k = kit(), t = 0.1; k.turned(WHITE, [0, 0, 0], [[r - t, 0], [r, 0], [r, long], [0, long]], 32); k.turned(DARK, [0, 0, 0], [[r - t, long - 0.1], [r - t, 0]], 24); for (const y of [0.12, long * 0.33, long * 0.66, long - 0.15]) k.turned(0x8f9692, [0, y - 0.11, 0], [[r, 0], [r + 0.1, 0.02], [r + 0.1, 0.2], [r, 0.22]], 32); for (const y of [long * 0.2, long * 0.8]) k.turned(YELLOW, [0, y, 0], [[r + 0.006, 0], [r + 0.006, 0.34]], 32); for (const s of [-1, 1]) { k.bar(DARK, [s * r * 0.9, long, 0], [s * 0.1, long + SLING - 0.1, 0], 0.03, 4); k.ladder(GALV, [0, 0.4, s * (r + 0.16)], [0, long, s * (r + 0.16)], [1, 0, 0], 0.4); } k.span(0x8c2f22, -r - 0.5, -r, 0.6, 1.5, -0.35, 0.35); return [n, packed(k)]; }));
  return (kept = { tower, stage: packed(stage), way: packed(way), tube });
}
// A sheet of new steel on the round of the hull, as large as what it closes, still in its red primer
function sheet(z, a, size) {
  const w = clamp(size * 0.75, 0.7, 2.6), g = new THREE.BufferGeometry(), n = 8, p = [], N = [], c = [], i_ = [], col = new THREE.Color(PRIMER); for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const q = z + ((i / n) * 2 - 1) * w, r = radiusAt(USUAL.hull, q) + 0.03, b = a + (((j / n) * 2 - 1) * w) / r; p.push(Math.sin(b) * r, Math.cos(b) * r, q); N.push(Math.sin(b), Math.cos(b), 0); c.push(Math.sqrt(col.r), Math.sqrt(col.g), Math.sqrt(col.b)); if (i && j) { const k = i * (n + 1) + j; i_.push(k, k - n - 1, k - 1, k - n - 1, k - n - 2, k - 1); } }
  g.setIndex(i_); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aPane', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3), 1)); return g;
}
const DRY = new Set(['inspect', 'repair']), HERE = new Set(['afloat', 'closing', 'draining', 'inspect', 'repair', 'filling', 'opening']);

/** group: the port; cranes: [right, left]. The right one fills the silos, the left one the cruise hatches ahead of the sail */
export function createYard(stage, group, cranes, modern = false) {
  const shore = modern ? [...SHORE, ...BASE] : SHORE;
  const K = shapes(), put = (geo, to, shadow = true) => { const m = new THREE.Mesh(geo, steelMat()); m.castShadow = m.receiveShadow = shadow; to.add(m); return m; }, v = new THREE.Vector3(), works = [], hull = new THREE.Group(); group.add(hull);
  // The tubes hang on their cranes all the time; between two boats they stand upright on the quay between its rails
  const lifts = [['n', cranes[0], 22], ['c', cranes[1], 22]].map(([k, crane, off]) => { const o = put(K.tube[k], crane.hook); o.position.y = -1.3 - SLING - TUBE[k].long; const home = { ...crane.reachTo(crane.side * 23.55, crane.state.z + off, crane.state.z), drop: T + 1.35 + SLING + TUBE[k].long }; crane.put(home); return { k, crane, tube: o, home, load: null, made: new Map(), n: -1, at: 0 }; });
  const way = put(K.way, group); way.position.set(-15.4, T + 0.08, 20.6); let down = 0, people = null, folk = null, crew = null, y = -USUAL.floats, seen = 0;
  const model = (L, k) => { if (!L.made.has(k)) { const o = k === 'n' || k === 'd' ? createIcbm(k === 'd' ? 'deep' : 'regular') : k === 'h' ? createHyper() : createMissile('cruise'), g = new THREE.Group(); if (k === 'n' || k === 'd') o.userData.animate(0.001, 0); else { o.userData.animate?.(0.001, 0, 0); o.scale.setScalar(k === 'h' ? SIZES?.hyper ?? 1 : SIZES?.cruise ?? 1); } o.rotation.set(PI / 2, 0, 0); g.add(o); group.add(g); L.made.set(k, g); } return L.made.get(k); };
  // One crane: brings its tube over the hatch, lets the missile down and goes on to the next one
  function lift(L, c, here, dt) {
    const { crane } = L, S = TUBE[L.k], s = crane.state, w = crane.want, mine = c && (L.k === 'n') === (c[0] === 'n' || c[0] === 'd'), n = mine ? c[2] ?? -1 : -1; for (const g of L.made.values()) g.visible = false; if (n >= 0) { L.n = n; L.at = 0; } else if ((L.at += dt) > 8 || !here) L.n = -1;
    const at = L.n >= 0 ? S.m[L.n] : null, goal = at ? crane.reachTo(at[0], at[2]) : L.home, low = at ? y + at[1] + S.over + S.long + SLING + 1.3 : L.home.drop, there = Math.abs(goal.yaw - s.yaw) < 0.012 && Math.abs(goal.reach - s.reach) < 0.12, close = Math.hypot(goal.yaw - s.yaw, (goal.reach - s.reach) / 20) < 0.2, high = Math.max(low, at && close ? low + 0.5 : T + 2.5 + S.long + SLING + 1.3 + (close ? 0 : 1.5));
    w.drop = there ? low : high; if (s.drop > high - 0.6 || there) { w.yaw = goal.yaw; w.reach = goal.reach; }
    if (n < 0 || !there || Math.abs(s.drop - low) > 0.4) return; const f = ease(ramp(0.35, 0.9, c[1])), o = model(L, c[0]), nuke = L.k === 'n', rest = nuke ? LIES.silo : at[1] - LIES.cruise, from = at[1] + S.over + S.long / 2 + 0.4; o.visible = c[1] > 0.3; o.position.set(at[0], y + from + (rest - from) * f, at[2]);
  }
  // One place that is mended: a scaffold that grows from the floor of the dock where the side of the hull is too high to reach, a sheet of steel, and the light of the welding
  function begin([z, a, size]) {
    a = Math.atan2(Math.sin(a), Math.cos(a)); const r = radiusAt(USUAL.hull, z), x = Math.sin(a) * r, h = Math.cos(a) * r, side = Math.sign(a) || 1, top = h > r * 0.82, under = h < -r * 0.6, g = new THREE.Group(), o = { z, a, x, h, side, top, under, size, g, age: 0, done: 0, lit: 0, next: rnd(0, 2), on: false, plate: new THREE.Mesh(sheet(z, a, size), steelMat()), glow: new THREE.Sprite(glareMaterial()) };
    o.plate.receiveShadow = true; o.plate.visible = o.glow.visible = false; o.glow.material.color.set(0xa8c8ff); hull.add(o.plate, o.glow); if (top) o.stand = [clamp(x, -1.6, 1.6) + (x > 0 ? -0.5 : 0.5), DECK, z + 0.9]; else if (under) o.stand = [side * (Math.abs(x) + 0.6), D.floor - y, z]; else { const floor = D.floor - y, level = h - 1.15; g.position.set(side * (R + 1.55), floor, z); g.scale.x = side; o.tower = put(K.tower[0], g); o.levels = clamp(Math.ceil((level - floor) / 2), 1, LEVELS); o.deck = put(K.stage, g); o.deck.position.y = Math.max(0.1, level - floor); o.deck.visible = false; o.stand = [side * (Math.abs(x) + 0.62), level, z]; hull.add(g); } return o;
  }
  const end = () => { for (const o of works) { hull.remove(o.g, o.plate, o.glow); o.plate.geometry.dispose(); o.glow.material.dispose(); } works.length = 0; };
  function weld(o, dt, far) {
    o.age += dt; if (o.tower) { const n = clamp(Math.ceil(o.age / 0.7), 1, o.levels), g = K.tower[n - 1]; if (o.tower.geometry !== g) o.tower.geometry = g; o.deck.visible = n === o.levels; } o.plate.visible = o.done > 0.3; const busy = o.done > 0 && o.done < 1; if ((o.next -= dt) < 0) { o.on = !o.on && busy; o.next = o.on ? rnd(1.2, 3.5) : rnd(0.4, 1.6); o.t = rnd(0, 2 * PI); } const on = o.on && busy && far < 500; o.glow.visible = on; if (!on) return;
    // along the edge of the sheet, slowly
    o.t += dt * 0.12; const w = clamp(o.size * 0.75, 0.7, 2.6), r = radiusAt(USUAL.hull, o.z) + 0.07, b = o.a + (Math.sin(o.t) * w) / r, k = 0.6 + Math.random() * 0.7; o.glow.position.set(Math.sin(b) * r, Math.cos(b) * r, o.z + Math.cos(o.t) * w); o.glow.scale.setScalar(2.1 * k); hull.localToWorld(v.copy(o.glow.position)); if (Math.random() < dt * 14) stage.effects.flash(v.x + 0, v.y, v.z, 260 * k, 0.07, 0xbcd4ff);
    if (far < 160) for (let n = dt * 90; n > Math.random(); n--) stage.effects.emit('tracer', v.x, v.y, v.z, rnd(-1.6, 1.6), rnd(-0.5, 2.2), rnd(-1.6, 1.6), rnd(0.03, 0.07), rnd(0.25, 0.8), 0, 1); if (Math.random() < dt * 2.5) stage.effects.emit('mist', v.x, v.y + 0.2, v.z, rnd(-0.2, 0.2), 0.7, rnd(-0.2, 0.2), 0.25, 2.2, 2.2, 0.22);
  }
  function crewed(dt, here, far) {
    people ??= createPeople(shore.length + HANDS.length, { ship: 4711, kind: 'cargo' }); if (!people) return; if (!folk) { group.add(people); folk = { list: newFolk(Math.random, shore), deck: () => T }; crew = HANDS.map((f, i) => ({ ...newFolk(Math.random, [f])[0], n: shore.length + i, hand: f.hand, weld: f.weld, off: true })); }
    people.visible = far < 420; if (!people.visible) return; folkStep(folk, {}, dt); const L = lifts.find((q) => q.n >= 0 && here), active = works.filter((o) => o.done < 1);
    for (const p of crew) { p.off = true; p.v = 0; if (p.hand !== undefined) { if (!L) continue; const at = TUBE[L.k].m[L.n], s = p.hand ? 1 : -1, x = s * 0.35 - at[0] * 0.28, z = at[2] + s * (TUBE[L.k].r + 1.5); p.off = false; if (p.was !== L.n) { p.was = L.n; p.z ||= z; if (p.fresh !== here) { p.fresh = here; p.x = x; p.z = z; } } const d = z - p.z; p.v = Math.abs(d) > 0.08 ? 1.2 : 0; p.z += clamp(d, -1.2 * dt, 1.2 * dt); p.x += (x - p.x) * Math.min(1, dt * 2); p.y = y + at[1] + 0.02; p.h = p.v ? (d > 0 ? PI : 0) : s > 0 ? 0 : PI; p.act = p.v ? 'walk' : p.hand ? 'reach' : 'come'; continue; }
      const o = active[p.weld]; if (!o?.stand || (o.deck && !o.deck.visible)) continue; p.off = false; [p.x, p.y, p.z] = o.stand; p.y += y; p.h = o.top ? 0 : (-o.side * PI) / 2; p.act = o.top ? 'fix' : o.under ? 'squat' : 'reach'; }
    people.userData.show([...folk.list, ...crew], dt, stage.camera);
  }
  return {
    get works() { return works; }, get height() { return y; }, lifts, get people() { return people ? [...folk.list, ...crew] : []; },
    /** state of the port; pd: what is done to the boat in it, only known to its own people; level: of the water in the dock; far: of the camera */
    update(dt, po, pd, level, far) {
      const st = STATE[po.s], here = HERE.has(st); y = Math.max(level - SUB.surfaceDepth, D.floor + D.block + R); hull.position.y = y; const c = pd?.c?.[0] || null; for (const L of lifts) lift(L, c, here, dt);
      if (pd?.y) pd.y.forEach((q, i) => { const o = (works[i] ??= begin(q)); o.done = q[3]; }); else if (works.length && !DRY.has(st)) { for (const o of works) { o.g.visible = false; o.done = 1; o.glow.visible = false; } if (!here) end(); } hull.visible = far < 700; for (const o of works) if (DRY.has(st)) weld(o, dt, far);
      seen = here && !['opening'].includes(st) ? 1 : 0; down += clamp(seen - down, -dt / 5, dt / 5); const k = ease(down), tilt = Math.atan2(y + DECK + 0.12 - T, 13.2); way.rotation.z = 1.25 + (tilt - 1.25) * k; crewed(Math.min(dt, 0.1), here, far);
    },
    dispose() { end(); people?.userData.dispose(); },
  };
}
