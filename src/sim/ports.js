// Where every weapon leaves the submarine, shared by the rules and the model. Measured from the middle of the boat:
// x to starboard, y up, z towards the stern. Each list is in the order the weapons leave.
// The places come from the boat's description (src/boats/multipurpose.js). A second kind of submarine would need them asked for by boat; until there is one they are plain lists
import { USUAL } from '../boats/index.js';

const along = (from, step, n) => Array.from({ length: n }, (_, i) => from + step * i), P = USUAL.places;
export const PLACES = P; // by the letter that names them
export const CRUISE = P.c, AIRDEFENCE = P.s, SILOS = P.n, COUNTERS = P.a, TUBES = P.t, DECOYS = P.d, MINEPORTS = P.m, BUOYHATCH = P.b[0];
export const LEAN = USUAL.lean, SPLAY = USUAL.splay, LIES = USUAL.lies, SIZES = USUAL.sizes ?? null, ARRAYPORT = USUAL.array;

// The canister launcher: 24 tubes in three rows, on a lift behind the silos. Two volleys of twelve share them,
// taking every other tube. LAUNCHER measures from the middle of the boat; the tubes from the pin the box tilts on
export const LAUNCHER = { z: P.r[0][2], back: 0.35, down: P.r[0][1] - 2.1, up: P.r[0][1] + 1.5, reach: 2.15 };
export const TUBEAT = (() => {
  const across = (c) => 1.173 - 0.335 * c, rows = [0.46, 0.8, 1.14], volley = (odd) => along(0, 1, 8).flatMap((c) => (c % 2 === odd ? [1] : [2, 0]).map((r) => [across(c), rows[r]]));
  return [...volley(0), ...volley(1)];
})();

// The missile defence launcher has 21 cells in six rows, and the close-in gun one muzzle. Measured like the tubes above, from the pin they tilt on; `up` is how high that is when it is raised
export const CELLAT = [3, 4, 3, 4, 3, 4].flatMap((n, r) => along(0, 1, n).map((c) => [(c - (n - 1) / 2) * 0.285, 0.525 - r * 0.212])), DECK = P.r[0][1]; // from the top row down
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
// Out of a slanted tube with a lining of its own (a boat that says so with `tubes`): it keeps to the middle of the tube, whatever the boat does, until its tail is outside. True while some of it is inside
export const LANE = USUAL.tubes ? { long: USUAL.lies.tube + 5.6, mine: 2.2 } : null; // and a mine, from where it lies
export const MINEDIP = 0.0557; // how much a mine tube leads down towards the sea
export const laneAt = ([x, y, z], out) => [x + Math.sign(x) * out, y + MINEDIP * (P.m[0][0] - Math.abs(x) - out), z]; // along the middle of its tube
export function slides(o, s, dt, rate) {
  if (!LANE || !o.at || o.out >= LANE.long || !s?.alive) return false; const out = (o.out = Math.min(LANE.long, (o.out ?? 0) + rate * dt)), [x, y, z] = o.at, a = o.turned;
  Object.assign(o, outAt(s, [x + Math.sin(a) * out, y, z - Math.cos(a) * out])); o.hdg = s.hdg + a; o.pitch = s.pitch; return true;
}
export const portsOf = (s) => (s.ports?.size ? { pt: [...s.ports.keys()] } : {}); // the ones standing open, for drawing

// Where something is, for a message: to 10 cm, or to 1 cm close to whoever it is told where it has to pass through a narrow tube
const to = (k) => (o) => ({ x: Math.round(o.x * k) / k, y: Math.round(o.y * k) / k, z: Math.round(o.z * k) / k }), coarse = to(10), fine = to(100);
export const spotOf = (o, me) => (LANE && me && Math.hypot(o.x - me.x, o.y - me.y, o.z - me.z) < 150 ? fine : coarse)(o);

// A place on the boat, out in the sea
export function outAt(s, [x, y, z]) {
  const cp = Math.cos(s.pitch), sp = Math.sin(s.pitch), sin = Math.sin(s.hdg), cos = Math.cos(s.hdg), f = -z * cp - y * sp;
  return { x: s.x + sin * f + cos * x, y: s.y - z * sp + y * cp, z: s.z - cos * f + sin * x };
}
