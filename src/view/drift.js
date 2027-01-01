// What floats in the water: specks and flakes that sink slowly down from the light, thick near the surface, thin in the middle depths and thick again over
// the bottom, with clearer and cloudier places; and the silt that boats, blasts and the current stir up from the sea floor
import * as THREE from 'three';
import { shared, SEEN, MURK } from './water.js';
import { SHADE_GLSL } from './nearshader.js';
import { FIELD_GLSL } from './sealightshader.js';
import { GROUND_GLSL } from './groundshader.js';
import { KEELS, STIR_GLSL } from './driftshader.js';

const CURRENT = [0.55, 0.32]; // metres a second, over the bottom
const MANY = { high: 18000, medium: 10000, low: 4000 };

export function createSnow() {
  const n = MANY.high, box = 76, pos = new Float32Array(n * 3), kind = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) pos[i * 3 + k] = Math.random() * box; kind[i * 2] = Math.random(); kind[i * 2 + 1] = Math.random(); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aKind', new THREE.BufferAttribute(kind, 2));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...shared, uBox: { value: box } },
    vertexShader: /* glsl */ `
      attribute vec2 aKind; uniform float uTime, uBox, uScale, uLight; uniform sampler2D uNoise; varying float vA, vS; varying vec3 vC; ${SEEN} ${GROUND_GLSL} ${FIELD_GLSL} ${STIR_GLSL}
      void main() {
        float flake = step(0.88, aKind.x), s = aKind.y, t = uTime; vS = s; vA = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0;
        vec3 p = position + vec3(sin(t * 0.17 + position.y * 0.3) * 1.1 + t * 0.22, -t * (0.05 + 0.22 * flake * (0.5 + s)), cos(t * 0.13 + position.x * 0.3) * 1.1 + t * 0.13);
        vec3 w = mod(p - cameraPosition, uBox) - uBox * 0.5 + cameraPosition; if (w.y > -0.6) return;
        float over = uGroundAt.w > 0.5 ? w.y - groundFlat(w.xz) : 99.0; if (over < 0.1) return; float low = exp(-over / 9.0);
        // How many there are: the rest of them is left out
        float d = -w.y, clear = textureLod(uNoise, w.xz / 310.0 + vec2(w.y / 190.0, t * 0.0008), 2.0).r, much = mix(0.26, 1.0, exp(-d / 38.0)) + 0.10 * smoothstep(110.0, 170.0, d); much *= mix(0.35, 1.5, smoothstep(0.32, 0.68, clear)); much = max(much, low * 1.1);
        float tumbled; w = stirred(w, s, tumbled); if (fract(aKind.x * 57.31 + s * 13.7) > much + tumbled * 0.5) return;
        w += (vec3(sin(t * 0.9 + s * 40.0 + w.z * 0.2), 0.4 * sin(t * 1.3 + s * 77.0), cos(t * 0.8 + s * 60.0 + w.x * 0.2)) * low * 0.7);
        float away = distance(w, cameraPosition), size = mix(0.020 + 0.030 * s * s, 0.04 + 0.10 * s * s * s, flake), px = size * uScale / away, shown = clamp(px, 1.6, 12.0);
        float lit = uLight * exp(-max(d + uEye.y, 0.0) / 60.0); vec2 e = abs(cameIn(w, d) - uWideAt[0].xy) / uWideAt[0].z; float sun = uNet > 0.0 && max(e.x, e.y) < 0.45 ? netWide(cameIn(w, d), d, vec2(0.6, 0.0), vec2(0.0, 0.6)) : 1.0; sun = mix(1.0, sun, uNet);
        vA = seen(w) * min(1.0, pow(px / shown, 1.35)) * smoothstep(uBox * 0.5, uBox * 0.30, away) * smoothstep(1.2, 4.0, away) * mix(0.85, 1.0, flake) * (0.8 + 0.4 * s);
        vec3 dye = exp(-uAbsorb * d); vC = mix(vec3(0.80, 0.95, 0.90), vec3(0.72, 0.66, 0.50), max(low, tumbled * 0.3)) * dye * (0.12 + lit * (0.45 + 0.75 * min(sun, 3.2)) + 1.6 * lamp(w) + 0.9 * uFlare.w * exp(-dot(w - uFlare.xyz, w - uFlare.xyz) / (uReach * uReach)));
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); gl_PointSize = shown;
      }`,
    // A flake is a loose tuft, not a ball
    fragmentShader: 'varying float vA, vS; varying vec3 vC; uniform sampler2D uNoise; void main() { vec2 q = gl_PointCoord - 0.5; float t = vS * 6.283; q = vec2(q.x * cos(t) - q.y * sin(t), (q.x * sin(t) + q.y * cos(t)) * (1.0 + 0.9 * fract(vS * 9.0))); float d = length(q) + (textureLod(uNoise, gl_PointCoord * 0.09 + vS * 17.0, 0.0).r - 0.5) * 0.5; gl_FragColor = vec4(vC, vA * smoothstep(0.5, 0.12, d)); }',
  });
  const m = new THREE.Points(geo, mat); m.frustumCulled = false; m.renderOrder = 8;
  m.userData.quality = (q) => geo.setDrawRange(0, MANY[q] ?? n);
  return m;
}

const MOST = 340;
export function createDrift(scene, terrain) {
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const attr = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * size), size); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; }, from = attr('aFrom', 3), way = attr('aWay', 3), info = attr('aInfo', 4), much = attr('aMuch', 2);
  for (let i = 0; i < MOST; i++) info.setXYZW(i, -1e6, 1, 1, 0); geo.instanceCount = MOST;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: shared,
    vertexShader: /* glsl */ `attribute vec3 aFrom, aWay; attribute vec4 aInfo; attribute vec2 aMuch; // born, life, size, seed | how thick, how much it grows
      uniform float uTime; varying vec3 vW; varying vec2 vQ; varying float vA, vS, vAge; ${GROUND_GLSL}
      void main() {
        float age = uTime - aInfo.x, t = age / aInfo.y; vA = 0.0; if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vS = aInfo.w; vAge = age;
        vec3 c = aFrom + aWay * (1.0 - exp(-0.55 * age)) / 0.55; c.xz += vec2(${CURRENT.join(', ')}) * age; c.y = max(c.y - max(0.0, age - 5.0) * 0.05, groundFlat(c.xz) + 0.4); float size = aInfo.z * (1.0 + aMuch.y * (1.0 - exp(-age * 0.28)));
        vA = aMuch.x * smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.35, 1.0, t)) / (1.0 + aMuch.y * 0.28 * (1.0 - exp(-age * 0.28)));
        vec4 v = viewMatrix * vec4(c, 1.0); vA *= smoothstep(2.0, 14.0 + size, -v.z); float a = vS * 6.283 + age * (fract(vS * 7.0) - 0.5) * 0.12; vQ = position.xy; vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy; q.y *= 0.72; v.xy += q * size; vW = (inverse(viewMatrix) * v).xyz; gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: /* glsl */ `varying vec3 vW; varying vec2 vQ; varying float vA, vS, vAge; uniform float uTime, uLight; uniform vec3 uSun, uFog; uniform sampler2D uNoise; ${MURK} ${GROUND_GLSL} ${SHADE_GLSL} ${FIELD_GLSL}
      void main() {
        float d = length(vQ); if (d > 1.0 || vA < 0.002) discard; vec2 q = vQ * (0.20 + 0.10 * fract(vS * 5.0)) + vS * vec2(7.1, 3.7); vec2 roll = (texture2D(uNoise, q * 0.6 + vAge * 0.004).rg - 0.5) * 0.16;
        float n = texture2D(uNoise, q + roll).r * 0.62 + texture2D(uNoise, q * 2.7 - roll + vAge * 0.006).r * 0.38, a = smoothstep(0.36, 0.66, n + (1.0 - d) * 0.40 - 0.16) * smoothstep(1.0, 0.40, d), n2 = texture2D(uNoise, q + roll + vec2(0.012, 0.03)).r * 0.62 + texture2D(uNoise, q * 2.7 - roll + vAge * 0.006 + vec2(0.03, 0.08)).r * 0.38, shape = clamp(0.5 + (n - n2) * 5.0 + vQ.y * 0.35, 0.0, 1.0); // lighter where it swells towards the light
        a *= smoothstep(-0.2, 2.2, vW.y - groundFlat(vW.xz)) * vA; if (a < 0.003) discard;
        float deep = max(-vW.y, 0.0), sun = sunShade(vW, vec3(0.0)), lit = uLight * exp(-max(deep + uEye.y, 0.0) / 80.0); vec3 dye = exp(-uAbsorb * deep * 0.8);
        vec3 c = vec3(0.66, 0.66, 0.54) * mix(dye, vec3(dye.g), 0.05) * (0.03 + lit * (0.30 + 0.50 * mix(1.0, sun, uNet)) * mix(0.30, 1.35, shape) + 1.5 * lamp(vW));
        gl_FragColor = vec4(murk(pow(c, vec3(0.4545)) * 1.05, vW, uFog), a);
      }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 7; mesh.visible = false; scene.add(mesh);
  const R = Math.random, j = (s) => (R() - 0.5) * 2 * s; let at = 0, share = 1, last = -1e6; const owed = new Map(), boats = [];
  function puff(x, y, z, vx, vy, vz, size, life, thick, grow) {
    const now = shared.uTime.value; from.setXYZ(at, x, y, z); way.setXYZ(at, vx, vy, vz); info.setXYZW(at, now, life, size, R()); much.setXY(at, thick, grow); at = (at + 1) % MOST; last = Math.max(last, now + life); for (const a of [from, way, info, much]) a.needsUpdate = true;
  }
  const every = (key, rate, dt, fn) => { let k = (owed.get(key) ?? R()) + rate * dt * share; while (k >= 1) { k--; fn(); } owed.set(key, k); };
  return {
    mesh, puff,
    clear() { for (let i = 0; i < MOST; i++) info.setX(i, -1e6); info.needsUpdate = true; last = -1e6; owed.clear(); boats.length = 0; },
    // A boat that is drawn in this frame. It pushes the water aside and washes silt off the floor when it runs low over it, the more the faster
    boat(key, o, speed, dt) {
      const e = shared.uEye.value, p = o.position, away = Math.hypot(p.x - e.x, p.y - e.y, p.z - e.z), plain = Math.exp(-((away / shared.uSee.value) ** 3)); if (!o.visible || plain < 0.02) return;
      const m = o.matrixWorld.elements; o.updateWorldMatrix(true, false); const ax = -m[8], ay = -m[9], az = -m[10]; boats.push([away, p.x, p.y, p.z, plain, ax, ay, az, Math.abs(speed)]); if (!shared.uUnder.value || away > 260) return;
      const v = Math.min(1, Math.abs(speed) / 9), place = (d, side) => { const x = p.x + ax * d - az * side, z = p.z + az * d + ax * side; return [x, terrain.heightAt(x, z), z]; };
      const near = (d) => Math.max(0, 1 - (p.y + ay * d - 6 - place(d, 0)[1]) / 26), wash = near(-60) * v; if (wash > 0.03) every(key, 15 * wash, dt, () => { const d = -60 - R() * 26, [x, y, z] = place(d, j(3 + wash * 7)); puff(x, y + 0.6, z, -ax * 5 * v + j(1.6), 0.6 + R() * 3.2 * wash, -az * 5 * v + j(1.6), 2.6 + R() * 2.8, 13 + R() * 10, 0.62 * (0.35 + 0.65 * wash), 2.4); });
      const under = near(0) ** 2 * v; if (under > 0.12) every(key + 'k', 9 * under, dt, () => { const s = R() < 0.5 ? 1 : -1, [x, y, z] = place(40 - R() * 85, s * (4 + R() * 4)); puff(x, y + 0.4, z, -az * s * 2.2, 0.2 + R() * 0.7, ax * s * 2.2, 1.6 + R() * 2, 10 + R() * 8, 0.42 * under, 2.4); });
    },
    // A blast, or something heavy that comes down on the bottom
    burst(x, y, z, size = 1) {
      const floor = terrain.heightAt(x, z), k = Math.max(0, 1 - (y - floor) / (34 * size)); if (k < 0.08 || floor > -4 || !shared.uUnder.value) return;
      for (let i = Math.round(46 * k * share * Math.min(1.6, size)); i > 0; i--) { const a = R() * 6.283, r = R() * 9 * size, s = (5 + R() * 9) * k * Math.sqrt(size), X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; puff(X, terrain.heightAt(X, Z) + 0.6, Z, Math.cos(a) * s, 1.5 + R() ** 2 * 9 * k, Math.sin(a) * s, (2.6 + R() * 3.4) * size ** 0.4, 15 + R() * 12, 0.8 * k, 2.4); }
    },
    update(dt, under, quality) {
      share = { low: 0.35, medium: 0.7, high: 1 }[quality] ?? 0.7; boats.sort((a, b) => a[0] - b[0]); const { uKeels: { value: K }, uKeelWay: { value: W }, uEye: { value: e } } = shared;
      for (let i = 0; i < KEELS; i++) { const b = boats[i]; if (b) { K[i].set(b[1], b[2], b[3], b[4]); W[i].set(b[5], b[6], b[7], b[8]); } else K[i].w = 0; } boats.length = 0;
      if (under && dt > 0 && terrain.heightAt(e.x, e.z) > e.y - 75) every('current', 1.6, dt, () => { const a = R() * 6.283, r = 15 + R() * 95, x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r, y = terrain.heightAt(x, z); if (y < -9) puff(x, y + 0.8, z, j(0.6), 0.1, j(0.6), 4 + R() * 4, 12 + R() * 8, 0.13, 1.4); }); // the current lifts a little of it all the time
      mesh.visible = under && shared.uTime.value < last;
    },
  };
}
