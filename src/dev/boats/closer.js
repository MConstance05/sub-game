// The second layout to compare with the first (proposed.js): the same hull, bulkheads, decks, doors, ladders and weapons, with the rooms between them furnished the
// way real submarines are: desks closer together with screens above one another, small rooms instead of open floor, and what was missing in the first (showers,
// laundry, cold stores, a cabin for the captain beside the control room, a radio room, an air plant). Not approved either. docs/submarine-layout-review.md says why.
import base, { box, mirror, both, along, bunks, side, DECK, WATCH } from './proposed.js';

const [D1, D2, D3] = DECK, DESKS = along(-20.7, 1.7, 5), PORT = [...WATCH, ['chart', 'Navigation']], STAR = [['torpedoes', 'Torpedoes'], ['missiles', 'Missiles'], ['defence', 'Defence'], ['drones', 'SeaScan and decoys'], ['damage', 'Damage control']], SHOWS = { chart: 'tracks' };
// A desk with two rows of screens, one above the other, and its electronics behind it against the hull
const desk = (id, name, s, z) => [
  { id: `desk.${id}`, name, kind: 'control', box: mirror(s, 2.05, 3.25, D1 + 0.72, D1 + 0.98, z - 0.83, z + 0.83), look: 'desk' }, { id: `desk.${id}.body`, name, kind: 'control', box: mirror(s, 2.65, 3.25, D1, D1 + 0.72, z - 0.83, z + 0.83) },
  { id: `screen.${id}.low`, name: `${name}, screens`, kind: 'control', box: mirror(s, 2.5, 2.74, D1 + 1.02, D1 + 1.52, z - 0.8, z + 0.8), look: 'screen', screen: SHOWS[id] ?? id, lean: 0.22 }, { id: `screen.${id}.high`, name: `${name}, upper screens`, kind: 'control', box: mirror(s, 2.2, 2.46, D1 + 1.57, D1 + 1.97, z - 0.8, z + 0.8), look: 'screen', screen: { sonar: 'log', flank: 'sonar', tracks: 'flank', log: 'tracks', chart: 'helm', torpedoes: 'missiles', missiles: 'defence', defence: 'torpedoes', drones: 'tracks', damage: 'helm', radio: 'tracks' }[id], lean: 0.5 },
  { id: `seat.${id}`, name: `${name}, seat`, kind: 'seat', box: mirror(s, 1.38, 1.86, D1, D1 + 0.45, z - 0.24, z + 0.24), look: 'seat', facing: (s * Math.PI) / 2 }, { id: `racks.${id}`, name: 'Electronics behind the desks', kind: 'control', box: mirror(s, 3.32, 3.92, D1, D1 + 0.95, z - 0.8, z + 0.8) },
];
// A small room as a closed block, with the look of its doors on it. Inside it is still to be drawn
const shut = (id, name, kind, y, h, x0, x1, z0, z1, doors = []) => [{ id, name, kind, box: box(x0, x1, y, y + h, z0, z1) }, ...doors.map((z, i) => ({ id: `${id}.door.${i}`, name, kind: 'fitting', solid: false, box: box(x0 > 0 ? x0 - 0.025 : x1, x0 > 0 ? x0 : x1 + 0.025, y + 0.05, y + 1.9, z - 0.33, z + 0.33) }))];
// A light wall along the boat with a way through it from g0 to g1
const wall = (id, y, h, x, z0, z1, g0, g1) => [['a', z0, g0], ['b', g1, z1]].filter(([, a, b]) => b - a > 0.02).map(([k, a, b]) => ({ id: `wall.${id}.${k}`, name: 'Light wall', kind: 'wall', box: box(x - 0.025, x + 0.025, y, y + h, a, b) }));
const gone = /^(desk|screen|seat|bunk\.d2\.torpedo\.in|bunk\.d3)\.|^(helm|captain|table|officers|stores|mess\.\d|galley|wardroom|cabins|workshop)$/;

export default {
  ...base, id: 'proposed-closer', name: 'Proposed multipurpose submarine, closer layout (not approved)',
  doors: base.doors.filter((d) => d.id !== 'control-lobby').concat([['control-lobby', D1, -12.9, 1.1], ['rooms-lobby', D1, -10.2, 1.1], ['mess-cabins', D2, -15.25, 1.1]].map(([id, y, z, wide]) => ({ id, kind: 'opening', at: [0, y, z], wide, sill: 0, top: 2.05 }))),
  walls: [{ id: 'control-lobby', name: 'Wall behind the control room', y: D1, z: -12.9 }, { id: 'rooms-lobby', name: "Wall behind the captain's cabin", y: D1, z: -10.2 }, { id: 'mess-cabins', name: 'Wall behind the mess', y: D2, z: -15.25 }],
  trunks: [...base.trunks, { id: 'loading', name: 'Hatch for loading torpedoes and stores', at: [0, -47], r: 0.5, from: 5.1, to: 6.9 }],
  parts: [
    ...base.parts.filter((p) => !gone.test(p.id)),
    // Deck 1: control room 11 m long instead of 12, then the radio room and the captain's cabin, then the lobby
    ...PORT.flatMap(([id, name], i) => desk(id, name, -1, DESKS[i])), ...STAR.flatMap(([id, name], i) => desk(id, name, 1, DESKS[i])), ...both((s) => ({ id: `plot.${side(s)}`, name: s < 0 ? 'Echo sounder and instruments' : 'Ballast and air valves', kind: 'control', box: mirror(s, 2.3, 2.9, D1, D1 + 1.75, -23.7, -21.65) })),
    { id: 'helm', name: 'Helm and depth', kind: 'control', box: box(-0.95, 0.95, D1, D1 + 1.05, -22.75, -22.05), look: 'helm', screen: 'helm' }, ...both((s) => ({ id: `seat.helm.${side(s)}`, name: 'Helm seat', kind: 'seat', box: [s * 0.48, D1 + 0.225, -21.3, 0.48, 0.45, 0.48], look: 'seat', facing: 0 })),
    { id: 'captain', name: "Captain's chair", kind: 'seat', box: box(-0.29, 0.29, D1, D1 + 0.55, -20.25, -19.67), look: 'seat', facing: 0 }, { id: 'table', name: 'Command table', kind: 'control', box: box(-0.6, 0.6, D1, D1 + 0.95, -18, -15.9), look: 'table', screen: 'map' },
    ...desk('radio', 'Radio and satellite', -1, -11.95), ...wall('radio', D1, 2.2, -0.68, -12.84, -10.26, -11.04, -10.32), ...wall('cabin', D1, 2.2, 0.68, -12.84, -10.26, -11.04, -10.32),
    { id: 'cot', name: "Captain's bunk", kind: 'crew', box: box(2.3, 3.1, D1, D1 + 0.6, -12.75, -10.7) }, { id: 'writing', name: "Captain's desk", kind: 'crew', box: box(0.75, 1.3, D1, D1 + 0.75, -12.8, -11.7) }, { id: 'wardrobe', name: "Captain's lockers", kind: 'crew', box: box(3.15, 3.65, D1, D1 + 1.15, -12.75, -10.4) },
    ...shut('wc.lobby', 'Toilet for the watch', 'crew', D1, 1.75, 1.45, 2.9, -10.1, -8.5, [-9.3]), { id: 'computers', name: 'Sonar and weapon computers', kind: 'control', box: box(-2.95, -2.35, D1, D1 + 1.7, -10.1, -7.8) }, { id: 'fans', name: 'Ventilation fans and filters', kind: 'machine', box: box(1.62, 2.75, D1, D1 + 1.8, -26.9, -25.3) },
    ...shut('office', 'Ship office and laundry', 'crew', D1, 1.95, -2.6, -1.05, -49.2, -41, [-47.5, -44, -42]), ...shut('stores', 'Dry stores', 'crew', D1, 1.95, 1.05, 2.6, -49.2, -38.8, [-46, -41]),
    // Deck 2: mess and galley, then small rooms along a passage of 1.4 m
    ...along(-23.1, 1.9, 4).map((z, i) => ({ id: `mess.${i}`, name: 'Mess table and benches', kind: 'crew', box: box(-4.9, -1.35, D2, D2 + 0.76, z, z + 1.6), look: 'mess' })), ...shut('galley', 'Galley', 'crew', D2, 2.1, 1.35, 4.95, -23.4, -18.5, [-21.2]), ...shut('cold', 'Scullery, cold store and freezer', 'crew', D2, 2.1, 1.35, 4.95, -18.4, -15.4, [-17.4, -16.2]),
    ...wall('wardroom', D2, 2.12, -0.72, -15.18, -11.1, -11.9, -11.18), { id: 'wall.wardroom.end', name: 'Light wall', kind: 'wall', box: box(-4.9, -0.72, D2, D2 + 2.12, -11.08, -11.03) }, { id: 'wardroom', name: "Officers' mess", kind: 'crew', box: box(-4.7, -1.75, D2, D2 + 0.76, -14.7, -12.3), look: 'mess' },
    ...shut('sick', 'Sick bay', 'crew', D2, 2.12, 0.75, 4.9, -15.15, -12.7, [-13.9]), ...shut('cabins', "Officers' cabins, two or three bunks each", 'crew', D2, 2.12, 0.75, 4.9, -12.6, -7.9, [-11.8, -9.9, -8.6]), ...shut('wc.officers', "Officers' toilets and showers", 'crew', D2, 2.12, -4.9, -2.4, -10.95, -7.8, [-10.2]),
    // Deck 3: three rows of bunks on each side, lockers behind them, toilets and showers beside the ladder
    ...both((s) => [...bunks('d3.command', s, D3, 3.12, -23.2, 7), ...bunks('d3.command.in', s, D3, 0.66, -23, 4), ...bunks('d3.command.mid', s, D3, 1.46, -23, 4), { id: `clothes.${side(s)}`, name: 'Clothes lockers', kind: 'crew', box: mirror(s, 3.95, 4.7, D3, D3 + 1.9, -23.2, -8.9) }]),
    ...shut('wc.port', 'Toilets', 'crew', D3, 2.1, -2.2, -0.75, -14, -10.1, [-13.3, -12, -10.8]), ...shut('wc.star', 'Showers and washing machines', 'crew', D3, 2.1, 0.75, 2.2, -14, -10.1, [-13.3, -12, -10.8]),
    // Along the silos and aft
    { id: 'air', name: 'Air plant: scrubbers, burners, oxygen makers', kind: 'machine', box: box(4.2, 4.85, D3, D3 + 1.7, 6.5, 17) }, { id: 'food', name: 'Food for the voyage', kind: 'crew', box: box(-4.85, -4.2, D3, D3 + 1.7, -4.5, 17) }, { id: 'repair', name: 'Damage control: shores, plugs, pumps, hoses', kind: 'safety', box: box(4.2, 4.85, D3, D3 + 1.7, -4.5, 5) },
    { id: 'workshop', name: 'Workshop', kind: 'machine', box: box(-5, -1.9, D2, D2 + 1.5, 31, 33.9) }, { id: 'mission', name: 'Kept free: kit of a special team, spare bunks', kind: 'free', box: box(0.95, 2.6, D2, D2 + 1.9, -48.5, -41) },
  ],
  posts: [
    { id: 'table', name: 'Command table', at: [0, D1, -15.5], facing: 0, orders: ['map', 'plan'], pose: 'stand', use: 'table' }, { id: 'helm', name: 'Helm', at: [-0.48, D1, -21.3], facing: 0, orders: ['steer', 'depth'], pose: 'sit', use: 'helm' }, { id: 'depth', name: 'Second helm seat', at: [0.48, D1, -21.3], facing: 0, orders: [], pose: 'sit', use: 'helm' },
    ...PORT.map(([id, name], i) => ({ id, name, at: [-1.62, D1, DESKS[i]], facing: -Math.PI / 2, orders: id === 'chart' ? ['map'] : ['ping', 'array'], pose: 'sit', use: `desk.${id}` })), ...STAR.map(([id, name], i) => ({ id, name, at: [1.62, D1, DESKS[i]], facing: Math.PI / 2, orders: id === 'damage' ? ['repair'] : ['fire'], pose: 'sit', use: `desk.${id}` })),
    { id: 'captain', name: 'Captain', at: [0, D1, -19.96], facing: 0, orders: [], pose: 'sit', use: 'captain' }, { id: 'radio', name: 'Radio', at: [-1.62, D1, -11.95], facing: -Math.PI / 2, orders: ['buoy'], pose: 'sit', use: 'desk.radio' },
  ],
};
