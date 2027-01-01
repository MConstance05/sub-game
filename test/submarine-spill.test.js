// Water over sills and down ladders in the new submarine: where the picture shows it, from nothing but the message
import test from 'node:test'; import assert from 'node:assert/strict';
import { fallsOf, lastOf } from '../src/dev/damage/spill.js';
const boat = (dm) => ({ dm }), ids = (m) => fallsOf(m).map((f) => f.id);
test('water passes only through an open door, and only from the higher side to the lower', () => {
  assert.deepEqual(fallsOf({}), []); const w = { cruise: 0.6 }; assert.deepEqual(ids(boat({ w })), []); assert.deepEqual(ids(boat({ w, d: { 'door.torpedo-cruise': 3 } })), []);
  const [f] = fallsOf(boat({ w, d: { 'door.torpedo-cruise': 2 } })); assert.equal(f.room, 'torpedo'); assert.equal(f.from, 'cruise'); assert.equal(f.dir, -1); assert.ok(f.thick > 0 && f.fast > 0 && f.drop > 0);
  const [g] = fallsOf(boat({ w, d: { 'door.cruise-command': 1 } })); assert.equal(g.room, 'command'); assert.equal(g.dir, 1);
});
test('nothing passes under the sill, and nothing between two equally full rooms', () => {
  assert.deepEqual(ids(boat({ w: { cruise: 0.1 }, d: { 'door.torpedo-cruise': 1 } })), []); const d = { 'door.cruise-command': 1 }, [f] = fallsOf(boat({ w: { cruise: 0.62 }, d })), level = 0.62; assert.ok(f);
  let most = 0; for (let k = 0; k <= 1; k += 0.01) { const l = fallsOf(boat({ w: { cruise: level, command: k }, d })); most = Math.max(most, l.length); } assert.equal(most, 1); assert.ok([...Array(100)].some((_, i) => !fallsOf(boat({ w: { cruise: level, command: i / 100 }, d })).length));
});
test('a hole above a ladder pours down it until the water has risen there or the hole is closed', () => {
  const h = (left) => [[1, 'cruise', -31, 1.25, 0.4, left, 'l']], m = (share, left = 1) => boat({ w: { cruise: share }, f: { cruise: 900 }, h: h(left) });
  const [f] = fallsOf(m(0.05)); assert.equal(f.id, 'deck.cruise.1'); assert.ok(lastOf(f) > 0.3 && lastOf(f) < 1.2); assert.deepEqual(ids(m(0.7)), []); assert.deepEqual(ids(m(0.05, 0)), []);
});
test('the crew opens a shut door for the eye only while no water stands over its sill', async () => {
  const { createDoorsOf } = await import('../src/dev/damage/doors.js'), q = { d: { id: 'torpedo-cruise', kind: 'hatch' }, want: 0 }, state = { me: boat({ w: { cruise: 0.05 } }) }, doors = createDoorsOf({ doors: new Map([[q.d.id, q]]) }, state); doors.ask = () => {};
  assert.equal(doors.pass(q.d.id, true), true); doors.step(0.1); assert.equal(q.want, 1); state.me = boat({ w: { cruise: 0.6 } }); doors.step(0.1); assert.equal(q.want, 0, 'shuts when the water has risen'); assert.equal(doors.pass(q.d.id, true), false);
  state.me = boat({ w: { cruise: 0.6 }, d: { 'door.torpedo-cruise': 1 } }); doors.step(0.1); assert.equal(q.want, 1, 'open for everybody'); state.me = boat({ d: { 'door.torpedo-cruise': 3 } }); assert.equal(doors.pass(q.d.id, true), false);
});
test('the sea falls through an open way out onto the deck below it, or onto the water there', () => {
  const [f] = fallsOf(boat({ w: { torpedo: 0.01 }, f: { torpedo: 5000 }, i: { fore: 5000, nonsense: 3 } })); assert.equal(f.id, 'hatch.fore.low'); assert.equal(f.room, 'torpedo'); assert.ok(Math.abs(f.drop - 2.38) < 0.01); assert.equal(f.wet, false);
  assert.ok(ids(boat({ w: { torpedo: 0.01 }, f: { torpedo: 5000 }, i: { fore: 5000 } })).includes('deck.torpedo.0'), 'and on down the ladder'); assert.equal(fallsOf(boat({ w: { torpedo: 0.9 }, f: { torpedo: 5000 }, i: { fore: 5000 } }))[0].wet, true);
});
