import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { WARSHIP } from '../src/sim/constants.js';
import { warship, addWarship, drop } from '../src/sim/warship.js';

const terrain = buildTerrain(), sea = { heightAt: () => -400, lineBlocked: () => false };
const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function meet({ seed = 3, ground = sea, away = 900, y = -60, thr = 1 } = {}) {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: ground, random: rng(seed), traffic: false, war: true });
  g.traffic = []; g.time = 0; return start(g, away, y, thr);
}
async function start(g, away, y, thr) {
  const { addWarship } = await import('../src/sim/warship.js'), q = addWarship(g), a = g.subs.get('a'), b = g.subs.get('b');
  Object.assign(q, { x: 0, z: 0, hdg: 0, course: 0 }); Object.assign(a, { x: 0, z: -away, y, orderY: y, hdg: 0, thr, v: 0 }); Object.assign(b, { x: 2300, z: 2300, y: -200, orderY: -200, thr: 1, v: 0, quietOn: true, quiet: 1 });
  return { g, q, a, b, run(s, each) { const all = []; for (let i = 0; i < s * 30; i++) { each?.(); g.tick(1 / 30); all.push(...g.takeEvents().map((e) => e.ev)); } return all; } };
}
const has = (l, e) => l.some((q) => q.e === e);

test('it is there only when the match has one', () => {
  const none = new Game({ players: [{ id: 'a' }], terrain, random: rng(1), traffic: true, practice: true });
  assert.equal(warship(none), null);
  const g = new Game({ players: [{ id: 'a' }], terrain, random: rng(1), traffic: true, practice: true, war: true });
  assert.ok(warship(g)); assert.ok(terrain.heightAt(warship(g).x, warship(g).z) < -WARSHIP.draught);
});
test('it patrols without running aground', () => {
  for (const seed of [1, 2, 3]) {
    const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain, random: rng(seed), traffic: true, war: true });
    for (const s of g.subs.values()) { s.thr = 1; s.v = 0; s.quietOn = true; }
    for (let i = 0; i < 30 * 240; i++) { g.tick(1 / 30); const q = warship(g); if (q && i % 30 === 0) assert.ok(terrain.heightAt(q.x, q.z) < -WARSHIP.draught, `aground at ${g.time}`); }
    assert.ok(warship(g).v > 2);
  }
});
test('a loud boat is heard, pinged and shot at', async () => {
  const { g, a, run } = await meet({ away: 1000 }), ev = run(110, () => { a.thr = 3; });
  assert.ok(has(ev, 'warPing')); assert.ok(has(ev, 'asroc') || has(ev, 'warTube')); assert.ok(has(ev, 'warDrop'));
  assert.ok(g.traffic.find((q) => q.war).known.has('a'), 'its ping gives it away');
});
test('a silent boat lying still at a distance is left alone', async () => {
  const { a, run } = await meet({ away: 900, y: -200 }); a.quietOn = true; a.quiet = 1;
  const ev = run(60); assert.ok(!has(ev, 'warPing') && !has(ev, 'asroc') && !has(ev, 'gun'));
});
test('it shells boats on the surface, and they are safe below it', async () => {
  const one = await meet({ away: 1200, y: -4 }), up = one.run(90); assert.ok(has(up, 'gun') && has(up, 'shell')); assert.ok(up.some((e) => e.e === 'hit' && e.k === 'gun'));
  const two = await meet({ away: 1200, y: -40 }); assert.ok(!has(two.run(90), 'gun'));
});
test('torpedoes sink it, and in practice another one comes', async () => {
  const { hitShip } = await import('../src/sim/shipwreck.js'), { g, q, run } = await meet();
  hitShip(g, q, { x: 10, y: -4, z: -30 }, 'torpedo', 'a'); assert.ok(q.hull > 0 && q.hull < 100);
  hitShip(g, q, { x: 10, y: -4, z: 60 }, 'torpedo', 'a'); hitShip(g, q, { x: 10, y: -4, z: 0 }, 'torpedo', 'a');
  assert.ok(q.lost); assert.equal(warship(g), null); const ev = run(120); assert.ok(has(ev, 'shipSunk')); assert.ok(q.y < -30);
  assert.equal(warship(g), null); g.practice = true; run(WARSHIP.again + 5); assert.ok(warship(g));
});
test('its close-in guns stop most missiles but not all', async () => {
  let down = 0, hit = 0;
  for (let seed = 1; seed < 26; seed++) {
    const { g, q, a, run } = await meet({ seed, away: 1500, y: -20 }); q.known.add('a'); a.missileCd = 0;
    g.fireMissile(a, { x: q.x, z: q.z - 60, depth: 4, lock: `f${q.id}` }); const ev = run(16, () => { q.v = 0; q.hdg = 0; q.aware = 0; });
    if (has(ev, 'guarded')) down++; if (ev.some((e) => e.e === 'shipHit')) hit++;
  }
  assert.ok(down >= 13 && down <= 21 && hit > 3, `${down} shot down, ${hit} hit`);
});
test('they fire on Hellfires too, and a second burst follows a miss', async () => {
  let bursts = 0, down = 0;
  for (let seed = 1; seed < 21; seed++) {
    const { g, q, run } = await meet({ seed, away: 2400, y: -200 }), m = { id: 9000, owner: 'a', target: q, sub: false, x: 0, y: 60, z: -900, hdg: Math.PI, pitch: 0, v: 200, t: 0 }; g.fires.push(m);
    const ev = run(8, () => { q.v = 0; q.hdg = 0; }), n = ev.filter((e) => e.e === 'guard' && e.m === 9000).length; bursts = Math.max(bursts, n); down += has(ev, 'guarded');
  }
  assert.ok(bursts > 1 && down >= 10, `${bursts}, ${down}`);
});
test('each close-in gun takes on one missile at a time, so several at once get through', async () => {
  let through = 0;
  for (let seed = 1; seed < 9; seed++) {
    const { g, q, a, run } = await meet({ seed, away: 1500, y: -20 }); q.known.add('a');
    for (let n = 0; n < 5; n++) { a.missileCd = 0; g.fireMissile(a, { x: q.x, z: q.z - 60, depth: 4, lock: `f${q.id}` }); }
    const ev = run(16, () => { q.v = 0; q.hdg = 0; q.aware = 0; }); assert.ok(ev.filter((e) => e.e === 'guarded').length <= 4); if (ev.some((e) => e.e === 'shipHit')) through++;
  }
  assert.ok(through >= 7, `${through} of 8`);
});
test('it fires two missiles at a nuke that would hit it, each works about 60% of the time, and ignores one going elsewhere', () => {
  let one = 0, both = 0, fired = 0; const N = 60;
  for (let k = 0; k < N; k++) {
    const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: { heightAt: () => -300, lineBlocked: () => false, hit: () => null }, random: rng(k * 91 + 7), war: true }); g.time = 0;
    g.traffic = []; const q = addWarship(g), a = g.subs.get('a'); Object.assign(q, { x: 900, z: 0 }); Object.assign(a, { x: 0, z: 0, y: -15, orderY: -15, v: 0 });
    g.action('a', { a: 'icbm', x: k ? 950 : 1500, z: k ? 60 : 1500 }); let shots = 0, down = false;
    for (let i = 0; i < 30 * 62; i++) { if (i < 1190) Object.assign(q, { x: 900, z: 0 }); g.tick(1 / 30); for (const { ev } of g.takeEvents()) { shots += ev.e === 'abm'; down ||= ev.e === 'abmHit'; } }
    if (!k) { assert.equal(shots, 0); continue; } assert.ok(shots <= 2); fired += shots; if (shots === 1 && down) one++; if (down) both++;
  }
  assert.ok(one > N * 0.4 && one < N * 0.8, `${one}`); assert.ok(both > N * 0.6, `${both}`); assert.ok(fired > N * 1.1);
});
test('its helicopter takes off from the pad, hunts, comes back down on the moving ship, and waits before the next flight', async () => {
  let flew = 0, back = 0, dropped = 0;
  for (let k = 1; k <= 4; k++) {
    const m = await meet({ seed: k * 17, away: 1100, y: -70, thr: 3 }), { g, q, b } = m; b.alive = true; q.rockets = 0; let states = new Set(), last = null, jump = 0;
    for (let i = 0; i < 30 * 330; i++) {
      m.a.hull = 100; q.hull = 100; g.over = null; g.tick(1 / 30); for (const { ev } of g.takeEvents()) dropped += ev.e === 'heliDrop';
      const h = g.aircraft.find((o) => o.home === q); if (h) { states.add(h.state); if (last) jump = Math.max(jump, Math.hypot(h.x - last.x, h.y - last.y, h.z - last.z) * 30); last = { x: h.x, y: h.y, z: h.z }; } else { if (last && states.has('land')) { back++; assert.ok(q.hawk.wait > 0); break; } last = null; }
    }
    flew += states.has('move'); assert.ok(jump < 100, `${jump}`);
  }
  assert.ok(flew >= 3, `flew ${flew}`); assert.ok(back >= 3, `back ${back}`); assert.ok(dropped >= 2, `dropped ${dropped}`);
});
const sendAt = (g, q, a, more = {}) => { const x = q.x + Math.sin(a) * 1000, z = q.z - Math.cos(a) * 1000; drop(g, x, z, a + Math.PI, { y: -10 }, null, 'a'); return Object.assign(g.torpedoes.at(-1), { harm: undefined, until: undefined, ship: q, ...more }); };
test('decoys and rockets stop most single torpedoes, but several at once get through, and they run out', async () => {
  const hits = { 1: 0, 4: 0 }, how = {};
  for (const n of [1, 4]) for (let k = 0; k < 40; k++) {
    const { g, q, a, run } = await meet({ seed: k * 13 + n, away: 2600, y: -200, thr: 1 }); a.quietOn = true; run(13); assert.ok(g.baits.some((b) => b.tow));
    for (let i = 0; i < n; i++) sendAt(g, q, k + (i - n / 2) * 0.08);
    for (const e of run(66)) { if (e.e === 'shipHit') hits[n]++; if (e.e === 'guarded') how[e.how] = (how[e.how] ?? 0) + 1; }
    assert.ok(q.tows >= 0 && q.baits >= 0 && q.salvos >= 0); assert.ok(!g.torpedoes.some((t) => t.owner === 'a'));
  }
  assert.ok(hits[1] / 40 < 0.45, `single ${hits[1]}`); assert.ok(hits[4] / 40 > 1.2, `four ${hits[4]}`); for (const k of ['tow', 'bait', 'rocket']) assert.ok(how[k] > 5, `${k} ${how[k]}`);
});
test('only its rockets work on a Needle', async () => {
  const how = new Set(); let hit = 0;
  for (let k = 0; k < 30; k++) { const { g, q, run } = await meet({ seed: k + 50, away: 2600, y: -200 }); run(13); const T = 7.7, x = q.x + 1000, z = q.z, h = Math.atan2(q.x + Math.sin(q.hdg) * q.v * T - x, -(q.z - Math.cos(q.hdg) * q.v * T - z)); sendAt(g, q, 1.5708, { ship: null, fast: true, lit: true, v: 143, hdg: h, cmd: h, y: -4, pitch: 0, slope: 0 }); for (const e of run(12)) { if (e.e === 'guarded') how.add(e.how); hit += e.e === 'shipHit'; } }
  assert.deepEqual([...how], ['rocket']); assert.ok(hit > 8, `${hit}`);
});
test('steering a torpedo by its wire takes it off a decoy', async () => {
  const { g, q, run } = await meet({ away: 2600, y: -200 }); run(13); const t = sendAt(g, q, 2.5); t.bait = g.baits.find((b) => b.tow); t.ship = null; g.takeOver(t); assert.equal(t.bait, null);
});

test('it warns and then shoots at enemy helicopters, not at its own or at those that stay low and further off', async () => {
  const at = async (d, y, own = 'a') => {
    const o = await meet({ away: 2200, y: -12 }), h = { id: 900, kind: 'heli', owner: own ?? o.q.cid, x: 0, z: -d, y, v: 0, hdg: 0, pitch: 0, roll: 0, state: 'fly', flares: 0, darts: 0, fish: 0, left: 99, t: 0, cable: 0, tx: 0, tz: -d, cx: 0, cz: -d };
    o.g.aircraft = [h]; const seen = o.run(25, () => { if (h.state !== 'fall' && !h.dead) Object.assign(h, { x: o.q.x, z: o.q.z - d, y, v: 0, state: 'fly', left: 99 }); o.g.over = null; }); return { gone: h.dead || h.state === 'fall', seen };
  };
  const high = await at(1000, 60); assert.ok(high.gone); assert.ok(high.seen.findIndex((e) => e.e === 'aaAim') < high.seen.findIndex((e) => e.e === 'aaShot'));
  assert.ok((await at(200, 20)).gone); assert.ok(!(await at(780, 14)).gone); assert.ok(!(await at(300, 40, null)).gone);
});
