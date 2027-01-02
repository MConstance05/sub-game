// The submarine cut open along its length, for pictures: the finished hull, the finished rooms with the crew, and rooms that are not finished yet in the plain colours of what stands in them. window.shoot({ at, to, fov, cut })
import * as THREE from 'three';
import { createSky, shared } from '../../view/water.js';
import next from '../boats/next.js';
import { createInside } from '../walk/inside.js';
import { createOuter, loadOuter, takeSeaway } from './outer.js';
import { createAboard, loadAboard } from './aboard.js';
import { FINISHED, isFinished } from './rooms.js';
import { zoneAt } from './zones.js';
import { buildTerrain } from '../../sim/terrain.js';
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('view'), antialias: true, preserveDrawingBuffer: true }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.85; renderer.localClippingEnabled = true; renderer.setClearColor(0x1b2327);
const [kit] = await Promise.all([loadAboard(), loadOuter()]), me = createAboard(kit, { terrain: buildTerrain() }); await me.displays.demo(); me.state.lost = new Set(); for (const p of next.posts) if (p.at[0] > 0.8) me.watch.away.add(p.id); renderer.setSize(64, 64, false); me.step(0.001); me.render(renderer); for (let i = 0; i < 60; i++) me.step(0.05);
createSky(); shared.uUnder.value = 0; if (shared.uFogDensity) shared.uFogDensity.value = 0;
const c = (p) => p.box?.slice(0, 3) ?? p.ball?.[0] ?? p.tube[0].map((v, i) => (v + p.tube[1][i]) / 2), inRoom = (q) => isFinished(zoneAt(...q)?.id ?? '-');
const rest = createInside({ ...next, parts: next.parts.filter((p) => !inRoom(c(p))) }, null, { without: FINISHED.map((z) => z.box.map((v, i) => (i === 2 ? Math.max(v, -2.4) : i === 3 ? Math.min(v, 6.1) : v))) }), all = new Set(next.rooms.map((r) => r.id)); rest.update(all, all, [0, 2.9, 0], () => 0, 0); rest.light('white'); for (const l of rest.lamps) l.intensity = 0;
for (const z of FINISHED) await me.rooms.load(z.id); for (const o of me.rooms.made.values()) { o.room.group.visible = true; o.room.whole(); o.room.mirror(renderer); }
takeSeaway(); const outer = createOuter(); outer.userData.masts({ 'scope.0': 1, 'scope.1': 0.7, radar: 0.8 }); const hull = new THREE.Scene(); hull.add(outer, new THREE.HemisphereLight(0xdfeaf2, 0x39434a, 2.6)); const sun = new THREE.DirectionalLight(0xfff4e4, 3.2); sun.position.set(40, 60, -50); hull.add(sun); const s2 = sun.clone(); s2.intensity = 1.1; rest.scene.add(s2, new THREE.HemisphereLight(0xffffff, 0x9aa4a8, 1.3));
const coat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1 }); coat.color.setScalar(1.8); outer.traverse((m) => { if (m.isMesh) m.material = coat; }); // a plain coat: the sea's own needs the sea
const plane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0), clip = (o, planes) => o.traverse((m) => { if (m.isMesh) for (const q of [m.material].flat()) { if (q.clippingPlanes === planes) continue; q.clippingPlanes = planes; q.side = THREE.DoubleSide; q.needsUpdate = true; } });
// The finished room has shaders of its own, which know nothing of cutting planes
const edge = { value: 0 }; me.rooms.group.traverse((m) => { const q = m.material; if (!q?.isShaderMaterial || q.userData.cut) return; q.userData.cut = true; q.uniforms.uEdge = edge; q.vertexShader = `varying vec3 vEdge;\n${q.vertexShader.replace(/void main\(\) *\{/, 'void main() { vEdge = position;')}`; q.fragmentShader = `varying vec3 vEdge; uniform float uEdge;\n${q.fragmentShader.replace(/void main\(\) *\{/, 'void main() { if (vEdge.x > uEdge) discard;')}`; q.side = THREE.DoubleSide; q.needsUpdate = true; });
const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 600);
window.shoot = ({ at, to, fov = 28, w = 2400, h = 1000, x = 0, crew = 0.75 }) => { renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = fov; cam.position.set(...at); cam.lookAt(...to); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  plane.constant = x; clip(outer, [plane]); rest.cut.uHigh.value.set(x, 99, 99); clip(rest.scene, null); rest.scene.traverse((m) => { if (m.isMesh && m.material.isMeshBasicMaterial) { m.material.clippingPlanes = [plane]; m.material.needsUpdate = true; } });
  edge.value = crew;
  for (const o of me.rooms.made.values()) { o.room.group.visible = true; o.room.whole(); } me.watch.group.visible = true;
  renderer.autoClear = false; renderer.clear(); renderer.render(rest.scene, cam); renderer.render(hull, cam); renderer.render(me.scene, cam); return document.getElementById('view').toDataURL('image/jpeg', 0.93); };
window.me = me; window.ready = true;
