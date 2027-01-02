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
  const { createDoorsOf } = await import('../src/dev/damage/doors.js'), q = { d: { id: 'torpedo-cruise', kind: 'hatch', at: [0, 2.9, -35] }, want: 0 }, state = { me: boat({ w: { cruise: 0.05 } }) }, doors = createDoorsOf({ at: [0, 2.9, 0], doors: new Map([[q.d.id, q]]) }, state); doors.ask = () => {};
  assert.equal(doors.pass(q.d.id, true), true); doors.step(0.1); assert.equal(q.want, 1); state.me = boat({ w: { cruise: 0.6 } }); doors.step(0.1); assert.equal(q.want, 0, 'shuts when the water has risen'); assert.equal(doors.pass(q.d.id, true), false);
  state.me = boat({ w: { cruise: 0.6 }, d: { 'door.torpedo-cruise': 1 } }); doors.step(0.1); assert.equal(q.want, 1, 'open for everybody'); state.me = boat({ d: { 'door.torpedo-cruise': 3 } }); assert.equal(doors.pass(q.d.id, true), false);
});
test('the sea falls through an open way out onto the deck below it, or onto the water there', () => {
  const [f] = fallsOf(boat({ w: { torpedo: 0.01 }, f: { torpedo: 5000 }, i: { fore: 5000, nonsense: 3 } })); assert.equal(f.id, 'hatch.fore.low'); assert.equal(f.room, 'torpedo'); assert.ok(Math.abs(f.drop - 2.38) < 0.01); assert.equal(f.wet, false);
  assert.ok(ids(boat({ w: { torpedo: 0.01 }, f: { torpedo: 5000 }, i: { fore: 5000 } })).includes('deck.torpedo.0'), 'and on down the ladder'); assert.equal(fallsOf(boat({ w: { torpedo: 0.9 }, f: { torpedo: 5000 }, i: { fore: 5000 } }))[0].wet, true);
});
test('a watertight door does what one press asked, once, for both players, and never shuts on somebody', async () => {
  const { createDoorsOf } = await import('../src/dev/damage/doors.js'), { createMover } = await import('../src/dev/walk/mover.js'), next = (await import('../src/dev/boats/next.js')).default, d = next.doors.find((q) => q.kind === 'hatch'), k = `door.${d.id}`, turns = (l) => { let n = 0, v = 0; for (let i = 1; i < l.length; i++) { const s = Math.sign(l[i] - l[i - 1]); if (s && v && s !== v) n++; if (s) v = s; } return n; };
  for (const fps of [8, 30, 120]) for (const lag of [0.02, 0.2, 0.4]) for (const open of [true, false]) for (const crew of [false, true]) for (const side of [-1.2, 1.2]) {
    const dt = 1 / fps, made = () => { const state = { me: null }, who = createMover(next, { at: [d.at[0], d.at[1], d.at[2] + side] }), doors = createDoorsOf(who, state), q = who.doors.get(d.id); q.open = q.want = open ? 0 : 1; return { state, who, doors, q, line: [] }; }, two = [made(), made()], host = { st: open ? 'shut' : 'open', t: 0, to: 0 }, up = [], down = [], view = () => ({ dm: { d: host.st === 'shut' ? {} : { [k]: host.st === 'open' ? 1 : host.to ? 5 : 6 } } }); let t = 0, asks = 0;
    for (const p of two) { p.state.me = view(); p.doors.ask = (o) => { asks++; up.push([t + lag, o.open]); }; } const press = () => two[0].doors.use({ kind: 'door', door: d });
    for (let i = 0; t < 8; i++, t = i * dt) { if (i === Math.round(fps)) { press(); press(); } if (i === Math.round(fps * 1.3)) press(); if (crew && open && i === Math.round(fps * 3)) two[1].doors.pass(d.id, true); if (crew && open && i === Math.round(fps * 5)) two[1].doors.pass(d.id, false);
      while (up[0]?.[0] <= t) { const o = up.shift()[1]; if ((host.st === 'open') !== o) Object.assign(host, { st: 'moving', to: o ? 1 : 0, t: 1.2 }); } if (host.t > 0 && (host.t -= dt) <= 0) host.st = host.to ? 'open' : 'shut'; down.push([t + lag, view()]); while (down[0]?.[0] <= t) two[0].state.me = two[1].state.me = down.shift()[1]; for (const p of two) { p.doors.step(dt); p.who.step(dt); p.line.push(p.q.open); } }
    const at = `${fps} a second, ${lag} s, ${open ? 'open' : 'shut'}, ${crew}`; assert.equal(asks, 1, at); for (const p of two) { assert.equal(turns(p.line), 0, at); assert.equal(p.q.open, open ? 1 : 0, at); }
  }
  const state = { me: { dm: { d: {} } } }, who = createMover(next, { at: [d.at[0], d.at[1], d.at[2] + 2] }), doors = createDoorsOf(who, state), q = who.doors.get(d.id), run = (s) => { for (let i = 0; i < s * 30; i++) { doors.step(1 / 30); who.step(1 / 30); } }; let asked = 0; doors.ask = () => asked++;
  doors.pass(d.id, true); run(2); assert.equal(q.open, 1); who.at[2] = d.at[2] + 0.3; run(20); assert.equal(q.open, 1, 'shut on the player in it'); assert.ok(doors.use({ kind: 'door', door: d })); assert.equal(asked, 0); who.at[2] = d.at[2] + 2; doors.someone = () => true; run(20); assert.equal(q.open, 1, 'shut on one of the crew'); assert.match(doors.why(d.id), /doorway/); doors.someone = null; run(3); assert.equal(q.open, 0);
  doors.bars = () => true; assert.equal(doors.pass(d.id, true), false); run(1); assert.equal(q.open, 0); doors.used = () => true; assert.match(doors.why(d.id), /ladder/); doors.use({ kind: 'door', door: d }); assert.equal(asked, 0);
});
