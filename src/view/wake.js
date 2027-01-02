// The white water round a ship: the wave its bow throws up and that breaks away from its sides, the foam along the hull, the pale churned
// track of its screws, and the two arms of waves that open out behind it. All of it lies on the sea and moves with the waves. What a ship
// has left behind stays where it was made and goes on spreading and fading there, also when the ship turns, stops or sinks.
import * as THREE from 'three';
import { shared, waveHeight, greatAt, rolling, SURFACE_GLSL, SEEN, SKY } from './water.js';
import { lowWave } from './risingsea.js';
import { STEEL } from './lapshader.js';
import { NEAR_GLSL, NEAR_MOST } from './nearshader.js';

// A ship's waterline, here the destroyer's: metres from its middle to the stem and stern, half its width `s` metres behind the stem, how deep it sits,
// and how far its screws are from the middle line, as a share of half its width at the stern (less than 0: a round hull without a flat stern, a submarine or its sail)
const LONG = 150, STILL = 0.35; // a bow wave far off is laid anew once it would otherwise lag this part of a pixel behind its ship
export const DESTROYER = { stem: 71.75, long: LONG, draught: 6.4, screws: 0.46, half: (s) => (s < 72 ? 10.2 * (1 - (1 - Math.max(0, s) / 72) ** 2) : 10.2 - 2 * Math.min(1, Math.max(0, (s - 110) / 45))) };
// The cargo ship's, with a single screw. Her hull draws in under the stern, but the track she leaves is as wide as she is above it (`track`)
export const CARGO = { stem: 95, long: 188, draught: 10, screws: 0, track: 11.7, half: (s) => (s < 42 ? 14 * (1 - (1 - Math.max(0, s) / 42) ** 2) : s < 165 ? 14 : 0.6 + 13.4 * (1 - smooth(165, 181, s))) };
// Everything below is drawn for a ship of that size. A larger one makes the same pattern, only larger: `S` is how many times
export const sizeOf = (hull) => hull.long / LONG;

const SIDE = 34, ASTERN = 112, ROWS = SIDE + ASTERN, COLS = 31, GAP = 4.5, LIFE = 78; // the track: rows of points along the hull, and behind it one every GAP metres (a little more for a larger ship)
const ARMS = 96, BAND = 11; // the arms: rows, and points across each of them
const ALONG = 84, REACH = 96; // the net of the bow wave, on each side, and how far aft it goes
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
// How hard a ship pushes the water: nothing below 2 m/s, 1 at full speed
export const pushAt = (v) => clamp((v - 2) / 12.5, 0, 1.1);
// The bow wave from the hull outwards: how far out, how high, and how high once it has come away from the hull and runs as a breaker of its own, steep in front
const CURL = [[-0.12, 0.7, 0], [0.02, 0.95, 0.05], [0.14, 1.04, 0.2], [0.28, 1.02, 0.46], [0.42, 0.9, 0.78], [0.56, 0.72, 1], [0.69, 0.5, 0.96], [0.81, 0.3, 0.62], [0.96, 0.14, 0.26], [1.2, 0.04, 0.06], [1.6, 0, 0]], ACROSS = CURL.length, OUTS = Float64Array.from(CURL, (q) => q[0]), HIGHS = Float64Array.from(CURL, (q) => q[1]), FREES = Float64Array.from(CURL, (q) => q[2]);
// It comes away from the side of the hull a good way behind the stem. How far out it is there, for a ship of the usual size
const parts = (s) => Math.max(0, s - 9) ** 1.2 * 0.078;

const COMMON = /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime, uUnder, uFogDensity, uLight; uniform vec3 uFog, uUp, uSun, uAir; varying vec3 vW; varying vec2 vP; ${SEEN} ${NEAR_GLSL}
  float bell(float x) { return exp(-pow(abs(x), 2.0)); }
  const mat2 TURN = mat2(0.8, -0.6, 0.6, 0.8), TURN2 = mat2(0.34, -0.94, 0.94, 0.34);
  // The threads that foam draws out into as it dies: a web with ever wider holes
  float web(vec2 p, float size, float thin) { vec2 w = vec2(texture2D(uNoise, p / (size * 2.3)).r, texture2D(uNoise, p / (size * 2.3) + 0.41).r) - 0.5; return smoothstep(thin, 0.0, abs(texture2D(uNoise, p / (size * 4.0) + w * 0.34).r - 0.5)); }
  // What fires, flashes and lamps throw on the foam (nearlight.js), as bright as on the foam of the sea itself
  vec3 litNear() {
    vec3 sum = vec3(0.0); for (int i = 0; i < ${NEAR_MOST}; i++) { if (i >= uNear) break; vec4 l = uNearAt[i]; vec3 o = l.xyz - vW; float q = dot(o, o) / (l.w * l.w); if (q < 1.0) sum += sqrt(uNearCol[i].rgb) * (1.0 - q) * (1.0 - q) / (1.0 + 14.0 * q) * max(o.y, 0.0) / sqrt(dot(o, o) + 0.01) * 0.53; }
    return sum;
  }
  vec4 onSea(vec3 col, float a) {
    float dist = distance(vW, cameraPosition), f = exp(-pow(dist * uFogDensity, 2.0)); vec4 c = vec4(mix(uFog, col * (uNear > 0 ? uAir + litNear() : uAir), f), a);
    if (uUnder > 0.5) { float s = seen(vW); c = vec4(mix(uFog, vec3(0.36, 0.68, 0.76) * (0.45 + 0.55 * uLight), f) * s, a * 0.55 * min(1.0, s * 1.6)); } // from below it only dims the light
    return c;
  }`;
// Drawn as if it lay `lift` metres higher, so that the net of the sea, coarse far off, doesn't cut through it, and yet no nearer than that: a ship still hides what is behind it
const NEARER = /* glsl */ `vec4 nearer(vec3 w, float lift) {
    vec4 mv = viewMatrix * vec4(w, 1.0), q = projectionMatrix * mv; float d = length(mv.xyz), by = (lift + min(d * 0.0016, 2.2)) * d / max(abs(cameraPosition.y - w.y), d * 0.03);
    vec4 z = projectionMatrix * vec4(mv.xyz * (1.0 - min(by / d, 0.3)), 1.0); q.z = z.z / z.w * q.w; return q; }`;
const SEA = `${SURFACE_GLSL} ${NEARER} uniform vec2 uFrom; vec3 lying(vec2 p) { return surface(p, 1.0 - smoothstep(500.0, 2600.0, distance(p, uFrom))); }`;
const mid = { value: new THREE.Vector2() };

const trackMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: STEEL.soft ? { LAPSOFTER: 1 } : {}, uniforms: { ...shared, uFrom: mid },
  vertexShader: /* glsl */ `
    attribute vec4 aWake, aMore, aShip; varying vec3 vW; varying vec2 vP; varying vec4 vWake, vMore, vShip; uniform sampler2D uNoise; ${SEA}
    void main() {
      vP = position.xz; vWake = aWake; vMore = aMore; vShip = aShip; float a = aWake.y; vec3 w = lying(vP); if (aShip.x < 0.0) { vec2 o = (w.xz - vP) * smoothstep(260.0, 20.0, a); w = lying(vP - o); } // the waves carry the water to and fro, but what lies against a thin sail has to stay there
     
      // Over the screws the water heaves up and boils
      float boil = aWake.w * smoothstep(-3.0, 3.0, a) * exp(-max(a, 0.0) / 26.0) * smoothstep(1.25, 0.6, abs(aWake.x) / max(aMore.z, 1.0)); w.y += boil * (0.25 + 1.9 * (textureLod(uNoise, vP / 90.0 + uTime * 0.021, 1.0).r - 0.32)) * aShip.z;
      vW = w; gl_Position = nearer(w, 0.16 + 0.5 * smoothstep(0.0, 60.0, a));
    }`,
  fragmentShader: /* glsl */ `
    varying vec4 vWake, vMore, vShip; ${COMMON} // across, behind the stern (less than 0 along the hull), age, how hard the ship pushed | foam from a hull coming down, fading at the end, half the width of the hull, metres the ship had gone | screws, how wet the hull is there, its size, how hard it turned
    void main() {
      float L = abs(vWake.x), a = vWake.y, age = vWake.z, k = vWake.w, left = vMore.y, half_ = vMore.z, S = vShip.z, aft = max(a, 0.0), d = a + ${LONG.toFixed(1)}, power = smoothstep(0.0, 0.18, k) * (0.45 + 0.55 * k);
      vec2 q = vec2(vWake.x, vMore.w), p = vP; float far = exp(-distance(vW, cameraPosition) / 1100.0);
      float n1 = texture2D(uNoise, p / 97.0 + uTime * 0.0012).r - 0.5, n2 = texture2D(uNoise, TURN * p / 41.0 - uTime * 0.002).r - 0.5, n3 = texture2D(uNoise, TURN2 * p / 17.0 + n2 * 0.2 + uTime * 0.004).r - 0.5, grain = mix(0.5, texture2D(uNoise, p / 6.1 + n3 * 0.15).b, far), fine = mix(0.55, texture2D(uNoise, TURN * p / 13.0 + n3 * 0.2 - uTime * 0.005).g, 0.35 + 0.65 * far);

      // Astern: what the screws and the hull have churned up. It widens quickly at first, then slowly, and its rim bulges out in clouds
      // A round hull without a flat stern (screws less than 0: a submarine; less than -0.015: one whose bow has water of its own, so the foam along it stays broken) drags a broad band of foam along both its sides, which closes behind it into a long, narrow track
      float slim = step(vShip.x, -0.001), small = slim * smoothstep(0.5, 0.15, S), W = mix(half_ * 0.98 + 0.95 * sqrt(aft) + 0.052 * aft, half_ * 0.98 + 9.5 * exp(-aft / 50.0) + 0.75 * sqrt(aft) + mix(0.034, 0.052, small) * aft, slim), grow = 0.3 + 0.7 * smoothstep(0.0, 70.0, a), lean = vShip.w * clamp(vWake.x / W * 1.6, -1.0, 1.0), r = L / W + (n1 * 0.80 + n2 * 0.55 + n3 * 0.25 + slim * (n3 * 0.45 + (grain - 0.5) * 0.7)) * grow, lone = step(abs(vShip.x), 0.0001), here = smoothstep(mix(-1.5, -9.0, slim), mix(2.0, 1.0, slim) + 3.0 * lone, a + slim * n3 * 8.0 + lone * (n1 * 1.4 + n2) * 9.0) * mix(1.0, smoothstep(0.0, 6.0, a), lone); // behind a hull that ends in a sharp edge the track begins softly
      float body = here * (1.0 - smoothstep(mix(0.74, 0.40, slim), mix(1.04, 1.12, slim), r)), band = bell((L / W - vShip.x) / 0.30), lanes = mix(0.55 + 0.6 * band, 0.8 + 0.25 * band, smoothstep(0.0, 260.0, a) * 0.6) * (1.0 + 0.35 * lean);
      float white = body * lanes * power * (0.80 * exp(-age / 8.0) + 0.58 * exp(-age / 26.0) + 0.24 * exp(-age / 60.0));
      // Long streaks that run with the track, and others that roll out across it
      float run = texture2D(uNoise, vec2(q.x / W * 0.55, q.y / 118.0) + n2 * 0.06).g, roll = texture2D(uNoise, vec2(q.x / W * 0.26 + n1 * 0.2, q.y / 31.0 + n2 * 0.12)).r, pat = run * 0.26 + roll * 0.12 + fine * 0.36 + grain * 0.26 + n1 * 0.12 + n2 * 0.10;
      white *= mix(1.0, 0.62 + 0.38 * exp(-age / 5.0), slim); float low = 0.80 - 0.74 * min(white, 1.0), froth = smoothstep(low, low + 0.20 + 0.12 * white, pat) * smoothstep(0.02, 0.12, white);
      float threads = body * power * web(p, 11.0 * sqrt(S), 0.055) * smoothstep(0.46, 0.62, roll * 0.5 + fine * 0.35 + 0.12 + n1 * 0.6) * exp(-age / 34.0) * smoothstep(1.0, 7.0, age); threads = max(threads, slim * here * power * (1.0 - smoothstep(0.80, 1.35, r)) * max(web(p, 9.0, 0.075), 0.8 * web(p + 31.0, 4.5, 0.10)) * exp(-age / 30.0) * smoothstep(0.3, 0.6, fine * 0.5 + 0.3 + n1));
      // Fine bubbles hang in the water long after the foam is gone and make it pale
      float pale = here * (1.0 - smoothstep(0.62, 1.10, r)) * power * (0.62 + 0.38 * lanes) * (0.86 + 0.8 * n1 + 0.5 * n2) * (0.55 * exp(-age / 26.0) + 0.62 * exp(-age / 70.0));

      // Along the hull: a white seam where the water rubs along it, and sheets of foam that the bow wave has left, torn into patches that drift out and are left behind
      float o = L - half_, over = L - mix(half_, max(half_, 9.3), lone * step(100.0, d)), by = smoothstep(${LONG.toFixed(1)}, ${(LONG - 5).toFixed(1)}, d) * smoothstep(0.5, 5.0, d), wet = min(vShip.y, 1.0), boil = max(vShip.y - 1.0, 0.0), seam = by * wet * (1.0 - smoothstep(0.2, 0.9 + 10.0 * boil * (1.0 + 2.5 * n1 + 1.5 * n2) + 1.2 * power + 5.0 * max(n2 + 0.10, 0.0), o)) * (0.26 + 0.40 * power + 0.9 * n1 + 0.5 * n2 + 0.55 * boil);
      float reach = 1.5 + 0.105 * d + (n1 * 1.6 + n2) * (3.0 + 0.05 * d), sheet = (over + step(0.0, a) * half_ * 0.1) / max(reach, 0.5), torn = smoothstep(-0.10, 0.16, n1 * 0.9 + n2 * 0.7 + 0.16 * exp(-d / 60.0)), side = smoothstep(14.0, 40.0, d) * smoothstep(-0.3, 0.25, sheet) * (1.0 - smoothstep(0.55, 1.1, sheet)) * power * torn * exp(-max(0.0, d - 110.0) / 190.0) * (1.0 - body) * 0.86 * (1.0 + 0.3 * lean) * (1.0 - slim);
      float thrown = vMore.x * (S < 0.9 ? smoothstep(-4.0, 16.0, d + n1 * 14.0) : smoothstep(1.0, 20.0, d + (n1 + n2) * 12.0) * (1.0 - smoothstep(0.35, 0.92, (L - half_ + (n1 + n2) * 7.0) / (9.0 + 0.13 * max(d, 0.0))))) * (1.0 - smoothstep(15.0, 30.0, L + (n1 + n2) * 14.0)) * exp(-age / 14.0), more = max(max(seam, side), thrown), low2 = 0.76 - 0.66 * min(more, 1.0), pat2 = fine * 0.46 + grain * 0.26 + (n3 + 0.5) * 0.28, froth2 = smoothstep(low2, low2 + 0.16, pat2) * smoothstep(0.02, 0.12, more);
      thrown *= mix(1.0, smoothstep(0.03, 0.45, vMore.x + n1 * 0.7 + n2 * 0.5), slim); float lace = 0.0, blue = 0.0; if (slim > 0.5 && a < 3.0) {
        float wideB = (2.0 + 9.5 * smoothstep(2.0, 30.0, d) - 3.0 * smoothstep(45.0, 100.0, d)), u = max(o, 0.0) / wideB + smoothstep(16.0, 21.0, o) + (n1 * 0.75 + n2 * 0.75 + n3 * 0.40) * smoothstep(0.0, 0.35, max(o, 0.0) / wideB), on = smoothstep(1.0, 9.0, d) * smoothstep(3.0, -1.0, a) * max(wet, smoothstep(-9.0, -3.0, a)) * power;
        float thick = max(on * (1.0 - smoothstep(0.12, 1.0, u)) * mix(1.0, 0.60, step(vShip.x, -0.015)), min(thrown * (1.15 + 1.2 * n1), 1.0)), cut = 0.80 - 0.78 * thick, pat3 = fine * 0.40 + grain * 0.32 + (n3 + 0.5) * 0.28; froth2 = max(froth2 * 0.5, smoothstep(cut, cut + 0.24, pat3) * smoothstep(0.02, 0.2, thick));
        lace = on * smoothstep(1.75, 0.7, u) * max(web(p, 8.0, 0.085), 0.85 * web(p + 17.0, 4.0, 0.11)) * smoothstep(0.34, 0.62, fine * 0.6 + 0.25 + n2); blue = max(on * (1.0 - smoothstep(0.45, 1.5, u)), min(thrown * 1.6, 1.0)) * (0.80 + 0.6 * n1 + 0.5 * n2); lace = max(lace, min(thrown * 2.0, 1.0) * max(web(p, 8.0, 0.085), web(p + 17.0, 4.0, 0.10)));
      }
      if (a < 0.0 && vMore.x < 0.05) { // under the hull there is none, until the deck itself goes under. A hull that fills hangs askew and bares that place, so there it ends raggedly
        float rag = n1 + n2 * 0.8 + n3 * 0.6, open = max(smoothstep(-1.3, -0.5, o + boil * (rag * 7.0 - 1.0)), smoothstep(0.88, 1.10, boil + rag * 0.4)); if (open < 0.01) discard; left *= open; }
      #ifdef LAPSOFTER
      if (slim > 0.5 && a < 0.0) left *= mix(1.0, smoothstep(0.05, 1.5, o + n1 * 1.6 + n2 * 1.1 + n3 * 0.5), 1.0 - min(boil, 1.0)); // this sheet lies a hand's breadth nearer to the eye than the sea and would end on the steel in a straight, pale line: it thins out before, and the water beside the steel belongs to lapping.js
      #endif

      float foam = clamp(max(max(froth, max(threads, lace) * 0.75), froth2) * left, 0.0, 1.0), milk = clamp(max(max(pale, blue * 0.74), more * 0.42) * left, 0.0, 0.86);
      vec3 v = normalize(cameraPosition - vW); float up = texture2D(uNoise, p / 8.0).r * 0.6 + texture2D(uNoise, p / 27.0).r * 0.9, lit = up - texture2D(uNoise, (p + uSun.xz * 1.7) / 8.0).r * 0.6 - texture2D(uNoise, (p + uSun.xz * 4.0) / 27.0).r * 0.9, light = clamp(0.72 + lit * 1.7 + (grain - 0.5) * 0.45, 0.0, 1.0), sky = 0.55 * pow(1.0 - max(v.y, 0.0), 5.0);
      vec3 water = mix(vec3(0.035, 0.30, 0.38), vec3(0.40, 0.74, 0.77), clamp(milk * 1.2 + lit * 0.5, 0.0, 1.0)); water = mix(water, vec3(0.62, 0.74, 0.82), sky);
      vec3 col = mix(water, mix(vec3(0.56, 0.71, 0.77), vec3(0.96, 0.98, 0.98), light), foam); float alpha = 1.0 - (1.0 - foam * 0.95) * (1.0 - milk);
      if (alpha < 0.006) discard; gl_FragColor = onSea(col, alpha);
    }`,
});

// The arms: short steep waves one behind another, each a little further out than the last. Seen as slopes, light where they turn to the sky and dark where they turn
// to the eye, with foam only where they are steepest
const armMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, uFrom: mid },
  vertexShader: /* glsl */ `
    attribute vec4 aArm, aWay; varying vec3 vW; varying vec2 vP; varying vec4 vArm, vWay; ${SEA}
    uniform sampler2D uNoise; const mat2 TURN = mat2(0.8, -0.6, 0.6, 0.8);
    void main() { vP = position.xz; vArm = aArm; vWay = aWay; vec3 w = lying(vP);
      if (aArm.z < 0.0) { float l = -aArm.z, n1 = textureLod(uNoise, vP / (l * 5.0), 0.0).r - 0.5, n2 = textureLod(uNoise, TURN * vP / (l * 1.9), 1.0).r - 0.5, s = 0.5 + 0.5 * sin(aWay.w * 6.2832 + n1 * 3.4 + n2 * 1.7); w.y += s * s * min(aArm.w * 0.30, 0.5) * l * 0.16 * smoothstep(1.4, 0.3, abs(aArm.x)); } // a submarine's stand up from the sea
      vW = w; gl_Position = nearer(w, 0.45); }`,
  fragmentShader: /* glsl */ `
    varying vec4 vArm, vWay; ${COMMON} uniform sampler2D uRipple; ${SKY.replace(', uAir;', ';')} // across the band from -1 to 1, metres behind the stem, how far apart the crests are (less than 0: a submarine's), how high | which way they run, how white, where in the row of crests
    void main() {
      float apart = abs(vArm.z), n1 = texture2D(uNoise, vP / (apart * 5.0)).r - 0.5, n2 = texture2D(uNoise, TURN * vP / (apart * 1.9)).r - 0.5, x = vArm.x + n1 * 0.35 + n2 * 0.15, env = bell(x > 0.0 ? x * 1.9 : x * 1.35), q = vWay.w * 6.2832 + n1 * 3.4 + n2 * 1.7;
      float s = sin(q), c = cos(q), crest = pow(0.5 + 0.5 * s, 4.0), high = vArm.w * env * (0.72 + 0.9 * n1 + 0.7 * n2 + 0.3); vec3 v = normalize(cameraPosition - vW); vec2 way = normalize(vWay.xy);
      float slope = -c * (0.7 + 0.7 * s) * high * (0.65 + 0.7 * texture2D(uNoise, vP / 23.0 + n2 * 0.2).g), to = dot(way, normalize(v.xz + 1e-4)) * slope, low = 1.0 - max(v.y, 0.0); // above 0: this side of the wave leans towards the eye
      float dark = max(to, 0.0), bright = max(-to, 0.0), sun = max(dot(way, normalize(uSun.xz)) * slope, 0.0) * 0.5;
      float grain = texture2D(uNoise, TURN2 * vP / 14.0 + n2 * 0.3).g * 0.6 + texture2D(uNoise, vP / 6.3).b * 0.4, much = crest * vWay.z * env * (1.05 + 1.8 * n2 + 0.8 * n1), foam = smoothstep(0.88 - 0.72 * much, 1.02 - 0.66 * much, grain) * smoothstep(0.05, 0.2, much);
      if (vArm.z < 0.0 && uUnder < 0.5) { // water like the sea round it, only steeper: it mirrors the sky on one side and lets one look into it on the other
        float dist = distance(vW, cameraPosition), st = clamp(slope * 0.34 * (0.55 + 0.9 * texture2D(uNoise, TURN2 * vP / 9.0).r), -0.40, 0.40), body_ = smoothstep(0.01, 0.24, abs(st)); vec2 rip = (texture2D(uRipple, vP / 13.0 + uTime * 0.03).xy + texture2D(uRipple, TURN * vP / 41.0 - uTime * 0.012).xy - 1.004) * 0.62;
        vec3 N = normalize(vec3(way.x * st + rip.x, 1.0, way.y * st + rip.y)), r = reflect(-v, N); r.y = abs(r.y) + 0.04; float back = pow(max(dot(-v.xz, normalize(uSun.xz)) * 0.5 + 0.5, 0.0), 2.0), fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, v), 0.0), 5.0), nh = max(dot(N, normalize(uSun + v)), 0.0);
        vec3 c_ = (vec3(0.012, 0.085, 0.135) + vec3(0.012, 0.17, 0.165) * clamp(0.22 + crest * high * 0.35, 0.0, 1.0) * (0.35 + 0.65 * back)) * uAir; c_ = mix(c_, skyColor(normalize(r)), min(fres, 0.6) * 0.85) + vec3(1.0, 0.93, 0.78) * uKey * (pow(nh, 400.0) * 0.9 + pow(nh, 60.0) * 0.05);
        c_ = mix(c_, mix(vec3(0.62, 0.75, 0.80), vec3(0.96, 0.98, 0.98), smoothstep(0.4, 0.75, grain)) * uAir, foam); float f_ = exp(-pow(dist * uFogDensity, 2.0)), a_ = max(body_ * 0.92 * min(1.0, env * 1.6), foam * 0.92); if (a_ < 0.006) discard; gl_FragColor = vec4(mix(hazeAt(-v), c_, f_), a_); return; }
      float a1 = clamp((dark * 1.05 + bright * 0.52 + sun) * (0.45 + 0.55 * low), 0.0, 0.62), a = max(a1, foam * 0.92); if (a < 0.006) discard;
      vec3 wave = mix(vec3(0.012, 0.07, 0.115), mix(vec3(0.05, 0.27, 0.32), vec3(0.48, 0.62, 0.73), 0.12 + 0.88 * low * low), clamp(0.5 + (bright + sun - dark) * 6.0, 0.0, 1.0));
      gl_FragColor = onSea(mix(wave, mix(vec3(0.62, 0.75, 0.80), vec3(0.96, 0.98, 0.98), smoothstep(0.4, 0.75, grain)), foam), a);
    }`,
});

const bowMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: shared,
  vertexShader: /* glsl */ `
    attribute vec4 aWake, aMore; varying vec3 vW; varying vec2 vP; varying vec4 vWake, vMore; varying vec3 vN; ${NEARER}
    void main() { vW = position; vP = aWake.xy; vWake = aWake; vMore = aMore; vN = normal; gl_Position = nearer(position, 0.14); }`,
  fragmentShader: /* glsl */ `
    varying vec4 vWake, vMore; varying vec3 vN; ${COMMON} // where the foam in it is, out and along | behind the stem, 0 at the hull to 1 outside || how high it is, how far it has come away, how much of it is left, 1 when it comes out from under water that slides over the bow (subsea.js), up to 2 on the far side of the hull
    void main() {
      float s = vWake.z, o = vWake.w, tall = vMore.x, off = vMore.y, left = vMore.z, under = min(vMore.w, 1.0), away = max(vMore.w - 1.0, 0.0); vec3 N = normalize(vN), v = normalize(cameraPosition - vW); if (N.y < 0.0) N = -N; float facing = abs(dot(N, v)); // its upper side, from wherever one looks: turned towards the viewer the light would jump where the wave is seen edge on
      vec2 u = vP; float n1 = texture2D(uNoise, u / 47.0).r - 0.5, n2 = texture2D(uNoise, TURN * u / 19.0 + n1 * 0.2).r - 0.5, fall = o * 5.0 - uTime * 0.55; // streaks run out over the lip and down with the water
      float streak = texture2D(uNoise, vec2(u.y / 8.5 + n2 * 0.25, fall * 0.10 + n1 * 0.3)).g, clot = texture2D(uNoise, u / 7.0 + vec2(-uTime * 0.05, 0.0) + n2 * 0.2).r, fine = texture2D(uNoise, TURN2 * u / 3.1 + vec2(uTime * 0.09, 0.0)).b, pat = streak * 0.36 + clot * 0.34 + fine * 0.30;
      // Clear water where it is lifted at the stem, white from its lip down to where it breaks into the sea
      float lip = mix(smoothstep(0.02, 0.36, o), bell((o - 0.44) / 0.24), off), white = smoothstep(0.3, 7.0, s) * (0.42 + 0.62 * lip) * (0.72 + 0.28 * smoothstep(0.1, 1.2, tall)) + n1 * 0.35, foam = smoothstep(0.66 - white * 0.70, 0.92 - white * 0.58, pat); foam = max(foam, under * smoothstep(0.18, 0.42, pat + 0.25 * o)); // off a hull like that it is white all through
      float light = clamp(0.58 + 0.40 * dot(N, uSun) + (pat - 0.5) * 1.1 + 0.16 * (1.0 - o), 0.0, 1.0), fres = pow(1.0 - facing, 4.0);
      vec3 water = mix(vec3(0.04, 0.23, 0.28), vec3(0.62, 0.74, 0.82), (0.10 + 0.7 * fres) * (1.0 - 0.6 * under)) + vec3(0.10, 0.24, 0.22) * max(0.0, dot(-v, uSun)), col = mix(water, mix(vec3(0.50, 0.65, 0.73), vec3(0.98, 0.99, 0.99), light), foam);
      float ragged = (pat - 0.5) * 1.5 + n2 * 0.7, edge = smoothstep(1.0, 0.62, o + ragged * (0.55 + 0.25 * off)) * mix(1.0, smoothstep(0.0, 0.30, o + ragged * 0.4), off) * smoothstep(0.0, 1.2, s) * smoothstep(0.0, mix(0.30, 0.14, off), left + (n1 * 1.3 + n2 * 0.9) * smoothstep(8.0, 34.0, s) + (pat - 0.5) * 0.9 * off - 0.04), a = edge * mix(0.50 * (1.0 - 0.75 * off) * (1.0 - 0.9 * under), 0.97, foam);
      a *= mix(1.0, smoothstep(0.03, 0.20, o + ragged * 0.10) * smoothstep(8.0, 15.0, s + (pat - 0.5) * 7.0) * (1.0 - smoothstep(20.0, 40.0, s + n1 * 26.0 + n2 * 14.0)) * mix(1.0, smoothstep(0.25, 0.65, pat + 0.6 * (1.0 - o)), smoothstep(0.35, 0.8, o)), under) * mix(1.0, smoothstep(0.30, 0.62, v.y + 0.012 * max(s - 30.0, 0.0)), away); if (a < 0.01) discard; gl_FragColor = onSea(col, a); // from low down the water on the bow hides the wave on its far side
    }`,
});

// `outwards`: drawn column after column and not row after row, so that of a wave which hides its own back the front comes last
const grid = (rows, cols, sides, names, outwards) => {
  const g = new THREE.BufferGeometry(), n = rows * cols * sides, idx = [], out = {};
  for (const [name, size] of Object.entries({ position: 3, ...names })) { const a = new THREE.BufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); out[name] = a; }
  const piece = (m, r, c) => { const a = m * rows * cols + r * cols + c; idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1); };
  for (let m = 0; m < sides; m++) if (outwards) for (let c = 0; c < cols - 1; c++) for (let r = 0; r < rows - 1; r++) piece(m, r, c); else for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) piece(m, r, c);
  g.setIndex(idx); return { g, ...out };
};
// All of a net goes to the graphics card, or only its first `n` points, and with them whatever is still waiting from before: it may be laid several times before it is drawn
const sent = (net, names, n = 0) => { for (const k of names) { const a = net[k], much = Math.max(n ? n * a.itemSize : a.array.length, a.updateRanges[0]?.count ?? 0); a.clearUpdateRanges(); a.addUpdateRange(0, much); a.needsUpdate = true; } };
const put4 = (a, i, x, y, z, w) => { a[i * 4] = x; a[i * 4 + 1] = y; a[i * 4 + 2] = z; a[i * 4 + 3] = w; }, put3 = (a, i, x, y, z) => { a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z; };
const SPREAD = Array.from({ length: COLS }, (_, c) => { const u = (c / (COLS - 1)) * 2 - 1; return Math.sign(u) * Math.abs(u) ** 1.1; }); // where the points lie across the track, closer together in the middle

export function createWakes(scene) {
  const looks = [trackMaterial(), armMaterial(), bowMaterial()], all = new Map(), spare = [], g = { x: 0, z: 0 };
  const make = () => {
    const t = grid(ROWS, COLS, 1, { aWake: 4, aMore: 4, aShip: 4 }), a = grid(ARMS, BAND, 2, { aArm: 4, aWay: 4 }), b = grid(ALONG, ACROSS, 2, { aWake: 4, aMore: 4, normal: 3 }, true);
    const w = { t, a, b, track: new THREE.Mesh(t.g, looks[0]), arms: new THREE.Mesh(a.g, looks[1]), wave: new THREE.Mesh(b.g, looks[2]), o: { x: 0, z: 0 }, rows: [], bows: [], falls: [], D: 0, amp: 0, kick: 0, no: 0 };
    for (const [m, order] of [[w.arms, 5.1], [w.track, 5.12], [w.wave, 5.2]]) { m.frustumCulled = false; m.renderOrder = order; m.visible = false; scene.add(m); } return w;
  };
  for (let i = 0; i < 8; i++) spare.push(make()); // made ahead of time, so that nothing has to be built in the middle of a fight
  const fresh = (w) => { w.rows.length = w.bows.length = w.falls.length = 0; w.D = w.amp = w.kick = w.no = w.turnOf = 0; w.old = w.laid = w.armed = null; w.bowAt = -9; };
  // A deep blast's wave carries the water with it, and the foam on it: this is where the water at x, z belongs
  const home = (x, z, t) => { if (rolling()) { const a = greatAt(x, z, t); g.x = x - a.x * a.push; g.z = z - a.z * a.push; } else { g.x = x; g.z = z; } return g; };
  const lifeOf = (w) => LIFE * Math.min(1.5, w.S ** 0.45);

  // One more point of a trail: the first of them is where the ship is now. Old ones are thinned out, so that a trail can be long
  function trail(w, list, x, z, h, v, k, time, gap, most) {
    let head = list[0]; const born = () => ({ x, z, sin: Math.sin(h), cos: Math.cos(h), D: w.D, t: time, k, v, no: 0 });
    if (!head) { list.push(born(), { ...born(), k: 0, D: w.D - 0.5, x: x - Math.sin(h) * 0.5, z: z + Math.cos(h) * 0.5 }); return true; }
    const next = list[1]; if (Math.hypot(x - next.x, z - next.z) > 60 + gap) return false; // it has been put somewhere else
    Object.assign(head, { x, z, sin: Math.sin(h), cos: Math.cos(h), D: w.D, t: time, k, v });
    if (Math.hypot(x - next.x, z - next.z) > gap) { head.no = ++w.no; list.unshift({ ...head }); if (w.no % 8 === 0) for (let i = list.length - 2; i > 12; i--) { const age = time - list[i].t; if ((age > 22 && list[i].no % 2) || (age > 48 && list[i].no % 4)) list.splice(i, 1); } if (list.length > most) list.splice(most); }
    return true;
  }
  const more = (w, D) => { let m = 0; for (const f of w.falls) { const d = Math.abs(D - f.D) / (34 * w.S); if (d < 1) m = Math.max(m, f.k * (1 - d * d)); } return m; };

  // The track: along the hull the rows go with the ship, behind it they stay where the stern has been
  function layTrack(w, time, rowsTo) {
    const P = w.t.position.array, A = w.t.aWake.array, M = w.t.aMore.array, B = w.t.aShip.array, { hull, S, rows } = w, n = rows.length, life = lifeOf(w), end = hull.track ?? hull.half(hull.long), screws = hull.screws ?? 0.56, o = w.o, sin = Math.sin(w.h), cos = Math.cos(w.h), turn = clamp(w.turn / 0.04, -1, 1) * 0.8; let i = 0;
    for (let r = 0; r < rowsTo; r++) {
      let x, z, nx, nz, astern, age, k, left, half, D, wet = 0, foam, bend = 0;
      if (r < SIDE) { // from the stem to the stern
        const s = hull.long * (r / (SIDE - 1)) ** 1.15; x = o.x + sin * (hull.stem - s); z = o.z - cos * (hull.stem - s); nx = cos; nz = sin; astern = Math.min(-0.01, (s - hull.long) / S); age = 0; k = w.k * (hull.white ? mix(1, w.tail ?? 1, smooth(-26, -4, astern)) : 1); /* no foam over a stern that is still deep: it would end in a straight line where the track behind it begins */ left = w.shown; half = hull.half(s) / S; D = w.D - s; wet = w.wet(s); bend = turn;
      } else {
        const j = Math.min(r - SIDE, n - 1), q = rows[j], a = rows[Math.max(0, j - 1)], b = rows[Math.min(n - 1, j + 1)]; let dx = a.x - b.x, dz = a.z - b.z; const l = Math.hypot(dx, dz); if (l > 0.8) { dx /= l; dz /= l; } else { dx = q.sin; dz = -q.cos; }
        if (j < 3) { const f = j / 3; dx = mix(sin, dx, f); dz = mix(-cos, dz, f); } // it starts square to the stern
        x = q.x; z = q.z; nx = -dz; nz = dx; age = time - q.t; astern = Math.max((w.D - hull.long - q.D) / S, 0); k = q.k; half = end / S; D = q.D; bend = q.turn ?? 0; left = clamp((life - age) / (life * 0.4), 0, 1) * clamp((n - 1 - j) / 10, 0, 1);
      }
      foam = w.falls.length ? more(w, D) : 0; const wide = half + 9 + (screws >= 0 ? 0 : 26 * smooth(0, 14, astern + LONG) * smooth(90, 0, astern)) + (astern < 0 ? 0.13 * (astern + LONG) : 20 + 1.1 * Math.sqrt(astern) + 0.075 * astern);
      for (let c = 0; c < COLS; c++, i++) {
        const L = SPREAD[c] * wide, e = i * 3, f = i * 4; P[e] = x + nx * L * S; P[e + 1] = 0; P[e + 2] = z + nz * L * S; A[f] = L; A[f + 1] = astern; A[f + 2] = age; A[f + 3] = k; M[f] = foam; M[f + 1] = left; M[f + 2] = half; M[f + 3] = D / S; B[f] = screws; B[f + 1] = wet; B[f + 2] = S; B[f + 3] = bend;
      }
    }
    sent(w.t, ['position', 'aWake', 'aMore', 'aShip'], rowsTo < ROWS ? rowsTo * COLS : 0);
  }
  // The arms go on opening after the ship has slowed down: how far out they are depends on how fast it was and how long ago that is
  function layArms(w, time) {
    const P = w.a.position.array, A = w.a.aArm.array, W = w.a.aWay.array, { S, bows, hull } = w, n = bows.length, life = lifeOf(w) * 0.9; let i = 0;
    for (let m = 0; m < 2; m++) { const side = m ? 1 : -1;
      for (let r = 0; r < ARMS; r++) {
        const j = Math.min(r, n - 1), q = bows[j], a = bows[Math.max(0, j - 1)], b = bows[Math.min(n - 1, j + 1)]; let dx = a.x - b.x, dz = a.z - b.z; const l = Math.hypot(dx, dz); if (l > 0.8) { dx /= l; dz /= l; } else { dx = q.sin; dz = -q.cos; }
        const age = time - q.t, d = Math.max(age * q.v, 0) / S, least = hull.arms ? 5 : 7, long = Math.max(0.095 * q.v * q.v * S ** 0.6, least), out = 3 + 0.325 * d, band = Math.max(3 + 0.075 * d, hull.arms ? Math.min(0.75 * long / S, 0.2 * d) : 0), nx = -dz * side, nz = dx * side, wx = dx * 0.82 + nx * 0.57, wz = dz * 0.82 + nz * 0.57;
        // On the inside of a bend they would run across one another
        const ring = a === b ? 1e9 : l / Math.max(1e-4, Math.abs(Math.atan2(a.sin * b.cos - a.cos * b.sin, a.sin * b.sin + a.cos * b.cos))), inner = (a.sin * b.cos - a.cos * b.sin) * side > 0 ? smooth(0.95, 0.5, ((out + band) * S) / ring) : 1;
        const left = clamp((life - age) / (life * 0.6), 0, 1) * clamp((n - 1 - j) / 8, 0, 1) * inner, jump = Math.abs(Math.max(0.095 * a.v * a.v * S ** 0.6, least) - Math.max(0.095 * b.v * b.v * S ** 0.6, least)) * d * S / long ** 2, high = left * (1 - smooth(0.12, 0.4, jump)) * q.k * smooth(6, 34, d) * Math.min(1.1, 2.6 / (1 + d / 55) ** 0.62) * (hull.arms ?? 1), white = left * q.k * q.k * 1.25 * smooth(4, 24, d) * Math.exp(-d / (60 + 130 * q.k));
        for (let c = 0; c < BAND; c++, i++) {
          const u = (c / (BAND - 1)) * 2 - 1, L = (out + band * 1.75 * u) * S, e = i * 3, f = i * 4; P[e] = q.x + nx * L; P[e + 1] = 0; P[e + 2] = q.z + nz * L; A[f] = u * 1.75; A[f + 1] = d; A[f + 2] = hull.arms ? -long : long; A[f + 3] = high; W[f] = wx; W[f + 1] = wz; W[f + 2] = white; W[f + 3] = (L * 0.57 - d * S * 0.82) / long + m * 0.37;
        }
      }
    }
    sent(w.a, ['position', 'aArm', 'aWay']);
  }
  const under0 = new Float64Array(3), under1 = new Float64Array(3); let from0 = 0, from1 = 0;
  const seas = (o, sin, cos, ahead, from, out, side, time, to) => { for (let n = 0; n < 3; n++) { const L = (from + out * 0.8 * n) * side; const x = o.x + sin * ahead + cos * L, z = o.z - cos * ahead + sin * L; to[n] = waveHeight(x, z, time) + lowWave(x, z); } };
  function layBow(w, o, h, time) {
    const P = w.b.position.array, A = w.b.aWake.array, M = w.b.aMore.array, { normal: N } = w.b, sin = Math.sin(h), cos = Math.cos(h), H = w.high, thin = smooth(0.12, 0.6, H), S = w.S, { stem: STEM, flare: F = 0.28 } = w.hull, far = 20 + 9 * H / S ** 0.3; let i = 0;
    for (let m = 0; m < 2; m++) { const side = m ? 1 : -1, away = clamp((-side * ((mid.value.x - o.x) * cos + (mid.value.y - o.z) * sin)) / (12 * S), 0, 1); // away: 1 for the wave on the far side of the hull, from where one looks
      for (let r = 0; r < ALONG; r++) {
        const s = REACH * (r / (ALONG - 1)) ** 1.35 * S, e_ = s / S, q = s - w.D, off = smooth(9, 30, e_), wild = 0.4 + 0.8 * smooth(4, 30, e_), g = q / Math.sqrt(S), fine = q / S; // a larger ship has larger lumps, so that the rows of points can follow them
        // Lumps that stay with the water, so they run aft along the ship, and others that come and go
        const lump = 0.30 * Math.sin(g * 0.137 + m * 2 + 1.3 * Math.sin(g * 0.041)) + 0.22 * Math.sin(g * 0.31 + m) + 0.12 * Math.sin(fine * 0.83 + m * 3) + 0.10 * Math.sin(time * 1.7 + s * 0.11 + m * 4) + 0.06 * Math.sin(time * 3.1 + s * 0.4) + 0.09 * Math.sin(fine * 1.9 + m * 5) * Math.sin(fine * 0.53), tall = Math.exp(-Math.max(0, e_ - 8) / far), a = Math.max(0, H * smooth(-1.5, 6 * S ** 0.4, s) * tall * (1 + lump * wild * (w.hull.calm ?? 1)));
        const from = w.hull.half(s) + parts(e_) * S * (1 + 0.10 * Math.sin(q * 0.05 + m * 2)) + off * lump * 1.4 * S, out = 0.5 + Math.min(s, 26 * S) * 0.12 + a * 0.8;
        if (r % 3 === 0) { // the height of the sea under it, taken at every third row, and in between from the rows on either side
          const n = Math.min(r + 3, ALONG - 1), s1 = REACH * (n / (ALONG - 1)) ** 1.35 * S, f1 = w.hull.half(s1) + parts(s1 / S) * S; if (!r) seas(o, sin, cos, STEM - s, from, out, side, time, under0); else under0.set(under1); seas(o, sin, cos, STEM - s1, f1, out, side, time, under1); from0 = s; from1 = s1;
        }
        const g_ = from1 > from0 ? (s - from0) / (from1 - from0) : 0, y0 = mix(under0[0], under1[0], g_), y1 = mix(under0[1], under1[1], g_), y2 = mix(under0[2], under1[2], g_);
        for (let c = 0; c < ACROSS; c++, i++) {
          const e = OUTS[c], y = HIGHS[c], free = FREES[c], up = a * mix(y, free, off), L = from + out * e + (1 - off) * (e < 0.4 ? a * y * F : a * F * Math.max(0, 1 - (e - 0.4) * 1.4)), f = Math.max(0, e) / 0.8, Y = (f < 1 ? mix(y0, y1, f) : mix(y1, y2, f - 1)) + up + 0.10; // it follows the flare of the hull (metres out for each metre up)
          put3(P, i, o.x + sin * (STEM - s) + cos * L * side, Y, o.z - cos * (STEM - s) + sin * L * side); put4(A, i, L * side + m * 31, q - L * 0.7, Math.max(e_, Math.min(s, 9)) + (w.hull.white ?? 0), clamp(e / 1.6, 0, 1)); put4(M, i, a, off, thin * tall * smooth(REACH, REACH * 0.7, e_) * (1 + lump * wild), w.hull.white ? 1 + away : 0);
        }
      }
    }
    sent(w.b, ['position', 'aWake', 'aMore']); slopes(P, N.array); N.needsUpdate = true;
  }
  // Which way each point of the bow wave faces, from its neighbours
  function slopes(P, N) {
    for (let m = 0, i = 0; m < 2; m++) for (let r = 0; r < ALONG; r++) for (let c = 0; c < ACROSS; c++, i++) {
      const a = (r ? i - ACROSS : i) * 3, b = (r < ALONG - 1 ? i + ACROSS : i) * 3, d = (c ? i - 1 : i) * 3, e = (c < ACROSS - 1 ? i + 1 : i) * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[e] - P[d], vy = P[e + 1] - P[d + 1], vz = P[e + 2] - P[d + 2];
      N[i * 3] = uy * vz - uz * vy; N[i * 3 + 1] = uz * vx - ux * vz; N[i * 3 + 2] = ux * vy - uy * vx;
    }
  }
  // Whether any of it can be in the picture: a ball round the wave at the bow, a box round a trail with room for its width
  const sight = new THREE.Frustum(), m4 = new THREE.Matrix4(), ball = new THREE.Sphere(), box = new THREE.Box3(), HIGH = 80; // HIGH: no sea stands higher or lower than this, not even in a great wave
  const bowInSight = (w) => { const ahead = w.hull.stem - REACH * w.S * 0.5; ball.center.set(w.o.x + Math.sin(w.h) * ahead, 0, w.o.z - Math.cos(w.h) * ahead); ball.radius = 90 * w.S + HIGH; return sight.intersectsSphere(ball); };
  const inSight = (list, wide, time = null) => { // time: the arms are as far out as they have had time to run
    box.makeEmpty(); let out = wide; for (const q of list) { box.min.x = Math.min(box.min.x, q.x); box.min.z = Math.min(box.min.z, q.z); box.max.x = Math.max(box.max.x, q.x); box.max.z = Math.max(box.max.z, q.z); if (time !== null) out = Math.max(out, wide + 0.7 * Math.max(0, time - q.t) * q.v); }
    box.min.x -= out; box.min.z -= out; box.max.x += out; box.max.z += out; box.min.y = -HIGH; box.max.y = HIGH; return sight.intersectsBox(box);
  };
  const hide = (w) => { w.track.visible = w.arms.visible = w.wave.visible = false; };

  return {
    // Once a frame for each ship. o: where it is drawn, h: heading, v: speed, dip: how deep the stem is in the sea, 1 as usual, 0 clear of it. hull: its waterline.
    // hull.arms: how high the waves are that run away from it on both sides, 1 as usual; hull.kick: the wave from a bow that comes down
    // hull.calm: how uneven its bow wave is, 1 as usual; hull.white: how much sooner it turns white, in metres; hull.tall: how high it is for its size, 1 as usual
    // wet(s): how much foam lies along the side `s` metres behind the stem, 1 as usual, 0 where the hull is out of the water or far below it, 2 where the sea boils round a hull that fills
    follow(key, o, h, v, dip, dt, time, hull = DESTROYER, wet = () => 1) {
      let w = all.get(key); if (!w) { w = spare.pop() ?? make(); fresh(w); all.set(key, w); } w.hull = hull; w.S = sizeOf(hull); const S = w.S, push = pushAt(v), sin = Math.sin(h), cos = Math.cos(h);
      const moved = w.rows.length ? Math.hypot(o.x - w.o.x, o.z - w.o.z) : 0; w.D += Math.min(moved, 60); const bent = w.rows.length && dt > 0 ? Math.atan2(Math.sin(h - w.h), Math.cos(h - w.h)) / dt : 0; w.turn = (w.turn || 0) + (clamp(bent, -0.1, 0.1) - (w.turn || 0)) * Math.min(1, dt * 0.7);
      w.o.x = o.x; w.o.z = o.z; w.h = h; w.v = v; w.k = push; w.wet = wet; w.shown = 1; w.seen = true; const gap = GAP * S ** 0.5;
      const back = hull.stem - hull.long, D = w.D, tail = hull.white ? clamp((wet(hull.long * 0.97) - 0.3) * 2, 0, 1) : Math.min(1, wet(hull.long * 0.97) * 1.4); w.tail = hull.white && w.rows.length ? w.tail + (tail - w.tail) * Math.min(1, dt * 1.6) : tail;/* a stern that comes out and goes back in leaves no holes with straight edges */ let q = home(o.x + sin * hull.stem, o.z - cos * hull.stem, time), ok = trail(w, w.bows, q.x, q.z, h, v, push * Math.min(1, dip * 1.6), time, gap * 1.4, ARMS);
      q = home(o.x + sin * back, o.z - cos * back, time); w.D = D - hull.long; ok = trail(w, w.rows, q.x, q.z, h, v, push * w.tail, time, gap, ASTERN) && ok; w.D = D; w.rows[0].turn = -clamp(w.turn / 0.04, -1, 1) * 0.8;
      if (!ok) { fresh(w); return this.follow(key, o, h, v, dip, dt, time, hull, wet); }
      const want = smooth(0.8, 3.2, v) * (0.35 + 3.5 * push ** 1.25) * S ** 0.3 * (dip < 1 ? Math.max(0, dip * 1.4 - 0.4) : 1 + 0.55 * Math.min(1.2, dip - 1)) * (hull.tall ?? 1); w.amp += (want - w.amp) * Math.min(1, dt * (want < w.amp ? 5 : 3)); w.kick = Math.max(0, w.kick - dt / 1.6); w.high = w.amp + 4.2 * w.kick * w.kick * (hull.kick ?? 1); // the bow coming down pushes up a wave of its own
      w.crests = w.high > 0.12; return w;
    },
    // Foam where a hull has come down, `s` metres behind the stem. quiet: it slid under and pushed up no wave
    churn(key, s, k, quiet = false) { const w = all.get(key); if (!w) return; if (!quiet && s < 60 * w.S) w.kick = Math.max(w.kick, k); w.falls.push({ D: w.D - s, k: Math.min(1, k * 1.5), t0: null, quiet }); if (w.falls.length > 9) w.falls.shift(); },
    height: (key) => all.get(key)?.amp ?? 0,
    // After the ships: what is left behind goes on fading, also when its ship is gone or out of sight
    update(time, camera) {
      mid.value.set(camera.x, camera.z);
      for (const [key, w] of all) {
        if (!w.seen) { w.crests = false; w.amp = 0; w.k *= 0.98; w.shown = Math.max(0, w.shown - Math.max(0, time - w.at) / 9); } w.seen = false; w.at = time; const life = lifeOf(w);
        w.falls = w.falls.filter((f) => { f.t0 ??= time; const age = time - f.t0; f.first ??= f.k; f.k = f.first * Math.exp(-age / 14) * (f.quiet ? smooth(0, 6, age) * 1.3 : 1); return age < 40 && age >= 0; });
        for (const list of [w.rows, w.bows]) while (list.length > 2 && time - list.at(-1).t > life) list.pop();
        const last = w.rows[0]; if (!last || time - last.t > life || time < last.t - 1) { hide(w); fresh(w); all.delete(key); spare.push(w); continue; }
        w.foams = w.shown > 0 || (w.rows.length > 3 && w.rows.some((r) => r.k > 0.01)); w.opens = w.bows.length > 3 && w.bows.some((r) => r.k > 0.02); w.fresh = true;
      }
    },
    // Before the picture is drawn, once the camera stands: lays out what can be seen from there. dots: how many pixels a metre covers at one metre
    lay(camera, dots, time) {
      camera.updateMatrixWorld(); sight.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const c = camera.position;
      for (const w of all.values()) {
        const { o, S } = w, near = w.crests ? bowInSight(w) : false; w.wave.visible = near;
        if (near && w.fresh) { const far = Math.max(1, Math.hypot(o.x - c.x, c.y, o.z - c.z) - 80 * S), late = Math.abs(time - w.bowAt) * Math.max(6, w.v); if (late > (STILL * far) / dots || w.bowAt < 0) { layBow(w, o, w.h, time); w.bowAt = time; } } else if (!near) w.bowAt = -9;
        if (w.fresh) {
          const all_ = w.old !== w.rows[1] || ++w.turnOf > 2; if (all_) { w.turnOf = 0; w.old = w.rows[1]; } // what lies far behind changes slowly, so it is laid out again only now and then
          w.track.visible = w.foams && inSight(w.rows, 240 * S + 60); if (w.track.visible) layTrack(w, time, all_ || !w.laid ? ROWS : SIDE + 6); w.laid = w.track.visible;
          w.arms.visible = w.opens && inSight(w.bows, 40 * S + 60, time); if (w.arms.visible && (all_ || w.turnOf === 2 || !w.armed)) layArms(w, time); w.armed = w.arms.visible;
        }
        w.fresh = false;
      }
    },
    clear() { for (const w of all.values()) { hide(w); fresh(w); spare.push(w); } all.clear(); },
  };
}
