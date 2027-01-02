// Somebody whose place comes from elsewhere (another page, or whoever plays here) and who is on a ladder: which one, where its rungs are, and where the body hangs on it. The crew's own people know
// their ladder themselves (mind.js). The rungs of the ways out are where tools/boat/model/trunks.py makes them
import { RUNG, FROM, sideOf } from './points.js';
import { TRUNKS } from '../hatches.js';
export const HANGS = 0.37, EYE_OFF = 0.23; // from the rungs to the middle of the body, and to the eyes
// Where two rungs are close together or far apart a climber keeps the rhythm, and the knees take up the difference
const even = (l) => { for (let n = 0; n < 4; n++) l = l.map((y, i) => ((i ? l[i - 1] : y - EACH) + y + (i < l.length - 1 ? l[i + 1] : y + EACH)) / 3); return l; };
const EACH = 0.29, rows = (y0, y1) => { const l = []; for (let y = y0 + 0.16; y < y1 - 0.03; y += EACH) l.push(y); return l; }, WAYS = Object.fromEntries(Object.entries(TRUNKS).map(([k, t]) => [k, { ...t, steps: [t.foot, ...rows(t.foot + 0.01, t.low + 0.18), ...rows(t.low + 0.10, t.top - 0.06)].filter((y, i, l) => !i || y > l[i - 1] + 0.12), rungs: t.at[1] - (k === 'sail' ? 0.37 : 0.43), rim: k === 'sail' ? [0.41, 0.02] : [0.47, -0.40], lands: k === 'sail' ? [0, 12.62, -19.07] : [0, t.top, t.at[1] - 1.0] }])); for (const w of Object.values(WAYS)) w.beat = even(w.steps);
const config = (k, t) => ({ x: t.at[0], z: t.rungs, nx: 0, nz: 1, y0: t.foot, each: EACH, steps: t.steps, beat: t.beat, top: t.end, v: 1, id: k, rim: { x: t.rim[0], z: t.at[1] + t.rim[1] } }); // rim: nothing to hold stands above such a hatch, the hands lie on its edge, so far to either side
/** Out through the hatch at the end of this way, or in again: figure.js wants it for `through`. climber: as in topside.js. Null: they are on the ladder, or step off it half way */
export const throughAt = (climber, [x, , z]) => { const t = WAYS[climber?.way]; if (!t || climber.phase === 'climb' || Math.abs(x - t.at[0]) > 0.12 || Math.abs(z - t.at[1]) > 1.6 || climber.y < t.end - 1.6 || (climber.phase === 'on') === (climber.dir > 0)) return null; const up = climber.phase === 'off'; return { on: config(climber.way, t), up, from: t.end - (climber.way === 'sail' ? 1.2 : 1.15), land: t.lands, long: up ? 1.2 : 1.3, h: 0 }; };
/** at: their feet. way: the way out they say they are in. Null: not on a ladder, else { x, y, z, h, on: what figure.js wants for climbs } */
export function climbAt(boat, [x, y, z], way = null) {
  for (const l of boat.ladders) { if (Math.hypot(x - l.at[0], z - l.at[1]) > 0.42) continue; for (let i = 1; i < l.joins.length; i++) { const top = l.joins[i - 1], low = l.joins[i]; if (y < low + 0.02 || y > top - 0.005) continue; const s = sideOf(l), rx = l.at[0] + s * FROM; return { x: rx - s * HANGS, y, z: l.at[1], h: s > 0 ? Math.PI / 2 : -Math.PI / 2, on: { x: rx, z: l.at[1], nx: -s, nz: 0, y0: low, each: RUNG, top, v: 1, id: l.id } }; } }
  for (const [k, t] of Object.entries(WAYS)) { if ((way && k !== way) || Math.hypot(x - t.at[0], z - t.at[1]) > (way ? 0.6 : 0.3) || y < t.foot + 0.02 || y > t.end) continue; return { x: t.at[0], y, z: t.rungs + HANGS, h: 0, on: config(k, t) }; } return null;
}
