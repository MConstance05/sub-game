// Gunfire seen from outside: the streaks of tracer from the close-in guns and the helicopters' door guns, and the shells of the deck gun.
// A round is far too fast to be seen as a thing. What the eye keeps is the line it draws while the shutter is open, so each one is a short
// streak that points along its flight, falls as real ones do and is never thinner than a pixel. The graphics card moves them all.
//
//   tracers.fire('door', from, to, { dt, hold })   every frame while the trigger is held. `hold` is an object of your own, {} at the start
//   tracers.round('door', from, to)                one single round
//   tracers.shell(from, to, seconds)               a shell of the deck gun, and tracers.lands(x, y, z, how) where it comes down
import * as THREE from 'three';
import { shared } from './water.js';
import { glows } from './glow.js';

const MAX = 2048, G = 9.8, rand = (a, b) => a + Math.random() * (b - a), jolt = (k) => (Math.random() - 0.5) * k;
// speed in m/s, rate in rounds a second, spread in metres for every metre flown, burn: seconds the tracer lasts, wide: metres across, blur: seconds
// the shutter is open, red: 0 yellow-white to 1 red, power: how bright. flame: how long the fire at the muzzle is. hits: how many strike sparks
export const GUNS = {
  ciws: { speed: 1100, rate: 75, spread: 0.007, burn: 2.1, wide: 0.075, blur: 0.0125, red: 0.25, power: 1.2, flame: 2.6, hits: 0.03, light: 150 },
  door: { speed: 830, rate: 50, spread: 0.02, burn: 1.7, wide: 0.05, blur: 0.0115, red: 0.7, power: 1.35, flame: 1.1, hits: 0.07, light: 14 },
};
const SHELL = { wide: 0.3, blur: 0.021, red: 0.55, power: 1.15 };

export function createTracers(scene, effects) {
  const geo = new THREE.InstancedBufferGeometry(), attr = (name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); geo.setIndex([0, 1, 2, 2, 1, 3]); // x: across, y: from its tail to its head
  const from = attr('aFrom'), way = attr('aWay'), look = attr('aLook'), all = [from, way, look]; // place and when it left | velocity and how long it lasts | width, blur (below 0: a flame that stands still, as long as its velocity), red, power (below 0: it does not burn out, something stops it)
  for (let i = 0; i < MAX; i++) from.setW(i, -1e6); geo.instanceCount = MAX;
  const mat = glows(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: shared, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      attribute vec4 aFrom, aWay, aLook; uniform float uTime, uScale, uUnder, uFogDensity; varying vec2 vAt; varying vec4 vI; varying float vLong;
      void main() {
        float age = uTime - aFrom.w; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vAt = vec2(0.0); vI = vec4(0.0); vLong = 0.0;
        if (age < 0.0 || age > aWay.w) return; // not in use
        bool flame = aLook.y < 0.0; float was = max(0.0, age - aLook.y);
        vec3 a = flame ? aFrom.xyz : aFrom.xyz + aWay.xyz * was - vec3(0.0, 4.9 * was * was, 0.0), b = flame ? aFrom.xyz + aWay.xyz : aFrom.xyz + aWay.xyz * age - vec3(0.0, 4.9 * age * age, 0.0);
        a = (viewMatrix * vec4(a, 1.0)).xyz; b = (viewMatrix * vec4(b, 1.0)).xyz;
        if (a.z > -0.5 && b.z > -0.5) return; // behind the lens, or the part of it that is
        if (a.z > -0.5) a = mix(a, b, (-0.5 - a.z) / (b.z - a.z)); else if (b.z > -0.5) b = mix(b, a, (-0.5 - b.z) / (a.z - b.z));
        // From here on in pixels, so that it can be kept wide enough to be seen
        vec2 A = a.xy / -a.z * uScale, B = b.xy / -b.z * uScale, along = B - A; float len = length(along); along = len > 0.01 ? along / len : vec2(1.0, 0.0);
        bool head = position.y > 0.5; vec3 p = head ? b : a; float d = -p.z, real = aLook.x * uScale / d, wide = clamp(real, 1.35, 26.0), edge = wide * 6.0;
        vec2 q = (head ? B + along * edge : A - along * edge) + vec2(-along.y, along.x) * edge * position.x;
        vAt = vec2(head ? len + edge : -edge, position.x * edge); vLong = len;
        float haze = exp(-d * d * uFogDensity * uFogDensity * 0.5), seed = fract(aFrom.w * 91.7 + aWay.x * 0.37);
        float bright = flame || aLook.w < 0.0 ? 1.0 : (1.0 - smoothstep(0.65, 1.0, age / aWay.w)) * (0.72 + 0.28 * seed);
        vI = vec4(abs(aLook.w) * bright * (0.35 + 0.65 * haze) * (1.0 - 0.85 * uUnder) * mix(0.75, 1.0, min(1.0, real / 0.8)), aLook.z, wide, flame ? 1.0 : 0.0);
        vec4 c = projectionMatrix * vec4(p, 1.0); gl_Position = vec4(q * vec2(projectionMatrix[0][0], projectionMatrix[1][1]) / uScale, c.z / c.w, 1.0); // already divided, so that nothing below is bent by depth
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vAt; varying vec4 vI; varying float vLong;
      void main() {
        float s = clamp(vAt.x, 0.0, vLong), k = vLong > 0.01 ? s / vLong : 1.0, d = length(vec2(vAt.x - s, vAt.y)) / vI.z; // widths away from its line; k: 0 at the tail, 1 at the head
        float thin = vI.w > 0.5 ? mix(1.0, 0.35, k) : mix(0.45, 1.0, k) * (1.0 - 0.55 * smoothstep(0.82, 1.0, k)), core = 1.0 - smoothstep(0.45 * thin, 1.15 * thin, d), halo = exp(-d * 1.1) * (1.0 - smoothstep(4.0, 6.0, d));
        float lit = vI.x * (vI.w > 0.5 ? 1.0 - 0.75 * k : 0.12 + 0.88 * k * k);
        vec3 hot = mix(vec3(1.0, 0.93, 0.74), vec3(1.0, 0.74, 0.52), vI.y), skin = mix(vec3(1.0, 0.60, 0.20), vec3(1.0, 0.24, 0.08), vI.y);
        vec3 c = mix(skin, hot, core * k) * core + skin * halo * 0.42; float a = core * 0.85 + halo * 0.12;
        gl_FragColor = vec4(c, a) * lit;
      }`,
  }));
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 6.4; mesh.visible = false; scene.add(mesh);

  let next = 0, first = -1, count = 0, until = -1, marks = [], shells = [];
  const now = () => shared.uTime.value;
  function put(x, y, z, born, vx, vy, vz, life, wide, blur, red, power) {
    from.setXYZW(next, x, y, z, born); way.setXYZW(next, vx, vy, vz, life); look.setXYZW(next, wide, blur, red, power);
    if (first < 0) first = next; next = (next + 1) % MAX; count++; until = Math.max(until, born + life);
  }
  const reach = (y, vy) => (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * Math.max(0, y)))) / G; // seconds until it comes down on the sea
  // One round, aimed a little high so that it falls to where it is meant to go. ago: seconds since it left the muzzle
  function round(gun, p, to, { speed = GUNS[gun].speed, ago = 0, spread = GUNS[gun].spread } = {}) {
    const K = GUNS[gun], far = Math.max(1, Math.hypot(to.x - p.x, to.y - p.y, to.z - p.z)), T = far / speed, w = far * spread, off = () => jolt(w) + jolt(w), hit = Math.random() < K.hits;
    const vx = (to.x - p.x + off()) / T, vy = (to.y - p.y + off()) / T + 0.5 * G * T, vz = (to.z - p.z + off()) / T, sea = reach(p.y, vy), born = now() - ago, life = Math.min(K.burn, sea, hit ? T : 9), burnt = life === K.burn;
    put(p.x, p.y, p.z, born, vx, vy, vz, life, K.wide, K.blur, K.red, K.power * rand(0.8, 1.1) * (burnt ? 1 : -1));
    if (!burnt) marks.push({ at: born + life, x: p.x + vx * life, y: hit && life === T ? p.y + vy * T - 0.5 * G * T * T : 0, z: p.z + vz * life, vx, vy: vy - G * life, vz, K, hit: life === T });
  }
  // Everything a gun does while it fires: its rounds, evenly spaced whatever the frame rate, the fire at its muzzle and its smoke
  function fire(gun, p, to, { speed, dt, hold, spread }) {
    const K = GUNS[gun], gap = 1 / K.rate, d = Math.hypot(to.x - p.x, to.y - p.y, to.z - p.z) || 1, ux = (to.x - p.x) / d, uy = (to.y - p.y) / d, uz = (to.z - p.z) / d;
    if (hold.left === undefined) { hold.left = 0; hold.made = 0; effects.flash(p.x + ux, p.y + uy, p.z + uz, K.light, 0.9, 0xffb469); }
    hold.left += Math.min(dt, 0.1); let n = 0;
    while (hold.left >= gap) {
      hold.left -= gap; hold.made++; n++; round(gun, p, to, { speed, spread, ago: hold.left });
      if (hold.made % 8 === 0) effects.emit('smoke', p.x + ux * rand(0, 2), p.y + uy, p.z + uz * rand(0, 2), ux * 9 + jolt(2), 0.8 + jolt(1), uz * 9 + jolt(2), 0.25 * K.flame, rand(1.2, 2.2), 2.4, 0.2);
    }
    if (n) { const l = K.flame * rand(0.45, 1.1); put(p.x, p.y, p.z, now(), ux * l + jolt(0.2), uy * l + jolt(0.2), uz * l + jolt(0.2), 0.03, K.flame * rand(0.05, 0.09), -1, K.red * 0.5 + 0.2, rand(0.7, 1.1)); }
  }
  // Where a round ends: a spurt of water, sometimes with the round skipping on, or sparks off what it hit
  function mark(m, camera) {
    const near = Math.hypot(m.x - camera.position.x, m.z - camera.position.z); if (near > 2200) return;
    if (m.hit) { effects.emit('glow', m.x, m.y, m.z, 0, 0, 0, 0.9, 0.06, 0, 1); for (let i = 0; i < 4; i++) effects.emit('tracer', m.x, m.y, m.z, m.vx * 0.03 + jolt(34), jolt(30), m.vz * 0.03 + jolt(34), rand(0.12, 0.26), rand(0.12, 0.35), 0, 1); return; }
    const k = m.K.wide * 10, v = Math.hypot(m.vx, m.vz) || 1, tilt = -m.vy / v;
    for (let i = 0; i < 4; i++) effects.emit(i ? 'spray' : 'mist', m.x, 0.3, m.z, m.vx * 0.004 + jolt(2), rand(5, 13) * (0.6 + 0.4 * k), m.vz * 0.004 + jolt(2), rand(0.4, 0.9) * (0.5 + 0.5 * k), rand(0.7, 1.4), 1.4, 0.55);
    if (tilt < 0.16 && Math.random() < 0.16) put(m.x, 0.4, m.z, now(), m.vx * 0.45 + jolt(v * 0.12), v * rand(0.05, 0.16), m.vz * 0.45 + jolt(v * 0.12), rand(0.4, 1), m.K.wide * 0.8, m.K.blur, Math.min(1, m.K.red + 0.3), 0.7);
  }

  // The deck gun goes off: a ball of fire along (ux, uy, uz) that is gone at once, and brown smoke that is thrown ahead, slows down and hangs
  function blast(p, ux, uy, uz) {
    effects.flash(p.x + ux * 3, p.y + 1, p.z + uz * 3, 2600, 0.16, 0xffc182); effects.emit('glow', p.x + ux * 3, p.y + uy * 3, p.z + uz * 3, 0, 0, 0, 9, 0.06, 0.5, 0.9);
    for (let i = 0; i < 5; i++) { const l = rand(5, 11); put(p.x, p.y, p.z, now(), ux * l + jolt(3), uy * l + jolt(3), uz * l + jolt(3), rand(0.04, 0.09), rand(0.25, 0.55), -1, 0.45, 1); }
    for (let i = 0; i < 46; i++) { const k = Math.random(), w = 1 - Math.abs(k - 0.5) * 1.2, v = 30 * k; effects.emit('fire', p.x + ux * (1 + k * 8) + jolt(2.4 * w), p.y + uy * (1 + k * 8) + jolt(2.4 * w), p.z + uz * (1 + k * 8) + jolt(2.4 * w), ux * v + jolt(7), jolt(7), uz * v + jolt(7), rand(1.4, 3.2) * (0.4 + w * 0.7), rand(0.07, 0.17), 0.9, 0.9); }
    for (let i = 0; i < 44; i++) { const k = Math.random(), v = 6 + 34 * k; effects.emit(i % 4 ? 'smoke' : 'soot', p.x + ux * (1 + k * 6) + jolt(2), p.y + uy * 4 * k + jolt(1.6), p.z + uz * (1 + k * 6) + jolt(2), ux * v + jolt(9), jolt(5) + 1, uz * v + jolt(9), rand(1.2, 2.6), rand(1.8, 4.6), 2.2, i % 4 ? 0.26 : 0.2); }
  }

  return {
    mesh, fire, round, blast,
    // It flies exactly as long as the host says, so that it comes down when the host says so
    shell(p, to, T) {
      const vx = (to.x - p.x) / T, vy = ((to.y ?? 0) - p.y) / T + 0.5 * G * T, vz = (to.z - p.z) / T;
      put(p.x, p.y, p.z, now(), vx, vy, vz, T, SHELL.wide, SHELL.blur, SHELL.red, -SHELL.power);
      shells.push({ x: p.x, y: p.y, z: p.z, vx, vy, vz, born: now(), T, s: 0 });
    },
    // how: 'sea', 'land' or 'hit'
    lands(x, y, z, how) {
      if (how !== 'sea') { for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, v = rand(12, 60); effects.emit('tracer', x, y, z, Math.cos(a) * v, rand(4, 40), Math.sin(a) * v, rand(0.18, 0.4), rand(0.3, 0.9), 0, 1); } return; }
      effects.emit('tracer', x, 1, z, 0, 0, 0, 4, 0.07, 0.5, 0.8); // it bursts as it strikes: one tall thin column, dirty with smoke at its foot
      for (let i = 0; i < 230; i++) { const q = Math.random(), a = Math.random() * 6.28; effects.emit('spray', x + Math.cos(a) * q, 0, z + Math.sin(a) * q, Math.cos(a) * q * 3.4, rand(9, 38) * (1.05 - 0.6 * q), Math.sin(a) * q * 3.4, rand(0.8, 2.2), rand(2.2, 5), 1.5, 0.85); }
      for (let i = 0; i < 12; i++) effects.emit('soot', x + jolt(5), 1, z + jolt(5), jolt(12), rand(2, 16), jolt(12), rand(1, 2.2), rand(1.2, 2.6), 2.2, 0.2);
    },
    update(dt, camera) {
      const t = now(), c = camera.position;
      marks = marks.filter((m) => { if (m.at > t) return true; mark(m, camera); return false; });
      // A shell leaves a thin line of smoke from its tracer behind
      shells = shells.filter((s) => {
        const age = Math.min(t - s.born, s.T), v = Math.hypot(s.vx, s.vz), step = 5 / v;
        for (s.s = Math.max(s.s, age - 0.3); s.s + step <= age; s.s += step) { const k = s.s + step * Math.random(), x = s.x + s.vx * k, y = s.y + s.vy * k - 0.5 * G * k * k, z = s.z + s.vz * k; if (Math.hypot(x - c.x, z - c.z) < 1500) effects.emit('mist', x, y, z, jolt(0.7), jolt(0.7), jolt(0.7), rand(0.35, 0.6), rand(0.9, 1.7), 2.2, 0.16); }
        return t - s.born < s.T;
      });
      mesh.visible = t <= until;
      if (!count) return;
      for (const a of all) { if (first + count <= MAX) a.addUpdateRange(first * 4, count * 4); else { a.clearUpdateRanges(); a.addUpdateRange(0, MAX * 4); } a.needsUpdate = true; }
      first = -1; count = 0;
    },
    clear() { marks = []; shells = []; until = -1; for (let i = 0; i < MAX; i++) from.setW(i, -1e6); mesh.visible = false; first = 0; count = MAX; } // all of it goes to the card with the next upload,
  };
}
