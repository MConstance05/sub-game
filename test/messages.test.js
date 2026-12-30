// Whatever arrives from another player's computer: the match goes on for the others, nothing in it is spoiled, and an error of the game itself is not hidden
import test from 'node:test';
import assert from 'node:assert/strict';
import { faultOf, kindOf } from '../src/net/check.js';
import { Room, cleanName } from '../src/sim/room.js';
import { START } from '../src/sim/rules.js';
import { room, seeded, duel, run } from './helpers.js';

const EVIL = [{ toString: 1, valueOf: 1 }, { toString: null }, { constructor: 1 }, JSON.parse('{"__proto__":{"a":1}}')];
test('what is not a plain small message is turned away, with a reason', () => {
  for (const m of [null, 5, 'x', [], [{ t: 'in' }], {}, { t: 5 }, { t: {} }, { t: 'x'.repeat(50) }]) assert.ok(faultOf(m), JSON.stringify(m));
  for (const v of EVIL) { assert.match(faultOf({ t: 'join', name: v }), /a value called/); assert.match(faultOf({ t: 'act', a: 'plan', plan: [{ at: [v] }] }), /a value called/); }
  let deep = 1; for (let i = 0; i < 50; i++) deep = [deep]; assert.equal(faultOf({ t: 'in', deep }), 'too many levels'); assert.equal(faultOf({ t: 'in', l: new Array(5000).fill(0) }), 'too much in it');
  for (const v of [1e10, -Infinity, Infinity]) assert.match(faultOf({ t: 'in', v }), /out of all bounds/); assert.match(faultOf({ t: 'in', v: 'x'.repeat(5000) }), /too long/); assert.match(faultOf({ t: 'in', v: () => 1 }), /function/);
  assert.equal(kindOf({ t: 'act', a: '<b>plan' }), 'act bplan'); assert.equal(kindOf({ t: EVIL[0] }), 'nothing');
});
test('everything the game itself sends is let through', () => {
  for (const m of [{ t: 'join', v: 95, name: 'Ann', token: 'x'.repeat(16) }, { t: 'join', v: 95, name: 'Ann', token: undefined }, { t: 'time', c: 123.4 }, { t: 'rules', rules: { ...START, bots: ['hunter', 'gunner'], off: ['mine'] } }, { t: 'rules', rules: null }, { t: 'view', id: null, by: -1 },
    { t: 'in', thr: 3, rud: -1, dive: 0, fly: { f: 1, s: 0, u: 0, h: 1.2, d: [1, 2] } }, { t: 'act', a: 'plan', list: Array.from({ length: 28 }, (_, i) => ({ i, x: 1, z: 2, id: null })) }]) assert.equal(faultOf(m), null, JSON.stringify(m));
});
test('a name is text, whatever is sent for one', () => { for (const [v, n] of [[' Ann B ', 'Ann B'], [7, '7'], ...EVIL.map((v) => [v, 'Captain']), [null, 'Captain'], [['a'], 'Captain'], [NaN, 'Captain']]) assert.equal(cleanName(v), n); });

const ACTS = ['torpedo', 'missile', 'hyper', 'rockets', 'icbm', 'hatch', 'plan', 'anti', 'decoy', 'ping', 'scan', 'scanGo', 'lure', 'mine', 'load', 'quiet', 'array', 'guide', 'blow', 'plunge', 'buoy', 'awacs', 'heli', 'jet', 'sam', 'fly', 'flyDrop', 'flyDip', 'flyDart', 'jetFly', 'jetFlare', 'jetJam'];
const KEYS = ['id', 'by', 'on', 'n', 'map', 'layout', 'rules', 'racks', 'hyper', 'pod', 'war', 'rev', 'depth', 'lock', 'x', 'y', 'z', 'i', 'off', 'deep', 'burst', 'ship', 'list', 'plan', 'sync', 'hold', 'load', 'all', 'thr', 'rud', 'dive', 'fish', 'frud', 'fdive', 'fly', 'auto', 'path', 'kind'];
const TYPES = ['in', 'look', 'view', 'watch', 'wins', 'map', 'layout', 'rules', 'limit', 'bombs', 'roam', 'carrier', 'war', 'ready', 'racks', 'hatches', 'launcher', 'remove', 'zzz'];
const BAD = [null, 0, -1, 0.5, 1e8, -1e8, '', 'x', 'constructor', [], [[]], {}, true, [1, 2, 3], [null], { x: 1 }, { x: null, z: 'a' }, [{ x: 'a', z: {} }], { f: [], s: {}, u: '1', h: 'x', d: [null, {}] }, [{ kind: 'missile', x: 1, z: 2 }]];
function nonsense(random) {
  const pick = (l) => l[Math.floor(random() * l.length)], value = () => (random() < 0.35 ? random() * 3000 - 1500 : structuredClone(pick(BAD)));
  return (types) => { const m = random() < 0.8 && !types ? { t: 'act', a: pick(ACTS) } : { t: pick(types ?? ['in', 'look', 'view']) }; for (let j = 0; j < 5; j++) m[pick(KEYS)] = value(); return m; };
}
test('thousands of well formed messages full of nonsense, in the lobby and in matches, throw nothing and spoil nothing', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const make = nonsense(seeded(seed)), t = room(3), say = (i, m) => { assert.equal(faultOf(m), null); try { t.say(i, m); } catch (e) { assert.fail(`${JSON.stringify(m)}: ${e.stack}`); } };
    for (let k = 0; k < 150; k++) say(k % 3, make(TYPES)); for (const i of [0, 1, 2]) t.say(i, { t: 'watch', on: false });
    t.say(0, { t: 'rules', rules: seed % 2 ? null : { ...START, bots: ['hunter', 'gunner'], sides: 'ffa', orbital: true } }); const g = t.start(); assert.ok(g, 'the match starts'); t.run(3.5);
    for (let k = 0; k < 500 && t.r.game; k++) { say(1 + (k % 2), make()); if (k % 5 === 0) t.run(0.1); if (k % 50 === 0 && t.r.game) assert.equal(t.r.game.damaged(), null); }
    if (t.r.game) { t.run(1); assert.equal(t.r.game?.damaged() ?? null, null); } assert.ok(t.got.some((m) => m.to === 0 && m.t === 's'), 'the others get their pictures'); t.end();
  }
});
test('the check of a match finds what is spoiled, and nothing in a real one', () => {
  const { g, a } = duel({ traffic: true, war: true }); run(g, 5); assert.equal(g.damaged(), null); const was = a.x; a.x = NaN; assert.match(g.damaged(), /submarine/); a.x = was; a.missiles = undefined; assert.match(g.damaged(), /submarine/); a.missiles = Infinity; assert.equal(g.damaged(), null); g.torpedoes.push({ x: 1, y: 2 }); assert.equal(g.damaged(), 'torpedoes');
});
test('an error of the game itself ends the match for everybody, is told to the host, and another one can start', () => {
  const told = [], t = room(2, (code, empty) => new Room(code, empty, (e, where, about) => told.push({ e, where, about }))), g = t.start(); t.run(10); assert.equal(t.r.hurt(), null);
  t.r.broke(new Error('boom'), 'step'); assert.equal(told.length, 1); assert.equal(told[0].e.message, 'boom'); assert.equal(told[0].about.round, 1); assert.ok(told[0].about.time > 0); assert.equal(t.r.game, null); assert.equal(t.r.phase, 'lobby');
  for (const i of [0, 1]) { const m = t.got.filter((q) => q.to === i && q.t === 'matchEnd'); assert.equal(m.length, 1); assert.equal(m[0].broken, true); assert.equal(m[0].winner, null); } assert.ok(t.conns.every((c) => c.open)); const h = t.start(); assert.ok(h && h !== g); t.end();
});
test('and it does so by the clock of a real match', async () => {
  const told = [], t = room(1, (code, empty) => new Room(code, empty, (e) => told.push(e.message))); t.say(0, { t: 'start' }); t.r.game.tick = () => { throw new Error('in a step'); }; const end = Date.now() + 3000; while (!told.length && Date.now() < end) await new Promise((r) => setTimeout(r, 10));
  await new Promise((r) => setTimeout(r, 60)); assert.deepEqual(told, ['in a step'], 'once'); assert.equal(t.last('matchEnd').broken, true); t.end();
});
test('a match that was played to its end says nothing of an error', () => { const t = room(1); t.start(); t.r.endMatch(null); assert.equal('broken' in t.last('matchEnd'), false); t.end(); });
