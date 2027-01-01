// A submarine that comes up so fast that it leaves the water, until it floats again. From the moment its bow breaks the surface each slice of the hull is
// carried by the water it still displaces and held back by the water it moves through. So the bow climbs on out, hangs there while the stern still carries the
// boat, tips over slowly because more and more of its weight has nothing under it, comes down along its whole length and bobs until it lies still.
import { SUB } from './constants.js';
import { USUAL } from '../boats/index.js';
import { radiusAt } from '../boats/shape.js';

// LIGHT: with its tanks full of air it floats that much better, until it has come down again; a little less so at high speed, or it would fly too high. TAIL: how far behind its middle the propeller sits. The sea clings to the
// stern and to the water inside its casing: the further it is drawn up, and the faster, the harder it is held back, so the propeller never comes clear of the water
const G = 9.81, LIGHT = 1.1, TAIL = USUAL.hull.half - 5, CLING = 2.2, N = 27, HALF = USUAL.hull.half - 2, R = USUAL.hull.radius;
const round = (s) => (USUAL.id !== 'multipurpose' ? Math.max(0.3, radiusAt(USUAL.hull, -s)) : R * (s > 38 ? Math.sqrt(Math.max(0.02, 1 - ((s - 38) / 15.5) ** 2)) : s < -20 ? Math.max(0.1, 1 - ((-20 - s) / 34) ** 2) : 1)); // how thick the hull is, s metres ahead of its middle
const SLICES = Array.from({ length: N }, (_, i) => { const s = HALF - (i / (N - 1)) * 2 * HALF, r = round(s); return { s, r, area: r * r }; });
// The share of a round hull that is under water where its middle line is d metres deep
const under = (d, r) => { const c = Math.max(-1, Math.min(1, d / r)); return 0.5 + (Math.asin(c) + c * Math.sqrt(1 - c * c)) / Math.PI; };
let REST, FLOATS, MIDDLE, TURNS; // how high it lies at rest; its weight, as the water it displaces there, and where that lies; how hard it is to turn, for its weight
export function lieAt(depth) { REST = -depth; FLOATS = SLICES.reduce((n, q) => n + q.area * under(depth, q.r), 0); MIDDLE = SLICES.reduce((n, q) => n + q.area * under(depth, q.r) * q.s, 0) / FLOATS; TURNS = SLICES.reduce((n, q) => n + q.area * (q.s - MIDDLE) ** 2, 0) / SLICES.reduce((n, q) => n + q.area, 0); }
lieAt(SUB.surfaceDepth);
const DRAG = 0.075, HOLD = 0.5, WITH = 0.75, STEPS = 4, RIGHT = 0.5, CALM = 0.55; // RIGHT, CALM: its planes and its low weight bring it level again under water | drag for speed squared and for speed, and the water that has to move along with the hull, for its weight

export const bowOut = (s) => s.y + Math.sin(s.pitch) * HALF > -1; // its bow has reached the surface

export function breach(s, dt) {
  const q = dt / STEPS;
  for (let n = 0; n < STEPS; n++) {
    const sp = Math.sin(s.pitch), cp = Math.cos(s.pitch); const back = s.vy < 0 || s.leap < 0 ? 1 : 0.15; const f0 = s.leap > 0 ? Math.max(0.9, LIGHT - 0.02 * Math.max(0, s.v - 12)) : 1; let lift = 0, turn = 0, wet = 0, wetTurn = 0;
    for (const { s: at, r, area } of SLICES) {
      const u = under(-(s.y + sp * at), r); if (u <= 0) continue; const arm = at - MIDDLE, share = (area * u) / FLOATS, w = s.vy * cp - s.v * sp + s.tip * arm; // w: how fast this slice moves across the hull's own line
      const f = share * (G * f0 - (DRAG * Math.abs(w) + (w < 0 ? 2.6 : 1) * HOLD) * w); lift += f; turn += f * arm; wet += share; wetTurn += share * arm * arm;
    }
    const up = s.y - TAIL * sp + CLING, held = Math.max(0, Math.min(1, up / 1.5)) * Math.max(0, 1.5 * up + 1.2 * (s.vy - TAIL * s.tip)); lift -= 1.6 * held; turn += TAIL * held;
    s.vy += ((lift - G) / (1 + WITH * wet)) * q; s.tip += ((turn * cp) / (TURNS + WITH * wetTurn)) * q; s.tip -= (RIGHT * s.pitch + CALM * s.tip) * Math.min(1, wet) * back * q; s.y += s.vy * q; s.pitch = Math.max(-0.5, Math.min(0.6, s.pitch + s.tip * q));
  }
}
// It lies almost still, just below the depth where it floats, and the crew can take over without a jolt
export const settled = (s) => s.y <= REST && s.y > REST - 0.9 && Math.abs(s.vy) < 0.7 && Math.abs(s.pitch) < 0.04 && Math.abs(s.tip) < 0.03;
