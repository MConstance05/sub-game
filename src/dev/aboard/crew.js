// The crew of the new submarine: who they are, what they wear, what they do at their places, and their drawing. How a body sits, stands, walks and holds on is in crew/figure.js, how they decide where to go
// and get there in crew/mind.js, the ways through the boat in crew/ways.js, and what they do when it leans or is hit in crew/brace.js. Nobody does the same at the same time
import * as THREE from 'three';
import { createCrewmen, crewmanRig, loadCrewman, loadCrewmanClose } from '../../view/crewman.js';
import { loadShapes } from '../../view/crewshape.js';
import { createBody, mannerOf } from '../../view/crewmotion.js';
import { personOf } from '../../view/crewpeople.js';
import { personAt } from '../../view/crewcast.js';
import { ACTS, LIFE, DUTY, ERRANDS, POSTS, WAITS, createProps } from './life.js';
import { ZONES } from './zones.js';
import { createFigure, holdOf } from './crew/figure.js';
import { createMinds, seatOf } from './crew/mind.js';
import { CHAIRS, SLIDE, apart, chairAt, chairBoxes } from './crew/chairs.js';
import { createHolds, keepFeet } from './crew/brace.js';
import { createWays } from './crew/ways.js';
import { createTeams, work, fetch, HOMES, DEEP, WET, LEAVES } from './crew/teams.js';
import { ofLadder } from './crew/points.js';
import { casualties } from './crew/fallen.js';

export const loadCrew = async () => { await Promise.all([loadCrewman(), loadShapes()]); await loadCrewmanClose(); };
// ---- clothes. At sea submarine crews wear one-piece overalls of dark blue poplin with a belt, name tapes and soft black shoes; no hats at the desks, no gloves, no vests
const NAVY = 0x222c41, plain = { jersey: NAVY, legs: NAVY, helmet: 0x141a28, belt: 0x101010, wear: ['hair_low', 'overall', 'names', 'slacks', 'belt', 'boots', 'hands'] };
export const CLOTHES = { watch: plain, rolled: { ...plain, wear: [...plain.wear, 'rolled', 'arms'] }, cap: { ...plain, wear: [...plain.wear, 'cap'] }, engineer: { ...plain, soil: 0.35, wear: [...plain.wear, 'rolled', 'arms'] } };

const V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion(), ear = { y: 0.055, z: -0.02 };

// What the hands do. Wrists in metres from the middle of the seat on the deck, x to the right, z back; tip: fingers down, turn: fingers inwards, roll: thumb up, all in degrees; curl of the fingers 0 to 1
const at = (x, y, z, o = {}) => ({ x, y, z, tip: 8, turn: 6, roll: 0, curl: 0.22, ...o }), REST = { l: at(-0.15, 0.70, -0.20, { tip: 14, curl: 0.16 }), r: at(0.15, 0.70, -0.20, { tip: 14, curl: 0.16 }) }, ARM = { l: at(-0.268, 0.715, -0.10, { turn: 2, curl: 0.3 }), r: at(0.268, 0.715, -0.10, { turn: 2, curl: 0.3 }) };
export const DO = {
  type: ({ k = 0 }) => ({ l: at(-0.135 + k, 0.838, -0.435, { on: 0.795, taps: 1, curl: 0.40, tip: 4 }), r: at(0.055 + k, 0.838, -0.435, { on: 0.795, taps: 1, curl: 0.42, tip: 4 }), lean: 4, look: [0, 0.10], for: [4, 11] }),
  ball: ({ k = 0 }) => ({ l: at(-0.15 + k, 0.828, -0.42, { on: 0.795, curl: 0.42, turn: 12 }), r: at(0.165 + k, 0.838, -0.468, { on: 0.795, turn: 2, rolls: 1, curl: 0.28 }), lean: 6, look: [0, 0.02], for: [5, 14] }),
  watch: () => ({ l: ARM.l, r: ARM.r, lean: -4, look: [0, 0.03], for: [3, 7] }), hands: () => ({ ...REST, lean: -2, look: [0, 0.04], for: [3, 6] }),
  half: ({ k = 0 }) => ({ l: ARM.l, r: at(0.165 + k, 0.838, -0.468, { on: 0.795, turn: 2, rolls: 1 }), lean: 1, look: [0, 0.03], for: [5, 12] }),
  listen: ({ k = 0 }) => ({ l: at(-0.165, 1.165, -0.125, { tip: -66, turn: -22, roll: 78, curl: 0.24, ear: 1 }), r: at(0.165 + k, 0.838, -0.468, { on: 0.795, turn: 2 }), lean: 9, look: [0.05, 0.02], for: [4, 9] }),
  touch: () => ({ l: at(-0.15, 0.834, -0.42, { on: 0.795 }), r: at(0.20, 0.985, -0.60, { tip: -22, turn: 4, curl: 0.34, points: 1 }), lean: 9, look: [0.08, 0.10], for: [2, 4] }),
};
const HELM = { p: () => ({ l: at(-0.17, 0.70, -0.20, { tip: 14 }), r: at(0.338, 0.905, -0.345, { tip: 10, turn: 9, roll: 78, curl: 1.0, steers: 1 }), lean: -2, look: [0, 0.05], for: [9, 20] }), s: () => ({ l: at(-0.338, 0.905, -0.345, { tip: 10, turn: 9, roll: 78, curl: 1.0, steers: 1 }), r: REST.r, lean: -2, look: [0, 0.05], for: [9, 20] }) };

// ---- headsets: a padded band over the hair, two ear cushions and a small microphone before the mouth, hung on the head
function headset() {
  const parts = [], add = (g, c) => { g = g.index ? g.toNonIndexed() : g; const col = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) col.toArray(a, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); parts.push(g); };
  const W = 0.083, Y = 0.030, arc = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return new THREE.Vector3(-Math.cos(a) * (W + 0.006), Y + Math.sin(a) * 0.125, 0.004); })), band = new THREE.TubeGeometry(arc, 32, 0.0045, 8); { const p = band.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.004 + (p.getZ(i) - 0.004) * 2.6); band.computeVertexNormals(); } add(band, 0x16181a);
  for (const s of [-1, 1]) { const cup = new THREE.CylinderGeometry(0.030, 0.034, 0.022, 24), pad = new THREE.TorusGeometry(0.026, 0.0105, 10, 26); cup.rotateZ(s * Math.PI / 2 * -1); cup.scale(1, 1.18, 0.95); cup.translate(s * (W + 0.018), Y - 0.012, 0.004); add(cup, 0x1f2326); pad.rotateY(Math.PI / 2); pad.scale(1, 1.18, 0.95); pad.translate(s * (W + 0.002), Y - 0.012, 0.004); add(pad, 0x0c0d0e); }
  const boom = new THREE.CatmullRomCurve3([[-W - 0.022, Y - 0.03, -0.004], [-W - 0.018, Y - 0.062, -0.05], [-W + 0.012, Y - 0.082, -0.095], [-0.030, Y - 0.086, -0.128]].map((p) => new THREE.Vector3(...p))); add(new THREE.TubeGeometry(boom, 20, 0.0022, 6), 0x26292c); const mic = new THREE.SphereGeometry(0.0085, 12, 8); mic.scale(1.5, 1, 1); mic.translate(-0.028, Y - 0.086, -0.130); add(mic, 0x0a0a0a);
  const g = new THREE.BufferGeometry(), n = parts.reduce((a, p) => a + p.attributes.position.count, 0); for (const k of ['position', 'normal', 'color']) { const a = new Float32Array(n * 3); let o = 0; for (const p of parts) { a.set(p.attributes[k].array, o); o += p.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(a, 3)); } return g;
}

const LEFT = new Set(['sonar', 'log', 'missiles', 'damage']); // their keyboards lie 8 cm further left (desk() in tools/boat/model/control.py)
// ---- the watch: who sits where. ways: what somebody at this desk does, one after the other in no fixed order
const DESK = ['type', 'ball', 'type', 'watch', 'half', 'touch', 'ball', 'half', 'hands'], EARS = ['listen', 'ball', 'half', 'type', 'watch', 'listen'];
// The same desks while weapons are in the water: hands on the controls all the time, and shorter at each thing. Off duty, everybody goes to the places of DUTY, and in the weapon rooms they see to the weapons
const FIGHT = ['type', 'touch', 'ball', 'type', 'ball', 'touch'], HEARS = ['listen', 'ball', 'listen', 'type', 'touch'], ARMED = /^(torpedo|cruise|silos)/, ARMS = ['panel', 'count', 'panel', 'watch'];
export const WATCH = [
  { id: 'helm', wears: 'watch', helm: 'p', ears: 1, at: 3 }, { id: 'depth', wears: 'watch', helm: 's', ears: 1, at: 9 },
  { id: 'sonar', wears: 'watch', ways: EARS, ears: 1, at: 1 }, { id: 'flank', wears: 'rolled', ways: EARS, ears: 1, at: 14 }, { id: 'tracks', wears: 'watch', ways: DESK, ears: 1, at: 5 }, { id: 'chart', wears: 'watch', ways: DESK, at: 12 },
  { id: 'torpedoes', wears: 'rolled', ways: DESK, ears: 1, at: 7 }, { id: 'missiles', wears: 'watch', ways: DESK, ears: 1, at: 16 }, { id: 'drones', wears: 'watch', ways: DESK, at: 22 }, { id: 'damage', wears: 'engineer', ways: DESK, ears: 1, at: 18 },
  { id: 'officer', wears: 'watch', stand: [0.87, -16.55, -Math.PI / 2], plan: 'table', at: 11 }, { id: 'captain', wears: 'watch', stand: [-0.87, -17.25, Math.PI / 2], plan: 'talk', at: 27 }, { id: 'chief', wears: 'cap', stand: [0.62, -19.75, 0.12], plan: 'round', at: 33 },
];
const PLAN = { table: [['idle', 6], ['lean', 14], ['point', 5], ['lean', 9], ['look', null]], talk: [['talk', 9], ['lean', 11], ['hips', 8], ['idle', 5]], round: [['hips', 9], ['look', null], ['ease', 10], ['idle', 7], ['look', null]], panel: [['idle', 5], ['touch', 6], ['hips', 7], ['touch', 4], ['look', null]] };
const TOUCH = { l: at(-0.22, 1.02, -0.34, { tip: -4, turn: 8, curl: 0.3 }), r: at(0.17, 1.10, -0.44, { tip: -14, turn: 6, curl: 0.34, points: 1 }), lean: 12, look: [0, 0.35] };
const LEAN = { l: at(-0.27, 0.982, -0.235, { on: 0.935, tip: 9, turn: 14, curl: 0.46 }), r: at(0.25, 0.982, -0.225, { on: 0.935, tip: 9, turn: 20, curl: 0.5 }), lean: 20, look: [0, 0.5] };

// The crew of the other rooms. zone: they are there only while somebody can see it. round: a way on one deck, [x, z, looking to the right of the bow, what they do there, seconds], over and over
const below = (zone, y, at, wears, o) => ({ id: `${zone}.${at}`, zone, y, at, wears, stand: [...(o.round ? [o.round[0][0], o.round[0][1], o.round[0][2]] : o.stand)], ...o });
export const ROOMS = [
  below('torpedo.3', -2.2, 51, 'engineer', { stand: [-0.05, -50.18, 0], plan: 'panel' }), below('torpedo.3', -2.2, 58, 'rolled', { round: [[0.25, -42.5, -1.5, 'look', 5], [0.1, -46.2, 1.5, 'hips', 6], [-0.2, -48.6, -1.2, 'look', 5], [0.2, -45.0, 1.4, 'ease', 7]] }),
  below('cruise.2', 0.35, 62, 'watch', { round: [[2.35, -36.2, 1.57, 'look', 6], [2.3, -31.4, 1.57, 'hips', 8], [2.3, -26.2, -1.57, 'look', 5]] }), below('cruise.3', -2.2, 66, 'engineer', { round: [[2.4, -36.2, 1.57, 'look', 7], [2.3, -33.2, -1.57, 'hips', 8], [1.9, -30.6, 1.57, 'look', 6]] }),
  below('silos.1', 2.9, 71, 'watch', { round: [[0.2, -5.6, 3.1, 'ease', 6], [0.25, 3.1, -1.57, 'look', 6], [-0.2, 9.2, 1.57, 'look', 6], [0.1, 16.6, 0, 'hips', 7]] }), below('silos.2', 0.35, 77, 'cap', { round: [[3.9, -5.2, 1.57, 'look', 6], [3.9, 2.2, -1.57, 'look', 7], [3.9, 11.5, 1.57, 'hips', 6]] }), below('silos.3', -2.2, 83, 'rolled', { round: [[3.75, 15.6, 1.57, 'look', 7], [3.75, 9.0, 1.57, 'hips', 6], [3.75, 1.5, 1.57, 'look', 8]] }),
  // the after end and the living quarters: life.js
];
// Up to three others who walk about by themselves, because a person moves them. Sitting down, they are the one at that station
export const OTHERS = [0, 1, 2].map((i) => ({ id: `other${i}`, at: 40 + i * 7, stand: [0, 0, 0], wears: ['rolled', 'cap', 'watch'][i], other: true }));
// Two on watch at each locker with gear against damage: the repair teams. Where they stand is asked of the ways, in front of the locker
// Whoever plays here: not to be seen, but for the arm that turns a launch key
export const ME = { id: 'me', at: 64, stand: [0, 0, 0], wears: 'watch', other: true };
export const TEAMS = HOMES.flatMap((home, n) => ['lead', 'mate'].map((role, i) => ({ id: `repair.${n}.${role}`, team: n, role, home, at: 90 + n * 9 + i * 4, wears: role === 'lead' ? 'engineer' : 'rolled', does: role === 'lead' ? 'count' : 'stand' })));
export function createWatch({ deck = 2.9, posts, match = 5, people = [...WATCH, ...ROOMS, ...LIFE, ...DUTY, ...TEAMS, ...OTHERS, ME], boat = null, solids = null, points = [] } = {}) {
  const rig = crewmanRig(), men = createCrewmen(people.length), g = new THREE.Group(), list = [], sets = new THREE.InstancedMesh(headset(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 }), people.length); sets.frustumCulled = false; g.add(men, sets);
  // The lamps are overhead: a soft dark spot round the feet of whoever stands or walks
  const spots = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: 'varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vU; void main() { float d = length(vU); gl_FragColor = vec4(0.0, 0.0, 0.0, 0.62 * exp(-d * d * 4.5) * smoothstep(1.0, 0.7, d)); }' }), people.length); spots.frustumCulled = false; g.add(spots); men.userData.indoors = true; const props = createProps(people.length); g.add(props.group);
  const full = { ...boat, parts: [...(boat.parts ?? []).map(apart), ...Object.values(solids ?? {}).flat().map((box, i) => ({ id: `solid.${i}`, box })), ...chairBoxes] }, ways = createWays(full), crews = createTeams(ways), holds = createHolds(full, [...points, ...boat.ladders.flatMap(ofLadder)]), minds = createMinds({ boat, ways, list, hold: (pt, s, p) => holdOf(pt, s, p.size, new THREE.Vector3(p.x, p.y + 1.43 * p.size, p.z)) });
  const idles = (p) => p.leaves && !p.berth && !p.duty2 && !p.errand && !p.flees && p.aim === p.aimHome; // off duty, and nobody called them
  let mode = 0; // 0 an ordinary day, 1 weapons in the water, 2 the boat is hurt
  const dice = (s) => { let v = s * 7919 + 13; return () => { v = (v * 16807) % 2147483647; return v / 2147483647; }; };
  const chairs = people.filter((w) => w.seat).map((w) => [w.stand[0], w.y, w.stand[1]]);
  for (let w of people) {
    if (w.team !== undefined) { const o = crews.locker(w.home)?.[w.role === 'lead' ? 0 : 1]; if (!o) continue; const back = [0.3, 0.24, 0.18, 0.12, 0.06, 0].find((d) => !d || ways.fits(o.x - Math.sin(o.h) * d, o.y, o.z + Math.cos(o.h) * d)); /* room for the list they write on */ w = { ...w, y: o.y, stand: [o.x - Math.sin(o.h) * back, o.z + Math.cos(o.h) * back, o.h], zone: null }; }
    const told = personAt(match, 4, 'navy', w.at), who = personOf(told), post = posts.find((p) => p.id === w.id), sits = !w.stand, body = createBody(rig, { seed: told.n, form: who.form, manner: sits ? null : mannerOf(told.n, { woman: who.woman, age: told.age }) });
    const p = { ...w, x: sits ? post.at[0] : w.stand[0], y: w.y ?? deck, z: sits ? post.at[2] : w.stand[1], h: sits ? post.facing : w.stand[2], v: 0, size: who.size, wear: who.wear(CLOTHES[w.wears]), form: who.form, body, f: createFigure(body, { size: who.size, seed: told.n }), r: dice(w.at + 3), left: 0, n: 0, zone: w.zone ?? 'control' }; if (w.team !== undefined) p.zone = minds.zone(p);
    p.home = [p.x, p.y, p.z, p.h]; p.gait = 0.9 + 0.2 * p.r(); p.rank = w.ears || w.helm ? 2 : w.duty ? 3 : 1; p.berth = p.does === 'sleep' ? { side: p.side ?? 0, high: p.high ?? 0.5 } : null; p.f.home = { x: p.x, y: p.y, z: p.z, h: p.h };
    const high = p.berth ? p.berth.high : sits ? 0.47 : p.seat ?? null; p.aimHome = { key: 'home', x: p.x, y: p.y, z: p.z, h: p.h }; if (!p.other && high !== null) { const q = seatOf(ways, p.home, { high, lies: !!p.berth, open: p.berth && Math.abs(p.x) > 3 ? -Math.sign(p.x) : 0 /* the outer rows open towards the middle of the boat */, seats: chairs, chair: p.berth ? null : chairAt(p.x, p.y, p.z) }); Object.assign(p.aimHome, { seat: q, lies: p.berth }); } p.gone = !!p.duty; list.push(p); minds.put(p, p.aimHome); choose(p); p.left *= p.r();
  }
  men.userData.knows(list.map((p) => p.wear));
  // Whoever goes down on a knee close before a table needs room for the one that is up: a short step back while going down, and forward again on rising
  function giveWay(p, dt) { const n = Math.sin(p.h), c = -Math.cos(p.h), free = (d) => ways.fits(p.x + n * d, p.y, p.z + c * d); if (p.backs === undefined || (p.falls && !p.up && p.backs?.up)) { let d = 0; while (d < 0.24 && !free(0.24 - d)) d += 0.04; while (d > 0 && !free(-d)) d -= 0.04; p.backs = { far: Math.max(0, d), now: 0, up: false }; } const b = p.backs; b.up = p.up; const to = p.up ? 0 : b.far, was = b.now; b.now += Math.max(-dt * 0.45, Math.min(dt * 1.1, to - b.now)); p.x -= n * (b.now - was); p.z -= c * (b.now - was); }
  function take(p, o) { const f = p.f; f.hands.l = o.l ? here(p, o.l) : null; f.hands.r = o.r ? here(p, o.r) : null; f.lean = o.lean ?? 0; p.look = o.look ?? null; p.prop = o.prop ?? null; p.clutch = false; if (o.act && o.act !== 'idle') f.play(o.act, { over: 0.5 }); else if (p.body.clip !== 'idle') f.play(p.body.clip === 'kneel' || p.body.clip === 'work' ? 'rise' : 'idle', { over: p.body.clip === 'work' ? 0.25 : 0.5 }); }
  function here(p, o) { if (p.berth) return { ...o, in: 'body' }; if (!o.ear) return o; const g2 = o.x < 0 ? -1 : 1; return { ...o, in: 'head', x: g2 * (0.112 + 0.014) * 1, y: ear.y - 0.075, z: ear.z - 0.07, tip: -66, turn: -14, roll: 74 }; } // the fingers lie on the cup of the headset, wherever the head is turned
  function choose(p) {
    if (p.aim && !p.other) p.f.home = { x: p.aim.x, y: p.aim.y, z: p.aim.z, h: p.aim.h }; // what the hands do is measured from where one works now
    if (p.other) { p.left = 1e9; return; } const time = (o) => { p.left = o.for[0] + (o.for[1] - o.for[0]) * p.r(); };
    if (p.round) { take(p, { act: p.round[p.i ?? 0][3] }); p.left = p.round[p.i ?? 0][4] * (0.8 + 0.4 * p.r()); p.onward = true; return; }
    if (mode > 0 && idles(p)) { const l = !p.f.seat ? WAITS.feet : ['eat', 'talk', 'work'].includes(p.does) ? WAITS.table : WAITS.chair, o = l[p.n++ % l.length](p); take(p, o); time(o); return; }
    const does = p.aim?.does2 ?? p.does; if (p.aim?.acts || (does && ACTS[does])) { const l = p.aim?.acts ?? ACTS[does], o = l[p.n++ % l.length](p); take(p, o); time(o); return; }
    if (p.helm) { const o = HELM[p.helm](); take(p, o); p.left = 9 + 9 * p.r(); return; }
    if (p.plan) { const l = PLAN[p.plan], [act, for_] = l[p.n++ % l.length]; take(p, act === 'touch' ? TOUCH : act === 'lean' ? LEAN : { act }); p.left = for_ ? for_ * (0.8 + 0.5 * p.r()) : p.body.length; return; }
    const fights = mode > 0, ways2 = !fights ? p.ways : p.ways === EARS ? HEARS : FIGHT; let w; do w = ways2[Math.floor(p.r() * ways2.length)]; while (w === p.was && ways2.length > 1); p.was = w; const o = DO[w]({ k: LEFT.has(p.id) ? -0.08 : 0 }); take(p, o); time(o); if (fights) p.left *= 0.6;
  }
  // A place a hand's breadth inside something is moved to the nearest floor that is free
  for (const w of POSTS) if (!ways.fits(w.stand[0], w.y, w.stand[1])) { const q = ways.places(w.stand[0], w.y, w.stand[1], 1)[0]; if (q) w.stand = [q[0], q[1], w.stand[2]]; }
  // ---- an emergency: the places of the damage parties are filled by those off duty who are nearest, and everybody else off duty gets up too, but for those who sit at a table: they stay out of the way and hold on
  const duties = [...people.filter((w) => w.duty), ...POSTS].map((w, i) => ({ arms: ARMED.test(w.zone) ? ARMS[i % ARMS.length] : null, key: w.id, x: w.stand[0], y: w.y, z: w.stand[1], h: w.stand[2], does2: w.does }));
  const call = () => { const free = list.filter((p) => p.leaves && !p.gone), far = (p, d) => Math.hypot(p.x - d.x, p.z - d.z) + Math.abs(p.y - d.y) * 2.5 + (p.zone === 'mess' && p.home && p.aimHome.seat ? 9 : 0) + (p.berth ? 2 : 0); for (const p of free) p.duty2 = null; const pairs = duties.flatMap((d) => free.map((p) => [far(p, d), p, d])).sort((a, b) => a[0] - b[0]), has = new Set(); for (const [, p, d] of pairs) if (!p.duty2 && !has.has(d)) { p.duty2 = d; has.add(d); }
    // Nobody stays in bed: whoever is left finds a free place nearby, a metre from everybody else's
    const taken = [...has, ...list.filter((p) => !p.duty2 && !p.gone && !p.berth).map((p) => p.aimHome)]; for (const p of free) if (p.berth && !p.duty2) { let best = null, least = 1e9; for (const d of crews.refuges(duties)) { const f = far(p, d); if (f < least && !taken.some((q) => Math.abs(q.y - d.y) < 0.5 && Math.hypot(q.x - d.x, q.z - d.z) < 1)) { least = f; best = d; } } if (best) { p.duty2 = best; taken.push(best); } } };
  const aimOf = (p, hurt) => { if (p.flees) return p.flees; if (p.errand) return p.errand; if (hurt && p.duty2) return mode === 1 && p.duty2.arms ? { ...p.duty2, key: `${p.duty2.key}.arms`, does2: p.duty2.arms, fast: true } : { ...p.duty2, fast: true }; if (p.round) { const q = p.round[p.i ??= 0]; return { key: `round.${p.i}`, x: q[0], y: p.home[1], z: q[1], h: q[2], fast: hurt }; } return { ...p.aimHome, fast: false }; };
  const H = rig.B.head, C = V().fromArray(rig.rest, H * 3), eyes = V().fromArray(rig.rest, rig.B.eye_l * 3).add(V().fromArray(rig.rest, rig.B.eye_r * 3)).multiplyScalar(0.5), hang = new THREE.Vector3(0, eyes.y - 0.022, eyes.z + 0.088).sub(C), m = new THREE.Matrix4(), one = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), keys = new Map();
  ways.survey(); crews.refuges(duties); // the whole floor once, while the loading screen is still up and not when the first one sets off
  // How far each loose chair stands back from its table: with whoever sits down or gets up, and where they left it while they are away
  const slid = CHAIRS.map((c) => [c, 0]), sitters = list.filter((p) => p.aimHome?.seat?.slides), slideChairs = () => { for (const p of sitters) slid[p.aimHome.seat.chair][1] = p.gone ? 0 : p.f.seat?.slides ? (p.f.slid ?? 0) : SLIDE; };
  const api = { group: g, men, list, chairs: slid, props, ways, minds, sees: null, alarm: false, battle: false, player: null, people: null, sway: null, doors: null, clothes: CLOTHES, away: (minds.away = new Set([...OTHERS, ME].map((p) => p.id))),
    // Where another person is: at (their feet), yaw as the camera has it, v metres a second. null: not to be seen
    other(i, q) { const p = list.find((o) => o.id === `other${i}`); if (!p) return; if (!q) { this.away.add(p.id); return; } const key = keys.get(p.id); if (key?.stand) q = { ...q, at: [key.stand[0], q.at[1], key.stand[1]] }; /* a step to the launch key */ const new_ = this.away.delete(p.id); p.goal = q; if (new_ || Math.hypot(q.at[0] - p.x, q.at[2] - p.z) > 3) { [p.x, p.y, p.z] = q.at; p.h = q.yaw; p.v = 0; p.f.plant(); } },
    // A key on a panel: { at: [x, y, z], turn: 0 to 1, face: the way the panel looks } while somebody holds it, null when it is over
    // Sends somebody standing in the control room to a place at once, and with null back to what they did
    callTo(id, q) { const p = list.find((o) => o.id === id); if (!p || p.gone || this.away.has(id)) return; if (q) { p.errand = { key: 'launchkey', x: q.x, y: p.home[1], z: q.z, h: q.h, does2: 'watch', fast: true }; minds.send(p, p.errand); p.left = 0; } else if (p.errand?.key === 'launchkey') { p.errand = null; minds.send(p, aimOf(p, mode > 0)); p.left = 0; } },
    // The player's own body, where it has to be for its arm to come into the picture: { at: [x, y, z], yaw }, or null
    mine(q) { const p = list.find((o) => o.id === 'me'); if (!p) return; if (!q) { if (!this.away.has('me')) { this.away.add('me'); keys.delete('me'); } return; } p.goal = { ...q, v: 0 }; if (this.away.delete('me')) { [p.x, p.y, p.z] = q.at; p.h = q.yaw; p.v = 0; p.f.plant(); } },
    turnKey(id, q) { if (q) keys.set(id, q); else keys.delete(id); },
    /** For trying out: somebody does one thing of DO or ACTS and stays at it */
    does(id, what) { const p = list.find((o) => o.id === id); take(p, DO[what] ? DO[what]({ k: LEFT.has(id) ? -0.08 : 0 }) : ACTS[what][0](p)); p.left = 1e9; return p; },
    // away: ids of those who have left their station, to the player for one
    // Whoever is where nobody can see them goes on in longer steps, twenty a second, each in turn
    step(dt, camera) {
      if (this.boat) { if ((look -= dt) <= 0) { look = 0.2; this.level = crews.water(this.boat); const l = crews.stuck(this.boat); this.shut = l ? (p) => (p.team !== undefined ? l.jammed : l.all) : null; } /* water and doors five times a second */ orders(this.boat, dt); } day(dt);
      dt = Math.min(dt, 0.1); const before = mode; mode = this.alarm ? 2 : this.battle ? 1 : 0; const hurt = mode > 0, sees = (p) => !this.sees || this.sees.has(p.zone); if (mode !== before) { if (hurt && !before) call(); for (const p of list) if (!p.other && !p.duty) p.told = 0.15 + (p.berth ? 1.6 : 1.1) * p.r(); }
      Object.assign(minds, { sway: this.sway, player: this.player, doors: this.doors?.state ?? null, open: this.doors?.open ?? null, level: this.level ?? null, shut: this.shut ?? null, seen: sees, others: [...slid.filter(([c, by]) => by > 0.1 && !sitters.some((p) => p.aimHome.seat.chair === c.id && (p.f.seat || p.seatWas || p.phase === 'arrive'))).map(([c, by]) => ({ x: c.x - Math.sin(c.h) * by, y: c.y, z: c.z + Math.cos(c.h) * by, vx: 0, vz: 0, v: 0, me: true })), ...(this.player ? [{ x: this.player[0], y: this.player[1], z: this.player[2], vx: this.playerV?.[0] ?? 0, vz: this.playerV?.[1] ?? 0, v: this.playerV ? Math.hypot(...this.playerV) : 0, me: true }] : [])] }); minds.begin(dt);
      for (const p of list) { if (p.gone || p.other || this.away.has(p.id)) continue; if (p.still) { if (sees(p)) { p.f.step(dt, this.sway); p.f.advance(dt); p.body.gaze = [0.15, 0.9]; } continue; } if (p.told !== undefined && (p.told -= dt) < 0) { p.told = undefined; const a = aimOf(p, hurt); if (a.key !== p.aim.key) { minds.send(p, a); p.left = 0; } else if (p.leaves && !p.berth) p.left = 0; } if (p.round && !p.there && p.stuck > 5 && p.phase === 'go' && !p.flees) { p.stuck = 0; if (hurt) { p.errand = { key: 'here', x: p.x, y: p.y, z: p.z, h: p.h, does2: 'watch' }; minds.send(p, p.errand); } else next(p, hurt); } // somebody stands in the way of the round: on to the next place, or in an emergency stay and keep watch
        if (!hurt && p.errand?.key === 'here') p.errand = null;
        if (p.there && !sees(p)) { if (p.round && (p.left -= dt) < 0) next(p, hurt); continue; } let d = dt; if (!sees(p)) { p.owed = (p.owed ?? p.r() * 0.05) + dt; if (p.owed < 0.05) continue; d = Math.min(p.owed, 0.1); } p.owed = 0; this.live(p, d, hurt); }
      slideChairs(); const shown = list.filter((p) => !p.gone && !this.away.has(p.id) && (p.other || sees(p))); for (const p of shown) if (p.other && p.goal) follow(p, dt); this.draw(shown, dt, camera); },
    live(p, dt, hurt) { if (p.bag === true) p.slung = Math.max(0, Math.min(1, (p.slung ?? 0) + (p.f.climbs ? dt : -dt) * 2.2)); const f = p.f, waits = !f.climbs && keepFeet(p, this.sway, holds, dt, { travels: !p.there && p.phase !== 'sit' && !f.seat }); if (p.falls) { p.v *= Math.exp(-dt * 8); giveWay(p, dt); } else if (minds.step(p, dt)) { const key = keys.get(p.id); if (key) { holdKey(p, key); p.left = 0.2; } else if (p.keyed) { p.keyed = false; p.f.lean = 0; p.f.twist = 0; p.left = 0; } if (!key && !waits && (p.left -= dt) < 0) { if (p.onward) next(p, hurt); else choose(p); } } else { p.onward = false; p.left = 0; } p.zone = minds.zone(p); f.step(dt, this.sway); if (f.seat) { p.x = f.x; p.z = f.z; p.h = f.h; } f.advance(dt); gaze(p, dt); },
    draw(here1, dt, camera) { men.userData.around = this.mirrored ? 12 : 0; men.userData.show(here1, dt, camera); const here2 = here1.filter((p) => p.drawn); let n = 0, k = 0; for (const { f, held: p } of here2) if (!f.sits && !f.lies && !f.climbs) { m.makeRotationY(-p.h).scale(one.set(0.72, 1, 0.62)).setPosition(p.x, p.y + 0.006, p.z); spots.setMatrixAt(k++, m); } spots.count = k; spots.instanceMatrix.needsUpdate = true; props.begin(); for (const p of here2) { const { x, y, z, h } = p; Object.assign(p, { x: p.held.x, y: p.held.y, z: p.held.z, h: p.held.h }); /* in the hands as they are drawn */ props.put(p); Object.assign(p, { x, y, z, h }); } props.end();
      for (const p of here2) if (p.ears) { const { P, D } = p.body, o = p.held, a = Qn().setFromAxisAngle(UP, -o.h), d = Qn().fromArray(D, H * 4), v = V().fromArray(P, H * 3).add(hang.clone().applyQuaternion(d)).multiplyScalar(p.size).applyQuaternion(a).add(one.set(o.x, o.y, o.z)); m.compose(v, a.multiply(d), one.setScalar(p.size)); sets.setMatrixAt(n++, m); } sets.count = n; sets.instanceMatrix.needsUpdate = true; },
    dispose() { props.dispose(); men.userData.dispose(); spots.geometry.dispose(); spots.material.dispose(); sets.geometry.dispose(); sets.material.dispose(); } };
  // What the damage asks of people, looked at four times a second. A team goes where the rules have it; whoever has no work in a room with water leaves it; whoever could not is no longer seen
  // An ordinary day: every now and then somebody off duty gets up, goes to fetch something, and comes back. Three at a time at most
  const aims = ERRANDS.map((id) => ({ id, at: crews.locker(id)?.[0] })).filter((o) => o.at); let roam = 6; const dayRoll = dice(match + 11);
  function day(dt) {
    for (const p of list) if (p.errand?.day) { if (mode) p.errand = null; else if (!p.there && p.f.seat && (p.errand.waits = (p.errand.waits ?? 0) + dt) > 6) { p.errand = null; minds.send(p, aimOf(p, false)); } /* others sit in the way: not now */ else if (p.there && p.aim === p.errand && (p.errand.stays -= dt) < 0) { p.errand = null; minds.send(p, aimOf(p, false)); p.left = 0; } }
    if (mode || (roam -= dt) > 0) return; roam = 1; const out = list.filter((p) => p.errand?.day); if (out.length > 2 || !aims.length) return;
    const free = list.filter((p) => p.leaves && !p.gone && !p.berth && !p.errand && !p.flees && p.there && p.does !== 'cook' && p.does !== 'serve'), p = free[Math.floor(dayRoll() * free.length)], o = p && [0, 1, 2].map(() => aims[Math.floor(dayRoll() * aims.length)]).sort((u, v) => Math.hypot(u.at.x - p.x, u.at.z - p.z) + 4 * Math.abs(u.at.y - p.y) - Math.hypot(v.at.x - p.x, v.at.z - p.z) - 4 * Math.abs(v.at.y - p.y))[0]; if (!p || out.some((q) => q.errand.key === `day.${o.id}`) || list.some((q) => q !== p && q.there && Math.hypot(q.x - o.at.x, q.z - o.at.z) < 0.6 && Math.abs(q.y - o.at.y) < 0.5)) return;
    p.errand = { key: `day.${o.id}`, x: o.at.x, y: o.at.y, z: o.at.z, h: o.at.h, acts: fetch, stays: 5 + 8 * dayRoll(), day: true }; minds.send(p, p.errand); p.left = 0; roam = 9 + 16 * dayRoll();
  }
  const fallen = casualties({ list, ways, minds, away: api.away, take });
  let asks = 0, look = 0; const anew = (p) => { const a = aimOf(p, mode > 0); if (a.key !== p.aim.key) { minds.send(p, a); p.left = 0; } };
  function orders(boat, dt) {
    if ((asks -= dt) > 0) return; asks = 0.25; let drys = 3; /* so many a time look for a dry place */ fallen(boat); const teams = crews.read(boat), level = api.level;
    for (const p of list) { if (p.gone || p.other || api.away.has(p.id)) continue;
      const deep = level ? level(p.x, p.y, p.z) : 0; if (deep > (p.still ? 0.5 : DEEP)) { p.gone = true; p.bag = null; continue; } if (p.still) continue;
      if (p.team !== undefined) { const t = teams?.get(p.team), q = t?.places?.[p.role === 'lead' ? 0 : 1]; if (teams && !t) { if (!p.there || deep > 0.5) { p.gone = true; p.bag = null; } p.errand = null; continue; }
        if (q) { const key = `${t.stage === 'fetching' ? 'fetch' : 'job'}.${t.job?.n ?? p.team}.${q.x}.${q.z}`; if (p.errand?.key !== key) p.errand = { key, x: q.x, y: q.y, z: q.z, h: q.h, fast: true, fetches: t.stage === 'fetching', acts: t.stage === 'fetching' ? fetch : work(t.job?.kind, q.on[1] - q.y, p.role === 'lead', t.step), step: t.step }; else if (!p.errand.fetches && p.errand.step !== t.step) { p.errand.step = t.step; p.errand.acts = work(t.job?.kind, q.on[1] - q.y, p.role === 'lead', t.step); p.n = 0; if (p.there) p.left = 0; } } else p.errand = null;
        /* to a hole the first brings the plate and the other the bag; to anything else the first brings the bag */ const plug = t?.job?.kind === 'plug', brings = plug ? (p.role === 'lead' ? 'plate' : 'bag') : (p.role === 'lead') !== list.some((q) => q.team === p.team && q.role === 'mate' && q.carry === 'bag' && q.bag) ? 'bag' : null; /* and whoever has the bag keeps it */ if (p.errand && !p.errand.fetches && brings) p.carry = brings;
        if (p.carry === 'plate') p.bag = p.errand && !p.errand.fetches && !(p.there && p.aim === p.errand) && t.step === 0 ? true : null; else if (p.carry) { if (p.errand && !p.errand.fetches) p.bag = p.there && p.aim === p.errand ? (Array.isArray(p.bag) ? p.bag : down(p)) : true; else if (!p.errand) p.bag = p.there ? null : p.bag && true; } }
      else if (level) { const post = p.ways || p.helm || p.plan, wet = crews.share(boat, p.z); if (!p.flees ? deep > WET || (!post && wet > LEAVES) : crews.share(boat, p.flees.z) > LEAVES) { if ((p.dryWait = (p.dryWait ?? 0) - 1) >= 0 || drys-- <= 0) continue; p.dryWait = 5; p.flees = dry(p, boat) ?? p.flees; if (p.flees && p.told > 0.6) p.told = 0.2 + 0.4 * p.r(); } else if (p.flees && crews.share(boat, p.home[2]) < 0.01) p.flees = null; } else p.flees = null;
      if (p.told === undefined) anew(p); }
  }
  // The bag is put down at the side of the one who brought it, if there is floor
  const down = (p) => { const c = Math.cos(p.h), s = Math.sin(p.h); for (const g of [1, -1]) { const x = p.x + c * g * 0.42 - s * 0.05, z = p.z + s * g * 0.42 + c * 0.05; if (ways.fits(x, p.y, z, true)) return [x, p.y, z, p.h]; } return [p.x - s * 0.4, p.y, p.z + c * 0.4, p.h]; };
  // The nearest dry place to wait, away from the ways of the others
  function dry(p, boat) { let best = null, least = 1e9; const taken = list.filter((q) => q !== p && !q.gone).map((q) => q.flees ?? q.errand ?? q.aim); for (const d of crews.refuges(duties)) { const far = Math.hypot(p.x - d.x, p.z - d.z) + Math.abs(p.y - d.y) * 2.5 + d.far * 0.4; if (far < least && crews.share(boat, d.z) < 0.005 && !taken.some((q) => Math.abs(q.z - d.z) < 0.5 && Math.hypot(q.x - d.x, q.z - d.z) < 0.5 && Math.abs(q.y - d.y) < 0.5)) { least = far; best = d; } } return best ? { ...best, fast: true } : null; }
  function next(p, hurt) { if (!p.round) return; p.onward = false; p.i = ((p.i ?? 0) + 1) % p.round.length; minds.send(p, aimOf(p, hurt)); }
  function gaze(p, dt) { if (!p.there && p.v > 0.1) { p.body.gaze = null; return; } if (p.look) { p.glance = (p.glance ?? 0) - dt; if (p.glance < 0) { p.glance = 1 + 3 * p.r(); p.aside = (p.r() - 0.5) * (p.ways ? 0.75 : 0.4); p.down = (p.r() - 0.5) * 0.16; } p.body.gaze = [p.look[0] + p.aside, p.look[1] + p.down]; } else p.body.gaze = null; p.body.near = 0.8; }
  function follow(p, dt) { const q = p.goal, k = 1 - Math.exp(-dt * 9), f = p.f, x = p.x, z = p.z; p.x += (q.at[0] - p.x) * k; p.y += (q.at[1] - p.y) * k; p.z += (q.at[2] - p.z) * k; p.h += Math.atan2(Math.sin(q.yaw - p.h), Math.cos(q.yaw - p.h)) * k; p.v += (q.v - p.v) * k; const go = p.v > (p.going ? 0.12 : 0.25); if (go !== !!p.going) { p.going = go; f.play(go ? 'walk' : 'idle', { over: 0.3 }); } p.body.speed(go ? Math.min(2, Math.max(0.5, p.v / (p.body.v * p.size || 1))) : 1); f.rate = go ? p.v : 1; Object.assign(f, { x: p.x, y: p.y, z: p.z, h: p.h, vx: (p.x - x) / dt, vz: (p.z - z) / dt }); p.zone = minds.zone(p); { const key = keys.get(p.id); if (key) holdKey(p, key); else if (p.keyed) { p.keyed = false; f.hands.r = null; f.lean = 0; f.twist = 0; } } f.step(dt, api.sway); f.advance(dt); }
  // Thumb and forefinger on the bow of a key, from above and from where the person is. up: out of the panel; flat: across the bow, which turns with the key
  function holdKey(p, { at, up, flat, lean = 0, twist = 0 }) { const U = new THREE.Vector3(...up), x = new THREE.Vector3(at[0] - p.x, 0, at[2] - p.z); x.addScaledVector(U, -x.dot(U)).normalize().multiplyScalar(0.9).addScaledVector(U, -(0.44)); p.f.hands.r = { pinch: at, flat, x: x.toArray(), curl: [0.8, 0.86, 0.92, 0.96], thumb: 0.01, id: 'key' }; p.f.lean = lean; p.f.twist = twist; p.look = [0.1, Math.max(0.05, Math.min(0.5, (p.y + 1.5 - at[1]) * 0.5))]; p.keyed = true; }
  for (const p of list) if (p.berth && !p.other) { for (let k = 0; k < 30; k++) api.live(p, 0.1, false); p.body.pose(true); props.cover(p); } // the blankets too, about 2 ms each: not at the moment somebody first looks into the bunks
  return api;
}
