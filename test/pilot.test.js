// A player at the stick of their helicopter
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Slimmer, Filler } from '../src/net/slim.js';
import { Room } from '../src/sim/room.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { HELI, PILOT, WORLD, SUB } from '../src/sim/constants.js';

const flat = { heightAt: () => -300, lineBlocked: () => false, hit: () => null };
const seeded = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function set({ seed = 5, y = -12, terrain = flat, call = true, more = {} } = {}) {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain, random: seeded(seed), ...more }); g.time = 0;
  const a = g.subs.get('a'), b = g.subs.get('b'), stick = { f: 0, s: 0, u: 0, h: 0 }; Object.assign(a, { x: 0, z: 0, y, orderY: y, thr: 1, v: 0 }); Object.assign(b, { x: 2300, z: 2000, y: -200, orderY: -200, thr: 1, v: 0 });
  const o = { g, a, b, stick, seen: [], hold: true, heli: () => g.aircraft.find((q) => q.owner === 'a' && q.kind === 'heli'), me: () => g.snapshotFor('a').me,
    run(s, f) { for (let i = 0; i < s * 30; i++) { f?.(); a.y = a.orderY = o.y ?? y; g.over = null; if (o.hold) g.input('a', { thr: 1, rud: 0, dive: 0, fly: stick }); g.tick(1 / 30); o.seen.push(...g.takeEvents().map((e) => ({ ...e.ev, to: e.to }))); } return o.heli(); },
    fly() { g.action('a', { a: 'fly', on: true }); return o.heli(); }, has: (e) => o.seen.some((q) => q.e === e) };
  if (call) { g.action('a', { a: 'heli', x: 300, z: 0 }); const q = o.heli(); Object.assign(q, { x: 300, z: 0, y: 30, v: 0, state: 'move' }); }
  return o;
}

test('it can be flown with the boat at periscope depth, on the surface or through a buoy, and not without a link', () => {
  for (const y of [-SUB.surfaceDepth, -12, -SUB.periscopeDepth + 1]) { const o = set({ y }); o.fly(); o.run(0.2); assert.equal(o.heli().state, 'fly', `${y}`); assert.equal(o.me().fy, o.heli().id); assert.ok(o.has('flyOn')); }
  const o = set(); o.y = -100; o.run(0.1); o.fly(); assert.ok(!o.heli().pilot); o.g.action('a', { a: 'buoy' }); o.run(25); assert.equal(o.me().lk, 1); o.heli().state = 'move'; o.fly(); o.run(1); assert.equal(o.heli().state, 'fly');
  const none = set({ call: false }); none.fly(); assert.equal(none.g.aircraft.length, 0, 'a submarine calls it first');
});
test('the stick moves it: ahead, astern, aside, up, down, round, and it hovers when let go', () => {
  const o = set(), q = o.fly(), s = o.stick; s.f = 1; o.run(8); assert.ok(q.z < -350, `${q.z}`); assert.ok(q.v > 70 && q.v < 79); assert.ok(q.pitch < -0.05);
  s.f = 0; o.run(8); assert.ok(Math.abs(q.v) < 1); const at = { ...q }; o.run(5); assert.ok(Math.hypot(q.x - at.x, q.z - at.z) < 2 && Math.abs(q.y - at.y) < 0.5, 'it stays where it is');
  s.s = 1; o.run(5); assert.ok(q.x > at.x + 80); assert.ok(q.roll > 0.05); s.s = 0; o.run(5); s.f = -1; const z = q.z; o.run(5); assert.ok(q.z > z + 50); s.f = 0;
  s.u = 1; o.run(30); assert.ok(Math.abs(q.y - PILOT.ceiling) < 2, `${q.y}`); s.u = -1; o.run(30); assert.ok(Math.abs(q.y - PILOT.floor) < 1.5, `${q.y}`); s.u = 0; s.h = 2; o.run(4); assert.ok(Math.abs(q.hdg - 2) < 0.05);
  s.f = 1; s.h = 0.3; o.run(40, () => { q.left = 60; }); assert.ok(Math.hypot(q.x, q.z) < WORLD.hardRadius + 80); assert.ok(q.pitch > -0.31 && Math.abs(q.roll) < 0.51);
});
test('it never flies into land', () => {
  const T = buildTerrain(), o = set({ terrain: T, seed: 2 }), q = o.fly(), R = seeded(9); q.x = 0; q.z = 0; q.y = Math.max(30, T.heightAt(0, 0) + 30); let low = Infinity, over = 0;
  for (let k = 0; k < 90; k++) { Object.assign(o.stick, { f: R() < 0.85 ? 1 : -1, s: Math.sign(R() - 0.5), u: -1, h: k % 6 ? o.stick.h : Math.atan2(-q.x, q.z) + (R() - 0.5) * 2 }); o.run(3, () => { q.left = 60; const h = T.heightAt(q.x, q.z); low = Math.min(low, q.y - Math.max(0, h)); if (h > 5) over++; }); }
  assert.ok(low > 2.5, `${low}`); assert.ok(over > 100, `over land for ${over} steps`);
});
test('the sonar goes down only when it hovers low, holds it there, and finds a boat again and again', () => {
  const o = set(), q = o.fly(), s = o.stick; Object.assign(o.b, { x: 450, z: 0, y: -60, orderY: -60 }); s.f = 1; o.run(5); o.g.action('a', { a: 'flyDip' }); assert.ok(!q.pilot.dip, 'too fast');
  s.f = 0; o.run(6); q.x = 300; q.z = 0; q.y = 90; o.g.action('a', { a: 'flyDip' }); assert.ok(!q.pilot.dip, 'too high'); q.y = 30; o.g.action('a', { a: 'flyDip' }); assert.ok(q.pilot.dip); s.f = 1; o.run(12); assert.equal(q.cable, 1); assert.equal(o.me().fd, 2); assert.ok(Math.hypot(q.x - 300, q.z) < 15);
  assert.ok(o.seen.filter((e) => e.e === 'dipPing').length >= 4); assert.ok(o.seen.some((e) => e.e === 'dipFound' && e.to.has('b'))); assert.equal(o.g.contact('a', 'b').level, 2);
  o.g.action('a', { a: 'flyDip' }); o.run(4); assert.equal(q.cable, 0); assert.ok(q.v > 20, 'and off it goes');
});
test('torpedoes drop where they are aimed, two of them, two seconds apart', () => {
  const o = set(), q = o.fly(); o.run(1); const drop = (m) => o.g.action('a', { a: 'flyDrop', ...m }); drop({}); drop({ x: NaN, z: 1 }); assert.equal(q.fish, 2);
  drop({ x: 500, z: 0 }); drop({ x: 500, z: 0 }); assert.equal(q.fish, 1, 'not both at once'); o.run(2.2); drop({ x: 9e9, z: 0 }); assert.equal(q.fish, 0); assert.ok(Math.hypot(q.hit.x - q.x, q.hit.z - q.z) < PILOT.drop.far + 20); o.run(3); drop({ x: 500, z: 0 }); assert.equal(q.fish, 0);
  o.run(6); assert.equal(o.seen.filter((e) => e.e === 'warDrop').length, 2); let hits = 0;
  for (let k = 0; k < 6; k++) { const p = set({ seed: 40 + k }), h = p.fly(); Object.assign(p.b, { x: 480, z: 0, y: -60, orderY: -60, thr: 2, v: 6 }); p.g.reveal('a', 'b', 30); p.run(0.2); p.g.action('a', { a: 'flyDrop', x: 480, z: 0, lock: 'b' }); assert.equal(h.found, 'b'); p.run(45); hits += p.seen.some((e) => e.e === 'hit' && e.id === 'b') || p.b.hull < 100; } assert.ok(hits >= 3, `${hits}`);
});
test('Hellfires need a target it sees in front of it, and it does not fire them by itself', () => {
  const o = set(), q = o.fly(), s = o.stick, dart = (lock) => o.g.action('a', { a: 'flyDart', lock }); Object.assign(o.b, { x: 300, z: -600, y: -2, orderY: -2 }); const up = () => { o.b.y = o.b.orderY = -2; };
  o.run(10, up); assert.equal(q.darts, 2, 'the player decides'); assert.equal(o.g.contact('a', 'b').level, 2, 'seen from the helicopter'); s.h = Math.PI; o.run(4, up); dart('b'); assert.equal(q.darts, 2, 'behind it'); dart(undefined); dart({}); dart('nobody'); dart('a'); assert.equal(q.darts, 2);
  s.h = 0; o.run(4, up); dart('b'); assert.equal(q.darts, 1); dart('b'); assert.equal(q.darts, 1, 'reloading'); o.run(8, up); assert.ok(o.b.hull < 100);
});
test('without a link, without time or without a player its crew takes over from where it is', () => {
  const cut = set(), q = cut.fly(); cut.stick.f = 1; cut.run(5); cut.y = -100; cut.run(1); assert.ok(q.pilot, 'a moment without it does nothing'); cut.run(1); assert.ok(!q.pilot); assert.equal(cut.seen.find((e) => e.e === 'flyOff').why, 'link'); assert.equal(cut.me().fy, undefined); assert.ok(Math.hypot(q.cx - q.x, q.cz - q.z) < 90); cut.run(12); assert.ok(cut.has('dipPing') || q.state === 'dip', 'it hunts there');
  const late = set(), r = late.fly(); r.left = 1; late.run(2); assert.equal(late.seen.find((e) => e.e === 'flyOff').why, 'time'); assert.equal(r.state, 'go');
  const gone = set(), t = gone.fly(); gone.run(1); gone.hold = false; gone.g.input('a', { thr: 1, rud: 0, dive: 0 }); gone.run(PILOT.idle + 0.3); assert.ok(!t.pilot); assert.equal(gone.seen.find((e) => e.e === 'flyOff').why, 'idle');
  const back = set(), u = back.fly(); back.run(1); back.g.action('a', { a: 'fly', on: false }); assert.ok(!u.pilot); assert.ok(!back.has('flyOff')); back.g.action('a', { a: 'fly', on: true }); assert.ok(u.pilot, 'and back again'); back.g.action('a', { a: 'heli', x: -400, z: 100 }); assert.ok(!u.pilot); assert.equal(u.cx, -400);
  const dead = set(), v = dead.fly(); dead.run(1); dead.a.alive = false; dead.run(0.2); assert.ok(!v.pilot); assert.equal(v.state, 'go');
});
test('nobody else can fly it, and its owner cannot fly two', () => {
  const o = set(), q = o.fly(); o.g.action('b', { a: 'fly', on: true }); o.g.action('b', { a: 'fly', on: false }); o.g.action('b', { a: 'flyDrop', x: 0, z: 0 }); o.g.input('b', { fly: { f: 1, s: 1, u: 1, h: 1 } }); assert.equal(q.pilot.f, 0); assert.equal(q.fish, 2); assert.equal(o.g.snapshotFor('b').me.fy, undefined);
  for (const bad of [null, 5, 'x', [], { f: 'a', s: {}, u: Infinity, h: NaN }, { f: 1e9, h: 1e9 }]) { o.g.input('a', { thr: 1, fly: bad }); o.g.tick(1 / 30); assert.ok(Number.isFinite(q.x + q.y + q.z + q.hdg + q.v + q.pitch + q.roll)); assert.ok(Math.abs(q.pilot.f) <= 1); }
});
test('shot down, the player is back on the boat', () => {
  const o = set(), q = o.fly(); o.run(1); o.g.nuclear({ x: q.x, y: 0, z: q.z, owner: 'b' }, -300); assert.equal(q.state, 'fall'); assert.ok(!q.pilot); o.run(6); assert.equal(o.g.aircraft.length, 0);
});
test('from the helicopter ships and boats near it show, and what is deep does not', () => {
  const o = set({ more: { traffic: true } }), q = o.fly(); o.y = -19; Object.assign(o.b, { x: 2300, z: 0, y: -60, orderY: -60 }); q.x = 1900; q.z = 0; o.run(3); assert.ok(!o.g.snapshotFor('a').c.some((c) => c.k === 'b'), 'under water'); const up = () => { o.b.y = o.b.orderY = -2; q.left = 60; }; o.run(3, up); assert.ok(o.g.snapshotFor('a').c.some((c) => c.k === 'b' && c.l === 2));
});
test('what is sent stays small, and somebody who joins again gets all of it', () => {
  const o = set(), pack = new Slimmer(), fill = new Filler(); o.fly(); o.stick.f = 1; let most = 0; for (let i = 0; i < 60; i++) { o.stick.h = i / 30; o.run(0.05); const s = o.g.snapshotFor('a'), m = pack.pack(s), got = fill.fill(structuredClone(m)); if (i > 2) most = Math.max(most, JSON.stringify(m).length); assert.equal(got.me.fy, s.me.fy); assert.deepEqual(got.ac, s.ac); } assert.ok(most < 900, `${most}`);
  assert.equal(new Filler().fill(new Slimmer().pack(o.g.snapshotFor('a'))).me.fy, o.heli().id);
});
test('two players over the wire: both see it flown, and one who drops out and comes back has it again only after asking', () => {
  const conn = () => ({ open: true, busy: false, filler: new Filler(), send(m) { m = JSON.parse(JSON.stringify(m)); (this.got ??= []).push(m); if (m.t === 's') this.state = this.filler.fill(m); }, close() {} }), room = new Room('TEST', () => {}), host = conn(), guest = conn();
  room.add(host, 'A'); room.add(guest, 'B'); const h = host.player, p = guest.player; room.handle(p, { t: 'ready', on: true, rev: room.rev }); room.handle(h, { t: 'start' }); clearInterval(room.timer); room.timer = 1; let c = guest, stick = { f: 0, s: 0, u: 0, h: 1 }, hold = true;
  const g = () => room.game, me = () => g().subs.get(p.id), run = (s) => { for (let i = 0; i < s * 30; i++) { me().y = me().orderY = -12; me().hull = g().subs.get(h.id).hull = 100; if (hold && i % 2) room.handle(p, { t: 'in', thr: 1, rud: 0, dive: 0, fly: stick }); room.step(1 / 30); if (i % 2) room.sendSnapshots(); } };
  while (g().time < 1) run(1); room.handle(p, { t: 'act', a: 'heli', x: me().x + 100, z: me().z }); const q = g().aircraft.find((o) => o.owner === p.id); Object.assign(q, { x: me().x + 40, z: me().z, y: 60, state: 'move' }); Object.assign(g().subs.get(h.id), { x: me().x + 500, z: me().z, y: -4, orderY: -4 });
  room.handle(h, { t: 'act', a: 'fly', on: true }); room.handle(h, { t: 'act', a: 'flyDip' }); assert.ok(!q.pilot, 'nobody can take another player\'s'); room.handle(p, { t: 'act', a: 'fly', on: true }); stick.u = 1; run(3);
  assert.equal(guest.state.me.fy, q.id); assert.ok(!host.state.me.fy); assert.deepEqual(guest.state, JSON.parse(JSON.stringify(g().snapshotFor(p.id)))); assert.ok(q.y > 80);
  torpedo(g(), me(), h.id, 280); run(1); const told = (k) => k.got.some((m) => JSON.stringify(m).includes('crewDecoy')); assert.ok(g().decoys.some((d) => d.owner === p.id) && told(guest) && !told(host), 'the boat of a guest drops a decoy too, and only the guest is told'); g().torpedoes.length = 0;
  { // an anti-missile missile as well, with the setting of the guest off, and it stays off
    const n = me().antis; coming(g(), h.id, me()); run(6); const heard = (k) => k.got.some((m) => JSON.stringify(m).includes('crewAnti')); assert.ok(me().antis < n && heard(guest) && !heard(host), 'the boat of a guest shoots at a missile, and only the guest is told'); assert.ok(!me().auto); g().missiles.length = 0; }
  hold = false; room.disconnected(p, guest); clearTimeout(p.dropTimer); run(4); assert.ok(!q.pilot && q.state !== 'fly', 'the crew flies on');
  c = conn(); assert.equal(room.add(c, 'B', p.token), null); run(1); assert.ok(!c.state.me.fy); assert.ok(c.state.ac.some((o) => o.i === q.id && o.o)); hold = true; room.handle(p, { t: 'act', a: 'fly', on: true }); run(1); assert.equal(c.state.me.fy, q.id);
  room.stop(); for (const o of room.players) clearTimeout(o.dropTimer);
});
test('it never flies through the masts of a destroyer or a cargo ship, and gets over them by itself', () => {
  for (const war of [true, false]) for (const h of [0, 0.3, 1.57]) {
    const o = set({ more: { traffic: true, war } }), { g } = o, s = g.traffic.find((q) => q.kind === 'ship' && !!q.war === war), q = o.fly(); g.traffic = [s]; Object.assign(s, { x: 0, z: 0, hdg: 0, v: 0, course: 0 });
    Object.assign(q, { x: -Math.sin(h) * 260, z: Math.cos(h) * 260, y: 12, hdg: h, v: 0 }); Object.assign(o.a, { x: 600, z: 600 }); Object.assign(o.stick, { f: 1, h }); let bad = 0, over = 0;
    o.run(25, () => { Object.assign(s, { x: 0, z: 0, hdg: 0, v: 0, hull: 100 }); q.left = 60; if (Math.abs(q.z) < 60 && Math.abs(q.x) < 9) { over++; if (q.y < 43) bad++; } });
    assert.equal(bad, 0, `${war} ${h}`); assert.ok(over > 0, 'over it'); assert.ok(Math.hypot(q.x, q.z) > 200, 'and away');
  }
});
// A torpedo on its way to `s` from `far` metres off
const torpedo = (g, s, own, far = 600, more = {}) => { const t = { id: g.nextId++, owner: own, x: s.x + far, y: s.y - 10, z: s.z, hdg: -Math.PI / 2, pitch: 0, v: 52, age: 5, run: 400, cmd: -Math.PI / 2, depthY: s.y, lock: s.id, mine: null, ship: null, spot: 0, to: null, slope: null, target: s.id, decoy: null, fooledBy: new Set(), ...more }; g.torpedoes.push(t); return t; };
test('while its captain flies, the boat drops decoys by itself at a torpedo that homes on it', () => {
  const own = (o) => o.g.decoys.filter((d) => d.owner === 'a').length;
  { const o = set(), left = o.a.decoys; o.fly(); o.run(0.2); const t = torpedo(o.g, o.a, 'b'); let at = null; o.run(8, () => { if (at === null && own(o)) at = Math.hypot(t.x - o.a.x, t.z - o.a.z); }); assert.ok(at > 200 && at < PILOT.decoy + 5, `${at}`);
    const e = o.seen.filter((q) => q.e === 'crewDecoy'); assert.ok(e.length >= 1); assert.deepEqual([...e[0].to], ['a']); assert.equal(o.a.decoys, left - e.length); assert.equal(o.a.decoyUp < 2, true); }
  { const o = set(); o.run(0.2); torpedo(o.g, o.a, 'b'); o.run(8); assert.equal(own(o), 0, 'not while the player is in the boat'); assert.ok(!o.has('crewDecoy')); }
  { const o = set(); o.fly(); o.run(0.2); o.g.action('a', { a: 'fly', on: false }); torpedo(o.g, o.a, 'b'); o.run(8); assert.equal(own(o), 0, 'nor once they are back'); }
});
test('it wastes none: not from far off, not behind rock, not on a torpedo after someone else, and one at a time', () => {
  const still = (o, t, s, f) => o.run(s, () => { Object.assign(t, { x: t.sx ??= t.x, z: t.sz ??= t.z, y: -20, target: t.keep ?? 'a', age: 5 }); f?.(); });
  { const o = set(); o.fly(); o.run(0.2); still(o, torpedo(o.g, o.a, 'b', PILOT.decoy + 60), 3); assert.ok(!o.has('crewDecoy'), 'far off'); }
  { const o = set({ terrain: { ...flat, lineBlocked: (x, y, z, X, Y) => y < 0 && Y < 0 } }); o.fly(); o.run(0.2); assert.ok(o.heli().pilot); still(o, torpedo(o.g, o.a, 'b', 250), 3); assert.ok(!o.has('crewDecoy'), 'behind rock'); }
  { const o = set(); o.fly(); o.run(0.2); still(o, torpedo(o.g, o.a, 'a', 250, { keep: 'b' }), 3); assert.ok(!o.has('crewDecoy'), 'after someone else'); }
  // It lets one go by and keeps coming: another follows, as soon as the tubes allow. One that has not had its chance is waited for
  { const o = set(); o.fly(); o.run(0.2); const t = torpedo(o.g, o.a, 'b', 250); const n = () => o.seen.filter((q) => q.e === 'crewDecoy').length, all = (yes) => { for (const d of o.g.decoys) if (yes) t.fooledBy.add(d.id); else t.fooledBy.delete(d.id); };
    let mode = false; const run = (s) => { for (let i = 0; i < s * 30; i++) { all(mode); Object.assign(t, { x: 250, z: 0, y: -22, target: 'a', decoy: null, dead: false, hdg: Math.PI / 2 }); o.run(1 / 30); } };
    o.g.random = () => 0.999; run(0.2); assert.equal(n(), 1); mode = true; run(2); assert.equal(n(), 1, 'the next is not ready'); run(2); assert.equal(n(), 2); const c = o.a.decoys; o.a.decoys = 0; o.a.decoyLoad = 0; o.a.decoyCd = 0; o.a.decoyUp = 2; run(1); assert.equal(n(), 2, 'none left'); o.a.decoys = c; }
});
// A cruise missile that `by` fires at `s`, about to come down on it
const coming = (g, by, s) => { const b = g.subs.get(by), was = { ...b }; Object.assign(b, { x: s.x + 2400, z: s.z, y: -20, orderY: -20, missileCd: 0 }); const n = g.missiles.length; g.action(by, { a: 'missile', x: s.x, z: s.z, depth: 12, lock: s.id }); Object.assign(b, { x: was.x, z: was.z, y: was.y, orderY: was.orderY }); assert.equal(g.missiles.length, n + 1); return g.missiles.at(-1); };
test('while its captain flies, the boat shoots at missiles that come for it, whatever the setting, and the setting stays', () => {
  const shots = (o) => o.seen.filter((q) => q.e === 'crewAnti');
  for (const auto of [false, true]) { const o = set(); o.g.input('a', { auto }); o.fly(); o.run(0.2); const n = o.a.antis; coming(o.g, 'b', o.a); o.run(25); assert.ok(shots(o).length >= 1, `setting ${auto}`); assert.deepEqual([...shots(o)[0].to], ['a']); assert.equal(o.a.antis, n - shots(o).length); assert.equal(o.a.auto, auto); }
  { const o = set(); o.g.input('a', { auto: false }); o.run(0.2); const n = o.a.antis; coming(o.g, 'b', o.a); o.run(25); assert.equal(o.a.antis, n, 'off: not while the player is in the boat'); }
  { const o = set(); o.g.input('a', { auto: false }); o.fly(); o.run(0.2); o.g.action('a', { a: 'fly', on: false }); const n = o.a.antis; coming(o.g, 'b', o.a); o.run(25); assert.equal(o.a.antis, n, 'off again once they are back'); }
  { const o = set(); o.g.input('a', { auto: true }); o.fly(); o.run(0.2); o.g.action('a', { a: 'fly', on: false }); const n = o.a.antis; coming(o.g, 'b', o.a); o.run(25); assert.ok(o.a.antis < n, 'on stays on'); assert.equal(shots(o).length, 0, 'but that is no news'); }
});
