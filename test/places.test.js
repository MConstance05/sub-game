// Places of parts (src/view/places.js): the short way gives the same as working everything out
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { onlyShown } from '../src/view/places.js';

let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
// What three.js would come to
const truth = (o) => { const m = new THREE.Matrix4().compose(o.position, o.quaternion, o.scale); return o.parent ? m.premultiply(truth(o.parent)) : m; };
const right = (o) => { const a = truth(o).elements, b = o.matrixWorld.elements; for (let i = 0; i < 16; i++) if (Math.abs(a[i] - b[i]) > 1e-6 * Math.max(1, Math.abs(a[i]))) return false; return true; };
const seen = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };

test('whatever is moved, hidden, shown or put elsewhere, all that is shown stands where it should', () => {
  const scene = onlyShown(new THREE.Scene()), all = []; for (let i = 0; i < 120; i++) { const o = new THREE.Object3D(); (i < 12 ? scene : all[Math.floor(rnd() * i)]).add(o); all.push(o); }
  const pick = () => all[Math.floor(rnd() * all.length)], inside = (o, p) => { for (; p; p = p.parent) if (p === o) return true; return false; };
  for (let step = 0; step < 3000; step++) {
    for (let n = 0; n < 4; n++) {
      const o = pick(), r = rnd(); if (r < 0.3) o.position.set(rnd(), rnd(), rnd()); else if (r < 0.45) o.rotation.set(rnd(), rnd(), rnd()); else if (r < 0.5) o.scale.setScalar(0.95 + 0.1 * rnd()); else if (r < 0.8) o.visible = !o.visible;
      else if (r < 0.88) { const to = rnd() < 0.2 ? scene : pick(); if (!inside(o, to)) to.add(o); } else if (r < 0.94) o.updateMatrixWorld(); else if (r < 0.97) o.updateWorldMatrix(true, rnd() < 0.5); else { const was = o.position.x; o.position.x += 1; o.updateMatrixWorld(); o.position.x = was; }
    }
    scene.updateMatrixWorld(); for (const o of all) if (seen(o)) assert.ok(right(o), `step ${step}`); for (const o of scene.children) assert.ok(right(o), `a hidden model, step ${step}`);
    if (step % 7 === 0) { const o = scene.children[Math.floor(rnd() * scene.children.length)]; o.updateMatrixWorld(); o.traverse((c) => assert.ok(right(c), `asked for, step ${step}`)); }
  }
});
test('what has not moved is not worked out again', () => {
  const scene = onlyShown(new THREE.Scene()), a = new THREE.Object3D(), b = new THREE.Object3D(), c = new THREE.Object3D(); scene.add(a); a.add(b); b.add(c); scene.updateMatrixWorld();
  let n = 0; for (const o of [a, b, c]) { const was = o.matrixWorld.multiplyMatrices; o.matrixWorld.multiplyMatrices = function (...m) { n++; return was.apply(this, m); }; }
  scene.updateMatrixWorld(); assert.equal(n, 0); b.position.x = 1; scene.updateMatrixWorld(); assert.equal(n, 2); b.visible = false; a.position.x = 1; scene.updateMatrixWorld(); assert.equal(n, 3); b.visible = true; scene.updateMatrixWorld(); assert.equal(n, 5);
});
