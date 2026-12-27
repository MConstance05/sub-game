// The fire of a jet's missile or a hypersonic on its way up to the orbital ship, as it is seen from the sea and from the jet: a hot point with a short golden tail, where the
// haze hides its flame and its smoke (plumes.js). From close by it is not there. One draw for all of them, from the places they have been in the last moments.
import * as THREE from 'three';
import { shared } from './water.js';

const MANY = 5, KEEP = 14, EVERY = 0.07; // missiles at once, places to a tail, and seconds between them
export function createRise(scene) {
  const at = [], idx = []; for (let j = 0; j < KEEP; j++) at.push(-1, j, 0, 1, j, 0); for (let j = 0; j < KEEP - 1; j++) idx.push(j * 2, j * 2 + 1, j * 2 + 3, j * 2, j * 2 + 3, j * 2 + 2);
  const n = KEEP * 2; at.push(-1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); // the tail, and a square for the point
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx); g.setAttribute('which', new THREE.InstancedBufferAttribute(Float32Array.from({ length: MANY }, (_, i) => i), 1)); g.instanceCount = MANY;
  const way = Array.from({ length: MANY * KEEP }, () => new THREE.Vector3()), power = new Float32Array(MANY), slots = Array.from({ length: MANY }, () => ({ id: null, t: 0, k: 0 }));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uWay: { value: way }, uPower: { value: power }, uPx: shared.uScale, uUnder: shared.uUnder, uTime: shared.uTime },
    vertexShader: /* glsl */ `attribute float which; uniform vec3 uWay[${MANY * KEEP}]; uniform float uPower[${MANY}], uPx, uTime; varying vec3 vQ; varying float vK;
      void main() { int s = int(which + 0.5) * ${KEEP}; float k = uPower[int(which + 0.5)]; vec3 head = uWay[s]; float gone = smoothstep(200.0, 800.0, distance(head, cameraPosition)) * k; vK = gone; vec3 p;
        if (position.z > 0.5) { vec3 v = normalize(head - cameraPosition), a = normalize(cross(v, vec3(0.0, 1.0, 0.02))), b = cross(a, v); float far = distance(head, cameraPosition), size = max(15.0, far / uPx * 9.0) * (0.9 + 0.1 * sin(uTime * 61.0 + which)); vQ = vec3(position.xy, 1.0); p = head + (a * position.x + b * position.y) * size * step(0.004, gone); }
        else { int j = int(position.y + 0.5), m = min(j + 1, ${KEEP - 1}); vec3 c = uWay[s + j], d = uWay[s + m] - uWay[s + max(j - 1, 0)], e = c - cameraPosition; float back = position.y / ${(KEEP - 1).toFixed(1)}, w = max(1.6 + 3.4 * back, length(e) / uPx * 1.5) * step(0.004, gone) * step(0.01, dot(d, d)); vQ = vec3(position.x, back, 0.0); p = c + normalize(cross(d + vec3(1e-4, 2e-4, 0.0), e)) * position.x * w; }
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec3 vQ; varying float vK; uniform float uUnder; void main() { if (uUnder > 0.5) discard; if (vQ.z > 0.5) { float r = length(vQ.xy); if (r > 1.0) discard; gl_FragColor = vec4((vec3(1.0, 0.92, 0.74) * 0.022 / (r * r + 0.014) + vec3(1.0, 0.45, 0.12) * 0.22 * exp(-r * 3.0)) * (1.0 - smoothstep(0.35, 1.0, r)) * vK, 1.0); return; }
      float k = exp(-vQ.x * vQ.x * 3.2) * pow(1.0 - vQ.y, 1.7); gl_FragColor = vec4(mix(vec3(0.85, 0.27, 0.06), vec3(1.0, 0.80, 0.50), exp(-vQ.y * 6.0)) * k * vK * 1.1, 1.0); }` }));
  mesh.frustumCulled = false; mesh.renderOrder = 8.37; mesh.visible = false; scene.add(mesh);
  return {
    mesh,
    // list: those of the jets' missiles that go for the ship. The tail of one that is gone fades
    set(list, dt) {
      let on = false;
      for (const m of list ?? []) if (!slots.some((q) => q.id === m.i)) { const i = slots.findIndex((q) => q.id === null); if (i < 0) break; Object.assign(slots[i], { id: m.i, t: 0, k: 0 }); for (let j = 0; j < KEEP; j++) way[i * KEEP + j].set(m.x, m.y, m.z); }
      slots.forEach((q, i) => {
        if (q.id === null) return; const m = list?.find((o) => o.i === q.id), f = i * KEEP; q.t += dt; q.k = m ? Math.min(1, q.k + (m.c ? 0 : dt / 0.25)) : q.k - dt / 0.3; power[i] = Math.max(0, q.k); if (!m && q.k <= 0) { q.id = null; return; } on = true;
        while (q.t >= EVERY) { q.t -= EVERY; for (let j = KEEP - 1; j > 0; j--) way[f + j].copy(way[f + j - 1]); } if (m) way[f].set(m.x, m.y, m.z);
      }); mesh.visible = on;
    },
    clear() { for (const q of slots) q.id = null; power.fill(0); mesh.visible = false; },
  };
}
