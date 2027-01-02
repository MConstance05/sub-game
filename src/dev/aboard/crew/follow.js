// Somebody whose place comes from elsewhere: another player, seen in the boat (crew.js) or out on her deck (outside.js). p: { f: their figure, body, x, y, z, h, v, goal: { at, yaw, v, hold, climber } }.
// They are drawn where they say they are, a moment late, on their own feet; on a ladder, inside or out through a hatch, with hands and feet on its rungs. The way on and off it is theirs
import { climbAt, throughAt } from './climbers.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), near = (a) => Math.atan2(Math.sin(a), Math.cos(a)), nothing = () => {};
/** boat: for its ladders. sway(): how she leans. looks(p, dt), placed(p), hands(p): what else the caller wants done */
export function createFollow({ boat, sway = () => null, looks = nothing, placed = nothing, hands = nothing }) {
  // Nobody comes faster than this on a ladder, however late the next place arrives
  const slow = (d, k, dt) => Math.min(k, (2.6 * dt) / Math.max(d, 1e-6));
  // Out through a hatch onto the deck, or backwards down into it again: one movement of its own (figure.js), by a clock here that keeps to what the other page says
  function through(p, dt) {
    const q = p.goal, f = p.f, c = throughAt(q.climber, q.at); if (!c) { if (f.through) f.through = null; return false; }
    if (!f.through || f.through.up !== c.up) { if (f.climbs) { f.climbs = null; f.grabs(); } p.going = false; p.look = null; f.play('idle', { over: 0.25 }); f.through = { ...c, u: 0 }; } const w = f.through, t = q.climber.t; w.u = clamp(Math.max(w.u + dt / w.long, t - 0.15), 0, Math.max(w.u, Math.min(1, t + 0.15)));
    const d = Math.hypot(q.at[0] - p.x, q.at[1] - p.y, q.at[2] - p.z), k = slow(d, 1 - Math.exp(-dt * 12), dt); p.x += (q.at[0] - p.x) * k; p.y += (q.at[1] - p.y) * k; p.z += (q.at[2] - p.z) * k; p.h += clamp(near(c.h - p.h), -4 * dt, 4 * dt); p.v = 0; p.body.speed(1);
    Object.assign(f, { x: p.x, y: p.y, z: p.z, h: p.h, vx: 0, vz: 0 }); placed(p); f.step(dt, sway()); f.advance(dt); looks(p, dt); return true;
  }
  function onLadder(p, dt) {
    const q = p.goal, f = p.f, c = climbAt(boat, q.at, q.climber?.way ?? q.hold ?? null); if (!c) { if (f.climbs) { f.climbs = null; f.grabs(); p.look = null; f.plant(false); } return false; } if (!f.climbs) { f.grabs(); p.going = false; f.play('idle', { over: 0.25 }); }
    const up = c.y - p.y, k = slow(Math.hypot(c.x - p.x, up, c.z - p.z), 1 - Math.exp(-dt * 9), dt); p.x += (c.x - p.x) * k; p.y += up * k; p.z += (c.z - p.z) * k; p.h += near(c.h - p.h) * k; p.v = 0; f.climbs = c.on; p.body.speed(1); if (Math.abs(up) > 0.01) p.look = [0, up > 0 ? -0.3 : 0.4];
    Object.assign(f, { x: p.x, y: p.y, z: p.z, h: p.h, vx: 0, vz: 0 }); placed(p); f.step(dt, sway()); f.advance(dt); looks(p, dt); return true;
  }
  return (p, dt) => {
    if (through(p, dt) || onLadder(p, dt)) return; const q = p.goal, k = 1 - Math.exp(-dt * 9), f = p.f, x = p.x, z = p.z; p.x += (q.at[0] - p.x) * k; p.y += (q.at[1] - p.y) * k; p.z += (q.at[2] - p.z) * k; p.h += near(q.yaw - p.h) * k; p.v += (q.v - p.v) * k;
    const go = p.v > (p.going ? 0.12 : 0.25); if (go !== !!p.going) { p.going = go; f.play(go ? 'walk' : 'idle', { over: 0.3 }); } p.body.speed(go ? f.paces(p.v, p.x - x, p.z - z, dt) : 1);
    Object.assign(f, { x: p.x, y: p.y, z: p.z, h: p.h, vx: (p.x - x) / Math.max(dt, 1e-3), vz: (p.z - z) / Math.max(dt, 1e-3) }); placed(p); hands(p); f.step(dt, sway()); f.advance(dt);
  };
}
