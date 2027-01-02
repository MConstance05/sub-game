// The real inside of a boat that lies open to the sea: the halves of one that broke, and a lost one whose hull has holes. As through.js does for the own boat, the rooms stay where they are, in the boat's metres, and are drawn first
// with the game's camera expressed in the metres of each piece. Here they also end where the piece ends (uCut in soaked.js), a dark filling shows what machines and decks are made of where they are torn through, and only the sea and
// the last lamps light them. Only from close by: farther off the murk hides all but the frames that the hull's own shader draws
import * as THREE from 'three';
import next from '../boats/next.js';
import { ZONES } from '../aboard/zones.js';
import { pressureAt } from '../../boats/shape.js';
import { NOISE, CUT } from './soaked.js';
import { shared } from '../../view/water.js';

const LESS = { medium: { near: 100, pieces: 2, fine: 11, sees: 7, fill: 3 }, low: { near: 70, pieces: 1, fine: 7, sees: 4, fill: 2 } }; // what slower computers draw of it. sees: how far in from a torn end or beside a hole; it is nearly dark there; fill: the same for the dark filling, which shows only where things are torn through
/** The stretches along the boat that are drawn of the rooms of a piece from a to b. Everything within it, unless `sees` says how far one looks in */
export const stretches = ([a, b], holes, sees) => (!sees ? [[a - 3, b + 3, true]] : holes.length ? holes.map((h) => [h.z - sees, h.z + sees]) : [[a - 3, a + sees], [b - sees, b + 3]]);
export const B = { near: 130, deep: 15, pieces: 3, push: 0.35, fine: 16 }; // (fine: metres from the eye up to which the small things in a room are drawn) metres to an end that still shows its rooms; how far into a piece they are drawn; pieces at once; depth a little farther off, so that the skin wins where it lies close
const SEEN = new THREE.Frustum(), INV = new THREE.Matrix4(), SIZE = new THREE.Matrix4(), E4 = new THREE.Matrix4(), V = new THREE.Vector3(), E = new THREE.Vector3(), HOLE = ZONES.filter((z) => !z.out), none = [];
/** Which rooms show on a piece that reaches from a to b, for an eye in its metres: those at an end it can look into, and those behind a hole on its side */
export function roomsOf([a, b], holes, eye, most = B.near) {
  const out = new Set(); for (const [end, way] of [[a, 1], [b, -1]]) { if (Math.abs(end) > 90) continue; const d = Math.hypot(eye.x, eye.y, eye.z - end); if (d > most || (eye.z - end) * way > 4) continue; for (const z of HOLE) if (z.box[5] > (way > 0 ? end - 3 : end - B.deep) && z.box[4] < (way > 0 ? end + B.deep : end + 3) && z.box[5] > a - 3 && z.box[4] < b + 3) out.add(z.id); }
  for (const h of holes) { if (h.z < a || h.z > b) continue; const R = pressureAt(next, h.z), x = Math.sin(h.a) * R, y = Math.cos(h.a) * R; if (Math.hypot(eye.x - x, eye.y - y, eye.z - h.z) > most * 0.5 || x * (eye.x - x) + y * (eye.y - y) < 0) continue; for (const z of HOLE) if (h.z >= z.box[4] && h.z < z.box[5] && y > z.box[2] - 1 && y < z.box[3] + 1) out.add(z.id); }
  return [...out];
}
/** The light that the sea lets into an open boat at a height y */
export const daylight = (v, y, much = 1) => v.set(0.34, 0.62, 0.66).multiplyScalar(5.5 * much * Math.max(0.05, Math.exp(Math.min(0, y) / 90)) * (0.25 + 0.75 * shared.uLight.value));
export function createBroken(stage) {
  const open = new WeakSet();
  const mark = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); mark.frustumCulled = false; mark.renderOrder = -9.94; mark.visible = false; stage.scene.add(mark);
  const cam = new THREE.PerspectiveCamera(), scene = new THREE.Scene(), cut = { value: new THREE.Vector4(-99, 99, 0, 0) }, sea = { value: new THREE.Vector4(0, 0, 0, 0) }, day = { value: new THREE.Vector3() }; cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false; let much = B, ship = null, list = none, busy = false, lit = 0;
  const core = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uCut: cut, uSea: sea, uDay: day }, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP; ${NOISE} ${CUT} void main() { float end = endOf(vP); if (end < 0.0) discard; float k = noise3(vP * 5.0), s = noise3(vP * vec3(19.0, 19.0, 6.0)); vec3 own = mix(vec3(0.035, 0.032, 0.03), vec3(0.12, 0.085, 0.06), smoothstep(0.55, 0.8, k)) * (0.5 + s); own = mix(own, vec3(0.16, 0.15, 0.14), smoothstep(0.06, 0.0, end) * s); gl_FragColor = vec4(out_(own * uDay * 0.8 * exp(-max(end, 0.0) / 7.0), vP), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const fill = new Map(), lining = (o) => { let m = fill.get(o.id); const of = o.room.solid.geometry; if (!m || m.userData.of !== of) { if (m) scene.remove(m); const q = new THREE.BufferGeometry(); q.attributes = of.attributes; q.index = of.index; q.boundingSphere = of.boundingSphere; m = new THREE.Mesh(q, core); m.userData.of = of; m.frustumCulled = false; m.matrixAutoUpdate = false; fill.set(o.id, m); scene.add(m); } return m; };
  mark.onBeforeRender = (renderer, _, camera) => {
    if (busy || camera !== stage.camera || !ship) return; busy = true; const { rooms } = ship, was = [renderer.autoClear, renderer.toneMappingExposure, ship.watch.group.visible], held = [];
    try {
      renderer.autoClear = false; renderer.toneMappingExposure = 0.8; ship.watch.group.visible = false; for (const o of rooms.made.values()) { held.push([o.room.group, o.room.group.visible]); o.room.group.visible = false; }
      const fog = stage.scene.fog; sea.value.set(fog.color.r, fog.color.g, fog.color.b, fog.density); for (const c of ship.scene.children) if (c !== rooms.group && !c.isLight /* without them three.js builds the rooms' programs once more */) { held.push([c, c.visible]); c.visible = false; }
      for (const p of list) {
        cut.value.set(p.cut[0], p.cut[1], 0, 0); daylight(day.value, p.y, p.hulk ? 0.35 : 1);
        INV.copy(p.o.matrixWorld); if (p.squash) INV.multiply(SIZE.makeScale(p.squash, p.squash * 0.92, 1)); INV.invert(); cam.near = camera.near; cam.far = camera.far; cam.projectionMatrix.copy(camera.projectionMatrix); cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse); cam.projectionMatrix.elements[14] *= p.hulk ? p.near / (p.near + 1.3) /* the blast has dented the skin inwards round a hole, and it has to win (through.js) */ : 1 - B.push / Math.max(4, p.far); 
        cam.matrixWorld.multiplyMatrices(INV, camera.matrixWorld); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.matrix.copy(cam.matrixWorld); cam.matrix.decompose(cam.position, cam.quaternion, cam.scale); SEEN.setFromProjectionMatrix(E4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const on = [];
        for (const id of p.zones) { const o = rooms.made.get(id); if (!o) continue; const u = o.room.uniforms; on.push([o, o.room.lay(cut.value, sea.value, day.value, p.holes.filter((h) => { const z = ZONES.find((q) => q.id === id).box; return h.z > z[4] - 2 && h.z < z[5] + 2; }), p.power)]); o.room.group.visible = true; o.room.cull(SEEN, cam.position, much.fine, stretches(p.cut, p.holes, much.sees)); o.room.alike(lining(o), SEEN, stretches(p.cut, p.holes, much.fill)); void u; }
        for (const [id, m] of fill) m.visible &&= !p.hulk && p.zones.includes(id) && rooms.made.has(id); /* through a hole one looks past the wall, not at its back */
        renderer.render(ship.scene, cam); renderer.render(scene, cam); for (const [o, back] of on) { back(); o.room.group.visible = false; }
      }
    } finally { for (const [g, v] of held) g.visible = v; [renderer.autoClear, renderer.toneMappingExposure, ship.watch.group.visible] = was; busy = false; }
  };
  return {
    get list() { return list; }, scene, core,
    /** Once for each picture. hulks: lost boats that are still whole, as the host tells of them */
    step(s, hulks = none) {
      much = { ...B, ...LESS[stage.quality] }; ship = s; list = []; const all = []; lit += 1;
      for (const p of stage.breakup.pieces()) if (p.o) all.push({ o: p.o, age: p.age, squash: p.squash > 0.3 ? 0.72 : 0, holes: none }); for (const w of stage.wrecks) if (w.o && !w.crush) all.push({ o: w.o, age: w.t, squash: 0.6, holes: none });
      for (const h of hulks) { const o = stage.objects.get(`hk${h.i}`); if (o?.visible) all.push({ o, age: 99, squash: 0, hulk: true, holes: (h.dv?.h ?? none).filter((q) => q[2] >= 0.08 && !q[4]).map(([z, a, area]) => { const R = pressureAt(next, z); return { z, a, at: [Math.sin(a) * R, Math.cos(a) * R, z], r: Math.max(0.16, Math.sqrt(area / Math.PI) * 2) }; }) }); }
      if (!ship) { mark.visible = false; return; }
      for (const p of all) { const c = p.o.userData.water?.uCut?.value; if (!c) continue; p.cut = [c.x, c.y]; p.o.updateMatrixWorld(); V.copy(stage.camera.position); p.o.worldToLocal(V); p.zones = roomsOf(p.cut, p.holes, V, much.near); if (p.o.userData.water.uOpen) p.o.userData.water.uOpen.value = 0; if (!p.zones.length) continue; E.setFromMatrixPosition(p.o.matrixWorld); p.y = E.y; p.far = V.length(); p.near = Math.max(1, Math.min(...p.holes.map((h) => Math.hypot(V.x - h.at[0], V.y - h.at[1], V.z - h.at[2])), p.far)); p.power = p.age < 14 ? (Math.sin(lit * 0.9 + Math.sin(lit * 0.37) * 3) > -0.2 ? 0.16 : 0.02) * (1 - p.age / 14) : 0; list.push(p); }
      list.sort((p, q) => p.far - q.far); list.length = Math.min(list.length, much.pieces); 
      // A piece opens when all its rooms are there, and stays open then; until that the hull's own shader draws the frames in its end
      const wanted = new Set(list.flatMap((p) => p.zones).filter(ship.rooms.finished)), ready = wanted.size ? ship.rooms.ready(stage.renderer, wanted) : wanted; list = list.filter((p) => { const l = p.zones.filter((id) => ready.has(id)); if (!l.length || (!open.has(p.o) && l.length < p.zones.filter(ship.rooms.finished).length)) return false; open.add(p.o); p.zones = l; if (p.o.userData.water.uOpen) p.o.userData.water.uOpen.value = p.hulk ? 1 : 2; return true; });
      for (const id of [...fill.keys()]) if (!ship.rooms.made.has(id)) { scene.remove(fill.get(id)); fill.delete(id); } mark.visible = list.length > 0;
    },
    /** Its program is made before anybody needs it */
    warm(renderer) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), core); scene.add(m); m.frustumCulled = false; for (const q of fill.values()) q.visible = false; const was = renderer.autoClear; renderer.autoClear = false; renderer.render(scene, cam); renderer.autoClear = was; scene.remove(m); m.geometry.dispose(); },
    dispose() { stage.scene.remove(mark); mark.geometry.dispose(); mark.material.dispose(); core.dispose(); },
  };
}
