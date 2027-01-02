// All finished rooms of the boat: which there are, what of them is seen through open doors and ladder openings (zones.js), fetched and made when somebody comes near, thrown away when
// they have been out of sight for long. What is not seen is not drawn at all
import { CHAIRS } from './crew/chairs.js';
import { takeLoose } from './loose.js';
import * as THREE from 'three';
import { ZONES, portalsOf, seen, beside, zoneAt } from './zones.js';
import { createRoom, readRoom } from './room.js';
import { createPanels } from './panels.js';
import { makeReady } from './ready.js';
import { faults } from '../../faults.js';
const url = (l) => Object.fromEntries(Object.entries(l).map(([k, v]) => [k.split('/').at(-1).replace(/(-words)?\.\w+$/, ''), v])), FILES = url(import.meta.glob(['../../assets/aboard/*.bin', '!**/hull.bin'], { query: '?url', import: 'default', eager: true })), WORDS = url(import.meta.glob('../../assets/aboard/*-words.webp', { query: '?url', import: 'default', eager: true }));
export const isFinished = (id) => id in FILES, FINISHED = ZONES.filter((z) => isFinished(z.id));
let worker = null, asked = 0; const waits = new Map();
export function inWorker(u, more = {}) { if (!worker) { worker = new Worker(new URL('./unpack.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data: { id, r, error } }) => { const w = waits.get(id); waits.delete(id); if (error) w[1](new Error(error)); else w[0](r); }; } return new Promise((ok, no) => { waits.set(++asked, [ok, no]); worker.postMessage({ id: asked, url: u && new URL(u, location.href).href, ...more }); }); }
// Unpacked beside the page, not at the moment the graphics card asks for it. The picture is turned over here, because the card does not do that with a picture that is already unpacked
export async function loadWords(id) { const i = await createImageBitmap(await (await fetch(WORDS[id])).blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), t = new THREE.Texture(i); t.addEventListener('dispose', () => i.close()); t.format = THREE.RedFormat; /* only how much ink there is, no colour: a quarter of the memory, 16 MB less for each room, and the same picture to the last point */ t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; return t; }
export const loadZone = async (id, apart = true) => { const [data, words] = await Promise.all([apart ? inWorker(FILES[id], { zone: id }) : readRoom(FILES[id]).then((r) => ({ ...r, adrift: takeLoose(id, r) })), loadWords(id)]); return { data, words }; };
const MOST = 5, AHEAD = 2, AT_ONCE = 2; // rooms kept although nobody sees them; how many rooms further than those in view are fetched beforehand; how many at the same time
const VEIL = { white: [0.16, 0.165, 0.155], night: [0.030, 0.014, 0.013], reserve: [0.085, 0.02, 0.012] };
export function createRooms(boat, surfaces, state, { first = {}, onMade = () => {}, onGone = () => {} } = {}) { // first: rooms that are there already
  const portals = portalsOf(boat), made = new Map(Object.entries(first).map(([id, room]) => [id, { id, room, age: 0 }])), coming = new Set(), frustum = new THREE.Frustum(), M = new THREE.Matrix4(), own = new THREE.Matrix4(), group = new THREE.Group(), sub = new THREE.PerspectiveCamera(); let light = 'white', clock = 0, gone = false, heard = false; for (const o of made.values()) group.add(o.room.group); void sub;
  // A room that is still on its way is never a black hole: its doorway or deck opening is closed by a plain sheet in the light of the moment. One mesh for all of them, drawn from the beginning
  const spots = new Float32Array(portals.length * 12), veil = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false })); veil.geometry.setAttribute('position', new THREE.BufferAttribute(spots, 3)); veil.geometry.setIndex(portals.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k))); veil.frustumCulled = false; group.add(veil); let veiled = '';
  const cover = (now) => { const l = portals.map((q) => [q.a, q.b].some((id) => now.has(id) && isFinished(id) && !made.has(id))), key = l.map(Number).join(''); if (key === veiled) return; veiled = key; portals.forEach((q, i) => q.p.forEach((v, j) => spots.set(l[i] ? v : q.p[0], i * 12 + j * 3))); veil.geometry.attributes.position.needsUpdate = true; };
  async function fetchIt(id) { if (coming.has(id) || made.has(id) || !isFinished(id)) return; coming.add(id); try { const k = await loadZone(id); if (gone) { k.words.dispose(); return; } k.data.loose = CHAIRS.filter((c) => c.zone === id); const room = createRoom(k.data, surfaces, k.words, { keep: false }), panels = createPanels(k.data.screens, state); if (panels) { panels.update(clock + 1); room.show(panels.where, panels.texture); } k.data.a = null; room.light(light); room.group.visible = false; group.add(room.group); const o = { id, room, panels, age: clock, fresh: true }; made.set(id, o); onMade(o); } catch (e) { console.error('room', id, e); } coming.delete(id); }
  const me = {
    group, made, portals, get busy() { return coming.size; }, zoneAt, load: fetchIt, room: (id) => made.get(id)?.room ?? null, see: new Map(), near: new Set(), here: null,
    light(name) { light = name; veil.material.color.setRGB(...VEIL[name]); for (const o of made.values()) o.room.light(name); },
    // Once for each picture. open(door): 0 to 1. Returns what is seen: name of the zone -> its window in the picture
    update(renderer, cam, eye, open, t) {
      if (!heard) { heard = true; renderer.domElement.addEventListener('webglcontextrestored', () => { for (const id of [...made.keys()]) if (!first[id]) me.drop(id); }); } // the card forgot everything: fetched again as they are wanted
      clock = t; M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const now = (me.see = seen(portals, eye, M.elements, (d) => open(d) > 0.02)), here = (me.here = zoneAt(...eye)?.id ?? me.here), want = new Set([...now.keys(), ...(here ? beside(portals, here) : []), ...[...now.keys()].flatMap((id) => beside(portals, id))]); /* also what lies behind the rooms in view, so that nothing is missing when doors in a row open */ me.near = want;
      const order = [...want]; for (let k = 1, last = order; k < AHEAD; k++) { last = [...new Set(last.flatMap((id) => beside(portals, id)))].filter((id) => !order.includes(id)); order.push(...last); } for (const id of order) want.add(id); for (const id of order) if (coming.size < AT_ONCE || now.has(id)) fetchIt(id); cover(now);
      let one = false, drew = false; for (const o of made.values()) { const w = now.get(o.id); o.room.group.visible = !!w; if (want.has(o.id)) o.age = t; if (!w) { if (o.fresh && !one && want.has(o.id)) { one = true; if (!o.handed) o.handed = o.room.hand(renderer, [o.panels?.texture]); else if (o.room.mirror(renderer, true)) o.fresh = false; } continue; } // made ready one by one, before somebody sees it
        o.fresh = false; o.room.mirror(renderer); if (!drew && o.panels?.update(t, renderer)) drew = true; const [x0, y0, x1, y1] = w, sx = 2 / (x1 - x0), sy = 2 / (y1 - y0); own.set(sx, 0, 0, -((x0 + x1) / 2) * sx, 0, sy, 0, -((y0 + y1) / 2) * sy, 0, 0, 1, 0, 0, 0, 0, 1).multiply(M); frustum.setFromProjectionMatrix(own); o.room.cull(frustum, cam.position); }
      const idle = [...made.values()].filter((o) => !want.has(o.id) && !first[o.id]).sort((a, b) => a.age - b.age); while (idle.length > MOST) me.drop(idle.shift().id); return now;
    },
    // For pictures from the sea: which of these can be drawn now. The others are fetched and made ready bit by bit
    finished: isFinished, ready: (renderer, ids) => makeReady(made, ids, (id) => { if (coming.size < AT_ONCE) fetchIt(id); }, renderer),
    // A hole as tear.js describes it, torn into a finished room: worked out beside the page, shown when it is there (a third of a second). Asked for as often as one likes
    tear(id, hole, i) { const o = made.get(id); if (!o) return null; const l = (o.torn ??= new Map()), now = l.get(hole.n); if (now) return now === true ? null : now; l.set(hole.n, true); const { n, z, a, area } = hole, zone = ZONES.find((q) => q.id === id); inWorker(FILES[id], { hole: { n, z, a, area }, R: hole.R, loose: CHAIRS.filter((c) => c.zone === id), zone: id, box: zone.box.slice(2, 4) }).then((d) => { if (gone || made.get(id) !== o || l.get(n) !== true) return; l.set(n, d ? o.room.tear(hole, d, i) : { bits: [], empty: true }); }).catch((e) => { l.delete(n); faults.report('a torn room', e); }); return null; },
    mend(id, n, i) { const o = made.get(id); if (!o?.torn?.has(n)) return; o.torn.delete(n); o.room.tear({ n }, null, i); },
    drop(id) { const o = made.get(id); if (!o) return; made.delete(id); group.remove(o.room.group); onGone(o.room); o.room.dispose(); o.panels?.dispose(); },
    dispose() { gone = true; for (const id of [...made.keys()]) me.drop(id); veil.geometry.dispose(); veil.material.dispose(); },
  };
  return me;
}
