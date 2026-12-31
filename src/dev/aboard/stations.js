// Who works where in one submarine, and what may be ordered from there. PROVISIONAL: a way to try shared control out, not a decision about roles. Nothing here draws or sends anything, so that the
// same rules can stand on the host of a match later (test/aboard-stations.test.js).
//   One person alone always has the whole boat: the crew carries on with whatever they leave. Several share it by the station they sit at; whoever sits down first has it, and hands it over or gets up.
const key = (...l) => new Set(l), STEER = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space', 'KeyC', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftSpace', 'ShiftC', 'KeyQ'], PICK = ['KeyT', 'KeyX'];
// keys: those of today's game that work at the station, so that nothing has to be learned again. orders: what the boat is told from there
export const STATIONS = {
  helm: { name: 'Helm', posts: ['helm', 'depth'], orders: ['speed', 'rudder', 'depth', 'ballast', 'quiet'], keys: key(...STEER), help: [['W S', 'speed'], ['A D', 'rudder'], ['Space C', 'rise, dive'], ['⇧ Space', 'emergency surface']] },
  table: { name: 'Tactical table', posts: ['table'], orders: ['pick', 'route', 'strike', 'mark'], keys: key(...PICK), help: [['Mouse', 'point'], ['Click', 'touch'], ['Wheel', 'zoom']] },
  torpedoes: { name: 'Torpedoes', posts: ['torpedoes'], orders: ['pick', 'torpedo', 'load', 'decoy', 'mine'], keys: key(...PICK, 'Digit1', 'Tab', 'Digit3', 'Digit5'), help: [['T X', 'choose a target'], ['1', 'fire a torpedo'], ['Tab', 'change the load'], ['3', 'decoy'], ['5', 'mine']] },
  missiles: { name: 'Missiles', posts: ['missiles'], orders: ['pick', 'missile', 'hyper'], keys: key(...PICK, 'Digit2', 'ShiftDigit2'), help: [['T X', 'choose a target'], ['2', 'cruise missile'], ['⇧ 2', 'hypersonic missile']] },
  defence: { name: 'Defence', posts: ['defence', 'drones'], orders: ['pick', 'sam', 'anti', 'decoy', 'scan'], keys: key(...PICK, 'KeyK', 'Digit6', 'Digit3', 'KeyZ'), help: [['K', 'anti-aircraft missile'], ['6', 'anti-missile'], ['3', 'decoy']] },
  sonar: { name: 'Sonar', posts: ['sonar', 'flank', 'tracks', 'log', 'chart'], orders: ['pick', 'ping', 'array', 'buoy'], keys: key(...PICK, 'KeyF', 'KeyH', 'KeyR'), help: [['T X', 'choose a contact'], ['F', 'active ping'], ['H', 'towed array'], ['R', 'radio buoy']] },
  damage: { name: 'Damage control', posts: ['damage'], orders: ['repair'], keys: key(), help: [] },
};
const HOLDS = Object.fromEntries(Object.entries(STATIONS).flatMap(([id, s]) => s.posts.map((p) => [p, id]))); export const stationOf = (post) => HOLDS[post] ?? null;
// What a key asks for. STEADY keys work as long as they are held down
const ASKS = { KeyW: 'speed', KeyS: 'speed', KeyA: 'rudder', KeyD: 'rudder', ArrowLeft: 'rudder', ArrowRight: 'rudder', Space: 'depth', KeyC: 'depth', ArrowUp: 'depth', ArrowDown: 'depth', ShiftSpace: 'ballast', ShiftC: 'ballast', KeyQ: 'quiet', KeyT: 'pick', KeyX: 'pick', Digit1: 'torpedo', Tab: 'load', Digit3: 'decoy', Digit5: 'mine', Digit2: 'missile', ShiftDigit2: 'hyper', KeyK: 'sam', Digit6: 'anti', KeyZ: 'scan', KeyF: 'ping', KeyH: 'array', KeyR: 'buoy' };
export const orderOf = (code) => ASKS[code] ?? null, STEADY = new Set(['KeyA', 'KeyD', 'Space', 'KeyC', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
// Two suggestions for who takes what when nobody has said anything, by how many are aboard. Every seat stays free to change
export const SPLITS = { 1: [['helm', 'table', 'torpedoes', 'missiles', 'defence', 'sonar', 'damage']], 2: [['helm', 'sonar', 'damage'], ['table', 'torpedoes', 'missiles', 'defence']], 3: [['helm', 'damage'], ['table', 'sonar'], ['torpedoes', 'missiles', 'defence']], 4: [['helm'], ['table'], ['torpedoes', 'missiles', 'defence'], ['sonar', 'damage']] };

const AWAY = 12, TWICE = 1.2; // seconds: how long the seat of somebody who has gone silent is kept, and how long the same shot from a second person counts as the first one again
export function createWatchbill() {
  const aboard = new Map(), seats = new Map(), asks = new Map(), last = new Map(); let now = 0;
  const me = {
    get people() { return [...aboard.values()]; }, holder: (post) => seats.get(post) ?? null, seatOf: (id) => [...seats].find(([, q]) => q === id)?.[0] ?? null, wish: (post) => asks.get(post) ?? null,
    board(id, name = id) { aboard.set(id, { id, name, seen: now }); return me; }, heard(id) { const p = aboard.get(id); if (p) p.seen = now; },
    leave(id) { aboard.delete(id); for (const [p, q] of seats) if (q === id) seats.delete(p); for (const [p, q] of asks) if (q === id) asks.delete(p); }, // the crew takes the seat over; what was last ordered stays as it is
    // Sits down if the seat is free. If not, the one who sits there is asked, and says yes with give()
    take(id, post) { if (!aboard.has(id) || !HOLDS[post]) return 'no'; const who = seats.get(post); if (who === id) return 'ok'; if (who) { asks.set(post, id); return 'asked'; } me.stand(id); seats.set(post, id); return 'ok'; },
    stand(id) { for (const [p, q] of seats) if (q === id) { seats.delete(p); const next = asks.get(p); if (next && aboard.has(next)) { asks.delete(p); me.take(next, p); } } },
    give(id) { const post = me.seatOf(id), to = post && asks.get(post); if (!to) return false; asks.delete(post); seats.delete(post); me.stand(to); seats.set(post, to); return true; },
    // May this person give this order now? Alone, everything from everywhere. The helm's two seats share the work once two people sit there: port has speed and rudder, starboard the depth
    may(id, order) {
      if (!aboard.has(id)) return 'not aboard'; if (aboard.size === 1) return null; const seat = me.seatOf(id); if (!seat) return 'no station'; const s = STATIONS[HOLDS[seat]]; if (!s.orders.includes(order)) return 'other station';
      if (HOLDS[seat] === 'helm') { const [a, b] = STATIONS.helm.posts.map((p) => seats.get(p)); if (a && b) { const dives = order === 'depth' || order === 'ballast'; if (dives !== (seat === 'depth')) return 'other pilot'; } } return null;
    },
    // Somebody else who sits at a station with this work. The captain, outside or on foot, has everything that nobody else has taken. A target may be chosen by all
    taken(id, order) { if (order === 'pick') return null; for (const [p, q] of seats) if (q !== id && STATIONS[HOLDS[p]].orders.includes(order)) return aboard.get(q) ?? null; return null; },
    // An order that must not happen twice (a shot, a decoy, a mine): the same from somebody else a moment later is taken as the same wish
    once(id, order, what = '') { const k = `${order} ${what}`, was = last.get(k); if (was && was.id !== id && now - was.t < TWICE) return false; last.set(k, { id, t: now }); return true; },
    step(dt) { now += dt; for (const p of [...aboard.values()]) if (now - p.seen > AWAY) me.leave(p.id); },
    state: () => ({ people: me.people.map(({ id, name }) => ({ id, name, seat: me.seatOf(id) })), asks: [...asks] }),
  };
  return me;
}

// The man at the wheel while no player sits there: brings the boat round to a course and from one point of a route to the next. Says which way the rudder goes, -1, 0 or 1
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export function createHelmsman() {
  let turning = 0, was = null;
  return {
    // me: x, z, h, v. route: points still to come; those reached are taken off
    steer(me, route, dt) {
      while (route.length && Math.hypot(route[0].x - me.x, route[0].z - me.z) < 45 + 6 * Math.abs(me.v)) route.shift(); if (!route.length) { was = null; return { rud: 0, done: true }; }
      if (was !== null && dt > 0) turning += (wrap(me.h - was) / dt - turning) * Math.min(1, dt * 4); was = me.h; const want = Math.atan2(route[0].x - me.x, -(route[0].z - me.z)), off = wrap(want - me.h - turning * 1.6); // looks ahead of the swing, so that the bow does not run past the course
      return { rud: Math.abs(off) < 0.035 ? 0 : Math.sign(off), off, done: false };
    },
  };
}
