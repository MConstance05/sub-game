// The numbers of the naval port (docs/naval-port-design.md). Metres and seconds. In its own frame `u` runs out of the dock through the gate, `v` to the right of that, and heights are measured from the sea.
// The three switches at the top wait for the owner's word; they stand as recommended
export const P = {
  safe: false, /* A: nobody can be hurt in the dock */ minutes: 25, /* B: how long a round lasts on a map with a port */ people: false, /* C: lost repair teams are replaced */
  maps: ['large'],
  dock: { half: 98, wide: 15, wall: 12, top: 3.5, floor: -14, block: 1.8, gate: 8 }, // inside; `wall`: how thick the quays beside it are; `block`: how high the blocks are that the keel comes to stand on
  ground: { pad: -16, basin: -21, back: 130, side: 60, out: 320, wide: 100, slope: 80 }, // the sea floor made ready for it: under the dock, and the basin in front of it where a boat is turned
  wait: 210, // the boat's middle lies here, outside the gate, when the tugs have turned it
  ask: 400, deepest: 20, fastest: 7, // how near, how deep and how fast a boat may be that asks for the dock
  tug: 6, astern: 5, turn: 0.06, rise: 1.5, // metres a second, and radians a second
  gate: 10, drain: 45, inspect: 8, fill: 35, quick: 20, hurry: 8, opens: 12, cast: 5, idle: 20, clear: 60, first: 30,
  repair: { base: 25, point: 1, hole: 5, least: 30, most: 120, places: 4 }, mend: 10,
  load: { m: 5, h: 5, n: 15, d: 15, torpedo: 6, sam: 0.5, anti: 0.5, decoy: 1, mine: 3, buoy: 2, rockets: 10, pod: 2 }, inDry: 0.5, // seconds for each; the cranes are half as quick in the drained dock
  warn: 1500, guns: { reach: 900, every: 1.5, hits: 0.3 }, // what the port hears for a boat in its dock, and its two close-in guns against missiles
};
export const STATE = ['open', 'lining', 'entering', 'afloat', 'closing', 'draining', 'inspect', 'repair', 'filling', 'opening', 'leaving', 'clear']; // as they travel: by their number
