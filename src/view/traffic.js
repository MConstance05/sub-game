// The model of a container ship, and of a container adrift. The bow points at -z. Whales are in whales.js
import { painted } from './squeeze.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { throughWater } from './seabed.js';
import { finGeometry } from './fittings.js';
import { shared } from './water.js';
import { shipMaterial, damageUniforms, breakable } from './shipdamage.js';
import { SINKS } from './halves.js';
import { skinOf } from './shipholes.js';
import { HALF_LONG, DRAUGHT, DECK, mix, step, rng, breadth, foot, plating, FORM, BOX, stow } from './cargohull.js';
import { cargoParts, cargoRooms, lashings, SCANNERS, FUNNEL, HOUSE } from './cargoparts.js';
import { bakeCargo, cargoMaterial, createPower } from './cargolight.js';
import { createLamps, lampDark } from './lamps.js';
import { kit } from './shipkit.js';
import { slim, welded } from './lean.js';
import { slid, blown, ownOf } from './cargoslide.js';
import { within } from './small.js';

function paint(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), rng(91)); const t = painted(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }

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

function hull() {
  const N = 150, M = 26, pos = [], idx = [], row = M + 1, off = (N + 1) * row;
  for (const side of [-1, 1]) for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const [x, y, z] = plating(i / N, (j / M) ** 1.1); pos.push(side * x, y, z); }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * row + j, b = a + row; idx.push(a, a + 1, b, a + 1, b + 1, b); const p = a + off, q = b + off; idx.push(p, q, p + 1, p + 1, q, q + 1); }
  const stern = off * 2; for (const side of [0, 1]) for (let j = 0; j <= M; j++) pos.push(...pos.slice((side * off + N * row + j) * 3, (side * off + N * row + j) * 3 + 3)); // the transom has corners of its own, so that its edge stays sharp
  for (let j = 0; j < M; j++) { const a = stern + j, b = a + row; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const keel = pos.length / 3; for (const side of [0, 1]) for (let i = 0; i <= N; i++) { const a = (side * off + i * row) * 3; pos.push(pos[a], pos[a + 1], pos[a + 2]); } for (let i = 0; i < N; i++) { const a = keel + i, c = a + N + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); } // the flat bottom
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; // facing outwards
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
function deckPlate() { // just below the top of the plating, which stands up round it as a bulwark
  const pos = [], idx = [];
  for (let i = 0; i <= 64; i++) { const u = i / 64, w = breadth(u, 0.97) - 0.05, z = mix(-HALF_LONG, HALF_LONG, u) - 9.5 * (1 - u) ** 6, y = DECK - 1.1 + 3.4 * step(0.14, 0, u); pos.push(-w, y, z, w, y, z); if (i) { const a = i * 2; idx.push(a - 2, a, a - 1, a - 1, a, a + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

let ship;
function buildShip() {
  const box = new THREE.BoxGeometry(1, 1, 1), cargo = gather(), { bays, crates, rnd } = stow();
  const PAINT = [0x7b2a20, 0x8a3c22, 0x24456b, 0x1f5a4c, 0x9b9d98, 0x5d6064, 0xa8772a, 0x3b3f66, 0x6d2230, 0x2e6d8c];
  for (const c of crates) cargo.add(box, new THREE.Color(PAINT[c.paint]).multiplyScalar(c.shade), at(...c.at, BOX.wide - 0.09, BOX.tall - 0.07, BOX.long - 0.1));
  const parts = cargoParts(FORM, bays, BOX), deck = kit(); deck.geo(0x5e2b20, deckPlate()); const main = mergeGeometries([deck.done(), parts.main]); // the house, the gear on deck and all else that stands on the hull
  // A five-bladed screw
  const screw = gather(); screw.add(new THREE.SphereGeometry(0.9, 14, 10), 0x9a7a3c, at(0, 0, 0, 1, 1, 1.5));
  for (let k = 0; k < 5; k++) screw.add(finGeometry({ chord: 2.1, tip: 1.5, thick: 0.22, span: 3.1, sweep: 0.3 }), 0x9a7a3c, new THREE.Matrix4().makeRotationZ((k / 5) * Math.PI * 2).multiply(new THREE.Matrix4().makeRotationY(1)));
  const weathered = paint(512, 256, (g, r) => { g.fillStyle = '#e9e9e9'; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 700; i++) { const x = r() * 512, y = r() * 256; g.fillStyle = `rgba(${r() < 0.4 ? '120,70,40' : '70,74,76'},${0.03 + 0.1 * r()})`; g.fillRect(x, y, 1 + r() * 2.5, 10 + r() * 70); } g.strokeStyle = 'rgba(30,34,38,0.22)'; for (let x = 0; x < 512; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); } for (let y = 0; y < 256; y += 42) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); } });
  const ribbed = paint(256, 128, (g, r) => { for (let x = 0; x < 256; x++) { const k = 205 + 40 * Math.sin((x / 256) * Math.PI * 2 * 20); g.fillStyle = `rgb(${k},${k},${k})`; g.fillRect(x, 0, 1, 128); } g.fillStyle = 'rgba(60,60,60,0.5)'; for (const [x, y, w, h] of [[0, 0, 256, 5], [0, 122, 256, 6], [0, 0, 4, 128], [252, 0, 4, 128]]) g.fillRect(x, y, w, h); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(90,52,30,${0.05 + 0.16 * r()})`; g.fillRect(r() * 256, r() * 128, 1 + r() * 4, 4 + r() * 26); } });
  const boxes = cargo.done(), p = boxes.attributes.position, centre = new Float32Array(p.count * 4); // every corner knows the middle of its own container, and its number
  for (let i = 0; i < p.count; i += 36) { const c = [0, 0, 0]; for (let j = i; j < i + 36; j++) { c[0] += p.getX(j) / 36; c[1] += p.getY(j) / 36; c[2] += p.getZ(j) / 36; } c.push(ownOf(...c)); for (let j = i; j < i + 36; j++) centre.set(c, j * 4); }
  boxes.setAttribute('aBox', new THREE.BufferAttribute(centre, 4));
  const plain = throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.1 }));
  const bare = (g) => { const n = new THREE.BufferGeometry(); n.setAttribute('position', g.attributes.position); n.setIndex(g.index ?? [...Array(g.attributes.position.count).keys()]); return n; }, where = []; for (let i = 0; i < p.count; i += 36) where.push([...centre.subarray(i * 4, i * 4 + 3)]);
  const shell = hull(), solid = [[-HOUSE.low, HOUSE.low, 0, 13.6, HOUSE.fore, HOUSE.aft], [-HOUSE.wide, HOUSE.wide, 13, HOUSE.top, HOUSE.fore, HOUSE.aft], [-5.6, 5.6, 0, 16.6, 64.2, 72.2], [-3.6, 3.6, 16, 32.5, FUNNEL - 3.1, FUNNEL + 3.1], ...bays.map((b) => [-b.across * BOX.wide / 2, b.across * BOX.wide / 2, 0, b.base + BOX.tall * Math.min(...b.stacks), b.z - BOX.long / 2, b.z + BOX.long / 2])];
  const radar = kit(); radar.box(0xd4d6d0, 0, 0, 0, 1, 0.2, 0.26); radar.box(0x2a3034, 0, 0, -0.15, 0.96, 0.13, 0.06); radar.turned(0x8d9290, [0, -0.2, 0], [[0.12, 0], [0.12, 0.12]], 10);
  ship = { hull: shell, main, small: parts.small, fine: parts.fine, glass: parts.glass, lamps: parts.lamps, light: { value: bakeCargo(parts.pools, solid) }, radar: radar.done(), cargo: boxes, lash: lashings(bays, BOX), inner: insides(box, rnd), screw: screw.done(), weathered, ribbed, plain, stow: where }; ship.skin = skinOf(mergeGeometries([bare(shell), bare(main)])); // for flames to stand on (footing.js)
  for (const n of ['main', 'small', 'fine', 'glass', 'radar', 'cargo', 'lash', 'inner', 'screw']) if (ship[n]?.isBufferGeometry) ship[n] = slim(welded(ship[n])); // last: what comes before goes by triangles
  return ship;
}
// What is inside: watertight walls, decks, the inner skin and the containers stowed in the holds
function insides(box, rnd) {
  const g = gather(), RUST = 0x6b3f30, GREY = 0x565b5a, low = (z) => foot((z + HALF_LONG) / (HALF_LONG * 2)) + 0.3, W = (z, y) => (y < low(z) ? 0.25 : FORM.side(z, y)); // nothing sticks out where the hull draws in over the screw
  const sheet = (n, m, f, c) => { const pos = [], idx = []; for (let i = 0; i <= n; i++) for (let k = 0; k <= m; k++) { pos.push(...f(i / n, k / m)); if (i && k) { const a = i * (m + 1) + k, b = a - m - 1; idx.push(b - 1, a - 1, b, b, a - 1, a); } } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((v, i) => (i % 3 === 2 ? [] : [v / 9])), 2)); o.setIndex(idx); o.computeVertexNormals(); g.add(o, c); };
  for (let k = 0; k <= 6; k++) { const z = Math.min(HALF_LONG - 9, Math.max(-HALF_LONG + 5, -HALF_LONG + (k * HALF_LONG) / 3)) + 1.2; sheet(12, 10, (u, v) => { const y = mix(low(z) + 0.1, DECK - 1.2, v); return [(u * 2 - 1) * (W(z, y) - 0.25), y, z]; }, GREY); }
  for (const [y, c] of [[-7.9, RUST], [2.2, GREY]]) sheet(40, 2, (u, v) => { const z = mix(-HALF_LONG + 8, HALF_LONG - 10, u), w = Math.max(0.1, W(z, y) - 0.25), x = (v * 2 - 1) * w; return [x, y, z]; }, c);
  for (const s of [-1, 1]) sheet(50, 6, (u, v) => { const z = mix(-HALF_LONG + 14, HALF_LONG - 14, u), y = mix(Math.max(-7.9, low(z) + 0.1), DECK - 1.2, v); return [s * Math.max(0.2, W(z, y) - 2.4), y, z]; }, RUST);
  const PAINT = [0x7b2a20, 0x8a3c22, 0x24456b, 0x1f5a4c, 0x9b9d98, 0xa8772a, 0x2e6d8c];
  for (const z of [-56.5, -43, -29.5, -16, -2.5, 11, 24.5, 38]) for (let k = 0; k < 9; k++) for (let y = 0; y < 5; y++) { const x = (k - 4) * 2.44; if (Math.abs(x) + 1.4 > W(z - 6, -6 + y * 2.6) - 2.5) continue; g.add(box, new THREE.Color(PAINT[Math.floor(rnd() * PAINT.length)]).multiplyScalar(0.75), at(x, -6.5 + y * 2.62, z, 2.34, 2.5, 12)); }
  cargoRooms((o, hex, m) => g.add(o, hex, m), box); return g.done();
}
const wide = (z, y) => breadth(Math.min(1, Math.max(0, (z + HALF_LONG) / (HALF_LONG * 2))), Math.min(1, Math.max(0.02, (y + DRAUGHT) / (DECK + DRAUGHT))));

// One container adrift
let loose;
export function createContainer() {
  const k = ship ?? buildShip(); loose ??= [0x7b2a20, 0x24456b, 0x1f5a4c, 0xa8772a, 0x5d6064].map((c) => throughWater(new THREE.MeshStandardMaterial({ color: c, map: k.ribbed, roughness: 0.7, metalness: 0.15 })));
  return new THREE.Mesh(k.crate ??= new THREE.BoxGeometry(2.44, 2.6, 12.2), loose[Math.floor(Math.random() * loose.length)]);
}
// Her paint, worked out for each point, so its edges are sharp however close one is: red below the water, a pale line, and blue above it. The plates show faintly, rust
// runs down from the deck, and there is slime where the sea washes. `cut`: how wide a line may be at this distance without flickering
const HULL_COAT = /* glsl */ `
  { vec3 p = vShip; if (vShipN.y < -0.9 && p.y < -9.0) p.y = -12.0 - p.x; float along = abs(vShipN.z) > 0.8 ? p.x : p.z, px = max(length(fwidth(vec2(along, p.y))), 0.001), y = p.y, near = 1.0 - smoothstep(0.05, 0.5, px);
    float mid = texture2D(uNoise, vec2(along / 57.0, y / 23.0)).r, fine = texture2D(uNoise, vec2(along, y) / 3.7).g, much = texture2D(uNoise, vec2(along / 143.0 + 0.37, 0.21)).g, runs = texture2D(uNoise, vec2(along * 0.337 + 1.7 * mid, y * 0.021 + 0.13)).r, thin = texture2D(uNoise, vec2(along * 1.31, y * 0.035)).g, e = max(px * 0.7, 0.006);
    float tall = 2.45, row = floor(y / tall), fy = abs(fract(y / tall) - 0.5), fz = abs(fract(along / 10.4 + row * 0.5) - 0.5); vec2 cell = vec2(floor(along / 10.4 + row * 0.5), row); float plate = fract(sin(dot(cell, vec2(12.7, 78.2))) * 437.5);
    float seam = max(1.0 - smoothstep(0.0, 1.0, (0.5 - fy) * tall / max(0.045, px)), 1.0 - smoothstep(0.0, 1.0, (0.5 - fz) * 10.4 / max(0.045, px))) * min(1.0, 0.045 / px + 0.15);
    vec3 blue = vec3(0.0085, 0.0235, 0.052) * (0.86 + 0.20 * plate), red = vec3(0.150, 0.021, 0.013) * (0.80 + 0.28 * plate), pale = vec3(0.47, 0.47, 0.43);
    float chalk = smoothstep(0.35, 0.75, mid * 0.7 + fine * 0.3); blue = mix(blue, blue * 1.5 + 0.010, chalk * 0.42); red = mix(red, red * vec3(0.62, 0.95, 0.9), chalk * 0.7);
    vec3 c = mix(red, pale, smoothstep(0.85 - e, 0.85 + e, y)); c = mix(c, blue, smoothstep(1.20 - e, 1.20 + e, y));
    c *= 1.0 - 0.34 * seam; float slime = smoothstep(-1.4, 0.0, y) * smoothstep(1.35, 0.35, y + (runs - 0.5) * 1.6); c = mix(c, vec3(0.022, 0.026, 0.014), slime * (0.42 + 0.45 * fine));
    float top = smoothstep(-1.0, 7.0, y), rust = smoothstep(0.55, 0.74, runs * 0.50 + thin * 0.34 + (much - 0.5) * 0.55 + 0.115) * mix(0.25, 0.85, top) + smoothstep(0.62, 0.78, fine * 0.5 + mid * 0.5) * 0.35 * seam; c = mix(c, mix(vec3(0.085, 0.034, 0.014), vec3(0.030, 0.017, 0.011), thin), clamp(rust, 0.0, 1.0) * 0.55);
    c = mix(c, c * 0.55 + vec3(0.012), smoothstep(0.55, 0.7, thin) * 0.25 * near); diffuseColor.rgb = c; { float down = 5.6 - y, w = 1.0 - smoothstep(0.35, 1.3 + down * 0.05, abs(p.z + 84.6)); diffuseColor.rgb = mix(c, mix(vec3(0.070, 0.030, 0.014), vec3(0.026, 0.016, 0.011), fine), w * smoothstep(-0.2, 0.6, down) * smoothstep(7.5, 0.5, down) * smoothstep(0.30, 0.62, thin * 0.6 + runs * 0.4) * 0.7 * step(abs(vShipN.z), 0.8)); } cRough = 0.18 * rust + 0.12 * chalk - 0.10 + slime * 0.1; }`;
// Everything else: dirt, rain marks, rust here and there; decks worn pale where people walk
const STEEL_COAT = /* glsl */ `
  { vec3 a = abs(vShipN); float side = 1.0 - smoothstep(0.5, 0.8, a.y), along = a.x > a.z ? vShip.z : vShip.x; vec2 m = side > 0.5 ? vec2(along, vShip.y) : vShip.xz;
    float mid = texture2D(uNoise, m / 5.3 + vShip.x * 0.011).r, fine = texture2D(uNoise, m * 0.71).g, runs = smoothstep(0.52, 0.74, texture2D(uNoise, vec2(along * 0.47, vShip.y * 0.04 + 0.3)).r) * side; vec3 c = diffuseColor.rgb;
    c *= mix(0.82 + 0.24 * mid + 0.12 * fine, 0.92 + 0.10 * mid + 0.04 * fine, side); c = mix(c, c * vec3(0.72, 0.62, 0.52), runs * (0.16 + 0.34 * smoothstep(0.4, 0.65, mid))); c = mix(c, vec3(0.085, 0.040, 0.020), smoothstep(0.62, 0.74, fine * 0.5 + mid * 0.5) * mix(0.42, 0.10, side));
    float floor_ = (1.0 - side) * step(0.0, vShipN.y); c = mix(c, c * 1.35 + vec3(0.012, 0.010, 0.008), floor_ * smoothstep(0.42, 0.62, texture2D(uNoise, m / 17.0 + 0.4).r) * 0.6); { vec2 w = vec2(abs(fract(vShip.x / 2.9) - 0.5) * 2.9, abs(fract(vShip.z / 8.7) - 0.5) * 8.7); float px = max(length(fwidth(m)), 0.001), weld = max(1.0 - smoothstep(0.0, max(0.05, px), 1.45 - w.x), 1.0 - smoothstep(0.0, max(0.05, px), 4.35 - w.y)); c *= 1.0 - 0.36 * weld * floor_ * min(1.0, 0.05 / px + 0.05); } c *= 1.0 - 0.22 * floor_ * smoothstep(0.35, 0.85, texture2D(uNoise, m / 6.1 + 0.7).r); if (side > 0.5 && vShip.y > 14.0 && vShip.y < 30.0 && vShip.z > 49.9 && vShip.z < 62.2) { float px = max(fwidth(vShip.y), 0.001), at = abs(fract((vShip.y - 8.0) / 2.8 + 0.5) - 0.5) * 2.8; c *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, max(0.05, px), at)) * min(1.0, 0.05 / px + 0.12); c *= 1.0 - 0.10 * smoothstep(0.7, 0.0, at) * step(0.5, fract((vShip.y - 8.0) / 2.8 + 0.5)); } diffuseColor.rgb = c; cRough = (mid - 0.5) * 0.3 + 0.12 * floor_; }`;

// What burns inside lights the rooms and holds from below, in tongues that move, and by day only a little
function burning(mat) {
  const was = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { was(s, r); s.uniforms.uAfter = lampDark; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uAfter;').replace('* min(dGlow, 1.1) * uBurning *', '* min(dGlow, 1.1) * uBurning * (mix(0.35, 0.6, uAfter) * (0.02 + 3.4 * pow(lumpy(vShip * vec3(0.8, 0.55, 0.8) - vec3(0.0, uTime * 1.6, 0.0)) * 0.7 + lumpy(vShip * 2.3 - vec3(0.0, uTime * 3.1, 0.0)) * 0.3, 4.0))) *').replace('vec3(0.13, 0.12, 0.11), torn * 0.75', 'vec3(0.045, 0.04, 0.036), torn * 0.6'); };
  mat.customProgramCacheKey = () => 'cargo-inner'; return mat;
}
export function createShip() {
  const k = ship ?? buildShip(), g = new THREE.Group(), u = g.userData, hits = damageUniforms(shared.uTime), made = [], lamps = createLamps(k.lamps, true), wires = createPower(lamps), light = { power: wires.power, lamp: wires.lamp, tex: k.light }, small = [], fine = [];
  const half = (cut) => { // the whole ship, or one of the two parts of a broken one
    const own = { ...hits, uCut: { value: cut } }, o = new THREE.Group(), both = { side: THREE.DoubleSide }, paint = { vertexColors: true, metalness: 0.1, roughness: 0.65 };
    const mats = {
      hull: cargoMaterial(shipMaterial({ metalness: 0.1, roughness: 0.56, ...both }, 'hull', own), 'hull', { light, coat: HULL_COAT }), steel: cargoMaterial(shipMaterial({ ...paint, ...both }, 'steel', own), 'steel', { light, coat: STEEL_COAT }), glass: cargoMaterial(shipMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.09, ...both }, 'steel', own), 'glass', { light, panes: true }),
      cargo: cargoMaterial(shipMaterial({ ...paint, map: k.ribbed, metalness: 0.15, roughness: 0.7 }, 'cargo', own), 'boxes', { light }), inner: burning(shipMaterial({ vertexColors: true, metalness: 0.15, map: k.weathered, roughness: 0.85, ...both }, 'inner', own)),
    };
    const mesh = (geo, m) => { const x = new THREE.Mesh(geo, m); o.add(x); return x; }; mesh(k.hull, mats.hull); mesh(k.main, mats.steel); mesh(k.cargo, mats.cargo).frustumCulled = false; mesh(k.glass, mats.glass); small.push(mesh(k.small, mats.steel), mesh(k.lash, mats.cargo)); small.at(-1).frustumCulled = false; fine.push(mesh(k.fine, mats.steel)); const inner = mesh(k.inner, mats.inner); inner.visible = false; o.userData = { own, inner }; made.push(...Object.values(mats)); return o;
  };
  const screw = new THREE.Mesh(k.screw, k.plain), radars = SCANNERS.map(([x, y, z, wide]) => { const r = new THREE.Mesh(k.radar, k.plain); r.position.set(x, y, z); r.scale.x = wide; r.scale.y = r.scale.z = 1 + wide / 9; g.add(r); return r; }); screw.position.set(0, -6, HALF_LONG - 6.4); g.add(screw, lamps);
  // `q`: the state of the ship, `far`: how far off she is
  u.animate = (dt, speed = 1, q = {}, far = 0) => {
    screw.rotation.z += dt * 8 * speed; wires.update(g, q, dt, far); for (const m of small) m.visible = within(m.userData, far, 900); for (const m of fine) m.visible = within(m.userData, far, 260);
    radars.forEach((r, i) => { const [x, y, z, , turn] = SCANNERS[i]; r.rotation.y += dt * turn * wires.power.value.w; r.visible = far < 1500 && !(q.ht ?? []).some((h) => Math.hypot(h[0] - x, h[1] - y, h[2] - z) < h[3] * 1.3); });
  };
  const fix = ([x, y, z, r, kind]) => [x, kind === 0 || z > 46 ? y : Math.min(y, DECK + 1.5), z, r, kind];
  breakable(g, hits, { half, wide, sinks: SINKS.cargo, plate: (z, y) => (y > FORM.top(z) + 0.1 || y < foot((z + HALF_LONG) / (HALF_LONG * 2)) ? 0 : FORM.side(z, y)), fix, moved: (aft, cut) => { aft.add(screw, ...radars); u.fore.add(lamps); const more = createLamps(k.lamps, true); aft.add(more); wires.split(more, cut); } }); u.steel = k.skin; u.closed = DECK - 1; u.wide0 = wide; u.boxes = k.stow;
  // The containers that reach the sea in this frame. `there(x, z, k)` gets each place, and how hard it comes down
  const wet = new Set(), way = {}, p = new THREE.Vector3(), l = new THREE.Vector3(), m = new THREE.Matrix4();
  const steel = ({ x, z }) => (u.cutAt == null ? [g] : [u.partAt(-1e4), u.partAt(1e4)]).some((o, n) => { l.set(x, 0.3, z).applyMatrix4(m.copy(o.matrixWorld).invert()); return Math.abs(l.x) < 14 && l.y > -DRAUGHT && l.y < 8 && Math.abs(l.z) < HALF_LONG && (u.cutAt == null || (n ? l.z > u.cutAt + 1 : l.z < u.cutAt - 1)); }); // no splash where she herself is, and not the sea
  u.drops = (there) => { if (hits.uPast.value[0] < 0.1 && hits.uBroke.value.y < 0) return; k.stow.forEach(([x, y, z], i) => { if (wet.has(i)) return; const own = ownOf(x, y, z), w = slid(hits, x, y, z, own, way); if (!w || w.over > 5) { wet.add(i); return; } if (w.over <= 0) return; p.set(x + w.x, y + w.y, z + w.z).applyMatrix4((u.cutAt == null ? g : u.partAt(z)).matrixWorld); if (p.y < 1) { wet.add(i); if (!blown(u, x, y, z, own) && !steel(p)) there(p.x, p.z, Math.min(1, w.fall / 22)); } }); };
  u.dispose = () => { for (const m of made) m.dispose(); lamps.userData.dispose(); u.unbend(); };
  return g;
}
