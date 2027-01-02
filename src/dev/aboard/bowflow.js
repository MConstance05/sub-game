// The sea at the bow of the new submarine while it runs at the surface, in place of the heap of water today's boat pushes (subsea.js: takeSea). Judged against photographs
// and film of real boats (docs/new-submarine.md): a smooth wave rises a few metres ahead of the nose and curves round it, wider than the hull; a skin of clear water slides
// over the nose and ends in a thin white line; behind the crest lies a dark hollow with the water drawn out in streaks; the crest breaks outwards on both sides and trails
// away in two arms; and where the hull comes out of the wave, heavy foam begins and runs aft along it. Worked out on the graphics card, from one rule that is here twice: in
// the shader, and in `crestAt` for the spray. The net stands still against the boat, so what the hull looks like under it is written into it once.
import * as THREE from 'three';
import { shared, waveHeight, SURFACE_GLSL, SEEN, SKY } from '../../view/water.js';
import { lowWave } from '../../view/risingsea.js';
import { NEAR_GLSL, NEAR_MOST } from '../../view/nearshader.js';
import { WEBBED } from '../../view/lapshader.js';

const ROWS = 105, COLS = 97, FROM = -24, TO = 98, WIDE = 44, K = 0.60, M = 6, AHEAD = 3.2, BOATS = 3; // rows along, from metres ahead of the stem to metres behind it; the crest: how fast it opens, how round its front is, how far ahead it stands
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
  uniform sampler2D uNoise; uniform vec4 uFlow; uniform float uSurge, uDry; // uDry: the deck is out of the water | how high its crest is, metres the boat has gone, how hard it breaks from 0 to 1, how much of it there is | the bow has just dug in
  // q: metres behind the stem, and out to the side, less than 0 to port. side: how far out the hull is there. What comes back: how high the water stands; metres behind the crest, less than 0 in front of it; metres from the side of the hull
  vec3 flow(vec2 q, float side) {
    float s = q.x, L = abs(q.y), n1 = textureLod(uNoise, vec2((s - uFlow.y) / 67.0, q.y / 49.0 + uTime * 0.004), 3.0).r - 0.5, n2 = textureLod(uNoise, vec2((s - uFlow.y) / 23.0 + 0.3, q.y / 17.0 - uTime * 0.007), 4.0).g - 0.5, a = L / ${K.toFixed(2)}, r = sqrt(${(M * M).toFixed(1)} + a * a), d = a / ${K.toFixed(2)} / r, loose = smoothstep(3.0, 14.0, L);
    float e = (s + ${(AHEAD + M).toFixed(1)} - r) / sqrt(1.0 + d * d) + (n1 * 3.0 + n2 * 0.7) * loose, in_ = mix(9.6, 2.9, smoothstep(1.0, 8.5, L)), out_ = mix(4.0, 5.2, smoothstep(0.0, 10.0, L)) * (1.0 + 0.3 * uSurge), x = e > 0.0 ? e / in_ : e / out_;
    float h = uFlow.x * (1.0 + 0.16 * uSurge) * (1.0 + (0.9 * n1 + 0.28 * n2) * loose) / (1.0 + pow(L / 17.0, 2.2)) * exp(-x * x), o = L - side;
    h += uFlow.x * 0.24 * exp(-pow(abs(o - 1.6 - 2.4 * n2 - 1.6 * n1) / 2.5, 2.0)) * smoothstep(6.0, 14.0, s) * exp(-max(s - 14.0, 0.0) / 24.0) * (1.0 + 0.9 * n2); // what piles up where the hull comes out of it: never so steep that somebody on deck sees only the far side of it as a bright straight line
    return vec3(max(h, 0.0) * smoothstep(${TO.toFixed(1)}, ${(TO - 22).toFixed(1)}, s) * smoothstep(${WIDE.toFixed(1)}, ${(WIDE - 12).toFixed(1)}, L) * smoothstep(${FROM.toFixed(1)}, ${(FROM + 8).toFixed(1)}, s), e, o); }`;

// Foam, the same wherever it is: clots of many sizes, holes between them, threads where it thins out. u: metres on the water, much: how much of it there is, 0 to 1. Comes back: how white, how high it stands
const FOAM = /* glsl */ `
  float gHigh; vec2 turn_(vec2 p) { return vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8); }
  vec4 look_(vec2 at, vec2 dx, vec2 dy, float k) { return textureGrad(uNoise, at, dx * k, dy * k); } // with the size of a point worked out before the question whether there is any foam: only then can the card really leave the looks out (Direct3D takes ordinary ones out of a branch and does them always)
  float froth_(vec2 u, float much, float dist) {
    vec2 dx = dFdx(u), dy = dFdy(u); gHigh = 0.5; if (much <= 0.02) return 0.0;
    vec2 ax = turn_(dx), ay = turn_(dy), bx = turn_(ax), by = turn_(ay); float near1 = exp(-dist / 150.0), near2 = exp(-dist / 45.0), n1 = look_(u / 21.0, dx, dy, 1.0 / 21.0).g; vec2 w = u + (vec2(n1, look_(u / 17.0 + 0.4, dx, dy, 1.0 / 17.0).r) - 0.5) * 1.2;
    float n2 = look_(turn_(w) / 7.3, ax, ay, 1.0 / 7.3).b; w += (vec2(n2, n1) - 0.5) * 0.4; float n3 = mix(0.5, look_(turn_(turn_(w)) / 2.7 + uTime * 0.012, bx, by, 1.0 / 2.7).r, near1), n4 = mix(0.5, look_(turn_(u) / 1.3 - uTime * 0.015, ax, ay, 1.0 / 1.3).g, near1), n5 = near2 > 0.02 ? mix(0.5, look_(turn_(turn_(u)) / 0.47 + 0.3, bx, by, 1.0 / 0.47).b, near2) : 0.5;
    float pat = n1 * 0.20 + n2 * 0.27 + n3 * 0.25 + n4 * 0.17 + n5 * 0.11, low = 0.78 - 0.60 * much, body = smoothstep(low, low + 0.20, pat), web = (1.0 - smoothstep(0.0, 0.06, abs(n3 * 0.55 + n4 * 0.45 - 0.5))) * smoothstep(low - 0.16, low, pat);
    gHigh = n2 * 0.35 + n3 * 0.35 + n4 * 0.2 + n5 * 0.1; return max(body * (0.72 + 0.28 * smoothstep(0.35, 0.60, n4 * 0.6 + n5 * 0.4)), web * 0.10) * smoothstep(0.02, 0.22, much);
  }`;
const WHITE = (relief) => `float lit = clamp(0.64 + 0.26 * dot(N, uSun) + (${relief}) * 1.25, 0.0, 1.0); vec3 white = mix(vec3(0.50, 0.64, 0.71), vec3(0.96, 0.985, 0.99), lit) * uAir; for (int i = 0; i < ${NEAR_MOST}; i++) { if (i >= uNear) break; vec4 l = uNearAt[i]; vec3 q = l.xyz - vW; float k = dot(q, q) / (l.w * l.w); if (k < 1.0) white += sqrt(uNearCol[i].rgb) * (1.0 - k) * (1.0 - k) / (1.0 + 14.0 * k) * 0.35; }`;

const material = () => new THREE.ShaderMaterial({
  transparent: true, side: THREE.DoubleSide, uniforms: { ...shared, uFlow: { value: new THREE.Vector4() }, uSurge: { value: 0 }, uDry: { value: 1 }, uPlace: { value: new THREE.Vector4() }, uBoat: { value: new THREE.Matrix4() } },
  vertexShader: /* glsl */ `
    attribute vec2 aHull; uniform vec4 uPlace; uniform mat4 uBoat; varying vec3 vW, vN; varying vec4 vHow; varying vec3 vQ; ${SURFACE_GLSL} ${FLOW}
    vec2 sea(vec2 q) { return uPlace.xy - vec2(uPlace.z, -uPlace.w) * q.x + vec2(uPlace.w, uPlace.z) * q.y; } // uPlace: the stem, sine and cosine of its heading
    void main() { // position: metres to starboard, 0, metres behind the stem
      vec2 q = position.zx; vec3 f = flow(q, aHull.y), fs = flow(q + vec2(0.5, 0.0), aHull.y), fl = flow(q + vec2(0.0, 0.5), aHull.y), a = surface(sea(q), 1.0), as = surface(sea(q + vec2(0.5, 0.0)), 1.0), al = surface(sea(q + vec2(0.0, 0.5)), 1.0);
      // At the hull the water goes with the boat, and not to and fro with the waves
      float held = smoothstep(14.0, 5.0, abs(q.y)); vec2 w = mix(a.xz, sea(q), held); vec3 up = normalize(cross(vec3(al.xz - a.xz, al.y + fl.x - a.y - f.x).xzy, vec3(as.xz - a.xz, as.y + fs.x - a.y - f.x).xzy)); vN = up.y < 0.0 ? -up : up;
      // Where it breaks, the crest leans over, away from the boat
      float lean = f.x * f.x * 0.05 * smoothstep(3.0, 9.0, abs(q.y)) * exp(-f.y * f.y / 5.0) * uFlow.z; w += vec2(uPlace.w, uPlace.z) * sign(q.y) * lean;
      vW = vec3(w.x, a.y + f.x, w.y); float top = aHull.x < -50.0 ? -50.0 : (uBoat * vec4(position.x, aHull.x, position.z + uPlaceZ, 1.0)).y; vHow = vec4(f.x, f.y, f.z, vW.y - top); vQ = vec3(q, aHull.x < -50.0 ? 0.0 : 1.0);
      vec4 mv = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mv; float dist = length(mv.xyz), by = (0.10 + min(dist * 0.0016, 1.5)) * dist / max(abs(cameraPosition.y - vW.y), dist * 0.06) * smoothstep(-0.25, 0.25, vHow.w); vec4 z = projectionMatrix * vec4(mv.xyz * (1.0 - min(by / dist, 0.3)), 1.0); gl_Position.z = z.z / z.w * gl_Position.w; }`.replace('uniform vec4 uPlace;', 'uniform vec4 uPlace; uniform float uPlaceZ;'),
  fragmentShader: /* glsl */ `
    varying vec3 vW, vN; varying vec4 vHow; varying vec3 vQ; uniform sampler2D uNoise, uRipple; uniform vec4 uFlow, uPlace; uniform float uSurge, uDry, uTime, uUnder, uFogDensity, uPlaceZ; uniform vec3 uSun, uFog; ${SKY} ${SEEN} ${NEAR_GLSL} ${FOAM} ${WEBBED}
    float quiet(float s, float o) { float w = clamp(0.8 + 0.27 * (s - 6.0), 0.5, 8.5) * 1.35; return s < 4.0 ? 0.0 : o < w * 1.35 ? 1.0 : 0.55 * exp(-o / (w * 1.4)); } // the most foam there can be beside the hull
    void main() {
      if (uUnder > 0.5) discard; float s = vQ.x, L = abs(vQ.y), h = vHow.x, e = vHow.y, o = vHow.z, on = step(0.5, vQ.z), deep = on > 0.5 ? vHow.w : 9.0; if (deep < -0.9) discard; float bare = deep; deep = max(deep, 0.0); // the hull itself hides what is inside it
      if (on < 0.01 && e < 0.0 && h < 0.010 && quiet(s, o) < 0.02) discard; // flat water before the crest, where no foam comes either: whatever follows would end as nothing
      vec3 v = cameraPosition - vW; float dist = length(v), close = exp(-dist / 260.0); v /= dist; float gone = s - uFlow.y, ahead = smoothstep(4.0, -4.0, e);
      // Everything in it is carried aft and drawn out that way, the more so the nearer it has come to the hull
      const float pull = 1.3; /* the same everywhere: the boat has gone thousands of metres, and any change of scale from place to place would draw that out into stripes */ vec2 u = vec2(gone / pull, vQ.y * 1.15);
      float n0 = texture2D(uNoise, u / 53.0 + 0.2).r, n1 = texture2D(uNoise, u / 17.0 + n0 * 0.10).g, n2 = texture2D(uNoise, u / 6.1 + n1 * 0.16 - vec2(uTime * 0.02, 0.0)).b, n3 = mix(0.5, texture2D(uNoise, u.yx / 2.3 + n2 * 0.18 + vec2(0.0, uTime * 0.05)).r, close), n4 = mix(0.5, texture2D(uNoise, u / 0.83 + n3 * 0.1).g, exp(-dist / 60.0));
      float pat = n0 * 0.10 + n1 * 0.24 + n2 * 0.28 + n3 * 0.24 + n4 * 0.14;
      vec2 r1 = (texture2D(uRipple, vec2(gone / (19.0 * pull), vQ.y / 7.0)).xy - 0.502) * vec2(0.55, 1.25), r2 = (texture2D(uRipple, vec2(gone / (5.2 * pull) + uTime * 0.04, vQ.y / 2.3)).xy - 0.502) * vec2(0.5, 0.9) * close, rip = (r1 + r2) * mix(0.75, 1.15, smoothstep(0.5, -1.0, uSurge)) * smoothstep(0.0, 0.5, deep + 0.15);
      vec3 N = normalize(normalize(vN) - vec3(uPlace.z, 0.0, -uPlace.w) * rip.x + vec3(uPlace.w, 0.0, uPlace.z) * rip.y); if (dot(N, v) < 0.0) N = normalize(N - v * dot(N, v) * 1.02);
      float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, v), 0.0), 5.0), lean = pow(max(dot(-v.xz, normalize(uSun.xz)) * 0.5 + 0.5, 0.0), 2.0), nh = max(dot(N, normalize(uSun + v)), 0.0); vec3 r = reflect(-v, N); r.y = abs(r.y) + 0.04;
      // Clear water, greener where the light comes through the thin top of the wave
      float thin = smoothstep(0.5, 2.4, h) * exp(-e * e / 9.0); vec3 col = (vec3(0.012, 0.085, 0.135) + vec3(0.014, 0.17, 0.160) * (0.16 + 0.55 * thin) * (0.35 + 0.65 * lean)) * uAir; col = mix(col, skyColor(normalize(r)), min(fres, 0.72)) + vec3(1.0, 0.93, 0.78) * uKey * (pow(nh, 260.0) * 0.55 * close + pow(nh, 50.0) * 0.06);

      // Foam. Round the nose only a thin line of it lies along the crest, and behind it the water is dark and clear down to the hull, as in the photograph from the bridge of a real boat; further out the crest breaks all along, more in gusts and when the bow digs in, and what it leaves stays where it is, so for the boat it streams aft behind it
      float push = uFlow.z, gust = smoothstep(0.30, 0.62, n0 * 0.5 + 0.5 * texture2D(uNoise, vec2(gone / 130.0, sign(vQ.y) * 0.25 + uTime * 0.013)).r + 0.25 * push - 0.12), flank = smoothstep(3.4 - 2.6 * uSurge, 9.0 - 3.0 * uSurge, L + (n1 - 0.5) * 4.0);
      float wide = 0.9 + 0.11 * L + 0.8 * uSurge, x_ = e + 0.75 * wide + (n2 - 0.5) * 1.3, crest = push * max(flank * (0.45 + 0.55 * gust), 0.95 * smoothstep(0.3, 0.9, push) * (0.60 + 0.40 * gust) * smoothstep(0.22, 0.46, n2 * 0.5 + n3 * 0.5)) * exp(-pow(abs(x_) / (x_ > 0.0 ? wide * 2.0 : wide * 1.0), 2.0)) * smoothstep(0.05, 0.45, h), left_ = push * flank * (0.35 + 0.65 * gust) * smoothstep(0.0, 2.5, e) * exp(-max(e, 0.0) / 14.0) * 0.72;
      float out_ = clamp(0.8 + 0.27 * (s - 6.0), 0.5, 8.5) * (0.5 + 1.0 * n0), rub = max(smoothstep(-4.2, -1.8, o), on * smoothstep(0.02, 0.25, deep) * smoothstep(8.0, 14.0, s)), along = mix(1.0, 0.62, smoothstep(38.0, 74.0, s)), heavy = uDry * push * along * smoothstep(4.0, 11.0, s + (n1 - 0.5) * 6.0) * (1.0 - smoothstep(0.1, 1.35, max(o, 0.0) / out_)) * rub, fringe = uDry * push * along * smoothstep(6.0, 14.0, s) * exp(-max(o, 0.0) / (out_ * 1.4)) * 0.55 * rub;
      float over = (1.0 - uDry) * push * on * smoothstep(5.0, 16.0, s) * smoothstep(1.5, -2.5, o) * (0.30 + 0.45 * n0), much = clamp(max(max(crest * 1.05, heavy), max(max(left_, fringe), over)), 0.0, 1.0);
      // On a steep face the pattern goes along the face, or it is drawn out into stripes. The crest keeps its place, so nothing jumps there
      float a_ = L / ${(K * K).toFixed(3)} / sqrt(${(M * M).toFixed(1)} + L * L / ${(K * K).toFixed(3)}), x1 = e / (e > 0.0 ? mix(9.6, 2.9, smoothstep(1.0, 8.5, L)) : 5.0), rise = uFlow.x / (1.0 + pow(L / 17.0, 2.2)) * (1.0 - exp(-x1 * x1)); vec2 face = vec2(1.0, -a_ * sign(vQ.y)) / sqrt(1.0 + a_ * a_) * sign(e) * rise * 0.60;
      // Along the side it is the web that the water beside the hull and on its paint shows too (WEBBED): one mass that lies still in the sea
      // Least of it at middle speed, where a whole web looked like too much (the owner); nothing off at full speed
      float beside = smoothstep(9.0, 20.0, s), foam = froth_(vec2(gone / 1.15, vQ.y) + face, max(crest * 1.05, much * (1.0 - 0.9 * beside)), dist), high_ = mix(gHigh, 0.12 + 0.34 * n2 + 0.34 * n3 + 0.16 * n4, beside); foam = max(foam, webbed(vec2(vQ.y, gone + uPlaceZ), much * (0.86 - 0.30 * uFlow.z * (1.0 - uFlow.z)) * beside, close) * 0.95);
      // The skin of water over the nose gets thinner and thinner, and where it ends it gathers into a thin, uneven white line
      float line = on * uDry * exp(-pow(deep / (0.07 + 0.10 * n2 + 0.05 * push + dist * 0.0006), 2.0)) * smoothstep(0.26, 0.50, n1 * 0.4 + n3 * 0.6 + 0.10 * push) * smoothstep(0.0, 0.03, deep) * smoothstep(16.0, 7.0, s), threads = on * uDry * smoothstep(0.05, 0.0, abs(n2 * 0.6 + n3 * 0.4 - 0.5)) * smoothstep(0.9, 0.1, deep) * 0.30; foam = clamp(max(foam, max(line * 0.95, threads)), 0.0, 1.0);
      ${WHITE('high_ - 0.5')}
      float milk = clamp(much * mix(0.62, 0.42, beside) * (0.5 + n1), 0.0, 0.62); col = mix(col, vec3(0.10, 0.36, 0.40) * uAir, milk); // air beaten into it
      float body = smoothstep(0.03, 0.42, h + (pat - 0.5) * 0.22 * smoothstep(1.0, 0.2, h)), glass = on > 0.5 ? (1.0 - exp(-deep * 1.25)) * mix(1.0, 1.25, fres) : 1.0, alpha = 1.0 - (1.0 - foam * 0.96) * (1.0 - max(body, milk) * glass); alpha *= uFlow.w * smoothstep(${TO.toFixed(1)}, ${(TO - 20).toFixed(1)}, s + (n0 - 0.5) * 14.0) * smoothstep(${WIDE.toFixed(1)}, ${(WIDE - 9).toFixed(1)}, L); alpha *= smoothstep(-0.16, 0.10, bare + (n3 - 0.5) * 0.34 + (n4 - 0.5) * 0.14); /* this sheet lies a little nearer to the eye than the sea, so it would reach up the steel and stop there in a straight line: it ends ragged, and the paint goes on with foam of its own (lapshader.js) */ if (alpha < 0.008) discard;
      gl_FragColor = vec4(mix(hazeAt(-v), mix(col, white, foam), exp(-pow(dist * uFogDensity, 2.0))), alpha);
    }`,
});

// The same, small, where the sail or the masts cut the surface: water heaps up before the leading edge and runs off on both sides in two low crests
const CUTS = { sail: { long: 13.5, half: (s) => 1.6 * Math.sqrt(clamp(s / 3.2, 0, 1)) * clamp((13.3 - s) / 8, 0, 1) ** 0.75, size: 1 }, mast: { long: 4.0, half: (s) => (s > 0 && s < 4 ? 0.2 : 0), size: 0.34 }, rudder: { long: 6, half: (s) => 0.30 * Math.sqrt(clamp(s / 1.2, 0, 1)) * clamp((6 - s) / 3, 0, 1), size: 0.42 },
  stern: { long: 24, half: (s) => 4.1 * Math.sqrt(clamp(s / 15, 0, 1)), size: 2.1 } }; // the tail while the boat goes astern, where it comes out of the sea
const cutter = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, uFlow: { value: new THREE.Vector4() }, uPlace: { value: new THREE.Vector4() }, uSize: { value: 1 } },
  vertexShader: /* glsl */ `
    uniform vec4 uPlace, uFlow; uniform float uSize; varying vec3 vW, vN; varying vec4 vHow; ${SURFACE_GLSL} float sq(float a) { return a * a; }
    vec2 sea(vec2 q) { return uPlace.xy - vec2(uPlace.z, -uPlace.w) * q.x + vec2(uPlace.w, uPlace.z) * q.y; }
    vec2 heap(vec2 q, float side) { float s = q.x / uSize, o = (abs(q.y) - side) / uSize, L = abs(q.y) / uSize, front = exp(-sq((s - 0.1) / (s < 0.1 ? 1.0 : 1.9))) * exp(-pow(max(o, 0.0) / 1.1, 2.0)), line = o - 0.25 - 0.34 * max(s, 0.0), arm = 0.55 * smoothstep(0.0, 2.0, s) * exp(-sq(line / (0.45 + 0.07 * max(s, 0.0)))) * exp(-max(s, 0.0) / 9.0); return vec2(uFlow.x * max(front, arm), line); } // how high, metres outside the crest
    void main() { vec2 q = position.zx; float side = position.y; vec2 f = heap(q, side), fs = heap(q + vec2(0.2, 0.0), side), fl = heap(q + vec2(0.0, 0.2), side); vec3 a = surface(sea(q), 1.0), as = surface(sea(q + vec2(0.2, 0.0)), 1.0), al = surface(sea(q + vec2(0.0, 0.2)), 1.0); vec2 w = sea(q);
      vec3 up = normalize(cross(vec3(al.xz - a.xz, al.y + fl.x - a.y - f.x).xzy, vec3(as.xz - a.xz, as.y + fs.x - a.y - f.x).xzy)); vN = up.y < 0.0 ? -up : up; vW = vec3(w.x, a.y + f.x + 0.02, w.y); vHow = vec4(f, q.x / uSize, (abs(q.y) - side) / uSize); vec4 mv = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mv;
      float dist = length(mv.xyz); vec4 z = projectionMatrix * vec4(mv.xyz * (1.0 - min((0.06 + dist * 0.0012) / dist / max(abs(cameraPosition.y - vW.y) / dist, 0.08), 0.2) * smoothstep(0.0, 0.5, vHow.w)), 1.0); gl_Position.z = z.z / z.w * gl_Position.w; }`,
  fragmentShader: /* glsl */ `
    varying vec3 vW, vN; varying vec4 vHow; uniform sampler2D uNoise, uRipple; uniform vec4 uFlow, uPlace; uniform float uTime, uUnder, uFogDensity, uSize; uniform vec3 uSun, uFog; ${SKY} ${SEEN} ${NEAR_GLSL} ${FOAM} float sq(float a) { return a * a; }
    void main() {
      if (uUnder > 0.5) discard; float h = vHow.x / max(uFlow.x, 0.01), line = vHow.y, s = vHow.z, o = vHow.w, L = (o + 1.0) * uSize, gone = s * uSize - uFlow.y; vec3 v = cameraPosition - vW; float dist = length(v); v /= dist; vec2 u = vec2(gone, (vW.x * uPlace.w + vW.z * uPlace.z)) / mix(0.5, 1.0, uSize);
      float n = texture2D(uNoise, u / 6.0).r, front = exp(-sq((s - 0.6) / 1.5)) * smoothstep(1.7, 0.1, o), rub = smoothstep(0.2, 1.2, s) * smoothstep(0.9 + s * 0.05, 0.0, o) * exp(-max(s - 2.0, 0.0) / 9.0) * smoothstep(17.0, 11.0, s), arm = smoothstep(0.3, 2.0, s) * exp(-sq((line + 0.1) / (0.30 + 0.06 * max(s, 0.0)))) * exp(-max(s, 0.0) / 7.5), inside = smoothstep(1.0, 3.0, s) * step(line, 0.0) * exp(-max(s, 0.0) / 6.0) * 0.45, much = uFlow.z * clamp(max(max(front * 0.95, rub * 0.85), max(arm * 0.9, inside)) * (0.65 + 0.7 * n), 0.0, 1.0);
      vec2 rip = (texture2D(uRipple, u / 2.6 + vec2(uTime * 0.05, 0.0)).xy - 0.502) * 0.7; vec3 N = normalize(normalize(vN) + vec3(rip.x, 0.0, rip.y)); if (dot(N, v) < 0.0) N = normalize(N - v * dot(N, v) * 1.02); float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, v), 0.0), 5.0); vec3 r = reflect(-v, N); r.y = abs(r.y) + 0.04;
      vec3 col = mix((vec3(0.012, 0.085, 0.135) + vec3(0.014, 0.17, 0.160) * (0.12 + 0.25 * h)) * uAir, skyColor(normalize(r)), min(fres, 0.72)); float foam = froth_(u, much, dist); ${WHITE('gHigh - 0.5')}
      float milk = clamp(much * 0.6, 0.0, 0.55); col = mix(col, vec3(0.10, 0.36, 0.40) * uAir, milk); float alpha = (1.0 - (1.0 - foam * 0.96) * (1.0 - max(milk, smoothstep(0.10, 0.6, h) * 0.9))) * uFlow.w; if (alpha < 0.01) discard; gl_FragColor = vec4(mix(hazeAt(-v), mix(col, white, foam), exp(-pow(dist * uFogDensity, 2.0))), alpha);
    }`,
});
const cutNet = ({ long, half, size }) => { const g = new THREE.PlaneGeometry(1, 1, 56, 64), P = g.attributes.position; for (let r = 0, i = 0; r <= 64; r++) for (let c = 0; c <= 56; c++, i++) { const b = (c / 56) * 2 - 1, s = (-3.2 + 20 * (r / 64) ** 1.3) * size, w = half(s), x = Math.sign(b) * (Math.abs(b) < 0.2 ? Math.abs(b) / 0.2 * w : w + (((Math.abs(b) - 0.2) / 0.8) ** 1.3) * 7.5 * size); P.setXYZ(i, x, w, s); } g.deleteAttribute('uv'); g.deleteAttribute('normal'); return g; };

// skin: the hull as it is drawn. stem: metres from the middle of the boat to its stem, floats: how deep its middle lies at the surface
export const bowFlow = (skin, stem, floats) => (stage) => {
  const look = profile(skin, stem, floats), g = new THREE.PlaneGeometry(1, 1, COLS - 1, ROWS - 1), P = g.attributes.position, H = new Float32Array(ROWS * COLS * 2), fx = stage.effects;
  for (let r = 0, i = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++, i++) { // closest together round the nose
    const a = r / (ROWS - 1), b = (c / (COLS - 1)) * 2 - 1, s = a < 0.14 ? FROM + (a / 0.14) * (FROM * -1 - 8) : a < 0.70 ? -8 + ((a - 0.14) / 0.56) * 30 : 22 + ((a - 0.70) / 0.30) ** 1.25 * (TO - 22), x = Math.sign(b) * (Math.abs(b) < 0.6 ? Math.abs(b) / 0.6 * 11 : 11 + ((Math.abs(b) - 0.6) / 0.4) ** 1.4 * (WIDE - 11)); P.setXYZ(i, x, 0, s); H[i * 2] = look.at(s, x); H[i * 2 + 1] = look.side(s); }
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g.setAttribute('aHull', new THREE.BufferAttribute(H, 2));
  // From further off every second point is enough: the same points, so nothing moves when it changes over.
  // Cells in which there is never anything to see are left out: too far before the crest, and no foam from the hull either (the same rule as `quiet` in the shader)
  const empty = (i) => { const s = P.getZ(i), L = Math.abs(P.getX(i)), a = L / K, r = Math.hypot(M, a), d = a / K / r, e = (s + AHEAD + M - r) / Math.hypot(1, d), o = L - H[i * 2 + 1], w = clamp(0.8 + 0.27 * (s - 6), 0.5, 8.5) * 1.35; return L > WIDE - 0.5 || s < FROM + 0.5 || s > TO - 0.5 || (e < -18.5 && H[i * 2] < -50 && (s < 4 || (o > w * 1.35 && 0.55 * Math.exp(-o / (w * 1.4)) < 0.02))); };
  const every = (k) => { const l = []; for (let r = 0; r + k < ROWS; r += k) for (let c = 0; c + k < COLS; c += k) { const a = r * COLS + c, b = a + k * COLS; if ([a, a + k, b, b + k].every(empty)) continue; l.push(a, b, a + k, b, b + k, a + k); } return l; }, rough = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) rough.setAttribute(n, a); rough.setIndex(every(2)); g.setIndex(every(1));
  const nets = Array.from({ length: BOATS }, () => { const m = new THREE.Mesh(g, material()); m.material.uniforms.uPlaceZ = { value: -stem }; m.frustumCulled = false; m.renderOrder = 5.18; m.visible = false; stage.scene.add(m); return m; }), all = [];
  const cuts = Object.entries(CUTS).flatMap(([name, q]) => { const net = cutNet(q); return Array.from({ length: 2 }, () => { const m = new THREE.Mesh(net, cutter()); m.material.uniforms.uSize.value = q.size; m.name = name; m.frustumCulled = false; m.renderOrder = 5.19; m.visible = false; stage.scene.add(m); return m; }); }), open = [];
  return {
    // How much higher than the sea the water stands against the side of the hull, z metres aft of the middle: the sums of flow() above without its unevenness. What laps on the paint goes by it
    lift(b, z) {
      const q = b.flow, s = z + stem; if (!q || q.amp < 0.06 || s < 2) return 0; const L = look.side(s), a = L / K, r = Math.hypot(M, a), d = a / K / r, e = (s + AHEAD + M - r) / Math.hypot(1, d), x = e / (e > 0 ? 9.6 - 6.7 * soft(1, 8.5, L) : 4);
      return q.amp * Math.exp(-x * x) / (1 + (L / 17) ** 2.2) + q.amp * 0.24 * 0.66 * soft(6, 14, s) * Math.exp(-Math.max(s - 14, 0) / 24);
    },
    // Once a frame for a boat at the surface. b: what is remembered about it, o: where it is drawn. bow: how deep the middle of its bow is, gone: metres it has gone, few: how much spray there may be
    follow(b, o, { v, bow, gone, far, dt, place, few, time, sin, cos }) {
      const q = (b.flow ??= { amp: 0, surge: 0, was: bow }), there = soft(2.4, 4.2, bow) * soft(8.6, 6.4, bow), want = 3.0 * (1 - Math.exp(-((v / 10.5) ** 2.3))) * there; q.amp += (want - q.amp) * Math.min(1, dt * 1.6);
      const dig = dt > 0 ? (bow - q.was) / dt : 0; q.was = bow; const hard = clamp((dig - 0.25) / 1.1, 0, 1) * soft(5, 11, v); q.surge += (hard - q.surge) * Math.min(1, dt * (hard > q.surge ? 3.2 : 0.55)); if (q.amp < 0.06) return; all.push({ far, q, o, dry: soft(6.0, 5.2, bow), gone, v, place, sin, cos, stem: place(stem, 0) });
      if (dt <= 0 || v < 4) return; const push = soft(4, 13, v), kick = 1 + 1.6 * q.surge, sea = (x, z) => waveHeight(x, z, time) + lowWave(x, z), throw_ = (kind, s, L, up, out, rise, size, life, grow, a) => { const side = L < 0 ? -1 : 1, [x, z] = place(stem - s, L); fx.emit(kind, x, sea(x, z) + up, z, cos * side * out + sin * v * 0.35 + j(1.2), rise, sin * side * out - cos * v * 0.35 + j(1.2), size, life, grow, a); };
      for (let n = dt * 620 * push ** 1.6 * kick * few; R() < n; n--) { const L = (4 + 15 * R() ** 1.3) * (R() < 0.5 ? -1 : 1), high = q.amp / (1 + (Math.abs(L) / 17) ** 2.2); throw_('spray', crestAt(Math.abs(L)) + j(1.6), L, high * (0.7 + 0.35 * R()), 0.8 + 3.4 * R(), 0.3 + 3.2 * R() ** 2 * kick, 0.035 + R() ** 4 * 0.22, 0.4 + R() * 0.7, 0.9, 0.30 + 0.35 * R()); } // torn off the crest
      for (let n = dt * 480 * push ** 1.5 * few; R() < n; n--) { const s = 8 + 22 * R() ** 1.4, L = (look.side(s) + 0.3 + 1.8 * R()) * (R() < 0.5 ? -1 : 1); throw_('spray', s, L, q.amp * 0.28 * R(), 0.6 + 2.6 * R(), 0.6 + 3.4 * R() ** 2, 0.04 + R() ** 4 * 0.26, 0.4 + R() * 0.7, 1.0, 0.28 + 0.35 * R()); } // where the hull comes out of the wave
      if (q.surge > 0.25) { for (let n = dt * 900 * q.surge ** 1.5 * few; R() < n; n--) { const L = j(13), s = crestAt(Math.abs(L)) + 1.5 * R(); throw_('spray', s, L, q.amp * 0.95, Math.abs(L) * 0.4 + 1.2 * R(), 1.2 + 4.2 * R() ** 1.6, 0.04 + R() ** 3 * 0.24, 0.6 + R() * 0.7, 1.1, 0.35 + 0.35 * R()); } for (let n = dt * 16 * q.surge * few; R() < n; n--) { const L = j(15); throw_('mist', crestAt(Math.abs(L)) + 1, L, q.amp + 0.4, 1.5, 1.2 + R(), 0.9 + R() * 1.5, 0.6 + R() * 0.5, 1.8, 0.14); } }
    },
    // The sail or a mast cuts the surface. high: metres it heaps up before the leading edge
    cut(name, q) { if (q.high > 0.04 && q.v > 1) open.push({ name, ...q }); },
    done() { open.sort((a, b) => a.far - b.far); for (const m of cuts) m.visible = false; for (const q of open) { const m = cuts.find((c) => c.name === q.name && !c.visible); if (!m) continue; m.visible = true; const u = m.material.uniforms, [x, z] = q.place(q.stem, 0); u.uFlow.value.set(q.high, q.run, soft(1.5, 7, q.v), soft(0.04, 0.2, q.high) * soft(700, 500, q.far)); u.uPlace.value.set(x, z, q.sin, q.cos); } open.length = 0; all.sort((a, b) => a.far - b.far); nets.forEach((m, i) => { const q = all[i]; m.visible = !!q; if (!q) return; const u = m.material.uniforms; u.uFlow.value.set(q.q.amp, q.gone, soft(3.5, 11, q.v), soft(0.06, 0.3, q.q.amp) * soft(1300, 1000, q.far)); u.uSurge.value = q.q.surge; u.uDry.value = q.dry; u.uPlace.value.set(q.stem[0], q.stem[1], q.sin, q.cos); const c = stage.camera, off = Math.hypot(c.position.x - q.stem[0], c.position.y, c.position.z - q.stem[1]) * Math.tan((c.fov ?? 55) * Math.PI / 360) / 0.52; if (off > 78) m.geometry = rough; else if (off < 70) m.geometry = g; q.o.updateMatrixWorld(); u.uBoat.value.copy(q.o.matrixWorld); }); all.length = 0; },
    clear() { all.length = open.length = 0; for (const m of [...nets, ...cuts]) m.visible = false; },
  };
};
