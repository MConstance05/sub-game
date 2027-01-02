import test from 'node:test';
import assert from 'node:assert/strict';
import { ICBM } from '../src/sim/constants.js';
import { LATEST, TOGETHER, createKeys, nuclear } from '../src/dev/aboard/launchkeys.js';
import { views, FEEDS, nextView, VIEWS } from '../src/dev/aboard/camlist.js';

// Lets the time go on and gathers what happens
function play(keys, seconds, hands, from = ICBM.prepare) { const all = []; let left = from; for (let t = 0; t < seconds; t += 0.1) { left -= 0.1; for (const e of keys.step(0.1, { left, n: 1, hands })) all.push({ ...e, left }); } return all; }

test('alone: one key by hand, the other by an officer, and long before the doors', () => {
  const k = createKeys(), hands = { a: ['me'], b: ['me'] }; k.ask(2); assert.equal(k.turn('me', hands, 'a'), 'a');
  const e = play(k, 5, hands), go = e.find((q) => q.e === 'go'); assert.ok(go && go.left > 35); assert.equal(e.find((q) => q.e === 'start').by, 'crew'); assert.equal(k.state().b.by, 'crew'); assert.ok(k.released);
});
test('two people: each turns their own, and nobody does it for them', () => {
  const k = createKeys(), hands = { a: ['ann'], b: ['bo'] }; k.ask(1); assert.equal(k.turn('bo', hands, 'a'), null); assert.equal(k.turn('ann', hands), 'a'); assert.ok(!play(k, 3, hands).some((q) => q.e === 'start' || q.e === 'go'));
  assert.ok(k.state().wait > 0); assert.equal(k.turn('bo', hands), 'b'); assert.ok(play(k, 2, hands).some((q) => q.e === 'go'));
});
test('a key that waits too long springs back and can be turned again', () => {
  const k = createKeys(), hands = { a: ['ann'], b: ['bo'] }; k.ask(1); k.turn('ann', hands); assert.ok(play(k, TOGETHER + 2, hands).some((q) => q.e === 'back' && q.k === 'a')); assert.equal(k.state().a.s, 0); assert.equal(k.turn('ann', hands), 'a');
});
test('one station empty: its officer helps', () => { const k = createKeys(), hands = { a: [], b: ['bo'] }; k.ask(1); k.turn('bo', hands); assert.ok(play(k, 6, hands).some((q) => q.e === 'go')); });
test('everybody outside: the crew does both by itself, so that nothing changes there', () => { const k = createKeys(), hands = { a: [], b: [] }; k.ask(1); assert.ok(play(k, 6, hands).some((q) => q.e === 'go')); });
test('without both keys it is called off before the silo opens', () => { const k = createKeys(), hands = { a: ['ann'], b: ['bo'] }; k.ask(1, [7]); const e = play(k, 36, hands), late = e.find((q) => q.e === 'late'); assert.ok(late.left > ICBM.doors && late.left < LATEST + 0.01); assert.deepEqual(late.ids, [7]); assert.ok(!k.on); });
test('released keys hold for the whole strike and end with it', () => {
  const k = createKeys(), hands = { a: ['me'], b: ['me'] }; k.ask(2); k.turn('me', hands); play(k, 5, hands); assert.ok(!play(k, 34, hands, 35).some((q) => q.e === 'late')); assert.deepEqual(k.step(0.1, { left: null, n: 0, hands }), [{ e: 'end', go: true }]); assert.ok(!k.on);
});
test('what starts a nuclear missile', () => { assert.ok(nuclear({ a: 'icbm', x: 1, z: 1 })); assert.ok(!nuclear({ a: 'icbm', off: true })); assert.ok(nuclear({ a: 'plan', shots: [{ k: 'm' }, { k: 'd' }] })); assert.ok(!nuclear({ a: 'plan', shots: [{ k: 'm' }] })); assert.ok(!nuclear({ a: 'plan', off: true })); });
test('displays take only cameras there are', () => { assert.deepEqual(views({ 'pilot.0': 'x', 'wall.0': 'keel', turn: 'a', more: 1 }), { ...FEEDS, 'wall.0': 'keel', turn: null }); assert.deepEqual(views(null), { ...FEEDS, turn: null }); let v = 'fore'; const seen = new Set(); for (let i = 0; i < VIEWS.length; i++) { seen.add(v); v = nextView(v); } assert.equal(seen.size, VIEWS.length); });
test('alone the officer waits until the first key is round, so that it can be watched, and not when time is short', () => {
  const when = (which, from) => { const k = createKeys(), hands = { a: ['me'], b: ['me'] }; k.ask(1); play(k, 0.2, hands, from); assert.deepEqual(k.state().help, ['a', 'b']); k.turn('me', hands, which); const e = play(k, 6, hands, from), at = (f) => e.find(f).left; return at((q) => q.e === 'turned' && q.by === 'me') - at((q) => q.e === 'start' && q.by === 'crew'); };
  assert.ok(when('a', 30) > 1 && when('a', 30) < 1.4); assert.ok(when('b', 30) > 1.5 && when('b', 30) < 2.1); assert.ok(when('a', 11) <= 0.11);
  const k = createKeys(), two = { a: ['ann'], b: ['bo'] }; k.ask(1); play(k, 0.3, two); assert.deepEqual(k.state().help, []);
});
