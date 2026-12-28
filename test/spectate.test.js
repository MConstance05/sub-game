import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../src/sim/room.js';
import { START, FLEET, cleanRules } from '../src/sim/rules.js';
import { MAX_WATCHERS, forWatchers, worthWatching } from '../src/sim/spectate.js';
import { Filler } from '../src/net/slim.js';

function room(t, n) {
  const r = new Room('TEST', () => {}), people = [];
  const join = (token) => { const got = [], c = { open: true, busy: false, send: (m) => got.push(m), close() { this.open = false; } }, no = r.add(c, `P${people.length}`, token), q = { c, p: c.player, got, no, say: (m) => r.handle(c.player, m), last: (k) => got.filter((m) => m.t === k).at(-1) }; people.push(q); return q; };
  for (let i = 0; i < n; i++) join();
  t.after(() => { r.stop(); for (const p of r.players) clearTimeout(p.dropTimer); });
  const start = (m) => { for (const q of people.slice(1)) q.say({ t: 'ready', on: true, rev: r.rev }); people[0].say({ t: 'start', ...m }); clearInterval(r.timer); return r.phase === 'playing'; }; // the test moves the time on by itself
  return { r, people, join, start, run(s) { for (let i = 0; i < s * 30 && r.game; i++) r.step(1 / 30); } };
}
const subs = (m) => m.c.filter((c) => c.l === 2).map((c) => c.k).sort();

test('a spectator takes nobody’s place and holds nobody up', (t) => {
  const l = room(t, 5); assert.equal(l.r.seats.length, 4); assert.equal(l.people[4].p.watch, true, 'the fifth finds every submarine taken and watches');
  l.people[1].say({ t: 'watch', on: true }); assert.equal(l.r.seats.length, 3); assert.equal(l.people[1].p.color, null);
  l.people[4].say({ t: 'watch', on: false }); assert.equal(l.people[4].p.watch, false); assert.ok(l.people[4].p.color);
  l.people[1].say({ t: 'watch', on: false }); assert.equal(l.people[1].p.watch, true, 'no submarine is free any more');
  assert.equal(new Set(l.r.seats.map((p) => p.color)).size, 4);
  for (const i of [2, 3, 4]) l.people[i].say({ t: 'ready', on: true, rev: l.r.rev });
  l.people[0].say({ t: 'start' }); assert.equal(l.r.phase, 'playing'); assert.equal(l.r.game.subs.size, 4); assert.ok(!l.r.game.subs.has(l.people[1].p.id));
});
test('only spectators are sent everything, and nobody who still plays', (t) => {
  const l = room(t, 4); l.people[2].say({ t: 'watch', on: true }); l.people[3].say({ t: 'watch', on: true }); assert.ok(l.start()); l.run(6); l.r.sendSnapshots();
  const ids = l.r.seats.map((p) => p.id).sort();
  for (const i of [2, 3]) { const s = l.people[i].last('s'); assert.deepEqual(subs(s), ids); assert.equal(s.me, undefined); }
  for (const i of [0, 1]) { const s = l.people[i].last('s'); assert.deepEqual(subs(s), [], 'they have not found each other'); assert.ok(s.me.alive); assert.ok(!JSON.stringify(s).includes('"ow"')); }
});
test('what is packed once for all spectators fills in the same for each, also for one who comes later or missed some', (t) => {
  const l = room(t, 4); l.people[2].say({ t: 'watch', on: true }); l.people[3].say({ t: 'watch', on: true }); assert.ok(l.start()); l.run(6);
  l.r.game.subs.get(l.people[0].p.id).y = -20; const late = l.join(); assert.equal(late.p.watch, true); let n = 0;
  for (let i = 0; i < 12; i++) { l.run(0.3); if (i === 3) l.r.game.fireTorpedo(l.r.game.subs.get(l.people[0].p.id), { hdg: 0 }); l.people[3].c.busy = i > 4 && i < 8; l.r.sendSnapshots(); }
  const seen = [l.people[2], l.people[3], late].map((q) => { const f = new Filler(); let s; for (const m of q.got) if (m.t === 's') { s = f.fill(m); n++; } return s; });
  assert.deepEqual(seen[1], seen[0]); assert.deepEqual(seen[2], seen[0]); assert.equal(n, 33); assert.equal(seen[0].tp[0]?.ow, l.people[0].p.id, 'and they can tell whose each weapon is');
});
test('a spectator can neither steer, fire, get ready nor turn into a player during the match', (t) => {
  const l = room(t, 3), w = l.people[2]; w.say({ t: 'watch', on: true }); w.say({ t: 'ready', on: true, rev: l.r.rev }); assert.ok(!w.p.ready); assert.ok(l.start()); l.run(6);
  w.say({ t: 'in', thr: 4 }); w.say({ t: 'act', a: 'torpedo', hdg: 0 }); assert.equal(l.r.game.torpedoes.length, 0);
  w.say({ t: 'watch', on: false }); assert.equal(w.p.watch, true); l.people[0].say({ t: 'watch', on: true }); assert.equal(l.people[0].p.watch, false, 'and no player turns into a spectator');
});
test('somebody can come and watch while a match runs, and everyone is told', (t) => {
  const l = room(t, 2); assert.ok(l.start()); const w = l.join(); assert.equal(w.no, null); assert.equal(w.p.watch, true); assert.ok(w.last('round')); assert.equal(l.people[0].last('watching').name, w.p.name);
  for (let i = 1; i < MAX_WATCHERS; i++) assert.equal(l.join().no, null); assert.match(l.join().no, /spectators/);
  l.r.disconnected(w.p, w.c); const back = l.join(w.p.token); assert.equal(back.p, w.p); assert.equal(back.p.watch, true);
});
test('a spectator who leaves ends nothing, and the last opponent who leaves does', (t) => {
  const l = room(t, 3); l.people[2].say({ t: 'watch', on: true }); assert.ok(l.start()); l.people[2].say({ t: 'leave' }); assert.equal(l.r.phase, 'playing');
  l.people[1].say({ t: 'leave' }); assert.equal(l.r.phase, 'lobby');
});
test('they hear and see what happens anywhere, and not what is meant for one captain alone', (t) => {
  const l = room(t, 3), w = l.people[2]; w.say({ t: 'watch', on: true }); assert.ok(l.start()); l.run(6); const g = l.r.game, s = g.subs.get(l.people[0].p.id);
  g.fireTorpedo(s, { hdg: s.hdg }); g.emit({ e: 'homing' }, [s.id]); l.run(0.1);
  const told = w.got.filter((m) => m.t === 'ev').map((m) => m.ev.e); assert.ok(told.includes('launch')); assert.ok(!told.includes('homing')); assert.equal(forWatchers({ e: 'icbm' }), false);
});
for (const map of ['small', 'medium', 'large']) test(`the computer's submarines fight each other with nobody playing (${map})`, (t) => {
  const l = room(t, 1); l.people[0].say({ t: 'map', map }); l.people[0].say({ t: 'rules', rules: { ...START, bots: ['hunter', 'hunter', 'gunner', 'trapper'], fleet: { ...FLEET.usual, count: map === 'large' ? 1 : 0 } } }); l.people[0].say({ t: 'watch', on: true });
  assert.ok(l.start()); const g = l.r.game; assert.equal(l.r.ffa, true); assert.equal(g.subs.size, 4); assert.equal(l.r.practice, false); const b = [...g.subs.values()];
  for (const p of b) for (const q of b) if (p !== q) { assert.ok(!g.sameSide(p.id, q.id)); assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 200); }
  l.run(60); assert.equal(l.r.phase, 'playing'); l.r.sendSnapshots(); assert.equal(subs(l.people[0].last('s')).length, 4);
});
test('with nobody playing, a match needs somebody to fight', (t) => {
  const none = cleanRules({ ...START, bots: [], warships: 1 }), one = cleanRules({ ...START, bots: ['ghost'], warships: 0 });
  assert.equal(worthWatching(null), true); assert.equal(worthWatching(none), false); assert.equal(worthWatching(one), false); assert.equal(worthWatching({ ...one, warships: 1 }), true);
  const l = room(t, 1), w = l.people[0]; w.say({ t: 'watch', on: true }); w.say({ t: 'rules', rules: one }); assert.equal(l.start(), false);
  w.say({ t: 'rules', rules: { ...one, warships: 1 } }); assert.ok(l.start()); assert.equal(l.r.practice, true, 'one submarine would have won at once'); l.run(3); assert.equal(l.r.phase, 'playing');
});
test('the standard match with nobody playing has the practice enemies, each for itself', (t) => {
  const l = room(t, 1); l.people[0].say({ t: 'watch', on: true }); assert.ok(l.start()); assert.equal(l.r.game.subs.size, 3); assert.equal(l.r.ffa, true); assert.equal(l.r.practice, true); l.people[0].say({ t: 'end' }); assert.equal(l.r.phase, 'lobby');
});
test('when the last player leaves a match with enemies, whoever watches sees them fight on', (t) => {
  const l = room(t, 2); l.people[0].say({ t: 'rules', rules: START }); l.people[1].say({ t: 'watch', on: true }); assert.ok(l.start()); l.people[0].say({ t: 'leave' }); l.run(25);
  assert.equal(l.r.phase, 'playing'); assert.equal(l.r.round, 2); assert.equal(l.r.game.ffa, true); assert.equal(l.r.game.over, null);
});
