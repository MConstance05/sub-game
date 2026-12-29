// What goes over the wire, worked out by the real room, the real rules and the real way of sending (src/net), without a connection: four players and four
// spectators sit in one room and every message to each of them is weighed, in the pieces in which it would be sent. Same seed, same bytes.
//
//   join      the whole situation, which somebody gets who joins, comes back or starts to watch: the largest message there is
//   snapshot  what changed, 20 times a second       event   everything that happens in between
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { load, seeded } from './matches.mjs';
import { mean, quantile } from './stats.mjs';

export const REFUSED = 16_300; // bytes: PeerJS sends no single message of this size or more on a JSON connection
const RULES = {
  usual: { about: 'A standard match, four players', rules: null },
  largest: { about: 'The fullest match of the lobby with the usual weapons', most: true, bots: ['hunter', 'gunner', 'trapper', 'gunner', 'hunter', 'gunner'] },
  salvo: { about: 'The same with unlimited weapons, and four players who fire as fast as they may', most: true, fire: true, bots: ['hunter', 'gunner', 'trapper', 'gunner', 'hunter', 'gunner'], loadout: { missile: -1, hyper: 0, icbm: 8, deep: 8, anti: -1, decoy: -1, torpedo: -1 } },
};
export const NETS = Object.keys(RULES);

export async function netCheck(root, name, { seconds = 60, before = 30, seed = 29 } = {}) {
  const C = RULES[name], has = fs.existsSync(path.join(root, 'src/net/pieces.js')), [{ Room }, R, { Slimmer, Filler }, pieces] = await Promise.all([load(root, 'src/sim/room.js'), load(root, 'src/sim/rules.js'), load(root, 'src/net/slim.js'), has ? load(root, 'src/net/pieces.js') : null]);
  const cutter = pieces?.Cutter && new pieces.Cutter(), cut = cutter ? (m) => cutter.cut(m) ?? [] : pieces?.cut ?? ((m) => [m]), size = (m) => Buffer.byteLength(JSON.stringify(m)), chance = Math.random; Math.random = seeded(seed);
  try {
    const seats = Array.from({ length: 8 }, (_, i) => ({ who: i < 4 ? 'player' : 'spectator', by: {}, sent: 0, messages: [], pieces: 0, filler: new Filler() })); let on = false, pack = 0, read = 0, times = 0, reads = 0, largestPiece = 0, most = 1;
    const conn = (s) => ({ open: true, close() {}, send(m) { if (!on) { if (m.t === 's') s.filler.fill(JSON.parse(JSON.stringify(m))); return; } const a = performance.now(), parts = cut(m), text = parts.map((p) => JSON.stringify(p)); pack += performance.now() - a; let n = 0; for (const t of text) { const b = Buffer.byteLength(t); n += b; largestPiece = Math.max(largestPiece, b); } most = Math.max(most, parts.length); s.pieces += parts.length; s.sent += n; s.messages.push(n); const k = m.t === 's' ? 'snapshot' : m.t === 'ev' ? 'event' : 'other'; s.by[k] = (s.by[k] ?? 0) + n; if (m.t === 's') { const w = JSON.stringify(m), c = performance.now(), got = JSON.parse(w); s.filler.fill(got); read += performance.now() - c; reads++; } } });
    const room = new Room('PERF', () => {}); for (const [i, s] of seats.entries()) { room.add(conn(s), `Seat ${i + 1}`); if (i >= 4) room.handle(room.players[i], { t: 'watch', on: true }); } const [host] = room.players; clearInterval(room.timer);
    if (C.most || C.bots) { room.handle(host, { t: 'map', map: 'large' }); room.handle(host, { t: 'rules', rules: { ...R.START, bots: C.bots, sides: 'ffa', ends: false, warships: 3, cargo: 4, orbital: true, fleet: { ...R.FLEET.most, side: 'all', rearm: 60, skill: 'fierce' }, ...(C.loadout && { full: true, loadout: C.loadout }) } }); }
    for (const p of room.players) if (p !== host) room.handle(p, { t: 'ready', on: true, rev: room.rev }); room.handle(host, { t: 'start' }); clearInterval(room.timer); if (!room.game) throw new Error('The match did not start'); const g = room.game; g.time = 0; if (C.most) g.checkOver = () => {};
    const join = { player: [], spectator: [] }, joinPieces = [], ids = room.players.filter((p) => !p.watch).map((p) => p.id); let snaps = 0;
    for (let i = 0; i < (before + seconds) * 30 && room.game === g; i++) {
      on = i >= before * 30; if (C.fire) for (const [p, id] of ids.entries()) { const q = g.subs.get(id); if (!q?.alive) continue; q.orderY = -12; q.hull = 100; const w = i / 300 + p * 1.6, near = (v) => Math.max(-3900, Math.min(3900, v)); g.action(id, { a: 'missile', x: near(q.x + Math.sin(w) * 3000), z: near(q.z + Math.cos(w) * 3000), depth: 5 }); if (i % 45 === 0) g.action(id, { a: 'torpedo', hdg: w, depth: 60 }); }
      room.step(1 / 30); if (i % 3 !== 1) { const a = performance.now(); room.sendSnapshots(); if (on) { times += performance.now() - a; snaps++; } }
      if (on && i % 30 === 0) for (const [k, id] of [['player', ids[0]], ['spectator', null]]) { const parts = cut(new Slimmer().pack(g.snapshotFor(id))), n = parts.reduce((q, p) => q + size(p), 0); join[k].push(n); joinPieces.push(parts.length); largestPiece = Math.max(largestPiece, ...parts.map(size)); }
    }
    clearInterval(room.timer); room.game = null; const span = join.player.length, rate = (n) => (n * 8) / 1000 / span, of = (w) => seats.filter((s) => s.who === w);
    // Everybody but the host gets theirs over the wire. The host's own page is on the same computer
    const wire = seats.slice(1), all = wire.flatMap((s) => s.messages), P = of('player').slice(1), W = of('spectator'), share = {}; for (const s of wire) for (const [k, n] of Object.entries(s.by)) share[k] = (share[k] ?? 0) + n;
    return { name, about: C.about, seconds: span, join: { player: Math.max(...join.player), spectator: Math.max(...join.spectator), usual: Math.round(mean(join.spectator)), pieces: Math.max(...joinPieces) }, message: { mean: Math.round(mean(all)), p99: quantile(all, 0.99), largest: Math.max(...all) }, piece: { largest: largestPiece, most: Math.max(most, ...joinPieces), limit: pieces?.LIMIT ?? REFUSED, refused: REFUSED }, kbit: { player: rate(mean(P.map((s) => s.sent))), spectator: rate(mean(W.map((s) => s.sent))), host: rate(wire.reduce((n, s) => n + s.sent, 0)) }, perSecond: all.length / wire.length / span, share, cost: { send: times / snaps, read: read / reads, pack: pack / snaps } };
  } finally { Math.random = chance; }
}

export function netMetrics(list, metric) {
  const M = {}; for (const r of list) { const p = `net/${r.name}`; Object.assign(M, {
    [`${p}/piece.largest`]: metric(r.piece.largest, 'bytes', 'counted'), [`${p}/join.player`]: metric(r.join.player, 'bytes', 'counted'), [`${p}/join.spectator`]: metric(r.join.spectator, 'bytes', 'counted'), [`${p}/join.pieces`]: metric(r.join.pieces, 'pieces', 'counted'),
    [`${p}/message.mean`]: metric(r.message.mean, 'bytes', 'counted'), [`${p}/message.p99`]: metric(r.message.p99, 'bytes', 'counted'), [`${p}/kbit.player`]: metric(r.kbit.player, 'kbit/s', 'counted'), [`${p}/kbit.spectator`]: metric(r.kbit.spectator, 'kbit/s', 'counted'), [`${p}/kbit.host`]: metric(r.kbit.host, 'kbit/s', 'counted'), [`${p}/rate`]: metric(r.perSecond, 'a second', 'counted'),
    [`${p}/cost.send`]: metric(r.cost.send, 'ms', 'measured'), [`${p}/cost.read`]: metric(r.cost.read, 'ms', 'measured') }); } return M;
}

// Each in a process of its own, side by side
const SELF = fileURLToPath(import.meta.url);
export const netRun = (root, names = NETS, o = {}) => Promise.all(names.map((n) => new Promise((ok, no) => { const c = spawn(process.execPath, [SELF, root, n, JSON.stringify(o)], { stdio: ['ignore', 'pipe', 'inherit'] }); let s = ''; c.stdout.on('data', (d) => { s += d; }); c.on('error', no); c.on('exit', (code) => { try { ok(JSON.parse(s)); } catch { no(new Error(`The messages of ${n} could not be weighed (code ${code})`)); } }); })));
if (process.argv[1] && path.resolve(process.argv[1]) === SELF) console.log(JSON.stringify(await netCheck(path.resolve(process.argv[2]), process.argv[3], JSON.parse(process.argv[4] ?? '{}'))));
