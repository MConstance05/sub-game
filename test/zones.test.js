// The zones of the new submarine: every place belongs to one, they hang together, and only what is seen through open doors is drawn
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PerspectiveCamera, Matrix4 } from 'three';
import next from '../src/dev/boats/next.js';
import { ZONES, zoneAt, portalsOf, seen } from '../src/dev/aboard/zones.js';
import { bodyOf, reach, space } from '../src/dev/boats/fit.js';
const portals = portalsOf(next), look = (at, yaw) => { const c = new PerspectiveCamera(68, 16 / 9, 0.035, 120); c.position.set(...at); c.rotation.set(0, -yaw, 0, 'YXZ'); c.updateMatrixWorld(); return new Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).elements; };

test('every finished room is a zone, and every post and ladder stands in one', () => {
  for (const f of fs.readdirSync('src/assets/aboard').filter((n) => n.endsWith('.bin') && n !== 'hull.bin')) assert.ok(ZONES.some((z) => `${z.id}.bin` === f), f);
  for (const p of next.posts) assert.ok(zoneAt(p.at[0], p.at[1] + 1.5, p.at[2]), p.id);
});
test('from the control room every zone with a floor can be reached through doors and ladders', () => {
  const been = new Set(['control']); for (let n = 0; n < been.size; n++) for (const q of portals) { const id = [...been][n]; if (q.a === id) been.add(q.b); if (q.b === id) been.add(q.a); } assert.deepEqual(ZONES.map((z) => z.id).filter((id) => !been.has(id)), []);
});
test('a shut door hides what is behind it, an open one shows it only when somebody looks that way', () => {
  const at = [0, 4.56, -22], to = (yaw, open) => [...seen(portals, at, look(at, yaw), () => open).keys()]; assert.deepEqual(to(0, false), ['control']); assert.ok(to(0, true).includes('cruise.1')); assert.ok(!to(Math.PI, true).includes('cruise.1')); assert.ok(to(Math.PI, true).includes('lobby'));
});

test('with what is modelled in the rooms in the way, everything can still be reached', () => {
  const solids = JSON.parse(fs.readFileSync(new URL('../src/dev/aboard/solids.json', import.meta.url))), boat = { ...next, parts: [...next.parts, ...Object.values(solids).flat().map((box, i) => ({ id: `solid.${i}`, box }))] }; // made by tools/boat/clear.mjs
  for (const h of [1.66, 1.92]) { const was = reach(next, bodyOf(h)), now = reach(boat, bodyOf(h)); assert.deepEqual(now.places, was.places); assert.equal(now.ladders.length, next.ladders.length); for (const p of next.posts) assert.ok(now.near(...p.at, 0.8), p.id); assert.ok(now.area > was.area * 0.85); }
});

test('the crew on rounds walks through nothing, in rooms that exist', () => {
  const text = fs.readFileSync(new URL('../src/dev/aboard/crew.js', import.meta.url), 'utf8'), solids = JSON.parse(fs.readFileSync(new URL('../src/dev/aboard/solids.json', import.meta.url))), s = space({ ...next, parts: [...next.parts, ...Object.values(solids).flat().map((box, i) => ({ id: `solid.${i}`, box }))] }), who = bodyOf(1.8, 0.24); let n = 0;
  for (const [, zone, y, round] of text.matchAll(/below\('([\w.]+)', ([-\d.]+), \d+, '\w+', \{ round: (\[\[.*?\]\]) \}/g)) { n++; assert.ok(ZONES.some((z) => z.id === zone), zone); const l = JSON.parse(round.replaceAll("'", '"')); l.forEach((a, i) => { const b = l[(i + 1) % l.length]; for (let k = 0; k <= 30; k++) { const x = a[0] + ((b[0] - a[0]) * k) / 30, z = a[1] + ((b[1] - a[1]) * k) / 30, hit = s.stops(x, +y, z, who); assert.equal(hit, null, `${zone} at ${x.toFixed(2)}, ${z.toFixed(2)}: ${hit?.what} ${hit?.part?.id}`); } }); }
  assert.ok(n >= 7);
});
