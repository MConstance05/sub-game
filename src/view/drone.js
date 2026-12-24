// The SeaScan: a torpedo-shaped drone in worn ochre paint, with a camera in its flat nose and three
// headlights round it, and the tube in the bow that it slides out of.
import * as THREE from 'three';
import { SCAN } from '../sim/constants.js';
import { throughWater } from './seabed.js';
import { shared } from './water.js';
import { finGeometry } from './fittings.js';
import { radiusAt } from './hull.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const R = 0.5, NOSE = -3.2;
// The headlights, at twelve, three and nine o'clock
const LAMPS = [[0, 0.31], [0.31, 0], [-0.31, 0]].map(([x, y]) => new THREE.Vector3(x, y, NOSE - 0.02));

function skin() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 256; // x runs along the body from the nose
  const g = c.getContext('2d');
  g.fillStyle = '#94672a'; g.fillRect(0, 0, 2048, 256);
  for (let i = 0; i < 700; i++) { const s = Math.abs(Math.sin(i * 12.7)); g.fillStyle = `rgba(${i % 3 ? '38,30,12' : '196,160,104'},${0.02 + 0.07 * s})`; g.fillRect((i * 331.7) % 2048, (i * 67.3) % 256, 14 + ((i * 43) % 190), 1 + (i % 4)); }
  for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(36,30,20,${0.25 + 0.3 * Math.abs(Math.sin(i * 5.1))})`; g.beginPath(); g.ellipse((i * 577.3) % 2048, (i * 97.1) % 256, 2 + (i % 7) * 1.6, 1 + (i % 4), i, 0, 7); g.fill(); } // chips
  g.fillStyle = '#26282a'; g.fillRect(0, 0, 70, 256); g.fillRect(1840, 0, 208, 256);
  g.fillStyle = 'rgba(20,20,18,0.85)'; for (const y of [54, 182]) g.fillRect(620, y, 640, 20); // the side-looking sonar arrays
  for (const x of [70, 210, 560, 1330, 1610, 1840]) { g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x, 0, 4, 256); g.fillStyle = 'rgba(230,215,160,0.25)'; g.fillRect(x + 4, 0, 2, 256); for (let y = 8; y < 256; y += 32) { g.fillStyle = 'rgba(30,28,22,0.75)'; g.fillRect(x + 12, y, 5, 5); } }
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2; for (const [x, y] of [[300, 90], [1420, 20], [1420, 150]]) g.strokeRect(x, y, 130, 60);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

let kit;
function buildKit() {
  // It carries its own light, so it stays readable in the dark
  const m = (o) => { const q = throughWater(new THREE.MeshStandardMaterial(o)); q.defines.OWN_LIGHT = '0.55'; return q; };
  const lathe = (line, n = 48) => { const g = new THREE.LatheGeometry(line.map(([x, y]) => new THREE.Vector2(Math.max(0.001, x), y)), n); return g; };
  const body = lathe([[0.42, NOSE], [0.47, NOSE + 0.05], [R, NOSE + 0.16], [R, 1.9], [0.47, 2.2], [0.38, 2.7], [0.27, 3.1], [0.2, 3.3], [0.165, 3.42], [0.1, 3.54], [0.05, 3.6], [0, 3.62]]), uv = body.attributes.uv, p = body.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getY(i) - NOSE) / 6.5, uv.getX(i) * 2);
  const face = lathe([[0, NOSE + 0.02], [0.42, NOSE]]), rim = lathe([[0.17, NOSE - 0.01], [0.18, NOSE - 0.07], [0.215, NOSE - 0.07], [0.23, NOSE]]), lens = lathe([[0, NOSE - 0.05], [0.1, NOSE - 0.045], [0.17, NOSE - 0.01]]);
  const duct = lathe([[0.4, 2.98], [0.43, 3.02], [0.43, 3.3], [0.38, 3.55], [0.365, 3.55], [0.37, 3.2], [0.4, 2.98]]);
  for (const g of [body, face, rim, lens, duct]) g.rotateX(Math.PI / 2);
  const cup = new THREE.CylinderGeometry(0.085, 0.085, 0.07, 20); cup.rotateX(Math.PI / 2);
  const bulb = new THREE.CircleGeometry(0.066, 20); bulb.rotateY(Math.PI);
  const glow = new THREE.BufferGeometry().setFromPoints(LAMPS);
  const beam = new THREE.CylinderGeometry(0.1, 9, 34, 40, 1, true); beam.rotateX(Math.PI / 2); beam.translate(0, 0, -17);
  return {
    body, face, rim, lens, duct, cup, bulb, glow, beam,
    paint: m({ map: skin(), roughness: 0.55, metalness: 0.15 }), dark: m({ color: 0x17191b, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }), steel: m({ color: 0x6d7678, roughness: 0.35, metalness: 0.7 }),
    glass: m({ color: 0x030a16, emissive: 0x0c2c58, emissiveIntensity: 0.5, roughness: 0.08, metalness: 0.2 }), lit: m({ color: 0xffffff, emissive: 0xfff4dc, emissiveIntensity: 3 }),
    fin: finGeometry({ chord: 0.75, tip: 0.5, thick: 0.08, span: 0.55, sweep: 0.2 }), blade: new THREE.BoxGeometry(0.14, 0.2, 0.02),
    // The glare of a lamp seen through water: a hot core, a soft halo and thin streaks. Only seen from in front.
    glare: new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: shared,
      vertexShader: /* glsl */ `
        varying float vG; uniform float uScale;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = max(-mv.z, 0.5);
          vec3 ahead = normalize(mat3(modelViewMatrix) * vec3(0.0, 0.0, -1.0));
          float facing = dot(ahead, normalize(-mv.xyz));
          vG = smoothstep(-0.1, 0.9, facing) * exp(-d / 260.0);
          mv.z += 0.1; gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(2.6 * uScale / d, 7.0, 420.0) * (0.35 + 0.65 * smoothstep(0.0, 1.0, facing));
        }`,
      fragmentShader: /* glsl */ `
        varying float vG;
        void main() {
          vec2 q = (gl_PointCoord - 0.5) * 2.0; float d = length(q); if (d > 1.0 || vG < 0.01) discard;
          float edge = 1.0 - d, streak = exp(-abs(q.y) * 34.0) + 0.6 * exp(-abs(q.x * 0.5 + q.y * 0.87) * 40.0);
          gl_FragColor = vec4((vec3(1.0, 0.98, 0.92) * exp(-d * d * 190.0) * 1.6 + vec3(0.62, 0.62, 0.5) * pow(edge, 4.0) * 0.5 + vec3(0.8, 0.68, 0.4) * streak * edge * edge * 0.34) * vG, 1.0);
        }`,
    }),
    haze: new THREE.ShaderMaterial({ // light caught by the water in front of the lamps
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...shared },
      vertexShader: 'varying vec3 vN, vP; varying float vZ; void main() { vZ = -position.z; vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position, 1.0); vP = mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: /* glsl */ `
        varying vec3 vN, vP; varying float vZ; uniform float uUnder, uLight;
        void main() {
          float soft = pow(abs(dot(normalize(vN), normalize(vP))), 1.6);
          gl_FragColor = vec4(vec3(0.62, 0.7, 0.62) * soft * exp(-vZ / 9.0) * smoothstep(0.0, 1.5, vZ) * 0.13 * uUnder * (1.0 - 0.6 * uLight), 1.0);
        }`,
    }),
  };
}

export function createDrone() {
  const k = (kit ??= buildKit()), g = new THREE.Group(), add = (geo, mat, x = 0, y = 0, z = 0, to = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); to.add(o); return o; };
  add(k.body, k.paint); add(k.face, k.dark); add(k.rim, k.steel); add(k.lens, k.glass); add(k.duct, k.dark);
  for (const p of LAMPS) { add(k.cup, k.steel, p.x, p.y, NOSE); add(k.bulb, k.lit, p.x, p.y, NOSE - 0.037); }
  const fins = []; // folded in until it is clear of the tube
  for (let i = 0; i < 4; i++) { const f = new THREE.Group(); f.rotation.z = Math.PI / 4 + (i * Math.PI) / 2; fins.push(add(k.fin, k.dark, 0, 0.32, 2.55, f)); g.add(f); }
  const rotor = new THREE.Group(); rotor.position.z = 3.25; g.add(rotor);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28319, b = add(k.blade, k.steel, -Math.sin(a) * 0.27, Math.cos(a) * 0.27, 0, rotor); b.rotation.z = a; b.rotateY(0.7); }
  const glow = new THREE.Points(k.glow, k.glare); glow.renderOrder = 8; g.add(glow);
  const haze = add(k.beam, k.haze, 0, 0, NOSE); haze.rotation.x = -0.32; haze.renderOrder = 5;
  g.rotation.order = 'YXZ';
  g.scale.setScalar(1.25); // a little over life size, like the torpedoes
  g.userData.animate = (dt, spread = 1) => { rotor.rotation.z += dt * 24; for (const f of fins) f.scale.y = 0.25 + 0.75 * spread; };
  g.userData.haze = haze;
  return g;
}

// The way out of the bow: a tube just wide enough for it, which meets the skin of the hull at a slant. Its door is
// a piece of the hull's own skin (see PORT in hull.js), so while it is shut only a fine frame shows.
let port;
export function createPort(wall, metal, lamp) {
  if (!port) {
    const T = SCAN.tube, sin = Math.sin(SCAN.out), cos = Math.cos(SCAN.out), n = 56, back = -6;
    const at = (a, r, s) => new THREE.Vector3(T.x + Math.cos(a) * cos * r + sin * s, T.y + Math.sin(a) * r, T.z + Math.cos(a) * sin * r - cos * s); // round the tube, out from its middle, along it
    const out = (q) => Math.hypot(q.x, q.y) - radiusAt(q.z);
    const mouth = (a, r) => { let lo = 0, hi = 12; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (out(at(a, r, m)) < 0) lo = m; else hi = m; } return at(a, r, lo); };
    const strip = (rows, turn = (i) => (i / n) * Math.PI * 2) => { // each row runs once round the tube
      const pos = [], idx = [];
      for (const row of rows) for (let i = 0; i <= n; i++) pos.push(...row(turn(i)));
      for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const proud = (r, h) => (a) => { const q = mouth(a, r), k = 1 + h / Math.hypot(q.x, q.y); return [q.x * k, q.y * k, q.z]; }, ringAt = (r, s) => (a) => at(a, r, s).toArray(), R = SCAN.bore;
    port = {
      frame: strip([proud(R, -0.12), proud(R, 0.02), proud(R + 0.07, 0.02), proud(R + 0.09, -0.05)]),
      wall: strip([proud(R, -0.02), ringAt(R, 3), ringAt(R, 0), ringAt(R, back), ringAt(0.001, back)]),
      // Guide rings and rails down the tube, and a ring of work lights at the far end
      fittings: mergeGeometries([...[-4.5, -3, -1.5, 0, 1.5].map((s) => strip([ringAt(R, s), ringAt(R - 0.07, s), ringAt(R - 0.07, s + 0.16), ringAt(R, s + 0.16)])),
        ...[0.8, 2.35, 3.95, 5.5].map((a) => strip([-0.05, -0.03, 0.03, 0.05].map((w, k) => (q) => at(a + w, R - (k % 3 ? 0.06 : 0), back + (q / 6.2832) * (2.5 - back)).toArray())))]),
      lights: strip([ringAt(R - 0.1, back + 0.05), ringAt(R - 0.22, back + 0.05)]),
    };
  }
  const g = new THREE.Group(), inside = new THREE.Group();
  inside.add(new THREE.Mesh(port.wall, wall), new THREE.Mesh(port.fittings, metal), new THREE.Mesh(port.lights, lamp)); inside.visible = false;
  g.add(new THREE.Mesh(port.frame, wall), inside);
  g.userData.inside = inside;
  return g;
}
