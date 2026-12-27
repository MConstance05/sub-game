// The shock wave of a deep blast, as it goes through the water: a ball of squeezed water that grows out from where the blast was. Its edge
// bends the light like a lens. It stands in the sea at its own distance, so whatever is nearer than the front hides it, and the front washes
// over things one after the other. Where the ball meets the sea floor it runs along the ground and knocks up a little dust as it goes by.
import * as THREE from 'three';
import { shared, SEEN } from './water.js';

const WIDE = 1600, DUST = 24000; // metres across the map of the ground (surveyGround in deepnuke.js), and grains and faint veils of dust in it
const GROUND = `uniform sampler2D uGround; float ground(vec2 o) { return textureLod(uGround, o / ${WIDE.toFixed(1)} + 0.5, 0.0).r; }`; // height of the floor measured from the blast

const frontMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, toneMapped: false, glslVersion: THREE.GLSL3,
  uniforms: { uAir: { value: null }, uMid: { value: new THREE.Vector3() }, uAt: { value: new THREE.Vector3() }, uR: { value: 1 }, uFoot: { value: 0 }, uRing: { value: new THREE.Vector4() }, uGround: { value: null } },
  vertexShader: 'out vec2 vN; void main() { vN = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  // uMid: the middle on the screen. uAt, uR: where it is and its size in metres. uFoot: how bright the line along the ground is. uRing: radius on the screen, width, how far it bends, how much it brightens
  fragmentShader: /* glsl */ `in vec2 vN; out vec4 outColor; uniform sampler2D uAir; uniform vec3 uMid, uAt; uniform vec4 uRing; uniform float uR, uFoot; uniform mat4 projectionMatrix; ${GROUND}
    float line(vec3 p, float t) { if (max(abs(p.x), abs(p.z)) > ${(WIDE / 2 - 20).toFixed(1)}) return 0.0; float h = (p.y - ground(p.xz)) / (5.0 + 0.012 * t); return exp(-pow(abs(h), 2.0)) * exp(-t / 420.0); }
    void main() {
      vec3 ray = normalize(transpose(mat3(viewMatrix)) * vec3(vN.x / projectionMatrix[0][0], vN.y / projectionMatrix[1][1], -1.0)), eye = cameraPosition - uAt;
      float aspect = projectionMatrix[1][1] / projectionMatrix[0][0], tc = -dot(eye, ray), q = uR * uR - dot(eye, eye) + tc * tc, s = sqrt(max(q, 0.0)), t0 = tc - s, t1 = tc + s;
      vec2 d = (vN - uMid.xy) * vec2(aspect, 1.0); float r = length(d), k = (r - uRing.x) / uRing.y, band = uRing.z > 0.0 ? exp(-pow(abs(k), 2.0)) : 0.0;
      float l0 = q > 0.0 && t0 > 2.0 ? line(eye + ray * t0, t0) : 0.0, l1 = q > 0.0 && t1 > 2.0 ? line(eye + ray * t1, t1) : 0.0, lit = max(l0, l1) * uFoot;
      if (band < 0.004 && lit < 0.004) discard;
      vec2 uv = vN * 0.5 + 0.5, o = d / max(r, 0.001) / vec2(aspect, 1.0) * k * band * uRing.z; // squeezed water bends light
      vec3 c = vec3(texture(uAir, clamp(uv + o * 0.94, 0.001, 0.999)).r, texture(uAir, clamp(uv + o, 0.001, 0.999)).g, texture(uAir, clamp(uv + o * 1.06, 0.001, 0.999)).b);
      outColor = vec4(c * (1.0 + uRing.w * band * band) + vec3(0.30, 0.52, 0.58) * lit, 1.0);
      float t = lit > 0.004 && band < 0.05 ? (l1 > l0 ? t1 : t0) - 12.0 : t0 > 0.0 ? t0 : tc; if (q <= 0.0) t = tc; // how far off the front is along this line of sight
      vec4 at = projectionMatrix * viewMatrix * vec4(cameraPosition + ray * max(t, 1.5), 1.0); gl_FragDepth = clamp(at.z / at.w * 0.5 + 0.5, 0.0, 1.0);
    }`,
});

const dustShape = () => {
  const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(DUST * 4); for (let i = 0; i < DUST; i++) { const w = Math.random() * 6.2832, r = 170 + 600 * Math.random() ** 0.8; a.set([Math.cos(w) * r, Math.sin(w) * r, Math.random(), Math.random()], i * 4); }
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = DUST; return g;
};
const dustMaterial = (side) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, glslVersion: THREE.GLSL3, uniforms: { ...shared, uAt: { value: new THREE.Vector3() }, uGone: { value: new THREE.Vector2() }, uSpeed: { value: 1 }, uForce: { value: 1 }, uGround: { value: null } },
  vertexShader: /* glsl */ `in vec4 aA; uniform vec3 uAt; const float SIDE = ${side.toFixed(1)}; /* -1: what lies behind the blast, 1: what lies before it */ uniform vec2 uGone; uniform float uSpeed, uForce; out vec2 vQ; out vec4 vC; out vec3 vWater; ${GROUND} ${SEEN}
    // uGone: how far the first front has gone and the second, in metres
    void main() {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vQ = position.xy; vC = vec4(0.0); vWater = vec3(1.0); float y = ground(aA.xy), far = length(vec3(aA.x, y, aA.y)), a = (uGone.x - far) / uSpeed, b = (uGone.y - far) / uSpeed; if (a <= 0.0 || y + uAt.y > -4.0) return;
      float strong = uForce * exp(-max(far - 200.0, 0.0) / (210.0 * uForce)) * (0.55 + 0.9 * aA.z), up = 1.0 - exp(-a / 0.9), again = b > 0.0 ? 0.45 * (1.0 - exp(-b / 0.9)) : 0.0; // it weakens faster than the wave itself
      float see = strong * max(smoothstep(0.0, 0.10, a) * (1.0 - smoothstep(1.2, 5.0 + 2.0 * aA.w, a)), b > 0.0 ? 0.5 * smoothstep(0.0, 0.10, b) * (1.0 - smoothstep(1.0, 4.5 + 2.0 * aA.w, b)) : 0.0); if (see < 0.01 || dot(aA.xy, cameraPosition.xz - uAt.xz) * SIDE < 0.0) return; see *= 1.0 + 1.3 * exp(-a / 0.3); // thickest right behind the front
      vec2 way = aA.xy / length(aA.xy); vec3 p = vec3(aA.x, y, aA.y) + vec3(way.x, 0.0, way.y) * strong * 16.0 * (up + again); p.y = ground(p.xz) + (aA.w > 0.62 ? 1.0 + strong * 3.0 * (up + again) : 0.3 + strong * (1.0 + 17.0 * aA.w * aA.w * 2.6) * (up + again) * exp(-a / 6.0));
      vec3 w = uAt + p; vec4 c = viewMatrix * vec4(w, 1.0); if (c.z > -3.0) return; float lit = seen(w); vWater = exp(c.z * vec3(0.0030, 0.0009, 0.0007)); see *= exp(c.z * 0.0011); bool veil = aA.w > 0.62; // most are grains, the rest wide thin veils that melt into one another
      float size = veil ? (9.0 + 9.0 * aA.z) * (0.55 + 0.55 * up + 0.05 * a) : max((0.22 + 0.5 * aA.z * aA.z) * (1.0 + 0.1 * a), -c.z * 0.0013);
      c.xy += position.xy * (veil ? vec2(1.3, 0.55) : vec2(1.0)) * size; gl_Position = projectionMatrix * c; { vec4 q = projectionMatrix * vec4(c.xy, min(c.z + size * 0.8, -1.0), 1.0); gl_Position.z = q.z / q.w * gl_Position.w; } // a little nearer than it is, so that the ground does not cut it in a line
      vC = vec4(veil ? aA.zw * 7.0 + a * 0.02 : vec2(-9.0), lit * smoothstep(3.0, 14.0, -c.z), see * min(1.0, lit * 1.8) * (veil ? 0.46 * smoothstep(8.0, 45.0, -c.z) : 0.95 * smoothstep(3.0, 14.0, -c.z))); }`,
  fragmentShader: /* glsl */ `in vec2 vQ; in vec4 vC; in vec3 vWater; out vec4 outColor; uniform sampler2D uNoise;
    void main() { float r = length(vQ); if (vC.x < -5.0) { outColor = vec4(vec3(0.40, 0.38, 0.33) * vWater * vC.z, smoothstep(1.0, 0.4, r) * vC.w); return; } float n = texture(uNoise, vQ * 0.17 + vC.xy).r * 0.65 + texture(uNoise, vQ * 0.45 + vC.yx).r * 0.35, a = pow(max(1.0 - r, 0.0), 1.3) * smoothstep(0.2, 0.75, n) * vC.w; if (a < 0.004) discard;
      outColor = vec4(mix(vec3(0.24, 0.23, 0.20), vec3(0.50, 0.47, 0.40), smoothstep(0.35, 0.70, n + vQ.y * 0.10)) * vWater * vC.z, a); }`,
});

// `once` shares one set of puffs between all blasts, `grab` gives the picture as it is so far
export function createFront(square, once, grab) {
  const front = Array.from({ length: 3 }, () => { const o = new THREE.Mesh(square, frontMaterial()); o.frustumCulled = false; o.renderOrder = 7.5; o.visible = false; o.onBeforeRender = (renderer) => { o.material.uniforms.uAir.value = grab(renderer); }; return o; });
  const dust = [-1, 1].map((side) => { const o = new THREE.Mesh(once('dust', dustShape), dustMaterial(side)); o.frustumCulled = false; o.renderOrder = side < 0 ? 5.02 : 5.62; o.visible = false; return o; }), v = new THREE.Vector3(), eye = new THREE.Vector3();
  return {
    all: [...front, ...dust],
    // size: how big the blast was, 1 for a deep SLBM. at: where the blast was. up: metres above that the light seems to come from. waves: [metres gone, strength, whether it began at the surface] for the blast, the collapse and the plume striking the surface
    update(camera, under, at, up, ground, waves, speed, size = 1) {
      camera.updateMatrixWorld(); const f = 1 / Math.tan((camera.fov * Math.PI) / 360);
      waves.forEach(([r, k, top], i) => {
        const o = front[i], u = o.material.uniforms, mid = u.uAt.value.copy(at); mid.y = top ? 0 : at.y + up; const dist = camera.position.distanceTo(mid); o.visible = false; if (!under || r < 14 || r > dist + 900) return;
        v.copy(mid).project(camera); const ahead = v.z < 1, ring = r < dist * 0.985 ? (f * r) / Math.sqrt(dist * dist - r * r) : 99; u.uR.value = r; u.uMid.value.copy(v); u.uGround.value = ground.value; u.uFoot.value = top ? 0 : 0.55 * k * Math.exp(-r / 330);
        if (ahead && ring <= 4) u.uRing.value.set(ring, 0.025 + 0.03 * ring, 0.05 * k * Math.min(1, 160 / r + 0.25), (i ? 0.05 : 0.22) * Math.min(1, 120 / r)); else u.uRing.value.set(99, 1, 0, 0);
        o.visible = u.uRing.value.z > 0 || (u.uFoot.value > 0.01 && r < 1100);
      });
      const [a, b] = waves, on = under && a[0] > 150 && b[0] < 7 * speed && eye.copy(camera.position).setY(at.y).distanceTo(at) < 1700; for (const o of dust) { o.visible = on; if (!on) continue; const u = o.material.uniforms; u.uAt.value.copy(at); u.uGone.value.set(a[0], b[0]); u.uSpeed.value = speed; u.uForce.value = size; u.uGround.value = ground.value; }
    },
  };
}
