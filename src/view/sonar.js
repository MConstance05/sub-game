// What a ping lets you see. A wave runs out from the boat and leaves a point of light wherever it
// meets the sea floor, leaving shadows behind ridges. The points then fade back to black.
import * as THREE from 'three';
import { shared } from './water.js';

export const WAVE_SPEED = 600; // metres a second: slower than real sound, so it can be watched
const MAX = 300000, BINS = 900, LIFE = 11;

const LOOK = /* glsl */ `
  vec3 echo(float b) { return mix(vec3(0.13, 0.42, 0.85), vec3(0.68, 0.89, 1.0), clamp(b, 0.0, 1.0)); }
  float dotShape() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; return 1.0 - d * d * d; }`;

export function createSonar(scene, terrain, rocks) {
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3), info = new THREE.BufferAttribute(new Float32Array(MAX * 2), 2);
  for (const [name, a] of [['position', pos], ['aInfo', info]]) { a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); }
  for (let i = 0; i < MAX; i++) info.setX(i, -1e6);
  geo.setDrawRange(0, 0);
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: shared,
    vertexShader: /* glsl */ `
      attribute vec2 aInfo; uniform float uTime, uScale, uUnder, uSee; varying float vB;
      void main() {
        float age = uTime - aInfo.x, t = age / ${LIFE.toFixed(1)};
        vB = aInfo.y * (1.35 * pow(max(0.0, 1.0 - t), 1.3) + 1.3 * exp(-age * 5.0));
        if (age < 0.0 || t > 1.0 || uUnder < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vB = 0.0; return; }
        vec4 mv = viewMatrix * vec4(position, 1.0); float d = max(1.0, -mv.z);
        mv.xyz *= 1.0 - min(0.02, 1.5 / d); // a little nearer, so the floor does not swallow its own points
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(0.42 * uScale / d, max(2.3, uScale / 340.0), 6.0);
        vB *= smoothstep(6.0, 40.0, d) * mix(1.0, 0.45, smoothstep(200.0, 700.0, uSee)); // fainter where daylight already shows the floor
      }`,
    fragmentShader: /* glsl */ `varying float vB; ${LOOK} void main() { gl_FragColor = vec4(echo(vB * 0.72) * dotShape() * vB, 1.0); }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 6;
  scene.add(points);

  let next = 0, used = 0, first = -1, count = 0, scans = [];
  function put(x, y, z, born, bright) {
    const i = next; next = (next + 1) % MAX; used = Math.max(used, i + 1);
    pos.setXYZ(i, x, y, z); info.setXY(i, born, bright);
    if (first < 0) first = i;
    count++;
  }

  return {
    detail: 1,
    // Start a wave. The work is spread out: each frame draws only what the wave has just reached.
    scan(x, y, z, range = 1300, strength = 1) {
      if (scans.length > 3) scans.shift();
      scans.push({ x, y, z, range, strength, r: 7, t0: shared.uTime.value, high: new Float32Array(BINS).fill(-1e9), lastY: new Float32Array(BINS).fill(NaN), lastR: 7,
        rocks: rocks.filter((k) => Math.hypot(k[0] - x, k[2] - z) < Math.min(range, 800)).sort((a, b) => Math.hypot(a[0] - x, a[2] - z) - Math.hypot(b[0] - x, b[2] - z)) });
    },
    update() {
      const now = shared.uTime.value, gap = 2.2 / this.detail;
      scans = scans.filter((s) => {
        const reach = Math.min(s.range, (now - s.t0) * WAVE_SPEED);
        while (s.r < reach) {
          const step = Math.max(gap, s.r * (0.019 / this.detail)), n = Math.min(Math.floor(BINS * this.detail), Math.ceil((s.r * 6.283) / gap));
          const r = s.r, born = s.t0 + r / WAVE_SPEED, fade = s.strength * (1 - 0.72 * (r / s.range)) * Math.min(1, (s.range - r) / (s.range * 0.25) + 0.05), turn = r * 0.618;
          for (let j = 0; j < n; j++) {
            const a = ((j + (Math.random() - 0.5) * 0.4 + (turn % 1)) / n) * 6.28319, q = r + (Math.random() - 0.5) * step * 0.5;
            const px = s.x + Math.sin(a) * q, pz = s.z - Math.cos(a) * q, h = terrain.heightAt(px, pz), bin = Math.floor((((a / 6.28319) % 1) + 1) % 1 * BINS);
            const rise = (h - s.y) / q, before = s.lastY[bin];
            s.lastY[bin] = h;
            if (rise < s.high[bin] - 0.004) continue; // behind a ridge: no echo
            s.high[bin] = Math.max(s.high[bin], rise);
            if (h > -1.5) continue;
            // Ground that faces the boat answers loudest
            const slope = before === before ? (h - before) / Math.max(0.5, r - s.lastR) : 0, face = (slope + (s.y - h) / q) / Math.sqrt(1 + slope * slope);
            const bright = fade * Math.min(1.15, 0.34 + 0.95 * Math.max(0, face)) * (0.45 + Math.random() * 0.75);
            put(px, h + 0.35, pz, born, bright);
            for (let k = Math.min(5, Math.floor(Math.abs(h - before) / (gap * 2.2))); k > 0; k--) { // fill in cliffs
              const f = Math.random(), rr = q - (r - s.lastR) * f, X = s.x + Math.sin(a) * rr, Z = s.z - Math.cos(a) * rr, Y = terrain.heightAt(X, Z);
              if (Y < -1.5) put(X, Y + 0.35, Z, born, bright);
            }
          }
          s.lastR = r; s.r += step;
        }
        while (s.rocks.length && Math.hypot(s.rocks[0][0] - s.x, s.rocks[0][2] - s.z) < reach) {
          const [kx, ky, kz, size] = s.rocks.shift(), d = Math.hypot(kx - s.x, ky - s.y, kz - s.z) || 1, ux = (s.x - kx) / d, uy = (s.y - ky) / d, uz = (s.z - kz) / d;
          for (let i = Math.min(110, Math.ceil(size * size * 0.8)); i > 0; i--) {
            const b = Math.random() * 6.283, c = Math.random(), w = Math.sqrt(1 - c * c), vx = Math.cos(b) * w, vz = Math.sin(b) * w, facing = vx * ux + c * uy + vz * uz;
            if (facing > 0.05) put(kx + vx * size * 1.1, ky + c * size * 0.8, kz + vz * size * 1.1, s.t0 + d / WAVE_SPEED, s.strength * (0.3 + facing * 0.7) * (1 - 0.6 * (d / s.range)));
          }
        }
        return s.r < s.range;
      });
      if (!count) return;
      for (const a of [pos, info]) {
        if (first + count <= MAX) a.addUpdateRange(first * a.itemSize, count * a.itemSize); else a.addUpdateRange(0, MAX * a.itemSize);
        a.needsUpdate = true;
      }
      geo.setDrawRange(0, used);
      first = -1; count = 0;
    },
    clear() { scans = []; for (let i = 0; i < used; i++) info.setX(i, -1e6); info.clearUpdateRanges(); info.needsUpdate = true; next = 0; first = -1; count = 0; },
  };
}
