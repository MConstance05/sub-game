// The line between computers for the crew of one submarine, over the same free service the game itself uses to bring players together. The captain opens the page with &crew and gets a code, the
// others come with &mate=CODE. It has the form that share.js asks for, so nothing else knows whether the crew sits at one computer or at four.
import { Peer } from 'peerjs';
import { Cutter, Joiner, BROKEN } from '../../net/pieces.js';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', PREFIX = 'sub-game-boat-v1-', FULL = 64_000, env = import.meta.env ?? {};
export const BROKER = env.VITE_PEER_HOST ? { host: env.VITE_PEER_HOST, port: Number(env.VITE_PEER_PORT) || 443, path: env.VITE_PEER_PATH || '/', secure: env.VITE_PEER_SECURE !== 'false' } : {};
const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(5)), (n) => LETTERS[n % LETTERS.length]).join('');
const write = (c, m) => { for (const part of c.cutter.cut(m) ?? []) c.send(part); }, ready = (c) => { c.cutter = new Cutter(); c.joiner = new Joiner(); return c; };

// The captain's end. tell(code or null, problem)
export function hostLine(tell) {
  const links = new Map(); let take = () => {}, peer = null, closed = false; // links: by the id that the mate gives themselves
  const open = (tries = 0) => {
    const code = newCode(); peer = new Peer(PREFIX + code, BROKER); peer.on('open', () => tell(code)); peer.on('disconnected', () => { if (!closed && !peer.destroyed) setTimeout(() => { if (!closed && peer.disconnected && !peer.destroyed) peer.reconnect(); }, 3000); });
    peer.on('error', (e) => { if (e.type === 'unavailable-id' && tries < 5) { peer.destroy(); open(tries + 1); } else if (!links.size) tell(null, e.type); });
    peer.on('connection', (raw) => {
      const c = ready(raw); let id = null; const gone = () => { if (id && links.get(id) === c) { links.delete(id); take({ t: 'bye', id }); } };
      c.on('data', (d) => { const m = c.joiner.take(d); if (m === BROKEN) { c.close(); gone(); return; } if (!m || typeof m.id !== 'string') return; if (id === null) { const old = links.get(m.id); id = m.id; links.set(id, c); if (old && old !== c) old.close(); } if (m.id === id) take(m); }); // nobody speaks for somebody else
      c.on('close', gone); c.on('error', gone);
    });
  };
  open();
  return { coded: true, take(f) { take = f; }, busy: (id) => (links.get(id)?.dataChannel?.bufferedAmount ?? 0) > FULL, send(m) { for (const [id, c] of links) if (c.open && (!m.to || m.to === id)) write(c, m); }, close() { closed = true; peer?.destroy(); } };
}
// A mate's end. It connects again by itself for as long as the page is open. state(): 'open', 'gone' (the service says that the captain's page is not there any more), 'silent' (no answer, while
// this computer is connected) or 'off' (this computer is not connected itself). again(): the line is open and dead. turn(code): to the next in command
export function joinLine(code, tell) {
  let take = () => {}, link = null, peer = null, closed = false, timer = 0, gone = false, on = false, tried = 0;
  const again = () => { if (closed || timer) return; link = null; timer = setTimeout(() => { timer = 0; connect(); }, 2000); };
  function connect() {
    peer?.destroy(); on = false; tried = Date.now(); const p = (peer = new Peer(BROKER)); p.on('error', (e) => { if (p !== peer) return; gone = e.type === 'peer-unavailable'; tell(e.type === 'peer-unavailable' ? 'No boat with that code' : 'Cannot reach the captain'); if (!link?.open) again(); });
    p.on('disconnected', () => { if (p === peer) on = false; }); p.on('open', () => { if (p !== peer) return; on = true; const c = ready(p.connect(PREFIX + code.toUpperCase(), { serialization: 'json', reliable: true })); c.on('open', () => { link = c; gone = false; tell(null); }); c.on('data', (d) => { const m = c.joiner.take(d); if (m === BROKEN) { c.close(); again(); } else if (m) take(m); }); c.on('close', () => { if (p === peer) again(); }); });
  }
  connect(); return { take(f) { take = f; }, send(m) { if (link?.open) write(link, m); }, state: () => (link?.open ? 'open' : gone ? 'gone' : on ? 'silent' : 'off'),
    again() { if (Date.now() - tried > 8000) { link = null; connect(); } }, turn(next) { if (!next || next === code) return; code = next; gone = false; link = null; clearTimeout(timer); timer = 0; connect(); }, close() { closed = true; clearTimeout(timer); peer?.destroy(); } };
}
// Several lines as one: the windows of this browser and other computers at the same time
export const both = (...l) => ({ coded: l.some((q) => q.coded), take(f) { for (const q of l) q.take(f); }, send(m) { for (const q of l) q.send(m); }, busy: (id) => l.some((q) => q.busy?.(id)), close() { for (const q of l) q.close(); } });
