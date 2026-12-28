import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { COMMAND, WARSHIP, WORLD } from '../src/sim/constants.js';
import { FLEET } from '../src/sim/rules.js';
import { USUAL } from '../src/sim/maps.js';
import { drop, warships } from '../src/sim/warship.js';
import { inShip } from '../src/sim/shipwreck.js';
import { carriers } from '../src/sim/carrier.js';
import { covered, covers } from '../src/sim/escort.js';

const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sea = { heightAt: () => -400, lineBlocked: () => false }, terrain = buildTerrain();
const game = (fleet = {}, more = {}) => new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: sea, random: rng(5), traffic: true, cargo: 0, fleet: { ...FLEET.usual, count: 1, ...fleet }, ...more });
const hide = (g) => { let k = 0; for (const s of g.subs.values()) Object.assign(s, { thr: 1, v: 0, quietOn: true, x: (k++ ? -1 : 1) * WORLD.battleRadius, z: 0, y: -320, orderY: -320 }); };
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), escorts = (g, q) => g.traffic.filter((o) => o.escorts === q);
// Stands in for the flight deck: whoever has a job goes up at once, flies to its place, and comes back when it is told to
function fly(g, q, dt) {
  for (const w of q.wing) {
    const go = w.job && w.job.kind !== 'home'; if (!w.craft) { w.ready = Math.min(1, w.ready + dt / 120); if (go && w.at === 'deck') Object.assign(w, { at: 'air', craft: { x: q.x, y: 100, z: q.z, left: w.kind === 'jet' ? 300 : 120, main: 2, heat: 2, fish: 2, darts: 2, load: w.job.load, state: 'on' } }); continue; }
    const c = w.craft, p = go ? w.job : q, d = gap(p, c), s = Math.min(d, (w.kind === 'jet' ? 170 : 70) * dt); c.left -= dt; assert.ok(c.left > 0, `${w.kind} out of fuel`); if (d > 1) { c.x += ((p.x - c.x) / d) * s; c.z += ((p.z - c.z) / d) * s; }
    if (!go && d < 60) Object.assign(w, { at: 'deck', craft: null, job: null, ready: 0 });
  }
}
function run(g, s, each = () => {}) { const [q] = carriers(g); for (let i = 0; i < s * 30; i++) { g.over = null; each(i / 30); g.tick(1 / 30); g.events = []; if (g.time > 0) fly(g, q, 1 / 30); } }
const known = (g, q, p) => { const s = g.subs.get('a'); Object.assign(s, { y: -100, orderY: -100, v: 0, thr: 1, ...p }); g.reveal(q.cid, 'a', 1); return s; };

test('with three jets one stays near and the other two watch areas far apart', () => {
  const g = game(), [q] = carriers(g); let apart = 0, n = 0; const kinds = new Set(), places = new Set();
  run(g, 200, (t) => { hide(g); const up = q.wing.filter((w) => w.kind === 'jet' && w.craft && w.job && w.job.kind !== 'home'); for (const w of up) { kinds.add(w.job.kind); places.add(w.job.no); } if (t > 70 && up.length === 3) { n++; const [x, y] = up.filter((w) => w.job.kind !== 'guard'); if (y && gap(x.job, y.job) > 1000 && gap(x.job, q) > 700) apart++; assert.equal(up.filter((w) => w.job.kind === 'guard').length, 1); } });
  assert.ok(n > 600 && apart / n > 0.85, `${apart} of ${n}`); assert.ok(kinds.has('patrol') && kinds.has('recon')); assert.ok(places.size > 6, `${places.size} jobs`);
});
test('a job changes in the air: jets go to a boat near the surface, a helicopter to a deep one', () => {
  for (const [y, kind, want] of [[-10, 'jet', 'strike'], [-150, 'heli', 'hunt']]) {
    const g = game(), [q] = carriers(g); run(g, 60, () => hide(g)); const before = q.wing.map((w) => w.job?.no); assert.ok(q.wing.some((w) => w.kind === 'jet' && w.craft));
    const at = { x: q.x + 1300, z: q.z }; run(g, 25, () => known(g, q, { ...at, y, orderY: y })); const on = q.wing.filter((w) => w.job?.target?.id === 'a' && w.job.kind === want && w.kind === kind);
    assert.ok(on.length, JSON.stringify(q.wing.map((w) => [w.kind, w.job?.kind]))); assert.ok(gap(on[0].job, at) < 300); assert.ok(!before.includes(on[0].job.no));
  }
});
test('aircraft come home before the fuel is gone and go up again', () => {
  const g = game(), [q] = carriers(g), trips = new Map(); let was = []; run(g, 560, () => { hide(g); q.wing.forEach((w) => { if (w.craft && !was[w.n]) trips.set(w.n, (trips.get(w.n) ?? 0) + 1); was[w.n] = !!w.craft; }); }); assert.ok([...trips.values()].every((n) => n >= 2) && trips.size === 5, JSON.stringify([...trips]));
});
test('a jet stays on deck while nothing can take off, and none is sent twice', () => {
  const g = game(), [q] = carriers(g); q.noLaunch = 'jet'; run(g, 80, () => hide(g)); assert.ok(q.wing.every((w) => (w.kind === 'jet' ? !w.craft : true)) && q.wing.some((w) => w.kind === 'heli' && w.craft));
});
test('a large wing keeps some jets back, unless something is close', () => {
  const g = game({ jets: 12, helis: 6 }), [q] = carriers(g); let high = 0; run(g, 170, () => { hide(g); high = Math.max(high, q.wing.filter((w) => w.kind === 'jet' && w.craft).length); }); assert.equal(high, COMMAND.skills.usual.up[0]);
});
test('it knows only what somebody in its group has found', () => {
  const g = game(), [q] = carriers(g); run(g, 40, () => { hide(g); }); assert.equal(q.mind.subs.size, 0); known(g, q, { x: q.x + 1500, z: q.z }); run(g, 2, () => {}); assert.ok(q.mind.subs.has('a'));
  g.subs.get('a').x = -q.x; run(g, COMMAND.forget + 5, () => hide(g)); assert.equal(q.mind.subs.size, 0);
});
test('what one sees the others in the group see, but only as long as somebody really does', () => {
  const g = game(), [q] = carriers(g), [e] = escorts(g, q); run(g, 10, () => hide(g)); known(g, q, { x: q.x + 1200, z: q.z + 900 }); const s = g.subs.get('a'); g.reveal(q.cid, 'a', 6); run(g, 3); assert.equal(g.contact(e.cid, 'a').level, 2);
  run(g, 14, () => hide(g)); assert.ok(g.contact(e.cid, 'a').level < 2 && g.contact(q.cid, 'a').level < 2, 'they do not keep telling each other');
  const c = game({ skill: 'calm' }), [p] = carriers(c), [f] = escorts(c, p); run(c, 10, () => hide(c)); known(c, p, { x: p.x + 1200, z: p.z + 900 }); c.reveal(p.cid, 'a', 6); run(c, 2, () => c.subs.get('a') && Object.assign(c.subs.get('a'), { v: 0, thr: 1, quietOn: true })); assert.ok(c.contact(f.cid, 'a').level < 2 || gap(f, c.subs.get('a')) < 400);
});
test('it opens the distance to a submarine, runs from a torpedo, and holds its course for a landing', () => {
  const g = game({ escorts: 0 }), [q] = carriers(g); Object.assign(q, { x: 0, z: 0 }); run(g, 8, () => hide(g)); const at = { x: q.x + 900, z: q.z }; run(g, 90, () => known(g, q, at)); assert.ok(gap(q, at) > 1300, `${gap(q, at)}`);
  const h = game({ escorts: 0 }), [p] = carriers(h); Object.assign(p, { x: 0, z: 0 }); run(h, 8, () => hide(h)); drop(h, p.x + 800, p.z, -Math.PI / 2, { y: -8 }, null, 'a', { harm: 25, life: 5 }); h.torpedoes.at(-1).ship = p; run(h, 2); assert.equal(p.order.v, 15.5);
  const k = game({ escorts: 0 }), [r] = carriers(k); Object.assign(r, { x: 0, z: 0, goal: null }); run(k, 10, () => hide(k)); const hdg = r.order.hdg; run(k, 30, () => { hide(k); r.mind.goal = null; r.steady = k.time + 1; }); assert.equal(r.order.hdg, hdg);
});
test('one, two and three escorts keep their places and turn the ring towards a threat', () => {
  for (const n of [1, 2, 3]) {
    const g = game({ escorts: n }), [q] = carriers(g), all = escorts(g, q); assert.equal(all.length, n); let far = 0, k = 0; run(g, 120, (t) => { hide(g); if (q.sweep) q.sweep.from = 1e9; if (t > 60) for (const e of all) { far += gap(e, q); k++; } }); assert.ok(far / k > 280 && far / k < 560, `${n}: ${far / k}`);
    for (const a of all) for (const b of all) if (a !== b) assert.ok(gap(a, b) > 250);
  }
});
test('one escort hunts, the others stay, and one that is lost has its place filled', () => {
  const g = game({ escorts: 3 }), [q] = carriers(g), all = escorts(g, q); run(g, 30, () => hide(g)); run(g, 25, () => { Object.assign(known(g, q, { x: q.x + 1000, z: q.z }), { hull: 100 }); }); const n = all.filter((e) => e.hunting).length; assert.ok(n >= 1 && n <= 2, `${n} hunt`);
  all[0].lost = true; run(g, 80, () => hide(g)); assert.equal(new Set(all.slice(1).map((e) => Math.round(e.place.a * 10))).size, 2);
});
test('a hunting escort comes back before it has gone too far, and one without a carrier is an ordinary destroyer', () => {
  const g = game(), [q] = carriers(g), [e] = escorts(g, q); run(g, 5, () => hide(g)); const S = COMMAND.skills.usual; e.hunts = true; e.x = q.x + S.leash + 400; e.datum = { x: e.x + 100, z: e.z, at: g.time }; run(g, 1.2, () => hide(g)); assert.ok(!e.hunting);
  q.lost = true; for (let i = 0; i < 30; i++) { hide(g); g.over = null; g.tick(1 / 30); } assert.ok(e.goal); assert.equal(warships(g).length, 1);
});
test('an escort beside the carrier shoots at what is coming for it, less well than for itself', () => {
  const g = game(), [q] = carriers(g), [e] = escorts(g, q), m = { id: 1, owner: 'a', phase: 1, tx: q.x + 20, tz: q.z, x: q.x + 800, y: 50, z: q.z }; Object.assign(e, { x: q.x + 400, z: q.z }); g.missiles.push(m);
  assert.deepEqual(covered(g, e), [m]); assert.equal(covers(e, m), COMMAND.escort.aim); m.tx = e.x; assert.equal(covers(e, m), 1); Object.assign(m, { tx: q.x, owner: q.cid }); assert.equal(covered(g, e).length, 0); m.owner = 'a'; e.x += COMMAND.escort.cover; assert.equal(covered(g, e).length, 0);
});
test('two groups at once keep apart, and neither runs aground in a fight', () => {
  terrain.use(USUAL); const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain, random: rng(3), traffic: true, cargo: 1, fleet: { ...FLEET.usual, count: 2, escorts: 2 } }), two = carriers(g); assert.equal(two.length, 2); let next = 40, near = 1e9;
  for (let i = 0; i < 30 * 170; i++) {
    g.over = null; const s = g.subs.get('a'), q = two[0]; s.hull = 100; if (g.time > next) { next += 45; const h = Math.atan2(q.x - s.x, s.z - q.z); drop(g, q.x - Math.sin(h) * 900, q.z + Math.cos(h) * 900, h, { y: -8 }, null, 'a', { harm: 1, life: 60 }); g.torpedoes.at(-1).ship = q; }
    g.tick(1 / 30); g.events = []; if (i % 15) continue; assert.notEqual(two[0].mind?.group, two[1].mind?.group ?? 0);
    for (const c of two) for (const e of g.traffic) if (e.war && !e.cls && !e.lost) { for (const f of [-70, 0, 70]) { const l = inShip(c, { x: e.x + Math.sin(e.hdg) * f, y: 0, z: e.z - Math.cos(e.hdg) * f }); near = Math.min(near, Math.hypot(Math.max(0, Math.abs(l.x) - 39), Math.max(0, Math.abs(l.z) - 166))); } assert.ok(terrain.heightAt(e.x, e.z) < -WARSHIP.draught); }
  } assert.ok(near > 15, `${near}`);
});
