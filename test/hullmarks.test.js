import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { DENT } from '../src/sim/constants.js';

const flat = { heightAt: () => -400, lineBlocked: () => false };
const seeded = (s = 1) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
function boats() {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: flat, random: seeded() }); g.time = 0;
  const a = g.subs.get('a'), b = g.subs.get('b'); Object.assign(a, { x: 0, z: 900, y: -60, hdg: 0, v: 0 }); Object.assign(b, { x: 0, z: 0, y: -60, hdg: 0, v: 0 }); return { g, a, b };
}
const blast = (x, y = -60, z = 0) => ({ x, y, z, owner: 'a' });

test('a torpedo that goes off beside a boat dents the side that faces it, and takes nothing off its hull', () => {
  const { g, b } = boats(), hull = b.hull; g.burst(blast(20));
  assert.equal(b.scars.length, 0); assert.equal(b.dents.length, 1); assert.equal(b.hull, hull); assert.equal(b.flood, 0);
  const [z, angle, size, deep] = b.dents[0]; assert.ok(Math.abs(z) < 1 && Math.abs(angle - Math.PI / 2) < 0.1 && size > 2 && deep > 0);
  g.burst(blast(-(DENT.near + 20))); assert.equal(b.dents.length, 1, 'too far off to leave a mark');
  g.burst(blast(-8)); assert.equal(b.dents.length, 2); assert.ok(b.dents[1][1] < 0 && b.dents[1][3] > deep, 'nearer is deeper');
});

test('it takes real damage to make a hole; less leaves a dent', () => {
  const { g, b } = boats();
  g.strike(b, DENT.hole - 1, 'a', 'rocket', 1, blast(6)); assert.equal(b.scars.length, 0); assert.equal(b.dents.length, 1);
  g.strike(b, 37, 'a', 'torpedo', 1, blast(-6, -60, 20)); assert.equal(b.scars.length, 1); assert.equal(b.dents.length, 1);
  g.strike(b, 37, 'a', 'torpedo', 1, blast(6)); assert.equal(b.scars.length, 2); assert.equal(b.dents.length, 0, 'a hole takes the place of the dent it is made in');
});

test('blasts in one place deepen one dent, there are only so many, and everyone is sent the same ones', () => {
  const { g, b } = boats(); g.burst(blast(20)); const [first] = b.dents; g.burst(blast(20)); assert.equal(b.dents.length, 1); assert.ok(b.dents[0][3] > first[3]);
  for (let i = 0; i < 30; i++) g.burst(blast(i % 2 ? 9 : -9, -60 + (i % 5) * 3, -40 + i * 2.6)); assert.ok(b.dents.length <= DENT.most);
  b.alive = true; const own = g.snapshotFor('b').me.dt; g.subs.get('a').alive = false; const seen = g.snapshotFor('a').c.find((c) => c.k === 'b').dt; assert.deepEqual(own, seen); assert.ok(own.length > 1);
});

test('plating is made finer only near a mark, without gaps along the edges two triangles share', async () => {
  const THREE = await import('three'), { refined, refinedNear } = await import('../src/view/refine.js'), flatSheet = new THREE.PlaneGeometry(40, 10, 4, 1), fine = refined(flatSheet, () => 1);
  const area = (g) => { const p = g.attributes.position, x = g.index.array; let s = 0; for (let i = 0; i < x.length; i += 3) s += ((p.getX(x[i + 1]) - p.getX(x[i])) * (p.getY(x[i + 2]) - p.getY(x[i])) - (p.getX(x[i + 2]) - p.getX(x[i])) * (p.getY(x[i + 1]) - p.getY(x[i]))) / 2; return s; };
  const near = refinedNear(fine, [[-20, 0, 0, 3]]); for (const g of [fine, near]) assert.ok(Math.abs(area(g) - 400) < 0.01); assert.ok(near.index.count < fine.index.count / 2 && near.index.count > flatSheet.index.count);
  const edges = new Map(), x = fine.index.array; for (let i = 0; i < x.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const k = [x[i + a], x[i + b]].sort((p, q) => p - q).join(); edges.set(k, (edges.get(k) ?? 0) + 1); }
  const p = fine.attributes.position, rim = (i) => Math.abs(Math.abs(p.getX(i)) - 20) < 1e-4 || Math.abs(Math.abs(p.getY(i)) - 5) < 1e-4; for (const [k, n] of edges) if (n === 1) assert.ok(k.split(',').every((i) => rim(+i)));
});
