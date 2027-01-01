// The new multipurpose submarine, being built (Layout 2 was chosen on 31 December 2026). It stands on the second grey layout (closer.js), which stays as it is for
// comparison. Here are the changes made since; register.js adds to every piece what it does, what it needs, how it breaks and how it moves. NOT in the public game.
import closer from './closer.js';
import { box, mirror, both, along, side, DECK } from './proposed.js';
import { LIVING, REPLACED } from './living.js'; // the living quarters, as rooms one can walk into

const [D1, D2] = DECK, SHIFT = 0.09; // the desks of the control room stand this much further out than in the grey layout, which gives the ways beside the table nine tenths of a metre
const inControl = (p) => p.box && p.box[2] < -12.9 && p.box[2] > -21.6 && /^(desk|screen|seat)\.(?!helm)/.test(p.id), out = (b) => [b[0] + Math.sign(b[0]) * SHIFT, ...b.slice(1)];
const NEARER = 0.34, toHelm = (b) => [b[0], b[1], b[2] - NEARER, ...b.slice(3)]; // the two pilots sit closer to the helm than in the grey layout, where its sticks were out of reach
const TABLE = { id: 'table', name: 'Tactical table', kind: 'control', box: box(-0.575, 0.575, D1, D1 + 0.95, -18.1, -15.9), look: 'table', screen: 'map' };

export default {
  ...closer, id: 'next', sail: { from: -22, to: -9.2, wide: 1.6, top: 13.6 }, name: 'New multipurpose submarine (in development)',
  parts: [
    ...closer.parts.filter((p) => !/^(table|clothes|shaft)/.test(p.id) && !REPLACED.test(p.id)).map((p) => (/^seat\.helm/.test(p.id) ? { ...p, box: toHelm(p.box) } : inControl(p) ? { ...p, box: out(p.box) } : /^racks\.(?!radio)/.test(p.id) ? { ...p, box: [Math.sign(p.box[0]) * 3.645, D1 + 0.46, p.box[2], 0.59, 0.92, p.box[5]] } : p)), TABLE, ...closer.parts.filter((p) => p.id === 'shaft'),
    // What the grey layouts did not have a place for yet
    { id: 'winch', name: 'Winch of the towed sonar', kind: 'sensor', box: box(0.5, 2.0, 2.3, 3.9, 50.2, 51.9) }, { id: 'array.tube', name: 'Tube of the towed sonar', kind: 'sensor', tube: [[2.0, 3.1, 51.9], [7.75, 0, 58.6], 0.16] },
    ...both((s) => ({ id: `rams.${side(s)}`, name: s < 0 ? 'Hydraulic rams of the rudders' : 'Hydraulic rams of the stern planes', kind: 'drive', box: mirror(s, 0.55, 1.6, -0.6, 0.5, 51.9, 53.7) })),
    ...both((s) => ({ id: `rams.bow.${side(s)}`, name: 'Ram and folding gear of a bow plane', kind: 'drive', box: mirror(s, 5.0, 5.5, 1.95, 2.45, -44.2, -42.2) })),
    { id: 'blow', name: 'High-pressure air for the ballast tanks', kind: 'machine', solid: true, tube: [[-3.9, -2.95, -35.6], [-3.9, -2.95, -27.4], 0.4] }, { id: 'hydraulics', name: 'Hydraulic plant', kind: 'machine', box: box(0.3, 3.2, -4.2, -2.75, -36, -32) },
    { id: 'tubes.panel', name: 'Panel of the torpedo tubes', kind: 'control', solid: true, box: box(-0.49, 0.49, -2.2, -0.7, -51.33, -50.78) },
    ...both((s) => ({ id: `gear.torpedo.${side(s)}`, name: s < 0 ? 'Bench and test set for the torpedoes' : 'Lockers with the gear to handle torpedoes', kind: 'stores', solid: true, box: mirror(s, 1.4, 4.4, -2.2, s < 0 ? -0.65 : -0.5, -38.62, -38.07) })),
    { id: 'chillers', name: 'Cooling for the electronics', kind: 'machine', box: box(0.3, 3.2, -4.2, -2.75, -31, -27) },
    ...both((s) => ({ id: `uav.${side(s)}`, name: 'Kept free: canister for a small flying drone', kind: 'free', tube: [[s * 0.32, 10.2, -20.7], [s * 0.32, 13.2, -20.7], 0.22] })),
    ...LIVING,
  ].map((p) => (p.id === 'seascan' ? { ...p, tube: [p.tube[0], [2.9, -1.4, -26.5], p.tube[2]] } : p)), // the door of the drone's tube keeps clear of the last cruise missile tube, so that there is a way past it
  masts: [{ id: 'scope.0', name: 'Attack periscope mast (camera)', at: [0, -17], r: 0.16 }, { id: 'scope.1', name: 'Search periscope mast (camera, satellite)', at: [0, -15.9], r: 0.2 }, { id: 'radar', name: 'Radar and warning receiver mast', at: [0, -14.75], r: 0.17 }, { id: 'radio', name: 'Radio mast', at: [0, -13.7], r: 0.15 }, { id: 'snorkel', name: 'Air mast', at: [0, -12.55], r: 0.3 }],
  posts: [...closer.posts.map((p) => { const d = p.at[0] && !/helm|depth|radio/.test(p.id); return { ...p, at: p.id === 'table' ? [0, D1, -15.45] : /helm|depth/.test(p.id) ? toHelm(p.at) : d ? [p.at[0] + Math.sign(p.at[0]) * SHIFT, ...p.at.slice(1)] : p.at }; }),
    { id: 'engine', name: 'Engine control, with the second helm', at: [1.1, D2, 40], facing: Math.PI / 2, orders: ['steer', 'depth', 'engine'], pose: 'stand', use: 'switches' }],
  along,
};
