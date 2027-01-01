// Where every part of every model stands. three.js works that out anew for each of the thousands of parts in the scene whenever it draws, twice in a frame with the mirror in the
// sea, though most of them are hidden or haven't moved. Here a part that has not been moved keeps its place, and what lies in something hidden waits until it is shown.
// Whoever reads the place of a part inside a hidden one (matrixWorld) calls updateMatrixWorld() on the model first, as for a model that has just been moved
import * as THREE from 'three';

const base = THREE.Object3D.prototype, compose = base.updateMatrix;
// What a part's matrix was made from: place, turn and size
base.updateMatrix = function () {
  compose.call(this); const w = (this._made ??= new Float64Array(10)), p = this.position, q = this.quaternion, s = this.scale;
  w[0] = p.x; w[1] = p.y; w[2] = p.z; w[3] = q._x; w[4] = q._y; w[5] = q._z; w[6] = q._w; w[7] = s.x; w[8] = s.y; w[9] = s.z;
};
const stands = (o) => {
  const w = o._made; if (!w || o.pivot) return false; const p = o.position, q = o.quaternion, s = o.scale;
  return w[0] === p.x && w[1] === p.y && w[2] === p.z && w[3] === q._x && w[4] === q._y && w[5] === q._z && w[6] === q._w && w[7] === s.x && w[8] === s.y && w[9] === s.z;
};
// One part. Its place in the world depends on its own matrix and on its parent, which counts how often it has got a new place: that is how a part notices, however long it was hidden or
// lay elsewhere
function own(o, force) {
  if (o.matrixAutoUpdate && !stands(o)) o.updateMatrix(); const p = o.parent, n = p ? (p._places ??= 0) : 0;
  if (!force && !o.matrixWorldNeedsUpdate && o._in === p && o._seen === n) return;
  if (o.matrixWorldAutoUpdate) { if (p) o.matrixWorld.multiplyMatrices(p.matrixWorld, o.matrix); else o.matrixWorld.copy(o.matrix); }
  o.matrixWorldNeedsUpdate = false; o._in = p; o._seen = n; o._places = (o._places ?? 0) + 1;
}
// Everything in it, hidden or not, as three.js does it
base.updateMatrixWorld = function (force) { own(this, force); const all = this.children; for (let i = 0; i < all.length; i++) all[i].updateMatrixWorld(force); };
const plain = base.updateMatrixWorld;
// One part with all it lies in. A caller of its own, because the one of three.js would give parts new places without counting them
base.updateWorldMatrix = function (parents, children, force = false) { if (parents) this.parent?.updateWorldMatrix(true, false); own(this, force); if (children) for (const c of this.children) c.updateWorldMatrix(false, true, force); return true; };

// Only what is shown
function shown(o) {
  if (o.updateMatrixWorld !== plain) { o.updateMatrixWorld(); return; } // cameras, and whatever has bones
  if (!o.visible) return; own(o, false); const all = o.children; for (let i = 0; i < all.length; i++) shown(all[i]);
}
// For the scene itself. The models in it have a place also while they are hidden, only their parts wait
export function onlyShown(scene) {
  scene.updateMatrixWorld = function () { own(this, false); const all = this.children; for (let i = 0; i < all.length; i++) { const o = all[i]; if (o.visible || o.updateMatrixWorld !== plain) shown(o); else own(o, false); } };
  return scene;
}
