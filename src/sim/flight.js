// The flight of a cruise missile after it leaves the water: it coasts clear, the booster lights and
// throws it up and over, then it drops to skim the sea, climbs again near the target and dives.
import { clamp, missileFlightTime } from './constants.js';

export const IGNITION = 0.45; // seconds between leaving the water and the booster lighting
const SKIM = 20, STEP = 20;
const ease = (k) => k * k * (3 - 2 * k);

export function planFlight(terrain, x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), T = missileFlightTime(d);
  const burnout = IGNITION + Math.min(2.9, T * 0.3);
  const speed = d / (T - IGNITION - (burnout - IGNITION) / 2); // steady speed once the booster is spent
  // Ground to clear along the way, widened and smoothed so the missile rises before a hill
  const n = Math.ceil(d / STEP) + 1, ground = [], floor = [];
  for (let i = 0; i < n; i++) { const k = Math.min(1, (i * STEP) / d); ground.push(Math.max(0, terrain.heightAt(x0 + (x1 - x0) * k, z0 + (z1 - z0) * k))); }
  const wide = ground.map((_, i) => Math.max(...ground.slice(Math.max(0, i - 9), i + 10)));
  for (let i = 0; i < n; i++) { const w = wide.slice(Math.max(0, i - 8), i + 9); floor.push(w.reduce((a, b) => a + b, 0) / w.length); }
  const boosted = (speed * (burnout - IGNITION)) / 2;
  const top = clamp(d * 0.09, 75, 130), popTop = 150;
  const far = d - boosted > 1050; // shorter shots go straight from the climb into the dive
  return { d, T, burnout, speed, floor, boosted, top, popTop, far, skimAt: boosted + Math.min(620, (d - boosted) * 0.4), popAt: d - 620, diveAt: far ? d - 250 : boosted };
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
  const i = s / 20, a = Math.floor(i), ground = f.floor[Math.min(a, f.floor.length - 1)] * (1 - (i - a)) + f.floor[Math.min(a + 1, f.floor.length - 1)] * (i - a);
  // Follow the ground over islands, but not in the first climb or the last dive
  const follow = ease(clamp(s / 120, 0, 1)) * ease(clamp((f.d - s) / 260, 0, 1));
  if (ground > 1) y = Math.max(y, (ground + 26) * follow);
  return { s, y, stage: t < IGNITION ? 1 : t < f.burnout ? 2 : 3 };
}
