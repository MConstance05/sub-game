// The water of an aircraft's crash. `createSpray`: sheets and fingers of water thrown up, each one streak that flies like a stone, stretches along its way and tears
// into mist. `createScars`: what the sea shows for a minute, a churned patch drawn out along the way it came, waves that run out from it, and a film of fuel.
// Both are one draw for all crashes together, from a stock that is used again; the graphics card works everything out from when and how each began.
import * as THREE from 'three';
import { shared, SURFACE_GLSL, SEEN, SKY } from './water.js';
import { NEAR_GLSL, NEAR_MOST } from './nearshader.js';

const SPRAYS = 9000, SCARS = 20;
// Writes into a buffer that goes round, and sends only what is new to the card
function ring(geo, names, sizes, most) {
  const list = names.map((n, i) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(most * sizes[i]), sizes[i]); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; }); let next = 0, first = 0, count = 0;
  return { list, add() { if (!count) first = next; const i = next; next = (next + 1) % most; count++; return i; }, flush() { if (!count) return; for (const a of list) { if (count >= most) a.addUpdateRange(0, a.array.length); else { const end = Math.min(most, first + count); a.addUpdateRange(first * a.itemSize, (end - first) * a.itemSize); if (first + count > most) a.addUpdateRange(0, (first + count - most) * a.itemSize); } a.needsUpdate = true; } count = 0; } };
}

const LIT = /* glsl */ `${NEAR_GLSL}
  vec3 litNear(vec3 w) { vec3 sum = vec3(0.0); for (int i = 0; i < ${NEAR_MOST}; i++) { if (i >= uNear) break; vec4 l = uNearAt[i]; vec3 o = l.xyz - w; float q = dot(o, o) / (l.w * l.w); if (q < 1.0) sum += sqrt(uNearCol[i].rgb) * (1.0 - q) * (1.0 - q) / (1.0 + 14.0 * q) * 0.4; } return sum; }`;

export function createSpray(scene) {
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); geo.setIndex([0, 1, 2, 2, 1, 3]);
  const stock = ring(geo, ['aFrom', 'aGo', 'aHow'], [4, 4, 4], SPRAYS); stock.list[0].array.fill(-1e6); geo.instanceCount = 1;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: shared,
    vertexShader: /* glsl */ `attribute vec4 aFrom, aGo, aHow; uniform float uTime, uUnder; varying vec2 vU; varying vec3 vW; varying vec4 vK; varying float vD, vA; // from, born | speed, size | life, drag, growth, how dirty
      void main() {
        float age = uTime - aFrom.w, t = age / aHow.x; vU = position.xy; if (age < 0.0 || t > 1.0 || uUnder > 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float k = exp(-aHow.y * age), fell = 9.8 * (age - (1.0 - k) / aHow.y) / aHow.y; vec3 p = aFrom.xyz + aGo.xyz * (1.0 - k) / aHow.y - vec3(0.0, fell, 0.0), v = aGo.xyz * k - vec3(0.0, 9.8 * (1.0 - k) / aHow.y, 0.0); p.xz += vec2(1.5, 0.3) * age * age * 0.25 * aHow.y;
        vec3 to = cameraPosition - p; float far = length(to), s = length(v), w = aGo.w * (0.45 + aHow.z * sqrt(t)); to /= far; vec3 along = s > 0.5 ? v / s : vec3(0.0, 1.0, 0.0), side = cross(along, to); float across = length(side); side = across > 0.05 ? side / across : normalize(cross(vec3(0.0, 1.0, 0.0), to)); // seen from its end it is round
        vec3 up = normalize(mix(cross(to, side), along, smoothstep(0.1, 0.5, across))); float l = w * (1.0 + min(s * 0.10, 2.6) * (1.0 - 0.55 * t) * across); p += side * position.x * w + up * position.y * l;
        vW = p; vK = vec4(t, fract(aFrom.w * 7.13 + aGo.w * 31.7 + aGo.x * 3.1), aHow.w, smoothstep(0.0, 1.0, t)); vec4 mv = viewMatrix * vec4(p, 1.0); vD = -mv.z;
        vA = smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(0.35, 1.0, t)) * smoothstep(-0.4, 1.4, p.y) * smoothstep(1.0, 7.0, vD); gl_Position = vA > 0.002 || position.y > 0.0 ? projectionMatrix * mv : projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `varying vec2 vU; varying vec3 vW; varying vec4 vK; varying float vD, vA; uniform sampler2D uNoise; uniform vec3 uFog, uAir; uniform float uFogDensity; ${LIT}
      void main() {
        float d = length(vU * vec2(1.0, 0.96)); if (d > 1.0 || vA < 0.004) discard; vec2 o = vec2(vK.y * 9.0, fract(vK.y * 31.0) * 7.0);
        float n = texture2D(uNoise, vU * vec2(0.20, 0.075) + o).r, m = texture2D(uNoise, vU * vec2(0.62, 0.25) + o * 1.7 - vec2(0.0, vK.x * 0.10)).g, f = texture2D(uNoise, vU * vec2(1.7, 0.85) + o * 0.6).b, k = n * 0.46 + m * 0.34 + f * 0.2; // torn lengthwise, finer towards its rim
        float body = smoothstep(1.0, 0.12, d + (k - 0.5) * 1.5), open = 0.30 + 0.30 * vK.x, a = body * smoothstep(open, open + 0.30, k + 0.34 * (1.0 - d)); if (a < 0.01) discard;
        float lit = clamp(0.55 + (k - 0.5) * 1.6 + 0.24 * vU.y + 0.16 * vU.x, 0.0, 1.0); vec3 c = mix(vec3(0.64, 0.75, 0.81), vec3(0.985, 0.995, 1.0), lit); c = mix(c, mix(vec3(0.10, 0.10, 0.095), vec3(0.36, 0.36, 0.34), lit), vK.z);
        c *= uAir + litNear(vW); float fog = exp(-pow(vD * uFogDensity, 2.0)); gl_FragColor = vec4(mix(uFog, c, fog), min(1.0, a * 1.15) * vA * (0.3 + 0.7 * fog)); }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5.96; mesh.visible = false; scene.add(mesh); const [F, G, H] = stock.list; let until = 0, used = 1;
  return {
    mesh,
    // wait: seconds until it leaves. dirty: 1 water full of soot and fuel
    throw(x, y, z, vx, vy, vz, size, life, { wait = 0, drag = 0.35, grow = 1, dirty = 0 } = {}) { const i = stock.add(), born = shared.uTime.value + wait; used = Math.max(used, i + 1); F.setXYZW(i, x, y, z, born); G.setXYZW(i, vx, vy, vz, size); H.setXYZW(i, life, drag, grow, dirty); until = Math.max(until, born + life); },
    update() { stock.flush(); mesh.visible = shared.uTime.value < until; geo.instanceCount = mesh.visible ? used : 1; if (!mesh.visible) used = 1; },
    clear() { F.array.fill(-1e6); F.needsUpdate = true; until = 0; used = 1; },
  };
}

// A net of rings, closer together towards the middle
function net(rings, spokes) {
  const p = [], ix = []; p.push(0, 0, 0); for (let i = 1; i <= rings; i++) { const r = (i / rings) ** 1.35; for (let j = 0; j < spokes; j++) { const a = (j / spokes) * 6.28318; p.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
  for (let j = 0; j < spokes; j++) ix.push(0, 1 + ((j + 1) % spokes), 1 + j); for (let i = 1; i < rings; i++) for (let j = 0; j < spokes; j++) { const a = 1 + (i - 1) * spokes + j, b = 1 + (i - 1) * spokes + ((j + 1) % spokes); ix.push(a, b, a + spokes, b, b + spokes, a + spokes); } return [p, ix];
}
export function createScars(scene) {
  const geo = new THREE.InstancedBufferGeometry(), [p, ix] = net(44, 56); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setIndex(ix); const stock = ring(geo, ['aAt', 'aSize', 'aMore'], [4, 4, 4], SCARS), [A, S, M] = stock.list; M.array.fill(-1e6); geo.instanceCount = 1;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, uFrom: { value: new THREE.Vector2() } },
    vertexShader: /* glsl */ `attribute vec4 aAt, aSize, aMore; varying vec3 vW; varying vec2 vP, vL; varying vec4 vS, vM; varying vec2 vTurn; uniform vec2 uFrom; ${SURFACE_GLSL} // where, sine and cosine of its way | length and half width of the patch, metres the waves reach, how high they are | born, life, fuel, seed
      void main() {
        float age = uTime - aMore.x; if (age < 0.0 || age > aMore.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float front = 5.0 + 7.4 * age, R = clamp(front + 16.0, aSize.x + aSize.y * 2.0, max(aSize.z, aSize.x + aSize.y * 2.0)); vec2 l = position.xz * R; vL = l; vP = aAt.xy + vec2(aAt.z, -aAt.w) * l.x + vec2(aAt.w, aAt.z) * l.y; vTurn = aAt.zw; vS = aSize; vM = vec4(age, age / aMore.y, aMore.z, aMore.w);
        vec3 w = surface(vP, 1.0 - smoothstep(500.0, 2600.0, distance(vP, uFrom))); float r = length(l), x = (front - r) / 9.0; w.y += aSize.w * 0.7 * exp(-front / 70.0) * sin(x * 3.1416) * exp(-pow(abs(x - 0.9) * 0.8, 2.0)); w.y += aSize.w * 1.6 * exp(-age * 0.9) * exp(-pow(r / max(aSize.y, 1.0), 2.0)) * sin(age * 2.6); vW = w; // the water heaves where it went in
        vec4 mv = viewMatrix * vec4(w, 1.0), q = projectionMatrix * mv; float d = length(mv.xyz), by = (0.3 + min(d * 0.0016, 2.2)) * d / max(abs(cameraPosition.y - w.y), d * 0.03); vec4 z = projectionMatrix * vec4(mv.xyz * (1.0 - min(by / d, 0.3)), 1.0); q.z = z.z / z.w * q.w; gl_Position = q; }`,
    fragmentShader: /* glsl */ `varying vec3 vW; varying vec2 vP, vL; varying vec4 vS, vM; uniform sampler2D uNoise, uRipple; uniform float uTime, uUnder, uLight; uniform vec3 uSun, uFog, uAir; uniform float uFogDensity; varying vec2 vTurn; ${SEEN} ${SKY.replace(', uAir;', ';')} ${LIT}
      float web(vec2 p, float size, float thin) { vec2 w = vec2(texture2D(uNoise, p / (size * 2.3)).r, texture2D(uNoise, p / (size * 2.3) + 0.41).r) - 0.5; return smoothstep(thin, 0.0, abs(texture2D(uNoise, p / (size * 4.0) + w * 0.34).r - 0.5)); }
      void main() {
        float age = vM.x, L = vS.x, W = vS.y; vec2 p = vP + vM.w * 61.0; const mat2 T = mat2(0.8, -0.6, 0.6, 0.8);
        float n1 = texture2D(uNoise, p / 83.0 + uTime * 0.0012).r - 0.5, n2 = texture2D(uNoise, T * p / 31.0 - uTime * 0.002).r - 0.5, n3 = texture2D(uNoise, p / 12.0 + n2 * 0.2 + uTime * 0.004).r - 0.5, grain = texture2D(uNoise, p / 5.3 + n3 * 0.15).b;
        // The churned patch: it opens quickly, then creeps, blunt where it went in and torn into tongues ahead of that
        float wide = W * (0.45 + 0.55 * (1.0 - exp(-age * 1.1)) + 0.010 * age), a = vL.x, taper = a > 0.0 ? mix(1.0, 0.45, clamp(a / L, 0.0, 1.0)) : 1.0, out_ = a > 0.0 ? max(a - L * 0.5, 0.0) / (L * 0.5 + wide * 0.3) : -a / (wide * 0.75), r = length(vec2(out_, vL.y / (wide * taper))) + (n1 * 0.95 + n2 * 0.9 + n3 * 0.42);
        float body = 1.0 - smoothstep(0.15, 1.12, r), white = body * (0.72 * exp(-age / 3.5) + 0.68 * exp(-age / 20.0)) * (0.78 + 0.9 * n2 + 0.5 * n3), low = 0.78 - 0.66 * min(white, 1.0), froth = smoothstep(low, low + 0.30, grain * 0.42 + (n3 + 0.5) * 0.30 + (n2 + 0.5) * 0.28) * smoothstep(0.02, 0.12, white);
        float lace = (1.0 - smoothstep(0.7, 1.3, r)) * max(web(p, 8.0, 0.075), 0.8 * web(p + 31.0, 4.2, 0.10)) * smoothstep(1.5, 8.0, age) * exp(-age / 30.0) * smoothstep(0.32, 0.6, grain * 0.5 + 0.3 + n1), pale = (1.0 - smoothstep(0.5, 1.15, r)) * 0.8 * exp(-age / 26.0) * (0.9 + 0.8 * n1 + 0.5 * n2);
        // Waves that run out, a few behind one another, broken up by those of the sea
        float R = length(vL), front = 5.0 + 7.4 * age, x = (front - R) / 9.0 + n1 * 1.1 + n2 * 0.5, fwd = R > 0.1 ? vL.x / R : 0.0, env = exp(-pow(abs(x - 1.1) * 0.62, 2.0)) * smoothstep(-0.4, 0.5, x), high = vS.w * env * exp(-front / 62.0) * (0.75 + 0.45 * fwd) * smoothstep(0.24, 0.62, 0.5 + n1 * 1.1 + n2 * 0.7) * smoothstep(0.0, 1.2, age), s = sin(x * 6.2832), c = cos(x * 6.2832), slope = clamp(-c * (0.7 + 0.7 * s) * high * 0.42, -0.4, 0.4);
        float crest = pow(0.5 + 0.5 * s, 4.0) * high, brk = smoothstep(0.95 - 0.55 * crest, 1.08 - 0.45 * crest, grain * 0.6 + (n3 + 0.5) * 0.4 + 0.1) * smoothstep(0.15, 0.5, crest);
        float foam = clamp(max(max(froth, lace * 0.72), brk), 0.0, 1.0), milk = clamp(max(pale, white * 0.5), 0.0, 0.8), film = vM.z * (1.0 - smoothstep(0.6, 1.25, length(vec2(out_, vL.y / (wide * taper * 1.5))) * 0.7 + n1 * 0.9 + n2 * 0.5)) * smoothstep(4.0, 16.0, age) * 0.55, left = 1.0 - smoothstep(0.55, 1.0, vM.y); foam *= left; milk *= left; film *= left;
        vec3 v = normalize(cameraPosition - vW); float dist = distance(vW, cameraPosition), fog = exp(-pow(dist * uFogDensity, 2.0));
        if (uUnder > 0.5) { float q = seen(vW), al = 1.0 - (1.0 - foam * 0.9) * (1.0 - milk * 0.7); gl_FragColor = vec4(mix(uFog, vec3(0.36, 0.68, 0.76) * (0.45 + 0.55 * uLight), fog) * q, al * 0.6 * min(1.0, q * 1.6)); return; }
        vec2 way = (vec2(vTurn.x, -vTurn.y) * vL.x + vec2(vTurn.y, vTurn.x) * vL.y) / max(R, 0.1); // outwards
        vec2 rip = (texture2D(uRipple, vP / 13.0 + uTime * 0.03).xy + texture2D(uRipple, T * vP / 41.0 - uTime * 0.012).xy - 1.004) * 0.62 * (1.0 - 0.75 * min(film * 2.0, 1.0)); vec3 N = normalize(vec3(way.x * slope + rip.x, 1.0, way.y * slope + rip.y)), rr = reflect(-v, N); rr.y = abs(rr.y) + 0.04; float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, v), 0.0), 5.0), back = pow(max(dot(-v.xz, normalize(uSun.xz)) * 0.5 + 0.5, 0.0), 2.0), nh = max(dot(N, normalize(uSun + v)), 0.0);
        vec3 deep = vec3(0.012, 0.085, 0.135) + vec3(0.012, 0.17, 0.165) * clamp(0.2 + crest * 0.4, 0.0, 1.0) * (0.35 + 0.65 * back), sea = mix(deep, mix(vec3(0.035, 0.30, 0.38), vec3(0.42, 0.75, 0.78), clamp(milk * 1.2, 0.0, 1.0)), min(milk * 1.7, 1.0)) * uAir; sea = mix(sea, skyColor(normalize(rr)), min(fres, 0.6) * 0.85) + vec3(1.0, 0.93, 0.78) * uKey * (pow(nh, 400.0) * 0.9 + pow(nh, 60.0) * 0.05);
        sea = mix(sea, sea * 0.72 + vec3(0.05, 0.045, 0.06) * uAir, min(film * 1.4, 0.8)); float up = texture2D(uNoise, p / 8.0).r - texture2D(uNoise, (p + uSun.xz * 1.7) / 8.0).r, light = clamp(0.62 + up * 1.5 + (grain - 0.5) * 0.8 + n3 * 0.9, 0.0, 1.0); vec3 col = mix(sea, mix(vec3(0.56, 0.70, 0.76), vec3(0.96, 0.98, 0.98), light) * (uAir + litNear(vW)), foam);
        float al = 1.0 - (1.0 - foam * 0.95) * (1.0 - milk) * (1.0 - smoothstep(0.012, 0.22, abs(slope)) * 0.9) * (1.0 - min(film, 0.6)); if (al < 0.006) discard; gl_FragColor = vec4(mix(hazeAt(-v), col, fog), al); }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5.2; mesh.visible = false; scene.add(mesh); const ends = new Float32Array(SCARS);
  return {
    mesh,
    // h: the way it came. long, wide: metres of the patch. wave: metres its waves are high at first. oil: 0 to 1
    mark(x, z, h, { long = 8, wide = 6, wave = 0.5, reach = 60, life = 45, oil = 0 }) { const i = stock.add(), now = shared.uTime.value; A.setXYZW(i, x, z, Math.sin(h), Math.cos(h)); S.setXYZW(i, long, wide, reach, wave); M.setXYZW(i, now, life, oil, Math.random()); ends[i] = now + life; },
    update(camera) { stock.flush(); mat.uniforms.uFrom.value.set(camera.position.x, camera.position.z); let n = 0; for (let i = 0; i < SCARS; i++) if (ends[i] > shared.uTime.value) n = i + 1; mesh.visible = n > 0; geo.instanceCount = Math.max(1, n); },
    clear() { ends.fill(0); M.array.fill(-1e6); M.needsUpdate = true; },
  };
}
