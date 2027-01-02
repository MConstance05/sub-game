// What the new submarine wears: the coat of sound-absorbing tiles on its hull, sail and fins, and the rough coating of its deck. It takes the place of the pattern in
// src/view/hull.js (hullMaterial's `coat`), which stays as it is for today's boat. Judged against photographs (docs/new-submarine.md): nearly black and satin, the
// seams only seen close by, no two sheets quite alike, salt and runs where water dries, scum at the waterline, and above all the sky that lies on it at a shallow angle.
import * as THREE from 'three';
import { PAINT } from '../../view/hull.js';
import next from '../boats/next.js';

const HEAD = PAINT.slice(0, PAINT.indexOf('float paintHull(')), TODAY = PAINT.slice(HEAD.length).replace('float paintHull(', 'float paintToday(').replace(/#endif\s*$/, '');
// Plates that are screwed on, [along from, along to, up from, up to] in metres of the boat, on both sides of the sail
const PLATES = [[-17.6, -15.9, 9.2, 11.3], [-12.3, -10.8, 9.9, 12.2], [-20.7, -19.7, 9.4, 10.6], [-15.3, -14.3, 11.5, 12.7]];

// Grit as one sees it standing on it: grains of 2 to 8 mm in paint, in one picture that repeats. Red and green are the slopes, blue how high a grain stands, alpha how the paint lies between them.
// The card makes its smaller pictures itself, so it turns into an even dullness further off instead of crawling; worked out in the shader it was soft and blocky from eye height
const WIDE = 512, SPAN = 0.40; // points, metres
function gritPicture() {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), h = new Float32Array(WIDE * WIDE), low = new Float32Array(WIDE * WIDE), at = (x, y) => ((y + WIDE) % WIDE) * WIDE + ((x + WIDE) % WIDE);
  for (let i = 0; i < 9500; i++) { // each grain a lump of its own, longer one way, with a flat place broken off it; where they meet the higher one shows
    const cx = rnd() * WIDE, cy = rnd() * WIDE, r = 1.6 + 4.2 * rnd() ** 2.2, long = 0.65 + 0.35 * rnd(), a = rnd() * Math.PI, c = Math.cos(a), s = Math.sin(a), top = (0.45 + 0.55 * rnd()) * (r / 5.8) ** 0.6, tilt = (rnd() - 0.5) * 0.7, R = Math.ceil(r + 1);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const px = Math.round(cx) + x - cx, py = Math.round(cy) + y - cy, u = (px * c + py * s) / r, v = (py * c - px * s) / (r * long), d = u * u + v * v; if (d >= 1) continue; const k = at(Math.round(cx) + x, Math.round(cy) + y); h[k] = Math.max(h[k], top * Math.min(0.85 + tilt * u, Math.sqrt(1 - d) * 1.15)); } }
  for (const [n, much] of [[8, 0.5], [16, 0.3], [32, 0.2]]) { const g = Array.from({ length: n * n }, rnd), s = (t) => t * t * (3 - 2 * t); for (let y = 0; y < WIDE; y++) for (let x = 0; x < WIDE; x++) { const u = (x * n) / WIDE, v = (y * n) / WIDE, i = Math.floor(u), j = Math.floor(v), a = s(u - i), b = s(v - j), q = (p, r) => g[((j + r) % n) * n + ((i + p) % n)]; low[y * WIDE + x] += much * ((q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b); } }
  const d = new Uint8Array(WIDE * WIDE * 4), to = (v) => Math.max(0, Math.min(255, Math.round(v * 255))); for (let y = 0; y < WIDE; y++) for (let x = 0; x < WIDE; x++) { const k = y * WIDE + x; d.set([to(0.5 + (h[at(x + 1, y)] - h[at(x - 1, y)]) * 0.5), to(0.5 + (h[at(x, y + 1)] - h[at(x, y - 1)]) * 0.5), to(h[k]), to(low[k])], k * 4); }
  const t = new THREE.DataTexture(d, WIDE, WIDE); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const grit = { value: gritPicture() };

// The masts, which slide out of the top of the sail (moving parts, so this is where they lie when lowered). Comes back: 0 elsewhere, else 1, and where round and along it one is, in metres
const MASTS = /* glsl */ `
  float mastOf(vec3 h, float kind, out vec2 at) {
    at = vec2(0.0); if (!(kind < 0.5 || kind > 4.5) || h.y > 12.75 || h.y < 3.0 || abs(h.x) > 0.45 || h.z < ${(next.masts[0].at[1] - 0.5).toFixed(2)} || h.z > ${(next.masts.at(-1).at[1] + 0.5).toFixed(2)}) return 0.0;
    float mid = ${next.masts.slice(0, -1).map((m, i) => `h.z < ${((m.at[1] + next.masts[i + 1].at[1]) / 2).toFixed(3)} ? ${m.at[1].toFixed(2)} : `).join('')}${next.masts.at(-1).at[1].toFixed(2)}, a = atan(h.x, h.z - mid);
    at = vec2(0.17 * abs(a) + 0.05 * sin(a) + mid * 3.7, h.y); return 1.0; }`;
const paint = MASTS + /* glsl */ `
  uniform sampler2D uGrit; vec2 gritAt = vec2(0.0), gritSlope = vec2(0.0); // where on the skin, in metres, and how steep the grains are there
  vec4 grit_(vec2 at, vec2 dx, vec2 dy, float wide) { return textureGrad(uGrit, at / wide, dx / wide, dy / wide); }
  // A plate: x its seam, y the screws along its edge, each 0 to 1
  vec2 screwed(vec2 at, vec4 r, float px) {
    vec2 d = abs(at - 0.5 * (r.xy + r.zw)) - 0.5 * (r.zw - r.xy); float e = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); if (abs(e) > 0.2) return vec2(0.0);
    float run = d.x > d.y ? at.y : at.x, k = abs(fract(run / 0.17) - 0.5) * 0.17, near_ = smoothstep(0.03, 0.008, px);
    return vec2(smoothstep(0.012 + px, 0.004, abs(e)), smoothstep(0.019 + px, 0.012, length(vec2(k, e + 0.065))) * near_); }
  float still(float px, float per) { return smoothstep(0.60, 0.22, px * per); } // a pattern with so many grains to the metre is gone before a grain gets as small as a point of the screen, or it crawls while one moves
  float fine_(vec3 q, float k) { return k > 0.0 ? mix(0.5, soft3(q), k) : 0.5; } // what is too fine to be seen from here is not worked out either: from behind the boat that is half of this coat
  float paintHull(inout vec3 c, vec3 hull, float kind) {
    float px = max(length(fwidth(hull)), 1e-4); // before all questions, as in "pour" below
    bool foot = false; float brim = 1.0, low_ = kind > 1.5 && kind < 2.5 && hull.y < 7.8 ? max(0.0, (7.8 - hull.y) / 0.9) : 0.0; // how far down the hollow foot of the sail this is
    float line_ = low_ > 0.0 ? hull.y + 0.10 * (grit(vec3(hull.z, hull.x, 0.0) * 1.7) - 0.5) - 7.02 : 9.0; brim = smoothstep(0.004, 0.045, abs(line_)); // where the two paints meet neither stands higher, or the step glints
    if (line_ < 0.0) { kind = 4.0; foot = true; c *= 0.905; } // the paint of the deck runs up into it, as the brush left it: sail and deck are one skin there
    bool tiles = kind > 0.5 && kind < 3.5; if (!tiles && !(kind > 3.5 && kind < 4.5)) { // only what is neither hull, sail, fins nor deck is asked whether it is a mast
      vec2 mast_; if (mastOf(hull, kind, mast_) > 0.5) { // paint that slides up and down in its bearing: scored along, polished where it rubs, salt dried in runs, a little rust under the edges
        float g = paintToday(c, hull, kind), broad = soft3(vec3(mast_.x * 5.0, mast_.y * 0.8, 2.0)), score = soft3(vec3(mast_.x * 62.0, mast_.y * 0.55, 5.0)) * 0.6 + fine_(vec3(mast_.x * 190.0, mast_.y * 1.3, 8.0), still(px, 190.0)) * 0.4, runs = soft3(vec3(mast_.x * 21.0, mast_.y * 1.1, 11.0)) * 0.65 + soft3(vec3(mast_.x * 47.0, mast_.y * 2.6, 4.0)) * 0.35, tube = kind < 0.5 ? 1.0 : 0.35;
        float rub = smoothstep(0.56, 0.74, score) * smoothstep(0.35, 0.62, broad) * tube, salt = smoothstep(0.50, 0.76, runs), rust = smoothstep(0.66, 0.80, runs * 0.55 + broad * 0.45) * smoothstep(0.3, 0.7, soft3(hull * 9.0));
        c *= 0.84 + 0.34 * broad; c = mix(c, vec3(0.150, 0.158, 0.160), 0.42 * rub); c = mix(c, vec3(0.120, 0.128, 0.130), 0.34 * salt); c = mix(c, vec3(0.085, 0.040, 0.020), 0.55 * rust); lip = -0.14 * rub + 0.14 * salt + 0.12 * rust; return g; }
      return paintToday(c, hull, kind); }
    vec3 p = vec3(hull.z, hull.y, hull.x), o = c; bool skin = kind < 1.5;
    vec2 uv = skin ? vec2(hull.z, atan(hull.x, hull.y) * 6.4) : kind < 2.5 ? vec2(hull.z + abs(hull.x) - 0.62 * low_ * low_ * low_ * smoothstep(0.9, 1.5, abs(hull.x)), hull.y - 0.42 * low_ * low_) : vec2(hull.z + min(abs(hull.x), abs(hull.y)), max(abs(hull.x), abs(hull.y))); // round the front edges too, or everything is drawn out into streaks there
    float dull_ = 0.0, upon_ = 0.0; c *= vec3(0.84, 0.98, 1.16); o = c; float broad = soft3(p * vec3(0.16, 0.22, 0.22) + 7.0), mid_ = grit(p * 0.9), fine = fine_(p * 38.0, still(px, 38.0)), close = smoothstep(0.03, 0.006, px), near2 = smoothstep(0.006, 0.0015, px), sand = 0.5;
    gritAt = tiles ? uv : hull.zx; vec2 gx = dFdx(gritAt), gy = dFdy(gritAt), turned = vec2(0.8 * gritAt.x + 0.6 * gritAt.y, 0.8 * gritAt.y - 0.6 * gritAt.x); vec4 g_ = vec4(0.5), w_ = vec4(0.5);
    if (close > 0.0) { g_ = grit_(gritAt, gx, gy, ${SPAN.toFixed(3)}); w_ = grit_(turned, vec2(0.8 * gx.x + 0.6 * gx.y, 0.8 * gx.y - 0.6 * gx.x), vec2(0.8 * gy.x + 0.6 * gy.y, 0.8 * gy.y - 0.6 * gy.x), ${(SPAN * 1.63).toFixed(3)}); w_.xy = vec2(0.8 * (w_.x - 0.5) - 0.6 * (w_.y - 0.5), 0.6 * (w_.x - 0.5) + 0.8 * (w_.y - 0.5)) + 0.5; } // two sizes that lie askew, or one sees it repeat
    if (!tiles) { // the deck: sand in paint, trodden along the middle, with salt where puddles have dried
      float worn = smoothstep(1.5, 0.5, abs(abs(hull.x) - 0.75)) * smoothstep(0.35, 0.65, mid_), salt = smoothstep(0.50, 0.66, mid_ * 0.6 + broad * 0.4), ring = smoothstep(0.030, 0.0, abs(mid_ * 0.6 + broad * 0.4 + (w_.a - 0.5) * 0.06 - 0.50));
      float rough_ = 0.42, high = g_.b * 0.62 + w_.b * 0.38, film_ = g_.a * 0.5 + w_.a * 0.5, chip = 0.0; c *= 0.86 + 0.28 * mid_; plate = (mid_ - 0.5) * 0.004; lip = -0.06 * worn; 
      c = mix(c, vec3(0.040, 0.043, 0.045), 0.26 * worn * mix(0.6, 1.3 * high + 0.3, close) + 0.20 * salt * mix(1.0, 1.5 - 1.3 * high, close) + 0.12 * ring); // feet rub the tops of the grains, salt stays between them
      // Grit is rolled on in panels, and between them and outside them the paint is smooth: from a distance too that is what tells a deck from a painted slab
      float wide_ = smoothstep(0.16, 0.05, px) * (foot ? 0.0 : 1.0), ax_ = abs(hull.x), pan = hull.z / 4.8, lay = tile3(vec3(floor(pan), floor(hull.x / 2.0), 9.0)), pd = max(abs(ax_ - 0.93) - 0.72, (abs(fract(pan) - 0.5) - 0.485) * 4.8) + (g_.a - 0.5) * 0.02 * close + (mid_ - 0.5) * 0.05, panel = smoothstep(0.02 + px, -0.02 - px, pd) * smoothstep(0.10, 0.22, lay), peel = soft3(p * 3.1) * 0.6 + fine_(p * 8.3, still(px, 8.3)) * 0.4, band = smoothstep(0.34, 0.66, soft3(vec3(hull.z * 0.55, hull.x * 1.6, 3.0)) * 0.6 + mid_ * 0.4);
      if (!foot && !(vPaint.w > 60.0 && vPaint.w < 120.0)) { panel = 1.0; lay = 0.4; } // a door has its grit to itself, all over
      c *= mix(1.0, mix(1.10 + 0.22 * (band - 0.5), 0.74 + 0.22 * lay + 0.20 * (peel - 0.5), panel), wide_); lip += wide_ * mix(-0.06 + 0.16 * (peel - 0.5) - 0.06 * band, 0.05, panel); plate += 0.006 * (peel - 0.5) * (1.0 - panel) * smoothstep(0.08, 0.02, px);
      // The casing is made of plates, screwed down, with a strip of coarse grit to walk on either side of the rail. Not on the doors (their points carry 0 in vPaint.w)
      if ((foot || (vPaint.w > 60.0 && vPaint.w < 120.0)) && close > 0.0) {
        float ax = abs(hull.x), bay_ = hull.z / 2.4 + 0.5 * step(1.62, ax), across = abs(fract(bay_) - 0.5), toZ = (0.5 - across) * 2.4, toX = abs(ax - 1.62), e = min(toZ, toX), seam = smoothstep(0.010 + px, 0.003, e) * min(1.0, 0.009 / px), run = toZ < toX ? hull.x : hull.z, off = abs(e - 0.055), k = abs(fract(run / 0.24) - 0.5) * 0.24, away = length(vec2(k, off)), screw = smoothstep(0.013 + px, 0.007, away) * smoothstep(0.02, 0.006, px);
        float d = pd, strip = panel * smoothstep(0.14, 0.24, mid_ + 0.25 * (film_ - 0.5)), edge_ = smoothstep(0.010 + px, 0.002, abs(d)), lot = tile3(vec3(floor(bay_), floor(ax / 1.62), 5.0));
        chip = smoothstep(0.66, 0.72, film_ * 0.55 + mid_ * 0.25 + 0.30 * smoothstep(0.035, 0.0, min(e, abs(away - 0.008)))) * smoothstep(0.06, 0.02, e) * (1.0 - strip); // paint has come off along the joins and round some screws: primer, and rust that has run a little
        c *= mix(1.0, 0.90 + 0.20 * lot, close); c = mix(c, vec3(0.029, 0.031, 0.033) * (0.50 + 1.1 * high), 0.65 * strip * close); c = mix(c, mix(vec3(0.050, 0.046, 0.042), vec3(0.050, 0.027, 0.016), smoothstep(0.42, 0.58, w_.a)), chip * close * 0.75); c *= 1.0 - close * (0.62 * seam + 0.30 * screw + 0.22 * edge_ * strip); lip += close * (0.10 * strip - 0.14 * screw + 0.05 * (lot - 0.5) + 0.2 * chip); plate += close * (-0.0035 * seam - 0.0012 * screw); float seal_ = !foot && lot > 0.45 && ax > 1.62 ? 1.0 : 0.0; if (seal_ > 0.0) { vec2 b_ = abs(vec2((fract(bay_) - 0.5) * 2.4, ax - 2.02)) - vec2(0.42 + 0.3 * fract(lot * 7.1), 0.17) + 0.07; float o_ = abs(length(max(b_, 0.0)) + min(max(b_.x, b_.y), 0.0) - 0.07); seal_ = smoothstep(0.030 + 0.012 * film_ + px, 0.018, o_); c = mix(c, vec3(0.075, 0.080, 0.080) * (0.6 + 0.8 * film_), 0.55 * seal_ * close); plate += close * 0.003 * seal_; } // a cover over a valve, its joint smeared with pale filler
        rough_ = mix(rough_, 1.0, strip) * (1.0 - screw) * (1.0 - 0.6 * chip) * (1.0 - 0.8 * seam); }
      c *= mix(1.0, 0.62 + 0.95 * high, close * (0.35 + 0.45 * rough_)); lip += close * (0.10 - 0.26 * high * (0.5 + 0.9 * worn)) * rough_; gritSlope = (g_.xy - 0.5 + 0.75 * (w_.xy - 0.5)) * close * rough_ * 1.25; fine = high;
      if (foot) { lip += 0.13; plate *= brim; gritSlope *= brim; } // the sail's own points say how smooth tiles are
      return mix(0.5, fine, close); }
    // Rows of tiles, each half a tile further on than the last; six of them were laid as one sheet
    float row = floor(uv.y / 0.62); vec2 q = vec2(uv.x / 0.92 + 0.5 * mod(row, 2.0), uv.y / 0.62), id = floor(q), f = abs(fract(q) - 0.5), way = fract(q) - 0.5; vec2 sheet = floor(vec2(uv.x / 5.52 + 0.37 * floor(uv.y / 1.86), uv.y / 1.86));
    float dome = skin ? smoothstep(-53.9, -54.1, hull.z) : 0.0; // the window of the bow sonar is one smooth shell without tiles; runs and scuffs that go round the hull would meet in a star on its nose
    float g1 = tile3(vec3(id, 3.0)), g2 = tile3(vec3(sheet, 11.0)), gap = min((0.5 - f.x) * 0.92, (0.5 - f.y) * 0.62), seam = smoothstep(0.011 + px, 0.004, gap) * min(1.0, 0.010 / px), near_ = smoothstep(0.10, 0.02, px) * (1.0 - dome), renewed = step(0.93, g2) * step(0.30, g1) * (1.0 - dome);
    c *= mix(1.0, 0.94 + 0.12 * g1, near_) * mix(0.80 + 0.38 * g2, 0.97, dome) * (0.88 + 0.24 * broad); c = mix(c, o * 0.80, renewed * 0.45);
    // Runs: water that dries leaves pale salt in them, down the side on the hull and straight down on the sail. Scuffs lie the other way, along the boat
    float runs = soft3(vec3(uv.x * 2.9, uv.y * 0.16, 3.0)) * 0.6 + soft3(vec3(uv.x * 9.0, uv.y * 0.42, 9.0)) * 0.4, scuff = soft3(vec3(uv.x * 0.34, uv.y * 7.0, 5.0)) * 0.55 + fine_(vec3(uv.x * 0.9, uv.y * 19.0, 2.0), still(px, 19.0)) * 0.45, film_ = smoothstep(0.35, 0.75, broad * 0.5 + mid_ * 0.5); if (dome > 0.0) { float round_ = soft3(vec3(hull.xy * 1.3, hull.z * 0.5)); runs = mix(runs, round_, dome); scuff = mix(scuff, 0.35 + 0.3 * mid_, dome); } float up = skin ? smoothstep(3.0, 5.6, hull.y) : 1.0;
    c = mix(c, vec3(0.050, 0.055, 0.058), (0.34 * smoothstep(0.52, 0.80, runs) * (0.35 + 0.65 * film_) + 0.13 * film_) * (0.45 + 0.55 * up)); c *= 1.0 - 0.15 * smoothstep(0.50, 0.80, scuff) * (skin ? 1.0 : 0.3);
    if (skin) { // where the sea stands when it lies at the surface there is a band of scum; tugs and fenders have rubbed just above it
      float line = hull.y - 4.35 + (mid_ - 0.5) * 0.9; c = mix(c, vec3(0.030, 0.033, 0.026), 0.72 * exp(-line * line * 2.0) * smoothstep(0.22, 0.60, runs * 0.5 + mid_ * 0.5)); float dry = hull.y - 5.25 + (broad - 0.5) * 1.0 + (runs - 0.5) * 0.5; c = mix(c, vec3(0.085, 0.092, 0.092), 0.42 * exp(-dry * dry * 34.0) * smoothstep(0.35, 0.6, mid_)); // and a pale edge of salt above it
      if (close > 0.0 && abs(hull.y - 5.0) < 1.8) { float rub = smoothstep(0.70, 0.80, scuff * 0.72 + 0.34 * soft3(vec3(uv.x * 0.22, 1.0, 4.0))) * exp(-pow((hull.y - 5.0) / 0.7, 2.0)); c = mix(c, vec3(0.085, 0.088, 0.088), 0.45 * rub * close); } }
    // At arm's length: the skin of the rubber is pitted, scratched along the boat, and has specks of dried salt; the edges of the tiles are worn pale
    if (close > 0.0) { float pits = mix(w_.b, w_.a, 0.5); sand = g_.b; gritSlope = (w_.xy - 0.5) * close * 0.20 * (1.0 - dome); float scratch = smoothstep(0.66, 0.74, soft3(vec3(uv.x * 1.7, uv.y * 46.0, 8.0))) * smoothstep(0.42, 0.62, soft3(vec3(uv * 1.3, 6.0))) * still(px, 46.0), specks = smoothstep(0.56, 0.88, soft3(p * 27.0) * 0.6 + soft3(p * 11.0) * 0.4) * smoothstep(0.45, 0.7, mid_) * still(px, 27.0), edge_ = smoothstep(0.045, 0.014, gap) * smoothstep(0.35, 0.7, soft3(p * 7.0)) * (1.0 - dome); scratch *= (1.0 - dome) * (skin ? 0.30 : 0.0); // on the sail water runs down, and nothing rubs along it
      c *= mix(1.0, (0.84 + 0.34 * pits) * (0.90 + 0.22 * sand), close); c = mix(c, vec3(0.070, 0.075, 0.077), close * (0.30 * scratch + 0.22 * specks + 0.22 * edge_)); dull_ = close * (0.12 * (pits - 0.5) + 0.10 * (sand - 0.5) - 0.07 * scratch + 0.03 * specks); upon_ = close * (pits * 0.0005 - scratch * 0.0003) ; }
    // A few tiles have come off in part: glue, primer and some rust show. The edge of what is left stands over the hole
    float lost = 0.0; if (tile3(vec3(id, 23.0)) > 0.9990 && hull.y > -1.0 && dome < 0.5) { float bare = 0.40 - length(way * vec2(0.9, 1.0)) + (mid_ - 0.5) * 0.35 + (soft3(p * 9.0) - 0.5) * 0.22; lost = smoothstep(0.0, 0.012 + px, bare); c *= 1.0 - 0.6 * smoothstep(-0.05, 0.0, bare); c = mix(c, mix(vec3(0.036, 0.029, 0.025), vec3(0.040, 0.041, 0.040), smoothstep(0.35, 0.62, soft3(p * 6.0))) * (0.7 + 0.5 * fine), lost); }
    vec2 s = vec2(0.0); if (kind > 1.5 && kind < 2.5 && abs(hull.x) > 0.25) { ${PLATES.map(([a, b, l, h]) => `s = max(s, screwed(hull.zy, vec4(${[a, l, b, h].map((v) => v.toFixed(2)).join(', ')}), px));`).join(' ')} }
    c *= 1.0 - 0.48 * max(seam * near_, s.x); c = mix(c, vec3(0.060, 0.062, 0.062), s.y * 0.7);
    float peel = soft3(p * vec3(2.2, 3.4, 3.4)) * 0.6 + fine_(p * 9.1, still(px, 9.1)) * 0.4; // thick paint over rubber is never flat: it lies in soft lumps, which break the sheen up
    plate = 0.0065 * (peel - 0.5) * smoothstep(0.09, 0.02, px) * (1.0 - 0.7 * dome) + (-0.0022 * seam * clamp(0.006 / px, 0.25, 1.0) + smoothstep(0.0, 0.022 + 2.5 * px, gap) * (0.0030 * (g1 - 0.5) + 0.0045 * dot(way, vec2(fract(g1 * 7.3), fract(g1 * 3.1)) - 0.5))) * near_ - 0.005 * s.x - 0.002 * s.y - 0.008 * lost + upon_ + 0.004 * (mid_ - 0.5) * smoothstep(0.35, 0.05, px); // the steel under it is not quite even either
    lip = 0.13 * (peel - 0.5) + 0.12 * (g2 - 0.5) * (1.0 - dome) + (fract(g1 * 5.7) - 0.5) * 0.09 * near_ + 0.10 * film_ - 0.02 * renewed + 0.07 * smoothstep(0.52, 0.8, runs) - 0.08 * smoothstep(0.5, 0.75, scuff) + 0.25 * lost + dull_; plate *= brim;
    if (skin && hull.y < -1.68) { float w = smoothstep(-1.70, -1.76, hull.y), slime = smoothstep(0.35, 0.70, broad * 0.45 + mid_ * 0.55); c = mix(c, mix(vec3(0.100, 0.026, 0.020), vec3(0.045, 0.030, 0.020), slime * 0.75) * (0.88 + 0.16 * g2) * (1.0 - 0.3 * seam * near_), w); }
    return 0.5 + (mid_ - 0.5) * 0.5; }`;

// The slots along the casing and at the foot of the sail (tools/boat/model/hull.py): the casing and the sail are open to the sea, and for half a minute after the boat has come up they empty themselves through these, in white streams down the side
const SLOTS = { from: -43.5, every: 1.9, n: 44 }, NONE = Array.from({ length: SLOTS.n }, (_, i) => i).filter((i) => [...next.places.s, ...next.places.d].some((q) => Math.abs(SLOTS.from + i * SLOTS.every - q[2]) < 1)), runs = NONE.filter((i) => !NONE.includes(i - 1)).map((i) => { let e = i; while (NONE.includes(e + 1)) e++; return [i, e]; });
const pour = /* glsl */ `
  float round_g = atan(vHull.x, vHull.y) * 6.4; vec3 stepX = dFdx(vec3(vHull.z, round_g, vHull.y)), stepY = dFdy(vec3(vHull.z, round_g, vHull.y)); // the size of a point, worked out before all questions: a look with textureGrad stays inside its branch on every card, an ordinary one is done for the whole hull under Direct3D
  if (uWetOn > 0.5 && uUnder < 0.5 && vPaint.z < 2.5 && vPaint.z > 0.5 && vHull.y > -1.0) {
    bool sail_ = vPaint.z > 1.5; float lane = sail_ ? (vHull.z < -15.9 ? 0.0 : 1.0) : floor((vHull.z - ${SLOTS.from.toFixed(1)}) / ${SLOTS.every.toFixed(1)} + 0.5), at_ = sail_ ? -20.2 + 8.6 * lane : ${SLOTS.from.toFixed(1)} + lane * ${SLOTS.every.toFixed(1)}, mouth = sail_ ? 7.75 : 0.546 + 0.183 * smoothstep(-33.0, -6.0, at_) * (1.0 - smoothstep(25.0, 35.0, at_));
    if (sail_ || (lane > -0.5 && lane < ${SLOTS.n}.0 - 0.5${runs.map(([a, b]) => ` && !(lane > ${a}.0 - 0.5 && lane < ${b}.0 + 0.5)`).join('')})) {
      float fall = sail_ ? mouth - vHull.y : (atan(abs(vHull.x), vHull.y) - mouth) * 6.4, c = abs(vHull.z - at_); if (fall > -0.06 && c < 0.75) {
        float there = smoothstep(0.05, 0.62, wetAt(vec3(vHull.x > 0.0 ? 3.6 : -3.6, sail_ ? 6.4 : 5.2, at_)).g); if (there > 0.0) {
          float fellX = sail_ ? stepX.z : stepX.y, fellY = sail_ ? stepY.z : stepY.y, own = lane * 0.37 + step(0.0, vHull.x) * 0.5, lot = fract(sin(lane * 12.9898 + step(0.0, vHull.x) * 4.1) * 43758.5453), t = uTime * 0.30, force = there * (0.45 + 0.55 * lot), v1 = textureGrad(uNoise, vec2(vHull.z / 1.3 + own, fall / 26.0 - t * 0.8), vec2(stepX.x, fellX) / vec2(1.3, 26.0), vec2(stepY.x, fellY) / vec2(1.3, 26.0)).r, v2 = textureGrad(uNoise, vec2(vHull.z / 0.42 + own, fall / 11.0 - t * 2.0), vec2(stepX.x, fellX) / vec2(0.42, 11.0), vec2(stepY.x, fellY) / vec2(0.42, 11.0)).g, v3 = textureGrad(uNoise, vec2(vHull.z / 0.9 + own, fall / 2.2 - t * 4.2), vec2(stepX.x, fellX) / vec2(0.9, 2.2), vec2(stepY.x, fellY) / vec2(0.9, 2.2)).b, wide = 0.22 + 0.16 * force + 0.05 * fall + (v1 - 0.5) * 0.22;
          float thin_ = v1 * 0.35 + v2 * 0.45 + v3 * 0.20, jet = smoothstep(wide * 1.15, wide * 0.25, c) * smoothstep(-0.06, 0.03, fall) * (smoothstep(0.66 - 0.34 * force, 0.92 - 0.24 * force, thin_ + 0.10 * exp(-fall * 1.2)) * 0.80 + 0.14 * force) * smoothstep(0.0, 0.25, force) * mix(1.0, 0.72, smoothstep(0.3, 4.0, fall));
          film = max(film, jet); damp = max(damp, 0.9 * smoothstep(wide * 1.5, wide * 0.6, c) * there); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.66, 0.71) * (0.70 + 0.6 * v2), jet); } } } }`;

// Foam that runs aft over the bow and the deck behind it while the sea goes over them: threads and torn patches on a skin of water. uLap.y: how fast the boat goes, 0 to 1
const wash = /* glsl */ `
  if (uWetOn > 0.5 && uUnder < 0.5 && uLap.y > 0.01 && vHull.z < -18.0 && vHull.y > 1.5 && vPaint.z < 4.5) {
    float there = uLap.y * smoothstep(-20.0, -44.0, vHull.z) * smoothstep(0.25, 0.85, wetAt(vHull).g), side_ = atan(vHull.x, vHull.y) * 6.4, t = uLap.z; if (there > 0.01) {
      float n1 = textureGrad(uNoise, vec2(side_ / 15.0, (vHull.z - t) / 46.0), stepX.yx / vec2(15.0, 46.0), stepY.yx / vec2(15.0, 46.0)).r, n2 = textureGrad(uNoise, vec2(side_ / 4.3 + n1 * 0.04, (vHull.z - t) / 15.0), stepX.yx / vec2(4.3, 15.0), stepY.yx / vec2(4.3, 15.0)).g, n3 = textureGrad(uNoise, vec2(side_ / 1.5 + n2 * 0.03, (vHull.z - t) / 4.6), stepX.yx / vec2(1.5, 4.6), stepY.yx / vec2(1.5, 4.6)).b, px = abs(stepX.y) + abs(stepY.y) + abs(stepX.x) + abs(stepY.x);
      float much = there * smoothstep(0.36, 0.62, n1 * 0.65 + n2 * 0.35), thread = smoothstep(0.075 + px * 0.05, 0.0, abs(n2 * 0.6 + n3 * 0.4 - 0.5)), froth = smoothstep(0.66 - 0.16 * much, 0.80 - 0.10 * much, n2 * 0.5 + n3 * 0.5); float close_ = smoothstep(0.10, 0.015, px), n4 = textureGrad(uNoise, vec2(side_ / 0.55, (vHull.z - t) / 1.25), stepX.yx / vec2(0.55, 1.25), stepY.yx / vec2(0.55, 1.25)).r, n5 = textureGrad(uNoise, vec2(side_ / 0.17, (vHull.z - t) / 0.23), stepX.yx / vec2(0.17, 0.23), stepY.yx / vec2(0.17, 0.23)).g;
      float torn_ = mix(1.0, smoothstep(0.34, 0.66, n4 * 0.55 + n5 * 0.45 + 0.22 * (froth - 0.5)) * 1.25, close_), lace = clamp((thread * mix(0.34, 0.10, close_) + froth * 0.60) * torn_, 0.0, 0.8) * much; /* close by it is bubbles, not a drawing: torn by small noise that runs with it */ film = max(film, lace); damp = max(damp, there * 0.9); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.70, 0.74), lace); } }`;

// Water runs off the masts once they are out of the sea: a skin of it that breaks up into streams, and wet paint after that
const mastWash = /* glsl */ `
  if ((vPaint.z < 0.5 || vPaint.z > 4.5) && uWetOn > 0.5 && uUnder < 0.5) { vec2 m_; if (mastOf(vHull, vPaint.z, m_) > 0.5) {
    vec4 w_ = wetAt(vec3(0.6, 12.4, vHull.z)); float out_ = vSeaPos.y - uSeaAt, px = abs(stepX.z) + abs(stepY.z) + abs(stepX.x) + abs(stepY.x), run = max(w_.g, 0.75 * smoothstep(0.45, 1.0, w_.r)) * smoothstep(0.0, 0.3, out_);
    float s1 = textureLod(uNoise, vec2(m_.x * 1.9, m_.y / 5.5 + uTime * 0.20), log2(max(px * 900.0, 1.0))).g, s2 = textureLod(uNoise, vec2(m_.x * 5.1, m_.y / 2.3 + uTime * 0.52), log2(max(px * 2200.0, 1.0))).b, stream = smoothstep(0.66 - 0.20 * run, 0.80 - 0.16 * run, s1 * 0.55 + s2 * 0.45) * smoothstep(0.03, 0.30, run), wet_ = clamp(max(smoothstep(0.02, 0.40, w_.r - 0.35 * (s1 - 0.3)), smoothstep(0.25, -0.15, out_)), 0.0, 1.0);
    diffuseColor.rgb *= mix(1.0, 0.50, wet_); damp = max(damp, wet_); film = max(film, 0.60 * stream); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.66, 0.71) * (0.6 + 0.8 * s2), 0.60 * stream); } }`;

// The sky and the sea on it. Rubber is dull, but not seen along its surface, and not when it is wet
const sheen = /* glsl */ `
  if (uUnder < 0.5 && vPaint.z < 4.5) {
    vec3 v = normalize(cameraPosition - vSeaPos), N = normalize(transformDirectionByInverseViewMatrix(normal, viewMatrix)), R = reflect(-v, N); float dull = clamp(roughnessFactor, 0.05, 1.0), f0 = 0.040, F = f0 + (max(1.0 - dull, f0) - f0) * pow(1.0 - clamp(dot(N, v), 0.0, 1.0), 5.0), open = smoothstep(-0.30 * dull - 0.04, 0.30 * dull + 0.04, R.y);
    vec3 above = skyColor(normalize(vec3(R.x, abs(R.y) + 0.04 + 0.45 * dull, R.z))), below = vec3(0.020, 0.075, 0.110) * uAir; gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(below, above, open), F * (1.0 - 0.35 * dull) * (1.0 - film) * (1.0 - scorch)); }`;

// The grains seen in the light: turned out of the picture's two directions into those of the skin
const grain = /* glsl */ ` if (abs(gritSlope.x) + abs(gritSlope.y) > 0.002) { vec3 ex = dFdx(-vViewPosition), ey = dFdy(-vViewPosition); vec2 tx = dFdx(gritAt), ty = dFdy(gritAt); vec3 n1 = cross(ey, normal), n2 = cross(normal, ex), T = n1 * tx.x + n2 * ty.x, B = n1 * tx.y + n2 * ty.y; float det = max(dot(T, T), dot(B, B)); if (det > 0.0) normal = normalize(normal - (T * gritSlope.x + B * gritSlope.y) * inversesqrt(det) * (1.0 - 0.7 * damp) * (1.0 - film)); }\n`;

// Rubber dries in wide soft patches, not in small specks as paint does
const wetted = (s) => { const a = 'smoothstep(-0.06, 0.30, wet.r - (broad * 0.55 + close * 0.30 + wetGrain * 0.15) * 0.86 + 0.06)'; if (!s.includes(a)) throw new Error('the wet paint of hull.js has changed'); return s.replace(a, 'smoothstep(-0.22, 0.42, wet.r - (broad * 0.86 + close * 0.12 + wetGrain * 0.02) * 0.86 + 0.06)'); };

export const COAT = { wetted, key: 'next', uniforms: { uGrit: grit }, grain, paint: HEAD + TODAY + paint, wash: pour + wash + mastWash + '\n  wetGrain = 0.70 + (wetGrain - 0.5) * 0.14; // wet rubber shines evenly\n', sheen };
