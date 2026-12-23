// The flight of a cruise missile after it leaves the water: it coasts clear, the booster lights and
// throws it up and over, then it drops to skim the sea, climbs again near the target and dives.
// It does not steer round land: an island in the way stops it (see hitsLand).
import { clamp, missileFlightTime } from './constants.js';

export const IGNITION = 0.45; // seconds between leaving the water and the booster lighting
const SKIM = 20;
const ease = (k) => k * k * (3 - 2 * k);

export function planFlight(x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), T = missileFlightTime(d);
  const burnout = IGNITION + Math.min(2.9, T * 0.3);
  const speed = d / (T - IGNITION - (burnout - IGNITION) / 2); // steady speed once the booster is spent
  const boosted = (speed * (burnout - IGNITION)) / 2;
  const top = clamp(d * 0.09, 75, 130), popTop = 150;
  const far = d - boosted > 1050; // shorter shots go straight from the climb into the dive
  return { d, T, burnout, speed, boosted, top, popTop, far, skimAt: boosted + Math.min(620, (d - boosted) * 0.4), popAt: d - 620, diveAt: far ? d - 250 : boosted };
}

// Distance covered and height at time t. stage: 1 coasting, 2 booster burning, 3 cruising
export function flightAt(f, t) {
  const burn = f.burnout - IGNITION, b = clamp((t - IGNITION) / burn, 0, 1);
  const s = t < f.burnout ? (f.speed * burn * b * b) / 2 : Math.min(f.d, f.boosted + f.speed * (t - f.burnout));
  let y;
  if (t < f.burnout) y = 1 + 8 * Math.sin(Math.min(1, t / 0.9) * 1.57) + (f.top - 9) * Math.sin((Math.PI / 2) * b ** 1.35);
  else if (s >= f.diveAt) y = (f.far ? f.popTop : f.top) * (1 - ((s - f.diveAt) / (f.d - f.diveAt)) ** 2.2);
  else if (s < f.skimAt) y = f.top + (SKIM - f.top) * ease((s - f.boosted) / (f.skimAt - f.boosted));
  else if (s < f.popAt) y = SKIM;
  else y = SKIM + (f.popTop - SKIM) * ease((s - f.popAt) / (f.diveAt - f.popAt));
  return { s, y, stage: t < IGNITION ? 1 : t < f.burnout ? 2 : 3 };
}

// The first place where the flight between two points meets land after time t0, or null
export function hitsLand(terrain, f, x0, z0, x1, z1, t0 = 0, t1 = f.T) {
  for (let t = t0, n = Math.max(1, Math.ceil((t1 - t0) * 90)), i = 1; i <= n; i++) {
    const p = flightAt(f, t + ((t1 - t0) * i) / n), k = p.s / f.d, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k, ground = terrain.heightAt(x, z);
    if (p.s > 30 && ground > 0 && ground > p.y) return { x, y: ground, z };
  }
  return null;
}
