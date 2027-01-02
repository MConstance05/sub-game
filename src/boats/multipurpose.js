// The submarine of the game, as data: the one place that says how big it is and where everything sits. It never changes in a match; what does (health, holes, open
// hatches) belongs to the boat that is sailing. Read by the rules (sim/ports.js, game.js, losses.js), the picture (view/hull.js, interior.js), the model viewer
// and the tests. A second kind of submarine is a second file like this one, in src/boats/index.js. docs/submarine-architecture.md says why it looks like this.
//
// Floors, doors and the machines inside are in multipurpose-inside.js, because the public game doesn't need them yet.
//
// Metres from the middle of the boat: x to starboard, y up, z towards the stern, so the bow is at -half. Names last for ever: they are used in messages, tests and tools.
const pairs = (zs, x, y) => zs.flatMap((z) => [[-x, y, z], [x, y, z]]), along = (from, step, n) => Array.from({ length: n }, (_, i) => from + step * i);

export default {
  id: 'multipurpose', name: 'Multipurpose submarine',
  // The outer hull is round. `gap`: from there in to the pressure hull. The bow and the stern get thinner from `from` on
  hull: { half: 55, radius: 5.6, gap: 0.62, nose: { from: -39, long: 16, bend: 2.3 }, tail: { from: 17, long: 38, taper: 0.82, bend: 1.75 } },
  sail: { from: -21.5, to: -8.7, wide: 1.9, top: 13 },
  // Where along the hull the rules look: for the sea floor, for another boat, under a ship, and between which places a blast can mark it
  probes: { floor: [-52, -26, 0, 26, 52], ram: [-50, -30, -10, 10, 30, 50], ship: [-50, -25, 0, 25, 50], marks: [-42, 36] },

  // What a hit breaks in front of the first place and behind the second. Between them it can be anything
  systems: { fore: [-22, ['sonar', 'tubes']], aft: [16, ['engine', 'rudder']] },

  // Hatches, silos and tubes: where their mouths are, in the order the weapons leave. A place is called by the letter and its number: 'c3', 'n0' (losses.js)
  places: {
    c: pairs(along(-35.3, 1.62, 6), 0.982, 5.51), // cruise missiles, square hatches on the bow
    s: pairs(along(-31.9, 1.8, 4), 3.965, 3.965), // surface-to-air, on the shoulders below them, leaning outwards
    n: pairs(along(-3.6, 2.75, 8), 1.5, 5.95), // SLBM silos, two rows of eight behind the sail: port for the surface nuke, starboard for the deep one
    a: pairs([19.55, 20.75, 21.95], 0.74, 5.95), // anti-missile missiles
    t: [[-5.28, 0.37, -45], [5.28, 0.37, -45], [-5.1, -1.405, -45], [5.1, -1.405, -45]], // torpedo tubes, two a side
    b: [[0, 5.95, -7.75]], // radio buoys
    d: along(33, 0.62, 5).flatMap((z, i) => [[4.05 - 0.064 * i, 2.15 - 0.034 * i, z], [-4.05 + 0.064 * i, 2.15 - 0.034 * i, z]]), // decoys
    m: [[4.71, 0.66, 31.4], [-4.71, 0.66, 31.4]], // mines
    p: [[5.37, -0.81, -25.93]], // the door of the SeaScan
    r: [[0, 5.93, 26.2]], // the launcher in the deck
  },
  // How a weapon lies in its place before it leaves: metres from the mouth to its middle, along the tube (silo: the height of its middle; mine: share of the way out from the boat's middle). drone: middle of the SeaScan, and its way
  // outwards and down. thrown: the way the decoy tubes point to starboard, how deep their pods lie, and the middle of all of them. array: where the towed sonar leaves
  lies: { tube: 7.4, cruise: 4.4, silo: 0.35, anti: 2.3, sam: 2.15, buoy: 1.6, mine: 0.72 }, drone: { x: 3.07, y: -0.81, z: -25.93, out: 0.307, down: 0.073 }, thrown: { way: [0.88, 0.46, 0.115], deep: 1.1, middle: [0, 1.5, 34.2] }, array: [7.8, 0, 49.5],
  lean: 0.349, splay: 0.2, // how far the surface-to-air tubes lean out, and how far the torpedo tubes point outwards

  // Watertight rooms, from the bow to the stern. In front of the first and behind the last one the sea is inside
  rooms: [
    { id: 'torpedo', name: 'Torpedo room', from: -43.5, to: -36.9 }, { id: 'cruise', name: 'Cruise missiles', from: -36.9, to: -23.5 }, { id: 'command', name: 'Control room and crew', from: -23.5, to: -6 },
    { id: 'silos', name: 'SLBM silos', from: -6, to: 17.6 }, { id: 'reactor', name: 'Reactor', from: 17.6, to: 28.2 }, { id: 'engine', name: 'Engine room', from: 28.2, to: 45 },
  ],
};
