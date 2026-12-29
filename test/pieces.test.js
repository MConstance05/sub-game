import test from 'node:test';
import assert from 'node:assert/strict';
import { cut, Joiner, LIMIT } from '../src/net/pieces.js';
import { Slimmer, Filler } from '../src/net/slim.js';
import { Game } from '../src/sim/game.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { botsOf, cleanRules, FLEET, START } from '../src/sim/rules.js';

const REFUSED = 16_300, size = (m) => Buffer.byteLength(JSON.stringify(m)); // what PeerJS refuses to send in one message
const over = (list) => { const j = new Joiner(), got = []; for (const p of list) { assert.ok(size(p) <= LIMIT && LIMIT < REFUSED, `${size(p)} bytes`); const m = j.take(JSON.parse(JSON.stringify(p))); if (m !== undefined) got.push(m); } return got; };

test('a message of any size arrives as it was sent, in pieces the connection takes', () => {
  for (const s of ['a', '"', '\\', 'é', '漢', '🌊', '\ud83c', '\n']) for (const n of [0, 10, 4990, 5000, 7600, 14_970, 15_000, 16_300, 60_000]) { const m = { t: 's', s: s.repeat(n), l: [1, { i: 2 }] }; assert.deepEqual(over(cut(m)), [JSON.parse(JSON.stringify(m))], `${n} of ${JSON.stringify(s)}`); }
  const small = { t: 'time', c: 1 }; assert.equal(cut(small)[0], small); assert.equal(cut(small).length, 1);
  const two = [...cut({ t: 'a', s: 'x'.repeat(40_000) }), { t: 'b' }, ...cut({ t: 'c', s: 'y'.repeat(40_000) })]; assert.deepEqual(over(two).map((m) => m.t), ['a', 'b', 'c']);
});
test('pieces that make no sense are dropped, and what follows still arrives', () => {
  const j = new Joiner(), P = (n, of, s) => ({ t: 'part', n, of, s });
  for (const bad of [P(1, 2, 'a'), P(0, 1e9, 'a'), P(0, 1, '{'), P(0, 2, 5), P(-1, 2, ''), P('0', 1, '1'), P(0, undefined, '1')]) assert.equal(j.take(bad), undefined);
  j.take(P(0, 3, '{')); assert.equal(j.take(P(2, 3, '}')), undefined); assert.equal(j.take(P(1, 3, '}')), undefined, 'one was missing');
  assert.equal(j.take(null), null); assert.deepEqual(j.take(P(0, 1, '{"a":1}')), { a: 1 });
});
test('the fullest match the lobby allows reaches a player and a spectator who come in at any moment', () => {
  const terrain = buildTerrain('large'); terrain.use('large', 'classic'); let q = 29; const random = () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
  const rules = cleanRules({ ...START, bots: ['hunter', 'gunner', 'trapper', 'gunner', 'hunter', 'gunner'], sides: 'ffa', ends: false, warships: 3, cargo: 4, orbital: true, fleet: { ...FLEET.most, side: 'all', rearm: 60, skill: 'fierce' }, full: true, loadout: { missile: -1, hyper: 0, icbm: 8, deep: 8, anti: -1, decoy: -1, torpedo: -1 } });
  const g = new Game({ players: [0, 1, 2, 3].map((i) => ({ id: `p${i}`, name: `P${i}`, color: '#fff' })), terrain, random, practice: true, ffa: true, traffic: true, war: rules.warships, targets: botsOf(rules), cargo: rules.cargo, limit: Infinity, sweeps: false, orbital: true, fleet: rules.fleet, loadout: rules.loadout }); g.time = 0;
  let largest = 0;
  for (let i = 0; i < 2700; i++) {
    for (let p = 0; p < 4; p++) { const s = g.subs.get(`p${p}`); if (!s.alive) continue; s.orderY = -12; s.hull = 100; const w = i / 300 + p * 1.6, near = (v) => Math.max(-3900, Math.min(3900, v)); g.action(s.id, { a: 'missile', x: near(s.x + Math.sin(w) * 3000), z: near(s.z + Math.cos(w) * 3000), depth: 5 }); if (i % 45 === 0) g.action(s.id, { a: 'torpedo', hdg: w, depth: 60 }); } // they fire as fast as they may
    g.tick(1 / 30); g.takeEvents(); if (i % 60) continue;
    for (const id of [null, 'p0']) { const s = JSON.parse(JSON.stringify(g.snapshotFor(id))), whole = new Slimmer().pack(s); largest = Math.max(largest, size(whole)); const [m, ...rest] = over(cut(whole)); assert.equal(rest.length, 0); assert.deepEqual(new Filler().fill(m), s); }
  }
  assert.ok(largest > LIMIT, `this has to try a message in pieces, the largest was ${largest} bytes`);
});
