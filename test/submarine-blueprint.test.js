// The damage blueprint is drawn from the description of the boat and the damage of the snapshot (src/dev/damage/blueprint.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import next from '../src/dev/boats/next.js';
import { openings } from '../src/dev/boats/openings.js';
import { drawing, headline, toneOf, workOf } from '../src/dev/damage/blueprint.js';
import { SCENES, tried } from '../src/dev/damage/try.js';

const whole = { y: -60, p: 0, r: 0, hull: 100, cr: 330 };
test('a whole boat is a quiet drawing: no colour, no words, every door and tube in its place', () => {
  const small = drawing(whole), big = drawing(whole, { big: true }); assert.equal(headline(whole), ''); assert.ok(!/ (warn|bad|gone|disabled|destroyed)/.test(big.replace(/<title>.*?<\/title>/g, ''))); assert.ok(small.length < 5000, `${small.length}`);
  for (const r of next.rooms) assert.ok(small.includes(`data-room="${r.id}"`), r.id); for (const o of openings(next).filter((q) => q.kind === 'door')) assert.ok(big.includes(`data-door="${o.id}"`), o.id); for (const p of next.parts.filter((q) => /^(silo|cruise|sam|anti|tube)\.\d+$/.test(q.id))) assert.ok(big.includes(`data-part="${p.id}"`), p.id);
});
test('every state of damage can be drawn, and says what is most urgent', () => {
  for (const name of Object.keys(SCENES)) for (const t of [0, 5, 20, 50, 90]) { const me = tried(whole, name, t), s = drawing(me, { big: true, pick: 'cruise' }) + drawing(me) + headline(me) + JSON.stringify(workOf(me)); assert.ok(!/NaN|undefined|Infinity/.test(s), `${name} ${t}`); }
  const me = tried(whole, 'breach', 20); assert.equal(headline(me), 'Hull breach, forward missiles'); assert.equal(toneOf(me, 'cruise'), 'bad'); assert.equal(toneOf(me, 'silos'), ''); assert.match(drawing(me), /class="water"/); assert.match(drawing(me), /class="hole"/); assert.match(drawing(tried(whole, 'breach', 80)), /class="patch"/);
});
