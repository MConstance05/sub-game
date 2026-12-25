// What the submarine fires, and the scraps that come off it. The boat itself is in boat.js. Noses point at -Z.
import * as THREE from 'three';
import { PODS } from '../sim/pods.js';
import { shared } from './water.js';

let podMaterial;
import { throughWater } from './seabed.js';
import { finGeometry } from './fittings.js';
import { createRocket } from './rocketmodel.js';
import { nukeParts, rippedMetal } from './boat.js';

// A bent scrap of plating
let scrapShape;
export function createScrap() {
  if (!scrapShape) {
    scrapShape = new THREE.PlaneGeometry(1, 1, 3, 3);
    const p = scrapShape.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (1 + 0.5 * Math.sin(i * 5.1)), p.getY(i) * (1 + 0.5 * Math.sin(i * 3.3)), 0.28 * Math.sin(i * 2.7));
    scrapShape = scrapShape.toNonIndexed(); scrapShape.computeVertexNormals();
  }
  return new THREE.Mesh(scrapShape, rippedMetal());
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

function missileSkin() { // pale grey paint with panel lines, seams and scuffs
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; // x runs along the body
  const g = c.getContext('2d');
  g.fillStyle = '#a9b0b3'; g.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '50,58,64'},${0.02 + 0.05 * Math.abs(Math.sin(i * 7.1))})`; g.fillRect((i * 137.5) % 1024, (i * 61.7) % 128, 20 + (i * 31) % 120, 1 + (i % 5)); }
  g.fillStyle = 'rgba(35,42,48,0.75)';
  for (const x of [70, 215, 330, 560, 700, 815, 940]) g.fillRect(x, 0, 2, 128);
  for (const [x, y, w, h] of [[350, 20, 90, 34], [590, 74, 70, 30], [840, 30, 60, 26]]) { g.fillRect(x, y, w, 1.5); g.fillRect(x, y + h, w, 1.5); g.fillRect(x, y, 1.5, h); g.fillRect(x + w, y, 1.5, h); }
  g.fillStyle = '#7c2f24'; g.fillRect(945, 0, 10, 128); // warning band by the engine
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

function buildMissileKit() {
  const r = 0.5, side = (o) => throughWater(new THREE.MeshStandardMaterial(o));
  // Outline from the rounded nose to the tapered tail, turned about the long axis
  const line = [[0, -5]];
  for (let i = 1; i <= 10; i++) { const k = i / 10; line.push([r * Math.sqrt(1 - (1 - k) ** 2.1), -5 + 1.5 * k]); }
  line.push([r, 2.6], [r * 0.9, 3.1], [r * 0.7, 3.5]);
  const body = new THREE.LatheGeometry(line.map(([x, y]) => new THREE.Vector2(Math.max(0.001, x), y)), 28);
  const uv = body.attributes.uv, pos = body.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getY(i) + 5) / 8.5, uv.getX(i) * 2);
  body.rotateX(Math.PI / 2);
  const booster = new THREE.CylinderGeometry(r * 0.98, r * 0.98, 1.5, 28); booster.rotateX(Math.PI / 2);
  const nozzle = new THREE.CylinderGeometry(0.24, 0.4, 0.5, 20, 1, true); nozzle.rotateX(-Math.PI / 2);
  const plume = (radius, length) => { const g = new THREE.CylinderGeometry(radius * 0.25, radius, length, 18, 8, true); g.translate(0, -length / 2, 0); g.rotateX(-Math.PI / 2); return g; };
  const fire = (hot, cool, power) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: shared.uTime, uHot: { value: new THREE.Vector3(...hot) }, uCool: { value: new THREE.Vector3(...cool) } },
    vertexShader: 'varying float vL; varying vec3 vN, vV; uniform float uTime; void main(){ vL = 1.0 - uv.y; vec3 q = position; q.xy *= 1.0 + 0.16 * vL * sin(uTime * 71.0 + vL * 19.0) + 0.1 * vL * sin(uTime * 43.0 + vL * 31.0); vec4 p = modelViewMatrix * vec4(q, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying float vL; varying vec3 vN, vV; uniform vec3 uHot, uCool; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), ${power}) * pow(1.0 - vL, 1.5) * smoothstep(0.0, 0.03, vL); gl_FragColor = vec4(mix(uHot, uCool, smoothstep(0.0, 0.6, vL)) * f, 1.0); }`,
  });
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,250,230,1)'); grad.addColorStop(0.12, 'rgba(255,214,140,0.75)'); grad.addColorStop(0.4, 'rgba(255,130,50,0.2)'); grad.addColorStop(1, 'rgba(255,90,20,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return {
    body, booster, nozzle, tail: exhaust(r * 0.7, 3.5, 0.3),
    skin: side({ map: missileSkin(), roughness: 0.55, metalness: 0.15 }),
    case: side({ color: 0x5a6165, roughness: 0.5, metalness: 0.4 }),
    burnt: side({ color: 0x1b1b1c, roughness: 0.7, metalness: 0.5, side: THREE.DoubleSide }),
    wing: finGeometry({ chord: 0.75, tip: 0.6, thick: 0.09, span: 2.3, sweep: 0.12 }),
    fin: finGeometry({ chord: 0.7, tip: 0.5, thick: 0.07, span: 0.95, sweep: 0.25 }),
    core: plume(0.5, 6), shroud: plume(1.25, 13),
    hot: fire([1.6, 1.5, 1.2], [1.3, 0.75, 0.25], '1.2'), warm: fire([1.0, 0.55, 0.2], [0.7, 0.2, 0.04], '2.0'),
    halo: new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false }),
  };
}

// The anti-missile missile: slim and white, with small fins at the tail and smaller ones to steer by
function buildDartKit() {
  const k = missilePart(), r = 0.15, line = [[0, -2.3], [r * 0.35, -2.2], [r * 0.62, -2], [r * 0.85, -1.72], [r, -1.4], [r, 1.75], [r * 0.86, 1.85]];
  const body = new THREE.LatheGeometry(line.map(([x, y]) => new THREE.Vector2(Math.max(0.001, x), y)), 24); body.rotateX(Math.PI / 2);
  const band = (len) => { const g = new THREE.CylinderGeometry(r * 1.015, r * 1.015, len, 24, 1, true); g.rotateX(Math.PI / 2); return g; };
  const paint = (color, roughness) => throughWater(new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.1 }));
  const flame = (geo, k2) => { const g = geo.clone(); g.scale(k2, k2, 1); return g; };
  const fire = k.warm.clone(); fire.uniforms = { uTime: shared.uTime, uHot: { value: new THREE.Vector3(1.0, 0.62, 0.42) }, uCool: { value: new THREE.Vector3(0.85, 0.3, 0.2) } };
  return { body, tail: exhaust(r * 0.86, 1.85, 0.12), white: paint(0xe9ecec, 0.45), dark: paint(0x3b4146, 0.55), thin: band(0.05), wide: band(0.16),
    fin: finGeometry({ chord: 0.42, tip: 0.26, thick: 0.03, span: 0.34, sweep: 0.1 }), nose: finGeometry({ chord: 0.2, tip: 0.1, thick: 0.02, span: 0.2, sweep: 0.06 }),
    core: flame(k.core, 0.42), shroud: flame(k.shroud, 0.4), fire };
}
let dartKit;
export function createDart() {
  const k = (dartKit ??= buildDartKit()), g = new THREE.Group(), add = (geo, mat, z = 0, to = g) => { const o = new THREE.Mesh(geo, mat); o.position.z = z; to.add(o); return o; };
  add(k.body, k.white); add(k.tail, missilePart().burnt); add(k.thin, k.dark, -1.1); add(k.thin, k.dark, 0.35); add(k.wide, k.dark, 1.2);
  for (let i = 0; i < 4; i++) { const f = new THREE.Group(); f.rotation.z = Math.PI / 4 + (i * Math.PI) / 2; add(k.fin, k.white, 1.4, f).position.y = 0.1; add(k.nose, k.dark, -1.35, f).position.y = 0.1; g.add(f); }
  const flame = new THREE.Group(); flame.position.z = 1.85; g.add(flame);
  add(k.shroud, k.fire, 0, flame); add(k.core, missilePart().hot, 0, flame);
  const halo = new THREE.Sprite(missilePart().halo); halo.position.z = 0.6; flame.add(halo);
  g.rotation.order = 'YXZ'; g.scale.setScalar(1.6); // over life size, so it reads from a distance
  const fins = g.children.filter((o) => o.isGroup && o !== flame).flatMap((o) => o.children); let out = 0;
  g.userData.animate = (burning, dt = 0, size = 1) => { // it fits its tube, and unfolds and grows to a little over life size once it is out
    out = Math.min(1, out + (burning ? dt * 2.5 : 0)); for (const f of fins) f.scale.y = 0.15 + 0.85 * out; g.scale.setScalar(size > 1 ? 0.85 + (1.6 * size - 0.85) * out : 0.9 + 0.7 * out);
    flame.visible = burning; if (burning) { const j = 0.85 + Math.random() * 0.3; flame.scale.set(j, j, 0.7 + Math.random() * 0.35); halo.scale.setScalar(4.2 * j); } };
  return g;
}

// The engine's exhaust: a lip turned in at the tail, a short bore and a solid back wall
function exhaust(r, z, deep) {
  const g = new THREE.LatheGeometry([[r, z], [r * 0.97, z + 0.02], [r * 0.82, z + 0.02], [r * 0.74, z - deep], [0.001, z - deep]].map(([x, y]) => new THREE.Vector2(x, y)), 28);
  return g.rotateX(Math.PI / 2);
}

// The ballistic missile: a wide first stage that falls away, and an upper part that carries on alone. `kind`: 'regular'
// has a pale nose, 'deep' a black one. A spike comes out of the nose as it leaves the sea, which eases its way through the air
export function createStage(kind = 'regular') { // the spent first stage, which falls into the sea
  const g = new THREE.Group(), part = nukeParts(kind); g.add(part.first, part.bell);
  return g;
}
export function createIcbm(kind = 'regular') {
  const g = new THREE.Group(), part = nukeParts(kind), k = missilePart(); g.add(...['upper', 'first', 'bell', 'spikeIn', 'spikeOut'].map((n) => part[n]));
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
    const fire = (hot, cool, long, rough, edge) => new THREE.ShaderMaterial({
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
    });
    return {
      core: cone([[0.42, 0], [0.62, 1], [0.78, 2.6], [0.8, 5], [0.66, 9], [0.3, 13], [0.02, 15]]), sheath: cone([[0.5, 0], [1.0, 1.4], [1.45, 4], [1.8, 9], [1.9, 15], [1.5, 22], [0.5, 28]]),
      hot: fire([2.6, 2.3, 1.75], [1.7, 1.0, 0.35], 15, 0.05, 0.9), warm: fire([1.35, 0.78, 0.3], [0.75, 0.24, 0.05], 28, 0.1, 1.5),
    };
  })();
  const g = new THREE.Group(); g.add(new THREE.Mesh(flameKit.sheath, flameKit.warm), new THREE.Mesh(flameKit.core, flameKit.hot)); for (const o of g.children) o.renderOrder = 4; // over the smoke it stands in
  return g;
}

let missileKit;
const missilePart = () => (missileKit ??= buildMissileKit());

// The spent booster, which falls away on its own
export function createBooster() {
  const k = missilePart(), g = new THREE.Group();
  g.add(new THREE.Mesh(k.booster, k.case));
  const n = new THREE.Mesh(k.nozzle, k.burnt); n.position.z = 0.95; g.add(n);
  return g;
}

// The capsule that carries a Tomahawk from a torpedo tube to the surface: a plain steel tube with a rounded cap, which
// falls away in two parts, the cap and the empty tube
let capsuleKit;
const capsulePart = () => (capsuleKit ??= (() => {
  const turned = (line) => new THREE.LatheGeometry(line.map(([x, y]) => new THREE.Vector2(Math.max(0.001, x), y)), 32).rotateX(Math.PI / 2), r = 0.62;
  const cap = [[0, -4.35]]; for (let i = 1; i <= 10; i++) { const q = i / 10; cap.push([r * Math.sqrt(1 - (1 - q) ** 2), -4.35 + 0.62 * q]); }
  const hoop = (z) => new THREE.CylinderGeometry(r * 1.03, r * 1.03, 0.14, 32, 1).rotateX(Math.PI / 2).translate(0, 0, z);
  return { cap: turned([...cap, [r, -3.2], [r * 0.93, -3.2], [r * 0.93, -3.6], [0, -3.7]]), tube: turned([[r * 0.93, -2.4], [r * 0.93, -3.2], [r, -3.2], [r, 5.2], [r * 0.82, 5.55], [0, 5.55]]), well: turned([[0, -2.4], [r * 0.93, -2.4]]), hoops: [-2.6, 0.9, 4.4].map(hoop) };
})());
export function createCapsule(part) {
  const k = capsulePart(), m = missilePart(), g = new THREE.Group(), add = (geo, mat) => g.add(new THREE.Mesh(geo, mat));
  if (part !== 'tube') add(k.cap, m.case);
  if (part !== 'cap') { add(k.tube, m.case); add(k.well, m.burnt); for (const h of k.hoops) add(h, m.burnt); }
  g.rotation.order = 'YXZ'; g.scale.setScalar(1.25); let out = 0;
  g.userData.animate = part ? null : (dt) => { out += dt; g.scale.setScalar(0.92 + 0.33 * Math.min(1, Math.max(0, (out - 0.8) / 0.8))); }; // a tight fit in the torpedo tube, over life size once it is out
  return g;
}

// The flame of a small rocket, pointing backwards
export function rocketFlame() {
  const k = missilePart(), g = new THREE.Group(), halo = new THREE.Sprite(k.halo);
  halo.position.z = 1.2; g.add(new THREE.Mesh(k.shroud, k.warm), new THREE.Mesh(k.core, k.hot), halo); g.userData.halo = halo;
  return g;
}

export const createSeaRocket = () => createRocket(rocketFlame());

export function createMissile() {
  const k = missilePart(), g = new THREE.Group(), add = (geo, mat, x = 0, y = 0, z = 0, to = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); to.add(o); return o; };
  add(k.body, k.skin); add(k.tail, k.burnt);
  const booster = createBooster(); booster.position.z = 4.2; g.add(booster);
  const hinge = (geo, z, angle) => { // folds flat along the body until it is needed
    const turn = new THREE.Group(), fold = new THREE.Group();
    turn.rotation.z = angle; fold.position.set(0, 0.42, z); turn.add(fold); g.add(turn);
    add(geo, k.case, 0, 0, 0, fold);
    return fold;
  };
  const wings = [hinge(k.wing, -0.4, Math.PI / 2), hinge(k.wing, -0.4, -Math.PI / 2)];
  const fins = [0, 1, 2, 3].map((i) => hinge(k.fin, 2.7, Math.PI / 4 + (i * Math.PI) / 2));
  const scoop = add((k.scoop ??= new THREE.BoxGeometry(0.42, 0.34, 1.1)), k.burnt, 0, -0.45, 1.5);
  const flame = rocketFlame(), { halo } = flame.userData; flame.position.z = 5.3; g.add(flame);
  g.rotation.order = 'YXZ';
  g.scale.setScalar(1.25); // a little over life size, so it reads from a distance
  let open = 0, tail = 0;
  g.userData.animate = (dt, stage) => {
    tail = Math.min(1, tail + (stage >= 1 && stage !== 4 && stage !== 5 ? dt * 4 : 0));
    open = Math.min(1, open + (stage === 3 || stage === 6 ? dt * 2.2 : 0));
    for (const f of fins) { f.rotation.x = (1 - tail) * 1.5; f.visible = tail > 0; } // inside the body until it is out of its tube
    for (const w of wings) { w.rotation.x = (1 - open) * 1.55; w.visible = stage !== 4 && open > 0; }
    scoop.visible = open > 0.3;
    booster.visible = stage < 3 || stage === 5;
    flame.visible = stage === 2 || stage === 5 || stage === 6;
    const second = stage === 6 ? 0.55 : 1; flame.position.z = stage === 6 ? 3.45 : 5.3; // the second stage burns out of the missile's own tail, smaller and cleaner
    if (flame.visible) { const j = 0.85 + Math.random() * 0.3; flame.scale.set(j * second, j * second, (0.85 + Math.random() * 0.35) * second); halo.scale.setScalar(11 * j); }
  };
  return g;
}

// The pods of one decoy, drawn as points of light that stay visible a long way off
export function createDecoy() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PODS * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(PODS), 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(PODS), 1).setUsage(THREE.DynamicDrawUsage));
  const o = new THREE.Points(geo, podMaterial ??= new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: shared,
    vertexShader: `
      attribute float aGlow, aSize; varying float vGlow, vCore; uniform float uFogDensity, uScale;
      void main() {
        vec4 mv = viewMatrix * vec4(position, 1.0); float d = max(-mv.z, 1.0);
        gl_Position = projectionMatrix * mv;
        float core = max(1.1 * aSize * uScale / d, 3.6 * aSize); // the pod itself, never smaller than a few pixels
        gl_PointSize = min(core * 9.0, 380.0); vCore = core / gl_PointSize;
        vGlow = aGlow * exp(-pow(d * uFogDensity * 0.62, 2.0));
      }`,
    fragmentShader: `
      varying float vGlow, vCore;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
        float core = smoothstep(vCore, vCore * 0.45, d), halo = pow(1.0 - d, 3.0);
        gl_FragColor = vec4((vec3(0.8, 0.97, 1.0) * core + vec3(0.07, 0.42, 0.55) * halo * 0.75) * vGlow, 1.0);
      }`,
  }));
  o.frustumCulled = false;
  o.renderOrder = 7;
  return o;
}
