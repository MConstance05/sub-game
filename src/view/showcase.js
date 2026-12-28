// The things in the guide, alive in the game's own sea and sky. Each one is a small made-up snapshot, like the one behind the menu, that the
// stage draws as it draws a match: so they are the same models, flames and wakes, and nothing has to be loaded for them.
import { PARKED, SPOTS } from '../sim/carrierplan.js';
import * as THREE from 'three';
import { AWACS, DEEPNUKE, HELI, JET, ORBITAL, PODS, ROCKETS, SUB, WARSHIP, WORLD, clamp, rocketTime } from '../sim/constants.js';
import { rocketAt } from '../sim/rockets.js';
import { CELLAT, LAUNCHER, MOUNTS, TUBEAT, outAt } from '../sim/ports.js';
import { STERN } from '../sim/pods.js';
import { ARMS, BOMBS } from '../sim/jetaim.js';
import { shared, waveHeight } from './water.js';

const { sin, cos, min, max, hypot, tan, PI } = Math, FOV = 42, EMPTY = { c: [], tp: [], ml: [], dc: [], mn: [] };
const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

// Round a circle `R` metres wide on either side of the middle, at `v` metres a second. bank: how far it leans into the turn
const round = (S, t, R, v, y, o = {}) => { const h = (v / R) * t; return { x: S.x - R * cos(h), y, z: S.z - R * sin(h), h: h % (2 * PI), p: 0, r: 0, v, ...o }; };
// Something that falls from `high` to `low` and then starts again. `n` counts the times, for a new number each time
const falling = (S, t, high, low, down, on) => { const T = (high - low) / down, n = Math.floor(t / T), s = t - n * T, h = 0.6; return { n, x: S.x + sin(h) * on * s, y: high - down * s, z: S.z - cos(h) * on * s, h, p: -Math.atan2(down, on), r: 0, v: hypot(down, on) }; };
const boat = (S, t, y, v = 7, o) => ({ ...round(S, t, 210, v, y), vy: 0, rud: 0.15, alive: true, ...o });
const ship = (S, t, v = 8, o) => ({ i: 900, k: 1, w: 1, hl: 100, ...round(S, t, 230, v, 0), ...o });
const every = (t, dt, T, at = 0) => Math.floor((t - at) / T) !== Math.floor((t - dt - at) / T);
const SURFACED = -SUB.surfaceDepth, part = (k) => WARSHIP.parts.find(([n]) => n === k).slice(1, 4), GUN = part('gun'), CIWS = part('ciws1'), MORTAR = part('mortars2');

// half: how far it reaches from its middle, sideways, up and along. key: what the stage calls it, off: the place on it to look at.
// at: 'under' or 'over' the water, where the camera stays. az and el: where the camera starts, round from the bow and up
// alone: false for a view that would look the same without the sea and the flames, or another name for it there. For the plain model on grey also: model(stage), where it is if not under
// its key, near: true to look at the place `off` instead of at all of it, and still: the second at which it is caught
// then(stage): called after everything is drawn into its place
// state(S, t, dt, stage): what there is to see, `t` seconds after it was opened. S: a place with deep water all round, and S.clear: a height above every island
const fly = (list, make, half, o) => ({ half, at: 'over', az: 0.95, el: 0.12, ...o, state: (S, t, dt, stage) => ({ [list]: [].concat(make(S, t, dt, stage)) }) });
const swim = (extra, half, v, y = -24) => ({ key: 't901', half, at: 'under', az: 0.85, el: 0.14, state: (S, t) => ({ tp: [{ i: 901, ...round(S, t, 200, v, y), ...extra }] }) });
const missile = (extra, half, R, v, y, o) => fly('ml', (S, t) => ({ i: 902, ...round(S, t, R, v, max(y, S.clear)), ...extra }), half, { key: 'm902', ...o });
const climbing = (extra, half) => fly('ml', (S, t) => { const T = 45, n = Math.floor(t / T), s = t % T; return { i: 902 + n, b: 1, f: 2, x: S.x + s * 7, y: 260 + s * 52, z: S.z, h: PI / 2, p: 1.43, r: 0, ...extra }; }, half, { key: (t) => `m${902 + Math.floor(t / 45)}`, az: 1.4, el: -0.05 });
const jet = (extra, act, v = 190) => fly('ac', (S, t, dt, stage) => { const q = { i: 910, ak: 2, th: 0.75, bu: 0, pl: 0.18, ...round(S, t, 2300, v, max(420, S.clear), { r: 0.42 }), ...(typeof extra === 'function' ? extra(t) : extra) }; act?.(stage, t, dt, q); return q; }, [8.8, 3.2, 10], { key: 'A910', az: 0.75, el: 0.2 });
const shot = (list, extra, half, v, o) => fly(list, (S, t) => ({ i: 920, ...round(S, t, 1400, v, max(160, S.clear)), ...extra }), half, o);
const heli = (extra, y = 34) => fly('ac', (S, t) => ({ i: 911, ak: 1, tl: 2, hl: 2, rp: 1, ...round(S, t, 260, extra.cb ? 0.01 : 26, y, { r: extra.cb ? 0 : 0.12, p: extra.cb ? 0 : -0.07 }), ...extra }), [8.5, 4, 11.5], { key: 'A911', az: 0.85, el: 0.1 });
const drop = (w, half, high, down, on, o) => fly('jb', (S, t) => { const q = falling(S, t, high, max(60, S.clear), down, on); return { i: 930 + q.n, w: BOMBS.indexOf(w), ...q, ...o }; }, half, { key: (t, S) => `J${930 + Math.floor(t / ((high - max(60, S.clear)) / down))}`, az: 1.3, el: 0.12 });
const aboard = (off, half, act, o) => ({ key: 'q900', near: !!act, off, half, at: 'over', az: 0.9, el: 0.25, state: (S, t, dt, stage) => { const q = ship(S, t); return { tr: [q], ...act?.(stage, S, t, dt, q) }; }, ...o });
const out = (q, side, ahead) => ({ x: q.x + sin(q.h) * ahead + cos(q.h) * side, z: q.z - cos(q.h) * ahead + sin(q.h) * side }); // a place off a ship

const LOW = 520; // the orbital ship hangs lower here than in a match, out of the haze that lies between it and the sea

export const SHOWN = {
  // Ships and aircraft
  sub: [
    ['Under water', { key: 'me', half: [8, 10, SUB.halfLength + 2], at: 'under', az: 0.75, el: 0.12, state: (S, t) => ({ me: boat(S, t, -30) }) }],
    ['On the surface', { alone: false, key: 'me', off: [0, 3, 0], half: [8, 10, SUB.halfLength + 2], at: 'over', az: 0.75, el: 0.16, state: (S, t) => ({ me: boat(S, t, SURFACED) }) }],
  ],
  destroyer: [['', aboard([0, 9, 4], [11, 20, WARSHIP.length / 2], null, { az: 0.72, el: 0.13 })]],
  carrier: [
    ['At sea', aboard([0, 14, 0], [38, 36, 170], null, { az: 0.72, el: 0.16, state: (S, t) => ({ tr: [{ i: 900, k: 1, w: 1, cl: 1, hl: 100, cvn: { el: [0, 0, 0], jb: [0, 0, 0, 0], wr: 1, sp: '-'.repeat(SPOTS.length), pk: '1'.repeat(PARKED.length) }, ...round(S, t, 420, 12, 0) }] }) })],
    ['Flight deck', { ...aboard([6, 22, 60], [24, 14, 62], null, { near: true, az: 0.5, el: 0.3, alone: false }), state: (S, t) => ({ tr: [{ i: 900, k: 1, w: 1, cl: 1, hl: 100, cvn: { el: [0, Math.min(1, Math.max(0, 1.2 * Math.sin(t * 0.25))), 0], jb: [t % 16 > 8 ? 1 : 0, 0, 0, t % 16 < 8 ? 1 : 0], wr: 1, sp: '-'.repeat(SPOTS.length), pk: '1'.repeat(PARKED.length) }, ...round(S, t, 420, 12, 0) }] }) }],
  ],
  jet: [
    ['Flying', { ...jet({}), alone: 'Doors closed' }],
    ['Afterburner', { ...jet({ bu: 1, th: 1 }), alone: false }],
    ['Weapon doors open', { ...jet({ do: 1, ld: 0, mw: JET.loads.air[1], hm: 2 }), still: 2.5, el: -0.35, az: 0.9 }],
  ],
  heli: [['Flying', heli({})], ['Listening', { alone: false, ...heli({ cb: 1 }, HELI.hover), off: [0, -4, 0], half: [10, 12, 12] }]],
  plane: [['', fly('ac', (S, t) => ({ i: 912, ak: 0, ...round(S, t, 1500, 95, max(AWACS.height, S.clear), { r: 0.12 }) }), [24, 8, 23], { key: 'A912', az: 0.8, el: 0.18 })]],
  cargo: [['', { ...aboard([0, 6, 0], [18, 26, 102], null, { az: 0.72, el: 0.13 }), state: (S, t) => ({ tr: [{ ...ship(S, t, 6), w: 0 }] }) }]],
  orbital: [
    ['Up close', { model: (stage) => stage.orbital.view.ship, focus: (S) => ({ x: S.x, y: LOW, z: S.z }), h: 0, half: [520, 190, 520], at: 'over', az: 0.62, el: 0.24, then: (stage) => { const { ship, dusk } = stage.orbital.view; ship.position.y = LOW; ship.userData.set(1, 0, dusk * 0.25, null, 0); ship.userData.haze.visible = false; }, state: (S, t) => ({ ob: { x: S.x, z: S.z, h: 0.0001, pass: null } }) }],
    ['Searching the sea', { alone: false, focus: (S) => ({ x: S.x, y: 60, z: S.z }), h: 0, half: [420, 150, 420], at: 'over', az: 0.4, el: 0.12, state: (S, t, dt, stage, now) => { const n = Math.floor(t / 17); return { ob: { x: S.x, z: S.z, h: 0.0001, pass: { n, k: 'cross', x: S.x, z: S.z, a: 0.7 + n, at: now - (t % 17) } } }; } }],
  ],
  fish: [['Mackerel', shoal('mackerel', 130, [7, 6, 9])], ['Jacks', shoal('jack', 26, [5, 4, 7])], ['Tuna', shoal('tuna', 4, [4, 3, 5])], ['Swordfish', shoal('swordfish', 1, [1.4, 1.2, 2.8])], ['Shark', shoal('shark', 1, [2, 1.6, 3.6])]],
  whale: [['Swimming', { key: 'q905', half: [5, 4, 9], at: 'under', az: 0.8, el: 0.1, state: (S, t) => ({ tr: [{ i: 905, k: 0, c: 3, s: 0, ...round(S, t, 180, 3, -26 + 4 * sin(t * 0.12), { p: 0.09 * cos(t * 0.12) }) }] }) }], ['Jumping', leaper()]],
  drone: [['', { key: 'q906', half: [1.2, 1, 4.6], at: 'under', az: 0.75, el: 0.16, state: (S, t) => ({ sd: [{ i: 906, o: 0, f: 1, age: 10 + t, bat: 90, ...round(S, t, 180, 9, -30) }] }) }]],
  buoy: [['', { key: 'B907', off: [0, 1.6, 0], half: [1.7, 3.6, 1.7], at: 'over', az: 0.6, el: 0.2, state: (S) => ({ by: [{ i: 907, o: 0, up: 1, x: S.x, y: 0, z: S.z }] }) }]],

  // Weapons of the submarines
  torpedo: [['', swim({}, [0.9, 0.8, 4.9], 20)]],
  needle: [['', swim({ nd: 2 }, [1.3, 1.3, 5.2], 34)]],
  nuketorp: [['', swim({ nk: 2 }, [1, 1, 6.2], 13)]],
  tomahawk: [['', missile({ k: 1, f: 6 }, [3.5, 1.5, 7], 900, 95, 60)]],
  cruise: [['', missile({ f: 3 }, [3, 1.5, 7], 900, 110, 60)]],
  hyper: [['', missile({ hy: 1, f: 3, v: 1500 }, [2.4, 2.4, 8], 5000, 520, 700, { az: 1.1 })]],
  slbm: [['', climbing({}, [2, 10, 3])]],
  deep: [
    ['On its way up', { ...climbing({ dp: 1 }, [2, 10, 3]), alone: 'Whole missile' }],
    ['Sinking', { alone: 'The part that sinks', ...fly('ml', (S, t) => { const q = falling(S, t, -16, -90, 7, 0.01); return { ...q, i: 940 + q.n, b: 1, dp: 1, f: 4 }; }, [1.6, 2.6, 1.6], { off: [0, 0, -3.5], key: (t) => `m${940 + Math.floor(t / (74 / 7))}`, az: 1.4, el: 0.05 }), at: 'under' }],
  ],
  rockets: [['', launcher()]],
  podair: [['', onWatch(1)]],
  podshield: [['', onWatch(2)]],
  podgun: [['', onWatch(3)]],
  mine: [['', { key: 'n908', still: 4, half: [0.8, 0.75, 0.8], at: 'under', az: 0.6, el: 0.12, state: (S, t) => ({ mn: [{ i: 908, l: 2, o: 1, x: S.x, y: -30, z: S.z, h: 0.4, age: min(10, 1 + t) }] }) }]],
  anti: [['', shot('an', { w: 0 }, [0.8, 0.8, 4], 120, { key: 'a920' })]],
  sam: [['', shot('sa', { w: 0 }, [1.2, 1.2, 7.2], 120, { key: 'a920' })]],
  decoy: [['', { model: capsule, key: 'me', off: [0, 4, 44], half: [32, 14, 26], at: 'under', az: 2.5, el: 0.2, state: (S, t) => {
    const T = 17, n = Math.floor(t / T), at = boat(S, n * T, -40, 4), age = t - n * T; return { me: boat(S, t, -40, 4), dc: [{ i: 960 + n, o: 0, ...outAt({ ...at, hdg: at.h, pitch: 0 }, STERN), h: at.h, v: 4, p: 0, r: 0, w: 4 / 210, u: 0, q: 0, age, f: clamp((T - age) / 1.5, 0, 1) }] };
  } }]],

  // Weapons of the aircraft
  light: [['', swim({ lt: 1 }, [0.7, 0.7, 3.8], 20)]],
  hellfire: [['', shot('hf', {}, [0.6, 0.6, 1.6], 110, { key: 'h920' })]],
  doorgun: [['', { ...heli({ cb: 0 }), key: 'A911', state: (S, t, dt, stage) => {
    const a = round(S, t, 200, 9, 60), b = out(a, 105, 18); if (every(t, dt, HELI.guns.every, 0.8)) stage.doorGun({ i: 911, j: 912 });
    return { ac: [{ i: 911, ak: 1, tl: 2, hl: 2, rp: 1, ...a }, { i: 912, ak: 1, tl: 2, hl: 2, rp: 1, ...a, ...b, y: 66, h: a.h + 0.3 }] };
  }, az: 2.75, el: 0.16 }], ['Aimed by hand', { ...heli({ cb: 0 }), key: 'A911', state: (S, t) => { const a = round(S, t, 200, 9, 30); return { ac: [{ i: 911, ak: 1, tl: 2, hl: 2, rp: 1, ...a, gn: [1, a.h + 1.5 + 0.25 * Math.sin(t * 0.7), -0.3 + 0.06 * Math.sin(t), t % 3 > 0.6 ? 1 : 0, 0] }] }; }, az: 0.9, el: 0.2 }]],
  jetgun: [['', { ...jet((t) => (t % 2.6 > 0.4 && t % 2.6 < 1.3 ? { gu: 1 } : {}), null, 30), az: 0.5, el: 0.24 }]],
  heat: [['', shot('jm', { w: ARMS.indexOf('heat') }, [0.7, 0.7, 2.9], 130, { key: 'J920' })]],
  radar: [['', shot('jm', { w: ARMS.indexOf('radar') }, [0.8, 0.8, 3.4], 130, { key: 'J920' })]],
  ship: [['', fly('jm', (S, t) => ({ i: 920, w: ARMS.indexOf('ship'), ...round(S, t, 330, 75, 7) }), [1.4, 1.2, 3.2], { key: 'J920', el: 0.16 })]],
  bomb: [['', drop('bomb', [1.2, 2.8, 2.6], 900, 26, 20)]],
  sdb: [['', drop('sdb', [1.4, 1.6, 1.8], 900, 24, 26)]],
  nukebomb: [['', drop('nuke', [5, 11.5, 5], 900, 13, 3, { op: 1 })]],
  flares: [['', { ...jet({}, (stage, t, dt, q) => { if (every(t, dt, 3.2, 0.8)) stage.flares({ i: 910, k: 'jet', x: q.x, y: q.y, z: q.z, h: q.h, v: q.v }); }, 45), az: 2.4, half: [12, 7, 16] }]],

  // Weapons of the destroyer and the orbital ship
  asroc: [['', shot('rk', { w: 1, rf: 0 }, [0.9, 0.9, 3.6], 110, { key: 'r920' })]],
  deckgun: [['', aboard([GUN[0], GUN[1] + 1, GUN[2]], [5, 4, 9], (stage, S, t, dt, q) => { const to = out(q, 900, 500); if (every(t, dt, 2.4, 1.2)) { const at = out(q, 0, -GUN[2]); stage.warGun({ i: 900, x: at.x, y: 10, z: at.z, tx: to.x, tz: to.z, t: 2.6 }); } q.gy = Math.atan2(900, 500 + GUN[2]); }, { az: 1.1 })]],
  ciws: [['', aboard([CIWS[0], CIWS[1], CIWS[2]], [4, 4, 5], (stage, S, t, dt, q) => { const a = 0.5 + 0.8 * sin(t * 0.35), to = out(q, sin(a) * 420, cos(a) * 420), m = { i: 950, f: 3, x: to.x, y: 90, z: to.z, h: q.h + a + PI, p: 0 }; if (every(t, dt, 2.6, 0.6)) stage.warGuard({ i: 900, n: 0, m: 950, x: m.x, y: m.y, z: m.z }); return { ml: [m] }; }, { az: 0.9, el: 0.3 })]],
  shipsam: [['', shot('sa', { w: 0 }, [1.2, 1.2, 7.2], 120, { key: 'a920' })]],
  shield: [['', shot('sa', { big: 1 }, [2.2, 2.2, 11.5], 130, { key: 'a920' })]],
  tow: [['', { key: 'n921', near: true, off: [0, 0, 0], half: [1, 1, 2.6], at: 'under', az: 2.4, el: 0.1, state: (S, t) => { const q = ship(S, t), at = out(q, 0, -190); return { tr: [q], bt: [{ i: 921, q: 900, tw: 1, ...at, y: -11, h: q.h }] }; } }]],
  bait: [['', { key: 'n922', off: [0, 0.2, 0], half: [0.8, 1.15, 0.8], at: 'under', az: 0.8, el: 0.05, state: (S) => ({ bt: [[922, 0, 0], [923, 9, -7]].map(([i, x, z]) => ({ i, q: 900, x: S.x + x, y: -13 + z * 0.1, z: S.z + z, h: 0 })) }) }]],
  salvo: [['', aboard([5.6, MORTAR[1], MORTAR[2]], [5, 4, 6], (stage, S, t, dt, q) => { if (every(t, dt, 6.5, 0.8)) { const to = out(q, 330, -190); stage.warSalvo({ i: 900, n: 1, x: to.x, y: -10, z: to.z, T: 5 }); } }, { az: 2, el: 0.25 })]],
  strike: [['', { model: (stage) => stage.orbital.view.missile, focus: (S, t, stage) => stage.orbital.view.missile.position, h: 0, half: [8, 24, 8], at: 'over', az: 1.2, el: -0.12, state: (S, t, dt, stage, now) => { const T = ORBITAL.fall * 0.9, s = t % T; return { ob: { x: S.x, z: S.z, h: 0.0001, pass: null, m: { at: now - ORBITAL.lock - 0.4 - s, x: S.x + 260, y: 0, z: S.z, sx: S.x, sz: S.z } } }; } }]],
};

// Fish of one kind, going round in the open sea. By itself: one of them
function shoal(kind, n, half) { return { model: (stage) => { stage.fish.pose(kind); stage.fish.update(0); return stage.fish.view; }, focus: (S, t, stage) => stage.fish.shown ?? { x: S.x, y: -20, z: S.z }, h: (stage) => (stage.fish.shown?.n === 1 ? stage.fish.shown.yaw[0] : 0), half, at: 'under', az: 1.1, el: 0.08, state: (S, t, dt, stage) => { stage.fish.show(kind, n, { x: S.x, y: -20, z: S.z }, dt); return {}; } }; }

// A whale comes up fast, throws itself out of the water, falls back on its side and swims off below, again and again
function leaper() {
  const T = 12, UP = 2.2, V = 3.9, H = 0.9, FLY = 2.4; let n = -1, down = false; // UP: when it breaks the surface, FLY: how long it is in the air
  return { alone: false, key: (t) => `q${970 + Math.floor(t / T)}`, focus: (S) => ({ x: S.x, y: 3.2, z: S.z }), h: H, half: [9, 9, 10], at: 'over', az: 1.35, el: 0.06, state: (S, t, dt, stage) => {
    const m = Math.floor(t / T), a = t - m * T - UP, b = a - FLY, q = { i: 970 + m, k: 0, c: 0, s: 0, h: H, v: 11 }; if (m !== n) { n = m; down = false; }
    const on = V * (a - FLY / 2) - (b > 0 ? b * 0.6 : 0); q.x = S.x + sin(H) * on; q.z = S.z - cos(H) * on;
    if (a < 0) { q.y = -2 + 11.5 * a; q.p = 1.25; } else if (b < 0) { q.y = -2 + 11.5 * a - 4.9 * a * a; q.p = 1.25 - 1.6 * clamp(a / FLY, 0, 1) ** 1.3; q.lp = a; q.v = 8; }
    else { if (!down) { down = true; stage.slap({ x: q.x, z: q.z, h: H }); } q.y = -2.6 - 12 * (1 - Math.exp(-b * 0.4)); q.p = -0.35; q.v = 3.4; }
    return { tr: [q] };
  } };
}

// One capsule of a decoy by itself
function capsule(stage) {
  const o = [...stage.objects].find(([k]) => /^d\d/.test(k))?.[1]; if (!o) return null; o.userData.pose(0, { x: 0, y: 0, z: 0, t: 0 }, { x: 0, y: 0, z: -1 }, 0); o.userData.done(); for (const q of o.children) if (q.isInstancedMesh) q.count = 1; return o;
}

// The canister launcher comes up out of the deck, turns, throws its twelve and folds away again
function launcher() {
  const R = ROCKETS, T = 19, YAW = 1.05, up = R.open * 0.7 + R.rise, first = up + 1.1, last = first + R.count * R.every, down = last + 2.2; let sent = [], n = -1;
  const pose = (s, n) => { const k = s < down ? 1 : 0, open = k ? min(1, s / R.open) : clamp(1 - (s - down - 1 - R.rise) / R.open, 0, 1), lift = k ? clamp((s - R.open * 0.7) / R.rise, 0, 1) : clamp(1 - (s - down - 1) / R.rise, 0, 1), turned = k ? clamp((s - up) / 0.9, 0, 1) : clamp(1 - (s - down) / 1, 0, 1); return [open, lift, YAW * turned, R.tilted * turned, n]; };
  return { key: 'me', near: true, still: 3.4, off: [0, 9, LAUNCHER.z], half: [6, 6, 7], at: 'over', az: 0.35, el: 0.24, state: (S, t, dt, stage) => {
    const m = Math.floor(t / T), s = t - m * T, me = boat(S, t, SURFACED, 3), gone = clamp(Math.ceil((s - first) / R.every), 0, R.count), half = (m % 2) * R.count; if (m !== n) { n = m; sent = sent.filter((q) => q.m === m - 1); }
    for (let k = sent.filter((q) => q.m === m).length; k < gone; k++) {
      const [side, high] = TUBEAT[half + k], way = me.h + YAW, reach = LAUNCHER.reach * cos(R.tilted) - high * sin(R.tilted) - LAUNCHER.back, d = 520 + 60 * sin(k * 2.4), a = way + 0.09 * cos(k * 1.7);
      const x0 = me.x - sin(me.h) * LAUNCHER.z + sin(way) * reach + cos(way) * side, z0 = me.z + cos(me.h) * LAUNCHER.z - cos(way) * reach + sin(way) * side, y0 = me.y + LAUNCHER.up + LAUNCHER.reach * sin(R.tilted) + high * cos(R.tilted);
      sent.push({ i: 1000 + m * 12 + k, m, t0: t, x0, y0, z0, tx: x0 + sin(a) * d, tz: z0 - cos(a) * d, d, T: rocketTime(d), h: a }); stage.canisterShot({ own: 'me', g: half + k, x: x0, y: y0, z: z0, h: way });
    }
    sent = sent.filter((q) => { if (t - q.t0 < q.T) return true; stage.effects.splash(q.tx, q.tz, 0.2); return false; });
    return { me: { ...me, pd: s < down + 2 + R.rise + R.open ? pose(s, half + gone) : null }, rk: sent.map((q) => { const k = (t - q.t0) / q.T; return { i: q.i, rf: 0, ...rocketAt(q, k), h: q.h, p: Math.atan2(tan(R.tilted) * (1 - 2 * k), 1) }; }) };
  } };
}

// With its other loads it comes up, looks round, swings to what is coming, fires at it and folds away again
function onWatch(kind) {
  const R = ROCKETS, L = MOUNTS[PODS[kind]], up = R.open * 0.7 + R.rise, T = 16, down = 11.5, AIM = 0.95, EL = kind === 1 ? 0.42 : 0.3, shots = kind === 3 ? [5, 7.6] : [5, 6.2, 7.4], FLY = 1.5, turn = (s) => clamp((s - 4) / 0.8, 0, 1) ** 2 * (3 - 2 * clamp((s - 4) / 0.8, 0, 1)); let sent = [], n = -1;
  const pose = (s) => { const k = s < down, open = k ? min(1, s / R.open) : clamp(1 - (s - down - 0.6 - R.rise) / R.open, 0, 1), lift = k ? clamp((s - R.open * 0.7) / R.rise, 0, 1) : clamp(1 - (s - down - 0.6) / R.rise, 0, 1), on = k ? clamp((s - up) / 0.6, 0, 1) : clamp(1 - (s - down) / 0.6, 0, 1), look = -0.7 * sin(max(0, s - up) * 1.1); return [open, lift, (look + (AIM - look) * turn(s)) * on, (0.25 + (EL - 0.25) * turn(s)) * on, shots.filter((q) => q < s).length, kind]; };
  return { key: 'me', near: true, still: 4.9, off: [0, 9, L.z], half: [6, 6, 7], at: 'over', az: kind === 2 ? 2.1 : 0.5, el: 0.24, state: (S, t, dt, stage) => {
    const m = Math.floor(t / T), s = t - m * T, me = boat(S, t, SURFACED, 3); if (m !== n) { n = m; sent = []; } const way = me.h + AIM, dir = [sin(way) * cos(EL), sin(EL), -cos(way) * cos(EL)], from = { x: me.x - sin(me.h) * L.z + dir[0] * L.reach, y: me.y + L.up + dir[1] * L.reach, z: me.z + cos(me.h) * L.z + dir[2] * L.reach };
    shots.forEach((q, k) => { if (s >= q && sent.length === k) { sent.push({ i: 1000 + (m % 50) * 4 + k, t0: t, d: 130 * FLY + 120 * FLY * FLY, ...from, dir, h: way }); const o = sent[k], hit = { x: from.x + dir[0] * o.d, y: from.y + dir[1] * o.d, z: from.z + dir[2] * o.d }; o.hit = hit; if (kind === 3) stage.deckGun({ own: 'me', m: 0, ...hit }); else stage.deckShot({ own: 'me', i: o.i, k: kind, n: k, x: from.x, y: from.y, z: from.z, h: way, u: EL }); } });
    const sa = [], ml = []; for (const q of sent) { const a = t - q.t0; if (a < FLY) { const d = 130 * a + 120 * a * a, b = (FLY - a) * 190; if (kind < 3) sa.push({ i: q.i, ...(kind === 1 ? { pa: 1 } : { rm: 1 }), w: 0, x: q.x + q.dir[0] * d, y: q.y + q.dir[1] * d, z: q.z + q.dir[2] * d, h: q.h, p: EL }); if (kind > 1) ml.push({ i: q.i + 900, f: 3, x: q.hit.x + sin(q.h) * b, y: q.hit.y, z: q.hit.z - cos(q.h) * b, h: q.h + PI, p: 0 }); } else if (!q.done) { q.done = true; stage.effects.explosion(q.hit.x, q.hit.y, q.hit.z, 'intercept', q.hit); } }
    return { me: { ...me, pd: s < down + 0.6 + R.rise + R.open ? pose(s) : null }, sa, ml };
  } };
}

export function createShowcase(stage, terrain) {
  const cam = stage.camera, look = new THREE.Vector3(), eye = new THREE.Vector3(), side = new THREE.Vector3(), HOOKS = ['onBlast', 'onSplash', 'onPod', 'onCross', 'onDeep', 'onTide', 'onBang', 'onIgnite'];
  let on = null, alone = null, t = 0, now = 0, S = null, kept = null, home = '', turn = true, area = { x: 0, y: 0, w: 1, h: 1 };
  const at = { az: 0, el: 0, zoom: 1 }, want = { az: 0, el: 0, zoom: 1 };

  // A place with deep water all round it, and how high one has to fly to clear every island. Looked for again only on another map
  function place() {
    const key = `${terrain.map}/${terrain.layout}`; if (key === home) return; home = key;
    let best = null; const lim = WORLD.battleRadius * 0.7;
    for (let i = 0; i < 260; i++) {
      const r = lim * Math.sqrt((i + 0.5) / 260), a = i * 2.39996, x = sin(a) * r, z = cos(a) * r; let top = terrain.heightAt(x, z);
      for (let k = 0; k < 24 && !(best && top > best.top); k++) { const b = k * 0.785, d = [120, 250, 370][k % 3]; top = max(top, terrain.heightAt(x + sin(b) * d, z + cos(b) * d)); }
      if (!best || top < best.top) best = { x, z, top };
    }
    let high = 0; const R = WORLD.battleRadius * 1.3; for (let x = -R; x <= R; x += 70) for (let z = -R; z <= R; z += 70) high = max(high, terrain.heightAt(x, z));
    S = { x: best.x, z: best.z, clear: high + 40 };
  }

  // How far the middle has to be for all of it to fit into the free part of the window
  function fit() {
    const [w, h, l] = on.half, long = max(w, l), k = tan((FOV * PI) / 360), H = window.innerHeight, free = alone && !on.near ? max(area.h - 130, area.h / 2) : area.h; return 1.14 * max(long / ((k * area.w) / H), h / ((k * free) / H), (long * 0.45) / ((k * area.h) / H)) + long * 0.3;
  }
  // The model alone, on plain grey. It stays in the game's scene, lit by as many lights, so that no shader has to be made for it, but nothing else is shown,
  // it stands still high over the sea, and whatever burns, shines or drifts on it is hidden. undo: how to put everything back
  let undo = null; const GREY = new THREE.Color(0x868b8f), box = new THREE.Box3(), one = new THREE.Box3(), HIGH = 400;
  const fx = (m) => m.glows || m.blending === THREE.AdditiveBlending || ((m.isShaderMaterial || m.isMeshBasicMaterial) && m.transparent);
  function strip() {
    const o = on.model?.(stage) ?? stage.objects.get(typeof on.key === 'function' ? on.key(t, S) : on.key); if (!o) return;
    const { scene } = stage, was = [], set = (q, k, v) => { was.push([q, k, q[k]]); q[k] = v; }, lit = (q) => { let any = false; q.traverse((c) => { any ||= !!c.isLight; }); return any; };
    const place = [o.position.clone(), o.quaternion.clone()], base = on.model === undefined ? null : o.children[0], keep = o === stage.orbital.view.ship ? base : null;
    for (const q of scene.children) {
      if (q === o || q === stage.sun || q === stage.sky) continue; if (!lit(q)) { set(q, 'visible', false); continue; }
      q.traverse((c) => { if (c.isLight) set(c, 'intensity', 0); else if (c.isMesh || c.isPoints || c.isLine || c.isSprite) set(c, 'visible', false); });
    }
    o.traverse((c) => { if (c.isLight) set(c, 'intensity', 0); else if (c.isSprite || c.isPoints || c.isLine) set(c, 'visible', false); else if (c.isMesh && c !== keep && [c.material].flat().some(fx)) { set(c, 'layers', new THREE.Layers()); c.layers.disableAll(); } });
    set(o, 'visible', true); set(scene, 'background', GREY); o.position.set(0, HIGH, 0); o.quaternion.identity(); o.updateMatrixWorld(true);
    box.makeEmpty(); o.traverseVisible((c) => { if (!c.isMesh || c.layers.mask === 0) return; if (c.isInstancedMesh) { c.computeBoundingBox(); one.copy(c.boundingBox); } else { c.geometry.boundingBox ?? c.geometry.computeBoundingBox(); one.copy(c.geometry.boundingBox); } box.union(one.applyMatrix4(c.matrixWorld)); });
    const mid = box.getCenter(new THREE.Vector3()), reach = box.getSize(new THREE.Vector3()).multiplyScalar(0.5); if (on.near) mid.fromArray(on.off).add(o.position); else on.half = [reach.x, reach.y, reach.z].map((v) => max(v, 0.2));
    alone = mid; stage.bare = () => {
      stage.clock = null; stage.light(false); shared.uNet.value = 0; shared.uShaftHue.value.setScalar(0); if (o.userData.water?.uWetOn) o.userData.water.uWetOn.value = 0; shared.uFogDensity.value = scene.fog.density = 0; shared.uDusk.value.setRGB(1, 1, 1); shared.uFlare.value.w = shared.uLamp.value.w = shared.uShadeOn.value = 0; scene.environmentIntensity = 0.75;
      stage.sun.position.set(-0.55, 0.75, 0.75).applyQuaternion(cam.quaternion); stage.sun.position.y = max(stage.sun.position.y, 0.25); stage.renderer.render(scene, cam);
    };
    undo = () => { for (const [q, k, v] of was.reverse()) q[k] = v; o.position.copy(place[0]); o.quaternion.copy(place[1]); undo = alone = stage.bare = null; stage.light(); };
  }
  // Called by the stage once everything is in its place
  function camera(dt) {
    const e = 1 - Math.exp(-dt * 11); if (turn && !still?.matches) want.az += dt * 0.09;
    for (const k of ['az', 'el', 'zoom']) at[k] += (want[k] - at[k]) * e;
    const key = typeof on.key === 'function' ? on.key(t, S) : on.key, o = !alone && key && stage.objects.get(key), h = alone ? 0 : (typeof on.h === 'function' ? on.h(stage) : on.h) ?? on.last?.h ?? 0;
    if (alone) look.copy(alone); else if (on.focus) look.copy(on.focus(S, t, stage)); else if (o) { look.fromArray(on.off ?? [0, 0, 0]).applyQuaternion(o.quaternion).add(o.position); }
    const ce = cos(at.el), dx = sin(h + at.az) * ce, dy = sin(at.el), dz = -cos(h + at.az) * ce, [a, b, c] = on.half, r = 1 / hypot((cos(at.az) * ce) / c, dy / b, (sin(at.az) * ce) / a); // r: how far it reaches towards the camera
    let d = fit() * at.zoom; const least = r * 1.12 + max(0.7, r * 0.06); if (d < least) { d = least; if (want.zoom < at.zoom) want.zoom = at.zoom; }
    eye.set(look.x + dx * d, look.y + dy * d, look.z + dz * d);
    const sea = alone ? 0 : waveHeight(eye.x, eye.z, stage.time); if (alone); else if (on.at === 'under') eye.y = min(eye.y, sea - 1.6); else eye.y = max(eye.y, sea + min(2, d * 0.12)); if (!alone) eye.y = max(eye.y, terrain.heightAt(eye.x, eye.z) + 2);
    cam.position.copy(eye); cam.lookAt(look);
    cam.near = clamp((d - r) * 0.35, 0.15, 1); cam.fov = FOV; cam.updateProjectionMatrix();
    const one = (2 * tan((FOV * PI) / 360) * d) / window.innerHeight; // metres to a pixel there
    side.set(1, 0, 0).applyQuaternion(cam.quaternion); cam.position.addScaledVector(side, -(area.x + area.w / 2 - window.innerWidth / 2) * one);
    side.set(0, 1, 0).applyQuaternion(cam.quaternion); cam.position.addScaledVector(side, (area.y + area.h / 2 - window.innerHeight / 2) * one);
    if (alone); else if (on.at === 'under') cam.position.y = min(cam.position.y, waveHeight(cam.position.x, cam.position.z, stage.time) - 1); else cam.position.y = max(cam.position.y, waveHeight(cam.position.x, cam.position.z, stage.time) + 0.5);
    return look;
  }
  const reset = () => { Object.assign(want, { az: on.az, el: on.el, zoom: 1 }); turn = true; };

  return {
    get on() { return !!on; }, get shown() { return on; },
    // plain: only the model, on grey
    open(what, plain = false) {
      undo?.();
      if (!kept) { kept = Object.fromEntries(HOOKS.map((k) => [k, stage[k]])); for (const k of HOOKS) stage[k] = () => {}; } // it is only a picture: nothing of it is heard
      place(); stage.clear(); stage.orbital.view.ship.userData.haze.visible = true; on = { ...what }; t = 0; now = 1000; reset(); Object.assign(at, want); stage.show = camera;
      if (plain) { for (let left = on.still ?? 0.6; left > 0; left -= 0.1) this.frame(0.1); strip(); if (alone) { stage.camera.up.set(0, 1, 0); camera(0); } }
    },
    close() { if (!on) return; undo?.(); on = null; stage.show = null; stage.clear(); stage.orbital.view.ship.userData.haze.visible = true; Object.assign(stage, kept); kept = null; cam.near = 1; cam.fov = 58; cam.updateProjectionMatrix(); },
    frame(dt) {
      if (alone) { camera(dt); return; }
      t += dt; now += dt; stage.clock = null; stage.shake = 0;
      const s = on.state(S, t, dt, stage, now), all = { ...EMPTY, ...s, now }, main = [s.me, s.tr, s.tp, s.ml, s.an, s.sa, s.ac, s.jm, s.jb, s.hf, s.rk, s.sd, s.mn].flat().find(Boolean);
      if (on.at) on.last = s.bt ? s.bt[0] : main; const p = on.focus ? on.focus(S, t, stage) : on.last ?? S; look.set(p.x, p.y ?? 0, p.z);
      stage.update(dt, all, look); on.then?.(stage);
    },
    reset() { if (on) reset(); },
    drag(x, y) { turn = false; want.az -= x * 0.0062; want.el = clamp(want.el + y * 0.0055, -1.45, 1.45); },
    zoom(k) { turn = false; want.zoom = clamp(want.zoom * k, 0.05, 2.6); },
    fitTo(r) { area = { x: r.x, y: r.y, w: max(60, r.width), h: max(60, r.height) }; },
  };
}
