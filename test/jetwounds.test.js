// How a hurt jet is told of over the network, and that every player makes the same wounds out of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Game } from '../src/sim/game.js';
import { hurt } from '../src/sim/jet.js';
import { partsSeen } from '../src/sim/jetparts.js';
import { Slimmer, Filler } from '../src/net/slim.js';
import { JET } from '../src/sim/constants.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { measure, wounds, spread, worn, tatters } from '../src/view/jetwounds.js';

const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const game = () => { const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: buildTerrain(1, 0), random: seeded(5) }); g.time = 1; const a = g.subs.get('a'); Object.assign(a, { y: -12, orderY: -12 }); g.action('a', { a: 'jet', load: 'air', x: 300, z: 0 }); const q = g.aircraft.find((k) => k.kind === 'jet'); Object.assign(q, { x: 0, z: 0, y: 300, state: 'on', hp: 100 }); return { g, q }; };
const box = () => { const geo = new THREE.BoxGeometry(13, 1.6, 17); geo.setAttribute('aIn', geo.attributes.position.clone()); const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ name: 'skin' })); measure(m); };
const same = (w) => JSON.stringify(w, (k, v) => (typeof v === 'function' ? undefined : v));

test('the snapshot says where the jet was hit, by what, and how much is left of it', () => {
  const { g, q } = game(); assert.equal(partsSeen(q, false, 1).sc, undefined, 'whole: nothing is sent');
  for (let i = 0; i < 3; i++) hurt(g, q, 19, 'b', [-4, 1]); let sc = partsSeen(q, false, 1).sc; assert.match(sc, /^\d{16}$/); assert.ok(+sc[0] > 0 && +sc[1] === 0 && +sc[4] === 0, sc);
  hurt(g, q, JET.hp.jet * 0.2, 'b', [4, 1], 'radar'); sc = partsSeen(q, false, 1).sc; assert.ok(+sc[5] > 0 && +sc[1] === 0, sc);
  hurt(g, q, JET.hp.jet * 0.1, 'b', [0, 0], 'crash'); sc = partsSeen(q, false, 1).sc; assert.ok(+sc[10] > 0, sc);
  q.hp = 9; assert.equal(partsSeen(q, false, 1).sc[15], '9'); assert.ok(worn(partsSeen(q, false, 1).sc) >= 0.9);
});
test('everyone makes the same wounds of it, two jets do not, and none heals as it gets worse', () => {
  box(); const sc = '1054077200003109'; assert.equal(same(wounds(sc, 7)), same(wounds(sc, 7))); assert.notEqual(same(wounds(sc, 7)), same(wounds(sc, 8))); assert.equal(wounds('0'.repeat(16), 7).length, 0);
  const r = seeded(9); for (let id = 1; id < 12; id++) { const d = new Array(12).fill(0); let last = [], tenths = 0; for (let n = 0; n < 24; n++) { const k = (r() * 12) | 0; d[k] = Math.min(9, d[k] + 1); tenths = Math.max(tenths, Math.min(9, Math.floor(d.reduce((a, b) => a + b, 0) * 0.4))); const now = wounds(spread(d.join('') + '000' + tenths, id), id), has = new Set(now.map((w) => `${w.area} ${w.kind} ${w.seed}`)); if (now.length < 90) for (const w of last) assert.ok(has.has(`${w.area} ${w.kind} ${w.seed}`), `jet ${id}: a wound is gone after ${d.join('')}`); last = now; } }
  const nearly = spread('5000000000000009', 3); for (let a = 0; a < 4; a++) assert.ok(+nearly[a] + +nearly[a + 4] + +nearly[a + 8] >= 4, 'nearly lost, it is hurt all over');
  assert.ok(tatters(wounds(sc, 7)) !== undefined);
});
test('it comes through the network whole, for someone who joins later too', () => {
  const { g, q } = game(), a = new Slimmer(), b = new Filler(), pass = (x, y) => y.fill(JSON.parse(JSON.stringify(x.pack({ t: 's', ...g.snapshotFor('a') })))).ac.find((k) => k.i === q.id);
  pass(a, b); for (let i = 0; i < 4; i++) hurt(g, q, 19, 'b', [0, 3]); const real = partsSeen(q, false, g.time).sc; assert.equal(pass(a, b).sc, real); assert.equal(pass(a, b).sc, real); assert.equal(pass(new Slimmer(), new Filler()).sc, real);
});
