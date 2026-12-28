// The carrier's defences, what damage does to it, and the orbital ship
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { CARRIER, ORBITAL, JET } from '../src/sim/constants.js';
import { FLEET } from '../src/sim/rules.js';
import { hitShip, waveHit, shipSeen } from '../src/sim/shipwreck.js';
import { partNo, works } from '../src/sim/shipparts.js';
import { carriers, fromShip } from '../src/sim/carrier.js';
import { DECK, SPOTS } from '../src/sim/carrierplan.js';
import { canLaunch, canLand, canLift, canHover, rearmPace, power, state } from '../src/sim/carrierdamage.js';
import { jammed } from '../src/sim/carrierguns.js';
import { onCarrier, orbitalSeen } from '../src/sim/orbital.js';
import { Slimmer, Filler } from '../src/net/slim.js';

const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sea = { heightAt: () => -400, lineBlocked: () => false };
function meet({ seed = 3, fleet = {}, ...more } = {}) {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: sea, random: rng(seed), traffic: true, cargo: 0, fleet: { ...FLEET.usual, count: 1, escorts: 0, ...fleet }, ...more }), q = carriers(g)[0]; g.time = 0; Object.assign(q, { x: 0, z: 0, hdg: 0 });
  let n = 0; for (const s of g.subs.values()) Object.assign(s, { x: 2300, z: 2300 - 500 * n++, y: -300, orderY: -300, v: 0, thr: 1, quietOn: true });
  return { g, q, set(name, h) { q.parts[partNo(name, CARRIER)] = h; }, hit(k, x, y, z) { hitShip(g, q, fromShip(q, { x, y, z }), k, 'a'); }, run(s, each) { const all = []; for (let i = 0; i < s * 30; i++) { if (each?.() === false) break; g.over = null; g.tick(1 / 30); all.push(...g.takeEvents().map((e) => e.ev)); } return all; } };
}
const count = (l, e) => l.filter((o) => o.e === e).length;
function salvo(n, seed, before) {
  const m = meet({ seed }), { g, q } = m, a = g.subs.get('a'), at = (seed * 2.4) % 6.28; let fired = 0; before?.(m);
  return count(m.run(32, () => { Object.assign(a, { x: q.x + Math.sin(at) * 1800, z: q.z - Math.cos(at) * 1800, y: -20, orderY: -20, v: 0 }); if (fired < n && g.time >= 2 + fired * 2) { a.missileCd = 0; a.missiles = 9; g.fireMissile(a, { x: q.x + Math.sin(q.hdg) * q.v * 13, z: q.z - Math.cos(q.hdg) * q.v * 13, depth: 4 }); fired++; } }), 'shipHit');
}
test('whole, it lets one or two of six cruise missiles through, and far more once its defences are broken', () => {
  let whole = 0, hurt = 0; const N = 40, M = 12; for (let k = 1; k <= N; k++) whole += salvo(6, k * 31); for (let k = 1; k <= M; k++) hurt += salvo(6, k * 31, (m) => { for (const p of ['radar', 'essm1', 'essm2', 'ram1', 'ciws1', 'ciws2']) m.set(p, 0); });
  assert.ok(whole / N > 0.9 && whole / N < 2.1, `${whole / N}`); assert.ok(hurt / M > 3.5, `${hurt / M}`);
});
test('its launchers run short and fill again, but not once the magazine is flooded', () => {
  const { q, run } = meet(); run(1); q.arms.essm[0].n = 0; run(CARRIER.essm.again + 1); assert.equal(q.arms.essm[0].n, 1); q.drowned = true; run(CARRIER.essm.again + 1); assert.equal(q.arms.essm[0].n, 1);
});
test('it shoots at enemy jets and helicopters, and leaves those on its side alone', () => {
  for (const [owner, foe] of [['a', true], ['carrier', false]]) for (const kind of ['jet', 'heli']) { const m = meet(), { g, q } = m; g.aircraft.push({ id: 900, kind, owner: foe ? owner : q.cid, x: 700, y: 200, z: 0, hdg: 0, pitch: 0, roll: 0, v: kind === 'jet' ? 160 : 40, state: 'on', left: 200, cx: 700, cz: 0, tx: 700, tz: 0, t: 0, cable: 0, fish: 0, darts: 0, flares: 0, heat: 0, main: 0, rounds: 0, w: 'radar', load: 'air', flareCd: 0, jamT: 0, jamCd: 0, wait: 0, think: 0, turning: 1, pull: 0, burn: 0, ...(!foe && { home: null }) }); const ev = m.run(2); assert.equal(count(ev, 'cvnShot') > 0, foe, `${kind} ${owner}`); }
});
test('a boat on the surface close by comes under fire once it is seen, and one under water does not', () => {
  for (const [y, shot] of [[-4, true], [-40, false]]) { const m = meet(), { g, q } = m, a = g.subs.get('a'); g.time = 50; const ev = m.run(12, () => { Object.assign(a, { x: q.x + 600, z: q.z, y, orderY: y, v: 0 }); }); assert.equal(ev.some((e) => e.e === 'guard' && e.st), shot); assert.equal(ev.some((e) => e.e === 'hit' && e.k === 'gun'), shot); if (shot) assert.ok(a.hull > 40, `${a.hull}`); }
});

test('the orbital missile: about half are stopped while it is whole, and fewer without its radar or a launcher', () => {
  const go = (broken, N = 60) => { let n = 0, lost = 0; for (let k = 1; k <= N; k++) { const m = meet({ seed: k * 13, orbital: true }), { g, q } = m; for (const p of broken) m.set(p, 0); g.time = 60; Object.assign(g.orbital, { pass: null, next: 1e9, shot: { at: g.time, x: r(q.x), z: r(q.z), y: 0, sx: 0, sz: -500 } }); const ev = m.run(ORBITAL.lock + ORBITAL.fall + 2); n += count(ev, 'orbitStopped'); lost += q.lost; assert.equal(count(ev, 'orbitStopped') + q.lost, 1); } return n / N; }, r = Math.round;
  const whole = go([]); assert.ok(whole > 0.35 && whole < 0.65, `${whole}`); assert.ok(go(['radar']) < 0.35); assert.ok(go(['essm1']) < 0.45); assert.equal(go(['essm1', 'essm2'], 10), 0);
});
test('a direct hit from it is the end of the carrier, one close by cripples it, and one far off hurts it', () => {
  assert.ok(onCarrier(100, 150) >= 100); for (const [r, words] of [[150, ['lost']], [300, ['crippled']], [450, ['crippled']], [900, ['hurt']]]) { const { g, q, run } = meet({ orbital: true }); g.time = 60; g.orbital.pass = null; g.orbital.next = 1e9; run(0.1); g.orbital.shocks.push({ x: q.x + r, z: q.z, y: 0, r: 0 }); run(4); assert.ok(words.includes(state(q)), `${r} m: ${state(q)}, ${q.hull}`); }
});
test('its jammer runs in bursts, and what is inside is not found meanwhile', () => {
  const m = meet({ orbital: true }), { g, q } = m, a = g.subs.get('a'); let on = 0, n = 0; m.run(180, () => { g.orbital.next = 1e9; g.orbital.pass = null; n++; if (q.jam?.on) { on++; assert.ok(jammed(g, { x: q.x + 500, z: q.z }) && !jammed(g, { x: q.x + 700, z: q.z })); } }); assert.ok(on / n > 0.25 && on / n < 0.42, `${on / n}`);
  for (const jam of [true, false]) { const o = g.orbital; o.shot = null; let seen = false; Object.assign(o, { next: 1e9, x: q.x, z: q.z, goal: null, pass: { n: 1, k: 'strip', x: Math.round(q.x), z: Math.round(q.z), a: 0, at: g.time } }); const ev = m.run(15.5, () => { Object.assign(q.jam, { on: jam, left: 9 }); Object.assign(a, { x: q.x + 100, z: q.z, y: -30, orderY: -30 }); seen ||= !!orbitalSeen(g).jz; }); assert.equal(count(ev, 'orbitLock') > 0, !jam); assert.equal(seen, jam); }
  m.set('comms', 0); m.run(65, () => { g.orbital.shot = null; g.orbital.pass = null; g.orbital.next = 1e9; }); assert.ok(!q.jam.on);
});
test('an anti-ship missile can be led astray by the jammer, and then falls into the sea', () => {
  let lost = 0; for (let k = 1; k < 16; k++) { const { g, q, run } = meet({ seed: k }); run(0.1); q.arms = { essm: [0, 1].map(() => ({ n: 0, wait: 0, back: -99, air: 0 })), ram: [0, 1].map(() => ({ n: 0, wait: 0, back: -99, air: 0 })), ciws: [99, 99, 99] }; g.jetShots.push({ id: 700, owner: 'a', w: 'ship', target: q, x: q.x + 1500, y: 20, z: q.z, hdg: -1.57, pitch: 0, v: JET.ship.speed, t: 2 }); const ev = run(26, () => { Object.assign(q.jam, { on: true, left: 9 }); }); const astray = ev.some((e) => e.how === 'jam'); lost += astray; assert.equal(count(ev, 'shipHit'), astray ? 0 : 1); assert.equal(g.jetShots.length, 0); } assert.ok(lost > 3 && lost < 12, `${lost}`);
});

test('what the deck can do follows from what is broken', () => {
  const m = meet(), { q } = m; m.run(0.5); assert.equal(state(q), 'sound'); for (const n of [0, 1, 2, 3]) assert.ok(canLaunch(q, n)); assert.ok(canLand(q) && canLift(q, 0) && canHover(q)); assert.equal(rearmPace(q), 1);
  m.hit('missile', 5, DECK, -100); assert.ok(!canLaunch(q, 0) && canLaunch(q, 2) && canLand(q), 'a hole in the bow shuts the bow'); m.run(150); assert.ok(canLaunch(q, 0), 'until it is mended');
  m.set('wires', 0); m.run(0.5); assert.equal(q.wires, 0); assert.ok(!canLand(q) && canLaunch(q, 2)); m.set('engine1', 0); assert.ok(power(q) < 0.8 && canLaunch(q, 2)); m.set('engine2', 0); assert.ok([0, 1, 2, 3].every((n) => !canLaunch(q, n)) && !canLift(q, 1) && canHover(q)); assert.equal(state(q), 'crippled');
});
test('a list stops the flying, and the crew takes it off with water on the other side', () => {
  const m = meet(), { q } = m; for (const z of [-90, -20, 40, 100]) m.hit('torpedo', 20, -6, z); m.set('engine1', 1); m.set('engine2', 1); let most = 0; const was = q.lean; m.run(25, () => { most = Math.max(most, Math.abs(q.roll)); }); assert.ok(most > 0.03, `${most}`); m.run(120); assert.ok(Math.abs(q.lean) < was * 0.35, `${q.lean} of ${was}`); assert.ok(q.levelled <= CARRIER.level.most + 1e-9); assert.ok(!q.lost);
});
test('aircraft that are hit burn where they stand, block the spot, and go over the side', () => {
  const m = meet(), { q } = m; m.run(0.3); const s = SPOTS[1]; m.hit('bomb', s.x, DECK, s.z); assert.equal(q.wing[1].at, 'lost'); assert.ok(q.wrecks.some((o) => o.spot === 'j2')); m.run(0.5); assert.ok(q.blocked.includes('j2')); assert.equal(shipSeen(q).cvn.sp[1], 'x');
  const ev = m.run(80); assert.ok(count(ev, 'overside') >= 1); assert.equal(q.wrecks.length, 0); assert.equal(shipSeen(q).cvn.sp[1], '-'); m.run(200, () => q.blocked.length > 0); assert.ok(!q.blocked.includes('j2'));
});
test('a chain of burning aircraft dies out by itself, even on a full deck', () => {
  let worst = 0; for (let k = 1; k <= 25; k++) { const m = meet({ seed: k * 7, fleet: { jets: 12, helis: 6 } }), { q } = m; m.run(0.2); m.hit('missile', 25, DECK, 15.5); m.run(100); worst += q.wing.filter((w) => w.at === 'lost').length; assert.ok(q.hull > 60 && !q.lost); } assert.ok(worst / 25 > 0.8 && worst / 25 < 6, `${worst / 25}`);
});
test('an aircraft moving on deck can be wrecked, and shuts the strip if it was on it', () => {
  const m = meet(), { g, q } = m; m.run(0.2); const w = q.wing[0], o = { id: 800, w, kind: 'jet', x: 0, y: DECK + 2, z: 100, h: 0 }; w.at = 'deck'; w.craft = o; q.movers = [o]; m.hit('bomb', 0, DECK, 100); assert.ok(o.dead && w.at === 'lost'); m.set('wires', 1); m.set('deck3', 1); m.run(0.5); assert.ok(!canLand(q)); q.fires = []; m.run(CARRIER.burn + 20, () => { m.set('wires', 1); m.set('deck3', 1); }); assert.ok(g.time > q.foul && canLand(q));
});
test('the magazine: two torpedoes at once blow it up, and one gives the crew time to flood it', () => {
  const m = meet(), { q } = m; m.hit('torpedo', 20, -5, -72); m.hit('torpedo', 20, -5, -72); assert.equal(works(q, 'magazine'), 0); const ev = m.run(8); assert.equal(count(ev, 'shipFuse'), 1); assert.equal(count(ev, 'shipBang'), 1); assert.ok(q.hull < 45 && !q.lost, `${q.hull}`); assert.equal(count(m.run(20), 'shipBang'), 0);
  const o = meet(); o.hit('torpedo', 20, -5, -72); assert.equal(count(o.run(CARRIER.magazine.drown + 3), 'shipBang'), 0); assert.ok(o.q.drowned); assert.ok(rearmPace(o.q) < 0.4); o.hit('torpedo', 20, -5, -72); o.hit('torpedo', 20, -5, -72); assert.equal(count(o.run(8), 'shipBang'), 0);
});
test('about seven torpedoes sink it, wherever they hit and however long it takes', () => {
  for (const gap of [1, 25]) { let sum = 0; const N = 24; for (let k = 1; k <= N; k++) { const m = meet({ seed: k * 7 }), r = rng(k * 99); let n = 0; while (!m.q.lost && n < 20) { m.hit('torpedo', r() < 0.5 ? -20 : 20, -6, -140 + r() * 280); n++; m.run(gap, () => !m.q.lost); } sum += n; } assert.ok(sum / N > 6 && sum / N < 8, `${gap} s apart: ${sum / N}`); }
});
test('lost: what is on board goes with it, its helicopter in the air finds an escort with an empty pad or ditches, and it burns and sinks', () => {
  for (const room of [true, false]) {
    const m = meet({ fleet: { escorts: 1 } }), { g, q } = m, e = g.traffic.find((o) => o.escorts === q); m.run(0.2); e.hawk.lost = room; const w = q.wing.find((o) => o.kind === 'heli'), h = { id: 850, kind: 'heli', owner: q.cid, home: q, wing: w, x: q.x + 200, y: 40, z: q.z, hdg: 0, pitch: 0, roll: 0, v: 0, state: 'move', cx: q.x, cz: q.z, tx: q.x + 200, tz: q.z, left: 12, t: 0, cable: 0, fish: 2, darts: 2, flares: 1 }; w.at = 'air'; w.craft = h; g.aircraft.push(h);
    q.hull = 1; m.hit('torpedo', 20, -6, 0); assert.ok(q.lost); const ev = m.run(1); assert.ok(q.wing.every((o) => o.at === 'lost' || (!room && o === w))); assert.equal(h.home === e, room); const more = m.run(150); if (room) assert.ok(!e.hawk.lost && !more.some((o) => o.e === 'airDown')); else assert.ok([...ev, ...more].some((o) => o.e === 'airDown' && o.why === 'fuel')); assert.ok(q.y < -20, `${q.y}`);
  }
});
test('somebody who joins late sees the same wrecks and damage', () => {
  const m = meet(), { g, q } = m; m.run(0.2); const see = () => JSON.parse(JSON.stringify({ t: 1, now: g.time, tr: [{ i: q.id, k: 1, ...shipSeen(q) }] })), early = new Slimmer(), a = new Filler(), send = () => a.fill(JSON.parse(JSON.stringify(early.pack(see())))); send(); let had; for (const [k, x, z] of [['missile', 25, 30], ['bomb', -30, 86], ['hellfire', 20, 88]]) { m.hit(k, x, DECK, z); m.run(3); had = send(); } waveHit(g, q, 30, 'a'); m.run(5); had = send();
  assert.deepEqual(had.tr[0], new Filler().fill(JSON.parse(JSON.stringify(new Slimmer().pack(see())))).tr[0]);
});
