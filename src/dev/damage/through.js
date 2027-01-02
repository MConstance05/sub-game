// The real room behind a hole, seen from outside (agreed with the hull thread). Inside the boat everything is kept in the boat's metres, so the room is not moved into the sea: while the game draws its picture, and
// before anything else of it, the room is drawn with the same camera expressed in the boat's metres, the same lens and the same depth. The hull then covers all of it but what its shader has torn open.
// Only the own boat, only from close by, and only where a hole can be seen at all
import * as THREE from 'three';
import { ZONES } from '../aboard/zones.js';
import { holesOf, hurt } from './read.js';
import { daylight } from './broken.js';
import { torn } from './carry.js';
import { pressureAt } from '../../boats/shape.js';
import next from '../boats/next.js';

const NEAR = 60, PUSH = 1.3, SEEN = new THREE.Frustum(), E4 = new THREE.Matrix4(), BACK = new THREE.Matrix4(), V = new THREE.Vector3(), N = new THREE.Vector3();
export function createThrough(stage, { key = 'me' } = {}) {
  const mark = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })), cam = new THREE.PerspectiveCamera(); mark.frustumCulled = false; mark.renderOrder = -9.95; /* after the sky, which asks for no depth, and before all else */ mark.visible = false; stage.scene.add(mark); cam.matrixAutoUpdate = false; cam.matrixWorldAutoUpdate = false; let ship = null, near = 1, zones = [], busy = false;
  mark.onBeforeRender = (renderer, scene, camera) => {
    if (busy || camera !== stage.camera || !ship) return; const boat = stage.objects.get(key); if (!boat) return; busy = true; const { rooms, flood } = ship, shown = [], lit = [], was = [renderer.autoClear, renderer.toneMappingExposure, ship.watch.group.visible];
    try {
      BACK.copy(boat.matrixWorld).invert(); cam.projectionMatrix.copy(camera.projectionMatrix); cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse); cam.projectionMatrix.elements[14] *= near / (near + PUSH); /* only in depth a little farther off: a blast dents the skin inwards, past what lies behind it, and the skin has to win */ cam.matrixWorld.multiplyMatrices(BACK, camera.matrixWorld); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.matrix.copy(cam.matrixWorld); cam.matrix.decompose(cam.position, cam.quaternion, cam.scale); SEEN.setFromProjectionMatrix(E4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); renderer.autoClear = false; renderer.toneMappingExposure = 0.8; ship.watch.group.visible = false;
      for (const o of rooms.made.values()) { shown.push([o.room.group, o.room.group.visible]); o.room.group.visible = zones.includes(o.id); if (o.room.group.visible) { o.room.cull(SEEN, cam.position, 16); const u = o.room.uniforms; daylight(u.uDay.value, boat.position.y, 0.35); { const k = Math.exp(Math.min(0, boat.position.y) / 45) * 0.5; u.uInlet.value.set(0.5 * k, 1.35 * k, 1.4 * k); } /* what stands by the hole is seen also when the lamps are out */ lit.push(u); } } flood.outside(true, zones); renderer.render(ship.scene, cam);
    } finally { for (const u of lit) { u.uDay.value.set(0, 0, 0); u.uInlet.value.set(0, 0, 0); } for (const [g, v] of shown) g.visible = v; flood.outside(false); [renderer.autoClear, renderer.toneMappingExposure, ship.watch.group.visible] = was; busy = false; }
  };
  return {
    // Once for each picture, before the game draws. s: what createAboard made; m: the boat of the snapshot
    step(s, m, dt) {
      ship = s; zones = []; let wanted = false; near = NEAR; const boat = stage.objects.get(key); if (ship && hurt(m) && boat?.visible) {
        V.copy(stage.camera.position); boat.worldToLocal(V); if (V.length() < NEAR + 70) for (const h of holesOf(m)) { N.set(...h.at); const d = N.distanceTo(V); if (d > NEAR || h.area < 0.08 || N.set(h.at[0], h.at[1], 0).dot(V.clone().setZ(0).sub(N)) < 0) continue; near = Math.max(1, Math.min(near, d)); for (const z of ZONES) if (z.room === h.room && h.at[1] > z.box[2] - 1 && h.at[1] < z.box[3] + 1 && !zones.includes(z.id)) zones.push(z.id); }
        boat.userData.tears?.(holesOf(m).filter((h) => torn(h) && !h.wall && h.area >= 0.03).map((h) => ({ n: h.n, z: h.z, a: h.a, area: h.area, by: h.by, R: pressureAt(next, h.z) })));
        wanted = zones.length > 0; if (zones.length) zones = [...ship.rooms.ready(stage.renderer, zones)]; if (zones.length) { ship.flood.step(dt, m, ship.light); }
      }
      mark.visible = zones.length > 0; const hull = boat?.userData.water; if (hull?.uOpen) hull.uOpen.value = wanted ? 1 : 0; /* until the room is there, the dark between the hulls shows, and not the plain frames that are meant for far off */
    },
    get zones() { return zones; }, dispose() { stage.scene.remove(mark); mark.geometry.dispose(); mark.material.dispose(); },
  };
}
