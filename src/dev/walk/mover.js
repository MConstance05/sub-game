// Somebody on foot in a described submarine. Their place is kept in the boat's own metres, so walking never notices how the boat moves, how deep it is or how far from
// the middle of the map: that only comes in through the slope of the deck and the water. No page and no three.js here; test/submarine-prototype.test.js uses it too.
import { space, bodyOf } from '../boats/fit.js';

const WALK = 1.35, RUN = 2.7, CLIMB = 1.1, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function createMover(boat, { height = 1.79, at, yaw = 0 } = {}) {
  const s = space(boat), doors = new Map(boat.doors.map((d) => [d.id, { d, want: d.kind === 'opening' ? 1 : 0, open: d.kind === 'opening' ? 1 : 0 }])), v = [0, 0];
  const me = {
    space: s, doors, body: bodyOf(height), at: [...(at ?? boat.posts[0].at)], yaw, pitch: 0, climb: null, post: null, speed: 0, blocked: null, walked: 0,
    set height(h) { const was = me.body; me.body = bodyOf(h); if (!me.post && stops(...me.at)) me.body = was; }, get height() { return me.body.height; },
    isOpen: (d) => doors.get(d.id).open > 0.72, room: () => boat.rooms.find((r) => me.at[2] >= r.from && me.at[2] < r.to),
    // What there is to do from here: a door, a ladder, a place to work at
    near() {
      if (me.climb) return null; if (me.post) return { kind: 'leave', name: `leave: ${me.post.name}` }; const [x, y, z] = me.at, ahead = (px, pz) => { const a = px - x, b = pz - z, l = Math.hypot(a, b) || 1; return (a * Math.sin(me.yaw) - b * Math.cos(me.yaw)) / l; }; let best = null, far = 9; const offer = (o, d, wide = 0.2) => { if (d < far && (d < 0.45 || o.ahead > wide)) { far = d; best = o; } };
      for (const { d, want } of doors.values()) if (d.kind === 'hatch' && d.at[1] === y) { const q = Math.hypot(x - d.at[0], z - d.at[2]); if (q < 1.5) offer({ kind: 'door', door: d, ahead: ahead(d.at[0], d.at[2]), name: want ? 'close the door' : 'open the door' }, q); }
      for (const l of boat.ladders) if (l.joins.includes(y)) { const q = Math.hypot(x - l.at[0] - l.off[0], z - l.at[1] - l.off[1]); if (q < 0.8) { const i = l.joins.indexOf(y), up = l.joins[i - 1], down = l.joins[i + 1], to = me.pitch > 0.08 || down === undefined ? up ?? down : down; offer({ kind: 'ladder', ladder: l, to, ahead: ahead(...l.at), name: `climb ${to > y ? 'up' : 'down'}${up !== undefined && down !== undefined ? ` (look ${to > y ? 'down' : 'up'} for the other way)` : ''}` }, q, -0.2); } }
      for (const p of boat.posts) if (p.at[1] === y) { const q = Math.hypot(x - p.at[0], z - p.at[2]); if (q < 1.05) offer({ kind: 'post', post: p, ahead: q < 0.5 ? 1 : ahead(p.at[0], p.at[2]), name: `${p.pose === 'sit' ? 'sit down' : 'work'}: ${p.name}` }, q + 0.1, 0.3); }
      return best;
    },
    use(o = me.near()) {
      if (!o) return null; if (o.kind === 'door') { const q = doors.get(o.door.id); if (q.want && Math.abs(me.at[2] - o.door.at[2]) < me.body.r + 0.15 && me.at[1] === o.door.at[1]) return null; q.want = q.want ? 0 : 1; }
      if (o.kind === 'ladder' && o.to !== undefined) { const l = o.ladder; me.climb = { l, k: 0, from: [...me.at], y1: o.to, long: Math.abs(o.to - me.at[1]) / CLIMB + 1.1 }; v[0] = v[1] = 0; }
      if (o.kind === 'post') { me.post = o.post; me.back = [...me.at]; me.at = [...o.post.at]; me.yaw = o.post.facing; me.pitch = o.post.use === 'table' ? -0.75 : -0.12; v[0] = v[1] = 0; }
      if (o.kind === 'leave') { const p = me.post; me.post = null; if (p.pose === 'sit' || stops(...me.at)) me.at = stops(...me.back) ? free(p.at) : me.back; } return o;
    },
    // want: { ahead, side: -1 to 1, run }. slope: [to starboard, to the stern], how far the deck falls that way (the tangent). wet: metres of water over the deck
    step(dt, want = {}, { slope = [0, 0], wet = 0 } = {}) {
      for (const q of doors.values()) { const in_ = me.at[1] === q.d.at[1] && Math.abs(me.at[2] - q.d.at[2]) < me.body.r + 0.12 && Math.abs(me.at[0] - q.d.at[0]) < 0.6; if (!(q.want < q.open && in_)) q.open = clamp(q.open + Math.sign(q.want - q.open) * dt * 1.1, Math.min(q.open, q.want), Math.max(q.open, q.want)); }
      if (me.climb) { const c = me.climb, { l } = c; c.k = Math.min(1, c.k + dt / c.long); const t = c.k * c.long, on = [l.at[0], l.at[1]], off = [l.at[0] + l.off[0], l.at[1] + l.off[1]], ease = (k) => k * k * (3 - 2 * k), step = 0.55, up = clamp((t - step) / (c.long - 2 * step), 0, 1); me.at[1] = c.from[1] + (c.y1 - c.from[1]) * up; const [a, b, k] = t < step ? [[c.from[0], c.from[2]], on, t / step] : t > c.long - step ? [on, off, 1 - (c.long - t) / step] : [on, on, 0]; me.at[0] = a[0] + (b[0] - a[0]) * ease(k); me.at[2] = a[1] + (b[1] - a[1]) * ease(k); me.speed = 0.5; if (c.k >= 1) { me.climb = null; me.at = [off[0], c.y1, off[1]]; } return; }
      if (me.post) { me.speed = 0; return; } const c = Math.cos(me.yaw), n = Math.sin(me.yaw), l = Math.max(1, Math.hypot(want.ahead ?? 0, want.side ?? 0)), a = (want.ahead ?? 0) / l, e = (want.side ?? 0) / l, x = e * c + a * n, z = e * n - a * c; // the way somebody looks is 0 to the bow, growing to starboard
      const hill = -(x * slope[0] + z * slope[1]), top = (want.run ? RUN : WALK) * clamp(1 - hill * 1.6, 0.35, 1.15) * clamp(1.1 - wet * 0.75, 0.3, 1), k = 1 - Math.exp(-dt * 10); v[0] += (x * top - v[0]) * k; v[1] += (z * top - v[1]) * k; me.blocked = null;
      const steps = Math.max(1, Math.ceil((Math.hypot(...v) * dt) / 0.04)), was = [me.at[0], me.at[2]]; for (let i = 0; i < steps; i++) { const [px, y, pz] = me.at, qx = px + (v[0] * dt) / steps, qz = pz + (v[1] * dt) / steps, hit = stops(qx, y, qz); if (!hit) { me.at[0] = qx; me.at[2] = qz; continue; } me.blocked = hit; if (!stops(qx, y, pz)) { me.at[0] = qx; v[1] *= 0.6; } else if (!stops(px, y, qz)) { me.at[2] = qz; v[0] *= 0.6; } else { v[0] = v[1] = 0; break; } }
      const went = Math.hypot(me.at[0] - was[0], me.at[2] - was[1]); me.walked += went; me.speed = dt > 0 ? went / dt : 0;
    },
    eye: (stand, sit) => me.at[1] + (me.post?.pose === 'sit' ? sit : stand),
  };
  const stops = (x, y, z) => s.stops(x, y, z, me.body, me.isOpen); me.stops = stops;
  const free = ([x, y, z]) => { for (let r = 0.1; r < 2; r += 0.1) for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, q = [x + Math.sin(a) * r, y, z + Math.cos(a) * r]; if (!stops(...q)) return q; } return [x, y, z]; };
  if (stops(...me.at)) me.at = free(me.at); return me;
}
