// Where every weapon leaves the submarine, shared by the rules and the model. Measured from the middle of the boat:
// x to starboard, y up, z towards the stern. Each list is in the order the weapons leave.
const pairs = (zs, x, y) => zs.flatMap((z) => [[-x, y, z], [x, y, z]]);
const along = (from, step, n) => Array.from({ length: n }, (_, i) => from + step * i);

export const CRUISE = pairs(along(-35.3, 1.62, 6), 0.982, 5.51); // square hatches on the bow
export const AIRDEFENCE = pairs(along(-31.9, 1.8, 4), 3.965, 3.965); // on the shoulders below them, leaning outwards by LEAN
export const LEAN = 0.349;
export const SILOS = pairs(along(-3.6, 2.75, 8), 1.5, 5.95); // two rows of eight behind the sail: port for the surface nuke, starboard for the deep one
export const COUNTERS = pairs([19.55, 20.75, 21.95], 0.74, 5.95); // anti-missile missiles
export const TUBES = [[-5.28, 0.37, -45], [5.28, 0.37, -45], [-5.1, -1.405, -45], [5.1, -1.405, -45]]; // torpedo tubes, two a side
export const SPLAY = 0.2; // how far the torpedo tubes point outwards
export const BUOYHATCH = [0, 5.95, -7.75];
export const DECOYS = along(33, 0.62, 5).flatMap((z, i) => [[4.05 - 0.064 * i, 2.15 - 0.034 * i, z], [-4.05 + 0.064 * i, 2.15 - 0.034 * i, z]]);
export const MINEPORTS = [[4.71, 0.66, 31.4], [-4.71, 0.66, 31.4]];

// The canister launcher: 24 tubes in three rows, on a lift behind the silos. Two volleys of twelve share them,
// taking every other tube. LAUNCHER measures from the middle of the boat; the tubes from the pin the box tilts on
export const LAUNCHER = { z: 26.2, back: 0.35, down: 3.83, up: 7.43, reach: 2.15 };
export const TUBEAT = (() => {
  const across = (c) => 1.173 - 0.335 * c, rows = [0.46, 0.8, 1.14], volley = (odd) => along(0, 1, 8).flatMap((c) => (c % 2 === odd ? [1] : [2, 0]).map((r) => [across(c), rows[r]]));
  return [...volley(0), ...volley(1)];
})();

// The missile defence launcher has 21 cells in six rows, and the close-in gun one muzzle. Measured like the tubes above, from the pin they tilt on; `up` is how high that is when it is raised
export const CELLAT = [3, 4, 3, 4, 3, 4].flatMap((n, r) => along(0, 1, n).map((c) => [(c - (n - 1) / 2) * 0.285, 0.525 - r * 0.212])), DECK = 5.93; // from the top row down
export const DECKGUN = { size: 0.88 }; // of the gun that ships carry, or it would not go under the doors
export const DEFENCE = { pin: 1.85 }; // how high its pin is above the platform
// The anti-air launcher: two boxes of six cells, their outer columns first and from the top row down, one side after the other
export const AIRAT = [0.47, 0, -0.47].flatMap((y) => [1.255, 0.775].flatMap((x) => [[x, y], [-x, y]])), AIRBOX = { pin: 1.95, reach: 2.0 };
export const MOUNTS = { podair: { ...LAUNCHER, back: 0, up: DECK + AIRBOX.pin, reach: AIRBOX.reach }, podshield: { ...LAUNCHER, back: 0, up: DECK + DEFENCE.pin, reach: 1.75 }, podgun: { ...LAUNCHER, back: 0, up: DECK + 1.75 * DECKGUN.size, reach: 2.4 * DECKGUN.size } };

// Hatches open before anything leaves. A weapon waits in its tube for `hold` seconds, moving with the boat, while its
// hatch opens, and the hatch shuts again a little later. `at` is where it waits.
export const HOLD = { cruise: 0.7, sam: 0.5, counter: 0.4, tube: 0.55, buoy: 0.8, mine: 0.6 };
export const openPort = (s, name, hold) => { (s.ports ??= new Map()).set(name, hold + 1.3); };
export function waits(o, s, dt) { // true while it is still in its tube
  if (!(o.hold > 0)) return false;
  o.hold -= dt;
  if (s?.alive) { Object.assign(o, outAt(s, o.at)); if (o.turned !== undefined) { o.hdg = s.hdg + o.turned; } }
  return o.hold > 0;
}
// Pushed out of its tube at `rate` metres a second. It stays in line with the tube, whatever the boat does, until all `long`
// metres of it are out. Then it keeps some of the boat's speed for a moment, until the sea has stopped it
export function rises(o, s, dt, rate, long, lean = 0) { // true while some of it is still inside
  const out = (o.out = (o.out ?? 0) + rate * dt), at = o.at;
  if (out < long && s?.alive) {
    Object.assign(o, outAt(s, [at[0] + Math.sign(at[0]) * Math.sin(lean) * out, at[1] + Math.cos(lean) * out, at[2]])); o.push = { x: Math.sin(s.hdg) * s.v, z: -Math.cos(s.hdg) * s.v };
    return true;
  }
  o.y += rate * dt;
  if (o.push) { const p = o.push, k = Math.exp(-dt * 1.6); o.x += p.x * dt; o.z += p.z * dt; p.x *= k; p.z *= k; }
  return false;
}
export const portsOf = (s) => (s.ports?.size ? { pt: [...s.ports.keys()] } : {}); // the ones standing open, for drawing

// A place on the boat, out in the sea
export function outAt(s, [x, y, z]) {
  const cp = Math.cos(s.pitch), sp = Math.sin(s.pitch), sin = Math.sin(s.hdg), cos = Math.cos(s.hdg), f = -z * cp - y * sp;
  return { x: s.x + sin * f + cos * x, y: s.y - z * sp + y * cp, z: s.z - cos * f + sin * x };
}
