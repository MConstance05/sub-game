// How aircraft and tugs move over a carrier's deck: on their wheels, with some weight, on the deck, and through the openings of the elevators
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { FLEET } from '../src/sim/rules.js';
import { carriers } from '../src/sim/carrier.js';
import { ways } from '../src/sim/flightdeck.js';
import { tugShown, YARD, route, newTugs, tugsSeen } from '../src/sim/decktugs.js';
import { liftAt } from '../src/sim/airwing.js';
import { wheelway, along, tugAt, WHEELS, TUG } from '../src/sim/deckway.js';
import { SPOTS, CATS, ELEVATORS, PARKED, ISLAND, DECK, HANGAR, STAND, RIDE, onDeck } from '../src/sim/carrierplan.js';
import { wrapAngle } from '../src/sim/constants.js';

const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// Real sizes from the models: [half across, from the middle to the nose, from the middle to the tail], as parts that lie at different heights
const BOX = { jet: [[1.6, 9.5, 9.5], [6.85, -0.5, 6], [4.3, -6.5, 9]], heli: [[1.3, 5.4, 6], [0.7, -5, 11.5]], tug: [[TUG.wide, TUG.front, TUG.back]] };
const parts = (kind, p, nose = 99) => BOX[kind].map(([w, a_, b], i) => { const a = i ? a_ : Math.min(a_, nose); return { x: p.x + Math.sin(p.h) * (a - b) / 2, z: p.z - Math.cos(p.h) * (a - b) / 2, h: p.h, w, l: (a + b) / 2 }; }); // nose: how far ahead it is low enough to meet a tug, whose top the tip of a jet's nose clears
const corners = (b) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [b.x + s * b.w * Math.cos(b.h) - t * b.l * Math.sin(b.h), b.z + s * b.w * Math.sin(b.h) + t * b.l * Math.cos(b.h)]);
const meet = (a, b) => ![a, b].some((o) => [[Math.cos(o.h), Math.sin(o.h)], [-Math.sin(o.h), Math.cos(o.h)]].some(([ux, uz]) => { const r = (k) => k.w * Math.abs(Math.cos(k.h) * ux + Math.sin(k.h) * uz) + k.l * Math.abs(-Math.sin(k.h) * ux + Math.cos(k.h) * uz); return Math.abs((a.x - b.x) * ux + (a.z - b.z) * uz) > r(a) + r(b); }));
const touch = (p, q) => p.some((a) => q.some((b) => meet(a, b))), isle = [{ x: (ISLAND.x[0] + ISLAND.x[1]) / 2, z: (ISLAND.z[0] + ISLAND.z[1]) / 2, h: 0, w: (ISLAND.x[1] - ISLAND.x[0]) / 2, l: (ISLAND.z[1] - ISLAND.z[0]) / 2 }];
const wall = [{ ...isle[0], x: isle[0].x + 1.35, w: isle[0].w - 1.35 }]; // the island is narrower along the deck than the box that aircraft keep clear of
const plate = (x, z) => onDeck(x, z) || ELEVATORS.some((e) => Math.abs(x - e.x) <= e.w / 2 && Math.abs(z - e.z) <= e.l / 2 + 0.6);
const axle = (p, kind) => [p.x - Math.sin(p.h) * WHEELS[kind].axle, p.z + Math.cos(p.h) * WHEELS[kind].axle];
// Every way over the deck: [what it is, its spot, its parts, which kind goes, whether a tug is there in each part]
const all = () => {
  const out = [], jets = SPOTS.filter((s) => s.kind === 'jet');
  for (const { name } of jets) { for (const c of [0, 1]) out.push([`${name} to ${CATS[c].name}`, name, [ways.toCat(name, c)], 'jet', []]); out.push([`strip to ${name}`, name, ways.fromStrip(name), 'jet', [false, true]]); for (const e of ['elev1', 'elev2']) out.push([`${name} to ${e}`, name, ways.between(name, e), 'jet', [true, true]], [`${e} to ${name}`, name, ways.between(e, name), 'jet', [true, true]]); }
  for (const { name } of SPOTS.filter((s) => s.kind === 'heli' && s.x < 0)) out.push([`elev3 to ${name}`, name, [ways.heliWay(name)], 'heli', [true]]); out.push(['elev1 to j5', 'j5', [ways.forward(0, 'j5')], 'jet', [true]]); return out;
};

test('an aircraft rolls on its wheels: its main axle goes only where it points, and it never turns on the spot', () => {
  for (const [what, , list, kind] of all()) for (const w of list) for (let s = 0.25; s < w.len; s += 0.25) {
    const a = along(w, s - 0.25), b = along(w, s), [ax, az] = axle(a, kind), [bx, bz] = axle(b, kind), h = a.h + wrapAngle(b.h - a.h) / 2, side = (bx - ax) * Math.cos(h) + (bz - az) * Math.sin(h);
    assert.ok(Math.abs(side) < 0.02, `${what} slides ${(side * 4).toFixed(3)} m for each metre at ${s} m`); assert.ok(Math.abs(wrapAngle(b.h - a.h)) / 0.25 < 1 / 3.2, `${what} turns too tightly at ${s} m`);
  }
});
test('the second part of a way begins where the first one ends, so nothing jumps when a tug begins to push', () => {
  for (const [what, , list] of all()) if (list[1]) { const a = along(list[0], list[0].len), b = along(list[1], 0); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.02 && Math.abs(wrapAngle(a.h - b.h)) < 0.01, what); }
});
test('a tug stays on the end of its towbar and on the deck, clear of the aircraft it moves, of all others and of the island', () => {
  for (const [what, spot, list, kind, tugs] of all()) list.forEach((w, i) => { if (!tugs[i]) return; let was = null; for (let s = 0; s <= w.len; s += 0.5) {
    const p = along(w, s), t = tugAt(p, kind), me = parts('tug', t), q = { x: t.x - Math.sin(t.h) * TUG.axle, z: t.z + Math.cos(t.h) * TUG.axle }; for (const [x, z] of corners(me[0])) assert.ok(plate(x, z), `${what}: the tug hangs over the edge at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    assert.ok(Math.abs(Math.hypot(t.hook[0] - t.from[0], t.hook[1] - t.from[1]) - WHEELS[kind].bar) < 1e-6); assert.ok(!touch(me, parts(kind, p, 8.2)), `${what}: the tug touches what it tows at ${s} m`); assert.ok(!touch(me, isle), `${what}: the tug at the island`);
    for (const o of SPOTS) if (o.name !== spot && !(what.includes('elev1') && o.name === 'j5') && !(what.includes('elev2') && o.name === 'h4')) assert.ok(!touch(me, parts(o.kind, o)), `${what}: the tug touches ${o.name}`);
    if (was) { const dx = q.x - was.x, dz = q.z - was.z, d = Math.hypot(dx, dz), side = dx * Math.cos((t.h + was.h) / 2) + dz * Math.sin((t.h + was.h) / 2); if (Math.abs(wrapAngle(t.h - was.h)) < 1) assert.ok(Math.abs(side) < 0.05 + d * 0.12, `${what}: the tug slides at ${s} m`); } was = { ...q, h: t.h };
  } });
});
test('a towed aircraft keeps its wheels on the deck and stays clear of all that is parked', () => {
  for (const [what, spot, list, kind] of all()) for (const w of list) for (let s = 0; s <= w.len; s += 0.5) { const p = along(w, s), W = WHEELS[kind], f = [Math.sin(p.h), -Math.cos(p.h)]; for (const [a, b] of kind === 'jet' ? [[W.nose, 0], [-W.axle, 1.6], [-W.axle, -1.6]] : [[-W.axle, 1.4], [-W.axle, -1.4], [-3.16, 0]]) assert.ok(plate(p.x + f[0] * a - f[1] * b, p.z + f[1] * a + f[0] * b), `${what}: a wheel leaves the deck at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    if (kind === 'heli') PARKED.forEach((o, i) => o.kind === 'heli' && assert.ok(!touch(parts('heli', p), parts('heli', o)), `${what} touches parked ${i}`)); for (const o of SPOTS) if (o.name !== spot && !(what.includes('elev1') && o.name === 'j5') && !(what.includes('elev2') && o.name === 'h4')) assert.ok(!touch(parts(kind, p), parts(o.kind, o)), `${what} touches ${o.name}`); }
});
test('all of an aircraft on an elevator goes through the opening in the deck: nose, wings, tail and wheels', () => {
  const riders = [...RIDE.map((r, n) => [n, n === 2 ? 'heli' : 'jet', r]), [1, 'heli', SPOTS.find((s) => s.name === 'h4')]];
  for (const [n, kind, r] of riders) { const e = ELEVATORS[n], out = Math.sign(e.x), W = WHEELS[kind];
    for (const b of parts(kind, r)) for (const [x, z] of corners(b)) { assert.ok(!onDeck(x, z) || (Math.abs(x - e.x) <= e.w / 2 && Math.abs(z - e.z) <= e.l / 2), `${kind} on ${e.name} would cut into the deck at ${x.toFixed(1)}, ${z.toFixed(1)}`); assert.ok((x - (e.x - out * e.w / 2)) * out > 0.2, `${kind} on ${e.name}: ${x.toFixed(1)} is under the deck`); }
    const f = [Math.sin(r.h), -Math.cos(r.h)]; for (const [a, b] of kind === 'jet' ? [[W.nose, 0], [-W.axle, 1.6], [-W.axle, -1.6]] : [[-W.axle, 1.4], [-W.axle, -1.4], [-3.16, 0]]) { const x = r.x + f[0] * a - f[1] * b, z = r.z + f[1] * a + f[0] * b; assert.ok(Math.abs(x - e.x) < e.w / 2 - 0.2 && Math.abs(z - e.z) < e.l / 2 - 0.2, `a wheel of the ${kind} is off ${e.name}`); } }
  assert.equal(liftAt(0), 0); assert.ok(Math.abs(liftAt(1) - 1) < 1e-9); assert.ok(liftAt(0.01) < 0.002 && liftAt(0.99) > 0.998); for (let k = 0; k < 1; k += 0.01) assert.ok(liftAt(k + 0.01) >= liftAt(k));
});
test('played: they gather speed and brake like something heavy, turn slowly, only turn as they roll, and only change height with the platform', () => {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: { heightAt: () => -400, lineBlocked: () => false }, random: rng(4), traffic: true, cargo: 0, fleet: { ...FLEET.usual, count: 1, escorts: 0, jets: 4, helis: 5, rearm: 60 } }), [q] = carriers(g), last = new Map(), seen = new Set(); let no = 1, bad = null;
  q.wing[1].hp = 30; q.wing[1].ready = 0; for (let i = 0; i < 420 * 30 && !bad; i++) {
    g.over = null; g.time = Math.max(g.time, 1); for (const o of g.subs.values()) Object.assign(o, { thr: 0, v: 0, x: 9000, z: 9000, y: -300, orderY: -300, hull: 100, alive: true }); q.lookIn = 1e9; if (!(q.steady > g.time)) q.order = { hdg: q.hdg, v: 7 }; g.tick(1 / 30); g.takeEvents();
    if (i === 3000) { q.wing[2].at === 'deck' && (q.wing[2].at = 'lost', q.wing[2].spot = null, q.wing[2].craft = null); const h = q.wing.find((w) => w.kind === 'heli' && w.spot === 'h2'); if (h?.at === 'deck' && !h.craft) { h.at = 'lost'; h.spot = null; } }
    for (const w of q.wing) { if (w.at === 'deck' && !w.craft && !w.job && w.ready >= 1 && w.n !== 2) w.job = { no: no++, kind: 'patrol', r: 600, load: 'air', target: null, x: q.x + 900, z: q.z - 900 }; if (w.at === 'air' && w.kind === 'jet' && w.craft.state === 'on') w.job = null; }
    for (const m of q.movers) { if (['trap', 'bolt', 'shot', 'stop', 'hook'].includes(m.act)) { last.delete(m.id); continue; } seen.add(m.act); const l = last.get(m.id), n = { x: m.x, y: m.y, z: m.z, h: m.h, v: 0, act: m.act }; last.set(m.id, n); if (!l) continue; const d = Math.hypot(n.x - l.x, n.z - l.z), turn = Math.abs(wrapAngle(n.h - l.h)); n.v = d * 30;
      const say = (t) => { bad ??= `${m.w.spot} ${l.act}/${m.act} ${t} at ${Math.round(g.time)} s`; }; if (l.moved && Math.abs(n.v - l.v) * 30 > 4.5) say(`changes its speed by ${((n.v - l.v) * 30).toFixed(1)} m/s2`); if (turn * 30 > 0.36) say(`turns ${(turn * 30).toFixed(2)} a second`); if (turn > 0.001 && d < turn * 2) say('turns on the spot'); if (Math.abs(n.y - l.y) > 1e-6 && d > 1e-6) say('rolls while the platform moves'); if (Math.abs(n.y - l.y) * 30 > 1.6) say('drops'); n.moved = true; }
  }
  assert.equal(bad, null); for (const a of ['taxi', 'in', 'tug', 'push', 'hitch', 'tow', 'down', 'below', 'wait', 'rise']) assert.ok(seen.has(a), `${a} was never seen`); assert.ok(HANGAR + STAND.jet < DECK);
});
test('played: the tugs find their way, never jump, never leave the deck and never run into an aircraft', () => {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: { heightAt: () => -400, lineBlocked: () => false }, random: rng(7), traffic: true, cargo: 0, fleet: { ...FLEET.usual, count: 1, escorts: 0, jets: 5, helis: 5, rearm: 60 } }), [q] = carriers(g), T = () => q.tugs ?? []; let no = 1, holds = 0, late = 0; const held = new Set(), last = [];
  q.wing[1].hp = q.wing[4].hp = 30; q.wing[1].ready = q.wing[4].ready = 0; for (let i = 0; i < 480 * 30; i++) {
    g.over = null; g.time = Math.max(g.time, 1); for (const o of g.subs.values()) Object.assign(o, { thr: 0, v: 0, x: 9000, z: 9000, y: -300, orderY: -300, hull: 100, alive: true }); q.lookIn = 1e9; if (!(q.steady > g.time)) q.order = { hdg: q.hdg, v: 7 }; g.tick(1 / 30); g.takeEvents();
    for (const w of q.wing) { if (w.at === 'deck' && !w.craft && !w.job && w.ready >= 1) w.job = { no: no++, kind: 'patrol', r: 600, load: 'air', target: null, x: q.x + 900, z: q.z - 900 }; if (w.at === 'air' && w.kind === 'jet' && w.craft.state === 'on') w.job = null; }
    T().forEach((t, k) => { const l = last[k] ?? t; last[k] = { ...t }; const what = `tug ${k} at ${t.x.toFixed(1)}, ${t.z.toFixed(1)} after ${Math.round(g.time)} s (${t.busy}, ${t.stage})`, d = Math.hypot(t.x - l.x, t.z - l.z);
      if (t.on && !l.on) { holds++; if (d > 0.5) late++; } else assert.ok(d < 0.3, `${what} jumps ${d.toFixed(2)} m`); if (t.low) return; for (const [x, z] of corners(parts('tug', t)[0])) assert.ok(plate(x, z), `${what} hangs over the edge`); assert.ok(!touch(parts('tug', t), wall), `${what} at the island`);
      for (const m of q.movers) if (m.y > DECK - 1 && !(t.on && t.busy === m.id)) assert.ok(!touch(parts('tug', t), parts(m.kind, m, 8.2).slice(0, t.v === 0 ? 1 : 3)) /* a wing passes over one that stands there */, `${what} touches one that does ${m.act}`); for (const s of SPOTS) if (q.wing.some((w) => w.spot === s.name && w.at === 'deck' && !w.craft)) assert.ok(!touch(parts('tug', t), parts(s.kind, s, 8.2)), `${what} touches ${s.name}`); if (t.on) held.add(t.busy); });
  }
  assert.ok(holds >= 6, `${holds} times`); assert.ok(late / holds < 0.1, `${late} of ${holds} came too late`);
});

test('played: a full wing keeps its pace, and no tug comes to stand in anybody\'s way for long', () => { // 15 minutes with twelve jets. Before tugs and aircraft moved like heavy things it was 12 to 13 round trips
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: { heightAt: () => -400, lineBlocked: () => false }, random: rng(3), traffic: true, cargo: 0, fleet: { ...FLEET.usual, count: 1, escorts: 0, jets: 12, helis: 6, rearm: 60 } }), [q] = carriers(g), was = new Map(); let no = 1, trips = 0, bumps = 0, under = 0, off = 0, winged = 0, nosed = 0;
  for (let i = 0; i < 900 * 30; i++) {
    g.over = null; g.time = Math.max(g.time, 1); for (const o of g.subs.values()) Object.assign(o, { thr: 0, v: 0, x: 9000, z: 9000, y: -300, orderY: -300, hull: 100, alive: true }); q.lookIn = 1e9; if (!(q.steady > g.time)) q.order = { hdg: Math.atan2(-q.x, q.z), v: Math.hypot(q.x, q.z) > 300 ? 7 : 5 }; g.tick(1 / 30); g.takeEvents();
    for (const w of q.wing) { if (w.at === 'deck' && !w.craft && !w.job && w.ready >= 1) w.job = { no: no++, kind: 'patrol', r: 600, load: 'air', target: null, x: q.x + 900, z: q.z - 900 }; if (w.at === 'air' && w.kind === 'jet' && w.craft.state === 'on' && w.craft.left < 200) w.job = null; const act = w.craft?.act ?? w.at; if (was.get(w) === 'push' && act === 'deck') trips++; was.set(w, act); }
    if (i % 6) continue; const T = q.tugs.filter((t) => !t.low); for (const [k, t] of T.entries()) {
      const me = parts('tug', t); for (const e of T.slice(k + 1)) if (touch(me, parts('tug', e))) bumps += 0.2; for (const m of q.movers) if (m.y > DECK - 1 && !(t.on && t.busy === m.id) && touch(me, parts(m.kind, m, 8.2).slice(0, 1))) under += 0.2; if (!plate(t.x, t.z)) off++; t.wing = t.parked && q.movers.some((m) => m.y > DECK - 1 && touch(me, parts(m.kind, m, 8.2))) ? (t.wing ?? 0) + 0.2 : 0; winged = Math.max(winged, t.wing); /* a wing tip that rolls past over one is fine, one that stays there is not */ if (!t.on && SPOTS.some((p) => q.wing.some((w) => w.spot === p.name && w.at === 'deck' && !w.craft) && touch(me, parts(p.kind, p, 8.2).slice(0, 1)))) nosed += 0.2; }
  }
  assert.ok(trips >= 10, `only ${trips} round trips`); assert.ok(under < 3, `tugs under the bodies of aircraft for ${under.toFixed(1)} s`); assert.ok(bumps < 12, `tugs in each other for ${bumps.toFixed(1)} s`); assert.equal(off, 0, 'over the edge'); assert.ok(winged < 3, `a wing over a tug in its place for ${winged.toFixed(1)} s`); assert.ok(nosed < 2, `tugs against parked aircraft for ${nosed.toFixed(1)} s`);
});

test('a tug finds a way round to the last spot at the stern, and says in which place it waits', () => {
  const p = along(ways.fromStrip('j8')[1], 0), t = tugAt(p, 'jet'), way = route([13.9, 92], [t.x, t.z + 1], [['jet', p]]); assert.ok(way, 'no way'); for (const [x, z] of way) assert.ok(plate(x, z), `${x}, ${z} is not on the deck`);
  const list = newTugs(); assert.equal(tugsSeen(list), undefined); list[0].parked = false; assert.deepEqual(tugsSeen(list).slice(1), [0, 0, 0, 0, 0]); [list[1].home, list[2].home] = [list[2].home, list[1].home]; assert.deepEqual(tugsSeen(list).slice(1, 4), [3, 2, 0]);
});

test('played: a tug that breaks down in the middle of the lane, and jets that have to go below, never bring the deck to a standstill', () => {
  const chance = rng(5), g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: { heightAt: () => -400, lineBlocked: () => false }, random: rng(1), traffic: true, cargo: 0, fleet: { ...FLEET.usual, count: 1, escorts: 0, jets: 12, helis: 6, rearm: 60 } }), [q] = carriers(g), was = new Map(); let no = 1, last = 0, pause = 0, nail = null;
  for (let i = 0; i < 1500 * 30; i++) {
    g.over = null; g.time = Math.max(g.time, 1); for (const o of g.subs.values()) Object.assign(o, { thr: 0, v: 0, x: 9000, z: 9000, y: -300, orderY: -300, hull: 100, alive: true }); q.lookIn = 1e9; if (!(q.steady > g.time)) q.order = { hdg: Math.atan2(-q.x, q.z), v: Math.hypot(q.x, q.z) > 300 ? 7 : 5 };
    if (q.tugs && (!nail || g.time > nail.end)) { const free = q.tugs.filter((t) => !t.low && !t.on); nail = free.length ? { t: free[Math.floor(chance() * free.length)], x: 5 + chance() * 9, z: -30 + chance() * 160, end: g.time + 400 } : null; if (nail) Object.assign(nail.t, { parked: false, still: false, stage: 0, way: null }); }
    if (nail && !nail.t.on) Object.assign(nail.t, { x: nail.x, z: nail.z, v: 0 }); g.tick(1 / 30); g.takeEvents();
    for (const w of q.wing) { if (w.at === 'deck' && !w.craft && !w.job && w.ready >= 1) w.job = { no: no++, kind: 'patrol', r: 600, load: 'air', target: null, x: q.x + 900, z: q.z - 900 }; if (w.at === 'air' && w.kind === 'jet' && w.craft.state === 'on') { if (w.craft.left < 200) w.job = null; if (chance() < 0.0002) w.craft.hp = 35; } const act = w.at === 'air' ? w.craft.state : w.craft?.act; if (w.kind === 'jet' && act !== was.get(w) && (act === 'lift' || act === 'trap')) last = g.time; was.set(w, act); }
    pause = Math.max(pause, g.time - last);
  }
  assert.ok(pause < 300, `nothing took off or landed for ${Math.round(pause)} s`);
});

test('where a tug is drawn: in its place, in the place of another, on its way, or while it holds an aircraft', () => {
  const home = YARD[0], to = (e) => tugShown(e, home); for (const e of [undefined, 0, [14], [1234]]) assert.deepEqual(to(e), [...home.slice(0, 3), 0]); // the number of an aircraft isn't the number of a place
  assert.deepEqual(to(4), [...YARD[3].slice(0, 3), 0]); assert.deepEqual(to([1, 2, 3, 0.4]), [1, 2, 3, 0.4]);
  const t = newTugs(); t[1].turned = true; assert.equal(tugsSeen(t)[1], -2); assert.deepEqual(to(-2), [...YARD[1].slice(0, 2), YARD[1][2] + Math.PI, 0]); assert.deepEqual(to(-99), [home[0], home[1], home[2] + Math.PI, 0]); // it came from ahead, and stands the other way round
});

// Two that need the same piece of the deck, put there as they stood when they once waited for each other for good. Both have to get away
const standoff = (put, seconds) => {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: { heightAt: () => -400, lineBlocked: () => false }, random: rng(2), traffic: true, cargo: 0, fleet: { ...FLEET.usual, count: 1, escorts: 0, jets: 6, helis: 2, rearm: 600 } }), [q] = carriers(g), step = () => { g.over = null; g.time = Math.max(g.time, 1); for (const o of g.subs.values()) Object.assign(o, { thr: 0, v: 0, x: 9000, z: 9000, y: -300, orderY: -300, hull: 100, alive: true }); q.lookIn = 1e9; if (!(q.steady > g.time)) q.order = { hdg: 0, v: 5 }; g.tick(1 / 30); g.takeEvents(); }; step(); for (const w of q.wing) { w.ready = 0; w.arm = 0; w.job = null; }
  const jets = q.wing.filter((w) => w.kind === 'jet' && w.at === 'deck' && !w.craft), add = (w, way, s, more) => { const p = way ? along(way, s) : more, m = { id: g.nextId++, w, kind: 'jet', x: p.x, y: DECK + STAND.jet, z: p.z, h: p.h, p: 0, v: 0, a: 0, s, t: 60, order: q.turnNo++, turn: q.turnNo, far: Infinity, look: 0, way, ...more }; w.craft = m; w.job = { no: 1, kind: 'patrol', r: 600, load: 'air', target: null, x: q.x + 900, z: q.z - 900 }; q.movers.push(m); return m; };
  const two = put(q, jets, add), at = two.map((m) => m.act), gone = two.map(() => null); for (let i = 0; i < seconds * 30 && gone.includes(null); i++) { step(); two.forEach((m, k) => { if (m.act !== at[k]) gone[k] ??= g.time; }); } return gone;
};
test('a jet on an elevator and one that rolls past it to the catapult do not wait for each other for good', () => {
  assert.ok(!standoff((q, jets, add) => { const [up, by] = [jets.find((w) => w.spot === 'j2'), jets.find((w) => w.spot === 'j4')], c = CATS[0], way = wheelway([[10.8, 19.6], [12, 9.7], [c.from[0] - Math.sin(c.hdg) * 22, c.from[1] + Math.cos(c.hdg) * 22], c.from]) /* as one rolls that turned to another catapult on the way: closer by the elevator */, s = Array.from({ length: 60 }, (_, k) => k).find((k) => along(way, k).z < -11); way.stop = way.len - 33; return [add(up, ways.between('elev1', 'j2')[0], 0, { act: 'rise', turn: undefined, lift: 0, folded: 1, tug: 1, then: ways.between('elev1', 'j2')[1] }), add(by, way, s, { act: 'taxi', cat: 0, dir: 'out', th: 0.3, load: 'air' })]; }, 240).includes(null));
});
test('a jet that has landed and one on its way to the slanted catapult do not wait for each other for good', () => {
  assert.ok(!standoff((q, jets, add) => { const [down, by] = [jets.find((w) => w.spot === 'j6') ?? jets.at(-1), jets.find((w) => w.spot === 'j1')], way = ways.toCat('j1', 2); return [add(down, null, 0, { x: -15.9, z: 14.9, h: -0.15, act: 'free', turn: undefined, onStrip: true, hook: 0 }), add(by, way, way.stop, { act: 'taxi', cat: 2, dir: 'out', th: 0.3, load: 'air', crossing: true })]; }, 240).includes(null));
});
