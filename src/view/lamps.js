// Small coloured lamps: the lights on an aircraft and round a helicopter pad. Every group of them is drawn at once, as points
// that never get smaller than a couple of pixels, faint by day and with a halo after dark
import * as THREE from 'three';
import { shared } from './water.js';
import { glows } from './glow.js';

export const lampNight = { value: 0 }; // 0 by day to 1 at night
export const lampDark = { value: 0 }; // the same, and also up in the dusk of the orbital ship (nearlight.js sets it)
let mat; const shapes = new Map(); // one shape for all lamps that are alike, however many ships and aircraft come and go
const material = () => (mat ??= glows(new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.uTime, uUnder: shared.uUnder, uNight: lampDark },
  vertexShader: /* glsl */ `attribute vec4 aLamp; attribute vec3 aTint, aSide; attribute float aOn; uniform float uTime, uUnder, uNight; varying vec3 vTint; varying float vNight;
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; float far = max(1.0, -p.z), on = aLamp.y > 0.0 ? smoothstep(0.0, 0.05, fract(uTime / aLamp.y + aLamp.w)) * (1.0 - smoothstep(aLamp.z, aLamp.z + 0.12, fract(uTime / aLamp.y + aLamp.w))) : 1.0;
      float px = abs(aLamp.x) * mix(0.55, aSide.z > -0.9 ? 1.4 : 1.0, uNight) * projectionMatrix[1][1] * 520.0 / far, small = min(1.0, px / 3.0);
      gl_PointSize = clamp(px, 3.0, mix(90.0, 280.0, uNight)); vNight = uNight; vec2 eye = normalize((inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xz - position.xz + 1e-4); on *= aOn * mix(1.0, smoothstep(aSide.z - 0.04, aSide.z + 0.04, dot(eye, aSide.xy)), uNight) * (aLamp.x < 0.0 ? uNight : 1.0); // some show from one side only, and those with a size below 0 after dark only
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
// shows from one side only the way it looks (x, z) and the cosine of half that angle. A size below 0 is for a lamp that shows after dark only. `own`: the lamps can fail one by one, or a part of the ship at a time
export function createLamps(list, own = false) {
  const key = JSON.stringify(list); let g = shapes.get(key);
  if (!g) {
    g = new THREE.BufferGeometry(); const c = new THREE.Color(), put = (name, n, f) => g.setAttribute(name, new THREE.Float32BufferAttribute(list.flatMap(f), n));
    put('position', 3, (l) => l[0]); put('aTint', 3, (l) => c.set(l[1]).toArray()); put('aLamp', 4, (l) => [l[2], ...(l[3] || [0, 0, 0])]); put('aSide', 3, (l) => l[4] || [0, 0, -1]); put('aOn', 1, () => [1]); shapes.set(key, g);
  }
  if (own) { const base = g; g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(base.attributes)) g.setAttribute(n, n === 'aOn' ? a.clone() : a); }
  const o = new THREE.Points(g, material()); o.renderOrder = 5.96; if (!own) return o; // before the smoke of fires (5.97), which hides them
  const on = g.attributes.aOn, keep = list.map(() => 1); let was = '';
  o.userData.keep = (f) => { list.forEach((l, i) => { keep[i] = f(l[0], i) ? 1 : 0; }); was = ''; };
  o.userData.power = (p, ends) => { const now = `${p.x.toFixed(2)}${p.y.toFixed(2)}${p.z.toFixed(2)}${p.w.toFixed(2)}`; if (now === was) return; was = now; list.forEach((l, i) => { const z = l[0][2]; on.array[i] = keep[i] * (z < ends[0] ? p.x : z < ends[1] ? p.y : z < ends[2] ? p.z : p.w); }); on.needsUpdate = true; };
  o.userData.dispose = () => g.dispose(); return o;
}

// The ends of an aircraft, from the shapes it is made of: the tips of its wings and its tail. That is where its navigation lights sit
export function tipsOf(geos, places = []) {
  const v = new THREE.Vector3(), t = { left: [9e9, 0, 0], right: [-9e9, 0, 0], tail: [0, 0, -9e9] };
  geos.forEach((g, n) => { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (places[n]) v.applyMatrix4(places[n]); if (v.x < t.left[0]) t.left = v.toArray(); if (v.x > t.right[0]) t.right = v.toArray(); if (v.z > t.tail[2]) t.tail = v.toArray(); } }); return t;
}
export function tipsOfModel(g) { g.updateMatrixWorld(true); const back = g.matrixWorld.clone().invert(), geos = [], places = []; g.traverse((o) => { if (o.isMesh && !o.material.transparent) { geos.push(o.geometry); places.push(back.clone().multiply(o.matrixWorld)); } }); return tipsOf(geos, places); }
const RED = 0xff2010, GREEN = 0x18ff50, WHITE = 0xfff2dc;
export const HELI_TIPS = { left: [-2.75, -0.45, 1], right: [2.75, -0.45, 1], tail: [0, 1.35, 10.9] }; // a helicopter has them on its body, not on the blades
export const tipLamps = (t, size = 0.75) => [[t.left, RED, -size], [t.right, GREEN, -size], [t.tail, WHITE, -size * 0.8]]; // standing on deck: small, and they do not flash
// In the air: brighter, with a red beacon above and below and a white flash at both tips
export const flyingLamps = (t, up, down, size = 1.5) => [[t.left, RED, size], [t.right, GREEN, size], [t.tail, WHITE, size * 0.55], [up, 0xff1808, size * 1.73, [1.3, 0.1, 0]], [down, 0xff1808, size * 1.73, [1.3, 0.1, 0.5]], ...[t.left, t.right].map((p) => [p, 0xe8f0ff, -Math.abs(size) * 1.8, [1.9, 0.04, 0.3]])];
