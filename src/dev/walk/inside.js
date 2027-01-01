// The rooms of the boat as they are seen by somebody in them, in a scene of its own whose zero is the middle of the boat. Rooms are made when somebody comes near and
// thrown away when they have gone; drawn is only what can be seen through open doors. Nothing of it exists while nobody is inside
import * as THREE from 'three';
import * as S from '../boats/shapes.js';

const centre = (p) => (p.box ? p.box[2] : p.ball ? p.ball[0][2] : (p.tube[0][2] + p.tube[1][2]) / 2);
// without: boxes [x0, x1, y0, y1, z0, z1] of rooms that are finished and drawn elsewhere (src/dev/aboard): triangles whose middle lies in one are left out
export function createInside(boat, screens, { without = [] } = {}) {
  const scene = new THREE.Scene(), cut = S.cutters(), grey = S.greyMaterial(cut), folk = S.greyMaterial(cut, { whole: true }), rooms = new Map(), heads = new Map(), leaves = new Map(), coming = new Map(), made = { count: 0, ms: 0, worst: 0 }; scene.background = null;
  const sky = new THREE.HemisphereLight(0xffffff, 0x8a9094, 1.5), lamps = [0, 1, 2].map(() => new THREE.PointLight(0xfff2dc, 11, 14, 1.4)); scene.add(sky, ...lamps); // always the same number of lamps, only in other places: a change of number would build every shader again
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff6e6 }), panel = new THREE.MeshBasicMaterial({ map: screens?.texture ?? null, toneMapped: false }), chart = new THREE.MeshBasicMaterial({ map: screens?.chart ?? null, toneMapped: false });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { uRoom: { value: new THREE.Vector3(0, 1, 5.88) }, uTime: { value: 0 } }, // where the plane is outside the room or the hull there is no water
    vertexShader: 'varying vec3 vB; void main() { vec4 b = modelMatrix * vec4(position, 1.0); vB = b.xyz; gl_Position = projectionMatrix * viewMatrix * b; }',
    fragmentShader: 'varying vec3 vB; uniform vec3 uRoom; uniform float uTime; void main() { if (vB.z < uRoom.x || vB.z > uRoom.y || length(vB.xy) > uRoom.z) discard; float w = sin(vB.x * 3.1 + uTime * 1.7) + sin(vB.z * 2.3 - uTime * 1.3) + sin((vB.x + vB.z) * 5.0 + uTime * 2.6) * 0.5; vec3 v = normalize(cameraPosition - vB); float f = pow(1.0 - abs(v.y), 3.0); gl_FragColor = vec4(mix(vec3(0.03, 0.13, 0.17), vec3(0.36, 0.47, 0.50), f * 0.7) + w * 0.012 + smoothstep(1.6, 2.4, w) * 0.05, 0.72 + 0.2 * f); }' })); water.scale.set(30, 1, 60); water.visible = false; water.frustumCulled = false; water.renderOrder = 5; scene.add(water);
  for (const d of boat.doors) if (d.kind === 'hatch') { const m = new THREE.Mesh(new THREE.BufferGeometry(), grey); m.position.set(...S.hinge(d)); m.visible = false; leaves.set(d.id, m); scene.add(m); }
  const near = (r) => (z) => z > r.from - 0.01 && z < r.to + 0.01, own = (r) => (z, f) => z >= r.from && z < r.to && !!f;
  // A room is made in small steps, so that one that is only being kept ready takes a few milliseconds of a picture and not thirty of one
  function* steps(r) {
    const g = new THREE.Group(), mine = near(r), add = (geo, mat = grey) => { if (geo) geo = less(geo, without); if (geo) { const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; g.add(m); } }, parts = boat.parts.filter((p) => { const z = centre(p); return z >= r.from && z < r.to; });
    add(S.lining(boat, r.from, r.to)); yield; const middle = (r.from + r.to) / 2, ribs = []; for (const [a, b] of [[r.from, middle], [middle + 1e-6, r.to]]) { ribs.push(S.frames(boat, a, b)); yield; } add(S.joined(ribs.filter(Boolean))); yield; add(S.decks(boat, own(r))); yield; add(S.ladders(boat, mine)); yield;
    const some = []; for (let i = 0; i < parts.length; i += 12) { some.push(S.partShapes(boat, parts.slice(i, i + 12))); yield; } if (some.length) add(S.joined(some)); yield; const people = (boat.crew ?? []).filter((p) => mine(p.at[2])); if (people.length) add(S.joined(people.map((p) => S.standing(boat, p).toNonIndexed())), folk); yield;
    const strips = lampsOf(r); if (strips.length) add(S.joined(strips.map(([x, y, z]) => S.boxOf([x, y, z, 0.16, 0.05, 1.1]))), glow); const quads = screens?.quads(parts) ?? []; if (quads.length) add(S.joined(quads), panel); const table = parts.find((p) => p.screen === 'map'); if (table && screens) { const [x, y, z, w, h] = table.box; add(new THREE.PlaneGeometry(w * 0.94, w * 0.94).rotateX(-Math.PI / 2).translate(x, y + h / 2 + 0.004, z), chart); }
    return g;
  }
  // now: all of it at once, because it is about to be seen. Otherwise as much as fits into `SLICE` milliseconds
  const SLICE = 3;
  function makeRoom(r, now) {
    if (!coming.has(r.id)) coming.set(r.id, steps(r)); const it = coming.get(r.id), began = performance.now(); let n; do n = it.next(); while (!n.done && (now || performance.now() - began < SLICE)); const ms = performance.now() - began; if (now) made.sudden = (made.sudden ?? 0) + 1; made.ms += ms; made.worst = Math.max(made.worst, ms); if (!n.done) return null;
    coming.delete(r.id); made.count++; scene.add(n.value); rooms.set(r.id, n.value); return n.value;
  }
  // Lamps hang in the middle of every way, under the beams of the deck above
  const lampsOf = (r) => boat.floors.filter((f) => f.from >= r.from - 0.1 && f.to <= r.to + 0.1).flatMap((f) => { const l = [], x = f.x && f.x[0] > 0 ? [-(f.x[0] + 0.9), f.x[0] + 0.9] : f.x || f.to - f.from < 2.6 ? [0] : [-1.25, 1.25]; for (let z = f.from + 1.2; z < f.to - 0.6; z += 3) for (const q of x) { const y = roof(q, f.y, z); if (y > 1.5) l.push([q, f.y + y - 0.05, z]); } return l; });
  let roof = () => 2.2;
  const drop = (g) => { g.removeFromParent(); g.traverse((m) => m.geometry?.dispose()); };
  const me = {
    scene, cut, made, water, lamps, set roof(f) { roof = f; }, rooms,
    // keep: rooms that have to be there, see: rooms that can be seen, both by their names. open: (door) => 0 to 1
    update(keep, see, at, open, time) {
      for (const [id, g] of rooms) if (!keep.has(id)) { drop(g); rooms.delete(id); } for (const id of coming.keys()) if (!keep.has(id)) coming.delete(id); let busy = false;
      for (const r of boat.rooms) if (keep.has(r.id)) { let g = rooms.get(r.id); if (!g && (see.has(r.id) || !busy)) { busy = true; g = makeRoom(r, see.has(r.id)); } if (g) g.visible = see.has(r.id); }
      for (const r of boat.rooms.slice(1)) { const a = boat.rooms[boat.rooms.indexOf(r) - 1], want = keep.has(r.id) || keep.has(a.id), l = heads.get(r.id); if (want && !l) { const g = new THREE.Group(), at_ = (z) => Math.abs(z - r.from) < 0.01; for (const q of [S.bulkheads({ ...boat, walls: [] }, at_), S.doorFrames(boat, at_)]) if (q) g.add(new THREE.Mesh(q, grey)); heads.set(r.id, g); scene.add(g); } else if (!want && l) { drop(l); heads.delete(r.id); } if (heads.has(r.id)) heads.get(r.id).visible = see.has(r.id) || see.has(a.id); }
      for (const w of boat.walls) { const r = boat.rooms.find((q) => w.z >= q.from && w.z < q.to), g = rooms.get(r.id); if (g && !g.userData.wall) { g.userData.wall = true; g.add(new THREE.Mesh(S.bulkheads({ ...boat, rooms: [r] }, (z) => z === w.z), grey)); } }
      for (const d of boat.doors) { const m = leaves.get(d.id); if (!m) continue; const r = boat.rooms.find((q) => q.from === d.at[2]), on = heads.has(r.id); if (on && !m.userData.made) { m.geometry = S.doorLeaf(d); m.userData.made = true; } else if (!on && m.userData.made) { m.geometry.dispose(); m.geometry = new THREE.BufferGeometry(); m.userData.made = false; } m.visible = on && heads.get(r.id).visible; m.rotation.y = -1.8 * open(d); }
      water.material.uniforms.uTime.value = time; const here = lampsNear(at); lamps.forEach((l, i) => { if (here[i]) l.position.set(here[i][0], here[i][1] - 0.25, here[i][2]); });
    },
    light(kind) { const [c, s, a, b] = { white: [0xfff2dc, 11, 1.5, 0xfff6e6], night: [0xff3a22, 7, 0.16, 0xff4a30], reserve: [0xffb46a, 4, 0.10, 0x6a4a28] }[kind]; for (const l of lamps) { l.color.set(c); l.intensity = s; } sky.intensity = a; sky.color.set(kind === 'white' ? 0xffffff : c); glow.color.set(b); panel.color.setScalar(kind === 'white' ? 1 : 0.75); chart.color.setScalar(kind === 'white' ? 1 : 0.75); },
    // Water in one room, level with the sea however the boat leans. up: which way is up, in the boat's own directions
    flood(room, y, up) { water.visible = !!room; if (!room) return; const u = water.material.uniforms.uRoom.value; u.set(room.from + 0.06, room.to - 0.06, boat.pressure.radius - 0.05); water.position.set(0, y, (room.from + room.to) / 2); water.quaternion.setFromUnitVectors(UP, up); },
    dispose() { for (const g of [...rooms.values(), ...heads.values()]) drop(g); rooms.clear(); coming.clear(); heads.clear(); for (const m of leaves.values()) { m.geometry.dispose(); m.geometry = new THREE.BufferGeometry(); m.userData.made = false; m.visible = false; } },
  };
  const all = new Map(), UP = new THREE.Vector3(0, 1, 0), lampsNear = ([x, y, z]) => { const r = boat.rooms.find((q) => z >= q.from && z < q.to); if (!r) return []; if (!all.has(r.id)) all.set(r.id, lampsOf(r)); return all.get(r.id).map((l) => [l, Math.hypot(l[0] - x, (l[1] - y - 2) * 4, l[2] - z)]).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([l]) => l); };
  return me;
}
function less(geo, boxes) {
  if (!boxes.length) return geo; const q = geo.index ? geo.toNonIndexed() : geo, p = q.attributes.position, keep = []; for (let i = 0; i < p.count; i += 3) { const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3; if (!boxes.some((b) => x > b[0] && x < b[1] && y > b[2] && y < b[3] && z > b[4] && z < b[5])) keep.push(i, i + 1, i + 2); }
  if (keep.length === p.count) return q; if (!keep.length) return null; const out = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(q.attributes)) { const t = new a.array.constructor(keep.length * a.itemSize); keep.forEach((k, i) => { for (let j = 0; j < a.itemSize; j++) t[i * a.itemSize + j] = a.array[k * a.itemSize + j]; }); out.setAttribute(n, new THREE.BufferAttribute(t, a.itemSize, a.normalized)); } return out;
}
// Which rooms can be seen from one, and which to have ready: through doors that are open, two rooms deep; ready is also whatever lies behind a shut door
export function roomsFrom(boat, at, open) {
  const i = boat.rooms.findIndex((r) => at[2] >= r.from && at[2] < r.to), see = new Set(), keep = new Set(); if (i < 0) return { see, keep }; see.add(boat.rooms[i].id); keep.add(boat.rooms[i].id);
  for (const s of [-1, 1]) for (let j = i, n = 0; n < 2; n++) { const a = boat.rooms[j], b = boat.rooms[j + s]; if (!b) break; if (n === 0) keep.add(b.id); if (!boat.doors.some((d) => d.at[2] === Math.max(a.from, b.from) && open(d) > 0.02)) break; see.add(b.id); keep.add(b.id); j += s; if (boat.rooms[j + s]) keep.add(boat.rooms[j + s].id); /* the one behind it too: a few steps on it can be seen */ } return { see, keep };
}
