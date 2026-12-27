// Where the orbital ship will search next, for those with a radar plane: dashed amber lines on the sea where its sheets of light will come down, and a faint
// copy of them that runs ahead over the water and shows the way they will go. It is a mark for the player, and unlike the light itself it is flat and warm.
import * as THREE from 'three';
import { shared, SURFACE_GLSL } from './water.js';
import { sheetsAt, passTime } from '../sim/orbital.js';

const MOST = 14, STEPS = 120, LOOP = 3.4; // lines at once, pieces to a line, and seconds the copy takes
export function createAhead(scene) {
  const at = [], idx = []; for (const up of [0, 1]) for (let i = 0; i <= STEPS; i++) for (const side of [-1, 1]) at.push(i / STEPS, side, up); for (const k of [0, (STEPS + 1) * 2]) for (let i = 0; i < STEPS; i++) { const n = k + i * 2; idx.push(n, n + 1, n + 3, n, n + 3, n + 2); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx); g.instanceCount = 0; g.setAttribute('which', new THREE.InstancedBufferAttribute(Float32Array.from({ length: MOST }, (_, i) => i), 1));
  const lines = Array.from({ length: MOST }, () => new THREE.Vector4()), power = Array.from({ length: MOST }, () => new THREE.Vector2()); // power: how bright, and 1 for the dashed ones
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...shared, uLines: { value: lines }, uPower: { value: power } },
    vertexShader: /* glsl */ `attribute float which; uniform vec4 uLines[${MOST}]; uniform vec2 uPower[${MOST}]; uniform float uScale; varying vec3 vQ, vK; varying float vFar; ${SURFACE_GLSL}
      void main() { int i = int(which); vec4 l = uLines[i]; vec2 way = l.zw - l.xy; float len = max(length(way), 1.0); way /= len; vec2 p = mix(l.xy, l.zw, position.x); vec3 w = surface(p, 1.0 - smoothstep(500.0, 2600.0, distance(p, cameraPosition.xz))); float far = distance(w, cameraPosition), wide = max(1.6, far / uScale * 1.5);
        if (position.z < 0.5) { w.xz += vec2(-way.y, way.x) * position.y * wide; w.y += 0.45 + far * 0.0012; } else w.y += (position.y * 0.5 + 0.5) * max(7.0, far / uScale * 5.0); // lying on the water, and a low fence that can be seen from close to it
        vQ = vec3(position.x * len, position.yz); vK = vec3(uPower[i], len); vFar = far; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec3 vQ, vK; varying float vFar; uniform float uUnder, uSee; void main() { float dash = 15.0 + min(vFar, 2400.0) * 0.016, n = max(1.0, floor(vK.z / dash)), f = abs(fract(vQ.x / vK.z * n) - 0.5) * 2.0, soft = fwidth(vQ.x / vK.z * n) * 2.0, on = mix(1.0, 1.0 - smoothstep(0.56 - soft, 0.56 + soft, f), vK.y), ends = smoothstep(0.0, 6.0, min(vQ.x, vK.z - vQ.x));
        float k = vQ.z < 0.5 ? exp(-vQ.y * vQ.y * 2.6) : 0.30 * pow(0.5 - vQ.y * 0.5, 2.2) * smoothstep(8.0, 70.0, vFar); k *= on * ends * vK.x * (uUnder > 0.5 ? 0.7 * exp(-pow(vFar / (uSee * 1.2), 1.5)) : exp(-vFar / 5200.0)); if (k < 0.003) discard; gl_FragColor = vec4(vec3(1.0, 0.66, 0.27) * k, 1.0); }` }));
  mesh.frustumCulled = false; mesh.renderOrder = 8.07; mesh.visible = false; scene.add(mesh); let shown = 0, had = null;
  return {
    mesh,
    set(next, now, dt) { // next: the pass that is to come as in a snapshot, or null
      if (next && (had?.n !== next.n)) shown = 0; if (next) had = next; else if (shown < 0.01) had = null; shown += ((next ? 1 : 0) - shown) * (1 - Math.exp(-dt / (next ? 0.35 : 0.2))); mesh.visible = !!had && shown > 0.01; if (!mesh.visible) return;
      const T = passTime(had.k), p = { ...had, at: 0 }, k = (now / LOOP) % 1, left = had.at ? had.at - now : 99, beat = left < 3 ? 0.75 + 0.25 * Math.cos(left * Math.PI * 4) : 1; let n = 0;
      for (const [list, b, dashed] of [[sheetsAt(p, 0), 1.25 * beat, 1], [sheetsAt(p, k * T), 0.55 * Math.min(1, k * 8) * (1 - k) ** 0.8, 0]]) for (const q of list) if (n < MOST) { lines[n].set(...q); power[n++].set(b * shown, dashed); }
      g.instanceCount = n;
    },
    clear() { shown = 0; had = null; mesh.visible = false; },
  };
}
