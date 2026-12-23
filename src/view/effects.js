// Bubbles, spray, smoke, blasts and sonar rings. One pool of points holds every particle, and the
// graphics card moves them, so thousands cost almost nothing.
import * as THREE from 'three';
import { WAVE_SPEED } from './sonar.js';
import { shared, SEEN } from './water.js';

const MAX = 24000;
const KIND = { bubble: 0, spray: 1, smoke: 2, fire: 3, foam: 4, cloud: 5, trail: 6, pocket: 7 };
const rand = (a, b) => a + Math.random() * (b - a);

// Four different clusters of bubbles, from pinheads to a hand's width, each lit from the surface above.
// A particle shows one whole cluster, so a cloud of them looks like churned water, not like single balls.
function fizzTexture() {
  const S = 512, c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = S * 2;
  let seed = 77; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 4; k++) {
    const X = (k % 2) * S + S / 2, Y = (k >> 1) * S + S / 2, knots = Array.from({ length: 7 }, () => { const a = rnd() * 6.283, q = rnd() * S * 0.27; return [Math.cos(a) * q, Math.sin(a) * q, 18 + rnd() * 62]; });
    for (let i = 0; i < 780; i++) {
      const [kx, ky, kr] = knots[Math.floor(rnd() * 7)], a = rnd() * 6.283, q = Math.sqrt(-2 * Math.log(rnd() + 1e-4)) * kr * 0.62;
      const x = kx + Math.cos(a) * q, y = ky + Math.sin(a) * q, r = 1.1 + rnd() ** 7 * 17;
      if (Math.hypot(x, y) > S / 2 - r - 6) continue;
      g.save(); g.translate(X + x, Y + y); g.rotate((rnd() - 0.5) * 0.9); g.scale(1, 0.62 + rnd() * 0.3); // bigger ones are flattened by the water
      if (r < 3.2) { const v = 150 + rnd() * 105; g.fillStyle = `rgba(${v},${v},${v},${0.3 + rnd() * 0.5})`; g.beginPath(); g.arc(0, 0, r, 0, 6.3); g.fill(); g.restore(); continue; }
      const body = g.createLinearGradient(0, -r, 0, r); body.addColorStop(0, 'rgba(235,235,235,0.6)'); body.addColorStop(0.35, 'rgba(120,120,120,0.22)'); body.addColorStop(1, 'rgba(40,40,40,0.34)');
      g.fillStyle = body; g.beginPath();
      for (let j = 0; j <= 14; j++) { const t = (j / 14) * 6.283, w = r * (1 + 0.09 * Math.sin(t * 2 + i) + 0.06 * Math.sin(t * 3 + i * 2)); g.lineTo(Math.cos(t) * w, Math.sin(t) * w); }
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.ellipse(-r * 0.15, -r * 0.52, r * 0.42, r * 0.13, -0.15, 0, 6.3); g.fill();
      g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  return t;
}

export function createEffects(scene) {
  shared.uFizz.value ??= fizzTexture();
  const geo = new THREE.BufferGeometry();
  const attr = (name, size) => { const a = new THREE.BufferAttribute(new Float32Array(MAX * size), size); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  const pos = attr('position', 3), vel = attr('aVel', 3), info = attr('aInfo', 4), shape = attr('aShape', 2);
  for (let i = 0; i < MAX; i++) info.setXYZW(i, -1e6, 1, 1, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: shared,
    vertexShader: /* glsl */ `
      attribute vec3 aVel; attribute vec4 aInfo; attribute vec2 aShape; // born, life, size, kind | growth, alpha
      uniform float uTime, uScale, uUnder; varying float vA, vK, vT, vD, vS, vM; ${SEEN}
      void main() {
        float age = uTime - aInfo.x, t = age / aInfo.y;
        vK = aInfo.w; vT = t; vS = fract(aInfo.x * 7.13 + aInfo.z * 3.7);
        float drag = vK < 0.5 ? 1.9 : vK > 6.5 ? 1.2 : vK < 1.5 ? 0.25 : vK < 3.5 ? 1.1 : 0.7;
        vec3 p = position + aVel * (1.0 - exp(-drag * age)) / drag;
        if (vK < 0.5) { // small bubbles lag, big ones race ahead, and all of them wander in the wake of the rest
          p.y += age * (1.6 + 2.6 * fract(vS * 9.7) + 0.35 * min(aInfo.z, 3.0));
          p += vec3(sin(age * 1.3 + vS * 40.0 + p.y * 0.12), 0.3 * sin(age * 2.1 + vS * 70.0), cos(age * 1.1 + vS * 55.0 + p.x * 0.1)) * min(0.25 + 0.4 * age, 0.25 + aInfo.z);
        }
        else if (vK < 1.5) p.y -= 4.9 * age * age;
        else if (vK < 2.5) { p.y += age * 0.9; p.x += age * 1.5; }
        else if (vK < 3.5) p.y += age * 2.2;
        vA = aShape.y * (1.0 - smoothstep(0.45, 1.0, t)) * (vK > 1.5 && vK < 2.5 ? smoothstep(0.0, 0.1, age) : smoothstep(0.0, 0.06, t));
        if (t > 1.0 || age < 0.0) vA = 0.0;
        if ((vK < 0.5 || vK > 6.5) && p.y > 0.3) vA = 0.0;
        if (vK > 6.5) { p.y += age * 7.5; p.x += sin(age * 2.6 + vS * 30.0) * 0.9; p.z += cos(age * 2.2 + vS * 20.0) * 0.7; if (p.y > -0.3) vA = 0.0; }
        if (vK > 0.5 && vK < 1.5 && p.y < -0.5) vA = 0.0;
        if (vK > 3.5 && vK < 4.5) p.y = 0.35;
        if (vK > 4.5 && vK < 5.5) { p.y += age * 2.6; if (p.y > -0.5) vA = 0.0; }
        if (vK > 5.5 && vK < 6.5) { p += vec3(sin(age * 0.9 + p.y * 0.35), 0.5 * sin(age * 0.7 + p.x * 0.4), cos(age * 0.8 + p.z * 0.35)) * 0.14 * age; if (p.y > -0.5) vA = 0.0; }
        vM = uUnder > 0.5 && (vK < 2.5 || vK > 3.5) ? seen(p) : 1.0; // fire makes its own light
        vec4 mv = viewMatrix * vec4(p, 1.0); vD = -mv.z;
        gl_Position = vA > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = min(aInfo.z * (vK < 0.5 ? 2.7 : 1.0) * (1.0 + aShape.x * t) * uScale / max(vD, 1.0), 460.0);
        if (vK < 0.5 || (vK > 4.5 && vK < 5.5) || vK > 6.5) vA *= smoothstep(1.5, 9.0, vD); // nothing pops against the lens
        if (vK > 5.5 && vK < 6.5) { vA *= clamp(gl_PointSize / 1.6, 0.6, 1.0); gl_PointSize = max(gl_PointSize, 1.6); vA *= 0.3 + 0.7 * smoothstep(10.0, 130.0, vD); }
      }`,
    fragmentShader: /* glsl */ `
      varying float vA, vK, vT, vD, vS, vM; uniform vec3 uFog; uniform float uFogDensity, uLight, uUnder; uniform sampler2D uNormals, uFizz;
      void main() {
        vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0; if (d > 1.0) discard;
        vec3 c; float a;
        if (vK < 0.5) { // a cluster, thinning out as it ages
          float w = (vS - 0.5) * 1.1, cw = cos(w), sw = sin(w); vec2 u = mat2(cw, -sw, sw, cw) * q; if (fract(vS * 31.0) > 0.5) u.x = -u.x;
          vec2 cell = vec2(floor(fract(vS * 17.0) * 2.0), floor(fract(vS * 53.0) * 2.0));
          vec4 b = texture2D(uFizz, (clamp(u, -0.49, 0.49) + 0.5 + cell) * 0.5);
          a = b.a * smoothstep(1.0, 0.75, d); a = max(0.0, a - vT * 0.25) * 1.25;
          c = mix(vec3(0.16, 0.34, 0.4), vec3(0.86, 0.95, 0.96), smoothstep(0.1, 0.85, b.r));
        }
        else if (vK > 6.5) { // a pocket of air: a wobbling cap, silvered where it mirrors the light above
          float n = texture2D(uNormals, gl_PointCoord * 0.3 + vec2(vS * 9.0, vT * 1.1)).b, n2 = texture2D(uNormals, gl_PointCoord * 0.8 + vec2(vT * 1.7, vS * 5.0)).b;
          vec2 e = vec2(q.x, q.y * 1.5 + 0.06 + q.x * q.x * -1.1) * 2.1; float r = length(e) + (n - 0.5) * 0.75;
          float up = clamp(-e.y * 0.8 + 0.45 + (n2 - 0.5) * 1.5, 0.0, 1.0);
          a = smoothstep(0.9, 0.66, r) * (0.1 + 0.3 * smoothstep(0.3, 0.8, r) + 0.6 * up * up);
          c = mix(vec3(0.3, 0.52, 0.58), vec3(0.88, 0.96, 0.97), smoothstep(0.35, 0.95, up * 0.8 + 0.35 * smoothstep(0.5, 0.8, r)));
        }
        else if (vK < 1.5) { // spray: ragged clots of drops
          vec4 b = texture2D(uFizz, (q * 0.9 + 0.5 + vec2(floor(fract(vS * 17.0) * 2.0), floor(fract(vS * 53.0) * 2.0))) * 0.5);
          a = smoothstep(1.0, 0.3, d) * (0.3 * smoothstep(1.0, 0.0, d) + b.a * 0.9); c = mix(vec3(0.7, 0.8, 0.84), vec3(0.97, 0.99, 1.0), b.r); }
        else if (vK < 2.5) { // billowing smoke, lit from the sun's side
          float n = texture2D(uNormals, gl_PointCoord * 0.22 + vS * 7.0 + vT * 0.03).b;
          a = smoothstep(1.0, 0.25, d + (n - 0.5) * 1.3) * smoothstep(1.0, 0.85, d) * 0.8;
          c = mix(vec3(0.5, 0.53, 0.57), vec3(0.98, 0.97, 0.95), smoothstep(-0.45, 0.4, -q.y * 0.9 - q.x * 0.35 + (n - 0.5) * 1.1));
        }
        else if (vK < 3.5) { // fire: torn tongues, white-hot at first, ending as soot
          float n = texture2D(uNormals, gl_PointCoord * 0.3 + vec2(vS * 7.0, vT * 0.35)).b, n2 = texture2D(uNormals, gl_PointCoord * 0.75 + vec2(vT * 0.5, vS * 3.0)).b, k = n * 0.65 + n2 * 0.35;
          a = smoothstep(0.95, 0.25, d + (k - 0.5) * 1.9 + vT * 0.35); float heat = clamp(1.25 - vT * 1.5 - d * 0.55 + (k - 0.5) * 1.6, 0.0, 1.0);
          c = mix(mix(vec3(0.07, 0.05, 0.045), vec3(0.8, 0.2, 0.03), smoothstep(0.08, 0.4, heat)), mix(vec3(1.0, 0.58, 0.16), vec3(1.0, 0.95, 0.8), smoothstep(0.65, 1.0, heat)), smoothstep(0.35, 0.7, heat));
        }
        else if (vK < 4.5) { a = smoothstep(1.0, 0.3, d) * smoothstep(0.4, 0.62, texture2D(uNormals, gl_PointCoord * 0.24 + vS * 5.0).b) * 0.9; c = vec3(0.92, 0.96, 0.97); if (uUnder > 0.5) { c = vec3(0.36, 0.68, 0.76); a *= 0.5; } } // from below it only dims the light
        else if (vK > 5.5 && vK < 6.5) { a = smoothstep(1.0, 0.0, d); c = vec3(0.4, 0.78, 0.84); }
        else { // water churned white, billowing like smoke
          float n = texture2D(uNormals, gl_PointCoord * 0.2 + vS * 7.0 + vT * 0.06).b * 0.65 + texture2D(uNormals, gl_PointCoord * 0.62 - vT * 0.1 + vS * 3.0).b * 0.35;
          a = smoothstep(1.0, 0.05, d + (n - 0.5) * 1.5) * smoothstep(1.0, 0.8, d) * 1.15;
          c = mix(vec3(0.17, 0.44, 0.52), vec3(0.78, 0.93, 0.95), smoothstep(-0.5, 0.55, -q.y * 0.9 + (n - 0.5) * 1.4)) * (1.0 - 0.25 * vT);
        }
        if (vK < 0.5 || vK > 6.5) c *= 0.1 + 0.9 * uLight; else if (vK > 4.5) c *= 0.45 + 0.55 * uLight;
        float f = exp(-pow(vD * uFogDensity, 2.0));
        gl_FragColor = vec4(mix(uFog, c, f) * vM, a * vA * (0.25 + 0.75 * f) * min(1.0, vM * 1.6));
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 6;
  scene.add(points);

  let next = 0, first = -1, count = 0;
  function emit(kind, x, y, z, vx, vy, vz, size, life, growth = 0, alpha = 1) {
    const i = next;
    next = (next + 1) % MAX;
    pos.setXYZ(i, x, y, z); vel.setXYZ(i, vx, vy, vz);
    info.setXYZW(i, shared.uTime.value, life, size, KIND[kind]); shape.setXY(i, growth, alpha);
    if (first < 0) first = i;
    count++;
  }
  function flush() {
    if (!count) return;
    for (const a of [pos, vel, info, shape]) {
      // three.js clears these ranges itself once it has uploaded them
      if (first + count <= MAX) a.addUpdateRange(first * a.itemSize, count * a.itemSize);
      else a.addUpdateRange(0, MAX * a.itemSize);
      a.needsUpdate = true;
    }
    first = -1; count = 0;
  }
  function burst(kind, n, x, y, z, speed, size, life, { up = 0, growth = 0, alpha = 1, spread = 2 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, b = Math.acos(rand(-1, 1)), s = speed * Math.sqrt(Math.random());
      const dx = Math.sin(b) * Math.cos(a), dy = Math.cos(b), dz = Math.sin(b) * Math.sin(a);
      emit(kind, x + dx * spread, y + dy * spread, z + dz * spread, dx * s, dy * s + up * Math.random(), dz * s, size * rand(0.4, 1.3), life * rand(0.5, 1.2), growth, alpha);
    }
  }

  // Short-lived meshes: blast bubbles and sonar rings
  const live = [];
  const ball = new THREE.SphereGeometry(1, 72, 40);
  const shellMaterial = (color, strength, power) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uC: { value: new THREE.Color(color).convertLinearToSRGB() }, uA: { value: strength }, uP: { value: power } },
    vertexShader: 'varying vec3 vN, vV; varying float vY; void main(){ vY = (modelMatrix * vec4(position,1.0)).y; vec4 p = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix*p; }',
    fragmentShader: 'varying vec3 vN, vV; varying float vY; uniform vec3 uC; uniform float uA, uP; void main(){ if (vY > -0.5) discard; float f = pow(1.0-abs(dot(normalize(vN),normalize(vV))), uP); gl_FragColor = vec4(uC*f*uA, 1.0); }',
  });
  function shell(x, y, z, color, { radius, time, start = 0, power = 2.5, strength = 1, ease = 1 }) {
    const m = new THREE.Mesh(ball, shellMaterial(color, strength, power));
    m.position.set(x, y, z);
    m.renderOrder = 9;
    m.frustumCulled = false;
    scene.add(m);
    live.push({ t: 0, time, step: (t) => { m.scale.setScalar(Math.max(0.01, start + (radius - start) * t ** ease)); m.material.uniforms.uA.value = strength * (1 - t) ** 1.4; }, end: () => { scene.remove(m); m.material.dispose(); } });
  }
  // A fixed set of lights, because adding lights later makes every material recompile
  const lamps = Array.from({ length: 2 }, () => { const l = new THREE.PointLight(0xffd9a0, 0, 500, 1.2); scene.add(l); return l; });
  let lamp = 0;
  function flash(x, y, z, power, time, color = 0xffd9a0) {
    const l = lamps[lamp++ % lamps.length];
    l.position.set(x, y, z); l.color.set(color);
    const mine = {}; l.userData.owner = mine;
    if (y < 0 && power > 5000) shared.uFlare.value.set(x, y, z, 0); // a blast lights up the water around it
    const flare = y < 0 && power > 5000 ? Math.min(1.1, power / 9000) : 0;
    live.push({ t: 0, time, step: (t) => { if (l.userData.owner !== mine) return; l.intensity = power * (1 - t) ** 2; if (flare) shared.uFlare.value.w = flare * (1 - t) ** 1.5; }, end: () => { if (l.userData.owner !== mine) return; l.intensity = 0; if (flare) shared.uFlare.value.w = 0; } });
  }

  function column(x, z, k) { // water thrown up by a shallow blast
    for (let i = 0; i < 420 * k; i++) {
      const a = Math.random() * 6.28, r = rand(0, 9) * k, s = rand(0, 7);
      emit('spray', x + Math.cos(a) * r, 0, z + Math.sin(a) * r, Math.cos(a) * s, rand(12, 46) * Math.sqrt(k) * (1 - r / 22), Math.sin(a) * s, rand(1.2, 5) * k, rand(2.5, 6), 1.2, 0.6);
    }
    foamPatch(x, z, 26 * k, 60);
  }
  function foamPatch(x, z, r, n) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * r; emit('foam', x + Math.cos(a) * q, 0.3, z + Math.sin(a) * q, Math.cos(a) * 3, 0, Math.sin(a) * 3, rand(3, 9), rand(5, 11), 1.4, 0.4); }
  }

  return {
    emit, burst, foamPatch, flash,
    sample: () => new THREE.Mesh(ball, shellMaterial(0xffffff, 1, 1)), // see warm.js
    explosion(x, y, z, kind) {
      if (kind === 'land') { // a warhead against rock: fireball, earth thrown up and a tall column of smoke
        flash(x, y + 4, z, 120000, 0.6);
        burst('fire', 130, x, y + 3, z, 34, 11, 1.2, { growth: 1.7, up: 12, spread: 3 });
        burst('smoke', 110, x, y + 4, z, 20, 14, 8, { growth: 2.8, up: 14, alpha: 0.75, spread: 5 });
        for (let i = 0; i < 90; i++) { const h = Math.random(); emit('smoke', x + rand(-6, 6), y + h * 10, z + rand(-6, 6), rand(-4, 4), 12 + h * 26, rand(-4, 4), rand(5, 10), rand(7, 13), 2.6, 0.6); }
        return;
      }
      if (kind === 'air' || y > 1) {
        flash(x, y, z, 90000, 0.5);
        burst('fire', 90, x, y, z, 26, 9, 1.1, { growth: 1.5 });
        burst('smoke', 80, x, y, z, 17, 13, 5, { growth: 2.5, up: 6, alpha: 0.7 });
        return;
      }
      const k = kind === 'missile' ? 1.35 : 1;
      flash(x, y, z, 11000 * k, 0.7);
      shell(x, y, z, 0xbfe6f0, { radius: 210 * k, time: 0.3, start: 5, power: 6, strength: 0.16, ease: 0.8 }); // the shock wave, gone in a blink
      burst('fire', 60, x, y, z, 26 * k, 9 * k, 0.6, { growth: 1.3, spread: 3 });
      burst('cloud', 150 * k, x, y, z, 50 * k, 11 * k, 4.6, { growth: 1.7, up: 9, alpha: 0.4, spread: 6 });
      burst('bubble', 340 * k, x, y, z, 62 * k, 2.4, 6, { growth: 0.9, up: 16, alpha: 0.85, spread: 6 });
      burst('bubble', 90, x, y, z, 24 * k, 4.6, 4.4, { growth: 0.7, up: 12, alpha: 0.8, spread: 6 });
      burst('pocket', 16 * k, x, y, z, 16 * k, 4.2, 4, { growth: 0.6, up: 9, alpha: 0.9, spread: 6 });
      if (y > -75) column(x, z, k * (1 - -y / 110));
    },
    // The gas charge that throws a decoy's pods out of the stern
    pods(x, y, z) { flash(x, y + 5, z, 9000, 1.4, 0x7fdcff); burst('cloud', 34, x, y, z, 13, 5, 4, { growth: 1.8, up: 3, alpha: 0.15, spread: 3 }); burst('bubble', 90, x, y, z, 16, 0.9, 3, { up: 4, alpha: 0.6, spread: 3 }); },
    implosion(x, y, z, line, ball) {
      flash(x, y, z, 5200, 0.3, 0xd8efff); flash(x, y + 6, z, 2600, 0.9, 0x86d4ff);
      shell(x, y, z, 0xbfe6f0, { radius: 420, time: 0.75, start: 12, power: 6, strength: 0.22, ease: 0.8 });
      burst('pocket', 40, x, y, z, 26, 5, 5, { growth: 0.6, up: 12, alpha: 0.9, spread: 14 });
      line(260, (a, b, c) => { const [i, j, k] = ball(), v = rand(20, 85); emit('cloud', a, b, c, i * v, j * v + 6, k * v, rand(5, 13), rand(2.5, 6), 1.7, 0.26); });
      line(800, (a, b, c) => { const [i, j, k] = ball(), v = rand(25, 120); emit('bubble', a, b, c, i * v, j * v + 8, k * v, rand(0.8, 3), rand(3, 7), 0.8, 0.85); });
    },
    splash(x, z) { column(x, z, 0.45); },
// A missile leaves its tube in a ball of gas
    eject(x, y, z) { burst('cloud', 46, x, y, z, 11, 6, 2.6, { growth: 1.7, up: 12, alpha: 0.4, spread: 3 }); burst('bubble', 260, x, y, z, 15, 1.7, 4, { up: 14, alpha: 0.8, spread: 4 }); },
    // It drags a dome and a plume of water up with it
    breach(x, z) {
      for (let i = 0; i < 520; i++) {
        const a = Math.random() * 6.28, q = Math.random(), up = rand(5, 30) * (1 - q * 0.65);
        emit('spray', x + Math.cos(a) * q * 5, 0, z + Math.sin(a) * q * 5, Math.cos(a) * rand(1, 8) * (0.3 + q), up, Math.sin(a) * rand(1, 8) * (0.3 + q), rand(0.4, 2.2), rand(1.6, 4), 1.1, rand(0.3, 0.75));
      }
      burst('smoke', 26, x, 2, z, 7, 5, 3.2, { growth: 1.8, up: 9, alpha: 0.4, spread: 3 });
      foamPatch(x, z, 17, 90);
    },
    // The booster lights just above the sea and blasts smoke out across it
    ignite(x, y, z) {
      flash(x, y, z, 5000, 0.6, 0xffc27a);
      burst('fire', 16, x, y - 5, z, 9, 3, 0.25, { growth: 1.6, spread: 2 });
      for (let i = 0; i < 130; i++) { const a = Math.random() * 6.28, v = rand(8, 34); emit('smoke', x + Math.cos(a) * 2, rand(0.5, Math.max(1, y)), z + Math.sin(a) * 2, Math.cos(a) * v, rand(0, 5), Math.sin(a) * v, rand(3, 7), rand(7, 14), 2.6, 0.55); }
    },
    ping(x, y, z, own) { shell(x, y, z, own ? 0x8fd0ff : 0xff6a4a, { radius: 1300, time: 1300 / WAVE_SPEED, start: 8, power: 4, strength: own ? 0.24 : 0.42 }); },
    update(dt, height, fov) {
      shared.uScale.value = height / (2 * Math.tan((fov * Math.PI) / 360));
      for (let i = live.length - 1; i >= 0; i--) {
        const f = live[i];
        f.t += dt / f.time;
        if (f.t >= 1) { f.end(); live.splice(i, 1); } else f.step(f.t);
      }
      flush();
    },
    clear() { for (const f of live) f.end(); live.length = 0; for (let i = 0; i < MAX; i++) info.setX(i, -1e6); info.clearUpdateRanges(); info.needsUpdate = true; first = -1; count = 0; },
  };
}
