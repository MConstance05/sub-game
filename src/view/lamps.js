// Small coloured lamps: the lights on an aircraft and round a helicopter pad. Every group of them is drawn at once, as points
// that never get smaller than a couple of pixels, faint by day and with a halo after dark
import * as THREE from 'three';
import { shared } from './water.js';
import { glows } from './glow.js';

export const lampNight = { value: 0 }; // 0 by day to 1 at night
let mat; const shapes = new Map(); // one shape for all lamps that are alike, however many ships and aircraft come and go
const material = () => (mat ??= glows(new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.uTime, uUnder: shared.uUnder, uNight: lampNight },
  vertexShader: /* glsl */ `attribute vec4 aLamp; attribute vec3 aTint, aSide; attribute float aOn; uniform float uTime, uUnder, uNight; varying vec3 vTint; varying float vNight;
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; float far = max(1.0, -p.z), on = aLamp.y > 0.0 ? smoothstep(0.0, 0.05, fract(uTime / aLamp.y + aLamp.w)) * (1.0 - smoothstep(aLamp.z, aLamp.z + 0.12, fract(uTime / aLamp.y + aLamp.w))) : 1.0;
      float px = aLamp.x * mix(0.55, 1.0, uNight) * projectionMatrix[1][1] * 520.0 / far, small = min(1.0, px / 3.0);
      gl_PointSize = clamp(px, 3.0, 90.0); vNight = uNight; vec2 eye = normalize((inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xz - position.xz + 1e-4); on *= aOn * smoothstep(aSide.z - 0.04, aSide.z + 0.04, dot(eye, aSide.xy)); // some show from one side only
      vTint = aTint * on * small * small * mix(0.45, 1.0, uNight) * exp(-far * 0.0004) * (1.0 - uUnder);
      if (on < 0.01 || uUnder > 0.5) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    }`,
  fragmentShader: /* glsl */ `varying vec3 vTint; varying float vNight;
    void main() {
      float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; float core = smoothstep(0.24, 0.1, r), halo = pow(1.0 - r, 2.6) * mix(0.35, 0.75, vNight);
      gl_FragColor = vec4(vTint * halo + (vTint * 0.6 + vec3(0.4) * dot(vTint, vec3(0.4))) * core, 1.0);
    }`,
})));

// Each: place, colour, size of the halo in metres, for a flashing one its period in seconds, the share of it that it is lit, and where it starts, and for one that
// shows from one side only the way it looks (x, z) and the cosine of half that angle. `own`: the lamps can fail one by one, or a part of the ship at a time
export function createLamps(list, own = false) {
  const key = JSON.stringify(list); let g = shapes.get(key);
  if (!g) {
    g = new THREE.BufferGeometry(); const c = new THREE.Color(), put = (name, n, f) => g.setAttribute(name, new THREE.Float32BufferAttribute(list.flatMap(f), n));
    put('position', 3, (l) => l[0]); put('aTint', 3, (l) => c.set(l[1]).toArray()); put('aLamp', 4, (l) => [l[2], ...(l[3] || [0, 0, 0])]); put('aSide', 3, (l) => l[4] || [0, 0, -1]); put('aOn', 1, () => [1]); shapes.set(key, g);
  }
  if (own) { const base = g; g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(base.attributes)) g.setAttribute(n, n === 'aOn' ? a.clone() : a); }
  const o = new THREE.Points(g, material()); o.renderOrder = 7; if (!own) return o;
  const on = g.attributes.aOn, keep = list.map(() => 1); let was = '';
  o.userData.keep = (f) => { list.forEach((l, i) => { keep[i] = f(l[0], i) ? 1 : 0; }); was = ''; };
  o.userData.power = (p, ends) => { const now = `${p.x.toFixed(2)}${p.y.toFixed(2)}${p.z.toFixed(2)}${p.w.toFixed(2)}`; if (now === was) return; was = now; list.forEach((l, i) => { const z = l[0][2]; on.array[i] = keep[i] * (z < ends[0] ? p.x : z < ends[1] ? p.y : z < ends[2] ? p.z : p.w); }); on.needsUpdate = true; };
  o.userData.dispose = () => g.dispose(); return o;
}
