// All numbers of the damage rules (docs/submarine-damage-design.md; what the larger boat changed is in docs/new-submarine.md). Provisional until they have been played.
// Metres, tonnes (a cubic metre of water is one), seconds. The same for players and computer boats
export const WEAPON = { // reach and force of what it does inside, `hole`: square metres in the pressure hull on average, 0: none
  torpedo: { reach: 8.5, force: 210, hole: 0.35 }, needle: { reach: 5, force: 300, hole: 0.25 }, missile: { reach: 10, force: 200, hole: 0.35 }, mine: { reach: 16, force: 110, hole: 0.15 }, rocket: { reach: 5, force: 120, hole: 0.1 },
  bomb: { reach: 9, force: 200, hole: 0.3 }, sdb: { reach: 5, force: 110, hole: 0.08 }, hellfire: { reach: 4.5, force: 130, hole: 0.08 }, jetmissile: { reach: 8, force: 190, hole: 0.3 }, gun: { reach: 3, force: 90, hole: 0.05 }, light: { reach: 6, force: 160, hole: 0.18 },
  cannon: { reach: 2, force: 25, hole: 0 }, podgun: { reach: 2, force: 25, hole: 0 }, collision: { reach: 6, force: 120, hole: 0.1 }, grounding: { reach: 6, force: 120, hole: 0.1 }, blast: { reach: 0, force: 30, hole: 0.04 }, // blast: nuclear, from afar: everywhere a little, and seams that open
};
export const D = {
  behind: 0.45, guard: 0.74, shell: 0.7, middle: 0.6, spread: 0.28, weaker: 1.18, mostHole: 1.3, // behind a bulkhead; protection of vital parts, and of missile tubes, which are thick steel; how much the middle of a part counts beside its nearest edge; how much holes differ; larger on a weakened hull
  seep: 0.05, close: 0.5, wall: 0.55, // a seep is for the pumps alone; what is wider can't be closed at sea; this near to a bulkhead both rooms are open
  disabled: 40, strength: 1.5, least: 10, // below this health it doesn't work; local strength lost for each point of hull; hits alone never take a room below this
  flow: 0.6, pumps: 4, reserve: 1 / 3, trimTanks: 200, planes: 35, planesMost: 700, sink: 200, sinkMost: 3.5, lift: 900, deepBlow: 250, // pumps: m3 a second, more than in the first design because the boat holds half as much again
  trim: 12, moment: 24000, level: 1200, list: 3, lostTrim: 25, // degrees, tonne metres; `level`: what the trim tanks balance
  linger: 12, // seconds without work before a team walks back
  doorKept: 16, // seconds a door stays open behind a repair team while it is dry there: its people come one after the other, and some seconds after the team of the rules
  doors: 2, held: 0.6, doorJam: 0.25, doorNear: 5, // seconds until doors shut after a breach; metres of water on one side that hold a door; chance and distance for one to jam
  dry: 10, // seconds after the water is gone until wet equipment runs again
  plug: [12, 34], twice: 1.8, pause: 5, patch: 6, // seconds for any hole and for each square metre of it, one team; two teams at one job; after a hit beside them; a patch this near to a new hit opens again by half
  mend: { place: 10, mast: 10, valve: 10, pump: 10, steer: 18, launcher: 18, big: 25, desk: 8, door: 8 }, fetch: 4,
  battery: 180, motor: 8, motorSpeed: 6, hand: 6, byHand: 0.8, helm: 10, diesel: 15, emergencyPump: 5,
  crush: { every: 4, slow: 2, fast: 6, fold: 25, room: 3 }, command: 0.75, weakest: 150,
};
// What makes the boat go on or not: harder to destroy than the rest
export const VITAL = /^(reactor|generator\.|turbine\.|gear|shaft|drive|switches|battery|helm|computers|pumps|hydraulics|blow|rams\.(port|star)|rudder|planes|sonar|steam\.|chillers|motor|diesel)/;
export const SHELL = /^(cruise|silo|sam|anti|tube|mine|seascan)[.]?/;
// Machines that stand a good deal of water, and what is electric and doesn't: metres over its middle, or over its top
export const SEALED = /^(pumps|hydraulics|chillers|blow|coolant\.|feed\.|condenser\.|turbine\.|gear|shaft|steam\.|reactor|flasks\.|compressors|rams\.|winch|lube|distiller|coldwater|exhaust|pressurizer|torpedo\.|mines\.|cruise\.|silo\.|sam\.|anti\.|tube\.|mine\.|seascan|launcher|trunk\.|motor)/;
export const GROUP = [[/^(pumps|blow|hydraulics|chillers|trunk|valve|flasks|plot\.star|coolant|feed|condenser|lube|compressors|cold|distiller|exhaust)/, 'pump'], [/^(cruise|silo|sam|anti|tube|decoy|mine|buoy|seascan)/, 'place'], [/^(scope|radar|radio|snorkel)/, 'mast'], [/^(rams|rudder|planes|bow|winch|array\.tube)/, 'steer'], [/^launcher/, 'launcher'], [/^(desk|screen|racks|plot|helm|table|tubes\.panel|cabinets|fans|air)/, 'desk'], [/./, 'big']];
// The order of work for each choice of the captain: what comes first. Holes that endanger the boat are before all of it
export const WANT = { balanced: null, flooding: /^(pumps|motor)/, propulsion: /^(turbine|gear|shaft|rams|steam|reactor|condenser|lube|feed|coolant|motor)/, power: /^(generator|switches|battery|diesel|reactor|steam)/, weapons: /^(cruise|silo|sam|anti|tube|tubes|launcher|mine|decoy|hydraulics|cabinets|desk\.(torpedoes|missiles|defence))/, sensors: /^(sonar|array|racks|scope|radar|radio|chillers|computers|desk\.(sonar|flank))/, depth: /^(rams|planes|blow|pumps|flasks|hydraulics|helm|plot\.star)/ };
