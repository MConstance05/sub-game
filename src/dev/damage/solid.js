// Whether a place inside the boat lies in something solid: machines of the description, and what the finished rooms add. For water, braces and things adrift; no three.js, so that a worker can ask too
import next from '../boats/next.js';
import { boundsOf } from '../../boats/shape.js';
import solids from '../aboard/solids.json' with { type: 'json' };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), DIVIDERS = next.parts.filter((p) => p.look === 'mess').flatMap(({ box: [x, y, z, w, h, l] }) => [-1, 1].map((s) => ({ box: [x, y - h / 2 + 0.545, z + s * (l / 2 - 0.018), w, 1.09, 0.036] }))) /* the steel backs of the benches are higher than the tables (booth() in tools/boat/model/quarters.py) */, THINGS = [...next.parts.filter((p) => p.kind !== 'free'), ...Object.values(solids).flat().map((box) => ({ box })), ...DIVIDERS].map((p) => [boundsOf(p), p.tube]);
export const solid = (x, y, z) => inOne(THINGS, x, y, z);
function inOne(things, x, y, z) { for (const [b, t] of things) { if (x < b[0] || x > b[3] || y < b[1] || y > b[4] || z < b[2] || z > b[5]) continue; if (!t) return true; const [a, c, r] = t, d = c.map((v, i) => v - a[i]), k = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), 0, 1); if (Math.hypot(x - a[0] - d[0] * k, y - a[1] - d[1] * k, z - a[2] - d[2] * k) < r) return true; } return false; }
/** The same question for many places near one: only what stands there is looked through */
export function solidNear(x, z, r) { const l = THINGS.filter(([b]) => b[0] < x + r && b[3] > x - r && b[2] < z + r && b[5] > z - r); return (...at) => inOne(l, ...at); }
/** The round thing that stands at a place, if it is one: { z: of its middle there, x, r } */
export function postAt(x, y, z) { for (const [b, t] of THINGS) { if (!t || x < b[0] || x > b[3] || y < b[1] || y > b[4] || z < b[2] || z > b[5]) continue; const [a, c, r] = t, k = (y - a[1]) / (c[1] - a[1]); if (!(k >= 0 && k <= 1)) continue; /* one that lies is no post */ const q = { x: a[0] + (c[0] - a[0]) * k, z: a[2] + (c[2] - a[2]) * k, r }; if (Math.hypot(x - q.x, z - q.z) < r * 1.1) return q; } return null; }
/** The deck under a place */
export const deckAt = (x, y, z) => next.floors.reduce((m, f) => (f.y < y + 0.05 && z >= f.from && z <= f.to && (!f.x || (Math.abs(x) >= f.x[0] && Math.abs(x) <= f.x[1])) ? Math.max(m, f.y) : m), -5.2);
