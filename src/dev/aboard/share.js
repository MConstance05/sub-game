// PROVISIONAL: several people in one submarine, to be tried before anything is decided. The one whose match it is (the captain) keeps the only true boat; everybody else sends wishes and gets the picture
// back. So far the people sit at windows of one browser (BroadcastChannel); a link between computers can take its place by giving createShare another `line`.
//   mate -> captain:  hello {name}, at {at, yaw, v, post}, sit {post}, stand, give, key {code, down}, order {kind, data, lists}, bye
//   captain -> mates: boat {map, layout}, feed {...}, seat {to, post, how}, word {to, text}
import { STATIONS, STEADY, orderOf, stationOf } from './stations.js';
export const LISTS = ['route', 'strike', 'marks'], EVERY = 0.1, SAID = { 'no station': 'Sit down at a station first', 'other station': 'That is another station’s work', 'other pilot': 'The other pilot has that', 'not aboard': 'Not aboard' };
export function windows(name = 'subgame.boat') { const c = new BroadcastChannel(name); return { send: (m) => c.postMessage(m), take: (f) => { c.onmessage = (e) => f(e.data); }, close: () => c.close() }; }
const id = () => `p${Math.random().toString(36).slice(2, 9)}`;

// The captain's side. does: { press(code), hold(code, on), order(kind, data), boat() => {map, layout}, picture() => what the mates see, say(text) }
export function createCaptain(line, bill, does) {
  const mates = new Map(); let wait = 0;
  const drop = (m) => { for (const c of m.held) does.hold(c, false); m.held.clear(); }, word = (to, text) => line.send({ t: 'word', to, text }), gone = (m) => { drop(m); bill.leave(m.id); mates.delete(m.id); does.say(`${m.name} has left the boat`); };
  // Whoever had asked for a seat that is now theirs is told so
  let mine = null; const tell = () => { for (const m of mates.values()) { const post = bill.seatOf(m.id); if (post && post !== m.post) line.send({ t: 'seat', to: m.id, post, how: 'ok' }); m.post = post; } const post = bill.seatOf('me'); if (post && post !== mine) does.seat?.(post); mine = post; };
  line.take((q) => { hear(q); tell(); }); const hear = (q) => {
    if (q.t === 'hello') { if (!mates.has(q.id)) { const m = { id: q.id, name: `Crew ${mates.size + 2}`, at: null, yaw: 0, v: 0, held: new Set() }; if (mates.size >= 3) return word(q.id, 'The boat is full'); mates.set(q.id, m); bill.board(q.id, m.name); does.say(`${m.name} has come aboard`); } line.send({ t: 'boat', to: q.id, ...does.boat() }); return; }
    const m = mates.get(q.id); if (!m) return; bill.heard(q.id);
    if (q.t === 'at') Object.assign(m, { at: q.at, yaw: q.yaw, v: q.v });
    else if (q.t === 'sit') { const how = bill.take(q.id, q.post); if (how !== 'ok') line.send({ t: 'seat', to: q.id, post: q.post, how }); if (how === 'asked') does.say(`${m.name} asks for: ${STATIONS[stationOf(q.post)].name}`); }
    else if (q.t === 'stand') { drop(m); bill.stand(q.id); } else if (q.t === 'give') { drop(m); bill.give(q.id); } else if (q.t === 'bye') gone(m);
    else if (q.t === 'key') {
      if (!q.down) { if (m.held.delete(q.code)) does.hold(q.code, false); return; } const o = orderOf(q.code), no = !o ? 'other station' : bill.may(q.id, o); if (no) { word(q.id, SAID[no] ?? no); return; }
      if (STEADY.has(q.code)) { m.held.add(q.code); does.hold(q.code, true); } else if (bill.once(q.id, o)) does.press(q.code, q.id);
    } else if (q.t === 'order') { const need = { steer: 'route', propose: 'strike' }[q.kind] ?? q.kind, no = bill.may(q.id, need); if (no) word(q.id, SAID[no] ?? no); else does.order(q.kind, q.data, q.lists, q.id); }
  };
  return { mates, word, step(dt) { for (const m of [...mates.values()]) if (!bill.people.some((p) => p.id === m.id)) gone(m); tell(); if (!mates.size || (wait -= dt) > 0) return; wait = EVERY; line.send({ t: 'feed', bill: bill.state(), people: [...mates.values()].map(({ id, name, at, yaw, v }) => ({ id, name, at, yaw, v })), ...does.picture() }); }, close() { line.close(); } };
}

// A mate's side. on: { boat(q), feed(q), seat(post, how), word(text) }
export function createMate(line, on) {
  const me = id(); let wait = 0, silent = 9; line.take((q) => { if (q.to && q.to !== me) return; if (q.t === 'feed') silent = 0; if (q.t === 'seat') on.seat(q.post, q.how); else if (q.t === 'word') on.word(q.text); else on[q.t]?.(q); });
  const send = (t, x) => line.send({ t, id: me, ...x }); addEventListener('pagehide', () => send('bye'));
  return { id: me, send, step(dt, who) { silent += dt; if ((wait -= dt) > 0) return; wait = silent > 1.5 ? 1 : EVERY; if (silent > 1.5) send('hello'); if (who) send('at', { at: who.at, yaw: who.yaw, v: who.speed }); }, get lost() { return silent > 3; } };
}
