// The library of things to measure. Each one is the same every time: same ships, same shots, same camera, same random numbers.
//
//   id, group, title     group: what `npm run perf -- render --group <group>` picks
//   kind                 'usual'  what a player sees much of the time
//                        'heavy'  the worst that a real match can bring
//                        'stress' more than the game allows, to see where the limits are. Never judge the game by it
//   when                 the kinds of work it belongs to (perf plan): model effect light water ship crew map people gameplay menu
//   fight                one of the fights in src/bench.js (leave out for the usual one)      match: one of lib/matches.mjs
//   from, to             the seconds of it that are measured. Everything before is run without drawing
//   still                a calm sea with nothing in it: { depth } metres, or 'floor'          put: [[what, how many, { near, gap, y, x, row }]] ships and weapons put into it
//   view                 { yaw, pitch, dist, side, spin } round the submarine. near, far, speed: rides towards it and back
//   camera               { from, fromEnd, to, toEnd, fov } in the directions of the aircraft carrier
//   clock                seconds of the day of the game: none for midday, 50 sunset, 220 night, 610 sunrise
//   people               { kind, n, act } people by themselves (src/dev/perf.js)      dev: only in a build for developers      optional: left out in versions that don't have it
//   quick                belongs to the short check        long: a whole fight, only in the full suite
//
// A new one is a new line here. For a battle of its own, add a match to lib/matches.mjs; the game itself needs no change.
const S = (id, group, kind, title, o) => ({ id, group, kind, title, when: [], ...o });
const NIGHT = 220, SUNSET = 50, SUNRISE = 610;

const RIDE = { from: [0, 41.7, 2], fromEnd: [0, 42.5, 70], to: [0, 41, -3] }; // through all levels of detail
const CLOSE = { from: [0, 41.6, 1.7], to: [0, 41.3, 0] };
const people = (n, kind, how, title, o = {}, view = {}, word = '') => S(`${kind}-${n}${word && `-${word}`}`, 'people', how, title, { still: { depth: 4 }, people: { kind, n, ...o }, camera: { from: [0, 41.7, 4], to: [0, 41, -8], ...view }, to: 8, dev: true, ...(kind !== 'crew' && { optional: true }), when: ['people'] });

export const SCENARIOS = [
  S('menu', 'menu', 'usual', 'Main menu, waiting', { menu: 'menu', to: 10, when: ['menu', 'water'], quick: true }),
  S('guide', 'menu', 'usual', 'Guide, going from one large model to the next', { menu: 'guide', models: ['sub', 'carrier', 'destroyer', 'cargo', 'jet', 'heli', 'orbital', 'slbm'], each: 1.5, to: 12, when: ['menu', 'model', 'ship'] }),

  S('usual', 'battle', 'usual', 'The usual scripted battle, all of it', { to: 134, when: ['gameplay', 'effect'], long: true }),
  S('typical', 'battle', 'usual', 'A standard match, part of it', { match: 'typical', from: 5, to: 25, view: { yaw: 0.6, spin: 0.05, dist: 135 }, when: ['gameplay', 'water', 'light'], quick: true }),
  S('missiles', 'battle', 'usual', 'On the surface with missiles overhead', { from: 21, to: 31, when: ['effect', 'gameplay'], quick: true }),

  S('open-sea', 'surface', 'usual', 'Open sea to the horizon, from close to the water', { still: { depth: 4 }, view: { side: 1, pitch: -0.03, dist: 120, spin: 0.1 }, when: ['water', 'light', 'map'] }),
  S('islands', 'surface', 'usual', 'Large islands on the largest map', { still: { depth: 4 }, map: 'large', view: { side: 1, pitch: -0.12, dist: 260, spin: 0.35 }, to: 18, when: ['map', 'light', 'water'] }),
  S('ships-near', 'surface', 'heavy', 'Three destroyers and four cargo ships close by', { still: { depth: 4 }, put: [['destroyers', 3, { row: 260 }], ['cargo', 4]], view: { yaw: 0, side: 1, pitch: -0.1, dist: 120 }, when: ['ship', 'model', 'crew'], quick: true }),
  S('ships-ride', 'surface', 'usual', 'Towards a destroyer and away again, through its levels of detail', { still: { depth: 4 }, put: [['destroyers', 1, { near: 40 }]], view: { yaw: 0, side: 1, pitch: -0.12, near: 60, far: 1500, speed: 180 }, to: 17, when: ['ship', 'model'] }),
  S('ships-far', 'surface', 'usual', 'The same ships from two kilometres', { still: { depth: 4 }, put: [['destroyers', 3, { near: 2000, row: 260, x: 800 }], ['cargo', 4, { near: 2000, x: 800 }]], view: { yaw: 0, side: 1, pitch: -0.05, dist: 120 }, when: ['ship', 'model'] }),

  S('below-surface', 'underwater', 'usual', 'Just under the surface, looking up at it', { still: { depth: 14 }, view: { side: -1, pitch: 0.12, spin: 0.1 }, when: ['water', 'light'], quick: true }),
  S('shallow', 'underwater', 'usual', 'Shallow water with light patterns and shafts', { still: { depth: 30 }, view: { pitch: -0.1, spin: 0.1 }, when: ['water', 'light', 'map'] }),
  S('mid-depth', 'underwater', 'usual', '120 metres down', { still: { depth: 120 }, view: { spin: 0.1 }, when: ['water', 'light'] }),
  S('deep', 'underwater', 'usual', '250 metres down', { still: { depth: 250 }, view: { spin: 0.1 }, when: ['light', 'map'] }),
  S('sea-floor', 'underwater', 'usual', 'Close over the sea floor', { still: { depth: 'floor' }, view: { pitch: -0.25, spin: 0.1 }, when: ['map', 'light'] }),
  S('sea-life', 'underwater', 'heavy', 'Among whales and fish', { still: { depth: 25 }, put: [['whales', 4, { near: 60, gap: 45, y: -22 }]], view: { yaw: 0, pitch: -0.05, dist: 90 }, when: ['animal', 'model', 'water'] }),
  S('trails', 'underwater', 'heavy', 'Forty torpedoes and their trails', { still: { depth: 30 }, put: [['torpedoes', 40, { y: -30 }]], view: { yaw: 0, side: -1, pitch: 0.02 }, when: ['effect', 'model'] }),
  S('blasts-below', 'underwater', 'heavy', 'Nuclear torpedoes going off under water', { fight: 'torpedoes', from: 2, to: 16, when: ['effect', 'water'] }),

  S('carrier', 'carrier', 'usual', 'The whole aircraft carrier with its group, from the air', { fight: 'carrier3', from: 13, to: 23, when: ['ship', 'model', 'light'], quick: true }),
  S('carrier-tower', 'carrier', 'usual', 'Close to its superstructure', { fight: 'carrier3', from: 24, to: 34, camera: { from: [75, 34, 60], fromEnd: [70, 40, 125], to: [26, 33, 88] }, when: ['ship', 'model'] }),
  S('carrier-deck', 'carrier', 'usual', 'On the flight deck at eye level, among crew and aircraft', { fight: 'carrier3', from: 37, to: 47, camera: { from: [8, 21, 62], fromEnd: [12, 21, 50], to: [23, 21, 18] }, when: ['ship', 'crew', 'people', 'model'], quick: true }),
  S('carrier-launch', 'carrier', 'heavy', 'Aircraft leave a full deck', { fight: 'carrierdeck', from: 14, to: 36, when: ['ship', 'crew', 'gameplay'] }),
  S('carrier-lands', 'carrier', 'usual', 'Seen from the approach, with aircraft on their way home', { fight: 'carrier3', from: 30, to: 45, camera: { from: [-40, 32, 260], to: [-6, 20, 60] }, when: ['ship', 'gameplay'] }),

  S('fleet', 'fleet', 'heavy', 'The largest fleet the lobby allows: two carriers, nine destroyers, four cargo ships', { still: { depth: 4 }, put: [['carriers', 2, { gap: 420 }], ['destroyers', 9, { near: 520, row: 600 }], ['cargo', 4, { near: 520 }], ['jets', 12, { y: 80 }], ['helicopters', 6, { y: 40, x: 120 }]], view: { yaw: 0, side: 1, pitch: -0.12, dist: 160 }, when: ['ship', 'model', 'gameplay'] }),
  S('fleet-double', 'fleet', 'stress', 'Twice that fleet', { still: { depth: 4 }, put: [['carriers', 4], ['destroyers', 18, { near: 520, row: 900 }], ['cargo', 8, { near: 520 }], ['jets', 24, { y: 80 }], ['helicopters', 12, { y: 40, x: 120 }]], view: { yaw: 0, side: 1, pitch: -0.12, dist: 160 }, when: ['ship'] }),
  S('air', 'fleet', 'heavy', 'Flying a jet with its burner lit among six others', { fight: 'jets', from: 10, to: 34, when: ['model', 'effect', 'gameplay'] }),

  S('crashes', 'weapons', 'heavy', 'Eighteen aircraft are lost in half a minute, several at once', { fight: 'crashes', from: 2.5, to: 40, when: ['effect', 'model'] }),
  S('salvo', 'weapons', 'heavy', 'Sixteen cruise missiles leave the water together', { fight: 'salvo', from: 2.5, to: 14, when: ['effect', 'model'] }),
  S('defences', 'weapons', 'heavy', 'Ships shooting down what comes at them, with decoys and guns', { fight: 'carrierfight', from: 20, to: 35, when: ['effect', 'gameplay', 'ship'] }),
  S('many-missiles', 'weapons', 'stress', 'A hundred missiles in view', { still: { depth: 4 }, put: [['missiles', 100, { y: 50 }]], view: { yaw: 0, side: 1, pitch: 0.05 }, when: ['model', 'effect'] }),
  S('hypersonic', 'weapons', 'usual', 'A hypersonic missile leaves and another comes down', { fight: 'hyper', from: 2, to: 24, when: ['effect'] }),

  S('burning', 'effects', 'heavy', 'Six burning destroyers: smoke, fire and sparks', { still: { depth: 4 }, put: [['burning', 6]], view: { yaw: 0, side: 1, pitch: -0.06, dist: 120 }, to: 16, warm: 6, when: ['effect'] }),
  S('strike', 'effects', 'heavy', 'Sixteen nuclear blasts, one behind the other', { fight: 'strike', from: 40, to: 70, when: ['effect', 'light'] }),
  S('deep-blast', 'effects', 'heavy', 'A deep nuclear blast breaks the surface', { from: 50, to: 75, when: ['effect', 'water'] }),
  S('orbital', 'effects', 'heavy', 'The orbital ship falls and strikes the sea', { fight: 'wreck', from: 55, to: 80, when: ['effect', 'light'] }),

  S('sink-one', 'sinking', 'usual', 'One destroyer breaks and sinks', { match: 'sinkone', from: 1, to: 25, view: { yaw: 0, side: 1, pitch: -0.08, dist: 150 }, when: ['ship', 'effect'] }),
  S('sink-many', 'sinking', 'heavy', 'Seven ships sink at once', { match: 'sinkmany', from: 1, to: 25, view: { yaw: 0, side: 1, pitch: -0.08, dist: 150 }, when: ['ship', 'effect'] }),
  S('carrier-group', 'sinking', 'heavy', 'A carrier group is destroyed, all of it', { fight: 'carrierfight', to: 60, when: ['ship', 'effect', 'gameplay'], long: true }),

  S('launch-night', 'most', 'heavy', 'Jets leave a full deck at night, close behind the deflectors', { fight: 'carrierdeck', from: 14, to: 36, clock: NIGHT, camera: { from: [-14, 27, 4], to: [6, 20, -40] }, when: ['ship'] }),
  S('decks', 'most', 'heavy', 'Two full carriers with their decks at work', { match: 'decks', from: 2, to: 70, map: 'large', camera: { from: [-180, 110, 330], fromEnd: [-150, 90, 280], to: [230, 10, 120] }, when: ['ship'] }),
  S('decks-land', 'most', 'heavy', 'A jet lands on the second of two full carriers, seen from behind it', { match: 'decks', from: 2, to: 22, map: 'large', camera: { from: [450, 32, 555], to: [484, 20, 355] }, when: ['ship'] }),
  S('decks-close', 'most', 'heavy', 'On the deck of one of two full carriers, among tugs, crew and aircraft', { match: 'decks', from: 24, to: 50, map: 'large', camera: { from: [8, 21, 62], fromEnd: [12, 21, 50], to: [23, 21, 18] }, when: ['ship'] }),
  S('decks-down', 'most', 'heavy', 'Two full carriers, from behind the first one, where jets land', { match: 'decks', from: 2, to: 70, map: 'large', camera: { from: [-30, 34, 300], to: [4, 20, 100] }, when: ['ship'] }),
  S('most', 'most', 'heavy', 'The fullest match the lobby allows, on the largest map', { match: 'most', from: 2, to: 28, map: 'large', view: { yaw: -1.2, side: 1, pitch: -0.1, dist: 180, spin: 0.08 }, when: ['gameplay', 'effect', 'ship'] }),
  S('all', 'most', 'stress', 'Everything at once on the largest map, all of it', { fight: 'all', map: 'large', to: 100, when: ['gameplay', 'effect'], long: true }),

  S('sunset', 'light', 'usual', 'Ships at sunset', { still: { depth: 4 }, put: [['destroyers', 2, { row: 260 }], ['cargo', 1]], view: { yaw: 0, side: 1, pitch: -0.08 }, clock: SUNSET, when: ['light', 'water'] }),
  S('sunrise', 'light', 'usual', 'Ships at sunrise', { still: { depth: 4 }, put: [['destroyers', 2, { row: 260 }], ['cargo', 1]], view: { yaw: 0, side: 1, pitch: -0.08 }, clock: SUNRISE, when: ['light', 'water'] }),
  S('night', 'light', 'usual', 'Ships at night with their lamps', { still: { depth: 4 }, put: [['destroyers', 2, { row: 260 }], ['cargo', 1]], view: { yaw: 0, side: 1, pitch: -0.08 }, clock: NIGHT, when: ['light', 'water', 'ship'] }),
  S('night-carrier', 'light', 'heavy', 'The carrier group at night', { fight: 'carrier3', from: 13, to: 23, clock: NIGHT, when: ['light', 'ship'] }),
  S('night-below', 'light', 'usual', 'Under water at night', { still: { depth: 30 }, view: { spin: 0.1 }, clock: NIGHT, when: ['light', 'water'] }),

  // People by themselves: how the cost grows with their number. They need a build for developers, which is made when they are asked for
  people(0, 'crew', 'usual', 'The same place without anybody'),
  ...[1, 8, 20, 40, 80].map((n) => people(n, 'crew', n > 40 ? 'stress' : 'usual', `${n} of the crew, close by`)),
  people(40, 'crew', 'heavy', '40 of the crew, all walking', { act: 'walk' }, {}, 'walk'), people(1, 'crew', 'usual', 'One of the crew, face to face', { wide: 1 }, CLOSE, 'close'), { ...people(8, 'crew', 'usual', '8 of the crew, from 2 to 70 metres', {}, RIDE, 'ride'), from: 1, to: 11 },
  people(40, 'crew', 'heavy', '40 of the crew, all running', { act: 'run' }, {}, 'run'), people(40, 'crew', 'usual', '40 of the crew, 60 metres away', {}, { from: [0, 44, 60], to: [0, 41, -5] }, 'far'), people(40, 'crew', 'usual', '40 of the crew behind the camera', {}, { from: [0, 41.7, 4], to: [0, 41, 30] }, 'behind'),
  ...[1, 8, 20, 40, 80].map((n) => people(n, 'crewman', n > 40 ? 'stress' : 'heavy', `${n} of the detailed crew, close by`)),
  people(1, 'crewman', 'usual', 'One of the detailed crew, face to face', { wide: 1 }, CLOSE, 'close'), { ...people(8, 'crewman', 'usual', '8 of the detailed crew, from 2 to 70 metres', {}, RIDE, 'ride'), from: 1, to: 11 },
  people(40, 'crewman', 'heavy', '40 of the detailed crew, all walking', { act: 'walk' }, {}, 'walk'), people(40, 'crewman', 'usual', '40 of the detailed crew, 60 metres away', {}, { from: [0, 44, 60], to: [0, 41, -5] }, 'far'), people(40, 'crewman', 'usual', '40 of the detailed crew behind the camera', {}, { from: [0, 41.7, 4], to: [0, 41, 30] }, 'behind'),
  // The trial of different people (docs/character-diversity.md): the same scenes with a face, a build, a skin and a height for each
  people(1, 'different', 'usual', 'One of the different people, face to face', { wide: 1 }, CLOSE, 'close'), people(8, 'different', 'usual', '8 different people, close by'), people(40, 'different', 'heavy', '40 different people, close by'), people(40, 'different', 'heavy', '40 different people, all walking', { act: 'walk' }, {}, 'walk'), people(40, 'different', 'usual', '40 different people, 60 metres away', {}, { from: [0, 44, 60], to: [0, 41, -5] }, 'far'),
];
export const GROUPS = [...new Set(SCENARIOS.map((s) => s.group))], WORK = ['model', 'ship', 'people', 'crew', 'animal', 'effect', 'light', 'water', 'map', 'gameplay', 'menu'];
// Which ones: ids, groups or kinds of work, with commas between
export function choose({ only, group, work, quick, stress = true, long = false, dev = false } = {}) {
  const words = (v) => (v ? String(v).split(',').filter(Boolean) : null), ids = words(only), groups = words(group), works = words(work);
  for (const [list, known, what] of [[ids, SCENARIOS.map((s) => s.id), 'scenario'], [groups, GROUPS, 'group'], [works, WORK, 'kind of work']]) for (const w of list ?? []) if (!known.includes(w)) throw new Error(`No ${what} called ${w}. There are: ${known.join(' ')}`);
  return SCENARIOS.filter((s) => (!ids || ids.includes(s.id)) && (!groups || groups.includes(s.group)) && (!works || s.when.some((w) => works.includes(w))) && (!quick || s.quick) && (stress || s.kind !== 'stress') && (long || ids || !s.long) && (dev || ids || groups || !s.dev || works?.includes('people')));
}
