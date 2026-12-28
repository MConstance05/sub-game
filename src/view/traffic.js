// The model of a container ship, and of a container adrift. The bow points at -z. Whales are in whales.js
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { throughWater } from './seabed.js';
import { finGeometry } from './fittings.js';
import { shared } from './water.js';
import { shipMaterial, damageUniforms, breakable } from './shipdamage.js';
import { skinOf } from './shipholes.js';
import { TRAFFIC } from '../sim/constants.js';

const HALF_LONG = TRAFFIC.ship.length / 2, HALF_WIDE = TRAFFIC.ship.beam / 2, DRAUGHT = TRAFFIC.ship.draught, DECK = 9;
const mix = (a, b, k) => a + (b - a) * k, step = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
function rng(s) { return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

function paint(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), rng(91)); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }

// Collects shapes with one colour each into a single mesh
export function gather() {
  const parts = [], c = new THREE.Color();
  return {
    add(geo, color, m) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (m) g.applyMatrix4(m);
      const n = g.attributes.position.count, col = new Float32Array(n * 3); c.set(color); for (let i = 0; i < n; i++) c.toArray(col, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(g);
    },
    done: () => mergeGeometries(parts),
  };
}
const at = (x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));

// Half the width of the hull at a place along it (0 bow, 1 stern) and a height (0 keel, 1 deck)
function breadth(u, h) {
  const entry = mix(0.34, 0.16, h), run = mix(0.62, 0.9, Math.min(1, h * 1.5));
  const fore = Math.sin(Math.min(1, u / entry) * Math.PI / 2) ** mix(1.3, 0.75, h), aft = u > run ? mix(1, mix(0.04, 0.86, step(0.3, 0.75, h)), step(0, 1, (u - run) / (1 - run))) : 1;
  return HALF_WIDE * fore * aft * Math.min(1, 0.72 + (h / 0.1) * 0.28); // a turned bilge
}
function hull() {
  const N = 64, M = 18, pos = [], uv = [], col = [], idx = [], c = new THREE.Color(), low = new THREE.Color(0x5e2018), high = new THREE.Color(0x16293f), band = new THREE.Color(0xa9aca8);
  for (const side of [-1, 1]) for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    const u = i / N, h = (j / M) ** 1.1, lift = 3.4 * step(0.14, 0, u), y = mix(mix(-DRAUGHT, -1.5, step(0.9, 0.945, u)), DECK + lift, h), rake = -11 * (1 - u) ** 6 * step(0.3, 1, h);
    pos.push(side * breadth(u, h), y, mix(-HALF_LONG, HALF_LONG, u) + rake); uv.push(u * 12, y / 20);
    (y < -0.6 ? c.copy(low) : y < 0.4 ? c.copy(band) : c.copy(high)).toArray(col, col.length);
  }
  const row = M + 1, off = (N + 1) * row;
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * row + j, b = a + row; idx.push(a, a + 1, b, a + 1, b + 1, b); const p = a + off, q = b + off; idx.push(p, q, p + 1, p + 1, q, q + 1); }
  for (let j = 0; j < M; j++) { const a = N * row + j, b = a + off; idx.push(a, a + 1, b, a + 1, b + 1, b); } // the transom
  for (let i = 0; i < N; i++) { const a = i * row, b = a + row; idx.push(a, b, a + off, b, b + off, a + off); } // the flat bottom
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; // facing outwards
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
function deckPlate() { // just below the top of the plating, which stands up round it as a bulwark
  const pos = [], idx = [], uv = [];
  for (let i = 0; i <= 64; i++) { const u = i / 64, w = breadth(u, 0.97) - 0.05, z = mix(-HALF_LONG, HALF_LONG, u) - 9.5 * (1 - u) ** 6, y = DECK - 1.1 + 3.4 * step(0.14, 0, u); pos.push(-w, y, z, w, y, z); uv.push(0, z / 20, 1, z / 20); if (i) { const a = i * 2; idx.push(a - 2, a, a - 1, a - 1, a, a + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

let ship;
function buildShip() {
  const box = new THREE.BoxGeometry(1, 1, 1), rnd = rng(7331), steel = gather(), cargo = gather(), white = 0xc9ccc6;
  steel.add(deckPlate(), 0x5a3a30);
  // Hatch coamings, the lashing bridges between the bays, and the boxes themselves, stacked unevenly
  const PAINT = [0x7b2a20, 0x8a3c22, 0x24456b, 0x1f5a4c, 0x9b9d98, 0x5d6064, 0xa8772a, 0x3b3f66, 0x6d2230, 0x2e6d8c];
  const LONG = 12.2, WIDE = 2.44, TALL = 2.6, bays = [-70, -56.5, -43, -29.5, -16, -2.5, 11, 24.5, 38, 80];
  bays.forEach((z, b) => {
    const u = (z + HALF_LONG) / (HALF_LONG * 2), across = Math.min(10, Math.floor((Math.min(breadth(u - 0.03, 0.97), breadth(Math.min(1, u + 0.03), 0.97)) * 2 - 1.2) / WIDE)), base = DECK + 0.4;
    steel.add(box, 0x3a4044, at(0, base - 0.75, z, across * WIDE - 0.4, 1.5, LONG));
    if (b < bays.length - 1) for (let k = 0; k <= across; k += 2) steel.add(box, 0x6a6f70, at((k - across / 2) * WIDE, base + 3.2, z + LONG / 2 + 0.65, 0.22, 6.6, 0.5));
    if (b < bays.length - 1) for (const y of [2.6, 5.2]) steel.add(box, 0x6a6f70, at(0, base + y, z + LONG / 2 + 0.65, across * WIDE, 0.18, 0.9));
    const most = b === 0 ? 2 : b === 1 ? 3 : 5;
    for (let k = 0; k < across; k++) { const high = Math.max(1, most - Math.floor(rnd() ** 2 * 3.2)); for (let y = 0; y < high; y++) cargo.add(box, new THREE.Color(PAINT[Math.floor(rnd() * PAINT.length)]).multiplyScalar(0.7 + rnd() * 0.45), at((k - (across - 1) / 2) * WIDE, base + (y + 0.5) * TALL, z, WIDE - 0.09, TALL - 0.07, LONG - 0.1)); }
  });
  // The accommodation block with its bridge wings, windows, funnel and masts
  const Z = 56, floors = 8;
  for (let k = 0; k < floors; k++) { const y = DECK - 1 + k * 2.8, w = k < 2 ? 25 : 20; steel.add(box, white, at(0, y + 1.4, Z, w, 2.72, 13)); steel.add(box, 0x8f948f, at(0, y + 2.78, Z, w + 1.3, 0.14, 14.2)); for (const s of [-1, 1]) { for (let q = 0; q < 6; q++) steel.add(box, 0x14202a, at((q - 2.5) * 2.9, y + 1.6, Z + s * 6.52, 0.8, 0.8, 0.06)); for (let q = 0; q < 4; q++) steel.add(box, 0x14202a, at(s * (w / 2 + 0.02), y + 1.6, Z + (q - 1.5) * 2.9, 0.06, 0.8, 0.8)); } }
  const top = DECK - 1 + floors * 2.8;
  steel.add(box, white, at(0, top + 1.5, Z - 1, 29, 3, 7)); steel.add(box, 0x101a22, at(0, top + 1.9, Z - 4.53, 27.4, 1.15, 0.08)); steel.add(box, 0x101a22, at(0, top + 1.9, Z + 2.53, 27.4, 1.0, 0.08)); for (const s of [-1, 1]) steel.add(box, 0x101a22, at(s * 14.53, top + 1.9, Z - 1, 0.08, 1.15, 5.6));
  for (let k = 0; k < 14; k++) steel.add(box, white, at((k - 6.5) * 2.05, top + 1.9, Z - 4.58, 0.16, 1.2, 0.06));
  steel.add(new THREE.CylinderGeometry(0.22, 0.4, 10, 10), white, at(0, top + 8, Z - 1)); steel.add(box, white, at(0, top + 9.5, Z - 1.4, 5.4, 0.25, 0.35)); steel.add(box, white, at(0, top + 6.6, Z - 1.4, 3.4, 0.25, 0.35)); steel.add(new THREE.SphereGeometry(0.9, 14, 10), 0xd7d9d4, at(4, top + 4, Z)); steel.add(new THREE.SphereGeometry(0.6, 12, 8), 0xd7d9d4, at(-4, top + 3.7, Z));
  steel.add(box, 0x1b3350, at(0, DECK + 12, Z + 11, 8, 26, 7)); steel.add(box, 0x111416, at(0, DECK + 25.6, Z + 11, 8.1, 1.6, 7.1)); steel.add(box, white, at(0, DECK + 19, Z + 11, 8.1, 3, 7.1)); for (const x of [-2, 0, 2]) steel.add(new THREE.CylinderGeometry(0.5, 0.5, 3, 12), 0x151719, at(x, DECK + 27.5, Z + 11));
  for (const s of [-1, 1]) { steel.add(new THREE.CapsuleGeometry(1.3, 5, 6, 14), 0xc2501a, new THREE.Matrix4().makeTranslation(s * 12, DECK + 7.5, Z).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))); steel.add(box, white, at(s * 11.6, DECK + 9.6, Z - 2.6, 1.6, 0.3, 0.3)); steel.add(box, white, at(s * 11.6, DECK + 9.6, Z + 2.6, 1.6, 0.3, 0.3)); }
  // Foremast, windlasses and anchors at the bow
  steel.add(new THREE.CylinderGeometry(0.25, 0.45, 13, 10), white, at(0, DECK + 7.5, -86)); for (const s of [-1, 1]) { steel.add(new THREE.CylinderGeometry(0.9, 0.9, 2.2, 14).rotateZ(Math.PI / 2), 0x3a4044, at(s * 2.6, DECK + 2.8, -84)); steel.add(box, 0x22282c, at(s * 6.4, DECK - 1.5, -87, 0.7, 2.4, 1.2)); }
  // Rudder and a five-bladed screw
  steel.add(box, 0x5e2018, at(0, -5.4, HALF_LONG - 2, 0.7, 8, 4.4));
  const screw = gather(); screw.add(new THREE.SphereGeometry(0.9, 14, 10), 0x9a7a3c, at(0, 0, 0, 1, 1, 1.5));
  for (let k = 0; k < 5; k++) screw.add(finGeometry({ chord: 2.1, tip: 1.5, thick: 0.22, span: 3.1, sweep: 0.3 }), 0x9a7a3c, new THREE.Matrix4().makeRotationZ((k / 5) * Math.PI * 2).multiply(new THREE.Matrix4().makeRotationY(1)));
  const weathered = paint(512, 256, (g, r) => { g.fillStyle = '#e9e9e9'; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 700; i++) { const x = r() * 512, y = r() * 256; g.fillStyle = `rgba(${r() < 0.4 ? '120,70,40' : '70,74,76'},${0.03 + 0.1 * r()})`; g.fillRect(x, y, 1 + r() * 2.5, 10 + r() * 70); } g.strokeStyle = 'rgba(30,34,38,0.22)'; for (let x = 0; x < 512; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); } for (let y = 0; y < 256; y += 42) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); } });
  const ribbed = paint(256, 128, (g, r) => { for (let x = 0; x < 256; x++) { const k = 205 + 40 * Math.sin((x / 256) * Math.PI * 2 * 20); g.fillStyle = `rgb(${k},${k},${k})`; g.fillRect(x, 0, 1, 128); } g.fillStyle = 'rgba(60,60,60,0.5)'; for (const [x, y, w, h] of [[0, 0, 256, 5], [0, 122, 256, 6], [0, 0, 4, 128], [252, 0, 4, 128]]) g.fillRect(x, y, w, h); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(90,52,30,${0.05 + 0.16 * r()})`; g.fillRect(r() * 256, r() * 128, 1 + r() * 4, 4 + r() * 26); } });
  const boxes = cargo.done(), p = boxes.attributes.position, centre = new Float32Array(p.count * 3); // every corner knows the middle of its own container
  for (let i = 0; i < p.count; i += 36) { const c = [0, 0, 0]; for (let j = i; j < i + 36; j++) { c[0] += p.getX(j) / 36; c[1] += p.getY(j) / 36; c[2] += p.getZ(j) / 36; } for (let j = i; j < i + 36; j++) centre.set(c, j * 3); }
  boxes.setAttribute('aBox', new THREE.BufferAttribute(centre, 3));
  const plain = throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.1 }));
  const bare = (g) => { const n = new THREE.BufferGeometry(); n.setAttribute('position', g.attributes.position); n.setIndex(g.index ?? [...Array(g.attributes.position.count).keys()]); return n; }, stow = []; for (let i = 0; i < p.count; i += 36) stow.push([centre[i * 3], centre[i * 3 + 1], centre[i * 3 + 2]]);
  ship = { hull: hull(), steel: steel.done(), cargo: boxes, inner: insides(box, rnd), screw: screw.done(), weathered, ribbed, plain, stow }; ship.skin = skinOf(mergeGeometries([bare(ship.hull), bare(ship.steel)])); // for flames to stand on (footing.js)
  return ship;
}
// What is inside: watertight walls, decks, the inner skin and the containers stowed in the holds
function insides(box, rnd) {
  const g = gather(), RUST = 0x6b3f30, GREY = 0x565b5a, W = (z, y) => breadth((z + HALF_LONG) / (HALF_LONG * 2), Math.min(1, Math.max(0.02, (y + DRAUGHT) / (DECK + DRAUGHT))));
  const sheet = (n, m, f, c) => { const pos = [], idx = []; for (let i = 0; i <= n; i++) for (let k = 0; k <= m; k++) { pos.push(...f(i / n, k / m)); if (i && k) { const a = i * (m + 1) + k, b = a - m - 1; idx.push(b - 1, a - 1, b, b, a - 1, a); } } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((v, i) => (i % 3 === 2 ? [] : [v / 9])), 2)); o.setIndex(idx); o.computeVertexNormals(); g.add(o, c); };
  for (let k = 0; k <= 6; k++) { const z = Math.min(HALF_LONG - 9, Math.max(-HALF_LONG + 5, -HALF_LONG + (k * HALF_LONG) / 3)) + 1.2; sheet(12, 10, (u, v) => { const y = mix(-DRAUGHT + 0.4, DECK - 1.2, v); return [(u * 2 - 1) * (W(z, y) - 0.25), y, z]; }, GREY); }
  for (const [y, c] of [[-7.9, RUST], [2.2, GREY]]) sheet(40, 2, (u, v) => { const z = mix(-HALF_LONG + 8, HALF_LONG - 10, u), w = Math.max(0.1, W(z, y) - 0.25), x = (v * 2 - 1) * w; return [x, y, z]; }, c);
  for (const s of [-1, 1]) sheet(50, 6, (u, v) => { const z = mix(-HALF_LONG + 14, HALF_LONG - 14, u), y = mix(-7.9, DECK - 1.2, v); return [s * Math.max(0.2, W(z, y) - 2.4), y, z]; }, RUST);
  const PAINT = [0x7b2a20, 0x8a3c22, 0x24456b, 0x1f5a4c, 0x9b9d98, 0xa8772a, 0x2e6d8c];
  for (const z of [-56.5, -43, -29.5, -16, -2.5, 11, 24.5, 38]) for (let k = 0; k < 9; k++) for (let y = 0; y < 5; y++) { const x = (k - 4) * 2.44; if (Math.abs(x) + 1.4 > W(z - 6, -6 + y * 2.6) - 2.5) continue; g.add(box, new THREE.Color(PAINT[Math.floor(rnd() * PAINT.length)]).multiplyScalar(0.75), at(x, -6.5 + y * 2.62, z, 2.34, 2.5, 12)); }
  return g.done();
}
const wide = (z, y) => breadth(Math.min(1, Math.max(0, (z + HALF_LONG) / (HALF_LONG * 2))), Math.min(1, Math.max(0.02, (y + DRAUGHT) / (DECK + DRAUGHT))));

// One container adrift
let loose;
export function createContainer() {
  const k = ship ?? buildShip(); loose ??= [0x7b2a20, 0x24456b, 0x1f5a4c, 0xa8772a, 0x5d6064].map((c) => throughWater(new THREE.MeshStandardMaterial({ color: c, map: k.ribbed, roughness: 0.7, metalness: 0.15 })));
  return new THREE.Mesh(k.crate ??= new THREE.BoxGeometry(2.44, 2.6, 12.2), loose[Math.floor(Math.random() * loose.length)]);
}
export function createShip() {
  const k = ship ?? buildShip(), g = new THREE.Group(), u = g.userData, hits = damageUniforms(shared.uTime), made = [];
  const half = (cut) => { // the whole ship, or one of the two parts of a broken one
    const own = { ...hits, uCut: { value: cut } }, o = new THREE.Group(), opt = (more) => ({ vertexColors: true, metalness: 0.15, ...more });
    const mats = { hull: shipMaterial(opt({ map: k.weathered, roughness: 0.6, side: THREE.DoubleSide }), 'hull', own), steel: shipMaterial(opt({ roughness: 0.65, metalness: 0.1, side: THREE.DoubleSide }), 'steel', own), cargo: shipMaterial(opt({ map: k.ribbed, roughness: 0.7 }), 'cargo', own), inner: shipMaterial(opt({ map: k.weathered, roughness: 0.85, side: THREE.DoubleSide }), 'inner', own) };
    const inner = new THREE.Mesh(k.inner, mats.inner), cargo = new THREE.Mesh(k.cargo, mats.cargo); inner.visible = false; cargo.frustumCulled = false; o.add(new THREE.Mesh(k.hull, mats.hull), new THREE.Mesh(k.steel, mats.steel), cargo, inner); o.userData = { own, inner }; made.push(...Object.values(mats)); return o;
  };
  const screw = new THREE.Mesh(k.screw, k.plain); screw.position.set(0, -6, HALF_LONG - 6.4); g.add(screw);
  u.animate = (dt, speed = 1) => { screw.rotation.z += dt * 8 * speed; };
  const fix = ([x, y, z, r, kind]) => [x, kind === 0 || z > 46 ? y : Math.min(y, DECK + 1.5), z, r, kind];
  breakable(g, hits, { half, wide, fix, moved: (aft) => aft.add(screw) }); u.steel = k.skin; u.closed = DECK - 1; u.wide0 = wide; u.boxes = k.stow;
  u.dispose = () => { for (const m of made) m.dispose(); u.unbend(); };
  return g;
}
