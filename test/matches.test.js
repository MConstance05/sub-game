// Matches one after another, and what is left of them. With the same chance and the same orders a match comes out the same, so that a fault can be played again
import test from 'node:test';
import assert from 'node:assert/strict';
import { START } from '../src/sim/rules.js';
import { Filler } from '../src/net/slim.js';
import { duel, room, run, seeded, receiver } from './helpers.js';

test('ten matches in one room: each starts whole, ends, and leaves nothing running', () => {
  const t = room(2), clocks = []; for (let k = 0; k < 10; k++) {
    if (k % 3 === 1) t.say(0, { t: 'rules', rules: { ...START, bots: ['hunter'], full: true, loadout: { ...START.loadout, torpedo: -1 } } }); if (k % 3 === 2) t.say(0, { t: 'rules', rules: null });
    const g = t.start(); assert.ok(g, `match ${k + 1}`); clocks.push(t.r.timer); assert.equal(t.r.phase, 'playing'); assert.equal(t.r.round, 1); t.run(8); for (const s of g.subs.values()) { assert.equal(s.hull, 100); assert.ok(s.alive); }
    for (const l of ['torpedoes', 'missiles', 'mines', 'decoys', 'buoys']) assert.equal(g[l].length, 0, `${l} of the match before`); assert.equal(t.r.seats[0].score, 0);
    t.say(1, { t: 'act', a: 'torpedo', hdg: 0, depth: 60 }); assert.equal(g.torpedoes.length, 1); t.run(0.5); if (k % 2) t.say(0, { t: 'end' }); if (t.r.game) t.r.endMatch(null); assert.equal(t.r.phase, 'lobby'); assert.equal(t.r.game, null); assert.equal(t.r.timer, null); assert.ok(t.conns.every((c) => c.open));
  } assert.equal(new Set(clocks).size, 10); assert.ok(clocks.every((c) => c._destroyed)); assert.equal(t.r.players.length, 2); t.end();
});
test('a new match shows nothing of the last one, not even to somebody who kept the page open', () => {
  const t = room(1), fill = new Filler(), seen = () => t.got.splice(0).filter((q) => q.t === 's').map((q) => structuredClone(fill.fill(JSON.parse(JSON.stringify(q))))); t.start(); t.run(8); t.say(0, { t: 'act', a: 'torpedo', hdg: 0, depth: 60 }); t.run(1.5); assert.equal(seen().at(-1).tp.length, 1);
  t.r.endMatch(null); t.start(); t.run(0.2); const now = seen(); assert.ok(now.length > 1); for (const s of now) { assert.equal(s.tp.length, 0); assert.ok(s.now < 0, 'the count down'); assert.equal(s.me.hull ?? 100, 100); } t.end();
});
test('whoever leaves while a match is played does not keep it alive, and an empty room stops', () => { let empty = 0; const t = room(2, undefined); t.r.onEmpty = () => empty++; t.start(); t.run(4); t.say(1, { t: 'leave' }); t.run(1); assert.ok(t.r.players.length <= 2); t.say(0, { t: 'leave' }); assert.ok(t.r.players.every((p) => !p.conn) || !t.r.players.length); assert.equal(t.r.timer, null, 'the clock stands'); t.end(); });

// A fight by the book: the same orders at the same moments
function fight(seed) {
  const { g, a } = duel({ seed, far: 900, traffic: true, war: true }), look = receiver(g, 'a'), chance = seeded(seed + 7), ev = [];
  const orders = [() => g.action('a', { a: 'torpedo', hdg: 0, depth: 15 }), () => g.action('b', { a: 'torpedo', hdg: Math.PI, depth: 15 }), () => g.input('a', { thr: 4, rud: 1, dive: 1 }), () => g.input('b', { thr: 3, rud: -1, dive: 0 }), () => g.action('b', { a: 'decoy' }), () => g.action('a', { a: 'ping' }), () => g.action('a', { a: 'missile', x: 0, z: -450 }), () => g.action('b', { a: 'mine' })];
  for (let i = 0; i < 40; i++) { orders[Math.floor(chance() * orders.length)](); ev.push(...run(g, 1)); look(); } const { who, ...end } = look(); assert.ok(who > 0); /* the number of the match is drawn apart from the chance of the rules and only decides who works on the ships */ return JSON.stringify({ ev, end, at: [a.x, a.y, a.z, a.hull] });
}
test('the same chance and the same orders give the same match, to the last figure', () => { for (const seed of [1, 2, 3]) assert.equal(fight(seed), fight(seed)); assert.notEqual(fight(1), fight(2)); assert.match(fight(1), /"launch"/); });
