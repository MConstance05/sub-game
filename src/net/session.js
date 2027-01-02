// Connects players directly to each other. One player hosts: their browser runs the match in a
// worker and everyone else opens a WebRTC data channel to it. The PeerJS broker only introduces
// browsers by room code; game traffic does not pass through it.
import { PROTOCOL } from '../sim/constants.js';
import { Filler } from './slim.js';
import { Cutter, Joiner, BROKEN } from './pieces.js';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O, they read as numbers
const PREFIX = 'sub-game-v1-';
const JOIN_TIMEOUT = 15_000;
const SILENCE_LIMIT = 8000;
const RETRY_FOR = 40_000;
const FULL = 64_000, EASED = 16_000; // bytes waiting to leave: above the first a player gets no more snapshots, and below the second they do again
const BREAKS = 3; // messages from the host that could not be put together, within a minute, before we give up
const MINOR = ['message-too-big', 'not-open-yet']; // what PeerJS reports when it did not send one message, while the connection itself is fine

// The default is the free public PeerJS broker. Set these at build time to use your own.
const env = import.meta.env ?? {};
const BROKER = env.VITE_PEER_HOST
  ? { host: env.VITE_PEER_HOST, port: Number(env.VITE_PEER_PORT) || 443, path: env.VITE_PEER_PATH || '/', secure: env.VITE_PEER_SECURE !== 'false' }
  : {};

// PeerJS is fetched when somebody hosts or joins. As it starts it opens a connection to see what the browser can do, which holds up the page for up to two seconds: too much for everybody who plays alone
let lib = null;
const library = () => (lib ??= import('peerjs').then((m) => m.Peer, (e) => { lib = null; throw e; }));
const NO_LIBRARY = 'The part of the game that connects players could not be loaded. Check your internet connection, refresh the page and try again.';

const randomCode = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => LETTERS[n % LETTERS.length]).join('');

const PROBLEMS = {
  'peer-unavailable': 'No match found with that code. Check the code, and that the host still has the game open.',
  network: 'Could not reach the service that connects players. Check your internet connection and try again.',
  'server-error': 'The service that connects players is not responding. Try again in a minute.',
  'socket-error': 'The service that connects players is not responding. Try again in a minute.',
  'browser-incompatible': 'This browser cannot connect to other players. Try a current version of Chrome, Edge or Firefox.',
};
const problemText = (err) => PROBLEMS[err?.type] ?? 'Could not connect to the other player. Try again.';

export class Session {
  // handlers: { message(m), status(text | null), failed(text), fault({ kind, what, name, message, stack, about }) }. The last is for whoever looks into it, and may be left out
  constructor(handlers) {
    this.on = handlers;
    this.closed = false;
    this.latency = 0;
    this.filler = new Filler();
    this.beat = setInterval(() => this.send({ t: 'time', c: performance.now() }), 2000);
  }

  receive(m) {
    if (this.closed) return; // something still in flight when the room closed
    this.heard = performance.now();
    if (m === undefined) return; // a piece of a message that is not whole yet
    if (m?.t === 'time') { this.latency = performance.now() - m.c; return; }
    if (m?.t === 'joined') this.token = m.token;
    this.on.message(m?.t === 's' ? this.filler.fill(m) : m);
  }

  // ---- hosting -----------------------------------------------------------
  host(name, { alone = false } = {}) {
    this.isHost = true;
    this.guests = new Map();
    this.worker = new Worker(new URL('./host-worker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data: d }) => {
      if (d.fault) { this.fault(d.fault); return; }
      if (d.close) { this.guests.get(d.close)?.close(); this.guests.delete(d.close); return; }
      if (d.to === 'local') { this.receive(d.m); return; }
      const c = this.guests.get(d.to);
      if (!c?.open) return;
      c.send(d.m);
      if ((c.dataChannel?.bufferedAmount ?? 0) > FULL) this.setBusy(d.to, c, true);
    };
    this.worker.onerror = (e) => { this.fault({ kind: 'inside', what: 'worker', message: e?.message, stack: e?.filename && `${e.filename}:${e.lineno}` }); this.fail('The match stopped because of an error. Start a new one.'); };
    this.deliver = (m) => this.worker.postMessage({ from: 'local', m });
    const begin = (code) => {
      if (this.begun) return;
      this.begun = true;
      this.worker.postMessage({ create: code });
      this.deliver({ t: 'join', v: PROTOCOL, name });
    };
    if (alone) begin('');
    else this.openRoom(begin, 0);
  }

  // The library, or null when the room has been closed meanwhile or there is none to be had
  async library(still = () => true) {
    try { const Peer = await library(); return this.closed || !still() ? null : Peer; } catch (e) { this.fault({ kind: 'link', what: 'library', message: e?.message }); if (still()) this.fail(NO_LIBRARY); return null; }
  }

  async openRoom(begin, attempt) {
    const Peer = await this.library(); if (!Peer) return;
    const code = randomCode();
    const peer = new Peer(PREFIX + code, BROKER);
    this.peer = peer;
    peer.on('open', () => { this.brokerRetry = 0; this.on.status(null); begin(code); });
    peer.on('connection', (c) => this.accept(c));
    peer.on('disconnected', () => {
      // Players already in the match are unaffected; only new joins need the broker
      if (this.closed || peer.destroyed) return;
      this.brokerRetry = Math.min((this.brokerRetry || 1) * 2, 30);
      setTimeout(() => { if (!this.closed && !peer.destroyed && peer.disconnected) peer.reconnect(); }, this.brokerRetry * 1000);
    });
    peer.on('error', (err) => {
      if (this.begun) return;
      this.fault({ kind: 'link', what: err?.type, message: err?.message });
      peer.destroy();
      if (err.type === 'unavailable-id' && attempt < 5) this.openRoom(begin, attempt + 1);
      else this.fail(problemText(err));
    });
  }

  accept(c) {
    const cid = c.connectionId;
    c.on('open', () => {
      this.guests.set(cid, c);
      c.dataChannel.bufferedAmountLowThreshold = EASED; c.dataChannel.addEventListener('bufferedamountlow', () => this.setBusy(cid, c, false));
    });
    c.on('data', (m) => { if (this.guests.has(cid)) this.worker.postMessage({ from: cid, m }); });
    const gone = () => { if (this.guests.delete(cid)) this.worker.postMessage({ gone: cid }); };
    c.on('close', gone);
    c.on('error', (err) => {
      if (MINOR.includes(err?.type)) { console.error('A message to a player was not sent.', err); if (this.guests.has(cid)) this.worker.postMessage({ lost: cid }); return; }
      gone(); c.close(); // or they would only find out by the silence
    });
  }

  setBusy(cid, c, on) { if (!!c.wasBusy !== on && this.guests.get(cid) === c) { c.wasBusy = on; this.worker.postMessage({ busy: cid, value: on }); } }

  // ---- joining -----------------------------------------------------------
  join(code, name, token) {
    this.code = code.toUpperCase();
    this.name = name;
    this.token = token;
    this.deliver = (m) => { if (this.link?.open) for (const part of this.link.cutter.cut(m) ?? []) this.link.send(part); };
    this.connect();
    this.watch = setInterval(() => {
      if (this.link?.open && performance.now() - this.heard > SILENCE_LIMIT) this.dropped(this.link);
      else if (this.link?.joiner.late()) this.broken(this.link);
    }, 1000);
  }

  async connect() {
    this.peer?.destroy();
    const turn = (this.turn = {}), Peer = await this.library(() => this.turn === turn); if (!Peer) return; // a later try has taken over
    const peer = new Peer(BROKER);
    this.peer = peer;
    const giveUp = setTimeout(() => {
      this.attemptFailed(peer, 'Could not reach the host. Their network or yours may be blocking direct connections. Try again, or have someone else host.');
    }, JOIN_TIMEOUT);
    peer.on('open', () => {
      const link = peer.connect(PREFIX + this.code, { serialization: 'json', reliable: true });
      link.cutter = new Cutter(); link.joiner = new Joiner(); // nothing half received is taken over into another connection
      link.on('open', () => {
        clearTimeout(giveUp);
        this.link = link;
        this.heard = performance.now();
        this.lostAt = null;
        this.on.status(null);
        link.send({ t: 'join', v: PROTOCOL, name: this.name, token: this.token });
      });
      link.on('data', (d) => { if (this.link !== link) return; const m = link.joiner.take(d); if (m === BROKEN) this.broken(link); else this.receive(m); });
      link.on('error', (err) => console.error('The connection to the host reports a problem.', err)); // if it is the end of it, 'close' follows
      link.on('close', () => { if (this.link === link) this.dropped(link); });
    });
    peer.on('error', (err) => {
      if (this.link?.open && peer === this.peer) return; // the broker went away but the match is fine
      clearTimeout(giveUp);
      this.fault({ kind: 'link', what: err?.type, message: err?.message });
      this.attemptFailed(peer, problemText(err));
    });
  }

  attemptFailed(peer, text) {
    if (this.closed || peer !== this.peer) return;
    if (this.token && this.lostAt && performance.now() - this.lostAt < RETRY_FOR) {
      this.peer = null;
      peer.destroy();
      setTimeout(() => { if (!this.closed) this.connect(); }, 2000);
    } else this.fail(this.lostAt ? 'The connection to the host was lost, so the match has ended.' : text);
  }

  // Every snapshot builds on the one before, so after a gap only a new start is right: reconnecting gives the seat back and everything whole
  broken(link) {
    const now = performance.now(); this.breaks = [...(this.breaks ?? []).filter((t) => now - t < 60_000), now];
    console.error('A message from the host did not arrive whole.');
    if (this.breaks.length > BREAKS) this.fail('What the host sends does not arrive whole. Both refresh the page and try again.');
    else this.dropped(link);
  }

  dropped(link) {
    if (this.closed || this.link !== link) return;
    this.link = null;
    link.close();
    this.lostAt ??= performance.now();
    this.on.status('Connection lost. Reconnecting…');
    this.connect();
  }

  // ------------------------------------------------------------------------
  send(m) { if (!this.closed) this.deliver?.(m); }

  fault(f) { this.on.fault?.(f); }
  fail(text) { if (!this.closed) { this.close(); this.on.failed(text); } }

  close() {
    if (this.closed) return;
    this.send({ t: 'leave' });
    this.closed = true;
    clearInterval(this.beat);
    clearInterval(this.watch);
    const { peer, worker } = this;
    for (const c of this.guests?.values() ?? []) if (c.open) c.send({ t: 'err', m: 'The host left, so the match has ended.' });
    // Give the goodbye a moment to leave before tearing the channel down
    setTimeout(() => { peer?.destroy(); worker?.terminate(); }, 150);
  }
}
