// Two people in one submarine, without a browser: the captain's side and a mate's side on a line that is only a list of functions
import { test } from 'node:test'; import assert from 'node:assert/strict';
globalThis.addEventListener ??= () => {};
const { createCaptain, createMate } = await import('../src/dev/aboard/share.js'), { createWatchbill } = await import('../src/dev/aboard/stations.js');
function pair() {
  const ends = [], line = () => { const e = { f: null, send: (m) => { for (const o of ends) if (o !== e) o.f?.(structuredClone(m)); }, take(f) { e.f = f; }, close() {} }; ends.push(e); return e; };
  const bill = createWatchbill().board('me', 'Captain'), log = [], keys = new Set(), captain = createCaptain(line(), bill, { boat: () => ({ map: 'm', layout: 'classic' }), picture: () => ({ state: { me: { x: 1 } } }), say: (t) => log.push(t), press: (c) => log.push(c), hold: (c, on) => (on ? keys.add(c) : keys.delete(c)), order: (k) => log.push(`order ${k}`) });
  const mates = [0, 1].map(() => { const got = { fed: 0, words: [], seat: null }, m = createMate(line(), { boat: (q) => { got.boat = q; }, feed: () => { got.fed++; }, seat: (post, how) => { got.seat = [post, how]; }, word: (t) => got.words.push(t) }); return { m, got }; });
  const go = (s) => { for (let t = 0; t < s; t += 0.05) { bill.step(0.05); bill.heard('me'); captain.step(0.05); for (const { m } of mates) if (!m.quiet) m.step(0.05, { at: [0, 0, 0], yaw: 0, speed: 0 }); } };
  go(2); return { bill, log, keys, captain, a: mates[0], b: mates[1], go };
}
test('two mates come aboard and see the boat', () => { const { bill, a, b } = pair(); assert.equal(bill.people.length, 3); for (const x of [a, b]) { assert.equal(x.got.boat.map, 'm'); assert.ok(x.got.fed > 3); } });
test('a mate steers only from the helm, and a key let go is let go', () => {
  const { a, keys, log } = pair(); a.m.send('key', { code: 'KeyD', down: true }); assert.equal(keys.size, 0); assert.equal(a.got.words.length, 1); a.m.send('sit', { post: 'helm' }); assert.deepEqual(a.got.seat, ['helm', 'ok']); a.m.send('key', { code: 'KeyD', down: true }); assert.ok(keys.has('KeyD')); a.m.send('key', { code: 'KeyD', down: false }); assert.equal(keys.size, 0);
  a.m.send('key', { code: 'Digit1', down: true }); assert.ok(!log.includes('Digit1'));
});
test('the captain cannot give an order that a mate has the station for, but may choose a target', () => { const { a, bill } = pair(); a.m.send('sit', { post: 'torpedoes' }); assert.equal(bill.taken('me', 'torpedo').id, a.m.id); assert.equal(bill.taken('me', 'pick'), null); assert.equal(bill.taken('me', 'speed'), null); assert.equal(bill.taken(a.m.id, 'torpedo'), null); });
test('a seat is asked for and handed over', () => { const { a, b, bill } = pair(); a.m.send('sit', { post: 'helm' }); b.m.send('sit', { post: 'helm' }); assert.deepEqual(b.got.seat, ['helm', 'asked']); a.m.send('give'); assert.equal(bill.holder('helm'), b.m.id); assert.deepEqual(b.got.seat, ['helm', 'ok']); });
test('somebody who goes silent lets go of the keys and the seat', () => { const { a, keys, bill, go, captain } = pair(); a.m.send('sit', { post: 'helm' }); a.m.send('key', { code: 'KeyA', down: true }); a.m.quiet = true; go(13); assert.equal(keys.size, 0); assert.equal(bill.holder('helm'), null); assert.equal(captain.mates.size, 1); });
