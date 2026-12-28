// Flames on a ship stand on its steel and nowhere else, and go out when that has gone
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { skinOf } from '../src/view/shipholes.js';
import { damageUniforms } from '../src/view/shipdamage.js';
import { tornPlate } from '../src/view/tornplate.js';
import { footing, step, stand } from '../src/view/footing.js';

// A plain ship, 200 m long and 30 wide with its deck at 10, and a house on it (piece 3)
const ship = () => {
  const parts = [[30, 20, 200, 0, 0, 0, 0], [10, 12, 14, 0, 16, 20, 3]], pos = [], piece = [], index = [];
  for (const [a, b, c, x, y, z, id] of parts) { const g = new THREE.BoxGeometry(a, b, c, 1, 1, 1).translate(x, y, z), n = pos.length / 3; pos.push(...g.attributes.position.array); for (let i = 0; i < g.attributes.position.count; i++) piece.push(id); index.push(...[...g.index.array].map((i) => i + n)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('_piece', new THREE.Float32BufferAttribute(piece, 1)); g.setIndex(index);
  const o = new THREE.Group(), fore = new THREE.Group(), aft = new THREE.Group(), u = o.userData, skin = skinOf(g); o.add(fore, aft);
  Object.assign(u, { steel: skin, hits: damageUniforms({ value: 0 }), cutAt: null, rims: [], closed: 9, wide0: () => 15, partAt: (z) => (u.cutAt !== null && z > u.cutAt ? aft : fore) }); return { o, u, aft, fore, skin };
};
let now = 0; const seek = (o, at, R, q = {}) => { let f; for (let i = 0; i < 400; i++) f = footing(o, 'fire', at, R, q, (now += 0.03)); return f; };
const onSteel = ({ x, y, z }) => { const near = (v, w) => Math.abs(v - w) < 0.3; return (near(y, 10) && Math.abs(x) < 15.3) || (near(Math.abs(x), 15) && y < 10.3) || (near(y, 22) && Math.abs(x) < 5.3 && Math.abs(z - 20) < 7.3) || (y > 9.7 && y < 22.3 && ((near(Math.abs(x), 5) && Math.abs(z - 20) < 7.3) || (near(Math.abs(z - 20), 7) && Math.abs(x) < 5.3))); };
const hit = (s, x, y, z, w) => { const n = s.u.hits.uCount.value++; s.u.hits.uHits.value[n].set(x, y, z, w); s.u.hits.uKinds.value[n] = 1; s.u.rims.push(tornPlate([x, y, z], w, 1, { skin: s.skin })?.userData.rim ?? []); };

test('every flame stands on the ship, also when the fire is inside it or by the edge of the deck', () => {
  for (const at of [[0, 10, -40], [14, 10, -40], [13, 4, -40], [0, 16, 20], [4, 11, 11]]) {
    const s = ship(), f = seek(s.o, new THREE.Vector3(...at), 4), p = new THREE.Vector3(), n = new THREE.Vector3(); s.o.updateMatrixWorld(true); assert.ok(f.holds.length > 20, `${at}: ${f.holds.length}`);
    for (let i = 0; i < 300; i++) { const h = step(s.o, f, 4); assert.ok(stand(s.o, h, p, n)); assert.ok(onSteel(p), `${at}: ${p.toArray().map((v) => v.toFixed(1))}`); }
  }
});
test('nothing burns over a hole, but its edge does', () => {
  const s = ship(), at = new THREE.Vector3(0, 10, -40), was = seek(s.o, at, 5), before = [...was.holds]; hit(s, 0, 10, -40, 5); const f = seek(s.o, at, 5, { ht: [[0, 10, -40, 5, 1]] });
  assert.ok(f.holds.some((h) => h.rim)); assert.ok(before.some((h) => h.dead)); const p = new THREE.Vector3(); for (const h of before) if (h.dead) assert.equal(stand(s.o, h, p), false);
  for (let i = 0; i < 300; i++) { const h = step(s.o, f, 5); assert.ok(Math.hypot(h.p.x * 0.55, (h.p.z + 40) * 0.85) / 5 > 0.2, 'in the middle of the hole'); }
});
test('flames go out with a part that has been torn off, and stay on their own half of a broken ship', () => {
  const s = ship(), at = new THREE.Vector3(0, 20, 20), f = seek(s.o, at, 4), on = f.holds.filter((h) => h.id === 3); assert.ok(on.length > 10); seek(s.o, at, 4, { tn: 1 << 3 }); assert.ok(on.every((h) => h.dead)); assert.ok(f.holds.every((h) => h.id !== 3));
  const b = ship(), mid = new THREE.Vector3(0, 10, -30); b.u.cutAt = -30; b.aft.position.y = -3; b.o.updateMatrixWorld(true); const g = seek(b.o, mid, 14), p = new THREE.Vector3(); assert.ok(g.holds.some((h) => h.aft) && g.holds.some((h) => !h.aft));
  for (const h of g.holds) if (h.n.y > 0.9) { stand(b.o, h, p); assert.ok(Math.abs(p.y - (h.aft ? 7 : 10)) < 0.1); }
});
test('nothing burns on a thin rail, where it would seem to float', () => {
  const g = new THREE.BoxGeometry(0.2, 0.2, 40).translate(0, 14, 0), deck = new THREE.BoxGeometry(30, 2, 200).translate(0, 9, 0), s = ship(); const join = (a, b) => { const n = a.attributes.position.count, r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute([...a.attributes.position.array, ...b.attributes.position.array], 3)); r.setAttribute('_piece', new THREE.Float32BufferAttribute(new Array(n + b.attributes.position.count).fill(0), 1)); r.setIndex([...a.index.array, ...[...b.index.array].map((i) => i + n)]); return r; };
  s.u.steel = skinOf(join(g, deck)); const f = seek(s.o, new THREE.Vector3(0, 12, 0), 5); assert.ok(f.holds.length > 20); assert.ok(f.holds.every((h) => h.p.y < 10.5));
});
test('flames crowd at the hearts of a fire, and a new hit there is counted, one far off is not', () => {
  const s = ship(), at = new THREE.Vector3(0, 10, -40), f = seek(s.o, at, 5); let sum = 0, best = 0; for (let i = 0; i < 600; i++) { step(s.o, f, 5); assert.ok(f.core >= 0 && f.core <= 1); sum += f.core; best = Math.max(best, f.core); } assert.ok(best > 0.7); assert.ok(sum / 600 > 0.2);
  hit(s, 0, 10, 80, 4); seek(s.o, at, 5); assert.equal(f.struck ?? 0, 0); hit(s, 2, 10, -38, 4); seek(s.o, at, 5); assert.equal(f.struck, 1);
});

test('a fire may settle afresh before all of its smaller hearts are lit', () => {
  const s = ship(), f = seek(s.o, new THREE.Vector3(0, 10, -40), 5);
  for (let i = 0; i < 200; i++) { f.hearts = []; step(s.o, f, 5); f.until = -9; assert.ok(step(s.o, f, 5)); }
});
