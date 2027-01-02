// Going out on deck from the new submarine: the hatches, the climb, the walk, the waves and what happens when the boat dives with somebody outside.
import test from 'node:test';
import assert from 'node:assert/strict';
import next from '../src/dev/boats/next.js';
import { createTopside, STEPS, climberOf, packClimber } from '../src/dev/aboard/topside.js';
import { createHatches, CREW, LEVELS, SAILDOOR, TRUNKS, asideOf, inSwing, ladderRoom, swingOf, swung } from '../src/dev/aboard/hatches.js'; import { createMover } from '../src/dev/walk/mover.js';
import { toWorld } from '../src/dev/aboard/sway.js';
import { OUTWAYS, zoneAt } from '../src/dev/aboard/zones.js';
import { canTriangles, deckShape } from '../src/dev/aboard/deckshape.js';

const turnsOf = (l) => { let n = 0, d = 0; for (let i = 1; i < l.length; i++) { const s = Math.abs(l[i] - l[i - 1]) < 1e-9 ? 0 : Math.sign(l[i] - l[i - 1]); if (s && d && s !== d) n++; if (s) d = s; } return n; };
const DT = 1 / 60, UP = -4.7; // the boat's middle when she lies at the surface
function scene({ sea = () => 0, speed = 0, pose = { x: 300, y: UP, z: -200, h: 0.7, p: 0, r: 0 } } = {}) {
  const s = createTopside(next), now = { pose: { ...pose }, sea, speed }, h = s.hatches;
  const run = (sec, want = {}, each = () => {}) => { for (let t = 0; t < sec; t += DT) { each(now, t); h.step(DT, (y, x, z) => s.over(y, x, z), s.busy); s.step(DT, want, now); } return s; };
  const use = (id) => { const t = s.targets((q, open) => h.order(q, open, s.busy)).find((q) => q.id === id); assert.ok(t, `${id} is not within reach from ${s.where}`); assert.equal(t.off, undefined, `${id}: ${t.off}`); t.use(); return t; };
  s.step(DT, {}, now); s.enter; return { s, h, now, run, use };
}
const outBy = (k, o) => { const q = scene(o); q.h.order(`way.${k}`, true); q.run(3); q.s.enter(k, [0, 2.9, TRUNKS[k].at[1] + 0.6]); q.run(3); for (let i = 0; i < 28 && q.s.where === 'ladder'; i++) q.run(0.5, { ahead: 1 }); return q; };

test('both escape trunks lead onto the deck, and a shut hatch stops the climb', () => {
  for (const k of ['fore', 'aft']) {
    const q = scene(), t = TRUNKS[k]; q.s.enter(k, [0, 2.9, t.at[1] + 0.6]); q.run(6, { ahead: 1 }); assert.equal(q.s.where, 'ladder'); assert.ok(q.s.at[1] + q.s.eye < t.low, `${k}: head through the lower hatch`);
    q.use(`hatch.${k}.low`); q.run(3); q.run(6, { ahead: 1 }); assert.ok(q.s.at[1] + q.s.eye < t.top && q.s.at[1] > t.low - 1.6, `${k}: head through the upper hatch`);
    q.use(`hatch.${k}.top`); q.run(3); for (let i = 0; i < 20 && q.s.where === 'ladder'; i++) q.run(0.5, { ahead: 1 }); q.run(1.5); assert.equal(q.s.where, 'deck'); assert.ok(Math.abs(q.s.at[1] - LEVELS.deck) < 0.1); assert.ok(q.s.outside);
    q.use(`ladder.${k}`); q.run(1.5); for (let i = 0; i < 20 && q.s.where === 'ladder'; i++) q.run(0.5, { ahead: -1 }); assert.equal(q.s.where, 'below'); assert.equal(q.s.leave().at[1], 2.9);
  }
});
test('the sail leads to the bridge, and through its door onto the deck and back', () => {
  const q = scene(), { s, run, use } = q; s.enter('sail', [0, 2.9, -18.3]); run(1); use('hatch.sail.low'); run(3); run(6, { ahead: 1 }); use('hatch.sail.top'); run(3); for (let i = 0; i < 40 && s.where === 'ladder'; i++) run(0.5, { ahead: 1 }); run(1.5); assert.equal(s.where, 'bridge'); assert.ok(s.at[1] >= LEVELS.bridge && s.at[1] <= 12.63, 'neither on the floor of the bridge nor on its step');
  run(3, { ahead: 1, side: 1 }); assert.ok(Math.abs(s.at[0]) < 0.55 && s.at[2] > -19.5, 'through the bulwark of the bridge');
  use('ladder.bridge'); run(1.5); for (let i = 0; i < 30 && s.at[1] > LEVELS.grate + 0.2; i++) run(0.1, { ahead: -1 }); use('step.grate'); run(1); assert.equal(s.where, 'grate'); use('hatch.sail.top'); run(3); assert.equal(q.h.open('hatch.sail.top'), 0);
  s.yaw = Math.PI; run(9, { ahead: 1 }); use(SAILDOOR.id); run(3); use('step.deck'); run(1.5); assert.equal(s.where, 'deck'); assert.ok(s.at[0] > 1.6); use('step.sail'); run(1.5); assert.equal(s.where, 'grate');
});
test('nobody leaves by a weapon opening or the loading hatch', () => { const h = createHatches(); assert.deepEqual([...h.list.keys()].filter((id) => !/^hatch\.(fore|sail|aft)\.(low|top)$|^door\.sail$/.test(id)), []); });
test('on deck one goes with the boat in swell and turns, and never through the sail or off the edge by walking', () => {
  const q = outBy('fore'), { s, run, now } = q; run(1.5); assert.equal(s.where, 'deck'); const at = [...s.at];
  run(20, {}, (n, t) => { n.pose.x += 0.05; n.pose.h += 0.001; n.pose.p = 0.03 * Math.sin(t); n.pose.r = 0.06 * Math.sin(t * 0.7); }); assert.ok(Math.hypot(s.at[0] - at[0], s.at[2] - at[2]) < 0.05, 'slid while standing'); now.pose.p = now.pose.r = 0;
  for (let i = 0; i < 24; i++) { s.yaw = i * 1.3; run(6, { ahead: 1, run: true }); assert.equal(s.where, 'deck'); assert.equal(s.shape.stops(s.at[0], s.at[2], 0.25, s.blocks), null, `stands in something at ${s.at}`); assert.ok(Math.abs(s.at[1] - s.shape.heightAt(s.at[0], s.at[2])) < 1e-6); }
});
test('one can walk past the sail on both sides, from the fore hatch to the stern', () => {
  for (const side of [1, -1]) { const q = outBy('fore'), { s, run } = q; run(1.5); s.yaw = side * Math.PI / 2; run(1.2, { ahead: 1 }); s.yaw = Math.PI; run(1, {}); for (let i = 0; i < 90 && s.at[2] < 20; i++) { s.yaw = Math.PI - side * Math.max(-0.5, Math.min(0.5, (2.1 - Math.abs(s.at[0])) * 1.5)); run(1, { ahead: 1 }); } assert.ok(s.at[2] > 19, `stuck at ${s.at}`); assert.equal(s.where, 'deck'); }
});
test('at speed the sea takes people off the fore deck, and holding on helps for a while', () => {
  const q = outBy('fore'); q.run(1.5); q.now.speed = 5; q.run(5); assert.equal(q.s.where, 'deck', 'washed off at low speed'); q.now.speed = 16; q.run(8); assert.equal(q.s.where, 'swim');
  const hold = outBy('fore'); hold.run(1.5); hold.now.speed = 11; hold.s.hold(true); hold.run(4); assert.equal(hold.s.where, 'deck'); hold.s.hold(false); hold.run(4); assert.equal(hold.s.where, 'swim');
});
test('a diving boat floats people off; they come back by the side of a slow boat, or are lost', () => {
  const q = outBy('aft'); q.run(1.5); q.use('hatch.aft.top'); q.run(3); q.run(12, {}, (n) => { n.pose.y -= 0.3 * DT; }); assert.equal(q.s.where, 'swim'); assert.ok(Math.abs(q.s.inWorld()[1]) < 0.2, 'not at the surface');
  q.run(12, {}, (n) => { n.pose.y += 0.3 * DT; }); let on = false, told = null; for (let i = 0; i < 80 && !on; i++) { const t = q.s.targets(() => {}).find((o) => o.id === 'side'); if (t && !t.off) { t.use(); on = true; } else { if (t) told = t.off; const w = q.s.inWorld(), g = toWorld(q.now.pose, [0, 0, STEPS[1]]); q.s.yaw = Math.atan2(g[0] - w[0], w[2] - g[2]); q.run(0.5, { ahead: 1 }); } } assert.ok(on, 'no way back aboard'); assert.match(told ?? 'The steps are 2 m towards the bow', /^The steps are \d+ m towards the (bow|stern)$/);
  for (let i = 0; i < 50; i++) { q.run(0.1); const [x, y, z] = q.s.at; if (q.s.going) assert.ok(y > q.s.shape.heightAt(x, z) - 0.02, `inside the hull at ${x}, ${y}`); } q.run(0.5); assert.equal(q.s.where, 'deck'); assert.ok(Math.abs(q.s.at[2] - STEPS[1]) < 0.5);
  const gone = outBy('aft'); gone.run(1.5); gone.use('hatch.aft.top'); gone.run(40, {}, (n) => { n.pose.y -= 0.5 * DT; }); gone.run(50); assert.equal(gone.s.where, 'lost'); assert.equal(gone.s.outside, false);
});
test('hatches: not against the sea, not onto somebody, and an open one under water is an inlet', () => {
  const h = createHatches(), id = 'hatch.aft.top', deep = () => 3; h.step(DT, deep); assert.equal(h.refuses(id, true), 'sea'); h.step(DT, () => -2); assert.equal(h.order(id, true), null); for (let i = 0; i < 200; i++) h.step(DT, () => -2); assert.ok(h.passable(id)); assert.equal(h.refuses(id, false, () => true), 'somebody');
  for (let i = 0; i < 10; i++) h.step(DT, deep); const [a] = h.inlets(); assert.equal(a.id, id); assert.equal(a.room, 'trunk.aft'); assert.ok(Math.abs(a.area - Math.PI * 0.52 ** 2) < 1e-6); assert.equal(a.head, 3); assert.equal(h.refuses(id, false), 'pours');
  h.tell({ water: { aft: 1.2 }, stuck: { 'hatch.fore.top': 'jammed' } }); assert.equal(h.refuses('hatch.aft.low', true), 'water'); assert.equal(h.refuses('hatch.fore.top', true), 'jammed');
});
test('the sea keeps a hatch shut also while nobody is outside', () => { const q = scene({ pose: { x: 0, y: -40, z: 0, h: 0, p: 0, r: 0 } }); q.run(0.1); assert.equal(q.h.refuses('hatch.fore.top', true), 'sea'); assert.equal(q.h.refuses('hatch.fore.low', true), null); });
test('the crew shuts what stands open before the boat dives, later if somebody is still out there', () => {
  const late = (keep) => { const h = createHatches(); h.order('hatch.fore.top', true); h.order('hatch.fore.low', true); for (let i = 0; i < 200; i++) h.step(DT); let t = 0; while (!h.shut && t < 60) { h.crew(DT, { diving: true, keep: () => keep }); h.step(DT); t += DT; } return t; };
  assert.ok(late(false) < 4, `${late(false)}`); assert.ok(late(true) > CREW.wait && late(true) < 12.5, `${late(true)}`);
});
test('the hatches as another page tells them are checked', () => { const a = createHatches(), b = createHatches(); a.order('hatch.sail.low', true); for (let i = 0; i < 200; i++) a.step(DT); b.read(a.state()); assert.ok(b.passable('hatch.sail.low')); for (const s of [null, 7, { 'hatch.sail.low': ['x', 1] }, { 'hatch.sail.low': [NaN, 1] }, { nobody: [1, 1] }]) b.read(s); assert.ok(b.list.size === 7); });
test('the deck one walks on is flat in the middle and falls off at the sides', () => { const d = deckShape(next); for (const z of [-44, -30, -5, 20, 30]) { assert.ok(Math.abs(d.heightAt(0, z) - LEVELS.deck) < 0.06, `${z}: ${d.heightAt(0, z)}`); assert.ok(d.heightAt(2.3, z) < d.heightAt(0, z)); assert.ok(Math.hypot(...d.slope(1.5, z)) < 0.25); } assert.ok(d.sailHalf(-17) > 1.5 && d.sailHalf(-30) === 0); });
test('rooms, rules and description agree about where the trunks are', () => { for (const [k, [z, , low, top]] of Object.entries(OUTWAYS)) { const t = TRUNKS[k]; assert.equal(t.at[1], z); assert.ok(Math.abs(t.low - low) < 0.05 && Math.abs(t.top - top) < 0.01, k); assert.equal(zoneAt(0, (low + top) / 2, z).id, `trunk.${k}`); assert.equal(zoneAt(0, t.foot + 1, z).id, t.into); } assert.equal(zoneAt(0.9, LEVELS.grate + 1.6, -15).id, 'sail'); });
test('the can round a trunk faces outwards and leaves both hatches free', () => { for (const [k, [z, , low, top]] of Object.entries(OUTWAYS)) { const P = canTriangles(k, z, low, top), mid = (low + top) / 2; let least = 9; for (let i = 0; i < P.length; i += 9) { const [a, b, c] = [0, 3, 6].map((j) => P.slice(i + j, i + j + 3)), u = b.map((v, j) => v - a[j]), v = c.map((q, j) => q - a[j]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = a.map((q, j) => (q + b[j] + c[j]) / 3); assert.ok(n[0] * m[0] + n[1] * (m[1] - mid) + n[2] * (m[2] - z) > 0, `${k} ${m}`); least = Math.min(least, ...[a, b, c].map((q) => Math.hypot(q[0], q[2] - z))); } assert.ok(least > TRUNKS[k].r - 0.02, `${k} ${least}`); } });

test('the ladder of the after trunk and the door beside it take turns, and neither goes to and fro', () => {
  assert.ok(next.doors.some((d) => d.id === TRUNKS.aft.door)); assert.equal(ladderRoom(0.7), 0); assert.equal(ladderRoom(1), 1);
  for (const fps of [8, 30, 120]) {
    const h = createHatches(), l = h.ladders.aft, dt = 1 / fps; let door = 0, near = false; const go = (s, each = () => {}) => { const line = []; for (let u = 0; u < s; u += dt) { each(u); h.step(dt); h.stepLadders(dt, { door: () => door, near: () => near }); line.push(l.v); } return line; };
    h.order('hatch.aft.low', true); near = true; go(5); assert.equal(l.v, 1); assert.ok(l.bars, 'the crew may not use the door while somebody is at the ladder');
    door = 1; go(2); assert.equal(l.v, 0, 'somebody opened the door on purpose'); near = false; door = 0; assert.equal(turnsOf(go(60, (u) => { door = u % 12 > 4 && u % 12 < 9 ? 1 : 0; })), 0, 'up and down with everybody who passes'); door = 0; near = true; go(2); assert.equal(l.v, 1);
    h.hold('aft', 'a'); door = 1; go(3); assert.equal(l.v, 1, 'taken away under somebody'); h.release('a'); go(2); assert.equal(l.v, 0);
  }
});

test('a new boat has all its hatches shut', () => {
  const h = createHatches(); h.order('hatch.fore.low', true); h.order('hatch.fore.top', true); h.step(1, () => -2); h.tell({ water: { fore: 2 }, stuck: { 'hatch.aft.top': 'gone' } }); assert.ok(!h.shut); h.renew(); assert.ok(h.shut); assert.deepEqual(h.state(), {}); assert.equal(h.refuses('hatch.fore.low', true), null); assert.equal(h.refuses('hatch.aft.top', true), null);
});

test('a trunk under an open hatch fills, keeps its lower hatch shut, and is drained at the surface', () => {
  const h = createHatches(), low = 'hatch.fore.low', go = (s, over) => { for (let t = 0; t < s; t += DT) h.step(DT, () => over); }; h.order('hatch.fore.top', true); go(4, -2); assert.equal(h.refuses(low, true), null); go(1, 30); assert.equal(h.refuses(low, true), 'water'); assert.ok(h.water.fore > 1.5);
  go(3, -2); assert.equal(h.refuses(low, true), 'water'); go(20, -2); assert.equal(h.water.fore, 0); assert.equal(h.refuses(low, true), null);
});

test('under a shut lid the eyes stay below its hand wheel, and rise without a jump as it opens', () => {
  const q = scene(), { s: top, h } = q; h.order('hatch.fore.low', true); q.run(3); top.enter('fore', [0, 2.9, -42]); q.run(8, { ahead: 1 }); assert.equal(top.where, 'ladder'); const at = () => top.at[1] + top.eye; assert.ok(at() < LEVELS.deck - 0.3, `${at()}`);
  h.order('hatch.fore.top', true); let was = at(), most = 0; for (let i = 0; i < 170; i++) { q.run(DT / 2); most = Math.max(most, Math.abs(at() - was)); was = at(); } assert.ok(h.passable('hatch.fore.top')); assert.ok(most < 0.06, `${most}`);
});

test('at the front of the bridge one stands on the step there, and behind it on the floor', () => {
  const q = scene(), { s, run, use } = q; s.enter('sail', [0, 2.9, -18.3]); run(1); use('hatch.sail.low'); run(3); run(6, { ahead: 1 }); use('hatch.sail.top'); run(3); for (let i = 0; i < 40 && s.where === 'ladder'; i++) run(0.5, { ahead: 1 }); run(1.5); assert.equal(s.where, 'bridge');
  run(2, { ahead: 1 }); assert.ok(Math.abs(s.at[1] - 12.62) < 0.01, `${s.at}`); run(1.5, { ahead: -1 }); assert.equal(s.at[1], LEVELS.bridge);
});

test('whatever the boat does, a lower hatch that somebody opens stays open, at any frame rate', () => {
  const ways = { 'at the surface': () => false, 'under way at depth': () => true, 'a depth ordered two seconds ago': (u) => u > -2, 'up and down': (u) => ((u % 3) + 3) % 3 < 1 };
  for (const [name, diving] of Object.entries(ways)) for (const fps of [5, 10, 30, 144]) for (const k of Object.keys(TRUNKS)) {
    const h = createHatches(), dt = 1 / fps, line = [], lid = []; for (let u = -20; u < 60; u += dt) { if (u >= 0 && u < dt) assert.equal(h.order(`hatch.${k}.low`, true), null); h.crew(dt, { diving: diving(u), about: () => true }); h.step(dt); h.stepLadders(dt); if (u >= 0) { line.push(h.ladders[k].v); lid.push(h.get(`hatch.${k}.low`).v); } }
    assert.equal(turnsOf(line) + turnsOf(lid), 0, `${k}, ${name}, ${fps} a second`); assert.equal(line.at(-1), 1);
  }
});
test('a dive ordered while the way out opens: the upper hatch goes home, the lower one opens all the same and stays for whoever pressed', () => {
  for (const k of Object.keys(TRUNKS)) for (const fps of [60, 30, 14, 5]) for (const after of [0.05, 0.3, 1, 2, 3, 4]) {
    const h = createHatches(), dt = 1 / fps, low = [], run = (more, sec = 9) => { for (let t = 0; t < sec; t += dt) { h.crew(dt, { diving: t >= after, about: () => true, ...more(t) }); h.step(dt); low.push(h.get(`hatch.${k}.low`).v); } };
    assert.equal(h.order(`way.${k}`, true), null); run(() => ({})); assert.ok(h.shut, `${k} ${fps}: nothing lets the sea in`); assert.equal(low.at(-1), 1); assert.equal(turnsOf(low), 0, `${k} ${fps} ${after}: one press, one way`);
    for (const why of [{ hurry: true }, { near: true }, { about: () => false }]) { const g = createHatches(); g.order(`way.${k}`, true); for (let t = 0; t < 12; t += dt) { g.crew(dt, { diving: t >= after, about: () => true, ...(t >= after ? why : {}) }); g.step(dt); } assert.deepEqual(g.state(), {}, `${k} ${fps} ${Object.keys(why)}: then both are shut`); }
  }
});
test('nobody near for a while: the crew shuts a lower hatch that was left open', () => { const h = createHatches(); h.order('hatch.sail.low', true); for (let u = 0; u < 40; u += DT) { h.crew(DT, {}); h.step(DT); } assert.equal(h.get('hatch.sail.low').v, 0); });
test('one press is one action: a second one right after it turns nothing round', () => {
  const h = createHatches(); assert.equal(h.order('way.fore', true), null); h.step(0.2); assert.equal(h.order('way.fore', false), 'soon'); for (let i = 0; i < 30; i++) h.step(0.1); assert.ok(h.passable('hatch.fore.low') && h.passable('hatch.fore.top')); assert.equal(h.order('way.fore', false), null); assert.equal(h.order('way.nowhere', true), 'gone'); assert.equal(h.has('way.nowhere'), false);
  const sea = createHatches(); sea.step(0.1, () => 20); assert.equal(sea.order('way.fore', true), null); assert.equal(sea.get('hatch.fore.top').want, 0); assert.equal(sea.get('hatch.fore.low').want, 1);
});
test('a way somebody uses does not shut, whoever asks, until they stand again', () => {
  for (const fps of [8, 60]) for (const k of Object.keys(TRUNKS)) {
    const q = scene(), { s, h } = q, dt = 1 / fps, step = (sec, want = {}) => { for (let u = 0; u < sec; u += dt) { if (s.way) h.hold(s.way, 'me'); else h.release('me'); h.crew(dt, { diving: !!s.way, busy: s.busy }); h.step(dt, (y, x, z) => s.over(y, x, z), s.busy); h.stepLadders(dt); assert.ok(!s.way || h.order(`way.${k}`, false, s.busy), 'shut on somebody'); s.step(dt, want, q.now); } };
    h.order(`way.${k}`, true); step(3); s.enter(k, [0, 2.9, TRUNKS[k].at[1] + 0.6]); let n = 0; while (s.where === 'ladder' && n++ < 120) { step(0.25, { ahead: 1 }); if (s.where === 'ladder') assert.ok(h.passable(`hatch.${k}.low`) && h.passable(`hatch.${k}.top`), `${k} at ${s.at}`); } assert.ok(['deck', 'bridge'].includes(s.where), s.where); step(1.5); assert.equal(s.way, null);
  }
});
test('in and out again by every way, twenty times, at low and high frame rates', () => {
  for (const fps of [6, 20, 60, 144]) for (const k of Object.keys(TRUNKS)) {
    const q = scene(), { s, h } = q, dt = 1 / fps, lids = { low: [], top: [], ladder: [] }, step = (sec, want = {}) => { for (let u = 0; u < sec; u += dt) { if (s.way) h.hold(s.way, 'me'); else h.release('me'); h.crew(dt, { about: () => true, busy: s.busy }); h.step(dt, (y, x, z) => s.over(y, x, z), s.busy); h.stepLadders(dt); for (const p of ['low', 'top']) lids[p].push(h.get(`hatch.${k}.${p}`).v); lids.ladder.push(h.ladders[k].v); s.step(dt, want, q.now); } };
    const press = (id) => { const o = s.targets((i, open) => h.order(i, open, s.busy)).find((i) => i.id === id); assert.ok(o && !o.off, `${id}: ${o?.off ?? 'not there'} from ${s.where}`); o.use(); };
    h.order(`way.${k}`, true); step(3.5); for (let n = 0; n < (fps > 60 ? 4 : 20); n++) {
      assert.ok(s.enter(k, [0, 2.9, TRUNKS[k].at[1] + 0.6])); let i = 0; while (s.where === 'ladder' && i++ < 200) step(0.2, { ahead: 1 }); step(1.5); assert.equal(s.where, k === 'sail' ? 'bridge' : 'deck');
      press(k === 'sail' ? 'ladder.bridge' : `ladder.${k}`); i = 0; while (s.where === 'ladder' && i++ < 300) step(0.2, { ahead: -1 }); assert.equal(s.where, 'below', `${k} ${fps}`); s.leave(); step(0.5);
    } for (const [p, l] of Object.entries(lids)) assert.equal(turnsOf(l), 0, `${k} ${p} at ${fps}`);
  }
});
test('a second player sees the hatch move once, however slow the line is', () => {
  for (const lag of [0.05, 0.3, 0.8]) for (const fps of [8, 60]) { const a = createHatches(), b = createHatches(), dt = 1 / fps, out = [], back = [], line = []; assert.equal(b.ask('way.aft', true), null); out.push([lag, true]);
    for (let u = 0; u < 7; u += dt) { while (out[0]?.[0] <= u) a.order('way.aft', out.shift()[1]); a.step(dt); back.push([u + lag, a.state()]); let s; while (back[0]?.[0] <= u) s = back.shift()[1]; if (s) b.read(s); b.step(dt); line.push(b.get('hatch.aft.low').v); } assert.equal(turnsOf(line), 0, `${lag} s, ${fps}`); assert.equal(line.at(-1), 1); }
});

test('whoever draws a climber is told where they are and what they do', () => {
  const q = scene(), { s, h, run } = q; h.order('way.fore', true); run(3); assert.equal(s.climber, null); s.enter('fore', [0, 2.9, -41.9]); run(0.2); assert.equal(s.climber.phase, 'on'); assert.equal(s.climber.way, 'fore'); run(1, { ahead: 1 }); assert.deepEqual([s.climber.phase, s.climber.dir], ['climb', 1]); run(0.3); assert.equal(s.climber.dir, 0); const seen = new Set(); for (let i = 0; i < 400 && s.way; i++) { run(0.05, { ahead: 1 }); if (s.climber) seen.add(s.climber.phase); } assert.deepEqual([...seen], ['climb', 'off']); assert.equal(s.climber, null);
});

test('a dive with people on deck: from the order until every upper hatch is home, by every way and at every frame rate', () => {
  for (const fps of [6, 30, 144]) for (const k of Object.keys(TRUNKS)) {
    const q = scene(), { s, h } = q, dt = 1 / fps; let t = 0; const step = (want = {}, diving = false) => { if (s.way) h.hold(s.way, 'me', s.past); else h.release('me'); h.crew(dt, { diving, keep: (i) => i === k && s.outside, busy: s.busy }); h.step(dt, (y, x, z) => s.over(y, x, z), s.busy); h.stepLadders(dt); s.step(dt, want, q.now); t += dt; }, go = (sec, w, d) => { for (let u = 0; u < sec; u += dt) step(w, d); };
    for (const i of Object.keys(TRUNKS)) h.order(`way.${i}`, true); go(3.5); s.enter(k, [0, 2.9, TRUNKS[k].at[1] + 0.6]); while (s.where === 'ladder') step({ ahead: 1 }); go(1.5);
    t = 0; s.hurry = true; step({}, true); const o = s.targets(() => null).find((i) => i.id === (k === 'sail' ? 'ladder.bridge' : `ladder.${k}`)); assert.ok(o && !o.off, k); o.use(); while (!h.shut && t < 30) step({ ahead: -1 }, true); assert.ok(t > 2 && t < 8, `${k} at ${fps}: ${t.toFixed(1)} s`); assert.notEqual(s.where, 'swim');
    while (s.where === 'ladder' && t < 40) step({ ahead: -1 }, true); assert.equal(s.where, 'below'); s.leave(); go(30, {}, true); assert.ok(h.shut && h.get(`hatch.${k}.low`).v === 0, 'the lower one follows when nobody has been there for a while');
  }
});

test('other players are told how somebody climbs in one small number', () => {
  for (const phase of ['on', 'climb', 'off']) for (const dir of [-1, 0, 1]) for (const v of [0, 0.3, 1]) { const c = packClimber({ phase, dir, t: v }); assert.ok(Number.isInteger(c) && c >= 0 && c < 99); assert.deepEqual(climberOf({ at: [0, 4.2, -42], hold: 'fore', c }), { way: 'fore', y: 4.2, dir, phase, t: v }); }
  for (const p of [null, {}, { at: [0, 1, 2], c: 4 }, { at: [0, 1, 2], hold: 'fore' }, { at: [0, 1, 2], hold: 'fore', c: 99 }, { at: [0, 1, 2], hold: 'fore', c: -1 }, { at: [0, 1, 2], hold: 'fore', c: 'x' }, { at: null, hold: 'fore', c: 4 }]) assert.equal(climberOf(p), null);
});

test('in an emergency dive every free hatch is shut by the time the sea stands over it, and none opens again', () => {
  for (const fps of [8, 30, 120]) { const h = createHatches(), dt = 1 / fps; for (const k of Object.keys(TRUNKS)) h.order(`way.${k}`, true); for (let i = 0; i < 4 * fps; i++) h.step(dt); const line = [];
    for (let t = 0; t < 5; t += dt) { h.crew(dt, { diving: true, keep: () => true }); h.step(dt); } assert.ok(h.passable('hatch.fore.top'), 'kept open for the last one until the limit');
    for (let t = 0; t < 12; t += dt) { h.crew(dt, { diving: true, hurry: true, keep: () => true }); h.step(dt, () => -1.5 + 2.8 * t); line.push(h.get('hatch.fore.top').v); for (const q of h.list.values()) assert.ok(!(q.part === 'top' && q.v > 0 && q.head > 0), `${q.id} still open under the sea at ${t.toFixed(2)} s, ${fps} a second`); } assert.ok(h.shut, `${fps}`); assert.equal(turnsOf(line), 0); }
  const h = createHatches(); h.order('hatch.fore.top', true); for (let i = 0; i < 200; i++) h.step(DT); h.step(DT, () => 2); h.order('hatch.fore.top', false); h.step(DT, () => 2); assert.equal(h.get('hatch.fore.top').want, 1, 'one that stands fully open under a stream stays there');
});

test('going under with somebody on the ladder: in the opening the sea takes them, below it the hatch shuts over them, and nothing stays open at depth', () => {
  for (const fps of [8, 60]) for (const k of Object.keys(TRUNKS)) for (const where of ['opening', 'below']) {
    const q = scene(), { s, h } = q, dt = 1 / fps, t = TRUNKS[k]; let deep = -9; const step = (want = {}, hurry = false) => { if (s.way) h.hold(s.way, 'me', s.past); else h.release('me'); h.crew(dt, { diving: hurry, hurry, busy: s.busy }); h.step(dt, (y) => (hurry ? deep - (y - t.top) : -9), s.busy); h.stepLadders(dt); s.step(dt, want, q.now); };
    h.order(`way.${k}`, true); for (let i = 0; i < 3.5 * fps; i++) step(); s.enter(k, [0, 2.9, t.at[1] + 0.6]); for (let i = 0; i < 40 * fps && s.at[1] < (where === 'opening' ? t.top - 0.9 : t.foot + 0.8); i++) step({ ahead: 1 }); assert.equal(s.where, 'ladder');
    deep = -1.5; for (let i = 0; i < 12 * fps; i++) { deep += 2.8 * dt; step({}, true); } assert.ok(h.shut, `${k} ${where} at ${fps} stays open`); assert.equal(s.where, where === 'opening' ? 'swim' : 'ladder'); if (where === 'below') { for (let i = 0; i < 20 * fps && s.where === 'ladder'; i++) step({ ahead: -1 }, true); assert.equal(s.where, 'below'); }
  }
});

test('a dive that is called off leaves no hatch marked to slam: a wave over it later changes nothing', () => {
  const h = createHatches(), top = h.get('hatch.fore.top'); h.order('way.fore', true); for (let i = 0; i < 200; i++) h.step(DT); h.hold('fore', 'a'); h.crew(DT, { diving: true, hurry: true }); assert.ok(top.due); assert.equal(top.want, 1);
  h.crew(DT, { diving: false }); assert.equal(top.due, false); for (let i = 0; i < 120; i++) { h.crew(DT, {}); h.step(DT, () => 1); } assert.equal(top.want, 1); assert.equal(top.v, 1);
});

test('the lower lid swings down into the room: it waits for whoever stands in its way, and everybody there has a place to step aside to', () => {
  for (const k of Object.keys(TRUNKS)) {
    const [x0, x1, z0, z1] = swingOf(k), who = createMover(next, { at: [0.95, 2.9, -13.6] }); let n = 0, far = 0; for (let x = x0 - 0.2; x <= x1 + 0.2; x += 0.15) for (let z = z0 - 0.2; z <= z1 + 0.2; z += 0.15) { if (!inSwing(k, [x, 2.9, z]) || who.stops(x, 2.9, z)) continue; n++; const q = asideOf(k, [x, 2.9, z], who.stops); assert.ok(q, `${k}: nowhere to go from ${x.toFixed(2)}, ${z.toFixed(2)}`); far = Math.max(far, Math.hypot(q[0] - x, q[2] - z)); assert.ok(!inSwing(k, q) && !who.stops(...q)); } assert.ok(n > 20, k); assert.ok(far < 2.2, `${k} ${far}`);
    for (const fps of [6, 30, 144]) for (const hurried of [false, true]) {
      const h = createHatches(), low = h.get(`hatch.${k}.low`), dt = 1 / fps, go = (s, under) => { for (let t = 0; t < s - 1e-9; t += dt) { h.step(dt, () => -9, () => false, (q) => q === k && under, hurried); h.stepLadders(dt); } };
      h.order(low.id, true); go(1, true); assert.ok(h.swing(k).moves && h.swing(k).waits && swung(low.v) < 0.12, 'the wheel turns, the lid waits'); go(1, false); assert.ok(swung(low.v) > 0.3); assert.ok(!h.swing(k).waits); assert.equal(h.ladders[k].v > 0, low.v > 0.72 + 0.28 * 0.001 && swung(low.v) > 0.6, 'no ladder while the lid is still coming'); go(3, false); assert.equal(h.ladders[k].v, 1); assert.ok(!h.swing(k).moves);
      h.order(low.id, false); go(hurried ? 0.9 : 2, true); assert.equal(low.v, 1); go(5, true); assert.equal(low.v, 0, 'somebody who never moves does not keep it open for ever');
    }
  }
});

test('how many pictures come in a second makes no difference to who is swept off the deck', () => {
  const swept = (fps, v, z, hold) => { const s = createTopside(next); Object.assign(s, { where: 'deck', at: [0.8, LEVELS.deck, z] }); s.hold(hold); for (let t = 0, i = 0; t < 40; i++) { const dt = Math.min(0.1, (1 + 0.25 * Math.sin(i * 1.7)) / fps), sea = (a, b) => 0.9 * Math.sin(a * 0.06 + b * 0.03 + 0.8 * t); t += dt; s.step(dt, {}, { pose: { x: 0, z: -v * t, y: UP + 0.5 * sea(0, -v * t), h: 0, p: 0.01 * Math.sin(t * 0.6), r: 0.01 * Math.sin(t * 0.7) }, sea, speed: v }); if (s.where !== 'deck') return true; } return false; };
  for (const fps of [144, 60, 30, 14, 8]) for (const z of [-33, 14]) { for (const v of [0, 4, 8]) assert.equal(swept(fps, v, z), false, `${fps} pictures a second, ${v} m/s, z ${z}`); assert.equal(swept(fps, 13, z), true, `${fps} pictures a second, 13 m/s`); assert.equal(swept(fps, 13, z, true), false, 'who holds on stays'); }
});
