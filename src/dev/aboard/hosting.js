// What has to be different about the line to a match so that a boat outlives its captain's page. Three things can happen, and only the last two concern this file:
//   the captain leaves their station     the watch bill gives the work to others (stations.js); nothing here
//   the captain's page goes, and the match runs elsewhere      the next in command takes the same seat in the match with the token that goes with it
//   the captain's page goes, and the match ran in it           the next in command has a copy of the match that is at most two seconds old, and it goes on in their page (keep.js). Other boats
//                                                              look for the host again under the same code, as they do after any broken line, and find the new one
import { Peer } from 'peerjs';
import { Session } from '../../net/session.js';
import { PROTOCOL } from '../../sim/constants.js';
import { BROKER } from './crewline.js';
import Keeper from './keep-worker.js?worker'; // oxlint-disable-line import/default -- made by Vite
export const PREFIX = 'sub-game-v1-'; // as in session.js, held against it by test/aboard-heir.test.js
const CLAIM = 90_000; // for so long the old host's code is asked for: the service keeps it for up to a minute when a computer simply goes dark

// on: { kept(session, text) a copy of the match, leaves(session) -> true if a crew goes on without this page, dropped(session) -> milliseconds to wait before looking for the host again }
export function prepare(on) {
  const { host, close, dropped } = Session.prototype;
  Session.prototype.host = function withCopy(name, o = {}) {
    const Usual = globalThis.Worker, ours = new Keeper(); globalThis.Worker = function Ours() { return ours; }; try { host.call(this, name, o); } finally { globalThis.Worker = Usual; } // the only line of it that has to differ
    const take = this.worker.onmessage; this.worker.onmessage = (e) => { if ('kept' in e.data) on.kept(this, e.data.kept); else if (e.data.unkept) this.fail('The match could not be carried on.'); else take(e); };
  };
  Session.prototype.close = function leave() {
    if (this.closed || !on.leaves(this)) { close.call(this); return; } this.closed = true; clearInterval(this.beat); clearInterval(this.watch); const { peer, worker } = this; setTimeout(() => { peer?.destroy(); worker?.terminate(); }, 150); // no goodbye: the seat is taken over, and the others are to look for the host again
  };
  Session.prototype.dropped = function lost(link) {
    const wait = !this.closed && this.link === link && on.dropped(this); if (!wait) { dropped.call(this, link); return; }
    this.link = null; link.close(); this.lostAt ??= performance.now(); this.on.status('Connection lost. Reconnecting…'); setTimeout(() => { if (!this.closed) this.connect(); }, wait);
  };
}
// Goes on in this page with what the captain before had. kept: { kind: 'seat' | 'match', code, token, name, match? }
export function carryOn(kept, handlers) {
  const s = new Session(handlers); if (kept.kind === 'seat') { s.join(kept.code, kept.name, kept.token); return s; }
  s.openRoom = () => { s.begun = true; s.worker.postMessage({ revive: kept.match }); s.worker.postMessage({ create: kept.code }); s.deliver({ t: 'join', v: PROTOCOL, name: kept.name, token: kept.token }); if (kept.code) claim(s, kept.code, Date.now() + CLAIM); };
  s.host(kept.name); Object.assign(s, { alone: kept.alone, started: true }); return s;
}
function claim(s, code, until) {
  const peer = new Peer(PREFIX + code, BROKER); s.peer = peer; let mine = false; const again = (ms) => setTimeout(() => { if (!s.closed && Date.now() < until) claim(s, code, until); }, ms);
  peer.on('open', () => { mine = true; }); peer.on('connection', (c) => s.accept(c)); peer.on('disconnected', () => { if (mine && !s.closed && !peer.destroyed) setTimeout(() => { if (!s.closed && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 2000); });
  peer.on('error', () => { if (!mine) { peer.destroy(); again(2000); } });
}
