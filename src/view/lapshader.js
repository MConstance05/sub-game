// The shader side of lapping.js: where the sea stands along the sides of a submarine, how it climbs and falls there, and how that looks on the paint. A file of
// its own, because the paint needs it before anything else is there
import { Vector2, Vector4, DataTexture } from 'three';

export const POSTS = 33, STEP = 3.5; // places along the hull at which the height of the sea is known, and how far apart they are, in metres, from 56 m ahead of the middle to 56 m behind it
export const COLS = 112, ROWS = 41, MOST = 8; // the picture of the hull's outline: how far out the steel is, for each metre along it and each 4.5 degrees from its top down to its keel
const flat = new DataTexture(new Uint8Array([179, 0, 0, 255]), 1, 1); flat.needsUpdate = true;
export const outline = { value: flat };
const fours = () => ({ value: Array.from({ length: POSTS }, () => new Vector4()) });
export const lapUniforms = () => ({ uLine: fours(), uStir: fours(), uLap: { value: new Vector2() } }); // how high the sea is to port and to starboard, how far above it the hull is still wet, port and starboard | how much it is stirred up there, port and starboard, how much water still runs off, port and starboard || how clearly any of it shows, how fast the boat goes from 0 to 1

// p: along the hull and across it. How far the water climbs above the sea there now, in metres: long slow swashes, with short ones on top
export const LAP_GLSL = /* glsl */ `
  uniform vec4 uLine[${POSTS}], uStir[${POSTS}]; uniform vec2 uLap;
  void lineAt(vec2 p, out vec2 line, out vec2 stir) { // height of the sea, how far above it is wet | stirred, running off
    float f = clamp((p.y + 56.0) / ${STEP.toFixed(1)}, 0.0, ${(POSTS - 1.001).toFixed(3)}); int i = int(f); f -= float(i); float k = clamp(p.x / 9.0 + 0.5, 0.0, 1.0);
    vec4 a = mix(uLine[i], uLine[i + 1], f), b = mix(uStir[i], uStir[i + 1], f); line = vec2(mix(a.x, a.y, k), mix(a.z, a.w, k)); stir = vec2(mix(b.x, b.y, k), mix(b.z, b.w, k));
  }
  float lapAt(vec2 p, float stir, vec2 pX, vec2 pY) { // pX, pY: what p changes by from one point of the picture to the next, so that it can be asked for inside a question (WETTED in hull.js)
    float n1 = textureGrad(uNoise, p.yx / 43.0 + vec2(uTime * 0.017, 0.3), pX.yx / 43.0, pY.yx / 43.0).r, n2 = textureGrad(uNoise, p.yx / 13.0 + vec2(-uTime * 0.031, n1 * 0.4), pX.yx / 13.0, pY.yx / 13.0).g, a = 0.5 + 0.5 * sin(p.y * 0.75 + p.x * 0.4 + uTime * 1.9 + n1 * 13.0), b = 0.5 + 0.5 * sin(p.y * 1.9 - p.x * 0.7 - uTime * 3.1 + n2 * 11.0);
    return (0.05 + 0.34 * stir) * (0.2 + 0.8 * a * a) * (0.25 + 1.5 * n1) + (0.03 + 0.12 * stir) * b * (0.2 + 1.6 * n2);
  }
  float lapAt(vec2 p, float stir) { return lapAt(p, stir, dFdx(p), dFdy(p)); }`;

// On the paint, in the colours of the screen: a skin of water that climbs and falls, with a thin torn edge of foam, and drops that run back down over the band it has wet.
// Under it the hull has the colour of the sea in front of it, so the place where one cuts the other does not show
export const LAPPED = /* glsl */ `
  float round_ = (vHull.y > 6.04 && vHull.z < -9.0) || (vHull.z > 38.0 && abs(vHull.x) < 0.6 && vHull.y > 1.0) ? vHull.y : atan(vHull.x, vHull.y) * 5.6; float side_ = sign(vHull.x), highX = dFdx(lapHigh), highY = dFdy(lapHigh); vec2 lapXY = vec2(vHull.z, round_), lapX = dFdx(lapXY), lapY = dFdy(lapXY), runs_ = vec2(vHull.z, round_ * side_), runsX = dFdx(runs_), runsY = dFdy(runs_), hullX = dFdx(vHull.xz), hullY = dFdy(vHull.xz); // all slopes before the question, as in WETTED (hull.js)
  if (lapOn > 0.0 && uUnder < 0.5 && lapHigh < 3.0 && lapHigh > -1.6) {
    vec3 v = normalize(cameraPosition - vSeaPos), Nw = transformDirectionByInverseViewMatrix(normal, viewMatrix); float px = abs(highX) + abs(highY); vec2 at = lapXY;
    float close = exp(-distance(vSeaPos, cameraPosition) / 260.0), n1 = textureGrad(uNoise, at / 9.7 + vec2(uTime * 0.013, 0.0), lapX / 9.7, lapY / 9.7).r, n2 = textureGrad(uNoise, at / 3.7 + n1 * 0.25 - vec2(uTime * 0.02, 0.0), lapX / 3.7, lapY / 3.7).g, n3 = mix(0.5, textureGrad(uNoise, at / 1.35 + n2 * 0.3, lapX / 1.35, lapY / 1.35).b, close), pat = n1 * 0.30 + n2 * 0.40 + n3 * 0.30;
    float level = 1.0 - smoothstep(0.55, 0.95, abs(Nw.y)), top = lapAt(vHull.xz, lapStir.x, hullX, hullY) * mix(0.55, 1.0, level) + lapStir.y * (0.10 + 0.5 * n1) + (n1 * 0.4 + n2 * 0.6 - 0.5) * 0.14, wide = max(top, 0.05) + px;
    float skin = smoothstep(top + px * 0.7, min(top * 0.25, top - 0.05) - px * 0.7, lapHigh) * smoothstep(-1.6, -0.5, lapHigh);
    vec3 N = normalize(vec3(0.0, 1.0, 0.0) + Nw * 0.22 * smoothstep(-0.1, wide, lapHigh) + vec3(n2 - 0.5, 0.0, n3 - 0.5) * 0.35), r = reflect(-v, N); r.y = abs(r.y) + 0.04; float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, v), 0.0), 5.0), back = pow(max(dot(-v.xz, normalize(uSun.xz)) * 0.5 + 0.5, 0.0), 2.0);
    vec3 water = mix((vec3(0.012, 0.085, 0.135) + vec3(0.012, 0.17, 0.165) * 0.30 * (0.35 + 0.65 * back)) * uAir, skyColor(normalize(r)), min(fres, 0.6)); gl_FragColor.rgb = mix(gl_FragColor.rgb, water, skin * lapOn * mix(0.9, 0.62, smoothstep(0.0, wide, lapHigh)));
    // The foam: a broken line along the top of the skin, and what the last wave has left behind above it, which drains away in threads
    float thread = exp(-pow((lapHigh - top * 0.86) / (0.03 + 0.05 * lapStir.x + 0.05 * lapStir.y + px * 0.8), 2.0)) * smoothstep(0.50 - 0.22 * lapStir.x, 0.66 - 0.20 * lapStir.x, n1 * 0.45 + n2 * 0.55), froth = skin * smoothstep(-0.5, 0.05, lapHigh) * smoothstep(0.64 - 0.12 * lapStir.x - 0.07 * lapStir.y, 0.78 - 0.08 * lapStir.x, pat);
    float fall = textureGrad(uNoise, runs_ / vec2(5.2, 9.0) + vec2(n1 * 0.30, -uTime * 0.030), runsX / vec2(5.2, 9.0), runsY / vec2(5.2, 9.0)).g * 0.6 + textureGrad(uNoise, runs_ / vec2(1.9, 3.4) + vec2(n2 * 0.4, -uTime * 0.06), runsX / vec2(1.9, 3.4), runsY / vec2(1.9, 3.4)).b * 0.4, left_ = lapHigh / max(lapMark, 0.08), drops = step(0.0, lapHigh) * smoothstep(1.05, 0.25, left_) * smoothstep(0.60 - 0.12 * lapStir.y, 0.74, fall) * (0.05 + 0.14 * lapStir.x + 0.42 * lapStir.y) * level * close;
    float foam = clamp(max(max(thread * (0.40 + 0.45 * lapStir.x), froth * (0.35 + 0.5 * lapStir.x)), drops), 0.0, 0.9) * lapOn * min(1.0, 0.10 / max(px, 0.10) + 0.35);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(vec3(0.50, 0.64, 0.71), vec3(0.93, 0.97, 0.98), clamp(0.5 + 0.35 * dot(Nw, uSun) + (n2 + n3 - 1.0) * 0.9, 0.0, 1.0)) * uAir, foam);
  }`;
