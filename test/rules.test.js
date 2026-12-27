import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../src/sim/room.js';
import { cleanRules, describe, START, UNLIMITED } from '../src/sim/rules.js';

function room(n) {
  const r = new Room('TEST', () => {}), got = [], conns = [];
  for (let i = 0; i < n; i++) { const c = { open: true, busy: false, send: (m) => got.push({ to: i, ...m }), close() {} }; conns.push(c); r.add(c, `P${i}`); }
  return { r, got, ids: r.players.map((p) => p.id), say: (i, m) => { if (m.t === 'start') for (const p of r.players) r.handle(p, { t: 'ready', on: true, rev: r.rev }); r.handle(r.players[i], m); }, last: (t) => got.filter((m) => m.t === t).at(-1), run(s) { clearInterval(r.timer); for (let i = 0; i < s * 30 && r.game; i++) r.step(1 / 30); } };
}
const sinkAll = (g, pick, by) => { for (const s of [...g.subs.values()]) if (pick(s)) g.hurt(s, 500, by, 'torpedo'); };

test('rules from outside are made sensible', () => {
  assert.equal(cleanRules('x'), null); const r = cleanRules({ bots: [...Array(9).fill('ghost'), 'nonsense'], warships: 99, cargo: -4, off: ['icbm', 'icbm', 'lasers'], sides: 'odd' });
  assert.equal(r.bots.length, 6); assert.equal(r.warships, 3); assert.equal(r.cargo, 0); assert.deepEqual(r.off, ['icbm']); assert.equal(r.sides, 'team'); assert.ok(describe(r).includes('No SLBMs')); assert.ok(describe(cleanRules(START)).length > 4);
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
test('limited torpedoes: each player takes a mix of their own, it runs out, and a new round fills it up again', () => {
  const t = room(2); t.say(1, { t: 'limit', on: true }); assert.equal(t.last('lobby').limited, false); t.say(0, { t: 'limit', on: true }); assert.equal(t.last('lobby').limited, true);
  t.say(0, { t: 'racks', racks: [1, 0, 2] }); t.say(1, { t: 'racks', racks: [20, 20, 20] }); assert.ok(!JSON.stringify(t.last('lobby')).includes('racks'), 'nobody is told what the others take');
  t.say(0, { t: 'start' }); clearInterval(t.r.timer); let g = t.r.game; const a = () => g.subs.get(t.ids[0]), fire = () => { a().tubes.fill(0); g.action(t.ids[0], { a: 'torpedo', hdg: 0, depth: 60, x: 0, y: -60, z: 0 }); };
  assert.deepEqual(g.subs.get(t.ids[1]).racks, [20, 4, 0]); assert.deepEqual(g.snapshotFor(t.ids[0]).me.rk, [1, 0, 2]); g.time = 1; g.torpedoes.length = 0;
  fire(); assert.deepEqual(a().racks, [0, 0, 2]); assert.equal(a().load, 2); assert.ok(a().tubes.every((q) => q > 0), 'the next kind has to be loaded'); g.action(t.ids[0], { a: 'load' }); assert.equal(a().load, 2, 'nothing else to load');
  fire(); fire(); fire(); assert.equal(g.torpedoes.length, 3); assert.deepEqual(a().racks, [0, 0, 0]);
  t.say(0, { t: 'end' }); t.r.nextRound(); g = t.r.game; assert.deepEqual(a().racks, [1, 0, 2]); t.r.stop();
});
test('limited torpedoes with enemy submarines and in practice, and unlimited ones as before', () => {
  const t = room(1); t.say(0, { t: 'racks', racks: [2, 0, 5] }); t.say(0, { t: 'rules', rules: { ...START, ends: false, limited: true, off: ['needle'] } }); assert.ok(describe(t.last('lobby').rules).some((q) => q.includes('24'))); t.say(0, { t: 'start' }); clearInterval(t.r.timer);
  const g = t.r.game, s = g.subs.get(t.ids[0]); assert.deepEqual(s.racks, [2, 0, 0]); assert.deepEqual(g.subs.get('enemy-1').racks, [18, 0, 0]);
  s.racks = [1, 0, 0]; g.time = 1; g.action(s.id, { a: 'torpedo', hdg: 0, depth: 60 }); assert.equal(s.racks[0], 0); for (let i = 0; i < 21 * 30; i++) { s.hull = 100; g.tick(1 / 30); } assert.deepEqual(s.racks, [2, 0, 0], 'restocked where weapons refill'); t.r.stop();
  const u = room(2); u.say(0, { t: 'start' }); clearInterval(u.r.timer); const q = u.r.game.subs.get(u.ids[0]); assert.equal(q.racks, null); assert.equal(u.r.game.snapshotFor(q.id).me.rk, undefined); u.r.game.time = 1;
  for (let i = 0; i < 30; i++) { q.tubes.fill(0); u.r.game.action(q.id, { a: 'torpedo', hdg: 0, depth: 60 }); } assert.equal(u.r.game.torpedoes.length, 30); u.r.stop();
});

test('day and night is an option that is off by default', () => {
  assert.equal(START.day, false); assert.equal(cleanRules({}).day, false); assert.equal(cleanRules({ day: 1 }).day, false); assert.equal(cleanRules({ day: true }).day, true);
});

test('every full round has a sunset and a sunrise, and a day takes the time it should', async () => {
  const { sunHeight } = await import('../src/view/day.js'), { DAY, ROUND } = await import('../src/sim/constants.js');
  const crossings = []; for (let t = 1; t <= ROUND.limit; t++) if (sunHeight(t) > 0 !== sunHeight(t - 1) > 0) crossings.push(sunHeight(t) > 0 ? 'up' : 'down');
  assert.deepEqual(crossings, ['down', 'up']);
  assert.ok(Math.abs(sunHeight(40) - sunHeight(40 + DAY.cycle)) < 0.01 && DAY.cycle === 1200);
});

// ---- the full custom loadout ----
const loaded = (l, more = {}) => ({ ...START, bots: ['hunter'], warships: 0, cargo: 0, full: true, loadout: l, ...more });
test('a loadout from outside is made sensible, and the two nuclear missiles share the silos', () => {
  assert.deepEqual(cleanRules({ ...START, loadout: 'x' }).loadout, START.loadout); assert.equal(START.full, false);
  const l = cleanRules(loaded({ icbm: 12, deep: 12, missile: 99, decoy: -7, mine: -1, sam: 2.5 })).loadout;
  assert.equal(l.icbm, 12); assert.equal(l.deep, 4); assert.equal(l.missile, 12); assert.equal(l.decoy, 0); assert.equal(l.mine, UNLIMITED); assert.equal(l.sam, 8);
  const free = cleanRules(loaded({ icbm: UNLIMITED, deep: 16 })).loadout; assert.equal(free.deep, 16); assert.ok(describe(cleanRules(loaded(free))).some((t) => /SLBMs ∞/.test(t)));
});
test('every submarine, the computer’s too, carries what the host set, whatever the setting for limited torpedoes says', () => {
  const t = room(1), l = { ...START.loadout, icbm: 5, deep: 3, missile: 0, torpedo: 7, tomahawk: UNLIMITED, needle: 0, decoy: 2, mine: 9, anti: UNLIMITED };
  t.say(0, { t: 'rules', rules: loaded(l, { limited: true }) }); assert.equal(t.last('lobby').limited, false); t.say(0, { t: 'start' }); t.run(6);
  assert.equal(t.last('round').loadout.icbm, 5); assert.equal(t.r.game.subs.size, 2);
  for (const s of t.r.game.subs.values()) { assert.equal(s.icbms, 5); assert.equal(s.deeps, 3); assert.equal(s.missiles, 0); assert.deepEqual(s.racks, [7, Infinity, 0]); assert.equal(s.decoys, 2); assert.equal(s.mines, 9); assert.equal(s.antis, Infinity); }
  const me = t.r.game.snapshotFor(t.ids[0]).me; assert.equal(me.an, UNLIMITED); assert.deepEqual(me.rk, [7, UNLIMITED, 0]); assert.deepEqual(JSON.parse(JSON.stringify(me)), me);
});
test('with the loadout switched off everything is as it always was', () => {
  const t = room(1); t.say(0, { t: 'rules', rules: loaded({ icbm: 9, missile: 1 }, { full: false }) }); t.say(0, { t: 'start' }); t.run(0); const s = t.r.game.subs.get(t.ids[0]);
  assert.equal(t.last('round').loadout, null); assert.equal(s.icbms, 1); assert.equal(s.missiles, 12); assert.equal(s.racks, null); assert.equal(s.decoys, Infinity); assert.equal(s.mines, 4);
});
test('decoys, mines and missiles run out at the number set, or never', () => {
  const t = room(1); t.say(0, { t: 'rules', rules: loaded({ ...START.loadout, decoy: 2, mine: UNLIMITED, missile: UNLIMITED }) }); t.say(0, { t: 'start' }); t.run(0); const g = t.r.game, s = g.subs.get(t.ids[0]); g.time = 1;
  let decoys = 0; for (let i = 0; i < 5; i++) { s.decoyCd = 0; const n = g.decoys.length; g.dropDecoy(s); decoys += g.decoys.length - n; } assert.equal(decoys, 2);
  for (let i = 0; i < 15; i++) { s.mineCd = 0; g.dropMine(s); } assert.equal(g.mines.length, 15);
  s.y = s.orderY = -15; for (let i = 0; i < 30; i++) { s.missileCd = 0; g.fireMissile(s, { x: s.x * 0.4, z: s.z * 0.4, depth: 20 }); } assert.equal(g.missiles.length, 30); assert.ok(g.missiles.every((m) => m.at.every(Number.isFinite)));
});
test('the host picks how long a round is, from 5 to 20 minutes or without a limit', () => {
  const m = (v) => cleanRules({ ...START, minutes: v }).minutes; assert.equal(START.minutes, 10); assert.deepEqual([m(1), m(5), m(13), m(99), m(-1), m('x'), m(undefined)], [5, 5, 13, 20, UNLIMITED, 10, 10]);
  for (const [v, s] of [[7, 420], [UNLIMITED, Infinity]]) { const t = room(1); t.say(0, { t: 'rules', rules: { ...START, minutes: v } }); t.say(0, { t: 'start' }); t.run(0); assert.equal(t.r.game.limit, s); assert.equal(t.last('round').minutes, v); }
  const t = room(2); t.say(0, { t: 'start' }); t.run(0); assert.equal(t.r.game.limit, 600); assert.equal(t.last('round').minutes, 10);
});
test('surveillance sweeps come towards the end of a round, and the host can switch them off', () => {
  assert.equal(cleanRules({}).sweeps, true); assert.equal(START.sweeps, true);
  const round = (sweeps, minutes, more = {}) => { const t = room(1); t.say(0, { t: 'rules', rules: { ...START, bots: ['ghost'], warships: 0, minutes, sweeps, ...more } }); t.say(0, { t: 'start' }); t.run(0); const g = t.r.game, at = [], emit = g.emit.bind(g); g.emit = (e, to) => { if (e.e === 'sweep') at.push(Math.floor(g.time)); emit(e, to); }; assert.equal(t.last('round').sweeps, sweeps);
    const end = minutes === UNLIMITED ? 1500 : minutes * 60; for (let s = 1; s < end - 1; s++) { g.time = s; g.over = null; for (const q of g.subs.values()) { q.hull = 100; q.alive = true; } g.tick(1 / 30); } return at; };
  assert.deepEqual(round(true, 5), [180, 210, 240, 270]); assert.deepEqual(round(true, 8), [288, 348, 408, 438, 468]); assert.deepEqual(round(true, 20), [960, 1020, 1080, 1110, 1140, 1170]);
  assert.deepEqual(round(false, 5), []); assert.deepEqual(round(false, 20), []); assert.deepEqual(round(true, UNLIMITED), []);
  const t = room(2); t.say(0, { t: 'start' }); t.run(0); assert.equal(t.r.game.nextSweep, 360); assert.equal(t.last('round').sweeps, true); // a standard match keeps them
});
