// What a ping lets you see. A wave runs out from the boat and leaves a point of light wherever it
// meets the sea floor, leaving shadows behind ridges. The points then fade back to black.
// The processor finds where the wave lands. The graphics card then scatters SPLIT fine specks over the
// slope around each of those places, so a ping can show over a million of them.
import * as THREE from 'three';
import { WORLD, PRINT, clamp } from '../sim/constants.js';
import { shared } from './water.js';

export const WAVE_SPEED = 600; // metres a second: slower than real sound, so it can be watched
const MAX = 200000, SPLIT = 9, BINS = 900;
const BRIEF = 11; // seconds that points lit by a torpedo's seeker last. Your own pings: see PRINT
const HULL = { half: 54, radius: 6.5 }; // a submarine, as far as its shadow goes
const CELL = 5; // a grid over the map, to find the points a new ping replaces

export const LOOK = /* glsl */ `
  vec3 echo(float b) { return mix(vec3(0.13, 0.42, 0.85), vec3(0.68, 0.89, 1.0), clamp(b, 0.0, 1.0)); }
  float dotShape() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; return 1.0 - d * d * d; }`;

export function createSonar(scene, terrain, rocks) {
  const wear = { value: 0 };
  const geo = new THREE.InstancedBufferGeometry(), inst = (n) => new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n);
  const pos = inst(3), info = inst(3), lie = inst(3); // lie: how the ground slopes there, and how far its specks spread
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPLIT * 3).map((_, i) => (i % 3 ? 0 : i / 3)), 3));
  for (const [name, a] of [['aAt', pos], ['aInfo', info], ['aLie', lie]]) { a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); }
  for (let i = 0; i < MAX; i++) info.setX(i, -1e6);
  geo.instanceCount = 0;
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, uWear: wear },
    vertexShader: /* glsl */ `
      attribute vec3 aAt, aLie, aInfo; uniform float uWear, uTime, uScale, uUnder, uSee; varying float vB;
      float roll(float k) { return fract(sin(dot(vec3(aAt.xz, position.x + k * 11.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main() {
        float age = uTime - aInfo.x, t = aInfo.z < 0.0 ? age / ${BRIEF.toFixed(1)} : uWear - aInfo.z; // worn by time and by moving
        vB = aInfo.y * (1.35 * pow(max(0.0, 1.0 - t), 1.15) + 1.3 * exp(-max(age, 0.0) * 5.0));
        if (age < 0.0 || t > 1.0 || uUnder < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vB = 0.0; return; }
        vec3 c = (viewMatrix * vec4(aAt.xyz, 1.0)).xyz; vec2 k = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
        if (any(greaterThan((abs(c.xy) * k + c.z) / sqrt(k * k + 1.0), vec2(aLie.z * 1.1 + 2.0)))) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vB = 0.0; return; } // its whole patch is out of view
        float a = roll(1.0) * 6.2832, q = sqrt(roll(2.0)) * aLie.z; vec2 o = vec2(cos(a), sin(a)) * q;
        o /= sqrt(1.0 + dot(aLie.xy, aLie.xy)); // as even up a cliff as on the flat
        vB *= 0.5 + 1.35 * roll(3.0) * roll(3.0) + 0.35 * roll(4.0);
        vec4 mv = viewMatrix * vec4(aAt + vec3(o.x, dot(o, aLie.xy), o.y), 1.0); float d = max(1.0, -mv.z);
        mv.xyz *= 1.0 - min(0.02, 1.5 / d); // a little nearer, so the floor does not swallow its own points
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(0.13 * uScale / d, max(1.25, uScale / 640.0), 2.6);
        vB *= smoothstep(6.0, 40.0, d) * mix(1.0, 0.45, smoothstep(250.0, 600.0, uSee)); // fainter where daylight already shows the floor
      }`,
    fragmentShader: /* glsl */ `varying float vB; ${LOOK} void main() { gl_FragColor = vec4(echo(vB * 0.72) * dotShape() * vB, 1.0); }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 6;
  scene.add(points);

  let lasting = -1e6, brief = -1e6; // when the newest points of each kind were made: worn, and in seconds
  let next = 0, used = 0, first = -1, count = 0, scans = [], ids = 0, patched = false;
  // Each grid cell keeps a chain of the lasting points in it
  let WIDE = Math.ceil((WORLD.half * 2) / CELL), head = new Int32Array(WIDE * WIDE).fill(-1);
  const link = new Int32Array(MAX).fill(-1), home = new Int32Array(MAX).fill(-1), from = new Int32Array(MAX), again = new Int32Array(MAX);
  const cellAt = (x, z) => clamp(Math.floor((z + WORLD.half) / CELL), 0, WIDE - 1) * WIDE + clamp(Math.floor((x + WORLD.half) / CELL), 0, WIDE - 1);
  function forget(i) {
    const c = home[i]; if (c < 0) return;
    if (head[c] === i) head[c] = link[i]; else { let k = head[c]; while (k >= 0 && link[k] !== i) k = link[k]; if (k >= 0) link[k] = link[i]; }
    home[i] = -1;
  }
  function put(scan, x, y, z, born, bright, sx, sz, spread) {
    if (scan.linger) {
      // Where an older ping already drew the ground at least as finely, light those points again.
      // Where it was coarser, replace them. Either way pings do not pile up.
      const n = Math.min(3, Math.floor((spread * 0.5) / CELL)), c0 = cellAt(x, z);
      let lit = false;
      for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
        const c = c0 + j * WIDE + i; if (c < 0 || c >= head.length) continue;
        for (let k = head[c], after; k >= 0; k = after) {
          after = link[k]; if (Math.abs(pos.getY(k) - y) > 30 && (y > -30 || pos.getY(k) > -30) && terrain.ice) continue; // the ice above, or the ground below it
          if (again[k] === scan.id) lit = true;
          if (from[k] === scan.id) { if (lie.getZ(k) < spread * 0.7) lit = true; continue; }
          if (lie.getZ(k) <= spread * 1.15 && wear.value - info.getZ(k) < 1) { info.setXYZ(k, born, bright, wear.value); lasting = wear.value; from[k] = again[k] = scan.id; lit = true; } else { info.setX(k, -1e6); info.setZ(k, -1); forget(k); }
          patched = true;
        }
      }
      if (lit) return;
    }
    const i = next; next = (next + 1) % MAX; used = Math.max(used, i + 1);
    forget(i);
    pos.setXYZ(i, x, y, z); info.setXYZ(i, born, bright, scan.linger ? wear.value : -1); lie.setXYZ(i, sx, sz, spread);
    if (scan.linger) lasting = wear.value; else brief = Math.max(brief, born);
    if (scan.linger) { const c = cellAt(x, z); link[i] = head[c]; head[c] = i; home[i] = c; from[i] = scan.id; again[i] = 0; }
    if (first < 0) first = i;
    count++;
  }

  // The hulls in the way of a wave, as the line down the middle of each. `hidden` tells whether one of them keeps a place dark
  const outline = (hulls = []) => hulls.map(([x, y, z, h, p]) => { const c = Math.cos(p) * HULL.half; return { x, y, z, ax: Math.sin(h) * c, ay: Math.sin(p) * HULL.half, az: -Math.cos(h) * c }; });
  function hidden(s, x, y, z) {
    for (const k of s.hulls) {
      // Where the line from the wave's source to this place comes closest to the hull's middle line
      const ux = x - s.x, uy = y - s.y, uz = z - s.z, wx = s.x - k.x, wy = s.y - k.y, wz = s.z - k.z;
      const a = ux * ux + uy * uy + uz * uz, b = ux * k.ax + uy * k.ay + uz * k.az, c = HULL.half * HULL.half, d = ux * wx + uy * wy + uz * wz, e = k.ax * wx + k.ay * wy + k.az * wz, den = a * c - b * b;
      const v = clamp(den > 1e-3 ? (a * e - b * d) / den : 0, -1, 1), t = clamp((b * v - d) / a, 0, 1);
      const r = HULL.radius * Math.sqrt(1 - 0.8 * v ** 6); // slimmer towards the ends
      if (t < 0.99 && (wx + ux * t - k.ax * v) ** 2 + (wy + uy * t - k.ay * v) ** 2 + (wz + uz * t - k.az * v) ** 2 < r * r) return true;
    }
    return false;
  }
  // Older points do not stay lit in a fresh shadow
  function darken(x, z, spread) {
    const n = Math.max(1, Math.min(3, Math.round((spread * 0.5) / CELL))), c0 = cellAt(x, z);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const c = c0 + j * WIDE + i; if (c < 0 || c >= head.length) continue;
      for (let k = head[c], after; k >= 0; k = after) { after = link[k]; if (Math.hypot(pos.getX(k) - x, pos.getZ(k) - z) > spread * 0.75) continue; info.setX(k, -1e6); info.setZ(k, -1); forget(k); patched = true; }
    }
  }

  return {
    detail: 1,
    // Start a wave. The work is spread out: each frame draws only what the wave has just reached.
    scan(x, y, z, range = 1300, strength = 1, linger = true, hulls) {
      if (scans.length > 3) scans.shift();
      scans.push({ id: ++ids, hulls: outline(hulls), linger, x, y, z, range, strength, r: 7, t0: shared.uTime.value, high: new Float32Array(BINS).fill(-1e9), lastY: new Float32Array(BINS).fill(NaN), roof: new Float32Array(BINS).fill(1e9), iceY: new Float32Array(BINS).fill(NaN), lastR: 7,
        rocks: rocks.filter((k) => Math.hypot(k[0] - x, k[2] - z) < Math.min(range, 800)).sort((a, b) => Math.hypot(a[0] - x, a[2] - z) - Math.hypot(b[0] - x, b[2] - z)) });
    },
    // `haste` is the boat's speed from 0 to 1: moving wears the points away
    update(dt = 0, haste = 0) {
      wear.value += (dt / PRINT.linger) * (1 + PRINT.rush * Math.min(1, haste));
      geo.setDrawRange(0, Math.ceil(SPLIT * this.detail));
      const now = shared.uTime.value, gap = 2.2 / this.detail;
      scans = scans.filter((s) => {
        const reach = Math.min(s.range, (now - s.t0) * WAVE_SPEED);
        while (s.r < reach) {
          const step = Math.max(gap, s.r * (0.019 / this.detail)), n = Math.min(Math.floor(BINS * this.detail), Math.ceil((s.r * 6.283) / gap));
          const r = s.r, born = s.t0 + r / WAVE_SPEED, fade = s.strength * (1 - 0.72 * (r / s.range)) * Math.min(1, (s.range - r) / (s.range * 0.25) + 0.05), turn = r * 0.618;
          for (let j = 0; j < n; j++) {
            const a = ((j + (Math.random() - 0.5) * 0.4 + (turn % 1)) / n) * 6.28319, q = r + (Math.random() - 0.5) * step * 0.5;
            const px = s.x + Math.sin(a) * q, pz = s.z - Math.cos(a) * q, h = terrain.heightAt(px, pz), bin = Math.floor((((a / 6.28319) % 1) + 1) % 1 * BINS);
            if (terrain.ice && s.y < -8) { // and the underside of the ice, which hides what is behind its keels too
              const d = terrain.ice.draftAt(px, pz), fall = (-d - s.y) / q, was = s.iceY[bin]; s.iceY[bin] = d; if (d > 0.1 && fall <= s.roof[bin] + 0.004) { s.roof[bin] = Math.min(s.roof[bin], fall); if (!s.hulls.length || !hidden(s, px, -d, pz)) { const slope = was === was ? (d - was) / Math.max(0.5, r - s.lastR) : 0, face = (slope + (-d - s.y) / q) / Math.sqrt(1 + slope * slope); put(s, px, -d - 0.35, pz, born, fade * Math.min(1.15, 0.28 + 0.95 * Math.max(0, face)) * (0.4 + Math.random() * 0.7), clamp(-(terrain.ice.draftAt(px + 3, pz) - d) / 3, -5, 5), clamp(-(terrain.ice.draftAt(px, pz + 3) - d) / 3, -5, 5), Math.max(gap, step, (r * 6.283) / n) * 0.95); } }
            }
            const rise = (h - s.y) / q, before = s.lastY[bin];
            s.lastY[bin] = h;
            if (rise < s.high[bin] - 0.004) continue; // behind a ridge: no echo
            s.high[bin] = Math.max(s.high[bin], rise);
            if (h > -1.5) continue;
            if (s.hulls.length && hidden(s, px, h, pz)) { if (s.linger) darken(px, pz, Math.max(gap, step)); continue; }
            // Ground that faces the boat answers loudest
            const slope = before === before ? (h - before) / Math.max(0.5, r - s.lastR) : 0, face = (slope + (s.y - h) / q) / Math.sqrt(1 + slope * slope);
            const bright = fade * Math.min(1.15, 0.34 + 0.95 * Math.max(0, face)) * (0.45 + Math.random() * 0.75);
            const sx = clamp((terrain.heightAt(px + 2, pz) - h) / 2, -5, 5), sz = clamp((terrain.heightAt(px, pz + 2) - h) / 2, -5, 5), wide = Math.max(gap, step, (r * 6.283) / n) * 0.95;
            put(s, px, h + 0.35, pz, born, bright, sx, sz, wide);
            for (let k = Math.min(5, Math.floor(Math.abs(h - before) / (gap * 2.2))); k > 0; k--) { // fill in cliffs
              const f = Math.random(), rr = q - (r - s.lastR) * f, X = s.x + Math.sin(a) * rr, Z = s.z - Math.cos(a) * rr, Y = terrain.heightAt(X, Z);
              if (Y < -1.5) put(s, X, Y + 0.35, Z, born, bright, sx, sz, wide);
            }
          }
          s.lastR = r; s.r += step;
        }
        while (s.rocks.length && Math.hypot(s.rocks[0][0] - s.x, s.rocks[0][2] - s.z) < reach) {
          const [kx, ky, kz, size] = s.rocks.shift(), d = Math.hypot(kx - s.x, ky - s.y, kz - s.z) || 1, ux = (s.x - kx) / d, uy = (s.y - ky) / d, uz = (s.z - kz) / d;
          if (s.hulls.length && hidden(s, kx, ky, kz)) continue;
          for (let i = Math.min(110, Math.ceil(size * size * 0.8)); i > 0; i--) {
            const b = Math.random() * 6.283, c = Math.random(), w = Math.sqrt(1 - c * c), vx = Math.cos(b) * w, vz = Math.sin(b) * w, facing = vx * ux + c * uy + vz * uz;
            if (facing > 0.05) put(s, kx + vx * size * 1.1, ky + c * size * 0.8, kz + vz * size * 1.1, s.t0 + d / WAVE_SPEED, s.strength * (0.3 + facing * 0.7) * (1 - 0.6 * (d / s.range)), clamp(-vx / (c + 0.2), -3, 3), clamp(-vz / (c + 0.2), -3, 3), size * 0.16);
          }
        }
        return s.r < s.range;
      });
      if (!count && !patched) return;
      for (const a of [pos, info, lie]) {
        if (patched && a === info) { a.clearUpdateRanges(); a.addUpdateRange(0, used * 3); } else if (!count) continue; else if (first + count <= MAX) a.addUpdateRange(first * a.itemSize, count * a.itemSize); else a.addUpdateRange(0, MAX * a.itemSize);
        a.needsUpdate = true;
      }
      geo.instanceCount = used;
      first = -1; count = 0; patched = false;
    },
    // Points that have all faded, or that are looked at from above the water, need not be drawn
    show(under) { points.visible = under && (wear.value - lasting <= 1 || shared.uTime.value - brief <= BRIEF); },
    get used() { return used; }, get worn() { return wear.value; },
    clear() { scans = []; wear.value = 0; lasting = brief = -1e6; const wide = Math.ceil((WORLD.half * 2) / CELL); if (wide === WIDE) head.fill(-1); else { WIDE = wide; head = new Int32Array(WIDE * WIDE).fill(-1); } /* another map */ home.fill(-1); for (let i = 0; i < used; i++) { info.setX(i, -1e6); info.setZ(i, -1); } patched = true; /* so all of it is sent again, even if a ping starts at once */ next = 0; first = -1; count = 0; },
  };
}
