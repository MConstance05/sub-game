// Runs the match for everyone, inside the hosting player's browser.
// It lives in a worker because browsers slow down timers in background tabs but not in workers,
// so the match keeps running if the host looks at another window.
import { Room } from '../sim/room.js';
import { PROTOCOL } from '../sim/constants.js';
import { Slimmer } from './slim.js';
import { Cutter, Joiner, BROKEN } from './pieces.js';
import { faultOf, kindOf } from './check.js';

const SILENCE_LIMIT = 10_000;
const GUEST_MOST = 4; // pieces to a message from a guest. They only send orders, so even one piece is unusual
const FAULTS = 5; // messages that make no sense before we hang up. They may come back, and get as many again
const conns = new Map();
let room = null;

// Told to the page of the host, which writes it down (faults.js). input: a player's message was no good, and has been dropped. inside: an error of the game itself
const report = (kind, what, e, about) => postMessage({ fault: { kind, what, ...(e && { name: e.name, message: e.message, stack: e.stack }), ...(about && { about }) } });

class Conn {
  constructor(cid) { this.cid = cid; this.open = true; this.busy = false; this.heard = performance.now(); this.joiner = new Joiner(GUEST_MOST); this.cutter = new Cutter(); this.faults = 0; }
  send(m) {
    const parts = this.cid === 'local' ? [m] : this.cutter.cut(m);
    for (const part of parts ?? [{ t: 'err', m: 'This match has grown too large to send to other players. The host can start a smaller one.' }]) postMessage({ to: this.cid, m: part });
  }
  // The next snapshot is whole again, after one that did not get out
  afresh() { this.slim = new Slimmer(); }
  fault(what, e) { report('input', what, e); if (++this.faults >= FAULTS && this.cid !== 'local') hangUp(this.cid); }
  close() { if (this.open) { this.open = false; conns.delete(this.cid); postMessage({ close: this.cid }); } }
}

function drop(cid) {
  const c = conns.get(cid);
  if (!c) return;
  c.open = false;
  conns.delete(cid);
  if (c.player) c.room.disconnected(c.player, c);
}

function hangUp(cid) { drop(cid); postMessage({ close: cid }); }

onmessage = ({ data: d }) => {
  if ('create' in d) { room = new Room(d.create, () => {}, (e, where, about) => report('inside', where, e, about)); return; }
  if (d.gone) { drop(d.gone); return; }
  if (d.lost) { conns.get(d.lost)?.afresh(); return; }
  if (d.busy) { const c = conns.get(d.busy); if (c) c.busy = d.value; return; }
  let c = conns.get(d.from);
  if (!c) { c = new Conn(d.from); conns.set(d.from, c); }
  c.heard = performance.now();
  const m = c.joiner.take(d.m);
  if (m === BROKEN) { c.fault('pieces that do not fit together'); return; } // orders come again all the time, so one of them can be missed
  if (!m || typeof m !== 'object' || Array.isArray(m)) return;
  const wrong = faultOf(m); if (wrong) { c.fault(`${kindOf(m)}: ${wrong}`); return; }
  // An order that is well formed and still fails was not foreseen. It is dropped, and the match goes on only if everything in it is still in order
  try { obey(c, m); } catch (e) { c.fault(kindOf(m), e); const hurt = room?.hurt(); if (hurt) room.broke(new Error(`The match was damaged by an order: ${hurt}`, { cause: e }), kindOf(m)); }
};
function obey(c, m) {
  if (m.t === 'time') c.send({ t: 'time', c: m.c });
  else if (c.player) room.handle(c.player, m);
  else if (m.t === 'join') {
    const problem = m.v === PROTOCOL
      ? room.add(c, m.name, typeof m.token === 'string' ? m.token : null)
      : 'You and the host have different versions of the game. Both refresh the page and try again.';
    if (problem) c.send({ t: 'err', m: problem });
  }
}

setInterval(() => {
  const now = performance.now();
  for (const c of [...conns.values()]) {
    if (c.cid === 'local') continue;
    if (now - c.heard > SILENCE_LIMIT) hangUp(c.cid);
    else if (c.joiner.late(now)) c.fault('a message that was never finished');
  }
}, 2000);
