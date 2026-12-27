// What the submarine fires, and the scraps that come off it. The boat itself is in boat.js. Noses point at -Z.
import * as THREE from 'three';
import { glows } from './glow.js';
import { shared } from './water.js';

import { throughWater } from './seabed.js';
import { finGeometry } from './fittings.js';
import { nukeParts, rippedMetal } from './boat.js';

// A bent scrap of plating
let scrapShapes, scrapMetal;
export function createScrap() { // torn plate: a ragged outline, bent along one line, with a curled edge. One metre across
  scrapShapes ??= [0, 1, 2, 3].map((k) => {
    const N = 13, at = [], index = [], w = (i, a, b) => Math.sin(i * a + k * b), bend = (x, y) => [x, y, 0.55 * Math.abs(x * 0.8 + y * 0.35 + 0.08 * k) ** 1.6 + 0.09 * Math.sin(y * 5 + k)];
    for (const q of [0.5, 1]) for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832, r = (q * (0.42 + 0.07 * w(i, 2.3, 1.7) + (q === 1 ? 0.03 * w(i, 5.1, 2.9) : 0))) / (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5) ** 0.2; at.push(...bend(Math.cos(a) * r * 1.4, Math.sin(a) * r * (0.55 + 0.12 * k))); }
    at.push(...bend(0, 0)); for (let i = 0; i < N; i++) { const n = (i + 1) % N; index.push(2 * N, i, n, i, N + i, N + n, i, N + n, n); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
  });
  scrapMetal ??= rippedMetal().clone(); scrapMetal.color.set(0x474d50); return new THREE.Mesh(scrapShapes[(Math.random() * 4) | 0], scrapMetal); // lighter than the inside of a torn hull, or it looks like a black hole in the air
}

// A heavyweight torpedo: flat sonar nose, green body with its joints and markings, brass afterbody,
// four fins and a ducted rotor. Drawn larger than life so that it can be seen.
function torpedoSkin() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 256; // x runs along the body
  const g = c.getContext('2d');
  g.fillStyle = '#27382c'; g.fillRect(0, 0, 2048, 256);
  for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(${i % 3 ? '10,16,12' : '170,185,170'},${0.02 + 0.05 * Math.abs(Math.sin(i * 7.3))})`; g.fillRect((i * 331.7) % 2048, (i * 67.3) % 256, 20 + ((i * 43) % 180), 1 + (i % 4)); }
  g.fillStyle = '#0b0d0e'; g.fillRect(0, 0, 150, 256); // rubber window over the seeker
  g.fillStyle = '#b8862c'; g.fillRect(190, 0, 26, 256); g.fillStyle = '#b4472a'; g.fillRect(232, 0, 14, 256);
  g.fillStyle = '#6f5630'; g.fillRect(1610, 0, 438, 256);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(50,34,14,${0.05 + 0.1 * Math.abs(Math.sin(i * 3.1))})`; g.fillRect(1610 + ((i * 97) % 420), (i * 53) % 256, 14 + (i % 40), 2 + (i % 5)); }
  for (const x of [150, 520, 555, 980, 1310, 1610, 1790]) { g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(x, 0, 4, 256); g.fillStyle = 'rgba(210,220,205,0.22)'; g.fillRect(x + 4, 0, 2, 256); for (let y = 6; y < 256; y += 16) { g.fillStyle = 'rgba(190,195,185,0.55)'; g.fillRect(x + 11, y, 4, 4); } }
  g.fillStyle = 'rgba(0,0,0,0.4)'; for (const [x, y] of [[640, 40], [1100, 150], [1420, 60]]) { g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 2; g.strokeRect(x, y, 90, 44); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
function buildTorpedoKit() {
  const m = (o) => throughWater(new THREE.MeshStandardMaterial(o)), r = 0.5;
  const line = [[0, -4.4], [0.27, -4.4], [0.33, -4.38], [0.4, -4.3], [0.45, -4.17], [0.485, -3.95], [r, -3.6], [r, 2.35], [0.485, 2.7], [0.43, 3.15], [0.34, 3.6], [0.27, 3.95], [0.23, 4.15], [0.19, 4.3], [0.13, 4.4], [0, 4.42]];
  const body = new THREE.LatheGeometry(line.map(([x, y]) => new THREE.Vector2(Math.max(0.001, x), y)), 48), uv = body.attributes.uv, pos = body.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getY(i) + 4.4) / 8.6, uv.getX(i) * 2);
  body.rotateX(Math.PI / 2);
  const duct = new THREE.LatheGeometry([[0.52, 3.75], [0.56, 3.82], [0.565, 4.0], [0.5, 4.5], [0.48, 4.5], [0.49, 4.1], [0.5, 3.8], [0.52, 3.75]].map(([x, y]) => new THREE.Vector2(x, y)), 40); duct.rotateX(Math.PI / 2);
  return {
    body, duct, skin: m({ map: torpedoSkin(), roughness: 0.42, metalness: 0.3 }), brass: m({ color: 0x5f4a2b, roughness: 0.45, metalness: 0.6, side: THREE.DoubleSide }), steel: m({ color: 0x5b6263, roughness: 0.4, metalness: 0.7 }),
    fin: finGeometry({ chord: 0.85, tip: 0.5, thick: 0.09, span: 0.5, sweep: 0.2 }), flap: finGeometry({ chord: 0.32, tip: 0.26, thick: 0.06, span: 0.42, sweep: 0.05 }), blade: new THREE.BoxGeometry(0.17, 0.27, 0.02), wire: new THREE.CylinderGeometry(0.07, 0.09, 0.5, 12),
  };
}
let torpedoKit;
export function createTorpedo() {
  const k = (torpedoKit ??= buildTorpedoKit()), g = new THREE.Group(), add = (geo, mat, x = 0, y = 0, z = 0, to = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); to.add(o); return o; };
  add(k.body, k.skin); add(k.duct, k.brass);
  add(k.wire, k.steel, 0, 0, 4.5).rotation.x = Math.PI / 2; // the guidance wire pays out here
  for (let i = 0; i < 4; i++) { const f = new THREE.Group(); f.rotation.z = (i * Math.PI) / 2; add(k.fin, k.brass, 0, 0.36, 3.35, f); add(k.flap, k.steel, 0, 0.42, 3.95, f); g.add(f); }
  const fins = g.children.filter((o) => o.isGroup).flatMap((o) => o.children); let out = 0; // folded in until it is clear of its tube
  const rotor = new THREE.Group(); rotor.position.z = 4.2; g.add(rotor);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28319, b = add(k.blade, k.brass, -Math.sin(a) * 0.36, Math.cos(a) * 0.36, 0, rotor); b.rotation.set(0, 0, a); b.rotateY(0.7); }
  g.userData.animate = (dt) => { rotor.rotation.z += dt * 31; if (out < 1.4) { out += dt; const k = 0.22 + 0.78 * Math.min(1, Math.max(0, (out - 0.8) / 0.5)); for (const f of fins) f.scale.y = k; } };
  g.rotation.order = 'YXZ';
  return g;
}

function buildFlameKit() {
  const plume = (radius, length) => { const g = new THREE.CylinderGeometry(radius * 0.25, radius, length, 18, 8, true); g.translate(0, -length / 2, 0); g.rotateX(-Math.PI / 2); return g; };
  const fire = (hot, cool, power) => glows(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: shared.uTime, uHot: { value: new THREE.Vector3(...hot) }, uCool: { value: new THREE.Vector3(...cool) } },
    vertexShader: 'varying float vL; varying vec3 vN, vV; uniform float uTime; void main(){ vL = 1.0 - uv.y; vec3 q = position; q.xy *= 1.0 + 0.16 * vL * sin(uTime * 71.0 + vL * 19.0) + 0.1 * vL * sin(uTime * 43.0 + vL * 31.0); vec4 p = modelViewMatrix * vec4(q, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying float vL; varying vec3 vN, vV; uniform vec3 uHot, uCool; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), ${power}) * pow(1.0 - vL, 1.5) * smoothstep(0.0, 0.03, vL); gl_FragColor = vec4(mix(uHot, uCool, smoothstep(0.0, 0.6, vL)) * f, 1.0); }`,
  }));
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,250,230,1)'); grad.addColorStop(0.12, 'rgba(255,214,140,0.75)'); grad.addColorStop(0.4, 'rgba(255,130,50,0.18)'); grad.addColorStop(0.68, 'rgba(255,110,35,0.05)'); grad.addColorStop(1, 'rgba(255,90,20,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return {
    core: plume(0.5, 6), shroud: plume(1.25, 13),
    hot: fire([1.6, 1.5, 1.2], [1.3, 0.75, 0.25], '1.2'), warm: fire([1.0, 0.55, 0.2], [0.7, 0.2, 0.04], '2.0'),
    halo: glows(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false, toneMapped: false })), // tone mapping would turn its orange to grey
  };
}

// The ballistic missile: a wide first stage that falls away, and an upper part that carries on alone. `kind`: 'regular'
// has a pale nose, 'deep' a black one. A spike comes out of the nose as it leaves the sea, which eases its way through the air
export function createStage(kind = 'regular') { // the spent first stage, which falls into the sea
  const g = new THREE.Group(), part = nukeParts(kind); g.add(part.first, part.bell);
  return g;
}
export function createIcbm(kind = 'regular') {
  const g = new THREE.Group(), part = nukeParts(kind), k = flamePart(); g.add(...['upper', 'first', 'bell', 'spikeIn', 'spikeOut'].map((n) => part[n]));
  const flame = nukeFlame(); flame.position.z = 5.1; g.add(flame);
  const halo = new THREE.Sprite(k.halo); halo.position.z = 3; flame.add(halo);
  g.rotation.order = 'YXZ'; let out = 0;
  g.userData.animate = (dt, stage) => {
    const spike = stage > 0 && stage < 3; out = Math.min(1, out + (spike ? dt * 3 : 0));
    part.first.visible = part.bell.visible = stage < 3; part.spikeIn.visible = !spike; part.spikeOut.visible = spike; part.spikeOut.position.z = 1.4 * (1 - out); flame.visible = stage === 2;
    if (flame.visible) { const j = 0.92 + Math.random() * 0.16; flame.scale.set(j, j, 0.92 + Math.random() * 0.2); halo.scale.setScalar(30 * j); }
  };
  return g;
}
// Burning solid fuel: a blinding core that swells as it leaves the bell, inside a ragged sheath of yellow fire
let flameKit;
function nukeFlame() {
  flameKit ??= (() => {
    const cone = (rows, seg = 28) => { const geo = new THREE.LatheGeometry(rows.map(([r, z]) => new THREE.Vector2(r, z)), seg); return geo.rotateX(Math.PI / 2); };
    const fire = (hot, cool, long, rough, edge) => glows(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.uTime, uHot: { value: new THREE.Vector3(...hot) }, uCool: { value: new THREE.Vector3(...cool) } },
      vertexShader: `varying float vL; varying vec3 vN, vV, vP; uniform float uTime;
        void main() {
          vL = clamp(position.z / ${long.toFixed(1)}, 0.0, 1.0); vP = position; vec3 q = position;
          q.xy *= 1.0 + ${rough.toFixed(2)} * vL * (sin(uTime * 61.0 - q.z * 1.7) + 0.6 * sin(uTime * 97.0 - q.z * 3.1 + q.x * 2.0));
          vec4 p = modelViewMatrix * vec4(q, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `varying float vL; varying vec3 vN, vV, vP; uniform float uTime; uniform vec3 uHot, uCool;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float a = atan(vP.x, vP.y) * 3.0, z = vP.z * 0.55 - uTime * 26.0, licks = n(vec2(sin(a) * 1.6, z)) * 0.6 + n(vec2(cos(a) * 2.9 + 7.0, z * 2.3)) * 0.4;
          float face = pow(abs(dot(normalize(vN), normalize(vV))), ${edge.toFixed(1)}), f = face * smoothstep(1.0, 0.25, vL + (licks - 0.5) * 0.7 * vL) * (0.65 + 0.7 * licks) * smoothstep(0.0, 0.012, vL);
          gl_FragColor = vec4(mix(uHot, uCool, smoothstep(0.05, 0.8, vL + 0.2 * (0.5 - licks))) * f, 1.0);
        }`,
    }));
    return {
      core: cone([[0.42, 0], [0.62, 1], [0.78, 2.6], [0.8, 5], [0.66, 9], [0.3, 13], [0.02, 15]]), sheath: cone([[0.5, 0], [1.0, 1.4], [1.45, 4], [1.8, 9], [1.9, 15], [1.5, 22], [0.5, 28]]),
      hot: fire([2.6, 2.3, 1.75], [1.7, 1.0, 0.35], 15, 0.05, 0.9), warm: fire([1.35, 0.78, 0.3], [0.75, 0.24, 0.05], 28, 0.1, 1.5),
    };
  })();
  const g = new THREE.Group(); g.add(new THREE.Mesh(flameKit.sheath, flameKit.warm), new THREE.Mesh(flameKit.core, flameKit.hot)); for (const o of g.children) o.renderOrder = 6.2; // over the sea (5), which hid it, and over the smoke it stands in
  return g;
}

let smallKit;
const flamePart = () => (smallKit ??= buildFlameKit());
export const glareMaterial = () => flamePart().halo;

// The flame of a small rocket, pointing backwards
export function rocketFlame() {
  const k = flamePart(), g = new THREE.Group(), halo = new THREE.Sprite(k.halo);
  halo.position.z = 1.2; g.add(new THREE.Mesh(k.shroud, k.warm), new THREE.Mesh(k.core, k.hot), halo); g.userData.halo = halo;
  return g;
}

// All the scraps there are, drawn in one go: a sinking throws off dozens, and each would cost a draw of its own. The pieces are moved into place here
export function createScrapHeap(scene) {
  let mesh = null, room = 0; const turn = new THREE.Matrix3();
  function grow(n) { // n: pieces
    if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); } room = n; const g = new THREE.BufferGeometry(), one = createScrap(), { position, normal } = one.geometry.attributes, v = position.count;
    for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * v * 3), 3).setUsage(THREE.DynamicDrawUsage)); const index = one.geometry.index.array, all = new Uint32Array(n * index.length); for (let i = 0; i < n; i++) for (let j = 0; j < index.length; j++) all[i * index.length + j] = index[j] + i * v;
    g.setIndex(new THREE.BufferAttribute(all, 1)); mesh = new THREE.Mesh(g, one.material); mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);
  }
  return {
    fill(list) { // each: a mesh from createScrap that is not in the scene itself
      let n = 0; if (list.length > room) grow(Math.max(64, list.length * 2)); if (!mesh) return; const P = mesh.geometry.attributes.position, N = mesh.geometry.attributes.normal, p = P.array, q = N.array; let k = 0, each = 0;
      for (const { o } of list) {
        if (!o.visible) continue; o.updateMatrix(); turn.getNormalMatrix(o.matrix); const m = o.matrix.elements, t = turn.elements, a = o.geometry.attributes.position.array, b = o.geometry.attributes.normal.array; each = o.geometry.index.count; n++;
        for (let i = 0; i < a.length; i += 3, k += 3) {
          const x = a[i], y = a[i + 1], z = a[i + 2], nx = b[i], ny = b[i + 1], nz = b[i + 2]; p[k] = m[0] * x + m[4] * y + m[8] * z + m[12]; p[k + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; p[k + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
          const ax = t[0] * nx + t[3] * ny + t[6] * nz, ay = t[1] * nx + t[4] * ny + t[7] * nz, az = t[2] * nx + t[5] * ny + t[8] * nz, l = Math.sqrt(ax * ax + ay * ay + az * az) || 1; q[k] = ax / l; q[k + 1] = ay / l; q[k + 2] = az / l;
        }
      }
      mesh.visible = n > 0; if (!n) return; mesh.geometry.setDrawRange(0, n * each); for (const c of [P, N]) { c.clearUpdateRanges(); c.addUpdateRange(0, k); c.needsUpdate = true; }
    },
  };
}
