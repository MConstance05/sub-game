// The numbers of the naval port (docs/naval-port-design.md). Metres and seconds. In its own frame `u` runs out of the dock through the gate, `v` to the right of that, and heights are measured from the sea.
// The three switches at the top are the owner's answers of 2 January 2027
export const P = {
  safe: true, /* A: nobody can be hurt or aimed at while it is looked after in the dock */ minutes: 25, /* B: how long a round lasts on a map with a port */ people: false, /* C: lost repair teams are replaced */
  maps: ['large'],
  dock: { half: 98, wide: 15, wall: 26, top: 3.5, floor: -14, block: 1.8, gate: 8 }, // inside; `wall`: how thick the quays beside it are; `block`: how high the blocks are that the keel comes to stand on
  ground: { ports: 3, apart: 2200, most: 26, yard: [-270, 46, 130], level: 3.2, cut: [-132, 112, 38], rim: 22, pad: -16, shore: 84, front: -14, basin: -21, back: 130, out: 320, wide: 110, slope: 80 }, // what is made of the ground: yard [u from, to, width to each side] at its level, in it the cut for the dock, the water along the front of the yard, and the basin where a boat is turned
  wait: 210, // the boat's middle lies here, outside the gate, when the tugs have turned it
  ask: 400, deepest: 20, fastest: 7, // how near, how deep and how fast a boat may be that asks for the dock
  tug: 6, astern: 5, turn: 0.06, rise: 1.5, // metres a second, and radians a second
  gate: 10, drain: 45, inspect: 8, fill: 35, quick: 20, hurry: 8, opens: 12, cast: 5, idle: 20, clear: 60, first: 30,
  repair: { base: 25, point: 1, hole: 5, least: 30, most: 120, places: 4 }, mend: 10,
  load: { m: 5, h: 5, n: 15, d: 15, torpedo: 6, sam: 0.5, anti: 0.5, decoy: 1, mine: 3, buoy: 2, rockets: 10, pod: 2 }, inDry: 0.5, rig: 12, /* before the first large missile of a kind: the crane brings its tube over the hatch */ // seconds for each; the cranes are half as quick in the drained dock
  warn: 1500, // from how far off the port hears who comes near, for the boat in its dock
  captain: { hurt: 45, whole: 90, mends: 85, shy: 1400, off: 700, aside: 350, slow: 600, deep: 60 }, // the computer's: hull at which it goes there, and goes on going there; below which it asks for the dry dock; how near an enemy may be; where it waits while the dock is taken
  // Its defences. stand: [kind, u, v] of each on the quays. cares: how near to the middle of the dock something must come down. harm: [how far, how much at the centre] of each kind of blast
  arms: {
    stand: [['sam', 88, 35], ['sam', -58, -35.5], ['abm', -106, 32], ['abm', 20, -35.5], ['ciws', 100, -36], ['ciws', -118, -10]], high: { sam: 3, abm: 4, ciws: 4 }, cares: 260, caresNuke: 900, angry: 40,
    sam: { n: 8, again: 7, every: 0.5, from: 2400, near: 250, chance: 0.85, hyper: 0.55, speed: 560, boost: 380, turn: 2.8, life: 9, air: 1700, airEvery: 5, spare: 3 }, // spare: so many it keeps for missiles
    abm: { n: 4, again: 20, every: 0.4, cares: 850, chance: 0.85, meets: [6.5, 4.6, 2.9], way: 6.5, least: 1.5 }, // meets: seconds before it comes down, for the first, the second and the third; way, least: seconds they fly
    ciws: { from: 900, busy: 1.2, burst: 0.7, chance: 0.45, hyper: 0.25 },
    harm: { missile: [45, 60], land: [45, 60], deck: [45, 60], torpedo: [22, 25], rocket: [18, 14], pop: [18, 14], nuclear: [420, 260], orbital: [380, 220], deep: [260, 200] },
  },
};
export const STATE = ['open', 'lining', 'entering', 'afloat', 'closing', 'draining', 'inspect', 'repair', 'filling', 'opening', 'leaving', 'clear']; // as they travel: by their number
