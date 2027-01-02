// Being in the new submarine as a person: the finished control room with its crew, the other rooms still in grey behind its door, a way to walk, sit down and look round, screens and the table fed
// with what the match says. It draws and answers; it never decides anything in the match (game.js and stations.js do that)
import * as THREE from 'three';
import { shared } from '../../view/water.js';
import next from '../boats/next.js';
import { createMover } from '../walk/mover.js';
import solids from './solids.json';
import { createDoor } from './door.js'; import { createInside } from '../walk/inside.js';
import { createMoves } from './moves.js';
import { createRooms, isFinished, loadZone } from './rooms.js'; import { ZONES, portalsOf, zoneAt, placeAt } from './zones.js'; import { createSway } from './sway.js';
import { readSurfaces, createRoom } from './room.js';
import { createMirrors } from './mirrors.js';
import { createDisplays } from './displays.js';
import { createTacmap, reliefOf } from './tacmap.js';
import { loadCrew, createWatch } from './crew.js';
import { lampsFor } from './lamps.js';
import { createFlood } from '../damage/flood.js'; import { createDoorsOf } from '../damage/doors.js';
import { STATIONS, stationOf } from './stations.js';
import { createKeybox } from './keybox.js'; import { KEYS } from './launchkeys.js';
import { createCameras } from './cameras.js'; import { FEEDS, nameOfView, nextView } from './camlist.js';
import surfaceFile from '../../assets/aboard/surfaces.webp?url';

const POINTS = Object.values(import.meta.glob('./points/*.json', { eager: true, import: 'default' })).flatMap((f) => f.points); // what the crew can hold on to, from the rooms that have written it down
const BOX = [-4.35, 4.35, 2.86, 9, -24.01, -12.93], within = (x, y, z) => x > BOX[0] && x < BOX[1] && y > BOX[2] - 0.1 && y < BOX[3] && z > BOX[4] && z < BOX[5], clamp = (v, a, b) => Math.min(b, Math.max(a, v)), LIGHTS = ['white', 'night', 'reserve'], DRY = { uUnder: 0, uFogDensity: 0, uLight: 1 };
const middle = (id) => { const { box } = ZONES.find((z) => z.id === id); return (box[4] + box[5]) / 2; };
const SEEN = 0.7; // seconds the eye stays at one's own launch key after it is round, until its display has said so and the hand has let go
const EYE = 0.936, SEATED = 1.235 / 1.79; // the height of the eyes, for one who stands and one who sits, as a part of their height (measured on the crew)
export const loadAboard = async () => { const [{ data, words }, surfaces] = await Promise.all([loadZone('control', false), readSurfaces(surfaceFile), loadCrew(), ...[500, 600, 700].map((w) => document.fonts.load(`${w} 24px "Barlow Condensed"`))]); return { data, surfaces, words }; };

// Where the water is over somebody's chest they float: the eyes stay just over it, as far as the deck above allows, and go under when the room is full. Metres the eye is higher than standing
const swim = (deep, floor, h, dt, was, t) => { const top = [5.35, 2.72, 0.17].find((y) => y - floor < 2.7) ?? floor + 2.4, up = Math.min(Math.max(0, deep + 0.10 - h * EYE), Math.max(0, top - floor - h * EYE)), to = deep > h * 0.72 ? up + 0.035 * Math.sin(t * 1.7) + 0.02 * Math.sin(t * 2.9) : 0; return was + (to - was) * (dt ? 1 - Math.exp(-dt * 3) : 1); };
export function createAboard(kit, { terrain, order = () => {}, height = 1.79 } = {}) {
  const hatches = next.doors.filter((d) => d.kind === 'hatch'), doors = hatches.map((d) => { const q = portalsOf(next).find((p) => p.door === d.id), [into, from] = [q.a, q.b].sort((a, b) => middle(b) - middle(a)); return createDoor(d, into, from); }), finished = ZONES.filter((z) => z.id !== 'control' && isFinished(z.id)), ready = (p) => { const [x, y, z] = p.box ?? p.ball?.[0] ?? p.tube[0].map((v, i) => (v + p.tube[1][i]) / 2), q = zoneAt(x, y, z); return !!q && isFinished(q.id); };
  const boat = { ...next, parts: next.parts.filter((p) => !ready(p)), crew: [] }, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(68, 1, 0.035, 120), room = createRoom(kit.data, kit.surfaces, kit.words), lamps = lampsFor(scene), displays = createDisplays({ boat: next }), state = displays.state;
  state.terrain = terrain; state.relief = reliefOf(terrain); state.me = null; const map = createTacmap(state, { name: displays.name, order }), who = createMover({ ...next, parts: [...next.parts, ...Object.values(solids).flat().map((box, i) => ({ id: `solid.${i}`, box }))] }, { height, at: [0.95, 2.9, -13.6], zone: placeAt }), watch = createWatch({ posts: next.posts, boat: next, solids, points: POINTS }), rest = createInside(boat, null, { without: finished.map((z) => z.box) }), plain = rest.scene.children.filter((o) => doors.some((d) => o.position.distanceTo(new THREE.Vector3(...d.at)) < 1e-3)), rooms = createRooms(next, kit.surfaces, state, { first: { control: room }, onGone: (r) => lamps.forget(r) }), moves = createMoves(rooms, state), flood = createFlood({ scene, rooms, stops: who.stops }), ways = createDoorsOf(who, state); who.yaw = -0.12; who.pitch = -0.05;
  room.show((id) => (id in FEEDS ? null : displays.where(id)), displays.texture).show((id) => (id === 'table' ? [0, 0, 1, 1] : null), map.texture); scene.add(rooms.group, watch.group); const cameras = createCameras(room, Object.assign(displays.where, { texture: displays.texture })), keybox = createKeybox(room, watch);
  const mirrors = createMirrors(rooms, { walls: next.parts.filter((p) => p.kind === 'wall' && p.box).map((p) => p.box) }); scene.add(mirrors.mesh);
  // The grey rooms leave out the box where the finished one stands: a point is dropped only where all four planes drop it
  const planes = [[0, 0, -1, BOX[4]], [0, 0, 1, -BOX[5]], [0, -1, 0, BOX[2]], [0, 1, 0, -BOX[3]]].map(([x, y, z, d]) => new THREE.Plane(new THREE.Vector3(x, y, z), d)), holes = new WeakSet(), hollow = () => rest.scene.traverse((o) => { if (o.isMesh && !holes.has(o.material)) { holes.add(o.material); o.material.clippingPlanes = planes; o.material.clipIntersection = true; o.material.needsUpdate = true; } });
  let fight = -1, alarm = null, light = 0, t = 0, zoom = 0, wantZoom = 0, finger = [0.5, 0.4], bob = 0, stride = 0, floats = 0, close = 0, keyed = 9, atKey = 0, lastKey = null, fresh = true, wasGo = false, across = false, round = 0, swing = 0; const lean = [0, 0, 0], keys = new Set(), E = new THREE.Euler(0, 0, 0, 'YXZ'), LOOK = new THREE.Matrix4(), TO = new THREE.Quaternion(), TURN = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  const touches = new Map(), sway = createSway(), before = [...who.at]; watch.sway = sway; watch.doors = { state: (id) => who.doors.get(id), open: (d, v, p) => ways.pass(d.id, !!v, p?.team !== undefined) }; who.more = (at) => { const here = zoneAt(at[0], at[1] + 1, at[2])?.id, out = []; for (const f of touches.values()) out.push(...f(here)); return out; };
  const me = {
    flood, ways, sway, scene, cam, room, rooms, cameras, keybox, displays, map, who, watch, state, rest, keys, get post() { return who.post; }, get station() { return who.post ? stationOf(who.post.id) : null; }, get light() { return LIGHTS[light]; }, emergency(v = null) { alarm = v; }, // null: as the boat is; true or false: for trying it out
    lit(name) { light = name ? LIGHTS.indexOf(name) : (light + 1) % 3; rooms.light(LIGHTS[light]); rest.light(LIGHTS[light]); state.dark = light > 0; return LIGHTS[light]; },
    look(dx, dy) { if (who.post?.use === 'table') { finger = [clamp(finger[0] + dx * 0.0011, 0, 1), clamp(finger[1] + dy * 0.00055, 0, 1)]; map.point(...finger); return; } const k = 0.0021 * (1 - zoom * 0.6); who.yaw += dx * k; who.pitch = clamp(who.pitch - dy * k, -1.4, 1.35); },
    press() { return who.post?.use === 'table' ? map.press(...finger) : null; }, /* somebody out on a ladder, on deck or in the sea (deck.js) */ deck: null, /* who of the crew models stands or sits for another player at each launch key, or null */ mates: {}, over: false, wheel(d) { const s = me.screen(); if (s && cameras.shows[s.id] === 'mast') { order('view', { views: { ...cameras.shows, turn: cameras.turned + d * 0.0012 } }); return; } if (who.post?.use === 'table') map.view.zoom = clamp(map.view.zoom * Math.exp(-d * 0.0012), 0.05, 1.6); }, near: () => (me.deck?.active ? me.deck.near() : who.near()), beside: (o) => (me.deck?.active ? me.deck.beside(o) : who.beside(o)), closer(on) { wantZoom = on ? 1 : 0; },
    // Something more to touch: `list(zone)` gives records as in targets.js for the zone one is in. Called again with null it is gone
    touch(name, list) { if (list) touches.set(name, list); else touches.delete(name); },
    // Where a place in the boat is on the screen, 0 to 1 from the left and the top; null behind the eye
    onScreen(at) { const v = new THREE.Vector3(...at).project(cam); return v.z > 1 ? null : [(v.x + 1) / 2, (1 - v.y) / 2]; },
    // Everybody on foot or at work in here: crew, mates, and the one who plays
    get people() { const z = (q) => zoneAt(q[0], q[1] + 1, q[2])?.id ?? null, at = [...who.at]; return [{ id: 'me', at, yaw: who.yaw, v: who.speed, r: who.body.r, zone: me.deck?.zone ?? z(at), me: true }, ...watch.list.filter((p) => p.id !== 'me' && !p.gone && !watch.away.has(p.id)).map((p) => { const q = [p.x, p.y, p.z]; return { id: p.id, at: q, yaw: p.yaw ?? p.h ?? 0, v: p.v ?? 0, r: 0.24, zone: p.zone ?? z(q) }; })]; },
    // E: what the eye rests on, a door, a ladder, a seat. `may` can refuse a seat (somebody else sits there). The one of the crew who sat there gets up, and comes back afterwards
    use(may = () => true, o = me.near()) { if (!o || o.off) return o ?? null; if (o?.kind === 'post' && !may(o.post)) return null; if (ways.use(o)) return o; const was = who.post; who.use(o); if (was) watch.away.delete(was.id); if (who.post) { watch.away.add(who.post.id); if (who.post.use === 'table') { finger = [0.5, 0.33]; map.point(...finger); } } else map.point(null); return o; },
    stand() { if (who.post) me.use(); },
    step(dt) {
      t += dt; const on = (k) => keys.has(k), b = state.me; if (b) { const k = 1 - Math.exp(-dt * 3); lean[0] += ((b.p ?? 0) - lean[0]) * k; lean[1] += ((b.r ?? 0) - lean[1]) * k; } sway.step(dt, b);
      who.step(dt, { ahead: (on('KeyW') || on('ArrowUp') ? 1 : 0) - (on('KeyS') || on('ArrowDown') ? 1 : 0), side: (on('KeyD') || on('ArrowRight') ? 1 : 0) - (on('KeyA') || on('ArrowLeft') ? 1 : 0), run: on('ShiftLeft') || on('ShiftRight') }, { slope: [0, -Math.tan(lean[0])], wet: flood.wade(b, who.at) }); ways.step(dt);
      if (!who.post && !who.climb) for (const p of watch.list) if (!p.f.seat && !p.f.climbs && !p.gone && !watch.away.has(p.id) && (!watch.sees || p.other || watch.sees.has(p.zone ?? 'control')) && Math.abs(who.at[1] - p.y) < 0.5) { const x = who.at[0] - p.x, z = who.at[2] - p.z, d = Math.hypot(x, z), least = 0.44; if (d < least) { const q = [p.x + (x / (d || 1)) * least, who.at[1], p.z + (z / (d || 1)) * least]; if (!who.stops(...q)) who.at = q; } } // nobody walks through anybody
      me.deck?.step(dt, keys);
      zoom += (wantZoom - zoom) * (1 - Math.exp(-dt * 11)); if (who.speed > 0.15 && !who.climb) { bob += dt * (who.speed * 1.15 + 1.1) * Math.PI; stride += (Math.min(1, who.speed / 1.35) - stride) * Math.min(1, dt * 5); } else stride -= stride * Math.min(1, dt * 5);
      const want = who.post?.use === 'table' ? 1 : 0; close += (want - close) * (1 - Math.exp(-dt * 5)); state.posts = { helm: who.post?.use === 'helm' };
      const h = who.height, y = who.at[1] + h * (who.post?.pose === 'sit' ? SEATED : EYE) + Math.sin(bob * 2) * 0.016 * stride + (floats = swim(flood.wade(b, who.at), who.at[1], h, who.climb ? 0 : dt, floats, t)); cam.position.set(who.at[0] + Math.cos(who.yaw) * Math.cos(bob) * 0.011 * stride, y + 0.36 * close, who.at[2] - 0.86 * close);
      cam.quaternion.setFromEuler(E.set(who.pitch * (1 - close) - 1.12 * close + lean[0] * 0.35 * (1 - close), -who.yaw * (1 - close), -lean[1] * 0.35 * (1 - close))); const fov = 68 - 34 * zoom + 5 * close; if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
      { // at one of the two launch keys the eye goes down to it for a moment, and back
        const q = state.keys, k = q && { table: 'a', missiles: 'b' }[who.post?.id], o = k === 'a' ? 'b' : 'a'; if (!k || !keybox) keyed = 9; else if (q.go !== wasGo || q[k].s === 1 || fresh) keyed = q.go && across ? 2.2 : 0; fresh = !q; wasGo = q?.go ?? false; keyed += dt;
        // once it is round and its display has said so, the eye goes over to whoever turns the other one, an officer or another player, and stays until both are released
        round = k && q[k].s === 2 ? round + dt : 0; if (!round) across = false; else if (!q.go && (q.help?.includes(o) || me.mates[o])) { keyed = 0; if (round > SEEN) across = true; } atKey += ((k && keyed < 3.2 ? 1 : 0) - atKey) * (1 - Math.exp(-dt * 6)); lastKey = k || lastKey; swing += ((across ? 1 : 0) - swing) * (1 - Math.exp(-dt * 7));
        if (atKey > 0.002 && lastKey && keybox) { const e = keybox.eye(lastKey), to = keybox.over(lastKey === 'a' ? 'b' : 'a'); LOOK.lookAt(e.at, e.look, UP); TO.setFromRotationMatrix(LOOK); if (swing > 0.002) { LOOK.lookAt(to.at, to.look, UP); TO.slerp(TURN.setFromRotationMatrix(LOOK), swing); e.at.lerp(to.at, swing); } cam.position.lerp(e.at, atKey); cam.quaternion.slerp(TO, atKey); cam.fov += (46 - cam.fov) * atKey; cam.updateProjectionMatrix(); }
      }
      me.deck?.look(cam); keybox?.step(dt, state.keys ?? null, { table: 'a', missiles: 'b' }[who.post?.id] ?? null, atKey > 0.05 && swing < 0.3, me.mates); const screens = !rooms.see.size || rooms.see.has('control'); /* while nobody sees the control room its displays only keep listening */ displays.update(t, screens ? me.renderer : null); if (screens) map.update(t, me.renderer, who.post?.use === 'table' ? 0.12 : 0.5); watch.sees = rooms.see.size ? rooms.see : null; watch.player = who.at; flood.people ??= () => watch.list.filter((p) => !watch.away.has(p.id)); watch.alarm = alarm ?? !!(b && (b.fl > 0 || Object.values(state.rooms ?? {}).some((v) => v > 0))); if (b && (state.tp?.length || state.ml?.length)) fight = t + 45; watch.battle = t < fight; watch.boat = b; watch.mirrored = !!mirrors.now; watch.playerV = dt > 0 ? [(who.at[0] - before[0]) / dt, (who.at[2] - before[2]) / dt].map((v) => clamp(v, -3, 3)) : null; before.splice(0, 3, ...who.at); watch.step(dt, cam); for (const [c, by] of watch.chairs) rooms.room(c.zone)?.slide(c.id, by); moves.step(dt); flood.step(dt, b, LIGHTS[light]);
    },
    // The outside cameras, before the room is drawn: stage is the game's own view of the sea (game.js)
    watchOutside(dt, stage) { cam.updateMatrixWorld(); cameras.set(state.views); cameras.step(dt, cam, rooms.see.has('control') || rooms.here === 'control', stage, state); },
    // The next camera on the display somebody looks at from their seat; on foot it is one of the things E does (touch)
    camera(s = me.screen()) { if (s) order('view', { views: { ...cameras.shows, turn: null, [s.id]: nextView(cameras.shows[s.id]) } }); return s; }, get atKey() { return atKey > 0.5; }, screen: () => (close > 0.5 || atKey > 0.1 ? null : cameras.aimed(cam.position.toArray(), cam.getWorldDirection(new THREE.Vector3()).toArray())), screenName: (s) => `${nameOfView(cameras.shows[s.id])}, next camera`,
    // Draws the rooms with the renderer of the game, and leaves that as it was
    render(renderer) { // no sea in here: what the game has just told every material about the water round the camera is taken back for the moment
      const sea = Object.entries(DRY).map(([k, v]) => { const w = shared[k].value; shared[k].value = v; return [k, w]; }); try { me.paint(renderer); } finally { for (const [k, w] of sea) shared[k].value = w; }
    },
    paint(renderer) {
      me.renderer = renderer; const size = renderer.getSize(new THREE.Vector2()), a = size.x / size.y; if (cam.aspect !== a) { cam.aspect = a; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); const was = [renderer.toneMappingExposure, renderer.autoClear, renderer.localClippingEnabled, renderer.getRenderTarget()]; renderer.setRenderTarget(null); renderer.toneMappingExposure = 0.8; renderer.localClippingEnabled = true;
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); mirrors.draw(renderer, scene, cam); const opened = (id) => who.doors.get(id)?.open ?? me.deck?.hatches.open(id) ?? 0, eye = me.deck?.seenFrom() ?? cam.position, see = rooms.update(renderer, cam, [eye.x, eye.y, eye.z], opened, t), grey = new Set(), keep = new Set(); for (const d of doors) d.set(opened(d.id), rooms); flood.warm(renderer, cam); room.mirror(renderer); lamps.take(LIGHTS[light], rooms.room(rooms.here) ?? room, renderer); renderer.autoClear = false; if (me.over) { renderer.clearDepth(); me.deck.mask(renderer, cam); } else renderer.clear();
      // Rooms that are not finished yet are still seen in grey
      for (const z of ZONES) if (!isFinished(z.id)) { if (see.has(z.id)) grey.add(z.room); if (see.has(z.id) || rooms.near.has(z.id)) keep.add(z.room); } rest.update(keep, grey, who.at, (d) => opened(d.id), t); hollow(); for (const p of plain) p.visible = false; if (!me.alone && grey.size) renderer.render(rest.scene, cam);
      watch.group.visible = true; renderer.render(scene, cam); [renderer.toneMappingExposure, renderer.autoClear, renderer.localClippingEnabled] = was; renderer.setRenderTarget(was[3]);
    },
    hints() { const s = me.station && STATIONS[me.station]; return s ? { name: who.post.name, keys: [...s.help, ['E', 'get up']] } : null; },
    dispose() { mirrors.dispose(); cameras.dispose(); keybox?.dispose(); watch.dispose(); rooms.dispose(); rest.dispose(); displays.dispose(); map.texture.dispose(); },
  };
  me.touch('cameras', (zone) => (zone === 'control' ? cameras.screens.map((s) => ({ id: `camera.${s.id}`, kind: 'camera', at: s.mid.toArray(), box: [Math.max(0.02, Math.abs(s.face.z) * s.size / 2), s.size * 0.28, Math.max(0.02, Math.abs(s.face.x) * s.size / 2)], reach: 3.6, rank: -1, name: me.screenName(s), use: () => me.camera(s) })) : []));
  if (keybox) me.touch('keys', (zone) => (zone === 'control' && state.keys && !state.keys.go ? ['a', 'b'].filter((k) => state.keys[k].s === 0).map((k) => ({ id: `key.${k}`, kind: 'key', at: keybox.box[k].lock.toArray(), r: 0.07, rank: 2, name: `turn the ${KEYS[k].name.toLowerCase()}`, off: state.mayKey?.(k) ?? null, use: () => order('key', { k }) })) : []));
  me.lit('white'); return me;
}
