// Those who were hurt: whoever was at a machine when it was destroyed, or close to a large hole when it was torn. They are thrown back a step, their legs give way, and they lie as they fell, eyes shut, and
// breathe; who sat at a desk sinks onto it. Somebody with a first aid case comes and kneels beside them as soon as there is anybody free. After a while they come round, sit up, and about a minute after they
// fell they get to their feet and go to rest. No blood and no wounds, on purpose. Cold water brings them round sooner; water that gets over them takes them out of sight (crew.js). Worked out from what the
// host tells of the boat, so nothing is sent for it. How a body does all this: hurt.js
import { partOf, holesOf } from '../../damage/read.js';
import * as THREE from 'three';
import { KINDS, fallOf } from './hurt.js';
import { holdOf } from './figure.js';

const NEAR = 0.75, BLAST = 1.7, at = (x, y, z, o) => ({ x, y, z, tip: 0, turn: 0, roll: 0, curl: 0.3, ...o }), SLUMPED = { l: at(-0.20, 0.79, -0.42, { turn: 38, tip: -4 }), r: at(0.27, 0.79, -0.36, { turn: 22, tip: -4 }), lean: 46, look: [0.15, 0.9] };
const DAZED = { l: at(-0.20, 0.785, -0.36, { turn: 24, tip: 2, curl: 0.3 }), r: at(0.115, -0.03, -0.085, { in: 'head', tip: -62, turn: -24, roll: 60, curl: 0.25 }), lean: 17, look: [0.1, 0.55] };
export const beside = (b, p) => p.y < b[4] && p.y + 1.8 > b[1] && Math.hypot(Math.max(0, b[0] - p.x, p.x - b[3]), Math.max(0, b[2] - p.z, p.z - b[5])) < NEAR;
const LONG = { side: [-0.72, -0.4, 0, 0.4, 0.78], back: [-0.8, -0.4, 0, 0.4, 0.78], front: [-0.8, -0.4, 0, 0.4, 0.78], heap: [-0.5, -0.2, 0, 0.15] };
/** How somebody who stands at p can fall: { a: where the head comes to lie (a heading), kind, g, at: the place under the pelvis, free: 0 to 1 }. from: what threw them, [x, z]. taken: [[x, z]] where others lie. keep: places that have to stay clear */
export function room(ways, p, { from = null, taken = [], keep = () => false } = {}) {
  let best = null; for (let i = 0; i < 20; i++) { const heap = i >= 16, a = p.h + (heap ? [1, -1, 1, -1][i - 16] * (Math.PI / 2) + [0, 0, 0.5, -0.5][i - 16] : (i * Math.PI) / 8), f = heap ? { kind: 'heap', g: Math.sin(a - p.h) > 0 ? 1 : -1 } : fallOf(p.h, a), s = Math.sin(a), c = -Math.cos(a), [fa, fb] = KINDS[f.kind].from, k = p.size ?? 1, bx = f.g * c, bz = -f.g * s, px = p.x - (fa * s + fb * bx) * k, pz = p.z - (fa * c + fb * bz) * k; let n = 0, all = 0, bad = 0;
    for (const d of LONG[f.kind]) for (const w of d ? [0] : [0, 0.22, -0.22]) { const x = px + (s * d - bx * w) * k, z = pz + (c * d - bz * w) * k; all++; if (ways.fits(x, p.y, z, true)) n++; if (keep(x, p.y, z)) bad += 0.16; if (taken.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.42)) bad += 0.3; }
    const past = [0.55, -0.55].some((w) => ways.fits(px - bx * w, p.y, pz - bz * w, true)) ? 0.08 : 0, away = from ? 0.16 * ((px - from[0]) * s + (pz - from[1]) * c) / (Math.hypot(px - from[0], pz - from[1]) || 1) : 0, score = (n / all) * 2 - bad + past + away - (heap ? 0.5 : 0) - (f.kind === 'front' ? 0.04 : 0); if (!best || score > best.score) best = { score, a, ...f, at: [px, p.y, pz], free: n / all }; }
  return best;
}
// Where the middle of the chest, the hips and the knees of somebody lie who fell so
export const spotsOf = ({ a, kind, at: [x, , z] }, size = 1) => (kind === 'heap' ? [0, -0.35] : [0.45, 0, -0.45]).map((d) => [x + Math.sin(a) * d * size, z - Math.cos(a) * d * size]);
const mild = (p) => (p.at * 7) % 5 < 2; // these come round by themselves before long
export function casualties({ list, ways, minds, away, take, keep = () => false, recovers = () => {} }) {
  const known = new Set(), lying = () => list.filter((p) => p.still === 'deck' && !p.gone), taken = () => lying().flatMap((p) => p.hurt.spots);
  const fell = (p, from = null) => { if (p.still || p.gone || p.other || p.team !== undefined || p.f.climbs || away.has(p.id)) return; p.errand = p.flees = p.duty2 = null; p.told = undefined; p.bag = null; const f = p.f, u = { t: 0, stage: 'out', helped: 0, from, spots: [], wakes: mild(p) ? 15 + (p.at % 9) : 72 + (p.at % 11) }; minds.drop?.(p); p.hurt = u;
    if (f.seat && !f.lies && f.rise < 1) { f.wantUp = false; take(p, SLUMPED); p.still = 'seat'; u.spots = [[p.x, p.z]]; } else if (f.lies && f.rise < 1) p.still = 'berth'; else { take(p, {}); p.still = 'deck'; u.stage = 'reels'; u.steps = !f.low && !f.seat && from; f.seat = f.lies = null; f.rise = 2; f.squeeze = 0; f.stoop = 0; } };
  const go = (p, stage) => { p.hurt.stage = stage; p.hurt.t = 0; }, over = (p) => { p.still = null; p.hurt = null; p.body.blink = null; p.dazed = 25; p.left = 0; recovers(p); };
  // One picture on for one of them. seen: somebody can see it
  function live(p, dt, seen, sway) {
    const u = p.hurt, f = p.f, D = f.down; if (!u) return; u.t += dt; const cold = u.wet > 0.06, wakes = u.stage === 'out' && (u.t > u.wakes || u.helped > 20 || (cold && u.t > 4)), rises = u.stage === 'sits' && (u.t > 26 || (u.helped > 8 && u.t > 14) || (cold && u.t > 2));
    if (p.still === 'deck') {
      if (u.stage === 'reels') { // a step or two back from it, before the legs give way
        if (u.steps && u.t < 0.5) { const [x, z] = u.from, l = Math.hypot(p.x - x, p.z - z) || 1, v = 1.5 * (1 - u.t / 0.5), nx = p.x + ((p.x - x) / l) * v * dt, nz = p.z + ((p.z - z) / l) * v * dt; if (ways.fits(nx, p.y, nz, true)) { f.vx = (nx - p.x) / dt; f.vz = (nz - p.z) / dt; p.x = nx; p.z = nz; } else f.vx = f.vz = 0; f.quick = true; f.stoop = 0.8; Object.assign(f, { x: p.x, y: p.y, z: p.z, h: p.h }); }
        else if (u.steps && f.stepping && seen && u.t < 0.85) f.vx = f.vz = 0; // the foot that is in the air comes down first
        else { f.vx = f.vz = 0; p.v = 0; f.quick = false; f.stoop = 0; const r = (u.lies = room(ways, p, { from: u.from, taken: taken(), keep })); u.spots = spotsOf(r, p.size); Object.assign(f, { x: p.x, y: p.y, z: p.z, h: p.h }); if (seen) p.body.pose(true); D.fall(r.at, r.a, r); if (!seen) D.skip(9); go(p, 'out'); } }
      else if (wakes) { D.wake(); go(p, 'wakes'); } else if (u.stage === 'wakes' && D.done()) go(p, 'sits');
      else if (rises) { const spot = [[0.26, 0], [0.12, 0], [0.38, 0], [0.26, 0.2], [0.26, -0.2], [0, 0]].map(([b, a]) => D.stands(b, a)).find(([x, z]) => ways.fits(x, p.y, z, true)) ?? D.stands(); [p.x, p.z, p.h] = spot; p.v = 0; Object.assign(f, { x: p.x, y: p.y, z: p.z, h: p.h, vx: 0, vz: 0 }); f.plant(); D.rise(); go(p, 'rises'); }
      else if (u.stage === 'sits' && (u.next = (u.next ?? 6) - dt) < 0) { u.next = 6 + (p.at % 5); D.shift(); }
      if (!seen) D.skip(dt); if (u.stage === 'rises' && !D.on) { over(p); return; }
    } else if (wakes) { go(p, 'sits'); if (p.still === 'seat') take(p, DAZED); else { over(p); return; } } else if (rises) { over(p); return; }
    if (seen) { f.step(dt, sway); f.advance(dt); p.body.gaze = p.still === 'seat' ? (u.stage === 'out' ? [0.15, 0.9] : [0.1, 0.5]) : null; p.body.blink = u.stage === 'out' && u.t > (p.still === 'deck' ? 0.4 : 0) ? 1 : null; }
  }
  return Object.assign((me) => {
    const d = me?.dm; if (!d?.p && !d?.h) { if (known.size) { known.clear(); for (const p of list) if (p.still) { p.still = null; p.hurt = null; p.body.blink = null; if (p.f.down) p.f.down.on = false; p.left = 0; minds.put(p, p.aimHome); } } return; }
    for (const [id, s] of Object.entries(d.p ?? {})) { const k = `p.${id}`; if (s !== 3 || known.has(k)) continue; known.add(k); const b = !d.wo?.includes(id) && partOf(id)?.bounds; if (b) for (const p of list) if (beside(b, p)) fell(p, [(b[0] + b[3]) / 2, Math.min(b[5], Math.max(b[2], p.z))]); }
    for (const h of holesOf(me)) { const k = `h.${h.n}`; if (known.has(k)) continue; known.add(k); if (h.area > 0.1) for (const p of list) if (Math.hypot(h.at[0] - p.x, h.at[1] - p.y - 1, h.at[2] - p.z) < BLAST) fell(p, [h.at[0], h.at[2]]); }
  }, { live, fell, taken, lying });
}
// ---- first aid. Where somebody kneels beside one who lies there: { x, z, h }, or stands beside one in a chair. And what they do there, which changes as the other one comes round
const turnTo = (x, z, u, w) => Math.atan2(u - x, -(w - z));
export function asideOf(ways, p) {
  const u = p.hurt; if (p.still === 'seat') { for (const [x, z] of ways.places(p.x, p.y, p.z, 6, 0.3, 6)) if (Math.hypot(x - p.x, z - p.z) > 0.42) return { x, y: p.y, z, h: turnTo(x, z, p.x + Math.sin(p.h) * 0.2, p.z - Math.cos(p.h) * 0.2) }; return null; } if (!u.lies) return null;
  const { a, kind, g, at: [x, y, z] } = u.lies, s = Math.sin(a), c = -Math.cos(a), bx = g * c, bz = -g * s, chest = kind === 'heap' ? 0.05 : 0.40, cx = x + s * chest, cz = z + c * chest;
  for (const [d, b] of kind === 'heap' ? [[0.58, 0], [0.48, -0.36], [0.38, 0.46], [0, -0.5]] : [[0, kind === 'back' ? 0.33 : -0.31], [0, kind === 'back' ? -0.33 : 0.43], [0, kind === 'back' ? 0.50 : -0.50], [-0.25, -0.42], [-0.25, 0.5], [0.6, 0]]) { const X = cx + s * d + bx * b, Z = cz + c * d + bz * b; if (ways.fits(X, y, Z, true)) return { x: X, y, z: Z, h: turnTo(X, Z, cx, cz) }; } return null;
}
// Hands on the one who lies or sits there: on a shoulder and the back, where these are now
const THICK = { spine_01: 0.12, spine_02: 0.13, spine_03: 0.13, upperarm_l: 0.06, upperarm_r: 0.06, neck_01: 0.06 };
const palm = (p, me, bone, side) => { const c = Math.cos(me.h), n = Math.sin(me.h), g = side === 'l' ? -0.2 : 0.2, q = p.f.ofBone(bone).clone(), from = new THREE.Vector3(me.x + g * c, me.y + 1, me.z + g * n), far = Math.hypot(me.x - q.x, me.z - q.z) || 1, lies = p.still !== 'seat' && (p.hurt.stage === 'out' || p.hurt.stage === 'wakes'), flat = lies ? 0.35 : 0.9, high = Math.sqrt(1 - flat * flat), dx = ((me.x - q.x) / far) * flat, dz = ((me.z - q.z) / far) * flat, r = THICK[bone] ?? 0.08; if (bone.startsWith('spine')) { q.x += g * 0.45 * c; q.z += g * 0.45 * n; } /* each hand on its own side of the back or chest */ return { ...holdOf({ id: `on.${p.id}.${bone}.${p.hurt.stage}`, at: [q.x + dx * r, q.y + high * r, q.z + dz * r], face: [dx, high, dz] }, side, me.size, from), curl: 0.2, bone }; };
/** Each moment, for whoever kneels beside somebody hurt: the hands stay where they are on them as they come round and sit up */
export function besides(p, me) { if (p.hurt && me.f.hands) for (const s of ['l', 'r']) if (me.f.hands[s]?.bone) me.f.hands[s] = { ...palm(p, me, me.f.hands[s].bone, s), id: me.f.hands[s].id }; }
const closer = (p, me, l) => { const c = Math.cos(me.h), n = Math.sin(me.h), d = (b) => { const q = p.f.ofBone(b); return (q.x - me.x) * c + (q.z - me.z) * n; }; return l.sort((a, b) => d(a) - d(b)); }; // from the left to the right of whoever kneels there
export const aid = (p) => [(me) => { const u = p.hurt; if (!u) return { act: 'ready', for: [1, 2] }; const near = (b) => { const q = p.f.ofBone(b); return Math.hypot(q.x - me.x, q.z - me.z); }, upper = near('upperarm_l') < near('upperarm_r') ? 'upperarm_l' : 'upperarm_r', high = ['upperarm_l', 'upperarm_r'].sort((a, b) => p.f.ofBone(b).y - p.f.ofBone(a).y)[0];
  if (p.still === 'seat') { const [a, b] = closer(p, me, [upper, 'spine_03']); return { l: palm(p, me, a, 'l'), r: palm(p, me, b, 'r'), lean: 10, look: [0, 0.5], for: [4, 7] }; }
  const sits = u.stage !== 'out', n = (u.n = (u.n ?? 0) + 1), shoulder = sits || u.lies?.kind === 'heap' ? upper : u.lies?.kind === 'back' ? upper : high, [a, b] = closer(p, me, [shoulder, sits ? 'spine_02' : 'spine_01']), o = { act: 'kneel', l: palm(p, me, a, 'l'), r: palm(p, me, b, 'r'), lean: sits ? 23 : 34, twist: 0.22, /* the knee that is down takes that shoulder back: turned towards them */ look: [0, sits ? 0.15 : 0.5] };
  const reach = (b, side) => { const q = p.f.ofBone(b), c = Math.cos(me.h), n = Math.sin(me.h), g = (side === 'l' ? -0.2 : 0.2) * (b.startsWith('spine') ? 0.55 : 1); return Math.hypot(q.x - me.x - g * c + n * (sits ? 0.16 : 0.02), q.y - me.y - (sits ? 0.84 : 0.74), q.z - me.z - g * n - c * (sits ? 0.16 : 0.02)); }, FAR = 0.57, near1 = (want, side, not) => [want, 'spine_03', 'spine_02', 'upperarm_l', 'upperarm_r', 'spine_01'].filter((b) => b !== not || b.startsWith('spine')).map((b, i) => [b, reach(b, side) > FAR ? reach(b, side) : i * 1e-3]).sort((u, v) => u[1] - v[1])[0][0]; /* what that hand can get to without the whole back going down */ if (o.l.bone) o.l = palm(p, me, near1(a, 'l', null), 'l'); if (o.r.bone) o.r = palm(p, me, near1(b, 'r', o.l.bone), 'r'); const neck = a === shoulder ? 'l' : 'r', pulse = reach('neck_01', neck) < FAR ? 'neck_01' : near1('spine_03', neck, o[neck === 'l' ? 'r' : 'l'].bone);
  /* both hands on them, then the pulse at the neck, then something out of the case */ return n % 3 === 1 ? { ...o, for: [4, 6] } : n % 3 === 2 && !sits ? { ...o, [neck]: palm(p, me, pulse, neck), for: [5, 7] } : { ...o, r: at(0.42, 0.36, -0.12, { tip: 58, turn: -24, curl: 0.45 }), look: [0.5, 0.6], for: [2, 3] }; }];
