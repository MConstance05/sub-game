// The Needle, a rocket torpedo: one long smooth cone behind a flat steel disc, with vents that blow the bubble it runs in.
import { painted } from './squeeze.js';
import * as THREE from 'three';
import { shared } from './water.js';
import { throughWater } from './seabed.js';
import { finGeometry } from './fittings.js';
import { rocketFlame } from './submarine.js';

let kit;
const turned = (line, n = 40) => new THREE.LatheGeometry(line.map(([z, r]) => new THREE.Vector2(Math.max(0.001, r), z)), n).rotateX(Math.PI / 2);
function skin() { // bare grey metal with joints, bolts, scuffs and two bands
  const c = document.createElement('canvas'); c.width = 2048; c.height = 256; const g = c.getContext('2d'), X = (z) => ((z + 4.3) / 8.5) * 2048;
  g.fillStyle = '#7d8a90'; g.fillRect(0, 0, 2048, 256);
  for (let i = 0; i < 520; i++) { g.fillStyle = `rgba(${i % 2 ? '210,222,228' : '30,40,46'},${0.02 + 0.05 * Math.abs(Math.sin(i * 7.3))})`; g.fillRect((i * 331.7) % 2048, (i * 67.3) % 256, 30 + ((i * 43) % 260), 1 + (i % 5)); }
  g.fillStyle = '#c4962c'; g.fillRect(X(1.89), 0, 38, 256); g.fillStyle = '#9c3a2a'; g.fillRect(X(2.23), 0, 12, 256);
  for (const z of [-0.37, 1.48, 2.98]) { g.fillStyle = 'rgba(8,12,14,0.85)'; g.fillRect(X(z), 0, 6, 256); g.fillStyle = 'rgba(20,28,32,0.8)'; for (let y = 5; y < 256; y += 11) g.fillRect(X(z) + 16, y, 5, 5); }
  const t = painted(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function build() {
  const m = (o) => throughWater(new THREE.MeshStandardMaterial(o));
  const body = turned([[-4.3, 0], [-4.3, 0.085], [-3.9, 0.135], [-2.8, 0.265], [-1.4, 0.385], [-0.6, 0.432], [0.2, 0.45], [3, 0.45], [4.1, 0.445], [4.2, 0.4], [4.2, 0]], 56), uv = body.attributes.uv, pos = body.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getZ(i) + 4.3) / 8.5, uv.getX(i) * 2);
  const band = (z, r, l) => turned([[z, r - 0.03], [z, r], [z + 0.02, r + 0.014], [z + l - 0.02, r + 0.014], [z + l, r], [z + l, r - 0.03]], 48);
  return {
    body, skin: m({ map: skin(), roughness: 0.4, metalness: 0.45 }), steel: m({ color: 0x9aa3a6, roughness: 0.3, metalness: 0.75 }), dark: m({ color: 0x15181a, roughness: 0.7, metalness: 0.4, side: THREE.DoubleSide }),
    nose: turned([[-4.57, 0], [-4.57, 0.125], [-4.56, 0.135], [-4.5, 0.135], [-4.48, 0.12], [-4.48, 0.06], [-4.25, 0.06], [-4.25, 0]], 32),
    bands: [band(-3.55, 0.205, 0.24), band(0.42, 0.45, 0.28)], slot: new THREE.BoxGeometry(1, 0.02, 1),
    nozzle: turned([[4.15, 0.18], [4.3, 0.17], [4.62, 0.3], [4.62, 0.28], [4.3, 0.15], [4.2, 0]], 32), jet: new THREE.CylinderGeometry(0.05, 0.055, 0.12, 10).rotateX(Math.PI / 2),
    fin: finGeometry({ chord: 0.8, tip: 0.45, thick: 0.08, span: 0.54, sweep: 0.2 }),
    // The bubble: clear glass at the nose, whiter and rougher towards the tail, brightest where you look along its skin
    bubble: turned([[-4.6, 0.13], [-4.5, 0.3], [-4.2, 0.48], [-3.6, 0.69], [-2.6, 0.89], [-1.2, 1.05], [0.4, 1.13], [2, 1.12], [3.6, 1.02], [5, 0.86], [6.2, 0.68], [7, 0.62]], 56),
    film: new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uFogDensity: shared.uFogDensity },
      vertexShader: `varying float vL; varying vec3 vN, vV, vP; uniform float uTime;
        void main() { vL = (position.z + 4.6) / 11.6; vP = position; vec3 q = position;
          q.xy *= 1.0 + vL * vL * 0.07 * (sin(q.z * 5.0 - uTime * 60.0) + sin(q.z * 9.0 - uTime * 85.0 + q.x * 3.0));
          vec4 p = modelViewMatrix * vec4(q, 1.0); vN = normalize(normalMatrix * normal); vV = -p.xyz; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying float vL; varying vec3 vN, vV, vP; uniform float uTime, uFogDensity;
        float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
        void main() {
          float d = length(vV), rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
          vec3 q = vec3(vP.xy * 17.0, vP.z * 9.0 - uTime * 160.0); float n = noise(q) * 0.45 + noise(q * 2.3) * 0.35 + noise(q * vec3(0.25, 0.25, 0.12)) * 0.2;
          float froth = max(smoothstep(0.86 - 0.75 * vL, 1.02 - 0.45 * vL, n + 0.1) * smoothstep(0.08, 0.5, vL), 0.75 * smoothstep(0.6, 0.85, vL));
          float a = (0.06 + 0.6 * pow(rim, 2.5) + 0.6 * froth) * (1.0 - smoothstep(0.86, 1.0, vL));
          gl_FragColor = vec4(mix(vec3(0.35, 0.68, 0.78), vec3(0.82, 0.94, 0.97), 0.35 + 0.65 * froth), min(0.85, a) * exp(-pow(d * uFogDensity * 0.7, 2.0)));
        }`,
    }),
  };
}

export function createNeedle() {
  const k = (kit ??= build()), g = new THREE.Group(), add = (geo, mat, x = 0, y = 0, z = 0, to = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); to.add(o); return o; };
  add(k.body, k.skin); add(k.nose, k.steel); add(k.nozzle, k.dark);
  for (const [i, r, n, z] of [[0, 0.222, 12, -3.43], [1, 0.465, 28, 0.56]]) {
    add(k.bands[i], k.steel);
    const slots = new THREE.InstancedMesh(k.slot, k.dark, n), at = new THREE.Object3D(); at.rotation.order = 'ZYX';
    for (let q = 0; q < n; q++) { const a = (q / n) * Math.PI * 2; at.position.set(-Math.sin(a) * r, Math.cos(a) * r, z); at.rotation.z = a; at.scale.set(((Math.PI * 2 * r) / n) * 0.55, 1, i ? 0.17 : 0.13); at.updateMatrix(); slots.setMatrixAt(q, at.matrix); }
    slots.frustumCulled = false; g.add(slots);
  }
  for (let i = 0; i < 4; i++) { const f = new THREE.Group(); f.rotation.z = Math.PI / 4 + (i * Math.PI) / 2; add(k.fin, k.steel, 0, 0.43, 3.45, f); g.add(f); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; add(k.jet, k.dark, Math.cos(a) * 0.34, Math.sin(a) * 0.34, 4.22); }
  const fins = g.children.filter((o) => o.isGroup).flatMap((o) => o.children); let out = 0; // folded in until it is clear of its tube
  const flame = rocketFlame(); flame.position.z = 4.55; g.add(flame);
  const bubble = add(k.bubble, k.film); bubble.renderOrder = 2;
  g.rotation.order = 'YXZ'; let grown = 0;
  g.userData.animate = (dt, lit) => {
    if (out < 1.4) { out += dt; const f = 0.2 + 0.8 * Math.min(1, Math.max(0, (out - 0.8) / 0.5)); for (const q of fins) q.scale.y = f; }
    grown = Math.min(1, grown + (lit ? dt * 2.2 : 0)); flame.visible = lit; bubble.visible = grown > 0;
    const j = 0.85 + Math.random() * 0.3; flame.scale.set(0.6 * j, 0.6 * j, 0.2 + Math.random() * 0.06); flame.userData.halo.scale.setScalar(9 * j);
    bubble.scale.set(0.3 + 0.7 * grown, 0.3 + 0.7 * grown, 1); bubble.rotation.z += dt * 2;
  };
  return g;
}
