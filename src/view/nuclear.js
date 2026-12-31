// The cloud of a nuclear blast. It is worked out in the shader as a real volume: a rolling ring under a dome, on
// a stem of steam and water, lit by the sun from one side and by its own heat from within. It is one square that
// always faces the camera, so it costs nothing when there is no blast. There can be any number of them. When the fire is out the smoke
// stands over the sea for minutes, drifts with the wind and slowly comes apart.
import * as THREE from 'three';
import { SUN, shared, HIGH_AIR, SWELL_GLSL, AFLOAT_GLSL, seaUniforms } from './water.js';
import { coarse, coarseness, crowded } from './coarse.js';
import { seenPast } from './insight.js';
import { ICBM } from '../sim/constants.js';

const W = ICBM.shock, LAST = ICBM.cloud, WIND = [5.2, 2.0]; // seconds until the last of it has blown away; metres a second that it drifts, the way the waves run
export const soft = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

// Billows in three dimensions that repeat without a seam: round lumps, large to small, as in a cauliflower
let lumps = null;
export function billows() {
  if (lumps) return lumps;
  const N = 48, out = new Uint8Array(N ** 3); let seed = 41; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const sum = new Float32Array(N ** 3);
  for (const [cells, amp] of [[4, 0.62], [8, 0.38]]) {
    const at = Float32Array.from({ length: cells ** 3 * 3 }, rnd), size = N / cells;
    for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      const cx = Math.floor(x / size), cy = Math.floor(y / size), cz = Math.floor(z / size), fx = x / size - cx, fy = y / size - cy, fz = z / size - cz; let near = 9;
      for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let l = -1; l < 2; l++) {
        const c = (((cz + k + cells) % cells) * cells + ((cy + j + cells) % cells)) * cells + ((cx + l + cells) % cells), a = l + at[c * 3] - fx, b = j + at[c * 3 + 1] - fy, d = k + at[c * 3 + 2] - fz, q = a * a + b * b + d * d;
        if (q < near) near = q;
      }
      sum[i] += amp * Math.max(0, 1 - near * 1.15); // round on top, with sharp creases between
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.min(255, Math.max(0, sum[i] * 262));
  const t = new THREE.Data3DTexture(out, N, N, N);
  t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return (lumps = t);
}

function cloudMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, glslVersion: THREE.GLSL3,
    uniforms: { uSun: { value: SUN }, uFog: shared.uFog, uAir: shared.uAir, uFogDensity: shared.uFogDensity, ...seaUniforms, uTint: { value: new THREE.Color(1, 1, 1) }, uLumps: { value: billows() }, uAt: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector4(1, 1, 1, 1) }, uStem: { value: new THREE.Vector3(1, 1, 0) }, uHeat: { value: new THREE.Vector4() }, uGone: { value: 0 }, uBound: { value: new THREE.Vector2(1, 1) }, uAge: { value: 0 }, uFoot: { value: 0 }, uCut: { value: -1e4 }, uSteps: { value: 44 } },
    vertexShader: /* glsl */ `
      uniform vec3 uAt; uniform vec2 uBound; uniform float uFoot; out vec3 vRay;
      void main() {
        vec3 c = (viewMatrix * vec4(uAt + vec3(0.0, (uBound.y + uFoot) * 0.5, 0.0), 1.0)).xyz; float r = length(vec2(uBound.x, (uBound.y - uFoot) * 0.5)) * 1.12, near = max(-c.z, 0.0);
        vec3 v = length(c) < r * 1.35 ? vec3(position.xy * 4.0, -2.0) : vec3(c.xy + position.xy * r * 1.45, c.z);
        vRay = transpose(mat3(viewMatrix)) * v;
        gl_Position = projectionMatrix * vec4(v, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler3D;
      uniform sampler3D uLumps; uniform vec3 uSun, uAt, uStem, uFog, uTint, uAir; uniform vec4 uSize, uHeat; uniform vec2 uBound; uniform float uGone, uAge, uFoot, uCut, uFogDensity, uSteps; uniform mat4 projectionMatrix; in vec3 vRay; out vec4 outColor; ${HIGH_AIR} ${SWELL_GLSL} ${AFLOAT_GLSL}
      void place(vec3 w) { vec4 c = projectionMatrix * viewMatrix * vec4(w, 1.0); gl_FragDepth = clamp(c.z / c.w * 0.5 + 0.5, 0.0, 1.0); }
      // uSize: height of the ring, its radius, its thickness, how far it has rolled. uStem: width, height it has reached, how far it has risen. uFoot: where the
      // stem ends, measured from where it went off. After a blast on a hill the smoke rolls down to the sea.
      // x: how thick the cloud is here. y: how near the hot heart of the ring. z: about how far it is to the cloud. w: from the creases (0) to the tops of the billows (1)
      vec4 cloud(vec3 p, bool fine) {
        float r = length(p.xz); vec2 dir = p.xz / max(r, 0.01), t = vec2(r - uSize.y, (p.y - uSize.x) * 1.12);
        float away = length(t), turn = uSize.w * (1.0 - smoothstep(0.3, 1.0, away / uSize.y)), c = cos(turn), s = sin(turn);
        vec2 q = mat2(c, -s, s, c) * t; // the ring rolls: up through the middle, out over the top and down the outside
        vec3 at = vec3(dir * (uSize.y + q.x), q.y).xzy / uSize.z;
        float ring = away - uSize.z, dome = (length(vec3(p.x, (p.y - uSize.x - uSize.z * 0.1) * 1.55, p.z)) - uSize.y - uSize.z * 0.62) * 0.8;
        float cap = min(ring, dome), up = clamp(p.y / max(uSize.x, 1.0), 0.0, 1.0);
        float wide = uStem.x * (1.0 + 1.5 * exp(-max(p.y - uFoot, 0.0) / (uStem.x * 1.3)) + 0.55 * smoothstep(0.6, 1.0, up)) , stem = max(r - wide, max(p.y - uStem.y, uFoot - p.y));
        float k = smoothstep(-0.5, 0.5, (stem - cap) / (uSize.z * 0.5)); // 1 in the cap, 0 in the stem
        vec3 low = vec3(p.x, p.y - uStem.z, p.z) / (uStem.x * 2.2);
        float n = mix(texture(uLumps, low * 0.55).r, texture(uLumps, at * 0.42).r, k);
        if (fine) n = n * 0.72 + 0.28 * mix(texture(uLumps, low * 1.7 + 0.3).r, texture(uLumps, at * 1.3 + 0.2).r, k) + 0.1 * (mix(texture(uLumps, low * 4.6).r, texture(uLumps, at * 3.7).r, k) - 0.5);
        float size = mix(uStem.x, uSize.z, k), d = mix(stem, cap, k) - (n - 0.6) * size * 1.7 + uGone * size * 1.3 + (1.0 - k) * size * 2.6 * (1.0 - smoothstep(uCut, uCut + 420.0, p.y)); // the stem comes apart from below
        return vec4(clamp(-d / (size * 0.16), 0.0, 1.0), clamp(-cap / uSize.z + (n - 0.4) * 1.1, 0.0, 1.0) * k + 0.4 * (1.0 - k) * clamp(-stem / uStem.x, 0.0, 1.0), d, smoothstep(0.4, 0.95, n));
      }
      vec3 hot(float h) { return mix(mix(vec3(0.5, 0.07, 0.01), vec3(1.0, 0.36, 0.07), smoothstep(0.05, 0.4, h)), vec3(1.0, 0.93, 0.76), smoothstep(0.4, 1.0, h)); }
      void main() {
        vec3 ray = normalize(vRay), eye = cameraPosition - uAt, lo = vec3(-uBound.x, max(uFoot - 40.0, min(uCut, uSize.x - uSize.z * 2.2)), -uBound.x), hi = vec3(uBound.x, uBound.y, uBound.x);
        vec3 a = (lo - eye) / ray, b = (hi - eye) / ray, n = min(a, b), f = max(a, b);
        float from = max(max(n.x, n.y), max(n.z, 0.0)), to = min(f.x, min(f.y, f.z)); if (to <= from) discard;
        float least = uSize.z * 2.6 / uSteps, ds = least, t = from + ds * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), left = 1.0, far = 0.0, front = -1.0;
        vec3 sum = vec3(0.0); float thick = 9.0 / uSize.z, reach = uSize.z * 0.2;
        for (float i = 0.0; i < uSteps * 1.6; i++) { if (t > to) break;
          vec3 p = eye + ray * t; vec4 c = cloud(p, true); if (c.x > 0.01) c.x *= afloat(p + uAt); ds = c.x > 0.01 ? least * (0.8 + 0.4 * c.x) : max(least * 0.8, c.z * 0.5);
          if (c.x > 0.01) {
            float shade = cloud(p + uSun * reach, true).x * 0.5 + cloud(p + uSun * reach * 4.0, false).x * 0.5, lit = exp(-shade * 2.3) * (0.7 + 0.3 * (1.0 - c.x));
            float up = clamp(p.y / uBound.y, 0.0, 1.0);
            vec3 white = mix(mix(vec3(0.13, 0.15, 0.19), vec3(0.27, 0.31, 0.38), up) * (0.5 + 1.15 * c.w), vec3(1.0, 0.95, 0.87), lit); white = mix(white, white * vec3(0.92, 0.76, 0.6), uHeat.z);
            float h = clamp(c.y * uHeat.y + uHeat.x, 0.0, 1.0);
            vec3 col = white * uTint * uAir * (1.0 - uHeat.w) + hot(h) * h * h * uHeat.w * 2.6 + vec3(1.0, 0.45, 0.16) * c.y * uHeat.w * 0.35;
            float o = 1.0 - exp(-c.x * thick * ds); sum += col * o * left; far += t * o * left; left *= 1.0 - o; if (front < 0.0 && left < 0.75) front = t; if (left < 0.02) break;
          }
          t += ds;
        }
        float o = 1.0 - left; if (o < 0.004) discard;
        place(cameraPosition + ray * (front > 0.0 ? front : far / o)); // so that rock stands in front of the smoke or inside it
        vec3 col = sum / o; float haze = exp(-pow(far / o * uFogDensity * thinner(cameraPosition.y + ray.y * far / o), 2.0));
        outColor = vec4(mix(uFog * uTint, col, haze), min(1.0, o * 1.03) * (1.0 - smoothstep(0.6, 1.0, uGone)));
      }`,
  });
}
export const farFirst = (away) => 5.6 + 0.29 / (1 + away / 2500); // clouds and columns stand behind one another by how far off they are

// The shell of mist that the shock wave squeezes out of damp air, there for two seconds
const domeMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 }, uNoise: shared.uNoise },
  vertexShader: 'varying vec3 vN, vV, vP; void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vec4 p = viewMatrix * w; vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
  fragmentShader: 'varying vec3 vN, vV, vP; uniform float uA; uniform sampler2D uNoise; void main() { float edge = 1.0 - abs(dot(normalize(vN), normalize(vV))), n = texture2D(uNoise, vP.xz * 0.35 + vP.y * 0.2).r; gl_FragColor = vec4(vec3(0.93, 0.96, 1.0), uA * (0.12 + 0.88 * pow(edge, 2.4)) * smoothstep(0.0, 0.12, vP.y) * (0.15 + 1.5 * n * n)); }',
});

// The first light: a ball too bright to look at, whose glare washes over everything around it. Whatever stands between the ball and the eye is dark
// before it, hills above all, so it has a depth: that of the ball's near side, and over the sea in front of the ball that of the water, which it shines on
const glareMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: new THREE.Vector2(0, 1) }, uFree: { value: 1 } },
  vertexShader: 'varying vec2 vP; varying vec3 vRay; void main() { vP = position.xy; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = length(modelMatrix[0].xyz); vec3 v = vec3(c.xy + position.xy * s, c.z); vRay = transpose(mat3(viewMatrix)) * v; gl_Position = projectionMatrix * vec4(v, 1.0); }',
  fragmentShader: `varying vec2 vP; varying vec3 vRay; uniform vec2 uA; uniform float uFree; uniform mat4 projectionMatrix;
    void main() {
      float r = length(vP), rim = 1.0 - smoothstep(0.55, 1.0, r), core = 1.0 - smoothstep(0.055, 0.1, r), halo = 0.03 / (r * r + 0.022); vec3 c = mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.97, 0.9), clamp(uA.y, 0.0, 1.0));
      gl_FragColor = vec4((c * halo + vec3(1.0, 0.98, 0.94) * core * 2.0) * rim * uA.x, 1.0);
      float k = max(0.2, 1.0 - 45.0 / length(vRay)), sea = vRay.y < 0.0 ? max(cameraPosition.y - 3.5, cameraPosition.y * 0.4) / -vRay.y : 1.0; if (sea < k) { k = sea; gl_FragColor.rgb *= uFree; } // over most waves. No glare on the water, nor on the shore, before a hill that hides the ball
      vec4 at = projectionMatrix * vec4(mat3(viewMatrix) * vRay * k, 1.0); gl_FragDepth = clamp(at.z / at.w * 0.5 + 0.5, 0.0, 1.0);
    }`,
});

export function createCloud(scene, terrain) {
  const ball = new THREE.Vector3();
  const square = new THREE.PlaneGeometry(2, 2), bowl = new THREE.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), live = [];
  const lamp = { at: new THREE.Vector3(), r: 1, k: 0, col: new THREE.Color() }, WHITE = new THREE.Color(1, 1, 1); let sample = null;
  const end = (c) => { scene.remove(c.o, c.dome, c.glare); c.glare.material.dispose(); c.o.userData.dispose(); c.dome.material.dispose(); };
  const shape = (c) => {
    const s = c.t, u = c.o.material.uniforms, grown = 1 - Math.exp(-s / 6.5), fire = 1 - Math.exp(-s / 0.45);
    const old = soft(25, LAST, s), thick = 36 * fire + 72 * grown + 26 * old, height = c.y + 26 * fire + 640 * (1 - Math.exp(-s / 9.5)), wide = 8 + 150 * grown + 70 * old;
    u.uSize.value.set(height - c.y, wide, thick, 1.1 * (1 - Math.exp(-s / 14)));
    u.uStem.value.set(20 + 26 * grown, Math.min(height - c.y, 40 + s * 95), 300 * (1 - Math.exp(-s / 8)));
    // It begins as a ball of white light, cools to orange deep inside, and ends as plain cloud
    u.uHeat.value.set(1.2 * Math.exp(-s / 1.1), 1.35 * Math.exp(-s / 7), 0.55 * soft(1, 4, s) * (1 - soft(8, 20, s)), Math.min(1, 1.25 * Math.exp(-s / 5.5)));
    u.uGone.value = 0.62 * soft(30, LAST * 0.8, s) + 0.38 * soft(LAST * 0.7, LAST, s); u.uAge.value = s; u.uFoot.value = -c.y * soft(0.4, 4, s) - 14; u.uCut.value = -c.y - 440 + 1150 * soft(32, 135, s); // the stem goes first, from below
    { const d = s < 20 ? 0 : s < 60 ? (s - 20) ** 2 / 80 : s - 40; u.uAt.value.set(c.x + WIND[0] * d, c.y, c.z + WIND[1] * d); }
    u.uBound.value.set(wide + thick * 1.75, height - c.y + thick * 1.75);
    c.dome.visible &&= s < 2.6; c.dome.scale.setScalar(W.from + W.speed * s); c.dome.material.uniforms.uA.value = 0.6 * soft(0.15, 0.5, s) * (1 - soft(0.8, (W.reach - W.from) / W.speed + 0.1, s)); // it is gone where it no longer does harm
    c.glare.visible &&= s < 3.2; c.glare.scale.setScalar(700 + 420 * soft(0, 0.5, s)); c.glare.position.y = height; c.bright = 1.5 * Math.min(1, s / 0.05 + 0.4) * Math.exp(-((s / 1.35) ** 2) * 1.6); c.glare.material.uniforms.uA.value.y = Math.exp(-s / 1.1) * 1.3;
  };
  return {
    // age: seconds since it went off, for somebody who comes back into a round that goes on
    start(x, y, z, age = 0) {
      if (age >= LAST) return; const o = coarse(cloudMaterial(), square), dome = new THREE.Mesh(bowl, domeMaterial()), glare = new THREE.Mesh(square, glareMaterial());
      o.frustumCulled = false; o.material.uniforms.uAt.value.set(x, y, z); dome.position.set(x, y, z); dome.renderOrder = 5.4; glare.position.set(x, y, z); glare.frustumCulled = false; glare.renderOrder = 9;
      const c = { o, dome, glare, x, y, z, t: age }; shape(c); scene.add(o, dome, glare);
      // Behind an island only its glow reaches round the rock
      glare.onBeforeRender = (r, sc, cam) => { ball.copy(glare.position).y += 30; const u = glare.material.uniforms, free = (u.uFree.value = seenPast(terrain, cam.position, ball, 60)); u.uA.value.x = c.bright * (0.3 + 0.7 * free); };
      live.push(c);
    },
    update(dt, under, steps, eye) {
      let thick = false;
      for (let i = live.length - 1; i >= 0; i--) { const c = live[i]; c.t += dt; if (c.t > LAST) { end(c); live.splice(i, 1); continue; } shape(c); c.o.visible = !under; c.dome.visible = !under && c.t < 2.6; c.glare.visible = !under && c.t < 3.2; { const q = c.o.material.uniforms, far = Math.hypot(q.uAt.value.x - eye.x, q.uAt.value.z - eye.z); q.uSteps.value = Math.round(steps * (far > 2200 || c.t > 60 ? 0.7 : 1) * (0.5 + 0.5 * crowded())); c.o.renderOrder = farFirst(far); thick ||= !under; }
        const m = c.o.material; m.glows = m.uniforms.uHeat.value.w > 0.04; m.uniforms.uTint.value.copy(m.glows ? shared.uDusk.value : WHITE); } // at dusk its fire must not be dimmed with the rest, so while it burns it is drawn after that (see glow.js) and dims its own smoke
      coarseness.crowd.smoke = thick ? live.length * 0.25 : 0; if (thick) coarseness.share = Math.max(coarseness.share, 0.8);
    },
    // The light of the brightest one: where, how wide, how strong and what colour
    light() {
      lamp.k = 0;
      for (const c of live) { const u = c.o.material.uniforms, k = Math.min(1, 1.15 * Math.exp(-c.t / 5)) * (1 + Math.exp(-c.t / 0.6)); if (k > lamp.k) { lamp.k = k; lamp.at.copy(u.uAt.value).setY(u.uAt.value.y + u.uSize.value.x); lamp.r = u.uSize.value.y + u.uSize.value.z; lamp.col.setRGB(1, 0.84 - 0.30 * soft(0.3, 5, c.t), 0.58 - 0.40 * soft(0.2, 4, c.t), THREE.LinearSRGBColorSpace); } }
      return lamp;
    },
    clear() { for (const c of live) end(c); live.length = 0; },
    warm: (renderer, camera) => sample.compile(renderer, camera),
    samples: () => [(sample = coarse(cloudMaterial(), square)), new THREE.Mesh(bowl, domeMaterial()), new THREE.Mesh(square, glareMaterial())], // see warm.js
  };
}
