// Things that burn for a while: ships, aircraft on a deck, fuel, wreckage. Flames come from pictures of a real pool of burning fuel, worked out as a fluid
// beforehand (assets/flames.webp, 2 x 64 frames), and smoke from sixteen thick puffs, four shapes at four ages from tight to torn, each stored with the
// light that falls on it from six sides (assets/smoke-a.webp and smoke-b.webp), so that the sun, the sky and the fire below light it rightly from anywhere.
// Flames and smoke are sorted together and drawn in one go.
//   blaze.burn(key, how)   every frame for as long as something burns
//   blaze.lick(how)        one tongue of flame, or a jet of it with dir
//   blaze.puff(how)        one puff of smoke
import * as THREE from 'three';
import { shared, SEEN } from './water.js';
import { glows } from './glow.js';
import { WIND, gust } from './wind.js';
import { shine } from './nearlight.js';

const MOST = 1800, SIZE = 16, up = (a, b) => a + Math.random() * (b - a), r = (k) => (Math.random() - 0.5) * k;
let pictures = null;
export const loadBlaze = () => (pictures ??= Promise.all(['flames', 'smoke-a', 'smoke-b'].map((n) => new THREE.TextureLoader().loadAsync({ flames: new URL('../assets/flames.webp', import.meta.url).href, 'smoke-a': new URL('../assets/smoke-a.webp', import.meta.url).href, 'smoke-b': new URL('../assets/smoke-b.webp', import.meta.url).href }[n]))).then((l) => l.map((t) => { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t; })));

const vertexShader = /* glsl */ `
  attribute vec4 aAt, aHow, aMore, aLean; // place, half its size | angle or frame, which picture, age (0 to 3), cover | how dark, how much of the sun it gets, glow of the fire under it, a number of its own | flames: which way they stand and how wide for their height
  uniform vec3 uSun; uniform float uUnder; varying vec2 vUv; varying vec4 vHow, vMore; varying vec3 vSun, vUp; varying float vD, vM, vFire; ${SEEN}
  void main() {
    vec3 at = aAt.xyz; vec4 mv = viewMatrix * vec4(at, 1.0); vHow = aHow; vMore = aMore; vD = max(1.0, -mv.z); vFire = step(9.0, aHow.y); vM = uUnder > 0.5 ? seen(at) : 1.0; float size = aAt.w, nearer = 0.0;
    vec3 sun = normalize((viewMatrix * vec4(uSun, 0.0)).xyz), sky = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; vec2 q = position.xy;
    if (vFire < 0.5) {
      float c = cos(aHow.x), s = sin(aHow.x); mv.xy += mat2(c, s, -s, c) * q * size; mat2 back = mat2(c, -s, s, c); vSun = vec3(back * sun.xy, sun.z); vUp = vec3(back * sky.xy, sky.z); vUv = q * 0.5 + 0.5; mv.z += min(size * 0.55, vD * 0.4); vHow.w *= smoothstep(0.6, 2.3, vD / size); // nearer than it is, so that a deck does not cut it, and gone before the lens is inside it
    } else { // it stands on its foot, and leans over. From straight above one sees it as a lump, never as a line
      vec3 a = (viewMatrix * vec4(aLean.xyz, 0.0)).xyz; float flat_ = length(a.xy); vec2 along = normalize(a.xy + vec2(0.0, 0.25 * (1.0 - flat_))) * mix(0.55, 1.0, flat_), side = normalize(vec2(along.y, -along.x)); float k = position.y * 0.5 + 0.5;
      mv.xy += side * position.x * size * aLean.w + along * (k * 2.0 - 0.19) * size; mv.z += a.z * k * size; // where it is seen is where it stands; only its depth is a little nearer, so that the steel does not cut it
      nearer = min(0.5 + size * 0.7, vD * 0.3); vUv = vec2(position.x * (fract(aMore.w * 7.0) > 0.5 ? 0.5 : -0.5) + 0.5, k); vSun = vUp = vec3(0.0); vHow.w *= smoothstep(0.4, 1.8, vD / size);
    }
    gl_Position = vHow.w > 0.003 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0); if (nearer > 0.0 && vHow.w > 0.003) { vec4 c = projectionMatrix * vec4(0.0, 0.0, min(mv.z + nearer, -0.2), 1.0); gl_Position.z = c.z / c.w * gl_Position.w; }
  }`;
const fragmentShader = /* glsl */ `
  uniform sampler2D uFlames, uPuffA, uPuffB, uNoise; uniform vec3 uFog, uAir, uDusk; uniform float uFogDensity, uTime; varying vec2 vUv; varying vec4 vHow, vMore; varying vec3 vSun, vUp; varying float vD, vM, vFire;
  float frame(vec2 u, float n, float row, vec2 dx, vec2 dy) { return textureGrad(uFlames, (vec2(mod(n, 16.0), 7.0 - row * 4.0 - floor(n / 16.0)) + clamp(u, 0.01, 0.99)) / vec2(16.0, 8.0), dx, dy).r; }
  float six(vec3 d, vec3 a, vec3 b, float back) { vec3 w = d * d; return w.x * (d.x > 0.0 ? a.r : b.r) + w.y * (d.y > 0.0 ? a.g : b.g) + w.z * (d.z > 0.0 ? a.b : back); }
  void main() {
    float f = exp(-pow(vD * uFogDensity, 2.0));
    if (vFire > 0.5) {
      vec2 u = vUv; float n = texture2D(uNoise, vec2(u.x * 0.35 + vMore.w * 5.0, u.y * 0.5 - uTime * 0.55 + vMore.w)).r - 0.5; u.x += n * 0.22 * u.y; u.y += n * 0.08 * u.y;
      vec2 dx = dFdx(vUv) / vec2(16.0, 8.0), dy = dFdy(vUv) / vec2(16.0, 8.0); float at = clamp(vHow.x, 0.0, 62.99), i = floor(at), row = step(9.5, vHow.y), v = mix(frame(u, i, row, dx, dy), frame(u, i + 1.0, row, dx, dy), at - i);
      v *= smoothstep(0.02, 0.24, vUv.y + n * 0.16 - 0.04 * pow(abs(vUv.x * 2.0 - 1.0), 2.0)); v = max(0.0, v - (1.0 - vHow.w) * 0.8) * (1.0 + n * 0.9); // it dies from its edges inwards
      float heat = v * vMore.x * (1.12 - 0.55 * vUv.y); vec3 c = mix(mix(vec3(0.42, 0.055, 0.008), vec3(1.0, 0.36, 0.045), smoothstep(0.05, 0.38, heat)), mix(vec3(1.0, 0.62, 0.17), vec3(1.0, 0.93, 0.66), smoothstep(0.72, 1.0, heat)), smoothstep(0.34, 0.74, heat));
      float a = smoothstep(0.03, 0.34, v); if (a < 0.004) discard; gl_FragColor = vec4(mix(uFog, c, f) * a, a * mix(0.45, 0.92, smoothstep(0.1, 0.6, v))) * min(1.0, vM * 1.6); return;
    }
    float n = texture2D(uNoise, vUv * 0.45 + vMore.w * 3.0 + uTime * 0.008).r - 0.5, m = texture2D(uNoise, vUv.yx * 0.5 + vMore.w * 5.0 - uTime * 0.007).r - 0.5; vec2 u = clamp(vUv + vec2(n, m) * 0.10, 0.008, 0.992), dx = dFdx(vUv) * 0.25, dy = dFdy(vUv) * 0.25; // it goes on turning over slowly
    float g = clamp(vHow.z, 0.0, 2.999), i = floor(g), row = 3.0 - vHow.y; vec2 c0 = (vec2(i, row) + u) * 0.25, c1 = (vec2(i + 1.0, row) + u) * 0.25; vec3 a = mix(textureGrad(uPuffA, c0, dx, dy).rgb, textureGrad(uPuffA, c1, dx, dy).rgb, g - i), b = mix(textureGrad(uPuffB, c0, dx, dy).rgb, textureGrad(uPuffB, c1, dx, dy).rgb, g - i);
    float cover = b.b * vHow.w; if (cover < 0.004) discard; float back = 1.0 - 0.9 * b.b, lit = six(vSun, a, b, back) * vMore.y, sky = 0.15 + 0.85 * six(vUp, a, b, 0.5 * (a.g + back)), warm = six(-vUp, a, b, back);
    vec3 black = vec3(0.012, 0.012, 0.014) + vec3(0.044, 0.047, 0.054) * sky + vec3(0.165, 0.160, 0.158) * lit, pale = vec3(0.16, 0.175, 0.19) + vec3(0.30, 0.32, 0.345) * sky + vec3(0.50, 0.485, 0.455) * lit, c = mix(pale, black, vMore.x) * uAir * uDusk;
    c += vec3(1.0, 0.30, 0.045) * vMore.z * (0.75 + 2.4 * (1.0 - min(1.0, uAir.g))) * (warm * warm * warm * 1.1 + 0.02); gl_FragColor = vec4(mix(uFog, c, f), 1.0) * cover * min(1.0, vM * 1.6); gl_FragColor.rgb *= vM;
  }`;

export async function createBlaze(scene) {
  const [flames, a, b] = await loadBlaze(), geo = new THREE.InstancedBufferGeometry(), data = new THREE.InstancedInterleavedBuffer(new Float32Array(MOST * SIZE), SIZE); data.setUsage(THREE.DynamicDrawUsage); const D = data.array;
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); geo.setIndex([0, 1, 2, 2, 1, 3]); ['aAt', 'aHow', 'aMore', 'aLean'].forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(data, 4, i * 4))); geo.instanceCount = 1; // one, so that the warm-up has something to draw
  const mat = glows(new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...shared, uFlames: { value: flames }, uPuffA: { value: a }, uPuffB: { value: b } }, transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5.97; mesh.visible = false; scene.add(mesh); // over the sea and the trails of missiles
  let list = []; const fires = new Map(); let clock = 0, count = 0, few = 1;

  // Smoke. size: metres, half. rise: how hard its heat carries it up. dark: 1 black, 0 pale grey. glow: light of the fire under it. rank: 0 lives longest; the others make it dense near the fire and leave once the smoke has spread
  function puff({ x, y, z, vx = 0, vy = 0, vz = 0, size = 3, life = 30, rise = 6, dark = 1, glow = 0, cover = 0.95, grow = 1, sun = 1, wide = 1, from = null }) {
    if (count > MOST - 60) return; count++; list.push({ smoke: true, x, y, z, vx, vy, vz, size, life, rise, dark, glow, cover, grow, sun, wide, from, t: 0, a: Math.random() * 6.283, spin: r(0.12), kind: Math.floor(Math.random() * 4), own: Math.random(), old: r(0.5) });
  }
  // A tongue of flame. at(o): puts it where its foot is now, so that it goes along with what burns. high: metres. lean: metres a second of wind over it
  function lick({ x = 0, y = 0, z = 0, at = null, high = 4, wide = 1, life = 1.4, lean = null, heat = 1, vx = 0, vy = 0, vz = 0, dir = null }) {
    if (count > MOST - 20) return; count++; const pace = up(24, 34), from = Math.random() * Math.max(1, 62 - pace * life); list.push({ x, y, z, at, high, wide, life, heat, vx, vy, vz, lx: lean ? lean[0] : 0, lz: lean ? lean[1] : 0, t: 0, from, pace, row: Math.random() < 0.5 ? 9 : 10, own: Math.random(), dir });
  }

  // Something burns. how: spot(o) puts a place on it for smoke, in the world, into o.x, o.y, o.z (and may refuse with false); foot(o) one on its surface for a flame, which way that faces (o.n), and how near to the heart of the fire (o.core, 1 to 0), at the heart itself if asked for; struck: a count that goes up when it is hit again; k: 0 to 1; wide: metres across, half; v: its speed, [x, z];
  // far: metres to the camera; dark: colour of its smoke; tall: how high its flames get for its width; over: metres its flames are spread over, if that is more than wide, as round a hole
  function burn(key, how) {
    let f = fires.get(key); if (!f) fires.set(key, (f = { licks: [], soot: 0, seed: Math.random() * 90, x: 0, y: -99, z: 0, n: 0 })); f.seen = clock; f.how = how; return f;
  }
  function tongue(f, o, high, wide, life, lean, heat) { // the wind does not blow it into a wall
    const wall = o.n.y < 0.5 ? 3 : 0, into = Math.min(0, lean[0] * o.n.x + lean[1] * o.n.z), was = list.length; lick({ ...o, high, wide, life, lean: [lean[0] + o.n.x * (wall - into), lean[1] + o.n.z * (wall - into)], heat });
    if (list.length === was) return false; const l = list[was]; if (!f.lit) l.t = Math.random() * l.life; f.licks.push(l); return true;
  }
  function tend(f, dt) {
    const { k, wide, v = [0, 0], far = 0, dark = 1, tall = 1, spot, foot, over = 0, struck = 0, thick = 1 } = f.how, s = f.seed, t = clock; if (!(k > 0)) return;
    // No fire is the same from one moment to the next: it breathes, dies down, and flares up when it finds something new
    f.flare = Math.max(0, (f.flare ?? 0) - dt * 0.7); if (Math.random() < dt * 0.11) f.flare = up(0.4, 1); const live = k * (0.80 + 0.16 * Math.sin(t * 0.43 + s) + 0.12 * Math.sin(t * 1.27 + s * 2) + 0.45 * f.flare); f.live = live;
    // A great flame, when something heavy has just caught or fuel gets into it, and now and then in a big fire. In some seconds it has burnt off, and what clings to the steel is left
    const fresh = k - (f.calm ?? 0) > 0.22, hit = struck > (f.struck ?? struck); f.struck = struck; f.calm = fresh ? k : (f.calm ?? 0) + (k - (f.calm ?? 0)) * Math.min(1, dt * 0.3);
    if (fresh || hit) f.great = Math.max(f.great ?? 0, Math.min(1, 0.25 + 0.75 * k) * up(0.75, 1)); else if (k > 0.45 && !(f.great > 0.05) && Math.random() < dt * 0.035 * k) f.great = k * up(0.45, 0.95);
    f.great = Math.max(0, (f.great ?? 0) - dt * (0.07 + 0.10 * (f.great ?? 0))); const great = f.great ** 1.15;
    const g = gust(t), lean = [WIND[0] * g - v[0], WIND[1] * g - v[1]], want = Math.max(2, Math.round((9 + (15 + 7 * Math.min(8, Math.max(wide, over))) * k) * (0.55 + 0.45 * few) * (far > 1400 ? 0.5 : 1)));
    f.licks = f.licks.filter((l) => l.t < l.life); for (let n = want - f.licks.length; n > 0; n--) {
      const o = {}; if (foot(o) === false) continue; const wall = o.n.y < 0.5, c = o.core; // tall and close together at the heart, where they join; low at the edge
      const high = Math.max(0.8, tall * (0.9 + wide * 0.95) * (0.45 + 0.85 * live) * (0.26 + 0.86 * c ** 1.2) * up(0.6, 1.2) * (1 + great * c) * (wall ? 0.8 : 1) * (far > 900 ? 1.25 : 1));
      tongue(f, o, high, up(1.25, 2.1) - 0.35 * c, up(0.7, 1.7), lean, up(0.9, 1.1) + 0.14 * c);
    }
    // The great flame: a few tall ones, one within the other, from the heart of the fire
    f.tall = (f.tall ?? []).filter((l) => l.t < l.life); for (let n = Math.round((3 + 9 * great) * (0.6 + 0.4 * few)) * (great > 0.03) - f.tall.length; n > 0; n--) {
      const o = {}; if (foot(o, true) === false) continue; const high = tall * (3 + wide * 3.7) * (0.25 + 0.85 * great) * (0.45 + 0.6 * o.core) * up(0.55, 1.1); if (tongue(f, o, high, up(0.9, 1.35), up(0.8, 1.7), lean, up(0.82, 1.02))) f.tall.push(f.licks.pop());
    }
    f.lit = true; const o = {}; if (spot(o) !== false) { f.x += (o.x - f.x) * (f.y < -90 ? 1 : 0.06); f.z += (o.z - f.z) * (f.y < -90 ? 1 : 0.06); f.y += (o.y - f.y) * (f.y < -90 ? 1 : 0.06); f.ok = clock; }
    if (clock - (f.ok ?? -9) > 0.5) return; const flick = 0.72 + 0.16 * Math.sin(t * 9.1 + s) + 0.12 * Math.sin(t * 15.7 + s * 3) * Math.sin(t * 5.3 + s);
    shine(f.x + lean[0] * 0.12, f.y + 1.5 + wide * 0.6, f.z + lean[1] * 0.12, 0xff8c20, 16 + 9 * wide, (0.9 + 3.2 * live + 4 * great) * flick);
    const flow = Math.hypot(lean[0], lean[1]) / (0.7 + 0.5 * wide); // so many that each one still touches the last
    f.soot += dt * Math.max(2.2 + 5.2 * k, Math.min(9, flow * 1.1)) * (0.5 + 0.5 * few) * thick * (count > MOST * 0.6 ? 0.45 : 1) * (far > 1600 ? 0.6 : 1);
    while (f.soot > 1) {
      f.soot--; if (spot(o) === false) continue; const n = f.n++, rank = n % 4 === 0 ? 1 : n % 2 === 0 ? 0.6 : k > 0.7 ? 0.2 : 0.34, beat = 0.88 + 0.26 * Math.sin(t * 1.9 + s) + 0.26 * Math.sin(t * 0.62 + s * 2), size = (0.7 + 0.5 * wide) * (0.6 + 0.5 * live) * (1 + 0.35 * great) * beat * up(0.6, 1.45), high = (0.9 + wide * 0.95) * (0.4 + 0.6 * live) * (1 + 1.5 * great) * tall;
      puff({ x: o.x + lean[0] * 0.055 * high, y: o.y + high * up(0.7, 1.15), z: o.z + lean[1] * 0.05 * high, vx: v[0] * 0.5 + r(1.5) + (o.ox ?? 0), vy: 0, vz: v[1] * 0.5 + r(1.5) + (o.oz ?? 0), size, life: (14 + 52 * k) * rank * up(0.8, 1.15), rise: (3.4 + 4.4 * live) * beat * up(0.74, 1.24), dark: dark * up(0.86, 1), glow: 0.9 * Math.min(1, 0.4 + live) + 0.5 * great, cover: up(0.8, 0.97) * Math.min(1, 0.5 + k), grow: 1.4 - 0.4 * k, wide: (0.55 + 0.5 * live) * up(0.75, 1.3), from: f });
    }
    if (far < 500 && Math.random() < dt * 6 * live * few) api.onEmber?.(o.x, o.y + 1 + wide * 0.5, o.z, lean[0] * 0.5, up(3, 9), lean[1] * 0.5);
  }

  const order = (p, q) => q.d - p.d;
  const api = {
    mesh, puff, lick, burn, onEmber: null, get count() { return count; },
    update(dt, camera, share = 1) {
      clock += dt; few = share; if (dt > 0) for (const [key, f] of fires) { if (clock - f.seen > dt * 1.5) { fires.delete(key); continue; } tend(f, dt); }
      const g = gust(clock), wx = WIND[0] * g, wz = WIND[1] * g, e = camera.matrixWorld.elements, cx = camera.position.x, cy = camera.position.y, cz = camera.position.z, S = shared.uSun.value; let n = 0;
      for (const p of list) {
        p.t += dt; if (p.t > p.life) continue; list[n++] = p;
        if (p.from && clock - (p.from.ok ?? clock) > 0.6) { const low = Math.max(0, 1 - p.y / 110); p.t += dt * 2.4 * low; p.y += dt * 2 * low; } // its fire is out or drowned: with nothing left to feed it, it thins and lifts, from below
        if (p.smoke) { // hot at first, it shoots up and then ever more slowly, bends over with the wind and takes in air, which makes it swell
          const k = Math.exp(-dt * 0.9), lift = p.rise * (p.t + 0.7) ** -0.36, more = 0.30 + 0.6 * p.wide; p.vx = wx + (p.vx - wx) * k; p.vz = wz + (p.vz - wz) * k; p.vy *= Math.exp(-dt * 1.6); p.x += p.vx * dt; p.z += p.vz * dt; p.y += (p.vy + lift) * dt; p.size += p.grow * more * lift * 0.43 * dt; p.a += p.spin * dt; if (p.y < p.size * 0.3) p.y += (p.size * 0.3 - p.y) * Math.min(1, dt); // it lies on the sea, not in it
        } else if (p.at) p.at(p); else { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < -0.5) p.t = 99; }
        p.d = (cx - p.x) * e[8] + (cy - p.y) * e[9] + (cz - p.z) * e[10] - (p.smoke ? 0 : 1 + p.high * 0.2);
      }
      list.length = count = n; list.sort(order); let i = 0;
      for (const p of list) {
        if (p.d < -p.size || (!p.smoke && p.d < 0)) continue; const q = p.t / p.life, j = i++ * SIZE; D[j] = p.x; D[j + 1] = p.y; D[j + 2] = p.z;
        if (p.smoke) {
          const in_ = Math.min(1, p.t / 0.45), out = q > 0.3 ? 1 - (q - 0.3) / 0.7 : 1; D[j + 3] = p.size * 1.32; D[j + 4] = p.a; D[j + 5] = p.kind; D[j + 6] = Math.max(0, Math.min(3, p.t * 0.10 + p.old)); const big = p.size / Math.max(p.d, 1); D[j + 7] = p.cover * in_ * out ** 1.3 * (big > 0.18 ? Math.max(0, Math.min(1, (0.18 / big - p.own) * 5 + 1)) : 1); // inside a cloud a few of them are enough, for each one covers the whole picture
          if (D[j + 7] < 0.01) { i--; continue; }
          D[j + 8] = p.dark * (1 - 0.30 * Math.min(1, p.t / 40)); D[j + 9] = p.sun; D[j + 10] = p.glow * Math.exp(-p.t * 1.1); D[j + 11] = p.own;
        } else {
          if (p.dir) { const l = Math.hypot(...p.dir) || 1; D[j + 12] = p.dir[0] / l; D[j + 13] = p.dir[1] / l; D[j + 14] = p.dir[2] / l; }
          const w = Math.hypot(p.lx, p.lz), bend = Math.min(1.1, w * 0.062) / Math.max(w, 0.01), lx = p.lx * bend, lz = p.lz * bend, l = Math.hypot(lx, 1, lz), on = Math.min(1, p.t / 0.22) * Math.min(1, (p.life - p.t) / 0.32); D[j + 3] = p.high * 0.62 * (0.8 + 0.2 * on); D[j + 4] = p.from + p.t * p.pace; D[j + 5] = p.row; D[j + 6] = 0; D[j + 7] = on;
          D[j + 8] = p.heat; D[j + 9] = 0; D[j + 10] = 0; D[j + 11] = p.own; if (!p.dir) { D[j + 12] = lx / l; D[j + 13] = 1 / l; D[j + 14] = lz / l; } D[j + 15] = 0.5625 * p.wide;
        }
      }
      mesh.visible = i > 0; geo.instanceCount = i; if (i) { data.clearUpdateRanges(); data.addUpdateRange(0, i * SIZE); data.needsUpdate = true; }
    },
    fire: (key) => fires.get(key),
    clear() { list = []; fires.clear(); count = 0; mesh.visible = false; },
  };
  return api;
}
