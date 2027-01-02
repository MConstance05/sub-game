// The naval port of the next submarine (src/dev/port), played in the real match rules
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/dev/aboard/sailnext.js'; // first: everything else works out its sizes from the boat
import { P, STATE } from '../src/dev/port/numbers.js';
import { captain as sail } from '../src/dev/port/captain.js';
import { moorNow, wall } from '../src/dev/port/rules.js';
import { sitesOf, toPort, toWorld, works } from '../src/dev/port/site.js';
import { buildBase } from '../src/dev/port/base.js';
import { HALL, buildHall, buildQuays } from '../src/dev/port/modern.js';
import { kit } from '../src/view/shipkit.js';
import { yardWork } from '../src/dev/port/work.js';
import { planFlight } from '../src/sim/flight.js';
import { PRACTICE, WORLD } from '../src/sim/constants.js';
import { BLOCK } from '../src/sim/isles.js';
import { Game } from '../src/sim/game.js';
import { LAYOUTS } from '../src/sim/layouts.js';
import { buildTerrain, setWorks } from '../src/sim/terrain.js';
import { lose } from '../src/sim/losses.js';
import { receiver, run, seeded } from './helpers.js';

const terrain = buildTerrain('large');
const loadout = { icbm: 3, deep: 2, missile: 8, hyper: 4, anti: 8, sam: 12, mine: 4, decoy: 6, rockets: 2, torpedo: 12, tomahawk: 4, needle: 2, nuketorp: 0 };
const start = (more = {}) => { terrain.use('large', 'classic'); const g = new Game({ players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], terrain, random: seeded(3), ffa: true, loadout, ...more }); g.time = 1; const a = g.subs.get('a'), b = g.subs.get('b'); return { g, a, b }; };
const before = (g, s, off = 60) => { const w = toWorld(g.port.at, P.wait + off, 30); Object.assign(s, { x: w.x, z: w.z, y: -6, orderY: -5, v: 3, thr: 2, hdg: 1 }); };
const until = (g, st, most = 300) => { for (let t = 0; t < most; t++) { if (g.port.st === st) return t; run(g, 1); } assert.fail(`never ${st}, still ${g.port.st}`); };
const hit = (g, s, z, angle) => { const c = Math.cos(s.hdg), n = Math.sin(s.hdg), x = Math.sin(angle) * 6.4; g.strike(s, 20, 'b', 'torpedo', 1, { x: s.x + x * c - z * n, y: s.y + Math.cos(angle) * 6.4, z: s.z + x * n + z * c }); };

test('the hatch that the crane fills stands open while it does, is the one that gets the missile, and shuts again', () => {
  for (const k of ['n', 'm']) {
    const { g, a } = start(), nuke = k === 'n', slots = nuke ? a.silos : a.hatches; if (nuke) a.icbms -= 2; else a.missiles -= 2; let left = 2; slots.forEach((q) => { if (q.k === k && left-- > 0) q.full = false; }); moorNow(g, a, { st: 'afloat' });
    const seen = new Set(); for (let t = 0; t < 600 && slots.some((q) => q.k === k && !q.full); t++) { const c = g.port.cargo[0]; if (c?.t > 1) { assert.equal(c.k, k); assert.ok(c.n >= 0 && !slots[c.n].full, 'an empty place'); if (c.t < P.load[k] * 0.85) assert.ok(nuke ? a.silos[c.n].open : a.ports.has(`c${c.n}`), 'open'); seen.add(c.n); } run(g, 0.1); }
    assert.equal(seen.size, 2); for (const n of seen) assert.ok(slots[n].full); run(g, 5); if (nuke) assert.ok(a.silos.every((q) => !q.open && q.v === 0)); else assert.ok(!a.ports?.size);
  }
});

test('every 8 km map has three places for ports far from each other, each of another kind, level under the dock and deep enough in front, the same each time; smaller maps have none', () => {
  for (const kind of Object.keys(LAYOUTS)) {
    terrain.use('large', kind); const list = sitesOf(terrain); assert.ok(list.length === 3, kind); assert.equal(new Set(list.map((q) => q.kind)).size, LAYOUTS[kind].port === 'modern' ? 1 : list.length); const again = buildTerrain('small'); again.use('large', kind); assert.deepEqual(sitesOf(again), list);
    for (const q of list) {
      assert.ok(list.every((o) => o === q || Math.hypot(o.x - q.x, o.z - q.z) > 2000), `${kind}: too near`); const H = (u, v) => { const p = toWorld(q, u, v); return terrain.heightAt(p.x, p.z); };
      for (let u = -100; u <= 100; u += 20) for (const v of [-20, 0, 20]) assert.ok(H(u, v) < P.dock.floor && H(u, v) > -25, `${kind} ${u} ${v} ${H(u, v)}`); for (let u = 140; u <= 320; u += 20) for (const v of [-90, 0, 90]) assert.ok(H(u, v) < -17, `${kind} basin ${u} ${v} ${H(u, v)}`); assert.ok(H(600, 0) < -50, kind);
      const [u, v] = toPort(q, ...Object.values(toWorld(q, 31, -7))); assert.ok(Math.abs(u - 31) < 1e-6 && Math.abs(v + 7) < 1e-6);
    }
  }
  terrain.use('small'); assert.equal(sitesOf(terrain).length, 0);
});
test('the ground of a port is the same whether its floor was worked out beforehand without ports or not, has no gaps where the fine net ends, and no building stands in a yard', () => {
  for (const kind of ['dropoff', 'trenches']) { terrain.use('large', kind); const bare = buildTerrain('small'), { data, fine, homes } = terrain;
  setWorks(null); bare.use('large', kind); const floor = structuredClone(bare.floor); assert.ok(bare.homes.length > homes.length); setWorks(works); const late = buildTerrain('small'); late.keep('large', kind, floor); late.use('large', kind);
  assert.deepEqual(late.data, data); assert.deepEqual(late.fine.tiles, fine.tiles); assert.deepEqual(late.homes, homes); late.use('small'); late.use('large', kind); assert.deepEqual(late.data, data, 'levelled once only');
  const { index, m } = fine, half = WORLD.half, wide = BLOCK * terrain.size, E = 1e-7;
  for (let b = 1; b < m; b++) for (let a = 1; a < m; a++) if (index[b * m + a] >= 0 || index[b * m + a - 1] >= 0 || index[(b - 1) * m + a] >= 0) for (let q = 1; q < 40; q++) for (const [x, z, dx, dz] of [[a * wide - half, b * wide - half + q * 7.3, 1, 0], [a * wide - half + q * 7.3, b * wide - half, 0, 1]]) {
    const gap = Math.abs(terrain.heightAt(x - dx * E, z - dz * E) - terrain.heightAt(x + dx * E, z + dz * E)); assert.ok(gap < 0.02, `a step of ${gap} at ${x}, ${z}`);
  }
  for (const h of homes) for (const [, x, z] of h.parts) for (const s of sitesOf(terrain)) { const [u, v] = toPort(s, x, z); assert.ok(u < -290 || u > 320 || Math.abs(v) > 150); }
  }
});
test('with several ports a boat asks at the nearest, two boats are looked after at once, and each hears of its own', () => {
  terrain.use('large', 'islands'); const g = new Game({ players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], terrain, random: seeded(3), ffa: true, loadout }), a = g.subs.get('a'), b = g.subs.get('b'); g.time = 1; assert.equal(g.ports.length, 3);
  const off = (s, p) => { const w = toWorld(p.at, P.wait + 60, 30); Object.assign(s, { x: w.x, z: w.z, y: -6, orderY: -5, v: 3, thr: 2, hdg: 1, hull: 60 }); }; off(a, g.ports[2]); off(b, g.ports[1]);
  for (const s of [a, b]) g.action(s.id, { a: 'port', do: 'ask', repair: true }); assert.equal(g.ports[2].who, 'a'); assert.equal(g.ports[1].who, 'b'); assert.equal(g.ports[0].who, null);
  for (let t = 0; t < 400 && !(g.ports[2].st === 'repair' && g.ports[1].st === 'repair'); t++) run(g, 1); const own = g.snapshotFor('a'), other = g.snapshotFor('b'); assert.equal(own.pd.i, 2); assert.equal(other.pd.i, 1); assert.deepEqual(own.po.map((q) => STATE[q.s]), ['open', 'repair', 'repair']); assert.ok(own.po[2].l < -13 && own.po[0].l === 0);
  const p = toWorld(g.ports[1].at, 102, 0), free = toWorld(g.ports[0].at, 102, 0); assert.ok(wall(g, p.x, -5, p.z), 'its gate is shut'); assert.ok(!wall(g, free.x, -5, free.z), 'that of the empty dock is open');
  const y = a.hull; g.hurt(a, 50, 'b', 'torpedo'); assert.equal(a.hull, y, 'nobody can harm it in there');
});
test('who may have the dock: near, shallow, slow, and one at a time', () => {
  const { g, a, b } = start(), ask = (s, m = {}) => { const was = g.port.who; g.events.length = 0; g.action(s.id, { a: 'port', do: 'ask', ...m }); return g.port.who !== was && g.port.who === s.id; };
  assert.equal(ask(a), false); before(g, a); a.y = -60; assert.equal(ask(a), false); before(g, a); a.v = 12; assert.equal(ask(a), false); before(g, a); assert.equal(ask(a), true); before(g, b, 150); assert.equal(ask(b), false); assert.equal(g.port.next, 'b');
  g.action('a', { a: 'port', do: 'leave' }); assert.equal(g.port.st, 'open'); assert.equal(a.berth, false); b.x += 9000; assert.equal(ask(a), false, 'the one who waited comes first'); run(g, P.first + 1); before(g, a); assert.equal(ask(a), true); g.action('b', { a: 'port', do: 'leave' }); assert.equal(g.port.st, 'lining');
});
test('afloat: it is filled up piece by piece, never above what it can carry, and a destroyed place stays empty', () => {
  const { g, a } = start(); a.missiles -= 5; a.hatches.filter((q) => q.k === 'm').slice(0, 5).forEach((q) => { q.full = false; }); a.icbms -= 2; let n = 2; a.silos.forEach((q) => { if (q.k === 'n' && n-- > 0) q.full = false; }); a.decoys = 0; a.racks[0] = 1; lose(g, a, ['c0', 'n0']); const kind = a.hatches[0].k, most = { ...loadout };
  before(g, a); g.action('a', { a: 'port', do: 'ask' }); const t = until(g, 'afloat'); assert.ok(t > 20 && t < 130, `${t} s to the quay`); assert.ok(Math.hypot(a.x - g.port.at.x, a.z - g.port.at.z) < 1); g.action('a', { a: 'rockets' }); assert.ok(!a.pod);
  const first = a.missiles; run(g, 32); assert.ok(a.missiles > first || a.icbms > 0); until(g, 'leaving', 400); assert.equal(a.decoys, 6); assert.equal(a.racks[0], 12); assert.equal(a.hatches[0].full, false); assert.equal(a.missiles, most.missile - (kind === 'm')); assert.equal(a.icbms, 2); assert.equal(a.silos[0].full, false); assert.ok(a.razed.has('c0') && a.razed.has('n0'));
  until(g, 'open'); assert.equal(a.berth, false); run(g, 5); assert.ok(a.alive && a.hull === 100, 'it gets away without touching anything');
});
test('the drained dock: water out, hull whole again step by step, destroyed things stay destroyed, water in, free', () => {
  const { g, a } = start(); before(g, a); hit(g, a, -31, 1.2); hit(g, a, 20, -1.1); run(g, 1); lose(g, a, ['s1']); for (const h of a.dmg.holes) Object.assign(h, { area: 0.3, left: 0 }); a.dmg.health.set('pumps', 0).set('helm', 40); a.dmg.water.cruise = 150; a.dmg.touched = true; const hurt = a.hull, places = yardWork(a).length; assert.ok(hurt < 70 && places >= 2);
  before(g, a); g.action('a', { a: 'port', do: 'ask', repair: true }); until(g, 'draining'); const y = a.y; until(g, 'inspect'); assert.equal(g.port.level, P.dock.floor); assert.ok(a.y < y - 0.8 && a.y > P.dock.floor + 6, `on the blocks at ${a.y}`); assert.ok(Math.abs(a.pitch) < 0.01 && Math.abs(a.roll) < 0.01); assert.ok(a.dmg.water.cruise < 1);
  until(g, 'repair'); let was = a.hull; const seen = []; for (let t = 0; g.port.st === 'repair' && t < 200; t++) { run(g, 1); assert.ok(a.hull >= was - 1e-9); was = a.hull; seen.push(a.scars.length); } assert.ok(seen.length >= 30 && seen.length <= 121, `${seen.length}`); assert.ok(new Set(seen).size >= 2, 'the places go one after the other');
  assert.equal(a.hull, 100); assert.deepEqual([a.scars, a.dents, a.dmg.holes], [[], [], []]); assert.ok(a.razed.has('s1')); assert.equal(a.dmg.health.get('pumps'), 0); assert.ok(!a.dmg.health.has('helm')); assert.ok(a.limit > 300, `${a.limit}`); until(g, 'open', 200); assert.equal(a.sea, 0); run(g, 5); assert.ok(a.alive && a.hull === 100);
});
test('leaving in a hurry from the drained dock: about half a minute, with what is done so far', () => {
  const { g, a } = start(); before(g, a); hit(g, a, -31, 1.2); a.dmg.holes.forEach((h) => { h.left = 0; h.area = 0.3; }); g.action('a', { a: 'port', do: 'ask', repair: true }); until(g, 'repair'); run(g, 15); const half = a.hull; assert.ok(half > 80 && half < 100); g.action('a', { a: 'port', do: 'leave' }); const t = until(g, 'leaving'); assert.ok(t >= 27 && t <= 31, `${t}`); assert.equal(a.hull, half);
});
test('a boat lost in the dock gives it free after a while, and walls and gate stop whatever runs into them', () => {
  const { g, a } = start(); before(g, a); g.action('a', { a: 'port', do: 'ask', repair: true }); hit(g, a, -31, 1.2); until(g, 'inspect');
  const inWall = (u, v, y = -5) => { const p = toWorld(g.port.at, u, v); return wall(g, p.x, y, p.z); }; assert.ok(inWall(102, 0) && inWall(0, 20) && inWall(-105, 0), 'shut and walled in'); assert.ok(!inWall(0, 0) && !inWall(0, P.dock.wide + P.dock.wall + 4) && !inWall(0, 20, 6) && !inWall(200, 0));
  g.hurt(a, 500, null, 'icbm', true); assert.ok(!a.alive); run(g, 1); assert.equal(g.port.st, 'clear'); assert.ok(g.port.level < -10); until(g, 'open', 90); assert.equal(g.port.level, 0); assert.ok(!inWall(102, 0), 'the gate is open again');
});
test('what is told of it is small, whole numbers and plain lists', () => {
  const { g, a, b } = start(); before(g, a); hit(g, a, -31, 1.2); g.action('a', { a: 'port', do: 'ask', repair: true }); until(g, 'repair'); run(g, 5); const own = g.snapshotFor('a'), other = g.snapshotFor('b'); assert.equal(STATE[own.po[0].s], 'repair'); assert.ok(own.pd.p > 0 && own.pd.y.length); assert.equal(other.pd, null); assert.deepEqual(other.po, own.po); assert.ok(JSON.stringify(own.pd).length < 300); assert.deepEqual(JSON.parse(JSON.stringify(own.pd)), own.pd); void b;
});

// A missile as the match has it in the air, that will come down there
const send = (g, o = {}) => { const q = g.port.at, from = toWorld(q, 3000, 400), m = { id: g.nextId++, owner: 'b', phase: 1, stage: o.big ? 1 : 3, sx: from.x, sz: from.z, x: from.x, y: 50, z: from.z, tx: q.x, tz: q.z, ty: o.big ? 0 : -10, t: 0, hdg: 0, pitch: 0, lock: null, ...o }; m.flight = planFlight(from.x, from.z, m.tx, m.tz, o.big ? 0 : 10, !!o.big); g.missiles.push(m); return m; };
const landed = (g, all, t = 60) => { let n = 0; const e0 = g.emit; g.emit = function emit(ev, to) { if (ev.e === 'boom' && ['missile', 'land', 'deck', 'nuclear'].includes(ev.k)) n++; return e0.call(this, ev, to); }; run(g, t); g.emit = e0; assert.ok(all.every((m) => m.dead), 'all of them have come to an end'); return n; };
const moored = (more) => { const k = start(more); moorNow(k.g, k.a, { st: 'repair', repair: true }); k.b.x += 2500; return k; };

test('a boat in the port can neither be hurt nor aimed at, by players or by the computer; once it leaves it can', () => {
  const { g, a, b } = moored(); run(g, 1); const y = a.hull; g.strike(a, 60, 'b', 'torpedo', 2, { x: a.x, y: a.y, z: a.z }); g.hurt(a, 500, 'b', 'icbm'); assert.ok(a.alive && a.hull >= y && a.dmg.holes.length === 0);
  g.reveal('b', 'a', 50); assert.equal(g.whoIs(b, 'a'), null); const seen = g.snapshotFor('b').c.find((c) => c.k === 'a'); assert.equal(seen.sl, 1); g.contact('b', 'a').level = 2; b.target = true; g.updateContacts(0.1); assert.equal(g.contact('b', 'a').level, 0); b.target = false;
  a.berth = false; assert.equal(g.whoIs(b, 'a'), 'a'); g.strike(a, 20, 'b', 'torpedo', 1, { x: a.x, y: a.y + 6, z: a.z }); assert.ok(a.hull < 100);
});
test('SAMs and CIWS stop nearly every missile, ABMs nearly every SLBM, and nobody is shot at for waiting', () => {
  let through = 0, fell = 0; const { g } = moored(); g.random = seeded(11); for (let i = 0; i < 40; i++) { through += landed(g, [send(g)], 30); g.port.arms.forEach((w) => { w.hp = 100; }); } assert.ok(through <= 2, `${through} of 40 missiles`);
  for (let i = 0; i < 40; i++) { fell += landed(g, [send(g, { big: true })], 40); g.port.arms.forEach((w) => { w.hp = 100; }); } assert.ok(fell <= 2, `${fell} of 40 SLBMs`); assert.equal(g.sams.length, 0);
  const far = send(g, { tx: g.port.at.x + 1800 }); run(g, 5); assert.ok(!g.shields.some((o) => o.target === far), 'what comes down elsewhere is not its business');
});
test('many at once get through more often, what they hit is destroyed for good, and then the port is open', () => {
  const { g, a } = moored(); g.random = seeded(5); const n = landed(g, Array.from({ length: 40 }, (_, i) => send(g, { tx: g.port.at.x + (i % 5) * 20 - 40, tz: g.port.at.z + (i % 7) * 12 - 36 })), 40); assert.ok(n >= 3 && n < 40, `${n} of 40 at once`); assert.equal(a.hull >= 0 && a.alive, true);
  const lost = []; g.emit({ e: 'boom', k: 'nuclear', x: g.port.at.x, y: 0, z: g.port.at.z }); assert.ok(g.port.arms.every((w) => w.hp === 0)); run(g, 60); assert.ok(g.port.arms.every((w) => w.hp === 0 && w.n === 0)); lost.push(landed(g, [send(g)], 30)); assert.deepEqual(lost, [1]); assert.ok(a.alive);
  assert.deepEqual(g.snapshotFor('b').po[0].a, [0, 0, 0, 0, 0, 0]);
});
test('a captain of the computer with a badly hurt boat, or nothing left to fire, goes to the dock by itself and comes back whole; one that is hunted does not', () => {
  for (const kind of Object.keys(LAYOUTS)) {
    terrain.use('large', kind); const g = new Game({ players: [{ id: 'a', name: 'A' }], targets: PRACTICE.targets.slice(0, 1), terrain, random: seeded(4), loadout }), bot = [...g.subs.values()].find((s) => s.target), a = g.subs.get('a'); g.time = 1; const w = [500, -500, 900, -900, 0].map((v) => toWorld(g.port.at, 1700, v)).find((p) => terrain.heightAt(p.x, p.z) < -50 && [0, 1, 2, 3, 4, 5, 6, 7].every((i) => terrain.heightAt(p.x + Math.sin(i * 0.785) * 250, p.z + Math.cos(i * 0.785) * 250) < -50)); assert.ok(w, `${kind}: no open water before the port`); Object.assign(bot, { x: w.x, z: w.z, y: -40, hull: 40 }); const f = toWorld(g.port.at, 2600, -2600); Object.assign(a, { x: f.x, z: f.z, y: -20, v: 0, thr: 1 }); a.alive = true;
    let asked = null, done = null; for (let t = 0; t < 900 && done === null; t++) { g.over = null; run(g, 1); a.hull = 100; Object.assign(a, { x: f.x, z: f.z }); if (asked === null && bot.berth) asked = t; if (asked !== null && !bot.berth) done = t; assert.ok(bot.alive, `${kind}: lost on the way at ${t} s`); }
    assert.ok(asked !== null && asked < 500, `${kind}: ${asked}`); assert.ok(done !== null && bot.hull > 95, `${kind}: ${done} ${bot.hull}`);
    bot.hull = 40; g.torpedoes.push({ id: 9999, owner: 'a', target: bot.id, x: bot.x + 300, y: bot.y, z: bot.z, hdg: 0, v: 0, age: 0, run: 0, pitch: 0, load: 0 }); bot.yardIn = 0; sail(g, bot, 0.1, () => assert.fail('asked')); assert.equal(bot.yard, null, 'not with a torpedo behind it');
  }
});
test('rounds on a map with a port last as long as the owner has said', async () => { const { MAPS } = await import('../src/sim/maps.js'); assert.equal(MAPS.large.world.minutes, 25); });
test('the page hears that the boat has left: nothing of the dock stays behind in what it is told', () => {
  const { g, a } = start(), look = receiver(g, 'a'); before(g, a); assert.ok(!look().pd); g.action('a', { a: 'port', do: 'ask' }); run(g, 0.2); assert.ok(look().pd); g.action('a', { a: 'port', do: 'leave' }); run(g, 0.2); assert.ok(!look().pd);
});
test('a layout that asks for it has the modern base at all its ports; its hall lets boats pass, and no building stands on or over the defences', () => {
  LAYOUTS.trial = { ...LAYOUTS.classic, port: 'modern' }; try { assert.deepEqual(sitesOf({ map: 'large', layout: 'trial' }).map((q) => q.kind), [3, 3, 3]); } finally { delete LAYOUTS.trial; } assert.ok(sitesOf({ map: 'large', layout: 'classic' }).every((q) => q.kind < 3));
  const k = { stone: kit(), main: kit(), small: kit(), fine: kit(), lamps: [], pools: [] }, T = P.dock.top; buildHall(k); buildQuays(k); buildBase(k, () => {}); const stands = P.arms.stand.map(([kind, u, v]) => [kind, v, -u]); let near = 0;
  for (const n of ['stone', 'main', 'small', 'fine']) for (let i = 0, l = k[n].pos; i < l.length; i += 3) { const x = l[i], y = l[i + 1], z = l[i + 2]; assert.ok(Number.isFinite(x + y + z), n); if (y > T + 0.3) for (const [kind, sx, sz] of stands) if (Math.hypot(x - sx, z - sz) < 2.4) assert.fail(`${n} at ${[x, y, z].map(Math.round)} stands on the ${kind}`); if (z < HALL.z[0] + 2 && Math.abs(x) < 19 && y > T && y < T + 20) near++; }
  assert.equal(near, 0);
});
