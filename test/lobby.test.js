import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../src/sim/room.js';
import { START } from '../src/sim/rules.js';
import { crewHtml, goHtml } from '../src/ui/lobby.js';

function lobby(t, n) {
  const r = new Room('TEST', () => {}), got = [];
  const conn = () => { const c = { open: true, busy: false, send: (m) => got.push(m), close() { this.open = false; } }; return c; };
  const join = (token) => { const c = conn(); const no = r.add(c, `P${r.players.length}`, token); return { c, p: c.player, no }; };
  const people = Array.from({ length: n }, () => join());
  t.after(() => { r.stop(); for (const p of r.players) clearTimeout(p.dropTimer); });
  const say = (i, m) => r.handle(people[i].p, m);
  return { r, got, join, people, say, ready: (i, on = true) => say(i, { t: 'ready', on, rev: r.rev }), start: () => { say(0, { t: 'start' }); return r.phase === 'playing'; }, who: () => r.players.map((p) => !!p.ready), last: () => got.filter((m) => m.t === 'lobby').at(-1) };
}

test('the match starts only when everyone but the host has readied up', (t) => {
  const l = lobby(t, 3);
  assert.equal(l.start(), false); l.ready(1); assert.equal(l.start(), false);
  l.ready(2); l.ready(1, false); assert.equal(l.start(), false, 'and somebody can take it back');
  l.ready(1); assert.deepEqual(l.last().players.map((p) => p.ready), [undefined, true, true]);
  assert.equal(l.start(), true);
});
test('somebody who joins is not ready, and the others stay ready', (t) => {
  const l = lobby(t, 2); l.ready(1); const late = l.join();
  assert.deepEqual(l.who(), [false, true, false]); assert.equal(l.start(), false);
  l.r.handle(late.p, { t: 'leave' }); assert.equal(l.start(), true, 'leaving no longer holds anyone up');
});
test('dropping out takes the ready away, and the match waits until they are back or gone', (t) => {
  const l = lobby(t, 3); l.ready(1); l.ready(2);
  l.r.disconnected(l.people[1].p, l.people[1].c); assert.equal(l.start(), false); assert.equal(l.last().players[1].online, false);
  const back = l.join(l.people[1].p.token); assert.equal(back.p, l.people[1].p); assert.equal(l.start(), false, 'back, but not ready');
  l.r.disconnected(back.p, back.c); l.r.remove(back.p); assert.equal(l.start(), true);
});
test('a refresh that arrives before the old connection is missed also takes the ready away', (t) => {
  const l = lobby(t, 2); l.ready(1); l.join(l.people[1].p.token); assert.deepEqual(l.who(), [false, false]);
});
test('every change of the match means getting ready again, and sending the same again does not', (t) => {
  const l = lobby(t, 2);
  const changes = [{ t: 'wins', n: 3 }, { t: 'limit', on: true }, { t: 'war', on: false }, { t: 'rules', rules: START }, { t: 'rules', rules: { ...START, cargo: 0 } }, { t: 'limit', on: true }, { t: 'rules', rules: null }];
  for (const m of changes) {
    l.ready(1); assert.equal(l.r.players[1].ready, true); const rev = l.r.rev;
    l.say(1, m); assert.equal(l.r.players[1].ready, true, 'only the host can change it');
    l.say(0, m); assert.equal(l.r.players[1].ready, false, JSON.stringify(m)); assert.equal(l.r.rev, rev + 1); assert.equal(l.start(), false);
    l.ready(1); l.say(0, m); assert.equal(l.r.players[1].ready, true);
  }
});
test('nobody can be ready for a match they have not seen', (t) => {
  const l = lobby(t, 2), seen = l.r.rev; l.say(0, { t: 'wins', n: 3 });
  l.say(1, { t: 'ready', on: true, rev: seen }); l.say(1, { t: 'ready', on: true }); assert.equal(l.start(), false);
});
test('changing your own torpedoes only takes your own ready away', (t) => {
  const l = lobby(t, 3); l.say(1, { t: 'racks', racks: [8, 8, 8] });
  const m = { t: 'racks', racks: [1, 2, 3] }; l.ready(1); l.ready(2); l.say(1, m); assert.deepEqual(l.who(), [false, false, true]); assert.ok(!l.last().players[1].ready);
  l.ready(1); l.say(1, m); assert.deepEqual(l.who(), [false, true, true], 'the same again changes nothing');
  l.say(0, m); assert.equal(l.start(), true, 'and the host changing theirs holds nobody up');
});
test('everyone commands a submarine: asking for the destroyer, as an older page does, changes nothing', (t) => {
  const l = lobby(t, 2); l.say(0, { t: 'war', on: false }); l.ready(1); const before = l.last();
  for (const i of [0, 1]) l.say(i, { t: 'craft', craft: 'destroyer' }); assert.deepEqual(l.last(), before); assert.deepEqual(l.who(), [false, true]); assert.equal(l.start(), true);
  const g = l.r.game; assert.equal(g.subs.size, 2); assert.ok(!g.traffic.some((q) => q.war)); g.time = 1; const id = l.people[1].p.id, me = g.snapshotFor(id).me;
  assert.ok(me.y < -1 && me.cr > 0 && me.wd === undefined); g.input(id, { thr: 3, rud: 0, dive: 0, gun: { x: 1, z: 1 } }); g.action(id, { a: 'salvo' }); g.tick(1 / 30); assert.equal(g.subs.get(id).thr, 3); assert.equal(g.shells.length, 0);
});
test('the destroyer is what the lobby showed, and after a match everyone readies up again', (t) => {
  const l = lobby(t, 2); l.say(0, { t: 'war', on: false }); l.ready(1); l.say(0, { t: 'start', war: true });
  assert.equal(l.r.war, false); assert.equal(l.last().war, false); l.ready(1); assert.deepEqual(l.who(), [false, false]);
  l.r.endMatch(null); assert.equal(l.r.phase, 'lobby'); assert.equal(l.start(), false); l.ready(1); assert.equal(l.start(), true);
});
test('a loadout with a budget can be added: what does not fit keeps a player, or the host, from going in', (t) => {
  const l = lobby(t, 2), [host, guest] = l.r.players; l.r.fits = (p) => (p.cost ?? 0) <= 10;
  l.r.refit(guest, 'cost', 12); l.ready(1); assert.equal(!!guest.ready, false); l.r.refit(guest, 'cost', 9); l.ready(1); assert.equal(guest.ready, true);
  l.r.refit(host, 'cost', 12); assert.equal(l.start(), false); l.r.refit(host, 'cost', 3); assert.equal(l.start(), true);
});
test('only the host can remove somebody, only in the lobby, and they can come back', (t) => {
  const l = lobby(t, 3), id = (i) => l.people[i].p.id; l.ready(1);
  l.say(1, { t: 'remove', id: id(2) }); l.say(0, { t: 'remove', id: id(0) }); l.say(0, { t: 'remove', id: 'x' }); l.say(0, { t: 'remove' }); assert.equal(l.r.players.length, 3);
  l.say(0, { t: 'remove', id: id(2) }); assert.equal(l.r.players.length, 2); assert.equal(l.got.filter((m) => m.t === 'err').length, 1); assert.equal(l.people[2].c.player, null);
  const back = l.join(l.people[2].p.token); assert.equal(back.no, null); assert.equal(l.start(), false); l.say(0, { t: 'remove', id: back.p.id });
  assert.equal(l.start(), true); l.say(0, { t: 'remove', id: id(1) }); assert.equal(l.r.players.length, 2, 'not during a match');
});
test('alone, the host just starts', (t) => { const l = lobby(t, 1); l.say(0, { t: 'start', war: false }); assert.equal(l.r.phase, 'playing'); assert.equal(l.r.war, false); });
test('the lobby says who it is waiting for, and names cannot carry markup', () => {
  const p = (id, o) => ({ id, name: id, color: '#fff', online: true, ...o }), l = (...players) => ({ host: 'Ann', players: [p('Ann'), ...players] });
  assert.match(goHtml(l(p('Bob'), p('Cy')), 'Ann'), /disabled.*Waiting for Bob and Cy to ready up\./);
  assert.match(goHtml(l(p('Bob'), p('Cy', { online: false })), 'Ann'), /Bob to ready up, and for Cy to reconnect/);
  assert.doesNotMatch(goHtml(l(p('Bob', { ready: true })), 'Ann'), /disabled/); assert.match(goHtml(l(), 'Ann'), /disabled/);
  assert.match(goHtml(l(p('Bob', { ready: true })), 'Bob'), /Waiting for Ann to start/); assert.match(goHtml(l(p('Bob')), 'Bob', true), /changed the match/);
  assert.doesNotMatch(crewHtml(l(p('<b>x')), 'Ann'), /<b>/);
});
test('the lobby shows spectators apart from the players, and says what is missing when nobody plays', () => {
  const p = (id, o) => ({ id, name: id, color: '#fff', online: true, ...o }), w = (id) => p(id, { watch: true, color: null }), l = (rules, ...players) => ({ host: 'Ann', rules, players }), rules = (bots, warships = 0) => ({ bots, warships, fleet: { count: 0 } });
  assert.match(crewHtml(l(null, p('Ann'), w('Bob')), 'Ann'), /Room for 3 more.*Bob.*Spectator/s); assert.match(crewHtml(l(null, w('Ann')), 'Ann'), /Room for 4 captains.*Host, spectator/s);
  assert.match(goHtml(l(null, p('Ann'), p('Cy', { ready: true }), w('Bob')), 'Ann'), /Everyone is ready/); assert.match(goHtml(l(null, p('Ann'), w('Bob')), 'Bob'), /You are a spectator\. Waiting for Ann to start/); assert.doesNotMatch(goHtml(l(null, p('Ann'), w('Bob')), 'Bob'), /Ready up/);
  assert.match(goHtml(l(null, p('Ann'), w('Bob')), 'Ann'), /disabled.*nobody to play against/); assert.doesNotMatch(goHtml(l(null, w('Ann')), 'Ann'), /disabled/);
  assert.match(goHtml(l(rules(['any']), w('Ann')), 'Ann'), /disabled.*something to watch/); assert.doesNotMatch(goHtml(l(rules(['any'], 1), w('Ann')), 'Ann'), /disabled/); assert.doesNotMatch(goHtml(l(rules(['any', 'any']), w('Ann')), 'Ann'), /disabled/);
});
