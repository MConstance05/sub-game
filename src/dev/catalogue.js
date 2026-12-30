// Every model the viewer can show, each made by the game's own code: either as the guide shows it (a small made-up snapshot from SHOWN, drawn by the
// stage as in a match), or by calling the function that makes it. Nothing here is a copy, so a change to a model is a change here too.
//
// Something new that is in the guide appears by itself. For anything else add one line to MADE. An entry:
//   id, name, cat   kind: which pictures belong to a review of it (presets.js)
//   states          [name, SHOWN entry] or [name] for each thing it can be doing
//   opts            what can be set: { k, name, min, max, step, d } or { k, name, names: [...] }, with put(q, v, ctx) for a snapshot
//   make(ctx)       for the ones not in the guide: { o, tick(dt, t, opt), joints?, points? }
//   spots           places worth a picture of their own, in metres of the model
//   lods            how far away the game changes to each level of detail
//   points, joints  (o, ctx) => [{ name, p: [x, y, z], from? }] in metres of the model
// Everything is imported as a whole, so that an older version of the game without some of it can still be shown.
import * as THREE from 'three';
import { crewEntry, crewsEntry, peopleEntry } from './crewview.js';
import * as showcase from '../view/showcase.js';
import * as boat from '../view/boat.js';
import * as weapons from '../view/missiles.js';
import * as ballistic from '../view/ballistic.js';
import * as hyper from '../view/hyper.js';
import * as arms from '../view/jetarms.js';
import * as guards from '../view/guards.js';
import * as guns from '../view/ciws.js';
import * as traffic from '../view/traffic.js';
import * as sub from '../view/submarine.js';
import * as whales from '../view/whales.js';
import * as air from '../view/aircraft.js';
import * as people from '../view/peoplefigure.js';
import * as moves from '../view/crewmoves.js';
import * as deckcrew from '../view/deckcrew.js';
import * as shipcrew from '../view/shipcrew.js';
import * as carrierFile from '../view/carriermodel.js';
import * as seabed from '../view/seabed.js';
import * as ports from '../sim/ports.js';
import * as plan from '../sim/carrierplan.js';
import * as aim from '../sim/jetaim.js';
import { WARSHIP } from '../sim/constants.js';

export const CATS = [['submarines', 'Submarines'], ['ships', 'Ships'], ['aircraft', 'Aircraft'], ['weapons', 'Missiles, torpedoes and bombs'], ['defences', 'Guns and defences'], ['equipment', 'Equipment and deployables'], ['people', 'People'], ['sealife', 'Sea life'], ['world', 'Sea, land and sky'], ['other', 'Not sorted yet']];
const SHOWN = showcase.SHOWN ?? globalThis.__shown ?? {}, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2;
const range = (k, name, min, max, d, step = (max - min) / 100, put = (q, v) => { q[k] = v; }) => ({ k, name, min, max, d, step, put }), pick = (k, name, names, put) => ({ k, name, names, d: 0, put }), flag = (k, name, put = (q, v) => { q[k] = v; }) => ({ k, name, flag: true, d: 0, put });

// ---- what the ones in the guide can be told --------------------------------------------------------
const many = (list, letter) => (list ?? []).map((_, i) => letter + i);
const HATCHES = [['none'], ['cruise missiles', () => many(ports.CRUISE, 'c')], ['anti-air', () => many(ports.AIRDEFENCE, 's')], ['counter missiles', () => many(ports.COUNTERS, 'a')], ['torpedo tubes', () => many(ports.TUBES, 't')], ['buoy', () => ['b0']], ['decoys', () => many(ports.DECOYS, 'd')], ['mines', () => many(ports.MINEPORTS, 'm')], ['all of them', () => HATCHES.slice(1, 8).flatMap(([, f]) => f())]];
const boatOpts = [
  range('v', 'Speed', 0, 20, 7), range('rud', 'Rudder', -1, 1, 0.15), range('vy', 'Climb', -4, 4, 0),
  pick('hatch', 'Hatches open', HATCHES.map(([n]) => n), (q, v) => { q.pt = HATCHES[v]?.[1]?.() ?? []; }),
  range('silo', 'Silo doors', 0, 1, 0, 0.01, (q, v, { opt }) => { if (v > 0) q.bays = [[2, v, opt.gone ?? 0], [3, v, opt.gone ?? 0]]; }), flag('gone', 'Silos empty', () => {}),
  pick('deck', 'Deck launcher', ['stowed', 'canisters', 'anti-air', 'missile defence', 'close-in gun'], (q, v, { opt }) => { q.pd = v ? [Math.min(1, (opt.rise ?? 1) * 2), clamp((opt.rise ?? 1) * 2 - 1, 0, 1), opt.yaw ?? 0.5, opt.tilt ?? 0.4, 0, v - 1] : null; }),
  pick('lost', 'Destroyed places', ['none', 'one of each', 'half'], (q, v) => { q.xp = v ? HATCHES.slice(1, 8).flatMap(([, f]) => f()).concat(many(ports.SILOS, 'n')).filter((p) => (v === 1 ? p.slice(1) === '2' || p === 'b0' || p === 'm1' : +p.slice(1) % 2)) : undefined; }),
  range('rise', 'Launcher raised', 0, 1, 1, 0.01, () => {}), range('yaw', 'Launcher turned', -3, 3, 0.5, 0.01, () => {}), range('tilt', 'Launcher tilted', 0, 1.2, 0.4, 0.01, () => {}),
  pick('damage', 'Damage', ['none', 'dents', 'one hole', 'heavy'], (q, v) => { q.dt = [[], [[-18, 0.9, 6, 0.7], [12, 2.2, 7, 1]], [[-18, 0.9, 6, 0.7]], [[-30, 0.4, 7, 1], [22, 2.0, 6, 0.8]]][v]; q.sc = [[], [], [[-4, 0.6, 5]], [[-4, 0.6, 5], [18, 0.9, 4], [-24, 2.4, 4.5]]][v]; if (v) q.hull = [100, 80, 60, 25][v]; }),
];
const partsWith = (list, at) => list.map(([n], i) => at[n] ?? at[i] ?? 9).join('');
const shipDamage = (parts, holes, broken) => [
  pick('damage', 'Damage', ['none', 'light', 'heavy', 'burning', 'back broken'], (q, v) => {
    if (!v) return; q.hl = [100, 75, 35, 40, 5][v]; q.ht = holes.slice(0, [0, 1, holes.length, holes.length, 2][v]); if (v > 1) { if (parts.length) q.pt = partsWith(parts, Object.fromEntries(parts.map(([n], i) => [n, [9, 3, 0, 6][i % 4]]))); q.tn = (1 << 2) | (1 << 5) | (1 << 8); }
    if (v === 3) q.fs = holes.map(([x, y, z], i) => [x * 0.7, Math.max(y, 0) + 3, z, 1, 1, 1 - i * 0.2]); if (v === 4) { q.br = broken; q.fo = 0.35; q.fv = 0.4; } }),
  range('list', 'Leaning over', -0.5, 0.5, 0, 0.01, (q, v) => { q.r = v; }), range('sink', 'Settled by', 0, 12, 0, 0.1, (q, v) => { q.y = -v; }),
];
const turnOf = range('v', 'Speed', 0, 16, 8);
const NAMED = {
  sub: ['Submarine', 'submarines', 'submarine', { opts: boatOpts, spots: () => [
    { name: 'silo hatches', az: 60, el: 45, spot: [1.5, 6, 6], r: 6, with: { set: { silo: 1 } } }, { name: 'propeller', az: 150, el: 6, spot: [0, 0, 52], r: 7 }, { name: 'deck launcher', az: 40, el: 22, spot: [0, 8, 26.2], r: 5, with: { set: { deck: 1 } } }, { name: 'torpedo tubes', az: 60, el: 4, spot: [5.3, -0.5, -45], r: 4, with: { set: { hatch: 4 } } }, { name: 'holed hull', az: 70, el: 20, spot: [3, 4, -4], r: 9, with: { set: { damage: 2 } } }],
    points: () => [...[['cruise', ports.CRUISE], ['anti-air', ports.AIRDEFENCE], ['silo', ports.SILOS], ['counter', ports.COUNTERS], ['decoy', ports.DECOYS]].flatMap(([n, l]) => (l ?? []).map(([a, b, c], i) => ({ name: `${n} ${i}`, p: c === undefined ? [a, 6, b] : [a, b, c] }))), ...(ports.TUBES ?? []).map((p, i) => ({ name: `tube ${i}`, p })), ...(ports.MINEPORTS ?? []).map((p, i) => ({ name: `mine ${i}`, p })), ...(ports.BUOYHATCH ? [{ name: 'buoy', p: ports.BUOYHATCH }] : []), ...(ports.LAUNCHER ? [{ name: 'launcher', p: [0, ports.LAUNCHER.up, ports.LAUNCHER.z] }] : [])] }],
  destroyer: ['Destroyer', 'ships', 'ship', { lods: [120, 500, 1000], opts: [turnOf, range('gy', 'Deck gun turned', -2.6, 2.6, 0, 0.01), range('ru', 'Rudder', -1, 1, 0), ...shipDamage(WARSHIP.parts ?? [], [[9, 5, -10, 5, 1], [10, -3, 20, 6, 0], [0, 14, -21, 5, 1], [-9, 4, 40, 4, 1]], 6)],
    spots: () => (WARSHIP.parts ?? []).filter(([n]) => !['engines', 'sonar', 'cells', 'cells2'].includes(n)).map(([n, x, y, z, a, b, c]) => ({ name: n, az: n === 'pad' || n === 'stern' ? 145 : x < 0 ? -55 : 48, el: 18, spot: [x, y, z], r: Math.max(a, b, c) * 1.25 })), points: () => (WARSHIP.parts ?? []).map(([name, x, y, z]) => ({ name, p: [x, y, z] })) }],
  carrier: ['Aircraft carrier', 'ships', 'ship', { lods: [100, 500, 1500, 4000], opts: [range('v', 'Speed', 0, 18, 12), range('elev', 'Elevators lowered', 0, 1, 0, 0.01, (q, v) => { q.cvn = { ...q.cvn, el: [v, v, v] }; }), flag('jbd', 'Blast shields up', (q, v) => { q.cvn = { ...q.cvn, jb: [v, v, v, v] }; }), pick('deck', 'Aircraft on deck', ['parked ones', 'full', 'none'], (q, v) => { q.cvn = { ...q.cvn, sp: (v === 1 ? '9' : '-').repeat(plan.SPOTS?.length ?? 0), pk: (v === 2 ? '0' : '1').repeat(plan.PARKED?.length ?? 0) }; }), ...shipDamage(plan.PARTS ?? [], [[20, 5, 0, 7, 0], [0, 19, 30, 5, 1], [-20, 8, -60, 6, 1], [10, 19, -100, 6, 1]], 10)],
    spots: () => (plan.PARTS ?? []).filter(([n]) => !/magazine|engine|hangar|^cat|^deck/.test(n)).map(([n, x, y, z, a, b, c]) => ({ name: n, az: /screws|rudders/.test(n) ? 150 : x < 0 ? -55 : 50, el: /screws|rudders/.test(n) ? -18 : 22, spot: [x, y, z], r: Math.max(a, b, c) * 1.3 })).concat([{ name: 'superstructure', az: 55, el: 14, spot: [25, 33, 88], r: 30 }, { name: 'superstructure aft', az: 145, el: 16, spot: [25, 33, 88], r: 30 }, { name: 'catapults', az: 20, el: 24, spot: [4, 20, -80], r: 22 }, { name: 'deck by the island', az: -40, el: 25, spot: [12, 20, 75], r: 18 }]), points: () => (plan.PARTS ?? []).map(([name, x, y, z]) => ({ name, p: [x, y, z] })) }],
  cargo: ['Cargo ship', 'ships', 'ship', { lods: [120, 1000], opts: [turnOf, ...shipDamage([], [[14, -5, 0, 7, 0], [0, 12, 30, 5, 1], [-13, 5, -40, 5, 1]], 10)], spots: () => [] }],
  jet: ['Fighter jet', 'aircraft', 'aircraft', { lods: [60, 500], opts: [
    flag('gear', 'Landing gear', (q, v) => { q.g = v; q.hk ??= 0; }), flag('hook', 'Arrester hook', (q, v) => { q.hk = v; }), pick('doors', 'Weapon doors', ['shut', 'belly', 'sides'], (q, v) => { q.do = v; q.ld ??= 0; q.mw ??= 4; q.hm ??= 2; }), pick('load', 'Weapons', aim.KINDS ?? ['air'], (q, v) => { q.ld = v; q.mw ??= 6; q.hm ??= 2; }),
    range('th', 'Throttle', 0, 1, 0.75), range('bu', 'Afterburner', 0, 1, 0), range('ab', 'Air brake', 0, 1, 0), range('nose', 'Pitch asked for', -1, 1, 0, 0.01, (q, v) => { q.cs = [v, q.cs?.[1] ?? 0, q.cs?.[2] ?? 0]; }), range('roll', 'Roll asked for', -1, 1, 0, 0.01, (q, v) => { q.cs = [q.cs?.[0] ?? 0, v, q.cs?.[2] ?? 0]; }), range('yaw', 'Rudder asked for', -1, 1, 0, 0.01, (q, v) => { q.cs = [q.cs?.[0] ?? 0, q.cs?.[1] ?? 0, v]; }),
    pick('damage', 'Damage', ['none', 'bullet holes', 'engine dead', 'surfaces lost', 'wing torn off'], (q, v) => { if (v) q.ho = [[], [4, 3, 5, 2], [2, 2, 6, 3], [6, 4, 5, 4], [6, 6, 6, 4]][v]; if (v === 2) q.ed = 2; if (v === 3) q.lo = 5; if (v === 4) q.wo = 1; })],
    spots: () => [{ name: 'landing gear', az: 48, el: -8, spot: [0, -1.2, 0], r: 5.5, with: { set: { gear: 1 }, t: 4 } }, { name: 'belly doors', az: 50, el: -38, spot: [0, -0.5, 0], r: 4, with: { set: { doors: 1 }, t: 3 } }, { name: 'nozzles', az: 155, el: 8, spot: [0, 0, 7], r: 2.6 }],
    points: (o) => Object.entries(o.userData.view?.point ?? {}).map(([name, c]) => ({ name, node: c })) }],
  heli: ['Helicopter', 'aircraft', 'aircraft', { lods: [60, 330, 800], opts: [range('tl', 'Torpedoes left', 0, 2, 2, 1), range('hl', 'Hellfires left', 0, 2, 2, 1), range('rp', 'Rotor power', 0, 1, 1), range('cb', 'Sonar lowered', 0, 1, 0), flag('fa', 'Falling')] }],
  plane: ['Radar plane', 'aircraft', 'aircraft', { lods: [100, 800], opts: [flag('fa', 'Falling')] }],
  orbital: ['Orbital ship', 'aircraft', 'equipment'], fish: ['Fish', 'sealife', 'marine', { skip: true }], whale: ['Humpback whale', 'sealife', 'marine', { skip: true }],
  drone: ['SeaScan drone', 'equipment', 'weapon', { opts: [range('f', 'Unfolded', 0, 1, 1)] }], buoy: ['Radio buoy', 'equipment', 'equipment', { opts: [flag('up', 'Whip raised')] }], mine: ['Anti-ship mine', 'equipment', 'equipment', { opts: [range('age', 'Seconds since it was laid', 0, 10, 5)] }],
  decoy: ['Decoy', 'equipment', 'equipment'], tow: ['Towed decoy of a ship', 'equipment', 'weapon'], bait: ['Noisemaker', 'equipment', 'equipment'], light: ['Light torpedo', 'weapons', 'weapon'],
  torpedo: ['Torpedo', 'weapons', 'weapon'], needle: ['Needle torpedo', 'weapons', 'weapon'], nuketorp: ['Nuclear torpedo', 'weapons', 'weapon'], tomahawk: ['Tomahawk', 'weapons', 'weapon'], cruise: ['Cruise missile', 'weapons', 'weapon'], hyper: ['Hypersonic missile', 'weapons', 'weapon'], slbm: ['Ballistic missile', 'weapons', 'weapon'], deep: ['Deep nuke', 'weapons', 'weapon'],
  hellfire: ['Hellfire', 'weapons', 'weapon'], heat: ['Heat-seeking missile', 'weapons', 'weapon'], radar: ['Radar-guided missile', 'weapons', 'weapon'], ship: ['Anti-ship missile of the jet', 'weapons', 'weapon'], bomb: ['Guided bomb', 'weapons', 'weapon'], sdb: ['Small bomb', 'weapons', 'weapon'], nukebomb: ['Nuclear bomb', 'weapons', 'weapon'], asroc: ['Rocket torpedo of the destroyer', 'weapons', 'weapon'], strike: ['Orbital missile', 'weapons', 'equipment'],
  anti: ['Counter missile', 'defences', 'weapon'], sam: ['Anti-air missile', 'defences', 'weapon'], shipsam: ['Anti-air missile of a ship', 'defences', 'weapon'], shield: ['Missile shield', 'defences', 'weapon'], rockets: ['Canister launcher at work', 'defences', 'equipment'], podair: ['Anti-air launcher at work', 'defences', 'equipment'], podshield: ['Missile defence at work', 'defences', 'equipment'], podgun: ['Deck gun of the submarine at work', 'defences', 'equipment'],
  doorgun: ['Door gun firing', 'defences', 'aircraft'], jetgun: ['Jet cannon firing', 'defences', 'aircraft'], flares: ['Flares', 'defences', 'aircraft'], deckgun: ['Deck gun of the destroyer', 'defences', 'equipment'], ciws: ['Close-in gun at work', 'defences', 'equipment'], salvo: ['Mortar salvo', 'defences', 'equipment'],
};

// ---- the ones the guide does not have --------------------------------------------------------------
const still = (make, tick, more) => (ctx) => { const o = make(ctx); return o && { o, reach: more?.reach, middle: more?.middle, tick: tick ? (dt, t, opt, far) => tick(o, dt, t, opt, far, ctx) : null }; };
const MADE = [];
const add = (id, name, cat, kind, make, more = {}) => MADE.push({ id, name, cat, kind, states: [['']], opts: [], make, ...more });
const from = (lib, name) => (typeof lib[name] === 'function' ? lib[name] : null);
const made = (id, name, cat, kind, lib, fn, args = [], tick = null, more = {}) => { if (from(lib, fn)) add(id, name, cat, kind, still(() => lib[fn](...args), tick, more), more); };

made('sail', 'Sail, blown off', 'submarines', 'equipment', boat, 'createSail', [], null, { reach: [4.8, 4.2, 6.6], middle: [0, 0, 0.5] }); made('scrap', 'Torn plate', 'submarines', 'equipment', sub, 'createScrap');
made('container', 'Container', 'ships', 'equipment', traffic, 'createContainer');
made('canister', 'Canister of the launcher', 'equipment', 'weapon', boat, 'createCanister'); made('searocket', 'Rocket of the canister launcher', 'weapons', 'weapon', weapons, 'createSeaRocket'); made('salvorocket', 'Mortar rocket', 'weapons', 'weapon', weapons, 'createSalvoRocket'); made('round', 'Anti-air round of the submarine', 'defences', 'weapon', weapons, 'createRound', [], (o, dt, t, opt, far, { camera }) => o.userData.fly?.(opt.out ?? 1, 1, opt.fire ?? 0, camera), { opts: [range('out', 'Fins unfolded', 0, 1, 1), flag('fire', 'Motor burning')] });
for (const [part, name] of [[undefined, 'whole'], ['cap', 'cap'], ['tube', 'tube']]) made(`capsule${part ?? ''}`, `Launch capsule, ${name}`, 'equipment', 'weapon', weapons, 'createCapsule', part ? [part] : [], part ? null : (o, dt) => o.userData.animate?.(dt));
made('booster', 'Booster of a cruise missile', 'weapons', 'weapon', weapons, 'createBooster'); made('hyperbooster', 'Booster of a hypersonic missile', 'weapons', 'weapon', hyper, 'createHyperBooster');
for (const kind of ['regular', 'deep']) for (const part of ['first', 'second']) made(`stage-${kind}-${part}`, `${kind === 'deep' ? 'Deep nuke' : 'Ballistic missile'}, ${part} stage`, 'weapons', 'weapon', ballistic, 'createStage', [kind, part]);
for (const kind of Object.keys(arms.ARM ?? {})) made(`arm-${kind}`, `On the jet: ${kind}`, 'weapons', 'weapon', arms, 'createJetArm', [kind], (o, dt, t, opt) => { o.userData.spread?.(opt.wings ?? 1); if (o.userData.flame) o.userData.flame.visible = !!opt.fire; }, { opts: [range('wings', 'Wings unfolded', 0, 1, 1), flag('fire', 'Motor burning')] });
made('mortars', 'Mortar launcher', 'defences', 'equipment', guards, 'createLauncher', [], (o, dt, t, opt) => o.userData.point(opt.turn ?? 0.6, opt.up ?? 0.6), { opts: [range('turn', 'Turned', -3, 3, 0.6), range('up', 'Raised', 0, 1.3, 0.6)] });
made('closein', 'Close-in gun', 'defences', 'equipment', guns, 'createCiws', [], (o, dt, t, opt, far, { S }) => { const a = opt.turn ?? 0.5, e = opt.up ?? 0.4; o.userData.aim(new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e) + 0.01, -Math.cos(a) * Math.cos(e)).multiplyScalar(500).add(o.position)); if (opt.fire) o.userData.fire(); o.userData.update(dt, far); }, { lods: [60, 500], opts: [range('turn', 'Turned', -3, 3, 0.5), range('up', 'Raised', -0.2, 1.3, 0.4), flag('fire', 'Barrels turning')] });
made('subgun', 'Close-in gun of the submarine', 'defences', 'equipment', guns, 'createDeckGun', [], (o, dt, t, opt, far) => { o.userData.point(opt.turn ?? 0.5, opt.up ?? 0.4); if (opt.fire) o.userData.fire(); o.userData.work(dt, far); }, { lods: [60, 500], opts: [range('turn', 'Turned', -3, 3, 0.5), range('up', 'Raised', -0.2, 1.3, 0.4), flag('fire', 'Barrels turning')] });
made('chutetorpedo', 'Light torpedo with its parachute', 'equipment', 'weapon', air, 'createLightTorpedo', [], (o, dt, t, opt) => o.userData.animate(dt, opt.open ?? 1), { opts: [range('open', 'Parachute open', 0, 1, 1)] });

// Vehicles and gear of the carrier, as they lie in its files
for (const [file, name, id, called, kind] of [['air', 'tug', 'tug', 'Aircraft tug', 'equipment'], ['ship', 'cart_tug', 'cart', 'Weapon cart tug', 'equipment'], ['ship', 'cart_bombs', 'bombcart', 'Weapon cart', 'equipment'], ['gear', 'gear', 'jetgear', 'Landing gear of the jet', 'equipment'], ['gear', 'hook', 'jethook', 'Arrester hook of the jet', 'equipment']]) if (carrierFile.carrierFiles) {
  add(id, called, 'equipment', kind, still(() => { const o = carrierFile.carrierFiles()?.[file]?.getObjectByName(name)?.clone(); if (!o) return null; const mat = (add.steel ??= seabed.throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }))); o.traverse((m) => { if (m.isMesh && !m.userData.patch) m.material = mat; }); o.position.set(0, 0, 0); const g = new THREE.Group(); g.add(o); return g; }));
}

// ---- people. Every movement is a state. What they wear is the game's own
const DRESS = [...Object.keys(deckcrew.JERSEY ?? {}).map((c, i) => [`flight deck, ${c}`, () => deckcrew.wearOf(c, i)]), ...(shipcrew.FOLK ?? []).map((f, i) => [`destroyer ${i + 1}`, () => f.wear]), ['bare head', () => ({ shirt: 0x3a4654, on: 'hair', gloves: null })]]; // the last one hides nothing of the face and the hands
if (people.createPeople && moves.CLIPS) {
  const BONE = moves.BONES, clips = Object.keys(moves.CLIPS), F = new Float32Array(BONE.length * 12), at = (who, i, out = []) => { const j = moves.JOINT[i], o = i * 12; for (let r = 0; r < 3; r++) out[r] = F[o + r * 4] * j[0] + F[o + r * 4 + 1] * j[1] + F[o + r * 4 + 2] * j[2] + F[o + r * 4 + 3]; return out; };
  add('person', 'Person on deck', 'people', 'character', (ctx) => {
    const g = people.createPeople(1); if (!g) return null; let who = null, dress = -1; const eye = new THREE.PerspectiveCamera(50);
    return { o: g, reach: [0.45, 0.95, 0.45], middle: [0, 0.93, 0], tick(dt, t, opt, far) {
      const n = opt.dress ?? 0, act = ctx.state || 'idle'; if (!who || dress !== n) { g.userData.dispose(); dress = n; who = { x: 0, y: 0, z: 0, h: 0, n: 0, size: 1, look: [0, 0], wear: people.outfit(DRESS[n][1](), opt.who ?? 1), act }; }
      who.act = act; who.v = opt.v ?? { walk: 1.4, run: 4.4, bag: 1.3 }[act] ?? 0; who.wands = !!opt.wands; who.holds = 'toolbag'; who.look = [opt.look ?? 0, opt.nod ?? 0]; eye.position.set(0, 1, -far).add(g.position); eye.fov = 50; g.userData.show([who], dt, eye);
    }, joints: () => { if (!who?.body) return []; moves.matrices(who.body, F, 0); return BONE.map((name, i) => ({ name, p: [...at(who, i)], from: moves.PARENT[i] })); } };
  }, { states: clips.map((c) => [c]), lods: [4, 30, 100], opts: [pick('dress', 'Clothes', DRESS.map(([n]) => n)), range('who', 'Face and hair', 0, 9, 1, 1), range('look', 'Head turned', -1.2, 1.2, 0), range('nod', 'Head nodding', -0.6, 0.6, 0), range('v', 'Speed on foot', 0, 6, 1.4), flag('wands', 'Lamps in hand')] });
}

// ---- sea life: by itself on the spot, so that every beat can be looked at, or on its way through the sea as in the game
const fishKinds = (stage) => Object.keys(stage.fish?.sets ?? {});
function fishes(stage) {
  const names = { mackerel: 'Mackerel', jack: 'Jack', tuna: 'Tuna', swordfish: 'Swordfish', shark: 'Great white shark' }, list = SHOWN.fish ?? [];
  return fishKinds(stage).map((kind) => { const there = list.find(([n]) => n.toLowerCase().startsWith(kind.slice(0, 4)));
    return { id: kind, name: names[kind] ?? kind[0].toUpperCase() + kind.slice(1), cat: 'sealife', kind: 'marine', lods: [0, 1, 2], fish: kind, states: [['on the spot'], ...(there ? [['in the sea', there[1]]] : [])],
      opts: [range('v', 'Speed', 0, 12, 2.4), range('amp', 'Strength of the stroke', 0, 1.6, 0.6), range('bend', 'Turning', -1, 1, 0), range('flare', 'Fins spread', 0, 1, 0), range('lift', 'Climbing', -0.5, 0.5, 0), ...['jaw', 'gape', 'bite'].filter((k) => stage.fish.pose(kind)[k]).map((k) => range(k, 'Jaw', 0, 1, 0))],
      make: ({ S }) => { // its place in the list of the stage is the one the guide uses for a single fish
        const s = stage.fish.pose(kind); s.seed[0] = 0.5; const L = (s.len[0] = (s.K.len[0] + s.K.len[1]) / 2); s.beat[0] = 0; for (const k of ['x', 'y', 'z']) s[k] = 0; let depth = 20;
        return { o: stage.fish.view, own: true, reach: null, tick(dt, t, opt) {
          s.x = S.x; s.y = -(opt.depth_ ?? depth); s.z = S.z; s.px[0] = s.x; s.py[0] = s.y; s.pz[0] = s.z; s.yaw[0] = s.pitch[0] = s.roll[0] = 0;
          const v = opt.v ?? s.K.cruise; s.beat[0] += (dt * TAU * v) / (s.K.stride * L); s.amp[0] = opt.amp ?? 0.6; s.bend[0] = opt.bend ?? 0; s.flare[0] = opt.flare ?? 0; s.lift[0] = opt.lift ?? 0; for (const k of ['jaw', 'gape', 'bite']) if (s[k] && opt[k] !== undefined) s[k][0] = opt[k]; s.used = true;
        } };
      } }; });
}
if (whales.createWhale) add('whale', 'Humpback whale', 'sealife', 'marine', ({ S }) => {
  const o = whales.createWhale(1.22, 1); let h = 0; return { o, tick(dt, t, opt, far) { h += (opt.turn ?? 0) * dt * 0.12; o.userData.animate?.(dt, { h, p: 0, v: opt.v ?? 2.8, ...(opt.jump ? { lp: t } : {}) }, far); }, joints: () => { const u = o.userData.pose; if (!u) return []; const l = u.uSpineAt.value.map((v, i) => ({ name: i ? `spine ${i}` : 'head', p: [v.x, v.y, v.z], from: i - 1 })); return l; } };
}, { lods: [60, 200], states: [['on the spot'], ...(SHOWN.whale ?? []).map(([n, d]) => [n.toLowerCase(), d])], opts: [range('v', 'Speed', 0.5, 11, 2.8), range('turn', 'Turning', -1, 1, 0), flag('jump', 'Out of the water')] });

// ---- the world itself: only places to look at, in the game's own sea
const ground = (id, name, find) => add(id, name, 'world', 'scenery', null, { place: true, find, opts: [] });
ground('seafloor', 'Sea floor', ({ stage, S }) => { const T = stage.terrain; let best = null; for (let i = 0; i < 3000; i++) { const r = 2400 * Math.sqrt(i / 3000), a = i * 2.39996, x = S.x + Math.sin(a) * r, z = S.z + Math.cos(a) * r, h = T.heightAt(x, z); if (h > -30 || h < -75) continue; const s = Math.hypot(T.heightAt(x + 15, z) - h, T.heightAt(x, z + 15) - h); if (!best || s < best.s) best = { x, z, h, s }; } best ??= { ...S, h: T.heightAt(S.x, S.z) }; return { p: [best.x, best.h + 1, best.z], r: 11 }; });
ground('island', 'Island', ({ stage, S }) => { let best = null; for (let i = 0; i < 4000; i++) { const r = 2600 * Math.sqrt(i / 4000), a = i * 2.39996, x = S.x + Math.sin(a) * r, z = S.z + Math.cos(a) * r, h = stage.terrain.heightAt(x, z); if (!best || h > best.h) best = { x, z, h }; } return { p: [best.x, Math.max(5, best.h * 0.45), best.z], r: 220 }; });
ground('cliff', 'Slope under water', ({ stage, S }) => { let best = null; for (let i = 0; i < 3000; i++) { const r = 2400 * Math.sqrt(i / 3000), a = i * 2.39996, x = S.x + Math.sin(a) * r, z = S.z + Math.cos(a) * r, h = stage.terrain.heightAt(x, z); if (h > -30 || h < -120) continue; const s = Math.hypot(stage.terrain.heightAt(x + 12, z) - h, stage.terrain.heightAt(x, z + 12) - h); if (!best || s > best.s) best = { x, z, h, s }; } const high = (a, b) => stage.terrain.heightAt(best.x + a, best.z + b); return best ? { p: [best.x, best.h + 2, best.z], r: 16, turn: (Math.atan2(high(-12, 0) - high(12, 0), high(0, 12) - high(0, -12)) * 180) / Math.PI } : { p: [S.x, -40, S.z], r: 50 }; });
ground('surface', 'Surface of the sea', ({ S }) => ({ p: [S.x, 2, S.z], r: 30 }));

export function catalogue(stage) {
  const list = []; for (const [id, views] of Object.entries(SHOWN)) {
    const [name, cat, kind, more = {}] = NAMED[id] ?? [id, 'other', 'equipment']; if (more.skip) continue;
    list.push({ id, name, cat, kind, opts: [], lods: [60, 600, 2000], ...more, spots: more.spots?.() ?? [], states: views.map(([n, d], i) => [(n || (views.length > 1 ? `view ${i}` : '')).toLowerCase(), d]) });
  }
  const crew = crewEntry(); return [...list, ...(crew ? [crew, crewsEntry(), peopleEntry()].map((e) => ({ spots: [], ...e })) : []), ...MADE.map((a) => ({ spots: [], ...a })), ...fishes(stage).map((a) => ({ spots: [], ...a }))].sort((a, b) => CATS.findIndex(([c]) => c === a.cat) - CATS.findIndex(([c]) => c === b.cat));
}
