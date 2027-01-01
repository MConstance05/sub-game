// The compartments as vessels: how much water each can hold, and how high a given amount stands in it, however the boat leans. Worked out once from the description, for rules and picture alike.
// Everything in the boat's metres: x to starboard, y up, z to the stern
import next from '../boats/next.js';
import { pressureAt } from '../../boats/shape.js';
import { ZONES } from '../aboard/zones.js';

export const FULL_OF = 0.45; // what machinery, stores, bunks and tubes take up of a room
const known = new WeakMap(), STEP = 0.6, BINS = 96;
// The space inside each compartment as a cloud of even points. Sorting them along "up" gives the height of any amount of water for any lean
function make(boat) {
  const out = new Map(); for (const r of boat.rooms) {
    let all = 0; for (let z = r.from + 0.05; z < r.to; z += 0.1) all += Math.PI * pressureAt(boat, z) ** 2 * 0.1;
    const mid = (r.from + r.to) / 2, n = Math.max(6, Math.round((r.to - r.from) / 1.6)), pts = []; for (let i = 0; i < n; i++) { const z = r.from + ((i + 0.5) * (r.to - r.from)) / n, R = pressureAt(boat, z); for (let x = -R + STEP / 2; x < R; x += STEP) for (let y = -R + STEP / 2; y < R; y += STEP) if (x * x + y * y < R * R) pts.push(x, y, z - mid); }
    out.set(r.id, { id: r.id, name: r.name, from: r.from, to: r.to, mid, holds: all * (1 - FULL_OF), low: -pressureAt(boat, mid), high: pressureAt(boat, mid), pts: Float32Array.from(pts) });
  } return out;
}
export const vessels = (boat = next) => known.get(boat) ?? (known.set(boat, make(boat)), known.get(boat));
export const vessel = (room, boat = next) => vessels(boat).get(room) ?? null;
// Height of the surface in the middle of the compartment when this share of it is under water. up: which way is up, in the boat
const bins = new Uint32Array(BINS);
export function levelOf(room, share, up = UP, boat = next) {
  const v = vessel(room, boat); if (!v || !(share > 0)) return -Infinity; const p = v.pts, [a, b, c] = up; let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < p.length; i += 3) { const d = p[i] * a + p[i + 1] * b + p[i + 2] * c; if (d < lo) lo = d; if (d > hi) hi = d; }
  bins.fill(0); lo -= STEP / 2; hi += STEP / 2; const k = BINS / (hi - lo); for (let i = 0; i < p.length; i += 3) { const d = (p[i] * a + p[i + 1] * b + p[i + 2] * c - lo) * k, j = Math.floor(d); bins[j < 0 ? 0 : j >= BINS ? BINS - 1 : j]++; }
  const want = Math.min(1, share) * (p.length / 3); let sum = 0, j = 0; while (j < BINS - 1 && sum + bins[j] < want) sum += bins[j++]; const d = lo + (j + (bins[j] ? Math.min(1, (want - sum) / bins[j]) : 1)) / k; return d / Math.max(0.2, b); // along "up" from the middle of the room, turned into a height on its middle line
}
export const UP = [0, 1, 0];
// Which way is up in a boat with this pitch and roll (bow up, leaning to starboard), as in the snapshot
export const upOf = (b) => { const p = b?.p ?? 0, r = b?.r ?? 0; return [-Math.sin(r) * Math.cos(p), Math.cos(r) * Math.cos(p), -Math.sin(p)]; };
export const roomOfZone = (zone) => ZONES.find((z) => z.id === zone)?.room ?? null;
