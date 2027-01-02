// The whole way a message takes between two players: the page of the host, its worker with a real room and match, and guests. Only PeerJS is a
// stand-in, with the same limit and the same errors as the real one. The real one is tried in browsers by tools/assess/large.mjs.
import nodeTest from 'node:test';
import assert from 'node:assert/strict';
import * as modules from 'node:module';
import { Worker as Thread } from 'node:worker_threads';
import { EventEmitter } from 'node:events';
import { START } from '../src/sim/rules.js';

const REFUSED = 16_300, wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, what, most = 20_000) => { for (const t = Date.now(); !f(); await wait(5)) if (Date.now() - t > most) assert.fail(`waited for ${what}`); };
const net = globalThis.net = { peers: new Map(), n: 0, sent: [], bend: null }; // bend(text, link): what arrives of a message to a guest, as a list
class Link extends EventEmitter {
  constructor(id) { super(); this.connectionId = id; this.open = false; this.dataChannel = Object.assign(new EventTarget(), { bufferedAmount: 0 }); }
  send(m) {
    if (!this.open) return void this.emit('error', Object.assign(new Error('not open'), { type: 'not-open-yet' }));
    const text = JSON.stringify(m), size = Buffer.byteLength(text); if (this.toGuest) net.sent.push(size);
    if (size >= REFUSED) return void this.emit('error', Object.assign(new Error('too big'), { type: 'message-too-big' }));
    for (const t of (this.toGuest && net.bend?.(text, this)) || [text]) setImmediate(() => { if (this.other.open) this.other.emit('data', JSON.parse(t)); });
  }
  close() { for (const l of [this, this.other]) if (l.open) { l.open = false; l.emit('close'); } }
}
net.Peer = class extends EventEmitter {
  constructor(id) { super(); this.links = []; if (typeof id === 'string') { this.id = id; net.peers.set(id, this); } setImmediate(() => { if (!this.destroyed) this.emit('open'); }); }
  connect(id) {
    const a = new Link(`dc_${++net.n}`), b = new Link(a.connectionId), to = net.peers.get(id); a.other = b; b.other = a; b.toGuest = true; this.links.push(a);
    setImmediate(() => { if (!to) return void this.emit('error', Object.assign(new Error(), { type: 'peer-unavailable' })); to.links.push(b); to.emit('connection', b); a.open = b.open = true; b.emit('open'); a.emit('open'); }); return a;
  }
  destroy() { this.destroyed = true; net.peers.delete(this.id); for (const l of this.links) l.close(); }
};
const test = modules.registerHooks ? nodeTest : nodeTest.skip; // Node 22.15 or newer
modules.registerHooks?.({ resolve: (name, at, next) => (name === 'peerjs' ? { url: net.missing ? 'data:text/javascript,throw new Error("no network")' : 'data:text/javascript,globalThis.net.fetched = true; export const Peer = globalThis.net.Peer', shortCircuit: true } : next(name, at)) });
// The worker of the host. Every snapshot in it also carries `pad`, as large as asked, with letters of every kind, so that messages have any size we like
globalThis.Worker = class {
  constructor(url) {
    this.thread = new Thread(`const { parentPort: p } = require('node:worker_threads'); globalThis.postMessage = (m) => p.postMessage(m); globalThis.onmessage = null; let size = 0, n = 0; const early = []; p.on('message', (d) => { if ('pad' in d) size = d.pad; else if (onmessage) onmessage({ data: d }); else early.push(d); });
      (async () => { const { Game } = await import(${JSON.stringify(new URL('../src/sim/game.js', import.meta.url).href)}), was = Game.prototype.snapshotFor; Game.prototype.snapshotFor = function (id) { const s = was.call(this, id); if (size) { const text = (n++ + ' "ü漢🌊\\\\ ').repeat(size / 16 | 0); s.pad = { text, sum: text.length, first: parseInt(text), hidden: id }; } return s; };
      await import(${JSON.stringify(url.href)}); for (const d of early.splice(0)) onmessage({ data: d }); p.postMessage('loaded'); })();`, { eval: true });
    this.up = new Promise((done) => { for (const e of ['error', 'exit']) this.thread.on(e, done); this.thread.on('message', (m) => { if (m === 'loaded') done(); }); });
    this.thread.on('message', (m) => { if (m !== 'loaded') this.onmessage?.({ data: m }); }); this.thread.on('error', (e) => { console.error(e); this.onerror?.(e); }); this.out = []; this.log = [];
  }
  postMessage(m) { this.log.push(m); this.thread.postMessage(m); } terminate() { this.up.then(() => this.thread.terminate()); } // Node itself crashes when a thread is stopped while its modules, one of which waits for another, are still loading
};
const { Session } = modules.registerHooks ? await import('../src/net/session.js') : {};

const quiet = (t) => { const said = []; t.mock.method(console, 'error', (...a) => said.push(a.join(' '))); return said; };
function player(join) { const p = { got: [], states: [], faults: [] }; p.s = new Session({ message: (m) => p.got.push(m), status: (x) => p.states.push(x), failed: (x) => (p.failed = x), fault: (f) => p.faults.push(f) }); join(p.s); p.of = (t) => p.got.filter((m) => m.t === t); p.snaps = () => p.of('s'); return p; }
async function room(t, { guests = 1, pad = 0, watch = [], start = true } = {}) {
  net.bend = null; net.sent.length = 0; const all = [], host = player((s) => s.host('Host')); all.push(host); t.after(async () => { net.bend = null; for (const p of all) p.s.close(); await wait(200); });
  await until(() => host.of('lobby').length, 'the lobby'); const code = host.of('lobby')[0].code; assert.equal(code.length, 4);
  const r = { host, code, all, pad: (n) => host.s.worker.thread.postMessage({ pad: n }), join: async (name, token, more) => { const g = player((s) => s.join(code, name, token)); all.push(g); if (more !== false) await until(() => g.of('joined').length || g.failed || g.of('err').length, `${name} to join`); return g; }, guests: [] };
  r.pad(pad); for (let i = 0; i < guests; i++) { const g = await r.join(`G${i}`); if (watch.includes(i)) g.s.send({ t: 'watch', on: true }); r.guests.push(g); }
  if (start) { await wait(30); const rev = host.of('lobby').at(-1).rev; r.guests.forEach((g, i) => { if (!watch.includes(i)) g.s.send({ t: 'ready', on: true, rev }); }); await until(() => host.of('lobby').at(-1).players.every((p, i) => i === 0 || p.watch || p.ready), 'everyone to be ready'); host.s.send({ t: 'start' }); await until(() => r.guests.every((g) => g.snaps().length > 2), 'the first snapshots'); }
  return r;
}
const right = (p, size) => { const all = p.snaps().filter((s) => s.pad); assert.ok(all.length, 'has large snapshots'); for (const s of all) { assert.equal(s.pad.text.length, s.pad.sum); assert.equal(s.pad.text, `${s.pad.first} "ü漢🌊\\ `.repeat(size / 16 | 0)); } for (let i = 1; i < all.length; i++) assert.ok(all[i].now > all[i - 1].now, 'in order'); };
const steady = async (r, ms = 600) => { const n = r.guests.map((g) => [g.snaps().length, g.states.length]); await wait(ms); r.guests.forEach((g, i) => { assert.ok(g.snaps().length > n[i][0] + 1, 'snapshots go on'); assert.equal(g.states.length, n[i][1], 'never lost the connection'); assert.equal(g.failed, undefined); }); };

test('the library that connects players is only fetched to host or to join, and says so when it cannot be', async (t) => {
  quiet(t); const at = [], make = (S) => { const p = { failed: [], got: [], faults: [] }; p.s = new S({ message: (m) => p.got.push(m), status: () => {}, failed: (x) => p.failed.push(x), fault: (f) => p.faults.push(f) }); at.push(p); return p; };
  t.after(async () => { net.missing = false; for (const p of at) p.s.close(); await wait(200); });
  const alone = make(Session); alone.s.host('Me', { alone: true }); await until(() => alone.got.some((m) => m.t === 'joined'), 'the match alone'); assert.ok(!net.fetched, 'not fetched to play alone');
  net.missing = true; const { Session: Other } = await import('../src/net/session.js?missing');
  for (const begin of [(s) => s.host('Me'), (s) => s.join('ABCD', 'Me')]) { const p = make(Other); begin(p.s); await until(() => p.failed.length, 'the words'); assert.match(p.failed[0], /could not be loaded/); assert.equal(p.failed.length, 1); assert.equal(p.faults[0].what, 'library'); assert.ok(p.s.closed); }
  const left = make(Other); left.s.host('Me'); left.s.close(); await wait(50); assert.equal(left.failed.length, 0, 'nothing is said to somebody who has left');
});
test('large snapshots, again and again, reach players and spectators as they were', async (t) => {
  for (const size of [14_000, 16_300, 60_000]) { const r = await room(t, { guests: 3, watch: [2], pad: size }); await steady(r); for (const g of r.guests) right(g, size); assert.ok(Math.max(...net.sent) <= 15_000); assert.equal(r.host.s.guests.size, 3); for (const p of r.all) p.s.close(); await wait(200); }
});
test('a small match is sent exactly as before, never in pieces', async (t) => {
  const seen = []; const r = await room(t, { guests: 2 }); net.bend = (x) => { seen.push(x); return [x]; }; await steady(r); assert.ok(seen.length > 8); assert.ok(seen.every((x) => !x.includes('"part"')));
});
test('four come in at once during a match with large snapshots, one of them gets no place, and nobody is lost', async (t) => {
  const r = await room(t, { guests: 1, pad: 40_000 }), late = await Promise.all([0, 1, 2, 3, 4].map((i) => r.join(`L${i}`))); const inside = late.filter((g) => g.of('joined').length), out = late.filter((g) => !g.of('joined').length);
  assert.equal(inside.length, 4); assert.match(out[0].of('err')[0].m, /already started/); await until(() => inside.every((g) => g.snaps().length > 2), 'their snapshots'); r.guests.push(...inside); await steady(r); for (const g of inside) { right(g, 40_000); assert.equal(g.of('round').length, 1); assert.equal(g.snaps()[0].pad.hidden, null, 'spectators see everything'); }
  assert.ok(r.guests[0].snaps().every((s) => s.pad.hidden === r.guests[0].of('joined')[0].id), 'a player only gets what is for them');
});
test('a player who comes back gets their seat and a whole snapshot, however often', async (t) => {
  const r = await room(t, { pad: 30_000 }), g = r.guests[0], id = g.of('joined')[0].id;
  for (let k = 1; k <= 3; k++) { const n = g.snaps().length; g.s.link.close(); await until(() => g.of('joined').length === k + 1 && g.snaps().length > n + 3, 'to be back'); assert.equal(g.of('joined').at(-1).id, id); assert.equal(g.states.at(-1), null); }
  right(g, 30_000); assert.equal(r.host.s.guests.size, 1, 'old connections are not kept');
  const again = await r.join('G0', g.s.token); assert.equal(again.of('joined')[0].id, id, 'also after refreshing the page');
});
test('a connection that ends in the middle of a message leaves nothing behind', async (t) => {
  const r = await room(t, { pad: 50_000 }), g = r.guests[0], was = g.s.link; let cut = false;
  net.bend = (x, l) => { if (cut) return [x]; if (/"part".*"n":2,/.test(x.slice(0, 60))) { cut = true; setImmediate(() => l.close()); return []; } return [x]; };
  await until(() => g.of('joined').length === 2, 'to be back'); const n = g.snaps().length; await until(() => g.snaps().length > n + 3, 'snapshots'); right(g, 50_000); assert.notEqual(g.s.link, was); assert.equal(g.s.breaks, undefined);
});
test('when a piece is missing the guest starts anew by themselves, and is not shown anything wrong', async (t) => {
  const said = quiet(t), r = await room(t, { pad: 50_000 }), g = r.guests[0]; let gone = 0; net.bend = (x) => (!gone && x.includes('"n":1,') ? (gone++, []) : [x]);
  await until(() => g.of('joined').length === 2 && g.snaps().at(-1), 'to be back'); await steady(r); right(g, 50_000); assert.equal(gone, 1); assert.equal(g.s.breaks.length, 1); assert.ok(said.some((x) => /not arrive whole/.test(x)));
});
test('pieces that come twice change nothing', async (t) => {
  const r = await room(t, { pad: 50_000 }); net.bend = (x) => (x.includes('"part"') ? [x, x] : [x]); await steady(r); right(r.guests[0], 50_000); assert.equal(r.guests[0].of('joined').length, 1);
});
test('if it never arrives whole, the guest is told and does not try for ever', async (t) => {
  quiet(t); const r = await room(t, { pad: 50_000 }), g = r.guests[0]; net.bend = (x) => (x.includes('"n":1,') ? [] : [x]); await until(() => g.failed, 'to give up'); assert.match(g.failed, /does not arrive whole/); assert.equal(g.of('joined').length, 4);
});
test('a message that PeerJS refuses costs nobody their place, and the next snapshot is whole', async (t) => {
  const said = quiet(t), r = await room(t), g = r.guests[0]; let whole = 0; net.bend = (x) => { if (x.includes('"all":1')) whole++; return [x]; };
  [...r.host.s.guests.values()][0].send({ t: 'x', s: 'a'.repeat(17_000) }); await steady(r); assert.equal(r.host.s.guests.size, 1); assert.equal(g.of('joined').length, 1); assert.equal(whole, 1); assert.ok(said.some((x) => /was not sent/.test(x)));
});
test('a slow line gets fewer snapshots, and all of them again as soon as it has caught up', async (t) => {
  const r = await room(t), g = r.guests[0], line = [...r.host.s.guests.values()][0].dataChannel; line.bufferedAmount = 70_000; await wait(200); const n = g.snaps().length; await wait(300); assert.ok(g.snaps().length <= n + 1, 'waits'); line.bufferedAmount = 0; line.dispatchEvent(new Event('bufferedamountlow')); await wait(300); assert.ok(g.snaps().length > n + 1, 'goes on'); assert.equal(g.states.filter(Boolean).length, 0);
});
test('a connection that really failed is closed at once at both ends', async (t) => {
  const r = await room(t), g = r.guests[0], c = [...r.host.s.guests.values()][0]; c.emit('error', Object.assign(new Error(), { type: 'negotiation-failed' })); assert.equal(c.open, false); assert.equal(g.states.at(-1), 'Connection lost. Reconnecting…'); await until(() => g.of('joined').length === 2, 'to be back'); assert.equal(r.host.s.guests.size, 1);
});
test('nonsense from a guest does not stop the match, and the host hangs up when it goes on', async (t) => {
  quiet(t); const r = await room(t, { guests: 2 }), [bad, good] = r.guests, link = bad.s.link, P = (o) => link.send({ t: 'part', id: 1, n: 0, of: 2, len: 9, s: 'x', ...o });
  for (const o of [{ of: 5, id: 1 }, { n: 7, id: 2 }, { s: 5, id: 3 }, { len: -1, id: 4 }]) P(o); link.send(null); link.send([1]); link.send({ t: 'zzz' }); await wait(80); assert.equal(link.open, true, 'four are forgiven');
  P({ id: 9, of: 1e9 }); await until(() => !link.open, 'the host to hang up'); await until(() => bad.of('joined').length === 2, 'to be let in again'); assert.equal(good.of('joined').length, 1); await steady({ guests: [good] });
});
test('orders that would have ended the match for everybody are dropped and written down, and the one who goes on with it loses the connection', async (t) => {
  quiet(t); const r = await room(t, { guests: 2 }), [bad, good] = r.guests, link = bad.s.link, evil = { toString: 1, valueOf: 1 };
  link.send({ t: 'join', v: 95, name: evil }); link.send({ t: 'view', id: null, by: evil }); link.send({ t: 'in', fish: 1, frud: evil }); link.send({ t: 'act', a: evil }); await until(() => r.host.faults.length === 4, 'four reports'); assert.equal(link.open, true, 'four are forgiven');
  assert.ok(r.host.faults.every((f) => f.kind === 'input' && /a value called/.test(f.what))); assert.match(r.host.faults[1].what, /^view/); await steady(r); link.send({ t: 'in', dive: evil }); await until(() => !link.open, 'the host to hang up');
  await steady({ guests: [good] }); assert.equal(r.host.failed, undefined); assert.equal(good.of('joined').length, 1); assert.equal(r.host.of('matchEnd').length, 0);
});
test('a stranger who sends nonsense instead of a name changes nothing for the others', async (t) => {
  quiet(t); const r = await room(t), peer = new net.Peer(), l = peer.connect(`sub-game-v1-${r.code}`); l.on('open', () => { for (let i = 0; i < 9; i++) l.send({ t: 'join', v: 95, name: { toString: 1, valueOf: 1 } }); }); await until(() => r.host.faults.length >= 5 && !l.open, 'the host to hang up'); await steady(r); assert.equal(r.host.of('lobby').at(-1).players.length, 2); peer.destroy();
});
test('somebody with another version is told so, and is not let in', async (t) => {
  const r = await room(t, { start: false }), peer = new net.Peer(), l = peer.connect(`sub-game-v1-${r.code}`), got = []; l.on('open', () => l.send({ t: 'join', v: 93, name: 'Old' })); l.on('data', (m) => got.push(m)); await until(() => got.length, 'an answer');
  assert.equal(got[0].t, 'err'); assert.match(got[0].m, /different versions/); assert.equal(r.host.of('lobby').at(-1).players.length, 2);
});
test('from the lobby to a match, through the eyes of a player, back to everything, and to the lobby again', async (t) => {
  const r = await room(t, { guests: 2, watch: [1], pad: 40_000 }), [p, w] = r.guests, id = p.of('joined')[0].id;
  for (const [to, seen] of [[id, id], [null, null], [r.host.of('joined')[0].id, r.host.of('joined')[0].id], [null, null]]) { w.s.send({ t: 'view', id: to }); await until(() => w.snaps().at(-1).pad.hidden === seen, 'the other view'); await steady(r); }
  right(w, 40_000); right(p, 40_000); p.s.send({ t: 'leave' }); await until(() => r.host.of('matchEnd').length && w.of('matchEnd').length, 'the match to end'); assert.equal(w.of('lobby').at(-1).phase, 'lobby');
  w.s.send({ t: 'watch', on: false }); await until(() => r.host.of('lobby').at(-1).players.filter((q) => !q.watch).length === 2, 'the spectator to take a submarine'); w.s.send({ t: 'ready', on: true, rev: r.host.of('lobby').at(-1).rev }); await until(() => r.host.of('lobby').at(-1).players[1].ready, 'ready'); const n = w.snaps().length; r.host.s.send({ t: 'start' }); await until(() => w.snaps().length > n + 3, 'the new match'); assert.equal(w.snaps().at(-1).pad.hidden, w.of('joined')[0].id, 'and now they only see their own part');
});
test('the fullest match with fire that never stops: players and somebody who keeps coming back to watch stay connected', async (t) => {
  const r = await room(t, { guests: 3, start: false }); r.host.s.send({ t: 'map', map: 'large' }); r.host.s.send({ t: 'rules', rules: { ...START, bots: ['hunter', 'gunner', 'trapper', 'gunner', 'hunter', 'gunner'], sides: 'ffa', ends: false, warships: 3, cargo: 4, orbital: true, full: true, loadout: { missile: -1, hyper: 0, icbm: 8, deep: 8, anti: -1, decoy: -1, torpedo: -1 } } }); await until(() => r.guests[0].of('lobby').at(-1).rules, 'the rules');
  const rev = r.host.of('lobby').at(-1).rev; for (const g of r.guests) g.s.send({ t: 'ready', on: true, rev }); await until(() => r.host.of('lobby').at(-1).players.every((p, i) => !i || p.ready), 'ready'); r.host.s.send({ t: 'start' }); await until(() => r.guests.every((g) => g.snaps().length > 3), 'snapshots');
  const fire = setInterval(() => { for (const p of r.all.slice(0, 4)) { const me = p.snaps().at(-1)?.me; if (me) for (const a of ['missile', 'torpedo']) p.s.send({ t: 'act', a, x: me.x + 900 * Math.sin(Date.now()), z: me.z + 900 * Math.cos(Date.now()), depth: 5, hdg: Date.now() % 6 }); } }, 100); t.after(() => clearInterval(fire));
  for (let k = 0; k < 6; k++) { const w = await r.join(`W${k}`); await until(() => w.snaps().length > 3, 'the whole match'); assert.equal(w.states.filter(Boolean).length, 0); w.s.close(); await wait(200); }
  await steady(r); assert.ok(net.sent.every((n) => n <= 15_000)); await until(() => r.host.s.guests.size === 3, 'connections to be let go');
});
