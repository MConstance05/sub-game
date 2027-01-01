// A decoy is a burst of noisy, glowing pods shot out of the ten small tubes in the boat's sides, near the stern. Where each
// one goes depends only on the decoy's number and age, and on how the boat was moving, so the host and every player work out
// the same paths by themselves.
import { DECOYS } from './ports.js';
import { USUAL } from '../boats/index.js';

export const PODS = 12;

const hash = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

export const AWAY = USUAL.thrown.way;
const DEEP = USUAL.thrown.deep, PUSH = 13, CLEAR = 3.2; // the way the tubes point (to starboard), how deep in them the pods wait, and how fast and how far they are thrown
export const STERN = USUAL.thrown.middle; // the middle of the tubes, which is where the decoy counts as dropped
const OPEN = 0.45; // the hatches need this long
// When pod `k` leaves, in seconds: in a ripple, not all at once. Two tubes throw a second one
export const leaves = (seed, k) => OPEN + (k < DECOYS.length ? 0.4 * hash(seed + 171.9) : 0.75 + 0.1 * hash(seed + 171.9));

// d: { i or id, x, y, z (its stern when dropped), h, v (heading and speed then), p, r, w, u, q (its pitch, roll, turn, climb and how fast it speeds up, if any) }
// Tells in `out.t` how long the pod has been out of its tube
export function podAt(d, k, age, terrain, out = {}) {
  const seed = ((d.id ?? d.i) % 997) * 13 + k, r = (n) => hash(seed + n * 57.3);
  const side = k % 2 ? 1 : -1;
  // Fan out on both sides of the stern, some nearly level and some steeply up
  const turn = side * (0.75 + 1.0 * r(1)), climb = -0.1 + 1.05 * r(2) ** 1.2;
  const back = d.h + Math.PI + turn;
  const fx = Math.sin(back), fz = -Math.cos(back), rx = Math.cos(back), rz = Math.sin(back);
  const cc = Math.cos(climb), sc = Math.sin(climb);
  const go = leaves(seed, k), since = age - go, t = Math.max(0, since - 0.3 * (1 - Math.exp(-Math.max(0, since) / 0.3))); // straight out of the tube first, then off on its own way
  const along = (45 + 45 * r(4)) * (1 - Math.exp(-t / (2.4 + 2 * r(5)))) + 1.6 * t;
  const carry = Math.max(0, d.v + (d.q ?? 0) * go) * 3.2 * (1 - Math.exp(-Math.max(0, since) / 3.2)); // the boat's own speed, lost to drag
  // Then each corkscrews, with slower swerves on top so no two turns match
  const grow = 1 - Math.exp(-t / 5), spin = side * (1.3 + 1.1 * r(6)) * t + 6.28 * r(7), size = (4 + 6 * r(8)) * grow;
  const swerve = (a, n) => Math.sin(t * a + 6.28 * r(n)) - Math.sin(6.28 * r(n));
  const across = (Math.cos(spin) - Math.cos(6.28 * r(7))) * size + (swerve(0.53, 9) * 7 + swerve(3.7, 10) * 0.9) * grow;
  const up = (Math.sin(spin) - Math.sin(6.28 * r(7))) * size + (swerve(0.41, 11) * 6 + swerve(4.3, 12) * 0.9) * grow;
  // Its tube, on the boat as it moves on until the pod has left
  const T = Math.min(age, go), h = d.h + (d.w ?? 0) * T, [mx, my, mz] = DECOYS[k % DECOYS.length], s0 = Math.sin(d.h), c0 = Math.cos(d.h);
  const thrown = since < 0 ? -DEEP : Math.min(-DEEP + PUSH * since, CLEAR - (CLEAR + DEEP) * Math.exp((-PUSH * since) / (CLEAR + DEEP))), port = Math.sign(mx);
  const at = turned(STERN[0], STERN[1], STERN[2], d.h, d.p ?? 0, d.r ?? 0, A), sail = ((d.v ?? 0) + (d.q ?? 0) * T * 0.5) * T, way = d.h + (d.w ?? 0) * T * 0.5;
  const x0 = d.x - at.x + Math.sin(way) * sail, y0 = d.y - at.y + (d.u ?? 0) * T, z0 = d.z - at.z - Math.cos(way) * sail;
  const m = turned(mx + port * AWAY[0] * thrown, my + AWAY[1] * thrown, mz + AWAY[2] * thrown, h, d.p ?? 0, d.r ?? 0, B), y1 = y0 + m.y;
  out.x = x0 + m.x + fx * cc * along + rx * across - fx * sc * up + s0 * carry;
  out.z = z0 + m.z + fz * cc * along + rz * across - fz * sc * up - c0 * carry;
  const lid = -3 + Math.max(0, y1 + 3) * Math.exp(-t);
  out.y = Math.min(lid, Math.max(terrain.heightAt(out.x, out.z) + 2, y1 + sc * along + cc * up - 0.3 * t));
  out.t = since;
  return out;
}
// The way its tube points, as a unit vector. `out` is anything with x, y and z
export const muzzle = (d, k, out) => turned(Math.sign(DECOYS[k % DECOYS.length][0]) * AWAY[0], AWAY[1], AWAY[2], d.h + (d.w ?? 0) * leaves(((d.id ?? d.i) % 997) * 13 + k, k), d.p ?? 0, d.r ?? 0, out);
const A = {}, B = {};
// A place on the boat, turned with it as the model is: rolled, pitched, then headed
export function turned(x, y, z, h, p, r, o) {
  const cr = Math.cos(r), sr = Math.sin(r), x1 = x * cr + y * sr, y1 = y * cr - x * sr, cp = Math.cos(p), sp = Math.sin(p), y2 = y1 * cp - z * sp, z2 = y1 * sp + z * cp, ch = Math.cos(h), sh = Math.sin(h);
  o.x = x1 * ch - z2 * sh; o.y = y2; o.z = x1 * sh + z2 * ch; return o;
}
