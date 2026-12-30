// The second half of the description of today's submarine (multipurpose.js): floors, doors, the big things inside and where people work. Only the model viewer and
// the tests read it so far, so none of it is in the public game. Same metres and same rule about names.
import multipurpose from './multipurpose.js';

const pairs = (zs, x, y) => zs.flatMap((z) => [[-x, y, z], [x, y, z]]), along = (from, step, n) => Array.from({ length: n }, (_, i) => from + step * i), sides = (f) => [-1, 1].flatMap(f);
const LOW = -1.7, HIGH = 1.75; // the two decks

export default {
  ...multipurpose,
  // Floors, by the height one stands at. Only two rooms have whole ones, the silos have walkways. x: from and to on each side, without it the whole width
  floors: [
    ...['low', 'high'].flatMap((id, i) => { const y = [LOW, HIGH][i]; return [{ id: `${id}.torpedo`, y, from: -43.3, to: -37.1 }, { id: `${id}.command`, y, from: -23.3, to: -6.2 }, { id: `${id}.silos`, y, from: -5.8, to: 17.4, x: [2.75, 4.45] }]; }),
    { id: 'low.cruise', y: LOW - 1.65, from: -36.7, to: -23.7 }, { id: 'low.engine', y: LOW * 0.62, from: 28.5, to: 41.3, x: [1.9, 2.7] },
  ],
  // Round doors in the bulkheads. There are no ladders: nobody ever had to walk through this boat
  doors: ['torpedo-cruise', 'cruise-command', 'command-silos', 'silos-reactor', 'reactor-engine'].map((id, i) => ({ id, kind: 'round', at: [0.9, LOW + 1.15, [-36.9, -23.5, -6, 17.6, 28.2][i]], wide: 1.5, high: 1.5 })),

  // The big things inside, as plain solids (shape.js), where interior.js draws them. `for`: the place whose weapon lies in it
  parts: [
    { id: 'sonar', name: 'Bow sonar', kind: 'sensor', ball: [[0, -0.3, -47.2], 2.75] },
    ...[[-1, 0], [1, 1], [-1, 2], [1, 3]].map(([s, n]) => { const [x, y] = n < 2 ? [5.285, 0.37] : [5.107, -1.407], u = [s * 0.1898, -0.0179, -0.9817], at = (k) => [s * x + u[0] * k, y + u[1] * k, -45 + u[2] * k]; return { id: `tube.${n}`, name: `Torpedo tube ${n + 1}`, kind: 'weapon', for: `t${n}`, tube: [at(-12.8), at(-3.6), 0.7] }; }),
    ...sides((s) => ({ id: `rack.${s < 0 ? 'port' : 'star'}`, name: 'Torpedo racks', kind: 'stores', box: [s * 1.25, -0.35, -40.5, 2.2, 2.3, 5] })),
    ...pairs(along(-35.3, 1.62, 6), 0.982, 0).map(([x, , z], n) => ({ id: `cruise.${n}`, name: `Cruise tube ${n + 1}`, kind: 'weapon', for: `c${n}`, tube: [[x, -2.95, z], [x, 4.7, z], 0.71] })),
    ...pairs(along(-31.9, 1.8, 4), 1, 0).map(([s, , z], n) => ({ id: `sam.${n}`, name: `Surface-to-air tube ${n + 1}`, kind: 'weapon', for: `s${n}`, tube: [[s * (3.966 - 0.342 * 3.6), 3.966 - 0.9397 * 3.6, z], [s * (3.966 - 0.342 * 0.75), 3.966 - 0.9397 * 0.75, z], 0.3] })),
    { id: 'seascan', name: 'SeaScan tube', kind: 'weapon', for: 'p0', tube: [[5.434 - 0.301 * 12.8, -1.355 + 0.07 * 12.8, -33.4 + 0.9511 * 12.8], [5.434 - 0.301 * 3.4, -1.355 + 0.07 * 3.4, -33.4 + 0.9511 * 3.4], 0.82] },
    ...sides((s) => ({ id: `desks.${s < 0 ? 'port' : 'star'}`, name: 'Control desks', kind: 'control', box: [s * 3.2, HIGH + 0.9, -16.3, 0.85, 1.8, 13.3] })), { id: 'table', name: 'Map table', kind: 'control', box: [0, HIGH + 0.5, -18.6, 1.7, 0.95, 2.4] },
    ...[-15.6, -13.6].map((z, n) => ({ id: `scope.${n}`, name: 'Periscope', kind: 'sensor', tube: [[0, LOW, z], [0, 4.8, z], 0.34] })), ...sides((s) => ({ id: `bunks.${s < 0 ? 'port' : 'star'}`, name: 'Bunks', kind: 'crew', box: [s * 3.6, LOW + 1.4, s < 0 ? -17.5 : -16.4, 1.1, 2.6, s < 0 ? 11 : 8.8] })),
    { id: 'battery', name: 'Batteries', kind: 'power', box: [0, LOW - 1.15, -14.8, 5.6, 1.2, 15.6] }, { id: 'buoy', name: 'Radio buoy', kind: 'weapon', for: 'b0', tube: [[0, 0.7, -7.75], [0, 5, -7.75], 0.84] },
    ...pairs(along(-3.6, 2.75, 8), 1.5, 0).map(([x, , z], n) => ({ id: `silo.${n}`, name: `Silo ${n + 1}`, kind: 'weapon', for: `n${n}`, tube: [[x, -4.6, z], [x, 4.9, z], 1.1] })),
    ...pairs([19.55, 20.75, 21.95], 0.74, 0).map(([x, , z], n) => ({ id: `anti.${n}`, name: `Anti-missile tube ${n + 1}`, kind: 'weapon', for: `a${n}`, tube: [[x, 1.65, z], [x, 5.2, z], 0.32] })),
    { id: 'launcher', name: 'Launcher and its lift', kind: 'weapon', for: 'r0', box: [0, 3.7, 26.2, 3.5, 3.9, 4] },
    { id: 'reactor', name: 'Reactor', kind: 'power', tube: [[0, -3.58, 21.55], [0, 0.9, 21.55], 1.17] }, ...sides((s) => ({ id: `steam.${s < 0 ? 'port' : 'star'}`, name: 'Steam generator', kind: 'power', tube: [[s * 2.2, -3.4, 24.5], [s * 2.2, 0.9, 24.5], 0.72] })),
    ...sides((s) => ({ id: `turbine.${s < 0 ? 'port' : 'star'}`, name: 'Turbine', kind: 'drive', tube: [[s * 1.08, 0.43, 29.4], [s * 1.08, 0.43, 33.4], 0.8] })), { id: 'gear', name: 'Gearbox', kind: 'drive', box: [0, 0.06, 35.9, 2.7, 1.8, 1.4] },
    ...sides((s) => ({ id: `generator.${s < 0 ? 'port' : 'star'}`, name: 'Generator', kind: 'power', tube: [[s * 1.55, 0.12, 37.1], [s * 1.55, 0.12, 39.4], 0.53] })), { id: 'shaft', name: 'Shaft', kind: 'drive', tube: [[0, 0.05, 36.8], [0, 0.05, 51], 0.36] },
  ],
  // Where the crew works: [x, floor, z] and the way they face. Nobody takes one yet
  posts: [{ id: 'table', name: 'Map table', at: [-1.4, HIGH, -18.6], facing: Math.PI / 2, orders: ['map', 'plan'] }, { id: 'sonar', name: 'Sonar', at: [-2.1, HIGH, -20], facing: -Math.PI / 2, orders: ['ping', 'array'] }, { id: 'weapons', name: 'Weapons', at: [2.1, HIGH, -20], facing: Math.PI / 2, orders: ['fire'] }],
};
