// Being in the new submarine as a person: the finished control room with its crew, the other rooms still in grey behind its door, a way to walk, sit down and look round, screens and the table fed
// with what the match says. It draws and answers; it never decides anything in the match (game.js and stations.js do that)
import * as THREE from 'three';
import { shared } from '../../view/water.js';
import next from '../boats/next.js';
import { createMover } from '../walk/mover.js';
import { createDoor } from './door.js'; import { createInside, roomsFrom } from '../walk/inside.js';
import { readRoom, readSurfaces, createRoom } from './room.js';
import { createDisplays } from './displays.js';
import { createTacmap, reliefOf } from './tacmap.js';
import { loadCrew, createWatch } from './crew.js';
import { lampsFor } from './lamps.js';
import { STATIONS, stationOf } from './stations.js';
import roomFile from '../../assets/aboard/control.bin?url';
import surfaceFile from '../../assets/aboard/surfaces.webp?url';
import wordFile from '../../assets/aboard/control-words.webp?url';

const BOX = [-4.35, 4.35, 2.86, 9, -24.01, -12.93], within = (x, y, z) => x > BOX[0] && x < BOX[1] && y > BOX[2] - 0.1 && y < BOX[3] && z > BOX[4] && z < BOX[5], clamp = (v, a, b) => Math.min(b, Math.max(a, v)), LIGHTS = ['white', 'night', 'reserve'], DRY = { uUnder: 0, uFogDensity: 0, uLight: 1 };
const EYE = 0.936, SEATED = 1.235 / 1.79; // the height of the eyes, for one who stands and one who sits, as a part of their height (measured on the crew)
export const loadAboard = async () => { const [data, surfaces, words] = await Promise.all([readRoom(roomFile), readSurfaces(surfaceFile), new THREE.TextureLoader().loadAsync(wordFile), loadCrew(), ...[500, 600, 700].map((w) => document.fonts.load(`${w} 24px "Barlow Condensed"`))]); words.generateMipmaps = true; words.minFilter = THREE.LinearMipmapLinearFilter; words.flipY = true; words.anisotropy = 8; return { data, surfaces, words }; };

export function createAboard(kit, { terrain, order = () => {}, height = 1.79 } = {}) {
  const hatch = next.doors.find((d) => d.id === 'cruise-command.upper'), door = createDoor(hatch);
  const boat = { ...next, parts: next.parts.filter((p) => !p.box || !within(p.box[0], p.box[1], p.box[2])), crew: [] }, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(68, 1, 0.035, 120), room = createRoom(kit.data, kit.surfaces, kit.words), lamps = lampsFor(scene), displays = createDisplays({ boat: next }), state = displays.state;
  state.terrain = terrain; state.relief = reliefOf(terrain); state.me = null; const map = createTacmap(state, { name: displays.name, order }), who = createMover({ ...next }, { height, at: [0.95, 2.9, -13.6] }), watch = createWatch({ posts: next.posts }), rest = createInside(boat, null), plain = rest.scene.children.find((o) => o.position.distanceTo(door.group.position) < 1e-3); who.yaw = -0.12; who.pitch = -0.05;
  room.show(displays.where, displays.texture).show((id) => (id === 'table' ? [0, 0, 1, 1] : null), map.texture); scene.add(room.group, watch.group, door.group);
  // The grey rooms leave out the box where the finished one stands: a point is dropped only where all four planes drop it
  const planes = [[0, 0, -1, BOX[4]], [0, 0, 1, -BOX[5]], [0, -1, 0, BOX[2]], [0, 1, 0, -BOX[3]]].map(([x, y, z, d]) => new THREE.Plane(new THREE.Vector3(x, y, z), d)), holes = new WeakSet(), hollow = () => rest.scene.traverse((o) => { if (o.isMesh && !holes.has(o.material)) { holes.add(o.material); o.material.clippingPlanes = planes; o.material.clipIntersection = true; o.material.needsUpdate = true; } });
  let light = 0, t = 0, zoom = 0, wantZoom = 0, finger = [0.5, 0.4], bob = 0, stride = 0, close = 0; const lean = [0, 0, 0], keys = new Set(), E = new THREE.Euler(0, 0, 0, 'YXZ');
  const me = {
    scene, cam, room, displays, map, who, watch, state, rest, keys, get post() { return who.post; }, get station() { return who.post ? stationOf(who.post.id) : null; }, get light() { return LIGHTS[light]; },
    lit(name) { light = name ? LIGHTS.indexOf(name) : (light + 1) % 3; room.light(LIGHTS[light]); rest.light(LIGHTS[light]); state.dark = light > 0; return LIGHTS[light]; },
    look(dx, dy) { if (who.post?.use === 'table') { finger = [clamp(finger[0] + dx * 0.0011, 0, 1), clamp(finger[1] + dy * 0.00055, 0, 1)]; map.point(...finger); return; } const k = 0.0021 * (1 - zoom * 0.6); who.yaw += dx * k; who.pitch = clamp(who.pitch - dy * k, -1.4, 1.35); },
    press() { return who.post?.use === 'table' ? map.press(...finger) : null; }, wheel(d) { if (who.post?.use === 'table') map.view.zoom = clamp(map.view.zoom * Math.exp(-d * 0.0012), 0.05, 1.6); }, near: () => who.near(), closer(on) { wantZoom = on ? 1 : 0; },
    // E: a door, a ladder, a seat. `may` can refuse a seat (somebody else sits there). The one of the crew who sat there gets up, and comes back afterwards
    use(may = () => true) { const o = who.near(); if (o?.kind === 'post' && !may(o.post)) return null; const was = who.post; who.use(o); if (was) watch.away.delete(was.id); if (who.post) { watch.away.add(who.post.id); if (who.post.use === 'table') { finger = [0.5, 0.33]; map.point(...finger); } } else map.point(null); return o; },
    stand() { if (who.post) me.use(); },
    step(dt) {
      t += dt; const on = (k) => keys.has(k), b = state.me; if (b) { const k = 1 - Math.exp(-dt * 3); lean[0] += ((b.p ?? 0) - lean[0]) * k; lean[1] += ((b.r ?? 0) - lean[1]) * k; }
      who.step(dt, { ahead: (on('KeyW') || on('ArrowUp') ? 1 : 0) - (on('KeyS') || on('ArrowDown') ? 1 : 0), side: (on('KeyD') || on('ArrowRight') ? 1 : 0) - (on('KeyA') || on('ArrowLeft') ? 1 : 0), run: on('ShiftLeft') || on('ShiftRight') }, { slope: [0, -Math.tan(lean[0])] });
      if (!who.post && !who.climb) for (const p of watch.list) if (p.stand && !watch.away.has(p.id) && Math.abs(who.at[1] - p.y) < 0.5) { const x = who.at[0] - p.x, z = who.at[2] - p.z, d = Math.hypot(x, z), least = 0.44; if (d < least) { const q = [p.x + (x / (d || 1)) * least, who.at[1], p.z + (z / (d || 1)) * least]; if (!who.stops(...q)) who.at = q; } } // nobody walks through anybody
      zoom += (wantZoom - zoom) * (1 - Math.exp(-dt * 11)); if (who.speed > 0.15 && !who.climb) { bob += dt * (who.speed * 1.15 + 1.1) * Math.PI; stride += (Math.min(1, who.speed / 1.35) - stride) * Math.min(1, dt * 5); } else stride -= stride * Math.min(1, dt * 5);
      const want = who.post?.use === 'table' ? 1 : 0; close += (want - close) * (1 - Math.exp(-dt * 5)); state.posts = { helm: who.post?.use === 'helm' };
      const h = who.height, y = who.at[1] + h * (who.post?.pose === 'sit' ? SEATED : EYE) + Math.sin(bob * 2) * 0.016 * stride; cam.position.set(who.at[0] + Math.cos(who.yaw) * Math.cos(bob) * 0.011 * stride, y + 0.36 * close, who.at[2] - 0.86 * close);
      cam.quaternion.setFromEuler(E.set(who.pitch * (1 - close) - 1.12 * close + lean[0] * 0.35, -who.yaw * (1 - close), -lean[1] * 0.35)); const fov = 68 - 34 * zoom + 5 * close; if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
      displays.update(t, me.renderer); map.update(t, me.renderer); watch.step(dt, cam);
    },
    // Draws the rooms with the renderer of the game, and leaves that as it was
    render(renderer) { // no sea in here: what the game has just told every material about the water round the camera is taken back for the moment
      const sea = Object.entries(DRY).map(([k, v]) => { const w = shared[k].value; shared[k].value = v; return [k, w]; }); try { me.paint(renderer); } finally { for (const [k, w] of sea) shared[k].value = w; }
    },
    paint(renderer) {
      me.renderer = renderer; const size = renderer.getSize(new THREE.Vector2()), a = size.x / size.y; if (cam.aspect !== a) { cam.aspect = a; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); const was = [renderer.toneMappingExposure, renderer.autoClear, renderer.localClippingEnabled, renderer.getRenderTarget()]; renderer.setRenderTarget(null); renderer.toneMappingExposure = 0.8; renderer.localClippingEnabled = true;
      room.mirror(renderer); lamps.take(LIGHTS[light], room, renderer); renderer.autoClear = false; renderer.clear();
      const { see, keep } = roomsFrom(next, who.at, (d) => who.doors.get(d.id).open), inRoom = within(...who.at); rest.update(keep, see, who.at, (d) => who.doors.get(d.id).open, t); hollow(); if (plain) plain.visible = false; if (!me.alone) renderer.render(rest.scene, cam);
      const open = inRoom || see.has('command'); room.group.visible = watch.group.visible = open; door.group.visible = open || see.has('cruise'); door.set(who.doors.get(hatch.id).open); if (door.group.visible) renderer.render(scene, cam); [renderer.toneMappingExposure, renderer.autoClear, renderer.localClippingEnabled] = was; renderer.setRenderTarget(was[3]);
    },
    hints() { const s = me.station && STATIONS[me.station]; return s ? { name: who.post.name, keys: [...s.help, ['E', 'get up']] } : null; },
    dispose() { watch.dispose(); door.dispose(); room.dispose(); rest.dispose(); displays.dispose(); map.texture.dispose(); },
  };
  me.lit('white'); return me;
}
