// The sea floor as the SeaScan charts it. A thin fan of sound sweeps the ground under the drone, and what
// it touches stays lit for the rest of the round, for its owner only.
import * as THREE from 'three';
import { WORLD, SCAN, clamp, wrapAngle } from '../sim/constants.js';
import { shared } from './water.js';
import { LOOK } from './sonar.js';

const MAX = 130000, SPLIT = 14, CELL = 3.2, LINE = 2.8, FAN = 40, AHEAD = 85;

export function createSurvey(scene, terrain, rocks) {
  const geo = new THREE.InstancedBufferGeometry(), inst = (n) => new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage);
  const pos = inst(4), lie = inst(3); // where and when; how the ground slopes there and how brightly it answered
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPLIT * 3).map((_, i) => (i % 3 ? 0 : i / 3)), 3));
  geo.setAttribute('aAt', pos); geo.setAttribute('aLie', lie);
  geo.instanceCount = 0;
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: shared,
    vertexShader: /* glsl */ `
      attribute vec4 aAt; attribute vec3 aLie; uniform float uTime, uScale, uUnder, uSee; varying float vB;
      float roll(float k) { return fract(sin(dot(vec3(aAt.xz, position.x + k * 11.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main() {
        vec3 c = (viewMatrix * vec4(aAt.xyz, 1.0)).xyz; vec2 k = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
        if (any(greaterThan((abs(c.xy) * k + c.z) / sqrt(k * k + 1.0), vec2(14.4)))) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vB = 0.0; return; } // its whole patch is out of view
        float age = uTime - aAt.w;
        vec2 o = (vec2(roll(1.0), roll(2.0)) - 0.5) * ${(CELL * 1.5).toFixed(1)}; o /= sqrt(1.0 + dot(aLie.xy, aLie.xy) * 0.5);
        vec4 mv = viewMatrix * vec4(aAt.xyz + vec3(o.x, dot(o, aLie.xy), o.y), 1.0); float d = max(1.0, -mv.z), show = clamp(420.0 / d, 0.16, 1.0); // fewer far off, so they stay separate points
        if (age < 0.0 || uUnder < 0.5 || position.x > show * ${SPLIT.toFixed(1)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vB = 0.0; return; }
        vB = aLie.z * (0.95 + 1.6 * exp(-age * 2.2)) * (0.75 + 1.0 * roll(3.0) * roll(3.0)) * smoothstep(4.0, 26.0, d) * mix(1.0, 0.5, smoothstep(250.0, 600.0, uSee));
        mv.xyz *= 1.0 - min(0.02, 1.5 / d);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(0.16 * uScale / d, max(1.5, uScale / 560.0), 3.6);
      }`,
    fragmentShader: /* glsl */ `varying float vB; ${LOOK} void main() { gl_FragColor = vec4(echo(vB * 0.75) * dotShape() * vB, 1.0); }`,
  }));
  points.frustumCulled = false; points.renderOrder = 6;

  // The fan itself, just visible
  const sheet = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array((FAN + 2) * 3), 3).setUsage(THREE.DynamicDrawUsage), idx = [];
  for (let i = 0; i < FAN; i++) idx.push(0, i + 1, i + 2);
  sheet.setAttribute('position', at); sheet.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(FAN + 2).map((_, i) => (i ? 1 : 0)), 1)); sheet.setIndex(idx);
  const fan = new THREE.Mesh(sheet, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: shared,
    vertexShader: 'attribute float aEdge; varying float vE; varying vec3 vW; void main() { vE = aEdge; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vE; varying vec3 vW; uniform float uTime, uUnder; void main() { float wave = 0.65 + 0.35 * sin(vE * 60.0 - uTime * 26.0); gl_FragColor = vec4(vec3(0.16, 0.42, 0.66) * (0.05 * pow(vE, 18.0) + 0.012 * wave * (1.0 - vE)) * uUnder, 1.0); }',
  }));
  fan.frustumCulled = false; fan.renderOrder = 5; fan.visible = false;
  scene.add(points, fan);

  let WIDE = Math.ceil((WORLD.half * 2) / CELL), done = new Uint8Array(WIDE * WIDE);
  const layer = document.createElement('canvas'), N = 512; // `layer` is what the chart in the corner shows
  layer.width = layer.height = N;
  const pen = layer.getContext('2d'); pen.fillStyle = 'rgba(190,240,255,0.5)';
  const owner = new Int32Array(MAX).fill(-1);
  let next = 0, used = 0, count = 0, first = 0, last = null, boulders = new Set();

  function put(x, y, z, sx, sz, bright, cell = -1) {
    const i = next; if (owner[i] >= 0) done[owner[i]] = 0; // the oldest make way, and can be charted again
    owner[i] = cell; next = (next + 1) % MAX; used = Math.max(used, i + 1);
    pos.setXYZW(i, x, y, z, shared.uTime.value); lie.setXYZ(i, sx, sz, bright);
    if (!count) first = i;
    count++;
  }
  function touch(x, z, h, bright) {
    const i = Math.floor((x + WORLD.half) / CELL), j = Math.floor((z + WORLD.half) / CELL), c = j * WIDE + i;
    if (i < 0 || j < 0 || i >= WIDE || j >= WIDE || done[c]) return;
    done[c] = 1;
    put(x, h + 0.35, z, clamp((terrain.heightAt(x + 2, z) - h) / 2, -5, 5), clamp((terrain.heightAt(x, z + 2) - h) / 2, -5, 5), bright, c);
    const R = WORLD.hardRadius; pen.fillRect(Math.floor(((x + R) / (2 * R)) * N), Math.floor(((z + R) / (2 * R)) * N), 1, 1);
  }
  // One pass of the fan, across the track AHEAD metres in front, both ways out from the middle. Ground
  // hidden from the drone behind a rise is missed.
  function sweep(x, y, z, h) {
    const mx = x + Math.sin(h) * AHEAD, mz = z - Math.cos(h) * AHEAD;
    for (const side of [-1, 1]) {
      for (let q = side > 0 ? 0 : LINE; q <= SCAN.swath; q += 2.7) {
        const a = q + (Math.random() - 0.5) * 1.8, w = (Math.random() - 0.5) * LINE, px = mx + Math.cos(h) * a * side + Math.sin(h) * w, pz = mz + Math.sin(h) * a * side - Math.cos(h) * w, g = terrain.heightAt(px, pz);
        if (g > -1.5) break;
        let hidden = false;
        for (const f of [0.35, 0.55, 0.72, 0.87]) if (terrain.heightAt(x + (px - x) * f, z + (pz - z) * f) > y + (g - y) * f + 1.5) { hidden = true; break; }
        if (!hidden) touch(px, pz, g, (1 - 0.45 * (q / SCAN.swath)) * (0.75 + 0.5 * Math.random()));
      }
    }
    for (const [i, k] of rocks.entries()) {
      if (boulders.has(i) || Math.hypot(k[0] - mx, k[2] - mz) > 90) continue;
      boulders.add(i);
      const [kx, ky, kz, size] = k, d = Math.hypot(kx - x, ky - y, kz - z) || 1;
      for (let n = Math.min(60, Math.ceil(size * size * 0.5)); n > 0; n--) {
        const b = Math.random() * 6.283, c = Math.random(), s = Math.sqrt(1 - c * c), vx = Math.cos(b) * s, vz = Math.sin(b) * s, facing = (vx * (x - kx) + c * (y - ky) + vz * (z - kz)) / d;
        if (facing > 0.05) put(kx + vx * size * 1.12, ky + c * size * 0.82, kz + vz * size * 1.12, clamp(-vx / (c + 0.2), -3, 3), clamp(-vz / (c + 0.2), -3, 3), 0.4 + 0.6 * facing);
      }
    }
  }

  return {
    layer, detail: 1,
    // `d` is your own drone, or nothing
    update(d) {
      geo.setDrawRange(0, Math.ceil(SPLIT * this.detail));
      fan.visible = !!d && d.f >= 1 && !d.q;
      if (fan.visible) {
        if (!last || Math.hypot(d.x - last.x, d.z - last.z) > 60) last = { x: d.x, y: d.y, z: d.z, h: d.h };
        const turn = wrapAngle(d.h - last.h), n = Math.min(60, Math.floor((Math.hypot(d.x - last.x, d.z - last.z) + Math.abs(turn) * 110) / LINE)); // a turn swings the ends of the fan a long way
        for (let i = 1; i <= n; i++) { const k = i / n; sweep(last.x + (d.x - last.x) * k, last.y + (d.y - last.y) * k, last.z + (d.z - last.z) * k, last.h + turn * k); }
        if (n) last = { x: d.x, y: d.y, z: d.z, h: d.h };
        at.setXYZ(0, d.x, d.y - 0.5, d.z);
        for (let i = 0; i <= FAN; i++) {
          const a = (i / FAN) * 2 - 1, q = Math.sign(a) * a * a * SCAN.swath, x = d.x + Math.cos(d.h) * q + Math.sin(d.h) * AHEAD, z = d.z + Math.sin(d.h) * q - Math.cos(d.h) * AHEAD;
          at.setXYZ(i + 1, x, Math.min(terrain.heightAt(x, z), d.y + 20) + 0.3, z);
        }
        at.needsUpdate = true;
      } else last = null;
      if (!count) return;
      for (const a of [pos, lie]) {
        if (first + count <= MAX) a.addUpdateRange(first * a.itemSize, count * a.itemSize); else { a.clearUpdateRanges(); a.addUpdateRange(0, MAX * a.itemSize); }
        a.needsUpdate = true;
      }
      geo.instanceCount = used; count = 0;
    },
    show(under) { points.visible = under && used > 0; },
    get used() { return used; },
    samples: () => [new THREE.Mesh(sheet, fan.material)],
    clear() { next = used = count = 0; last = null; geo.instanceCount = 0; const wide = Math.ceil((WORLD.half * 2) / CELL); if (wide === WIDE) done.fill(0); else { WIDE = wide; done = new Uint8Array(WIDE * WIDE); } /* another map */ owner.fill(-1); boulders = new Set(); pen.clearRect(0, 0, N, N); fan.visible = false; },
  };
}
