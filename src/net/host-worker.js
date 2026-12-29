// Runs the match for everyone, inside the hosting player's browser.
// It lives in a worker because browsers slow down timers in background tabs but not in workers,
// so the match keeps running if the host looks at another window.
import { Room } from '../sim/room.js';
import { PROTOCOL } from '../sim/constants.js';
import { cut, Joiner } from './pieces.js';

const SILENCE_LIMIT = 10_000;
const conns = new Map();
let room = null;

class Conn {
  constructor(cid) { this.cid = cid; this.open = true; this.busy = false; this.heard = performance.now(); this.joiner = new Joiner(); }
  send(m) { for (const part of this.cid === 'local' ? [m] : cut(m)) postMessage({ to: this.cid, m: part }); }
  close() { if (this.open) { this.open = false; conns.delete(this.cid); postMessage({ close: this.cid }); } }
}

function drop(cid) {
  const c = conns.get(cid);
  if (!c) return;
  c.open = false;
  conns.delete(cid);
  if (c.player) c.room.disconnected(c.player, c);
}

onmessage = ({ data: d }) => {
  if ('create' in d) { room = new Room(d.create, () => {}); return; }
  if (d.gone) { drop(d.gone); return; }
  if (d.busy) { const c = conns.get(d.busy); if (c) c.busy = d.value; return; }
  let c = conns.get(d.from);
  if (!c) { c = new Conn(d.from); conns.set(d.from, c); }
  c.heard = performance.now();
  const m = c.joiner.take(d.m);
  if (!m || typeof m !== 'object') return;
  if (m.t === 'time') c.send({ t: 'time', c: m.c });
  else if (c.player) room.handle(c.player, m);
  else if (m.t === 'join') {
    const problem = m.v === PROTOCOL
      ? room.add(c, m.name, typeof m.token === 'string' ? m.token : null)
      : 'You and the host have different versions of the game. Both refresh the page and try again.';
    if (problem) c.send({ t: 'err', m: problem });
  }
};

setInterval(() => {
  const now = performance.now();
  for (const c of [...conns.values()]) {
    if (c.cid !== 'local' && now - c.heard > SILENCE_LIMIT) { drop(c.cid); postMessage({ close: c.cid }); }
  }
}, 2000);
