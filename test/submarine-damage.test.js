// The damage of the new submarine (src/dev/damage): what it says, how water lies in it, and its rules
import test from 'node:test';
import assert from 'node:assert/strict';
import next from '../src/dev/boats/next.js';
import { levelOf, upOf, vessels } from '../src/dev/damage/rooms.js';
import * as R from '../src/dev/damage/read.js';
import { SCENES, tried } from '../src/dev/damage/try.js';
import { toBoat } from '../src/dev/aboard/sway.js';

test('water stands higher the more there is, and level with the sea however the boat leans', () => {
  for (const v of vessels().values()) { assert.ok(v.holds > 300 && v.holds < 2000, v.id); let was = -9; for (let s = 0.02; s <= 1; s += 0.005) { const y = levelOf(v.id, s); assert.ok(y >= was - 1e-6 && y < 6.3, `${v.id} ${s}`); if (s > 0.15 && s < 0.9) assert.ok(y - was < 0.16, `${v.id} jumps at ${s}: ${y - was}`); was = y; } }
  const b = { p: -0.2, r: 0.1 }, up = upOf(b), same = toBoat({ x: 0, y: 0, z: 0, h: 0.7, ...b }, [0, 1, 0]); up.forEach((v, i) => assert.ok(Math.abs(v - same[i]) < 1e-9));
  const me = { ...b, dm: { w: { cruise: 0.3 } } }; assert.ok(R.waterOver(me, [0, -4, -37.5]) > R.waterOver(me, [0, -4, -24.5]) + 2, 'bow down: deeper in front'); assert.ok(R.waterOver(me, [3, -3, -31]) > R.waterOver(me, [-3, -3, -31]), 'leaning to starboard: deeper there'); assert.equal(R.waterOver(me, [0, -4, -20]), 0);
});
test('a whole boat says nothing and everything works', () => {
  const me = { p: 0, r: 0 }; assert.equal(R.hurt(me), false); assert.equal(R.wet(me, 'cruise.1'), null); assert.ok(R.works(me, 'cruise.3')); assert.equal(R.stateOf(me, 'pumps'), 'whole'); assert.equal(R.lampsOf(me, 'mess'), 1); assert.deepEqual(R.holesOf(me), []); assert.ok(R.isOpen(me, 'way.control-lobby') && !R.isOpen(me, 'door.cruise-command'));
});
test('the scenes to build against have the form of the message', () => {
  for (const name of Object.keys(SCENES)) for (const t of [0, 5, 30, 80, 200]) {
    const me = tried({ p: 0, r: 0 }, name, t), dm = me.dm; assert.deepEqual(JSON.parse(JSON.stringify(dm)), dm, name); for (const k of Object.keys(dm.p ?? {})) assert.ok(R.partOf(k), k); for (const k of Object.keys(dm.w ?? {})) assert.ok(next.rooms.some((r) => r.id === k)); for (const s of Object.values(dm.w ?? {})) assert.ok(s >= 0 && s <= 1);
    R.holesOf(me).forEach((h) => assert.ok(h.at.every(Number.isFinite))); R.teamsOf(me).forEach((q) => assert.ok(q.at.every(Number.isFinite)));
  }
  const me = tried({ p: 0, r: 0 }, 'breach', 40); assert.ok(!R.works(me, 'cruise.3') && R.works(me, 'cruise.4')); assert.ok(R.wet(me, 'cruise.3').deep > 0 && R.wet(me, 'cruise.1').deep < 0); assert.equal(R.works(tried({}, 'dark', 1), 'sonar'), false); assert.throws(() => tried({}, 'fire'));
});
