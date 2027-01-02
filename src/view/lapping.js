// The sea against a submarine that lies still or moves slowly. Along both sides the height of the sea is followed at 33 places, with how much it is stirred up there
// and how high up the hull is still wet; the paint draws the water that climbs on it (lapshader.js), and a thin net on the sea draws what happens beside it: foam that
// clings to the steel wherever that cuts the sea, on the hull, the deck, the sail and the fin, and the small waves the hull sends back. Only looks
import * as THREE from 'three';
import { radiusAt } from './hull.js';
import { shared, floatsAt, SURFACE_GLSL, SKY } from './water.js';
import { lowWave, riseAt } from './risingsea.js';
import { NEAR_GLSL, NEAR_MOST } from './nearshader.js';
import { SAIL } from './wetshader.js';
import { STEEL, POSTS, STEP, COLS, ROWS, MOST, LAP_GLSL, outline, lapUniforms } from './lapshader.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), NETS = 4, SEEN = 620, F = (v) => `(${v.toFixed(2)})`;

// How far out the steel really is, with the raised deck: from the triangles of the hull itself, so a changed model needs nothing done here
export function takeOutline(geo, { kinds = [1, 4], under = 6.05 } = {}) {
  if (outline.value.image.width > 1) return; const p = geo.attributes.position, kind = geo.attributes._paint, idx = geo.index, far = new Float32Array(COLS * ROWS), n = idx ? idx.count : p.count, at = (i) => (idx ? idx.getX(i) : i);
  const put = (x, y, z) => { const c = Math.round(z + COLS / 2 - 0.5), r = Math.hypot(x, y); if (c < 0 || c >= COLS || r > MOST) return; const i = Math.round((Math.atan2(Math.abs(x), y) / Math.PI) * (ROWS - 1)) * COLS + c; if (r > far[i]) far[i] = r; };
  for (let i = 0; i < n; i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2), k = kind.getZ(a); if (kinds && !kinds.includes(k)) continue; const ax = p.getX(a), ay = p.getY(a), az = p.getZ(a), bx = p.getX(b) - ax, by = p.getY(b) - ay, bz = p.getZ(b) - az, cx = p.getX(c) - ax, cy = p.getY(c) - ay, cz = p.getZ(c) - az;
    if (Math.max(ay, ay + by, ay + cy) > under) continue; const m = Math.min(60, Math.ceil(Math.max(Math.hypot(bx, by, bz), Math.hypot(cx, cy, cz)) / 0.35) + 1);
    for (let u = 0; u <= m; u++) for (let v = 0; v <= m - u; v++) put(ax + (bx * u + cx * v) / m, ay + (by * u + cy * v) / m, az + (bz * u + cz * v) / m);
  }
  const data = new Uint8Array(COLS * ROWS * 4); for (let i = 0; i < far.length; i++) { const least = radiusAt(clamp((i % COLS) - COLS / 2 + 0.5, -STEEL.ends, STEEL.ends)), r = Math.min(Math.max(far[i], least), least + 1.4); data[i * 4] = Math.round((r / MOST) * 255); data[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(data, COLS, ROWS); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; outline.value = t;
}

const material = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: STEEL.soft ? { LAPSOFT: '1.0', LAPSOFTER: 1 } : {}, uniforms: { ...shared, uOutline: outline, uBoat: { value: new THREE.Matrix4() }, uPlace: { value: new THREE.Vector4() }, ...lapUniforms() },
  vertexShader: /* glsl */ `varying vec3 vW; uniform vec4 uPlace; ${SURFACE_GLSL}
    void main() { // position: metres to starboard, 0, metres aft. A net like that of the sea, a hand's breadth nearer to the eye
      vec2 p = uPlace.xy + vec2(uPlace.w, uPlace.z) * position.x + vec2(-uPlace.z, uPlace.w) * position.z; vW = surface(p, 1.0); vec4 mv = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mv; float d = length(mv.xyz), by = (0.06 + min(d * 0.0016, 1.2)) * d / max(abs(cameraPosition.y - vW.y), d * 0.05);
      vec4 z = projectionMatrix * vec4(mv.xyz * (1.0 - min(by / d, 0.3)), 1.0); gl_Position.z = z.z / z.w * gl_Position.w; }`,
  fragmentShader: /* glsl */ `
    varying vec3 vW; uniform mat4 uBoat; uniform sampler2D uOutline, uNoise, uRipple; uniform float uTime, uUnder, uFogDensity; uniform vec3 uSun, uFog; ${SKY} ${NEAR_GLSL} ${LAP_GLSL}
    float steel(float z, float a) { return texture2D(uOutline, vec2((z + ${COLS / 2}.0) / ${COLS}.0, 0.5 / ${ROWS}.0 + a * ${((ROWS - 1) / ROWS).toFixed(5)})).r * ${MOST}.0; }
    // Metres to the nearest steel, over the hull less than nothing; y and z: which way that is, to starboard and aft; w: how upright it stands, from 0 to 1
    vec4 clear(vec3 q) {
      float r = max(length(q.xy), 0.01), a = atan(abs(q.x), q.y) / 3.14159, R = steel(q.z, a), R1 = steel(q.z + 1.0, a), R0 = steel(q.z - 1.0, a), lean = clamp((R1 - R0) * 0.5, -3.0, 3.0), past = max(abs(q.z) - ${STEEL.ends.toFixed(1)}, 0.0);
      vec4 best = vec4((r - R) / sqrt(1.0 + lean * lean) + past, normalize(vec2(q.x / r + 1e-3, -lean)), length(vec2(q.x / r, lean)) / sqrt(1.0 + lean * lean)); if (past > 0.0) best.x = length(vec2(max(r - 1.0, 0.0), past));
      // Halfway to the sail or the fin the one goes over into the other bit by bit, or the foam round them would stop at a line
      if (q.y > 4.5) { float half_ = ${F(STEEL.sail[4])} * sqrt(clamp((q.z - ${F(STEEL.sail[0])}) / ${F(STEEL.sail[1])}, 0.0, 1.0)) * pow(clamp((${F(STEEL.sail[2])} - q.z) / ${F(STEEL.sail[3])}, 0.0, 1.0), 0.75), end = max(max(${F(STEEL.sail[0])} - q.z, q.z - ${F(STEEL.sail[2])}), 0.0); vec2 o = vec2(max(abs(q.x) - half_, 0.0), end); float d = length(vec3(o, max(q.y - ${SAIL.top.toFixed(1)}, 0.0) * 3.0)); if (d < best.x) best = vec4(d, normalize(vec2(sign(q.x) * (o.x + 0.01), sign(q.z - ${F((STEEL.sail[0] + STEEL.sail[2]) / 2)}) * o.y)), mix(best.w, 1.0, smoothstep(0.0, 1.4, best.x - d))); }
      if (q.z > ${F(STEEL.fin[0] - 4.4)} && q.y > 0.5) { vec2 o = vec2(max(abs(q.x) - 0.27, 0.0), max(max(${F(STEEL.fin[0])} + q.y * 0.33 - q.z, q.z - ${F(STEEL.fin[1])}), 0.0)); float d = length(vec3(o, max(q.y - 7.4, 0.0) * 3.0)); /* nothing stops at a line above its tip */ if (d < best.x) best = vec4(d, normalize(vec2(sign(q.x) * (o.x + 0.01), sign(q.z - ${F(STEEL.fin[1] - 2.2)}) * o.y)), mix(best.w, 1.0, smoothstep(0.0, 1.4, best.x - d))); }
      return best;
    }
    void main() {
      if (uUnder > 0.5 || uLap.x <= 0.0) discard; vec3 q = (uBoat * vec4(vW, 1.0)).xyz; vec4 c = clear(q); if (c.x < -0.7 || c.x > 13.0) discard; vec2 line, s; lineAt(q.xz, line, s); float calm = 1.0 - uLap.y;
      float side = c.w, over = smoothstep(0.75, 0.30, side), D = max(c.x, 0.0) / max(side, 0.30); // over: the steel lies flat under the water here, so that it runs thin over it
      vec3 to = cameraPosition - vW; float dist = length(to), close = exp(-dist / 320.0), px = clamp(dist * 0.0009, 0.01, 0.6); vec3 v = to / dist;
      // Slow whirls carry the foam about: the pattern is turned a little, here one way and there the other
      vec2 p = vec2(q.x, water_(q.z)); float t = uTime, w1 = texture2D(uNoise, p / 31.0 + vec2(0.0, t * 0.006)).r - 0.5, w2 = texture2D(uNoise, p.yx / 17.0 - vec2(t * 0.009, 0.0)).g - 0.5; vec2 e = p + vec2(w1, w2) * (5.0 + 3.0 * s.y) + vec2(sin(t * 0.23 + p.y * 0.31 + w1 * 6.0), cos(t * 0.19 + p.x * 0.6 + w2 * 6.0)) * 0.55;
      float n1 = texture2D(uNoise, e / 14.0).r, n2 = texture2D(uNoise, e / 5.3 + n1 * 0.05).g, n3 = mix(0.5, texture2D(uNoise, e.yx / 2.1 + n1 * 0.05).b, close), n4 = mix(0.5, texture2D(uNoise, p / 0.71 + w1).r * 0.6 + texture2D(uNoise, p.yx / 0.29 + w2).g * 0.4, exp(-dist / 70.0)), pat = n1 * 0.20 + n2 * 0.30 + n3 * 0.24 + n4 * 0.26, web = smoothstep(0.075 + px * 0.10, 0.0, abs(texture2D(uNoise, e / 21.0 + (vec2(n3, n4) - 0.5) * 0.025).r - 0.5)) * 0.8 + smoothstep(0.085 + px * 0.16, 0.0, abs(texture2D(uNoise, e.yx / 9.0 + 0.37 + (vec2(n4, n3) - 0.5) * 0.03).g - 0.5)) * 0.7;
      float lap = lapAt(q.xz, s.x), live = clamp(0.30 + 0.9 * s.x + 0.7 * s.y, 0.0, 1.3) * mix(0.35, 1.0, calm);
      // The seam against the steel is widest where a wave has just run down again. Outside it threads drift off and thin out
      float wide = (0.16 + 0.75 * s.x + 1.1 * s.y) * (0.35 + 1.5 * n1) + (0.10 + 0.5 * s.x) * (1.0 - smoothstep(0.0, 0.35, lap)) + px, seam = exp(-pow(D / wide, 1.5)), much = seam * live * (1.0 - 0.55 * over), cut = 0.70 - 0.42 * much, foam = smoothstep(cut - 0.02, cut + 0.24, pat + 0.10 * seam) * smoothstep(0.03, 0.25, much) * (0.45 + 0.5 * live);
      float drift = exp(-D / (1.0 + 2.6 * s.x + 3.4 * s.y)) * smoothstep(0.42, 0.66, n1 * 0.7 + 0.18 + 0.22 * s.x + 0.25 * s.y + w2 * 0.5), lace = web * smoothstep(0.30, 0.60, n3 * 0.5 + n4 * 0.5) * drift * (0.26 + 0.45 * live) * smoothstep(0.0, 0.4, D + 0.2);
      // Water that runs thin over a deck coming out, white where it breaks up at its edge
      float thin = max(c.x + (n1 - 0.5) * 0.7 + (n2 - 0.5) * 0.35, 0.0), wash = over * (0.08 + s.x * 0.40 + s.y * 0.70) * exp(-thin / (0.18 + 0.45 * s.y + 0.2 * s.x)), torn = max(smoothstep(0.68 - 0.17 * min(wash, 1.0), 0.80 - 0.15 * min(wash, 1.0), pat), web * 0.55 * smoothstep(0.32, 0.58, n3)); foam = clamp(max(max(foam * mix(1.0, 0.6, over), lace), torn * min(wash * 1.3, 0.80)), 0.0, 0.92);
      // The small waves it sends back: rings of light and dark that run outwards and die within a few metres
      vec2 out_ = normalize(vec2(c.y, c.z) + 1e-4), way = normalize(vec2(uPlaceW.y, uPlaceW.x) * out_.x + vec2(-uPlaceW.x, uPlaceW.y) * out_.y); float bend = n1 * 5.0 + w1 * 7.0 + p.y * 0.35, a1 = D * 2.7 - t * 4.3 + bend, a2 = D * 1.55 - t * 3.3 - bend * 0.8 + 1.7, reach = exp(-D / 3.6) * smoothstep(0.0, 0.5, D) * smoothstep(0.28, 0.62, n1 * 0.6 + 0.2 + s.x * 0.35) * (1.0 - over);
      float slope = (cos(a1) * 0.6 + cos(a2) * 0.6) * reach * (0.10 + 0.26 * s.x) * calm * close, bodied = smoothstep(0.008, 0.09, abs(slope)); vec2 rip = (texture2D(uRipple, vW.xz / 13.0 + t * 0.03).xy + texture2D(uRipple, vW.zx / 41.0 - t * 0.012).xy - 1.004) * 0.5; vec3 N = normalize(vec3(-way.x * slope + rip.x, 1.0, -way.y * slope + rip.y)), m = reflect(-v, N); m.y = abs(m.y) + 0.04;
      float back = pow(max(dot(-v.xz, normalize(uSun.xz)) * 0.5 + 0.5, 0.0), 2.0), fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, v), 0.0), 5.0), nh = max(dot(N, normalize(uSun + v)), 0.0); vec3 col = mix((vec3(0.012, 0.085, 0.135) + vec3(0.012, 0.17, 0.165) * (0.24 + slope) * (0.35 + 0.65 * back)) * uAir, skyColor(normalize(m)), min(fres, 0.6)) + vec3(1.0, 0.93, 0.78) * uKey * pow(nh, 400.0) * 0.7;
      float milk = clamp((seam * 0.30 * live * (1.0 - 0.6 * over) + drift * 0.16 * live + min(wash, 0.8) * 0.16) * (0.5 + n1), 0.0, 0.4); // fine bubbles just under it
      #ifdef LAPSOFTER
      float soft_ = exp(-pow(D / (0.35 + 1.5 * n1 * n1 + 0.5 * n2 + 1.2 * s.x + px), 1.3)) * (1.0 - 0.5 * over); milk = clamp(milk + soft_ * (0.18 + 0.60 * n1), 0.0, 0.68);
      float rub = uLap.y * exp(-D / 0.45) * (1.0 - 0.5 * over), fine_ = mix(0.5, texture2D(uNoise, vec2(p.y / 2.9, D / 0.9 + n2 * 0.5)).g * 0.6 + texture2D(uNoise, vec2(p.y / 0.8, D / 0.34 + n3 * 0.5)).b * 0.4, close); // rubbed along the skin: fine bubbles, drawn out
      foam = max(foam, smoothstep(0.62 - 0.24 * rub, 0.84 - 0.20 * rub, fine_) * rub * 0.75); milk = clamp(milk + 0.22 * rub, 0.0, 0.72);
      foam = max(foam * 0.6, webbed(p, soft_ * (0.55 + 0.5 * s.x), close) * smoothstep(0.0, 0.3, soft_) * 0.9);
      foam *= smoothstep(-0.55, -0.10, c.x + (n3 - 0.5) * 0.3); milk *= smoothstep(-0.55, -0.10, c.x + (n3 - 0.5) * 0.3); bodied *= smoothstep(-0.55, -0.10, c.x + (n3 - 0.5) * 0.3); // the net lies a little nearer to the eye than the sea: what of it lies over the steel would end in a straight line there
      #endif
      vec3 white = mix(vec3(0.50, 0.64, 0.71), vec3(0.94, 0.98, 0.98), clamp(0.55 + (n2 + n3 - 1.0) * 1.1, 0.0, 1.0)) * uAir; for (int i = 0; i < ${NEAR_MOST}; i++) { if (i >= uNear) break; vec4 l = uNearAt[i]; vec3 o = l.xyz - vW; float k = dot(o, o) / (l.w * l.w); if (k < 1.0) white += sqrt(uNearCol[i].rgb) * (1.0 - k) * (1.0 - k) / (1.0 + 14.0 * k) * 0.35; }
      vec3 pale = mix(col, vec3(0.16, 0.42, 0.47) * uAir, 0.75); float base = max(bodied * 0.85, milk); col = mix(mix(col, pale, milk / max(base, 0.01)), white, foam); float alpha = (1.0 - (1.0 - foam) * (1.0 - base)) * uLap.x * smoothstep(13.0, 9.0, c.x); if (alpha < 0.006) discard;
      gl_FragColor = vec4(mix(hazeAt(-v), col, exp(-pow(dist * uFogDensity, 2.0))), alpha);
    }`.replaceAll('uPlaceW', 'uPlace.zw').replace('uniform mat4 uBoat;', 'uniform mat4 uBoat; uniform vec4 uPlace;'),
});

export function createLapping(scene) {
  const g = new THREE.PlaneGeometry(38, 138, 19, 55).rotateX(-Math.PI / 2), all = [], nets = Array.from({ length: NETS }, () => { const m = new THREE.Mesh(g, material()); m.frustumCulled = false; m.renderOrder = 5.14; m.visible = false; scene.add(m); return m; });
  return {
    // Once a frame for a boat near the surface. calm: 0 while it bursts out and falls back, which has water of its own (subsea.js). b: what is remembered about it, u: the uniforms of its paint, o: where it is drawn, place(s, L): where on the sea s metres ahead and L to starboard is
    follow(b, u, o, { sp, sin, cos, v, gone = 0, lift, far, pour, dt, place, calm }) {
      const on = clamp((SEEN - far) / 200, 0, 1) * calm, k = (b.lap ??= { sea: new Float32Array(POSTS * 2), mark: new Float32Array(POSTS * 2), stir: new Float32Array(POSTS * 2), run: new Float32Array(POSTS * 2), fresh: true }); u.uLap.value.set(on, clamp((v - 4) / 6, 0, 1), gone); if (!on) { k.fresh = true; return; }
      const x0 = o.position.y;
      for (let i = 0; i < POSTS; i++) { const z = i * STEP - 56, s = -z, wide = Math.max(1, radiusAt(clamp(z, -53, 55)) * 0.9), high = x0 + sp * s, line = u.uLine.value[i], stir = u.uStir.value[i], gush = pour(z), more = lift?.(z) ?? 0;
        for (let n = 0; n < 2; n++) { const j = i * 2 + n, [x, y] = place(s, n ? wide : -wide), sea = floatsAt(x, y, shared.uTime.value) + lowWave(x, y) + riseAt(x, y) + more, on_ = sea - high; // on_: how far up the hull it stands
          if (k.fresh) { k.sea[j] = on_; k.mark[j] = on_ + 0.15; k.stir[j] = 0.25; k.run[j] = 0; } const rate = dt > 0 ? (on_ - k.sea[j]) / dt : 0; k.sea[j] = on_;
          const want = clamp(Math.abs(rate) * 0.55 + 0.10 + 0.04 * Math.min(v, 9), 0, 1); k.stir[j] += (want - k.stir[j]) * Math.min(1, dt * (want > k.stir[j] ? 1.6 : 0.45)); // foam is quickly made and slow to go
          const off = clamp((-rate - 0.35) / 2.2, 0, 1) * 0.8 + gush * 0.4; k.run[j] += (Math.min(1, off) - k.run[j]) * Math.min(1, dt * (off > k.run[j] ? 2.5 : 0.35));
          k.mark[j] = clamp(k.mark[j] - dt * (0.05 + 0.22 * Math.max(0, k.mark[j] - on_)), on_ + 0.10 + 0.32 * k.stir[j], on_ + 2.2); if (n) { line.y = sea; line.w = k.mark[j] - on_; stir.y = k.stir[j]; stir.w = k.run[j]; } else { line.x = sea; line.z = k.mark[j] - on_; stir.x = k.stir[j]; stir.z = k.run[j]; } } }
      k.fresh = false; all.push({ far, u, o, sin, cos });
    },
    done() {
      all.sort((a, b) => a.far - b.far); nets.forEach((m, i) => { const q = all[i]; m.visible = !!q; if (!q) return; const n = m.material.uniforms; n.uBoat.value.copy(q.o.matrixWorld).invert(); n.uPlace.value.set(q.o.position.x, q.o.position.z, q.sin, q.cos); for (const k of ['uLine', 'uStir', 'uLap']) n[k].value = q.u[k].value; }); all.length = 0;
    },
    clear() { all.length = 0; for (const m of nets) m.visible = false; },
  };
}
