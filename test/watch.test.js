import test from 'node:test';
import assert from 'node:assert/strict';
import { things, news } from '../src/watch.js';

const players = [{ id: 'a', name: 'Ann', color: '#111' }, { id: 'b', name: 'Bo', color: '#222' }], who = (id) => players.find((p) => p.id === id)?.name ?? 'The destroyer';
const at = (o) => ({ x: 0, y: -20, z: 0, h: 0, ...o });
test('a spectator can follow everything there is, under its own name and in its owner’s colour', () => {
  const s = { c: [at({ l: 2, k: 'a', alive: true, hull: 80 }), at({ l: 2, k: 'b', alive: false, hull: 0 })], tr: [at({ i: 1, k: 1, w: 1, hl: 100 }), at({ i: 2, k: 1, hl: 0 }), at({ i: 3, k: 0, c: 1 })], ac: [at({ i: 4, ak: 2, ow: 'a' }), at({ i: 5, ak: 1, ow: 'carrier-1', dk: 3 })],
    ml: [at({ i: 6, b: 1, ow: 'b' }), at({ i: 7, hy: 1, ow: 'a' })], tp: [at({ i: 8, nk: 1, ow: 'a' }), at({ i: 9, ow: 'a', done: 1 })], mn: [at({ i: 10, ow: 'a', l: 0 })] };
  const l = things(s, players), names = l.map((q) => q.name);
  assert.deepEqual(names, ['Ann', 'Destroyer', 'Whales', 'Jet', 'SLBM', 'Hypersonic missile', 'Nuclear torpedo', 'Mine'], 'what has sunk, stands on a deck or has gone off is not there');
  assert.equal(new Set(l.map((q) => q.key)).size, l.length); assert.equal(l.find((q) => q.name === 'SLBM').color, '#222'); assert.equal(l.find((q) => q.name === 'Jet').of, 'Ann');
  assert.deepEqual(l.filter((q) => q.main).map((q) => q.name), ['Ann', 'Destroyer', 'Jet']); assert.deepEqual(things(null, players), []);
});
test('spectators read who did what to whom', () => {
  assert.equal(news({ e: 'sunk', id: 'a', by: 'b', k: 'torpedo' }, who)[0], 'Bo sank Ann'); assert.equal(news({ e: 'sunk', id: 'a', by: null, k: 'crush depth' }, who)[0], 'Ann was lost to diving too deep');
  assert.equal(news({ e: 'hit', to: 'a', k: 'icbm', d: 140 }, who)[0], 'Ann hit by an SLBM, 100% damage'); assert.equal(news({ e: 'hit', to: 'a', k: 'podgun', d: 1 }, who), null);
  assert.equal(news({ e: 'icbm', own: 'a' }, who)[0], 'Ann launched an SLBM'); assert.equal(news({ e: 'ping' }, who), null);
});
