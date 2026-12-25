// The points of light a ping leaves on enemy submarines and on torpedoes. They cover the side that faced
// the ping and ride along for as long as the object can be seen. Once a submarine is lost they stay where
// it was, as a fading print of where it was last found.
import * as THREE from 'three';
import { clamp } from '../sim/constants.js';
import { shared } from './water.js';
import { WAVE_SPEED, LOOK } from './sonar.js';
import { createSubmarine, createTorpedo } from './submarine.js';
import { createWhale } from './traffic.js';

const SUBS = 3, FISH = 16, WHALES = 4; // the most of each that can be lit at once
const REGAIN = 45; // a print this close to its submarine catches hold of it again

// Points spread evenly over everything a model is made of
function cover(model, count) {
  model.updateMatrixWorld(true);
  const tris = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  let total = 0;
  model.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position, nor = o.geometry.attributes.normal, idx = o.geometry.index, turn = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < (idx ? idx.count : p.count); i += 3) {
      const [i0, i1, i2] = [0, 1, 2].map((k) => (idx ? idx.getX(i + k) : i + k));
      a.fromBufferAttribute(p, i0).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(p, i1).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(p, i2).applyMatrix4(o.matrixWorld);
      const area = b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
      if (!(area > 0)) continue;
      n.fromBufferAttribute(nor, i0).applyMatrix3(turn).normalize();
      total += area;
      tris.push({ to: total, a: a.clone(), b: b.clone(), c: c.clone(), n: n.clone() });
    }
  });
  const at = new Float32Array(count * 3), face = new Float32Array(count * 3), roll = new Float32Array(count);
  let t = 0;
  for (let i = 0; i < count; i++) {
    const want = ((i + Math.random()) / count) * total;
    while (t < tris.length - 1 && tris[t].to < want) t++;
    const q = tris[t]; let u = Math.random(), v = Math.random();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    a.copy(q.a).addScaledVector(b.copy(q.b).sub(q.a), u).addScaledVector(c.copy(q.c).sub(q.a), v).addScaledVector(q.n, 0.04);
    a.toArray(at, i * 3); q.n.toArray(face, i * 3); roll[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(at, 3));
  geo.setAttribute('aFace', new THREE.BufferAttribute(face, 3));
  geo.setAttribute('aRoll', new THREE.BufferAttribute(roll, 1));
  return geo;
}

// uFull: how near it must be for all its points to show. Further off fewer do, so they stay separate points.
const paint = (full, least) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { ...shared, uFrom: { value: new THREE.Vector3() }, uStart: { value: -1e6 }, uWorn: { value: 0 }, uPower: { value: 1 }, uFull: { value: full }, uLeast: { value: least } },
  vertexShader: /* glsl */ `
    attribute vec3 aFace; attribute float aRoll; varying float vB;
    uniform vec3 uFrom; uniform float uStart, uWorn, uPower, uFull, uLeast, uTime, uScale, uUnder, uSee;
    void main() {
      vec3 to = uFrom - position; float run = length(to), age = uTime - uStart - run / ${WAVE_SPEED.toFixed(1)}, facing = dot(aFace, to / run);
      vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = max(1.0, -mv.z), show = clamp(uFull * uFull / (d * d), uLeast, 1.0);
      if (age < 0.0 || uWorn >= 1.0 || uUnder < 0.5 || facing < 0.04 || aRoll > show) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vB = 0.0; return; }
      float lucky = fract(aRoll * 7919.0);
      vB = uPower * (1.35 * pow(1.0 - uWorn, 1.15) + 1.3 * exp(-age * 5.0)) * (0.45 + 0.75 * facing) * (0.6 + 0.9 * lucky * lucky);
      vB *= mix(1.0, 0.45, smoothstep(250.0, 600.0, uSee));
      mv.xyz *= 1.0 - min(0.02, 0.6 / d);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(0.13 * uScale / d, max(1.5, uScale / 560.0), 2.8);
    }`,
  fragmentShader: /* glsl */ `varying float vB; ${LOOK} void main() { gl_FragColor = vec4(echo(vB * 0.8) * dotShape() * vB, 1.0); }`,
});

export function createEchoes(scene, terrain, sonar) {
  // Rubber tiles soak up most of a ping, so a hull answers with few points for its size
  const subShape = cover(createSubmarine(), 2200), fishShape = cover(createTorpedo(), 700), whaleShape = cover(createWhale(false), 1500);
  const make = (geo, full, least) => { const o = new THREE.Points(geo, paint(full, least)); o.frustumCulled = false; o.renderOrder = 6; o.visible = false; scene.add(o); return o; };
  const free = { s: Array.from({ length: SUBS }, () => make(subShape, 230, 0.02)), t: Array.from({ length: FISH }, () => make(fishShape, 110, 0.4)), q: Array.from({ length: WHALES }, () => make(whaleShape, 160, 0.12)) };
  const lit = new Map(); // key of the object -> its print
  let ping = null; // your own latest one

  function drop(key) { const q = lit.get(key); if (!q) return; if (q.o) { q.o.visible = false; free[key[0]].push(q.o); } lit.delete(key); }
  function light(key, q, power) {
    q.o ??= free[key[0]].pop();
    if (!q.o) { lit.delete(key); return false; }
    q.o.updateMatrixWorld();
    const u = q.o.material.uniforms;
    u.uStart.value = q.start; u.uWorn.value = 0; u.uPower.value = power;
    return true;
  }
  const aim = (q) => { q.o.updateMatrixWorld(); q.o.material.uniforms.uFrom.value.copy(q.from).applyMatrix4(q.o.matrixWorld.clone().invert()); };

  return {
    ping(x, y, z) { ping = { from: new THREE.Vector3(x, y, z), start: shared.uTime.value, met: new Set() }; },
    // The host says a submarine answered, and where. The wave on screen is slower, so it lights up when that arrives.
    // A mine's ping gives its own place as `origin`.
    answer(id, pose, origin) {
      const wave = origin ? { from: new THREE.Vector3(origin.x, origin.y, origin.z), start: shared.uTime.value } : ping;
      if (!wave) return;
      const key = 's' + id, q = lit.get(key) ?? { o: null };
      const d = wave.from.distanceTo(pose);
      q.next = { pose, from: wave.from, start: wave.start, at: wave.start + Math.max(0, d - 60) / WAVE_SPEED, power: 1.7 - 0.5 * Math.min(1, d / 2600) };
      lit.set(key, q);
    },
    // A whale's own pulse lights up the side of it that you see. It wears off in `seconds`
    whale(id, eye, seconds) { lit.set('q' + id, { ...(lit.get('q' + id) ?? { o: null }), fresh: true, from: eye.clone(), start: shared.uTime.value - 60, until: shared.uTime.value + seconds, last: seconds }); },
    drop: (id) => drop('s' + id),
    // `objects` holds what is drawn just now, and `worn` how far the host says each submarine's print has faded
    update(objects, worn = []) {
      const now = shared.uTime.value;
      const wave = ping;
      if (wave && now - wave.start < 3) for (const [key, o] of objects) {
        if (key[0] !== 't' || wave.met.has(key)) continue;
        const d = o.position.distanceTo(wave.from);
        if (d > (now - wave.start) * WAVE_SPEED) continue;
        wave.met.add(key);
        if (terrain.lineBlocked(wave.from.x, wave.from.y, wave.from.z, o.position.x, o.position.y, o.position.z)) continue;
        const q = lit.get(key) ?? { o: null };
        Object.assign(q, { from: wave.from, start: wave.start, born: sonar.worn }); lit.set(key, q);
        if (light(key, q, 2.4)) { q.o.position.copy(o.position); q.o.quaternion.copy(o.quaternion); aim(q); }
      }
      for (const [key, q] of [...lit]) {
        const real = objects.get(key);
        if (key[0] === 'q') {
          if (now > q.until || (!real && !q.fresh)) { drop(key); continue; }
          if (!real) continue;
          if (q.fresh) { q.fresh = false; q.start = real.position.distanceTo(q.from) / -WAVE_SPEED + now; if (!light(key, q, 2.6)) continue; }
          q.o.position.copy(real.position); q.o.quaternion.copy(real.quaternion); q.o.scale.copy(real.scale); aim(q);
          q.o.material.uniforms.uWorn.value = clamp(1 - (q.until - now) / q.last, 0, 1);
        } else if (key[0] === 't') {
          if (!real) { drop(key); continue; }
          q.o.position.copy(real.position); q.o.quaternion.copy(real.quaternion);
          q.o.material.uniforms.uWorn.value = clamp(sonar.worn - q.born, 0, 1);
        } else {
          if (q.next && now >= q.next.at) {
            const n = q.next; q.next = null;
            Object.assign(q, { from: n.from, start: n.start, held: !!real, since: now });
            if (!light(key, q, n.power)) continue;
            if (real) { q.o.position.copy(real.position); q.o.quaternion.copy(real.quaternion); } else { q.o.position.copy(n.pose); q.o.rotation.set(n.pose.p, -n.pose.h, -n.pose.r); }
            aim(q);
          }
          if (!q.o) continue;
          if (real && (q.held || real.position.distanceTo(q.o.position) < REGAIN)) { q.held = true; q.o.position.copy(real.position); q.o.quaternion.copy(real.quaternion); } else q.held = false;
          if (!q.next && now - q.since > 0.4) { // the state shown runs a moment behind the host
            const w = worn.find((e) => String(e[0]) === key.slice(1));
            if (!w) { drop(key); continue; }
            q.o.material.uniforms.uWorn.value = w[1];
          }
        }
        q.o.visible = q.shown = true;
      }
    },
    show(under) { for (const q of lit.values()) if (q.o) q.o.visible = under && !!q.from && q.shown; },
    samples: () => [new THREE.Points(fishShape, free.t[0].material)],
    get lit() { return lit; },
    clear() { for (const key of [...lit.keys()]) drop(key); ping = null; },
  };
}
