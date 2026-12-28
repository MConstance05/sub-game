// A player behind the door guns of their helicopter
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Game } from '../src/sim/game.js';
import { Room } from '../src/sim/room.js';
import { Filler } from '../src/net/slim.js';
import { HELI, wrapAngle } from '../src/sim/constants.js';
import { aimDoor, fromHull, intoHull, way } from '../src/sim/doorgun.js';

const M = HELI.manned, flat = { heightAt: () => -300, lineBlocked: () => false, hit: () => null };
const seeded = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// The player's helicopter hovers at (300, 40, 0) with its nose north, and looks along `aim`
function set({ seed = 5, terrain = flat, more = {} } = {}) {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain, random: seeded(seed), ...more }); g.time = 0;
  const a = g.subs.get('a'), b = g.subs.get('b'), fly = { f: 0, s: 0, u: 0, h: 0, d: [Math.PI / 2, 0, 0] }; Object.assign(a, { x: 0, z: 1500, y: -12, orderY: -12, thr: 1, v: 0 }); Object.assign(b, { x: 2300, z: 2000, y: -200, orderY: -200, thr: 1, v: 0 });
  g.action('a', { a: 'heli', x: 300, z: 0 }); const q = g.aircraft[0]; Object.assign(q, { x: 300, z: 0, y: 40, v: 0, state: 'move', hdg: 0 }); g.action('a', { a: 'fly', on: true });
  const o = { g, a, b, q, fly, seen: [], run(s, f) { for (let i = 0; i < s * 30; i++) { Object.assign(a, { y: -12, orderY: -12 }); q.left = 100; g.over = null; f?.(); g.input('a', { thr: 1, rud: 0, dive: 0, fly }); g.tick(1 / 30); o.seen.push(...g.takeEvents().map((e) => e.ev)); } },
    at(x, y, z, on = 1) { const m = aimDoor({ x: q.x, y: q.y, z: q.z, h: q.hdg, p: q.pitch, r: q.roll }, Math.atan2(x - q.x, q.z - z), 0).at; fly.d = [Math.atan2(x - m.x, m.z - z), Math.atan2(y - m.y, Math.hypot(x - m.x, z - m.z)), on]; }, me: () => g.snapshotFor('a') };
  return o;
}
const foe = (o, x, y, z) => { o.g.action('b', { a: 'heli', x: 600, z: 0 }); const h = o.g.aircraft.find((k) => k.owner === 'b') ?? null; if (h) { Object.assign(h, { x, y, z, v: 0, state: 'move', flares: 0 }); return h; } const c = { ...o.q, id: 9999, owner: 'b', pilot: null, x, y, z, state: 'move', hp: undefined, doorGuns: undefined, gunIn: 9 }; o.g.aircraft.push(c); return c; };

test('the gun stands where it is drawn, whichever way the helicopter leans', () => {
  for (const [h, p, r] of [[0, 0, 0], [1.2, 0.2, -0.3], [-2.5, -0.3, 0.5]]) {
    const o = new THREE.Object3D(); o.rotation.order = 'YXZ'; o.rotation.set(p, -h, -r); const v = new THREE.Vector3(0.3, -0.5, -0.8), w = v.clone().applyQuaternion(o.quaternion), got = fromHull({ h, p, r }, v.toArray()); w.toArray().forEach((k, i) => assert.ok(Math.abs(k - got[i]) < 1e-9)); intoHull({ h, p, r }, got).forEach((k, i) => assert.ok(Math.abs(k - v.toArray()[i]) < 1e-9));
  }
});
test('it points out of its own side only, never at the nose, the tail or the rotor', () => {
  const q = { x: 0, y: 0, z: 0, h: 0.7, p: 0, r: 0 }, look = (off, up = 0) => aimDoor(q, 0.7 + off, up);
  assert.equal(look(1.5).side, 1); assert.equal(look(-1.5).side, 0); for (const off of [0, 0.3, 2.8, Math.PI, -0.3, -2.8]) assert.ok(!look(off).ok, `${off}`); for (const off of [0.6, 1.5, 2.3, -0.6, -2.3]) { const w = look(off, -0.4); assert.ok(w.ok); way(0.7 + off, -0.4).forEach((k, i) => assert.ok(Math.abs(k - w.dir[i]) < 1e-9)); }
  assert.ok(!look(1.5, 0.5).ok); assert.ok(!look(1.5, -1.3).ok); assert.ok(aimDoor({ ...q, r: -0.4 }, 0.7 + 1.5, 0.5).ok, 'banked away it reaches higher');
});
test('it brings down a helicopter in a few seconds, and not one of its own side or without the trigger', () => {
  const o = set(), h = foe(o, 500, 45, 0); let t = 0; o.at(500, 45, 0, 0); o.run(1, () => Object.assign(h, { x: 500, y: 45, z: 0, hdg: 0, v: 0, gunIn: 9 })); assert.ok((h.hp ?? 100) === 100);
  while (t < 20 && h.state !== 'fall' && !h.dead) { o.at(500, 45, 0); o.run(0.1, () => Object.assign(h, { x: 500, y: 45, z: 0, v: 0, gunIn: 9 })); t += 0.1; } assert.ok(t > 2 && t < 6, `${t} s`); assert.ok(o.seen.some((e) => e.e === 'jetHit'));
  const p = set({ more: { sides: { a: 1, b: 1 } } }); const k = foe(p, 500, 45, 0); p.g.sameSide = () => true; p.at(500, 45, 0); p.run(3, () => Object.assign(k, { x: 500, y: 45, z: 0, v: 0 })); assert.ok((k.hp ?? 100) === 100);
});
test('it gets hot, stops, and goes on once it has cooled. The other gun stays cold', () => {
  const o = set(); o.fly.d = [Math.PI / 2, -0.2, 1]; let s = 0; while (!o.q.doorGuns?.[1].hot && s < 20) { o.run(0.1); s += 0.1; } assert.ok(Math.abs(s - M.heat) < 0.4, `${s}`); const n = o.g.slugs.length; assert.ok(n > 0); assert.ok(o.me().me.gh[1] < 0); assert.equal(o.q.doorGuns[0].heat, 0);
  o.run(1.5); assert.equal(o.g.slugs.length, 0); assert.equal(o.me().ac[0].gn[3], 0); o.fly.d = [-Math.PI / 2, -0.2, 1]; o.run(0.3); assert.equal(o.me().ac[0].gn[0], 0); assert.equal(o.me().ac[0].gn[3], 1, 'the other one fires'); o.fly.d[0] *= -1; o.run(3); assert.equal(o.me().ac[0].gn[3], 1, 'and this one again');
});
test('mines just under the surface, buoys and boats on the surface are hit; what is deeper is not', () => {
  const o = set(), mine = (y) => { const m = { id: o.g.nextId++, owner: 'b', x: 420, y, z: 20, vx: 0, vz: 0, age: 9, wait: 99, known: new Map(), dead: false }; o.g.mines.push(m); return m; };
  const deep = mine(-6); o.at(420, 0, 20); o.run(3); assert.ok(!deep.dead); deep.dead = true; o.run(2); const near = mine(-2.5); o.at(420, 0, 20, 0); o.run(5); o.fly.d[2] = 1; o.run(2); assert.ok(near.dead); assert.ok(o.seen.some((e) => e.e === 'boom' && e.k === 'mine')); assert.ok(o.seen.some((e) => e.e === 'mineEnd')); o.run(6, () => { o.fly.d[2] = 0; });
  const b = { id: 777, owner: 'b', at: [0, 5, 20], hold: 0, x: 420, y: 0, z: 20, up: 5, strain: 0, left: 99, known: new Set(), dead: false }; o.g.buoys.push(b); Object.assign(o.b, { x: 420, z: 60 }); o.at(420, 0, 20); o.run(3, () => Object.assign(b, { x: 420, y: 0, z: 20 })); assert.ok(b.dead);
  const p = set(), up = (y) => () => Object.assign(p.b, { x: 450, z: 0, y, orderY: y, v: 0, hdg: 0 }); p.at(450, 0, 0); p.run(2, up(-12)); assert.equal(p.b.hull, 100); p.run(4, up(-2)); p.fly.d[2] = 0; p.run(2, up(-2)); assert.ok(p.b.hull < 99 && p.b.hull > 90, `${p.b.hull}`); assert.ok(p.seen.filter((e) => e.e === 'hit').length < 7);
  p.b.hull = 12; p.run(30, () => { up(-2)(); p.b.hull = Math.min(p.b.hull, 12); p.at(450, 0, 0); }); assert.ok(p.b.alive && p.b.hull >= M.spare - 0.01, 'it sinks nobody');
});
test('a ship gets holes and hurt parts, sparks where the rounds strike, and stays afloat', () => {
  for (const war of [true, false]) {
    const o = set({ more: { traffic: true, war } }), s = o.g.traffic.find((q) => q.kind === 'ship' && !!q.war === war); o.g.traffic = [s]; const hold = () => { Object.assign(s, { x: 450, z: 0, hdg: 0, v: 0, course: 0 }); o.q.hp = 100; Object.assign(o.q, { x: 300, y: 40, z: 0 }); };
    o.run(0.3, hold); o.at(450, 6, 0); o.run(1, hold); const d = o.me().ac[0].gn[4]; if (war) assert.equal(d, 0, 'the drawing finds the place itself'); else assert.ok(d > 120 && d < 160, `${d}`); o.run(60, () => { hold(); o.at(450, 13, -21); }); assert.ok(s.hull > 80 && !s.lost, `${s.hull}`); if (war) { assert.ok(s.holes.length > 10); assert.ok(s.parts.every((p) => p > 0.1), `${s.parts}`); assert.ok(s.parts.some((p) => p < 1)); }
    s.hull = 10.2; o.run(20, () => { hold(); o.at(450, 6, 0); s.hull = Math.min(s.hull, 10.2); }); assert.ok(s.hull >= M.spare - 0.01);
  }
});
test('land stops the rounds, and so does the end of their reach', () => {
  const o = set({ terrain: { ...flat, heightAt: (x) => (x > 380 && x < 400 ? 90 : -300) } }), h = foe(o, 460, 45, 0); o.at(460, 45, 0); o.run(3, () => Object.assign(h, { x: 460, y: 45, z: 0, v: 0, gunIn: 9 })); assert.ok((h.hp ?? 100) === 100);
  const p = set(), k = foe(p, 300 + M.range + 40, 45, 0); p.at(k.x, 45, 0); p.run(3, () => Object.assign(k, { x: 300 + M.range + 40, y: 45, z: 0, v: 0, gunIn: 9 })); assert.ok((k.hp ?? 100) === 100);
});
test('left alone the guns fire by themselves as before, and the one across from the player still does', () => {
  const burst = (d, x) => { const o = set(), h = foe(o, x, 45, 0); o.fly.d = d; o.run(5, () => { Object.assign(h, { x, y: 45, z: 0, v: 0, gunIn: 9, hp: 100 }); }); return o.seen.filter((e) => e.e === 'doorGun' && e.i === o.q.id).length; };
  assert.ok(burst(undefined, 400) >= 2, 'nobody at them'); assert.equal(burst([Math.PI / 2, 0, 0], 400), 0, 'the player has this one'); assert.ok(burst([Math.PI / 2, 0, 0], 200) >= 2, 'the other side');
});
test('nonsense from a client does nothing, and giving the helicopter back lets go of the gun', () => {
  const o = set(); for (const d of [null, 5, 'x', [], [NaN, 0, 1], [1], [Infinity, 0, 1], { 0: 1, 1: 0 }]) { o.fly.d = d; o.run(0.1); assert.ok(!o.q.pilot.door); assert.equal(o.g.slugs.length, 0); } for (const d of [[1e9, 1e9, 1], [1, 0, 'yes']]) { o.fly.d = d; o.run(0.3); assert.equal(o.g.slugs.length, 0); }
  o.fly.d = [Math.PI / 2, -0.2, 1]; o.run(0.5); assert.ok(o.g.slugs.length > 0); o.g.action('a', { a: 'fly', on: false }); o.g.tick(1 / 30); assert.ok(!o.me().ac[0].gn); const n = o.g.slugs.length; o.g.tick(1 / 30); assert.ok(o.g.slugs.length <= n);
});
test('over the wire a guest fires, the host sees which gun, where it points and that it fires, and so does somebody who joins again', () => {
  const conn = () => ({ open: true, busy: false, filler: new Filler(), send(m) { m = JSON.parse(JSON.stringify(m)); if (m.t === 's') this.state = this.filler.fill(m); }, close() {} }), room = new Room('TEST', () => {}), host = conn(), guest = conn();
  room.add(host, 'A'); room.add(guest, 'B'); const h = host.player, p = guest.player; room.handle(p, { t: 'ready', on: true, rev: room.rev }); room.handle(h, { t: 'start' }); clearInterval(room.timer); room.timer = 1;
  const g = () => room.game, me = () => g().subs.get(p.id), fly = { f: 0, s: 0, u: 0, h: 0, d: [1.5, -0.3, 1] }, run = (s) => { for (let i = 0; i < s * 30; i++) { me().y = me().orderY = -12; me().hull = g().subs.get(h.id).hull = 100; if (i % 2) room.handle(p, { t: 'in', thr: 1, rud: 0, dive: 0, fly }); room.step(1 / 30); if (i % 2) room.sendSnapshots(); } };
  while (g().time < 1) run(1); room.handle(p, { t: 'act', a: 'heli', x: me().x + 100, z: me().z }); const q = g().aircraft.find((o) => o.owner === p.id); Object.assign(q, { x: me().x + 40, z: me().z, y: 60, state: 'move', hdg: 0 }); Object.assign(g().subs.get(h.id), { x: me().x + 500, z: me().z, y: -4, orderY: -4 }); room.handle(p, { t: 'act', a: 'fly', on: true }); run(2);
  const seen = host.state.ac.find((o) => o.i === q.id), own = guest.state.ac.find((o) => o.i === q.id); assert.equal(own.gn[0], 1); assert.ok(Math.abs(wrapAngle(own.gn[1] - 1.5)) < 0.02); assert.equal(own.gn[3], 1); assert.ok(guest.state.me.gh[1] > 0.1); if (seen) assert.deepEqual(seen.gn, own.gn);
  room.disconnected(p, guest); clearTimeout(p.dropTimer); const c = conn(); assert.equal(room.add(c, 'B', p.token), null); run(1); room.handle(p, { t: 'act', a: 'fly', on: true }); run(1); assert.equal(c.state.ac.find((o) => o.i === q.id).gn[3], 1); room.stop(); for (const o of room.players) clearTimeout(o.dropTimer);
});
