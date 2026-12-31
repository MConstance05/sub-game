// Flags in the wind: they stream the way the air passes over the ship, from the wind and from its own speed together, hang lower the slower that is, and ripple. The cloth
// is moved here and not on the graphics card, because it is only a few hundred corners, and so it needs no program of its own
import * as THREE from 'three';
import { wrapAngle } from '../sim/constants.js';

const WIND = [6.2, 2.4], TURNS = Math.PI * 20, cloth = new WeakMap(), swing = new WeakMap(); // metres a second, the way the waves run and the smoke of the nuclear cloud drifts
// The air as it passes over a ship: how fast, and the way it goes, turned from the ship's stern
export function airOver(h, v) {
  const x = WIND[0] - Math.sin(h) * v, z = WIND[1] + Math.cos(h) * v; return { speed: Math.hypot(x, z), to: Math.atan2(x * Math.cos(h) + z * Math.sin(h), -x * Math.sin(h) + z * Math.cos(h)) };
}
// How fast a ripple runs along a cloth of this length, radians a second. A small flag flutters, a large one rolls
const pace = (speed, long) => (3 + Math.min(speed, 22) * 0.75) / Math.sqrt(long);
function ripple(geo, t, speed) {
  let c = cloth.get(geo); if (!c) {
    const p = geo.attributes.position, n = geo.attributes.normal, at = [], side = []; let long = 0; for (let i = 0; i < p.count; i++) { at.push(p.getX(i), p.getY(i), p.getZ(i)); side.push(Math.sign(n.getX(i)) || 1); long = Math.max(long, p.getZ(i)); }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(at.length), 3).setUsage(THREE.DynamicDrawUsage)); cloth.set(geo, (c = { at, side, long, t, speed, run: 0 }));
  } else {
    if (c.t === t) return; // all ships share it
    // The ripple is carried on from where it was. Worked out from the clock instead (pace times seconds since the start), any small change of speed, and the host rounds it to steps, threw it forwards or back
    // by more the longer the match had lasted: the flags raced while the ship sped up, and stuttered while it slowed down
    const dt = Math.min(0.25, Math.max(0, t - c.t)); c.speed += (speed - c.speed) * (1 - Math.exp(-dt * 1.2)); c.run = (c.run + pace(c.speed, c.long) * dt) % TURNS; c.t = t;
  }
  const up = Math.min(1, 0.35 + c.speed / 14), P = geo.attributes.position, N = geo.attributes.normal, k = 7.5 / c.long, run = c.run;
  for (let i = 0; i < c.side.length; i++) {
    const x = c.at[i * 3], y = c.at[i * 3 + 1], z = c.at[i * 3 + 2], s = z / c.long, size = 0.11 * c.long * Math.sqrt(s) * (0.5 + 0.5 * s), a = k * z - run + y * 0.9, b = 2.3 * k * z - 1.7 * run - y * 1.6;
    P.setXYZ(i, x + size * (Math.sin(a) + 0.28 * Math.sin(b)), y - z * (1 - up) * (0.7 + 0.5 * s) + 0.03 * c.long * s * Math.sin(k * z * 0.7 - 0.7 * run + y * 0.63 + 1), z * (1 - 0.35 * (1 - up)) * 0.95);
    const slope = size * k * (Math.cos(a) + 0.64 * Math.cos(b)), l = Math.hypot(1, slope); N.setXYZ(i, c.side[i] / l, 0, (-c.side[i] * slope) / l);
  }
  P.needsUpdate = N.needsUpdate = true;
}
// part: the parts of a ship, of which those called flag1, flag2… are flags with their pole at the origin and the cloth towards +z. q: where the ship heads and how fast
export function wave(part, q, t) {
  const air = airOver(q.h, q.v ?? 0), was = swing.get(part) ?? { t, to: air.to }, dt = Math.min(0.25, Math.max(0, t - was.t)); let i = 0; swing.set(part, was); was.t = t;
  was.to = wrapAngle(was.to + wrapAngle(air.to - was.to) * (1 - Math.exp(-dt * 2.5))); // cloth swings round, it doesn't snap round
  for (const n in part) if (n.startsWith('flag') && part[n].visible) { const o = part[n]; o.rotation.set(0, was.to + 0.1 * Math.sin(t * 1.3 + i) + 0.05 * Math.sin(t * 3.1 + i++ * 2), 0); o.traverse((m) => m.isMesh && ripple(m.geometry, t, air.speed)); }
}
