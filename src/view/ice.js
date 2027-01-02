// The ice on the sea, as it is seen: from above snow, bare ice and ridges, from below the keels with the daylight that comes through. All of it is one net, laid out in
// squares round the camera, finer the nearer they are, that takes its heights from two pictures: one of the whole map (the host's own numbers) and one of the
// surroundings, four times as close, worked out from the same rules while the camera moves (sim/icecover.js). Openings are burnt into both. The nearest few are
// seen breaking, piece by piece (icepieces.js). The sea lies still below the ice and is hidden by it, so nothing has to be cut out of the sea.
import * as THREE from 'three';
import { CELL, CRACKED, iceShape } from '../sim/icecover.js';
import { hash, noise2, ridged } from '../sim/noise.js';
import { shared, SKY, SEEN, HIGH_AIR } from './water.js';
import { keepStill } from './stillsea.js';
import { pieces, outline, fromEdge, MOST, ROW } from './icepieces.js';

const TILE = 160, FINE = 2.5, WIDE = 4, N = TILE / FINE, SPAN = TILE * WIDE, SIDE = N * WIDE; // the near picture: WIDE by WIDE squares of TILE metres that wrap round
const STEPS = [2.5, 5, 10, 20, 40, 80], REACH = [190, 480, 1000, 2000, 3600, 1e9], SLOTS = 3, FAR = 12; // how far from place to place, and up to how many metres each is used. FAR: squares of ice beyond the edge of the map
const LEAD = 2, TRACK = 3, { toHalfFloat } = THREE.DataUtils, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

const texture = (data, n, format, type, wrap) => { const t = new THREE.DataTexture(data, n, n, format, type); t.minFilter = t.magFilter = type === THREE.FloatType ? THREE.NearestFilter : THREE.LinearFilter; t.wrapS = t.wrapT = wrap; t.needsUpdate = true; return t; };
const nothing = () => texture(new Uint16Array(4), 1, THREE.RGBAFormat, THREE.HalfFloatType, THREE.RepeatWrapping);
const U = { uIceMap: { value: nothing() }, uIceNear: { value: nothing() }, uIceSize: { value: new THREE.Vector4(1, 1, 0, 0) }, uIceEye: { value: new THREE.Vector3() }, uBulge: { value: new THREE.Vector4() }, uBulgeWay: { value: new THREE.Vector4() } };

// x: how deep, y: how high, z: metres from the edge of an opening
const HEIGHTS = /* glsl */ `uniform sampler2D uIceMap, uIceNear, uNoise; uniform vec4 uIceSize, uBulge, uBulgeWay; uniform vec3 uIceEye;
  float iceNear(vec2 p) { vec2 d = abs(p - uIceEye.xy); return uIceEye.z * smoothstep(226.0, 176.0, max(d.x, d.y)); }
  float drift(vec2 p) { return (textureLod(uNoise, p / 190.0, 3.0).r * 0.62 + textureLod(uNoise, p.yx / 83.0, 3.0).g * 0.38 - 0.40) * 1.5; } // the wind piles the snow up
  vec3 iceOf(vec2 p, float k) {
    vec2 q = (p + uIceSize.x) / ${CELL.toFixed(1)}; vec3 far = vec3(textureLod(uIceMap, (q + 0.5) / uIceSize.y, 0.0).xy, 20.0), i = k <= 0.0 ? far : mix(far, textureLod(uIceNear, (p / ${FINE.toFixed(1)} + 0.5) / ${SIDE.toFixed(1)}, 0.0).xyz, k);
    i.y += max(0.0, drift(p)) * smoothstep(0.55, 1.1, i.x); return i; }
  float bulge(vec2 p) { if (uBulge.z <= 0.0) return 0.0; vec2 o = p - uBulge.xy; float a = dot(o, uBulgeWay.xy) - 15.0, b = dot(o, uBulgeWay.zw), d = length(vec2(max(abs(a) - 7.0, 0.0), b)); return uBulge.z * exp(-pow(d / 9.0, 2.0)); }`;

// How it looks. Snow on top, blue where it is steep or broken, grey where it is new; from below the light that comes through, less the thicker it is
const LOOK = /* glsl */ `
  varying vec3 vW, vN; varying vec3 vI; uniform float uUnder, uTime, uFogDensity, uLight; uniform vec3 uFog, uUp; uniform sampler2D uNoise; ${SEEN} ${SKY} ${HIGH_AIR}
  vec3 tex(vec3 p, float s) { return texture2D(uNoise, (p.xz + p.y * vec2(0.31, 0.24)) / s).rgb; }
  vec3 tex3(vec3 p, vec3 n, float s) { vec3 a = abs(n); a *= a; a *= a; a /= a.x + a.y + a.z; return texture2D(uNoise, p.xz / s).rgb * a.y + texture2D(uNoise, p.zy / s).rgb * a.x + texture2D(uNoise, p.xy / s).rgb * a.z; } // from three sides, so that steep faces are not drawn out
  void main() {
    float d = vI.x, dist = distance(cameraPosition, vW), nearby = exp(-dist / 160.0), mid = exp(-dist / 420.0); vec3 n = normalize(vN), n1 = tex3(vW, n, 9.0), n2 = tex3(vW, n, 37.0), n3 = tex(vW, 2.3), n4 = tex(vW, 150.0), c;
    #ifndef PIECE
      if (d < 0.13 + 0.05 * (n1.r - 0.5) || vI.z < 0.3) discard;
    #else
      float what = vI.z, share = vI.y; if (what > 1.5) { float w = smoothstep(0.0, 0.02, d); if (w < 0.5 || (uUnder > 0.5 && what > 2.5)) discard; }
      vec3 flat_ = normalize(cross(dFdx(vW - cameraPosition), dFdy(vW - cameraPosition))); if (dot(flat_, cameraPosition - vW) < 0.0) flat_ = -flat_; if (what < 1.5) n = flat_; else n = vec3(0.0, uUnder > 0.5 ? -1.0 : 1.0, 0.0);
    #endif
    float lying = abs(n.y), wall = smoothstep(0.75, 0.35, lying); vec3 plain = n;
    vec3 b = (n1 - 0.5) * 0.7 * mid + (n2 - 0.5) * 0.7 * mid + (n3 - 0.5) * 0.75 * nearby + ((n2 - 0.5) * 1.6 + (n4 - 0.5) * 2.2) * wall;
    if (uUnder < 0.5) {
      vec2 w = mat2(0.83, 0.56, -0.56, 0.83) * vW.xz; vec3 dunes = texture2D(uNoise, w / vec2(31.0, 67.0) + (n4.rg - 0.5) * 0.5).rgb * 0.6 + texture2D(uNoise, w.yx / vec2(143.0, 89.0)).brg * 0.4 - 0.5; n = normalize(n + (b - n * dot(b, n)) * mix(0.15, 0.6, wall) + vec3(dunes.r, 0.0, dunes.g) * 0.55 * mid * lying);
      vec3 snow = vec3(0.985, 0.97, 0.945) * (0.95 + 0.08 * mix(0.5, n2.r, mid) + 0.05 * mix(0.5, n1.g, nearby)), blue = mix(vec3(0.40, 0.66, 0.78), vec3(0.72, 0.87, 0.93), n2.g * 0.5 + n1.r * 0.5), grey = mix(vec3(0.42, 0.50, 0.55), vec3(0.74, 0.79, 0.82), smoothstep(0.35, 0.65, n2.r * 0.6 + n4.g * 0.4));
      #ifndef PIECE
        float berg = smoothstep(5.5, 9.0, vI.y), steep = smoothstep(0.86, 0.55, lying), fresh = smoothstep(1.0, 0.35, d);
        c = mix(snow, blue, clamp(steep * (0.75 - 0.3 * berg), 0.0, 1.0)); c = mix(c, grey, fresh * 0.9);
        float rim = smoothstep(0.55, 0.15, d + (n1.g - 0.5) * 0.3) * smoothstep(0.35, 0.6, d + 0.3 * step(0.4, d)); c = mix(c, vec3(0.34, 0.60, 0.68), 0.55 * smoothstep(0.34, 0.14, d + (n3.r - 0.5) * 0.16)); // wet and green where a floe ends
      #else
        float y = share + (n1.r - 0.5) * 0.10, up = smoothstep(0.80, 0.93, lying) * step(0.5, y), band = 0.5 + 0.5 * sin(y * 44.0 + n2.g * 9.0); vec3 deep = mix(vec3(0.22, 0.50, 0.60), vec3(0.50, 0.76, 0.84), n1.g * 0.5 + n3.r * 0.5);
        c = mix(deep, vec3(0.74, 0.88, 0.92), smoothstep(0.45, 0.80, y)) * (0.90 + 0.12 * band); c = mix(c, vec3(0.90, 0.94, 0.97), smoothstep(0.80, 0.86, y)); c = mix(c, snow, up); c *= mix(mix(0.72, 1.0, smoothstep(0.30, 0.60, n3.r * 0.6 + n1.b * 0.4)), 1.0, up);
        c = mix(c, vec3(0.30, 0.56, 0.64), smoothstep(0.55, 0.05, vW.y + (n1.g - 0.5) * 0.5) * 0.55 * (1.0 - 0.9 * up * step(0.7, share)));
        if (what > 1.5) c = vec3(0.10, 0.25, 0.33);
      #endif
      vec3 amb = mix(uMid, uHor, 0.55); amb = mix(amb, vec3(dot(amb, vec3(0.333))), 0.35) * (0.55 + 0.25 * n.y + 0.34 * (1.0 - abs(n.y))) + 0.06 * uAir; /* snow all round throws light on what stands up */ c *= amb * 0.95 + uKey * (0.85 + 0.25 * smoothstep(0.5, 0.1, normalize(uSunAt).y)) * max(dot(n, normalize(uSunAt)), 0.0) * 0.95; c = c / (1.0 + 0.42 * dot(c, vec3(0.333))) * 1.16;
      gl_FragColor = vec4(mix(c, hazeAt(normalize(vW - cameraPosition)), 1.0 - exp(-pow(dist * uFogDensity * thinner(vW.y), 2.0))), 1.0);
    } else {
      n = normalize(n + (b - n * dot(b, n)) * 0.9); float snowy = smoothstep(0.30, 0.70, n4.r * 0.75 + n2.g * 0.25);
      #ifdef PIECE
        d = what < -0.5 ? 2.4 + share : 0.6 + share; if (what > 1.5) d = 0.0;
      #endif
      float T = exp(-d * mix(0.5, 1.0, snowy)) * 0.95; vec3 thru = mix(vec3(0.10, 0.34, 0.40), vec3(0.50, 0.86, 0.86), T) * T * 1.35;
      vec3 body = mix(vec3(0.24, 0.44, 0.50), vec3(0.52, 0.72, 0.76), n1.r * 0.5 + n2.r * 0.5); float side = 1.0 - abs(n.y), rel = clamp(0.5 + 0.9 * dot(n, normalize(vec3(-0.55, 0.45, -0.5))), 0.0, 1.0), crack = smoothstep(0.018, 0.0, abs(n2.g - 0.5)) * 0.22 * nearby;
      c = body * (0.16 + 0.95 * rel * rel + 0.22 * side) * mix(uUp, vec3(dot(uUp, vec3(0.4))), 0.25) * 1.5 + thru * uLight * (0.75 + 0.5 * n2.b) * (1.0 - crack);
      c *= exp(min(vW.y, 0.0) / 190.0); gl_FragColor = vec4(mix(uFog, c, exp(-pow(dist / (uSee * 0.72), 1.35))), 1.0);
    }
  }`;

const COVER = /* glsl */ `attribute vec4 aTile; varying vec3 vW, vN; varying vec3 vI; uniform float uUnder; ${HEIGHTS}
  float side(vec3 i) { return uUnder > 0.5 ? -i.x : i.y + 0.14 * smoothstep(0.0, 0.3, i.x); }
  void main() {
    float cell = aTile.z; vec2 g = position.xz, p = aTile.xy + g * cell; float far = distance(vec3(p.x, 0.0, p.y), cameraPosition), k = smoothstep(aTile.w * 0.72, aTile.w * 0.96, far); p -= fract(g * 0.5) * 2.0 * cell * k; // towards the edge of its reach it turns into the next coarser net
    float near = iceNear(p), e = max(cell, near > 0.5 ? ${FINE.toFixed(1)} : ${CELL.toFixed(1)}); vec3 i = iceOf(p, near), q = vec3(e, 0.0, 0.0);
    float a = side(iceOf(p - q.xy, near)), b = side(iceOf(p + q.xy, near)), c = side(iceOf(p - q.yx, near)), d = side(iceOf(p + q.yx, near)); vI = i; float way = uUnder > 0.5 ? -1.0 : 1.0;
    vN = way * normalize(vec3(a - b, 2.0 * e, c - d)); vW = vec3(p.x, side(i) + bulge(p), p.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }`;

// Pieces. uOpen: how far along the breaking is, how far the groaning, metres of ice, how much of it is above water. uHere: where it is and its heading
const BROKEN = /* glsl */ `attribute vec4 bit; varying vec3 vW, vN; varying vec3 vI; uniform float uUnder, uTime, uRunning; uniform vec4 uOpen; uniform vec4 uHere; uniform highp sampler2D uRows; ${HEIGHTS}
  float sm(float k) { k = clamp(k, 0.0, 1.0); return k * k * (3.0 - 2.0 * k); }
  vec2 world(vec2 l) { float s = uHere.z, c = uHere.w; return uHere.xy + vec2(s * l.x + c * l.y, -c * l.x + s * l.y); }
  float topOf(vec2 p) { vec3 i = iceOf(p, iceNear(p)); return max(i.y, uOpen.w) + bulge(p); }
  void main() {
    float h = uOpen.z, what = bit.w; vec3 w; vI = vec3(h, bit.y, what); vN = vec3(0.0, 1.0, 0.0);
    if (what < 0.5) {
      int r = int(bit.x + 0.5); vec4 A = texelFetch(uRows, ivec2(0, r), 0), B = texelFetch(uRows, ivec2(1, r), 0), C = texelFetch(uRows, ivec2(2, r), 0); float T = uRunning > 0.0 ? clamp(uOpen.x * 2.2 - clamp((A.x + 20.0) / 85.0, 0.0, 1.0) * 1.2, 0.0, 1.0) : uOpen.x;
      float u = sm((T - C.x) / 0.45), rise = sm(T * 3.0) * (1.0 - u) * exp(-pow(C.y / 9.0, 2.0)) * (T < 1.0 ? 1.0 : 0.0), ty = B.w * u, tx = B.y * u, tz = B.z * u + rise * 0.12 * (A.y < 0.0 ? -1.0 : 1.0), bob = u * 0.05 * sin(uTime * (0.9 + C.w) + C.w * 40.0);
      tx += u * 0.02 * sin(uTime * (0.7 + 0.5 * C.w) + C.w * 17.0); vec3 q = position; float apart = max(sm((T - C.x) * 7.0), 0.12 * sm(T * 9.0)); if (bit.z < 0.5) q.xz *= 1.0 - 0.02 * apart + (1.0 - apart) * (bit.y > 0.97 ? 1.7 : bit.y > 0.75 ? 0.5 : 0.0) * min(0.28, 0.16 / C.z + 0.02); /* its broken edge only shows once it comes away */ q.y = q.y * h - h + uOpen.w;
      q.xz = vec2(q.x * cos(ty) - q.z * sin(ty), q.x * sin(ty) + q.z * cos(ty)); q.yz = vec2(q.y * cos(tz) + q.z * sin(tz), q.z * cos(tz) - q.y * sin(tz)); q.xy = vec2(q.x * cos(tx) - q.y * sin(tx), q.x * sin(tx) + q.y * cos(tx));
      vec2 l = mix(A.xy, A.zw, u) + q.xz, was = world(A.xy); w.xz = world(l); w.y = q.y + B.x * u + rise * 1.1 + bob + (bit.z < 0.5 ? (1.0 - u) * max(0.0, topOf(was) + 0.14 - uOpen.w) * smoothstep(0.0, 0.8, bit.y) : 0.0);
      if (bit.z > 0.5) { float s = sm(T * 3.0 - 1.0); w = mix(vec3(was.x, -1.0 - h, was.y), w, s); }
    } else if (what < 1.5) { w.xz = world(position.xz); w.y = position.y + step(0.98, bit.y) * (topOf(w.xz) + 0.14) ; if (bit.y > 0.7 && bit.y < 0.9) w.y = min(w.y + 0.1, topOf(w.xz)); }
    else { float gone = what < 2.5 ? step(0.02, uOpen.x) : 0.0, grow = smoothstep(bit.z, bit.z + 0.12, what < 2.5 ? uOpen.y : max(uOpen.y * 0.75, uOpen.x)) * (1.0 - gone); vI.x = grow; w.xz = world(position.xz); w.y = position.y + topOf(w.xz) + 0.14 - (1.0 - grow) * 9.0; }
    vW = w; vec4 mv = viewMatrix * vec4(w, 1.0); if (what > 1.5) mv.xyz *= 0.9985; gl_Position = projectionMatrix * mv;
  }`;

// Slabs that were pressed up lie strewn over the ridges, and below them under the keels. aBlock: where, how large, and a number for its shape
const BLOCKS = /* glsl */ `attribute vec4 aBlock; varying vec3 vW, vN; varying vec3 vI; uniform float uUnder; ${HEIGHTS}
  float roll(float k) { return fract(sin(aBlock.w * 91.7 + k * 12.9898) * 43758.5453); }
  void main() {
    vec2 p = aBlock.xy; float k = iceNear(p); vec3 i = iceOf(p, k); float S = aBlock.z * smoothstep(0.1, 0.9, k) * (uUnder > 0.5 ? 1.7 : 1.0), a = position.x * 1.0472 + roll(9.0) * 6.28; if (i.z < 2.0) S = 0.0;
    float out_ = position.z * (0.55 + 0.75 * roll(position.x)), thick = 0.16 + 0.22 * roll(20.0); vec3 q = vec3(cos(a) * out_, (position.y - 0.5) * thick + (roll(position.x + 30.0) - 0.5) * 0.05, sin(a) * out_ * (0.6 + 0.4 * roll(21.0))) * S;
    float tx = (roll(22.0) - 0.5) * 1.5, tz = (roll(23.0) - 0.5) * 1.5; q.yz = vec2(q.y * cos(tz) + q.z * sin(tz), q.z * cos(tz) - q.y * sin(tz)); q.xy = vec2(q.x * cos(tx) - q.y * sin(tx), q.x * sin(tx) + q.y * cos(tx));
    vI = vec3(1.0, position.y, -1.0); vN = vec3(0.0, 1.0, 0.0); vW = vec3(p.x, uUnder > 0.5 ? -i.x + 0.25 * S : i.y + 0.10 + S * 0.06, p.y) + q; gl_Position = S > 0.0 ? projectionMatrix * viewMatrix * vec4(vW, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  }`, STREWN = 160;
function slab() { const g = new THREE.InstancedBufferGeometry(), pos = [], idx = [], rings = [[1, 0.86], [0.8, 1], [0.15, 0.97], [0, 0.8]]; for (const [y, r] of rings) for (let i = 0; i < 6; i++) pos.push(i, y, r); for (let k = 0; k < 3; k++) for (let i = 0; i < 6; i++) { const j = (i + 1) % 6, a = k * 6; idx.push(a + i, a + j, a + 6 + i, a + j, a + 6 + j, a + 6 + i); } for (let i = 1; i < 5; i++) idx.push(0, i + 1, i, 18, 18 + i, 19 + i); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.setAttribute('aBlock', new THREE.InstancedBufferAttribute(new Float32Array(WIDE * WIDE * STREWN * 4), 4)); g.instanceCount = WIDE * WIDE * STREWN; return g; }

const grid = (n) => { const g = new THREE.InstancedBufferGeometry(), pos = new Float32Array((n + 1) ** 2 * 3), idx = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const k = j * (n + 1) + i; pos[k * 3] = i; pos[k * 3 + 2] = j; if (i < n && j < n) idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2); } g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.instanceCount = 0; return g; };
const material = (vertexShader, more, defines = {}) => { const m = new THREE.ShaderMaterial({ vertexShader, fragmentShader: LOOK, side: THREE.DoubleSide, fog: false, defines }); m.uniforms = { ...shared, ...U, ...more }; return m; };

export function createIce(stage) {
  const { scene, terrain } = stage, group = new THREE.Group(), cover = material(COVER), box = new THREE.Box3(), frustum = new THREE.Frustum(), look = new THREE.Matrix4();
  const nets = STEPS.map((cell) => { const geo = grid(TILE / cell), m = new THREE.Mesh(geo, cover); geo.setAttribute('aTile', new THREE.InstancedBufferAttribute(new Float32Array(4 * 16), 4).setUsage(THREE.DynamicDrawUsage)); m.frustumCulled = false; m.receiveShadow = m.castShadow = false; group.add(m); return m; });
  // The few openings that are seen in every piece. Their room is set aside once, and used again
  const slots = Array.from({ length: SLOTS }, () => {
    const to = { pos: new Float32Array(MOST.points * 3), bit: new Float32Array(MOST.points * 4), index: new Uint32Array(MOST.corners), rows: new Float32Array(MOST.pieces * ROW) }, geo = new THREE.BufferGeometry(), rows = new THREE.DataTexture(to.rows, ROW / 4, MOST.pieces, THREE.RGBAFormat, THREE.FloatType); rows.needsUpdate = true;
    geo.setAttribute('position', new THREE.BufferAttribute(to.pos, 3)); geo.setAttribute('bit', new THREE.BufferAttribute(to.bit, 4)); geo.setIndex(new THREE.BufferAttribute(to.index, 1)); geo.setDrawRange(0, 0);
    const own = { uOpen: { value: new THREE.Vector4() }, uHere: { value: new THREE.Vector4() }, uRunning: { value: 0 }, uRows: { value: rows } }, mesh = new THREE.Mesh(geo, material(BROKEN, own, { PIECE: 1 })); mesh.frustumCulled = false; mesh.visible = false; group.add(mesh); return { to, geo, rows, own, mesh, of: 0, work: null };
  });
  const strewn = new THREE.Mesh(slab(), material(BLOCKS, {}, { PIECE: 1 })); strewn.frustumCulled = false; group.add(strewn);
  scene.add(group);

  let ice = null, shape = null, n = 0, map = null, near = null, across = 0, lowest = [], have = new Array(WIDE * WIDE).fill(null), tasks = [], sheets = new Map(), known = '', dim = 0, lid = 0, roof = 0, fresh = true; // sheets: what this page knows of each opening
  const o = {}, key = (a, b) => ((b % WIDE) + WIDE) % WIDE * WIDE + ((a % WIDE) + WIDE) % WIDE;

  function remake() {
    ice = terrain.ice; group.visible = !!ice; sheets = new Map(); known = ''; tasks = []; have.fill(null); U.uIceEye.value.z = 0; dim = 0; fresh = true; shared.uStillMap.value.dispose(); shared.uStillMap.value = keepStill(ice); for (const s of slots) { s.of = 0; s.work = null; s.mesh.visible = false; } if (!ice) return;
    n = ice.n; shape = iceShape(ice.spec, ice.half); map = new Uint16Array(n * n * 2); for (let i = 0; i < n * n; i++) { map[i * 2] = toHalfFloat(ice.draft[i]); map[i * 2 + 1] = toHalfFloat(ice.top[i]); }
    U.uIceMap.value.dispose(); U.uIceMap.value = texture(map, n, THREE.RGFormat, THREE.HalfFloatType, THREE.ClampToEdgeWrapping); U.uIceSize.value.set(ice.half, n, 0, 0);
    near ??= new Uint16Array(SIDE * SIDE * 4); if (U.uIceNear.value.image.width === 1) { U.uIceNear.value.dispose(); U.uIceNear.value = texture(near, SIDE, THREE.RGBAFormat, THREE.HalfFloatType, THREE.RepeatWrapping); }
    across = Math.round((2 * ice.half) / TILE); lowest = new Float32Array(across * across); // how deep the ice hangs in each square, 0 where there is none
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const d = ice.draft[b * n + a]; if (d > 0) { const i = Math.min(across - 1, Math.floor((a * CELL) / TILE)), j = Math.min(across - 1, Math.floor((b * CELL) / TILE)); for (const [p, q] of [[i, j], [Math.max(0, Math.ceil((a * CELL) / TILE) - 1), Math.max(0, Math.ceil((b * CELL) / TILE) - 1)]]) lowest[q * across + p] = Math.max(lowest[q * across + p], d); } }
  }

  // How far a place is from the edge of an opening
  function edgeOf(s, x, z) { const { q } = s, dx = x - q.x, dz = z - q.z, sin = Math.sin(q.h), cos = Math.cos(q.h), a = dx * sin - dz * cos, b = dx * cos + dz * sin; if (s.out) return fromEdge(s.out, a, b); return Math.hypot(Math.max(0, Math.abs(a) - (q.l - q.w) / 2), b) - q.w / 2 * (1 + 0.35 * Math.sin(a / 19 + q.s) + 0.2 * Math.sin(a / 7.3 + q.s * 2)); }
  const span = (s) => s.q.l / 2 + 14, open = (s) => s.at >= CRACKED;

  // Into the picture of the surroundings: one square, or only the openings in it
  function square(a, b) {
    const X = a * TILE - ice.half, Z = b * TILE - ice.half, from = (v) => ((Math.round(v / FINE) % SIDE) + SIDE) % SIDE, I = from(X), J = from(Z); // the same place in the picture for every fourth square
    return { id: key(a, b), X, Z, put: (i, j) => (((J + j) % SIDE) * SIDE + ((I + i) % SIDE)) * 4 };
  }
  function* draw(a, b) {
    const t = square(a, b), d = new Float32Array(N * N * 2); for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) { const x = t.X + i * FINE, z = t.Z + j * FINE; shape.at(x, z, o); d[(j * N + i) * 2] = o.d; d[(j * N + i) * 2 + 1] = o.t + (o.d > 1 && o.d < 20 ? 1.3 * ease(0.50, 0.66, ridged(x / 150, z / 150, 71, 2)) * ease(0.3, 0.75, noise2(x / 130, z / 130, 72) * 0.5 + 0.5) : 0); } if (j % 8 === 7) yield; } // with low ridges, for the eye only
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = t.put(i, j), e = (j * N + i) * 2; near[k] = toHalfFloat(d[e]); near[k + 1] = toHalfFloat(d[e + 1]); }
    yield; // slabs, where it has been pressed up
    const S = strewn.geometry.attributes.aBlock, from = t.id * STREWN; let got = 0; for (let i = 0; i < 2600 && got < STREWN; i++) { const u = hash(a * 131 + i, b * 77, 3), v = hash(a * 57, b * 191 + i, 4), I = Math.floor(u * N), J = Math.floor(v * N), e = (J * N + I) * 2, much = d[e + 1] - 0.13 * Math.min(d[e], 4) - 0.2; if (d[e] > 27 || much <= hash(i, a + b * 9, 5) * 1.7) continue; S.setXYZW(from + got++, t.X + u * TILE, t.Z + v * TILE, (0.7 + 3.2 * hash(i, a - b * 5, 6) ** 2.4) * Math.min(1, 0.45 + much * 0.35), hash(i, a * 3 + b, 7)); }
    for (; got < STREWN; got++) S.setXYZW(from + got, 0, 0, 0, 0); S.addUpdateRange(from * 4, STREWN * 4); S.needsUpdate = true;
    have[t.id] = { a, b }; burn(a, b); U.uIceNear.value.needsUpdate = true;
  }
  function burn(a, b) {
    const t = square(a, b), list = [...sheets.values()].filter((s) => open(s) && Math.abs(s.q.x - t.X - TILE / 2) < TILE / 2 + span(s) && Math.abs(s.q.z - t.Z - TILE / 2) < TILE / 2 + span(s)), far = toHalfFloat(20);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = t.X + i * FINE, z = t.Z + j * FINE; let e = 20; for (const s of list) if (Math.abs(x - s.q.x) < span(s) && Math.abs(z - s.q.z) < span(s)) e = Math.min(e, edgeOf(s, x, z)); near[t.put(i, j) + 2] = e >= 20 ? far : toHalfFloat(Math.max(-20, e)); }
  }
  // And into that of the whole map
  let burnt = [];
  function burnMap() {
    for (const k of burnt) { map[k * 2] = toHalfFloat(ice.draft[k]); map[k * 2 + 1] = toHalfFloat(ice.top[k]); } burnt = [];
    for (const s of sheets.values()) if (open(s)) { const R = span(s), at = (v) => clamp(Math.round((v + ice.half) / CELL), 0, n - 1); for (let j = at(s.q.z - R); j <= at(s.q.z + R); j++) for (let i = at(s.q.x - R); i <= at(s.q.x + R); i++) if (edgeOf(s, i * CELL - ice.half, j * CELL - ice.half) < 2) { const k = j * n + i; map[k * 2] = map[k * 2 + 1] = 0; burnt.push(k); } }
    U.uIceMap.value.needsUpdate = true;
  }

  // The openings as the host tells them. What is new near by breaks in front of our eyes, all else is simply there
  function openings(list, c, dt) {
    const first = fresh; fresh = false; const seen = new Set();
    for (const q of list) {
      seen.add(q.i); let s = sheets.get(q.i); const away = Math.hypot(q.x - c.x, q.z - c.z);
      if (!s) { const round = q.k === 1, big = Math.max(q.l, q.w) / 2; s = { q, at: first || away > 700 ? q.p : Math.min(q.p, q.p >= 1 ? CRACKED : q.p), round, out: q.k === LEAD || (round && big > 60) ? null : outline(q.s, q.t, round ? big * 0.7 : 52, round ? big * 0.7 : 6).out }; sheets.set(q.i, s); }
      s.q = q; s.away = away; const gap = q.p - s.at; if (gap < 0) s.at = q.p; else s.at = Math.min(q.p, s.at + dt * (q.k === TRACK ? 0.16 : s.round ? 0.9 : Math.max(0.25, gap * 4)));
    }
    for (const k of sheets.keys()) if (!seen.has(k)) sheets.delete(k);
    const now = [...sheets.values()].filter(open).map((s) => s.q.i).join(); if (now !== known) { known = now; ice.set(list); burnMap(); for (const t of have) if (t) burn(t.a, t.b); U.uIceNear.value.needsUpdate = true; }
  }
  function inPieces(budget) {
    const list = [...sheets.values()].filter((s) => s.out && s.away < 420).sort((a, b) => a.away - b.away).slice(0, SLOTS); let most = null;
    for (const s of slots) { if (s.of && !list.some((q) => q.q.i === s.of)) { s.of = 0; s.work = null; s.mesh.visible = false; } }
    for (const q of list) if (!slots.some((s) => s.of === q.q.i)) { const s = slots.find((k) => !k.of); if (!s) break; const big = Math.max(q.q.l, q.q.w) / 2; s.of = q.q.i; s.mesh.visible = false; s.work = pieces({ seed: q.q.s, h: q.q.t, A: q.round ? big * 0.7 : 52, B: q.round ? big * 0.7 : 6, round: q.round }, s.to); }
    for (const s of slots) {
      if (!s.of) continue; const q = sheets.get(s.of);
      while (s.work && performance.now() < budget) { const r = s.work.next(); if (!r.done) continue; s.work = null; for (const a of [s.geo.attributes.position, s.geo.attributes.bit, s.geo.index]) { a.clearUpdateRanges(); a.needsUpdate = true; } s.geo.attributes.position.addUpdateRange(0, r.value.points * 3); s.geo.attributes.bit.addUpdateRange(0, r.value.points * 4); s.geo.index.addUpdateRange(0, r.value.corners); s.rows.needsUpdate = true; s.geo.setDrawRange(0, r.value.corners); s.mesh.visible = true; }
      const T = clamp((q.at - CRACKED) / (1 - CRACKED), 0, 1), h = q.q.t; s.own.uOpen.value.set(T, clamp(q.at / CRACKED, 0, 1), h, 0.11 * h); s.own.uHere.value.set(q.q.x, q.q.z, Math.sin(q.q.h), Math.cos(q.q.h)); s.own.uRunning.value = q.q.k === TRACK ? 1 : 0;
      if (!q.round && T < 1 && (!most || q.away < most.away)) most = q;
    }
    const B = U.uBulge.value; if (most) { const { q } = most, sin = Math.sin(q.h), cos = Math.cos(q.h); B.set(q.x, q.z, q.k === TRACK ? 0 : 0.75 * ease(0, CRACKED, most.at) * (1 - ease(CRACKED, 0.5, most.at)), 0); U.uBulgeWay.value.set(sin, -cos, cos, sin); } else B.z = 0;
  }

  // Which squares are drawn, and how closely
  function lay(camera, under) {
    camera.updateMatrixWorld(); look.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(look); const c = camera.position, lists = STEPS.map(() => []), reach = under ? shared.uSee.value * 2.6 : 1e9;
    for (let b = -FAR; b < across + FAR; b++) for (let a = -FAR; a < across + FAR; a++) {
      const deep = lowest[clamp(b, 0, across - 1) * across + clamp(a, 0, across - 1)]; if (!deep) continue; const X = a * TILE - ice.half, Z = b * TILE - ice.half, dx = Math.max(X - c.x, 0, c.x - X - TILE), dz = Math.max(Z - c.z, 0, c.z - Z - TILE), d = Math.hypot(dx, dz, c.y); if (d > reach) continue;
      box.min.set(X, under ? -deep - 2 : -1, Z); box.max.set(X + TILE, under ? 1 : Math.max(4, deep * 0.5), Z + TILE); if (!frustum.intersectsBox(box)) continue; let k = 0; while (d > REACH[k] * 0.96) k++; lists[k].push(X, Z, STEPS[k], REACH[k]);
    }
    lists.forEach((l, k) => { const g = nets[k].geometry; let t = g.attributes.aTile; if (t.array.length < l.length) { g.dispose(); t = new THREE.InstancedBufferAttribute(new Float32Array(l.length * 2), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aTile', t); } t.array.set(l); t.needsUpdate = true; g.instanceCount = l.length / 4; nets[k].visible = l.length > 0; });
  }
  // The surroundings, worked out a little in every frame. Where the camera has jumped to, the coarse picture stands in until they are there
  function around(c, dt, budget) {
    const g = (v) => Math.floor((v + ice.half) / TILE - 0.5) - 1, a0 = g(c.x), b0 = g(c.z), E = U.uIceEye.value; let whole = true;
    for (let b = b0; b < b0 + WIDE; b++) for (let a = a0; a < a0 + WIDE; a++) { const t = have[key(a, b)]; if (t?.a === a && t.b === b) continue; const X = a * TILE - ice.half, Z = b * TILE - ice.half; if (Math.abs(X + TILE / 2 - c.x) < TILE / 2 + 228 && Math.abs(Z + TILE / 2 - c.z) < TILE / 2 + 228) whole = false; if (!tasks.some((w) => w.a === a && w.b === b)) tasks.push({ a, b, go: draw(a, b) }); }
    tasks = tasks.filter((t) => t.a >= a0 && t.a < a0 + WIDE && t.b >= b0 && t.b < b0 + WIDE); while (tasks.length && performance.now() < budget) if (tasks[0].go.next().done) tasks.shift();
    E.x = c.x; E.y = c.z; E.z = whole ? Math.min(1, E.z + dt * 1.6) : 0;
  }

  return {
    remake, group, U, samples: () => group.children,
    update(dt, camera, list) {
      if (!ice) return; const c = camera.position, budget = performance.now() + 1.6; openings(list ?? [], c, dt); inPieces(budget); around(c, dt, budget);
      const cover = ice.packAt(c.x, c.z) * 0.6 + 0.4 * (1 - Math.exp(-ice.draftAt(c.x, c.z))); dim += ((ice.packAt(c.x, c.z) > 0.02 ? cover : 0) - dim) * (1 - Math.exp(-dt * 1.2));
    },
    lay: (camera, under) => { if (ice) lay(camera, under); },
    // How much of the daylight the ice over the camera keeps out
    get dim() { return ice ? 1 - 0.42 * dim : 1; },
    get sky() { return ice ? 1 - 0.95 * dim : 1; }, // and how much of the sun's own beams gets by
    // Keeps the camera clear of the ice. `want`: how high above (or below) the sea it would be
    keep(c, want, dt) {
      if (!ice) return want; let d = 0, t = 0; for (const [x, z] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]]) { d = Math.max(d, ice.draftAt(c.x + x, c.z + z)); t = Math.max(t, ice.topAt(c.x + x, c.z + z)); }
      const k = (now, to) => now + (to - now) * (1 - Math.exp(-dt * (to > now ? 6 : 1.5))); lid = k(lid, d > 0.1 ? d + 1.5 : 0); roof = k(roof, t > 0.1 ? t + 1.2 : 0); return want < 0 ? Math.min(want, -lid) : Math.max(want, roof + 1.2);
    },
  };
}
