// The shader side of lapping.js: where the sea stands along the sides of a submarine, how it climbs and falls there, and how that looks on the paint. A file of
// its own, because the paint needs it before anything else is there
import { Vector3, Vector4, DataTexture } from 'three';

export const POSTS = 33, STEP = 3.5; // places along the hull at which the height of the sea is known, and how far apart they are, in metres, from 56 m ahead of the middle to 56 m behind it
export const COLS = 132, ROWS = 41, MOST = 8; // the picture of the hull's outline: how far out the steel is, for each metre along it and each 4.5 degrees from its top down to its keel
// What stands where on the hull: its ends, the sail (where its front would begin, how far it widens, where it ends, how far it narrows, half its width) and the fin aft (front and back edge), in metres aft of the middle
export const STEEL = { ends: 55, sail: [-23.4, 3, -9.4, 10, 1.52], fin: [42.4, 48.2], soft: false }, takeSteel = (q) => Object.assign(STEEL, q); // takeSteel: another submarine, before the first boat is made
const flat = new DataTexture(new Uint8Array([179, 0, 0, 255]), 1, 1); flat.needsUpdate = true;
export const outline = { value: flat };
const fours = () => ({ value: Array.from({ length: POSTS }, () => new Vector4()) });
export const lapUniforms = () => ({ uLine: fours(), uStir: fours(), uLap: { value: new Vector3() } }); // how high the sea is to port and to starboard, how far above it the hull is still wet, port and starboard | how much it is stirred up there, port and starboard, how much water still runs off, port and starboard || how clearly any of it shows, how fast the boat goes from 0 to 1, metres it has gone

// Foam as it lies on water that has been torn up: a web of white threads round cells of clear water, finer webs in it, closing to white where there is much of it.
// Every sheet that carries foam along the hull asks for it at the same place in the water, so they all show one and the same web and none slides over another.
// It is bent only by wide, blurred noise: sharp bends pull the threads together into stars.
// w: metres to starboard, metres aft in the water (water_), much: how much of it there is, near_: 0 far away, where it is only a tint. The cells are in the fourth part of uNoise (water.js)
export const WEBBED = /* glsl */ `
  float webbed(vec2 w, float much, float near_, vec2 wX, vec2 wY) { // wX, wY: what w changes by from one point of the picture to the next, so that it can be asked for inside a question (WETTED in hull.js)
    vec2 s = vec2(1.0, 0.74), sX = wX * s, sY = wY * s; mat2 one = mat2(0.8, 0.6, -0.6, 0.8), two = mat2(0.6, -0.8, 0.8, 0.6);
    vec2 b = vec2(textureLod(uNoise, w / 23.0, 3.0).r, textureLod(uNoise, w / 27.0 + 0.4, 3.0).r) - 0.5, q = w * vec2(1.0, 0.74) + b * 3.0; float part = textureGrad(uNoise, w / 24.0 + 0.2, wX / 24.0, wY / 24.0).r * 0.6 + textureGrad(uNoise, w / 7.3, wX / 7.3, wY / 7.3).b * 0.4, big = textureGrad(uNoise, q / 21.0, sX / 21.0, sY / 21.0).a, small = textureGrad(uNoise, one * q / 7.1 + b * 0.12, one * sX / 7.1, one * sY / 7.1).a, tiny = mix(0.45, textureGrad(uNoise, two * q / 2.7, two * sX / 2.7, two * sY / 2.7).a * 0.75 + textureGrad(uNoise, w / 1.1, wX / 1.1, wY / 1.1).b * 0.25, near_);
    float m = clamp(much * (0.25 + 1.5 * part), 0.0, 1.0), wall = big * 0.44 + small * 0.33 + tiny * 0.23, cut = mix(0.86, 0.34, m);
    return mix(m * 0.5, smoothstep(cut, cut + 0.20, wall), near_) * smoothstep(0.02, 0.22, m);
  }
  float webbed(vec2 w, float much, float near_) { return webbed(w, much, near_, dFdx(w), dFdy(w)); }`;

// p: along the hull and across it. How far the water climbs above the sea there now, in metres: long slow swashes, with short ones on top
// LAPSOFT, 0 or 1: a hull whose side goes straight down into the sea shows every hard line there. With 1 the water climbs higher on it in lobes, and steel and sea
// meet in the same pale, foamy water (STEEL.soft, the new submarine)
export const LAP_GLSL = /* glsl */ `
  #ifndef LAPSOFT
  #define LAPSOFT 0.0
  #endif
  uniform vec4 uLine[${POSTS}], uStir[${POSTS}]; uniform vec3 uLap;
  // The water beside a hull is one mass: it lies still in the sea while the boat goes through it. Seen from the boat all of it, foam, bubbles and what climbs the
  // side, runs aft together, and ahead when it goes astern. z: metres aft of the middle; what comes back is the same for the same water, wherever the boat is
  float water_(float z) { return z - LAPSOFT * uLap.z; }
  void lineAt(vec2 p, out vec2 line, out vec2 stir) { // height of the sea, how far above it is wet | stirred, running off
    float f = clamp((p.y + 56.0) / ${STEP.toFixed(1)}, 0.0, ${(POSTS - 1.001).toFixed(3)}); int i = int(f); f -= float(i); float k = clamp(p.x / 9.0 + 0.5, 0.0, 1.0);
    vec4 a = mix(uLine[i], uLine[i + 1], f), b = mix(uStir[i], uStir[i + 1], f); line = vec2(mix(a.x, a.y, k), mix(a.z, a.w, k)); stir = vec2(mix(b.x, b.y, k), mix(b.z, b.w, k));
  }
  #ifdef LAPSOFTER
  ${WEBBED}
  #endif
  float lapAt(vec2 p, float stir, vec2 pX, vec2 pY) { // pX, pY: what p changes by from one point of the picture to the next
    #ifdef LAPSOFTER
    // In long rounded tongues that run up, hang and sink back while the water carries them aft: taken from the blurred noise, or they get points like flames
    float z_ = water_(p.y), side_ = step(0.0, p.x) * 0.37, s1 = textureLod(uNoise, vec2(z_ / 37.0, side_ + uTime * 0.021), 3.5).r, s2 = textureLod(uNoise, vec2(z_ / 13.0 + 0.3, side_ - uTime * 0.043), 3.5).g;
    return (0.07 + 1.05 * stir) * (0.12 + smoothstep(0.36, 0.70, s1)) * (0.45 + 0.9 * s2);
    #endif
    float n1 = textureGrad(uNoise, p.yx / 43.0 + vec2(uTime * 0.017, 0.3), pX.yx / 43.0, pY.yx / 43.0).r, n2 = textureGrad(uNoise, p.yx / 13.0 + vec2(-uTime * 0.031, n1 * 0.4), pX.yx / 13.0, pY.yx / 13.0).g, a = 0.5 + 0.5 * sin(p.y * 0.75 + p.x * 0.4 + uTime * 1.9 + n1 * 13.0), b = 0.5 + 0.5 * sin(p.y * 1.9 - p.x * 0.7 - uTime * 3.1 + n2 * 11.0);
    return (0.05 + 0.34 * stir) * (0.2 + 0.8 * a * a) * (0.25 + 1.5 * n1) + (0.03 + 0.12 * stir) * b * (0.2 + 1.6 * n2) + LAPSOFT * (0.10 + 0.30 * stir) * (0.15 + a * b) * (0.3 + 1.6 * n2);
  }
  float lapAt(vec2 p, float stir) { return lapAt(p, stir, dFdx(p), dFdy(p)); }`;

// On the paint, in the colours of the screen: a skin of water that climbs and falls, with a thin torn edge of foam, and drops that run back down over the band it has wet.
// Under it the hull has the colour of the sea in front of it, so the place where one cuts the other does not show
export const LAPPED = /* glsl */ `
  float round_ = (vHull.y > 6.04 && vHull.z < -9.0) || (vHull.z > 38.0 && abs(vHull.x) < 0.6 && vHull.y > 1.0) ? vHull.y : atan(vHull.x, vHull.y) * 5.6; float leans = vHull.z - LAPSOFT * 0.5 * uLap.y * (round_ == vHull.y ? 13.0 - round_ : abs(round_)), side_ = sign(vHull.x), highX = dFdx(lapHigh), highY = dFdy(lapHigh), webX = vHull.x - side_ * max(lapHigh, 0.0) * 1.9; vec2 lapXY = vec2(water_(vHull.z), round_), lapX = dFdx(lapXY), lapY = dFdy(lapXY), runs_ = vec2(leans, round_ * side_), runsX = dFdx(runs_), runsY = dFdy(runs_), hullX = dFdx(vHull.xz), hullY = dFdy(vHull.xz), web_ = vec2(webX, lapXY.x), web_X = dFdx(web_), web_Y = dFdy(web_); // all slopes before the question, as in WETTED (hull.js)
  if (lapOn > 0.0 && uUnder < 0.5 && lapHigh < 3.0 && lapHigh > -1.6) {
    vec3 v = normalize(cameraPosition - vSeaPos), Nw = transformDirectionByInverseViewMatrix(normal, viewMatrix); float px = abs(highX) + abs(highY); vec2 at = lapXY; // leans: what runs down the side is drawn aft on its way, the more the faster she goes
    float close = exp(-distance(vSeaPos, cameraPosition) / 260.0), n1 = textureGrad(uNoise, at / 9.7 + vec2(uTime * 0.013, 0.0), lapX / 9.7, lapY / 9.7).r, n2 = textureGrad(uNoise, at / 3.7 + n1 * 0.25 - vec2(uTime * 0.02, 0.0), lapX / 3.7, lapY / 3.7).g, n3 = mix(0.5, textureGrad(uNoise, at / 1.35 + n2 * 0.3, lapX / 1.35, lapY / 1.35).b, close), pat = n1 * 0.30 + n2 * 0.40 + n3 * 0.30;
    float level = 1.0 - smoothstep(0.55, 0.95, abs(Nw.y)), top = lapAt(vHull.xz, lapStir.x, hullX, hullY) * mix(0.55, 1.0, level) + lapStir.y * (0.10 + 0.5 * n1) + (n1 * 0.4 + n2 * 0.6 - 0.5) * (0.14 - 0.07 * LAPSOFT), wide = max(top, 0.05) + px;
    float skin = smoothstep(top + px * 0.7, min(top * 0.25, top - 0.05) - px * 0.7, lapHigh) * smoothstep(-1.6, -0.5, lapHigh);
    vec3 N = normalize(vec3(0.0, 1.0, 0.0) + Nw * 0.22 * smoothstep(-0.1, wide, lapHigh) + vec3(n2 - 0.5, 0.0, n3 - 0.5) * 0.35), r = reflect(-v, N); r.y = abs(r.y) + 0.04; float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, v), 0.0), 5.0), back = pow(max(dot(-v.xz, normalize(uSun.xz)) * 0.5 + 0.5, 0.0), 2.0);
    vec3 water = mix((vec3(0.012, 0.085, 0.135) + vec3(0.012, 0.17, 0.165) * 0.30 * (0.35 + 0.65 * back)) * uAir, skyColor(normalize(r)), min(fres, 0.6)); gl_FragColor.rgb = mix(gl_FragColor.rgb, water, skin * lapOn * mix(0.9, 0.62, smoothstep(0.0, wide, lapHigh)));
    // The foam: a broken line along the top of the skin, and what the last wave has left behind above it, which drains away in threads
    float thread = exp(-pow((lapHigh - top * 0.86) / (0.03 + 0.05 * lapStir.x + 0.05 * lapStir.y + px * 0.8), 2.0)) * smoothstep(0.50 - 0.22 * lapStir.x, 0.66 - 0.20 * lapStir.x, n1 * 0.45 + n2 * 0.55) * (1.0 - 0.65 * LAPSOFT), froth = skin * smoothstep(-0.5, 0.05, lapHigh) * smoothstep(0.64 - 0.12 * lapStir.x - 0.07 * lapStir.y, 0.78 - 0.08 * lapStir.x, pat);
    float fall = textureGrad(uNoise, runs_ / vec2(5.2, 9.0) + vec2(n1 * 0.30, -uTime * 0.030), runsX / vec2(5.2, 9.0), runsY / vec2(5.2, 9.0)).g * 0.6 + textureGrad(uNoise, runs_ / vec2(1.9, 3.4) + vec2(n2 * 0.4, -uTime * 0.06), runsX / vec2(1.9, 3.4), runsY / vec2(1.9, 3.4)).b * 0.4, left_ = lapHigh / max(lapMark, 0.08), drops = step(0.0, lapHigh) * smoothstep(1.05, 0.25, left_) * smoothstep(0.60 - 0.12 * lapStir.y, 0.74, fall) * (0.05 + 0.14 * lapStir.x + 0.42 * lapStir.y) * level * close;
    float foam = clamp(max(max(thread * (0.40 + 0.45 * lapStir.x), froth * (0.35 + 0.5 * lapStir.x)), drops), 0.0, 0.9) * lapOn * min(1.0, 0.10 / max(px, 0.10) + 0.35);
    #ifdef LAPSOFTER
    { float hug = exp(-pow(max(lapHigh, 0.0) / (0.07 + 0.60 * top + 0.14 * uLap.y + px), 1.4)) * smoothstep(-1.3, -0.2, lapHigh) * mix(0.75, 1.0, level); // full of fine bubbles where it touches, as the sea beside it is (lapping.js)
      gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(water, vec3(0.16, 0.42, 0.47) * uAir, 0.75), hug * (0.30 + 0.60 * n1) * lapOn);
      // Right at the skin the water is rubbed into fine bubbles, drawn out along it: the same strip as beside it on the sea
      float rub = uLap.y * exp(-max(lapHigh, 0.0) / 0.16) * smoothstep(-0.6, -0.1, lapHigh), fine_ = mix(0.5, textureGrad(uNoise, vec2(at.x / 2.9, lapHigh / 0.9 + n2 * 0.5), vec2(lapX.x / 2.9, highX / 0.9), vec2(lapY.x / 2.9, highY / 0.9)).g * 0.6 + textureGrad(uNoise, vec2(at.x / 0.8, lapHigh / 0.34 + n3 * 0.5), vec2(lapX.x / 0.8, highX / 0.34), vec2(lapY.x / 0.8, highY / 0.34)).b * 0.4, close); foam = max(foam, smoothstep(0.62 - 0.24 * rub, 0.84 - 0.20 * rub, fine_) * rub * 0.75 * lapOn);
      foam = max(foam, webbed(web_, hug * (0.55 + 0.5 * lapStir.x), close, web_X, web_Y) * smoothstep(0.08, 0.5, hug) * (1.0 - smoothstep(top * 0.75, top * 1.1 + 0.05 + px, lapHigh)) * 0.9 * lapOn) /* measured up the side too, or the web is drawn out into points on it; only on the skin of water, or loose scraps hang above it */; }
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(vec3(0.50, 0.64, 0.71), vec3(0.93, 0.97, 0.98), clamp(0.5 + 0.35 * dot(Nw, uSun) + (n2 + n3 - 1.0) * 0.9, 0.0, 1.0)) * uAir, foam);
  }`;
