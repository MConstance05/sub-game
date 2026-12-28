// Flags in the wind: they stream the way the air passes over the ship, from the wind and from its own speed together, hang lower the slower that is, and ripple. The cloth
// is moved here and not on the graphics card, because it is only a few hundred corners, and so it needs no program of its own
import * as THREE from 'three';

const WIND = [6.2, 2.4], cloth = new WeakMap(); // metres a second, the way the waves run and the smoke of the nuclear cloud drifts
// The air as it passes over a ship: how fast, and the way it goes, turned from the ship's stern
export function airOver(h, v) {
  const x = WIND[0] - Math.sin(h) * v, z = WIND[1] + Math.cos(h) * v; return { speed: Math.hypot(x, z), to: Math.atan2(x * Math.cos(h) + z * Math.sin(h), -x * Math.sin(h) + z * Math.cos(h)) };
}
function ripple(geo, t, speed) {
  let c = cloth.get(geo); if (!c) {
    const p = geo.attributes.position, n = geo.attributes.normal, at = [], side = []; let long = 0; for (let i = 0; i < p.count; i++) { at.push(p.getX(i), p.getY(i), p.getZ(i)); side.push(Math.sign(n.getX(i)) || 1); long = Math.max(long, p.getZ(i)); }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(at.length), 3).setUsage(THREE.DynamicDrawUsage)); cloth.set(geo, (c = { at, side, long, t: -1 }));
  }
  if (c.t === t) return; c.t = t; // all ships share it
  const up = Math.min(1, 0.35 + speed / 14), P = geo.attributes.position, N = geo.attributes.normal, k = 7.5 / c.long, w = (3 + speed * 0.75) / Math.sqrt(c.long);
  for (let i = 0; i < c.side.length; i++) {
    const x = c.at[i * 3], y = c.at[i * 3 + 1], z = c.at[i * 3 + 2], s = z / c.long, size = 0.11 * c.long * Math.sqrt(s) * (0.5 + 0.5 * s), a = k * z - w * t + y * 0.9, b = 2.3 * k * z - 1.7 * w * t - y * 1.6;
    P.setXYZ(i, x + size * (Math.sin(a) + 0.28 * Math.sin(b)), y - z * (1 - up) * (0.7 + 0.5 * s) + 0.03 * c.long * s * Math.sin(a * 0.7 + 1), z * (1 - 0.35 * (1 - up)) * 0.95);
    const slope = size * k * (Math.cos(a) + 0.64 * Math.cos(b)), l = Math.hypot(1, slope); N.setXYZ(i, c.side[i] / l, 0, (-c.side[i] * slope) / l);
  }
  P.needsUpdate = N.needsUpdate = true;
}
// part: the parts of a ship, of which those called flag1, flag2… are flags with their pole at the origin and the cloth towards +z. q: where the ship heads and how fast
export function wave(part, q, t) {
  const air = airOver(q.h, q.v ?? 0); let i = 0; for (const n in part) if (n.startsWith('flag') && part[n].visible) { const o = part[n]; o.rotation.set(0, air.to + 0.1 * Math.sin(t * 1.3 + i) + 0.05 * Math.sin(t * 3.1 + i++ * 2), 0); o.traverse((m) => m.isMesh && ripple(m.geometry, t, air.speed)); }
}
