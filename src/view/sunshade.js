// The shadows on an aircraft carrier: of its island on the deck, and of aircraft, vehicles and people under themselves. Once more the ship is drawn, small and without
// colours, as the sun sees it; what the sun cannot see lies in the shade (sunShade in nearshader.js, which throughWater puts into every ship and aircraft).
// three.js could do this with shadows of its own, but then every material in the game would have to be made again and would cost more. Only the nearest carrier has them.
// The picture belongs to the ship and turns with it, so when it is far away it need not be drawn in every frame.
import * as THREE from 'three';
import { shared, SUN } from './water.js';
import { PIECES as COUNT } from './shipdamage.js';
import { crewBook, crewShade, BEND_HEAD, BEND_BODY } from './crewbook.js';

const BOX = [new THREE.Vector3(-46, -3, -172), new THREE.Vector3(46, 64, 172)], FAR = 2600, SIZE = { low: [2048, 512], medium: [4096, 1024], high: [4096, 1024] };
const none = { value: new Array(COUNT).fill(0) }, gone = { value: none.value };
export const LAYER = 5; // what the sun sees is drawn on this layer; a thing that is on no other is only there for its shadow
let target = null, caster = null, asked = null, last = null, age = 99;

function material() {
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4 });
  m.onBeforeCompile = (s) => { s.uniforms.uGone = gone; s.uniforms.uCrew = crewBook; Object.assign(s.uniforms, crewShade.uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float _piece; uniform float uGone[${COUNT}];\n${BEND_HEAD}${crewShade.head}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nif (uGone[int(_piece + 0.5)] > 0.5) transformed = vec3(0.0);\n${crewShade.body}${BEND_BODY}`); };
  return m;
}
// Only the depth is looked at. A target cannot do without a picture of colours, so it gets the smallest kind there is: one byte a dot
function screen(w, h) {
  if (target?.width === w) return target; target?.depthTexture.dispose(); target?.dispose();
  const d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
  target = new THREE.WebGLRenderTarget(w, h, { depthTexture: d, generateMipmaps: false, format: THREE.RedFormat }); shared.uShadeMap.value = d; shared.uShadeStep.value.set(1 / w, 1 / h); return target;
}
const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(), view = new THREE.Matrix4(), back = new THREE.Matrix4(), fit = new THREE.Matrix4(), HALF = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), at = new THREE.Vector3(), box = new THREE.Box3(); scene.matrixWorldAutoUpdate = cam.matrixWorldAutoUpdate = false; cam.layers.set(LAYER);
const solid = (m) => m.isMesh && !m.userData?.shadeless && !Array.isArray(m.material) && !m.material.transparent && m.material.depthWrite;

// An aircraft is dozens of parts in a dozen paints, and here none of that shows. So one can bring its whole outline as a single thing, which is only drawn here,
// in place of all that hangs on `o`. With `visible` off its parts throw their own shadows again. outline: of a list of [shape without index, material]
const never = new THREE.MeshBasicMaterial();
export function outline(list) {
  const l = list.filter(([, mat]) => solid({ isMesh: true, material: mat })).map(([geo]) => geo.attributes.position.array), p = new Float32Array(l.reduce((n, a) => n + a.length, 0)); let i = 0; for (const a of l) { p.set(a, i); i += a.length; }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3));
}
export function castsFor(o, geometry) { const m = new THREE.Mesh(geometry, never); m.userData.apart = true; m.layers.set(LAYER); o.add(m); return (o.userData.caster = m); }
// userData.apart: whoever made it says where it is drawn
function mark(o, stood = false) {
  if (!o.visible) return; stood ||= !!o.userData.caster?.visible; if (o.isMesh && !o.userData.apart) { if (!stood && solid(o)) o.layers.enable(LAYER); else o.layers.disable(LAYER); } for (const c of o.children) mark(c, stood);
}

// Everyone who is drawn in this frame says so: the ship, which of its pieces are torn off, and how far away the camera is
export function wantShade(o, torn, far) { if (far < FAR && (!asked || far < asked.far)) asked = { o, torn, far }; }

function draw(renderer, { o, torn }, guests) {
  // Looking along the light, with the length of the ship along the picture
  back.copy(o.matrixWorld).invert(); Z.copy(SUN).transformDirection(back); X.set(0, 0, 1).addScaledVector(Z, -Z.z).normalize(); Y.crossVectors(Z, X); view.makeBasis(X, Y, Z); box.makeEmpty();
  for (let i = 0; i < 8; i++) { at.set(BOX[i & 1].x, BOX[(i >> 1) & 1].y, BOX[i >> 2].z); if (i & 2) at.x *= 0.45; box.expandByPoint(at.set(at.dot(X), at.dot(Y), at.dot(Z))); } // aloft there is only the island
  Object.assign(cam, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y, near: -box.max.z - 1, far: -box.min.z + 1 }); cam.updateProjectionMatrix();
  cam.matrixWorld.multiplyMatrices(o.matrixWorld, view); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); fit.multiplyMatrices(HALF, cam.projectionMatrix).multiply(back.copy(view).invert());
  scene.children = [o, ...guests]; for (const g of scene.children) mark(g);
  gone.value = torn?.value ?? none.value; const was = renderer.getRenderTarget(), clear = renderer.autoClear; renderer.autoClear = true; scene.overrideMaterial = caster ??= material();
  renderer.setRenderTarget(screen(...(SIZE[quality] ?? SIZE.high))); renderer.render(scene, cam); renderer.setRenderTarget(was); renderer.autoClear = clear; scene.children = [];
}
let quality = 'high';
// Once a frame, when everything stands where it will. `objects`: all that moves, of which those over the deck throw a shadow too
export function settleShade(renderer, objects, under, q = 'high') {
  const s = asked, l = onLand; asked = onLand = null; quality = q; shared.uShadeOn.value = 0; if (l && !under && (!s || l.near < s.far)) { last = null; landShade(renderer, l); return; } if (!s || under) { last = null; return; }
  s.o.updateMatrixWorld(); age++;
  if (s.o !== last || age >= (s.far < 400 ? 1 : s.far < 1000 ? 2 : 6)) {
    age = 0; last = s.o; back.copy(s.o.matrixWorld).invert(); const guests = [];
    if (s.far < 1000) for (const g of objects) if (g !== s.o && g.visible && g.position.distanceToSquared(s.o.position) < 40000) { at.copy(g.position).applyMatrix4(back); if (at.x > BOX[0].x && at.x < BOX[1].x && at.z > BOX[0].z && at.z < BOX[1].z && at.y > 8 && at.y < BOX[1].y) { g.updateMatrixWorld(); guests.push(g); } }
    draw(renderer, s, guests);
  }
  shared.uShadeMap.value = target.depthTexture; shared.uShadeStep.value.set(1 / target.width, 1 / target.height); shared.uShade.value.multiplyMatrices(fit, back.copy(s.o.matrixWorld).invert()); shared.uShadeOn.value = Math.min(1, (FAR - s.far) / 500);
}
// Houses, trees and stones on the islands: those round the place in front of the camera. None of them moves, so the picture is made again only when the camera has gone a good way or the sun has
// wantLand: near: how far the camera is from the closest of them, x, y, z: the middle of the place, list(): what throws a shadow there, state: anything that is another once other models are shown
const WIDE = 190, sunWas = new THREE.Vector3(), fitLand = new THREE.Matrix4(); let onLand = null, landAt = '', land = null;
export function wantLand(what) { onLand = what; }
function landShade(renderer, { near, x, y, z, list, state }) {
  if (near > 700) return; const n = quality === 'low' ? 1024 : 2048, key = `${x}|${z}|${state}|${n}`;
  if (land?.width !== n) { land?.depthTexture.dispose(); land?.dispose(); landAt = ''; const d = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; land = new THREE.WebGLRenderTarget(n, n, { depthTexture: d, generateMipmaps: false, format: THREE.RedFormat }); }
  if (key !== landAt || sunWas.distanceToSquared(SUN) > 2e-5) {
    landAt = key; sunWas.copy(SUN); Z.copy(SUN); X.set(0, 0, 1).addScaledVector(Z, -Z.z).normalize(); Y.crossVectors(Z, X); view.makeBasis(X, Y, Z); Object.assign(cam, { left: -WIDE, right: WIDE, bottom: -WIDE, top: WIDE, near: 1, far: 900 }); cam.updateProjectionMatrix();
    cam.matrixWorld.copy(view).setPosition(x + Z.x * 450, y + Z.y * 450, z + Z.z * 450); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); fitLand.multiplyMatrices(HALF, cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const all = list(x, z, WIDE * 1.5), seen = all.map((o) => o.visible); scene.children = all; for (const o of all) { o.visible = true; o.updateMatrixWorld(); mark(o); } gone.value = none.value; const was = renderer.getRenderTarget(), clear = renderer.autoClear; renderer.autoClear = true; scene.overrideMaterial = caster ??= material(); renderer.setRenderTarget(land); renderer.render(scene, cam); renderer.setRenderTarget(was); renderer.autoClear = clear; scene.children = []; all.forEach((o, i) => { o.visible = seen[i]; });
  }
  shared.uShadeMap.value = land.depthTexture; shared.uShadeStep.value.set(1 / n, 1 / n); shared.uShade.value.copy(fitLand); shared.uShadeOn.value = Math.min(1, (700 - near) / 200);
}
// Under water the light comes in bent (sealight.js), and the shadows are those of the boat one looks at and of what is round it: its sail on its back, its fins, the whole of it on the sea floor
// and through the shafts of light. The same picture and the same look-up serve for it, since a camera under water sees no carrier's deck
const AROUND = 78; let below = null; const fitBelow = new THREE.Matrix4();
const whole = (o) => { const u = o.userData; if (u.whale) return false; const d = u.damage; return !(d && typeof d === 'object' && ((d.uCut?.value.x ?? -99) > -90 || (d.uCut?.value.y ?? 99) < 90 || d.uCrush?.value > 0)); }; // what bends or breaks in its shader would not fit its own shadow
export function shadeBelow(renderer, bent, objects, ground, strong) {
  if (strong <= 0.03) return; const e = shared.uEye.value, n = quality === 'low' ? 1024 : 2048;
  if (below?.width !== n) { below?.depthTexture.dispose(); below?.dispose(); const d = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; below = new THREE.WebGLRenderTarget(n, n, { depthTexture: d, generateMipmaps: false, format: THREE.RedFormat }); }
  Z.copy(bent); X.set(0, 0, 1).addScaledVector(Z, -Z.z).normalize(); Y.crossVectors(Z, X); view.makeBasis(X, Y, Z); const dot = (AROUND * 2) / n; // in whole dots, so that its edges do not crawl as the boat moves
  at.set(Math.round(e.dot(X) / dot) * dot, Math.round(e.dot(Y) / dot) * dot, e.dot(Z)); Object.assign(cam, { left: -AROUND, right: AROUND, bottom: -AROUND, top: AROUND, near: 1, far: 460 }); cam.updateProjectionMatrix();
  cam.matrixWorld.copy(view).setPosition(at.x * X.x + at.y * Y.x + (at.z + 130) * Z.x, at.x * X.y + at.y * Y.y + (at.z + 130) * Z.y, at.x * X.z + at.y * Y.z + (at.z + 130) * Z.z); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); fitBelow.multiplyMatrices(HALF, cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  const list = [ground]; ground.userData.sink(9); /* a little low: close by it is drawn more finely than it is here, and would lie in its own shadow */ for (const o of objects) if (o.visible && whole(o) && o.position.distanceToSquared(e) < 40000) { o.updateMatrixWorld(); list.push(o); }
  scene.children = list; for (const g of list) mark(g);
  gone.value = none.value; const was = renderer.getRenderTarget(), clear = renderer.autoClear; renderer.autoClear = true; scene.overrideMaterial = caster ??= material(); renderer.setRenderTarget(below); renderer.render(scene, cam); ground.userData.sink(0); renderer.setRenderTarget(was); renderer.autoClear = clear; scene.children = [];
  shared.uShadeMap.value = below.depthTexture; shared.uShadeStep.value.set(1.6 / n, 1.6 / n); shared.uShade.value.copy(fitBelow); shared.uShadeOn.value = Math.min(1, strong * 6);
}
// While loading: its programs, for things that stand alone and for rows of the same thing
// shapes: of those that are only ever drawn here
export async function warmShade(renderer, shapes = []) {
  const g = new THREE.Group(), box = new THREE.BoxGeometry(), m = new THREE.MeshBasicMaterial(), a = new THREE.InstancedMesh(box, m, 1), b = new THREE.InstancedMesh(box, m, 1); b.setColorAt(0, new THREE.Color(1, 1, 1)); g.add(new THREE.Mesh(box, m), a, b, ...shapes.map((s) => new THREE.Mesh(s, m))); g.updateMatrixWorld(true);
  // Asked for first and drawn with once they are there: drawing at once would hold up the page until the graphics card has built all that was asked for before them
  const was = renderer.getRenderTarget(); caster ??= material(); g.traverse((o) => { if (o.isMesh) o.material = caster; }); scene.children = [g]; renderer.setRenderTarget(screen(...SIZE[quality])); renderer.compile(scene, cam); renderer.setRenderTarget(was); scene.children = []; g.traverse((o) => { if (o.isMesh) o.material = m; });
  const asked = [...renderer.properties.get(caster).programs.values()]; while (!asked.every((p) => p.isReady())) await new Promise((next) => setTimeout(next, 10));
  draw(renderer, { o: g, torn: null }, []); box.dispose(); m.dispose(); a.dispose(); b.dispose();
}
