// Numbers shared by the match simulation and the HUD.
// Units are metres, seconds and radians. Bearings run clockwise from north:
// north is -Z, east is +X. Y is height, so the surface is 0 and depth is -y.

import { USUAL } from '../boats/index.js';

import { SIZE as BIG, PARTS, PIECES, SETS, ON } from './carrierplan.js';

// Raise this when messages change shape, so a stale tab is told to refresh.
export const PROTOCOL = 98;
// The day and night cycle, a match option: how long it takes, and when the sun goes down in every round. It is up again just before a round of ten minutes ends
export const DAY = { cycle: 1200, sunset: 75 };

export const TICK_RATE = 30;
export const SNAPSHOT_RATE = 20;
export const MAX_PLAYERS = 4;

// The world runs a little faster than real life so matches stay short.
// Speeds shown to players are divided by this to give believable knots.
export const SPEED_SCALE = 1.8;
export const KNOT = 0.5144 * SPEED_SCALE;

// The map. These are the numbers of the usual size. A match on another one overwrites them (maps.js), so read them when you need them and never keep a copy
export const WORLD = {
  half: 3600, // terrain spans -half..half
  cells: 360,
  battleRadius: 2600,
  hardRadius: 2750,
  spawnRadius: 1900,
  edge: 3150, // where ships come and go
  wide: 1, // how wide the battle area is beside the usual one
  far: 1500, // no enemy submarine begins, or comes back, nearer than this (starts.js). 0: there is no room for that
  apart: 1, // how far off the computer's submarines begin, beside the usual distance
  whales: 4,
  drift: 1, light: 1, lull: 1, // the orbital ship: how fast it drifts, how far its light reaches and how long it waits between passes (and after a shot, but never less than usual there), beside the usual
  minutes: 10, // how long a round lasts in a standard match
  woods: 4600, // trees grow within a square this wide
  layerDepth: 130, // the thermal layer weakens sonar across it
};

export const SUB = {
  halfLength: USUAL.hull.half, // of the usual boat. For one that is there, ask boatOf(s).hull
  radius: USUAL.hull.radius,
  hull: 100,
  surfaceDepth: 2.4,
  periscopeDepth: 20,
  missileDepth: 30,
  crushDepth: 330, // for a sound hull. See crushDepthOf for a damaged one
  weak: { depth: 150, sound: 85, worst: 15, give: 5 }, // a hull above `sound` % is as strong as new; at `worst` % it only stands the sea down to `depth`. It gives way over a few seconds: `give` metres in each
  vmax: 33 * KNOT,
  accel: 1.5,
  turnRate: 0.105,
};
// What a blast leaves on a submarine's hull (hullmarks.js). A hole takes at least `hole` damage at once; anything less presses a dent into it. `near`: a torpedo or a mine that goes off this
// many metres from the hull without hurting it still leaves one. most: so many are kept
export const DENT = { hole: 12, near: 42, most: 8 };
// How deep a boat can go: the more damaged its hull, the less
export const crushDepthOf = (hull) => { const W = SUB.weak; return W.depth + (SUB.crushDepth - W.depth) * Math.min(1, Math.max(0, (hull - W.worst) / (W.sound - W.worst))); };

export const THROTTLES = [
  { name: 'BACK', f: -0.3 },
  { name: 'STOP', f: 0 },
  { name: '1/3', f: 0.27 },
  { name: '2/3', f: 0.5 },
  { name: 'FULL', f: 0.76 },
  { name: 'FLANK', f: 1 },
];

export const TORPEDO = {
  tubes: 4, reload: 22, speed: 52, life: 64, enableRun: 100, tooClose: 240,
  turnRate: 0.42, homingTurnRate: 0.3, seekerRange: 560, seekerCone: 0.9, damage: 37,
  // Homing, it aims at where its target is going to be. It works out the target's course from echoes, `lag` seconds
  // behind, and closer than `blind` to its hull the echoes run together and it can only run straight on. So a hard turn with a
  // change of depth shortly before that makes it miss. A fast turn also churns up a knuckle of water that muddles the
  // echoes, which makes it up to 1 + `knuckle` times slower to follow. It then needs `recover` seconds before it can
  // home again, and has fuel for `again` more seconds.
  lag: 2, blind: 80, recover: 3, knuckle: 3, again: 26,
};
// The Needle: a rocket torpedo that runs inside a bubble of its own gas, so nothing but its nose touches the water. More
// than twice as fast, but the noise deafens it: it can't home, has no wire, and runs dead straight at the point it was
// given. It leaves the tube slowly, points itself at that point, and only then lights its rocket.
export const NEEDLE = {
  ...TORPEDO, speed: 143, damage: 42, life: 25, tooClose: 120, turnRate: 0.2,
  swing: 0.75, coast: 4.6, thrust: 83, heard: 3500, warn: 30, // swing: how fast it points itself before the rocket lights, at the latest after `coast` seconds; warn: a boat it will pass this near is told
};
// Seconds from firing until it is `d` metres from the boat that fired it, when it first has to turn through `turn` radians
export const needleTime = (d, turn) => Math.max(1.13, Math.abs(turn) / NEEDLE.swing + 0.1) + 1.4 + 0.3 * Math.abs(turn) + Math.max(0, d - 80) / NEEDLE.speed;
// The nuclear torpedo: big, slow and loud. It homes, but only a little: it sees less far, less far to the sides, and turns so slowly that a boat at
// full speed that hears it in time gets away. It needs no hit, though. It goes off as near as it will come, or at whatever it runs into.
export const NUKETORP = {
  ...TORPEDO, count: 2, restock: 45, speed: 26, life: 100, enableRun: 350, tooClose: 450, // enableRun: its warhead is asleep until it has come this far, and it does not home before that either
  turnRate: 0.17, homingTurnRate: 0.1, seekerRange: 420, seekerCone: 0.6, lag: 3, blind: 60, recover: 5, again: 20,
  fuse: 45, dud: 12, frail: 45, heard: 3500, seen: 3000, warn: 1500, // fuse: it goes off when it has begun to pass within this many metres; dud: hull lost to one still asleep; frail: any blast this near wrecks it; warn: how near you are told of it
  power: 125, core: 100, radius: 310, shade: 0.35, // hull lost within `core` metres, then less and less out to `radius`, and the share that gets past rock
  size: 0.5, wave: 0.45, // the blast against that of a deep SLBM, and its wave against that of an SLBM
};
export const nukeTorpDamage = (d) => { const N = NUKETORP; return d >= N.radius ? 0 : N.power * Math.min(1, 1 - (d - N.core) / (N.radius - N.core)); };
export const torpedoOf = (load) => ({ needle: NEEDLE, nuketorp: NUKETORP })[LOADS[load]] ?? TORPEDO;
// The shooter's camera rides with a torpedo that is this close and certain to sink its target
export const KILL_CAM = { range: 330, spread: 3, dive: 2.6 };
export const MISSILE = {
  count: 12, cooldown: 2, restock: 20, // one for each hatch on the hull; practice refills the lot when they are gone
  minRange: 350, maxRange: 3600, speed: 200, blast: 85, damage: 62, // two direct hits sink an undamaged boat
  // Fired at a spot, it looks for a boat by itself over the last `seek` metres, as far off as a Tomahawk would see it. It turns and tips by up to `turn` a second
  seek: 900, turn: 0.9,
  // It goes no deeper than `full` metres. A boat down to there takes all of the blast, one further down less, and from `deepest` on nothing
  full: 60, deepest: 80,
};
// The hypersonic missile, in the same hatches (hyper.js). Aimed ahead of its target and then never turned again. minRange: it needs that much room to
// climb and tip over; there is no greatest range. push: how fast it gathers speed, top: the fastest it gets, about five times the speed of sound,
// burn: the share of its way with the booster lit, dive: how steeply it comes down, caught and burst: how often an anti-missile missile, and one burst of a destroyer's guns, stops it.
// It breaks up in the sea: down to `full` metres a boat takes all of it, at `half` half, and nothing at `deepest`
export const HYPER = { full: 50, half: 80, deepest: 120, count: 4, cooldown: 2, restock: 30, minRange: 2000, sound: 343, push: 230, top: 1715, burn: 0.72, dive: 0.96, sink: 110, blast: 32, damage: 58, caught: 0.1, burst: 0.1, aim: 0.45 };
// Every torpedo but the Needle trails a guidance wire. While it holds, the shooter can steer the torpedo, which overrides its own
// homing until `hold` seconds after they let go, and it follows a locked target by the shooter's sonar until it finds
// it itself. Going faster than `speed`, holding a hard turn or climbing or diving faster than `climb` strains the wires, and after
// `snap` seconds of it they part. The wire is `length` metres long, and when it has run out it parts as well. The
// torpedo then carries on alone, and decoys can fool it.
export const WIRE = { length: 800, speed: 9.4, rudder: 0.7, turning: 4, climb: 4.6, snap: 3, hold: 1.2, pitch: 0.55 }; // turning: only above this speed does a hard turn count
// Whales and cargo ships, which clutter what you hear
export const TRAFFIC = {
  seen: 250, // from how near you see what is making a sound
  ship: { count: 2, speed: 6.5, noise: 0.55, length: 190, beam: 28, draught: 10, off: 1700, wait: 25, bump: 14, mast: 2600, // mast: how far off you make one out from periscope depth
    // Each hit takes `harm` off its hull of 100, tears a hole this wide, lets water into one of six holds at `leak` a second and sets it burning
    damage: { gun: { harm: 2.5, hole: 1.4, leak: 0, fire: 0.05 }, bomb: { harm: 46, hole: 7, leak: 0.03, fire: 0.6 }, sdb: { harm: 11, hole: 2.8, leak: 0, fire: 0.25 }, torpedo: { harm: 34, hole: 7, leak: 0.045, fire: 0 }, missile: { harm: 34, hole: 5.5, leak: 0.03, fire: 0.5 }, rocket: { harm: 9.5, hole: 2.6, leak: 0, fire: 0.15 }, hellfire: { harm: 15, hole: 3.6, leak: 0, fire: 0.35 },
      most: 8, snap: 36, sinks: 0.5, seep: 0.35, doom: 0.018, fall: 7, fold: 0.75 } }, // snap: two torpedoes this close together break its back; sinks: this full of water it is lost; fall: how fast it goes down
  whale: { speed: 2.8, noise: 0.42, call: [12, 22], hush: [8, 22], dive: [45, 100], shy: 60, pulse: [28, 55], reach: 2400, shown: 12, leap: 0.4 }, // pulse: seconds between the sonar pulses that give a whale away as far as `reach`, for `shown` seconds; leap: how often it jumps clear of the water when it comes up,
};
// The destroyer: a warship on the surface that nobody commands. It patrols, listens like a submarine does, and hunts whatever it hears.
export const WARSHIP = {
  id: 'destroyer', length: 156, beam: 20.4, draught: 6.4, bump: 14, mast: 2600, off: 1700,
  damage: { torpedo: { harm: 36, hole: 6.5, leak: 0.05, fire: 0.1 }, missile: { harm: 26, hole: 5, leak: 0.02, fire: 0.6 }, rocket: { harm: 9.5, hole: 2.4, leak: 0, fire: 0.15 }, hellfire: { harm: 13, hole: 3.4, leak: 0, fire: 0.35 }, gun: { harm: 2.5, hole: 1.4, leak: 0, fire: 0.06 }, bomb: { harm: 46, hole: 6.5, leak: 0.025, fire: 0.65 }, sdb: { harm: 11.5, hole: 2.6, leak: 0, fire: 0.25 }, most: 8, snap: 30, sinks: 0.5, seep: 0.35, doom: 0.02, fall: 7, fold: 0.75 },
  // What can be hurt by itself (shipparts.js): its middle (x to starboard, y up, z towards the stern) and half its size, in metres
  parts: [['gun', 0, 9.5, -50.5, 2, 2, 3], ['cells', 0, 8.3, -40.3, 3.5, 1, 4.5], ['bridge', 0, 14.5, -21, 7.5, 4.5, 9], ['ciws1', 0, 21, -26.3, 1, 2, 1], ['radar', 0, 29, -11.5, 2, 7, 3], ['funnel1', 0, 15, 8, 4, 4.5, 5.5], ['funnel2', 0, 15, 28.7, 4, 4.5, 5.5],
    ['tubes1', -7.8, 8.5, 29.5, 1, 1, 2.5], ['tubes2', 7.8, 8.5, 29.5, 1, 1, 2.5], ['ciws2', 0, 17.8, 41.8, 1, 2, 1], ['cells2', 0, 13.6, 49.2, 3, 1, 2.5], ['mortars1', -5.6, 14.6, 49.5, 1.2, 1, 1.2], ['mortars2', 5.6, 14.6, 49.5, 1.2, 1, 1.2], ['pad', 0, 7.5, 63, 8, 1.5, 12], ['stern', 0, 4.5, 76, 5, 2.5, 2.5], ['sonar', 0, -5, -63, 2, 2, 7], ['engines', 0, -2, 16, 8, 3.5, 16],
    ['radar1', 0, 32.6, -13.3, 1.4, 0.9, 0.9], ['dir1', 0, 23.4, -17.3, 1.1, 1.3, 1.1], ['dir2', -5.7, 15, 38.8, 1.1, 1.2, 1], ['dir3', 5.7, 15, 38.8, 1.1, 1.2, 1]], // the antenna that turns on the mast, and three that guide missiles
  sets: { radar: ['radar1', 'dir1', 'dir2', 'dir3'], mortars: ['mortars1', 'mortars2'] }, on: { radar1: 'radar' }, // as for the carrier (carrierplan.js)
  // What can be torn off: its number in the model, where it is, how near a hole has to come, and the part it belongs to, with which it goes
  pieces: [[1, 0, 29, -11.5, 0, 'radar'], [2, 0, 18, 8, 0, 'funnel1'], [3, 0, 18, 28.7, 0, 'funnel2'], [4, -7.6, 16.7, -23.4, 1.5], [5, 7.6, 16.7, -23.4, 1.5], [6, -7.75, 8.5, 8.5, 2], [7, 7.75, 8.5, 8.5, 2], [8, -3.9, 10.5, 53, 2], [9, 3.9, 10.5, 53, 2], [10, 0, 21, -14, 0, 'bridge'], [11, 0, 5, 79, 0, 'stern'], [12, 0, 7.5, 78, 2],
    [13, -8.4, 8, 21, 1.5], [14, 8.4, 8, 21, 1.5], [15, 0, 12, 18.4, 1.5], [16, 0, 14, 53, 1], [17, 0, 21, -26.3, 0, 'ciws1'], [18, 0, 17.8, 41.8, 0, 'ciws2'], [19, 0, 23, -17, 0, 'dir1'], [20, -5.6, 14.5, 38.6, 0, 'dir2'], [21, 5.6, 14.5, 38.6, 0, 'dir3'], [22, -5.6, 14.6, 49.5, 0, 'mortars1'], [23, 5.6, 14.6, 49.5, 0, 'mortars2'], [24, -7.8, 8.5, 29.5, 0, 'tubes1'], [25, 7.8, 8.5, 29.5, 0, 'tubes2']],
  wound: { torpedo: [1.1, 13], missile: [1.25, 8.5], bomb: [1.5, 10], rocket: [0.4, 4], hellfire: [0.7, 5], sdb: [0.55, 5], gun: [0.2, 3.5], wave: 1.1 }, // how much each hit takes off a part it lands on, out of 1, and how far off it still does something. wave: what a nuclear blast or its wave takes off every part, against what it takes off the hull
  mend: { after: 15, teams: 2, rate: 0.01, douse: 0.012, burn: 0.0045, scorch: 0.003, spread: 0.01, fires: 6, hull: 0.1, patch: 0.02, pump: 0.0015 }, // the crew starts this many seconds after the last hit; the rest is for each second: mending a part, putting a fire out, a fire going down by itself, what it does to what is near, how likely it spreads, patching the hull, closing leaks and pumping water out
  patrol: 7.2, hunt: 9.5, dash: 14.5, accel: 0.5, turn: 0.075, room: 14, // speeds in m/s; room: water it wants under the keel
  noise: [0.38, 0.032], // at rest, and for each m/s
  tow: 9, // up to this speed its towed array hears well, astern too
  peace: 45, react: 3, forget: 90, // seconds: before it first fires, to act on a contact, and that it goes on searching once it has lost one
  ping: { every: [16, 26], range: 1700 }, // only while it is hunting, and it gives the ship away
  spots: 2600, // how far off it sees a missile leave the sea
  rocket: { count: 10, reload: 34, near: 450, far: 2300, speed: 190, spread: 55 }, // carries a torpedo through the air
  tubes: { reload: 20, far: 520 },
  torpedo: { harm: 25, life: 42, most: 2 }, // smaller than a submarine's; no more than `most` in the water at once
  gun: { every: 2.6, far: 2400, near: 120, speed: 620, spread: 0.02, harm: 6, awash: 9, blast: 13, turn: 0.7 }, // at boats on the surface
  guard: { from: 1150, low: 340, near: 130, burst: 1, busy: 1.3, chance: 0.3, at: [-26, 42] }, // its two close-in guns: the seconds a burst takes, until that gun is on its next target, and how many bursts bring a missile down
  shield: { count: 2, chance: 0.6, after: 5, near: 340, speed: 420, boost: 190, turn: 1.5, up: 1.1, spare: 2.5 }, // missiles against ballistic ones, only for those that would come down this `near`: one at a time, from `after` seconds into the flight while `spare` are left
  hawk: { pad: [65, 9], spin: 7, climb: 4, rearm: 120, near: 350, far: 2500, moved: 300, fresh: 45, least: 25 }, // its helicopter: metres aft of the middle and height of the wheels' place on deck, seconds to start the rotor, and to rearm once it is back; it is sent this far. Out of weapons it stays to scan if it found somebody in the last `fresh` seconds and has `least` seconds left
  // Against torpedoes. All three have one chance at each torpedo
  decoy: { count: 2, again: 60, astern: 150, deep: 8, pay: 13, from: 330, chance: 0.5 }, // the towed decoy: seconds until the next is out, metres astern and under water, and how fast its cable runs out
  bait: { count: 3, every: 9, fly: 1.8, life: 32, deep: 9, from: 560, chance: 0.35, out: [[70, 40], [95, 75]] }, // launched noisemakers, in pairs: how far to the side and astern each comes down
  salvo: { count: 2, every: 14, ready: 1, speed: 125, from: 430, near: 85, far: 620, miss: 45, chance: 0.4 }, // rockets into the water in front of it
  again: 100, // practice: seconds until the next one sails in
};
// The aircraft carrier: the largest ship, and the only one with an air wing. Where everything on it is stands in carrierplan.js. The computer commands it
export const CARRIER = {
  id: 'carrier', length: BIG.length, beam: BIG.beam, wide: BIG.wide, draught: BIG.draught, bump: 30, mast: 4200, over: 85, // wide: of the deck; over: aircraft that pass stay this high above it
  damage: { torpedo: { harm: 14.5, hole: 7, leak: 0.016, fire: 0.1 }, missile: { harm: 9, hole: 5, leak: 0.004, fire: 0.5 }, rocket: { harm: 2.6, hole: 2.4, leak: 0, fire: 0.15 }, hellfire: { harm: 3.6, hole: 3.4, leak: 0, fire: 0.3 }, gun: { harm: 0.8, hole: 1.4, leak: 0, fire: 0.05 }, bomb: { harm: 15, hole: 7, leak: 0.004, fire: 0.6 }, sdb: { harm: 3.4, hole: 2.8, leak: 0, fire: 0.25 },
    most: 8, snap: 34, breaks: 4, sinks: 0.5, seep: 0.35, doom: 0.011, fall: 6, fold: 0.6, folds: 0.017, tip: 0.0003, sag: 9 }, // folds: how fast its halves turn. breaks: so many torpedoes close together break its back. tip and sag: how far water in it tips it, and presses it down
  parts: PARTS, pieces: PIECES, sets: SETS, on: ON, pyre: [[8, 20, -20], [-10, 20, 90], [24, 26, 88], [4, 20, -90]], // pyre: where it burns once it is wrecked
  wound: { torpedo: [1.1, 16], missile: [1, 10], bomb: [1.3, 13], rocket: [0.3, 4], hellfire: [0.55, 5], sdb: [0.45, 5], gun: [0.15, 3.5], cook: [0.35, 9], magazine: [1.4, 38], wave: 0.8 },
  mend: { after: 15, teams: 3, rate: 0.01, douse: 0.012, burn: 0.0045, scorch: 0.003, spread: 0.012, fires: 6, hull: 0.05, patch: 0.02, pump: 0.0015 }, // as for the destroyer
  patrol: 7, dash: 15.5, accel: 0.22, turn: 0.034, helm: 0.35, room: 12, look: { from: 180, to: 1000, step: 90, side: 75 }, // speeds in m/s; helm: how fast its rudder goes over; look: how far ahead and to the sides it wants free water
  noise: [0.55, 0.026], hears: 0.6, // hears: it has no sonar of its own to speak of
  apart: 1500, again: 240, // metres from any submarine at the start; practice: seconds until the next one sails in
  stations: [[330, -260], [-330, -260], [0, 420]], // where its escorts sail, to starboard and astern of its middle
  // What it defends itself with (carrierguns.js). count: ready in each launcher; again: seconds until one more is; from, near: metres within which it is used; every: seconds between shots of
  // one launcher; chance: that a shot works while everything is whole
  essm: { count: 8, again: 28, from: 2100, near: 650, every: 2.6, chance: 0.26, speed: 480, boost: 330, turn: 2.4, life: 9, spare: 3, air: [2200, 300], airEvery: 9 }, // spare: so many it keeps for missiles, and doesn't use on aircraft; air: from and near for those
  ram: { count: 10, again: 20, from: 1050, near: 260, every: 1.6, chance: 0.22, speed: 430, boost: 420, turn: 3.2, life: 5, spare: 3, air: [850, 120], airEvery: 7 },
  ciws: { from: 850, low: 340, near: 130, burst: 1, busy: 1.5, chance: 0.15, arc: 1.9, sub: 850, bite: 2.6 }, // arc: how far to either side of the way it looks a gun can turn; sub, bite: at a boat on the surface, from how far, and what a burst takes off its hull
  sky: { chance: 0.293, covers: 900, big: 420, way: 4.2, meets: [2.9, 2.2], apart: 0.6 }, // at what falls from above, the orbital ship's missile and SLBMs: one missile from each launcher, so that half are stopped. covers, big: how near to it one of either must come down; way: seconds they fly, meets: before the blast
  jam: { on: 20, off: 40, reach: 600, chance: 0.5, near: 1300 }, // seconds its jammer runs and rests. While it runs, the light of the orbital ship finds nothing within `reach`, and missiles that home on the ship lose it this often
  orbit: { direct: 220, core: 480, harm: [78, 62], beyond: 0.45 }, // an orbital missile that comes down within `direct` metres of its middle destroys it. From there to `core` it takes this much off the hull, falling from the first number to the second, and further out this share of what other ships suffer
  // What a hit does on board (carrierdamage.js). bite: [harm in the middle, metres it reaches] to aircraft standing there, out of 100. burn: seconds until a wreck is pushed over the side; cook: how often one goes off
  bite: { missile: [150, 17], bomb: [190, 23], hellfire: [95, 8], sdb: [95, 9], rocket: [70, 7], gun: [45, 5], cook: [95, 16], magazine: [200, 45] }, burn: 45, cook: 0.33,
  magazine: { harm: 28, leak: 0.03, fuse: [2.5, 5], drown: 25 }, // wrecked, it blows up after `fuse` seconds. If it is only badly hurt, the crew has flooded it `drown` seconds later: it can't blow up any more, but arming aircraft is slow from then on
  level: { rate: 0.0005, most: 0.075, cost: 0.7 }, // flooding the other side against a list: how fast, how much of it the pumps can hold in all, and the water that takes
};
// How the computer commands a carrier, its aircraft (carriercaptain.js) and its escorts (escort.js). Metres and seconds
// Its aircraft don't come back once they are lost, so they stand more than a submarine's. dodge: how often a helicopter's flares draw a missile off; tough: how much of a missile hit a jet takes
export const WINGCRAFT = { dodge: 0.7, tough: 0.85 };
export const COMMAND = {
  torpedo: 1100, near: 1700, convoy: 13, limp: 10, zig: [38, 0.3], // it runs from a torpedo this near, and opens the distance to a submarine this near, no faster than its escorts can follow and with a bend this wide every so often. limp: its best speed while it is flooding
  forget: 150, solved: 0.6, radar: 3000, stealth: 1500, sees: { jet: 900, heli: 500, ship: 800 }, // how long it remembers where a submarine was; how far off its radar finds aircraft and jets; how much of the sea each of them looks over
  shallow: 24, awash: 6, strike: 25, // jets go for what is no deeper than this, and that was seen no longer ago
  far: { heli: 2000 }, fuel: { jet: [35, 140], heli: [15, 45] }, hurt: 50, // how far out helicopters are sent; to come home in time: seconds to spare, and metres a second; and below this much of its strength an aircraft comes home
  stick: 14, least: 8, dwell: [70, 120], // how much an aircraft prefers what it is doing, for how long it does so at least, and how long it watches one area
  wary: [1300, 150, 40], // where an aircraft was lost: how wide, for how long and how much it keeps the others from there, unless that is right beside the ship
  flak: [1700, 70], // helicopters are kept this far from warships of the other side, and how much it keeps them away
  nuke: { from: 240, every: 200, chance: 0.3, clear: 1600, deep: 60 }, // for jets with nuclear bombs, if the host allows them: never nearer than this to its own group
  // react: before it acts on something new. gap: between launches. up: the most jets and helicopters in the air at once, unless something is close. ships: how much it wants to attack warships. share: whether ship, escorts and friends see at once what one of them sees
  skills: { calm: { react: 9, gap: 24, up: [4, 2], ships: 40, pack: 1, leash: 1000, share: false }, usual: { react: 5, gap: 14, up: [6, 3], ships: 58, pack: 2, leash: 1400, share: true }, fierce: { react: 2, gap: 8, up: [8, 4], ships: 72, pack: 2, leash: 1900, share: true } },
  // Escorts. ring: how far from the middle of the carrier. sweep: now and then one looks further out: how often, for how long and how far. ahead: how many seconds of its course each one thinks through. room: free water it wants between itself and another hull. cover: from this near they shoot at what is coming for the carrier, and how well
  escort: { ring: 420, spread: 0.85, sweep: { every: [50, 90], last: 75, out: 850 }, ahead: 44, step: 4, room: 90, cover: 700, aim: 0.5 },
};
export const seaRoom = () => WORLD.battleRadius - 150; // whales turn back here
// What the torpedo tubes can be loaded with, in the order the key steps through. All tubes hold the same kind.
export const LOADS = ['torpedo', 'tomahawk', 'needle', 'nuketorp'];
// With limited torpedoes every captain chooses what to take: so many of each, in the order of LOADS, and no more than RACKS.most together
export const RACKS = { most: 24, each: [24, 24, 24, NUKETORP.count], usual: [12, 4, 6, 2], bot: [17, 0, 6, 1], restock: 20 }; // each: and never more of one kind than this
export const cleanRacks = (r) => (Array.isArray(r) ? LOADS.map((_, i) => (Number.isInteger(r[i]) ? Math.min(RACKS.each[i], Math.max(0, r[i])) : 0)) : [...RACKS.usual]);
export const fitRacks = (r, off = []) => { let free = RACKS.most; return cleanRacks(r).map((n, i) => { const k = off.includes(LOADS[i]) ? 0 : Math.min(n, free); free -= k; return k; }); }; // what of it can be taken along
export const SWAP = { undo: 3 }; // changing takes as long as a reload. Coming back round to the first kind within this many seconds of the last press, it is still in the tubes
// A Tomahawk leaves a tube in a capsule that climbs to the surface by itself, and only there does the missile come out.
// So it can be fired from deep down, and it shows where the capsule came up and not where the boat is. It skims the
// sea, climbs over any land in its way, and dives on its target. It hits as hard as the missiles in the hatches.
export const TOMAHAWK = {
  count: 4, restock: 20, deepest: 120, minRange: 600, maxRange: 4500, speed: 150,
  // The capsule leaves the tube fast, runs on ahead, then curves upwards. Near the surface it opens and the booster takes over
  eject: 24, climb: 17, steep: 0.92, ahead: 0.9, curve: 0.5, veer: 0.7, light: 34, kick: 28, fastest: 44, // speeds in m/s, angles in radians, depth where the booster lights
  aim: 130, // aiming with the view raised by this much, in metres
  boost: 1.3, push: 2.1, // seconds the booster burns above the water, and then the second stage
  low: 60, clear: 40, dive: 0.75, // cruising height, height over land, and how steep the dive at the end is
  // Its own seeker: how far away it locks on to a boat on the surface, and to one at periscope depth. The one it was sent at it finds down to `dives` metres,
  // which is as deep as it goes itself. There it goes off
  seeSurfaced: 800, seeMast: 300, awash: 9, turn: 0.8, chase: 25, dives: 60, near: 150, swim: 0.95, last: 6, // `awash`: this shallow counts as surfaced; how fast it turns, and how long it can chase. In the sea it finds any boat this `near`, turns by `swim` and runs on for `last` seconds at most
  // In the sea decoys can fool it, but not as well as they fool a torpedo: `decoy` is the chance at best, less when loud or going straight on. Diving is better
  decoy: 0.6,
};
// Ballistic missiles, from the two bays behind the sail (practice uses them in turn), aimed at a spot on the map. The door opens at once and the missile
// leaves `prepare` seconds after the order, if the boat stays shallow. It goes off as a nuclear blast on the surface
// where it comes down. That reaches `radius` metres across and `safe` metres down.
export const ICBM = {
  count: 1, prepare: 40, doors: 8, flight: 20, // seconds from the order to the launch, and how long before the launch the bay door starts to open
  restock: 60, minRange: 500, radius: 400, safe: 150,
  // Ships: with their side within `wreck` metres they go down at once. From there to the edge of the blast they lose `near` of their hull, and beyond it the shockwave
  // takes less and less, starting at `ship` (a carrier `carrier` of all that), until it has died away at `reach`. from, speed: how big it is at first, and metres a second. parts: how much harder it is on masts and
  // radars than on the hull. boat, deep: what it takes off a submarine on the surface, and the depth where that ends. air: the same for aircraft, against JET.hp
  wreck: 300, shock: { reach: 800, from: 60, speed: 390, bend: 1.3, near: [90, 35], ship: 28, carrier: 0.7, parts: 1.8, boat: 12, deep: 25, air: 70 },
  damage: 140, edge: 0.8, deep: 0.75, // full damage at the centre, and the share of it lost at the rim and just above the safe depth
  abort: 36, // diving deeper than this before it leaves calls the launch off
  saves: 5, // seconds saved when the silo already stands open
  cloud: 170, // seconds until the last of its smoke has blown away
  open: 7.5, stay: 3, shut: 5, // seconds the door takes to open, stays open after the launch, and takes to close
  exposed: 15, // the launch shows you to everyone for this long
};
// The other bay holds one that comes down, sinks and goes off as deep as its captain set it: just above the sea floor, or higher up, to `highest` metres.
// Deep down it is the opposite of the first: it catches those who hide in the deep, and hardly reaches those near the surface. Set shallow it spares nobody
// close by and its burst and wave are at their biggest, but the deep is safer from it.
export const DEEPNUKE = {
  count: 1, spare: 14, highest: 50, shallowest: 64, sink: 72, minRange: 650, // metres kept above the sea floor, the least depth it can be set to and the least depth of sea it needs, and metres a second on the way down
  damage: 140, core: 200, radius: 600, // full damage within `core` metres, which is the blast itself, then less, out to `radius`
  calm: [20, 90], top: 0.2, // from the deeper of these up to the shallower a boat takes less and less of it, down to this share
  shade: 0.35, // the share that reaches you with rock in between
};
// How deep it goes off: as deep as it was set (`set`, in metres, or nothing for the sea floor), where the sea is `sea` metres deep
export const deepestBurst = (sea) => Math.max(5, sea - DEEPNUKE.spare);
export const burstAt = (set, sea) => { const most = deepestBurst(sea); return Number.isFinite(set) ? clamp(set, Math.min(DEEPNUKE.highest, most), most) : most; };
// Near the surface a boat takes less of it, unless the blast is up there as well: `from` is how deep that was. Within `core` metres of a shallow one there is no shelter
export const deepShelter = (distance, depth, from = Infinity) => { const N = DEEPNUKE; return Math.max(N.top + (1 - N.top) * clamp((depth - N.calm[0]) / (N.calm[1] - N.calm[0]), 0, 1), clamp((N.core - from) / (N.core - N.highest), 0, 1) * clamp(2 - distance / N.core, 0, 1)); };
export function deepDamage(distance, depth, from) {
  const N = DEEPNUKE; if (distance >= N.radius) return 0;
  return N.damage * Math.min(1, 1 - (distance - N.core) / (N.radius - N.core)) * deepShelter(distance, depth, from);
}
// The tidal wave that runs out from the blast. It rocks and carries boats near the surface but does not harm them.
export const TIDE = { speed: 52, from: 30, reach: 2300, high: 24, width: 46, deep: 45, push: 26, roll: 0.55, damage: 25, near: 300 }; // `damage`: hull lost when it breaks over a boat on the surface, only within `near` metres
// How high the sea stands `r` metres from the blast, `age` seconds after it: a steep crest with a trough behind it
// `size` is 1, or ORBITAL.wave for the bigger one from the orbital ship: that much higher and wider, and it goes on that much further
export function tideAt(r, age, size = 1) {
  const R = TIDE.from + TIDE.speed * age, u = (r - R) / (TIDE.width * size), left = 1 - R / (TIDE.reach * size);
  if (age <= 0 || left <= 0 || u > 3 || u < -7) return 0;
  const front = u > 0 ? u * 1.7 : u;
  return TIDE.high * size * Math.min(1, age / (size > 1 ? 5 : 1.5)) ** size * Math.exp(-R / (1100 * size)) * Math.min(1, left * 4) * (Math.exp(-front * front) - 0.35 * Math.exp(-(((u + 2.3) / 1.4) ** 2)));
}
export function tideDamage(distance, depth) {
  return distance > TIDE.near ? 0 : TIDE.damage * (1 - 0.5 * (distance / TIDE.near)) * Math.max(0, 1 - Math.max(0, depth) / TIDE.deep);
}
// The great wave from a deep blast, which begins when what is left of it breaks out at the surface. It is higher and slower than the
// tidal wave above, and it breaks ships as well: those near the middle go down, the others lose less the further off they are.
// The view draws it from GREAT in water.js, which has the same speed and size.
export const DEEPWAVE = { speed: 27, from: 30, reach: 2000, front: 112, back: 160, build: 5.5, deep: 60, push: 9, roll: 0.22, near: 300, core: 110, harm: [70, 20] };
export function deepWaveAt(r, age) { // 0 to 1, how much of its full height stands there
  const W = DEEPWAVE, R = W.from + W.speed * age, u = r - R; if (age <= 0 || R > W.reach) return 0;
  return Math.min(1, age / W.build) * Math.exp(-Math.max(0, R - 230) / 1000) * Math.min(1, (W.reach - R) / 500) * Math.exp(-((u / (u > 0 ? W.front : W.back)) ** 2));
}
export const shipWaveDamage = (distance) => { const W = DEEPWAVE; return distance > W.near ? 0 : distance <= W.core ? 100 : W.harm[0] + (W.harm[1] - W.harm[0]) * ((distance - W.core) / (W.near - W.core)); };
// The blast was first drawn slower than this. How many times as fast it now falls in, and as fast what is left climbs until it breaks out
export const DEEPPACE = { fall: 1.8, climb: 2.3 };
// Seconds from a deep blast until it breaks out at the surface: it falls in, and then what is left climbs. It follows PLUME, PUSH and
// domeAt in deepnuke.js. y: height of the blast (negative). ground: height of the sea floor under it
// A smaller blast than that of a deep SLBM, less than `depth` times its size below the sea, does not fall in: the hollow reaches the surface and it blows straight out, `after` seconds times the root of its size later
export const VENT = { depth: 125, after: 0.35 }, vents = (y, size = 1) => -y < VENT.depth * size;
// How much of a blast under water still shows at the surface, by how deep it went off: all of it within `all` metres, then less and less, down to
// `least` from `none` metres. The column, the dome, the wave and the harm they do all go by it. What it does under water does not
export const MUFFLE = { all: 50, none: 400, least: 0.08, bend: 1.9 };
export const surfaceShare = (y) => { const M = MUFFLE; return M.least + (1 - M.least) * Math.min(1, Math.max(0, 1 - (-y - M.all) / (M.none - M.all))) ** M.bend; };
export const plumeLeft = (share) => 0.44 * (0.3 + 0.7 * share); // how much of its size the plume still has when it gets to the surface: from deep down it has mixed with the sea
// size: as NUKETORP.size. A smaller one is the same thing, that much smaller and quicker
export function surfacesAfter(y, ground, size = 1, share = surfaceShare(y)) {
  if (vents(y, size)) return VENT.after * Math.sqrt(size);
  if (size !== 1) return surfacesAfter(y / size, ground / size, 1, share) * Math.sqrt(size);
  const ease = (a, b, x) => { const q = clamp((x - a) / (b - a), 0, 1); return q * q * (3 - 2 * q); }, depth = -(y + 40 * ease(1.1, 0.35, (y - ground) / 200)), fallen = 6.25, push = 1.1; let up = 0;
  for (let i = 0; i < 400; i++) {
    const t = i * 0.1, done = Math.min(1, up / Math.max(30, depth - 24)), R = 77 * (1 - Math.exp(-(t + 0.1) / 0.5)) * (1 + 0.12 * Math.exp(-t / 2.4) * Math.cos(t * 2.3)) * (1 - (1 - plumeLeft(share)) * done);
    if (i && up + R * 1.5 > depth + 74 * (3.1 / 4.2) ** 3 * share) return fallen / DEEPPACE.fall + (t + push) / DEEPPACE.climb;
    up += 35 * (1 - Math.exp(-t / 1.1)) * (1 - 0.4 * done + 1.7 * ease(0.72, 1, done)) * 0.1;
  }
  return fallen / DEEPPACE.fall + (40 + push) / DEEPPACE.climb;
}
// A strike plan: targets for the cruise missiles and both nuclear missiles, picked on the map beforehand. Both nukes get ready at once and leave `apart` seconds
// after each other. Together, the first cruise missile leaves `lead` seconds before the first nuke, when its door stands open. A cruise missile goes off `depth` metres down
export const PLAN = { apart: 3, lead: 1, depth: 15, cruise: 12, nukes: 16 }; // no more than this many at once, one for each hatch
export function nuclearDamage(distance, depth) {
  if (distance > ICBM.radius || depth >= ICBM.safe) return 0;
  return ICBM.damage * (1 - ICBM.edge * (distance / ICBM.radius) ** 2) * (1 - ICBM.deep * (Math.max(0, depth) / ICBM.safe) ** 2);
}
// The orbital ship, a match option (src/sim/orbital.js). It is `high` metres up, its light finds boats down to `sees` metres and within `width`
// of a sheet. `first`: seconds before it starts, `gap`: between two passes (`speed`: how fast it drifts over the map, `chase`: when it is after an open missile door. Its light only reaches `range` metres from the spot below it), `rest`: after a shot. From the find the missile waits `lock` seconds and
// falls for `fall`. The blast sinks anything on the surface within `core`, and still does `slight` harm at `edge`; right under it, it reaches `under`
// metres down, but further out than about `drop` only `around`. The shock front goes `shock` metres a second.
export const ORBITAL = { high: 3000, sees: 80, width: 34, first: 40, gap: 5, rest: 30, lock: 3, fall: 13, speed: 25, chase: 70, range: 1300, turn: 0.004, damage: 160, core: 480, slight: 4, edge: 2620, under: 150, around: 50, drop: 260, shock: 650, wave: 2.7,
  // It hears a boat within `hears` metres that is louder than `loud` and no deeper than `ear`, but only roughly where: up to `rough` metres off. That draws its next pass
  hears: 2400, loud: 0.6, ear: 80, rough: 600,
  // A nuke sent at it takes `climb` seconds. It fires three interceptors at it, each under way for `dart` seconds and meeting it at `meets`; all together they stop `saved` of them.
  // Hit, it falls for `down` seconds, and comes down within `astray` metres with a blast `crash` times that of its missile
  climb: 14, meets: [8.2, 10.6, 12.8], dart: 2, saved: 0.6, down: 24, astray: [450, 1000], crash: 0.72,
  // Its next pass is settled `lead` seconds before it starts, and whoever has a radar plane sees it from then on. A smaller missile that hits the lamps its light comes from (`eye`: metres below
  // its middle, and ahead of it) puts the light out for `blind` seconds. It shoots at a missile from a jet twice, at `parry` of its way, and stops as many of them as of the nukes
  lead: 10, blind: 45, eye: [152, 143], parry: [0.55, 0.82],
  dash: 0.8 }; // a hypersonic is too fast for more than one try, at this share of its flight. It is stopped as seldom as by an anti-missile missile (HYPER.caught)
// The canister launcher: 24 tubes on a lift under two deck doors. It only works on the surface, and empties half its tubes in
// one volley, a canister every `every` seconds. A charge throws each one out; it has no motor, so it flies a plain arc.
// They come down spread out round the aim point, sink, and go off beside a hull, at their set depth or on the sea floor.
export const ROCKETS = {
  count: 12, salvos: 3, reload: 45, restock: 20, minRange: 150, maxRange: 1400, // nearer than minRange its own boat would be hurt by them
  awash: 4.5, fold: 8, // it can be raised this shallow, and folds away when the boat goes deeper than `fold`
  open: 0.8, rise: 1.1, turn: 3, tilt: 1.5, tilted: 0.559, every: 0.15, // seconds to open and to rise, radians a second to turn and tilt, how far it tilts up, seconds between canisters
  spread: 64, close: 0.85, blast: 38, damage: 21, near: 13, deepest: 100, sink: 24, // close: at the shortest range they come down this much nearer together; near: how near a hull one goes off, the deepest one can go, and how fast it sinks
  fall: 14, heard: 3000, // fall: how hard gravity pulls on the arc, a little more than in life so that it is not too slow a fight
};
// What the launcher can hold: canisters, missiles against aircraft, missiles against missiles, or a close-in gun (skypod.js). Changing it takes `swap` seconds, with
// the launcher folded away. The last three stay up for as long as the boat is on the surface, look round and fire by themselves.
//   from, near: how far off they reach; low: how far off they make out what skims the sea or is small; every: seconds between shots; at: how many targets at a time; again: seconds until another one at the same aircraft, or the same jet; jets: from how far it makes out a jet
//   turn, tilt: radians a second; el: how far down and up they tilt; off: how far from straight ahead a missile can leave; cover: a missile coming down this close to the boat is one to stop
//   still: how long it does not move after a shot, so that the missile leaves its cell straight; ready: seconds until the first covers are open
export const PODS = ['rockets', 'podair', 'podshield', 'podgun'];
export const SKYPOD = {
  restock: 30, flare: 4, heard: 2200,
  look: { wide: 2.5, pace: 0.33, turn: 0.8 }, // the search: how far to either side, how fast it swings to and fro, and its top speed
  podair: { count: 12, from: 1600, near: 150, every: 0.9, at: 3, again: [5, 2.5], jets: 1600, turn: 2.4, tilt: 1.5, el: [0.2, 0.559], off: 0.3, still: 0.22, ready: 0.3 },
  podshield: { count: 21, from: 1200, near: 110, low: 750, every: 0.75, at: 3, turn: 2.8, tilt: 1.8, el: [0.05, 0.5], off: 0.35, cover: 260, chance: 0.5, speed: 640, boost: 900, steer: 3.2, life: 5 },
  // burst: seconds until a burst tells, busy: until the next one. air, airChance, harm: against aircraft, and jetChance: how often a burst finds a jet. sub, bite: at a boat on the surface, and what a burst takes off its hull
  podgun: { count: 24, from: 950, near: 80, low: 600, burst: 0.9, busy: 1.25, chance: 0.3, turn: 3.2, tilt: 2.6, el: [-0.12, 1.3], off: 0.07, cover: 160, air: 650, airChance: 0.2, jetChance: 0.45, harm: [24, 48], sub: 600, bite: 1.6 },
};
export const rocketTime = (d) => Math.sqrt((2 * d * Math.tan(ROCKETS.tilted)) / ROCKETS.fall); // seconds from the box to the water
// Anti-missile missiles shoot down missiles in the air. The chance is best when fired `early` or more seconds before
// the missile arrives, and falls towards `least` with only `late` seconds left.
export const ANTI = {
  count: 6, cooldown: 2, restock: 20, depth: 60, range: 1500, speed: 520, rise: 45,
  chance: 0.8, least: 0.3, early: 4.8, late: 2.2, low: 14, // it cannot hit anything lower than this
  heard: 1800, exposed: 4, // launching shows you to enemies this near, for this many seconds
  threat: 200, // a missile coming down this close to a boat counts as heading for it
};
// A torpedo falls for a decoy by chance: `best` at most, less if it was already close to its target, if the target is
// loud, or if the target carries straight on. Never less than `worst`.
// Two launches are ready at a time, `gap` seconds apart. `reload` seconds after the last one both are ready again, whether one was used or two
export const DECOY = {
  ready: 2, gap: 3, reload: 14, restock: 20, life: 22, range: 450, fade: 1.5, best: 0.92, worst: 0.25,
  late: { from: 260, to: 100, cost: 0.4 }, loud: { from: 0.33, to: 0.8, cost: 0.3 }, straight: { turn: 0.12, cost: 0.12 },
};
// Hiding in the terrain. Creeping close to the sea floor blurs a boat into the echoes and the noise coming off it.
// Anyone this `near` is always found, or only once `close` when there is rock in between: sound finds its way round that near.
export const COVER = { floor: 25, fade: 15, speed: 0.3, hear: 0.55, ping: 0.6, near: 260, close: 100, remember: 20 };
export const PING = { cooldown: 12, range: 2600, soundSpeed: 1500 };
// The points of light a ping leaves last `linger` seconds if you lie still, and wear off up to 1 + `rush` times
// faster as you speed up. On a submarine they wear off as much again for its own speed.
export const PRINT = { linger: 300, rush: 9 };
// The SeaScan: a drone from a tube in the bow that follows the sea floor at a set height and charts it
export const SCAN = {
  stops: 12, // places on one route
  height: 28, speed: 36, turn: 1.1, climb: 32, life: 180, reload: 60, launch: 2.8, // seconds to slide out of its tube
  swath: 105, // how far to each side it charts
  // Distances here are measured along the map, because it hugs the floor and most submarines run far above it
  sight: 250, creeping: 120, // it finds submarines this near, or this near when they hide against the sea floor
  mines: 250, // it finds enemy mines this near. It only marks them, and they leave it alone
  watch: 0.5, // left alone it stops and keeps watch, which drains the battery at this rate
  // Sounding like a submarine, it also handles like one: slow, with a throttle, a rudder and a depth to hold. It is a
  // little louder than a submarine at the same throttle, so that it draws attention, and finds nothing meanwhile.
  lure: { speed: 10 * KNOT, accel: 1.1, turn: 0.16, throttle: 4, louder: 0.2 },
  pinged: 0.6, shown: 7, // an enemy ping finds it from this share of the usual distance, for this many seconds
  seen: 250, blast: 45, // how near others must be to find it, and how near a blast must be to wreck it
  tube: { x: 3.07, y: -0.81, z: -25.93 }, // where it lies in the bow (bow negative), and the way out: outwards and a little down
  out: 0.307, down: 0.073, bore: 0.82,
};
// Sonar mines hang where they were let go. While an enemy is in range one pings now and then, which shows its
// owner where they are. A slow boat is only found from `near`, one at full speed from `far`. The enemy learns
// roughly where the mine is from the first ping, and exactly from the second.
export const MINE = {
  count: 4, cooldown: 3, arm: 5, near: 150, far: 600, every: 10, hold: 6, error: 130,
  fuse: 70, damage: 37, blast: 45, // it goes off this close to an enemy's hull, and is wrecked by a blast this close to it
  seen: 90, // its own light can be made out from here
};
// The radio buoy, let go like the real SLOT 281: from down to 150 m, at up to 15 knots. It floats up, puts out an aerial and links the boat with aircraft
export const BUOY = { count: 3, deepest: 150, fastest: 15 * KNOT, rise: 7, start: 2, life: 480, boat: 10, cooldown: 5, restock: 20, cable: 800, hold: 3, drag: 10 * KNOT, grace: 6 }; // cable: how far the boat can go from it before it has to drag it along, no faster than `drag`, or for `grace` seconds; hold: seconds the cable stands more than the top speed; rise: metres a second; start: seconds at the surface before it works; life: seconds of battery; boat: how long a call without one shows your submarine
// The radar plane: once a round, for five minutes, over one part of the map. Satellites miss a silent boat deeper than 100 m; this misses every boat deeper than 50 m
export const AWACS = { count: 1, stay: 300, height: 380, speed: 105, circle: 620, turn: 0.24, sees: 1300, depth: 50, every: 4, error: 70, restock: 45, flares: 2 };
// The helicopter: for two minutes, to a spot on the map that you can move while you have contact with it, then not again for five
// minutes. It dips a sonar into the sea and drops homing torpedoes on what that finds, and fires Hellfires at what is on the surface
export const HELI = {
  stay: 120, again: 300, from: 1500, cruise: 60, hover: 20, speed: 78, dash: 42, accel: 14, brake: 13, turn: 1.1, shallow: 25,
  dip: 45, lower: 3, reel: 1.6, every: 1.8, pings: 3, reach: 420, finds: 0.75, shows: 6, // reach: how far off that sonar finds a boat; less for one that is hiding
  flares: 6, dodge: 0.5, // dodge: how often its flares draw a missile away
  torpedo: { count: 2, harm: 30, life: 45, short: 120, miss: 14, sink: 11 }, // short: how far from the boat it is let go; sink: metres a second under its parachute
  hellfire: { count: 2, harm: 18, range: 950, near: 90, every: 7, speed: 240, boost: 200, turn: 1.6, awash: 5, life: 9, mark: 170 }, // awash: boats no deeper than this can be hit; mark: a ship this near the spot you pick becomes its target
  guns: { range: 150, every: 1.9, burst: 1.1, chance: 0.5, harm: [14, 26] }, // door guns, only against other helicopters: a hit takes this much of its 100
  // The same guns with a player behind one. rate: rounds a second; heat, cool: seconds of fire until it is too hot, and until it is cold again; again: how cool it has to be to go on. arc: how far from the nose it can point;
  // up, down: and how high and low. harm, ship, sub: what two rounds do to an aircraft and to a hull of 100, which they never bring below `spare`. What they do on a warship is in rake.js. mine, buoy: pairs that destroy one, `small` metres round it, a mine no deeper than `deep`
  manned: { rate: 50, speed: 830, range: 620, spread: 0.007, heat: 5, cool: 6, again: 0.4, arc: [0.45, 2.45], up: 0.27, down: 1.1, harm: 1.7, ship: 0.01, sub: 0.05, spare: 10, mine: 8, buoy: 4, small: 2.6, deep: 3.2, every: 1.2 },
  heard: 1200, heardTo: 60, // boats no deeper than this hear it
};
// A player at the stick of it. Speeds in m/s, heights in metres
export const PILOT = {
  decoy: 320, // while its captain is at the stick, a submarine drops a decoy at a torpedo that homes on it and is this near. Later, a decoy works less often
  ahead: 78, astern: 22, aside: 28, turn: 1.5, climb: 12, sink: 10, floor: 9, ceiling: 160, over: 48, // over: how high it stays above a ship
  aim: 0.7, // Hellfires leave towards a target this near to straight ahead
  dip: { speed: 6, high: 40 }, drop: { every: 2, far: 500, high: 90 }, // the sonar goes down, and a torpedo is let go, no higher than this
  sees: 2000, mast: 500, // how far off it makes out a boat on the surface, and a mast
  grace: 1.5, idle: 2.5, // seconds without a link, and without a word from the player, before the crew takes over
};
export const SAM = { count: 8, cooldown: 4, depth: 60, range: 2400, rise: 45, speed: 340, chase: 480, boost: 260, turn: 2.4, life: 14, fuse: 9, warned: 260, restock: 20 };
// The fighter jet: one at a time for each player, for five minutes, and the next one five minutes after it is gone. It is stealthy, so its
// weapons are all inside. Speeds in m/s; `load`: how hard it can turn, in g; `quick`: flat out, and `fast`: with the afterburner, which uses its fuel `thirst` times as fast; `dash`: how fast the computer arrives; `mach`: the speed of sound; `patrol`: a circle 1.6 km across. `turn` and `load` are beyond a real jet's, for its nozzles point up and down
export const JET = {
  stay: 300, again: 300, patrol: 800, cruise: 160, quick: 195, dash: 240, fast: 380, mach: 343, thirst: 3, slow: 105, accel: 24, burn: 42, brake: 28, turn: 1.1, load: 13, rolls: 4.2, high: 300, floor: 30, ceiling: 1500, thin: 1100, over: 60, beyond: 0.45, // thin: from here up the engines lose power, until there is none to spare at the ceiling; beyond: how far past the battle area it may go, as a share of the way to the end of the map
  sees: 2400, stealth: 1300, boats: 2000, mast: 900, shows: 4, hunts: 6, // how far off it makes out aircraft, other jets, boats on the surface and masts. hunts: for so many seconds it keeps after a boat that gave itself away by firing, or that its submarine had fixed
  heard: 1900, boom: 4500, bay: 0.45, // boom: how far off boats near the surface hear it when it is faster than sound; bay: seconds its doors take before anything leaves
  hp: { jet: 165, heli: 90, plane: 170 },
  wound: { engine: 0.3, wing: 0.13, piece: 0.2, system: 0.22, down: 25, relight: 12, guns: 0.3, wild: 0.3, missile: [50, 122], bits: 4 }, // guns stop a jet's systems long before they destroy it. engine, wing: what one hit of two rounds does to them; piece, system: how often it takes off the flap or tailplane, or stops the gun, jammer, weapon bays or fuel tank it struck; down: seconds until those work again, and relight: until an engine that went out starts again, once; guns: how much of a round's harm counts towards destroying it; wild: it can no longer be flown when it turns worse than this. missile: per cent of a whole jet that one takes, so that a sound jet gets home from most of them, and in how many places it is hit
  clash: { clip: [12, 34], body: [45, 110], tear: [0.2, 0.9], much: 1.6, shorn: 0.6, spin: 3.2, again: 1.2, look: 24, near: 48, ahead: 2.6, range: 900 }, // jets that touch another aircraft. clip, body: per cent of a whole jet that it costs, where only a wing or the tail was touched, and where something went into the body; tear: how often a wing comes off, at its tip and at its root; much: how hard its parts are hit; shorn: how often one that is blown apart loses both wings and not just one. look: metres further along that decide how deep they go; near, ahead: the computer turns away from anything that will pass closer than this within so many seconds
  gun: { rounds: 480, rate: 60, speed: 1050, life: 0.95, spread: 0.0035, harm: 19, sub: 0.2, ship: 0.08 }, // as many as an F-22 has, eight seconds of fire. harm: two rounds on an aircraft; sub and ship: on a hull of 100
  strafe: { from: 800, till: 260, high: 260, pace: 135, out: 5, least: 90, worn: 60 }, // the computer's gun passes at a warship, once its other weapons are gone: it fires from this far until that near, starts from this high, and flies on for `out` seconds before it turns. least: rounds, worn: how whole it has to be
  radar: { range: 2200, near: 260, cone: 1, speed: 540, boost: 360, turn: 1.9, life: 9, fuse: 9 },
  sky: { range: 2200, cone: 0.8, close: 400, shallow: 50 }, // a radar missile sent up at the orbital ship: from how far, and how near the nose has to point at it. close, shallow: the computer only does it for a boat this near to a scan, or no deeper than this
  heat: { count: 2, range: 950, near: 70, cone: 1.3, speed: 500, boost: 450, turn: 2.7, life: 5, fuse: 8 },
  ship: { range: 3200, near: 350, cone: 1.2, speed: 205, boost: 90, turn: 0.9, life: 24, skim: 7, awash: 6, sub: 56 }, // skim: metres above the sea; sub: harm to a boat on the surface
  bomb: { fall: 150, blast: 40, sub: 88, deep: 24, reach: 1.25 }, // fall: its fastest, downwards; blast: metres; deep: how far down it does harm; reach: how far it can steer, beside where it would fall by itself
  sdb: { fall: 48, blast: 16, sub: 20, deep: 10, reach: 1.3 },
  nuke: { fall: 42, deep: 60, safe: 820, reach: 0.9, wait: 12 }, // comes down on a parachute. As wide a blast as an SLBM, but it goes off on the surface and does not reach as deep. safe: the computer drops none nearer to its own side
  flares: { count: 8, every: 1.5, burn: 1.6, chance: 0.75, near: 620 }, jam: { on: 6, every: 20, chance: 0.75, near: 1300 }, // one chance at each missile: flares at those that follow heat, the jammer at those with radar
  door: { range: 260, chance: 0.3, harm: [14, 24] }, // the door guns of a helicopter it comes close to
  loads: { air: ['radar', 4], ship: ['ship', 2], bomb: ['bomb', 2], sdb: ['sdb', 8], nuke: ['nuke', 2] }, // [weapon, how many]. Each comes with two heat seekers and the gun
  sam: { count: 5, every: 30, range: 1500, near: 300 }, ciws: { from: 700, busy: 1.4, chance: 0.14, jet: 0.45, counts: 0.55, harm: [28, 55] }, // what a destroyer has against jets. Close-in guns, on every ship and boat: chance: how often a burst finds a helicopter, and jet: a jet; counts: how much of that harm goes towards destroying a jet, which is more than of a jet's own gun (`guns` above)
  hover: { range: 1300, chance: 0.22, low: 25, clutter: 0.55, aims: 4, every: 9, skims: 14 }, // and against helicopters, with the same missiles and guns. Lower than `low` metres its radar loses them among the waves, and they get this much nearer before it can send a missile. aims: seconds of warning before the first one; every: seconds between them; skims: how low the crew flies near one by themselves
  bots: { from: 150, every: [70, 170], nuke: 0.12 }, // the computer's captains: from when on, how often they think of it, and how often it carries nuclear bombs
};
// Holding at periscope depth raises a mast and, every `time` seconds that it stays up, downloads rough enemy positions, all over the map
export const SATELLITE = { time: 60, error: 230, shown: 20, depth: 60 };
// From how far submarines see each other's hull on the surface (shallower than `awash`), or a raised mast. On a small map never from more than `most` of the way
// from its middle to its edge. The lookouts of a destroyer stand higher and see further
export const SIGHT = { awash: 9, hull: 1100, mast: 600, most: 0.5, lookout: { hull: 2600, mast: 1200 } };
export const sightOf = (range) => Math.min(range, WORLD.battleRadius * SIGHT.most);
export const DAMAGE_CONTROL = { cooldown: 60, duration: 4 };
export const BLOW = { cooldown: 60, duration: 16 };
// Ice on the sea (icecover.js, icebreak.js), metres and seconds. easy, slow, blow: how thick it may be for a boat to come up through it at any time, when it lies almost still (`still`, m/s)
// and pushes for about `time` seconds, and with an emergency blow at more than `hard` m/s, which takes `harm` off the hull. heavy: what each step of flooding takes off all three. slush: less than this
// is no ice to speak of. long, wide: of the opening it leaves. heard, groan, seen: how far off breaking and pressing are heard, and from where one knows of an opening. blast: a warhead opens no thicker ice
// cover: within `near` metres under it and slower than `speed` a boat is hard to find with a ping, and a little harder to hear. sound: what the edge drowns, and the calm under closed ice adds. crack: new openings at this share of the round
export const ICE = { easy: 0.9, slow: 1.8, blow: 3, still: 3 * KNOT, time: 8, hard: 6, harm: [5, 30], heavy: 0.18, slush: 0.12, long: 122, wide: 25, most: 90, heard: 2200, groan: 1400, seen: 1000, blast: 3.5, cover: { near: 25, fade: 15, speed: 0.3, ping: 0.6, hear: 0.88 }, sound: { din: 0.35, still: 0.25 }, seek: 0.7, crack: { at: 0.5, count: 5, long: 520, wide: 34, thick: 6 } };
// Emergency dive: the ballast tanks are flooded and the boat sinks at `rate` m/s, whatever its speed, until it is `depth` metres down. It stops
// `clear` metres above a sea floor that is nearer, looking `ahead` seconds along its course, and `spare` above what a damaged hull can stand
export const PLUNGE = { depth: 150, rate: 11, cooldown: 60, clear: 26, ahead: 14, spare: 8, least: 15, noise: 0.35 };
export const SYSTEM_REPAIR = 35;
export const SYSTEMS = ['engine', 'sonar', 'tubes', 'rudder'];
// What a hit can break, by where it lands along the hull (metres from the middle, bow negative)
// Sonar, torpedo room and missile tubes forward; reactor and engine room behind the silos
export const systemsAt = (z, { fore, aft } = USUAL.systems) => (z < fore[0] ? fore[1] : z > aft[0] ? aft[1] : SYSTEMS);

// Sweeps show everyone: the first `sweepLast` seconds before the time is up, but not in the first `sweepNever` of the round, then every
// `sweepEvery` seconds, and every `sweepSoon` seconds in the last `sweepLate`. limit: how long a round is unless the host picks another
// number of minutes, from least to most. A round without a limit has no sweeps
export const ROUND = { countdown: 6, sweepLast: 240, sweepNever: 0.6, sweepEvery: 60, sweepLate: 120, sweepSoon: 30, limit: 600, least: 5, most: 20, endPause: 7, maxRounds: 9 };
export function sweepsOf(limit) { // when they come, in seconds
  const out = []; if (limit === Infinity) return out;
  for (let t = Math.max(limit - ROUND.sweepLast, limit * ROUND.sweepNever); t < limit; t += t < limit - ROUND.sweepLate ? ROUND.sweepEvery : ROUND.sweepSoon) out.push(t);
  return out;
}

// Submarines to fight when practising alone. They have to be found by sonar, as in a real match.
export const PRACTICE = {
  respawn: 8,
  // They hold fire at first and leave gaps between shots, whoever is shooting
  peace: 25, between: 11, aimError: 0.07, decoyRange: 300,
  nuke: { from: 60, near: 620, far: 1300, slow: 16, clear: 480 }, // nuclear torpedoes: from when on, how far off and how slow their target has to be, and how far they stay from their own
  dodge: { chance: 0.55, from: 4.5, to: 2.5, hold: 5 }, // how often they throw a hard turn at a torpedo, how many seconds before it hits, and for how long
  // Missiles: they have to come up to launch, as you do, which gives them away
  raid: { reach: 70, between: 25, near: 500, depth: 24, give: 45, scatter: 85, hyper: 0.4, tight: 45 }, // reach: how deep a target may be for a cruise missile, hyper: how often a missile attack from far enough off is with hypersonics, and tight: their scatter
  duck: [0.8, 3], // how long before they turn away from a hypersonic missile
  antiDelay: [1.2, 3], antiRise: 100, // they take a moment to react to a missile, and only come up for it from this depth
  air: { from: 60, every: [90, 170], scatter: 220, shoots: 0.08 }, // when they start using radio buoys, how often, how far off they send the helicopter, and how readily they shoot at yours
  // The launcher in the deck. Canisters: how near and how deep the target has to be, and from how deep they come up for it. guard: how near an aircraft has to be for them to go
  // up and shoot at it, fear: for so many seconds after a missile came at them they are ready for more, stay: the longest they stay up, rest: until the next time
  deck: { from: 60, near: 260, far: 1150, deep: 92, rise: 115, think: 6, guard: 1700, fear: 25, canisters: 0.4, fond: 0.6, stay: 45, rest: 50, shy: 1500 },
  roam: 1300, // how far from the middle they search in a free for all
  search: { stagger: 25, remember: 90, alone: 900, patience: 150, reach: 0.85, brisk: 700 }, // as one side (search.js): seconds between setting out, how long the place where they last heard you is worth a look, and by how few of them, when they give up on a place, and from how far off they hurry there
  icbm: { from: 90, scatter: 160, react: [1.5, 5], heed: 0.65 }, // none in the first minute and a half. When one is launched at them, this share of them dive for safety after a moment
  // How each kind of captain fights. icbm: how often a missile attack is a ballistic one; thr: cruising speed; depth and sway, or floor: height above the ground;
  // react: seconds from hearing you to acting; reload, range: torpedoes; missiles: how often they choose them;
  // mineEvery: seconds between mines along their way; tailEvery: between those dropped in front of a pursuer;
  // pods: how often they go up to throw canisters when they could; canisters: how many of them take those along; guard: which load most of the others have
  // pingEvery: between pings when searching in a free for all
  captains: {
    hunter: { icbm: 0.2, thr: 2, depth: 80, sway: 30, react: 3, reload: 22, range: 1700, missiles: 0.08, salvo: 1, raidEvery: 90, mineEvery: [80, 130], tailEvery: 30, pingEvery: [30, 50], needles: 0.35, nukes: 0.12, pods: 0.3, guard: 'podair' }, // closes in with torpedoes, some of them Needles
    ghost: { thr: 2, floor: 20, react: 4, reload: 30, range: 1000, missiles: 0, salvo: 0, raidEvery: 0, mineEvery: [50, 80], tailEvery: 30 }, // hides on the sea floor and ambushes
    gunner: { icbm: 0.35, thr: 2, depth: 45, sway: 8, react: 4, reload: 40, range: 900, missiles: 0.85, salvo: 3, raidEvery: 40, mineEvery: [70, 110], tailEvery: 20, pingEvery: [50, 80], nukes: 0.15, pods: 0.35, guard: 'podshield' }, // keeps away and uses missiles
    trapper: { thr: 2, depth: 90, sway: 25, react: 4, reload: 38, range: 1300, missiles: 0.15, salvo: 1, raidEvery: 120, mineEvery: [25, 45], tailEvery: 12, pingEvery: [60, 90], pods: 0.3, guard: 'podgun' }, // lays mines and leads you over them
  },
  targets: [
    { id: 'enemy-1', name: 'Kestrel', color: '#ff8a50', distance: 1100 },
    { id: 'enemy-2', name: 'Marlin', color: '#8be05a', distance: 1500 },
    { id: 'enemy-3', name: 'Viper', color: '#e58bff', distance: 2000 },
  ],
};

export const PLAYER_COLORS = ['#4fc3f7', '#ff8a50', '#8be05a', '#e58bff'];

export const missileFlightTime = (range) => Math.max(5, range / MISSILE.speed);

export function noiseLevel(speed, depth) {
  const f = Math.min(1, Math.abs(speed) / SUB.vmax);
  const cavitating = Math.abs(speed) > cavitationSpeed(depth);
  return { noise: 0.08 + 0.75 * f ** 1.6 + (cavitating ? 0.25 : 0), cavitating };
}
// Silent running: the machinery is hushed, for as long as you like. Meanwhile the boat goes no faster than this throttle
// setting, and tubes and repairs wait. It takes `shift` seconds to begin or end, and only counts in part until then.
export const QUIET = { throttle: 2, shift: 4, hear: 0.5, seek: 0.65, unseen: 100, near: 150, still: 80 }; // heard from, and picked up by torpedoes from, this part of the usual distance. Deeper than `unseen` metres, satellites miss it.
// Others are only sure of it once they are `near`, and with its engine stopped they can neither hear nor see it until `still`
// Passive sonar. Listening tells you which way a sound comes from and how strong it is, never how far off it is. The
// bearing is out by up to `rough` radians for a faint sound and `fine` for a strong one, and is taken every `every` seconds.
export const LISTEN = {
  every: 3, rough: 0.14, fine: 0.03, reach: 1500, // reach: how far out the marker for a bearing is put. It says nothing about the enemy
  deaf: 0.65, silent: 0.35, // hearing lost to your own noise at full speed, and gained when you run silent
  solve: 12, // seconds a practice captain has to listen to a strong sound before it has worked out the place
};
// The towed array: microphones on a long cable, away from your own noise. Out, it hears further, astern as well, and works
// when the sonar in the bow is damaged. Meanwhile it holds the boat to this throttle setting and drags on it.
export const ARRAY = { length: 240, time: 10, hear: 1.6, throttle: 3, drag: 0.85, spare: 120 }; // time: seconds to pay out or reel in. spare: until you have another after cutting it loose
// `array` is how far out the towed array is, 0 to 1
export const hearingOf = (speed, quiet, array = 0) => (1 - LISTEN.deaf * Math.min(1, Math.abs(speed) / SUB.vmax)) * (1 + LISTEN.silent * quiet) * (1 + (ARRAY.hear - 1) * array);
export const heardFrom = (noise) => 350 + 2400 * noise;
export const hushed = (noise, quiet) => noise - ((1 - QUIET.hear) * quiet * heardFrom(noise)) / 2400;
export const cavitationSpeed = (depth) => SUB.vmax * (0.5 + 0.55 * Math.min(1, Math.max(0, depth) / 200));

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const wrapAngle = (a) => {
  a = (a + Math.PI) % (Math.PI * 2);
  return a < 0 ? a + Math.PI : a - Math.PI;
};
export const bearingTo = (ax, az, bx, bz) => Math.atan2(bx - ax, -(bz - az));
