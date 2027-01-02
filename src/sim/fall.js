// How a lost aircraft comes down. It keeps the way it was going when it was hit, and what it has lost decides the rest: a jet dives in at full speed, spins
// down flat, or rolls over the side whose wing is gone; a helicopter turns round and round without its tail rotor or drops like a stone without the main one; a
// hard enough blow breaks any of them up in the air. The host works it out, so that everybody sees the same fall, and the speed and the angle at
// which it meets the sea go along with the crash: they decide how much of it is left (src/view/aircrash.js).
import { clamp, wrapAngle } from './constants.js';

export const FALL = { dive: 1, flat: 2, roll: 3, apart: 4, glide: 5 }; // sent as `fa`. `apart`: it breaks up where it was hit, and this is the largest piece
const G = 9.8, r0 = Math.round, r2 = (v) => Math.round(v * 100) / 100;

// `blown`: a warhead or another aircraft, not guns. `low`: it has glided down to the sea without engines
function manner(q, why, blown, dice) {
  if (why === 'nuke') return FALL.apart; const torn = q.hurt?.torn;
  if (q.kind === 'heli') return why === 'fuel' ? FALL.glide : blown && why !== 'gun' && dice < 0.4 ? FALL.apart : dice < 0.8 ? FALL.flat : FALL.roll;
  if (q.kind === 'plane') return why === 'fuel' ? FALL.glide : blown && dice < 0.3 ? FALL.apart : dice < 0.65 ? FALL.roll : FALL.dive;
  if (blown && dice < (why === 'crash' ? 0.85 : why === 'gun' ? 0.3 : 0.5)) return FALL.apart;
  return torn ? FALL.roll : dice < 0.72 ? FALL.dive : FALL.flat;
}
// One draw of luck gives everything about the fall
export function begin(g, q, why) {
  const luck = g.random(), part = (n) => (luck * n) % 1, blown = g.events.at(-1)?.ev.k === 'intercept', low = q.y < Math.max(0, g.terrain.heightAt(q.x, q.z)) + 4, side = part(7) < 0.5 ? -1 : 1, v = q.v ?? 0; // whoever blows it up has just said so
  q.fall = low && why !== 'nuke' ? FALL.glide : manner(q, why, blown, part(97)); q.cse = q.hdg; q.t = 0; q.cable = 0; q.luck = part(31);
  q.vy = q.kind === 'heli' ? 1 : v * Math.sin(q.pitch); q.v = q.kind === 'heli' ? v : v * Math.cos(q.pitch);
  q.spin = side * { dive: 0.35 + part(53), flat: 2.1 + part(53) * 0.9, roll: 3 + part(53) * 2, apart: 1.3 + part(53) * 1.6, glide: 0 }[Object.keys(FALL)[q.fall - 1]];
  if (q.kind === 'plane') q.spin *= q.fall === FALL.dive ? 0.5 : 0.42; if (q.kind === 'heli') q.spin *= q.fall === FALL.flat ? 1.8 : q.fall === FALL.roll ? 0.45 : 1;
}

const ease = (a, b, k) => a + (b - a) * Math.min(1, k), lean = (q, to, k) => { q.pitch += clamp(to - q.pitch, -k, k); };
// Along its own nose, as long as it still flies: the nose drops, and it gains speed
function nosedive(q, dt, steep, turn, most, tip) {
  const s = Math.hypot(q.v, q.vy), pull = Math.min(1, dt * 1.3); lean(q, steep, tip * dt); const to = Math.min(most, s + (G * -Math.sin(q.pitch) * 1.1 + 2) * dt);
  q.cse = wrapAngle(q.cse + turn * dt); q.hdg = wrapAngle(q.hdg + wrapAngle(q.cse - q.hdg) * pull); q.v = ease(q.v, to * Math.cos(q.pitch), pull); q.vy = ease(q.vy, to * Math.sin(q.pitch), pull);
}
// Thrown through the air like a stone. `air`: how much that holds it back
function thrown(q, dt, air) { const s = Math.hypot(q.v, q.vy), k = Math.exp(-air * s * dt); q.v *= k; q.vy = (q.vy - G * dt) * k; }

const WAY = {
  jet: [
    (q, dt) => { nosedive(q, dt, -0.95 - 0.45 * q.luck, 0, 420, 0.3); q.roll += q.spin * Math.min(1, q.t) * dt; },
    (q, dt) => { thrown(q, dt, 0.0027); q.hdg = wrapAngle(q.hdg + q.spin * Math.min(1, q.t / 1.4) * dt); q.pitch = ease(q.pitch, -0.2 + 0.12 * Math.sin(q.t * 2.1), dt * 1.2); q.roll = ease(q.roll, 0.16 * Math.sin(q.t * 2.9) + 0.12 * Math.sign(q.spin), dt * 1.5); },
    (q, dt) => { thrown(q, dt, 0.0006); lean(q, Math.atan2(q.vy, Math.max(15, q.v)), 0.8 * dt); q.roll += q.spin * Math.min(1, 0.35 + q.t) * dt; },
  ],
  heli: [
    (q, dt) => WAY.heli[1](q, dt),
    (q, dt) => { thrown(q, dt, 0.016); q.v *= Math.exp(-dt * 0.35); q.hdg = wrapAngle(q.hdg + q.spin * Math.min(1, 0.25 + q.t / 2) * dt); q.pitch = ease(q.pitch, -0.22 + 0.16 * Math.sin(q.t * 2.3), dt * 1.4); q.roll = ease(q.roll, -0.3 * Math.sign(q.spin) + 0.14 * Math.sin(q.t * 3.1), dt); },
    (q, dt) => { thrown(q, dt, 0.0035); q.roll += q.spin * Math.min(1, q.t) * dt; q.pitch -= 0.55 * Math.min(1, q.t) * dt; },
  ],
  plane: [
    (q, dt) => { nosedive(q, dt, -0.75 - 0.3 * q.luck, q.spin * 0.45, 260, 0.2); q.roll = ease(q.roll, 1.25 * Math.sign(q.spin), dt * 0.5); },
    (q, dt) => WAY.plane[0](q, dt),
    (q, dt) => { thrown(q, dt, 0.001); lean(q, Math.atan2(q.vy, Math.max(20, q.v)), 0.35 * dt); q.roll += q.spin * Math.min(1, 0.2 + q.t / 2) * dt; },
  ],
};
const broken = (q, dt) => { thrown(q, dt, q.kind === 'plane' ? 0.0025 : 0.0045); q.pitch -= q.spin * Math.min(1, 0.3 + q.t) * dt; q.roll += q.spin * 0.6 * dt; }, glides = (q, dt) => { q.v *= Math.exp(-dt * 0.1); q.vy = ease(q.vy, -5, dt); q.pitch = ease(q.pitch, 0.06, dt); q.roll *= Math.exp(-dt); };

export function fall(g, q, dt) {
  q.t += dt; q.cse ??= q.hdg; q.vy ??= 0; q.luck ??= 0.5; q.fall ??= FALL.flat;
  (q.fall === FALL.apart ? broken : q.fall === FALL.glide ? glides : WAY[q.kind][q.fall - 1])(q, dt); q.roll = wrapAngle(q.roll); q.pitch = wrapAngle(q.pitch);
  q.x += Math.sin(q.cse) * q.v * dt; q.z -= Math.cos(q.cse) * q.v * dt; q.y += q.vy * dt;
  const land = Math.max(0, g.terrain.heightAt(q.x, q.z)); if (q.y > land) return; q.dead = true; strikes(g, q, land);
}
// It meets the sea or the ground. v: how fast, h: which way, d: how steeply down, hd p r: how it lies, fa: how it fell, wo: which wings are gone
export function strikes(g, q, land) {
  const vy = q.vy ?? -5; g.emit({ e: 'crash', k: q.kind, x: r0(q.x), y: r0(land), z: r0(q.z), w: land > 0 ? 0 : 1, i: q.id, v: r0(Math.hypot(q.v, vy)), h: r2(q.cse ?? q.hdg), d: r2(Math.atan2(-vy, Math.max(0.1, q.v))), hd: r2(q.hdg), p: r2(q.pitch), r: r2(q.roll), fa: q.fall ?? FALL.glide, ...(q.hurt?.torn && { wo: q.hurt.torn }) });
}
