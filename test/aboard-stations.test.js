import test from 'node:test';
import assert from 'node:assert/strict';
import { AWAY, DUTIES, ORDERS, SILENT, SPLITS, STATIONS, createWatchbill, orderOf, orderOfAct, ownKey, ownersOf, stationOf } from '../src/dev/aboard/stations.js';
import next from '../src/dev/boats/next.js';

const crew = (n, ...seats) => { const w = createWatchbill(); for (let i = 0; i < n; i++) w.board('abcd'[i]); seats.forEach((p, i) => p && assert.equal(w.take('abcd'[i], p), 'ok')); return w; };
const ARMS = ['torpedo', 'load', 'guide', 'missile', 'hyper', 'icbm', 'pod', 'hatch', 'sam', 'anti', 'decoy', 'mine'];

test('every station stands at a real post, every order has an owner, every split covers all once', () => {
  const posts = new Set(next.posts.map((p) => p.id)); for (const s of Object.values(STATIONS)) for (const p of s.posts) assert.ok(posts.has(p), p);
  for (const o of ORDERS) for (const d of ownersOf(o)) assert.ok(DUTIES.includes(d)); for (const [n, l] of Object.entries(SPLITS)) { assert.equal(l.length, +n); assert.deepEqual(l.flat().sort(), [...DUTIES].sort()); }
  assert.equal(stationOf('flank'), 'sonar'); assert.equal(stationOf('galley'), null);
});
test('every order that the game can send has a station', async () => {
  const fs = await import('node:fs'), text = ['main.js', 'fly.js', 'jetfly.js'].map((f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('\n');
  for (const [, a] of text.matchAll(/\bact\('([a-zA-Z]+)'/g)) assert.ok(ORDERS.includes(orderOfAct(a)), a); assert.equal(orderOfAct('constructor') && ORDERS.includes(orderOfAct('constructor')), false);
});
test('alone everything may be ordered from anywhere, sitting or not', () => { for (const seat of [null, 'helm', 'table', 'damage']) { const w = crew(1, seat); for (const o of ORDERS) assert.equal(w.may('a', o), null, `${seat} ${o}`); } });
test('the helm never fires, whoever else is aboard and wherever they are', () => {
  const all = [null, ...DUTIES.flatMap((d) => STATIONS[d].posts.slice(0, 2))]; for (const b of all) for (const c of all) { if (b === 'helm' || c === 'helm' || (b && b === c)) continue; const w = crew(3, 'helm', b, c); for (const o of ARMS) assert.ok(w.may('a', o), `${o} with ${b}, ${c}`); assert.equal(w.may('a', 'speed'), null); }
});
test('with two, three and four people sitting as suggested, every order has somebody, and the trial splits come out', () => {
  for (const n of [2, 3, 4]) { const w = crew(n); for (let i = 0; i < n; i++) { const p = w.suggest('abcd'[i]); assert.ok(p); w.take('abcd'[i], p); } for (const o of ORDERS) assert.ok(w.lead(o), `${n} ${o}`); SPLITS[n].forEach((l, i) => assert.deepEqual(w.dutiesOf('abcd'[i]).sort(), [...l].sort(), `${n}: ${i}`)); }
});
test('whoever sits down takes the work from whoever stood in', () => { const w = crew(3, 'helm', 'table'); assert.equal(w.may('b', 'torpedo'), null); w.take('c', 'missiles'); assert.equal(w.may('b', 'torpedo'), 'other station'); assert.equal(w.may('c', 'torpedo'), null); assert.equal(w.may('b', 'ping'), null); w.stand('c'); assert.equal(w.may('b', 'torpedo'), null); });
test('a captain who sits nowhere has what nobody else has; anybody else has to sit down', () => { const w = crew(2, null, 'table'); assert.equal(w.may('a', 'speed'), null); assert.equal(w.may('a', 'torpedo'), 'other station'); w.stand('b'); assert.equal(w.may('b', 'torpedo'), 'no station'); assert.equal(w.may('a', 'torpedo'), null); });
test('two pilots share the helm, one has all of it', () => { const w = crew(2, 'helm'); assert.equal(w.may('a', 'depth'), null); w.take('b', 'depth'); assert.equal(w.may('a', 'depth'), 'other pilot'); assert.equal(w.may('a', 'rudder'), null); assert.equal(w.may('b', 'depth'), null); assert.equal(w.may('b', 'speed'), 'other pilot'); });
test('a taken seat is asked for and handed over, and two who sit change places', () => { const w = crew(3, 'helm', 'table'); assert.equal(w.take('c', 'helm'), 'asked'); assert.ok(w.give('a')); assert.equal(w.seatOf('c'), 'helm'); assert.equal(w.seatOf('a'), null); w.take('b', 'helm'); assert.ok(w.give('c')); assert.equal(w.seatOf('b'), 'helm'); assert.equal(w.seatOf('c'), 'table'); });
test('getting up gives the seat to whoever asked for it', () => { const w = crew(2, 'helm'); w.take('b', 'helm'); w.stand('a'); assert.equal(w.seatOf('b'), 'helm'); });
test('somebody silent loses the work at once and the seat later, and has both again if they come back in time', () => {
  const w = crew(2, 'table', 'helm'), wait = (s, both) => { for (let t = 0; t < s; t += 0.5) { w.step(0.5); w.heard('a'); if (both) w.heard('b'); } }; wait(SILENT + 1); assert.equal(w.charge('helm').by, 'crew'); assert.equal(w.size, 1); assert.equal(w.may('a', 'speed'), null); assert.equal(w.seatOf('b'), 'helm');
  w.heard('b'); assert.equal(w.may('b', 'speed'), null); assert.equal(w.may('a', 'speed'), 'other station'); wait(AWAY + 1); assert.equal(w.people.length, 1); assert.equal(w.seatOf('b'), null);
});
test('a seat kept for somebody whose line is broken can be taken by who needs it', () => { const w = crew(3, 'table', 'helm'); w.lose('b'); assert.equal(w.take('c', 'helm'), 'ok'); w.heard('b'); assert.equal(w.seatOf('b'), null); });
test('the same shot from two people is one shot, two shots from one person are two', () => { const w = crew(2); assert.ok(w.once('a', 'torpedo', 7)); assert.ok(!w.once('b', 'torpedo', 7)); assert.ok(w.once('a', 'torpedo', 7)); w.step(1.5); assert.ok(w.once('b', 'torpedo', 7)); });
test('a mate reads the same bill as the captain keeps', () => { const w = crew(3, 'helm', 'table'); w.take('c', 'helm'); const r = createWatchbill(); r.read(JSON.parse(JSON.stringify(w.state()))); assert.deepEqual(r.state(), w.state()); for (const id of 'abc') assert.deepEqual(r.dutiesOf(id), w.dutiesOf(id)); });
test('point and full stop go round all stations', () => { const w = crew(1); let p = null; const l = []; for (let i = 0; i < 5; i++) { p = w.next('a', 1); w.take('a', p); l.push(stationOf(p)); } assert.deepEqual(l, DUTIES); assert.equal(stationOf(w.next('a', -1)), 'sonar'); });
test('the keys are those of the game', () => { for (const [k, o] of [['Digit1', 'torpedo'], ['ShiftDigit2', 'hyper'], ['KeyF', 'ping'], ['Digit8', 'icbm'], ['KeyW', 'speed']]) assert.equal(orderOf(k), o); });
test('from outside the strike plan, the load of a jet and whatever one steers keep their keys, and nothing else is let through', () => {
  for (const k of ['Enter', 'NumpadEnter', 'KeyY']) { assert.ok(ownKey(k, k, { strike: 'plan' })); assert.ok(!ownKey(k, k)); assert.ok(!ownKey(k, k, { strike: 'cruise' })); } assert.ok(!ownKey('Digit2', 'Digit2', { strike: 'plan' }));
  for (const k of ['Digit1', 'Digit5']) { assert.ok(ownKey(k, k, { strike: 'jet' })); assert.ok(!ownKey(k, k)); } assert.ok(!ownKey('Digit6', 'Digit6', { strike: 'jet' }));
  for (const k of ['Space', 'KeyC', 'KeyW', 'KeyA']) { assert.ok(ownKey(k, k, { flying: true })); assert.ok(!ownKey(k, k)); } assert.ok(!ownKey('Digit1', 'Digit1', { flying: true }));
});
