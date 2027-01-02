// How people aboard keep on their feet. A little lean is taken up by the body alone (figure.js). More of it, and they stand wider and take hold of what is near; a knock makes them stumble, and whoever
// holds nothing goes down on a knee. Each at their own moment and in their own measure: who sits holds the desk, who works stops, who walks slows. Numbers: docs/submarine-shared.md, motion
import { holdOf } from './figure.js';
import * as THREE from 'three';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), R = Math.PI / 180;

// Where the chest is over the feet, metres to the right and forward: whoever leans has it elsewhere than above them
const chest = (p) => { const [l, b] = p.f.sway; return [-Math.sin(l) * 1.2 * p.f.size, -Math.sin(b) * 1.2 * p.f.size]; };
// ways: where there is floor, people(): who else stands there
export function createHolds(boat, points = [], { ways = null, people = () => [] } = {}) {
  const grips = points.filter((p) => /grip|rail|handle/.test(p.kind)), rows = new Map(), row = (z) => Math.floor(z), put = (z0, z1, o) => { for (let i = row(z0 - 1); i <= row(z1 + 1); i++) (rows.get(i) ?? rows.set(i, []).get(i)).push(o); }; for (const g of grips) put(g.at[2] - (g.long ?? 0) / 2, g.at[2] + (g.long ?? 0) / 2, { g });
  for (const p of boat.parts ?? []) if (p.box && p.solid !== false) put(p.box[2] - p.box[5] / 2, p.box[2] + p.box[5] / 2, { b: p.box }); for (const q of [...boat.rooms.slice(1).map((r) => ({ z: r.from })), ...(boat.walls ?? [])]) put(q.z, q.z, { w: q });
  const S = new THREE.Vector3(), C = new THREE.Vector3(), face = new THREE.Vector3();
  // What the hand of side s can hold from where somebody stands: a grip or a rail if there is one, else the edge of a table or a flat hand against something solid. null if nothing is near
  function near(p, s, size = 1, high = 1.43) {
    const g = s === 'l' ? -1 : 1, c = Math.cos(p.h), n = Math.sin(p.h); const [u, v] = chest(p); S.set(p.x + c * (g * 0.19 * size + u) + n * v, p.y + high * size, p.z + n * (g * 0.19 * size + u) - c * v); let best = null, least = 1e9; const arm = 0.60 * size, ok = (x, y, z) => { const dx = x - S.x, dz = z - S.z, d = Math.hypot(dx, y - S.y, dz), side = (dx * c + dz * n) * g, fore = dx * n - dz * c; return d < arm && side > -0.10 && fore > 0.14 && Math.hypot(side, fore) > 0.24 && fore > -side * 0.4 ? d + Math.max(0, 0.34 - d) * 2 : null; };
    for (const o of rows.get(row(p.z)) ?? []) {
      if (o.g) { const q = o.g, a = q.along, h = Math.max(0, (q.long ?? 0) / 2 - 0.06), k = clamp((S.x - q.at[0]) * a[0] + (S.y - 0.3 - q.at[1]) * a[1] + (n * a[0] - c * a[2]) * 0.24 + (S.z - q.at[2]) * a[2], -h, h), at = q.at.map((v, i) => v + a[i] * k), d = ok(...at); if (d !== null && d - 0.5 < least) { least = d - 0.5; best = { pt: { ...q, at, long: 0 } }; } continue; }
      if (o.w) { const z = o.w.z, f = Math.sign(p.z - z), x = S.x + c * g * 0.05 + n * 0.1, y = S.y - 0.16 * size; if ((o.w.y !== undefined && Math.abs(o.w.y - p.y) > 0.1) || (boat.doors ?? []).some((q) => q.at[2] === z && Math.abs(q.at[1] - p.y) < 0.1 && Math.abs(x - q.at[0]) < 0.75)) continue; const d = ok(x, y, z + f * 0.07); if (d !== null && d < least) { least = d; best = { pt: { id: `wall.${z}`, at: [x, y, z + f * 0.07], face: [0, 0, f] } }; } continue; }
      const [bx, by, bz, w, h, l] = o.b, x0 = bx - w / 2, x1 = bx + w / 2, z0 = bz - l / 2, z1 = bz + l / 2, y0 = by - h / 2, y1 = by + h / 2; if (y1 < p.y + high - 0.73 || y0 > p.y + 1.5) continue; C.set(clamp(S.x + n * 0.24, x0, x1), 0, clamp(S.z - c * 0.24, z0, z1)); if (y1 < p.y + 1.15) { const x = clamp(S.x + n * 0.26, x0 + 0.05, x1 - 0.05), z = clamp(S.z - c * 0.26, z0 + 0.05, z1 - 0.05), d = ok(x, y1, z); if (d !== null && d - 0.15 < least) { least = d - 0.15; best = { pt: { id: `top.${bx}.${bz}`, at: [x, y1, z], face: [0, 1, 0] } }; } continue; }
      const dx = S.x - clamp(S.x, x0, x1), dz = S.z - clamp(S.z, z0, z1), flat = Math.hypot(dx, dz); if (flat < 0.05) continue; face.set(Math.abs(dx) >= Math.abs(dz) ? Math.sign(dx) : 0, 0, Math.abs(dz) > Math.abs(dx) ? Math.sign(dz) : 0); const y = clamp(S.y - 0.16 * size, y0 + 0.08, y1 - 0.05), d = ok(C.x, y, C.z); if (d !== null && d < least) { least = d; best = { pt: { id: `side.${bx}.${bz}.${face.x}`, at: [C.x, y, C.z], face: face.toArray() } }; }
    }
    return best ? holdOf(best.pt, s, size, S.clone()) : null;
  }
  // Nothing within reach: the nearest place from which there is something, at most two steps away, and which way one has to look there. null if there is none
  const at = { f: null }, seek = (p) => {
    if (!ways) return null; const f = p.f, others = people().filter((q) => q !== p && !q.gone && Math.abs(q.y - p.y) < 0.6 && Math.hypot(q.x - p.x, q.z - p.z) < 1.3); at.f = f; at.y = p.y;
    for (let d = 0; d <= 1.13; d += 0.14) { let best = null, least = 1e9; for (let a = 0; a < (d ? 12 : 1); a++) { const u = p.h + (a * Math.PI) / 6, x = p.x + Math.sin(u) * d, z = p.z - Math.cos(u) * d; if (d && (!ways.fits(x, p.y, z) || !ways.fits((x + p.x) / 2, p.y, (z + p.z) / 2, true) || others.some((q) => Math.hypot(q.x - x, q.z - z) < 0.5 || (q.step && Math.hypot(q.step.x - x, q.step.z - z) < 0.5)))) continue;
      for (const t of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4]) { at.x = x; at.z = z; at.h = p.h + t; const n = (near(at, 'l', f.size) ? 1 : 0) + (near(at, 'r', f.size) ? 1 : 0); if (!n) continue; const s = Math.abs(t) * 0.5 - n * 0.3; if (s < least) { least = s; best = { x, z, h: at.h }; } } }
      if (best) return best; }
    return null;
  };
  return { near, grips, seek };
}

// Whoever has walked past what they hold, or turned away from it, lets go
const behind = (p, least = 0.10) => ['l', 'r'].some((s) => { const o = p.f.hands[s]; if (!o?.p) return false; const g = s === 'l' ? -1 : 1, c = Math.cos(p.h), n = Math.sin(p.h), [u, v] = chest(p), dx = o.p[0] - p.x, dz = o.p[2] - p.z, side = (dx * c + dz * n - u) * g, fore = dx * n - dz * c - v; return fore < least || side < -0.02 || (side < 0.16 && fore < 0.2) || Math.hypot(side - 0.19, fore) > 0.66; });
// One picture of it for one person. what: { works } whether their hands are free to let go. Sets how wide they stand, what they hold, whether they stumble. Returns true while their work has to wait
export function keepFeet(p, sway, holds, dt, { travels = false } = {}) {
  const f = p.f, own = (p.own ??= 0.75 + 0.5 * p.r()); if (!sway) { f.stance = f.hold = 0; return false; }
  const slope = Math.asin(clamp(Math.hypot(sway.down[0], sway.down[2]), 0, 1)) / R, push = Math.hypot(sway.smooth[0], sway.smooth[2]), hard = Math.max(slope / 12, push / 2.2) * own, shake = sway.shake([p.x, p.y + 1, p.z]), sits = f.sits || f.lies;
  f.stance += (clamp((hard - 0.25) * 1.3, 0, 1) - f.stance) * (1 - Math.exp(-dt * 3)); f.knock = Math.max(0, f.knock - dt * 0.9);
  const jolt = sway.jolts.find((j) => j !== p.jolt && j.t < 0.4 && j.t > (p.late ??= 0.02 + 0.10 * p.r())); if (jolt) { p.jolt = jolt; p.late = 0.02 + 0.10 * p.r(); const k = jolt.force * Math.exp(-Math.hypot(p.x - jolt.at[0], p.y - jolt.at[1], p.z - jolt.at[2]) / 30) * own; if (k > 0.12) { const give = sits ? 2.6 : 1.55, c = Math.cos(p.h), n = Math.sin(p.h), dx = jolt.dir[0] * c + jolt.dir[2] * n, dz = -jolt.dir[0] * n + jolt.dir[2] * c; f.swayV[0] = clamp(f.swayV[0] + dx * k * give, -give, give); f.swayV[1] = clamp(f.swayV[1] + dz * k * give, -give, give); f.knock = Math.max(f.knock, k); p.shaken = 0.5 + 2.6 * k * (0.7 + 0.6 * p.r());
    if (k > 0.5 && !sits && !f.climbs && !f.low && !(f.hold > 0.6) && !p.falls) { p.clutch = !!keeps(p); p.falls = 1.0 + 1.5 * k * p.r(); p.up = false; p.caught = 0.22 + 0.15 * p.r(); f.hands.l = f.hands.r = null; f.play('ready', { over: 0.34 + 0.12 * p.r() }); } } }
  f.slump = f.knock > 0.15 ? f.knock * 0.8 : clamp(hard - 0.8, 0, 0.6) * 0.5; if (p.shaken > 0) p.shaken -= dt; void shake;
  // On the way down they reach for an edge or a rail, and rest the other hand on the knee that is up; they let go once they stand again
  if (p.falls && !p.up && p.caught > 0 && (p.caught -= dt) <= 0 && p.backs && p.backs.now < p.backs.far - 0.02) p.caught = 0.01; else if (p.falls && !p.up && p.caught <= 0 && p.caught !== -9 && (p.caught = -9)) for (const s of ['l', 'r']) f.hands[s] = keeps(p) === s ? CLUTCH.low[s] : holds.near(p, s, f.size, 1.0) ?? (s === 'l' ? ONKNEE : null);
  if (p.falls) f.lean = Math.min(f.lean, -6); // the trunk upright: bent over the work they had, the arms would have no room before them
  if (p.falls && p.up && p.falls < 0.45 && (f.hands.l || f.hands.r)) { f.hands.l = f.hands.r = null; p.prop = null; }
  if (p.falls) { p.falls -= dt; if (p.falls <= 0 && !p.up) { p.up = true; p.falls = 0.9; f.play('idle', { over: 0.85 }); } else if (p.falls <= 0) p.falls = 0; if (p.falls) return true; }
  const on = hard > (p.holds ? 0.45 : 0.8) || p.shaken > 0; if (sits || f.climbs || f.lies) { if (on && f.sits && !f.lies && f.rise < 0.02) { f.lean = clamp(f.lean, -2, 8); f.hands.l = SEAT.l; f.hands.r = SEAT.r; p.holds = 'seat'; return true; } if (p.holds) { p.holds = null; f.hands.l = f.hands.r = null; p.left = 0; } return false; }
  // A step to what they can hold, and back to their work once the boat is steady again
  if (!p.there) p.step = p.came = null; else if (p.step) { const s = p.step, dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz), l = Math.min(d, 0.75 * dt), e = Math.atan2(Math.sin(s.h - p.h), Math.cos(s.h - p.h)), w = clamp(e, -2.4 * dt, 2.4 * dt); if (d > 1e-6) { p.x += (dx / d) * l; p.z += (dz / d) * l; } p.h += w; f.x = p.x; f.z = p.z; f.h = p.h; if (d - l > 0.01 || Math.abs(e - w) > 0.03) return true; p.step = null; if (s.back) p.came = null; } else if (!on && p.came && !p.holds) { p.calm = (p.calm ?? 0) + dt; if (p.calm > 1.2) { p.calm = 0; p.step = { ...p.came, back: true }; } return true; } else p.calm = 0;
  p.seeks = Math.max(0, (p.seeks ?? 0) - dt); if (on && !travels && p.there && p.holds === 'near' && !f.hold && !p.seeks && !p.errand && !f.low) p.holds = null; /* look again: the boat leans another way now */ p.rests = Math.max(0, (p.rests ?? 0) - dt); if ((on !== !!p.holds && !(on && p.rests > 0)) || (p.holds === 'near' && behind(p, travels ? 0.27 : 0.10)) || (p.holds === 'near' && travels && Math.hypot(p.x - p.heldAt[0], p.z - p.heldAt[1]) > 0.45)) { const let_ = !!p.holds; p.holds = null; f.hands.l = f.hands.r = null; f.hold = 0; if (let_ && on) p.rests = 0.55 + 0.4 * p.r(); else if (on && p.prop === 'broom') p.holds = 'broom'; else if (on) { const own = keeps(p); let l = own === 'l' ? null : holds.near(p, 'l', f.size), r = own === 'r' ? null : holds.near(p, 'r', f.size); if (!l && !r && p.there && !p.errand && !f.low && !(p.seeks > 0) && (p.seeks = 1.5) && (p.step = holds.seek?.(p) ?? null)) { p.came ??= { x: p.x, z: p.z, h: p.h }; f.hands.l = own === 'l' ? CLUTCH.l : null; f.hands.r = own === 'r' ? CLUTCH.r : null; return true; } p.clutch = !!own; if (travels && l && r) { if (p.at % 2) l = null; else r = null; } f.hands.l = own === 'l' ? CLUTCH.l : l; f.hands.r = own === 'r' ? CLUTCH.r : r; f.hold = l || r ? 1 : 0; p.holds = 'near'; p.heldAt = [p.x, p.z]; } else p.left = Math.min(p.left, 0.4); }
  if (on) { f.lean = Math.min(f.lean, 7); if (!f.hold && !travels) f.slump = Math.max(f.slump, 0.35); /* nothing to hold anywhere near: lower */ } return on && !travels;
}
// Seated: both hands on the edge of what is before them
// What somebody has in hand they keep: a book or a list against the chest with the left, anything else in the right. The other hand is free to take hold
const keeps = (p) => (!p.prop || p.prop === 'broom' || p.prop === 'plate' ? null : p.prop === 'book' || p.prop === 'board' ? 'l' : 'r'), CHEST = { l: { x: -0.06, y: 1.13, z: -0.25, tip: 14, turn: 62, roll: 78, curl: 0.3, in: 'body', id: 'chest' }, r: { x: 0.14, y: 1.10, z: -0.27, tip: 6, turn: 30, roll: 40, curl: 0.7, in: 'body', id: 'chest' } };
const CLUTCH = { ...CHEST, low: { l: { ...CHEST.l, y: 0.74, z: -0.22 }, r: { ...CHEST.r, y: 0.72 } } };
const ONKNEE = { in: 'body', x: -0.13, y: 0.58, z: -0.33, tip: 6, turn: 8, roll: 8, curl: 0.45 };
const SEAT = { l: { x: -0.30, y: 0.715, z: -0.16, tip: 2, turn: -6, roll: 12, curl: 0.55, in: 'body', id: 'arm' }, r: { x: 0.30, y: 0.715, z: -0.16, tip: 2, turn: -6, roll: 12, curl: 0.55, in: 'body', id: 'arm' } };
