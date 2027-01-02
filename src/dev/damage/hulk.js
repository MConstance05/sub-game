// A boat that is out of the match but not broken: nobody sails it any more, and the sea goes on with it under the same rules (rules.js). Water spreads through what stands open, its weight leans it over and takes it down, air left in its
// tanks holds it up for a while, and it folds up at the depth that what is left of its strength allows, or comes to rest on the ground. It is a thing of its own, as its player may have a new boat by then
import { SUB, WORLD } from '../../sim/constants.js';
import { boatOf } from '../../boats/index.js';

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
/** It is still a hull of steel in the way. Torpedoes go off at it, and boats that run into it are hurt as by the ground. strike(h, t): what the blast does to it */
export function inTheWay(g, h, strike) {
  const R = boatOf(h).hull.radius; for (const t of g.torpedoes) if (!t.dead && !(t.hold > 0) && t.run > 40 && Math.hypot(t.x - h.x, t.y - h.y, t.z - h.z) < 70 && g.hullPoint(h, t.x, t.y, t.z).d < R + 0.5) { g.burst(t, h); strike(h, t); }
  for (const s of g.subs.values()) {
    if (!s.alive || Math.hypot(s.x - h.x, s.y - h.y, s.z - h.z) > 125) continue; const A = boatOf(s), wide = A.hull.radius + R; let near = Infinity, px = 0, pz = 0; for (const f of A.probes.ram) { const x = s.x + Math.sin(s.hdg) * f, y = s.y + Math.sin(s.pitch) * f, z = s.z - Math.cos(s.hdg) * f, q = g.hullPoint(h, x, y, z); if (q.d < near) { near = q.d; px = x - q.x; pz = z - q.z; } } if (near > wide) continue;
    const l = Math.hypot(px, pz) || 1, k = wide - near + 0.1, x = s.x + (px / l) * k, z = s.z + (pz / l) * k, fast = Math.hypot(s.v, s.vy - h.vy); if (!g.touches(x, s.y, z, s.hdg, s.pitch, s)) { s.x = x; s.z = z; } if (s.bumpCd > 0) continue; s.bumpCd = 2.5; s.v *= 0.4; const hurt = clamp(fast * 0.8 - 1, 0, 30); if (hurt > 0.5) { g.hurt(s, hurt, null, 'collision'); g.emit({ e: 'bump', d: r1(hurt) }, [s.id]); }
  }
}
/** What anybody near it sees */
export const hulksSeen = (g, near, dv) => g.hulks.filter((h) => !h.gone && near(h)).map((h) => ({ i: h.i, k: h.id, x: r2(h.x), y: r2(h.y), z: r2(h.z), h: r3(h.hdg), p: r3(h.pitch), r: r3(h.roll), v: r2(h.v), vy: r2(h.vy), sc: [...h.scars], ...dv(h) }));
