// The capsules of one decoy, built like real expendable countermeasures: a plain metal cylinder with a black rubber sound head
// at one end, a stack of ribbed sound rings behind it that make the noise, slots that let the sea into its battery, and a small propeller
// in a ring at the other end. A caged blue lamp on the nose and one on either side give it its light. Close by you see the
// capsule itself, from further off a bright blue point of light. Close by, the light stands behind the capsule as a soft glow and never covers it.
import { painted } from './squeeze.js';
import * as THREE from 'three';
import { glows } from './glow.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PODS } from '../sim/pods.js';
import { throughWater } from './seabed.js';
import { shared } from './water.js';

const R = 0.082, NOSE = -0.36, TAIL = 0.36, LAMP = 0.095; // metres. The tubes are 0.27 m wide and 1.4 m deep
let kit;
// The skin: worn metal, paint, screws and stencils. Along the capsule from the nose (left) to the tail, and once round it
function skin() {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), X = (z) => ((z - NOSE) / (TAIL - NOSE)) * W;
  let n = 11; const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647), fill = (col, a, b) => { g.fillStyle = col; g.fillRect(X(a), 0, X(b) - X(a), H); };
  fill('#16181a', NOSE, -0.215); fill('#8d9395', -0.215, -0.03); fill('#5b625e', -0.03, 0.215); fill('#80868a', 0.215, TAIL);
  for (let i = 0; i < 1500; i++) { const light = rnd() < 0.5; g.fillStyle = `rgba(${light ? '225,230,230' : '18,22,22'},${0.02 + rnd() * 0.07})`; g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 5, 2 + rnd() * 46); } // turned on a lathe: marks run round it
  for (let i = 0; i < 46; i++) { g.strokeStyle = `rgba(${rnd() < 0.6 ? '205,210,208' : '25,28,28'},${0.12 + rnd() * 0.3})`; g.lineWidth = 0.6 + rnd() * 1.4; const x = X(-0.2 + rnd() * 0.42), y = rnd() * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 20 + rnd() * 90, y + (rnd() - 0.5) * 12); g.stroke(); } // scraped along the tube
  for (const z of [-0.215, -0.03, 0.215]) { g.fillStyle = 'rgba(8,10,10,0.9)'; g.fillRect(X(z) - 1.5, 0, 3, H); g.fillStyle = 'rgba(10,12,12,0.22)'; g.fillRect(X(z) - 9, 0, 18, H); for (let k = 0; k < 8; k++) { const y = ((k + 0.5) / 8) * H; g.fillStyle = '#202425'; g.beginPath(); g.arc(X(z) + 13, y, 4.6, 0, 7); g.fill(); g.fillStyle = '#a5abab'; g.fillRect(X(z) + 9.5, y - 0.8, 7, 1.6); } }
  for (const z of [0.0, 0.185]) for (let k = 0; k < 14; k++) { const y = ((k + 0.5) / 14) * H; g.fillStyle = '#7b827e'; g.beginPath(); g.roundRect(X(z) - 25, y - 7, 50, 14, 7); g.fill(); g.fillStyle = '#050707'; g.beginPath(); g.roundRect(X(z) - 22, y - 4.6, 44, 9.2, 4.6); g.fill(); } // slots, where the sea gets in and the sound gets out
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(214,218,206,0.82)';
  for (const y of [H * 0.25, H * 0.75]) { g.font = '700 25px Arial, sans-serif'; g.fillText('DECOY', X(0.095), y - 26); g.font = '600 15px Arial, sans-serif'; g.fillText('ACOUSTIC', X(0.095), y - 3); g.fillText('EXPENDABLE', X(0.095), y + 15); g.fillText('LOT 07-114', X(0.095), y + 34); }
  g.fillStyle = 'rgba(20,22,22,0.8)'; g.font = '600 14px Arial, sans-serif'; g.fillText('THIS END OUT', X(-0.12), H * 0.5);
  const texture = (from) => { const t = painted(new THREE.CanvasTexture(from)); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  // The same skin as its own lamps show it: dim all over, and bright blue right beside each lamp
  const e = document.createElement('canvas'); e.width = W; e.height = H; const q = e.getContext('2d'); q.drawImage(c, 0, 0); q.globalCompositeOperation = 'multiply'; q.fillStyle = 'rgb(122,156,168)'; q.fillRect(0, 0, W, H); q.globalCompositeOperation = 'lighter';
  const shine = (x, y, wide, tall) => { q.save(); q.translate(x, y); q.scale(wide, tall); const s = q.createRadialGradient(0, 0, 0, 0, 0, 1); s.addColorStop(0, 'rgba(60,190,255,0.95)'); s.addColorStop(0.35, 'rgba(20,120,220,0.42)'); s.addColorStop(1, 'rgba(0,60,160,0)'); q.fillStyle = s; q.fillRect(-1, -1, 2, 2); q.restore(); };
  for (const y of [0, H / 2, H]) shine(X(LAMP), y, 115, 105);
  const nose = q.createLinearGradient(0, 0, X(-0.24), 0); nose.addColorStop(0, 'rgba(50,180,255,0.9)'); nose.addColorStop(0.3, 'rgba(15,100,200,0.35)'); nose.addColorStop(1, 'rgba(0,60,160,0)'); q.fillStyle = nose; q.fillRect(0, 0, X(-0.24), H);
  q.globalCompositeOperation = 'multiply'; q.fillStyle = 'rgb(46,60,68)'; q.fillRect(X(-0.2), 0, X(-0.05) - X(-0.2), H); // the bare spot that the plain parts use
  return { map: texture(c), lit: texture(e) };
}
function build() { // along Z, nose first (towards -Z). A closed skin all round, so it is solid from every side
  const body = [], lamp = [];
  const lathe = (to, line, color = 0xffffff, n = 28) => { for (let i = 1; i < line.length; i++) paint(to, new THREE.LatheGeometry([line[i - 1], line[i]].map(([z, r]) => new THREE.Vector2(Math.max(0.0005, r), z)), n).rotateX(Math.PI / 2), color, color === 0xffffff); };
  const paint = (to, geo, color, skinned) => { // skinned parts take their colour from the picture, the others from one bare spot of metal in it
    const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3), { uv, position } = g.attributes;
    for (let i = 0; i < n; i++) { c.toArray(a, i * 3); if (skinned) uv.setXY(i, (position.getZ(i) - NOSE) / (TAIL - NOSE), 1 - uv.getX(i)); else uv.setXY(i, 0.29 + (uv.getX(i) - 0.5) * 0.01, 0.2 + uv.getY(i) * 0.05); }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); to.push(g);
  };
  const dark = 0x3c4042, bronze = 0xb08a52, r = R;
  // Rounded rubber head, body in three sections with fine joints, then a taper down to the shaft
  const head = [[NOSE + 0.002, 0.036]]; for (let i = 1; i <= 7; i++) { const a = (i / 7) * (Math.PI / 2); head.push([NOSE + 0.002 + 0.045 * (1 - Math.cos(a)), 0.036 + (r - 0.004 - 0.036) * Math.sin(a)]); }
  lathe(body, [...head, [-0.218, r - 0.004]]);
  // The sound rings: dark rubber ribs over a copper-wound core, held by four steel bars
  lathe(body, [[-0.218, r - 0.004], [-0.215, r], [-0.206, r], [-0.205, r - 0.014]]); lathe(body, [[-0.205, r - 0.014], [-0.045, r - 0.014]], 0x8a5a34);
  for (let k = 0; k < 8; k++) { const z = -0.2015 + k * 0.0195; lathe(body, [[z, r - 0.014], [z + 0.002, r - 0.003], [z + 0.005, r - 0.001], [z + 0.009, r - 0.001], [z + 0.012, r - 0.003], [z + 0.014, r - 0.014]], 0x24282a, 24); }
  for (let k = 0; k < 4; k++) paint(body, new THREE.BoxGeometry(0.011, 0.007, 0.166).translate(0, r - 0.001, -0.125).rotateZ(((k + 0.5) / 4) * Math.PI * 2), 0x9aa0a2);
  lathe(body, [[-0.045, r - 0.014], [-0.044, r], [-0.032, r], [-0.03, r - 0.003], [-0.028, r], [0.213, r], [0.215, r - 0.003], [0.217, r], [0.232, r], [0.262, r * 0.72], [0.285, r * 0.42], [0.3, r * 0.3]]);
  lathe(body, [[0.3, r * 0.3], [0.335, r * 0.26], [0.35, r * 0.14]], dark, 14);
  // The ring round the propeller, on four struts, with its inside
  lathe(body, [[0.288, r - 0.007], [0.292, r - 0.002], [0.35, r - 0.002], [TAIL, r - 0.007], [0.35, r - 0.011], [0.292, r - 0.011], [0.288, r - 0.007]], dark);
  for (let k = 0; k < 4; k++) paint(body, new THREE.BoxGeometry(0.009, r * 0.72, 0.05).translate(0, r * 0.6, 0.281).rotateZ((k / 4) * Math.PI * 2), dark);
  for (let k = 0; k < 5; k++) paint(body, new THREE.BoxGeometry(0.026, r * 0.6, 0.004).rotateY(0.6).translate(0, r * 0.52, 0.326).rotateZ((k / 5) * Math.PI * 2 + 0.3), bronze);
  // Its lamps: a glass dome on the nose under a wire guard, a lens in a steel rim on either side, and a small one at the tail
  lathe(body, [[NOSE + 0.008, 0.046], [NOSE - 0.004, 0.044], [NOSE - 0.006, 0.037], [NOSE + 0.004, 0.034]], 0x9aa0a2); lathe(lamp, [[NOSE - 0.024, 0], [NOSE - 0.022, 0.011], [NOSE - 0.016, 0.022], [NOSE - 0.007, 0.031], [NOSE + 0.004, 0.034]], 0xffffff, 20);
  for (const a of [0, Math.PI / 2]) paint(body, new THREE.TorusGeometry(0.039, 0.0022, 6, 16, Math.PI).scale(1, 0.72, 1).rotateX(-Math.PI / 2).translate(0, 0, NOSE - 0.002).rotateZ(a + 0.4), dark);
  for (const s of [-1, 1]) { paint(body, new THREE.CylinderGeometry(0.024, 0.027, 0.009, 20).scale(1, s, 1).translate(0, s * (r + 0.001), LAMP), 0x9aa0a2); paint(lamp, new THREE.SphereGeometry(0.0195, 16, 8).scale(1, 0.55, 1).translate(0, s * (r + 0.004), LAMP), 0xffffff); }
  lathe(lamp, [[0.349, r * 0.15], [0.357, r * 0.1], [TAIL, 0]], 0xffffff, 12);
  const m = (o) => { const q = throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, ...o })); q.defines.OWN_LIGHT = '0.4'; return q; };
  const light = throughWater(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.16, 0.95, 2.4) })); (light.defines ??= {}).OWN_LIGHT = '1.0';
  return {
    body: mergeGeometries(body), lamp: mergeGeometries(lamp), paint: (({ map, lit }) => m({ map, roughness: 0.5, metalness: 0.35, emissiveMap: lit, emissive: new THREE.Color(0.9, 0.9, 0.9) }))(skin()), light,
    glow: new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: shared,
      vertexShader: `
        attribute float aGlow, aSize; varying float vGlow, vCore, vNear, vLamp; uniform float uFogDensity, uScale; // a size below nothing: the glare of one lamp on it, seen only from close by
        void main() {
          vec4 mv = viewMatrix * vec4(position, 1.0); float d = max(-mv.z, 1.0);
          vLamp = step(aSize, -0.001);
          if (vLamp > 0.5) { float near = 1.0 - smoothstep(10.0, 26.0, d); gl_PointSize = min(-aSize * uScale / d, 300.0); vGlow = aGlow * near; mv.z += 0.04; gl_Position = near > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0); return; }
          vNear = 1.0 - smoothstep(12.0, 34.0, d); // from close by you see the capsule itself, from afar only its light
          float core = max(1.1 * aSize * uScale / d, 3.6 * aSize); // the light, never smaller than a few pixels
          gl_PointSize = min(core * mix(9.0, 4.2, vNear), 560.0); vCore = core / gl_PointSize;
          gl_Position = projectionMatrix * mv; mv.z += mix(0.5, -0.35, smoothstep(0.35, 0.65, vNear)); vec4 q = projectionMatrix * mv; gl_Position.z = q.z / q.w * gl_Position.w; // the light lies over the capsule from afar, and behind it from close by
          vGlow = aGlow * exp(-pow(d * uFogDensity * 0.62, 2.0));
        }`,
      fragmentShader: `
        varying float vGlow, vCore, vNear, vLamp;
        void main() {
          vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0; if (d > 1.0) discard;
          if (vLamp > 0.5) { float s = 1.0 - d; gl_FragColor = vec4((vec3(0.75, 0.95, 1.0) * pow(s, 9.0) * 1.3 + vec3(0.03, 0.32, 0.85) * pow(s, 3.0) * 0.9) * vGlow, 1.0); return; }
          float far = 1.0 - vNear, core = mix(pow(1.0 - d, 6.0) * 2.4, smoothstep(vCore, vCore * 0.45, d), far * far) * (0.03 + 0.97 * far), halo = pow(1.0 - d, 3.0) * mix(0.34, 1.25, far); // no edge to it up close, and only a breath of it: ten of them in one place add up to a cloud of light
          gl_FragColor = vec4((vec3(0.62, 0.94, 1.0) * core + vec3(0.07, 0.42, 0.55) * halo * 0.75) * vGlow, 1.0);
        }`,
    }),
  };
}

const LAMPS = [[0, 0, NOSE - 0.02], [0, R + 0.012, LAMP], [0, -R - 0.012, LAMP]]; // where its lamps are
export function createDecoy() {
  const k = (kit ??= build()), g = new THREE.Group(), geo = new THREE.BufferGeometry();
  for (const [name, n] of [['position', 3], ['aSize', 1], ['aGlow', 1]]) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(PODS * (1 + LAMPS.length) * n), n).setUsage(THREE.DynamicDrawUsage));
  const points = new THREE.Points(geo, k.glow); points.renderOrder = 7; glows(points.material);
  const set = (shape, mat) => { const o = new THREE.InstancedMesh(shape, mat, PODS); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return o; };
  const body = set(k.body, k.paint), lamp = set(k.lamp, k.light), shade = new THREE.Color();
  for (let i = 0; i < PODS; i++) lamp.setColorAt(i, shade.setScalar(1));
  g.add(body, lamp, points); for (const o of g.children) o.frustumCulled = false;
  const { position, aSize, aGlow } = geo.attributes, o = new THREE.Object3D(), way = new THREE.Vector3(), spot = new THREE.Vector3(), nose = new THREE.Vector3(0, 0, -1), turn = new THREE.Quaternion(), axis = new THREE.Vector3();
  g.userData.pose = (i, p, dir, glow) => { // `dir`: the way it goes; p.t: seconds since it left its tube
    const t = Math.max(0, p.t), side = i % 2 ? 1 : -1, free = Math.min(1, t / 0.9);
    position.setXYZ(i, p.x, p.y, p.z); aSize.setX(i, Math.min(1, Math.max(0.2, 0.2 + p.t * 2))); aGlow.setX(i, glow);
    o.position.set(p.x, p.y, p.z); o.quaternion.setFromUnitVectors(nose, way.copy(dir).normalize());
    // It spins about its length, and its nose swings round in a wide circle that never quite settles
    const swing = side * (2.6 + (i % 5) * 0.35) * t + i * 2.1;
    axis.set(Math.cos(swing), Math.sin(swing), 0); o.quaternion.multiply(turn.setFromAxisAngle(axis, free * (0.55 + 0.3 * Math.sin(t * 1.3 + i))));
    o.quaternion.multiply(turn.setFromAxisAngle(nose, side * (8 + (i % 3)) * t));
    o.updateMatrix(); LAMPS.forEach((l, n) => { const j = PODS * (n + 1) + i; spot.set(...l).applyMatrix4(o.matrix); position.setXYZ(j, spot.x, spot.y, spot.z); aSize.setX(j, n ? -0.34 : -0.5); aGlow.setX(j, glow); });
    body.setMatrixAt(i, o.matrix); lamp.setMatrixAt(i, o.matrix); lamp.setColorAt(i, shade.setScalar(0.25 + 0.75 * glow));
  };
  g.userData.done = () => { position.needsUpdate = aSize.needsUpdate = aGlow.needsUpdate = true; for (const q of [body, lamp]) q.instanceMatrix.needsUpdate = true; lamp.instanceColor.needsUpdate = true; };
  g.userData.dispose = () => { geo.dispose(); for (const q of [body, lamp]) q.dispose(); };
  return g;
}
