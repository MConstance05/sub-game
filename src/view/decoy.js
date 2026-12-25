// The capsules of one decoy: slim noise makers, a metre long, that are thrown out of the tubes near the stern, spring four
// vanes open and tumble away. Rings of light burn round their bodies, and a halo keeps them in sight from a long way off.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PODS } from '../sim/pods.js';
import { throughWater } from './seabed.js';
import { shared } from './water.js';

const R = 0.135, GROW = 1.5; // the bore of the tubes sets the size. Once clear of them they are drawn a little larger, or nobody would make them out
let kit;
function build() { // along Z, nose first (towards -Z). A closed skin all round, so it is solid from every side
  const body = [], lamp = [], fins = [];
  const lathe = (to, line, color, n = 20) => { for (let i = 1; i < line.length; i++) paint(to, new THREE.LatheGeometry([line[i - 1], line[i]].map(([z, r]) => new THREE.Vector2(Math.max(0.0005, r), z)), n).rotateX(Math.PI / 2), color); };
  const paint = (to, geo, color) => {
    const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); to.push(g); return g;
  };
  const steel = 0x9aa4a8, dark = 0x14181b, grey = 0x4a565d, yellow = 0xc9992a;
  // Closed by a cap at each end: rounded nose with a steel tip, body in sections, a stepped tail with the vent that drives it
  lathe(body, [[-0.5, 0], [-0.5, 0.03], [-0.485, 0.045]], steel);
  lathe(body, [[-0.485, 0.045], [-0.465, 0.085], [-0.435, 0.113], [-0.395, 0.128], [-0.36, R]], grey);
  lathe(body, [[-0.36, R], [-0.3, R]], yellow); lathe(body, [[-0.3, R], [-0.21, R]], grey);
  for (const z of [-0.21, -0.03, 0.15]) { // light shines out of a groove between two steel collars
    lathe(body, [[z, R], [z, R + 0.008], [z + 0.018, R + 0.008], [z + 0.018, R - 0.014]], steel);
    lathe(lamp, [[z + 0.017, R - 0.012], [z + 0.093, R - 0.012]], 0xffffff);
    lathe(body, [[z + 0.092, R - 0.014], [z + 0.092, R + 0.008], [z + 0.11, R + 0.008], [z + 0.11, R]], steel);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; paint(body, new THREE.BoxGeometry(0.018, 0.022, 0.08).translate(0, R - 0.008, 0.055 + z).rotateZ(a), dark); } // bars across it
  }
  lathe(body, [[-0.1, R], [-0.03, R]], grey); lathe(body, [[0.08, R], [0.15, R]], grey);
  lathe(body, [[0.26, R], [0.36, R], [0.4, 0.118], [0.4, 0.09]], grey);
  lathe(body, [[0.4, 0.09], [0.47, 0.082], [0.5, 0.1], [0.5, 0.062], [0.44, 0.05]], dark); lathe(lamp, [[0.44, 0.052], [0.44, 0]], 0xffffff);
  for (let k = 0; k < 4; k++) { // vanes, each a solid blade on a hinge block
    const a = (k / 4) * Math.PI * 2 + 0.4;
    paint(body, new THREE.BoxGeometry(0.036, 0.03, 0.09).translate(0, R, 0.32).rotateZ(a), steel);
    paint(fins, new THREE.BoxGeometry(0.012, 0.17, 0.085).translate(0, R + 0.075, 0.315).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, 0.35, 0, 0)).translate(0, 0, -0.06).rotateZ(a), dark);
  }
  const m = (o) => { const q = throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, ...o })); q.defines.OWN_LIGHT = '0.6'; return q; };
  const light = throughWater(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.02, 0.5, 1) })); (light.defines ??= {}).OWN_LIGHT = '1.0';
  return {
    body: mergeGeometries(body), lamp: mergeGeometries(lamp), fins: mergeGeometries(fins), paint: m({ roughness: 0.42, metalness: 0.45 }), light,
    glow: new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: shared,
      vertexShader: `
        attribute float aGlow, aSize; varying float vGlow, vCore, vNear; uniform float uFogDensity, uScale;
        void main() {
          vec4 mv = viewMatrix * vec4(position, 1.0); float d = max(-mv.z, 1.0);
          gl_Position = projectionMatrix * mv;
          float core = max(1.1 * aSize * uScale / d, 3.6 * aSize); // the pod itself, never smaller than a few pixels
          gl_PointSize = min(core * 9.0, 560.0); vCore = core / gl_PointSize;
          vNear = 1.0 - smoothstep(35.0, 130.0, d); // from close by you see the capsule itself, from afar only its light
          vGlow = aGlow * exp(-pow(d * uFogDensity * 0.62, 2.0));
        }`,
      fragmentShader: `
        varying float vGlow, vCore, vNear;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
          float core = smoothstep(vCore, vCore * 0.45, d) * (1.0 - 0.94 * vNear), halo = pow(1.0 - d, 3.0) * (1.0 + 0.9 * vNear * smoothstep(0.0, 0.3, d));
          gl_FragColor = vec4((vec3(0.8, 0.97, 1.0) * core + vec3(0.07, 0.42, 0.55) * halo * 0.75) * vGlow, 1.0);
        }`,
    }),
  };
}

export function createDecoy() {
  const k = (kit ??= build()), g = new THREE.Group(), geo = new THREE.BufferGeometry();
  for (const [name, n] of [['position', 3], ['aSize', 1], ['aGlow', 1]]) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(PODS * n), n).setUsage(THREE.DynamicDrawUsage));
  const points = new THREE.Points(geo, k.glow); points.renderOrder = 7;
  const set = (shape, mat) => { const o = new THREE.InstancedMesh(shape, mat, PODS); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return o; };
  const body = set(k.body, k.paint), fins = set(k.fins, k.paint), lamp = set(k.lamp, k.light), shade = new THREE.Color();
  for (let i = 0; i < PODS; i++) lamp.setColorAt(i, shade.setScalar(1));
  g.add(body, fins, lamp, points); for (const o of g.children) o.frustumCulled = false;
  const { position, aSize, aGlow } = geo.attributes, o = new THREE.Object3D(), way = new THREE.Vector3(), nose = new THREE.Vector3(0, 0, -1), turn = new THREE.Quaternion(), axis = new THREE.Vector3();
  g.userData.pose = (i, p, dir, glow) => { // `dir`: the way it goes; p.t: seconds since it left its tube
    const t = Math.max(0, p.t), side = i % 2 ? 1 : -1, free = Math.min(1, t / 0.9);
    position.setXYZ(i, p.x, p.y, p.z); aSize.setX(i, Math.min(1, Math.max(0.2, 0.2 + p.t * 2))); aGlow.setX(i, glow);
    o.position.set(p.x, p.y, p.z); o.quaternion.setFromUnitVectors(nose, way.copy(dir).normalize());
    // It spins about its length, and its nose swings round in a wide circle that never quite settles
    const swing = side * (2.6 + (i % 5) * 0.35) * t + i * 2.1;
    axis.set(Math.cos(swing), Math.sin(swing), 0); o.quaternion.multiply(turn.setFromAxisAngle(axis, free * (0.55 + 0.3 * Math.sin(t * 1.3 + i))));
    o.quaternion.multiply(turn.setFromAxisAngle(nose, side * (8 + (i % 3)) * t));
    o.scale.setScalar(1 + (GROW - 1) * free); o.updateMatrix(); body.setMatrixAt(i, o.matrix); lamp.setMatrixAt(i, o.matrix); lamp.setColorAt(i, shade.setScalar(0.25 + 0.75 * glow));
    const open = Math.min(1, Math.max(0, (t - 0.15) / 0.35)); o.scale.x *= 0.45 + 0.55 * open; o.scale.y *= 0.45 + 0.55 * open; o.updateMatrix(); fins.setMatrixAt(i, o.matrix);
  };
  g.userData.done = () => { position.needsUpdate = aSize.needsUpdate = aGlow.needsUpdate = true; for (const q of [body, fins, lamp]) q.instanceMatrix.needsUpdate = true; lamp.instanceColor.needsUpdate = true; };
  g.userData.dispose = () => { geo.dispose(); for (const q of [body, fins, lamp]) q.dispose(); };
  return g;
}
