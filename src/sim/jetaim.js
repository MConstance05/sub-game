// Sums about the jet's weapons that the simulation and the pilot's display share, so that the display shows what will really happen.
import { JET, clamp, wrapAngle, bearingTo } from './constants.js';

export const KINDS = Object.keys(JET.loads); // the loadouts, in the order of the keys that pick them
export const ARMS = ['radar', 'heat', 'ship']; // its missiles, as snapshots number them
export const BOMBS = ['bomb', 'sdb', 'nuke'];
export const isBomb = (w) => BOMBS.includes(w);

const G = 9.8;
// Seconds until a bomb let go this high, already going up or down at `vy`, comes down
export function fallTime(high, w, vy = 0) {
  const most = JET[w].fall, t = Math.max(0, (most + vy) / G), drop = -vy * t + (G / 2) * t * t; // until it falls no faster
  return drop >= high ? (vy + Math.sqrt(vy * vy + 2 * G * Math.max(0, high))) / G : t + (high - drop) / most;
}
// Where a bomb aimed at a spot will come down. It can steer a little, so what is out of reach becomes the nearest place that is not
export function dropAt(q, w, x, z) {
  const T = fallTime(Math.max(1, q.y - 2), w, Math.sin(q.pitch) * q.v), glide = q.v * T * (w === 'sdb' ? 0.85 : 1), b = bearingTo(q.x, q.z, x, z), d = Math.hypot(x - q.x, z - q.z), off = wrapAngle(b - q.hdg);
  const a = q.hdg + clamp(off, -0.6, 0.6), r = clamp(d * Math.max(0, Math.cos(off - clamp(off, -0.6, 0.6))), glide * 0.4, glide * JET[w].reach);
  const at = { x: q.x + Math.sin(a) * r, z: q.z - Math.cos(a) * r, T }; return { ...at, ok: Math.hypot(at.x - x, at.z - z) < 4 };
}
// The point to aim the gun at, for it to meet something that flies on as it does now
export function lead(q, o) {
  const V = JET.gun.speed; let t = 0, p = o;
  const vx = Math.sin(o.hdg) * Math.cos(o.pitch) * o.v - Math.sin(q.hdg) * Math.cos(q.pitch) * q.v, vy = Math.sin(o.pitch) * o.v - Math.sin(q.pitch) * q.v, vz = -Math.cos(o.hdg) * Math.cos(o.pitch) * o.v + Math.cos(q.hdg) * Math.cos(q.pitch) * q.v;
  for (let i = 0; i < 3; i++) { t = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) / V; p = { x: o.x + vx * t, y: o.y + vy * t, z: o.z + vz * t }; }
  return { ...p, t };
}
// How much power the engines have this high, 1 to 0: all of it for most of the way up, and then the air gets too thin for them
export const enginePower = (y) => { const t = clamp((JET.ceiling - y) / (JET.ceiling - JET.thin), 0, 1); return t * t * (3 - 2 * t); };
// How far off the nose something is
export function offNose(q, o) {
  const d = Math.hypot(o.x - q.x, o.y - q.y, o.z - q.z) || 1, c = Math.cos(q.pitch);
  return Math.acos(clamp(((o.x - q.x) * Math.sin(q.hdg) * c + (o.y - q.y) * Math.sin(q.pitch) - (o.z - q.z) * Math.cos(q.hdg) * c) / d, -1, 1));
}
// How much vapour a turn makes, 0 to 1. The air over the wing has to be sucked cold enough: it takes a hard pull at speed, and comes sooner in
// the damp air low over the sea and near the speed of sound. All of it is in the snapshot, so everyone sees the same
export function vapour({ pl, v, y }) {
  const S = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, damp = 1.18 - 0.42 * S(y, 60, 700), quick = 0.72 * S(v, 105, 165) + 0.28 + 0.16 * S(v, 195, 330);
  return S(pl * damp * quick, 0.5, 1.02);
}
