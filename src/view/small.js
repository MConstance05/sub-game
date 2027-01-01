// What is too small on the screen to be seen is not drawn: every part, however tiny, costs the processor as much as a whole ship. It goes by how many
// pixels a part covers, so it holds for every screen, picture quality and lens: with the zoom, everything comes back.
// Only the drawing is concerned. The rules never hear of it, `visible` still belongs to whoever builds the model, and a part keeps throwing its shadow.
import * as THREE from 'three';

const GONE = 2.6, BACK = 3.4; // pixels across: smaller than the first it goes, larger than the second it returns. In between it stays as it is, so nothing flickers
const LENS = Math.tan((58 * Math.PI) / 360), LINES = 1080; // the usual lens, and the smallest screen, that the distances in the ships and aircraft were chosen for
const LEAST = 0.6, MOST = 3; // those distances shrink no further than this on a small screen, and grow no further than this with the zoom
let dots = 1000, grain = 1; // how many pixels one metre covers at one metre, and how much more or less is seen than usual
const v = new THREE.Vector3(), was = new THREE.Vector3();

// Once in a frame, when the camera stands
export function look(camera, height) {
  const wide = Math.tan((camera.fov * Math.PI) / 360); dots = height / (2 * wide); grain = Math.min(MOST, Math.max(LEAST, (LENS / wide) * Math.min(1, height / LINES)));
}
// A distance as it looks on this screen and through this lens
export const seen = (far) => far / grain;
// Is it nearer than `limit`? A little further off before it goes than where it came, so that it doesn't flicker at the edge. `o`: whatever remembers
export const within = (o, far, limit) => (o.nearby = seen(far) < limit * (o.nearby ? 1.05 : 1));

// Glass, lamps, flames and shadows are left alone, and whatever is drawn many at a time
const fit = (m) => m.isMesh && !m.userData.apart && !m.isInstancedMesh && !m.isSkinnedMesh && m.frustumCulled && !m.material.transparent && !m.material.isShaderMaterial;

// Goes over one ship or aircraft, whenever the view of it has changed by more than a few hundredths, and twice a second for what has been put on it since
export function trim(o, eye, time) {
  const t = (o.userData.trim ??= { x: 1e9, y: 0, z: 0, dots: 0, r: 0, at: -9 }), p = o.position, x = p.x - eye.x, y = p.y - eye.y, z = p.z - eye.z;
  if (Math.abs(time - t.at) < 0.5 && Math.abs(dots / t.dots - 1) < 0.03 && Math.hypot(x - t.x, y - t.y, z - t.z) < 0.03 * Math.max(8, Math.hypot(x, y, z) - t.r)) return;
  o.updateMatrixWorld(t.at === -9); // hidden parts have no place until they are asked for (places.js), and in a new one nothing has
  t.x = x; t.y = y; t.z = z; t.dots = dots; t.at = time; t.r = 0; was.setFromMatrixPosition(o.matrixWorld);
  o.traverse((m) => {
    if (!fit(m)) return; const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const s = g.boundingSphere; if (!(s.radius > 0)) return;
    v.copy(s.center).applyMatrix4(m.matrixWorld).sub(was); const r = s.radius * m.matrixWorld.getMaxScaleOnAxis(); t.r = Math.max(t.r, v.length() + r);
    const far = Math.max(0.1, Math.hypot(v.x + x, v.y + y, v.z + z) - r), size = (2 * r * dots) / far;
    if (m.layers.isEnabled(0) ? size < GONE : size > BACK) m.layers.toggle(0);
  });
}
// Everything back, for a copy of a part that goes its own way
export function whole(o) { o.traverse((m) => { if (m.isMesh && !m.userData.apart) m.layers.enable(0); }); return o; }
