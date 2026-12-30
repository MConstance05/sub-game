// A room holds up to four players, those who only watch, their lobby settings and the running match.
// It only talks to connection objects shaped like { send(msg), close(), open, busy }, so the same
// code runs inside the hosting player's browser today and could run on a dedicated server later.
import { WORLD, TICK_RATE, SNAPSHOT_RATE, MAX_PLAYERS, PLAYER_COLORS, ROUND, PRACTICE, cleanRacks } from './constants.js';
import { buildTerrain } from './terrain.js';
import { Game } from './game.js';
import { cleanRules, FLEET, botsOf, limitOf, standardOff } from './rules.js';
import { cleanMix } from './hyper.js';
import { cleanPod } from './skypod.js';
import { USUAL, cleanMap } from './maps.js';
import { RANDOM, cleanLayout, pickLayout } from './layouts.js';
import { MAX_WATCHERS, forWatchers, worthWatching, cleanLook, LINGER } from './spectate.js';
import { Slimmer } from '../net/slim.js';

const terrain = buildTerrain();
const RECONNECT_GRACE = 45_000;

const randomId = (bytes) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
export const cleanName = (n) => (typeof n === 'string' ? n : Number.isFinite(n) ? `${n}` : '').replace(/[\p{C}]/gu, '').trim().slice(0, 16) || 'Captain';

export class Room {
  // onFault(error, where): told when a step of the match fails. Without it the error goes on to whoever moves the match, as in the tests
  constructor(code, onEmpty, onFault = null) {
    this.code = code;
    this.onEmpty = onEmpty;
    this.onFault = onFault;
    this.players = []; // everyone in the room. Those with `watch` have no submarine
    this.hostId = null;
    this.wins = 2;
    this.rules = null; // the host's own match, or null for a standard one
    this.limited = false; // torpedoes in a standard match; a match of the host's own has it in its rules
    this.bombs = true; // may the jets carry nuclear bombs in a standard match?
    this.war = true; // does a destroyer patrol a standard match?
    this.carrier = false; // and does an aircraft carrier with the usual group sail in it?
    this.roam = true; // may players who are out for the rest of the round fly about freely, or only follow the others?
    this.rev = 0; // goes up when the host changes the match, so that nobody is ready for something they have not seen
    this.map = USUAL; // how large the sea is, one of MAPS
    this.layout = RANDOM; // and what its floor looks like, one of LAYOUTS or another one each round
    this.ground = null; // the one that this round is played on
    this.phase = 'lobby'; // lobby | playing
    this.game = null;
    this.timer = null;
  }

  get seats() { return this.players.filter((p) => !p.watch); }
  get watchers() { return this.players.filter((p) => p.watch); }
  freeColor() { return PLAYER_COLORS.find((c) => !this.seats.some((q) => q.color === c)); }

  add(conn, name, token) {
    let p = token && this.players.find((q) => q.token === token);
    if (p) { // same browser coming back after a refresh or dropped connection
      clearTimeout(p.dropTimer);
      const old = p.conn;
      p.conn = conn; p.ready = false;
      this.lookThrough(p, null); if (old && old !== conn) { old.player = null; old.close(); }
    } else {
      const watch = this.phase !== 'lobby' || this.seats.length >= MAX_PLAYERS; // no submarine left for them, but they can watch
      if (watch && this.watchers.length >= MAX_WATCHERS) return this.phase === 'lobby' ? 'That room is full.' : 'That match has already started, and it has all the spectators it can take. You can join when it ends.';
      p = { id: randomId(4), token: randomId(16), name: cleanName(name), color: watch ? null : this.freeColor(), conn, score: 0, kills: 0, watch };
      this.players.push(p);
      if (this.phase !== 'lobby') for (const q of this.players) if (q !== p) this.send(q, { t: 'watching', name: p.name, players: this.roster() }); // nobody sees everything without the others knowing
      this.hostId ??= p.id;
    }
    conn.player = p;
    conn.slim = new Slimmer(); // a new connection starts with a whole snapshot
    conn.room = this;
    this.send(p, { t: 'joined', code: this.code, id: p.id, token: p.token });
    this.sendLobby();
    if (this.phase === 'playing') this.send(p, this.roundMessage());
    if (this.seenBy(p.id).length) this.send(p, { t: 'shown', on: true });
    return null;
  }

  disconnected(p, conn) {
    if (p.conn !== conn) return;
    p.conn = null; p.ready = false; this.lookThrough(p, null);
    if (this.phase === 'lobby') p.dropTimer = setTimeout(() => this.remove(p), 10_000);
    else p.dropTimer = setTimeout(() => this.remove(p), RECONNECT_GRACE);
    const g = this.game;
    if (g) g.input(p.id, { thr: 1, rud: 0, dive: 0 }); // nobody at the helm
    this.sendLobby();
  }

  remove(p) {
    clearTimeout(p.dropTimer);
    const i = this.players.indexOf(p);
    if (i < 0) return;
    this.players.splice(i, 1); if (p.eyes) this.shown(p.eyes);
    this.game?.scuttle(p.id);
    if (p.conn) { p.conn.player = null; p.conn.room = null; }
    if (this.players.length === 0) { this.stop(); this.onEmpty(this); return; }
    if (this.hostId === p.id) this.hostId = (this.players.find((q) => q.conn) ?? this.players[0]).id;
    if (this.phase === 'playing' && !this.practice && !p.watch && this.seats.length < 2 && !this.bots.length) this.endMatch(this.seats[0]?.id ?? null);
    this.sendLobby();
  }

  send(p, msg) { if (p.conn?.open) p.conn.send(msg); }
  broadcast(msg) { for (const p of this.players) this.send(p, msg); }

  roster() { return this.players.map((p) => ({ id: p.id, name: p.name, color: p.color, score: p.score, kills: p.kills, online: !!p.conn, ...(p.watch && { watch: true }) })); }
  // Everything the host chooses for the match. What is added here is shown to everyone, and changing it means getting ready again
  settings() { return { wins: this.wins, rules: this.rules, limited: this.rules ? this.rules.limited && !this.rules.full : this.limited, war: this.war, carrier: this.carrier, bombs: this.bombs, roam: this.roam, map: this.map, layout: this.layout }; }
  sendLobby() { this.broadcast({ t: 'lobby', rev: this.rev, code: this.code, host: this.hostId, phase: this.phase, ...this.settings(), players: this.roster().map((r, i) => (this.players[i].ready ? { ...r, ready: true } : r)) }); }
  // The host is ready by pressing start, and whoever only watches has nothing to get ready. Everyone else has to say so, and somebody who dropped out has to come back or lose their seat first
  allReady() { return this.seats.every((p) => this.fits(p) && (p.id === this.hostId || (p.conn && p.ready))); }
  // May this player go into the match with what they have chosen? Always, for now. A loadout with a budget is to be checked here: it then holds for getting ready and, the host included, for the start
  fits(p) { return true; }
  // The host changes the match: whoever was ready was ready for something else
  change(set) {
    const now = () => JSON.stringify(this.settings()), before = now();
    set();
    if (now() !== before) { this.rev++; for (const p of this.players) p.ready = false; }
    this.sendLobby();
  }
  // A player changes what they command or take along, so only they have to be ready again. True if it is something new
  refit(p, k, v) { if (JSON.stringify(p[k]) === JSON.stringify(v)) return false; p[k] = v; const was = p.ready; p.ready = false; return was; }
  roundMessage() { return { t: 'round', map: this.map, layout: this.ground, n: this.round, wins: this.wins, practice: this.practice, ffa: !!this.ffa, roam: this.roam, war: this.war, custom: this.custom, off: this.custom ? this.rules.off : standardOff(this.bombs), minutes: this.custom ? this.rules.minutes : WORLD.minutes, sweeps: !this.custom || this.rules.sweeps, loadout: this.custom && this.rules.full ? this.rules.loadout : null, day: !!this.custom && this.rules.day && !this.rules.orbital, players: this.roster(), targets: this.bots.map(({ id, name, color }) => ({ id, name, color, score: this.botScore.get(id) ?? 0 })), botWins: this.botWins }; }

  handle(p, m) {
    const isHost = p.id === this.hostId;
    switch (m.t) {
      case 'in': if (!p.watch) this.game?.input(p.id, m); break;
      case 'act': if (!p.watch) this.game?.action(p.id, m); break;
      case 'look': if (!p.watch) { const to = this.seenBy(p.id); if (to.length) { p.look = cleanLook(m); for (const q of to) if (!q.conn?.busy) this.send(q, { t: 'look', id: p.id, ...p.look }); } } break;
      case 'view': this.see(p, typeof m.id === 'string' ? m.id : null, Number.isFinite(m.by) ? Math.sign(m.by) : 0); break;
      case 'watch': // take a submarine, or only watch. Never during a match: nobody may see everything and then play on
        if (this.phase !== 'lobby' || !!m.on === !!p.watch || (m.on ? this.watchers.length >= MAX_WATCHERS : this.seats.length >= MAX_PLAYERS)) break;
        p.color = m.on ? null : this.freeColor(); p.watch = !!m.on; p.ready = false; this.sendLobby(); break;
      case 'wins': if (isHost && this.phase === 'lobby' && [1, 2, 3].includes(m.n)) this.change(() => { this.wins = m.n; }); break;
      case 'map': if (isHost && this.phase === 'lobby') this.change(() => { this.map = cleanMap(m.map); }); break;
      case 'layout': if (isHost && this.phase === 'lobby') this.change(() => { this.layout = cleanLayout(m.layout); }); break;
      case 'rules': if (isHost && this.phase === 'lobby') this.change(() => { this.rules = cleanRules(m.rules); }); break;
      case 'limit': if (isHost && this.phase === 'lobby') this.change(() => { if (this.rules) this.rules.limited = !!m.on; else this.limited = !!m.on; }); break;
      case 'bombs': if (isHost && this.phase === 'lobby') this.change(() => { this.bombs = m.on !== false; }); break;
      case 'roam': if (isHost && this.phase === 'lobby') this.change(() => { this.roam = m.on !== false; }); break;
      case 'carrier': if (isHost && this.phase === 'lobby') this.change(() => { this.carrier = m.on === true; }); break;
      case 'war': if (isHost && this.phase === 'lobby') this.change(() => { this.war = !!m.on; }); break;
      case 'remove': { // the host makes room, or stops waiting for somebody who never gets ready. They can come back with the code
        const q = isHost && this.phase === 'lobby' && this.players.find((o) => o.id === m.id && o !== p);
        if (q) { this.send(q, { t: 'err', m: 'The host removed you from the room.' }); this.remove(q); }
        break;
      }
      case 'ready': if (!isHost && !p.watch && this.phase === 'lobby' && !!m.on !== !!p.ready && (!m.on || (m.rev === this.rev && this.fits(p)))) { p.ready = !!m.on; this.sendLobby(); } break;
      case 'racks': if (this.phase === 'lobby') { if (this.refit(p, 'racks', cleanRacks(m.racks))) this.sendLobby(); } break; // what this player takes along with limited torpedoes. Nobody else is told
      case 'hatches': if (this.phase === 'lobby') { if (this.refit(p, 'hyper', cleanMix(m.hyper))) this.sendLobby(); } break; // and how many of the cruise hatches hold a hypersonic
      case 'launcher': if (this.phase === 'lobby') { if (this.refit(p, 'pod', cleanPod(m.pod))) this.sendLobby(); } break; // and what the launcher in the deck holds
      case 'start': if (isHost && this.phase === 'lobby' && this.allReady() && (this.seats.length || worthWatching(this.rules))) this.startMatch(!!m.ffa, typeof m.war === 'boolean' && this.seats.length < 2 ? m.war : this.war); break;
      case 'end': if (isHost && this.practice && this.phase === 'playing') this.endMatch(null); break;
      case 'leave': this.remove(p); break;
      default:
    }
  }

  // ---- through a player's eyes ----
  seenBy(id) { return this.players.filter((q) => q.eyes === id); }
  // May they look at whatever they like? Spectators may, and players who are out for the rest of the round, if the host lets those fly about
  mayLook(p) { return !!p.watch || (this.roam && !this.practice && this.game?.subs.get(p.id)?.alive === false); }
  // From the next snapshot on somebody sees what player `id` does, or everything again (null). by: 1 or -1 for the one after or before that player instead
  see(p, id, by = 0) {
    if (!this.game || !this.mayLook(p)) return;
    if (id && by) { const all = [...this.game.subs.values()], k = all.findIndex((s) => s.id === id), n = all.length; id = null; for (let i = 1; i <= n && !id; i++) { const s = all[(k + by * i + n * 2) % n]; if (s.alive) id = s.id; } }
    if (id && !this.game.subs.get(id)?.alive) return;
    this.lookThrough(p, id);
  }
  lookThrough(p, id) {
    const was = p.eyes ?? null; if (was === id) return; p.eyes = id; p.linger = 0; if (p.conn) p.conn.slim = new Slimmer(); // the next snapshot is a whole one
    this.send(p, { t: 'eyes', id }); if (was) this.shown(was); if (!id) return;
    const q = this.players.find((o) => o.id === id); if (!q) return; if (q.look) this.send(p, { t: 'look', id, ...q.look }); this.shown(id);
  }
  // A player's computer tells where they look only while somebody looks through their eyes
  shown(id) { const q = this.players.find((o) => o.id === id), on = this.seenBy(id).length > 0; if (!q || !!q.shown === on) return; q.shown = on; if (!on) q.look = null; this.send(q, { t: 'shown', on }); }

  startMatch(ffa = false, war = true) {
    const r = this.rules, n = this.seats.length, alone = n < 2; this.custom = !!r;
    this.practice = r ? !r.ends || (n ? alone && !r.bots.length : r.bots.length < 2) : alone; // practice: sunk boats come back and weapons refill
    this.ffa = !n || (r ? r.sides === 'ffa' : this.practice && ffa); // with nobody to fight, the enemies fight each other
    this.war = r ? r.warships : war;
    this.bots = r ? botsOf(r) : this.practice ? PRACTICE.targets : [];
    this.botWins = 0; this.botScore = new Map(); // rounds won by the enemy submarines together, and by each of them
    this.phase = 'playing';
    this.round = 0;
    for (const p of this.players) { p.score = 0; p.kills = 0; p.ready = false; }
    this.sendLobby();
    this.nextRound();
    const step = 1000 / TICK_RATE;
    let last = performance.now(), owed = 0, sinceSnap = 0;
    this.timer = setInterval(() => { try {
      const now = performance.now();
      owed = Math.min(owed + now - last, 250); // after a stall, slow down rather than jump
      last = now;
      while (owed >= step && this.timer) {
        owed -= step;
        this.step(step / 1000);
        sinceSnap += step;
      }
      if (this.timer && sinceSnap >= 1000 / SNAPSHOT_RATE) { sinceSnap %= 1000 / SNAPSHOT_RATE; this.sendSnapshots(); }
    } catch (e) { this.broke(e, 'step'); } }, step / 2);
  }

  // After an error in an order: what of the match is not in order any more, or null
  hurt() { return this.phase !== 'playing' ? null : this.game && this.timer ? this.game.damaged() : 'start'; }
  // Something in the rules themselves went wrong. Nobody knows what state the match is in then, so it isn't played on: it ends for everybody, without a winner, and
  // all of them are in the lobby again, from where another one can start
  broke(e, where) {
    if (!this.onFault) throw e; this.onFault(e, where, this.game && { map: this.map, layout: this.ground, round: this.round, time: Math.round(this.game.time), custom: this.custom });
    if (this.phase === 'playing') this.endMatch(null, true);
  }

  nextRound() {
    this.round++;
    this.pause = 0;
    this.ground = pickLayout(this.layout, this.ground); terrain.use(this.map, this.ground); // before anything is placed on it
    if (!this.seats.length) this.ffa = true; // the last player has left, and somebody still watches
    this.game = new Game({ players: this.seats, terrain, practice: this.practice, ffa: this.ffa, traffic: true, war: this.war, targets: this.bots, limited: this.rules ? this.rules.limited && !this.rules.full : this.limited, limit: WORLD.minutes * 60, off: standardOff(this.bombs), fleet: { ...FLEET.usual, count: this.carrier ? 1 : 0 }, ...(this.custom && { limit: limitOf(this.rules), sweeps: this.rules.sweeps, loadout: this.rules.full ? this.rules.loadout : null, off: this.rules.off, orbital: this.rules.orbital, cargo: this.rules.cargo, fleet: this.rules.fleet }) });
    this.broadcast(this.roundMessage());
    for (const p of this.players) if (p.eyes) { const id = p.eyes; this.lookThrough(p, null); this.see(p, id); } // and on through the same eyes
  }

  step(dt) {
    this.game.tick(dt);
    for (const { to, ev } of this.game.takeEvents()) {
      if (ev.e === 'sunk') {
        const k = this.players.find((p) => p.id === ev.by);
        if (k) k.kills++;
      }
      for (const p of this.players) if (!to || to.has(p.eyes ?? p.id) || (p.watch && !p.eyes && forWatchers(ev))) this.send(p, { t: 'ev', ev });
    }
    for (const p of this.players) if (p.eyes) { const s = this.game.subs.get(p.eyes); if (s?.alive) p.linger = 0; else if (!s || (p.linger = (p.linger ?? 0) + dt) > LINGER) this.lookThrough(p, null); }
    if (!this.game.over) return;
    if (!this.pause) {
      this.pause = ROUND.endPause;
      const won = this.game.over.winner, winner = this.players.find((p) => p.id === won); let score = 0;
      if (winner) score = ++winner.score;
      else if (won === 'players') { for (const p of this.seats) p.score++; score = this.seats[0]?.score ?? 0; }
      else if (won === 'bots') score = ++this.botWins;
      else if (won) { score = (this.botScore.get(won) ?? 0) + 1; this.botScore.set(won, score); }
      const final = score >= this.wins || this.round >= ROUND.maxRounds;
      this.broadcast({ t: 'roundEnd', winner: won, reason: this.game.over.reason, final, players: this.roster(), botWins: this.botWins });
      this.finalNext = final;
    }
    this.pause -= dt;
    if (this.pause > 0) return;
    if (this.finalNext) {
      const sides = this.bots.length && !this.ffa ? [['players', this.seats[0]?.score ?? 0], ['bots', this.botWins]] : [...this.seats.map((p) => [p.id, p.score]), ...this.botScore];
      const best = sides.sort((a, b) => b[1] - a[1]);
      this.endMatch(best.length > 1 && best[0][1] === best[1][1] ? null : best[0]?.[0] ?? null);
    } else this.nextRound();
  }

  sendSnapshots() {
    // A slow connection skips snapshots instead of building a backlog. All spectators see the same, so that is worked out once, and packed once for all who had the last one
    let whole = null; const packed = new Map();
    for (const p of this.players) {
      if (!p.conn || p.conn.busy) continue;
      if (p.eyes && !this.mayLook(p)) this.lookThrough(p, null); // back in a submarine of their own
      const slim = p.conn.slim, had = slim.had; if (p.eyes) { this.send(p, slim.pack(this.game.snapshotFor(p.eyes))); continue; }
      if (!p.watch) { if (this.game.subs.has(p.id)) this.send(p, slim.pack(this.game.snapshotFor(p.id))); continue; } // without a submarine of its own a snapshot would show everything
      whole ??= this.game.snapshotFor(null); if (packed.has(had)) slim.had = whole; else packed.set(had, slim.pack(whole)); this.send(p, packed.get(had));
    }
  }

  // broken: it was not played to an end, but stopped by an error of the game
  endMatch(winner, broken = false) {
    for (const p of this.players) this.lookThrough(p, null);
    this.stop();
    this.broadcast({ t: 'matchEnd', ...(broken && { broken }), winner, practice: this.practice, custom: this.custom, players: this.roster(), targets: this.bots.map(({ id, name, color }) => ({ id, name, color, score: this.botScore.get(id) ?? 0 })) });
    this.phase = 'lobby';
    for (const p of [...this.players]) if (!p.conn) this.remove(p);
    this.sendLobby();
  }

  stop() { clearInterval(this.timer); this.timer = null; this.game = null; }
}
