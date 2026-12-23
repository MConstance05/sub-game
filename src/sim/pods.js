// A decoy is a burst of noisy, glowing pods thrown from the stern. Where each one goes depends only
// on the decoy's number and age, so the host and every player work out the same paths by themselves.
export const PODS = 12;

const hash = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

// d: { i or id, x, y, z (the stern when dropped), h, v (heading and speed then) }
export function podAt(d, k, age, terrain, out = {}) {
  const seed = ((d.id ?? d.i) % 997) * 13 + k, r = (n) => hash(seed + n * 57.3);
  const side = k % 2 ? 1 : -1;
  // Fan out on both sides of the stern, some nearly level and some steeply up
  const turn = side * (0.75 + 1.0 * r(1)), climb = -0.1 + 1.05 * r(2) ** 1.2;
  const back = d.h + Math.PI + turn;
  const fx = Math.sin(back), fz = -Math.cos(back), rx = Math.cos(back), rz = Math.sin(back);
  const cc = Math.cos(climb), sc = Math.sin(climb);
  const t = Math.max(0, age - r(3) * 0.9); // they leave in a ripple, not all at once
  const along = (45 + 45 * r(4)) * (1 - Math.exp(-t / (2.4 + 2 * r(5)))) + 1.6 * t;
  const carry = Math.max(0, d.v) * 3.2 * (1 - Math.exp(-t / 3.2)); // the boat's own speed, lost to drag
  // Then each corkscrews, with slower swerves on top so no two turns match
  const grow = 1 - Math.exp(-t / 5), spin = side * (1.3 + 1.1 * r(6)) * t + 6.28 * r(7), size = (4 + 6 * r(8)) * grow;
  const swerve = (a, n) => Math.sin(t * a + 6.28 * r(n)) - Math.sin(6.28 * r(n));
  const across = (Math.cos(spin) - Math.cos(6.28 * r(7))) * size + (swerve(0.53, 9) * 7 + swerve(3.7, 10) * 0.9) * grow;
  const up = (Math.sin(spin) - Math.sin(6.28 * r(7))) * size + (swerve(0.41, 11) * 6 + swerve(4.3, 12) * 0.9) * grow;
  out.x = d.x + fx * cc * along + rx * across - fx * sc * up + Math.sin(d.h) * carry;
  out.z = d.z + fz * cc * along + rz * across - fz * sc * up - Math.cos(d.h) * carry;
  out.y = Math.min(-3, Math.max(terrain.heightAt(out.x, out.z) + 2, d.y + sc * along + cc * up - 0.3 * t));
  return out;
}
