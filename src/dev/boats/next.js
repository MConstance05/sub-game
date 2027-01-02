// The new multipurpose submarine, being built (Layout 2 was chosen on 31 December 2026). It stands on the second grey layout (closer.js), which stays as it is for
// comparison. Here are the changes made since; register.js adds to every piece what it does, what it needs, how it breaks and how it moves. NOT in the public game.
import closer from './closer.js';
import { box, mirror, both, along, side, DECK } from './proposed.js';
import { LIVING, REPLACED } from './living.js'; // the living quarters, as rooms one can walk into

const [D1, D2] = DECK, SHIFT = 0.09; // the desks of the control room stand this much further out than in the grey layout, which gives the ways beside the table nine tenths of a metre
const inControl = (p) => p.box && p.box[2] < -12.9 && p.box[2] > -21.6 && /^(desk|screen|seat)\.(?!helm)/.test(p.id), out = (b) => [b[0] + Math.sign(b[0]) * SHIFT, ...b.slice(1)];
const NEARER = 0.34, toHelm = (b) => [b[0], b[1], b[2] - NEARER, ...b.slice(3)]; // the two pilots sit closer to the helm than in the grey layout, where its sticks were out of reach
const TABLE = { id: 'table', name: 'Tactical table', kind: 'control', box: box(-0.575, 0.575, D1, D1 + 0.95, -18.1, -15.9), look: 'table', screen: 'map' };
// The after end (tools/boat/model/aft.py): what the grey layouts left out, and a smaller switchboard, so that one gets past it to the walkway outside the turbine
const AFT = [
  { id: 'pressurizer', name: 'Pressurizer of the reactor', kind: 'power', tube: [[-3.5, -2.4, 20.0], [-3.5, 1.9, 20.0], 0.62] }, ...both((s) => ({ id: `coolant.${side(s)}`, name: 'Main coolant pump', kind: 'power', tube: [[s * 3.55, -3.5, 23.2], [s * 3.55, -0.9, 23.2], 0.5] })),
  { id: 'distiller', name: 'Fresh water plant', kind: 'machine', box: box(-4.9, -2.35, D2, D2 + 1.7, 28.45, 30.6) }, { id: 'repair.aft', name: 'Damage control lockers, after end', kind: 'safety', box: box(1.3, 3.3, D2, D2 + 1.9, 38.3, 38.9) },
  { id: 'workshop', name: 'Workshop', kind: 'machine', box: box(-5.0, -3.2, D2, D2 + 1.5, 31, 33.9) }, { id: 'escape.aft', name: 'Escape suits and breathing air', kind: 'safety', box: box(1.1, 2.7, D1, D1 + 1.5, 28.2, 28.7) }, { id: 'lube', name: 'Lubricating oil: tank, pumps, coolers', kind: 'machine', box: box(-4.5, -3.1, D2, D2 + 1.7, 39.2, 40.3) },
  ...both((s) => ({ id: `feed.${side(s)}`, name: 'Feed and condensate pumps', kind: 'machine', box: mirror(s, 2.55, 3.75, DECK[2], DECK[2] + 1.3, 39.2, 40.2) })), { id: 'compressors', name: 'High-pressure air compressors', kind: 'machine', box: box(-1.6, -0.6, DECK[2], DECK[2] + 1.3, 30.1, 33.5) },
  ...both((s) => ({ id: `flasks.${side(s)}`, name: 'High-pressure air flasks', kind: 'machine', box: mirror(s, 2.75, 3.55, D1, D1 + 0.98, 30.5, 34.0) })), { id: 'coldwater', name: 'Chilled water plants, after end', kind: 'machine', box: box(-1.75, -0.45, D2, D2 + 1.5, 31.2, 36.6) },
  { id: 'spares.aft', name: 'Spare parts', kind: 'stores', box: box(-4.2, -1.9, DECK[2], DECK[2] + 1.75, 38.3, 38.9) },
  { id: 'exhaust', name: 'Exhaust and air pipes of the diesel', kind: 'machine', tube: [[4.45, -0.6, 28.62], [4.45, 2.2, 28.62], 0.24] },
  { id: 'switches', name: 'Engine control and switchboards', kind: 'power', box: box(1.6, 3.6, D2, D2 + 1.95, 39.12, 40.3) },
];
// Deck 1 goes on over the auxiliary machinery, and on deck 2 a walkway leads outside the turbines and round behind the gearbox
const FLOORS = [...closer.floors.filter((f) => f.id !== 'd1.auxiliary'), ...[{ id: 'd1.auxiliary', y: D1, from: 28, to: 39 }, { id: 'd2.engine.side', y: D2, from: 40.9, to: 46.7, x: [3.1, 5.6] }, { id: 'd2.engine.beside', y: D2, from: 46.7, to: 49.9, x: [1.85, 5.6] }, { id: 'd2.engine.aft', y: D2, from: 49.9, to: 50.95 }, { id: 'd2.engine.stern', y: D2, from: 50.95, to: 51.85, x: [1.75, 5.6] }].map((f) => ({ thick: 0.06, beams: 0.3, ...f }))];

// This boat from above for the panel of the hatches (src/ui/deck.js). The hatches there are drawn larger than they are and spread out to be seen and clicked, so the rows set the scale along the boat: KNOTS says which metre
// lies where in the drawing. Across, the hull is as wide as it was for the boat before
const KNOTS = [[-65, 12], [-45, 54], [-41, 64], [-36.7, 68], [-25.95, 146], [-22, 160], [-9.2, 206], [-4.3, 221], [16.7, 382], [31, 392], [65, 496]], onPanel = (z) => { const i = Math.max(1, KNOTS.findIndex((k) => k[0] >= z)), [a, b] = [KNOTS[i - 1], KNOTS[i]]; return b[1] - (b[1] - a[1]) * (b[0] - z) / (b[0] - a[0]); };
const above = ({ hull: { radius: R, nose: N, tail: T }, sail, drive, fins }) => {
  const M = 79, X = 39 / R, n = (v) => +v.toFixed(1), at = (x, z) => `${n(M + x * X)} ${n(onPanel(z))}`, ring = (l) => `M${[...l, ...l.slice().reverse().map(([x, z]) => [-x, z])].map(([x, z]) => at(x, z)).join('L')}Z`, path = (d, c = 'hull') => `<path class="${c}" d="${d}"/>`;
  const wide = (z) => (z < N.from ? R * (1 - ((N.from - z) / N.long) ** N.bend) ** (1 / N.bend) : z > T.from ? R * (1 - T.taper * ((z - T.from) / T.long) ** T.bend) : R), cut = (from, to, k) => Array.from({ length: k + 1 }, (_, i) => from + (to - from) * i / k);
  const [d0, d1] = drive.duct, s = (sail.to - sail.from) / 2, m = (sail.to + sail.from) / 2, blade = sail.wide * 1.1, pairs = (id) => [1, -1].map((q) => { const f = fins.find((e) => e.id === id); return path(`M${f.shape.map(([z, x]) => at(q * Math.max(x, wide(z)), z)).join('L')}`); }).join('');
  return pairs('bow') + pairs('planes') + path(ring([0, 0.15, 0.4, 0.8, 1.3, 2, 3, 4.5, 6.5, 9, 12, 17].map((d) => N.from - N.long + d).concat(cut(T.from, d0, 12)).map((z) => [wide(z), z])))
    + path(ring([[drive.radius * 0.9, d0], [drive.radius, d0 + 0.8], [drive.radius * 0.86, d1 - 0.2]])) + path(ring(cut(0, 1, 14).map((u) => u ** 1.8).map((t) => [blade * 2.6 * Math.sqrt(t) * (1 - t) ** 0.8, m - s + 2 * s * t])))
    + path(`M${at(0, 57)}V${n(onPanel(59.7))}M${M - 17} 434.5H${M + 17}V451.5H${M - 17}Z`, 'fine');
};
const next = {
  ...closer, id: 'next', floats: 4.7, /* metres under the sea its middle lies while it is at the surface: 1.7 m of the round hull and all of the deck stand out, as on the real boats of this kind */ sail: { from: -22, to: -9.2, wide: 1.6, top: 13.6 }, name: 'New multipurpose submarine (in development)',
  // as in src/boats/multipurpose.js. The torpedo tubes come out of the skin a metre ahead of their places, where the bow is thinner
  lies: { tube: 3.5, cruise: 4.2, silo: 0.6, anti: 2.1, sam: 2.1, buoy: 1.9, mine: 0.8 }, drone: { x: 4.25, y: -1.4, z: -31.25, out: 0.277, down: 0 }, thrown: { way: [0.9986, 0.052, 0], deep: 0.6, middle: [0, 6.35, 20.74] }, array: [7.98, 0, 60.2], splay: 0.25,
  // The lining of each kind of tube: its radius, where it begins and how deep it goes, measured from the place along its middle (src/view/silo.js draws it, hull.py leads the opening up to it)
  tubes: { n: { r: 1.05, top: -0.62, deep: 11.6 }, c: { r: 0.58, top: -0.52, deep: 8.3 }, a: { r: 0.34, top: -0.42, deep: 3.42 }, b: { r: 0.35, top: -0.52, deep: 5.4 }, s: { r: 0.3, top: -0.42, deep: 3.6 }, t: { r: 0.42, top: -0.24, deep: 8.2 }, m: { r: 0.3, top: -0.26, deep: 2.1 }, d: { r: 0.14, top: 0.28, deep: 1.2 }, p: { r: 0.56, top: -1.58, deep: 9.9 } },
  // One size for every weapon from its tube to its target, against the size its model is built in. All fit their tubes. Torpedoes: 65 cm across and 9.2 m long, as those in the racks of the torpedo room
  sizes: { torpedo: 0.635, needle: 0.66, nuketorp: 0.55, tomahawk: 0.55, cruise: 0.72, hyper: 0.68, dart: 0.68, drone: 0.97, buoy: 0.73, canister: 1, round: 1 },
  floors: FLOORS,
  parts: [
    ...closer.parts.filter((p) => !/^(table|clothes|shaft|switches$|workshop$)/.test(p.id) && !REPLACED.test(p.id)).map((p) => (/^seat\.helm/.test(p.id) ? { ...p, box: toHelm(p.box) } : inControl(p) ? { ...p, box: out(p.box) } : /^racks\.(?!radio)/.test(p.id) ? { ...p, box: [Math.sign(p.box[0]) * 3.645, D1 + 0.46, p.box[2], 0.59, 0.92, p.box[5]] } : p)), TABLE, ...closer.parts.filter((p) => p.id === 'shaft'),
    // What the grey layouts did not have a place for yet
    { id: 'winch', name: 'Winch of the towed sonar', kind: 'sensor', box: box(0.5, 2.0, 2.3, 3.9, 50.2, 51.9) }, { id: 'array.tube', name: 'Tube of the towed sonar', kind: 'sensor', tube: [[2.0, 3.1, 51.9], [7.75, 0, 58.6], 0.16] },
    ...both((s) => ({ id: `rams.${side(s)}`, name: s < 0 ? 'Hydraulic rams of the rudders' : 'Hydraulic rams of the stern planes', kind: 'drive', box: mirror(s, 0.55, 1.6, -0.6, 0.5, 51.9, 53.7) })),
    ...both((s) => ({ id: `rams.bow.${side(s)}`, name: 'Ram and folding gear of a bow plane', kind: 'drive', box: mirror(s, 5.0, 5.5, 1.95, 2.45, -44.2, -42.2) })),
    { id: 'blow', name: 'High-pressure air for the ballast tanks', kind: 'machine', solid: true, tube: [[-3.9, -2.95, -35.6], [-3.9, -2.95, -27.4], 0.4] }, { id: 'hydraulics', name: 'Hydraulic plant', kind: 'machine', box: box(0.3, 3.2, -4.2, -2.75, -36, -32) },
    { id: 'tubes.panel', name: 'Panel of the torpedo tubes', kind: 'control', solid: true, box: box(-0.49, 0.49, -2.2, -0.7, -51.33, -50.78) },
    ...both((s) => ({ id: `gear.torpedo.${side(s)}`, name: s < 0 ? 'Bench and test set for the torpedoes' : 'Lockers with the gear to handle torpedoes', kind: 'stores', solid: true, box: mirror(s, 1.4, 4.4, -2.2, s < 0 ? -0.65 : -0.5, -38.62, -38.07) })),
    { id: 'chillers', name: 'Cooling for the electronics', kind: 'machine', box: box(0.3, 3.2, -4.2, -2.75, -31, -27) },
    ...AFT,
    ...both((s) => ({ id: `uav.${side(s)}`, name: 'Kept free: canister for a small flying drone', kind: 'free', tube: [[s * 0.32, 10.2, -20.7], [s * 0.32, 13.2, -20.7], 0.22] })),
    ...LIVING,
  ].map((p) => (p.id === 'seascan' ? { ...p, tube: [p.tube[0], [2.9, -1.4, -26.5], p.tube[2]] } : p)), // the door of the drone's tube keeps clear of the last cruise missile tube, so that there is a way past it
  masts: [{ id: 'scope.0', name: 'Attack periscope mast (camera)', at: [0, -17], r: 0.16 }, { id: 'scope.1', name: 'Search periscope mast (camera, satellite)', at: [0, -15.9], r: 0.2 }, { id: 'radar', name: 'Radar and warning receiver mast', at: [0, -14.75], r: 0.17 }, { id: 'radio', name: 'Radio mast', at: [0, -13.7], r: 0.15 }, { id: 'snorkel', name: 'Air mast', at: [0, -12.55], r: 0.3 }],
  posts: [...closer.posts.map((p) => { const d = p.at[0] && !/helm|depth|radio/.test(p.id); return { ...p, at: p.id === 'table' ? [0, D1, -15.45] : /helm|depth/.test(p.id) ? toHelm(p.at) : d ? [p.at[0] + Math.sign(p.at[0]) * SHIFT, ...p.at.slice(1)] : p.at }; }),
    { id: 'engine', name: 'Engine control, with the second helm', at: [1.1, D2, 39.75], facing: Math.PI / 2, orders: ['steer', 'depth', 'engine'], pose: 'stand', use: 'switches' }],
  along,
};
next.above = above(next);
export default next;
