// An anti-missile missile: it bursts out of the sea straight up, tips over and races to the place where the
// missile it is after is going to be. A missile in the air follows a path that is already settled, so the
// meeting point can be worked out when it is fired.
import { ANTI, clamp } from './constants.js';
import { flightAt } from './flight.js';

const START = 70, UP = 0.9; // metres a second as it leaves the water, and seconds until it is at full speed
// How far it has flown t seconds after leaving the water
export const flown = (t) => (t < UP ? START * t + ((ANTI.speed - START) * t * t) / (2 * UP) : ((START + ANTI.speed) * UP) / 2 + ANTI.speed * (t - UP));

// Where it is once it has covered the share `u` of its way: straight up at first, then curving over
export function curveAt(p, u, o = {}) {
  const a = (1 - u) ** 2, b = 2 * u * (1 - u), c = u * u;
  o.x = p.x0 * (a + b) + p.x1 * c; o.z = p.z0 * (a + b) + p.z1 * c; o.y = b * p.lift + p.y1 * c;
  return o;
}

export const missileAt = (m, t) => { const f = flightAt(m.flight, t), k = f.s / m.flight.d; return { x: m.sx + (m.tx - m.sx) * k, y: f.y, z: m.sz + (m.tz - m.sz) * k }; };

// The first place it can meet missile `m`, starting `wait` seconds from now at x, z. Null if it would come too
// late or land is in the way.
export function planIntercept(m, x, z, wait, terrain) {
  for (let t = m.t + wait + 0.25; t < m.flight.T - 0.1; t += 0.05) {
    const q = missileAt(m, t), way = Math.hypot(q.x - x, q.y, q.z - z), length = way * 1.06, air = t - m.t - wait;
    if (q.y < ANTI.low) { if (t > m.flight.T / 2) return null; continue; }
    if (flown(air) < length) continue;
    const p = { x0: x, z0: z, x1: q.x, y1: q.y, z1: q.z, lift: clamp(way * 0.4, 25, 170), length: flown(air), air };
    let clear = true;
    for (let i = 1; i < 16 && clear; i++) { const w = curveAt(p, i / 16), h = terrain.heightAt(w.x, w.z); clear = h <= 0 || h < w.y; }
    if (clear) return p;
  }
  return null;
}
