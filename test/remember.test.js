import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../src/sim/room.js';
import { START, UNLIMITED, cleanRules } from '../src/sim/rules.js';
import { remembered, hosting, forget, isUsual, orders, SETUPS, setupOf } from '../src/ui/remember.js';

const again = (s) => remembered(JSON.parse(JSON.stringify(s))); // what a restart makes of it
function room(s) {
  const r = new Room('TEST', () => {}), c = { open: true, busy: false, send() {}, close() {} }; r.add(c, 'Host');
  for (const m of orders(s)) r.handle(c.player, m);
  return r.settings();
}
const mine = cleanRules({ ...START, bots: ['ghost', 'any'], minutes: UNLIMITED, cargo: 0, orbital: true, off: ['mine'], full: true, loadout: { ...START.loadout, icbm: 7, decoy: 3 } });

test('a room opens the way the last one was, standard or custom', () => {
  const s = { ...again({}), wins: 3, war: false, limited: true, map: 'large', custom: mine, racks: [1, 2, 3, 1] };
  s.kind = 'custom'; hosting(s); let set = room(again(s)); assert.deepEqual(set, { wins: 3, rules: mine, limited: false, war: false, carrier: false, bombs: true, roam: true, map: 'large', layout: 'random' });
  s.kind = 'standard'; const t = again(s); hosting(t); assert.deepEqual(room(t), { wins: 3, rules: null, limited: true, war: false, carrier: false, bombs: true, roam: true, map: 'large', layout: 'random' });
  assert.deepEqual(t.custom, mine, 'their own match is still there to switch to'); assert.deepEqual(t.racks, [1, 2, 3, 1]);
  assert.deepEqual(again({ racks: [14, 4, 6] }).racks, [12, 4, 6, 2], 'from before there were nuclear torpedoes');
  t.kind = 'custom'; hosting(t); assert.equal(t.kind, 'custom');
});
test('the first room is as it always was, also for somebody who played before this was remembered', () => {
  for (const old of [{}, { wins: 1, war: true, custom: START }]) { const s = again(old); hosting(s); assert.deepEqual(room(s), { wins: 2, rules: null, limited: false, war: true, carrier: false, bombs: true, roam: true, map: 'medium', layout: 'random' }); }
});
test('the defaults put everything about the match back, and nothing else', () => {
  const s = { ...again({}), kind: 'custom', wins: 3, map: 'small', war: false, limited: true, custom: mine, racks: [0, 0, 0], name: 'Ann', volume: 0.2 };
  assert.equal(isUsual(s), false); forget(s); assert.ok(isUsual(s)); assert.ok(isUsual(again(s))); assert.deepEqual([s.name, s.volume], ['Ann', 0.2]);
  assert.deepEqual(room(s), { wins: 2, rules: null, limited: false, war: true, carrier: false, bombs: true, roam: true, map: 'medium', layout: 'random' });
  s.custom.bots.push('any'); s.racks[0] = 0; assert.equal(isUsual(s), false); assert.equal(START.bots.length, 3, 'the defaults themselves cannot be changed');
});
test('stored settings that are missing, old or damaged still make a match', () => {
  for (const bad of [null, undefined, 'x', 7, [], { kind: 'x', wins: 9, war: 'no', limited: 1, map: 'huge', racks: 'x', custom: 'x' }, { custom: null, racks: null }, { custom: [], map: '__proto__' }]) {
    const s = remembered(bad); assert.equal(s.kind, undefined); assert.equal(s.war, true); assert.equal(s.limited, false); assert.equal(s.map, 'medium'); assert.deepEqual(s.custom, cleanRules(START)); hosting(s); assert.equal(room(s).wins, 2);
  }
  const s = remembered({ kind: 'custom', custom: { warships: 3, off: ['gone', 'mine'], bots: ['ghost', 'gone'], loadout: { icbm: 99 } } }); // from an older or newer game
  assert.deepEqual([s.custom.warships, s.custom.off, s.custom.bots, s.custom.cargo, s.custom.loadout.icbm, s.custom.loadout.sam], [3, ['mine'], ['ghost'], 2, 16, 8]);
  assert.deepEqual(remembered({ custom: { cargo: 1 } }).custom.bots, START.bots, 'what is missing is the default');
});

// A match played alone, as the room starts it
function alone(t, orders, start) {
  const r = new Room('TEST', () => {}), got = [], c = { open: true, busy: false, send(m) { got.push(m); }, close() {} }; r.add(c, 'Ann'); t.after(() => r.stop());
  for (const m of [...orders, { t: 'start', ...start }]) r.handle(c.player, m);
  clearInterval(r.timer); return { r, g: r.game, round: got.findLast((m) => m.t === 'round') };
}
test('practice as a ready-made match is what Practise alone was', (t) => {
  for (const [i, ffa, war] of [[0, false, true], [1, true, true], [0, false, false]]) {
    const old = alone(t, [], { ffa, war }), now = alone(t, [{ t: 'rules', rules: { ...SETUPS[i][2], ...(!war && { warships: 0 }) } }, { t: 'wins', n: 1 }]);
    for (const k of ['practice', 'ffa', 'war', 'limited', 'orbital']) assert.equal(now.g[k], old.g[k], k);
    assert.deepEqual([...now.g.off], [...old.g.off]);
    const boats = ({ g }) => [...g.subs.values()].filter((s) => s.id.startsWith('enemy')).length; assert.equal(boats(now), 3); assert.equal(boats(old), 3);
    for (const k of ['practice', 'ffa', 'off', 'loadout', 'day']) assert.deepEqual(now.round[k], old.round[k], k);
    assert.deepEqual(now.g.snapshotFor(now.r.players[0].id).me.rk, old.g.snapshotFor(old.r.players[0].id).me.rk);
    assert.ok(now.round.targets.every((q) => !q.captain), 'who fights how stays a surprise');
    assert.equal(now.g.cargo, old.g.cargo); assert.equal(now.g.sea, old.g.sea);
  }
});
test('the match played alone is kept apart from the one that is hosted, and starts as practice was set up', () => {
  assert.equal(setupOf(again({}).solo.custom), 0); assert.equal(setupOf(again({ ffa: true }).solo.custom), 1); assert.equal(setupOf(again({ custom: mine }).solo.custom), 0);
  const s = again({ war: false, bombs: false, map: 'large', ffa: true }).solo; assert.deepEqual([s.custom.warships, s.custom.off, s.custom.sides, s.map, s.wins], [0, ['jetnuke'], 'ffa', 'large', 1]);
  const both = again({ ...again({}), kind: 'custom', custom: mine }); both.solo.custom = cleanRules({ ...both.solo.custom, cargo: 4 }); both.solo.wins = 3; const next = again(both);
  assert.deepEqual(next.custom, mine); assert.equal(next.solo.custom.cargo, 4); assert.equal(next.solo.wins, 3); assert.equal(setupOf(next.solo.custom), -1);
  forget(next); assert.equal(next.solo.custom.cargo, 4, 'the reset in a room leaves it alone');
  for (const solo of [null, 'x', [], { custom: 7, map: 'huge', wins: 9 }]) { const q = again({ solo }).solo; assert.equal(setupOf(q.custom), 0); assert.equal(q.map, 'medium'); assert.equal(q.wins, 1); }
});
