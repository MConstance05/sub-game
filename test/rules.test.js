import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../src/sim/room.js';
import { cleanRules, describe, START } from '../src/sim/rules.js';

function room(n) {
  const r = new Room('TEST', () => {}), got = [], conns = [];
  for (let i = 0; i < n; i++) { const c = { open: true, busy: false, send: (m) => got.push({ to: i, ...m }), close() {} }; conns.push(c); r.add(c, `P${i}`); }
  return { r, got, ids: r.players.map((p) => p.id), say: (i, m) => r.handle(r.players[i], m), last: (t) => got.filter((m) => m.t === t).at(-1), run(s) { clearInterval(r.timer); for (let i = 0; i < s * 30 && r.game; i++) r.step(1 / 30); } };
}
const sinkAll = (g, pick, by) => { for (const s of [...g.subs.values()]) if (pick(s)) g.hurt(s, 500, by, 'torpedo'); };

test('rules from outside are made sensible', () => {
  assert.equal(cleanRules('x'), null); const r = cleanRules({ bots: [...Array(9).fill('ghost'), 'nonsense'], warships: 99, cargo: -4, off: ['icbm', 'icbm', 'lasers'], sides: 'odd' });
  assert.equal(r.bots.length, 6); assert.equal(r.warships, 3); assert.equal(r.cargo, 0); assert.deepEqual(r.off, ['icbm']); assert.equal(r.sides, 'team'); assert.ok(describe(r).includes('No nuclear missiles')); assert.ok(describe(cleanRules(START)).length > 4);
});
test('only the host sets the rules, and everyone sees them', () => {
  const t = room(2); t.say(1, { t: 'rules', rules: START }); assert.equal(t.last('lobby').rules, null); t.say(0, { t: 'rules', rules: { ...START, warships: 2 } }); assert.equal(t.last('lobby').rules.warships, 2); t.say(0, { t: 'rules', rules: null }); assert.equal(t.last('lobby').rules, null);
});
test('friends against enemy submarines win together, and each destroyer and enemy is there', () => {
  const t = room(2); t.say(1, { t: 'craft', craft: 'destroyer' }); t.say(0, { t: 'wins', n: 1 }); t.say(0, { t: 'rules', rules: { ...START, bots: ['hunter', 'ghost', 'trapper', 'gunner'], warships: 2, off: ['icbm'] } }); t.say(0, { t: 'start' });
  const g = t.r.game; clearInterval(t.r.timer); const m = t.last('round'); assert.ok(m.custom); assert.equal(m.practice, false); assert.equal(m.targets.length, 4); assert.deepEqual(m.off, ['icbm']); assert.equal(g.subs.size, 6); assert.equal(g.traffic.filter((q) => q.war).length, 3); assert.ok(g.subs.get(t.ids[1]).ship);
  g.time = 1; g.action(t.ids[0], { a: 'icbm', x: 500, z: 500 }); t.run(1); assert.equal(g.subs.get(t.ids[0]).bay ?? null, null);
  sinkAll(g, (s) => s.target, t.ids[0]); t.run(1); assert.equal(t.last('roundEnd').winner, 'players'); t.run(12); const e = t.last('matchEnd'); assert.equal(e.winner, 'players'); assert.ok(e.players.every((p) => p.score === 1)); assert.equal(t.r.phase, 'lobby'); assert.ok(t.last('lobby').rules);
});
test('the enemy submarines can win, also when a friend plays on after you are sunk', () => {
  const t = room(2); t.say(0, { t: 'wins', n: 1 }); t.say(0, { t: 'rules', rules: START }); t.say(0, { t: 'start' }); clearInterval(t.r.timer); const g = t.r.game; g.time = 1;
  sinkAll(g, (s) => s.id === t.ids[0], 'enemy-1'); t.run(0.5); assert.equal(g.over, null); sinkAll(g, (s) => s.id === t.ids[1], 'enemy-1'); t.run(12); assert.equal(t.last('matchEnd').winner, 'bots');
});
test('with every sub for itself an enemy can win by name', () => {
  const t = room(1); t.say(0, { t: 'wins', n: 1 }); t.say(0, { t: 'rules', rules: { ...START, sides: 'ffa' } }); t.say(0, { t: 'start' }); clearInterval(t.r.timer); const g = t.r.game; g.time = 1; sinkAll(g, (s) => s.id !== 'enemy-2', 'enemy-2'); t.run(12); const e = t.last('matchEnd'); assert.equal(e.winner, 'enemy-2'); assert.equal(e.targets.find((q) => q.id === 'enemy-2').score, 1);
});
test('where sunk subs come back, only the host ends the match', () => {
  const t = room(2); t.say(0, { t: 'rules', rules: { ...START, ends: false } }); t.say(0, { t: 'start' }); clearInterval(t.r.timer); const g = t.r.game; g.time = 1; sinkAll(g, () => true, null); t.run(15); assert.equal(g.over, null); assert.ok([...g.subs.values()].every((s) => s.alive)); t.say(1, { t: 'end' }); assert.equal(t.r.phase, 'playing'); t.say(0, { t: 'end' }); assert.equal(t.r.phase, 'lobby');
});
