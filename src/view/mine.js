// The sonar mine: a slim canister a metre tall that hangs in the water with six ribs spread round its head
// like an umbrella. Built in the units of its design, then scaled to size.
import { painted } from './squeeze.js';
import * as THREE from 'three';
import { glows } from './glow.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { throughWater } from './seabed.js';
import { shared } from './water.js';

const R = 0.25, LOW = -2.47, HIGH = 1.93, SCALE = 1 / (HIGH - LOW), OPEN = -0.244, SHUT = -1.52, RIB = 1.75, JOINT = 0.78;
const HEAD = new THREE.Vector3(0, 1.88, 0), FOOT = new THREE.Vector3(0, LOW - 0.03, 0);

function wear() { // paint rubbed and stained by the sea
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#b4b4b4'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { const s = Math.abs(Math.sin(i * 12.7)); g.fillStyle = `rgba(${i % 3 ? '60,64,66' : '255,255,255'},${0.03 + 0.1 * s})`; g.fillRect((i * 331.7) % 256, (i * 67.3) % 256, 1 + (i % 5), 4 + ((i * 43) % 46)); }
  const t = painted(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

let kit;
function buildKit() {
  const bins = {};
  const add = (to, geo, m) => { const g = geo.index ? geo.toNonIndexed() : geo; if (m) g.applyMatrix4(m); (bins[to] ??= []).push(g); };
  const lathe = (to, line, n = 40, m) => { // hard edges: every band of the profile gets its own points
    for (let i = 1; i < line.length; i++) add(to, new THREE.LatheGeometry([line[i - 1], line[i]].map(([r, h]) => new THREE.Vector2(r, h)), n), m);
  };
  const tube = (to, a, b, r = R, c = 0.012) => lathe(to, [[0.001, a], [r - c, a], [r, a + c], [r, b - c], [r - c, b], [0.001, b]]);
  const M = () => new THREE.Matrix4(), turn = (a) => M().makeRotationY(a), move = (x, y, z) => M().makeTranslation(x, y, z);
  const box = (to, w, h, d, a, r, y) => add(to, new THREE.BoxGeometry(w, h, d), turn(a).multiply(move(0, y, r)));
  const stud = (to, line, a, r, y, n) => lathe(to, line, n, turn(a).multiply(move(0, y, r)).multiply(M().makeRotationX(Math.PI / 2)));
  const band = (y) => { lathe('grey', [[R, y - 0.035], [R + 0.018, y - 0.023], [R + 0.018, y + 0.023], [R, y + 0.035]]); for (let k = 0; k < 10; k++) stud('steel', [[0.011, 0], [0.011, 0.008], [0.001, 0.011]], ((k + 0.5) / 10) * 6.2832, R + 0.016, y, 6); };

  // The foot: red-lit windows, a yellow live-warhead band and the close-range sensors
  const z = -2.45;
  lathe('hull', [[0.001, z - 0.02], [R - 0.1, z - 0.02], [R - 0.03, z], [R - 0.004, z + 0.03], [R - 0.004, z + 0.09], [R - 0.03, z + 0.1]]);
  lathe('red', [[R - 0.05, z + 0.1], [R - 0.022, z + 0.105], [R - 0.022, z + 0.158], [R - 0.05, z + 0.16]]);
  lathe('red', [[0.001, z - 0.023], [R - 0.11, z - 0.022]]);
  for (let k = 0; k < 8; k++) box('grey', 0.055, 0.08, 0.03, (k / 8) * 6.2832, R - 0.018, z + 0.13);
  tube('grey', z + 0.16, z + 0.34);
  tube('hull', z + 0.34, -0.75);
  lathe('yellow', [[R - 0.004, z + 0.46], [R + 0.004, z + 0.463], [R + 0.004, z + 0.527], [R - 0.004, z + 0.53]]);
  for (let k = 0; k < 6; k++) { const a = ((k + 0.5) / 6) * 6.2832; stud('dark', [[0.034, 0], [0.034, 0.012], [0.026, 0.026], [0.012, 0.033], [0.001, 0.035]], a, R - 0.004, z + 0.65, 16); stud('steel', [[0.034, 0.012], [0.048, 0.012], [0.048, 0]], a, R - 0.004, z + 0.65, 20); }
  // An access panel with its data plate, bent round the body
  const patch = (to, w, y0, y1, r) => { const g = new THREE.CylinderGeometry(r, r, y1 - y0, 10, 1, true, 0.2 - w / 2, w); add(to, g, move(0, (y0 + y1) / 2, 0)); };
  patch('dark', 1.01, -1.312, -0.988, R + 0.003); patch('grey', 0.95, -1.3, -1, R + 0.009); patch('steel', 0.36, -1.186, -1.114, R + 0.013);
  for (const u of [-0.385, 0, 0.385]) for (const y of [-1.03, -1.27]) stud('steel', [[0.01, 0], [0.01, 0.007], [0.001, 0.01]], 0.2 + u, R + 0.008, y, 6);
  // The sonar: rubber staves round a core
  band(-0.73); tube('dark', -0.68, 0.15, R - 0.03); for (let k = 0; k < 24; k++) box('grey', 0.047, 0.78, 0.03, (k / 24) * 6.2832, R - 0.018, -0.265); band(0.2);
  // The upper body, with the slots its ribs fold out of, and the head with its light
  tube('hull', 0.25, 1.32);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.2832; box('dark', 0.07, 0.96, 0.02, a, R - 0.004, 0.8); for (const s of [-0.043, 0.043]) add('grey', new THREE.BoxGeometry(0.014, 0.99, 0.026), turn(a).multiply(move(s, 0.8, R - 0.002))); }
  lathe('grey', [[R, 0.6], [R + 0.045, 0.62], [R + 0.045, 0.72], [R, 0.74]]);
  lathe('hull', [[R, 1.32], [R + 0.05, 1.36], [R + 0.05, 1.46], [R, 1.5]]);
  add('hull', new THREE.LatheGeometry([[R, 1.5], [R - 0.022, 1.6], [R - 0.05, 1.7], [R - 0.075, 1.765], [R - 0.105, 1.805], [R - 0.15, 1.822], [0.001, 1.83]].map(([r, h]) => new THREE.Vector2(r, h)), 40));
  lathe('steel', [[0.058, 1.82], [0.058, 1.835], [0.046, 1.843], [0.001, 1.843]], 24);
  add('red', new THREE.LatheGeometry([[0.034, 1.84], [0.034, 1.89], [0.027, 1.91], [0.014, 1.921], [0.001, 1.924]].map(([r, h]) => new THREE.Vector2(r, h)), 20));

  // One rib lies along +Z from its hinge, with its dark sensors
  const along = M().makeRotationX(Math.PI / 2), rod = (to, r, a, b, n) => lathe(to, [[r, a], [r, b]], n, along);
  rod('ribSteel', 0.021, 0, RIB, 12); add('ribSteel', new THREE.SphereGeometry(0.045, 16, 12)); add('ribSteel', new THREE.SphereGeometry(0.032, 14, 10), move(0, 0, JOINT));
  for (const q of [0.45, 1.1, 1.42]) lathe('ribDark', [[0.022, q - 0.07], [0.042, q - 0.05], [0.042, q + 0.05], [0.022, q + 0.07]], 18, along);
  add('ribDark', new THREE.LatheGeometry([[0.02, RIB - 0.02], [0.055, RIB + 0.02], [0.055, RIB + 0.16], [0.03, RIB + 0.21], [0.001, RIB + 0.22]].map(([r, h]) => new THREE.Vector2(r, h)), 18), along);
  lathe('strut', [[0.014, 0], [0.014, 1]], 10, along); // a metre long, stretched to reach the rib

  const map = wear(), m = (o) => { const q = throughWater(new THREE.MeshStandardMaterial(o)); q.defines.OWN_LIGHT = '0.4'; return q; };
  const geo = Object.fromEntries(Object.entries(bins).map(([k, list]) => [k, mergeGeometries(list)]));
  const steel = m({ color: 0x8c9498, roughness: 0.34, metalness: 0.7 }), dark = m({ color: 0x121416, roughness: 0.72 });
  return {
    geo, steel, dark, hull: m({ map, color: 0x46525a, roughness: 0.46, metalness: 0.35 }), grey: m({ map, color: 0x6a767c, roughness: 0.42, metalness: 0.5 }), yellow: m({ map, color: 0xd8a62c, roughness: 0.5 }),
    red: m({ color: 0x330000, emissive: 0xff1408, emissiveIntensity: 2.4, roughness: 0.3 }),
    lights: new THREE.BufferGeometry().setFromPoints([HEAD, FOOT]),
    // The glow of its two lights in the water. Too faint to make out from further than a boat's length.
    glow: new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: shared,
      vertexShader: /* glsl */ `
        varying float vG; uniform float uScale, uTime, uUnder;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = max(-mv.z, 0.2), foot = step(position.y, 0.0);
          vG = uUnder * (1.0 - smoothstep(30.0, 90.0, d)) * mix(0.75 + 0.25 * sin(uTime * 3.0), 0.8, foot);
          mv.z += 0.05; gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(mix(0.3, 0.5, foot) * uScale / d, 5.0, 300.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vG;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0 || vG < 0.01) discard;
          float e = 1.0 - d;
          gl_FragColor = vec4((vec3(1.0, 0.1, 0.04) * e * e * e * 0.42 + vec3(1.0, 0.45, 0.35) * exp(-pow(abs(d), 2.0) * 70.0) * 0.5) * vG, 1.0);
        }`,
    }),
  };
}

export function createMine() {
  const k = (kit ??= buildKit()), g = new THREE.Group(), body = new THREE.Group(), ribs = [];
  g.add(body); body.scale.setScalar(SCALE); body.position.y = -((HIGH + LOW) / 2) * SCALE;
  for (const name of ['hull', 'grey', 'dark', 'steel', 'yellow', 'red']) body.add(new THREE.Mesh(k.geo[name], k[name]));
  for (let i = 0; i < 6; i++) {
    const arm = new THREE.Group(), rib = new THREE.Group(), strut = new THREE.Mesh(k.geo.strut, k.steel);
    arm.rotation.y = (i / 6) * Math.PI * 2; rib.position.set(0, 1.42, R + 0.03); strut.position.set(0, 0.67, R + 0.04);
    rib.add(new THREE.Mesh(k.geo.ribSteel, k.steel), new THREE.Mesh(k.geo.ribDark, k.dark)); arm.add(rib, strut); body.add(arm); ribs.push({ rib, strut });
  }
  const glow = new THREE.Points(k.lights, k.glow); glow.renderOrder = 8; glows(glow.material); body.add(glow);
  // `open` runs from 0, folded against the body, to 1. The ribs swing up one just after another.
  g.userData.pose = (open) => ribs.forEach(({ rib, strut }, i) => {
    const t = Math.max(0, Math.min(1, open * 1.35 - (i % 3) * 0.12)), e = 1 - (1 - t) ** 3 * Math.cos(t * 4), a = SHUT + (OPEN - SHUT) * e;
    rib.rotation.x = -a;
    const y = 1.42 + Math.sin(a) * JOINT - 0.67, out = Math.cos(a) * JOINT - 0.01;
    strut.scale.z = Math.max(0.02, Math.hypot(y, out)); strut.rotation.x = -Math.atan2(y, out);
  });
  g.userData.pose(1);
  return g;
}
