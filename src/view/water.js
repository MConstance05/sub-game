// Sky, ocean surface and everything that makes it look like you are under the sea.
// These shaders write display colours directly, matching how three.js applies fog.
import * as THREE from 'three';
import { TIDE, tideAt } from '../sim/constants.js';

// [direction, amplitude, wavelength], mostly running with one wind
const WAVES = [
  [0.35, 0.56, 146], [0.62, 0.42, 97], [0.05, 0.33, 66], [0.88, 0.21, 43], [-0.28, 0.15, 29], [0.5, 0.1, 19], [1.2, 0.065, 12.5], [-0.1, 0.045, 8.3],
].map(([dir, a, len]) => {
  const k = (2 * Math.PI) / len;
  return { x: Math.cos(dir) * k, z: Math.sin(dir) * k, a, w: Math.sqrt(9.81 * k), len };
});
export function waveHeight(x, z, t) {
  const T = shared.uTide.value; let h = t < T.w ? tideAt(Math.hypot(x - T.x, z - T.y), t - T.z) : 0;
  for (const w of WAVES) h += w.a * Math.sin(w.x * x + w.z * z + w.w * t);
  return h;
}

const TIDAL = /* glsl */ `uniform vec4 uTide; float tide(float r, float age) { // as tideAt in constants.js
  float R = ${TIDE.from.toFixed(1)} + ${TIDE.speed.toFixed(1)} * age, u = (r - R) / ${TIDE.width.toFixed(1)}, left = 1.0 - R / ${TIDE.reach.toFixed(1)}; if (left <= 0.0 || u > 3.0 || u < -7.0) return 0.0;
  float f = u > 0.0 ? u * 1.7 : u, b = (u + 2.3) / 1.4;
  return ${TIDE.high.toFixed(1)} * min(1.0, age / 1.5) * exp(-R / 1100.0) * min(1.0, left * 4.0) * (exp(-f * f) - 0.35 * exp(-b * b));
}`;
export const startTide = (x, z) => shared.uTide.value.set(x, z, shared.uTime.value, shared.uTime.value + (TIDE.reach - TIDE.from) / TIDE.speed);

export const SUN = new THREE.Vector3(-0.45, 0.62, -0.64).normalize();

export const shared = {
  uTime: { value: 0 },
  uFizz: { value: null }, // clusters of bubbles
  uUnder: { value: 0 }, // 1 when the camera is below the surface
  uSun: { value: SUN },
  uFog: { value: new THREE.Color() }, // display colour at the horizon
  uUp: { value: new THREE.Color() }, // display colour looking up from below
  uFogDensity: { value: 0.0002 },
  uNormals: { value: null },
  uNoise: { value: null }, // cloudy noise for anything that should look natural rather than patterned
  uRipple: { value: null },
  uEye: { value: new THREE.Vector3() }, // the boat (or torpedo) the player is looking around
  uSee: { value: 200 }, // how far you can see from there under water, in metres: less the deeper it is
  uLamp: { value: new THREE.Vector4(0, 0, 0, 0) }, // a drone's headlights: where they are and how bright
  uLampDir: { value: new THREE.Vector3(0, 0, -1) },
  uTide: { value: new THREE.Vector4(0, 0, 0, -1) }, // the last tidal wave: where it began, when it began and when it is over
  uFlare: { value: new THREE.Vector4(0, 0, 0, 0) }, // the last explosion: position and brightness
  // Rings on the sea where Tomahawks will come down: place, radius, and 1 lit, 2 out of reach, 0 none. The first is for aiming
  uMarks: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector4(0, 0, 85, 0)) },
  uScale: { value: 800 }, // pixels covered by one metre at one metre away
  uLight: { value: 1 }, // daylight left at the boat's depth, 1 at the surface
};

const SKY = /* glsl */ `
  vec3 skyColor(vec3 d) {
    float h = max(d.y, 0.0);
    vec3 c = mix(vec3(0.75, 0.82, 0.87), vec3(0.44, 0.61, 0.78), smoothstep(0.0, 0.26, h));
    c = mix(c, vec3(0.17, 0.33, 0.55), smoothstep(0.2, 0.95, h));
    float s = max(dot(d, uSun), 0.0);
    return c + vec3(1.0, 0.86, 0.62) * (pow(s, 6.0) * 0.12 + pow(s, 90.0) * 0.3);
  }`;

// Tiling normal map built from sine waves that all fit the tile exactly
function rippleTexture(size = 256) {
  const waves = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) {
    const r = 2 + Math.floor(rnd() ** 1.6 * 20), a = rnd() * Math.PI * 2;
    waves.push([Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r), rnd() * 6.28, 1 / (r + 2)]);
  }
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let dx = 0, dy = 0, h = 0;
      for (const [kx, ky, p, amp] of waves) {
        const q = ((kx * x + ky * y) / size) * Math.PI * 2 + p;
        dx += Math.cos(q) * kx * amp; dy += Math.cos(q) * ky * amp; h += Math.sin(q) * amp;
      }
      const i = (y * size + x) * 4;
      data[i] = 128 + dx * 10; data[i + 1] = 128 + dy * 10; data[i + 2] = 128 + h * 60; data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// Tiling fractal noise: soft clouds in red, ridges in green, fine grain in blue
function noiseTexture(size = 512) {
  const data = new Uint8Array(size * size * 4), layer = (cells, seed) => {
    let q = seed; const g = Float32Array.from({ length: cells * cells }, () => ((q = (q * 16807) % 2147483647) / 2147483647) * 2 - 1);
    return (x, y) => {
      const fx = (x / size) * cells, fy = (y / size) * cells, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), i2 = (i + 1) % cells, j2 = ((j + 1) % cells) * cells, k = j * cells;
      return (g[k + i] * (1 - a) + g[k + i2] * a) * (1 - b) + (g[j2 + i] * (1 - a) + g[j2 + i2] * a) * b;
    };
  };
  const soft = [4, 9, 18, 37, 74, 149].map((c, i) => layer(c, 11 + i * 97)), sharp = [5, 11, 23, 47, 95].map((c, i) => layer(c, 701 + i * 53)), fine = [32, 64, 128].map((c, i) => layer(c, 1301 + i * 31));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, k = 1;
    for (const l of soft) { r += l(x, y) * k; k *= 0.56; }
    k = 1; for (const l of sharp) { g += (1 - Math.abs(l(x, y)) * 1.7) * k; k *= 0.5; }
    k = 1; for (const l of fine) { b += l(x, y) * k; k *= 0.7; }
    const i = (y * size + x) * 4;
    data[i] = Math.min(255, Math.max(0, 128 + r * 105)); data[i + 1] = Math.min(255, Math.max(0, g * 118 - 25)); data[i + 2] = Math.min(255, Math.max(0, 128 + b * 100)); data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// Wind ripples: slopes only, tiling, all running roughly the same way like real chop
function chopTexture(size = 256) {
  let seed = 31;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const waves = Array.from({ length: 64 }, () => {
    const r = 1.5 + 30 * rnd() ** 1.8, a = (rnd() + rnd() + rnd() - 1.5) * 1.5;
    const x = Math.round(Math.cos(a) * r) || 1, y = Math.round(Math.sin(a) * r);
    return [x, y, rnd() * 6.28, 1 / Math.hypot(x, y) ** 0.75];
  });
  const dx = new Float32Array(size * size), dy = new Float32Array(size * size);
  let power = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      for (const [kx, ky, p, amp] of waves) {
        const c = Math.cos(((kx * x + ky * y) / size) * Math.PI * 2 + p) * amp;
        dx[i] += c * kx * 0.1; dy[i] += c * ky * 0.1;
      }
      power += dx[i] ** 2 + dy[i] ** 2;
    }
  }
  const k = 36 / Math.sqrt(power / (2 * size * size)), data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = Math.min(255, Math.max(0, 128 + dx[i] * k)); data[i * 4 + 1] = Math.min(255, Math.max(0, 128 + dy[i] * k)); data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 16; t.needsUpdate = true;
  return t;
}

// Daylight is fixed to real depth, the same everywhere on the map: about two thirds at 100 m, a dim
// twilight at 200 m and as good as black at DARK_AT. Change this one number to move all of it.
export const DARK_AT = 300;
const FADE = DARK_AT / 2.1;
export const daylight = (y) => Math.exp(-((Math.min(0, y) / FADE) ** 2));

// Everything here is measured from the boat (uEye), never the camera, so looking around does not change
// the light. Light that reaches something deeper than the boat has to climb back up to be seen too.
export const SEEN = /* glsl */ `
  uniform vec3 uEye, uLampDir; uniform float uSee; uniform vec4 uFlare, uLamp;
  float daylight(float y) { float d = min(y, 0.0) / ${FADE.toFixed(2)}; return exp(-d * d); }
  float below(float y) {
    float d = max(uEye.y - y, 0.0) / 115.0;
    return min(1.0, daylight(y) / max(daylight(uEye.y), 0.001)) * exp(-d * d);
  }
  float lamp(vec3 w) { // three beams run together into one soft pool of light
    if (uLamp.w <= 0.0) return 0.0;
    vec3 r = w - uLamp.xyz; float d = max(length(r), 0.1);
    return uLamp.w * smoothstep(0.62, 0.95, dot(r / d, uLampDir)) * exp(-d / 55.0);
  }
  float seen(vec3 w) {
    float d = distance(w, uEye) / uSee, f = distance(w, uFlare.xyz) / 190.0;
    return max(max(exp(-d * d * d) * below(w.y), uFlare.w * exp(-f * f)), lamp(w));
  }
`;
export const MURK = SEEN + /* glsl */ `
  vec3 murk(vec3 col, vec3 w, vec3 water) {
    vec3 r = w - cameraPosition; float len = max(length(r), 0.01); r /= len;
    float s = seen(w), h = distance(cameraPosition + r * clamp(dot(uEye - cameraPosition, r), 0.0, len), uEye) / uSee;
    // Lit water around the boat glows a little, and near the surface daylight fills the distance too
    float glow = max(exp(-h * h * 3.4) * 0.6, 0.9 * smoothstep(0.3, 1.0, daylight(uEye.y)));
    glow *= below(uEye.y + r.y * min(len, 260.0)); // but the water below is as dark as it is deep
    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; // hides banding in the dark
    return col * s + water * (1.0 - s) * glow + grain / 200.0;
  }`;

export function createSky() {
  shared.uNormals.value ??= rippleTexture();
  shared.uNoise.value ??= noiseTexture();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: shared,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */ `
      varying vec3 vD; uniform float uUnder, uTime; uniform vec3 uSun, uFog, uUp; uniform sampler2D uNormals, uNoise;
      ${SKY}
      ${MURK}
      void main() {
        vec3 d = normalize(vD);
        if (uUnder > 0.5) {
          float up = smoothstep(0.0, 1.0, d.y);
          vec3 c = mix(uFog, uUp, up * up);
          c *= 1.0 - 0.72 * smoothstep(0.05, -0.85, d.y);
          gl_FragColor = vec4(murk(c, cameraPosition + d * 1500.0, uFog), 1.0);
          return;
        }
        vec3 c = skyColor(d);
        float s = max(dot(d, uSun), 0.0);
        c += vec3(1.0, 0.95, 0.85) * smoothstep(0.9994, 0.9998, s) * 1.5;
        if (d.y > 0.01) { // broken cloud: bright towards the sun, grey underneath, thinning out to wisps
          vec2 p = d.xz / (d.y + 0.16) * 0.085 + uTime * 0.0003, w = (texture2D(uNoise, p * 0.7 + 0.4).rg - 0.5) * 0.05;
          vec2 q = p + w, l = normalize(uSun.xz) * 0.014;
          float n = texture2D(uNoise, q).r * 0.62 + texture2D(uNoise, q * 3.1 + 0.3).r * 0.26 + texture2D(uNoise, q * 8.3).r * 0.12;
          float m = texture2D(uNoise, q + l).r * 0.62 + texture2D(uNoise, (q + l) * 3.1 + 0.3).r * 0.26 + 0.06;
          float k = smoothstep(0.455, 0.72, n), lit = clamp(0.62 + (n - m) * 4.5 - smoothstep(0.62, 0.9, n) * 0.3, 0.0, 1.0);
          vec3 cloud = mix(vec3(0.60, 0.66, 0.73), vec3(1.0, 0.99, 0.97), lit) + vec3(0.14, 0.11, 0.07) * pow(s, 10.0);
          float wisp = smoothstep(0.45, 0.95, texture2D(uNoise, vec2(p.x * 0.5 + p.y * 0.2, p.y * 1.9)).r) * 0.28;
          c = mix(c, vec3(0.93, 0.95, 0.97), wisp * smoothstep(0.05, 0.4, d.y));
          c = mix(c, mix(vec3(0.80, 0.85, 0.89), cloud, smoothstep(0.02, 0.22, d.y)), k * 0.92 * smoothstep(0.01, 0.1, d.y));
        }
        c = mix(uFog, c, smoothstep(-0.005, 0.06, d.y));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

export function createOcean() {
  shared.uNormals.value ??= rippleTexture();
  shared.uRipple.value ??= chopTexture();
  // Rings that get wider with distance: detail near the camera, horizon for free
  const rings = 120, seg = 160, pos = [0, 0, 0], idx = [];
  for (let r = 1; r <= rings; r++) {
    const rad = 2.5 * r + 9000 * (r / rings) ** 5;
    for (let s = 0; s < seg; s++) { const a = (s / seg) * Math.PI * 2; pos.push(Math.cos(a) * rad, 0, Math.sin(a) * rad); }
  }
  for (let s = 0; s < seg; s++) idx.push(0, 1 + ((s + 1) % seg), 1 + s);
  for (let r = 0; r < rings - 1; r++) {
    for (let s = 0; s < seg; s++) {
      const a = 1 + r * seg + s, b = 1 + r * seg + ((s + 1) % seg);
      idx.push(a, b, a + seg, b, b + seg, a + seg);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const f = (v) => v.toFixed(6);
  const phase = (w) => `float q = ${f(w.x)} * p.x + ${f(w.z)} * p.y + ${f(w.w)} * uTime;`;
  // Move points sideways as well as up, which gives sharp crests and broad troughs
  const lift = WAVES.filter((w) => w.len > 11).map((w) => { const k = Math.hypot(w.x, w.z); return `{ ${phase(w)} h += ${f(w.a)} * sin(q); s += vec2(${f(w.x / k)}, ${f(w.z / k)}) * ${f(w.a * 1.5)} * cos(q); }`; }).join('\n');
  const slope = WAVES.map((w) => `{ ${phase(w)} float k = ${f(w.a)} * (1.0 - smoothstep(${f(w.len * 14)}, ${f(w.len * 60)}, dist)); g += vec2(${f(w.x)}, ${f(w.z)}) * k * cos(q) * (1.0 + 0.45 * sin(q)); crest += k * sin(q); }`).join('\n');
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, fog: false, uniforms: shared,
    vertexShader: /* glsl */ `
      uniform float uTime; varying vec3 vW; varying vec2 vP; ${TIDAL}
      void main() {
        vec3 w = (modelMatrix * vec4(position, 1.0)).xyz; vec2 p = w.xz; float h = 0.0; vec2 s = vec2(0.0);
        ${lift}
        float fade = 1.0 - smoothstep(500.0, 2600.0, length(position.xz));
        vP = p; w.y = h * fade; w.xz += s * fade; if (uTime < uTide.w) w.y += tide(distance(p, uTide.xy), uTime - uTide.z); vW = w;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW; varying vec2 vP;
      uniform vec4 uMarks[5]; uniform float uScale, uTime, uUnder, uFogDensity, uLight; uniform vec3 uSun, uFog, uUp; uniform sampler2D uNormals, uRipple, uNoise; ${TIDAL}
      float hair(float d, float w, float px) { return smoothstep(px + 0.8, px - 0.2, abs(d) / max(w, 1e-4)); }
      ${SKY}
      ${MURK}
      vec2 chop(vec2 p, float size, float turn, float speed) {
        float c = cos(turn), s = sin(turn); mat2 m = mat2(c, -s, s, c);
        return ((texture2D(uRipple, (m * p) / size - vec2(uTime * speed / size, 0.0)).xy - 0.502) * 3.5) * m;
      }
      void main() {
        if (uUnder > 0.5 && seen(vW) < 0.004) { gl_FragColor = vec4(murk(vec3(0.0), vW, uFog), 1.0); return; } // lost in the dark
        vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 v = toCam / dist;
        vec2 p = vP, g = vec2(0.0); float crest = 0.0;
        ${slope}
        float surf = 0.0; // the tidal wave: a steep green face with white water tumbling down it
        if (uTime < uTide.w) {
          vec2 o = p - uTide.xy; float r = max(length(o), 1.0), age = uTime - uTide.z, h = tide(r, age), dh = tide(r + 2.0, age) - tide(r - 2.0, age);
          g += o / r * dh * 0.25; crest += max(h, 0.0) * 0.05;
          float tall = max(h, 0.0) / ${TIDE.high.toFixed(1)}, torn = texture2D(uNoise, vec2(atan(o.y, o.x) * r / 90.0, r / 60.0 - age * 0.9)).r * 0.6 + texture2D(uNoise, p / 17.0).r * 0.4;
          surf = smoothstep(0.42, 0.62, torn + tall * 0.75 - 0.32) * smoothstep(0.03, 0.2, tall) * (0.45 + 0.55 * step(dh, 0.0)) + 0.4 * smoothstep(0.5, 0.75, torn) * exp(-max(0.0, ${TIDE.from.toFixed(1)} + ${TIDE.speed.toFixed(1)} * age - r) / 260.0) * step(r, ${TIDE.from.toFixed(1)} + ${TIDE.speed.toFixed(1)} * age);
        }
        // Gusts: patches of rougher and smoother water
        float gust = 0.65 + 0.7 * texture2D(uNoise, p / 1100.0 + uTime * 0.0012).r;
        vec2 small = chop(p, 13.0, 0.35, 1.5), mid = chop(p, 41.0, 0.75, 2.6), big = chop(p, 137.0, 0.1, 4.6);
        if (uUnder > 0.5) {
          vec2 n = g * 1.25 + (mid * 0.05 + big * 0.085 + small * 0.022 * smoothstep(120.0, 20.0, dist));
          vec3 N = normalize(vec3(n.x, -1.0, n.y)); // facing down, towards the camera
          vec3 look = -v;
          vec3 through = refract(look, N, 1.333);
          vec3 sky = vec3(0.0);
          float c = max(dot(v, N), 0.0);
          float k = 1.0 - 1.777 * (1.0 - c * c); // below zero the surface is a perfect mirror
          float win = smoothstep(-0.02, 0.34, k);
          if (k > 0.0) sky = skyColor(normalize(vec3(through.x, max(through.y, 0.06), through.z)));
          vec3 mirror = mix(uFog, uUp, 0.42 + 0.9 * clamp(n.x * uSun.x + n.y * uSun.z, -0.35, 0.5));
          vec3 col = mix(mirror, sky * vec3(0.58, 0.9, 0.97) * 1.05, win);
          // The sun, broken up by the waves
          float s = k > 0.0 ? max(dot(through, uSun), 0.0) : 0.0;
          col += vec3(1.0, 1.0, 0.92) * (pow(s, 220.0) * 1.3 + pow(s, 14.0) * 0.22) * win;
          col += uUp * 0.35 * smoothstep(0.15, 0.75, dot(n, uSun.xz) * 3.0 + 0.2) * (1.0 - win);
          float fogK = 1.0 - exp(-pow(dist * uFogDensity * 0.85, 2.0));
          float up = smoothstep(0.0, 1.0, look.y);
          gl_FragColor = vec4(murk(mix(col, mix(uFog, uUp, up * up), fogK), vW, uFog), 1.0);
          return;
        }
        float far = smoothstep(60.0, 1400.0, dist);
        vec2 n = g * 1.15 + (small * 0.13 * (1.0 - far) + mid * 0.11 + big * 0.07) * gust;
        vec3 N = normalize(vec3(-n.x, 1.0, -n.y));
        float facing = max(dot(N, v), 0.0);
        // Distant water is a blur of slopes, so it never becomes a perfect mirror
        float fres = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
        fres = mix(fres, min(fres, 0.62), far);
        vec3 r = reflect(-v, N); r.y = abs(r.y) + 0.04 + 0.2 * far;
        vec3 sky = skyColor(normalize(r));
        // Light passing through thin crests turns them green
        float back = pow(max(dot(-v.xz, normalize(uSun.xz)) * 0.5 + 0.5, 0.0), 2.0);
        vec3 body = vec3(0.012, 0.085, 0.135) + vec3(0.012, 0.17, 0.165) * clamp(crest * 0.42 + 0.22 + n.x * 0.5, 0.0, 1.0) * (0.35 + 0.65 * back);
        vec3 col = mix(body, sky, clamp(fres, 0.0, 1.0));
        vec3 hv = normalize(uSun + v);
        float nh = max(dot(N, hv), 0.0);
        col += vec3(1.0, 0.93, 0.78) * (pow(nh, mix(900.0, 160.0, far)) * mix(1.8, 0.5, far) + pow(nh, 60.0) * 0.07);
        // A fine ring with four ticks and a dot, clear water inside
        float mark = 0.0; vec2 wide = vec2(length(dFdx(p)), length(dFdy(p))); float px = clamp(uScale / 1400.0, 0.7, 1.4);
        for (int i = 0; i < 5; i++) {
          if (uMarks[i].w < 0.5) continue;
          vec2 o = p - uMarks[i].xy; float R = uMarks[i].z, r = length(o); vec2 way = normalize(uMarks[i].xy - cameraPosition.xz + 0.01), a = abs(vec2(dot(o, vec2(-way.y, way.x)), dot(o, way)));
          float l = max(hair(r - R, length(vec2(dFdx(r), dFdy(r))), px), hair(min(a.x, a.y), length(wide) * 0.7, px * 0.8) * step(R * 0.8, r) * step(r, R));
          l = max(l, smoothstep(R * 0.045, R * 0.025, r)); vec3 tint = uMarks[i].w > 1.5 ? vec3(0.78, 0.2, 0.15) : vec3(0.62, 1.0, 0.93);
          col = mix(col, tint, exp(-pow((r - R) / (R * 0.16), 2.0)) * 0.22); col = mix(col, uMarks[i].w > 1.5 ? tint : mix(tint, vec3(1.0), 0.45), l * 0.95); mark = max(mark, l);
        }
        // Whitecaps, only on the highest crests
        float grain = texture2D(uNoise, p / 46.0 + uTime * 0.004).g * 0.55 + texture2D(uNoise, mat2(0.8, -0.6, 0.6, 0.8) * p / 21.0).b * 0.45;
        float patchy = texture2D(uNoise, p / 260.0 + uTime * 0.003).r;
        float cap = smoothstep(1.02, 1.5, crest + (patchy - 0.5) * 1.5) * smoothstep(0.42, 0.68, grain + (crest - 1.1) * 0.18);
        col = mix(col, vec3(0.86, 0.92, 0.95), max(cap * 0.85 * (1.0 - far * 0.6), min(surf, 0.94)));
        float fogK = (1.0 - exp(-pow(dist * uFogDensity, 2.0))) * (1.0 - 0.75 * mark);
        gl_FragColor = vec4(mix(col, uFog, fogK), mix(0.88, 1.0, clamp(fres * 2.0 + dist * 0.002 + cap, 0.0, 1.0)));
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 5;
  return m;
}

// Drifting specks that give a sense of speed underwater
export function createSnow() {
  const n = 1600, box = 160, pos = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) pos[i] = Math.random() * box;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...shared, uBox: { value: box } },
    vertexShader: /* glsl */ `
      uniform float uTime, uBox; varying float vA; ${SEEN}
      void main() {
        vec3 p = position + vec3(sin(uTime * 0.2 + position.y) * 1.5, -uTime * 0.5, cos(uTime * 0.17 + position.x) * 1.5);
        p = mod(p - cameraPosition, uBox) - uBox * 0.5;
        float d = length(p); vA = smoothstep(uBox * 0.5, 12.0, d) * smoothstep(2.0, 9.0, d);
        vA *= seen(p + cameraPosition);
        if (p.y + cameraPosition.y > -1.0) vA = 0.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.0);
        gl_PointSize = clamp(130.0 / d, 1.0, 5.0);
      }`,
    fragmentShader: 'varying float vA; uniform float uLight; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.72, 0.9, 0.95) * (0.2 + 0.8 * uLight), vA * smoothstep(0.5, 0.1, d) * 0.34); }',
  });
  const m = new THREE.Points(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 8;
  return m;
}

// Shafts of sunlight, visible in the upper part of the sea
export function createShafts() {
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, -0.5, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { ...shared, uStrength: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vUv; varying float vD, vS; varying vec3 vP;
      void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vS = modelMatrix[3].x * 0.31 + modelMatrix[3].z * 0.17;
      vec4 m = viewMatrix * w; vD = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying float vD, vS; varying vec3 vP; uniform float uTime, uStrength; ${SEEN}
      void main() {
        float x = abs(vUv.x - 0.5) * 2.0;
        float a = pow(1.0 - x, 2.0) * smoothstep(0.0, 0.7, vUv.y) * (0.55 + 0.45 * sin(uTime * 0.5 + vS));
        a *= smoothstep(15.0, 70.0, vD) * smoothstep(420.0, 150.0, vD);
        gl_FragColor = vec4(vec3(0.55, 0.85, 0.9) * a * uStrength * seen(vP), 1.0);
      }`,
  });
  const span = 520;
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.userData.at = [Math.random() * span, Math.random() * span];
    m.scale.set(7 + Math.random() * 20, 130 + Math.random() * 90, 1);
    m.frustumCulled = false;
    m.renderOrder = 7;
    g.add(m);
  }
  const lean = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(SUN.x * 0.5, 1, SUN.z * 0.5).normalize());
  const spin = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  g.userData.update = (cam) => {
    const s = cam.y < 0 ? 0.2 * shared.uLight.value ** 1.5 : 0;
    mat.uniforms.uStrength.value = s;
    g.visible = s > 0.002;
    if (!g.visible) return;
    for (const m of g.children) {
      const [ax, az] = m.userData.at;
      const x = cam.x + ((((ax - cam.x) % span) + span) % span) - span / 2;
      const z = cam.z + ((((az - cam.z) % span) + span) % span) - span / 2;
      m.position.set(x, 0, z);
      spin.setFromAxisAngle(Y, Math.atan2(cam.x - x, cam.z - z));
      m.quaternion.copy(lean).multiply(spin);
    }
  };
  return g;
}
