// The white water round a fast ship: the wave its bow throws up, the wash along its sides, the two arms that spread out behind and the
// long foaming track astern. All of it lies on the sea, moves with the waves and stays where it was made. It grows with the ship's speed.
import * as THREE from 'three';
import { shared, waveHeight, greatAt, rolling, SURFACE_GLSL, SEEN } from './water.js';

// A ship's waterline, here the destroyer's: metres from its middle to the stem and stern, half its width `s` metres behind the stem, and how deep it sits
const LONG = 150;
export const DESTROYER = { stem: 71.75, long: LONG, draught: 6.4, half: (s) => (s < 72 ? 10.2 * (1 - (1 - Math.max(0, s) / 72) ** 2) : 10.2 - 2 * Math.min(1, Math.max(0, (s - 110) / 45))) };
// Everything below is drawn for a ship of that size. A larger one makes the same pattern, only larger: `S` is how many times
export const sizeOf = (hull) => hull.long / LONG;

const ROWS = 132, COLS = 29, GAP = 5, LIFE = 62; // a row of points every GAP metres (a little more for a larger ship), kept for LIFE seconds
const ALONG = 48, ACROSS = 10, REACH = 56; // the net of the bow wave, on each side, and how far aft it goes
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
// How hard a ship pushes the water: nothing below 2 m/s, 1 at full speed
export const pushAt = (v) => clamp((v - 2) / 12.5, 0, 1.1);
// The bow wave from the hull outwards: how far out, and how high. It climbs the side, curls over and falls back into the sea
const CURL = [[-0.12, 0.7], [0.02, 0.95], [0.16, 1.04], [0.32, 1], [0.5, 0.82], [0.68, 0.58], [0.86, 0.33], [1.06, 0.13], [1.35, 0.03], [1.7, 0]];

const LACE = /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime, uUnder, uFogDensity, uLight; uniform vec3 uFog, uSun, uAir; varying vec3 vW; varying vec2 vP; ${SEEN}
  // Foam on water: a froth where there is much of it, a net with ever wider holes as it thins out
  float lace(vec2 p, float much) {
    vec2 warp = vec2(texture2D(uNoise, p / 37.0).r, texture2D(uNoise, p / 37.0 + 0.41).r) - 0.5;
    float a = texture2D(uNoise, p / 19.0 + warp * 0.35).g, b = texture2D(uNoise, mat2(0.8, -0.6, 0.6, 0.8) * p / 7.3 + warp * 0.6 + uTime * 0.004).g, c = texture2D(uNoise, p / 2.9 - uTime * 0.01).b;
    float n = a * 0.42 + b * 0.38 + c * 0.20; float low = 0.70 - 0.62 * much; return smoothstep(low, low + 0.16 + 0.10 * much, n) * smoothstep(0.0, 0.10, much);
  }
  vec4 onSea(vec3 col, float a) {
    float dist = distance(vW, cameraPosition), f = exp(-pow(dist * uFogDensity, 2.0));
    if (uUnder > 0.5) { float s = seen(vW); return vec4(mix(uFog, vec3(0.36, 0.68, 0.76) * (0.45 + 0.55 * uLight), f) * s, a * 0.55 * min(1.0, s * 1.6)); } // from below it only dims the light
    return vec4(mix(uFog, col * uAir, f), a);
  }`;
// Drawn a little nearer than it is, more so far off, where the net of the sea is coarse and would cut through it
const NEARER = /* glsl */ `vec4 nearer(vec3 w, float by) { vec4 mv = viewMatrix * vec4(w, 1.0), q; float d = length(mv.xyz); q = projectionMatrix * mv; vec4 z = projectionMatrix * vec4(mv.xyz * (1.0 - min((by + d * d * 5e-5) / d, 0.3)), 1.0); q.z = z.z / z.w * q.w; return q; }`;

const trackMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, uMid: { value: new THREE.Vector2() } },
  vertexShader: /* glsl */ `
    attribute vec4 aWake; attribute vec3 aMore; uniform vec2 uMid; varying vec3 vW; varying vec2 vP; varying vec4 vWake; varying vec3 vMore; ${SURFACE_GLSL} ${NEARER}
    void main() {
      vP = position.xz; vWake = aWake; vMore = aMore; vec3 w = surface(vP, 1.0 - smoothstep(500.0, 2600.0, distance(vP, uMid)));
      float d = aWake.y, off = (abs(aWake.x) - (2.0 + 0.30 * d)) / (2.5 + 0.03 * d); w.y += exp(-pow(abs(off), 2.0)) * aWake.w * 1.1 * exp(-d / 110.0) * smoothstep(20.0, 60.0, d); // the arms are waves, they stand up a little
      vW = w; gl_Position = nearer(w, 0.35 + min(0.9, 0.1 * max(0.0, abs(aWake.x) - aMore.z))); // clear of the hull it may stand further off the sea, whose crests come through between its points
    }`,
  fragmentShader: /* glsl */ `
    varying vec4 vWake; varying vec3 vMore; ${LACE} // across, behind the stem, age, how hard the ship pushed | extra foam, fading at the end, half the width of the hull
    float bell(float x) { return exp(-pow(abs(x), 2.0)); }
    void main() {
      float L = abs(vWake.x), d = vWake.y, age = vWake.z, k = vWake.w, astern = max(0.0, d - ${LONG.toFixed(1)}), ragged = (texture2D(uNoise, vP / 61.0).r - 0.5) + (texture2D(uNoise, vP / 23.0).r - 0.5) * 0.5;
      float side = vMore.z, out_ = L - side, along = smoothstep(${(LONG + 8).toFixed(1)}, ${(LONG - 6).toFixed(1)}, d) * smoothstep(4.0, 16.0, d);
      // Along the hull: white where the bow wave falls back, thinner further aft
      float wash = along * (1.0 - smoothstep(0.0, 3.0 + 0.055 * d * (0.7 + ragged), out_)) * (0.48 + 0.55 * exp(-d / 60.0));
      // Astern: what the screws and the hull have churned up. It widens slowly and takes a long time to go
      float half_ = 8.0 + 2.6 * (1.0 - exp(-astern / 50.0)) + astern * 0.035 + ragged * (3.0 + astern * 0.04), core = (1.0 - along) * step(100.0, d) * (1.0 - smoothstep(half_ * 0.72, half_ * 1.12, L));
      float rolls = 0.88 + 0.12 * bell((L - half_ * 0.74) / (half_ * 0.2)), churn = core * rolls * (0.62 * exp(-astern / (40.0 + 95.0 * k)) + 0.60 * exp(-astern / (240.0 + 360.0 * k)));
      // The arms, broken up into short crests that lie one behind the other
      float arm = (L - (2.0 + 0.30 * d) - ragged * (1.0 + d * 0.03)) / (2.2 + 0.034 * d), crest = 0.62 + 0.38 * sin((d * 0.55 + L * 1.15) * 0.42 + ragged * 3.0), arms = bell(arm > 0.0 ? arm * 1.5 : arm * 0.75) * crest * (1.45 * exp(-d / (60.0 + 140.0 * k))) * smoothstep(6.0, 30.0, d);
      float rear = (L - (8.0 + 0.27 * astern) - ragged * (1.0 + astern * 0.03)) / (1.8 + 0.03 * astern); arms += step(1.0, astern) * bell(rear > 0.0 ? rear * 1.5 : rear * 0.8) * crest * 1.0 * exp(-astern / (45.0 + 110.0 * k));
      float power = smoothstep(0.0, 0.16, k) * (0.80 + 0.20 * k), much = (wash + churn + arms) * power, thrown = vMore.x * (1.0 - smoothstep(16.0, 30.0, L + ragged * 14.0)) * exp(-age / 14.0); much = clamp(max(much, thrown) , 0.0, 1.0);
      if (d < ${LONG.toFixed(1)} && out_ < -1.2 && vMore.x < 0.05) much = 0.0; // under the hull
      much *= smoothstep(0.0, 0.25, vMore.y);
      float foam = lace(vP, much), froth = max(core * power * exp(-astern / (140.0 + 220.0 * k)), min(1.0, much * 1.2)) * vMore.y; // fine bubbles below the foam make the water pale
      float n = texture2D(uNoise, vP / 9.0).r - texture2D(uNoise, (vP + uSun.xz * 1.6) / 9.0).r, light = clamp(0.70 + n * 2.2 + (texture2D(uNoise, vP / 3.1).b - 0.5) * 0.5, 0.0, 1.0);
      vec3 col = mix(vec3(0.27, 0.52, 0.58), mix(vec3(0.60, 0.71, 0.77), vec3(0.95, 0.97, 0.97), light), foam);
      float a = max(foam * 0.94, froth * 0.5) * (1.0 - smoothstep(0.86, 1.0, L / max(1.0, 13.0 + 0.36 * d))); if (a < 0.004) discard; gl_FragColor = onSea(col, a);
    }`,
});
const bowMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: shared,
  vertexShader: /* glsl */ `
    attribute vec4 aWake; varying vec3 vW; varying vec2 vP; varying vec4 vWake; varying vec3 vN; ${NEARER}
    void main() { vW = position; vP = aWake.xy; vWake = aWake; vN = normal; gl_Position = nearer(position, 0.12); }`,
  fragmentShader: /* glsl */ `
    varying vec4 vWake; varying vec3 vN; ${LACE} // where the foam in it is, x and z | behind the stem, 0 at the hull to 1 outside
    void main() {
      float s = vWake.z, o = vWake.w, hard = length(vN); vec3 N = normalize(vN), v = normalize(cameraPosition - vW); if (dot(N, v) < 0.0) N = -N;
      vec2 u = vP + (vec2(texture2D(uNoise, vP / 43.0).r, texture2D(uNoise, vP / 43.0 + 0.37).r) - 0.5) * 15.0; float streak = texture2D(uNoise, u / vec2(6.0, 9.0)).g * 0.6 + texture2D(uNoise, u / 2.7).b * 0.4;
      // Clear water where it is lifted at the stem, white from its lip down to where it breaks into the sea
      float white = smoothstep(0.5, 9.0, s) * (0.52 + 0.5 * smoothstep(0.05, 0.45, o)) + 0.35 * smoothstep(0.1, 0.3, o) * smoothstep(0.0, 3.0, s), foam = smoothstep(0.62 - white * 0.72, 0.98 - white * 0.62, streak);
      float light = clamp(0.62 + 0.42 * dot(N, uSun) + (streak - 0.5) * 0.7, 0.0, 1.0), fres = pow(1.0 - max(dot(N, v), 0.0), 4.0);
      vec3 water = mix(vec3(0.05, 0.25, 0.30), vec3(0.62, 0.74, 0.82), 0.12 + 0.7 * fres) + vec3(0.10, 0.22, 0.20) * max(0.0, dot(-v, uSun)), col = mix(water, mix(vec3(0.58, 0.70, 0.77), vec3(0.97, 0.98, 0.98), light), foam);
      float edge = smoothstep(1.0, 0.55, o + (streak - 0.5) * 0.9) * smoothstep(${REACH.toFixed(1)}, ${(REACH * 0.45).toFixed(1)}, s + (streak - 0.5) * 24.0) * smoothstep(0.0, 1.2, s), a = edge * mix(0.62, 0.97, foam);
      if (a < 0.01) discard; gl_FragColor = onSea(col, a);
    }`,
});

const grid = (rows, cols, sides, names) => {
  const g = new THREE.BufferGeometry(), n = rows * cols * sides, idx = [], out = {};
  for (const [name, size] of Object.entries({ position: 3, ...names })) { const a = new THREE.BufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); out[name] = a; }
  for (let m = 0; m < sides; m++) for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const a = m * rows * cols + r * cols + c; idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1); }
  g.setIndex(idx); return { g, ...out };
};

export function createWakes(scene) {
  const track = trackMaterial(), bow = bowMaterial(), all = new Map(), spare = [], g = { x: 0, z: 0 };
  const make = () => {
    const t = grid(ROWS, COLS, 1, { aWake: 4, aMore: 3 }), b = grid(ALONG, ACROSS, 2, { aWake: 4, normal: 3 }), w = { t, b, line: new THREE.Mesh(t.g, track), wave: new THREE.Mesh(b.g, bow), rows: [], gone: 0, D: 0, amp: 0, kick: 0 };
    for (const [m, order] of [[w.line, 5.1], [w.wave, 5.2]]) { m.frustumCulled = false; m.renderOrder = order; m.visible = false; scene.add(m); } return w;
  };
  spare.push(make(), make()); // made ahead of time, so that nothing has to be built in the middle of a fight
  // A deep blast's wave carries the water with it, and the foam on it: this is where the water at x, z belongs
  const home = (x, z, t) => { if (rolling()) { const a = greatAt(x, z, t); g.x = x - a.x * a.push; g.z = z - a.z * a.push; } else { g.x = x; g.z = z; } return g; };

  // Lays the track out: across it COLS points, wider the further back
  function layTrack(w, time) {
    const { position: P, aWake: A, aMore: M } = w.t, n = w.rows.length, S = w.S; let i = 0;
    for (let r = 0; r < ROWS; r++) {
      const q = w.rows[Math.min(r, n - 1)], a = w.rows[Math.max(0, Math.min(r, n - 1) - 1)], b = w.rows[Math.min(n - 1, r + 1)]; let dx = a.x - b.x, dz = a.z - b.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const d = (w.D - q.D) / S, wide = 13 + 0.36 * d, half = w.hull.half(d * S) / S, age = time - q.t, left = clamp((LIFE - age) / 25, 0, 1) * clamp((ROWS - 1 - r) / 14, 0, 1) * (r >= n - 1 ? 0 : 1);
      for (let c = 0; c < COLS; c++, i++) {
        const u = (c / (COLS - 1)) * 2 - 1, L = Math.sign(u) * Math.abs(u) ** 1.25 * wide; // closer together towards the middle
        P.setXYZ(i, q.x - dz * L * S, 0, q.z + dx * L * S); A.setXYZW(i, L, d, age, q.k); M.setXYZ(i, q.more, left, half);
      }
    }
    P.needsUpdate = A.needsUpdate = M.needsUpdate = true;
  }
  function layBow(w, o, h, time) {
    const { position: P, aWake: A, normal: N } = w.b, sin = Math.sin(h), cos = Math.cos(h), H = w.high, S = w.S, { stem: STEM, flare: F = 0.28 } = w.hull; let i = 0;
    for (let m = 0; m < 2; m++) { const side = m ? 1 : -1;
      for (let r = 0; r < ALONG; r++) {
        const s = REACH * (r / (ALONG - 1)) ** 1.35 * S, q = s - w.D, rough = 1 + 0.12 * Math.sin(q * 0.37 + m * 2) + 0.07 * Math.sin(q * 0.81 + m) + 0.05 * Math.sin(time * 3.1 + s * 0.4 + m * 3), a = H * smooth(-1.5, 6 * S ** 0.4, s) * Math.exp(-Math.max(0, s - 7 * S) / ((12 + 2.2 * H) * S)) * rough;
        const from = w.hull.half(s), out = 0.5 + s * 0.13 + a * 0.75, at = (L) => waveHeight(o.x + sin * (STEM - s) + cos * L * side, o.z - cos * (STEM - s) + sin * L * side, time);
        for (let c = 0; c < ACROSS; c++, i++) {
          const [e, y] = CURL[c], L = from + out * e + (e < 0.4 ? a * y * F : a * F * Math.max(0, 1 - (e - 0.4) * 1.4)), Y = at(L) + a * y + 0.12; // it follows the flare of the hull (metres out for each metre up)
          P.setXYZ(i, o.x + sin * (STEM - s) + cos * L * side, Y, o.z - cos * (STEM - s) + sin * L * side); A.setXYZW(i, L * side + m * 31, q - L * 0.9, Math.max(s / S, Math.min(s, 9)), clamp(e / 1.7, 0, 1));
        }
      }
    }
    P.needsUpdate = A.needsUpdate = true; w.b.g.computeVertexNormals(); N.needsUpdate = true;
  }

  return {
    // Once a frame for each ship. o: where it is drawn, h: heading, v: speed, dip: how deep the stem is in the sea, 1 as usual, 0 clear of it. hull: its waterline
    follow(key, o, h, v, dip, dt, time, hull = DESTROYER) {
      let w = all.get(key); if (!w) { w = spare.pop() ?? make(); w.rows.length = 0; w.D = 0; w.amp = w.kick = 0; all.set(key, w); } w.hull = hull; w.S = sizeOf(hull);
      const x = o.x + Math.sin(h) * hull.stem, z = o.z - Math.cos(h) * hull.stem, k = pushAt(v) * Math.min(1, dip * 1.6), at = home(x, z, time); let head = w.rows[0];
      if (!head) { w.rows.push({ x: at.x, z: at.z, D: 0, t: time, k, more: 0 }, { x: at.x - Math.sin(h), z: at.z + Math.cos(h), D: -1, t: time, k: 0, more: 0 }); head = w.rows[0]; }
      const next = w.rows[1], step = Math.hypot(at.x - next.x, at.z - next.z); if (step > 60) { w.rows.length = 0; this.follow(key, o, h, v, dip, dt, time, hull); return w; } // it has been put somewhere else
      Object.assign(head, { x: at.x, z: at.z, D: next.D + step, t: time, k }); w.D = head.D; w.h = h; w.seen = true;
      if (step > GAP * w.S ** 0.45) { w.rows.unshift({ ...head, more: 0 }); if (w.rows.length > ROWS) w.rows.pop(); }
      const push = pushAt(v), want = v < 2 ? 0 : (0.35 + 3.5 * push ** 1.25) * w.S ** 0.3 * (dip < 1 ? Math.max(0, dip * 1.4 - 0.4) : 1 + 0.55 * Math.min(1.2, dip - 1)); w.amp += (want - w.amp) * Math.min(1, dt * (want < w.amp ? 5 : 3)); w.kick = Math.max(0, w.kick - dt / 1.6); w.high = w.amp + 4.2 * w.kick * w.kick; // the bow coming down pushes up a wave of its own
      w.wave.visible = w.high > 0.12; if (w.wave.visible) layBow(w, o, h, time); return w;
    },
    // Foam where a hull has come down, `s` metres behind the stem
    churn(key, s, k) { const w = all.get(key); if (w && s < 60 * w.S) w.kick = Math.max(w.kick, k); if (w) for (const r of w.rows) { const d = Math.abs(w.D - r.D - s); if (d < 34 * w.S) r.more = Math.max(r.more, Math.min(1, k * 1.5) * (1 - (d / (34 * w.S)) ** 2)); } },
    height: (key) => all.get(key)?.amp ?? 0,
    // After the ships: what is left behind goes on fading, also when its ship is gone or out of sight
    update(time, camera) {
      track.uniforms.uMid.value.set(camera.x, camera.z);
      for (const [key, w] of all) {
        if (!w.seen) { w.wave.visible = false; w.amp = 0; } w.seen = false;
        while (w.rows.length > 2 && time - w.rows.at(-1).t > LIFE) w.rows.pop();
        const last = w.rows[0]; if (!last || time - last.t > LIFE || time < last.t - 1) { w.line.visible = false; w.rows.length = 0; all.delete(key); spare.push(w); continue; }
        w.line.visible = w.rows.length > 3 && w.rows.some((r) => r.k > 0.01 || r.more > 0); if (w.line.visible) layTrack(w, time);
      }
    },
    clear() { for (const w of all.values()) { w.line.visible = w.wave.visible = false; w.rows.length = 0; spare.push(w); } all.clear(); },
  };
}
