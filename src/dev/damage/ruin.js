// Machines that were hit, as they are seen in the rooms. The machines themselves are changed by the shader of the room (soaked.js, HURT): destroyed sheet metal is buckled, and what carried current is sooted, nothing else, as
// nothing else burned. Here is only what comes out of them: smoke for the first minute and sparks where there was current. It is made from the name of the machine, so it is the same for everybody
import * as THREE from 'three';
import next from '../boats/next.js';
import { ZONES } from '../aboard/zones.js';
import { seeded } from './chance.js';
import { NOISE, BADS } from './soaked.js';
import { partOf, stateOf, waterOver } from './read.js';

const AMOUNT = { damaged: 0.34, disabled: 0.66, mending: 0.6, tended: 0.3, destroyed: 1 }, OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const LIVE = /^(desk|screen|racks|switches|computers|cabinets|helm|generator|battery|chillers|plot|table|radio|motor|pumps|sonar)/, name = (id) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7), MOST = 6;
const FLOORS = [2.9, 0.35, -2.2], own = new Map(next.parts.map((p) => [p.id, p]));
export const zoneOf = (p) => ZONES.find((z) => !z.out && z.room === p.room && p.at[1] >= z.box[2] && p.at[1] < z.box[3] && p.at[2] >= z.box[4] && p.at[2] < z.box[5])?.id ?? ZONES.find((z) => !z.out && z.room === p.room)?.id ?? null;
/** The machines of a room that show damage, the worst first: [{ id, much, bounds }] */
export function hurtIn(me, zone) {
  const p = me?.dm?.p; if (!p) return []; const out = []; for (const id of Object.keys(p)) { const o = partOf(id); if (!o || !own.has(id) || zoneOf(o) !== zone) continue; const s = stateOf(me, id); if (AMOUNT[s] && !me.dm.wo?.includes(id) /* what has only been in water isn't burnt */) out.push({ id, much: AMOUNT[s], bounds: o.bounds }); } return out.sort((a, b) => b.much - a.much).slice(0, BADS);
}
// The side of a machine that people see: the one with the most free air before it
function faceOf(b, solid) {
  const c = [0, 1, 2].map((i) => (b[i] + b[i + 3]) / 2), h = [0, 1, 2].map((i) => (b[i + 3] - b[i]) / 2); let best = null; for (const [i, s] of [[0, -1], [0, 1], [2, -1], [2, 1]]) { const j = 2 - i; let free = 0; for (const far of [0.25, 0.5, 0.8]) for (const k of [-0.5, 0, 0.5]) { const p = [...c]; p[i] += s * (h[i] + far); p[j] += k * h[j]; if (!solid(...p) && Math.hypot(p[0], p[1]) < 5.5) free++; } free += h[j] * 0.5; if (i === 0 && Math.abs(c[0]) > 1.2 && Math.sign(c[0]) === s) free -= 5; /* nobody gets between it and the hull */ if (!best || free > best.free) best = { free, i, j, s, wide: h[j], out: c[i] + s * h[i], mid: c[j], low: b[1], high: b[4] }; } return best;
}
/** Where smoke and sparks come out of a destroyed machine: the middle of its free side. In the boat's metres */
export function ventOf(b, solid) { const f = faceOf(b, solid), from = [0, f.low + (f.high - f.low) * 0.7, 0], side = [0, 0, 0]; from[f.j] = f.mid; from[f.i] = f.out + f.s * 0.05; side[f.i] = f.s; return { from, side, wide: f.wide }; }
/** Only what carried current burns: soot belongs there and nowhere else */
export const burns = (id) => LIVE.test(id);

export function createRuins(group, { lit, clock, solid }) {
  const made = new Map(), since = new Map();
  // Smoke and sparks: squares that face the eye, each with four numbers of its own
  const many = (n, seed) => { const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(), r = seeded(seed), a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = r(); g.index = q.index; g.attributes.position = q.attributes.position; g.setAttribute('aRand', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; return g; }, puff = many(26, 11), spark = many(46, 12);
  const smoke = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uLit: lit, uT: clock, uAt: { value: new THREE.Vector3() }, uSide: { value: new THREE.Vector3() }, uWide: { value: 1 }, uMuch: { value: 0 }, uTop: { value: 2 } },
    vertexShader: 'attribute vec4 aRand; uniform vec3 uAt, uSide; uniform float uT, uWide, uMuch, uTop; varying vec2 vU; varying float vA, vS; void main() { float k = fract(uT * (0.10 + 0.05 * aRand.y) + aRand.x), up = min(k * 2.4, uTop); vec3 a = vec3(uSide.z, 0.0, uSide.x); vec3 p = uAt + a * (aRand.z - 0.5) * uWide * (1.4 + up * 0.5) + uSide * (0.06 + 0.35 * k + 0.25 * max(0.0, k * 2.4 - uTop)) + vec3(0.12 * sin(uT * 0.6 + aRand.w * 9.0), up, 0.12 * cos(uT * 0.5 + aRand.z * 9.0)); float s = (0.16 + 0.75 * k) * (0.7 + 0.6 * aRand.w); vec3 x = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); float c = cos(aRand.y * 6.3 + k), d = sin(aRand.y * 6.3 + k); vec2 q = vec2(position.x * c - position.y * d, position.x * d + position.y * c); vU = position.xy * 2.0; vS = aRand.w; vA = uMuch * smoothstep(0.0, 0.12, k) * (1.0 - k) * (1.0 - k) * step(aRand.y, 0.35 + uMuch); gl_Position = projectionMatrix * viewMatrix * vec4(p + (x * q.x + y * q.y) * s, 1.0); }',
    fragmentShader: `varying vec2 vU; varying float vA, vS; uniform vec3 uLit; ${NOISE} void main() { float d = dot(vU, vU); if (d > 1.0) discard; float n = noise3(vec3(vU * 1.6 + vS * 20.0, vS * 9.0)) * 0.65 + noise3(vec3(vU * 4.2 + vS * 11.0, 2.0)) * 0.35; gl_FragColor = vec4(uLit * mix(0.07, 0.20, n), vA * smoothstep(1.0, 0.15, d) * smoothstep(0.15, 0.75, n) * 0.62); ${OUT} }` });
  const sparks = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAt: { value: new THREE.Vector3() }, uSide: { value: new THREE.Vector3() }, uWide: { value: 1 }, uAge: { value: 9 } },
    vertexShader: 'attribute vec4 aRand; uniform vec3 uAt, uSide; uniform float uWide, uAge; varying vec2 vU; varying float vA; vec3 at(float t) { vec3 a = vec3(uSide.z, 0.0, uSide.x), v = uSide * (0.5 + 2.2 * aRand.x) + a * (aRand.y - 0.5) * 3.0 + vec3(0.0, 0.3 + 2.0 * aRand.z, 0.0); return uAt + a * (fract(aRand.w * 7.0) - 0.5) * uWide * 0.3 + v * (1.0 - exp(-t * 2.2)) / 2.2 - vec3(0.0, 4.4 * t * t, 0.0); } void main() { float life = 0.25 + 0.55 * aRand.w, t = min(uAge, life); vec4 p = viewMatrix * vec4(at(t), 1.0), q = viewMatrix * vec4(at(max(0.0, t - 0.022)), 1.0); vec2 d = p.xy - q.xy; d = length(d) > 1e-4 ? normalize(d) : vec2(0.0, 1.0); vec4 m = mix(q, p, position.y + 0.5); m.xy += vec2(d.y, -d.x) * position.x * 0.007; vU = position.xy * 2.0; vA = uAge < life ? 1.0 - t / life : 0.0; gl_Position = projectionMatrix * m; }',
    fragmentShader: `varying vec2 vU; varying float vA; void main() { if (vA <= 0.0) discard; gl_FragColor = vec4(mix(vec3(1.0, 0.32, 0.06), vec3(1.0, 0.85, 0.6), vA) * (1.0 - abs(vU.x)) * vA * 5.0, 1.0); ${OUT} }` });
  function make(id, b) { const w = ventOf(b, solid), o = { id, smoke: new THREE.Mesh(puff, smoke()), sparks: burns(id) ? new THREE.Mesh(spark, sparks()) : null, next: 0.4, age: 9, at: w.from, r: seeded(name(id) + 1) }; for (const m of [o.smoke, o.sparks]) if (m) { m.frustumCulled = false; m.renderOrder = 6; m.visible = false; m.material.uniforms.uAt.value.set(...w.from); m.material.uniforms.uSide.value.set(...w.side); m.material.uniforms.uWide.value = w.wide * 2; group.add(m); } const over = FLOORS.filter((y) => y > w.from[1]).at(-1) ?? 5.4; o.smoke.material.uniforms.uTop.value = Math.max(0.15, over - 0.25 - w.from[1]); return o; }
  const drop = (o) => { group.remove(o.smoke); o.smoke.material.dispose(); if (o.sparks) { group.remove(o.sparks); o.sparks.material.dispose(); } };
  return {
    made, make,
    // m: the boat of the snapshot; rooms: those that are loaded; see: names of the zones in view
    step(dt, m, rooms, see, first) {
      const p = m?.dm?.p ?? {}; for (const id of Object.keys(p)) if (p[id] === 3 && !since.has(id)) since.set(id, first ? 99 : 0); for (const [id, t] of since) if (p[id] !== 3) since.delete(id); else since.set(id, t + dt);
      const want = new Set(); for (const o of rooms.made.values()) { const l = hurtIn(m, o.id), u = o.room.uniforms, n = u.uBads.value; u.uBads.value = l.length; l.forEach((q, i) => { const b = q.bounds; u.uBad.value[i * 2].set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2, q.much); u.uBad.value[i * 2 + 1].set((b[3] - b[0]) / 2, (b[4] - b[1]) / 2, (b[5] - b[2]) / 2, (burns(q.id) ? 1 : -1) * (1 + (name(q.id) % 97) / 7)); }); if (n !== l.length) o.room.stale = true; if (see(o.id)) for (const q of l) if (q.much === 1 && want.size < MOST) { want.add(q.id); if (!made.has(q.id)) made.set(q.id, make(q.id, q.bounds)); } }
      for (const [id, o] of made) { if (!since.has(id)) { drop(o); made.delete(id); continue; } const on = want.has(id), t = since.get(id), dry = waterOver(m, o.at) === 0; const much = dry ? Math.min(1, t * 0.7) * Math.exp(-Math.max(0, t - 12) / 22) : 0; o.smoke.visible = on && much > 0.02; o.smoke.material.uniforms.uMuch.value = much; if (!o.sparks) continue; o.age += dt; if ((o.next -= dt) <= 0) { o.age = 0; o.next = t < 20 ? 0.25 + o.r() * 1.6 : t < 90 ? 3 + o.r() * 9 : 1e9; } o.sparks.visible = on && dry && o.age < 0.85; o.sparks.material.uniforms.uAge.value = o.age; }
    },
    clear() { for (const o of made.values()) drop(o); made.clear(); since.clear(); },
    dispose() { this.clear(); puff.dispose(); spark.dispose(); },
  };
}
