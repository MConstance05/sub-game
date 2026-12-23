// Sky, ocean surface and everything that makes it look like you are under the sea.
// These shaders write display colours directly, matching how three.js applies fog.
import * as THREE from 'three';

// [direction, amplitude, wavelength]
const WAVES = [
  [0.3, 0.62, 122], [0.85, 0.42, 74], [-0.35, 0.28, 46], [1.5, 0.17, 29], [0.1, 0.1, 17],
].map(([dir, a, len]) => {
  const k = (2 * Math.PI) / len;
  return { x: Math.cos(dir) * k, z: Math.sin(dir) * k, a, w: Math.sqrt(9.81 * k) };
});
export function waveHeight(x, z, t) {
  let h = 0;
  for (const w of WAVES) h += w.a * Math.sin(w.x * x + w.z * z + w.w * t);
  return h;
}

export const SUN = new THREE.Vector3(-0.45, 0.62, -0.64).normalize();

export const shared = {
  uTime: { value: 0 },
  uUnder: { value: 0 }, // 1 when the camera is below the surface
  uSun: { value: SUN },
  uFog: { value: new THREE.Color() }, // display colour at the horizon
  uUp: { value: new THREE.Color() }, // display colour looking up from below
  uFogDensity: { value: 0.0002 },
  uNormals: { value: null },
};

const SKY = /* glsl */ `
  vec3 skyColor(vec3 d) {
    float h = max(d.y, 0.0);
    vec3 c = mix(vec3(0.74, 0.83, 0.90), vec3(0.42, 0.63, 0.84), smoothstep(0.0, 0.28, h));
    c = mix(c, vec3(0.16, 0.36, 0.64), smoothstep(0.2, 0.95, h));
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
      data[i] = 128 + dx * 22; data[i + 1] = 128 + dy * 22; data[i + 2] = 128 + h * 60; data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

export function createSky() {
  shared.uNormals.value ??= rippleTexture();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: shared,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */ `
      varying vec3 vD; uniform float uUnder, uTime; uniform vec3 uSun, uFog, uUp; uniform sampler2D uNormals;
      ${SKY}
      void main() {
        vec3 d = normalize(vD);
        if (uUnder > 0.5) {
          float up = smoothstep(0.0, 1.0, d.y);
          vec3 c = mix(uFog, uUp, up * up);
          c *= 1.0 - 0.45 * smoothstep(0.0, -0.9, d.y);
          gl_FragColor = vec4(c, 1.0);
          return;
        }
        vec3 c = skyColor(d);
        float s = max(dot(d, uSun), 0.0);
        c += vec3(1.0, 0.95, 0.85) * smoothstep(0.9994, 0.9998, s) * 1.5;
        if (d.y > 0.015) { // high broken cloud
          vec2 p = d.xz / (d.y + 0.12) * 0.13 + uTime * 0.0004;
          float n = texture2D(uNormals, p).b * 0.5 + texture2D(uNormals, p * 2.3 + 0.3).b * 0.3 + texture2D(uNormals, p * 5.1).b * 0.2;
          float k = smoothstep(0.5, 0.72, n) * smoothstep(0.015, 0.2, d.y);
          c = mix(c, vec3(0.97, 0.97, 0.98) - smoothstep(0.62, 0.8, n) * 0.1, k * 0.75);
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
  const wave = WAVES.map((w) => `{ float q = ${f(w.x)} * p.x + ${f(w.z)} * p.y + ${f(w.w)} * uTime; h += ${f(w.a)} * sin(q); g += vec2(${f(w.x)}, ${f(w.z)}) * ${f(w.a)} * cos(q); }`).join('\n');
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, fog: false, uniforms: shared,
    vertexShader: /* glsl */ `
      uniform float uTime; varying vec3 vW; varying vec2 vG; varying float vH;
      void main() {
        vec3 w = (modelMatrix * vec4(position, 1.0)).xyz; vec2 p = w.xz; float h = 0.0; vec2 g = vec2(0.0);
        ${wave}
        float fade = 1.0 - smoothstep(300.0, 1800.0, length(position.xz));
        w.y = h * fade; vG = g * fade; vH = h; vW = w;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW; varying vec2 vG; varying float vH;
      uniform float uTime, uUnder, uFogDensity; uniform vec3 uSun, uFog, uUp; uniform sampler2D uNormals;
      ${SKY}
      void main() {
        vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 v = toCam / dist;
        vec2 p = vW.xz;
        vec2 n = (texture2D(uNormals, p / 23.0 + uTime * vec2(0.021, 0.013)).xy
                + texture2D(uNormals, p.yx / 61.0 - uTime * vec2(0.011, 0.016)).xy
                + texture2D(uNormals, p / 190.0 + uTime * vec2(0.004, -0.006)).xy) * 2.0 - 3.0;
        float calm = 1.0 / (1.0 + dist * (uUnder > 0.5 ? 0.007 : 0.0035));
        float rough = uUnder > 0.5 ? 0.085 : 0.17;
        vec3 N = normalize(vec3(-vG.x - n.x * rough * calm, 1.0, -vG.y - n.y * rough * calm));
        if (uUnder > 0.5) {
          // Snell's window: the sky squeezed into a bright circle, mirror-like water around it
          vec3 up = -v;
          float c = dot(up, N);
          float k = 1.0 - 1.77 * (1.0 - c * c);
          float win = smoothstep(-0.25, 0.42, k);
          vec3 refr = normalize(vec3(up.x * 1.33, sqrt(max(k, 0.0)) + 0.05, up.z * 1.33));
          vec3 sky = mix(uUp, skyColor(refr) * vec3(0.66, 0.92, 0.96), 0.78);
          vec3 col = mix(mix(uFog, uUp, 0.55) * (0.85 + 0.5 * clamp(n.x + n.y, -0.5, 1.0)), sky, win);
          col += vec3(0.9, 1.0, 0.95) * pow(max(dot(refr, uSun), 0.0), 60.0) * win * 0.9;
          float fogK = 1.0 - exp(-pow(dist * uFogDensity * 0.8, 2.0));
          float upness = smoothstep(0.0, 1.0, up.y);
          gl_FragColor = vec4(mix(col, mix(uFog, uUp, upness * upness), fogK), 1.0);
          return;
        }
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, v), 0.0), 5.0);
        vec3 r = reflect(-v, N); r.y = abs(r.y) + 0.02;
        vec3 body = mix(vec3(0.012, 0.10, 0.17), vec3(0.03, 0.26, 0.31), clamp(vH * 0.35 + 0.35 + n.x * 0.08, 0.0, 1.0));
        vec3 col = mix(body, skyColor(normalize(r)), clamp(fres, 0.0, 1.0) * 0.92);
        vec3 hv = normalize(uSun + v);
        col += vec3(1.0, 0.92, 0.75) * pow(max(dot(N, hv), 0.0), 420.0) * 1.4;
        float foam = smoothstep(0.62, 0.9, texture2D(uNormals, p / 47.0 + uTime * 0.006).b * 0.66 + vH * 0.2 + n.x * 0.1 + 0.1);
        col = mix(col, vec3(0.88, 0.94, 0.96), foam * 0.55 * calm);
        float fogK = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        gl_FragColor = vec4(mix(col, uFog, fogK), mix(0.86, 1.0, clamp(fres * 2.0 + dist * 0.002, 0.0, 1.0)));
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
      uniform float uTime, uBox; varying float vA;
      void main() {
        vec3 p = position + vec3(sin(uTime * 0.2 + position.y) * 1.5, -uTime * 0.5, cos(uTime * 0.17 + position.x) * 1.5);
        p = mod(p - cameraPosition, uBox) - uBox * 0.5;
        float d = length(p); vA = smoothstep(uBox * 0.5, 12.0, d) * smoothstep(2.0, 9.0, d);
        if (p.y + cameraPosition.y > -1.0) vA = 0.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.0);
        gl_PointSize = clamp(130.0 / d, 1.0, 5.0);
      }`,
    fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(0.72, 0.9, 0.95, vA * smoothstep(0.5, 0.1, d) * 0.34); }',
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
    vertexShader: /* glsl */ `varying vec2 vUv; varying float vD, vS;
      void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vS = modelMatrix[3].x * 0.31 + modelMatrix[3].z * 0.17;
      vec4 m = viewMatrix * w; vD = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying float vD, vS; uniform float uTime, uStrength;
      void main() {
        float x = abs(vUv.x - 0.5) * 2.0;
        float a = pow(1.0 - x, 2.0) * smoothstep(0.0, 0.7, vUv.y) * (0.55 + 0.45 * sin(uTime * 0.5 + vS));
        a *= smoothstep(15.0, 70.0, vD) * smoothstep(420.0, 150.0, vD);
        gl_FragColor = vec4(vec3(0.55, 0.85, 0.9) * a * uStrength, 1.0);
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
    const s = cam.y < 0 ? Math.max(0, 1 + cam.y / 170) * 0.2 : 0;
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
