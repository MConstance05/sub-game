import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { FLEET, START } from '../src/sim/rules.js';
import { Room } from '../src/sim/room.js';
import { Filler } from '../src/net/slim.js';
import { newTraffic, drive } from '../src/view/decktraffic.js';
import { carriers, fromShip } from '../src/sim/carrier.js';
import { hang, poseOf } from '../src/sim/hang.js';
import { ways, OPS, deckSeen } from '../src/sim/flightdeck.js';
import { SPOTS, CATS, ELEVATORS, PARKED, ISLAND, DECK, onDeck } from '../src/sim/carrierplan.js';
import { shipSeen } from '../src/sim/shipwreck.js';
import { Interpolator } from '../src/net/interp.js';
import { CARRIER } from '../src/sim/constants.js';
import { down } from '../src/sim/air.js';

const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sea = { heightAt: () => -400, lineBlocked: () => false };
// A carrier under way, with a captain who only does what the test says
export function ship(fleet = {}, seed = 5) {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: sea, random: rng(seed), traffic: true, cargo: 0, fleet: { ...FLEET.usual, count: 1, escorts: 0, ...fleet } }), [q] = carriers(g);
  for (const s of g.subs.values()) Object.assign(s, { x: 9000, z: 9000 }); g.time = 1; return { g, q };
}
export function run({ g, q }, s, each = () => {}, turn = 0) {
  const ev = []; for (let i = 0; i < s * 30; i++) {
    g.over = null; for (const o of g.subs.values()) Object.assign(o, { thr: 0, v: 0, x: 9000, z: 9000, y: -300, orderY: -300, hull: 100, alive: true });
    q.lookIn = 1e9; if (!(q.steady > g.time)) q.order = { hdg: q.hdg + turn, v: 7 }; g.tick(1 / 30); ev.push(...g.takeEvents().map((e) => e.ev)); if (each(i / 30) === false) break;
  } return ev;
}
let no = 1; const order = (q, w, kind = 'patrol', at = { x: q.x + 900, z: q.z - 900 }) => { w.job = { no: no++, kind, r: 600, load: 'air', target: null, ...at }; };

// ---- shapes of aircraft, to see that none ever touch: boxes for body, wings and tail
const BOX = { jet: [[0, 0, 1.6, 8.6], [0, 3, 6.8, 1.6], [0, 7.4, 4.3, 1.2]], jetFolded: [[0, 0, 1.6, 8.6], [0, 3, 4.3, 3], [0, 7.4, 4.2, 1.2]], heli: [[0, 0, 1.3, 5.5], [0, 8, 0.7, 3.4]] };
const boxes = (kind, x, z, h) => BOX[kind].map(([a, b, w, l]) => ({ x: x + a * Math.cos(h) - b * Math.sin(h), z: z + a * Math.sin(h) + b * Math.cos(h), h, w, l }));
function meet(a, b) { // two turned boxes
  for (const o of [a, b]) for (const [ux, uz] of [[Math.cos(o.h), Math.sin(o.h)], [-Math.sin(o.h), Math.cos(o.h)]]) {
    const r = (k) => k.w * Math.abs(Math.cos(k.h) * ux + Math.sin(k.h) * uz) + k.l * Math.abs(-Math.sin(k.h) * ux + Math.cos(k.h) * uz); if (Math.abs((a.x - b.x) * ux + (a.z - b.z) * uz) > r(a) + r(b)) return false;
  } return true;
}
const touch = (p, q) => p.some((a) => q.some((b) => meet(a, b)));
const isle = [{ x: (ISLAND.x[0] + ISLAND.x[1]) / 2, z: (ISLAND.z[0] + ISLAND.z[1]) / 2, h: 0, w: (ISLAND.x[1] - ISLAND.x[0]) / 2, l: (ISLAND.z[1] - ISLAND.z[0]) / 2 }];
function clash(q) { // the first pair on deck that touches
  const all = [['island', isle]]; for (const w of q.wing) if (w.at === 'deck' && !w.craft) { const s = SPOTS.find((o) => o.name === w.spot); all.push([w.spot, boxes(w.kind, s.x, s.z, s.h)]); }
  q.parked.forEach((v, i) => { if (v >= 0) { const p = PARKED[i]; all.push([`parked${i}`, boxes(p.kind === 'jet' ? 'jetFolded' : 'heli', p.x, p.z, p.h)]); } });
  for (const m of q.movers) if (m.y > DECK - 3) all.push([`${m.w.spot}:${m.act}`, boxes(m.kind, m.x, m.z, m.h)]);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (touch(all[i][1], all[j][1])) return `${all[i][0]} and ${all[j][0]}`; return null;
}

test('a place on deck is the same for the rules and for the picture', () => {
  const q = { x: 40, y: 1, z: -70, hdg: 0.8, pitch: 0.03, roll: -0.05 }, a = fromShip(q, { x: 12, y: 19, z: -80 }), b = hang(poseOf(q), { x: 12, y: 19, z: -80 }); for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(a[k] - b[k]) < 1e-9, k);
  const l = hang({ x: 0, y: 0, z: 0, h: 0.5, p: 0, r: 0 }, { x: 0, y: 0, z: 0, h: 0.3, p: 0.1, r: 0 }); assert.ok(Math.abs(l.h - 0.8) < 1e-9 && Math.abs(l.p - 0.1) < 1e-9);
});
test('every way over the deck stays on it, clear of the island and of all that stands there', () => {
  const jets = SPOTS.filter((s) => s.kind === 'jet'); let n = 0;
  const walk = (list, spot, what) => { for (const w of list) for (let s = 0; s <= w.len; s += 1) { const p = ways.along(w, s), me = boxes('jet', p.x, p.z, p.h); n++; assert.ok(onDeck(p.x, p.z), `${what} leaves the deck`); assert.ok(!touch(me, isle), `${what} at the island`);
    for (const o of SPOTS) if (o.name !== spot && !(what.includes('elev1') && o.name === 'j5') && !(what.includes('elev2') && o.name === 'h4')) assert.ok(!touch(me, boxes(o.kind, o.x, o.z, o.h)), `${what} touches ${o.name} at ${Math.round(p.x)}, ${Math.round(p.z)}`); } };
  for (const s of jets) { for (const c of [0, 1]) walk([ways.toCat(s.name, c)], s.name, `${s.name} to ${CATS[c].name}`); walk(ways.fromStrip(s.name), s.name, `strip to ${s.name}`); for (const e of ['elev1', 'elev2']) { walk(ways.between(s.name, e), s.name, `${s.name} to ${e}`); walk(ways.between(e, s.name), s.name, `${e} to ${s.name}`); } }
  // A helicopter towed to its spot, and turned there
  for (const s of SPOTS.filter((o) => o.kind === 'heli' && o.x < 0)) { const [w] = ways.heliWay(s.name), end = ways.along(w, w.len), at = []; for (let k = 18; k <= w.len; k++) at.push(ways.along(w, k)); for (let k = 0; k <= 1; k += 0.05) at.push({ ...end, h: end.h + (s.h - end.h) * k });
    for (const p of at) { const me = boxes('heli', p.x, p.z, p.h); for (const o of SPOTS) if (o.name !== s.name) assert.ok(!touch(me, boxes(o.kind, o.x, o.z, o.h)), `${s.name} touches ${o.name}`); PARKED.forEach((o, i) => assert.ok(o.kind === 'jet' || !touch(me, boxes('heli', o.x, o.z, o.h)), `${s.name} touches parked ${i} at ${Math.round(p.x)}, ${Math.round(p.z)}`)); } }
  assert.ok(n > 1000);
});
test('those that only stand there have room: on the deck, clear of each other, of the strip and of what moves beside them', () => {
  const all = PARKED.map((p) => [p, boxes(p.kind === 'jet' ? 'jetFolded' : 'heli', p.x, p.z, p.h)]);
  all.forEach(([p, b], i) => { assert.ok(onDeck(p.x, p.z)); assert.ok(!touch(b, isle)); for (let j = i + 1; j < all.length; j++) assert.ok(!touch(b, all[j][1]), `parked ${i} and ${j}`); for (const s of SPOTS) if (s.name !== p.not) assert.ok(!touch(b, boxes(s.kind, s.x, s.z, s.h)), `parked ${i} and ${s.name}`); });
});
test('a jet goes up from the catapult, does its job, lands with a wire, is pushed into its spot, armed, and goes up again', () => {
  const S = ship({ jets: 1, helis: 0, rearm: 60 }), { g, q } = S, [w] = q.wing, saw = []; order(q, w); let bad = null, top = 0;
  const ev = run(S, 700, (t) => { const s = w.craft ? (w.craft.act ?? w.craft.state) : w.at; if (saw.at(-1) !== s) saw.push(s); bad ??= clash(q); if (w.at === 'air') { top = Math.max(top, w.craft.y); if (w.craft.state === 'on' && w.job.kind !== 'home' && w.craft.left < 270 && !saw.includes('home')) w.job = null; } if (w.at === 'deck' && !w.craft && !w.job && w.ready >= 1) order(q, w); return !(saw.filter((o) => o === 'lift').length > 1); });
  const want = ['start', 'taxi', 'hook', 'shot', 'lift', 'come', 'on', 'home', 'final', 'trap', 'free', 'in', 'tug', 'push', 'deck', 'start']; let i = 0; for (const s of saw) if (s === want[i]) i++; assert.equal(i, want.length, saw.join(' '));
  assert.equal(bad, null); assert.ok(top > 150); assert.ok(ev.some((e) => e.e === 'catapult') && ev.some((e) => e.e === 'deckDown'));
});
test('the ship may turn meanwhile', () => { const S = ship({ jets: 1, helis: 0 }, 9), { q } = S, [w] = q.wing; order(q, w); let down = false; run(S, 420, () => { if (w.at === 'air' && w.craft.state === 'on') w.job = null; down ||= w.craft?.act === 'trap'; return !down; }, 0.6); assert.ok(down); });
for (const [name, fleet, seconds] of [['usual', {}, 900], ['large', { jets: 12, helis: 6, rearm: 60 }, 1500]]) test(`a ${name} air wing works for ${seconds / 60} minutes without two aircraft ever touching on deck`, () => {
  const S = ship(fleet, 3), { g, q } = S, trips = new Map(), was = new Map(); let bad = null, stuck = null, n = 0;
  run(S, seconds, (t) => {
    if (n++ % 6 === 0) bad ??= clash(q) && `${clash(q)} at ${Math.round(t)} s`;
    for (const w of q.wing) { if (w.at === 'deck' && !w.craft && !w.job && w.ready >= 1) order(q, w, 'patrol', { x: q.x + 1200 * Math.sin(w.n), z: q.z + 1200 * Math.cos(w.n) }); if (w.at === 'air' && w.kind === 'jet' && w.craft.state === 'on' && w.craft.left < 200) w.job = null; if (was.get(w.n) === 'air' && w.at === 'deck') trips.set(w.n, (trips.get(w.n) ?? 0) + 1); was.set(w.n, w.at); }
    for (const m of q.movers) if (m.t > 150) stuck ??= `${m.w.spot} ${m.act} ${Math.round(t)}`;
  }, 0.25);
  assert.equal(bad, null); assert.equal(stuck, null); const flown = q.wing.filter((w) => trips.get(w.n)); assert.equal(q.wing.filter((w) => w.at === 'lost').length, 0, 'lost some'); assert.ok(flown.length >= Math.min(q.wing.length, SPOTS.length), `only ${flown.length} came back: ${JSON.stringify(q.wing.map((w) => [w.spot, w.at, w.craft?.act ?? w.craft?.state, trips.get(w.n)]))}`);
});
const fly = (S, w, secs = 200) => { let up = false; run(S, secs, () => !(up = w.at === 'air' && ['on', 'move', 'dip'].includes(w.craft.state))); assert.ok(up, 'it never got up'); };
const wreck = (q, name) => { q.parts[CARRIER.parts.findIndex((p) => p[0] === name)] = 0; };
test('a helicopter goes up from its spot, dips where it was sent, lands on its spot again and is armed', () => {
  const S = ship({ jets: 0, helis: 1, rearm: 60 }), { q } = S, [w] = q.wing, saw = []; order(q, w, 'hunt', { x: q.x + 800, z: q.z }); let low = 99; run(S, 600, () => { const s = w.craft ? (w.craft.act ?? w.craft.state) : w.at; if (saw.at(-1) !== s) saw.push(s); if (w.at === 'air' && w.craft.state !== 'fall') { const c = w.craft, l = { x: c.x - q.x, z: c.z - q.z }; if (Math.hypot(l.x, l.z) < 60) low = Math.min(low, c.y); } return !(saw.length > 6 && w.at === 'deck' && !w.craft && w.ready >= 1); });
  for (const s of ['spin', 'lift', 'dip', 'home', 'land', 'stop']) assert.ok(saw.includes(s), `${s}: ${saw.join(' ')}`); assert.equal(w.at, 'deck'); assert.equal(w.ready, 1); assert.ok(low > DECK, `went down to ${low} beside the ship`);
});
test('without wires nobody lands: they wait, and when their fuel is gone they go into the sea', () => {
  const S = ship({ jets: 1, helis: 0 }), { q } = S, [w] = q.wing; order(q, w); fly(S, w); wreck(q, 'wires'); w.job = null; const ev = run(S, 900, () => w.at !== 'lost'); assert.equal(w.at, 'lost'); assert.ok(ev.some((e) => e.e === 'airDown' && e.why === 'fuel') && ev.some((e) => e.e === 'crash')); assert.equal(q.spot, undefined);
});
test('wires that are mended in time let them land', () => { const S = ship({ jets: 1, helis: 0 }), { q } = S, [w] = q.wing; order(q, w); fly(S, w); const i = CARRIER.parts.findIndex((p) => p[0] === 'wires'); q.parts[i] = 0.2; w.job = null; run(S, 60, () => { q.parts[i] = 0.2; }); assert.equal(w.at, 'air'); q.parts[i] = 1; run(S, 200, () => w.at !== 'deck'); assert.equal(w.at, 'deck'); });
test('with the bow catapults gone it goes up from the slanted deck, and with all of them gone it stays', () => {
  const S = ship({ jets: 1, helis: 0 }), { q } = S, [w] = q.wing; wreck(q, 'cat1'); wreck(q, 'cat2'); order(q, w); let used, bad = null; run(S, 120, () => { used = w.craft?.cat ?? used; bad ??= clash(q); return w.at !== 'air'; }); assert.equal(w.at, 'air'); assert.equal(used, 2); assert.equal(bad, null);
  const T = ship({ jets: 1, helis: 1 }); for (const c of ['cat1', 'cat2', 'cat3', 'cat4']) wreck(T.q, c); order(T.q, T.q.wing[0]); order(T.q, T.q.wing[1]); run(T, 60); assert.equal(T.q.wing[0].at, 'deck'); assert.equal(T.q.wing[1].at, 'air'); assert.equal(T.q.noLaunch, 'jet');
});
test('a jet that is hurt goes below, is mended, and comes back to its own spot', () => {
  const S = ship({ jets: 4, helis: 2, rearm: 60 }), { q } = S, w = q.wing[1], saw = new Set(); w.hp = 30; w.ready = 0; let bad = null; run(S, 400, () => { saw.add(w.at); if (w.craft) saw.add(w.craft.act); bad ??= clash(q); return !(saw.has('rise') && w.at === 'deck' && !w.craft); });
  assert.ok(saw.has('hangar') && saw.has('down') && saw.has('rise'), [...saw].join(' ')); assert.equal(w.hp, 100); assert.equal(w.spot, 'j2'); assert.equal(w.craft, null); assert.equal(bad, null); run(S, 12); assert.ok(q.el.every((v) => v === 0), String(q.el));
});
test('one in the hangar takes the place of one that is lost', () => { const S = ship({ jets: 9, helis: 0 }), { q } = S; order(q, q.wing[2]); fly(S, q.wing[2]); const c = q.wing[2].craft; down(S.g, c, 'a', 'sam'); assert.equal(q.wing[2].at, 'lost'); let bad = null; run(S, 200, () => { bad ??= clash(q); return !(q.wing[8].at === 'deck' && !q.wing[8].craft); }); assert.equal(q.wing[8].spot, 'j3'); assert.equal(q.wing[8].at, 'deck'); assert.equal(bad, null); });
test('one that misses the wires goes round again', () => { const S = ship({ jets: 1, helis: 0 }), { q } = S, [w] = q.wing, was = OPS.miss; order(q, w); fly(S, w); OPS.miss = 1; w.job = null; const saw = new Set(); run(S, 300, () => { const s = w.craft?.act ?? w.craft?.state; if (s === 'bolt') OPS.miss = 0; saw.add(s); return s !== 'free'; }); OPS.miss = was; assert.ok(saw.has('bolt') && saw.has('wave') && saw.has('free'), [...saw].join(' ')); });
test('the ship goes down with one on the way in: it does not land', () => { const S = ship({ jets: 1, helis: 1 }), { q, g } = S; for (const w of q.wing) order(q, w); fly(S, q.wing[0]); fly(S, q.wing[1]); q.wing[0].job = null; run(S, 200, () => q.wing[0].craft?.state !== 'final'); q.hull = 0; q.lost = true; run(S, 500); assert.ok(q.wing.every((w) => w.at === 'lost'), q.wing.map((w) => w.craft?.state).join()); assert.equal(g.aircraft.length, 0); });
test('what a player sees has no jumps, from the spot to the air and back', () => {
  const S = ship({ jets: 1, helis: 1, rearm: 60 }), { g, q } = S, [w, h] = q.wing, I = new Interpolator(), last = new Map(); let worst = 0, what = '', t0 = null, seen = 0; order(q, w); order(q, h, 'hunt', { x: q.x + 500, z: q.z }); const s = g.subs.get('a');
  run(S, 420, (t) => {
    if (w.at === 'air' && w.craft.state === 'on') w.job = null; Object.assign(s, { x: q.x + 500, y: 0, z: q.z }); const k = Math.round(t * 30); if (k % 3 !== 2) I.push(JSON.parse(JSON.stringify(g.snapshotFor('a'))), t); if (t < 1) return true;
    for (const f of [0, 0.5]) { const p = I.sample(t + f / 30), at = p.now; for (const a of p.ac) { const l = last.get(a.i), dt = l && at - l.at; if (l && dt > 0.012) { const v = [(a.x - l.x) / dt, (a.y - l.y) / dt, (a.z - l.z) / dt], j = l.v ? Math.hypot(v[0] - l.v[0], v[1] - l.v[1], v[2] - l.v[2]) : 0; if (a.dk !== undefined) seen++; if (j > worst) { worst = j; what = `${a.ak} ${a.dk} ${w.craft?.act ?? w.craft?.state} ${t.toFixed(1)}`; } last.set(a.i, { x: a.x, y: a.y, z: a.z, at, v }); } else if (!l) last.set(a.i, { x: a.x, y: a.y, z: a.z, at }); } } return true;
  }); assert.ok(seen > 500); assert.ok(worst < 14, `${worst.toFixed(1)} m/s at once: ${what}`);
});
test('two players over the wire: both see the same deck with the largest wing, and one who drops out in the middle of a launch comes back to all of it', () => {
  const conn = () => ({ open: true, busy: false, filler: new Filler(), most: 0, send(m) { const t = JSON.stringify(m); if (m.t === 's') { if (this.state) this.most = Math.max(this.most, t.length); this.state = this.filler.fill(JSON.parse(t)); } }, close() {} }), room = new Room('TEST', () => {}), host = conn(), guest = conn();
  room.add(host, 'A'); room.add(guest, 'B'); const p = guest.player; room.handle(host.player, { t: 'rules', rules: { ...START, bots: [], warships: 0, cargo: 0, fleet: { ...FLEET.usual, count: 1, jets: 12, helis: 6, escorts: 0, side: 'bots' } } }); room.handle(p, { t: 'ready', on: true, rev: room.rev }); room.handle(host.player, { t: 'start' }); clearInterval(room.timer); room.timer = 1;
  const g = () => room.game, q = () => carriers(g())[0], deck = (c) => c.state.da; const until = (f, most = 200) => { for (let i = 0; i < most * 30; i++) { for (const [n, s] of [...g().subs.values()].entries()) Object.assign(s, { x: q().x + 700 + n * 80, z: q().z, y: -2, orderY: -2, v: 0, thr: 0, hull: 100 }); g().torpedoes.length = 0; room.step(1 / 30); if (i % 2) room.sendSnapshots(); if (f()) return true; } return false; };
  assert.ok(until(() => q().movers.some((m) => m.act === 'shot'))); until(() => false, 0.1); assert.ok(deck(host).length > 0); assert.deepEqual(deck(guest), deck(host));
  room.disconnected(p, guest); clearTimeout(p.dropTimer); until(() => false, 15); const back = conn(); assert.equal(room.add(back, 'B', p.token), null); until(() => false, 0.2);
  assert.deepEqual(deck(back), deck(host)); assert.deepEqual(back.state.tr.find((t) => t.cvn).cvn, host.state.tr.find((t) => t.cvn).cvn);
  until(() => false, 40); assert.ok(back.most < 2500 && host.most < 2500, `${back.most} ${host.most}`); room.stop(); for (const o of room.players) clearTimeout(o.dropTimer);
});
test('the carts that drive over the deck, and what they tow, never touch an aircraft, nor leave the deck', () => {
  for (const [jets, helis, seed] of [[3, 2, 9], [12, 6, 5]]) {
    const S = ship({ jets, helis }, seed), { g, q } = S, T = newTraffic(), random = rng(seed); let trips = 0, out = false;
    run(S, 600, (t) => {
      for (const w of q.wing) if (w.at === 'deck' && !w.craft && !w.job && w.ready >= 1 && Math.round(t * 30) % 900 === 0) order(q, w); else if (w.at === 'air' && w.craft.state === 'on') w.job = null;
      const on = deckSeen(g, () => true), sp = SPOTS.map((s) => { const w = q.wing.find((o) => o.spot === s.name && o.at === 'deck' && !o.craft); return w ? Math.floor(w.ready * 9) : '-'; }).join(''); drive(T, { movers: on, landing: !!q.final, sp }, 1 / 30, random);
      const now = T.carts.some((c) => c.way); if (now && !out) trips++; out = now;
      for (const c of T.carts.flatMap((e) => (e.tow ? [e, e.tow] : [e]))) { assert.ok(onDeck(c.x, c.z), 'on deck'); const me = [{ x: c.x, z: c.z, h: c.h, w: 0.95, l: c.c ? 2.2 : 1.6 }]; // the second one tows something
        for (const m of q.movers) if (m.y > DECK - 3) assert.ok(!touch(me, boxes(m.kind, m.x, m.z, m.h)), `cart at ${Math.round(c.x)}, ${Math.round(c.z)} touches one that does ${m.act}`); for (const s of SPOTS) if (q.wing.some((w) => w.spot === s.name && w.at === 'deck' && !w.craft)) assert.ok(!touch(me, boxes(s.kind, s.x, s.z, s.h)), `cart touches ${s.name}`); assert.ok(!touch(me, [{ ...isle[0], x: isle[0].x + 1.5, w: isle[0].w - 1.5 }]), 'the wall of the island'); }
    }); assert.ok(trips >= 1, `${trips} trips`);
  }
});
