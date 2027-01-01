// Those who were hurt: whoever was at a machine when it was destroyed, or close to a large hole when it was torn. They stay where they are, slumped over the desk or on their side on the deck, eyes shut, and
// breathe. No blood and no wounds, on purpose. Water that gets over them takes them out of sight (crew.js). Worked out from what the host tells of the boat, so nothing is sent for it
import { partOf, holesOf } from '../../damage/read.js';

const NEAR = 0.75, BLAST = 1.7, at = (x, y, z, o) => ({ x, y, z, tip: 0, turn: 0, roll: 0, curl: 0.3, ...o }), SLUMPED = { l: at(-0.20, 0.79, -0.42, { turn: 38, tip: -4 }), r: at(0.27, 0.79, -0.36, { turn: 22, tip: -4 }), lean: 46, look: [0.15, 0.9] };
export const beside = (b, p) => p.y < b[4] && p.y + 1.8 > b[1] && Math.hypot(Math.max(0, b[0] - p.x, p.x - b[3]), Math.max(0, b[2] - p.z, p.z - b[5])) < NEAR;
// Which way somebody can lie from here without being in a wall or a desk: the turn with the most free floor
export function room(ways, { x, y, z, h }) { let best = null, most = -1; for (let i = 0; i < 12; i++) { const a = h + (i * Math.PI) / 6, s = Math.sin(a), c = -Math.cos(a); for (const back of [0, 0.3, -0.3]) { let n = 0; for (const d of [-0.75, -0.4, 0, 0.4, 0.75]) if (ways.fits(x + s * (d + back), y, z + c * (d + back), true)) n++; if (n > most) { most = n; best = { x: x + s * back, y, z: z + c * back, h: a }; } } } return best; }
export function casualties({ list, ways, minds, away, take }) {
  const known = new Set();
  const fell = (p) => { if (p.still || p.gone || p.other || p.team !== undefined || p.f.climbs || away.has(p.id)) return; p.errand = p.flees = null; p.told = undefined; p.bag = null; const f = p.f; if (f.seat && !f.lies && f.rise < 1) { f.wantUp = false; take(p, SLUMPED); p.still = 'seat'; } else if (f.lies && f.rise < 1) p.still = 'berth'; else { const q = room(ways, p); minds.put(p, { key: 'fallen', ...q, seat: { ...q, high: 0, out: q.h, stand: [q.x, q.z], exit: null }, lies: { side: p.at % 2 ? 1 : -1, high: 0 } }); take(p, {}); p.still = 'deck'; } };
  return (me) => {
    const d = me?.dm; if (!d?.p && !d?.h) { if (known.size) { known.clear(); for (const p of list) if (p.still) { p.still = null; p.left = 0; minds.put(p, p.aimHome); } } return; }
    for (const [id, s] of Object.entries(d.p ?? {})) { const k = `p.${id}`; if (s !== 3 || known.has(k)) continue; known.add(k); const b = !d.wo?.includes(id) && partOf(id)?.bounds; if (b) for (const p of list) if (beside(b, p)) fell(p); }
    for (const h of holesOf(me)) { const k = `h.${h.n}`; if (known.has(k)) continue; known.add(k); if (h.area > 0.1) for (const p of list) if (Math.hypot(h.at[0] - p.x, h.at[1] - p.y - 1, h.at[2] - p.z) < BLAST) fell(p); }
  };
}
