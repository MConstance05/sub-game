// The sea at the bow of the new submarine while it runs at the surface, in place of the heap of water today's boat pushes (subsea.js: takeSea). Judged against photographs
// and film of real boats (docs/new-submarine.md): a smooth wave rises a few metres ahead of the nose and curves round it, wider than the hull; a skin of clear water slides
// over the nose and ends in a thin white line; behind the crest lies a dark hollow with the water drawn out in streaks; the crest breaks outwards on both sides and trails
// away in two arms; and where the hull comes out of the wave, heavy foam begins and runs aft along it. Worked out on the graphics card, from one rule that is here twice: in
// the shader, and in `crestAt` for the spray. The net stands still against the boat, so what the hull looks like under it is written into it once.
import * as THREE from 'three';
import { shared, waveHeight, SURFACE_GLSL, SEEN, SKY } from '../../view/water.js';
import { lowWave } from '../../view/risingsea.js';
import { NEAR_GLSL, NEAR_MOST } from '../../view/nearshader.js';

const ROWS = 104, COLS = 97, FROM = -24, TO = 66, WIDE = 44, K = 0.60, M = 6, AHEAD = 3.2, BOATS = 3; // rows along, from metres ahead of the stem to metres behind it; the crest: how fast it opens, how round its front is, how far ahead it stands
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), soft = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, R = Math.random, j = (k) => (R() - 0.5) * k;
const crestAt = (L) => Math.sqrt(M * M + (L / K) ** 2) - M - AHEAD; // metres behind the stem

// How high the top of the hull is at each place, and how far out it is where the sea cuts it, from the triangles of the skin
function profile(geo, stem, floats) {
  const C = 0.25, X = 36, Z0 = -stem + FROM, N = Math.ceil((TO - FROM) / C) + 2, top = new Float32Array(N * X).fill(-99), p = geo.attributes.position, idx = geo.index, v = [0, 1, 2].map(() => new THREE.Vector3());
  for (let i = 0; i < idx.count; i += 3) { v.forEach((q, k) => q.fromBufferAttribute(p, idx.getX(i + k))); if (Math.max(v[0].y, v[1].y, v[2].y) < 0 || Math.min(v[0].y, v[1].y, v[2].y) > 7.3 || Math.min(v[0].z, v[1].z, v[2].z) > Z0 + N * C || Math.max(v[0].x, v[1].x, v[2].x) < 0) continue;
    const n = Math.min(40, Math.ceil(Math.max(v[0].distanceTo(v[1]), v[0].distanceTo(v[2]), v[1].distanceTo(v[2])) / 0.15) + 1); for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) { const f = a / n, g = b / n, e = 1 - f - g, x = v[0].x * e + v[1].x * f + v[2].x * g, z = v[0].z * e + v[1].z * f + v[2].z * g, y = v[0].y * e + v[1].y * f + v[2].y * g, c = Math.round(x / C), r = Math.round((z - Z0) / C); if (c >= 0 && c < X && r >= 0 && r < N && y < 7.3) top[r * X + c] = Math.max(top[r * X + c], y); } }
  const side = new Float32Array(N); for (let r = 0; r < N; r++) for (let c = 0; c < X; c++) if (top[r * X + c] > floats - 0.15) side[r] = (c + 0.5) * C;
  const row = (s) => clamp((s - FROM) / C, 0, N - 1.001), at = (s, x) => { const a = row(s), c = Math.abs(x) / C; if (c >= X - 1) return -99; const r = a | 0, q = c | 0, f = a - r, g = c - q, h = [top[r * X + q], top[r * X + q + 1], top[(r + 1) * X + q], top[(r + 1) * X + q + 1]]; if (Math.min(...h) < -50) return Math.max(...h) < -50 ? -99 : Math.max(...h) - 2.5; return (h[0] * (1 - g) + h[1] * g) * (1 - f) + (h[2] * (1 - g) + h[3] * g) * f; };
  return { at, side: (s) => { const a = row(s), r = a | 0; return side[r] + (side[r + 1] - side[r]) * (a - r); } };
}

const FLOW = /* glsl */ `
  uniform sampler2D uNoise; uniform vec4 uFlow; uniform float uSurge; // how high its crest is, metres the boat has gone, how hard it breaks from 0 to 1, how much of it there is | the bow has just dug in
  // q: metres behind the stem, and out to the side, less than 0 to port. side: how far out the hull is there. What comes back: how high the water stands; metres behind the crest, less than 0 in front of it; metres from the side of the hull
  vec3 flow(vec2 q, float side) {
    float s = q.x, L = abs(q.y), n1 = textureLod(uNoise, vec2((s - uFlow.y) / 67.0, q.y / 49.0 + uTime * 0.004), 3.0).r - 0.5, n2 = textureLod(uNoise, vec2((s - uFlow.y) / 23.0 + 0.3, q.y / 17.0 - uTime * 0.007), 4.0).g - 0.5, a = L / ${K.toFixed(2)}, r = sqrt(${(M * M).toFixed(1)} + a * a), d = a / ${K.toFixed(2)} / r, loose = smoothstep(3.0, 14.0, L);
    float e = (s + ${(AHEAD + M).toFixed(1)} - r) / sqrt(1.0 + d * d) + (n1 * 5.0 + n2 * 2.4) * loose, in_ = mix(9.6, 2.9, smoothstep(1.0, 8.5, L)), out_ = mix(4.0, 5.2, smoothstep(0.0, 10.0, L)) * (1.0 + 0.3 * uSurge), x = e > 0.0 ? e / in_ : e / out_;
    float h = uFlow.x * (1.0 + 0.16 * uSurge) * (1.0 + (1.3 * n1 + 1.1 * n2) * loose + 0.5 * n2 * smoothstep(0.0, 4.0, L)) / (1.0 + pow(L / 17.0, 2.2)) * exp(-x * x), o = L - side;
    h += uFlow.x * 0.42 * exp(-pow(abs(o - 1.5) / 1.7, 2.0)) * smoothstep(6.0, 14.0, s) * exp(-max(s - 14.0, 0.0) / 24.0) * (1.0 + 2.4 * n2); // what piles up where the hull comes out of it
    return vec3(max(h, 0.0) * smoothstep(${TO.toFixed(1)}, ${(TO - 22).toFixed(1)}, s) * smoothstep(${WIDE.toFixed(1)}, ${(WIDE - 12).toFixed(1)}, L) * smoothstep(${FROM.toFixed(1)}, ${(FROM + 8).toFixed(1)}, s), e, o); }`;

const material = () => new THREE.ShaderMaterial({
  transparent: true, side: THREE.DoubleSide, uniforms: { ...shared, uFlow: { value: new THREE.Vector4() }, uSurge: { value: 0 }, uPlace: { value: new THREE.Vector4() }, uBoat: { value: new THREE.Matrix4() } },
  vertexShader: /* glsl */ `
    attribute vec2 aHull; uniform vec4 uPlace; uniform mat4 uBoat; varying vec3 vW, vN; varying vec4 vHow; varying vec3 vQ; ${SURFACE_GLSL} ${FLOW}
    vec2 sea(vec2 q) { return uPlace.xy - vec2(uPlace.z, -uPlace.w) * q.x + vec2(uPlace.w, uPlace.z) * q.y; } // uPlace: the stem, sine and cosine of its heading
    void main() { // position: metres to starboard, 0, metres behind the stem
      vec2 q = position.zx; vec3 f = flow(q, aHull.y), fs = flow(q + vec2(0.5, 0.0), aHull.y), fl = flow(q + vec2(0.0, 0.5), aHull.y), a = surface(sea(q), 1.0), as = surface(sea(q + vec2(0.5, 0.0)), 1.0), al = surface(sea(q + vec2(0.0, 0.5)), 1.0);
      // At the hull the water goes with the boat, and not to and fro with the waves
      float held = smoothstep(14.0, 5.0, abs(q.y)); vec2 w = mix(a.xz, sea(q), held); vec3 up = normalize(cross(vec3(al.xz - a.xz, al.y + fl.x - a.y - f.x).xzy, vec3(as.xz - a.xz, as.y + fs.x - a.y - f.x).xzy)); vN = up.y < 0.0 ? -up : up;
      // Where it breaks, the crest leans over, away from the boat
      float lean = f.x * f.x * 0.16 * smoothstep(3.0, 9.0, abs(q.y)) * exp(-f.y * f.y / 5.0) * uFlow.z; w += vec2(uPlace.w, uPlace.z) * sign(q.y) * lean;
      vW = vec3(w.x, a.y + f.x, w.y); float top = aHull.x < -50.0 ? -50.0 : (uBoat * vec4(position.x, aHull.x, position.z + uPlaceZ, 1.0)).y; vHow = vec4(f.x, f.y, f.z, vW.y - top); vQ = vec3(q, aHull.x < -50.0 ? 0.0 : 1.0);
      vec4 mv = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mv; float dist = length(mv.xyz), by = (0.10 + min(dist * 0.0016, 1.5)) * dist / max(abs(cameraPosition.y - vW.y), dist * 0.06) * smoothstep(0.0, 1.5, vHow.w); vec4 z = projectionMatrix * vec4(mv.xyz * (1.0 - min(by / dist, 0.3)), 1.0); gl_Position.z = z.z / z.w * gl_Position.w; }`.replace('uniform vec4 uPlace;', 'uniform vec4 uPlace; uniform float uPlaceZ;'),
  fragmentShader: /* glsl */ `
    varying vec3 vW, vN; varying vec4 vHow; varying vec3 vQ; uniform sampler2D uNoise, uRipple; uniform vec4 uFlow, uPlace; uniform float uSurge, uTime, uUnder, uFogDensity; uniform vec3 uSun, uFog; ${SKY} ${SEEN} ${NEAR_GLSL}
    void main() {
      if (uUnder > 0.5) discard; float s = vQ.x, L = abs(vQ.y), h = vHow.x, e = vHow.y, o = vHow.z, on = step(0.5, vQ.z), deep = on > 0.5 ? vHow.w : 9.0; if (deep < 0.0) discard;
      vec3 v = cameraPosition - vW; float dist = length(v), close = exp(-dist / 260.0); v /= dist; float gone = s - uFlow.y, ahead = smoothstep(4.0, -4.0, e);
      // Everything in it is carried aft and drawn out that way, the more so the nearer it has come to the hull
      float pull = mix(1.0, 2.6, smoothstep(16.0, 2.0, o) * smoothstep(-3.0, 5.0, e)); vec2 u = vec2(gone / pull, vQ.y * 1.15);
      float n0 = texture2D(uNoise, u / 53.0 + 0.2).r, n1 = texture2D(uNoise, u / 17.0 + n0 * 0.10).g, n2 = texture2D(uNoise, u / 6.1 + n1 * 0.16 - vec2(uTime * 0.02, 0.0)).b, n3 = mix(0.5, texture2D(uNoise, u.yx / 2.3 + n2 * 0.18 + vec2(0.0, uTime * 0.05)).r, close), n4 = mix(0.5, texture2D(uNoise, u / 0.83 + n3 * 0.1).g, exp(-dist / 60.0));
      float pat = n0 * 0.10 + n1 * 0.24 + n2 * 0.28 + n3 * 0.24 + n4 * 0.14, web = smoothstep(0.060 + dist * 0.0002, 0.0, abs(n1 * 0.55 + n2 * 0.45 - 0.5)) * smoothstep(0.35, 0.62, n3 * 0.6 + n4 * 0.4);
      vec2 r1 = (texture2D(uRipple, vec2(gone / (19.0 * pull), vQ.y / 7.0)).xy - 0.502) * vec2(0.55, 1.25), r2 = (texture2D(uRipple, vec2(gone / (5.2 * pull) + uTime * 0.04, vQ.y / 2.3)).xy - 0.502) * vec2(0.5, 0.9) * close, rip = (r1 + r2) * mix(0.75, 1.15, smoothstep(0.5, -1.0, uSurge)) * smoothstep(0.0, 0.5, deep + 0.15);
      vec3 N = normalize(normalize(vN) - vec3(uPlace.z, 0.0, -uPlace.w) * rip.x + vec3(uPlace.w, 0.0, uPlace.z) * rip.y); if (dot(N, v) < 0.0) N = normalize(N - v * dot(N, v) * 1.02);
      float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, v), 0.0), 5.0), lean = pow(max(dot(-v.xz, normalize(uSun.xz)) * 0.5 + 0.5, 0.0), 2.0), nh = max(dot(N, normalize(uSun + v)), 0.0); vec3 r = reflect(-v, N); r.y = abs(r.y) + 0.04;
      // Clear water, greener where the light comes through the thin top of the wave
      float thin = smoothstep(0.5, 2.4, h) * exp(-e * e / 9.0); vec3 col = (vec3(0.012, 0.085, 0.135) + vec3(0.014, 0.17, 0.160) * (0.16 + 0.55 * thin) * (0.35 + 0.65 * lean)) * uAir; col = mix(col, skyColor(normalize(r)), min(fres, 0.72)) + vec3(1.0, 0.93, 0.78) * uKey * (pow(nh, 260.0) * 0.55 * close + pow(nh, 50.0) * 0.06);

      // Foam. The crest breaks in places, more when the bow digs in; what it leaves stays where it is, so for the boat it streams aft behind the crest
      float push = uFlow.z, gust = smoothstep(0.62 - 0.36 * push - 0.22 * uSurge, 0.84 - 0.30 * push, n0 * 0.45 + 0.24 + 0.34 * texture2D(uNoise, vec2(gone / 130.0, sign(vQ.y) * 0.25 + uTime * 0.013)).r), flank = smoothstep(4.5 - 4.0 * uSurge, 11.0 - 4.0 * uSurge, L);
      float wide = 0.55 + 0.085 * L + 0.7 * uSurge, ridge = push * flank * smoothstep(0.35, 0.6, n1 * 0.5 + n3 * 0.5) * exp(-pow((e + 0.3 + (n2 - 0.5) * 1.6) / (0.28 + 0.018 * L), 2.0)) * 0.95 * smoothstep(0.1, 0.5, h), crest = gust * flank * exp(-pow(abs(e + 0.5 * wide) / (e > -0.5 * wide ? wide * 0.85 : wide * 1.5), 2.0)) * smoothstep(0.10, 0.7, h), left_ = gust * flank * smoothstep(0.0, 2.5, e) * exp(-max(e, 0.0) / 11.0) * 0.56;
      float out_ = clamp(0.6 + 0.27 * (s - 6.0), 0.4, 8.5) * (0.55 + 0.9 * n0), heavy = push * smoothstep(4.5, 11.0, s + (n1 - 0.5) * 6.0) * (1.0 - smoothstep(0.35, 1.25, max(o, 0.0) / out_)) * smoothstep(-0.9, 0.1, o) * 1.15, fringe = push * smoothstep(6.0, 14.0, s) * exp(-max(o, 0.0) / (out_ * 1.5)) * 0.5;
      float much = max(max(crest * 1.15, heavy), ridge), cut = 0.82 - 0.50 * min(much, 1.1), foam = smoothstep(cut - 0.03, cut + 0.13, pat) * smoothstep(0.03, 0.2, much), lace = max(left_, fringe); foam = max(foam, max(web * 0.85, smoothstep(0.66 - 0.2 * lace, 0.78 - 0.12 * lace, pat) * 0.9) * smoothstep(0.02, 0.45, lace) * min(1.0, lace * 2.0));
      // The skin of water over the nose gets thinner and thinner, and where it ends it gathers into a thin, uneven white line
      float line = on * exp(-pow(deep / (0.07 + 0.10 * n2 + 0.05 * push + dist * 0.0006), 2.0)) * smoothstep(0.26, 0.50, n1 * 0.4 + n3 * 0.6 + 0.10 * push), threads = on * smoothstep(0.05, 0.0, abs(n2 * 0.6 + n3 * 0.4 - 0.5)) * smoothstep(0.9, 0.1, deep) * 0.30; foam = clamp(max(foam, max(line * 0.95, threads)), 0.0, 1.0);
      vec2 sun_ = vec2(-dot(uSun.xz, vec2(uPlace.z, -uPlace.w)), dot(uSun.xz, vec2(uPlace.w, uPlace.z))) * vec2(0.8 / pull, 0.8); float relief = n1 * 0.9 + n2 * 1.0 + n3 * 0.5 - texture2D(uNoise, (u + sun_ * 1.6) / 17.0 + n0 * 0.10).g * 0.9 - texture2D(uNoise, (u + sun_ * 0.7) / 6.1 + n1 * 0.16 - vec2(uTime * 0.02, 0.0)).b - 0.25; // heaps of foam, light towards the sun and in shade behind
      float lit = clamp(0.66 + 0.30 * dot(N, uSun) - 0.2 + relief * 1.2 + (n3 + n4 - 1.0) * 0.5, 0.0, 1.0); vec3 white = mix(vec3(0.58, 0.71, 0.77), vec3(0.96, 0.985, 0.99), lit) * uAir; for (int i = 0; i < ${NEAR_MOST}; i++) { if (i >= uNear) break; vec4 l = uNearAt[i]; vec3 q = l.xyz - vW; float k = dot(q, q) / (l.w * l.w); if (k < 1.0) white += sqrt(uNearCol[i].rgb) * (1.0 - k) * (1.0 - k) / (1.0 + 14.0 * k) * 0.35; }
      float milk = clamp(max(much * 0.55, lace * 0.5) * (0.4 + n1), 0.0, 0.6); col = mix(col, vec3(0.10, 0.36, 0.40) * uAir, milk); // air beaten into it
      float body = smoothstep(0.03, 0.42, h + (pat - 0.5) * 0.22 * smoothstep(1.0, 0.2, h)), glass = on > 0.5 ? max(1.0 - exp(-deep * 1.25), fres * 0.9) : 1.0, alpha = 1.0 - (1.0 - foam * 0.96) * (1.0 - max(body, milk) * glass); alpha *= uFlow.w * smoothstep(${TO.toFixed(1)}, ${(TO - 20).toFixed(1)}, s + (n0 - 0.5) * 14.0) * smoothstep(${WIDE.toFixed(1)}, ${(WIDE - 9).toFixed(1)}, L); if (alpha < 0.008) discard;
      gl_FragColor = vec4(mix(hazeAt(-v), mix(col, white, foam), exp(-pow(dist * uFogDensity, 2.0))), alpha);
    }`,
});

// skin: the hull as it is drawn. stem: metres from the middle of the boat to its stem, floats: how deep its middle lies at the surface
export const bowFlow = (skin, stem, floats) => (stage) => {
  const look = profile(skin, stem, floats), g = new THREE.PlaneGeometry(1, 1, COLS - 1, ROWS - 1), P = g.attributes.position, H = new Float32Array(ROWS * COLS * 2), fx = stage.effects;
  for (let r = 0, i = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++, i++) { // closest together round the nose
    const a = r / (ROWS - 1), b = (c / (COLS - 1)) * 2 - 1, s = a < 0.14 ? FROM + (a / 0.14) * (FROM * -1 - 8) : a < 0.70 ? -8 + ((a - 0.14) / 0.56) * 30 : 22 + ((a - 0.70) / 0.30) ** 1.25 * (TO - 22), x = Math.sign(b) * (Math.abs(b) < 0.6 ? Math.abs(b) / 0.6 * 11 : 11 + ((Math.abs(b) - 0.6) / 0.4) ** 1.4 * (WIDE - 11)); P.setXYZ(i, x, 0, s); H[i * 2] = look.at(s, x); H[i * 2 + 1] = look.side(s); }
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g.setAttribute('aHull', new THREE.BufferAttribute(H, 2));
  const nets = Array.from({ length: BOATS }, () => { const m = new THREE.Mesh(g, material()); m.material.uniforms.uPlaceZ = { value: -stem }; m.frustumCulled = false; m.renderOrder = 5.18; m.visible = false; stage.scene.add(m); return m; }), all = [];
  return {
    // Once a frame for a boat at the surface. b: what is remembered about it, o: where it is drawn. bow: how deep the middle of its bow is, gone: metres it has gone, few: how much spray there may be
    follow(b, o, { v, bow, gone, far, dt, place, few, time, sin, cos }) {
      const q = (b.flow ??= { amp: 0, surge: 0, was: bow }), there = soft(2.4, 4.2, bow) * soft(8.6, 6.4, bow), want = 3.5 * (1 - Math.exp(-((v / 10.5) ** 2.3))) * there; q.amp += (want - q.amp) * Math.min(1, dt * 1.6);
      const dig = dt > 0 ? (bow - q.was) / dt : 0; q.was = bow; const hard = clamp((dig - 0.25) / 1.1, 0, 1) * soft(5, 11, v); q.surge += (hard - q.surge) * Math.min(1, dt * (hard > q.surge ? 3.2 : 0.55)); if (q.amp < 0.06) return; all.push({ far, q, o, gone, v, place, sin, cos, stem: place(stem, 0) });
      if (dt <= 0 || v < 4) return; const push = soft(4, 13, v), kick = 1 + 1.6 * q.surge, sea = (x, z) => waveHeight(x, z, time) + lowWave(x, z), throw_ = (kind, s, L, up, out, rise, size, life, grow, a) => { const side = L < 0 ? -1 : 1, [x, z] = place(stem - s, L); fx.emit(kind, x, sea(x, z) + up, z, cos * side * out + sin * v * 0.35 + j(1.2), rise, sin * side * out - cos * v * 0.35 + j(1.2), size, life, grow, a); };
      for (let n = dt * 620 * push ** 1.6 * kick * few; R() < n; n--) { const L = (4 + 15 * R() ** 1.3) * (R() < 0.5 ? -1 : 1), high = q.amp / (1 + (Math.abs(L) / 17) ** 2.2); throw_('spray', crestAt(Math.abs(L)) + j(1.6), L, high * (0.7 + 0.35 * R()), 0.8 + 3.4 * R(), 0.3 + 3.2 * R() ** 2 * kick, 0.035 + R() ** 4 * 0.22, 0.4 + R() * 0.7, 0.9, 0.30 + 0.35 * R()); } // torn off the crest
      for (let n = dt * 480 * push ** 1.5 * few; R() < n; n--) { const s = 8 + 22 * R() ** 1.4, L = (look.side(s) + 0.3 + 1.8 * R()) * (R() < 0.5 ? -1 : 1); throw_('spray', s, L, q.amp * 0.28 * R(), 0.6 + 2.6 * R(), 0.6 + 3.4 * R() ** 2, 0.04 + R() ** 4 * 0.26, 0.4 + R() * 0.7, 1.0, 0.28 + 0.35 * R()); } // where the hull comes out of the wave
      if (q.surge > 0.25) { for (let n = dt * 900 * q.surge ** 1.5 * few; R() < n; n--) { const L = j(13), s = crestAt(Math.abs(L)) + 1.5 * R(); throw_('spray', s, L, q.amp * 0.95, Math.abs(L) * 0.4 + 1.2 * R(), 1.2 + 4.2 * R() ** 1.6, 0.04 + R() ** 3 * 0.24, 0.6 + R() * 0.7, 1.1, 0.35 + 0.35 * R()); } for (let n = dt * 16 * q.surge * few; R() < n; n--) { const L = j(15); throw_('mist', crestAt(Math.abs(L)) + 1, L, q.amp + 0.4, 1.5, 1.2 + R(), 0.9 + R() * 1.5, 0.6 + R() * 0.5, 1.8, 0.14); } }
    },
    done() { all.sort((a, b) => a.far - b.far); nets.forEach((m, i) => { const q = all[i]; m.visible = !!q; if (!q) return; const u = m.material.uniforms; u.uFlow.value.set(q.q.amp, q.gone, soft(3.5, 11, q.v), soft(0.06, 0.3, q.q.amp) * soft(1300, 1000, q.far)); u.uSurge.value = q.q.surge; u.uPlace.value.set(q.stem[0], q.stem[1], q.sin, q.cos); q.o.updateMatrixWorld(); u.uBoat.value.copy(q.o.matrixWorld); }); all.length = 0; },
    clear() { all.length = 0; for (const m of nets) m.visible = false; },
  };
};
