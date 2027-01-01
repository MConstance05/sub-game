// The aircraft carrier as everyone has to agree on it: how large it is, where everything on its deck is, and which parts can be hurt. The rules, the
// computer that commands it and the model all read this file, so change a place here and nowhere else. It holds no rules of its own.
// Metres in the ship's own directions, as for the destroyer: x to starboard, y up from the waterline, z from the bow (-) to the stern (+), and the
// middle of the ship at 0. A heading on deck is in radians: 0 looks at the bow, plus turns to starboard.
export const DECK = 19, HANGAR = 8.6; // height of the flight deck, and of the hangar floor, where an elevator stops when it is down
export const STAND = { jet: 2, heli: 1.8 }; // how high the middle of an aircraft is above the deck it stands on
export const SIZE = { length: 333, beam: 41, wide: 78, draught: 12, top: 63 }; // beam: of the hull at the waterline; wide: of the flight deck; top: of the mast

// The edge of the flight deck, going round from the port side of the bow by way of the port side, the stern and the starboard side
export const EDGE = [[-13.3, -164], [-17, -86], [-40, -55], [-37.3, -21], [-34.6, -13], [-34.6, 57], [-37.6, 64], [-37.6, 131], [-31.4, 139], [-17, 139], [-17, 165.5], [20.8, 165.5], [20.8, 152], [34.4, 152], [34.4, -69], [18.6, -89], [13.8, -164]];
// Half the width of the hull below the deck, along the waterline and just under the deck: [z, waterline, under the deck]
export const HULL = [[-160, 0, 9], [-140, 5, 13], [-115, 11, 17], [-80, 17, 24], [-45, 20.5, 31], [120, 20.5, 31], [145, 18, 24], [160, 14, 19]];
export const ISLAND = { x: [14, 33.5], z: [77.5, 102], y: [DECK, 45] }; // the mast stands on it, up to SIZE.top

// The landing strip leans to port. `from` is where it begins at the stern, `to` its far end; wires: metres from the beginning
export const STRIP = { from: [5.9, 163.3], to: [-28.2, -69], wide: 24, hdg: -0.1457, touch: 56, wires: [50, 62, 74], stop: 150, slope: 0.061 };
export const stripAt = (s) => [STRIP.from[0] + Math.sin(STRIP.hdg) * s, STRIP.from[1] - Math.cos(STRIP.hdg) * s]; // a place `s` metres along it
// Where the middle of a jet is when it is hooked on, and where it leaves the deck. 1 and 2 are at the bow, 3 and 4 cross the landing strip
export const CATS = [
  { name: 'cat1', from: [16.6, -54], to: [9.3, -160], jbd: [18, -35.5] },
  { name: 'cat2', from: [-4.4, -52], to: [-6, -160], jbd: [-3.2, -34.5] },
  { name: 'cat3', from: [-19.5, 38], to: [-27, -68], jbd: [-18.9, 56], strip: true },
  { name: 'cat4', from: [-30.9, 55], to: [-30, -52], jbd: [-30.9, 73.8], strip: true },
].map((c) => ({ ...c, hdg: Math.atan2(c.to[0] - c.from[0], c.from[1] - c.to[1]) }));
export const ELEVATORS = [{ name: 'elev1', x: 26.5, z: -12.7, w: 15.8, l: 25 }, { name: 'elev2', x: 26.5, z: 62.7, w: 15.8, l: 25 }, { name: 'elev3', x: -24.2, z: 151, w: 14.4, l: 23 }]; // the middle of each, across and along
// Where the middle of an aircraft is that rides on each. A jet is 19 m long and the platforms at the side are 15.8 m across, so its nose stays just clear of the edge of the deck, all its wheels
// are on the platform, and its tail stands out over the sea, as on the real ones
export const RIDE = [{ x: 28.7, z: -12.5, h: -Math.PI / 2 }, { x: 28.7, z: 63, h: -Math.PI / 2 }, { x: -22.9, z: 150, h: Math.PI / 2 }];

// Places where aircraft of the air wing stand. The jets stand with their tails out over the sea, so that a tug at their nose is clear of the wings of those that roll by. An aircraft holds its spot while it is away, so two never come back to the same one
export const SPOTS = [
  ['j1', 'jet', 27, 43.5, -1.571], ['j2', 'jet', 27, 29.5, -1.571], ['j3', 'jet', 27, 15.5, -1.571], ['j4', 'jet', 27, 1.5, -1.571], ['j5', 'jet', 27, -12.5, -1.571],
  ['j6', 'jet', 27, 112, -1.571], ['j7', 'jet', 27, 126, -1.571], ['j8', 'jet', 27, 140, -1.571],
  ['h1', 'heli', -30.5, 63.6, 0], ['h2', 'heli', -30, 85.7, 0], ['h3', 'heli', -29.5, 107.4, 0], ['h4', 'heli', 24.4, 63, -1.571],
].map(([name, kind, x, z, h]) => ({ name, kind, x, z, h }));
// Aircraft that only stand there, with wings or rotor folded: a jet is then 8.6 m wide. They can be wrecked, but they never fly. `not`: gone while the air wing needs that place, as the second catapult or a spot does
export const PARKED = [
  ...[[-6.47, -64.91, 2.52], [-8.48, -81.12, 2.35], [-10.44, -96, 2.2], [-11, -111.55, 2.41], [-11.49, -126.98, 2.21], [-10.41, -142.5, 2.39]].map(([x, z, h]) => ({ kind: 'jet', x, z, h, not: 'cat2' })), // pushed there by hand, so no two stand quite alike
  { kind: 'jet', x: 26.6, z: 111.6, h: -1.5, not: 'j6' }, { kind: 'jet', x: 25.8, z: 126.3, h: -1.64, not: 'j7' }, { kind: 'jet', x: 26.7, z: 139.6, h: -1.46, not: 'j8' },
  { kind: 'heli', x: -32.2, z: 123.9, h: 1.51 }, { kind: 'heli', x: -32.2, z: 130.8, h: 1.63 },
];
// Taxiways: crossings and the ways between them. `strip`: only while nobody is landing
export const LANES = {
  at: { aft: [7.4, 118], isle: [6, 90], a: [8.4, 50], b: [6, 31], c: [5.4, 12], d: [5.4, -8], e: [5.4, -22], q1: [17.6, -40], q2: [-3, -38], off: [-15.8, 15] }, // off: where a jet that has landed turns off the strip; q1, q2: behind the catapults
  ways: [['aft', 'isle', 'strip'], ['isle', 'a', 'strip'], ['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e'], ['e', 'q1'], ['d', 'q2'], ['off', 'c'], ['off', 'd']],
  spots: { j1: 'a', j2: 'b', j3: 'c', j4: 'c', j5: 'd', j6: 'aft', j7: 'aft', j8: 'aft' },
};

// What can be hurt by itself (shipparts.js): its middle and half its size. The model has a part of the same name wherever it moves or can be torn off
export const PARTS = [
  ['bridge', 23.5, 33, 88, 8, 7, 9], ['radar', 23.5, 52, 90, 9, 11, 6], ['radar1', 18, 49, 89.8, 1.8, 0.9, 1.2], ['radar2', 29.2, 49.2, 89.8, 1.2, 1, 1.7], ['radar3', 20.6, 47.7, 85.7, 2, 2.4, 1.6], // the mast, and the three antennas that turn on it
  ['dome1', 29.2, 26.8, 102.5, 1.7, 2.9, 2.5], ['dome2', 23.6, 28.7, 102.7, 1.4, 2.7, 2.4], ['dome3', 33.2, 32, 101.5, 1.7, 2.6, 2.1], // satellite domes behind the island
  ['deck1', 0, DECK, -112, 15, 1.5, 48], ['deck2', 8, DECK, -12, 26, 1.5, 48], ['deck3', -14, DECK, 85, 16, 1.5, 48], // bow, middle, landing area
  ['cat1', 13, DECK, -107, 2.5, 1.5, 50], ['cat2', -5, DECK, -106, 2.5, 1.5, 50], ['cat3', -23, DECK, -15, 2.5, 1.5, 50], ['cat4', -30.5, DECK, 2, 2.5, 1.5, 50],
  ['wires', -0.5, DECK - 1, 102, 13, 2, 14], ['lights', -39.5, DECK, 88, 2, 2, 4], // the wires that stop a jet, and the lights that guide it down
  ['elev1', 26.5, DECK - 1, -12.7, 8, 2, 12], ['elev2', 26.5, DECK - 1, 62.7, 8, 2, 12], ['elev3', -24.2, DECK - 1, 151, 7, 2, 11], ['hangar', 0, 12, 20, 17, 4, 95],
  ['ciws1', 25.5, 15.5, -97, 1.5, 2.5, 1.5], ['ciws2', -38.5, 16.5, 11, 1.5, 2.5, 1.5], ['ciws3', 9, 12.5, 166, 1.5, 2.5, 1.5], // guns
  ['ram1', 24, 15, -103, 1.5, 2, 1.5], ['ram2', 18, 14.5, 167.5, 1.5, 2, 1.5], ['essm1', -20.5, 15.5, -100, 2, 2, 2], ['essm2', 28, 14, 157, 2, 2, 2], // short-range and medium-range missiles
  ['magazine', 0, -5, -72, 9, 4, 13], ['engine1', 0, -4, -20, 12, 5, 16], ['engine2', 0, -4, 50, 12, 5, 16], ['screws', 0, -7, 138, 13, 4, 10], ['rudders', 0, -7, 155, 9, 4, 5],
];
// Several of a kind that do one job together, each hurt by itself: the job goes as well as they do on average, and never better than what they stand on, if that has the same name
export const SETS = { radar: ['radar1', 'radar2', 'radar3'], comms: ['dome1', 'dome2', 'dome3'] }, ON = { radar1: 'radar', radar2: 'radar', radar3: 'radar' }; // ON: what falls with what
// What can be torn off: number in the model (`_piece`, 1 to 30), where, how near a hole has to come, and the part with which it goes. The model thread fills this in
export const PIECES = [[1, 23.5, 52, 90, 0, 'radar'], [2, 29.2, 26.8, 102.5, 0, 'dome1'], [14, 23.6, 28.7, 102.7, 0, 'dome2'], [15, 33.2, 32, 101.5, 0, 'dome3'], [3, 25.5, 15.5, -97, 0, 'ciws1'], [4, -38.5, 16.5, 11, 0, 'ciws2'], [5, 9, 12.5, 166, 0, 'ciws3'], [6, 24, 15, -103, 0, 'ram1'], [7, 18, 14.5, 167.5, 0, 'ram2'], [8, -20.5, 15.5, -100, 0, 'essm1'], [9, 28, 14, 157, 0, 'essm2'], [10, -39.5, DECK, 88, 0, 'lights'], [11, 26.5, DECK - 1, -12.7, 0, 'elev1'], [12, 26.5, DECK - 1, 62.7, 0, 'elev2'], [13, -24.2, DECK - 1, 151, 0, 'elev3']];
export const WING = { jets: 3, helis: 2, most: { jets: 12, helis: 6 } }; // the air wing that can fly, and the largest a host can choose. More than there are spots wait in the hangar

// ---- its shape -----------------------------------------------------------------
export function onDeck(x, z) { // is there deck under this place?
  let inside = false; for (let i = 0, j = EDGE.length - 1; i < EDGE.length; j = i++) { const p = EDGE[i], q = EDGE[j], a = p[0], b = p[1], c = q[0], d = q[1]; if ((b > z) !== (d > z) && x < ((c - a) * (z - b)) / (d - b) + a) inside = !inside; }
  return inside;
}
// Half the width of the hull at a height, below the deck
export function halfWide(z, y) {
  if (z < HULL[0][0] - 4 || z > HULL.at(-1)[0] + 5) return 0;
  let i = 0; while (i < HULL.length - 2 && HULL[i + 1][0] < z) i++;
  const [a, l, u] = HULL[i], [b, m, v] = HULL[i + 1], t = Math.min(1, Math.max(0, (z - a) / (b - a))), low = l + (m - l) * t, high = u + (v - u) * t;
  return y <= 0 ? low * (y < -9 ? 0.8 : 1) : low + (high - low) * Math.min(1, y / DECK) ** 1.6;
}
// Whether a place is inside the ship, `extra` metres of room round it included
export function inCarrier(l, extra = 0) {
  if (l.y < -SIZE.draught - extra || l.y > SIZE.top || Math.abs(l.z) > SIZE.length / 2 + extra) return false;
  if (l.y > DECK + 0.5 + extra) { const I = ISLAND, slim = l.y > I.y[1] + extra ? 6 : 0; return l.x > I.x[0] + slim - extra && l.x < I.x[1] - slim + extra && l.z > I.z[0] + slim - extra && l.z < I.z[1] - slim + extra; }
  if (l.y > DECK - 4 && onDeck(l.x, l.z)) return true;
  const w = halfWide(l.z, l.y); return w > 0 && Math.abs(l.x) < w + extra;
}
// The way from one crossing to another, as a list of places, or null while the strip is in use and there is no other way
export function wayOver(from, to, strip = true) {
  const { at, ways } = LANES, came = new Map([[from, null]]), queue = [from];
  while (queue.length) { const n = queue.shift(); if (n === to) break; for (const [a, b, s] of ways) { const o = a === n ? b : b === n ? a : null; if (o && !came.has(o) && (strip || !s)) { came.set(o, n); queue.push(o); } } }
  if (!came.has(to)) return null; const out = []; for (let n = to; n; n = came.get(n)) out.unshift(at[n]); return out;
}
// Where aircraft stand below: x, z, heading. The model leaves these places free (JETS and HELIS in hangar.py). The first are the ones that the doors show
export const BAYS = {
  jet: [62.7, -12.7, 52.6, -2.8, 72.8, -22.6, 82.7, 42.4, 32.2, 92.8, 103, 7.4].map((z) => [-7.2, z, Math.PI / 2]),
  heli: [[-8.5, 133.5, Math.PI / 2], ...[118, 106.5, 95, 38.5, 27, -38].map((z) => [9.5, z, 0])], // the first two are the ones a full air wing needs, and they leave the aisle between the two elevators at the side free
};
