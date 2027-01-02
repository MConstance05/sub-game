// A submarine at the surface. Its back lifts the sea in a smooth hump before it breaks through; water pours off it as it comes out, in sheets
// where it hangs clear and as a white film down its sides; a bow thrown out by a fast rise falls back with all its weight, drives the sea out
// from under it and sends a low wave running away from the hull. Under way it pushes a bow wave and draws a wake (wake.js), and so does the
// sail, or a raised mast, when that is all that sticks out. All of it goes by how fast each part of the hull moves through the surface, so a slow
// rise hardly stirs the sea. Only looks: where the boat is, and what can hear or hit it, is decided elsewhere.
import * as THREE from 'three';
import { clamp } from '../sim/constants.js';
import { radiusAt } from './hull.js';
import { shared, waveHeight, SEEN, SKY } from './water.js';
import { NEAR_GLSL, NEAR_MOST } from './nearshader.js';
import { createWetness, SAIL } from './wetness.js';
import { RISINGS, RINGS, lowWave, lowWaves } from './risingsea.js';
import { createLapping } from './lapping.js';

let STEM = 53.6, LONG = 101.6, REST = 2.4; const G = 9.81, N = 27, R = Math.random, j = (k) => (R() - 0.5) * k, soft = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const ALONG = Array(N), WIDE = Array(N), measure = () => { for (let i = 0; i < N; i++) { ALONG[i] = STEM - (i / (N - 1)) * LONG; WIDE[i] = radiusAt(-ALONG[i]); } }; measure(); // metres forward of the middle, and how thick the hull is there
let front = null; export const takeSea = (stem, long, rest, bow = null) => { STEM = stem; LONG = long; REST = rest; front = bow; measure(); }; // for the model of the next submarine, which has a bow wave of its own too (bowflow.js of the new boat)
const PARTS = [46, 34, 20, 4, -14, -34]; // each part of the hull that can come out and fall back by itself
const PITCH = 2.1, PITCH_CALM = 0.3, HEAVE = 1.25, HEAVE_CALM = 0.24; // how fast it rocks and bobs, and how soon that dies away

// The sheets that fall from the sides while they hang above the sea, and from the two planes on the sail
const CROWN = 34, SPAN = 25, CROWNS = 4, swell = new Float32Array(84); // the net of water pushed up over the bow
const POSTS = 46, FALL = 8, PLANE = 9, SHEETS = 3, BURSTS = 10;
function curtainMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: shared,
    vertexShader: 'attribute vec4 aFall; varying vec4 vFall; varying vec3 vW; void main() { vFall = aFall; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec4 vFall; varying vec3 vW; uniform sampler2D uNoise; uniform float uTime, uUnder, uFogDensity; uniform vec3 uFog, uAir, uSun; ${NEAR_GLSL}
      void main() { // along the hull, metres it has fallen, 0 at the top to 1 at the sea, how much water
        if (uUnder > 0.5 || abs(vFall.w) < 0.01) discard; bool up = vFall.w < 0.0; float much = abs(vFall.w), run = up ? vFall.y * 1.1 - uTime * 2.0 : vFall.y - uTime * 6.5, a = vFall.x, t = vFall.z; // less than 0: thrown up, not falling. t is 0 at its foot then
        vec3 toEye = normalize(cameraPosition - vW); float flat_ = abs(dot(normalize(cross(dFdx(vW), dFdy(vW))), toEye)); // seen along its edge a thin sheet would be a line
        float n1 = texture2D(uNoise, vec2(a / 31.0, run / 60.0)).r, n2 = texture2D(uNoise, vec2(a / 11.0 + n1 * 0.3, run / 24.0)).r, n3 = texture2D(uNoise, vec2(a / 4.5 + n1 * 0.5, run / 11.0 + 0.3)).b;
        float n4 = texture2D(uNoise, vec2(a / 1.9 + n2 * 0.4, run / 5.2)).g, pat = n1 * 0.24 + n2 * 0.32 + n3 * 0.26 + n4 * 0.18, open = 0.84 - 0.70 * much + 0.26 * t; // whole at its lip, torn into strings and drops on the way down
        float body = smoothstep(open - 0.06, open + 0.34, pat), veil = 0.34 * much * (1.0 - 0.6 * t) * smoothstep(0.25, 0.7, n1 * 0.6 + n2 * 0.4); float alpha = max(body * 0.88, veil * (up ? 0.5 : 1.15)) * smoothstep(0.05, 0.40, flat_) * (up ? smoothstep(0.95, 0.30, t + (n2 - 0.5) * 0.9 + (n3 - 0.5) * 0.4) : smoothstep(0.0, 2.4 + 2.5 * (1.0 - much), vFall.y + (pat - 0.5) * 3.2) * smoothstep(1.0, 0.72, t));
        if (alpha < 0.01) discard; vec3 col = mix(vec3(0.42, 0.57, 0.64), vec3(0.95, 0.98, 0.99), clamp(0.40 + (n2 + n3 - 1.0) * 1.1 + body * 0.35, 0.0, 1.0)) * uAir;
        for (int i = 0; i < ${NEAR_MOST}; i++) { if (i >= uNear) break; vec4 l = uNearAt[i]; vec3 o = l.xyz - vW; float q = dot(o, o) / (l.w * l.w); if (q < 1.0) col += sqrt(uNearCol[i].rgb) * (1.0 - q) * (1.0 - q) / (1.0 + 14.0 * q) * 0.35; }
        float f = exp(-pow(distance(vW, cameraPosition) * uFogDensity, 2.0)); gl_FragColor = vec4(mix(uFog, col, f), alpha);
      }`,
  });
}
// The water that is pushed up in front of a blunt bow and slides over it, smooth and dark, until it breaks white at the shoulders. A net that stands as high as the
// water does: whatever is higher sticks out of it. The same, small, in front of the sail and the masts
function crownMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: shared,
    vertexShader: 'attribute vec4 aHow; varying vec4 vHow; varying vec3 vW, vN; void main() { vHow = aHow; vW = position; vN = normal; vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; }',
    fragmentShader: /* glsl */ `
      varying vec4 vHow; varying vec3 vW, vN; uniform sampler2D uNoise, uRipple; uniform float uTime, uUnder, uFogDensity; uniform vec3 uSun, uFog; ${SKY} ${SEEN} ${NEAR_GLSL}
      void main() { // metres behind the stem that stay with the water, across, how high it stands, how white
        if (uUnder > 0.5 || vHow.z < 0.02) discard; vec2 q = vHow.xy; vec3 v = cameraPosition - vW; float dist = length(v); v /= dist;
        float n1 = texture2D(uNoise, vec2(q.x / 34.0, q.y / 17.0)).r, n2 = texture2D(uNoise, vec2(q.x / 15.0, q.y / 5.5) + n1 * 0.2).g, n3 = texture2D(uNoise, vec2(q.x / 5.0, q.y / 2.6) + n1 * 0.3).b;
        vec2 ripple = (texture2D(uRipple, vec2(q.x / 17.0, q.y / 9.0)).xy - 0.502) * 0.45; vec3 N = normalize(normalize(vN) + vec3(ripple.x, 0.0, ripple.y)); if (dot(N, v) < 0.0) N = reflect(N, v);
        float fres = 0.03 + 0.97 * pow(1.0 - max(dot(N, v), 0.0), 5.0); vec3 r = reflect(-v, N); r.y = abs(r.y) + 0.05; float lean = max(dot(-v, uSun), 0.0);
        vec3 col = mix((vec3(0.012, 0.085, 0.135) + vec3(0.012, 0.13, 0.13) * (0.22 + 0.6 * lean)) * uAir, skyColor(normalize(r)), min(fres, 0.7)) + vec3(1.0, 0.94, 0.8) * uKey * 0.5 * pow(max(dot(N, normalize(uSun + v)), 0.0), 300.0);
        float pat = n1 * 0.30 + n2 * 0.38 + n3 * 0.32, foam = smoothstep(0.92 - 0.74 * vHow.w, 1.10 - 0.62 * vHow.w, pat); vec3 white = mix(vec3(0.52, 0.66, 0.73), vec3(0.97, 0.99, 0.99), clamp(0.5 + 0.35 * dot(N, uSun) + (n2 + n3 - 1.0) * 0.9, 0.0, 1.0)) * uAir;
        for (int i = 0; i < ${NEAR_MOST}; i++) { if (i >= uNear) break; vec4 l = uNearAt[i]; vec3 o = l.xyz - vW; float k = dot(o, o) / (l.w * l.w); if (k < 1.0) white += sqrt(uNearCol[i].rgb) * (1.0 - k) * (1.0 - k) / (1.0 + 14.0 * k) * 0.35; }
        col = mix(col, white, foam); float f = exp(-pow(dist * uFogDensity, 2.0)), a = smoothstep(0.02, 0.7, vHow.z + (pat - 0.5) * 0.4) * mix(0.965, 0.98, foam); if (a < 0.01) discard; gl_FragColor = vec4(mix(hazeAt(-v), col, f), a);
      }`,
  });
}
function crown(mat) {
  const g = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < CROWN - 1; i++) for (let k = 0; k < SPAN - 1; k++) { const q = i * SPAN + k; idx.push(q, q + SPAN, q + 1, q + 1, q + SPAN, q + SPAN + 1); }
  for (const [name, n] of [['position', 3], ['normal', 3], ['aHow', 4]]) { const a = new THREE.BufferAttribute(new Float32Array(CROWN * SPAN * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); } g.setIndex(idx);
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 5.18; m.visible = false; return m;
}
function curtain(mat, few) {
  const strips = few ? [[POSTS, FALL], [POSTS, FALL]] : [[POSTS, FALL], [POSTS, FALL], [POSTS, FALL], [POSTS, FALL], [PLANE, FALL], [PLANE, FALL]], count = strips.reduce((n, [a, b]) => n + a * b, 0), g = new THREE.BufferGeometry(), idx = []; let at = 0;
  for (const [a, b] of strips) { for (let i = 0; i < a - 1; i++) for (let k = 0; k < b - 1; k++) { const q = at + i * b + k; idx.push(q, q + b, q + 1, q + 1, q + b, q + b + 1); } at += a * b; }
  for (const [name, n] of [['position', 3], ['aFall', 4]]) { const a = new THREE.BufferAttribute(new Float32Array(count * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); } g.setIndex(idx);
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 5.3; m.visible = false; return m;
}

const spot = [0, 0]; // for the many places of one net, so that none leaves anything behind for the memory clean-up
export function createSubSea(stage) {
  const { scene, effects: fx, wakes } = stage, lapping = createLapping(scene), flow = front?.(stage), lees = [], boats = new Map(), rings = (lowWaves.list = []), mat = curtainMaterial(), sheets = Array.from({ length: SHEETS }, () => { const m = curtain(mat); scene.add(m); return m; }), humps = [], pouring = [], thrown = [], bursts = Array.from({ length: BURSTS }, () => { const m = curtain(mat, true); scene.add(m); return m; }), cover = crownMaterial(), crowns = Array.from({ length: CROWNS }, () => { const m = crown(cover); scene.add(m); return m; }), pushing = [];
  const get = (key, e) => { let b = boats.get(key); if (!b) boats.set(key, (b = { y: e.y, v: 0, up: 0, p: e.p ?? 0, pv: 0, h: 0, hv: 0, lift: 0, plane: 0, d: new Float32Array(N), still: new Float32Array(N), was: new Float32Array(N).fill(NaN), half: new Float32Array(N), parts: PARTS.map((s) => ({ s, d: 9, low: 9, fast: 0 })), slams: [], quiet: 0 })); return b; };
  const ring = (x, z, h, high, half, from, long) => { if (high < 0.04) return; if (rings.length >= RINGS) rings.sort((a, b) => a.now - b.now).shift(); rings.push({ x, z, sin: Math.sin(h), cos: Math.cos(h), high, half, run: from, from, long, now: high, t: 0 }); };
  const at = (list, s) => { const f = clamp(((STEM - s) / LONG) * (N - 1), 0, N - 1.001), i = f | 0; return list[i] + (list[i + 1] - list[i]) * (f - i); };

  const seaAt = (x, z, time) => waveHeight(x, z, time) + lowWave(x, z); // with the waves that a hull has sent out itself

  return {
    // How it rocks and bobs: it has weight, so it swings on past the place where it comes to rest. Before the rest is worked out from where it is drawn
    sway(key, o, e, dt) {
      const b = get(key, e), p = e.p ?? 0, v = dt > 0 ? (e.y - b.y) / dt : b.v;
      b.own = clamp((b.own ?? 0) + (e.tip === undefined ? -dt / 3 : dt / 0.4), 0, 1); const near = clamp((e.y + 13) / 7, 0, 1) * (1 - soft(0, 1, b.own)); // a boat that bursts out moves by the rules of its own weight already (sim/breach.js)
      if (dt > 0) {
        if (e.tip !== undefined) b.up = 0; else if (e.y < -REST - 0.12) b.up += (Math.max(0, v) - b.up) * Math.min(1, dt * 14); // how fast it came up, just before it got there
        else if (b.up > 0.25 && Math.abs(e.y + REST) < 0.12 && v < 0.35) { b.hv += Math.min(b.up, 6) * 0.42; b.stopped = b.up; b.up = 0; } else if (e.y > -REST + 0.5) b.up = 0;
        if (near <= 0) { b.p = p; b.pv = b.h = b.hv = 0; }
        else for (let left = Math.min(dt, 0.25); left > 1e-6; left -= 0.02) { const q = Math.min(left, 0.02); b.pv += (PITCH * PITCH * (p - b.p) - 2 * PITCH_CALM * PITCH * b.pv) * q; b.p += b.pv * q; b.hv += (-HEAVE * HEAVE * b.h - 2 * HEAVE_CALM * HEAVE * b.hv) * q; b.h += b.hv * q; }
        b.y = e.y; b.v = v;
      }
      o.rotation.x += clamp(b.p - p, -0.065, 0.065) * near; o.position.y += b.h * near;
    },

    // Once a frame for each boat, when it is where it will be drawn. o: that place, e: its state
    follow(key, o, e, dt) {
      const b = get(key, e), c = stage.camera.position, time = stage.time, p = o.position, u = o.userData.water; b.seen = true;
      const far = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z), sp = Math.sin(o.rotation.x), cp = Math.cos(o.rotation.x), sin = Math.sin(e.h), cos = Math.cos(e.h), above = c.y > -3, v = Math.max(0, e.v), top = p.y + Math.abs(sp) * 50 + 17;
      if (top < -14 || far > (above ? 2200 : 700)) { if (b.wet) { b.wet.soak(); } if (u) u.uWetOn.value = b.wet && top < -14 ? 1 : 0; b.was.fill(NaN); b.lift = 0; b.slams.length = 0; return; }
      const place = (s, L, to = [0, 0]) => { to[0] = p.x + sin * cp * s + cos * L; to[1] = p.z - cos * cp * s + sin * L; return to; }, few = ({ low: 0.35, medium: 0.7, high: 1 }[stage.quality] ?? 0.7) * clamp(1.35 - far / 900, 0.12, 1);
      const { d, still, was, half } = b; for (let i = 0; i < N; i++) { place(ALONG[i], 0, spot); still[i] = waveHeight(spot[0], spot[1], time) - (p.y + sp * ALONG[i]); d[i] = still[i] + (rings.length ? lowWave(...place(ALONG[i], WIDE[i] + 1)) : 0); half[i] = Math.max(0.05, Math.sqrt(Math.max(0, WIDE[i] ** 2 - Math.min(d[i], WIDE[i]) ** 2 * (d[i] > 0 ? 1 : 0)))); } // d: how deep the middle line of the hull is at each place, in the hollows it has made itself too; still: without those
      const fresh = Number.isNaN(was[0]), bow = at(d, 47), mid = at(d, 0), press = Math.min((v * v) / (2 * G), 3.9) * soft(1.5, 7, v); // press: metres of water that pile up against whatever goes first

      // The water on it
      // How far it has gone, astern counted back. The next submarine goes by where it is drawn: the foam along it lies still in the sea then, as the sea's own does
      const ahead = front && b.x !== undefined ? (p.x - b.x) * sin - (p.z - b.z) * cos : v * dt; b.gone = ((b.gone ?? 0) + (Math.abs(ahead) < 12 ? ahead : v * dt)) % 34000; b.x = p.x; b.z = p.z;
      if (u) {
        if (u.uSeaAt) { let low = 0; if (rings.length && mid < 14) for (const s of [40, 20, 0, -25]) low = Math.min(low, lowWave(...place(s, 7))); u.uSeaAt.value = at(still, 0) + p.y + low * 1.3 - 3 * Math.min(1, -low) - 7 * soft(0, 1, b.own ?? 0); } b.wet ??= createWetness(); u.uWetMap.value = b.wet.map; u.uWetOn.value = 1;
        const nose = clamp((6.2 - Math.max(bow, 0)) / 4, 0, 1) * (bow > -2 ? 1 : 0); b.due = (b.due ?? 9) + dt; if (b.due > (far < 150 ? 0 : Math.min(0.12, far / 6000))) b.wet.update(o.updateMatrixWorld() ?? o.matrixWorld, time, Math.min(b.due, dt ? 1 : 0), (z) => press * nose * soft(-26, -47, z) + (z > -24 && z < -21 && mid > 5 ? press * 0.35 : 0), 0.7 + 0.06 * v), b.due = 0; // far off it is worked out less often
        if (above) { lapping.follow(b, u, o, { sp, sin, cos, v: flow ? Math.abs(e.v) : v, gone: b.gone ?? 0, lift: flow?.lift ? (z) => flow.lift(b, z) : undefined, far, dt, place, calm: 1 - soft(0, 1, b.own ?? 0), pour: (z) => b.wet.pourAt(z) }); const lee = far < 900 ? soft(11, 6, mid) : 0; if (lee > 0.02) lees.push({ far, lee, x: p.x, z: p.z, sin, cos }); } else u.uLap.value.x = 0;
      }

      // Bow waves and wakes: the hull's own, and one for the sail or the masts when the deck is under
      const deck = at(d, 16) - 5.95; b.boil = Math.max(0, (b.boil ?? 0) - dt / 3.5); for (let i = 0; i < N; i++) if (!fresh && dt > 0 && Math.abs(d[i]) < WIDE[i] + 0.5) { const w = (was[i] - still[i]) / dt; if (w > 0.8) b.boil = Math.max(b.boil, clamp((w - 0.8) / 7, 0, 1)); }
      const lies = (s) => { const q = at(d, STEM - s), r = at(WIDE, STEM - s); return clamp((q + r * 0.9) / (r * 0.5 + 0.1), 0, 1) * clamp((r + 1.3 - q) / 1.6, 0, 1); }; // 0 where it hangs clear, and where it is well under
      if (Math.min(...d) < 7.6) {
        const hull = (b.hull ??= { stem: STEM, long: LONG, draught: 8, screws: flow ? -0.02 : -0.01, flare: 0.1, calm: 0.4, white: 8, tall: flow ? 0 : 0.74, kick: flow ? 0 : 0.45, arms: flow ? 0 : 2.3, half: (s) => at(b.half, STEM - s) }), dip = clamp((bow + 4.5) / 6, 0, 1) * clamp((6.8 - bow) / 2.2, 0, 1);
        if (flow) { if (above && far < 1300) flow.follow(b, o, { v, bow, gone: b.gone, far, dt: fresh ? 0 : dt, place, few, time, sin, cos }); } else if (press > 0.15 && dip > 0.05 && above && far < 1300) pushing.push({ far, high: press * 1.12 * dip, stem: STEM, size: 1, run: b.gone, place, half: (s) => at(b.half, STEM - s), v });
        wakes.follow(key + ' hull', p, e.h, v, dip, dt, time, hull, (s) => lies(s) * (1 + Math.max(0.95 * b.boil, 0.62 * clamp((v - 4) / 11, 0, 1) * soft(12, 30, s))));
      }
      for (const [name, z0, z1, foot, head, h] of [['sail', SAIL.fore, SAIL.aft, flow ? SAIL.foot : 5.9, flow ? SAIL.top : 12.6, SAIL.half], ['mast', -17.3, flow ? -13.4 : -11.4, flow ? SAIL.top : 12.6, flow ? SAIL.top + 8 : 16.3, () => 0.34]]) {
        const deep = at(d, -(z0 + z1) / 2) - foot, up = name === 'mast' ? clamp((o.userData.mastsUp ?? 0) * 4 - 3, 0, 1) : 1; if (deep < 0.4 || deep > head - foot + 0.2 || !up) continue; // the sea stands somewhere up its height
        const long = z1 - z0, on = clamp((deep - 0.4) / 1.2, 0, 1) * clamp((head - foot + 0.2 - deep) / 0.6, 0, 1), hull = (b[name] ??= flow ? { stem: 1 - z1, long: 1, draught: 4, screws: -0.01, flare: 0, calm: 0.5, white: 8, tall: 0, arms: 0, half: () => 0.25 } : { stem: -z0, long, draught: 4, screws: -0.01, flare: 0, calm: 0.5, white: 8, tall: name === 'mast' ? 0.7 : 1.05, arms: name === 'mast' ? 2 : 4.4, half: (s) => h(z0 + s) });
        if (flow) { if (above && far < 700) flow.cut(name, { v, far, high: Math.min(press, 3) * (name === 'mast' ? 0.11 : 0.30) * on, stem: -z0, run: b.gone, place, sin, cos }); } else if (press > 0.15 && above && far < 500) pushing.push({ far: far + 1, high: Math.min(press, 3) * (name === 'mast' ? 0.32 : 0.76) * on, stem: -z0, size: name === 'mast' ? 0.07 : 0.2, run: b.gone, place, half: (s) => h(z0 + s), v });
        wakes.follow(`${key} ${name}`, p, e.h, v, on, dt, time, hull, () => on * (1 + 0.6 * b.boil));
        if (above && dt > 0 && v > 2.5) for (let n = dt * (name === 'mast' ? 110 : 700) * clamp((v - 2) / 11, 0, 1.2) ** 1.4 * on * few; R() < n; n--) { // spray off its leading edge
          const a = R() < 0.5 ? -1 : 1, s = R() ** 1.6 * long * 0.4, [x, z] = place(-z0 - s, a * (h(z0 + s) + 0.15 + s * 0.05)), k = name === 'mast' ? 0.5 : 1;
          fx.emit('spray', x, seaAt(x, z, time) + R() * press * 0.45 * k, z, cos * a * (1 + 3 * R()) * k + sin * v * 0.4, (1 + 4 * R() ** 2) * k * clamp(v / 9, 0.4, 1.3), sin * a * (1 + 3 * R()) * k - cos * v * 0.4, (0.03 + R() ** 4 * 0.1) * (0.5 + 0.5 * k), 0.3 + R() * 0.4, 0.2, 0.5 + 0.4 * R()); }
      }

      if (flow && above && far < 700) flow.cut('rudder', { v, far, high: Math.min(press, 3) * 0.16 * soft(8.6, 7.6, at(d, -54)) * soft(3, 4, at(d, -54)), stem: -54, run: b.gone, place, sin, cos }); // the tall rudder of the next submarine
      // Going astern the tail goes first: water heaps up where it comes out of the sea and against the back of the rudder, and the propulsor throws churned water up on both sides
      if (flow && above && far < 900 && e.v < -1) {
        const back = -e.v, high = Math.min((back * back) / (2 * G), 2) * soft(1, 3.5, back), turned = (s, L) => place(-s, -L); let i = N - 1; while (i > 0 && half[i] < 0.5) i--; const want = -ALONG[i]; b.tail = b.tail === undefined || Math.abs(want - b.tail) > 15 ? want : b.tail + (want - b.tail) * Math.min(1, dt * 1.5);
        const way = { far, run: -b.gone, place: turned, sin: -sin, cos: -cos }; flow.cut('stern', { ...way, v: back * 2.2, high: high * 0.80, stem: b.tail + 0.6 }); flow.cut('rudder', { ...way, v: back * 2, high: high * 0.50 * soft(8.6, 7.6, at(d, -54)) * soft(3, 4, at(d, -54)), stem: 59.6 });
        if (dt > 0 && far < 600) { for (let n = dt * 420 * soft(1.5, 5, back) * few; R() < n; n--) { const side = R() < 0.5 ? -1 : 1, s = R() ** 1.4 * 11, [x, z] = place(-b.tail - 1.2 + s, side * (at(half, -b.tail + s) + 0.3 + R())); fx.emit('spray', x, seaAt(x, z, time) + 0.1 + R() * high * 0.5, z, cos * side * (0.5 + 2 * R()) - sin * back * 0.3, 0.4 + 2.4 * R() ** 2, sin * side * (0.5 + 2 * R()) + cos * back * 0.3, 0.03 + R() ** 4 * 0.15, 0.35 + R() * 0.5, 0.9, 0.3 + 0.3 * R()); }
          b.churned = (b.churned ?? 0) + dt * back; if (b.churned > 1.1) { b.churned = 0; for (const side of [-1, 1]) { const [x, z] = place(-b.tail - 2 + j(3), side * (2.5 + 3.5 * R())); for (let n = 0; n < 4; n++) fx.emit('foam', x + j(4), 0.25, z + j(4), cos * side * 0.8, 0, sin * side * 0.8, 1.4 + 1.8 * R(), 8 + 6 * R(), 1.3, 0.55); } } }
      }
      // Masts that have just come out of the sea drip for a while
      if (flow) { b.masts = at(d, 15) > SAIL.top - 0.4 ? 1 : Math.max(0, (b.masts ?? 0) - dt / 24); const up = clamp((o.userData.mastsUp ?? 0) * 3 - 1, 0, 1); if (above && dt > 0 && far < 160 && b.masts > 0.02 && up > 0) for (let n = dt * 60 * b.masts ** 1.5 * up * few; R() < n; n--) { const [x, z] = place([17, 15.9, 14.75, 13.7][(R() * 4) | 0] + j(0.3), j(0.4)), y = p.y + sp * 15 + SAIL.top + 3.4 * R() * up; if (y > seaAt(x, z, time)) fx.emit('spray', x, y, z, sin * e.v, -0.4 - R(), -cos * e.v, 0.012 + 0.016 * R(), 0.5 + 0.5 * R(), 0.1, 0.55); } }
      // A sea that meets the sail at speed bursts up on either side of it
      const met = at(d, 23) - 5.9; b.sailed = Math.max(0, (b.sailed ?? 0) - dt); if (above && dt > 0 && !fresh && far < 900 && v > 5 && !b.sailed && met > 0.3 && met < 6.5) {
        const rise = (at(still, 23) - at(was, 23)) / dt; if (rise > 0.3 && rise < 14) { const k = clamp(0.3 + 0.4 * R() + rise / 3, 0.2, 1.2) * clamp((v - 4) / 10, 0.2, 1.3); b.sailed = 1.9 + R() * 1.4; b.burst = { k, t: 0 };
          if (k > 0.3) stage.onSplash?.(p, 0.25 * k); }
      }

      if (b.burst && dt > 0) { const q = b.burst, k = q.k, top = met + 5.5; for (let n = 8500 * k * few * dt * (1 - q.t / 0.45); R() < n; n--) {
        const side = R() < 0.5 ? -1 : 1, back = R() ** 1.5 * 5.5, f = R(), [x, z] = place(-SAIL.fore - 0.2 - back, side * (SAIL.half(SAIL.fore + back) + 0.15)), fan = 1 - back / 9, out = (2 + 6.5 * f) * (0.6 + 0.4 * k), size = 0.05 + R() ** 3 * 0.30;
        fx.emit('spray', x, p.y + top + R() * 0.8, z, cos * side * out + sin * v * 0.72 + j(1), (2.5 + 7.5 * (1 - 0.55 * f) * R() ** 0.6) * fan * (0.5 + 0.6 * k), sin * side * out - cos * v * 0.72 + j(1), size, 0.5 + R() * 0.7, 0.5, 0.5 + 0.4 * R());
        if (R() < 0.07) fx.emit('mist', x, p.y + top + 0.6, z, cos * side * out * 0.7 + sin * v * 0.7, 2.5 + 3 * R(), sin * side * out * 0.7 - cos * v * 0.7, 0.8 + R() * 1.6, 0.45 + R() * 0.4, 1.8, 0.24); }
        if ((q.t += dt) > 0.45) b.burst = null; }

      // The hump over its back while it is still under
      const rising = !fresh && dt > 0 ? clamp((at(was, 20) - at(still, 20)) / dt, 0, 16) : 0, want = 2.7 * clamp((rising - 0.7) / 11, 0, 1) ** 0.8 + (v > 3 ? 0.45 * press / 3.9 * soft(12, 7, mid) : 0); b.lift += (want - b.lift) * Math.min(1, dt * (want > b.lift ? 3.5 : 1.3));
      if (b.lift > 0.03 && deck < 14) humps.push({ x: p.x, z: p.z, sin, cos, deep: mid - 5.95, slope: -sp, lift: b.lift, far });
      if (b.stopped) { ring(p.x, p.z, e.h, 0.09 * Math.min(b.stopped, 6), 40, 6, 13); b.stopped = 0; }

      if (dt > 0 && !fresh) {
        const push = (s, k, side, x, z, out, up, size) => fx.emit('spray', x + j(1.4), seaAt(x, z, time) + 0.1, z + j(1.4), cos * side * out + sin * v * 0.5 + j(2), up, sin * side * out - cos * v * 0.5 + j(2), size, 0.6 + R() * 1.0 + 0.4 * k, 0.9, 0.35 + 0.45 * R());
        // The bow bursts through: a crown of water thrown up and outwards round it
        const nose = at(still, 47), bowUp = (at(was, 47) - nose) / dt; if (at(was, 47) > 4.4 && nose <= 4.4 && bowUp > 1.2) { const k = clamp((bowUp - 0.8) / 14, 0.05, 1.35); b.slams.push({ s: 44, k: k * 0.85, t: 0, up: 1.45, wide: 13, T: 0.7 }); ring(...place(40, 0), e.h, 0.5 * k, 9, 5, 17); if (k > 0.2) stage.onSplash?.(p, 0.45 * k); }
        // Where the hull slides up out of the sea it drags water up with it, and more pours back
        for (let i = 1; i < N - 1; i++) {
          const w = (was[i] - still[i]) / dt, cut = Math.abs(d[i]) < WIDE[i] + 0.3; if (!cut || !above) continue; const k = clamp((w - 0.9) / 11, 0, 1.2) + 0.55 * (b.wet?.rushAt(-ALONG[i]) ?? 0) * (d[i] < 3.2 ? 1 : 0.4); if (k < 0.02) continue;
          for (let n = dt * 78 * k ** 1.2 * few; R() < n; n--) { const side = R() < 0.5 ? -1 : 1, s = ALONG[i] + j(4), [x, z] = place(s, side * (at(half, s) + 0.3 + R() * 1.2)); push(s, k, side, x, z, 0.8 + 4.5 * R() * k, (1 + 9 * R() ** 1.7) * Math.sqrt(k), 0.09 + R() ** 3 * (0.35 + 0.5 * k)); }
          for (let n = dt * 4 * k * few; R() < n; n--) { const side = R() < 0.5 ? -1 : 1, s = ALONG[i] + j(4), [x, z] = place(s, side * (at(half, s) + 1.2)); fx.emit('mist', x, seaAt(x, z, time) + 0.7, z, cos * side * 2.5 + sin * v * 0.5, 1.5 + 4 * R() * k, sin * side * 2.5 - cos * v * 0.5, 1.6 + R() * 2.6 * (0.5 + k), 0.7 + R() * 0.8, 1.9, 0.2); }
        }
        // Each part that has been out goes back in as hard as it falls
        let hard = 0, where = 0, sum = 0;
        for (const q of b.parts) {
          const now = at(still, q.s), fall = (now - q.d) / dt; q.d = now; if (now < 0.2) { q.low = Math.min(q.low, now); q.fast = Math.max(q.fast * (1 - dt), clamp(fall, 0, 25)); }
          if (now < -2.4 || now > 0.6) q.in = false; if (q.in) q.low = 9; // it strikes the sea once each time
          if (q.low < -1.2 && now > -1.5 && fall > 0.6) { q.in = true; const k = clamp((Math.max(q.fast, fall) / 13) * (0.4 + 0.6 * clamp((-q.low - 1) / 9, 0, 1)), 0, 1.4); q.low = 9; q.fast = 0; if (k > 0.05) { b.slams.push({ s: q.s, k, t: 0, up: 1, wide: 15, T: 0.35 + 0.3 * k }); wakes.churn(key + ' hull', STEM - q.s, k * 0.9); if (k > 0.12 && far < 1500) burst({ s: q.s, wide: 13, k, up: 4 + 9 * k, out: 4 + 7.5 * k, off: 0.3, on: v * 0.5 }, p, sin, cos); hard = Math.max(hard, k); where += q.s * k; sum += k; } } else if (now > 0.6) q.low = 9;
        }
        if (hard) { b.quiet = 0; b.hit = Math.max(b.hit ?? 0, hard); b.hitAt = where / sum; if (hard > 0.15) { stage.onSplash?.(p, Math.min(1, 0.25 + 0.75 * hard)); stage.shakeFrom(p, 1.3 * hard); } }
        if (b.hit && (b.quiet += dt) > 0.12) { ring(...place(b.hitAt, 0), e.h, Math.min(2.1, 0.7 * b.hit + 1.15 * b.hit * b.hit), 22, 6, 19 + 8 * b.hit); b.hit = 0; }
        b.slams = b.slams.filter((m) => {
          const k = m.k, r = Math.sqrt(k), left = 1 - m.t / m.T; m.t += dt;
          if (c.y < 1) for (let n = (700 * k * few * dt) / m.T; R() < n; n--) { const s = clamp(m.s + j(m.wide * 2.6), -46, 53), side = R() < 0.5 ? -1 : 1, [x, z] = place(s, side * R() * (at(half, s) + 1.5)); fx.emit('bubble', x, -1 - R() * 6 * r, z, cos * side * 5 * R() * r + j(3), -3 * r * R(), sin * side * 5 * R() * r + j(3), 0.2 + R() ** 2 * 1.3, 1.6 + R() * 2.6, 0.7, 0.7); } // the air it drives down with it, seen from below
          if (!above) return m.t < m.T;
          for (let n = (2900 * k * few * dt * (0.25 + 1.5 * left * left)) / m.T + (m.t <= dt ? 420 * k * few : 0); R() < n; n--) { const side = R() < 0.5 ? -1 : 1, off = (R() + R() + R() - 1.5) * m.wide * 1.3, s = clamp(m.s + off, -46, 53), [x, z] = place(s, side * (at(half, s) + 0.4 + R() * 1.6)), f = R(), q = 1 - Math.min(1, Math.abs(off) / (m.wide * 1.7)); push(s, k, side, x, z, (3 + 15 * f) * r, (2 + 18 * (1 - 0.7 * f) * R() ** 1.3) * r * (0.3 + 0.7 * q) * m.up, (0.07 + R() ** 4 * 0.62) * (0.5 + 0.5 * r)); }
          for (let n = (75 * k * few * dt * (0.3 + 1.4 * left * left)) / m.T; R() < n; n--) { const side = R() < 0.5 ? -1 : 1, s = clamp(m.s + (R() + R() - 1) * m.wide * 1.2, -46, 53), f = R(), [x, z] = place(s, side * (at(half, s) + 0.8 + R() * 2)); fx.emit('mist', x, seaAt(x, z, time) + 0.8, z, cos * side * (4 + 11 * f) * r + sin * v * 0.5, (1.5 + R() * 7 * (1 - 0.6 * f)) * r * m.up, sin * side * (4 + 11 * f) * r - cos * v * 0.5, (2 + R() ** 2 * 5) * (0.5 + 0.5 * r), 0.5 + R() * 0.7, 2.1, 0.14 + 0.16 * R()); }
          return m.t < m.T;
        });
        // Bow spray under way
        if (!flow && above && v > 3 && bow > -3 && bow < 6) for (let n = dt * 520 * clamp((v - 2) / 12, 0, 1.2) ** 2 * few; R() < n; n--) { const side = R() < 0.5 ? -1 : 1, s = 47 - R() ** 1.3 * 24, tall = wakes.height(key + ' hull') * 0.8, [x, z] = place(s, side * (at(half, s) + 2 + R() * 2.4)); fx.emit('spray', x, seaAt(x, z, time) + tall * (0.4 + 0.6 * R()), z, cos * side * (1.5 + 5 * R()) + sin * v * 0.5, 0.6 + 5 * R() ** 2, sin * side * (1.5 + 5 * R()) - cos * v * 0.5, 0.05 + R() ** 3 * 0.34, 0.6 + R() * 0.8, 1.3, 0.3 + 0.35 * R()); }
      }
      const planeOut = at(d, 17) < 9.6; b.plane = planeOut ? Math.max(0, b.plane - dt / 4.5) : clamp(0.35 + rising / 9, 0, 1); let much = b.plane * (planeOut ? 1 : 0); if (b.wet) for (const q of b.wet.pour) much = Math.max(much, q);
      if (above && much > 0.03 && far < 900) pouring.push({ b, p, sp, cp, sin, cos, v, far, place });
      was.set(still);
    },

    // After the boats
    done(dt) { flow?.done();
      lowWaves.x = stage.camera.position.x; lowWaves.z = stage.camera.position.z;
      humps.sort((a, b) => a.far - b.far); const n = Math.min(RISINGS, humps.length); shared.uRisings.value = n; for (let i = 0; i < n; i++) { const h = humps[i]; shared.uRiseAt.value[i].set(h.x, h.z, h.sin, h.cos); shared.uRiseHow.value[i].set(h.deep, h.slope, h.lift, 0); } humps.length = 0;
      lowWaves.rises.count = n; lowWaves.rises.at = shared.uRiseAt.value; lowWaves.rises.how = shared.uRiseHow.value; lapping.done(); lees.sort((a, b) => a.far - b.far); shared.uLees.value = Math.min(RISINGS, lees.length); for (let i = 0; i < shared.uLees.value; i++) { const q = lees[i]; shared.uLeeAt.value[i].set(q.x, q.z, q.sin, q.cos); shared.uLeeOn.value[i] = q.lee; } lees.length = 0;
      for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; r.run += dt * Math.sqrt((G * r.long) / 6.2832); r.now = r.high * Math.min(1, r.t / 0.5) / Math.sqrt(1 + (r.run - r.from) / 16) * soft(24, 9, r.t); if (r.t > 24) rings.splice(i, 1); }
      shared.uRings.value = rings.length; rings.forEach((r, i) => { shared.uRingAt.value[i].set(r.x, r.z, r.sin, r.cos); shared.uRingHow.value[i].set(r.run, r.now, r.half, r.long); });
      pouring.sort((a, b) => a.far - b.far); sheets.forEach((m, i) => { m.visible = i < pouring.length; if (m.visible) hang(m, pouring[i]); }); pouring.length = 0;
      for (let i = thrown.length - 1; i >= 0; i--) if ((thrown[i].t += dt) > thrown[i].T) thrown.splice(i, 1); bursts.forEach((m, i) => { m.visible = i < thrown.length; if (m.visible) throwUp(m, thrown[i]); });
      pushing.sort((a, b) => a.far - b.far); crowns.forEach((m, i) => { m.visible = i < pushing.length; if (m.visible) heap(m, pushing[i]); }); pushing.length = 0;
      for (const [key, b] of boats) { if (!b.seen) { b.wet?.dispose(); boats.delete(key); } b.seen = false; }
    },
    clear() { lapping.clear(); flow?.clear(); lees.length = lowWaves.rises.count = shared.uLees.value = 0; thrown.length = 0; for (const m of bursts) m.visible = false; for (const b of boats.values()) b.wet?.dispose(); boats.clear(); rings.length = humps.length = pouring.length = pushing.length = 0; shared.uRisings.value = shared.uRings.value = 0; for (const m of [...sheets, ...crowns]) m.visible = false; },
  };

  // Heap the water up in front of a stem and over what follows
  function heap(m, { high, stem, size: S, run, place, half }) {
    const { position: P, normal: N, aHow: A } = m.geometry.attributes, time = stage.time, low = (c, r) => swell[(c >> 2) * 12 + r]; let i = 0; // the sea's own height is looked up at every third row and fourth column, and blended between them
    for (let r = 0; r < CROWN; r++) { const s = (-8 + 46 * (r / (CROWN - 1)) ** 1.15) * S, e = s / S, w = half(Math.max(s, 0.3 * S)), out = w + (4.5 + 0.10 * Math.max(e, 0)) * S, up = high * (e < 5 ? Math.exp(-(((e - 5) / 5.6) ** 2)) : Math.exp(-(((e - 5) / 14) ** 2))) * (1 + 0.07 * Math.sin((s - run) * 0.21 / S ** 0.5) + 0.05 * Math.sin(time * 2.3 + e * 0.3));
      for (let c = 0; c < SPAN; c++, i++) { const u = (c / (SPAN - 1)) * 2 - 1, L = u * out, a = Math.max(0, Math.abs(L) - w * 0.62) / (out - w * 0.62), fall = 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, a)), h = up * fall; place(stem - s, L, spot); P.setXYZ(i, spot[0], h, spot[1]); A.setXYZW(i, (s - run) / S ** 0.5, L / S ** 0.5, h * soft(1, 0.8, r / (CROWN - 1)), soft(2, 13, e) * (0.25 + 0.75 * soft(0.15, 0.75, a)) + soft(8, 24, e) * 0.75 * soft(0.05, 0.55, a)); } }
    const p = P.array, n = N.array; for (let c = 0; c < SPAN; c += 4) for (let r = 0; r < CROWN; r += 3) { const q = (r * SPAN + c) * 3; swell[(c >> 2) * 12 + r / 3] = seaAt(p[q], p[q + 2], time); }
    for (let r = 0, q = 1; r < CROWN; r++) for (let c = 0; c < SPAN; c++, q += 3) { const a = Math.min(10, (r / 3) | 0), k = r / 3 - a, d = Math.min(SPAN - 5, c & ~3), f = (c - d) / 4, h0 = low(d, a) + (low(d, a + 1) - low(d, a)) * k, h1 = low(d + 4, a) + (low(d + 4, a + 1) - low(d + 4, a)) * k; p[q] += h0 + (h1 - h0) * f; }
    for (let r = 0, q = 0; r < CROWN; r++) for (let c = 0; c < SPAN; c++, q++) { const a = (r ? q - SPAN : q) * 3, b = (r < CROWN - 1 ? q + SPAN : q) * 3, d = (c ? q - 1 : q) * 3, e = (c < SPAN - 1 ? q + 1 : q) * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[e] - p[d], vy = p[e + 1] - p[d + 1], vz = p[e + 2] - p[d + 2]; let X = uy * vz - uz * vy, Y = uz * vx - ux * vz, Z = ux * vy - uy * vx; const l = (Y < 0 ? -1 : 1) / (Math.hypot(X, Y, Z) || 1); n[q * 3] = X * l; n[q * 3 + 1] = Y * l; n[q * 3 + 2] = Z * l; }
    P.needsUpdate = N.needsUpdate = A.needsUpdate = true;
  }

  // Sheets of water thrown up and outwards on both sides of the hull. s: metres ahead of its middle, wide: half its length, up and out: metres a second at its lip, off: how far
  // from the steel it starts, on: how fast it goes on with the boat
  function burst(q, p, sin, cos) { if (thrown.length >= BURSTS) { thrown.sort((a, b) => a.k * (1 - a.t / a.T) - b.k * (1 - b.t / b.T)); if (thrown[0].k * (1 - thrown[0].t / thrown[0].T) > q.k) return; thrown.shift(); } thrown.push({ ...q, x: p.x, z: p.z, sin, cos, t: 0, T: (q.up / G) * 1.65 + 0.25, seed: R() * 500 }); }
  function throwUp(m, q) {
    const P = m.geometry.attributes.position, A = m.geometry.attributes.aFall, t = q.t, left = 1 - t / q.T; let i = 0;
    for (const side of [-1, 1]) for (let n = 0; n < POSTS; n++) {
      const e = (n / (POSTS - 1)) * 2 - 1, s = q.s + e * q.wide, g = s + side * 40 + q.seed, uneven = 0.78 + 0.13 * Math.sin(g * 0.5) + 0.09 * Math.sin(g * 1.1 + 1) + 0.04 * Math.sin(g * 2.3), stands = soft(0.2, 2.6, q.up * (1 - e * e) ** 0.7 * uneven * t - (G / 2) * t * t + (t < q.up / G ? 9 : 0)), shape = (1 - e * e) ** 0.7, half = radiusAt(-s) * 0.92;
      const bx = q.x + q.sin * (s + q.on * t), bz = q.z - q.cos * (s + q.on * t), y0 = seaAt(bx + q.cos * side * (half + 1), bz + q.sin * side * (half + 1), stage.time) - 0.4; let was = 0, high = 0, wide_ = 0;
      for (let k = 0; k < FALL; k++, i++) { const u = k / (FALL - 1), y = q.up * shape * uneven * u ** 0.85 * t - (G / 2) * t * t * u, L = half + q.off + q.out * (0.25 + 0.75 * u) * (0.6 + 0.4 * uneven) * t * Math.exp(-t * 0.35); if (k) was += Math.hypot(y - high, L - wide_); high = y; wide_ = L; P.setXYZ(i, bx + q.cos * side * L, y0 + y, bz + q.sin * side * L); A.setXYZW(i, g, was, u, -Math.min(1, (0.55 + 0.5 * q.k) * soft(0, 0.10, t) * soft(0.08, 0.75, left) * stands * (0.25 + 0.75 * shape)) - 0.0001); }
    }
    P.needsUpdate = A.needsUpdate = true;
  }

  // Lay the falling sheets: each point is where water that left the lip some time ago has got to
  function hang(m, { b, p, sp, sin, cos, v, place }) {
    const P = m.geometry.attributes.position, A = m.geometry.attributes.aFall; let i = 0;
    const drop = (x, z, lip, outX, outZ, along, much, floor = 0) => { const h = Math.max(0, lip - floor), T = (-1 + Math.sqrt(1 + 2 * G * h)) / G; for (let k = 0; k < FALL; k++, i++) { const t = (T * k) / (FALL - 1), y = lip - t - (G / 2) * t * t; P.setXYZ(i, x + outX * t, y, z + outZ * t); A.setXYZW(i, along, lip - y, k / (FALL - 1), much * soft(0.25, 1.4, h)); } };
    for (const layer of [0, 1]) for (const side of [-1, 1]) for (let n = 0; n < POSTS; n++) { const s = STEM - 0.6 - (n / (POSTS - 1)) * (LONG - 1.6), r = radiusAt(-s), [x, z] = place(s, side * r * 0.985), sea = at(b.d, s) + p.y + sp * s, much = clamp(b.wet.pourAt(-s) * 1.25, 0, 1) * soft(STEM + 0.4, STEM - 12.6, s), uneven = clamp(0.66 + 0.22 * Math.sin(s * 0.37 + side + stage.time * 0.9) + 0.18 * Math.sin(s * 0.91 - stage.time * 1.3 + side * 2) + 0.16 * Math.sin(s * 1.87 + stage.time * 2.1), 0, 1.1), out = (0.4 + 2.4 * much * uneven) * (layer ? 1.75 : 0.8) + 1.5 * soft(38, 53, s), on = v * (0.45 + 0.2 * uneven); drop(x, z, p.y + sp * s - r * 0.12, cos * side * out + sin * on, sin * side * out - cos * on, s + side * 200 + layer * 71, much * (0.6 + 0.5 * uneven) * (layer ? 0.72 : 0.95), sea); }
    for (const side of [-1, 1]) for (let n = 0; n < PLANE; n++) { const L = 1.9 + (n / (PLANE - 1)) * 4.7, s = 16.4, [x, z] = place(s, side * L), base = p.y + sp * s, sea = at(b.d, s) + base; drop(x, z, base + 9.45, sin * v * 0.8, -cos * v * 0.8, L + side * 90, b.plane * 0.85, Math.max(sea, L < 5 ? base + Math.sqrt(Math.max(0, 5.95 ** 2 - L * L)) : sea)); }
    P.needsUpdate = A.needsUpdate = true;
  }
}
