// The orbital ship shot down by a nuke: the flash high in the sky, the hull torn open and burning, a wing that breaks away, falls into the sea and stays on the bottom, and the long
// fall with glowing air wrapped round the wreck and a trail of smoke behind it. All of it follows from the seconds since the hit, so every player sees
// the same, and nothing is made during a match. The crash itself is the blast in orbitalblast.js, at a smaller size.
import * as THREE from 'three';
import { shared } from './water.js';
import { billows, soft } from './nuclear.js';
import { SHIP, HURT, plain, createHull, createLamps, hullShape } from './orbitalship.js';
import { FALL, wreckAt, wingFall, WING } from './orbitalfall.js';

const PUFFS = 215, MAIN = 150, EDGE = 150, STEAM = 26, SKIRT = 44, DROPS = 72, SPRAY = 290 + DROPS, /* the last DROPS are the splashes of the pieces of the hull. Puffs behind the ship, the rest are the wing's */ TONGUES = 64, FLUNG = 24, SPARKS = 90 + FLUNG, LUMPS = 12; // sparks: the last FLUNG are pieces of the hull thrown out when it blows up, and the first LUMPS of those are solid
let seed = 77; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), side = () => rnd() * 2 - 1;
const quads = (n, attrs) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const [k, size, data] of attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(data, size)); g.instanceCount = n; return g; };
const add = { transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending };
const CLEAR = 'uniform float uUnder;';

// Normals averaged over every face that shares a corner, so that the glowing air stays in one piece when it is drawn out behind the hull
function smooth(g) {
  const p = g.attributes.position, n = g.attributes.normal, sum = new Map(), out = new Float32Array(p.count * 3), key = (i) => `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i), s = sum.get(k) ?? [0, 0, 0]; s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i); sum.set(k, s); }
  for (let i = 0; i < p.count; i++) { const s = sum.get(key(i)), l = Math.hypot(...s) || 1; out.set([s[0] / l, s[1] / l, s[2] / l], i * 3); }
  g.setAttribute('even', new THREE.BufferAttribute(out, 3));
}

export function createWreck(scene, terrain) {
  const all = [], put = (o, order) => { o.renderOrder = order; o.frustumCulled = false; o.visible = false; scene.add(o); all.push(o); return o; };
  const base = { uNoise: shared.uNoise, uLumps: { value: billows() }, uTime: shared.uTime, uUnder: shared.uUnder }, hull = hullShape(); smooth(hull);
  const now = { value: 0 }, flow = { value: new THREE.Vector4(0, -1, 0, 0) }, tone = { value: new THREE.Color() };

  // ---- the two pieces: hull, the air that glows round it, and its fires
  const FIRES = { 1: [[-1.5, 0.05, 0.45, 1.0], [-2.3, 0.0, 0.7, 0.9], [0.7, 0.05, -0.95, 0.8], [1.3, 0.12, 0.9, 0.6], [3.55, 0.1, 0.6, 0.55], [6.0, 0.05, 0.45, 0.35], [8.2, -0.1, 0.6, 0.35]], [-1]: [[-3.0, 0.0, 0.7, 0.9], [-4.4, 0.0, 0.6, 0.6], [-6.4, -0.1, 0.45, 0.4], [-8.2, -0.1, 0.6, 0.3]] };
  const piece = (which) => {
    const own = plain(), g = new THREE.Group(), move = new THREE.Group(); own.uHurt.value.z = which; if (which < 0) move.position.set(5.2, 0, -0.62); g.add(move); g.scale.setScalar(SHIP.scale); g.matrixAutoUpdate = true;
    const body = createHull(own); move.add(body); if (which > 0) move.add(createLamps(own));
    // The shape of the hull again. Whatever faces away from the wind is drawn out into the wake, so the glow takes the outline of the wreck
    const skin = new THREE.Mesh(hull, new THREE.ShaderMaterial({ ...add, uniforms: { ...own, ...base },
      vertexShader: /* glsl */ `attribute vec3 even; varying vec3 vP, vW; varying float vB, vF, vL; uniform vec4 uFlow, uHurt; uniform float uTime; uniform sampler2D uNoise;
        void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.0); float s = length(modelMatrix[0].xyz); vec3 n = normalize(mat3(modelMatrix) * even); float d = dot(n, uFlow.xyz);
          vB = smoothstep(0.15, -0.55, d); vF = max(d, 0.0); float a = texture2D(uNoise, vec2(position.x * 0.23 + 0.1, position.z * 0.31 + uTime * 0.55)).r, b = texture2D(uNoise, vec2(position.x * 0.9, position.z * 0.7 + uTime * 1.7)).g; vL = a;
          w.xyz += n * s * 0.045 - uFlow.xyz * s * vB * uFlow.w * (0.5 + 3.4 * a * a * 1.6 + 0.9 * b); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `varying vec3 vP, vW; varying float vB, vF, vL; uniform float uShow, uTime; uniform sampler2D uNoise; ${CLEAR} ${HURT}
        void main() { if (uUnder > 0.5 || uFlow.w < 0.01 || away(vP) || wound(vP) < 1.0) discard; float n = texture2D(uNoise, vec2(vP.x * 0.8 + vP.z * 0.5, vB * 0.5 + uTime * 1.3)).r, streak = smoothstep(0.32, 0.72, n + 0.12);
          streak *= smoothstep(0.30, 0.62, texture2D(uNoise, vec2(dot(vW.xz, vec2(0.0031, 0.0023)), 0.3 + uTime * 0.4)).r + 0.1); float k = pow(1.0 - vB, 1.6) * (0.06 + 0.30 * streak + 1.0 * vF) * (0.45 + 0.55 * smoothstep(300.0, 2200.0, distance(vW, cameraPosition))) + 0.55 * vB * (1.0 - vB) * streak; vec3 c = mix(vec3(1.0, 0.62, 0.26), vec3(0.92, 0.20, 0.07), smoothstep(0.0, 0.6, vB)); c = mix(c, vec3(0.62, 0.22, 0.50), smoothstep(0.55, 1.0, vB) * 0.7);
          gl_FragColor = vec4(c * k * uFlow.w * 0.34 * uShow * smoothstep(0.0, 30.0, vW.y), 1.0); }` }));
    skin.renderOrder = 8.27; skin.frustumCulled = false; move.add(skin);
    // Tongues of fire, blown back along the wake
    const src = FIRES[which], at = new Float32Array(TONGUES * 4), odd = new Float32Array(TONGUES * 4); for (let i = 0; i < TONGUES; i++) { const [x, y, z, k] = src[Math.min(src.length - 1, Math.floor(rnd() ** 1.35 * src.length))]; at.set([x + side() * 0.42 * k, y + side() * 0.12, z + side() * 0.32 * k, k * (0.6 + 0.6 * rnd())], i * 4); odd.set([rnd(), rnd(), side(), side()], i * 4); }
    const fire = new THREE.Mesh(quads(TONGUES, [['at', 4, at], ['odd', 4, odd]]), new THREE.ShaderMaterial({ ...add, uniforms: { ...own, ...base },
      vertexShader: /* glsl */ `attribute vec4 at, odd; varying vec2 vQ; varying float vA, vO; varying vec3 vW; uniform vec4 uFlow, uHurt; uniform float uTime;
        void main() { vQ = position.xy; vO = odd.x; float s = length(modelMatrix[0].xyz), a = fract(uTime * (0.55 + 0.5 * odd.y) + odd.x); vA = a; vec3 o = (modelMatrix * vec4(at.xyz, 1.0)).xyz, back = normalize(mix(vec3(0.15, 1.0, 0.1), -uFlow.xyz, min(1.0, 0.35 + uFlow.w))), v = normalize(o - cameraPosition), r = normalize(cross(back, v) + 1e-4);
          float on = smoothstep(0.0, 0.8, uHurt.y - odd.y * 0.7) * (1.0 - smoothstep(0.55, 1.0, uHurt.w)), wide = s * at.w * (0.24 + 0.46 * a) * on, tall = wide * (1.25 + 1.5 * uFlow.w); vec3 u = normalize(cross(v, r)); if (dot(u, back) < 0.0) u = -u;
          vec3 w = o + back * s * a * at.w * (0.7 + 2.0 * uFlow.w) + (r * odd.z + u * odd.w) * s * 0.10 * a + r * position.x * wide + mix(u, back, 0.7) * position.y * tall; vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying float vA, vO; varying vec3 vW; uniform float uTime; uniform sampler3D uLumps; ${CLEAR}
        void main() { if (uUnder > 0.5) discard; float r = length(vQ); if (r > 1.0) discard; float n = texture(uLumps, vec3(vQ * vec2(0.55, 0.32) + vec2(vO * 7.0, -uTime * 0.35), vO * 3.0 + vA * 0.3)).r, m = texture(uLumps, vec3(vQ * vec2(1.4, 0.8) + vec2(vO * 3.0, -uTime * 0.8), vO)).r, k = smoothstep(0.0, 0.55, (1.0 - r) * 1.15 - (0.95 - n) * 1.1 - (0.8 - m) * 0.45 - vA * 0.12) * smoothstep(0.0, 0.10, vA) * (1.0 - vA) * smoothstep(-5.0, 25.0, vW.y);
          vec3 c = mix(vec3(1.0, 0.80, 0.42), mix(vec3(1.0, 0.42, 0.09), vec3(0.62, 0.10, 0.02), smoothstep(0.35, 0.9, vA)), smoothstep(0.0, 0.35, vA + 0.3 * (1.0 - k))); gl_FragColor = vec4(c * k * 0.85, 1.0); }` }));
    fire.renderOrder = 8.30; fire.frustumCulled = false; move.add(fire); g.visible = false; scene.add(g); all.push(g); return { g, own, move: { fire } };
  };
  const ship = piece(1), wing = piece(-1);

  // ---- smoke: puffs left hanging along the way it came. Worked out once when it is hit
  const spot = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4), odd = new Float32Array(PUFFS * 4); for (let i = 0; i < PUFFS; i++) odd.set([rnd(), rnd(), side(), side()], i * 4);
  const cloud = quads(PUFFS, [['odd', 4, odd]]); cloud.setAttribute('spot', spot); // where, and the second it was left
  const smoke = put(new THREE.Mesh(cloud, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { ...base, uNow: now, uTone: tone, uFog: shared.uFog, uSun: shared.uSun, uFade: { value: 1 } },
    vertexShader: /* glsl */ `attribute vec4 spot, odd; varying vec2 vQ; varying float vA, vO; varying vec3 vR, vU, vE; uniform float uNow;
      void main() { vQ = position.xy; vO = odd.x; float a = uNow - spot.w; vA = a; vec3 o = spot.xyz + vec3(odd.z, odd.y, odd.w) * (10.0 + 7.0 * a) + vec3(2.5, 3.0, 1.0) * a; float s = a < 0.0 ? 0.0 : (54.0 + 58.0 * odd.y) * (1.0 + 1.9 * (1.0 - exp(-a / 5.0))) * smoothstep(0.0, 0.35, a);
        vec3 v = normalize(o - cameraPosition), r = normalize(cross(v, vec3(0.0, 1.0, 0.02))), u = cross(r, v); vR = r; vU = u; vE = -v; gl_Position = projectionMatrix * viewMatrix * vec4(o + (r * position.x + u * position.y) * s, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec2 vQ; varying float vA, vO; varying vec3 vR, vU, vE; uniform sampler3D uLumps; uniform vec3 uTone, uFog, uSun; uniform float uFade; ${CLEAR}
      void main() { if (uUnder > 0.5 || vA < 0.0) discard; float r = length(vQ); if (r > 1.0) discard; vec3 q = vec3(vQ * 0.42 + vO * 5.0, vO * 3.0 + vA * 0.012); float a = texture(uLumps, q).r, b = texture(uLumps, q * 2.6 + 0.2).r, n = a * 0.62 + b * 0.38;
        float thick = smoothstep(0.0, 0.42, 1.0 - r - (0.86 - n) * 1.05), age = vA / 17.0, o = thick * exp(-pow(abs(age), 2.0) * 1.5) * 0.80 * uFade; if (o < 0.006) discard;
        vec3 N = normalize(vR * vQ.x + vU * vQ.y + vE * (sqrt(max(1.0 - r * r, 0.0)) + 0.2) + (n - 0.6) * 0.8); vec3 c = uTone * (0.45 + 0.35 * N.y + 0.75 * max(dot(N, uSun), 0.0)) * (0.45 + 0.75 * n) * mix(0.55, 1.15, smoothstep(0.0, 8.0, vA)); // black at first, then thinner and paler
        float glow = exp(-vA * 1.15); c += mix(vec3(0.85, 0.16, 0.02), vec3(1.0, 0.62, 0.22), glow * n) * glow * smoothstep(0.35, 0.85, 1.15 - n * 0.5 + glow * 0.3) * 1.15; gl_FragColor = vec4(c, o); }` })), 8.26);

  // ---- the wing meeting the sea: water thrown up from both its edges, each part at the moment that part goes in, foam pushed out low over the sea, steam off the hot end. And silt wherever it comes down on the floor
  const mark = new THREE.InstancedBufferAttribute(new Float32Array(SPRAY * 4), 4), toss = new THREE.InstancedBufferAttribute(new Float32Array(SPRAY * 4), 4), luck = Float32Array.from({ length: SPRAY * 4 }, rnd), uInto = { value: -1 }; let siltFrom = 1e9, siltTo = 0;
  const spray = put(new THREE.Mesh(quads(SPRAY, [['luck', 4, luck]]), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { ...base, uInto, uTone: tone, uSun: shared.uSun, uFogDensity: shared.uFogDensity },
    vertexShader: /* glsl */ `attribute vec4 mark, toss, luck; varying vec2 vQ; varying float vK, vO, vS, vFar, vA; uniform float uInto;
      void main() { vQ = position.xy; vO = luck.z; vS = toss.w; float a = uInto - mark.w, k = toss.z, life = vS > 2.5 ? 9.0 + 4.0 * luck.w : vS > 1.5 ? 15.0 + 12.0 * luck.w : vS > 0.5 ? 7.0 : 3.6 + 4.6 * k * luck.y; vA = a; vK = step(0.0, a) * smoothstep(0.0, 0.2, a) * (1.0 - smoothstep(life * 0.4, life, a)); vec3 o = mark.xyz, d = vec3(toss.x, 0.0, toss.y); vec2 s;
        if (vS > 2.5) { o += d * (10.0 + 85.0 * k * (1.0 - exp(-a / 2.6))) + vec3(0.0, 5.0, 0.0); s = vec2(34.0 + 30.0 * (1.0 - exp(-a / 3.0)), 11.0 + 9.0 * k * exp(-a / 2.0)); }
        else if (vS > 1.5) { float g = 1.0 - exp(-a / 3.5); o += (d * (30.0 + 55.0 * luck.w) + vec3(0.0, 14.0 + 46.0 * luck.y * luck.y, 0.0)) * g * (0.5 + k); s = vec2(26.0 + 52.0 * g); }
        else if (vS > 0.5) { o += d * 12.0 + vec3(4.0 * a, 10.0 + 24.0 * a, 0.0); s = vec2(20.0 + 12.0 * a); }
        else { float up = k * (24.0 + 50.0 * luck.y); o += d * (4.0 + k * (12.0 + 26.0 * luck.w) * a) + vec3(0.0, up * 2.6 * (1.0 - exp(-a / 2.6)) - 4.9 * a * a * 0.8, 0.0); float w = 13.0 + 9.0 * a; s = vec2(w, w * (1.25 + 0.9 * k));
          float veil = smoothstep(1.2, 3.6, a), top = max(o.y + s.y, 0.0); s.y = mix(s.y, top * 0.54, veil); o.y = mix(o.y, top * 0.46, veil); /* on its way down it hangs as a veil that reaches the sea */ vK *= smoothstep(-30.0, 5.0, o.y) * (1.0 - 0.3 * veil); }
        vec3 v = normalize(o - cameraPosition), r = normalize(cross(v, vec3(0.0, 1.0, 0.02))), u = cross(r, v); vFar = distance(o, cameraPosition); gl_Position = projectionMatrix * viewMatrix * vec4(o + (r * position.x * s.x + u * position.y * s.y) * step(0.001, vK), 1.0); }`,
    fragmentShader: /* glsl */ `varying vec2 vQ; varying float vK, vO, vS, vFar, vA; uniform sampler3D uLumps; uniform vec3 uTone; uniform float uFogDensity; ${CLEAR}
      void main() { bool silt = vS > 1.5 && vS < 2.5, water = vS < 0.5 || vS > 2.5; if (silt != (uUnder > 0.5)) discard; float r = length(vQ); if (r > 1.0) discard; vec3 q = vec3(vQ * (water ? vec2(0.75, 0.34) : vec2(0.45)) + vO * 5.0, vO * 3.0 + vA * 0.02); float n = texture(uLumps, q).r * 0.6 + texture(uLumps, q * 2.9 + 0.2).r * 0.4, o = smoothstep(0.0, 0.5, 1.0 - r - (0.86 - n) * 1.1) * vK;
        vec3 c = silt ? vec3(0.030, 0.050, 0.050) * (0.5 + 0.8 * n) : uTone * (1.9 + 0.55 * vQ.y) * (0.45 + 0.75 * n) + vec3(0.62, 0.30, 0.11) * (0.25 + 0.75 * n) * exp(-vA * 0.6) * (water ? 0.55 : 0.5); o *= silt ? 0.55 * exp(-pow(vFar * uFogDensity * 0.55, 1.4)) : vS > 2.5 ? 0.50 : water ? 0.72 : 0.40; if (o < 0.005) discard; gl_FragColor = vec4(c, o); }` })), 8.29); spray.geometry.setAttribute('mark', mark); spray.geometry.setAttribute('toss', toss);
  // the wing's two edges at a place along it, in metres to the side of its middle line
  const edges = (d) => { const x = Math.min(8.6, 5.2 - d / SHIP.scale), k = (x - 0.62) / 7.98, front = 1.22 - 0.42 * k - 0.16 * k * k, back = x < 5.3 ? -1.16 + 1.76 * Math.max(0, (x - 0.72) / 4.58) ** 0.92 : front - 0.58 + 0.44 * k ** 0.7; return [(front - 0.62) * SHIP.scale, (back - 0.62) * SHIP.scale]; };
  const throwUp = () => { const f = rest, H = f.hits, down = []; for (let j = 0; j < WING.parts; j++) if (f.lands[j]) down.push(j); siltFrom = 1e9; siltTo = 0;
    for (let i = 0; i < SPRAY - DROPS; i++) { const l = (n) => luck[i * 4 + n], kind = i < EDGE ? 0 : i < EDGE + STEAM ? 1 : i < EDGE + STEAM + SKIRT ? 3 : 2;
      if (kind === 2) { if (!down.length) { mark.setXYZW(i, 0, 0, 0, 1e9); continue; } const j = down[i % down.length], h = f.lands[j], [fr, bk] = edges(WING.tip + (WING.torn - WING.tip) * j / (WING.parts - 1)), side_ = bk + (fr - bk) * l(0), d = h.d + 40 * (l(2) - 0.5), a = l(1) * 6.283, t = h.s + 1.6 * l(3); siltFrom = Math.min(siltFrom, t); siltTo = Math.max(siltTo, t + 27); mark.setXYZW(i, f.x + f.cx * d - f.cz * side_, f.ground(d) + 5, f.z + f.cz * d + f.cx * side_, t); toss.setXYZW(i, Math.cos(a), Math.sin(a), Math.min(1, 0.25 + h.v / 45), 2); continue; }
      const g = kind === 1 ? 0.55 + 0.45 * l(0) : kind === 3 ? ((i - EDGE - STEAM) >> 1) / (SKIRT / 2 - 1) : ((i >> 1) + l(0)) / (EDGE / 2), J = Math.min(0.9999, g) * (WING.parts - 1), j = Math.floor(J), m = J - j, A = H[j], B = H[j + 1] ?? A, t = A.s + (B.s - A.s) * m, d = A.d + (B.d - A.d) * m, v = A.v + (B.v - A.v) * m, [fr, bk] = edges(WING.tip + (WING.torn - WING.tip) * g), s = i % 2 ? 1 : -1, off = kind === 1 ? bk + (fr - bk) * l(1) : s > 0 ? fr : bk, lean = 0.35 * (l(0) - 0.75);
      mark.setXYZW(i, f.x + f.cx * d - f.cz * off, 0, f.z + f.cz * d + f.cx * off, t + (kind === 1 ? 0.6 + 6 * l(3) : 0.35 * l(3))); toss.setXYZW(i, -f.cz * s + f.cx * lean, f.cx * s + f.cz * lean, Math.min(1.35, v / 46) * (0.55 + 0.45 * Math.min(1, (fr - bk) / 60)), kind); }
    mark.needsUpdate = toss.needsUpdate = true; };

  // ---- pieces thrown off, each burning along its own arc
  const from = new THREE.InstancedBufferAttribute(new Float32Array(SPARKS * 4), 4), go = new Float32Array(SPARKS * 4), when = new Float32Array(SPARKS); for (let i = 0; i < SPARKS - FLUNG; i++) { when[i] = i < 34 ? 0.05 + 0.2 * rnd() : i < 54 ? FALL.snap + 0.3 * rnd() : FALL.snap + (FALL.time - 4 - FALL.snap) * rnd(); const q = new THREE.Vector3(side(), side() * 0.8 + 0.15, side()).normalize().multiplyScalar((i < 34 ? 330 : i < 54 ? 150 : 60) * (0.35 + rnd())); go.set([q.x, q.y, q.z, 0.6 + 1.5 * rnd() ** 2], i * 4); }
  for (let j = 0; j < FLUNG; j++) { const i = SPARKS - FLUNG + j, a = (j * 0.618 + 0.05 * rnd()) * 6.283, v = 230 + 210 * rnd(); when[i] = FALL.time + 0.02 + 0.2 * rnd(); go.set([Math.cos(a) * v, 105 + 95 * rnd(), Math.sin(a) * v, (6.93 + 2 * Math.floor(3 * rnd())) / 7.7], i * 4); } // out through the side of the fireball and down into the sea
  const bits = quads(SPARKS, [['go', 4, go]]); bits.setAttribute('from', from); const carry = new THREE.InstancedBufferAttribute(new Float32Array(SPARKS * 3), 3); bits.setAttribute('carry', carry);
  const sparks = put(new THREE.Mesh(bits, new THREE.ShaderMaterial({ ...add, uniforms: { ...base, uNow: now, uPx: shared.uScale },
    vertexShader: /* glsl */ `attribute vec4 from, go; attribute vec3 carry; varying vec2 vQ; varying float vK; uniform float uNow, uPx; vec3 way(float a) { float d = (1.0 - exp(-a * 0.35)) / 0.35; return from.xyz + (go.xyz + carry) * d + vec3(0.0, -9.0 * a * a, 0.0); }
      void main() { vQ = position.xy; float a = uNow - from.w, life = 3.5 + 5.0 * fract(go.w * 7.7); vK = a < 0.0 ? 0.0 : smoothstep(0.0, 0.1, a) * (1.0 - smoothstep(life * 0.5, life, a)); vec3 p = way(a), b = way(a - 0.12 - 0.34 * go.w), v = normalize(p - cameraPosition), t = p - b, r = normalize(cross(t, v) + 1e-4); float w = max(9.0 * go.w, distance(p, cameraPosition) / uPx * 1.5) * step(0.001, vK) * step(0.0, p.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(mix(b, p, position.y * 0.5 + 0.5) + r * position.x * w, 1.0); }`,
    fragmentShader: `varying vec2 vQ; varying float vK; ${CLEAR} void main() { if (uUnder > 0.5) discard; float y = vQ.y * 0.5 + 0.5, k = exp(-vQ.x * vQ.x * 5.0 / (0.15 + y)) * y * y * smoothstep(1.0, 0.94, y); gl_FragColor = vec4(mix(vec3(0.9, 0.22, 0.04), vec3(1.0, 0.82, 0.5), y * y) * k * vK * 1.3, 1.0); }` })), 8.31);

  // The largest pieces of the hull, torn plates that tumble at the head of their streaks. The same program as the hull
  const scrap = plain(), plates = [0, 1, 2].map(() => { const P = [], n = 7, rim = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283, r = 0.055 + 0.075 * rnd(); return [Math.cos(a) * r * 1.5, 0.02 * side(), Math.sin(a) * r]; }), h = 0.016 + 0.014 * rnd(), T = (a, b, c) => P.push(...a, ...b, ...c), hi = (p) => [p[0], p[1] + h, p[2]], lo = (p) => [p[0] * 0.9, p[1] - h, p[2] * 0.9];
    for (let i = 0; i < n; i++) { const a = rim[i], b = rim[(i + 1) % n]; T([0, h * 1.8, 0], hi(b), hi(a)); T([0, -h, 0], lo(a), lo(b)); T(hi(a), hi(b), lo(b)); T(hi(a), lo(b), lo(a)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); g.setAttribute('tone', new THREE.Float32BufferAttribute(new Array(P.length / 3).fill(0.9), 1)); return g; });
  const lumps = Array.from({ length: LUMPS }, (_, j) => { const o = put(createHull(scrap, plates[j % 3]), 8.06); o.scale.setScalar(SHIP.scale * (0.5 + 0.55 * rnd())); o.userData = { spin: new THREE.Vector3(side(), side(), side()).normalize(), fast: 2 + 4 * rnd(), ends: 0 }; return o; });
  const flung = (i, a, out) => { const d = (1 - Math.exp(-a * 0.35)) / 0.35; return out.set(from.getX(i) + go[i * 4] * d, from.getY(i) + go[i * 4 + 1] * d - 9 * a * a, from.getZ(i) + go[i * 4 + 2] * d); }; // as in the shader above
  const fling = (w) => { const p = new THREE.Vector3(), H = terrain ? (x, z) => terrain.heightAt(x, z) : () => -220;
    for (let j = 0; j < FLUNG; j++) { const i = SPARKS - FLUNG + j; from.setXYZW(i, w.tx + go[i * 4] * 0.12, 15, w.tz + go[i * 4 + 2] * 0.12, when[i]); carry.setXYZ(i, 0, 0, 0); let a = 1; while (a < 9 && flung(i, a, p).y > 0) a += 0.02; if (j < LUMPS) lumps[j].userData.ends = when[i] + a;
      for (let n = 0; n < 3; n++) { const m = SPRAY - DROPS + j * 3 + n, t = m * 2.4; mark.setXYZW(m, p.x, 0, p.z, H(p.x, p.z) > 0 ? 1e9 : when[i] + a - FALL.wing + 0.12 * n); toss.setXYZW(m, Math.cos(t) * 0.5, Math.sin(t) * 0.5, (j < LUMPS ? 0.62 : 0.40) - 0.08 * n, 0); } } };

  // ---- the nuke itself: a white ball that cools to orange and rolls up into a ring of smoke, small enough in the sky to be looked through step by step
  const burst = { uAt: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector4(1, 0, 0, 0) }, uFade: { value: 0 } }; // uB: radius, seconds, how far it has opened to a ring
  const ball = put(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...base, ...burst, uTone: tone },
    vertexShader: `varying vec3 vW; uniform vec3 uAt; uniform vec4 uB; void main() { vec3 v = normalize(uAt - cameraPosition), r = normalize(cross(v, vec3(0.0, 1.0, 0.02))), u = cross(r, v); vW = uAt + (r * position.x + u * position.y) * uB.x * 1.75; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec3 vW; uniform vec3 uAt, uTone; uniform vec4 uB; uniform float uFade; uniform sampler3D uLumps; ${CLEAR}
      void main() { if (uUnder > 0.5) discard; vec3 d = normalize(vW - cameraPosition), o = (cameraPosition - uAt) / uB.x; float m = -dot(o, d), h = dot(o, o) - m * m; if (h > 2.6) discard; float q = sqrt(2.6 - h), t = m - q + 0.12 * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453), stepped = 2.0 * q / 22.0, left = 1.0, heat = exp(-uB.y / 3.4), white = exp(-pow(uB.y / 0.55, 1.4)); vec3 sum = vec3(0.0);
        for (int i = 0; i < 22; i++) { vec3 p = o + d * t; t += stepped; vec2 k = vec2(length(p.xz) - 0.62 * uB.z, p.y * (1.0 + 0.5 * uB.z)); float away_ = length(k) - mix(0.95, 0.44, uB.z); if (away_ > 0.25) continue; float a = texture(uLumps, p * 0.42 + vec3(0.0, uB.y * 0.02, 0.1)).r, b = texture(uLumps, p * 1.15 + a * 0.08 + 0.4).r, n = a * 0.6 + b * 0.4, c_ = texture(uLumps, p * 2.9 + b * 0.1).r, den = clamp((-away_ + (n - 0.66) * 0.95 + (c_ - 0.66) * 0.16) * 8.0, 0.0, 1.0); if (den < 0.01) continue;
          float s = 1.0 - exp(-den * stepped * mix(7.0, 3.2, uB.z)), core = clamp(-away_ * 1.6, 0.0, 1.0), hot = clamp(heat * (0.62 + 0.7 * core + 1.45 * (0.66 - n) * (1.0 - 0.5 * white)) + white, 0.0, 1.0); vec3 c = mix(uTone * (0.35 + 1.1 * n * n) * (1.0 + 0.45 * p.y), mix(vec3(0.75, 0.13, 0.02), mix(vec3(1.0, 0.50, 0.12), vec3(1.0, 0.95, 0.84), smoothstep(0.55, 1.0, hot)), smoothstep(0.10, 0.6, hot)), smoothstep(0.03, 0.30, hot)) * mix(0.35 + 0.95 * n, 1.0, white); sum += left * s * c; left *= 1.0 - s; if (left < 0.03) break; }
        gl_FragColor = vec4(sum, 1.0 - left) * uFade; if (gl_FragColor.a < 0.004) discard; }` })), 8.33);
  // Its glare, and the bubble of light that runs out from it
  const glare = { uAt: burst.uAt, uG: { value: new THREE.Vector4(1, 0, 0, 0) } };
  const light = put(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...add, depthTest: true, uniforms: { ...base, ...glare },
    vertexShader: 'varying vec2 vQ; uniform vec3 uAt; uniform vec4 uG; void main() { vQ = position.xy; vec3 v = normalize(uAt - cameraPosition), r = normalize(cross(v, vec3(0.0, 1.0, 0.02))), u = cross(r, v); gl_Position = projectionMatrix * viewMatrix * vec4(uAt + (r * position.x + u * position.y) * uG.x, 1.0); }',
    fragmentShader: /* glsl */ `varying vec2 vQ; uniform vec4 uG; uniform sampler2D uNoise; ${CLEAR} void main() { float r = length(vQ); if (r > 1.0) discard; float e = 1.0 - smoothstep(0.55, 1.0, r), a = atan(vQ.y, vQ.x), w = 0.012 + 0.03 * uG.w, x = (r - uG.w) / w, ring = exp(-pow(abs(x), 2.0)) + 0.22 * smoothstep(uG.w, uG.w * 0.55, r) * 0.0 + 0.30 * exp(-pow(max(uG.w - r, 0.0) / 0.10, 1.2)) * step(r, uG.w);
        vec3 c = vec3(1.0, 0.93, 0.80) * uG.y * (0.020 / (r * r + 0.012) * 0.6 + 0.35 * exp(-r * 3.2)) * e + vec3(0.55, 0.72, 1.0) * uG.z * ring * (0.75 + 0.5 * texture2D(uNoise, vec2(a * 0.6, r * 0.7)).r) * smoothstep(1.0, 0.9, r); gl_FragColor = vec4(c * (uUnder > 0.5 ? 0.25 : 1.0), 1.0); }` })), 8.34);

  // ---- where everything is
  const e = new THREE.Euler(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), M = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), v = new THREE.Vector3(), lost = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const vel = (w, s, out) => { const p = wreckAt(w, s - 0.05), n = wreckAt(w, s + 0.05); return out.set(n.x - p.x, n.y - p.y, n.z - p.z).multiplyScalar(10); };
  // The head of the wreck goes first, and the wing it has left stands up behind it like a tail
  const turned = (w, s, out) => { const f = wreckAt(w, Math.min(s, FALL.time)); q0.setFromEuler(e.set(0, -(w.h ?? 0), 0)); a.set(w.tx - w.x, 0, w.tz - w.z); if (a.lengthSq() < 1) a.set(1, 0, 0); a.normalize(); b.crossVectors(up, a); // along, across
    const x = c.copy(a).multiplyScalar(-0.50).addScaledVector(up, 0.62).addScaledVector(b, 0.60).normalize(), z = v.copy(a).multiplyScalar(0.55).addScaledVector(up, -0.75); z.addScaledVector(x, -z.dot(x)).normalize(); M.makeBasis(x, b.crossVectors(z, x), z); q1.setFromRotationMatrix(M);
    const roll = 0.055 * Math.max(0, Math.min(s, FALL.time) - 2) ** 1.25, shake = Math.exp(-s / 2.5) * Math.sin(s * 5.0) * 0.06, sink = soft(0, 7, s - FALL.time); out.slerpQuaternions(q0, q1, f.tilt); out.multiply(q2.setFromEuler(e.set(roll + shake, shake * 1.4, -0.10 * soft(0, 3, s) * (1 - f.tilt)))); if (sink > 0) out.premultiply(q2.setFromAxisAngle(a, 0.75 * sink)); return out; };
  let key = null, base_ = null, rest = null; const W0 = new THREE.Quaternion(), qIn = new THREE.Quaternion(), wp = new THREE.Vector3(), wv = new THREE.Vector3();
  // Where the wing is, s seconds after the hit: tumbling down, tip first into the sea, then as wingFall works it out
  const lieAt = (steep, roll, q) => { const c = Math.cos(steep), n = Math.sin(steep), X = a.set(rest.cx * c, n, rest.cz * c), Y = b.set(-rest.cx * n, c, -rest.cz * n); q.setFromRotationMatrix(M.makeBasis(X, Y, wq.crossVectors(X, Y))); return q.multiply(q2.setFromEuler(e.set(roll, 0, 0))); }, wq = new THREE.Vector3();
  const wingAt = (s, p, q) => { const T = FALL.wing - FALL.snap;
    if (s < FALL.wing) { const t = Math.max(0, s - FALL.snap), k = t / T, k2 = k * k, k3 = k2 * k, h0 = 2 * k3 - 3 * k2 + 1, h1 = (k3 - 2 * k2 + k) * T, h2 = 3 * k2 - 2 * k3, h3 = (k3 - k2) * T, B = base_, R = rest; p.set(B.x * h0 + B.vx * h1 + R.ix * h2 - R.cx * WING.along * h3, B.y * h0 + B.vy * h1 + R.iy * h2 - WING.down * h3, B.z * h0 + B.vz * h1 + R.iz * h2 - R.cz * WING.along * h3);
      if (q) q.copy(base_.q).multiply(W0.setFromEuler(e.set(0.30 * t, 0.10 * t, 0.050 * t ** 1.5))).slerp(qIn, soft(T - 7.5, T, t)); return p; }
    const A = rest.at, i = Math.min(rest.n - 1.001, (s - FALL.wing) / WING.step), j = Math.floor(i) * 3, m = i - Math.floor(i), d = A[j] + (A[j + 3] - A[j]) * m; p.set(rest.x + rest.cx * d, A[j + 1] + (A[j + 4] - A[j + 1]) * m, rest.z + rest.cz * d);
    if (q) { const t = s - FALL.wing; lieAt(A[j + 2] + (A[j + 5] - A[j + 2]) * m, rest.roll + (0.42 - rest.roll) * Math.exp(-t / 3.6) * Math.cos(t * 0.75), q); } return p; };
  const prepare = (w) => { // everything that follows from where it was hit
    { const p = wreckAt(w, FALL.snap), p2 = wreckAt(w, FALL.snap + 0.1), Q = new THREE.Quaternion(), P = new THREE.Vector3(-5.2, 0, 0.62); turned(w, FALL.snap, Q); P.applyQuaternion(Q).multiplyScalar(SHIP.scale); base_ = { x: p.x + P.x, y: p.y + P.y, z: p.z + P.z, vx: (p2.x - p.x) * 10, vy: (p2.y - p.y) * 10, vz: (p2.z - p.z) * 10, q: Q.clone() }; }
    { const H = terrain ? (x, z) => terrain.heightAt(x, z) : () => -220, f = rest = wingFall(w, H), d = f.at[0]; f.ix = f.x + f.cx * d; f.iy = f.at[1]; f.iz = f.z + f.cz * d; const l = f.at[f.n * 3 - 3], x = f.x + f.cx * l, z = f.z + f.cz * l; f.roll = -Math.max(-0.3, Math.min(0.3, Math.atan((H(x - f.cz * 55, z + f.cx * 55) - H(x + f.cz * 55, z - f.cx * 55)) / 110))); lieAt(f.at[2], 0.42, qIn); throwUp(); }
    key = `${w.x},${w.y},${w.z},${w.tx},${w.tz}`; const Q = new THREE.Quaternion(), P = new THREE.Vector3(), V = new THREE.Vector3();
    for (let i = MAIN; i < PUFFS; i++) { const s = FALL.snap + 0.4 + (FALL.wing - FALL.snap - 0.5) * ((i - MAIN + 0.5) / (PUFFS - MAIN)) ** 0.75; wingAt(s, P, Q); spot.setXYZW(i, P.x, P.y, P.z, s); }
    for (let i = 0; i < MAIN; i++) { const s = 0.3 + (FALL.time - 0.4) * ((i + 0.5) / MAIN) ** 0.72, p = wreckAt(w, s); turned(w, s, Q); P.set(i % 3 ? -1.2 : 0.7 + 3 * (odd[i * 4 + 1] ** 2), 0.1, 0).applyQuaternion(Q).multiplyScalar(SHIP.scale); spot.setXYZW(i, p.x + P.x, p.y + P.y, p.z + P.z, s); }
    fling(w); for (let i = 0; i < SPARKS - FLUNG; i++) { const s = when[i], p = wreckAt(w, s); turned(w, s, Q); P.set(i < 34 ? -1.3 : i < 54 ? -2.7 : -1.5 + 5 * rnd(), 0, 0.3).applyQuaternion(Q).multiplyScalar(SHIP.scale); from.setXYZW(i, p.x + P.x, p.y + P.y, p.z + P.z, s); vel(w, s, V); carry.setXYZ(i, V.x * 0.8, V.y * 0.8, V.z * 0.8); }
    spot.needsUpdate = mark.needsUpdate = toss.needsUpdate = from.needsUpdate = carry.needsUpdate = true;
  };
  const D = new THREE.Vector3();
  prepare({ x: 0, y: SHIP.height, z: 0, h: 0, tx: 300, tz: 200 }); // once while the game loads, so that the first real one is quick
  return {
    all, state: { on: false, get fall() { return rest; } },
    // How the wreck lights everything round it, in the same form as the blast
    light(out, s) { const flash = Math.exp(-((s / 0.75) ** 1.3)), k = Math.max(1.5 * flash, 0.30 * soft(0.2, 1.5, s) + 0.45 * soft(8, FALL.time, s)) * (1 - soft(0, 1.5, s - FALL.time)); out.at.copy(flash > 0.12 ? burst.uAt.value : ship.g.position); out.r = flash > 0.12 ? 330 : 150; out.k = k; out.col.setRGB(1, 0.56 + 0.40 * flash, 0.20 + 0.68 * flash, THREE.LinearSRGBColorSpace); return out; },
    set(w, s, camera, under, dusk) {
      if (!w || s < 0) { this.clear(); return; } if (key !== `${w.x},${w.y},${w.z},${w.tx},${w.tz}`) prepare(w); this.state.on = true;
      const p = wreckAt(w, s), day = 1 - dusk, wet = soft(0, 1.2, s - FALL.time), heat = 0.95 * soft(6, 17, s) * (1 - wet); now.value = s; vel(w, Math.min(s, FALL.time - 0.1), D).normalize(); flow.value.set(D.x, D.y, D.z, heat);
      tone.value.setRGB(0.17 + 0.35 * day, 0.175 + 0.36 * day, 0.20 + 0.375 * day, THREE.LinearSRGBColorSpace);
      const show = s < FALL.time + 0.03 ? soft(0.0, 0.25, s) : 0; /* gone at once in the flash as it blows up */ ship.g.position.set(p.x, p.y, p.z); turned(w, s, ship.g.quaternion); ship.own.uHurt.value.set(soft(0, 0.3, s), s, s > FALL.snap ? 1 : 0, 0.10 * soft(4, FALL.time, s)); ship.own.uFlow.value.copy(flow.value); { const f = 1.6 * Math.exp(-((s / 1.6) ** 1.2)) + 0.35 * Math.exp(-s / 6); ship.own.uGlow.value.setRGB(f + 0.10, 0.62 * f + 0.045, 0.32 * f + 0.02); wing.own.uGlow.value.copy(ship.own.uGlow.value); } ship.own.uShow.value = Math.max(show, 0.001); ship.own.uDusk.value = dusk; ship.g.visible = show > 0.002;
      { const t = s - FALL.time, f = 1.5 * Math.exp(-Math.max(t, 0) / 1.6) + 0.22; scrap.uGlow.value.setRGB(f, 0.52 * f, 0.20 * f); scrap.uDusk.value = dusk; for (let j = 0; j < LUMPS; j++) { const o = lumps[j], i = SPARKS - FLUNG + j, a = s - when[i]; o.visible = !under && a > 0 && s < o.userData.ends; if (o.visible) { flung(i, a, o.position); o.quaternion.setFromAxisAngle(o.userData.spin, a * o.userData.fast); } } }
      // the wing: it tumbles down on its own, goes into the sea with a tall splash, sinks and stays on the bottom
      const t = s - FALL.snap, into = s - FALL.wing; wing.g.visible = t > 0 && (under || into < FALL.sink); if (wing.g.visible) { wingAt(s, wing.g.position, wing.g.quaternion); if (into < 0) { wingAt(s + 0.08, wv, null).sub(wingAt(s - 0.02, wp, null)).normalize(); } else wv.set(0, -1, 0);
        wing.own.uHurt.value.set(1, Math.min(s, 30), -1, 0.04 * soft(FALL.snap + 5, FALL.wing, s)); wing.own.uFlow.value.set(wv.x, wv.y, wv.z, into < 0 ? 0.95 * soft(6, 15, s) : 0.95 * Math.exp(-into * 2.5)); wing.own.uShow.value = 1; wing.own.uDusk.value = dusk; wing.own.uCold.value = 0.38 * soft(0, 60, into); if (wing.move) wing.move.fire.visible = !under && into < 14; }
      uInto.value = into; spray.visible = under ? into > siltFrom && into < siltTo : into > 0 && into < 22;
      smoke.visible = !under && s < FALL.last; smoke.material.uniforms.uFade.value = 1 - soft(FALL.last - 12, FALL.last, s); sparks.visible = !under && s < FALL.time + 9;
      // the flash
      const R = 120 + 360 * (1 - Math.exp(-((s / 0.45) ** 0.8))) + 9 * Math.min(s, 20); burst.uAt.value.set(w.x, w.y + 8 * s, w.z); burst.uB.value.set(R, s, soft(1.2, 9, s), 0); burst.uFade.value = 1 - soft(9, 19, s); ball.visible = !under && s < 19;
      glare.uG.value.set(2600, (1.6 * Math.exp(-((s / 0.5) ** 1.3)) + 0.40 * Math.exp(-s / 1.8)), 0.42 * soft(0.05, 0.3, s) * Math.exp(-s / 1.1), Math.min(0.98, 0.10 + 0.24 * s)); light.visible = s < 6;
    },
    clear() { this.state.on = false; key = null; for (const o of all) o.visible = false; },
  };
}
