// A room by itself, for pictures while it is being made: window.look({ at, to, fov, light }). tools/boat/model/look.mjs takes them
import * as THREE from 'three';
import { readSurfaces, createRoom } from './room.js';
import { createDisplays } from './displays.js';
import { createTacmap, reliefOf } from './tacmap.js';
import { buildTerrain } from '../../sim/terrain.js';
import next from '../boats/next.js';
import { loadZone } from './rooms.js'; import { createPanels } from './panels.js';
import surfaceFile from '../../assets/aboard/surfaces.webp?url';
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('view'), antialias: true, preserveDrawingBuffer: true }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.8;
const ID = new URLSearchParams(location.search).get('room') || 'control', [{ data, words }, surfaces] = await Promise.all([loadZone(ID, false), readSurfaces(surfaceFile), ...[500, 600].map((w) => document.fonts.load(`${w} 24px "Barlow Condensed"`))]);
const room = createRoom(data, surfaces, words), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, 0.03, 60); scene.add(room.group);
if (ID !== 'control') { const p = createPanels(data.screens, {}); if (p) { p.update(0); room.show(p.where, p.texture); } } else {
const d = createDisplays({ boat: next }); await d.demo(); room.show(d.where, d.texture); window.displays = d;
const terrain = buildTerrain(); d.state.terrain = terrain; d.state.relief = reliefOf(terrain); const map = createTacmap(d.state, { name: d.name }); d.state.route.push({ x: 420, z: -160 }, { x: 900, z: -90 }); map.update(0); d.redo(); d.update(0); room.show((id) => (id === 'table' ? [0, 0, 1, 1] : null), map.texture); window.map = map;
}
const crew = /crew/.test(location.search) ? await import('./crew.js') : null; let watch = null; if (crew) { await crew.loadCrew(); watch = crew.createWatch({ posts: next.posts }); scene.add(watch.group); for (let i = 0; i < 40; i++) watch.step(1 / 20, cam); window.watch = watch; }
const { lampsFor } = await import('./lamps.js'), lamps = lampsFor(scene);
window.look = ({ at, to, fov = 60, light = 'white', run = 0, w = 1600, h = 900 }) => { renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(...at); cam.lookAt(...to); room.light(light); room.mirror(renderer); for (let i = 0; i < run * 20; i++) watch?.step(1 / 20, cam); lamps.take(light, room, renderer); watch?.step(1 / 30, cam); renderer.render(scene, cam); return renderer.info.render; };
window.act = (id, what) => { const p = watch.list.find((q) => q.id === id), o = crew.DO[what]({ k: 0 }); p.lay.take(o); p.look = o.look; p.left = 1e9; }; const { createDoor } = await import('./door.js'); for (const q of next.doors) if (q.kind === 'hatch' && q.at[1] >= data.box[0][1] - 0.5 && q.at[1] < data.box[1][1] - 1 && (Math.abs(q.at[2] - data.box[0][2]) < 0.5 || Math.abs(q.at[2] - data.box[1][2]) < 0.5)) scene.add(createDoor(q).group);
window.room = room; window.ready = true;
