// How the boat moves, for everybody who stands, sits, walks or floats in it or on it: one source, so that crew, player, loose things, water and hull all lean the same way at the same moment.
// Made from what the page is told (the blended snapshot), nothing of it is sent. Directions are the boat's own: x to starboard, y up, z to the stern
//   pitch, roll    radians, as in the snapshot: bow up, leaning to starboard        h  heading
//   down           the way a hanging lamp points, in the boat: gravity and acceleration together. Lean against this, not against the angles
//   push           acceleration without gravity, m/s2: what throws people about. smooth: the same, slow (0.6 s), for a lean that is held
//   spin           [pitch, heading, roll] in radians a second
//   jolts          knocks that have just begun: { at: [x, y, z] in the boat, dir, force 0 to 1, t }. A hit, the sea floor, a near blast. Gone after 2 s
const G = 9.81, near = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a) => Math.min(a, Math.max(-a, v));
export function createSway() {
  const s = { pitch: 0, roll: 0, h: 0, down: [0, -1, 0], push: [0, 0, 0], smooth: [0, 0, 0], spin: [0, 0, 0], jolts: [], t: 0 }; let was = null;
  s.step = (dt, b) => {
    if (!b || !(dt > 0)) return s; s.t += dt; const now = { p: b.p ?? 0, r: b.r ?? 0, h: b.h ?? 0, v: b.v ?? 0, vy: b.vy ?? 0 };
    if (!was || Math.abs(now.v - was.v) > 40 || Math.abs(near(now.h - was.h)) > 1) was = now; const k = 1 - Math.exp(-dt * 9), soft = 1 - Math.exp(-dt / 0.6);
    const w = [(now.p - was.p) / dt, near(now.h - was.h) / dt, near(now.r - was.r) / dt]; s.spin = s.spin.map((v, i) => v + (clamp(w[i], 3) - v) * k);
    const a = [-s.spin[1] * now.v, clamp((now.vy - was.vy) / dt, 12), clamp((now.v - was.v) / dt, 12)]; // people feel the opposite of what the boat does: thrown to port by a turn to starboard, to the stern by a start
    s.push = s.push.map((v, i) => v + (clamp(a[i], 12) * (i === 1 ? -1 : 1) - v) * k); s.smooth = s.smooth.map((v, i) => v + (s.push[i] - v) * soft);
    const cp = Math.cos(now.p), g = [Math.sin(now.r) * cp * G + s.push[0], -Math.cos(now.r) * cp * G + s.push[1], Math.sin(now.p) * G + s.push[2]], l = Math.hypot(...g) || 1; s.down = g.map((v) => v / l); // a bow that points up lets things roll to the stern
    Object.assign(s, { pitch: now.p, roll: now.r, h: now.h }); was = now; s.jolts = s.jolts.filter((j) => (j.t += dt) < 2); return s;
  };
  s.jolt = (at, force, dir = null) => { s.jolts.push({ at: [...at], dir: dir ?? [-Math.sign(at[0] || 1), 0, 0], force: Math.min(1, Math.max(0, force)), t: 0 }); };
  // How hard somebody is shaken at a place, 0 to 1: less far from the knock
  s.shake = (at) => s.jolts.reduce((m, j) => Math.max(m, j.force * Math.exp(-Math.hypot(...at.map((v, i) => v - j.at[i])) / 30) * Math.max(0, 1 - j.t / 1.2)), 0);
  return s;
}
// A place in the boat, in the world, and back. b: { x, y, z, h, p, r } as in the snapshot. Order of the turns as in the picture (view/stage.js): heading, pitch, roll
export function toWorld(b, [x, y, z]) { const cr = Math.cos(b.r ?? 0), sr = Math.sin(b.r ?? 0), cp = Math.cos(b.p ?? 0), sp = Math.sin(b.p ?? 0), ch = Math.cos(b.h), sh = Math.sin(b.h), x1 = x * cr + y * sr, y1 = -x * sr + y * cr, y2 = y1 * cp - z * sp, z2 = y1 * sp + z * cp; return [b.x + x1 * ch - z2 * sh, b.y + y2, b.z + x1 * sh + z2 * ch]; }
export function toBoat(b, [X, Y, Z]) { const cr = Math.cos(b.r ?? 0), sr = Math.sin(b.r ?? 0), cp = Math.cos(b.p ?? 0), sp = Math.sin(b.p ?? 0), ch = Math.cos(b.h), sh = Math.sin(b.h), dx = X - b.x, y2 = Y - b.y, dz = Z - b.z, x1 = dx * ch + dz * sh, z2 = -dx * sh + dz * ch, y1 = y2 * cp + z2 * sp, z = -y2 * sp + z2 * cp; return [x1 * cr - y1 * sr, x1 * sr + y1 * cr, z]; }
