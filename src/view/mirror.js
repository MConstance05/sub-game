// Ships mirrored in the sea. They are drawn once more, as seen from as far below the water as the camera is above it, smaller and with nothing else around them;
// the sea then looks up what each of its waves throws back (mirrorshader.js). So it shows what one would really see from there: the side of the hull, the underside
// of an overhanging deck, lamps, holes, and all of it leaning or sinking with the ship.
// It is drawn into a corner of the screen before the real picture, and copied. Drawn into a picture of its own every material would need a second program, which takes seconds to build
import * as THREE from 'three';
import { shared, rolling, greatAt } from './water.js';
import { MIRROR_MOST } from './mirrorshader.js';

const SHARE = { low: 0, medium: 0.35, high: 0.5 }, SMALL = 0.012; // size of the picture against the screen; how high a ship has to look, against how far it is, to be worth it
const asked = new Map(), hidden = [], cam = new THREE.PerspectiveCamera(), size = new THREE.Vector2(), HALF = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), flip = new THREE.Matrix4().makeScale(1, -1, 1);
const plane = new THREE.Plane(), clip = new THREE.Vector4(), corner = new THREE.Vector4(), look = new THREE.Frustum(), ball = new THREE.Sphere(), m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0); cam.matrixWorldAutoUpdate = false;
let copy = null;

// Ever smaller copies of the picture, for where the water blurs it. three.js leaves them empty for a picture copied from the screen
function smaller(renderer) { const gl = renderer.getContext(); renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(copy).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D); renderer.state.unbindTexture(); }

// Everything that should be mirrored says so in each frame. long, wide: half its length and width at the water, high: how far it stands out of it
export function wantMirror(o, long, wide, high) { if (high > 0) asked.set(o, { o, long, wide, high, worth: 0 }); }

export function drawMirror(renderer, scene, camera, time, quality) {
  shared.uMirrors.value = 0; const share = SHARE[quality] ?? 0.5, c = camera.position, sea = (o) => (rolling() ? greatAt(o.position.x, o.position.z, time).h : 0), list = [...asked.values()]; asked.clear(); if (!share || !list.length) return;
  camera.updateMatrixWorld(); m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); look.setFromProjectionMatrix(m);
  const seen = list.filter((s) => {
    const p = s.o.position; s.worth = s.high / Math.max(1, Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) - s.long * 0.7); if (s.worth < SMALL || !s.o.visible || !s.o.parent) return false;
    ball.center.set(p.x, sea(s.o), p.z); ball.radius = s.long + s.high * 2; return look.intersectsSphere(ball);
  }).sort((a, b) => b.worth - a.worth).slice(0, MIRROR_MOST);
  if (!seen.length) return; const level = sea(seen[0].o); if (c.y < level + 0.3) return;

  // The camera turned over in the plane of the sea, and turned over again within its own picture, so that nothing in it is inside out. What lies below the sea is cut off by its near side
  cam.matrixWorld.copy(m.makeTranslation(0, 2 * level, 0)).multiply(flip).multiply(camera.matrixWorld).multiply(flip); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.position.setFromMatrixPosition(cam.matrixWorld);
  cam.fov = camera.fov; cam.aspect = camera.aspect; cam.near = camera.near; cam.far = camera.far; cam.updateProjectionMatrix(); /* not a copy: who looks out of a boat sees the sea through a near side that is cut at a slant already */ plane.set(UP, 0.6 - level).applyMatrix4(cam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const e = cam.projectionMatrix.elements; corner.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(corner)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

  renderer.getDrawingBufferSize(size); const w = Math.max(2, Math.round(size.x * share)), h = Math.max(2, Math.round(size.y * share)), dots = renderer.getPixelRatio(), alpha = renderer.getClearAlpha();
  if (!copy || copy.image.width !== w || copy.image.height !== h) { copy?.dispose(); copy = new THREE.FramebufferTexture(w, h); copy.minFilter = THREE.LinearMipmapLinearFilter; copy.magFilter = THREE.LinearFilter; shared.uMirror.value = copy; }
  const mine = new Set(seen.map((s) => s.o)); for (const o of scene.children) if (o.visible && !o.isLight && !mine.has(o)) { o.visible = false; hidden.push(o); }
  for (const o of mine) o.userData.mirrored?.(true); // a boat may leave out what never stands out of the sea
  renderer.setClearAlpha(0); renderer.setViewport(0, 0, w / dots, h / dots);
  try { renderer.render(scene, cam); renderer.copyFramebufferToTexture(copy); smaller(renderer); } finally { for (const o of mine) o.userData.mirrored?.(false); renderer.getSize(size); renderer.setViewport(0, 0, size.x, size.y); renderer.setClearAlpha(alpha); for (const o of hidden) o.visible = true; hidden.length = 0; }

  shared.uMirrorFit.value.multiplyMatrices(HALF, cam.projectionMatrix).multiply(cam.matrixWorldInverse); shared.uMirrors.value = seen.length;
  seen.forEach((s, i) => { const p = s.o.position, a = s.o.rotation.y; shared.uMirrorAt.value[i].set(p.x, p.z, -Math.sin(a), Math.cos(a)); shared.uMirrorSize.value[i].set(s.long, s.wide, s.high, Math.min(1, (s.worth / SMALL - 1) * 1.5)); });
}
export const clearMirror = () => { asked.clear(); shared.uMirrors.value = 0; };
