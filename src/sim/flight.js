// The flight of a cruise missile after it leaves the water: it coasts clear, the booster lights, and it
// follows one smooth arc over to the target, higher the further it goes. It enters the water at the angle
// of that arc, just short of the target, and curves down to it. It does not steer round land: an island
// that reaches up into the arc stops it (see hitsLand).
import { ICBM, TOMAHAWK, clamp, missileFlightTime } from './constants.js';

export const IGNITION = 0.45; // seconds between leaving the water and the booster lighting
export const SINK = 48; // average speed downwards under water, metres a second
const RISE = 0.65, PEAK = (RISE / (1 + RISE)) ** RISE / (1 + RISE); // the arc's shape: steep off the water, long and even on the way down

// A ballistic missile climbs almost straight up, far higher, and falls steeply onto its spot, where it goes off
const planArc = (d) => ({ big: true, d, T: ICBM.flight, reach: d, burnout: 6, top: clamp(900 + d * 0.15, 900, 1500), sinkTime: 0 });
const CLIMB = 1.6, OUT = 2.2; // how slowly it sets off upwards, and outwards

export function planFlight(x0, z0, x1, z1, depth = 60, big = false) {
  const d = Math.hypot(x1 - x0, z1 - z0), T = missileFlightTime(d);
  if (big) return planArc(d);
  const burnout = IGNITION + Math.min(2.9, T * 0.3);
  const plan = (reach) => {
    const speed = reach / (T - IGNITION - (burnout - IGNITION) / 2); // steady speed once the booster is spent
    const boosted = (speed * (burnout - IGNITION)) / 2;
    const top = clamp(d * 0.2, 90, 620);
    return { d, T, reach, burnout, speed, boosted, top, slope: (top / PEAK + 9) / reach };
  };
  const slope = plan(d).slope, run = Math.min(70, (0.6 * depth) / slope); // how far it travels forward under water
  return { ...plan(d - run), depth, run, sinkTime: depth / SINK };
}

// A Tomahawk keeps low and follows the ground: its height is worked out for the whole way when it leaves the water
export function planCruise(x0, z0, x1, z1, depth, terrain) {
  const K = TOMAHAWK, d = Math.hypot(x1 - x0, z1 - z0), slope = K.dive, run = Math.min(70, (0.6 * depth) / slope), reach = d - run;
  const T = Math.max(6, d / K.speed), burnout = IGNITION + Math.min(2.4, T * 0.3), speed = reach / (T - IGNITION - (burnout - IGNITION) / 2);
  const n = Math.max(24, Math.ceil(reach / 15)), step = reach / n, prof = [], ground = [];
  for (let i = -5; i <= n + 5; i++) { const k = (i * step) / d; ground.push(Math.max(0, terrain.heightAt(x0 + (x1 - x0) * k, z0 + (z1 - z0) * k))); }
  for (let i = 0; i <= n; i++) {
    const s = i * step, over = Math.max(...ground.slice(i, i + 11)), left = reach - s;
    const boost = 55 * Math.sin(Math.PI * clamp(s / 700, 0, 1)) ** 2, pop = left > 2.3 * K.pop ? 0 : left > K.pop ? (K.pop * slope * 0.5) * (0.5 + 0.5 * Math.cos((Math.PI * (left - K.pop)) / (1.3 * K.pop))) : 0;
    prof.push(Math.max(K.low, over ? over + K.clear : 0, boost, pop));
  }
  for (let i = 1; i <= n; i++) prof[i] = Math.max(prof[i], prof[i - 1] - 0.5 * step); // never too steep, up or down
  for (let i = n - 1; i >= 0; i--) prof[i] = Math.max(prof[i], prof[i + 1] - 0.6 * step);
  for (let i = 0; i <= n; i++) {
    const s = i * step, left = reach - s;
    prof[i] = Math.min(prof[i], 9 + s * 1.1);
    if (left < K.pop) prof[i] = Math.min(prof[i] + left * 0.1, left * slope * (1 - left / (2 * K.pop)) + Math.max(0, prof[i] - (K.pop * slope) / 2) * (left / K.pop) ** 2);
  }
  return { d, T, reach, burnout, speed, boosted: (speed * (burnout - IGNITION)) / 2, slope, depth, run, sinkTime: depth / SINK, prof };
}

// Distance covered and height at time t. stage: 1 coasting, 2 booster burning, 3 cruising
export function flightAt(f, t) {
  if (f.big) {
    const k = clamp(t / f.T, 0, 1);
    return { s: f.reach * k ** OUT, y: (1 + 6 * Math.sin(Math.min(1, t / 0.9) * 1.57)) * (1 - k) + f.top * Math.sin(Math.PI * k ** CLIMB), stage: t < IGNITION ? 1 : t < f.burnout ? 2 : 3 };
  }
  const burn = f.burnout - IGNITION, b = clamp((t - IGNITION) / burn, 0, 1);
  const s = t < f.burnout ? (f.speed * burn * b * b) / 2 : Math.min(f.reach, f.boosted + f.speed * (t - f.burnout));
  if (f.prof) {
    const q = (s / f.reach) * (f.prof.length - 1), i = Math.min(f.prof.length - 2, Math.floor(q)), y = f.prof[i] + (f.prof[i + 1] - f.prof[i]) * (q - i);
    return { s, y: (y * (1 + 8 * Math.sin(Math.min(1, t / 0.9) * 1.57))) / 9, stage: t < IGNITION ? 1 : t < f.burnout ? 2 : 3 };
  }
  const u = s / f.reach, y = (1 + 8 * Math.sin(Math.min(1, t / 0.9) * 1.57)) * (1 - u) + (f.top / PEAK) * u ** RISE * (1 - u);
  return { s, y, stage: t < IGNITION ? 1 : t < f.burnout ? 2 : 3 };
}

// The path under water, t seconds after the splash: fast at first and slowing, ending steeply over the target
export function sinkAt(f, t) {
  const k = clamp(t / f.sinkTime, 0, 1), u = 1.5 * k - 0.5 * k * k;
  const bx = 0.75 * f.run, by = Math.min(0.8 * f.depth, bx * f.slope); // the dive's own line, which the curve starts along
  const s = f.reach + 2 * u * (1 - u) * bx + u * u * f.run, y = -(2 * u * (1 - u) * by + u * u * f.depth);
  const ds = (1 - u) * bx + u * (f.run - bx), dy = (1 - u) * by + u * (f.depth - by);
  return { s, y, pitch: -Math.atan2(dy, ds) };
}

// The first place where the flight between two points meets land after time t0, or null
export function hitsLand(terrain, f, x0, z0, x1, z1, t0 = 0, t1 = f.T) {
  for (let t = t0, n = Math.max(1, Math.ceil((t1 - t0) * 90)), i = 1; i <= n; i++) {
    const p = flightAt(f, t + ((t1 - t0) * i) / n), k = p.s / f.d, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k, ground = terrain.heightAt(x, z);
    if (p.s > 30 && ground > 0 && ground > p.y) return { x, y: ground, z };
  }
  return null;
}
