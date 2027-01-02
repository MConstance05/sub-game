// The proposed next multipurpose submarine: a description in the same form as src/boats/multipurpose.js, with everything inside it in full size. NOT the submarine
// of the game and not approved: only the grey model in the viewer, the walk through it (src/dev/walk) and the tests read it. All sizes are provisional.
//
// Metres from the middle of the boat: x to starboard, y up, z towards the stern; the bow is at -65. Fields beyond those of the game's description:
//   pressure   the pressure hull: from, to, round cap at the bow, thickest radius, frames (how deep and how far apart)
//   floors     height of the surface one stands on; x: from and to on each side; thick: plate, beams: how far they reach below it
//   doors      at: middle of the sill; wide, sill, top (both above the floor); swing: how far it opens in radians, where that is less than usual (a stop on the wall). kind 'hatch' is watertight, 'opening' is only a way through a light wall
//   walls      light walls: z, from what x to what x, with the doors in them; ladders: at [x, z], the floors it joins, `off` where one steps on and off
//   parts      as before, and look: how the grey model and the walk draw it; solid: false for things nobody bumps into
export const along = (from, step, n) => Array.from({ length: n }, (_, i) => from + step * i), pairs = (zs, x, y) => zs.flatMap((z) => [[-x, y, z], [x, y, z]]), both = (f) => [-1, 1].flatMap(f), side = (s) => (s < 0 ? 'port' : 'star');
export const DECK = [2.9, 0.35, -2.2]; // deck 1, 2 and 3
const [D1, D2, D3] = DECK, TOP = 6.9; // the flat top of the casing
const CRUISE = along(-35.7, 1.95, 6), SAMS = along(-34.8, 2.4, 4), SILOS = along(-4.3, 3, 8), ANTI = along(31.3, 1, 3), LEAN = 0.349;
export const box = (x0, x1, y0, y1, z0, z1) => [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0], mirror = (s, x0, x1, ...q) => (s > 0 ? box(x0, x1, ...q) : box(-x1, -x0, ...q));
const TUBES = [[-4.2, -0.55], [4.2, -0.55], [-4.1, -1.78], [4.1, -1.78]];

// A desk against the hull: a table top with room for the knees, a body behind it, a screen that leans, and a seat on rails
const desk = (id, name, s, z, screen) => [
  { id: `desk.${id}`, name, kind: 'control', box: mirror(s, 2.72, 3.86, D1 + 0.72, D1 + 0.98, z - 1.1, z + 1.1), look: 'desk' }, { id: `desk.${id}.body`, name, kind: 'control', box: mirror(s, 3.3, 3.86, D1, D1 + 0.72, z - 1.1, z + 1.1) },
  { id: `screen.${id}`, name: `${name}, screens`, kind: 'control', box: mirror(s, 2.98, 3.2, D1 + 1.02, D1 + 1.58, z - 1.02, z + 1.02), look: 'screen', screen }, { id: `seat.${id}`, name: `${name}, seat`, kind: 'seat', box: mirror(s, 2.02, 2.5, D1, D1 + 0.45, z - 0.24, z + 0.24), look: 'seat', facing: (s * Math.PI) / 2 },
];
export const bunks = (id, s, y, x, z, n) => along(z, 2.05, n).map((q, i) => ({ id: `bunk.${id}.${side(s)}.${i}`, name: 'Bunks, three high', kind: 'crew', box: mirror(s, x, x + 0.75, y, y + 1.95, q, q + 2), look: 'bunk' }));
export const WATCH = [['sonar', 'Bow sonar'], ['flank', 'Flank and towed sonar'], ['tracks', 'Contacts'], ['log', 'Echo log']], ARMS = [['torpedoes', 'Torpedoes'], ['missiles', 'Missiles'], ['defence', 'Defence'], ['drones', 'SeaScan and decoys']], DESKS = along(-21.1, 2.6, 4);

export default {
  id: 'proposed', name: 'Proposed multipurpose submarine (not approved)',
  hull: { half: 65, radius: 6.4, gap: 0.5, nose: { from: -48, long: 17, bend: 2.3 }, tail: { from: 31, long: 34, taper: 0.82, bend: 1.75 } },
  pressure: { from: -53, to: 54, radius: 5.9, cap: 2.6, frame: 0.35, step: 1.5 },
  casing: { from: -45, to: 39, y: TOP, wide: 2.9, ends: 9 },
  sail: { from: -22, to: -10, wide: 2, top: 13.6 },
  probes: { floor: [-61, -31, 0, 31, 61], ram: [-59, -35, -12, 12, 35, 59], ship: [-59, -30, 0, 30, 59], marks: [-50, 43] },
  systems: { fore: [-24, ['sonar', 'tubes']], aft: [18.5, ['engine', 'rudder']] },
  places: {
    c: pairs(CRUISE, 0.85, TOP), s: pairs(SAMS, 4.53, 4.53), n: pairs(SILOS, 1.9, TOP), a: pairs(ANTI, 0.8, TOP), t: TUBES.map(([x, y]) => [x, y, -59.5]), b: [[0, 13.3, -11.6]],
    d: along(19.5, 0.62, 5).flatMap((z) => [[2.95, 6.35, z], [-2.95, 6.35, z]]), m: [[5.95, 0.9, 37.6], [-5.95, 0.9, 37.6]], p: [[5.95, -1.4, -37]], r: [[0, TOP, 36.05]],
  },
  lean: LEAN, splay: 0.21,
  rooms: [
    { id: 'torpedo', name: 'Torpedo room', from: -53, to: -38 }, { id: 'cruise', name: 'Forward missiles', from: -38, to: -24 }, { id: 'command', name: 'Command', from: -24, to: -7.6 }, { id: 'silos', name: 'Missile room', from: -7.6, to: 18.5 },
    { id: 'reactor', name: 'Reactor', from: 18.5, to: 28 }, { id: 'auxiliary', name: 'Auxiliary machinery', from: 28, to: 39 }, { id: 'engine', name: 'Engine room', from: 39, to: 54 },
  ],

  floors: [
    { id: 'd1.torpedo', y: D1, from: -50.5, to: -38 }, { id: 'd1.cruise', y: D1, from: -27.1, to: -24 }, { id: 'd1.command', y: D1, from: -24, to: -7.6 }, { id: 'd1.silos.fore', y: D1, from: -7.6, to: -5.55 }, { id: 'd1.silos', y: D1, from: -5.55, to: 18.5, x: [0, 0.72] },
    { id: 'd1.reactor', y: D1, from: 18.5, to: 28, x: [0, 0.66] }, { id: 'd1.auxiliary', y: D1, from: 28, to: 30.8 },
    { id: 'd2.torpedo', y: D2, from: -52, to: -38 }, { id: 'd2.cruise', y: D2, from: -38, to: -24 }, { id: 'd2.command', y: D2, from: -24, to: -7.6 }, { id: 'd2.silos.fore', y: D2, from: -7.6, to: -5.55 }, { id: 'd2.silos', y: D2, from: -5.55, to: 18.5, x: [0, 0.72] }, { id: 'd2.silos.side', y: D2, from: -5.55, to: 18.5, x: [3.1, 5.6] },
    { id: 'd2.auxiliary', y: D2, from: 28, to: 39 }, { id: 'd2.engine.fore', y: D2, from: 39, to: 40.9 }, { id: 'd2.engine', y: D2, from: 40.9, to: 46.6, x: [0, 1.15] },
    { id: 'd3.torpedo', y: D3, from: -51.2, to: -38 }, { id: 'd3.cruise', y: D3, from: -38, to: -24 }, { id: 'd3.command', y: D3, from: -24, to: -7.6 }, { id: 'd3.silos.fore', y: D3, from: -7.6, to: -5.55 }, { id: 'd3.silos', y: D3, from: -5.55, to: 18.5, x: [0, 0.72] }, { id: 'd3.silos.side', y: D3, from: -5.55, to: 18.5, x: [3.1, 5.6] },
    { id: 'd3.auxiliary', y: D3, from: 28, to: 39 }, { id: 'd3.engine.fore', y: D3, from: 39, to: 40.9 }, { id: 'd3.engine', y: D3, from: 40.9, to: 46.6, x: [0, 0.86] },
  ].map((f) => ({ thick: 0.06, beams: 0.3, ...f })),

  // Everywhere the same watertight door, except the wider way through the light wall behind the control room
  doors: [
    ['torpedo-cruise', D2, -38], ['cruise-command.upper', D1, -24], ['cruise-command', D2, -24], ['command-silos.upper', D1, -7.6], ['command-silos', D2, -7.6], ['silos-reactor', D1, 18.5], ['reactor-auxiliary', D1, 28], ['auxiliary-engine', D2, 39],
  ].map(([id, y, z]) => ({ id, kind: 'hatch', at: [0, y, z], wide: 0.95, sill: 0.12, top: 2.02, ...(id === 'silos-reactor' ? { swing: 1.2 } : {}) })).concat([{ id: 'control-lobby', kind: 'opening', at: [0, D1, -11.9], wide: 1.2, sill: 0, top: 2.05 }]),
  walls: [{ id: 'control-lobby', name: 'Wall behind the control room', y: D1, z: -11.9 }],
  ladders: [
    { id: 'torpedo', at: [-0.6, -39.6], joins: [D1, D2, D3], off: [0.75, 0] }, { id: 'cruise', at: [-2.5, -24.85], joins: [D1, D2, D3], off: [0.8, 0] }, { id: 'command', at: [-1.3, -9.1], joins: [D1, D2, D3], off: [0.8, 0] }, { id: 'silos', at: [-2.6, -7.05], joins: [D1, D2, D3], off: [0.8, 0] },
    { id: 'auxiliary.upper', at: [-1.35, 29.4], joins: [D1, D2], off: [0.8, 0] }, { id: 'auxiliary.lower', at: [-1.1, 38], joins: [D2, D3], off: [0.8, 0] }, { id: 'engine', at: [-1.9, 40], joins: [D2, D3], off: [0.8, 0] },
  ],
  // Ways out: into the sail, and an escape lock for each half of the boat
  trunks: [{ id: 'sail', name: 'Way up into the sail', at: [0, -18.9], r: 0.5, from: 5.45, to: 13.2 }, { id: 'fore', name: 'Forward escape lock', at: [0, -42.5], r: 0.6, from: 5.1, to: TOP }, { id: 'aft', name: 'After escape lock', at: [0, 29.2], r: 0.6, from: 5.1, to: TOP }],
  tanks: [{ id: 'fore', name: 'Forward ballast tanks', from: -61, to: -54, inner: 3.0 }, { id: 'aft', name: 'After ballast tanks', from: 55, to: 61, inner: 0.9 }],
  fins: [ // [z, how far out] all round the edge; `at`: how thick
    { id: 'rudder', name: 'Rudders', up: true, at: 0.5, shape: [[54.2, 2.4], [56.5, 8.6], [59.7, 8.6], [59.9, 1.6]] }, { id: 'planes', name: 'Stern planes', up: false, at: 0.5, shape: [[54.2, 2.4], [56.5, 8.0], [59.7, 8.0], [59.9, 1.6]] },
    { id: 'bow', name: 'Bow planes, folding in', up: false, at: 0.35, y: 2.2, shape: [[-44.6, 5.3], [-44, 8.4], [-42.2, 8.4], [-41.8, 5.3]] },
  ],
  drive: { z: 63.6, radius: 2.7, duct: [61.9, 65.2] },
  masts: [{ id: 'scope.0', name: 'Periscope mast', at: [0, -16.4], r: 0.2 }, { id: 'scope.1', name: 'Radio and radar mast', at: [0, -14.4], r: 0.24 }, { id: 'snorkel', name: 'Air mast', at: [0, -12.8], r: 0.3 }],

  parts: [
    // Weapons, each with the place it belongs to
    { id: 'sonar', name: 'Bow sonar', kind: 'sensor', ball: [[0, 0.2, -58.6], 2.6] }, ...both((s) => ({ id: `array.${side(s)}`, name: 'Flank sonar', kind: 'sensor', box: mirror(s, 5.93, 6.23, -1.1, 0.5, 2, 27) })),
    ...TUBES.map(([x, y], n) => ({ id: `tube.${n}`, name: `Torpedo tube ${n + 1}`, kind: 'weapon', for: `t${n}`, tube: [[x, y, -59.5], [Math.sign(x) * 2.1, y - 0.02, -51.4], 0.58] })),
    ...both((s) => [1.6, 2.75, 3.9].flatMap((x, i) => [-1.68, -0.6].map((y, j) => ({ id: `torpedo.${side(s)}.${i * 2 + j}`, name: 'Torpedo in its rack, 9.2 m', kind: 'stores', tube: [[s * x, y, -49.8], [s * x, y, -40.6], 0.5] })))),
    ...pairs(CRUISE, 0.85, 0).map(([x, , z], n) => ({ id: `cruise.${n}`, name: `Cruise missile tube ${n + 1}`, kind: 'weapon', for: `c${n}`, tube: [[x, -1.6, z], [x, 6.75, z], 0.62] })),
    ...pairs(SAMS, 1, 0).map(([s, , z], n) => ({ id: `sam.${n}`, name: `Surface-to-air tube ${n + 1}`, kind: 'weapon', for: `s${n}`, tube: [[s * (4.53 - Math.sin(LEAN) * 3.7), 4.53 - Math.cos(LEAN) * 3.7, z], [s * (4.53 - Math.sin(LEAN) * 0.2), 4.53 - Math.cos(LEAN) * 0.2, z], 0.3] })),
    { id: 'seascan', name: 'SeaScan tube', kind: 'weapon', for: 'p0', tube: [[5.6, -1.4, -36], [2.55, -1.4, -26.2], 0.72] },
    ...pairs(SILOS, 1.9, 0).map(([x, , z], n) => ({ id: `silo.${n}`, name: `Silo ${n + 1}, 11.7 m`, kind: 'weapon', for: `n${n}`, tube: [[x, -4.95, z], [x, 6.75, z], 1.15] })),
    { id: 'buoy', name: 'Radio buoys, in the sail', kind: 'weapon', for: 'b0', tube: [[0, 7.6, -11.6], [0, 13.1, -11.6], 0.36] },
    ...pairs(ANTI, 0.8, 0).map(([x, , z], n) => ({ id: `anti.${n}`, name: `Anti-missile tube ${n + 1}`, kind: 'weapon', for: `a${n}`, tube: [[x, 3.3, z], [x, 6.75, z], 0.4] })),
    { id: 'launcher', name: 'Deck launcher and its lift', kind: 'weapon', for: 'r0', box: box(-1.7, 1.7, 3.35, 6.7, 34.2, 37.9) },
    ...along(19.5, 0.62, 5).flatMap((z, i) => both((s) => ({ id: `decoy.${s > 0 ? i * 2 : i * 2 + 1}`, name: 'Decoy thrower, in the casing', kind: 'weapon', for: `d${s > 0 ? i * 2 : i * 2 + 1}`, tube: [[s * 1.7, 6.32, z], [s * 2.85, 6.38, z], 0.2] }))),
    ...both((s) => [{ id: `mine.${side(s)}`, name: 'Mine tube', kind: 'weapon', for: s > 0 ? 'm0' : 'm1', tube: [[s * 3.75, 0.9 + 0.12, 37.6], [s * 5.9, 0.9, 37.6], 0.45] }, { id: `mines.${side(s)}`, name: 'Mines in store', kind: 'stores', box: mirror(s, 3.3, 4.6, D2, D2 + 1.1, 34.6, 36.9) }]),
    // The control room, deck 1
    ...WATCH.flatMap(([id, name], i) => desk(id, name, -1, DESKS[i], id)), ...ARMS.flatMap(([id, name], i) => desk(id, name, 1, DESKS[i], id)),
    { id: 'helm', name: 'Helm and depth', kind: 'control', box: box(-1.05, 1.05, D1, D1 + 1.05, -22.65, -21.95), look: 'helm', screen: 'helm' }, ...both((s) => ({ id: `seat.helm.${side(s)}`, name: 'Helm seat', kind: 'seat', box: [s * 0.52, D1 + 0.225, -21.15, 0.48, 0.45, 0.48], look: 'seat', facing: 0 })),
    { id: 'captain', name: "Captain's chair", kind: 'seat', box: box(-0.29, 0.29, D1, D1 + 0.55, -17.75, -17.17), look: 'seat', facing: 0 }, { id: 'table', name: 'Command table', kind: 'control', box: box(-0.7, 0.7, D1, D1 + 0.95, -15.7, -13.3), look: 'table', screen: 'map' },
    ...desk('radio', 'Radio and satellite', -1, -10.6, 'radio'), ...desk('damage', 'Damage control', 1, -10.6, 'damage'),
    // Crew
    ...both((s) => [...bunks('d2.torpedo', s, D2, 3.65, -50.6, 5), ...bunks('d2.torpedo.in', s, D2, 1.15, -48.5, 4), ...bunks('d3.command', s, D3, 3.85, -23.2, 7), ...bunks('d3.command.in', s, D3, 1.75, -21, 5)]),
    { id: 'officers', name: "Officers' cabins", kind: 'crew', box: box(-2.6, -1.05, D1, D1 + 1.95, -49.2, -41) }, { id: 'stores', name: 'Dry stores', kind: 'crew', box: box(1.05, 2.6, D1, D1 + 1.95, -49.2, -38.8) },
    ...along(-22.4, 2.4, 3).map((z, i) => ({ id: `mess.${i}`, name: 'Mess table and benches', kind: 'crew', box: box(-4.9, -1.5, D2, D2 + 0.76, z, z + 1.7), look: 'mess' })), { id: 'galley', name: 'Galley and sick bay', kind: 'crew', box: box(1.35, 5, D2, D2 + 2.05, -23.4, -15.6) }, { id: 'wardroom', name: "Officers' mess", kind: 'crew', box: box(-4.9, -2.35, D2, D2 + 0.76, -14.3, -11.5), look: 'mess' }, { id: 'cabins', name: 'Cabins', kind: 'crew', box: box(1.35, 5, D2, D2 + 2.05, -14.4, -8) },
    ...both((s) => ({ id: `cabinets.${side(s)}`, name: 'Weapon control cabinets', kind: 'control', box: mirror(s, 4.45, 5.2, D2, D2 + 1.5, -36.6, -26.4) })), ...both((s) => ({ id: `lockers.${side(s)}`, name: 'Emergency lockers: breathing air, suits, foam', kind: 'safety', box: mirror(s, 4.5, 5.25, D2, D2 + 1.3, -4.5, 5) })),
    { id: 'spares', name: 'Spares and test gear', kind: 'crew', box: box(-5.25, -4.5, D2, D2 + 1.3, 6.5, 17) }, { id: 'modules', name: 'Free place for later equipment', kind: 'free', box: box(4.4, 5.25, D2, D2 + 1.3, 6.5, 17) },
    // Power and machinery
    { id: 'battery', name: 'Main battery', kind: 'power', box: box(-3.2, 3.2, -4.4, -2.75, -22.4, -9) }, { id: 'pumps', name: 'Trim pumps and air bottles', kind: 'machine', box: box(-4.6, -1.7, D3, D3 + 1.5, -36.4, -27) },
    { id: 'reactor', name: 'Reactor', kind: 'power', tube: [[0, -4.7, 22.4], [0, 2.1, 22.4], 1.8] }, ...both((s) => ({ id: `steam.${side(s)}`, name: 'Steam generator', kind: 'power', tube: [[s * 2.7, -4.0, 25.9], [s * 2.7, 1.9, 25.9], 1.05] })),
    ...both((s) => ({ id: `shield.${side(s)}`, name: 'Shielded passage over the reactor', kind: 'shield', box: mirror(s, 0.68, 0.98, D1, D1 + 2.15, 18.6, 27.9) })), { id: 'shield.floor', name: 'Shield under the passage', kind: 'shield', box: box(-0.98, 0.98, 2.3, 2.6, 18.6, 27.9) },
    { id: 'workshop', name: 'Workshop and air plant', kind: 'machine', box: box(-5, -1.9, D2, D2 + 1.5, 31, 33.9) }, { id: 'switches.aux', name: 'Switchboards', kind: 'power', box: box(2.1, 4.6, D2, D2 + 1.95, 29.2, 33.6) },
    { id: 'motor', name: 'Emergency motor and pumps', kind: 'power', box: box(-4.25, -1.65, D3, D3 + 1.6, 29.6, 36.9) }, { id: 'diesel', name: 'Emergency diesel', kind: 'power', box: box(1.35, 4.25, D3, D3 + 1.8, 29.4, 36.9) },
    ...both((s) => [{ id: `turbine.${side(s)}`, name: 'Turbine', kind: 'drive', tube: [[s * 2.12, 0.3, 41], [s * 2.12, 0.3, 46.3], 0.9] }, { id: `condenser.${side(s)}`, name: 'Condenser', kind: 'drive', tube: [[s * 1.95, -2.4, 41], [s * 1.95, -2.4, 46.4], 1.0] }, { id: `generator.${side(s)}`, name: 'Generator', kind: 'power', tube: [[s * 2.75, -0.9, 47.3], [s * 2.75, -0.9, 49.8], 0.6] }]),
    { id: 'gear', name: 'Gearbox', kind: 'drive', box: box(-1.8, 1.8, -1.7, 1.5, 46.9, 49.4) }, { id: 'shaft', name: 'Shaft', kind: 'drive', tube: [[0, 0, 49.4], [0, 0, 63.8], 0.22] }, { id: 'switches', name: 'Engine control and switchboards', kind: 'power', box: box(1.6, 3.6, D2, D2 + 1.95, 39.3, 40.7) },
  ],
  // Where people work. facing: 0 looks to the bow, a quarter turn more is starboard. eye: 'sit' or 'stand'
  posts: [
    { id: 'table', name: 'Command table', at: [0, D1, -12.95], facing: 0, orders: ['map', 'plan'], pose: 'stand', use: 'table' }, { id: 'helm', name: 'Helm', at: [-0.52, D1, -21.15], facing: 0, orders: ['steer', 'depth'], pose: 'sit', use: 'helm' }, { id: 'depth', name: 'Second helm seat', at: [0.52, D1, -21.15], facing: 0, orders: [], pose: 'sit', use: 'helm' },
    ...WATCH.map(([id, name], i) => ({ id, name, at: [-2.26, D1, DESKS[i]], facing: -Math.PI / 2, orders: ['ping', 'array'], pose: 'sit', use: `desk.${id}` })), ...ARMS.map(([id, name], i) => ({ id, name, at: [2.26, D1, DESKS[i]], facing: Math.PI / 2, orders: ['fire'], pose: 'sit', use: `desk.${id}` })),
    { id: 'captain', name: 'Captain', at: [0, D1, -17.46], facing: 0, orders: [], pose: 'sit', use: 'captain' }, { id: 'radio', name: 'Radio', at: [-2.26, D1, -10.6], facing: -Math.PI / 2, orders: ['buoy'], pose: 'sit', use: 'desk.radio' }, { id: 'damage', name: 'Damage control', at: [2.26, D1, -10.6], facing: Math.PI / 2, orders: ['repair'], pose: 'sit', use: 'desk.damage' },
  ],
};
