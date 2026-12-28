// Where the flames of a fire on a ship may stand: places on its plating, the torn edge of a hole and stowed containers, never in the air. They are found by
// following lines from outside to the first steel they meet, a few in each frame, and kept for as long as that steel is there. Everything is in the ship's own directions
import * as THREE from 'three';
import { meets } from './shipholes.js';
import { edgeAt, lumpy, sh } from './tornplate.js';

const MANY = 80, TRIES = 420, up = (a, b) => a + Math.random() * (b - a), v = new THREE.Vector3(), smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
let frame = -1, spent = 0;

const tornAt = (p) => p.z + (lumpy(p.x * 0.35, p.y * 0.35, p.z * 0.1) - 0.5) * 9 + (lumpy(p.x * 0.9, p.y * 0.9, p.z * 0.9) - 0.5) * 3; // where the ragged break runs, as the shader has it (shipdamage.js)
function holed(u, p, slack) { // the shader leaves a hole here
  const { uHits, uCount } = u.hits; for (let i = 0; i < uCount.value; i++) { const h = uHits.value[i]; if (Math.hypot((p.x - h.x) * 0.55, p.y - h.y, (p.z - h.z) * 0.85) / h.w < edgeAt(p) + slack) return true; } return false;
}
// Where a stowed container is now, by the same sum as in the shader: shoved, crooked, sliding or gone. null: gone
function stowed(u, [x, y, z], out) {
  const { uHits, uKinds, uCount, uRoll, uTrim } = u.hits, own = sh(x * 0.37 + 2, y * 0.37 + 2, z * 0.37 + 2), roll = uRoll.value, trim = uTrim.value; let shove = 0; out.off.set(0, 0, 0);
  for (let i = 0; i < uCount.value; i++) {
    if (uKinds.value[i] < 0.5) continue; const h = uHits.value[i]; v.set(x - h.x, (y - h.y) * 0.5, (z - h.z) * 0.62); const d = v.length() / h.w; if (d < 1.25 + own * 0.75) return null; // a little more than the shader, whose sums are coarser
    const k = 1 - smooth(1.3, 3.1, d); if (own >= 0.25) shove = Math.max(shove, k); v.y += 0.8; out.off.addScaledVector(v.normalize(), k * (0.4 + own));
  }
  const lean = Math.max(Math.abs(roll) * 1.5, Math.abs(trim)), slip = Math.max(0, lean - (0.16 + own * 0.42 - (y - 9) * 0.012)) / 0.09; if (slip > 1.2) return null;
  out.off.x += Math.sign(roll + 0.0001) * slip * 16; out.off.y -= slip * slip * 7; if (Math.abs(trim) >= 0.2) out.off.z -= Math.sign(trim) * slip * 3;
  if (u.cutAt != null && Math.abs(z - u.cutAt) < 8 + own * 12) return null; out.a = (own - 0.5) * shove * 1.3; out.b = (((own * 7) % 1) - 0.5) * shove * 0.9; return out;
}
const box = { off: new THREE.Vector3(), a: 0, b: 0 };
function onBox(u, h, p) { // a place on one, wherever that has got to
  if (!stowed(u, h.box, box)) return false; const [x, y, z] = h.at, c = Math.cos(box.a), s = Math.sin(box.a), X = c * x + s * z, Z = c * z - s * x, C = Math.cos(box.b), S = Math.sin(box.b); // GLSL has its matrices by columns, and so has this
  p.set(h.box[0] + C * X + S * y + box.off.x, h.box[1] + C * y - S * X + box.off.y, h.box[2] + Z + box.off.z); return true;
}

const fits = (u, h, gone) => { // is the steel under it still there, and on which half of the ship?
  if (h.box) return onBox(u, h, h.p); if (h.id && (gone >> h.id) & 1) return false; if (holed(u, h.p, h.rim ? -0.03 : 0.015)) return false;
  if (u.cutAt == null) return true; const at = tornAt(h.p) - u.cutAt; h.aft = at > 0; return Math.abs(at) > 0.6;
};

// at: the middle of the fire. R: how far it reaches, metres. time: of this frame. Gives back what there is so far
export function footing(o, key, at, R, q, time) {
  const u = o.userData, all = (u.footings ??= new Map()), gone = q.tn ?? 0, mark = `${u.hits.uCount.value}|${q.ht?.at(-1)?.[2] ?? 0}|${gone}|${u.cutAt ?? ''}`; let f = all.get(key);
  if (!f || Math.hypot(f.x - at.x, f.y - at.y, f.z - at.z) > 1) { if (all.size > 24) all.delete(all.keys().next().value); all.set(key, (f = { x: at.x, y: at.y, z: at.z, R: 0, holds: [], mark: null, tries: 0})); }
  if (R > f.R * 1.15) { f.R = R; f.reach = Math.max(f.reach ?? 0, R * 1.1); f.tries = 0; f.dry = 0; }
  if (mark !== f.mark) { // it has been hit again, or something has gone: what stood there goes out
    const hits = u.hits.uCount.value; if (hits > (f.hits ?? hits)) for (let i = f.hits; i < hits; i++) { const h = u.hits.uHits.value[i]; if (Math.hypot(h.x - at.x, h.y - at.y, h.z - at.z) < h.w + f.R * 2) f.struck = (f.struck ?? 0) + 1; } f.hits = hits; // hit again, right here: the fire flares up
    f.mark = mark; f.had = -1; f.ring = 0; f.tries = 0; f.dry = 0; f.holds = f.holds.filter((h) => { if (h.rim || h.box || !fits(u, h, gone)) { h.dead = true; return false; } return true; });
    for (const h of (u.rims ?? []).flat()) { const d = v.copy(h.p).sub(at).length(); if (d < f.R * 1.2 + h.w * 1.1) add(u, f, { p: h.p.clone(), n: h.n, rim: true, id: 0 }, d, gone); }
    for (let i = 0; i < u.hits.uCount.value; i++) { const h = u.hits.uHits.value[i], d = Math.hypot(h.x - at.x, h.y - at.y, h.z - at.z); if (d < h.w) { f.reach = Math.max(f.reach, d + h.w * 1.5); if (u.boxes || (u.rims ?? [])[i]?.length) f.ring = Math.max(f.ring, d + h.w * 2.2); } } // the hole itself has nothing to stand on: it has to reach past it
    f.holds = f.holds.filter((h) => h.rim || astray(u, f, h) === false || !(h.dead = true));
    if (u.boxes) boxes(u, f, at);
  }
  if (frame !== time) { frame = time; spent = 0; }
  const t0 = performance.now(); while (f.holds.length < MANY && f.tries < TRIES && spent < 1.1) { f.tries++; const had = f.holds.length; seek(u, f, at, gone); if (f.holds.length > had) f.dry = 0; else if (++f.dry > 12 && f.holds.length < 12 && f.reach < f.R * 2.6 + 7) { f.reach *= 1.25; f.dry = 0; } if (performance.now() - t0 + spent > 1.1) break; }
  spent += performance.now() - t0; return f;
}
function add(u, f, h, d, gone) { if (!fits(u, h, gone)) return; h.d = Math.min(1, d / f.reach); f.holds.push(h); }

// Round a hole the fire keeps to its edge. A tongue alone on bare plating well away from it looks as if it hung in the air
const astray = (u, f, h) => f.ring > 0 && !h.box && !holed(u, h.p, h.n.y < 0.5 ? 0.35 : 0.8);
function thin(u, h, gone) { // a rail, a post or a wire: a flame is wider than that, and would seem to float
  const { x, y, z } = h.n, across = Math.abs(y) > 0.7 ? [[1, 0, 0], [0, 0, 1]] : [[0, 1, 0], [z, 0, -x]], steel = ([a, b, c], k) => meets(u.steel, [h.p.x + x * 0.6 + a * k, h.p.y + y * 0.6 + b * k, h.p.z + z * 0.6 + c * k], [-x, -y, -z], 1.2, gone);
  return across.some((a) => !steel(a, 0.45) && !steel(a, -0.45));
}

function seek(u, f, at, gone) {
  const t = Math.random() * 6.283, d = Math.sqrt(Math.random()) * f.reach; let from, way, far;
  if (Math.random() < 0.55) { from = [at.x + Math.cos(t) * d, at.y + 30, at.z + Math.sin(t) * d]; way = [0, -1, 0]; far = 30 + f.reach; } // onto a deck or a roof
  else if (Math.random() < 0.75) { const s = Math.random() < 0.75 ? Math.sign(at.x) || 1 : -(Math.sign(at.x) || 1); from = [at.x + s * (f.reach + 10), at.y + Math.sin(t) * d * 0.8, at.z + Math.cos(t) * d]; way = [-s, 0, 0]; far = f.reach + 11; } // against a wall
  else { const s = Math.random() < 0.5 ? -1 : 1; from = [at.x + Math.cos(t) * d, at.y + Math.sin(t) * d * 0.8, at.z + s * (f.reach + 6)]; way = [0, 0, -s]; far = f.reach + 7; }
  if (!way[1] && from[1] < u.closed && Math.abs(from[0]) < u.wide0(from[2], from[1], Math.sign(from[0]) || 1)) return; // that would be from inside the hull
  const h = meets(u.steel, from, way, far, gone); if (!h || h.n.y < -0.25) return; const away = Math.hypot(h.p.x - at.x, (h.p.y - at.y) * 0.8, h.p.z - at.z); if (away > f.reach) return;
  if (!way[1] && meets(u.steel, [h.p.x + h.n.x * 0.2, h.p.y + 0.2, h.p.z + h.n.z * 0.2], [h.n.x, 0, h.n.z], 5, gone)) return; // in a gap no one sees into
  if (u.boxes && h.n.y > 0.5 && u.boxes.some((b) => Math.abs(b[0] - h.p.x) < 1.3 && Math.abs(b[2] - h.p.z) < 6.3 && b[1] > h.p.y && stowed(u, b, box))) return; // under a container
  if (astray(u, f, h) || thin(u, h, gone)) return; add(u, f, { p: h.p, n: h.n, id: h.id }, away, gone);
}
function boxes(u, f, at) {
  const there = u.boxes.filter((b) => Math.hypot(b[0] - at.x, (b[1] - at.y) * 0.7, Math.max(0, Math.abs(b[2] - at.z) - 6)) < f.reach + 2 && stowed(u, b, box)), taken = (x, y, z) => there.some((b) => Math.abs(b[0] - x) < 1 && Math.abs(b[1] - y) < 1 && Math.abs(b[2] - z) < 2), list = [];
  for (const b of there) {
    const near = Math.sign(at.z - b[2]) || 1, side = Math.sign(at.x - b[0]) || 1, end = Math.min(5.9, Math.max(-5.9, at.z - b[2]));
    if (!taken(b[0], b[1] + 2.6, b[2])) for (let k = 0; k < 2; k++) list.push({ box: b, at: [up(-1, 1), 1.27, Math.min(5.9, Math.max(-5.9, end + up(-3, 3)))], n: new THREE.Vector3(0, 1, 0) });
    if (!taken(b[0], b[1], b[2] + near * 13.5) && Math.abs(at.z - b[2]) > 5) list.push({ box: b, at: [up(-1, 1), up(-1.2, 1), near * 6.08], n: new THREE.Vector3(0, 0, near) });
    if (!taken(b[0] + side * 2.44, b[1], b[2])) list.push({ box: b, at: [side * 1.2, up(-1.2, 1), Math.min(5.9, Math.max(-5.9, end + up(-3, 3)))], n: new THREE.Vector3(side, 0, 0) });
  }
  for (const h of list.sort(() => Math.random() - 0.5)) { if (f.holds.length > MANY * 0.3) break; h.p = new THREE.Vector3(); if (onBox(u, h, h.p)) add(u, f, h, h.p.distanceTo(v.set(at.x, at.y, at.z)), 0); }
}

// The next place for a flame. A fire has a heart, and as many smaller ones as its size allows, which creep on along the steel every few seconds. Flames crowd at them
// and join there, and thin out away from them. f.core: how near to a heart this one is, 1 to 0
export function step(o, f, wide, heart = false) { // heart: only at the first of them
  const l = f.holds, u = o.userData; if (!l.length) return null; const S = Math.max(wide * 1.15 + 1.2, f.ring ?? 0), hearts = (f.hearts ??= []);
  if (!f.seat || f.seat.dead || f.until < frame || f.until > frame + 20 || f.had !== l.length) {
    if (!f.seat || f.seat.dead) f.seat = l.reduce((p, h) => (h.d < p.d ? h : p)); else if (f.until < frame) { const h = f.near[Math.floor(Math.random() * f.near.length)]; if (h && !h.dead && h.d < 0.75) f.seat = h; }
    f.had = l.length; f.until = frame + up(5, 10); const by = (h) => h.p.distanceTo(f.seat.p), sorted = [...l].sort((p, q) => by(p) - by(q)); let n = sorted.findIndex((h) => by(h) > S); if (n < 0) n = l.length; f.near = sorted.slice(0, Math.max(n, 7)); for (const c of hearts) if (c) c.until = -1; // they are lit in any order, so there can be gaps
  }
  const near = f.near, any = () => near[Math.floor(Math.random() * near.length)], many = Math.min(6, 1 + Math.round(S / 2.6)), i = heart ? 0 : Math.floor(Math.random() ** 1.7 * many); let c = hearts[i];
  if (!c || c.h.dead || c.until < frame || c.until > frame + 20) {
    const was = c && !c.h.dead && near.includes(c.h) ? c.h : null; let h = f.seat; if (i) { h = any(); for (let k = 0; k < 5; k++) { const p = any(); if (was ? p !== was && p.p.distanceToSquared(was.p) < h.p.distanceToSquared(was.p) : hearts.every((q, j) => !q || j === i || q.h.p.distanceTo(p.p) > q.h.p.distanceTo(h.p))) h = p; } }
    const size = i ? up(0.35, 0.85) : 1, R = (0.9 + Math.min(S, wide * 1.15 + 1.2) * 0.62) * (0.55 + 0.45 * size), by = (p) => p.p.distanceTo(h.p); let round = near.filter((p) => by(p) < R && p.n.dot(h.n) > -0.2); if (round.length < 4) round = [...near].sort((p, q) => by(p) - by(q)).slice(0, 5);
    c = hearts[i] = { h, size, R, round, until: frame + up(2.5, 7) };
  }
  const stray = !heart && Math.random() < 0.07; let p = stray ? any() : c.round[Math.floor(Math.random() * c.round.length)]; if (!stray) for (let k = 0; k < 1; k++) { const q = c.round[Math.floor(Math.random() * c.round.length)]; if (q.p.distanceToSquared(c.h.p) < p.p.distanceToSquared(c.h.p)) p = q; }
  const core = (at) => { f.core = stray ? 0 : c.size * Math.max(0, 1 - at.distanceTo(c.h.p) / (c.R * 1.15)); }; core(p.p);
  let q = null, least = 1e9; for (let k = 0; k < 8; k++) { const h = c.round[Math.floor(Math.random() * c.round.length)], d = h.p.distanceToSquared(p.p); if (h !== p && d < least) { least = d; q = h; } }
  if (!q || p.box || q.box || p.aft !== q.aft || p.n.dot(q.n) < 0.96) return p; v.copy(q.p).sub(p.p); const far = v.length(), off = Math.abs(v.dot(p.n)); if (far > 5 || off > 0.12 + far * 0.03) return p; // anywhere between two places on the same plate
  const m = { p: p.p.clone().addScaledVector(v, Math.random()), n: p.n, d: p.d, aft: p.aft, rim: p.rim, of: [p, q] }; if (holed(u, m.p, p.rim ? -0.1 : 0.01)) return p; core(m.p); return m;
}
// Where it is in the world now. false: what it stood on has gone
export function stand(o, h, p, n = null) {
  const u = o.userData; if (h.dead || h.of?.some((k) => k.dead)) return false; if (h.box && !onBox(u, h, h.p)) { h.dead = true; return false; } const m = (u.cutAt != null ? u.partAt(h.aft ? 1e4 : -1e4) : o).matrixWorld;
  p.copy(h.p).addScaledVector(h.n, 0.04).applyMatrix4(m); if (n) n.copy(h.n).transformDirection(m); return true;
}
