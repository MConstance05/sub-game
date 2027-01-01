// Two keys for a nuclear missile, as rules: no drawing and no sound, so that tests and the crew's line can use them. An invention for this game, not how any navy does it.
// The order starts the forty seconds a silo needs, as always. Meanwhile command turns key A beside the tactical table and weapons turns key B at the missile desk, within a few seconds of each
// other. So nothing takes longer than before. Without both keys the silo stays shut and the missile is kept. Once turned they hold for everything of that strike.
// Whoever of the boat's players has both stations, or is alone, turns the one and an officer the other. If no player is at either, because all are outside or on foot, the crew does it all.
import { ICBM } from '../../sim/constants.js';

export const KEYS = { a: { duty: 'command', name: 'Command key', officer: 'officer' }, b: { duty: 'weapons', name: 'Weapons key', officer: 'missiles' } };
export const TOGETHER = 6, TURN = 1.1, SECOND = 0.7, WALK = 1.8, ALONE = 2.5, LATEST = ICBM.doors + 0.6, HURRY = LATEST + 4; // seconds: how long the first key waits for the second, how long a hand needs, how long after the first key is round an officer follows, so that it is seen (WALK at the command key, to which one has to go; at once if less than HURRY is left), when the crew begins by itself, what has to be left
export const nuclear = (m) => (m?.a === 'icbm' && !m.off) || (m?.a === 'plan' && Array.isArray(m.shots) && m.shots.some((q) => q?.k === 'n' || q?.k === 'd'));
const other = (k) => (k === 'a' ? 'b' : 'a');

// state(): what everybody aboard sees, null when there is nothing to do:
//   { n: missiles, left: seconds until the first, a, b: { s: 0 waiting, 1 being turned, 2 turned; by: id, or 'crew', far: an officer does it on their word }, go: both were there, wait: seconds the first still holds, help: the keys an officer turns if the other one is turned by a player }
export function createKeys() {
  let on = null, t = 0;
  const put = (k, s, by = null, far = false) => { on[k] = { s, by, t, far }; }, seen = ({ s, by, far }) => ({ s, by, ...(far && { far: 1 }) });
  const me = {
    get on() { return !!on; }, get released() { return !!on?.go; }, state: () => on && { n: on.n, left: on.left, go: on.go, wait: on.wait, help: on.help, a: seen(on.a), b: seen(on.b) },
    ask(n, ids = []) { on = { n, left: ICBM.prepare, go: false, wait: null, help: [], ids, since: t, seen: false }; put('a', 0); put('b', 0); },
    clear() { on = null; },
    resume(s) { if (!s) return; me.ask(s.n); on.go = !!s.go; if (on.go) { put('a', 2, s.a.by); put('b', 2, s.b.by); } }, // after command has changed: what was released stays so, and what was not begins again
    /** Somebody puts a key in and turns it. hands: { a: [ids], b: [ids] }, who has which station. Answers which key it was, or null */
    turn(id, hands, which = null, far = false) {
      if (!on || on.go) return null; const mine = ['a', 'b'].filter((k) => hands[k].includes(id) && on[k].s === 0), k = mine.includes(which) ? which : which ? null : mine[0]; if (!k) return null; put(k, 1, id, far); return k;
    },
    /** left: seconds until the first missile leaves, null when none is being prepared; n: how many. Answers what happened: { e: 'start' | 'turned' | 'back' | 'go' | 'late' | 'end', k, by } */
    step(dt, { left, n, hands }) {
      t += dt; if (!on) return []; const out = [];
      if (left === null) { if (on.seen || t - on.since > 3) { out.push({ e: 'end', go: on.go }); on = null; } return out; } // not seen at once: the order is still on its way to the host
      on.seen = true; on.left = left; on.n = n; const one = hands.a.length === 1 && hands.b.length === 1 && hands.a[0] === hands.b[0]; on.help = ['a', 'b'].filter((k) => !hands[k].length || one); if (on.go) return out;
      for (const k of ['a', 'b']) { const q = on[k]; if (q.s === 1 && t - q.t >= TURN) { on[k] = { ...q, s: 2, t }; out.push({ e: 'turned', k, by: q.by }); } }
      const crew = (k) => { put(k, 1, 'crew'); out.push({ e: 'start', k, by: 'crew' }); }, nobody = !hands.a.length && !hands.b.length;
      if (nobody && t - on.since > ALONE && on.a.s === 0) crew('a');
      // An officer takes the other key if nobody has that station, or if it is the same person's who has just turned the first
      for (const k of ['a', 'b']) { const q = on[k], w = on[other(k)]; if (q.s && (q.s === 2 || left < HURRY) && q.t + (left < HURRY ? 0 : k === 'b' ? WALK : SECOND) <= t && w.s === 0 && (!hands[other(k)].length || (hands[other(k)].every((id) => id === q.by)) || (q.by === 'crew' && nobody))) crew(other(k)); }
      if (on.a.s === 2 && on.b.s === 2) { on.go = true; on.wait = null; out.push({ e: 'go' }); return out; }
      const held = ['a', 'b'].find((k) => on[k].s === 2); on.wait = null; if (held && on[other(held)].s === 0) { on.wait = TOGETHER - (t - on[held].t); if (on.wait <= 0) { out.push({ e: 'back', k: held, by: on[held].by }); put(held, 0); on.wait = null; } }
      if (left < LATEST) { out.push({ e: 'late', ids: on.ids }); on = null; }
      return out;
    },
  };
  return me;
}
