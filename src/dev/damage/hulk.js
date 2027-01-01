// A boat that is out of the match but not broken: nobody sails it any more, and the sea goes on with it under the same rules (rules.js). Water spreads through what stands open, its weight leans it over and takes it down, air left in its
// tanks holds it up for a while, and it folds up at the depth that what is left of its strength allows, or comes to rest on the ground. It is a thing of its own, as its player may have a new boat by then
import { SUB, WORLD } from '../../sim/constants.js';

export const H = { lasts: 180, dark: 14, leaves: 70, under: 9, rises: 5, lean: 2.6, tip: 0.95, over: 0.7, far: 1600, most: 6 }; // seconds it is followed; until the last light goes; for its tanks to lose most of their air; fastest down and up; how much more it leans than one that is steered; most it tips and rolls, radians; metres to see it from; how many at once
const r1 = (v) => Math.round(v * 10) / 10 + 0, r2 = (v) => Math.round(v * 100) / 100 + 0, r3 = (v) => Math.round(v * 1000) / 1000 + 0, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), toward = (a, b, most) => a + clamp(b - a, -most, most);

export function makeHulk(g, s, why) {
  const h = { ...s, i: (g.hulkNext = (g.hulkNext ?? 0) + 1), of: s, why, age: 0, scars: [...s.scars], dents: [...(s.dents ?? [])], razed: new Set(s.razed), alive: false, air: s.blowT > 0 || -s.y < SUB.surfaceDepth + 3 ? 1 : 0, v: s.v, still: 0, done: false };
  (g.hulks ??= []).push(h); if (g.hulks.length > H.most) g.hulks.shift(); return h;
}
/** Moves one on. `lift` and `fit`: what its tanks and the water in it make of it */
export function driftHulk(g, h, dt, { water, lift, trim, list }) {
  h.air *= Math.exp(-dt / H.leaves); const up = lift * h.air - water, want = up > 0 ? Math.min(H.rises, up / 60) : -H.under * (1 - Math.exp(up / 900));
  h.vy = toward(h.vy, want, 1.1 * dt); h.v = toward(h.v, 0, 0.35 * dt); h.rud = toward(h.rud ?? 0, 0, 0.05 * dt);
  const ease = Math.min(1, dt * 0.35); h.pitch += (clamp(trim * H.lean, -H.tip, H.tip) - h.pitch) * ease; h.roll += (clamp(list * H.lean * 2, -H.over, H.over) - h.roll) * ease;
  const hdg = h.hdg + h.rud * SUB.turnRate * clamp(h.v / (SUB.vmax * 0.35), -0.6, 1) * dt; let x = h.x + Math.sin(hdg) * h.v * dt, z = h.z - Math.cos(hdg) * h.v * dt, y = h.y + h.vy * dt; const far = Math.hypot(x, z); if (far > WORLD.hardRadius) { x *= WORLD.hardRadius / far; z *= WORLD.hardRadius / far; }
  if (y > -SUB.surfaceDepth) { y = -SUB.surfaceDepth; h.vy = Math.min(0, h.vy); }
  const free = (px, py, pz, p) => !g.touches(px, py, pz, hdg, p, h);
  if (free(x, y, z, h.pitch)) { Object.assign(h, { x, y, z, hdg }); h.still = 0; } else { // on the ground: it lies down along it
    if (!h.down) { h.down = true; g.emit({ e: 'hulk', i: h.i, k: 'ground', v: r1(-h.vy), x: r1(h.x), y: r1(h.y), z: r1(h.z) }); } h.v = toward(h.v, 0, 4 * dt); let lies = false;
    for (const d of [0.25, -0.25]) { const p = clamp(h.pitch + d * dt, -H.tip, H.tip); if (!lies && free(h.x, h.y + h.vy * dt, h.z, p)) { h.pitch = p; h.y += h.vy * dt; lies = true; } }
    if (!lies) { h.vy = 0; h.still += dt; }
  }
}
/** What anybody near it sees */
export const hulksSeen = (g, near, dv) => g.hulks.filter((h) => !h.gone && near(h)).map((h) => ({ i: h.i, k: h.id, x: r2(h.x), y: r2(h.y), z: r2(h.z), h: r3(h.hdg), p: r3(h.pitch), r: r3(h.roll), v: r2(h.v), vy: r2(h.vy), sc: [...h.scars], ...dv(h) }));
