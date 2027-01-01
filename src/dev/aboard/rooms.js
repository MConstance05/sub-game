// All finished rooms of the boat: which there are, what of them is seen through open doors and ladder openings (zones.js), fetched and made when somebody comes near, thrown away when
// they have been out of sight for long. What is not seen is not drawn at all
import * as THREE from 'three';
import { ZONES, portalsOf, seen, beside, zoneAt } from './zones.js';
import { createRoom, readRoom } from './room.js';
import { createPanels } from './panels.js';
const url = (l) => Object.fromEntries(Object.entries(l).map(([k, v]) => [k.split('/').at(-1).replace(/(-words)?\.\w+$/, ''), v])), FILES = url(import.meta.glob(['../../assets/aboard/*.bin', '!**/hull.bin'], { query: '?url', import: 'default', eager: true })), WORDS = url(import.meta.glob('../../assets/aboard/*-words.webp', { query: '?url', import: 'default', eager: true }));
export const isFinished = (id) => id in FILES, FINISHED = ZONES.filter((z) => isFinished(z.id));
let worker = null, asked = 0; const waits = new Map();
function inWorker(u) { if (!worker) { worker = new Worker(new URL('./unpack.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data: { id, r, error } }) => { const w = waits.get(id); waits.delete(id); if (error) w[1](new Error(error)); else w[0](r); }; } return new Promise((ok, no) => { waits.set(++asked, [ok, no]); worker.postMessage({ id: asked, url: new URL(u, location.href).href }); }); }
export async function loadWords(id) { const t = await new THREE.TextureLoader().loadAsync(WORDS[id]); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.flipY = true; t.anisotropy = 8; return t; }
export const loadZone = async (id, apart = true) => { const [data, words] = await Promise.all([apart ? inWorker(FILES[id]) : readRoom(FILES[id]), loadWords(id)]); return { data, words }; };
const MOST = 7; // rooms kept although nobody sees them
export function createRooms(boat, surfaces, state, { first = {}, onMade = () => {} } = {}) { // first: rooms that are there already
  const portals = portalsOf(boat), made = new Map(Object.entries(first).map(([id, room]) => [id, { id, room, age: 0 }])), coming = new Set(), frustum = new THREE.Frustum(), M = new THREE.Matrix4(), own = new THREE.Matrix4(), group = new THREE.Group(), sub = new THREE.PerspectiveCamera(); let light = 'white', clock = 0, gone = false, heard = false; for (const o of made.values()) group.add(o.room.group); void sub;
  async function fetchIt(id) { if (coming.has(id) || made.has(id) || !isFinished(id)) return; coming.add(id); try { const k = await loadZone(id); if (gone) { k.words.dispose(); return; } const room = createRoom(k.data, surfaces, k.words, { keep: false }), panels = createPanels(k.data.screens, state); if (panels) { panels.update(clock + 1); room.show(panels.where, panels.texture); } k.data.a = null; room.light(light); room.group.visible = false; group.add(room.group); const o = { id, room, panels, age: clock, fresh: true }; made.set(id, o); onMade(o); } catch (e) { console.error('room', id, e); } coming.delete(id); }
  const me = {
    group, made, portals, get busy() { return coming.size; }, zoneAt, load: fetchIt, room: (id) => made.get(id)?.room ?? null, see: new Map(), near: new Set(), here: null,
    light(name) { light = name; for (const o of made.values()) o.room.light(name); },
    // Once for each picture. open(door): 0 to 1. Returns what is seen: name of the zone -> its window in the picture
    update(renderer, cam, eye, open, t) {
      if (!heard) { heard = true; renderer.domElement.addEventListener('webglcontextrestored', () => { for (const id of [...made.keys()]) if (!first[id]) me.drop(id); }); } // the card forgot everything: fetched again as they are wanted
      clock = t; M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const now = (me.see = seen(portals, eye, M.elements, (d) => open(d) > 0.02)), here = (me.here = zoneAt(...eye)?.id ?? me.here), want = new Set([...now.keys(), ...(here ? beside(portals, here) : []), ...[...now.keys()].flatMap((id) => beside(portals, id))]); /* also what lies behind the rooms in view, so that nothing is missing when doors in a row open */ me.near = want; for (const id of want) fetchIt(id);
      let one = false; for (const o of made.values()) { const w = now.get(o.id); o.room.group.visible = !!w; if (want.has(o.id)) o.age = t; if (!w) { if (o.fresh && !one && want.has(o.id)) { one = true; if (o.room.mirror(renderer, true)) o.fresh = false; } continue; } // made ready one by one, before somebody sees it
        o.fresh = false; o.room.mirror(renderer); o.panels?.update(t); const [x0, y0, x1, y1] = w, sx = 2 / (x1 - x0), sy = 2 / (y1 - y0); own.set(sx, 0, 0, -((x0 + x1) / 2) * sx, 0, sy, 0, -((y0 + y1) / 2) * sy, 0, 0, 1, 0, 0, 0, 0, 1).multiply(M); frustum.setFromProjectionMatrix(own); o.room.cull(frustum, cam.position); }
      const idle = [...made.values()].filter((o) => !want.has(o.id) && !first[o.id]).sort((a, b) => a.age - b.age); while (idle.length > MOST) me.drop(idle.shift().id); return now;
    },
    drop(id) { const o = made.get(id); if (!o) return; made.delete(id); group.remove(o.room.group); o.room.dispose(); o.panels?.dispose(); },
    dispose() { gone = true; for (const id of [...made.keys()]) me.drop(id); },
  };
  return me;
}
