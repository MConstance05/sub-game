// Those who were hurt aboard: who it is follows from what the host tells of the boat, they stay down, and get up again only in a new match
import test from 'node:test';
import assert from 'node:assert/strict';
import { casualties, room } from '../src/dev/aboard/crew/fallen.js';
import { partOf } from '../src/dev/damage/read.js';

const ways = { fits: (x) => Math.abs(x) < 1.2 }, person = (id, [x, y, z], o = {}) => ({ id, x, y, z, h: 0, at: 1, aimHome: { key: 'home', x, y, z, h: 0 }, f: { seat: null, lies: null, rise: 2, ...o } });
function scene() {
  const b = partOf('desk.sonar').bounds, by = [(b[0] + b[3]) / 2, 2.9, b[5] + 0.4], list = [person('sits', by, { seat: {}, rise: 0 }), person('stands', by), person('far', [0, 2.9, by[2] + 9]), person('below', [by[0], -2.2, by[2]]), { ...person('mate', by), other: true }, { ...person('team', by), team: 0 }], put = [];
  const minds = { put: (p, aim) => { put.push([p.id, aim.key]); Object.assign(p, { aim, x: aim.x, y: aim.y, z: aim.z }); } }; return { list, put, step: casualties({ list, ways, minds, away: new Set(), take: (p, o) => { p.does = o; } }) };
}
test('whoever is at a machine when it is destroyed stays there, others do not', () => {
  const { list, step } = scene(); step({ dm: { p: { 'desk.sonar': 2 } } }); assert.ok(list.every((p) => !p.still)); step({ dm: { p: { 'desk.sonar': 3 } } }); assert.deepEqual(list.map((p) => p.still ?? null), ['seat', 'deck', null, null, null, null]);
});
test('a machine that only stands in water hurts nobody, and a new match has everybody up again', () => {
  const a = scene(); a.step({ dm: { p: { 'desk.sonar': 3 }, wo: ['desk.sonar'] } }); assert.ok(a.list.every((p) => !p.still));
  const b = scene(); b.step({ dm: { p: { 'desk.sonar': 3 } } }); b.step({}); assert.ok(b.list.every((p) => !p.still)); assert.deepEqual(b.put.filter(([, k]) => k === 'home').map(([i]) => i), ['sits', 'stands']);
});
test('somebody lies where there is floor for it', () => { const q = room({ fits: (x, y, z) => Math.abs(z) < 0.5 }, { x: 0, y: 0, z: 0, h: 0 }); assert.ok(Math.abs(Math.cos(q.h)) < 0.6, 'along the gap'); });
