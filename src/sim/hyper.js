// The hypersonic missile. It shares the twelve cruise hatches, climbs steeply under a booster that takes it through the speed of sound and far past
// it, and dives steeply on a spot settled before it left: nothing can turn it on the way. This file has its flight, and which hatch holds what.
import { HYPER, MISSILE, clamp } from './constants.js';
import { CRUISE } from './ports.js';
import { isLost } from './losses.js';

// ---- the flight ----------------------------------------------------------
const N = 240, CLEAR = 0.45, OUT = 24; // pieces the way is cut into, the seconds before its booster lights, and its speed as it leaves the water
// Up out of the sea, over, and down at a steep angle, as one curve: places the same distance apart along it. d: metres from where it leaves the
// water to the target. It goes into the sea a little short of that, and on down to it
export function planHyper(d, depth) {
  const K = HYPER, slope = Math.tan(K.dive), run = Math.min(60, (0.6 * depth) / slope), reach = d - run, top = clamp(330 + d * 0.13, 500, 1300);
  return { d, reach, run, depth, slope, sinkTime: depth / K.sink, ...pace([[0, 1], [reach * 0.05, top * 1.05], [reach - (top * 1.62) / slope, top * 1.62], [reach, 0]]) };
}
// Straight up at first and then leaning over, to something `d` metres away and `high` metres up, which it runs into at full speed
export const planUp = (d, high) => ({ d, reach: d, run: 0, depth: 0, slope: 1, sinkTime: 0, ...pace([[0, 1], [0, high * 0.32], [d * 0.55, high * 0.62], [d, high]]) });
// The way along a curve through P, and how fast it goes
function pace(P) {
  const K = HYPER, at = (k, i) => (1 - k) ** 3 * P[0][i] + 3 * k * (1 - k) ** 2 * P[1][i] + 3 * k * k * (1 - k) * P[2][i] + k ** 3 * P[3][i];
  const fine = N * 4, raw = [[0, P[0][0], P[0][1]]]; for (let i = 1; i <= fine; i++) { const s = at(i / fine, 0), y = at(i / fine, 1), q = raw[i - 1]; raw.push([q[0] + Math.hypot(s - q[1], y - q[2]), s, y]); }
  const long = raw[fine][0], line = []; for (let i = 0, j = 1; i <= N; i++) { const l = (long * i) / N; while (j < fine && raw[j][0] < l) j++; const a = raw[j - 1], b = raw[j], k = clamp((l - a[0]) / (b[0] - a[0] || 1), 0, 1); line.push([a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]); }
  // It gathers speed evenly until the booster is spent, which is at K.burn of the way or once it is as fast as it gets, and then keeps it
  const first = OUT * CLEAR, tb = Math.min((K.top - OUT) / K.push, (Math.sqrt(OUT * OUT + 2 * K.push * (K.burn * long - first)) - OUT) / K.push), v = OUT + K.push * tb, gone = first + OUT * tb + (K.push * tb * tb) / 2;
  return { fast: true, line, long, burnout: CLEAR + tb, speed: v, gone, T: CLEAR + tb + (long - gone) / v };
}
export const hyperTime = (d, depth = 60) => planHyper(d, depth).T;
export const speedAt = (f, t) => (t < CLEAR ? OUT : Math.min(f.speed, OUT + HYPER.push * (t - CLEAR)));
// As flightAt in flight.js. stage: 1 coasting, 2 booster burning, 3 on its own
export function hyperAt(f, t) {
  const b = t - CLEAR, l = t < CLEAR ? OUT * Math.max(0, t) : t < f.burnout ? OUT * CLEAR + OUT * b + (HYPER.push * b * b) / 2 : Math.min(f.long, f.gone + f.speed * (t - f.burnout));
  const q = (l / f.long) * N, i = Math.min(N - 1, Math.floor(q)), k = q - i, a = f.line[i], c = f.line[i + 1];
  return { s: a[0] + (c[0] - a[0]) * k, y: a[1] + (c[1] - a[1]) * k, stage: t < CLEAR ? 1 : t < f.burnout ? 2 : 3 };
}

// ---- the hatches ---------------------------------------------------------
const HATCHES = CRUISE.length;
export const cleanMix = (n) => (Number.isInteger(n) ? clamp(n, 0, HATCHES) : HYPER.count); // how many of the twelve hold a hypersonic
// Which kind each hatch holds, for the whole round: cruise missiles from the bow back, hypersonics from the other end. Something without a limit takes the
// hatches the other leaves, and at least one
export function fillHatches(cruise, hyper) {
  const h = hyper === Infinity ? (cruise === Infinity ? HYPER.count : Math.max(1, HATCHES - cruise)) : Math.min(hyper, HATCHES - (cruise === Infinity ? 1 : 0)), c = cruise === Infinity ? HATCHES - h : Math.min(cruise, HATCHES - h);
  return Array.from({ length: HATCHES }, (_, i) => ({ k: i < c ? 'm' : i >= HATCHES - h ? 'h' : null, full: i < c || i >= HATCHES - h }));
}
// The next hatch of a kind to be used. Without a limit each one is loaded again behind the missile that left it
export function useHatch(s, k) {
  const own = s.hatches.map((q, i) => i).filter((i) => s.hatches[i].k === k && !isLost(s, 'c', i)), free = own.filter((i) => s.hatches[i].full), left = k === 'h' ? s.hypers : s.missiles;
  if (left === Infinity || !free.length) { const n = (s.turn[k] = (s.turn[k] ?? -1) + 1); return own[n % own.length] ?? 0; }
  s.hatches[free[0]].full = false; return free[0];
}
export const reloadHatches = (s, k) => s.hatches.forEach((q, i) => { if (q.k === k && !isLost(s, 'c', i)) q.full = true; });
export const roomIn = (s, k, most) => { const n = s.hatches.filter((q, i) => q.k === k && !isLost(s, 'c', i)).length; return n ? (most === Infinity ? most : Math.min(most, n)) : 0; }; // how many of a kind there are hatches left for
// For the captain: a letter for each hatch, m or h with a missile in it, M or H once that has gone, and a dot where there never was one
export const hatchState = (s) => ({ ct: s.hatches.map((q) => (q.k ? (q.full ? q.k : q.k.toUpperCase()) : '.')).join('') });
// How much of a hypersonic's punch is left at a depth
export const punch = (deep) => clamp(deep < HYPER.half ? 1 - (0.5 * (deep - HYPER.full)) / (HYPER.half - HYPER.full) : (0.5 * (HYPER.deepest - deep)) / (HYPER.deepest - HYPER.half), 0, 1);
// How much of a cruise missile's is left there. A Tomahawk swims down to its target, so that this is not for it
export const reaches = (deep) => clamp((MISSILE.deepest - deep) / (MISSILE.deepest - MISSILE.full), 0, 1);
// What a missile does to a boat `d` metres from where it goes off, and `deep` metres down. A hypersonic hits hard, but not far round it, so that a boat that has got out of the way is all right
export const harm = (m, d, deep) => (d >= (m.hyper ? HYPER : MISSILE).blast ? 0 : m.hyper ? HYPER.damage * punch(deep) * (1 - (0.75 * Math.max(0, d - 16)) / (HYPER.blast - 16)) : MISSILE.damage * (m.capsule ? 1 : reaches(deep)) * (1 - 0.75 * (d / MISSILE.blast)));
