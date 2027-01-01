// What moves by itself in the finished rooms while the match goes on: a torpedo tube is opened and loaded while the game counts its reload, the shaft turns with the speed.
// Nothing here decides anything: it only shows what the boat's numbers say
import { TORPEDO } from '../../sim/constants.js';
const ease = (k) => { const q = Math.min(1, Math.max(0, k)); return q * q * (3 - 2 * q); }, part = (p, a, b) => ease((p - a) / (b - a)), LANE = 2.1, TRAVEL = -11.2;
export const SIDES = ['port', 'star', 'port', 'star'], ROWS = [[1, 3, 5], [1, 3, 5], [0, 2, 4], [0, 2, 4]]; // the torpedoes of each tube, the nearest first
// Where everything of a tube is, p of the way through its reload (1: loaded and shut)
export function loading(p) { return { ring: part(p, 0.03, 0.09) * (1 - part(p, 0.93, 0.99)), door: part(p, 0.09, 0.22) * (1 - part(p, 0.82, 0.93)), strap: p > 0.1, aside: part(p, 0.22, 0.34), lower: part(p, 0.34, 0.38), ahead: part(p, 0.38, 0.80), home: p >= 0.82, back: part(p, 0.84, 0.97) }; }
export function createMoves(rooms, state) {
  const tubes = SIDES.map(() => ({ p: 1, used: 0 })); let turn = 0;
  const show = (room, i) => { const t = tubes[i], side = SIDES[i], s = side === 'port' ? -1 : 1, q = loading(t.p), busy = t.p < 1, now = ROWS[i][t.used % 3], down = i > 1 ? -0.085 : 0.03, door = room.movers.get(`tube.${i}.door`); room.move(`tube.${i}.ring`, q.ring * 0.38); room.move(`tube.${i}.door`, q.door * (door?.turn ?? 1.9 * s) || 0);
    ROWS[i].forEach((k, n) => { const id = `${side}.${k}`, used = n < t.used % 3, x = (LANE - [1.6, 2.75, 3.9][k >> 1]) * s, mine = busy && k === now; if (mine) { const a = q.aside, c = a * (1 - q.back); room.move(`torpedo.${id}`, 0, 0, [x * a, down * q.lower, TRAVEL * q.ahead], q.home); room.move(`cradle.${id}`, 0, 0, [x * c, 0, 0]); room.move(`strap.${id}`, 0, 0, null, q.strap); } else { room.move(`torpedo.${id}`, 0, 0, null, used); room.move(`strap.${id}`, 0, 0, null, used); room.move(`cradle.${id}`, 0); } }); };
  return { tubes,
    step(dt) {
      const b = state.me; if (!b) return; const room = rooms.room('torpedo.3'), shown = rooms.see.has('torpedo.3');
      tubes.forEach((t, i) => { const v = b.tubes?.[i], left = typeof v === 'number' ? v : 0; if (left > 0) { const want = Math.max(0, 1 - left / TORPEDO.reload); if (t.p >= 1 && want < 0.98) { t.p = want; } else t.p += (want - t.p) * (1 - Math.exp(-dt * 6)); } else if (left === 0 && t.p < 1) { t.p = Math.min(1, t.p + dt * 0.5); if (t.p >= 1) t.used++; } if (t.used && t.used % 3 === 0 && t.p >= 1) t.used = 0; }); // an empty rack is full again after the third: the boat in the game does not run out
      if (room && shown) for (let i = 0; i < tubes.length; i++) show(room, i);
      turn = (turn + (b.v ?? 0) * 0.9 * dt) % (Math.PI * 2); if (rooms.see.has('engine')) rooms.room('engine')?.move('shaft', turn);
    } };
}
