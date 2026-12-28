// Bubbles, spray, smoke, blasts and sonar rings. One pool of points holds every particle, and the
// graphics card moves them, so thousands cost almost nothing.
import * as THREE from 'three';
import { WAVE_SPEED } from './sonar.js';
import { shared, SEEN, startTide, clearWaves, SWELL_GLSL } from './water.js';
import { createCloud } from './nuclear.js';
import { glows, evening } from './glow.js';
import { blink, dark } from './nearlight.js';

const MAX = 40000;
const KIND = { bubble: 0, spray: 1, smoke: 2, fire: 3, foam: 4, cloud: 5, trail: 6, pocket: 7, soot: 8, glow: 9, sheet: 10, mist: 11, tracer: 12, billow: 13 };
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

export function createEffects(scene, terrain) {
  shared.uFizz.value ??= fizzTexture();
  const geo = new THREE.BufferGeometry();
  const attr = (name, size) => { const a = new THREE.BufferAttribute(new Float32Array(MAX * size), size); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  const pos = attr('position', 3), vel = attr('aVel', 3), info = attr('aInfo', 4), shape = attr('aShape', 2);
  for (let i = 0; i < MAX; i++) info.setXYZW(i, -1e6, 1, 1, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: shared,
    vertexShader: /* glsl */ `
      attribute vec3 aVel; attribute vec4 aInfo; attribute vec2 aShape; // born, life, size, kind | growth, alpha
      uniform float uTime, uScale, uUnder; varying float vA, vK, vT, vD, vS, vM, vSoot, vFlat, vFar, vLit, vOver; ${SWELL_GLSL} ${SEEN}
      void main() {
        float age = uTime - aInfo.x, t = age / aInfo.y;
        if (t > 1.0 || age < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; return; } // not in use
        #ifdef EMBERS
        if (abs(aInfo.w - 3.0) > 0.5 && abs(aInfo.w - 9.0) > 0.5 && abs(aInfo.w - 12.0) > 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; return; }
        #endif
        vK = aInfo.w; vSoot = step(7.5, vK); if (vK > 12.5) { vSoot = -2.0; vK = 2.0; } else if (vK > 11.5) { vSoot = 4.0; vK = 3.0; } else if (vK > 10.5) { vSoot = -1.0; vK = 2.0; } else if (vK > 9.5) { vSoot = 3.0; vK = 1.0; } else if (vK > 8.5) { vSoot = 2.0; vK = 3.0; } else if (vSoot > 0.5) vK = 2.0; // glow is a white flash, sheet is water running off a hull, mist is fine spray, billow is thick white smoke that lies on the sea
        vT = t; vS = fract(aInfo.x * 7.13 + aInfo.z * 3.7);
        float drag = vK < 0.5 ? 1.9 : vK > 6.5 ? 1.2 : vK < 1.5 ? 0.25 : vSoot > 3.5 ? 0.01 : vK < 3.5 ? 1.1 : 0.7;
        vec3 p = position + aVel * (1.0 - exp(-drag * age)) / drag;
        if (vK < 0.5) { // small bubbles lag, big ones race ahead, and all of them wander in the wake of the rest
          p.y += age * (1.6 + 2.6 * fract(vS * 9.7) + 0.35 * min(aInfo.z, 3.0));
          p += vec3(sin(age * 1.3 + vS * 40.0 + p.y * 0.12), 0.3 * sin(age * 2.1 + vS * 70.0), cos(age * 1.1 + vS * 55.0 + p.x * 0.1)) * min(0.25 + 0.4 * age, 0.25 + aInfo.z);
        }
        else if (vK < 1.5) p.y -= 4.9 * age * age;
        else if (vK < 2.5) { p.y += age * 0.9; p.x += age * 1.5; }
        else if (vK < 3.5 && vSoot < 3.5) p.y += age * 2.2;
        vA = aShape.y * (1.0 - smoothstep(0.45, 1.0, t)) * (vK > 1.5 && vK < 2.5 ? smoothstep(0.0, 0.1, age) : smoothstep(0.0, 0.06, t));
        if ((vK < 0.5 || vK > 6.5) && p.y > 0.3) vA = 0.0;
        if (vK > 6.5) { p.y += age * 7.5; p.x += sin(age * 2.6 + vS * 30.0) * 0.9; p.z += cos(age * 2.2 + vS * 20.0) * 0.7; if (p.y > -0.3) vA = 0.0; }
        if (vK > 0.5 && vK < 1.5 && p.y < -0.5) vA = 0.0;
        if (vSoot > 2.5 && vSoot < 3.5) vA *= uUnder > 0.5 ? 0.0 : smoothstep(0.2, 1.1, p.y / (aInfo.z * 0.5)); // running water fades out before it meets the sea
        if (vK > 2.5 && vK < 3.5 && position.y < 0.0 && p.y > 0.0) vA = 0.0; // the sea puts it out
        if (vK > 3.5 && vK < 4.5) p.y = 0.35;
        vFlat = vK > 3.5 && vK < 4.5 ? max(0.12, abs(normalize(p - cameraPosition).y)) : 1.0; // foam lies on the water
        if (vK > 4.5 && vK < 5.5) { p.y += age * 2.6; if (p.y > -0.5) vA = 0.0; }
        if (vK > 5.5 && vK < 6.5) { p += vec3(sin(age * 0.9 + p.y * 0.35), 0.5 * sin(age * 0.7 + p.x * 0.4), cos(age * 0.8 + p.z * 0.35)) * 0.14 * age; if (p.y > -0.5) vA = 0.0; }
        if (uUnder > 0.5 && vSoot < -0.5 && p.y > 0.0) vA = 0.0; // spray in the air can't be made out from below
        vM = uUnder > 0.5 && (vK < 2.5 || vK > 3.5) ? seen(p) : 1.0; // fire makes its own light
        { float q = distance(p, uFlare.xyz) / uReach; vLit = uFlare.w * exp(-pow(abs(q), 2.0)); } // a blast lights the bubbles around it
        vec4 mv = viewMatrix * vec4(p, 1.0); vD = -mv.z;
        gl_Position = vA > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
        if (vA > 0.0 && vFlat > 0.99) { // drawn a little in front of itself, so a hull does not slice it in a hard line
          float wide = aInfo.z * (vK < 0.5 ? 2.7 : 1.0) * (1.0 + aShape.x * t), z = mv.z + min(min(wide * 0.45, 2.2), vD * 0.4);
          vec4 q = projectionMatrix * vec4(mv.xy, z, 1.0); gl_Position.z = q.z / q.w * gl_Position.w;
        }
        vOver = 9.0; if (vSoot < -0.5 && uUnder < 0.5) { float wide = aInfo.z * (1.0 + aShape.x * t); vOver = (p.y - (uWaves > 0 ? swell(p.xz).x : 0.0)) / wide + 9.0 * (1.0 - smoothstep(5.0, 14.0, wide)); } // mist: how far its middle is above the sea, for its own width. Small puffs, such as splashes of shells, stay as they are
        gl_PointSize = min(aInfo.z * (vK < 0.5 ? 2.7 : 1.0) * (1.0 + aShape.x * t) * uScale / max(vD, 1.0), 460.0);
        vFar = smoothstep(130.0, 30.0, gl_PointSize); // too small to show single bubbles, so it is drawn as churned water
        if (vK < 0.5 || (vK > 4.5 && vK < 5.5) || vK > 6.5) vA *= smoothstep(1.5, 9.0, vD); // nothing pops against the lens
        if (vK > 5.5 && vK < 6.5) { vA *= clamp(gl_PointSize / 1.6, 0.6, 1.0); gl_PointSize = max(gl_PointSize, 1.6); vA *= 0.3 + 0.7 * smoothstep(10.0, 130.0, vD); }
      }`,
    fragmentShader: /* glsl */ `
      varying float vA, vK, vT, vD, vS, vM, vSoot, vFlat, vFar, vLit, vOver; uniform vec3 uFog, uAir; uniform float uFogDensity, uLight, uUnder; uniform sampler2D uNoise, uFizz;
      void main() {
        vec2 q = gl_PointCoord - 0.5; q.y /= vFlat; float d = length(q) * 2.0; if (d > 1.0) discard;
        vec3 c; float a;
        if (vK < 0.5) { // a cluster, thinning out as it ages
          float w = (vS - 0.5) * 1.1, cw = cos(w), sw = sin(w); vec2 u = mat2(cw, -sw, sw, cw) * q; if (fract(vS * 31.0) > 0.5) u.x = -u.x;
          vec2 cell = vec2(floor(fract(vS * 17.0) * 2.0), floor(fract(vS * 53.0) * 2.0));
          vec4 b = texture2D(uFizz, (clamp(u, -0.49, 0.49) + 0.5 + cell) * 0.5);
          a = b.a * smoothstep(1.0, 0.75, d); a = max(0.0, a - vT * 0.25) * 1.25;
          a = mix(a, pow(1.0 - d, 1.4) * (0.62 - 0.3 * vT) * (0.6 + 0.6 * fract(vS * 91.0)), vFar); b.r = mix(b.r, 0.45 + 0.4 * fract(vS * 47.0), vFar);
          c = mix(vec3(0.16, 0.34, 0.4), vec3(0.86, 0.95, 0.96), smoothstep(0.1, 0.85, b.r));
        }
        else if (vK > 6.5) { // a pocket of air: a wobbling cap, silvered where it mirrors the light above
          float n = texture2D(uNoise, gl_PointCoord * 0.3 + vec2(vS * 9.0, vT * 1.1)).r, n2 = texture2D(uNoise, gl_PointCoord * 0.8 + vec2(vT * 1.7, vS * 5.0)).r;
          vec2 e = vec2(q.x, q.y * 1.5 + 0.06 + q.x * q.x * -1.1) * 2.1; float r = length(e) + (n - 0.5) * 0.75;
          float up = clamp(-e.y * 0.8 + 0.45 + (n2 - 0.5) * 1.5, 0.0, 1.0);
          a = smoothstep(0.9, 0.66, r) * (0.1 + 0.3 * smoothstep(0.3, 0.8, r) + 0.6 * up * up);
          c = mix(vec3(0.3, 0.52, 0.58), vec3(0.88, 0.96, 0.97), smoothstep(0.35, 0.95, up * 0.8 + 0.35 * smoothstep(0.5, 0.8, r)));
        }
        else if (vK < 1.5) { // spray: ragged clots of drops
          vec4 b = texture2D(uFizz, (q * 0.9 + 0.5 + vec2(floor(fract(vS * 17.0) * 2.0), floor(fract(vS * 53.0) * 2.0))) * 0.5);
          a = smoothstep(1.0, 0.2, d) * (0.5 * smoothstep(1.0, 0.0, d) + b.a * 0.5 * (1.0 - vFar)); b.r = mix(b.r, 0.7, vFar); c = mix(vec3(0.76, 0.85, 0.89), vec3(0.97, 0.99, 1.0), b.r);
          if (vSoot > 2.5) { // a thin falling streak
            float n = texture2D(uNoise, vec2(q.x * 1.6 + vS * 9.0, q.y * 0.22 + vS * 5.0 - vT * 0.2)).r;
            a = smoothstep(1.0, 0.1, length(vec2(q.x * 5.0 + (n - 0.5) * 1.6, q.y * 2.0))) * smoothstep(0.25, 0.6, n); c = vec3(0.86, 0.93, 0.96);
          }
        }
        else if (vK < 2.5) { // billowing smoke, lit from the sun's side
          vec2 r = q * mat2(cos(vS * 6.28), -sin(vS * 6.28), sin(vS * 6.28), cos(vS * 6.28));
          float n = texture2D(uNoise, r * 0.34 + vS * 7.0 + vT * 0.05).r, m = texture2D(uNoise, r * 1.1 + vS * 3.0 - vT * 0.08).r, k = n * 0.62 + m * 0.38; if (vSoot < -0.5 && vSoot > -1.5) k = 0.5 + (k - 0.5) * 1.9;
          a = smoothstep(0.95, 0.15, d + (k - 0.5) * 1.7) * smoothstep(1.0, 0.8, d) * 0.9;
          float lit = smoothstep(-0.5, 0.5, -q.y * 0.95 - q.x * 0.4 + (k - 0.5) * 1.5);
          c = mix(mix(vec3(0.52, 0.55, 0.58), vec3(0.94, 0.93, 0.91), lit), mix(vec3(0.045, 0.042, 0.04), vec3(0.30, 0.28, 0.26), lit) + 0.12 * vT, max(0.0, vSoot));
          if (vSoot < -1.5) { a *= smoothstep(0.0, 0.45, vOver - q.y + (k - 0.5) * 0.3); c = mix(vec3(0.69, 0.73, 0.78), vec3(1.0, 0.99, 0.975), lit); } else if (vSoot < -0.5) { a *= smoothstep(0.22, 0.62, k + 0.25 * (1.0 - d)) * smoothstep(0.02, 0.38, vOver - q.y + (k - 0.5) * 0.25); /* it thins out towards the water instead of being cut by it */ c = mix(vec3(0.68, 0.78, 0.84), vec3(0.97, 0.99, 1.0), lit); }
        }
        else if (vK < 3.5) { // fire: torn tongues, white-hot at first, ending as soot
          float n = texture2D(uNoise, gl_PointCoord * 0.3 + vec2(vS * 7.0, vT * 0.35)).r, n2 = texture2D(uNoise, gl_PointCoord * 0.75 + vec2(vT * 0.5, vS * 3.0)).r, k = n * 0.65 + n2 * 0.35;
          a = smoothstep(0.95, 0.25, d + (k - 0.5) * 1.9 + vT * 0.35); if (vSoot > 1.5) { a = (1.0 - d) * (1.0 - d) * 1.6; } float heat = clamp(1.25 - vT * 1.5 - d * 0.55 + (k - 0.5) * 1.6, 0.0, 1.0);
          c = mix(mix(vec3(0.07, 0.05, 0.045), vec3(0.8, 0.2, 0.03), smoothstep(0.08, 0.4, heat)), mix(vec3(1.0, 0.58, 0.16), vec3(1.0, 0.95, 0.8), smoothstep(0.65, 1.0, heat)), smoothstep(0.35, 0.7, heat));
          #ifdef EMBERS
          if (vSoot < 1.5) a *= smoothstep(0.12, 0.45, heat); // its soot does not shine
          #endif
          if (vSoot > 1.5) c = vSoot > 3.5 ? vec3(1.0, 0.74, 0.38) : vec3(0.86, 0.96, 1.0);
        }
        else if (vK < 4.5) { // foam: lace that opens up as it dies
          float n = texture2D(uNoise, q * 0.42 + vS * 5.0).g * 0.6 + texture2D(uNoise, q * 1.3 + vS * 3.0).g * 0.4;
          a = smoothstep(1.0, 0.2, d) * smoothstep(0.24 + vT * 0.3, 0.52 + vT * 0.26, n); c = vec3(0.86, 0.92, 0.94); if (uUnder > 0.5) { c = vec3(0.36, 0.68, 0.76); a *= 0.5; } } // from below it only dims the light
        else if (vK > 5.5 && vK < 6.5) { a = smoothstep(1.0, 0.0, d); c = vec3(0.4, 0.78, 0.84); }
        else { // water churned white, billowing like smoke
          float n = texture2D(uNoise, gl_PointCoord * 0.2 + vS * 7.0 + vT * 0.06).r * 0.65 + texture2D(uNoise, gl_PointCoord * 0.62 - vT * 0.1 + vS * 3.0).r * 0.35;
          a = smoothstep(0.95, -0.25, d + (n - 0.5) * 3.4) * smoothstep(1.0, 0.0, d) * 1.9;
          c = mix(vec3(0.17, 0.44, 0.52), vec3(0.78, 0.93, 0.95), smoothstep(-0.5, 0.55, -q.y * 0.35 + (n - 0.5) * 2.2)) * (1.0 - 0.25 * vT);
        }
        if (vK < 0.5 || vK > 6.5) c *= 0.1 + 0.9 * max(uLight, vLit); else if (vK > 4.5) c *= 0.45 + 0.55 * max(uLight, vLit);
        c *= mix(vec3(1.0), vec3(0.42, 0.88, 1.0), min(1.0, vLit * 1.5) * (1.0 - uLight));
        if (vK < 2.5 || vK > 3.5) c *= uAir; // fire gives its own light
        float f = exp(-pow(vD * uFogDensity, 2.0));
        gl_FragColor = vec4(mix(uFog, c, f) * vM, a * vA * (0.25 + 0.75 * f) * min(1.0, vM * 1.6));
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 6;
  // At dusk whatever burns is drawn once more after the dimming, at its full brightness
  const burning = glows(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: shared, vertexShader: mat.vertexShader, fragmentShader: mat.fragmentShader, defines: { EMBERS: 1 } }));
  const embers = new THREE.Points(geo, burning); embers.frustumCulled = false; embers.renderOrder = 6; embers.visible = false;
  scene.add(points, embers);

  let next = 0, first = -1, count = 0, whole = false;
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
      if (!whole && first + count <= MAX) a.addUpdateRange(first * a.itemSize, count * a.itemSize);
      else a.addUpdateRange(0, MAX * a.itemSize);
      a.needsUpdate = true;
    }
    first = -1; count = 0; whole = false;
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
  // The gas from an underwater blast: a ball that swells in a quarter of a second, is squeezed back by the
  // sea, swells again and breaks up into foam. It is one mesh, so it costs far less than a cloud of points.
  const gasMaterial = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...shared, uAge: { value: 0 }, uSeed: { value: Math.random() * 9 } },
    vertexShader: /* glsl */ `
      uniform float uAge, uSeed; uniform sampler2D uNoise; varying vec3 vN, vV; varying float vL, vF; varying vec2 vU;
      void main() {
        vec3 n = normalize(position); vU = vec2(atan(n.z, n.x) / 6.2832, n.y * 0.5) ; float turn = abs(vU.x) * 2.0; // mirrored, so there is no seam
        float a = texture2D(uNoise, vec2(turn * 0.4, vU.y * 0.6) + uSeed).r, b = texture2D(uNoise, vec2(turn * 1.3, vU.y * 1.9 - uAge * 0.15) + uSeed * 1.7).r;
        vL = a * 0.6 + b * 0.4; vec3 p = position * (1.0 + (vL - 0.5) * (0.5 + 1.5 * uAge));
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * n); vV = normalize(-mv.xyz); vF = -mv.z; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAge, uSeed, uLight, uFogDensity; uniform vec3 uFog, uAir; uniform sampler2D uNoise; varying vec3 vN, vV; varying float vL, vF; varying vec2 vU;
      void main() {
        vec2 u = vec2(abs(vU.x) * 2.0, vU.y); float n = texture2D(uNoise, u * vec2(2.2, 2.8) + uSeed - vec2(0.0, uAge * 0.3)).r, f = texture2D(uNoise, u * vec2(6.0, 7.0) + uSeed).g;
        float face = abs(dot(normalize(vN), normalize(vV))), rim = 1.0 - face, up = 0.5 + 0.5 * normalize(vN).y, foam = smoothstep(0.42, 0.7, n * 0.6 + f * 0.25 + rim * 0.3 + uAge * 0.12);
        vec3 c = mix(vec3(0.05, 0.16, 0.2), vec3(0.5, 0.74, 0.8), up * 0.7 + (vL - 0.5)); // a dark, glassy cavity, mirrored where it faces up
        c = mix(c, vec3(0.88, 0.97, 0.98), foam); c *= (0.18 + 0.82 * uLight) * uAir;
        c += vec3(0.9, 0.97, 1.0) * 1.6 * exp(-uAge * 16.0); // lit from inside for an instant
        float a = (0.55 + 0.45 * foam) * smoothstep(0.0, 0.35, face) * (1.0 - smoothstep(0.55, 1.0, uAge + (n - 0.5) * 0.5));
        gl_FragColor = vec4(mix(uFog, c, exp(-pow(vF * uFogDensity, 2.0))), a);
      }`,
  });
  function gas(x, y, z, r) {
    const m = new THREE.Mesh(ball, gasMaterial());
    m.position.set(x, y, z); m.rotation.y = Math.random() * 6.28; m.renderOrder = 5; m.frustumCulled = false; scene.add(m);
    live.push({ t: 0, time: 1.5, step: (t) => {
      const s = t * 1.5, size = s < 0.26 ? 0.15 + 0.85 * Math.sin((s / 0.26) * 1.571) : s < 0.7 ? 0.76 + 0.24 * Math.cos(((s - 0.26) / 0.44) * 3.142) : 0.52 + 0.5 * Math.sin(((s - 0.7) / 0.8) * 1.571);
      m.scale.setScalar(r * size); m.position.y = Math.min(-r * size * 0.7, y + s * 4); m.material.uniforms.uAge.value = t;
    }, end: () => { scene.remove(m); m.material.dispose(); } });
  }
  // A fixed set of lights, because adding lights later makes every material recompile
  const lamps = Array.from({ length: 2 }, () => { const l = new THREE.PointLight(0xffd9a0, 0, 500, 1.2); scene.add(l); return l; });
  let lamp = 0; const at = new THREE.Vector3(), suns = new Set(); // suns: the light of each nuclear blast on the sea
  function flash(x, y, z, power, time, color = 0xffd9a0) {
    if (y > -1 && power < 300000) { // not a nuclear blast, nor one under water, which is what lights the dark there
      blink(x, Math.max(y, 2), z, color, Math.min(240, 14 + Math.sqrt(power) * 0.7), Math.min(9, 0.5 + Math.sqrt(power) / 32), time, true); // these lamps reach whatever is solid, and this the water
      power /= 1 + dark() * (1.1 + power / 12000); // eyes and cameras that are used to the dark would see nothing but white
    }
    const eye = shared.uEye.value, felt = (p, q) => q / (1 + p.distanceToSquared(eye) / 1e5); let l = lamps[lamp++ % lamps.length];
    if (l.intensity > 0) { const now = lamps.map((o) => felt(o.position, o.intensity)), weak = now[0] <= now[1] ? 0 : 1; if (now[weak] > felt(at.set(x, y, z), power)) return; l = lamps[weak]; } // both are taken: the one that matters least goes out
    l.position.set(x, y, z); l.color.set(color);
    const mine = {}; l.userData.owner = mine;
    if (y < 0 && power > 5000) shared.uFlare.value.set(x, y, z, 0); // a blast lights up the water around it
    const flare = y < 0 && power > 5000 ? Math.min(1.1, power / 9000) : 0;
    live.push({ t: 0, time, step: (t) => { if (l.userData.owner !== mine) return; l.intensity = power * (1 - t) ** 2; if (flare) shared.uFlare.value.w = flare * (1 - t) ** 1.5; }, end: () => { if (l.userData.owner !== mine) return; l.intensity = 0; if (flare) shared.uFlare.value.w = 0; } });
  }

  let thrown = null; // what draws the body of a big column (fireballs.js)
  function column(x, z, k) { // water thrown up by a shallow blast
    thrown?.(x, z, k); const drop = thrown && k > 0.35 ? 0.42 : 1; // round it only loose drops are left to do
    for (let i = 0; i < 520 * k; i++) { // jets of white water, highest in the middle, falling back as rain
      const a = Math.random() * 6.28, q = Math.random(), r = q * 10 * k, s = rand(1, 9) * (0.3 + q);
      emit('spray', x + Math.cos(a) * r, 0, z + Math.sin(a) * r, Math.cos(a) * s, rand(10, 58 - 26 * (drop < 1)) * Math.sqrt(k) * (1 - 0.72 * q), Math.sin(a) * s, rand(1.2, 4.5) * k * drop, rand(2.5, 6.5) * (drop < 1 ? 0.62 : 1), 1.6, 0.6);
    }
    for (let i = 0; i < 60 * k; i++) { const h = Math.random(); emit('mist', x + rand(-5, 5) * k, h * 16 * k, z + rand(-5, 5) * k, rand(-3, 3), (8 + h * 26) * Math.sqrt(k), rand(-3, 3), rand(4, 8) * k, rand(2.5, 5.5), 1.9, 0.42); } // hanging mist
    foamPatch(x, z, 26 * k, 60);
  }
  function foamPatch(x, z, r, n) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * r; emit('foam', x + Math.cos(a) * q, 0.3, z + Math.sin(a) * q, Math.cos(a) * 3, 0, Math.sin(a) * 3, rand(3, 9), rand(5, 11), 1.4, 0.4); }
  }

  const cloud = createCloud(scene, terrain);
  // A nuclear burst on the surface: a blinding flash, a cloud that climbs and rolls over into a cap (nuclear.js), a wall of mist racing out across the sea, and a shock that goes down into the water
  function nuclear(x, y, z) {
    const eye = shared.uEye.value, share = Math.hypot(x - eye.x, z - eye.z) > 2600 ? 0.6 : 1; // from the far side fewer specks do
    const ring = (n, make) => { for (let i = 0; i < n * share; i++) { const a = Math.random() * 6.28; make(Math.cos(a), Math.sin(a), Math.random()); } }, top = Math.max(y, 0);
    flash(x, top + 60, z, 400000, 3.5, 0xfff0d6);
    const sun = { x, z, w: 0 }; suns.add(sun); // the light reaches far down
    live.push({ t: 0, time: 5, step: (t) => { sun.w = 14 * (1 - t) ** 3; }, end: () => { suns.delete(sun); shared.uFlare.value.w = 0; } });
    shell(x, -2, z, 0xbfe6f0, { radius: 1500, time: 1.6, start: 20, power: 7, strength: 0.2, ease: 0.9 });
    cloud.start(x, top, z);
    if (y < 1) startTide(x, z);
    ring(560, (c, s, q) => { const v = 60 + 420 * Math.sqrt(q) * rand(0.75, 1.1), h = rand(0, 1) ** 2; emit('mist', x + c * 20, 4 + h * 40, z + s * 20, c * v, 4 + h * 60, s * v, rand(18, 60) * (1 - 0.4 * h), rand(6, 15), 1.6, 0.42); });
    ring(260, (c, s, q) => { const v = 90 + 260 * q; emit('foam', x + c * 15, 0.3, z + s * 15, c * v, 0, s * v, rand(14, 34), rand(6, 13), 1.6, 0.55); });
    if (y < 1) { // over water: a column of sea goes up with it, and a hollow full of foam is left below
      ring(520, (c, s, q) => emit('spray', x + c * 45 * q, 0, z + s * 45 * q, c * rand(4, 40), rand(40, 150) * (1 - 0.6 * q), s * rand(4, 40), rand(2, 6), rand(3, 6), 1.5, 0.28));
      burst('cloud', 240, x, -22, z, 130, 42, 9, { growth: 1.6, alpha: 0.42, spread: 30 });
      burst('bubble', 700, x, -30, z, 170, 5, 10, { growth: 0.8, alpha: 0.85, spread: 25 });
      burst('pocket', 26, x, -25, z, 70, 10, 5, { growth: 0.6, alpha: 0.9, spread: 20 });
    } else burst('soot', 120, x, top + 5, z, 80, 24, 9, { growth: 2, up: 70, alpha: 0.85, spread: 12 });
  }

  return {
    emit, burst, foamPatch, flash, set onColumn(f) { thrown = f; },
    cloudAt: (x, y, z, age) => cloud.start(x, y, z, age), warm: (renderer, camera) => cloud.warm(renderer, camera),
    // Everything within r metres is gone: the cavity of a deep blast has swallowed it
    swallow(x, y, z, r) { for (let i = 0; i < MAX; i++) if (Math.hypot(pos.getX(i) - x, pos.getY(i) - y, pos.getZ(i) - z) < r) info.setY(i, 0.001); whole = true; count = Math.max(count, 1); if (first < 0) first = 0; },
    samples: () => [shellMaterial(0xffffff, 1, 1), gasMaterial()].map((m) => new THREE.Mesh(ball, m)).concat(cloud.samples()), // see warm.js
    explosion(x, y, z, kind) {
      if (kind === 'nuclear') { nuclear(x, y, z); return; }
      if (kind === 'land') { // a warhead against rock: fireball, earth thrown up and a tall column of smoke
        flash(x, y + 4, z, 120000, 0.6);
        burst('fire', 120, x, y + 4, z, 30, 13, 1.1, { growth: 1.5, up: 26, spread: 3 });
        burst('soot', 90, x, y + 3, z, 26, 9, 5, { growth: 2.6, up: 20, alpha: 0.85, spread: 4 });
        for (let i = 0; i < 150; i++) { const a = Math.random() * 6.28, v = rand(6, 46); emit('soot', x, y + 1, z, Math.cos(a) * v, rand(14, 58) * (1 - v / 90), Math.sin(a) * v, rand(0.8, 3), rand(1.2, 3), 2.2, 0.9); } // earth thrown out
        for (let i = 0; i < 110; i++) { const h = Math.random(); emit(Math.random() < 0.65 ? 'soot' : 'smoke', x + rand(-6, 6), y + h * 12, z + rand(-6, 6), rand(-4, 4), 10 + h * 34, rand(-4, 4), rand(5, 10), rand(8, 15), 2.8, 0.7); }
        return;
      }
      if (kind === 'puff') { // an anti-missile missile that missed blows itself up
        flash(x, y, z, 9000, 0.2, 0xfff0d8); emit('glow', x, y, z, 0, 0, 0, 10, 0.1, 0.6, 1);
        burst('soot', 14, x, y, z, 9, 3, 2.6, { growth: 2, alpha: 0.6, spread: 1 }); burst('smoke', 10, x, y, z, 7, 3, 2.6, { growth: 2, alpha: 0.4, spread: 1 });
        return;
      }
      if (kind === 'intercept') { // a missile hit in the air: one hard white flash, then black smoke thrown out in streaks
        flash(x, y, z, 90000, 0.35, 0xfff2dc); emit('glow', x, y, z, 0, 0, 0, 58, 0.14, 0.7, 1); emit('glow', x, y, z, 0, 0, 0, 26, 0.24, 0.4, 1);
        burst('fire', 60, x, y, z, 30, 7, 0.55, { growth: 1.5 });
        for (let i = 0; i < 16; i++) { const a = Math.random() * 6.28, b = Math.acos(rand(-1, 1)), v = rand(24, 70); for (let j = 1; j < 24; j++) { const w = v * Math.random() ** 0.8, o = () => rand(-1.6, 1.6); emit('soot', x, y, z, Math.sin(b) * Math.cos(a) * w + o(), Math.cos(b) * w + o(), Math.sin(b) * Math.sin(a) * w + o(), rand(1.4, 3.4) * (1.2 - w / 110), rand(1.6, 4.2), 2.4, 0.42); } }
        burst('soot', 70, x, y, z, 17, 8, 6.5, { growth: 2.4, up: 4, alpha: 0.85 }); burst('smoke', 16, x, y, z, 13, 9, 5, { growth: 2.4, up: 4, alpha: 0.3 });
        return;
      }
      if (kind === 'pop') { // a rocket on a ship's deck
        flash(x, y, z, 30000, 0.3); burst('fire', 40, x, y, z, 14, 4.5, 0.7, { growth: 1.5 }); burst('soot', 26, x, y, z, 12, 5, 4, { growth: 2.4, up: 6, alpha: 0.75 });
        return;
      }
      if (kind === 'air' || y > 1) {
        flash(x, y, z, 90000, 0.5);
        burst('fire', 90, x, y, z, 26, 10, 1, { growth: 1.5 });
        burst('soot', 60, x, y, z, 20, 11, 6, { growth: 2.6, up: 7, alpha: 0.8 }); burst('smoke', 40, x, y, z, 14, 13, 6, { growth: 2.6, up: 6, alpha: 0.5 });
        return;
      }
      const k = kind === 'missile' || kind === 'mine' ? 1.35 : kind === 'rocket' ? 0.72 : 1;
      flash(x, y, z, 11000 * k, 0.3, 0xe4f4ff);
      emit('glow', x, y, z, 0, 0, 0, 44 * k, 0.16, 0.8, 1);
      shell(x, y, z, 0xbfe6f0, { radius: 210 * k, time: 0.3, start: 5, power: 6, strength: 0.16, ease: 0.8 }); // the shock wave, gone in a blink
      gas(x, y, z, 17 * k);
      burst('soot', 16, x, y, z, 22 * k, 5, 3, { growth: 1.8, alpha: 0.3, spread: 7 }); // burnt explosive and dirt
      burst('cloud', 96 * k, x, y, z, 42 * k, 12 * k, 4.8, { growth: 1.6, up: 9, alpha: 0.42, spread: 9 });
      burst('bubble', 300 * k, x, y, z, 58 * k, 2.4, 6, { growth: 0.9, up: 16, alpha: 0.85, spread: 9 });
      burst('bubble', 60, x, y, z, 24 * k, 4.6, 4.4, { growth: 0.7, up: 12, alpha: 0.8, spread: 9 });
      burst('pocket', 12 * k, x, y, z, 16 * k, 4.2, 4, { growth: 0.6, up: 9, alpha: 0.9, spread: 9 });
      if (y > -75) column(x, z, k * (1 - -y / 110));
    },
    // The gas charge that throws a decoy's canister out: a jet of churned water and bubbles along the way it leaves (`d`), which the
    // sea soon stops, two pockets of air that wobble up, and small bubbles that dribble from the mouth. vx, vz: the boat's own speed
    podOut(x, y, z, d, vx, vz, first) {
      if (first) flash(x + d.x * 5, y + d.y * 5, z + d.z * 5, 620, 0.5, 0x7fdcff);
      const jet = (kind, n, from, to, wide, size, life, growth, alpha, keep = 0.6) => {
        for (let i = 0; i < n; i++) {
          const v = rand(from, to), s = Math.random() * 0.9, w = wide * (0.3 + v / to);
          emit(kind, x + d.x * s + rand(-0.1, 0.1), y + d.y * s + rand(-0.1, 0.1), z + d.z * s + rand(-0.1, 0.1), d.x * v + rand(-w, w) + vx * keep, d.y * v + rand(-w, w), d.z * v + rand(-w, w) + vz * keep, size * rand(0.6, 1.4), life * rand(0.6, 1.3), growth, alpha);
        }
      };
      jet('cloud', 7, 2, 13, 0.9, 0.55, 1.1, 2.4, 0.3);
      jet('bubble', 34, 3, 26, 1.5, 0.2, 1.5, 0.9, 0.75);
      jet('pocket', 1, 3, 9, 1.2, 0.75, 1.8, 0.5, 0.8);
      jet('bubble', 9, 0.2, 2.2, 0.5, 0.11, 2.8, 0.4, 0.6, 0.9);
    },
    implosion(x, y, z, line, ball) {
      flash(x, y, z, 5200, 0.3, 0xd8efff); flash(x, y + 6, z, 2600, 0.9, 0x86d4ff);
      shell(x, y, z, 0xbfe6f0, { radius: 420, time: 0.75, start: 12, power: 6, strength: 0.22, ease: 0.8 });
      burst('pocket', 40, x, y, z, 26, 5, 5, { growth: 0.6, up: 12, alpha: 0.9, spread: 14 });
      line(260, (a, b, c) => { const [i, j, k] = ball(), v = rand(20, 85); emit('cloud', a, b, c, i * v, j * v + 6, k * v, rand(5, 13), rand(2.5, 6), 1.7, 0.26); });
      line(800, (a, b, c) => { const [i, j, k] = ball(), v = rand(25, 120); emit('bubble', a, b, c, i * v, j * v + 8, k * v, rand(0.8, 3), rand(3, 7), 0.8, 0.85); });
    },
    splash(x, z, k = 0.45) { column(x, z, k); },
    // A canister is thrown out of its tube: a short tongue of fire at the mouth, and grey smoke that rolls on ahead and hangs
    puff(p, d) {
      flash(p.x + d.x, p.y + d.y, p.z + d.z, 1500, 0.11, 0xffd29a); emit('glow', p.x + d.x * 0.5, p.y + d.y * 0.5, p.z + d.z * 0.5, 0, 0, 0, 2.6, 0.08, 0.4, 1);
      for (let i = 0; i < 12; i++) { const k = Math.random(), v = 26 * k; emit('fire', p.x + d.x * k * 1.6, p.y + d.y * k * 1.6, p.z + d.z * k * 1.6, d.x * v + rand(-1, 1), d.y * v + rand(-1, 1), d.z * v + rand(-1, 1), rand(0.45, 0.95) * (1.15 - k * 0.6), rand(0.05, 0.11), 1.1, 1); }
      for (let i = 0; i < 20; i++) { const v = rand(2, 17); emit('smoke', p.x + d.x * rand(0.2, 1.4), p.y + d.y * rand(0.2, 1.4), p.z + d.z * rand(0.2, 1.4), d.x * v + rand(-1.6, 1.6), d.y * v + rand(-1, 1.6), d.z * v + rand(-1.6, 1.6), rand(0.35, 0.9), rand(1.1, 2.6), 2.6, 0.42); }
    },
    // A motor that burns inside an open tube: a flame out of the front, and out of the back a long, wide blast with a haze that hangs over the deck.
    // p: the mouth, back: the other end, or null for a tube that is shut there, d: the way it goes. The flames themselves are the launcher's (defence.js)
    backblast(p, back, d) {
      const n = d.clone().negate(), wide = (k) => rand(-k, k); if (back) flash(back.x + n.x * 3, back.y + n.y * 3 + 0.6, back.z + n.z * 3, 2600, 0.2, 0xffa850); else flash(p.x + d.x, p.y + d.y, p.z + d.z, 1200, 0.14, 0xffc890);
      if (back) for (let i = 0; i < 60; i++) { const k = Math.random(), v = 6 + 34 * k; emit('mist', back.x + n.x * k * 5 + wide(0.2 + k * 0.6), back.y + n.y * k * 5 + wide(0.2 + k * 0.4), back.z + n.z * k * 5 + wide(0.2 + k * 0.6), n.x * v + wide(3.5), n.y * v * 0.5 + rand(0, 2.6), n.z * v + wide(3.5), rand(0.45, 1.3), rand(1.3, 3.4), 2.6, 0.42); }
      for (let i = 0; i < 20; i++) { const v = rand(1, 15); emit('mist', p.x + d.x * rand(0, 1), p.y + d.y * rand(0, 1), p.z + d.z * rand(0, 1), d.x * v + wide(1.8), d.y * v + rand(-0.4, 1.8), d.z * v + wide(1.8), rand(0.35, 0.9), rand(1, 2.6), 2.4, 0.34); }
    },
    // A missile leaves its tube in a ball of gas
    eject(x, y, z) { burst('cloud', 46, x, y, z, 11, 6, 2.6, { growth: 1.7, up: 12, alpha: 0.4, spread: 3 }); burst('bubble', 260, x, y, z, 15, 1.7, 4, { up: 14, alpha: 0.8, spread: 4 }); },
    // A nuclear missile is pushed out of its silo by steam: a skirt of gas spreads from the mouth and the missile stands clear of it
    silo(x, y, z) {
      flash(x, y + 1, z, 1400, 0.3, 0xcfeaff);
      for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, v = rand(5, 12); emit('cloud', x + Math.cos(a) * 1.6, y + rand(-1, 1), z + Math.sin(a) * 1.6, Math.cos(a) * v, rand(1, 7), Math.sin(a) * v, rand(2.2, 4), rand(1.8, 3), 1.8, 0.3); }
      for (let i = 0; i < 230; i++) { const a = Math.random() * 6.28, v = rand(3, 13), up = Math.random(); emit('bubble', x + Math.cos(a) * 1.5, y + rand(-1, 2), z + Math.sin(a) * 1.5, Math.cos(a) * v * (1.1 - up * 0.6), rand(2, 6) + up * 15, Math.sin(a) * v * (1.1 - up * 0.6), rand(0.6, 1.9), rand(2, 4.5), 1.2, 0.7); }
    },
    // It drags a dome and a plume of water up with it
    breach(x, z, small) {
      if (small) { // something slim, out in an instant
        for (let i = 0; i < 170; i++) { const a = Math.random() * 6.28, q = Math.random(); emit('spray', x + Math.cos(a) * q * 1.6, 0, z + Math.sin(a) * q * 1.6, Math.cos(a) * rand(1, 5) * (0.3 + q), rand(6, 27) * (1 - q * 0.65), Math.sin(a) * rand(1, 5) * (0.3 + q), rand(0.3, 1.3), rand(1.2, 3), 1.1, rand(0.3, 0.7)); }
        burst('mist', 9, x, 2, z, 4, 3, 2.4, { growth: 1.8, up: 10, alpha: 0.35, spread: 1 }); foamPatch(x, z, 7, 34);
        return;
      }
      for (let i = 0; i < 520; i++) {
        const a = Math.random() * 6.28, q = Math.random(), up = rand(5, 30) * (1 - q * 0.65);
        emit('spray', x + Math.cos(a) * q * 5, 0, z + Math.sin(a) * q * 5, Math.cos(a) * rand(1, 8) * (0.3 + q), up, Math.sin(a) * rand(1, 8) * (0.3 + q), rand(0.4, 2.2), rand(1.6, 4), 1.1, rand(0.3, 0.75));
      }
      burst('mist', 26, x, 2, z, 7, 5, 3.2, { growth: 1.8, up: 9, alpha: 0.4, spread: 3 });
      foamPatch(x, z, 17, 90);
    },
    // The booster lights just above the sea and blasts smoke out across it
    ignite(x, y, z, big) {
      flash(x, y, z, big ? 3000 : 5000, big ? 1.4 : 0.6, 0xffc27a);
      burst('fire', 16, x, y - 5, z, 9, 3, 0.25, { growth: 1.6, spread: 2 });
      for (let i = 0; i < (big ? 200 : 130); i++) { const a = Math.random() * 6.28, v = rand(8, 34) * (big ? 1.7 : 1); emit('smoke', x + Math.cos(a) * 2, rand(0.5, Math.max(1, y)), z + Math.sin(a) * 2, Math.cos(a) * v, rand(0, 5), Math.sin(a) * v, rand(3, 7), rand(7, 14), 2.6, 0.55); }
      if (!big) return;
      emit('glow', x, y - 6, z, 0, 0, 0, 34, 0.16, 0.5, 0.9); // the motor catches, flattens the sea and boils it to steam
      for (let i = 0; i < 130; i++) { const a = Math.random() * 6.28, v = rand(18, 46); emit('mist', x + Math.cos(a) * 5, rand(0.5, 2.5), z + Math.sin(a) * 5, Math.cos(a) * v, rand(0, 7), Math.sin(a) * v, rand(3, 6), rand(2.5, 5), 2.2, 0.42); }
      foamPatch(x, z, 26, 60);
    },
    // A naval gun: a tongue of fire along the barrel and a hard flash
    muzzle(x, y, z, dx, dz) {
      flash(x, y, z, 14000, 0.12, 0xffd9a0); emit('glow', x + dx * 2, y, z + dz * 2, 0, 0, 0, 7, 0.07, 0.4, 1);
      for (let i = 0; i < 34; i++) { const k = Math.random(); emit('fire', x + dx * k * 7, y + k * 0.8, z + dz * k * 7, dx * 34 * k + rand(-3, 3), rand(-2, 4), dz * 34 * k + rand(-3, 3), rand(1.6, 3.4) * (1.1 - k * 0.6), rand(0.1, 0.26), 1.2, 1); }
    },
    ping(x, y, z, own, reach = 1300) { shell(x, y, z, own === 'whale' ? 0x9fe8d8 : own ? 0x8fd0ff : 0xff6a4a, { radius: reach, time: reach / WAVE_SPEED, start: 8, power: 4, strength: own ? 0.24 : 0.42 }); },
    update(dt, height, fov, under, steps, eye) {
      cloud.update(dt, under, steps, eye); embers.visible = evening();
      shared.uScale.value = height / (2 * Math.tan((fov * Math.PI) / 360));
      for (let i = live.length - 1; i >= 0; i--) {
        const f = live[i];
        f.t += dt / f.time;
        if (f.t >= 1) { f.end(); live.splice(i, 1); } else f.step(f.t);
      }
      if (suns.size) { let best = null, most = -1; for (const s of suns) { const k = s.w / (1 + ((s.x - eye.x) ** 2 + (s.z - eye.z) ** 2) / 4e5); if (k > most) { most = k; best = s; } } shared.uFlare.value.set(best.x, -8, best.z, best.w); }
      flush();
    },
    blaze: () => cloud.light(),
    clear() { cloud.clear(); clearWaves(); for (const f of live) f.end(); live.length = 0; suns.clear(); for (let i = 0; i < MAX; i++) info.setX(i, -1e6); info.clearUpdateRanges(); info.needsUpdate = true; first = -1; count = 0; whole = true; },
  };
}
