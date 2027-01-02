// Somebody on foot in a described submarine. Their place is kept in the boat's own metres, so walking never notices how the boat moves, how deep it is or how far from
// the middle of the map: that only comes in through the slope of the deck and the water. No page and no three.js here; test/submarine-prototype.test.js uses it too.
import { space, bodyOf } from '../boats/fit.js';
import { aimed, gaze, others } from '../aboard/targets.js'; import { hinge } from '../boats/hinge.js';

const WALK = 1.35, RUN = 2.7, CLIMB = 1.1, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function createMover(boat, { height = 1.79, at, yaw = 0, zone = null } = {}) { // zone(x, y, z): { id, name } of a place, for the words on doors and ladders
  const s = space(boat), doors = new Map(boat.doors.map((d) => [d.id, { d, want: d.kind === 'opening' ? 1 : 0, open: d.kind === 'opening' ? 1 : 0 }])), v = [0, 0];
  const me = {
    space: s, doors, body: bodyOf(height), at: [...(at ?? boat.posts[0].at)], yaw, pitch: 0, climb: null, post: null, speed: 0, blocked: null, walked: 0,
    set height(h) { const was = me.body; me.body = bodyOf(h); if (!me.post && stops(...me.at)) me.body = was; }, get height() { return me.body.height; },
    isOpen: (d) => doors.get(d.id).open > 0.72, room: () => boat.rooms.find((r) => me.at[2] >= r.from && me.at[2] < r.to),
    // What there is to do from here, each as something the eye can rest on (aboard/targets.js). `more`: what others add, called with the place of the feet
    more: null, targets() {
      const [x, y, z] = me.at, out = [], flat = (q) => Math.hypot(x - q[0], z - q[2]);
      for (const { d, want } of doors.values()) if (d.kind === 'hatch' && Math.abs(d.at[1] - y) < 0.01 && flat(d.at) < 1.7) {
        const mid = (d.sill + d.top) / 2, o = { kind: 'door', door: d, reach: 2.1, name: `${want ? 'close' : 'open'} the door${to(d.at[0], y, d.at[2] + (z < d.at[2] ? 0.5 : -0.5))}` }, on = (id, at, box, rank = 0) => out.push({ ...o, id: `door.${d.id}${id}`, at, box, rank });
        if (!want) on('', [d.at[0], y + mid, d.at[2]], [d.wide / 2, (d.top - d.sill) / 2, 0.1]);
        else { const [hx, , hz] = hinge(d), a = d.swing ?? 1.8, l = d.wide / 2 + 0.05; on('', [hx + Math.cos(a) * l, y + mid, hz + Math.sin(a) * l], [Math.abs(Math.cos(a)) * l, (d.top - d.sill) / 2, Math.abs(Math.sin(a)) * l]); on('.way', [d.at[0], y + mid, d.at[2]], [d.wide / 2, (d.top - d.sill) / 2, 0.1], -9); } // the leaf where it hangs; the empty opening only if nothing else is meant
      }
      for (const l of boat.ladders) if (l.joins.includes(y) && flat([l.at[0] + l.off[0], y, l.at[1] + l.off[1]]) < 0.95) { const i = l.joins.indexOf(y), up = l.joins[i - 1], down = l.joins[i + 1], [lx, lz] = l.at, on = (way, t, low, high, wide) => out.push({ id: `deck.${l.id}.${way}`, kind: 'ladder', ladder: l, to: t, at: [lx, y + (low + high) / 2, lz], box: [wide, (high - low) / 2, wide], name: `climb ${way}${to(lx, t, lz)}` });
        if (up !== undefined) on('up', up, down === undefined ? 0.1 : 1.3, 2.7, 0.24); if (down !== undefined) on('down', down, -0.5, up === undefined ? 1.75 : 1.2, 0.36); }
      for (const p of boat.posts) if (p.at[1] === y && flat(p.at) < 1.25) out.push({ id: `post.${p.id}`, kind: 'post', post: p, at: [p.at[0] + Math.sin(p.facing) * 0.25, y + 1, p.at[2] - Math.cos(p.facing) * 0.25], box: [0.28, 0.5, 0.28], name: `${p.pose === 'sit' ? 'sit down' : 'work'}: ${p.name}` });
      if (me.more) out.push(...me.more(me.at)); return out;
    },
    // A wall, or a shut door, between the eye and something: it can't be reached through it
    blocks(t, eye) {
      for (const w of walls) { if (w.y !== undefined && Math.abs(w.y - me.at[1]) > 0.01) continue; const a = eye[2] - w.z, b = t.at[2] - w.z; if (a * b >= 0 || Math.abs(b) < 0.16) continue; const k = a / (a - b), x = eye[0] + (t.at[0] - eye[0]) * k, h = eye[1] + (t.at[1] - eye[1]) * k; if (!boat.doors.some((d) => d.at[2] === w.z && Math.abs(x - d.at[0]) < (d.wide ?? 1) / 2 && h > d.at[1] + (d.sill ?? 0) - 0.05 && h < d.at[1] + (d.top ?? 9) + 0.05 && doors.get(d.id).open > 0.3)) return true; } return false;
    },
    // The one thing that is looked at, and the rest within reach, for the words on the screen
    near() { if (me.climb) return null; if (me.post) return { kind: 'leave', name: `leave: ${me.post.name}` }; const e = eyeAt(); return aimed(me.targets(), e, gaze(me.yaw, me.pitch), { blocked: (t) => me.blocks(t, e) }); },
    beside(one = me.near()) { if (me.climb || me.post) return []; const e = eyeAt(); return others(me.targets().filter((t) => t.rank !== -9 && t.id !== one?.id && !me.blocks(t, e)), e, gaze(me.yaw, me.pitch), one, 100); },
    use(o = me.near()) {
      if (!o || o.off) return o ?? null; if (o.use) { o.use(); return o; } if (o.kind === 'door') { const q = doors.get(o.door.id); if (q.want && Math.abs(me.at[2] - o.door.at[2]) < me.body.r + 0.15 && me.at[1] === o.door.at[1]) return null; q.want = q.want ? 0 : 1; }
      if (o.kind === 'ladder' && o.to !== undefined) { const l = o.ladder; me.climb = { l, k: 0, from: [...me.at], y1: o.to, long: Math.abs(o.to - me.at[1]) / CLIMB + 1.1 }; v[0] = v[1] = 0; }
      if (o.kind === 'post') { me.post = o.post; me.back = [...me.at]; me.at = [...o.post.at]; me.yaw = o.post.facing; me.pitch = o.post.use === 'table' ? -0.75 : -0.12; v[0] = v[1] = 0; }
      if (o.kind === 'leave') { const p = me.post; me.post = null; if (p.pose === 'sit' || stops(...me.at)) me.at = stops(...me.back) ? free(p.at) : me.back; } return o;
    },
    // want: { ahead, side: -1 to 1, run }. slope: [to starboard, to the stern], how far the deck falls that way (the tangent). wet: metres of water over the deck
    step(dt, want = {}, { slope = [0, 0], wet = 0 } = {}) {
      for (const q of doors.values()) { const in_ = me.at[1] === q.d.at[1] && Math.abs(me.at[2] - q.d.at[2]) < me.body.r + 0.12 && Math.abs(me.at[0] - q.d.at[0]) < 0.6; if (!(q.want < q.open && in_)) q.open = clamp(q.open + Math.sign(q.want - q.open) * dt * (q.d.kind === 'hatch' && q.open < 0.2 ? 0.3 : 1.1), Math.min(q.open, q.want), Math.max(q.open, q.want)); }
      if (me.climb) { const c = me.climb, { l } = c; c.k = Math.min(1, c.k + dt / c.long); const t = c.k * c.long, on = [l.at[0], l.at[1]], off = [l.at[0] + l.off[0], l.at[1] + l.off[1]], ease = (k) => k * k * (3 - 2 * k), step = 0.55, up = clamp((t - step) / (c.long - 2 * step), 0, 1); me.at[1] = c.from[1] + (c.y1 - c.from[1]) * up; const [a, b, k] = t < step ? [[c.from[0], c.from[2]], on, t / step] : t > c.long - step ? [on, off, 1 - (c.long - t) / step] : [on, on, 0]; me.at[0] = a[0] + (b[0] - a[0]) * ease(k); me.at[2] = a[1] + (b[1] - a[1]) * ease(k); me.speed = 0.5; if (c.k >= 1) { me.climb = null; me.at = [off[0], c.y1, off[1]]; } return; }
      if (me.post) { me.speed = 0; return; } const c = Math.cos(me.yaw), n = Math.sin(me.yaw), l = Math.max(1, Math.hypot(want.ahead ?? 0, want.side ?? 0)), a = (want.ahead ?? 0) / l, e = (want.side ?? 0) / l, x = e * c + a * n, z = e * n - a * c; // the way somebody looks is 0 to the bow, growing to starboard
      const hill = -(x * slope[0] + z * slope[1]), top = (want.run ? RUN : WALK) * clamp(1 - hill * 1.6, 0.35, 1.15) * clamp(1.1 - wet * 0.75, 0.3, 1), k = 1 - Math.exp(-dt * 10); v[0] += (x * top - v[0]) * k; v[1] += (z * top - v[1]) * k; me.blocked = null;
      const steps = Math.max(1, Math.ceil((Math.hypot(...v) * dt) / 0.04)), was = [me.at[0], me.at[2]]; for (let i = 0; i < steps; i++) { const [px, y, pz] = me.at, qx = px + (v[0] * dt) / steps, qz = pz + (v[1] * dt) / steps, hit = stops(qx, y, qz); if (!hit) { me.at[0] = qx; me.at[2] = qz; continue; } me.blocked = hit; if (!stops(qx, y, pz)) { me.at[0] = qx; v[1] *= 0.6; } else if (!stops(px, y, qz)) { me.at[2] = qz; v[0] *= 0.6; } else { v[0] = v[1] = 0; break; } }
      const went = Math.hypot(me.at[0] - was[0], me.at[2] - was[1]); me.walked += went; me.speed = dt > 0 ? went / dt : 0;
    },
    eye: (stand, sit) => me.at[1] + (me.post?.pose === 'sit' ? sit : stand),
  };
  const walls = [...boat.rooms.slice(1).map((r) => ({ z: r.from })), ...(boat.walls ?? [])], eyeAt = () => [me.at[0], me.at[1] + me.body.height * 0.936, me.at[2]], to = (x, y, z) => { const n = zone?.(x, y + 1, z)?.name; return n ? `: ${n}` : ''; };
  const stops = (x, y, z) => s.stops(x, y, z, me.body, me.isOpen); me.stops = stops;
  const free = ([x, y, z]) => { for (let r = 0.1; r < 2; r += 0.1) for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, q = [x + Math.sin(a) * r, y, z + Math.cos(a) * r]; if (!stops(...q)) return q; } return [x, y, z]; };
  if (stops(...me.at)) me.at = free(me.at); return me;
}
