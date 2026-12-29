// Bursts in the air: a missile that is shot down, a warhead against rock or steel, a rocket on a deck.
// Each is a ball of fire that turns into smoke, worked out ray by ray inside a box, with the sun on one side of it. Loose sparks and lumps
// come from the usual particles, and burning pieces draw their own trails (plumes.js).
import * as THREE from 'three';
import { shared, SEEN } from './water.js';
import { glows } from './glow.js';

const MANY = 12, rand = (a, b) => a + Math.random() * (b - a), box = new THREE.BoxGeometry(2, 2, 2);
const shaders = {
  vertexShader: /* glsl */ `
    uniform vec3 uBox, uAt; uniform vec4 uLook; uniform float uUnder, uFloor; varying vec3 vP; varying float vD, vM; ${SEEN}
    void main() {
      vP = position * uBox; vec4 mv = viewMatrix * vec4(uAt + vP, 1.0), mid = viewMatrix * vec4(uAt, 1.0); vD = max(1.0, -mid.z); vM = uUnder > 0.5 ? seen(uAt) : 1.0; gl_Position = projectionMatrix * mv;
      vec4 c = projectionMatrix * vec4(0.0, 0.0, min(mid.z + uBox.x * (uFloor > 0.0 ? 0.95 : 0.5), -0.3), 1.0); gl_Position.z = c.z / c.w * gl_Position.w; // as deep as its middle, so that the sea and the hills do not cut its far side off; as deep as its near side on a flight deck, which would cut it along a straight line
      if (uUnder > 0.5 && uLook.w > 1.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // from below the sea hides the water thrown up, and that depth would lay it on top
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uBox, uAt, uSun, uAir, uFog, uDusk; uniform vec4 uAge, uLook; uniform float uFogDensity, uFloor; uniform sampler2D uNoise; varying vec3 vP; varying float vD, vM; // uAge: seconds, share of its life, its own number, heat. uLook: how dark (1 to 2: grey to black, from 1.6 fire shows in patches between the smoke, and above 2 it never turns pale: burning fuel), how torn, how thick, 1 when it stands on the ground, 2 a column of water
    const mat3 TURN = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6); // so that the layers of the noise lie along no direction in particular
    float gSharp; // set once for each pixel. The noise is read in a loop that skips steps, where the graphics card cannot work out for itself how sharp to read it, and gets it wrong in blocks
    float puffs(vec3 p, float s) { float l = gSharp + log2(s), z = p.z * 5.0, i = floor(z), f = z - i; f = f * f * (3.0 - 2.0 * f); return mix(textureLod(uNoise, p.xy + i * vec2(0.37, 0.61), l).r, textureLod(uNoise, p.xy + (i + 1.0) * vec2(0.37, 0.61), l).r, f); }
    float billows(vec3 u) { vec3 w = TURN * (u * 0.55 + uAge.z - vec3(0.0, uAge.x * 0.03, 0.0)); float a = abs(puffs(w, 0.55) - 0.5), b = abs(puffs(w.yzx * 2.3 + a * 0.3, 1.27) - 0.5), c = abs(puffs(w.zxy * 5.6, 3.1) - 0.5); return (a - 0.10) * 1.5 + (b - 0.10) * 0.9 + (c - 0.10) * 0.45; } // round lumps with sharp creases between them
    float body(vec3 u, bool fine) { // above 0 inside it
      if (uLook.w > 1.5) { // water: jets that run up it, widest at the foot, with a torn crown
        float h = u.y * 0.5 + 0.5, r = length(u.xz), n = puffs(TURN * vec3(u.x * 0.34, u.y * 0.10 - uAge.x * 0.03, u.z * 0.34) + uAge.z, 0.34) - 0.5, m = fine ? puffs(TURN * vec3(u.x * 1.1, u.y * 0.34 - uAge.x * 0.06, u.z * 1.1) + uAge.z, 1.1) - 0.5 : 0.0;
        return min(0.70 - 0.36 * pow(h, 0.7) + 0.30 * exp(-h * 16.0) - r + (n * 1.0 + m * 0.75) * (0.35 + 0.55 * h) - 0.9 * smoothstep(0.62, 1.1, h + n * 1.1) - 1.35 * uAge.y * uAge.y, 1.5 * (0.98 - r));
      }
      vec3 q = u; float base = uLook.w * smoothstep(0.2, -1.0, u.y); q *= 0.21; q.y -= uAge.x * 0.018; q += uAge.z;
      q = TURN * q; float n = puffs(q, 0.21) - 0.5, m = fine ? puffs(q.zxy * 3.1 + 3.1, 0.65) - 0.5 : 0.0, r = length(u); return min(0.80 - (uLook.x > 1.6 ? 0.30 * smoothstep(0.6, 1.0, r) - 0.15 : 0.0) - r * (1.0 - 0.3 * base) + (n * 1.25 + m * 0.75) * uLook.y * (1.0 + 0.9 * uAge.y) - (uLook.x > 1.0 ? 0.38 : 0.75) * uAge.y * uAge.y - 0.62 * smoothstep(0.35, 1.0, uAge.y), min(1.6 * (0.74 + 1.15 * n + 0.45 * m - r), 4.0 * (0.98 - r))); // it billows out to its edge, which is no perfect ball, and in the end it comes apart into wisps, so that no round edge is left of it
    }
    void main() {
      gSharp = log2(512.0 * max(0.05, length(fwidth(vP)) / uBox.x)); vec3 eye = cameraPosition - uAt, rd = normalize(vP - eye), inv = 1.0 / rd, a = (-uBox - eye) * inv, b = (uBox - eye) * inv, lo = min(a, b), hi = max(a, b);
      float t0 = max(max(max(lo.x, lo.y), lo.z), 0.0), t1 = min(min(hi.x, hi.y), hi.z), dt = (t1 - t0) / 26.0; if (dt <= 0.0) discard;
      float t = t0 + dt * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uAge.x * 9.0) * 43758.5453), left = 1.0; vec3 c = vec3(0.0);
      float pale = uLook.x > 1.0 && uLook.x < 2.0 ? smoothstep(0.06, 0.52, uAge.y) : 0.0; // black smoke only at the moment of the hit: it turns light grey as it spreads, then it is gone
      float fuel = step(2.0, uLook.x), thin = fuel * smoothstep(0.12, 0.75, uAge.y); // the smoke of burning fuel thins out in clumps. Faded all at once it was a smooth dark ball one could see through
      for (int i = 0; i < 26; i++, t += dt) {
        vec3 p = eye + rd * t, u = p / uBox; if ((uLook.w < 1.5 && dot(u, u) > 1.0) || uAt.y + p.y < uFloor) continue; float e = body(u, true); if (e <= 0.0) continue;
        float lump = 0.0, relief = 0.0; if (fuel > 0.5) { lump = billows(u); relief = lump - billows(u + uSun * 0.07); e += lump * 0.55 * (0.5 + thin) - 0.05 * thin; if (e <= 0.0) continue; }
        float thick = smoothstep(0.0, mix(0.30, 0.16 + 0.30 * thin, fuel), e) * uLook.z * mix(1.0, 0.12 + 1.5 * smoothstep(-0.12, 0.14, lump), thin) * (1.0 - 0.72 * thin) * smoothstep(0.0, max(1.5, uBox.y * 0.35), uAt.y + p.y - uFloor), k = 1.0 - exp(-thick * dt / uBox.x * 9.0);
        float shade = exp(-3.2 * max(0.0, body(u + uSun * 0.26, false))), lit = clamp(shade * 0.8 + 0.2 * (0.5 + 0.5 * u.y) + lump * 0.9 + relief * 2.6, 0.0, 1.0);
        vec3 smoke = mix(mix(vec3(0.42, 0.46, 0.51), vec3(0.97, 0.95, 0.92), lit), mix(vec3(0.075, 0.07, 0.068), vec3(0.44, 0.41, 0.38), lit), min(1.0, uLook.x)); float black = clamp(uLook.x - 1.0, 0.0, 1.0); smoke = mix(smoke, mix(vec3(0.018, 0.017, 0.017), vec3(0.20, 0.185, 0.175) * (1.0 + 0.35 * fuel), lit * lit), black); smoke = mix(smoke, mix(vec3(0.34, 0.355, 0.375), vec3(0.76, 0.765, 0.77), lit), pale) * uAir * uDusk;
        float spots = smoothstep(0.44, 0.60, puffs(u.zxy * 0.55 + uAge.z * 3.0 + vec3(0.0, -uAge.x * 0.04, 0.0), 0.55)), heat = uAge.w * mix(0.12 + 2.1 * e, (0.45 + 1.2 * e) * mix(1.0, 1.5 * spots, smoothstep(2.3, 1.6, uAge.w)), smoothstep(1.55, 1.75, uLook.x)) - 0.2; heat = clamp(heat + (puffs(u * 0.4 + uAge.z * 2.0 + vec3(0.0, -uAge.x * 0.05, 0.0), 0.4) - 0.5) * 1.6 * smoothstep(0.0, 0.5, uAge.w) * smoothstep(1.9, 0.8, uAge.w), 0.0, 1.5);
        vec3 fire = mix(mix(vec3(0.55, 0.09, 0.015), vec3(1.0, 0.45, 0.09), smoothstep(0.1, 0.5, heat)), vec3(1.25, 1.05, 0.72), smoothstep(0.55, 1.15, heat));
        c += left * k * mix(smoke, fire, smoothstep(0.03, 0.30, heat)); left *= 1.0 - k; if (left < 0.02) break;
      }
      float cover = (1.0 - left) * smoothstep(1.0, uLook.w > 1.5 ? 0.45 : uLook.x > 2.0 ? 0.55 : uLook.x > 1.0 ? 0.25 : 0.7, uAge.y); if (cover < 0.004) discard; c /= max(1.0 - left, 1e-3);
      gl_FragColor = vec4(mix(uFog, c, exp(-pow(vD * uFogDensity, 2.0))) * vM, cover * min(1.0, vM * 1.6));
    }`,
};

// One of them for something else to drive, seconds by seconds. clear: seen from kilometres away through thin air, so no haze over it
export function createBurst(order = 5.95, clear = false) {
  const u = { ...shared, uBox: { value: new THREE.Vector3(1, 1, 1) }, uAt: { value: new THREE.Vector3() }, uAge: { value: new THREE.Vector4() }, uLook: { value: new THREE.Vector4() }, uFloor: { value: 0 } }; if (clear) u.uFogDensity = { value: 0 };
  const o = new THREE.Mesh(box, glows(new THREE.ShaderMaterial({ ...shaders, uniforms: u, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide }))); o.frustumCulled = false; o.visible = false; o.renderOrder = order; return { o, u, t: 1e9, life: 1 };
}

export function createFireballs(scene, fx, plumes, shimmer = null) {
  const pool = Array.from({ length: MANY }, () => { const b = createBurst(); scene.add(b.o); return b; });
  let next = 0; const bits = [];
  // size: metres across when it has grown, half. heat: how long it burns, seconds. tall: height for its width. vx, vz: how fast what blew up sails on, so that the fire stays with it and only the smoke is left behind
  function ball(x, y, z, { size, life = 5, heat = 0.6, dark = 0.8, torn = 1, thick = 1, tall = 1, rise = 1.6, ground = 0, quick = 7, vx = 0, vz = 0 }) {
    const b = pool[next++ % MANY]; Object.assign(b, { high: 0, x, y, z, vx, vz, size, life, heat, tall, rise, quick, t: 0 }); b.u.uAge.value.z = Math.random() * 9; b.u.uLook.value.set(dark, torn, thick, ground); b.u.uFloor.value = api.floor?.(x, y, z) ?? 0; b.o.visible = true; put(b, 0); if (size >= 7 && ground < 2 && shimmer) shimmer.burst(x, y, z, size);
  }
  function put(b, dt) {
    b.t += dt; if (b.t > b.life) { b.o.visible = false; return; } const u = b.u, r = b.size * (0.25 + 0.75 * (1 - Math.exp(-b.t * b.quick)) + 0.32 * (1 - Math.exp(-b.t * 0.5)));
    u.uBox.value.set(r, r * b.tall, r); const on = 2 * (1 - Math.exp(-b.t / 2)), wind = b.vx || b.vz ? 0.5 : 1.5; u.uAt.value.set(b.x + wind * b.t + b.vx * on, b.y + b.rise * b.t + (b.tall > 1 ? r * b.tall * 0.62 : 0), b.z + b.vz * on); b.o.position.copy(u.uAt.value); // the position is only used to sort it among the others
    if (b.high) { const h = Math.max(2, b.high * (1 - (1 - b.t / b.top) ** 2)) * 0.5, w = b.size * (0.45 + 0.55 * (1 - Math.exp(-b.t * 2.2)) + 0.05 * b.t); u.uBox.value.set(w, h, w); u.uAt.value.set(b.x + 0.8 * b.t, h - 0.5, b.z); b.o.position.copy(u.uAt.value); } // thrown up, and it falls back
    const k = u.uAge.value; k.x = b.t; k.y = b.t / b.life; k.w = 2.5 * Math.exp(-b.t / b.heat);
  }
  // Water thrown up by a blast under it. high: metres
  function column(x, z, high, wide) { const top = Math.sqrt(high / 4.9); ball(x, 0, z, { size: wide, life: top * 1.75, heat: 0.01, dark: 0, thick: 1.5, ground: 2 }); const b = pool[(next - 1) % MANY]; b.high = high; b.top = top; put(b, 0.02); }
  // Hot pieces thrown out, each with a thin trail of its own that bends towards the sea
  function pieces(x, y, z, n, from, to, vx = 0, vy = 0, vz = 0, kind = 'shard') {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, c = rand(-0.75, 1), s = Math.sqrt(1 - c * c), v = rand(from, to); bits.push({ x, y, z, vx: vx + Math.cos(a) * s * v, vy: vy + c * v, vz: vz + Math.sin(a) * s * v, t: 0, life: rand(0.7, 1.9), kind }); }
  }
  const sparks = (x, y, z, n, v, life = 0.6) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, c = rand(-1, 1), s = Math.sqrt(1 - c * c), q = v * rand(0.3, 1); fx.emit('tracer', x, y, z, Math.cos(a) * s * q, c * q, Math.sin(a) * s * q, rand(0.25, 0.6), life * rand(0.4, 1.2), 0, 0.95); }
    for (let i = 0; i < n * 0.35; i++) { const a = Math.random() * 6.283, q = v * rand(0.08, 0.4); fx.emit('tracer', x, y, z, Math.cos(a) * q, v * rand(0.1, 0.55), Math.sin(a) * q, rand(0.08, 0.26), rand(1.2, 3), 0, 1); } // and some that are thrown up and rain down slowly
  };
  const KINDS = {
    intercept(x, y, z, e) { // a missile hit by another: a hard flash, its fuel burning off, and pieces everywhere
      fx.flash(x, y, z, 90000, 0.35, 0xfff2dc); fx.emit('glow', x, y, z, 0, 0, 0, 46, 0.1, 0.6, 0.9); const h = e?.h ?? 0, v = 34;
      ball(x, y, z, { size: 15, life: 8, heat: 0.42, dark: 1.5, torn: 1.15 }); ball(x + Math.sin(h) * 9, y - 1, z - Math.cos(h) * 9, { size: 10, life: 6.5, heat: 0.55, dark: 1.5, torn: 1.25, quick: 4 }); // the fire leaves dark grey smoke, which thins out by itself
      sparks(x, y, z, 70, 75, 0.8); pieces(x, y, z, 14, 25, 75, Math.sin(h) * v, 0, -Math.cos(h) * v);
    },
    puff(x, y, z) { // one that missed blows itself up
      fx.flash(x, y, z, 9000, 0.2, 0xfff0d8); fx.emit('glow', x, y, z, 0, 0, 0, 13, 0.08, 0.6, 1); ball(x, y, z, { size: 6, life: 5.5, heat: 0.16, dark: 1.3, torn: 1.2 }); sparks(x, y, z, 26, 60, 0.45); pieces(x, y, z, 5, 25, 55);
    },
    pop(x, y, z) { // a rocket on a ship's deck
      fx.flash(x, y, z, 30000, 0.3); fx.emit('glow', x, y, z, 0, 0, 0, 18, 0.08, 0.6, 1); ball(x, y + 1.5, z, { size: 7.5, life: 8, heat: 0.4, dark: 1.8, rise: 2.4, torn: 1.1 }); sparks(x, y, z, 40, 45, 0.7); pieces(x, y, z, 6, 15, 40);
    },
    air(x, y, z) {
      fx.flash(x, y, z, 90000, 0.5); fx.emit('glow', x, y, z, 0, 0, 0, 60, 0.1, 0.6, 1); ball(x, y + 2, z, { size: 18, life: 11, heat: 0.55, dark: 1.95, rise: 3, torn: 1.2 }); ball(x + rand(-6, 6), y + 7, z + rand(-6, 6), { size: 14, life: 14, heat: 0.7, dark: 1.85, rise: 4.6, quick: 2.5, torn: 1.25 }); sparks(x, y, z, 90, 70, 0.9); pieces(x, y, z, 12, 20, 60);
    },
    land(x, y, z) { // a warhead against rock: fire, a crown of earth thrown up and out, and a column of smoke and dust
      fx.flash(x, y + 4, z, 15000, 0.5); fx.emit('glow', x, y + 4, z, 0, 0, 0, 74, 0.1, 0.6, 1);
      ball(x, y + 6, z, { size: 21, life: 9, heat: 0.55, dark: 0.85, rise: 3.6, torn: 1.15 }); ball(x, y, z, { size: 15, tall: 2.4, life: 13, heat: 0.35, dark: 0.7, rise: 0.8, ground: 1, quick: 2.2, torn: 1.25 });
      for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28, v = rand(6, 40), q = rand(3, 13); fx.emit('soot', x + Math.cos(a) * q, y + rand(1, 9), z + Math.sin(a) * q, Math.cos(a) * v, rand(12, 50) * (1 - v / 90), Math.sin(a) * v, rand(0.6, 2), rand(1, 2.4), 2, 0.55); } // earth thrown out
      sparks(x, y + 2, z, 60, 60, 0.9); pieces(x, y + 2, z, 16, 25, 70, 0, 14, 0, 'clod');
    },
  };
  KINDS.deck = KINDS.air;
  const was = fx.explosion; fx.explosion = (x, y, z, kind, e) => { const k = KINDS[kind] ?? (kind !== 'nuclear' && y > 1 ? KINDS.air : null); if (k) k(x, y, z, e); else was(x, y, z, kind); };
  fx.onColumn = (x, z, k) => { if (k > 0.35) column(x, z, 42 * k, 19 * Math.sqrt(k)); };
  const api = { // floor(x, y, z): how high the flight deck is there, or 0, set by stage.js
    ball, column, floor: null, pieces, sparks, samples: () => [pool[0].o],
    update(dt) {
      for (const b of pool) if (b.o.visible) put(b, dt);
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i], drag = Math.exp(-dt * 0.9); b.t += dt; b.vx *= drag; b.vz *= drag; b.vy = b.vy * drag - 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const v = Math.hypot(b.vx, b.vy, b.vz) || 1;
        if (b.t > b.life || b.y < 0) { bits.splice(i, 1); continue; } plumes.lay(b, b.x, b.y, b.z, b.vx / v, b.vy / v, b.vz / v, b.kind, Math.min(1, b.t * 5) * (1 - b.t / b.life) ** 0.7); if (b.kind === 'shard' && b.t < b.life * 0.6) fx.emit('glow', b.x, b.y, b.z, 0, 0, 0, 0.9 * (1 - b.t / b.life), 0.03, 0, 1);
      }
    },
    clear() { bits.length = 0; for (const b of pool) b.o.visible = false; },
  };
  return api;
}
