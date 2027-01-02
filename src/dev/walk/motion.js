// A boat that moves, for trying out how it feels to be inside: speed, turns, diving, trim. Not the rules of the game, only movement of the same kind and size.
// x, z: metres on the map (z to the south), y: height of the middle of the boat, h: heading, p: bow up, r: leaning to starboard, radians. Everything stays an ordinary
// JavaScript number (64 bits): only differences from the boat's own place ever go to the graphics card
import { SUB } from '../../sim/constants.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), toward = (v, w, k) => v + (w - v) * k;
export const LIMITS = { fast: SUB.vmax, gain: SUB.accel, turn: SUB.turnRate }; // as hard as the game's own boat speeds up and turns
export const ORDERS = { // what one key orders
  still: { name: 'stop, level', v: 0, rud: 0, to: null, trim: 0 }, ahead: { name: 'steady at 8 m/s', v: 8, rud: 0, to: null, trim: 0 }, flank: { name: 'full speed', v: 17, rud: 0, to: null, trim: 0 }, turn: { name: 'full speed, hard to starboard', v: 17, rud: 1, to: null, trim: 0 }, dive: { name: 'dive to 180 m', v: 10, rud: 0, to: -180, trim: 0 }, surface: { name: 'to the surface', v: 8, rud: 0, to: 0.6, trim: 0 }, steep: { name: 'emergency: bow down 25 degrees', v: 12, rud: 0, to: null, trim: -0.44 }, rough: { name: 'near blast: the boat is shaken', shake: 1 },
};
export function createMotion(o = {}) {
  const b = { x: 0, y: -60, z: 0, h: 0, p: 0, r: 0, v: 0, rud: 0, acc: [0, 0, 0], order: { ...ORDERS.still }, course: null, shake: 0, t: 0, ...o };
  b.give = (name) => { const q = typeof name === 'string' ? ORDERS[name] : name; if (q.shake) { b.shake = 1; return q.name; } b.order = { ...b.order, ...q }; b.course = null; return q.name; };
  b.step = (dt) => {
    b.t += dt; const { order } = b, was = b.v; if (b.course) { const a = Math.atan2(b.course.x - b.x, -(b.course.z - b.z)), d = Math.atan2(Math.sin(a - b.h), Math.cos(a - b.h)); order.rud = clamp(d * 2.5, -1, 1); if (order.v < 4) order.v = 8; if (Math.hypot(b.course.x - b.x, b.course.z - b.z) < 60) { b.course = null; order.rud = 0; } }
    b.v += clamp(order.v - b.v, -LIMITS.gain * dt, LIMITS.gain * dt); b.rud = toward(b.rud, order.rud, 1 - Math.exp(-dt / 1.6)); const w = b.rud * LIMITS.turn * clamp(b.v / 8, 0, 1); b.h += w * dt;
    let want = order.trim ?? 0; if (order.to !== null && order.to !== undefined) want = clamp((order.to - b.y) * 0.012, -0.3, 0.3) * clamp(b.v / 5, 0.15, 1); b.p = toward(b.p, want, 1 - Math.exp(-dt / 3.2)); b.r = toward(b.r, clamp(w * b.v * 0.16, -0.16, 0.16), 1 - Math.exp(-dt / 2.4)); // leans into the turn, as a boat with a sail does under water
    const up = b.y > -8 ? 1 - clamp(-b.y / 8, 0, 1) : 0, heave = up * 0.35 * Math.sin(b.t * 0.9); b.sway = up * 0.035 * Math.sin(b.t * 0.62 + 1); b.shake = Math.max(0, b.shake - dt * 0.7); const s = b.shake ** 2;
    const c = Math.cos(b.p) * b.v; b.x += Math.sin(b.h) * c * dt; b.z -= Math.cos(b.h) * c * dt; b.y += Math.sin(b.p) * b.v * dt; if (order.to !== null && order.to !== undefined) b.y += clamp(order.to - b.y, -1, 1) * 0.4 * dt; b.y = Math.min(b.y, 0.6);
    b.show = { y: b.y + heave, p: b.p + s * 0.02 * Math.sin(b.t * 31), r: b.r + b.sway + s * 0.035 * Math.sin(b.t * 23 + 2) }; b.acc = [w * b.v, 0, -(b.v - was) / Math.max(dt, 1e-4)]; // what pushes people about, in the boat's own directions
  };
  b.step(1e-6); return b;
}
