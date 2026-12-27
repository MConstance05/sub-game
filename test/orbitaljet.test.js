// The orbital ship and aircraft: missiles from jets put its light out, a radar plane shows its next scan, and how high a jet can climb
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { ORBITAL, JET } from '../src/sim/constants.js';
import { Slimmer, Filler } from '../src/net/slim.js';
import { Interpolator } from '../src/net/interp.js';
import { enginePower, dropAt } from '../src/sim/jetaim.js';
import { steer } from '../src/sim/jet.js';
import { blindShip, eyeOf, sheetsAt } from '../src/sim/orbital.js';

const DT = 1 / 30, terrain = buildTerrain(7), seeded = (n) => () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296; };
function set({ seed = 5, load = null, orbital = true } = {}) {
  const g = new Game({ players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], terrain, random: seeded(seed), orbital }), seen = []; g.time = 0; const emit = g.emit.bind(g); g.emit = (e, to) => { seen.push({ t: g.time, ...e }); emit(e, to); };
  const o = { g, seen, stick: null, still: false, ship: g.orbital, has: (e) => seen.filter((q) => q.e === e),
    hold() { for (const [id, x, y] of [['a', 0, -10], ['b', -2200, -260]]) Object.assign(g.subs.get(id), { x, z: 900, y, orderY: y, v: 0, thr: 1, hull: 100, flood: 0 }); g.over = null; if (o.still && o.ship) Object.assign(o.ship, { x: 300, z: 200, vx: 0, vz: 0, goal: { x: 300, z: 200 } }); if (o.stick) g.input('a', { thr: 1, rud: 0, dive: 0, fly: o.stick }); },
    run(s, each) { for (let i = 0; i < s * 30; i++) { o.hold(); if (each?.() === false) return; g.tick(DT); } } }; o.hold();
  if (load) { g.action('a', { a: 'jet', load, x: 0, z: 0 }); o.jet = g.aircraft.find((q) => q.kind === 'jet'); }
  return o;
}
// A player's jet under the ship with its nose at the lamps
function under(o, y = 1200) { o.still = true; o.hold(); const e = eyeOf(o.ship), q = Object.assign(o.jet, { x: e.x, z: e.z + 600, y, hdg: 0, v: 200, state: 'on' }); q.pitch = Math.atan2(e.y - y, 600); o.g.action('a', { a: 'jetFly', on: true }); o.stick = { f: 0, s: 0, u: 0, h: 0, p: 1.2, g: 0 }; q.hdg = Math.atan2(e.x - q.x, q.z - e.z); return q; }

test('a hit stops its scanning for 45 seconds, and it scans again after', () => {
  const o = set(); o.run(200, () => !o.ship.pass); assert.ok(o.ship.pass, 'it scans'); assert.ok(blindShip(o.g, 'a', 'jet')); assert.equal(o.ship.pass, null, 'the light goes out at once'); const t = o.g.time;
  o.run(ORBITAL.blind - 0.2, () => { assert.equal(o.ship.pass, null); }); assert.ok(o.ship.blind); assert.equal(o.has('orbitBack').length, 0); assert.ok(!o.ship.wreck, 'it stays up');
  o.run(20, () => !o.ship.pass); assert.ok(o.ship.pass, 'it scans again'); assert.ok(o.ship.pass.at >= t + ORBITAL.blind); assert.equal(o.has('orbitBack').length, 1);
});
test('a second hit starts the 45 seconds again and does not add to them', () => {
  const o = set(); o.run(20); blindShip(o.g, 'a', 'jet'); o.run(10); const t = o.g.time; blindShip(o.g, 'b', 'hyper'); assert.ok(Math.abs(o.ship.blind.to - t - ORBITAL.blind) < 0.01); o.run(ORBITAL.blind + 1); assert.equal(o.ship.blind, null); assert.equal(o.has('orbitBack').length, 1);
});
test('there is nothing to put out in a match without the ship', () => { const o = set({ orbital: false }); assert.equal(blindShip(o.g, 'a', 'jet'), false); });
test('a missile it has already sent for somebody still comes down', () => {
  const o = set(); o.ship.shot = { x: 0, z: 0, at: o.g.time, sx: 0, sz: 0 }; const m = o.ship.shot; blindShip(o.g, 'a', 'jet'); assert.equal(o.ship.shot, m);
});
test('its next scan is known 10 seconds before, to those with a radar plane only, and is the one that comes', () => {
  const o = set(); let told = null, checked = 0; o.run(1); o.g.action('a', { a: 'awacs' }); const plane = o.g.aircraft.find((q) => q.kind === 'plane'); assert.ok(plane); plane.state = 'on';
  o.run(90, () => {
    const a = o.g.snapshotFor('a').ob, b = o.g.snapshotFor('b').ob; assert.equal(b?.nx, undefined, 'nobody else is told');
    if (a?.nx && told?.n !== a.nx.n) { told = { ...a.nx, early: a.nx.at - o.g.time }; } else if (told && a?.pass?.n === told.n && !told.done) { told.done = true; checked++; assert.ok(told.early > ORBITAL.lead - 0.2 || checked === 1, `${told.early}`); const s = o.g.time + 1; assert.deepEqual(sheetsAt({ ...told, at: 0 }, s - a.pass.at), sheetsAt({ ...a.pass, at: 0 }, s - a.pass.at)); assert.ok(Math.abs(told.at - a.pass.at) < 0.1); }
  }); assert.ok(checked >= 2, `${checked} scans`);
});
test('without a link the radar plane shows nothing', () => {
  const o = set(); o.run(1); o.g.action('a', { a: 'awacs' }); o.g.aircraft[0].state = 'on'; o.run(100, () => !o.ship.ahead); assert.ok(o.g.snapshotFor('a').ob.nx); o.g.subs.get('a').y = -200; assert.equal(o.g.snapshotFor('a').ob.nx, undefined);
});
test('a radar missile from a jet reaches the ship, and about 60% are shot down', () => {
  let hits = 0, saved = 0; for (let seed = 1; seed <= 50; seed++) { const o = set({ seed: seed * 977, load: 'air' }), q = under(o); o.run(0.1); const n = q.main; o.g.action('a', { a: 'jetFire', w: 'main', lock: 'ob' }); o.run(7, () => o.g.jetShots.length || o.g.time < 1.5); assert.equal(q.main, n - 1); hits += o.has('orbitBlind').length; saved += o.has('orbitSaved').length; assert.ok(!o.ship.wreck); }
  assert.equal(hits + saved, 50); assert.ok(saved > 20 && saved < 40, `${saved} of 50 shot down`);
});
test('from too far away, or pointed elsewhere, it does not go', () => {
  const o = set({ load: 'air' }), q = under(o, 300); q.z += 900; const n = q.main; o.g.action('a', { a: 'jetFire', w: 'main', lock: 'ob' }); o.run(1); assert.equal(q.main, n); assert.ok(o.has('jetNo').some((e) => e.w === 'sky'));
  const p = set({ load: 'air' }), k = under(p); k.pitch = -0.3; p.g.action('a', { a: 'jetFire', w: 'main', lock: 'ob' }); p.run(1); assert.equal(p.has('jetFired').length, 0);
});
test('a hypersonic goes up to the ship from anywhere, stops its scanning, never brings it down, and is seldom stopped', () => {
  let hits = 0, saved = 0; for (let seed = 1; seed <= 60; seed++) { const o = set({ seed: seed * 977 }), s = o.g.subs.get('a'), n = s.hypers; o.still = seed % 2 === 0; o.run(0.1); o.g.action('a', { a: 'hyper', ship: true }); assert.equal(s.hypers, n - 1); let last = null; o.run(12, () => { const m = o.g.missiles[0]; if (m && m.phase === 1) last = { x: m.x, y: m.y, z: m.z, e: eyeOf(o.ship) }; }); hits += o.has('orbitBlind').length; saved += o.has('orbitSaved').length; assert.ok(!o.ship.wreck); assert.equal(o.g.missiles.length, 0);
    if (o.has('orbitBlind').length) { assert.equal(o.has('orbitBlind')[0].k, 'hyper'); assert.ok(o.has('orbitBlind')[0].t < 9, 'there in a few seconds'); assert.ok(Math.hypot(last.x - last.e.x, last.y - last.e.y, last.z - last.e.z) < 70, 'it meets the lamps'); } }
  assert.equal(hits + saved, 60); assert.ok(saved >= 1 && saved <= 14, `${saved} of 60 stopped`);
});
test('a hypersonic at the ship: not without the ship or below launch depth, from a plan too, and nobody under it is warned', () => {
  const o = set({ orbital: false }), n = o.g.subs.get('a').hypers; o.run(0.1); o.g.action('a', { a: 'hyper', ship: true }); assert.equal(o.g.subs.get('a').hypers, n);
  const p = set(); p.still = true; p.run(0.1); p.g.action('a', { a: 'plan', shots: [{ k: 'h', ship: true, i: 0 }, { k: 'm', ship: true, i: 1 }] }); const b = p.g.subs.get('b'); let warned = 0, seen = 0; p.run(12, () => { const e = eyeOf(p.ship); Object.assign(b, { x: e.x, z: e.z, y: -10, orderY: -10 }); for (const m of p.g.snapshotFor('b').ml) if (m.hy) { seen++; if (m.in !== undefined) warned++; } });
  assert.ok(seen > 0); assert.equal(warned, 0); assert.equal(p.has('orbitBlind').length + p.has('orbitSaved').length, 1); assert.equal(p.has('missile').length, 1);
});
test('left alone the jet climbs to the ship, fires, keeps two for aircraft and comes down again', () => {
  const o = set({ load: 'air' }); o.still = true; let top = 0; o.run(160, () => { const q = o.jet; if (!q.dead) top = Math.max(top, q.y); }); const n = o.has('jetFired').length; assert.ok(n >= 1 && n <= 2, `${n} fired`); assert.ok(top > 800 && top < JET.ceiling + 90, `${top}`); assert.ok(o.jet.main >= 2); assert.ok(o.jet.y < 700, `back down at ${o.jet.y}`);
});
test('left alone it leaves the ship be while its boat is deep and far from the scans, and goes for it when a scan comes near', () => {
  const go = (y, near) => { const o = set({ load: 'air' }), hold = o.hold; o.still = true; o.hold = () => { hold(); const s = o.g.subs.get('a'); s.y = s.orderY = y; s.x = near ? 300 : 2600; s.z = near ? 200 : 2600; }; o.run(120); return o.has('jetFired').length; };
  assert.equal(go(-200, false), 0, 'deep and far away'); assert.ok(go(-200, true) > 0, 'deep, under the scans'); assert.ok(go(-40, false) > 0, 'near the surface');
});
test('the engines are at full power most of the way up, and their loss is what stops the climb', () => {
  assert.equal(enginePower(0), 1); assert.equal(enginePower(1000), 1); assert.ok(enginePower(1300) > 0.3 && enginePower(1300) < 0.7); assert.equal(enginePower(JET.ceiling), 0); assert.equal(JET.ceiling, 1500);
  const o = set({ orbital: false, load: 'bomb' }), q = { ...o.jet, x: 0, y: 300, z: 900, hdg: 0, pitch: 0, roll: 0, v: 200, state: 'on', left: 200, pilot: {} }; let top = 0, at1000 = 0, last = 0; for (let i = 0; i < 30 * 40; i++) { steer(o.g, q, i / 200, 1.1, JET.fast, DT); top = Math.max(top, q.y); if (q.y < 1050) at1000 = q.v; last = q.y; }
  assert.ok(at1000 > 200, `${at1000} m/s below 1 km`); assert.ok(top < JET.ceiling + 100, `${top}`); assert.ok(Math.abs(last - JET.ceiling) < 40, `${last}`); assert.ok(q.v < 140, `${q.v} m/s at the top`); assert.ok(top < ORBITAL.high - 1000);
});
test('bombs from high up still have a place to fall', () => { const q = { x: 0, y: 1450, z: 0, hdg: 0, pitch: 0, v: 160 }, d = dropAt(q, 'bomb', 0, -2300); assert.ok(d, 'a point'); assert.ok([d.x, d.z].every(Number.isFinite), JSON.stringify(d)); });
test('all of it survives the way over the net', () => {
  const o = set({ load: 'air' }), q = under(o), a = new Slimmer(), b = new Filler(), I = new Interpolator(); let sky = 0, bl = 0, t = 0; o.run(0.1); o.g.action('a', { a: 'jetFire', w: 'main', lock: 'ob' }); o.run(0.6);
  for (const m of o.g.jetShots) m.fate = -1; o.run(8, () => { if (++t % 3) return; const was = o.g.snapshotFor('a'), got = b.fill(JSON.parse(JSON.stringify(a.pack(was)))); assert.deepEqual(got, JSON.parse(JSON.stringify(was))); I.push(got, t / 30); const s = I.sample(t / 30); if (s.jm.some((m) => m.sk === 1)) sky++; if (s.ob.bl) { bl++; assert.ok(Math.abs(s.ob.bl.to - s.ob.bl.at - ORBITAL.blind) < 0.01); } });
  assert.ok(sky > 5, `${sky}`); assert.ok(bl > 5, `${bl}`); assert.ok(q);
});
