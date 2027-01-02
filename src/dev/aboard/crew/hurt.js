// Somebody who is hurt: how they go down, lie without knowing anything, come round, sit on the deck and get up again. No body is turned as a whole for it. Every posture is made of what touches what: where the
// pelvis is and which way it, the chest and the head look, and where each hand and foot lies, with the knee and the elbow on a side of their own. Joints do the rest (limbs.js). Between two postures each of
// these numbers goes its own smooth way, so that a knee gives first, then the hips, then the trunk, and the head comes last.
// The figure begins with the posture it was in, whatever that was, and ends in the one it has when it stands.
// Numbers are metres on a floor of their own: [a, y, b], a towards the head of whoever lies there, b to the side their belly turns to, origin under the pelvis. `low` is the arm or leg that lies below.
import * as THREE from 'three';
import { basis } from './limbs.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, near = (a) => Math.atan2(Math.sin(a), Math.cos(a)), R = Math.PI / 180;
// A posture: hip, then up (along the spine) and face (where the belly, the breast, the nose look) of pelvis, chest and head; foot: ankle, knee: the side the knee is on, flat: 1 the sole stands on the floor and
// points `toe`, 0 the foot hangs as it will; hand: wrist, elbow: the side it is on, palm and fingers: where they look
const limb = { foot: [0, 0.08, 0], knee: [0, 0, 1], flat: 0, toe: [0, 0, 1] }, arm = { hand: [0, 0, 0], elbow: [0, 0, 1], palm: [0, -1, 0], fingers: [0, 0, 1] };
const pose = (o) => { const l = []; for (const k of ['hip', 'pelUp', 'pelFace', 'chestUp', 'chestFace', 'headUp', 'headFace']) l.push(...o[k]); for (const s of ['low', 'high']) { const f = { ...limb, ...o[`${s}Leg`] }; l.push(...f.foot, ...f.knee, f.flat, ...f.toe); } for (const s of ['low', 'high']) { const h = { ...arm, ...o[`${s}Arm`] }; l.push(...h.hand, ...h.elbow, ...h.palm, ...h.fingers); } return l; };
const LEG = 21, ARM = 41, SIZE = 65, legAt = (i) => LEG + i * 10, armAt = (i) => ARM + i * 12;
// On one side, rolled a little onto the belly, one knee before them: how somebody lies whose legs gave way
const SIDE = pose({ hip: [0, 0.150, 0], pelUp: [1, 0, 0.05], pelFace: [0, -0.34, 0.94], chestUp: [0.98, -0.03, 0.2], chestFace: [-0.1, -0.60, 0.80], headUp: [0.92, -0.20, 0.30], headFace: [-0.15, -0.38, 0.9],
  lowLeg: { foot: [-0.76, 0.065, 0.15], knee: [0.1, 0.0, 1] }, highLeg: { foot: [-0.46, 0.085, 0.30], knee: [0.35, -0.42, 1] }, lowArm: { hand: [0.66, 0.040, 0.40], elbow: [-0.5, -0.2, 0.7], palm: [0.1, 0.95, 0.3], fingers: [0.55, 0, 0.83] }, highArm: { hand: [0.33, 0.045, 0.36], elbow: [-0.8, 0.25, 0.3], palm: [0, -1, 0], fingers: [0.45, -0.05, 0.89] } });
// On the back, the legs as heavy as the rest: one slid out straight, one knee fallen outwards, neither held up, one hand on the belly, the head rolled to a side
const BACK = pose({ hip: [0, 0.110, 0], pelUp: [1, 0.0, 0], pelFace: [0, 1, 0.06], chestUp: [0.995, 0.03, 0.05], chestFace: [-0.03, 0.99, 0.12], headUp: [0.98, 0.02, 0.10], headFace: [0.05, 0.62, 0.78],
  lowLeg: { foot: [-0.71, 0.065, 0.25], knee: [0.1, 0.0, 1] }, highLeg: { foot: [-0.875, 0.065, -0.17], knee: [0, 0.3, -1] }, lowArm: { hand: [0.24, 0.040, 0.47], elbow: [-0.2, 0.12, 0.8], palm: [0.2, 0.95, -0.2], fingers: [-0.45, 0, 0.9] }, highArm: { hand: [0.17, 0.235, -0.05], elbow: [-0.3, -0.25, -1], palm: [0, -1, 0.1], fingers: [-0.15, -0.1, 1] } });
// On the belly, one cheek on the deck, one arm by the head
const FRONT = pose({ hip: [0, 0.115, 0], pelUp: [1, 0, 0], pelFace: [0, -1, 0.10], chestUp: [0.99, 0.05, 0.05], chestFace: [0.03, -0.97, 0.2], headUp: [0.97, -0.02, 0.2], headFace: [-0.05, -0.30, 0.95],
  lowLeg: { foot: [-0.88, 0.075, -0.15], knee: [0, -0.25, -1] }, highLeg: { foot: [-0.56, 0.080, 0.30], knee: [0.35, -0.25, 1] }, lowArm: { hand: [0.05, 0.045, -0.36], elbow: [0.2, 0.2, -1], palm: [0, 0.95, 0.3], fingers: [-0.95, 0, -0.1] }, highArm: { hand: [0.66, 0.035, 0.34], elbow: [-0.3, -0.1, 1], palm: [0, -1, 0], fingers: [0.85, 0, -0.35] } });
// Up on the lower forearm, both hands pushing
const PROP = pose({ hip: [0, 0.150, 0], pelUp: [0.93, 0.25, 0.1], pelFace: [0.0, -0.15, 0.98], chestUp: [0.80, 0.56, 0.18], chestFace: [-0.05, -0.28, 0.95], headUp: [0.72, 0.60, 0.35], headFace: [-0.1, -0.55, 0.85],
  lowLeg: { foot: [-0.66, 0.065, 0.16], knee: [0.1, 0, 1] }, highLeg: { foot: [-0.50, 0.085, 0.34], knee: [0.35, -0.2, 1] }, lowArm: { hand: [0.47, 0.040, 0.30], elbow: [0.1, -1, -0.5], palm: [0, -1, 0], fingers: [0.1, 0, 1] }, highArm: { hand: [0.34, 0.040, 0.36], elbow: [-0.5, 0.6, 0.1], palm: [0, -1, 0], fingers: [0.5, 0, 0.85] } });
// Sitting on the deck, legs to one side, on one hand, the other at the head or the ribs
const SIT = pose({ hip: [0, 0.120, 0], pelUp: [0.22, 0.97, 0.02], pelFace: [-0.28, 0.10, 0.95], chestUp: [0.14, 0.97, 0.24], chestFace: [-0.20, -0.22, 0.95], headUp: [0.02, 0.88, 0.46], headFace: [-0.16, -0.46, 0.87],
  lowLeg: { foot: [-0.52, 0.070, 0.20], knee: [0.45, 0.05, 1] }, highLeg: { foot: [-0.36, 0.115, 0.50], knee: [-0.1, 1, 0.45], flat: 0.9, toe: [-0.35, 0, 0.94] }, lowArm: { hand: [0.33, 0.060, 0.02], elbow: [0.5, 0.1, -0.8], palm: [0, -1, 0], fingers: [0.9, 0, 0.35] }, highArm: { hand: [-0.005, 0.745, 0.27], elbow: [-0.7, -0.75, 0.3], palm: [0.15, 0.1, -1], fingers: [0.55, 0.75, -0.25] } });
const RIBS = pose({ hip: [0, 0.120, 0], pelUp: [0.20, 0.97, -0.06], pelFace: [-0.28, 0.14, 0.95], chestUp: [0.10, 0.97, 0.16], chestFace: [-0.18, -0.12, 0.97], headUp: [0.06, 0.96, 0.22], headFace: [-0.35, -0.22, 0.9],
  lowLeg: { foot: [-0.52, 0.070, 0.20], knee: [0.45, 0.05, 1] }, highLeg: { foot: [-0.36, 0.115, 0.50], knee: [-0.1, 1, 0.45], flat: 0.9, toe: [-0.35, 0, 0.94] }, lowArm: { hand: [0.33, 0.060, 0.02], elbow: [0.5, 0.1, -0.8], palm: [0, -1, 0], fingers: [0.9, 0, 0.35] }, highArm: { hand: [0.09, 0.325, 0.19], elbow: [-0.9, -0.35, 0.2], palm: [0.1, 0, -1], fingers: [0.95, -0.15, 0.2] } });
// Onto the knees, a foot before them, the hand on that knee, and up
const KNEES = pose({ hip: [0.02, 0.44, -0.02], pelUp: [0.05, 0.84, 0.54], pelFace: [-0.1, -0.52, 0.85], chestUp: [0.05, 0.72, 0.70], chestFace: [-0.05, -0.68, 0.73], headUp: [0, 0.75, 0.66], headFace: [0, -0.6, 0.8],
  lowLeg: { foot: [0.08, 0.075, -0.36], knee: [0.1, -0.5, 1] }, highLeg: { foot: [-0.22, 0.100, 0.02], knee: [-0.3, 0.1, 1], flat: 0.3 }, lowArm: { hand: [0.24, 0.060, 0.42], elbow: [0.7, 0.2, -0.6], palm: [0, -1, 0], fingers: [0.2, 0, 1] }, highArm: { hand: [-0.16, 0.40, 0.36], elbow: [-0.9, 0.2, -0.2], palm: [0, -1, 0.1], fingers: [0.3, -0.2, 0.9] } });
const KNEEL = pose({ hip: [0, 0.525, 0.02], pelUp: [0, 0.97, 0.24], pelFace: [0, -0.24, 0.97], chestUp: [0, 0.88, 0.47], chestFace: [0, -0.46, 0.88], headUp: [0, 0.93, 0.36], headFace: [0, -0.35, 0.93],
  lowLeg: { foot: [0.10, 0.075, -0.38], knee: [0.05, -0.6, 1] }, highLeg: { foot: [-0.12, 0.120, 0.36], knee: [-0.1, 0.6, 1], flat: 1, toe: [-0.1, 0, 1] }, lowArm: { hand: [0.20, 0.545, 0.33], elbow: [0.8, 0, -0.5], palm: [0, -1, 0.1], fingers: [-0.6, -0.1, 0.8] }, highArm: { hand: [-0.11, 0.560, 0.36], elbow: [-0.9, 0, -0.4], palm: [0, -1, 0.1], fingers: [0.35, -0.2, 0.9] } });
const PUSH = pose({ hip: [-0.01, 0.74, 0.13], pelUp: [0, 0.84, 0.54], pelFace: [0, -0.54, 0.84], chestUp: [0, 0.74, 0.67], chestFace: [0, -0.66, 0.75], headUp: [0, 0.9, 0.43], headFace: [0, -0.35, 0.93],
  lowLeg: { foot: [0.11, 0.18, -0.10], knee: [0.1, 0, 1], flat: 0.5, toe: [0.1, 0, 1] }, highLeg: { foot: [-0.12, 0.120, 0.36], knee: [-0.1, 0.2, 1], flat: 1, toe: [-0.1, 0, 1] }, lowArm: { hand: [0.24, 0.74, 0.40], elbow: [0.6, -0.5, -0.5], palm: [-0.8, -0.3, 0], fingers: [-0.1, -0.7, 0.7] }, highArm: { hand: [-0.13, 0.590, 0.42], elbow: [-0.9, 0.2, -0.4], palm: [0, -1, 0.1], fingers: [0.35, -0.2, 0.9] } });
// Sunk down on the spot where there is no room to lie: on the deck, chin on the chest
const HEAP = pose({ hip: [0, 0.115, 0], pelUp: [0.20, 0.94, -0.28], pelFace: [-0.20, 0.30, 0.93], chestUp: [0.30, 0.90, 0.32], chestFace: [-0.10, -0.34, 0.93], headUp: [0.42, 0.55, 0.72], headFace: [-0.05, -0.82, 0.57],
  lowLeg: { foot: [-0.54, 0.070, 0.22], knee: [0.45, -0.1, 1] }, highLeg: { foot: [-0.56, 0.085, 0.44], knee: [0.1, 0.9, 0.7] }, lowArm: { hand: [0.24, 0.045, 0.24], elbow: [0.8, 0.1, -0.5], palm: [0.1, 0.95, 0.2], fingers: [0.1, 0, 1] }, highArm: { hand: [-0.17, 0.215, 0.27], elbow: [-0.9, -0.1, -0.3], palm: [0, 0.95, 0.3], fingers: [0.1, -0.1, 1] } });
const TURN = { out: [SIDE, BACK, FRONT], PROP, SIT, RIBS, KNEES, KNEEL, PUSH };
export const KINDS = { side: { lie: SIDE, from: [-0.42, -0.06] }, back: { lie: BACK, from: [-0.44, 0] }, front: { lie: FRONT, from: [-0.58, 0] }, heap: { lie: HEAP, from: [-0.30, 0.22] } };
// Where somebody falls who looks to h and has room towards `a` (both as headings): forwards, backwards, or to that side
export function fallOf(h, a) { const d = near(a - h); return Math.abs(d) < 0.70 ? { kind: 'front', g: 1 } : Math.abs(d) > 2.40 ? { kind: 'back', g: d > 0 ? 1 : -1 } : { kind: 'side', g: d > 0 ? 1 : -1 }; }

// Numbers that go through a row of values at given times, smoothly and without going beyond them
function way(keys, t, out) {
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1].t) i++; const A = keys[i], B = keys[i + 1]; if (!B) { for (let k = 0; k < SIZE; k++) out[k] = A.p[k]; return out; } const L = B.t - A.t, u = clamp((t - A.t) / L, 0, 1), u2 = u * u, u3 = u2 * u, Z = keys[i - 1], C = keys[i + 2];
  const slope = (p, a, b, c, k) => { if (!p || !c) return 0; const d0 = (b.p[k] - a.p[k]) / (b.t - a.t), d1 = (c.p[k] - b.p[k]) / (c.t - b.t); return d0 * d1 <= 0 ? 0 : (3 * (b.t - a.t + c.t - b.t)) / ((2 * (c.t - b.t) + b.t - a.t) / d0 + (c.t - b.t + 2 * (b.t - a.t)) / d1); };
  for (let k = 0; k < SIZE; k++) { const a = A.p[k], b = B.p[k], ma = slope(Z, Z ?? A, A, B, k), mb = slope(A, A, B, C, k); out[k] = a * (2 * u3 - 3 * u2 + 1) + (u3 - 2 * u2 + u) * L * ma + b * (-2 * u3 + 3 * u2) + (u3 - u2) * L * mb; } return out;
}

export function createHurt(me, body, limbs, { into, outOf }) {
  const { rig, q, D, P } = body, { B, N, parent, off } = rig, k = 1 / me.size, SIDES = ['l', 'r'], chain = new Map(['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'].map((n) => [B[n], Q()])), T = { pel: Q(), chest: Q(), head: Q() }, v = V(), w = V(), x = V(), y = V(), r1 = Q(), r2 = Q(), M = new THREE.Matrix4(), goal = V(), pole = V(), now = new Float64Array(SIZE), down = { on: false };
  const turnOf = (up, face, o) => { y.copy(up).normalize(); x.copy(face).cross(y).normalize(); w.copy(x).cross(y); return o.setFromRotationMatrix(M.makeBasis(x, y, w)); }; // the body looks along -z
  // ---- between its own floor and the room of the figure. F: { at: [x, y, z] of the boat, c, s: the direction of a, g: 1 the right side is the lower one }
  const point = (l, i, o) => { const F = down.F; v.set(l[i], 0, l[i + 2]); o.set(F.at[0] + (v.x * F.s + v.z * F.g * -F.c) * me.size, F.at[1] + l[i + 1] * me.size, F.at[2] + (-v.x * F.c + v.z * F.g * -F.s) * me.size); return into(o, o); };
  const dir = (l, i, o) => { const F = down.F, X = l[i] * F.s - l[i + 2] * F.g * F.c, Z = -l[i] * F.c - l[i + 2] * F.g * F.s, c = Math.cos(me.h), s = Math.sin(me.h); return o.set(X * c + Z * s, l[i + 1], -X * s + Z * c); };
  const toPoint = (o, l, i) => { const F = down.F; outOf(o, v); const X = (v.x - F.at[0]) * k, Z = (v.z - F.at[2]) * k; l[i] = X * F.s - Z * F.c; l[i + 1] = (v.y - F.at[1]) * k; l[i + 2] = (-X * F.c - Z * F.s) * F.g; }, toDir = (o, l, i) => { const F = down.F, c = Math.cos(me.h), s = Math.sin(me.h), X = o.x * c - o.z * s, Z = o.x * s + o.z * c; l[i] = X * F.s - Z * F.c; l[i + 1] = o.y; l[i + 2] = (-X * F.c - Z * F.s) * F.g; };
  const side = (i) => ((i === 0) === (down.F.g > 0) ? 'r' : 'l'), at = (b, o) => o.fromArray(P, b * 3), a1 = V(), a2 = V(), a3 = V(), a4 = V();
  // The posture the body has now, in these numbers
  function seen() {
    const l = new Array(SIZE).fill(0); toPoint(at(B.pelvis, a1), l, 0); [['pelvis', 3], ['spine_03', 9], ['head', 15]].forEach(([n, i]) => { r1.fromArray(D, B[n] * 4); toDir(a1.set(0, 1, 0).applyQuaternion(r1), l, i); toDir(a1.set(0, 0, -1).applyQuaternion(r1), l, i + 3); });
    for (const i of [0, 1]) { const s = side(i), L = limbs.legs[s], o = legAt(i); toPoint(at(L.c, a1), l, o); a2.copy(L.N0).applyQuaternion(r1.fromArray(D, L.a * 4)); a3.copy(a1).sub(at(L.a, a4)).normalize(); toDir(a2.cross(a3).normalize(), l, o + 3); a2.copy(L.toe).applyQuaternion(r1.fromArray(D, L.c * 4)); l[o + 6] = clamp(1 - (Math.abs(a2.y - L.toe.y)) / 0.09, 0, 1); toDir(a2.setY(0).normalize(), l, o + 7); }
    for (const i of [0, 1]) { const s = side(i), A = limbs.arms[s], o = armAt(i); toPoint(at(A.h, a1), l, o); at(A.a, a2); at(A.b, a3).sub(a2); a4.copy(a1).sub(a2).normalize(); a3.addScaledVector(a4, -a3.dot(a4)).normalize(); toDir(a3, l, o + 3); limbs.handTurn(s, r1); a2.set(1, 0, 0).applyQuaternion(r1); a3.set(0, 1, 0).applyQuaternion(r1); a4.copy(a3).cross(a2); if (s === 'l') a4.negate(); toDir(a4, l, o + 6); toDir(a2, l, o + 9); } return l;
  }
  // The body in such a posture
  function take(l) {
    turnOf(dir(l, 3, a1), dir(l, 6, a2), T.pel); turnOf(dir(l, 9, a1), dir(l, 12, a2), T.chest); turnOf(dir(l, 15, a1), dir(l, 18, a2), T.head); const b = Math.sin(me.t * 1.25) * 0.011 * (down.breath ?? 1); T.chest.multiply(r1.setFromAxisAngle(a1.set(1, 0, 0), b)); chain.get(B.pelvis).copy(T.pel); ['spine_01', 'spine_02', 'spine_03'].forEach((n, i) => chain.get(B[n]).copy(T.pel).slerp(T.chest, [0.3, 0.68, 1][i])); chain.get(B.neck_01).copy(T.chest).slerp(T.head, 0.45); chain.get(B.head).copy(T.head);
    point(l, 0, a1); for (let i = 1; i < N; i++) { const p = parent[i], o = chain.get(i); if (o) { o.toArray(D, i * 4); r1.fromArray(D, p * 4).conjugate().multiply(o).normalize().toArray(q, i * 4); } else r1.fromArray(D, p * 4).multiply(r2.fromArray(q, i * 4)).normalize().toArray(D, i * 4); if (i === B.pelvis) a1.toArray(P, i * 3); else { a2.fromArray(off, i * 3).applyQuaternion(r1.fromArray(D, p * 4)); P[i * 3] = P[p * 3] + a2.x; P[i * 3 + 1] = P[p * 3 + 1] + a2.y; P[i * 3 + 2] = P[p * 3 + 2] + a2.z; } }
    for (const i of [0, 1]) { const s = side(i), L = limbs.legs[s], o = legAt(i), flat = clamp(l[o + 6], 0, 1); point(l, o, goal); dir(l, o + 3, pole).normalize(); limbs.leg(s, goal, r1.identity(), pole); r1.fromArray(D, L.b * 4).multiply(r2.setFromAxisAngle(L.N0, -34 * R)); /* a foot that hangs */ if (flat > 0) { dir(l, o + 7, a1); const yaw = Math.atan2(a1.x, -a1.z) - Math.atan2(L.toe.x, -L.toe.z); r2.setFromAxisAngle(a2.set(0, 1, 0), -yaw); r1.slerp(r2, flat); } r1.toArray(D, L.c * 4); limbs.local(L.c); limbs.follow([L.d]); }
    for (const i of [0, 1]) { const s = side(i), o = armAt(i); point(l, o, goal); dir(l, o + 3, pole).normalize(); dir(l, o + 9, a1).normalize(); dir(l, o + 6, a2); if (s === 'r') a3.copy(a1).cross(a2); else a3.copy(a2).cross(a1); basis(a1, a3, r1); limbs.place(s, goal, r1, pole); }
  }
  const mixed = (a, b, t) => a.map((u, i) => u + (b[i] - u) * t), set = (l, i, ...n) => { n.forEach((u, j) => { l[i + j] = u; }); return l; }, shift = (l, i, a, yy, b) => { l[i] += a; l[i + 1] += yy; l[i + 2] += b; return l; };
  const unit = (l) => { for (const i of [3, 6, 9, 12, 15, 18, ...[0, 1].flatMap((n) => [legAt(n) + 3, legAt(n) + 7, armAt(n) + 3, armAt(n) + 6, armAt(n) + 9])]) { const d = Math.hypot(l[i], l[i + 1], l[i + 2]) || 1; l[i] /= d; l[i + 1] /= d; l[i + 2] /= d; } return l; };
  // ---- going down: from any posture. F: where they look at the start, on that floor
  function falls(kind) {
    const K = KINDS[kind], S = seen(), E = K.lie, f = [S[6], 0, S[8]], n = Math.hypot(f[0], f[2]) || 1; f[0] /= n; f[2] /= n; const keys = [{ t: 0, p: S }], add = (t, l) => keys.push({ t, p: unit(l) }), high = S[1];
    const give = S.slice(); shift(give, 0, 0.05, -0.11 * (high / 0.95), 0); shift(give, 9, 0.12 + f[0] * 0.26, 0, f[2] * 0.26); shift(give, 15, 0.1 + f[0] * 0.55, 0, f[2] * 0.55); shift(give, 18, 0, -0.5, 0); for (const i of [0, 1]) shift(give, armAt(i), 0.05 + f[0] * 0.10, 0.03, f[2] * 0.10 + (i ? -0.02 : 0.02)); add(0.26, give);
    if (kind === 'side') {
      const a = mixed(give, E, 0.42); set(a, 1, 0.55); set(a, 3, 0.36, 0.93, 0.0, f[0] * 0.5, -0.05, f[2] * 0.5 + 0.5); set(a, 9, 0.50 + f[0] * 0.3, 0.80, 0.1 + f[2] * 0.3, f[0] * 0.5, -0.2, f[2] * 0.5 + 0.5); set(a, 15, 0.45 + f[0] * 0.5, 0.70, f[2] * 0.5, f[0] * 0.4, -0.6, 0.4 + f[2] * 0.4); for (const i of [0, 1]) { const o = legAt(i); set(a, o, S[o] + (i ? 0.02 : -0.02), 0.13, S[o + 2], f[0] * 0.7, 0, f[2] * 0.7 + 0.5, 0.35); } set(a, armAt(0), 0.28, 0.48, 0.30); set(a, armAt(1), 0.10, 0.52, 0.34); add(0.56, a);
      const b = mixed(a, E, 0.72); set(b, 0, -0.06, 0.24, 0); set(b, 3, 0.80, 0.56, 0, 0, -0.1, 1); set(b, 9, 0.80, 0.56, 0.2, -0.05, -0.35, 0.94); set(b, 15, 0.66, 0.68, 0.3, -0.1, -0.5, 0.86); set(b, armAt(0), 0.56, 0.07, 0.33); set(b, armAt(1), 0.30, 0.24, 0.40); add(0.82, b);
      const c = E.slice(); set(c, 1, E[1] + 0.005); set(c, 9, 0.97, 0.10, 0.2); set(c, 15, 0.86, 0.42, 0.3); set(c, armAt(1) + 1, 0.10); add(1.04, c); add(1.24, mixed(E, c, 0.12)); }
    else if (kind === 'heap') { const a = mixed(give, E, 0.5); set(a, 1, 0.48); set(a, 3, 0.15, 0.98, 0, 0, -0.1, 1); set(a, 9, 0.2, 0.92, 0.3, 0, -0.3, 0.95); for (const i of [0, 1]) set(a, legAt(i), S[legAt(i)], 0.13, S[legAt(i) + 2]); add(0.56, a); const b = mixed(a, E, 0.85); set(b, 1, 0.16); set(b, armAt(0), 0.28, 0.16, 0.12); add(0.88, b); const c = E.slice(); set(c, 15, 0.2, 0.9, 0.4, 0, -0.45, 0.9); add(1.06, c); add(1.45, E); }
    else if (kind === 'back') { // nobody is at home any more: the chin goes to the chest and the arms hang while the knees give, one before the other. Hips, shoulders and head land one after the other, and last the legs slide out
      const a = mixed(give, E, 0.5), legs = (l, u, w) => { for (const [n, m] of [[0, u], [1, w]]) for (let q = 0; q < 10; q++) l[legAt(n) + q] = b[legAt(n) + q] * (1 - m) + E[legAt(n) + q] * m; return l; }; set(a, 1, 0.46); set(a, 0, 0.05, 0.50, 0.05); set(a, 3, 0.42, 0.90, 0.14, -0.90, 0.42, 0.2); set(a, 9, 0.16, 0.94, 0.30, -0.95, 0.10, 0.28); set(a, 15, -0.50, 0.76, 0.42, -0.80, -0.58, 0.16);
      for (const i of [0, 1]) { const o = legAt(i), g = i ? -1 : 1; set(a, o, S[o], S[o + 1], S[o + 2], -0.9, 0.5, i ? -0.12 : 0.45, 0.95, S[o + 7], 0, S[o + 9]); set(a, armAt(i), i ? -0.10 : -0.02, 0.36, 0.30 * g, 0.7, -0.1, 0.5 * g, 0, 0, -g, -0.15, -1, 0); } add(0.54, a);
      const b = mixed(a, E, 0.8); set(b, 0, 0.0, 0.15, 0.02); set(b, 3, 0.80, 0.60, 0.05, -0.60, 0.79, 0.1); set(b, 9, 0.80, 0.56, 0.18, -0.58, 0.79, 0.2); set(b, 15, 0.40, 0.88, 0.25, -0.88, 0.38, 0.2); for (const i of [0, 1]) { const o = legAt(i), g = i ? -1 : 1; set(b, o, S[o] - 0.03, 0.12, S[o + 2], -0.5, 0.9, i ? -0.2 : 0.6, 0.9, S[o + 7], 0, S[o + 9]); set(b, armAt(i), i ? 0.12 : 0.20, 0.06, (i ? 0.34 : 0.40) * g, 0.7, 0.3, 0.6 * g); } add(0.80, b);
      const c = E.slice(); set(c, 9, 0.985, 0.16, 0.05, -0.15, 0.98, 0.1); set(c, 15, 0.72, 0.68, 0.1, -0.66, 0.72, 0.2); legs(c, 0.30, 0.12); set(c, armAt(1), 0.16, 0.14, -0.30); add(1.04, c); const d = E.slice(); legs(d, 0.78, 0.5); add(1.20, d); const e = E.slice(); legs(e, 1, 0.9); set(e, 15, 0.97, 0.06, 0.10); add(1.42, e); add(1.72, E); }
    else {
      const a = mixed(give, E, 0.4); set(a, 0, -0.24, 0.52, 0); set(a, 3, 0.22, 0.97, 0, 0.97, -0.2, 0); set(a, 9, 0.52, 0.85, 0, 0.85, -0.5, 0); set(a, 15, 0.50, 0.85, 0, 0.75, -0.6, 0); for (const i of [0, 1]) { const o = legAt(i); set(a, o, S[o] - 0.08, 0.15, S[o + 2], 1, -0.2, 0, 0.1); set(a, armAt(i), 0.16, 0.56, i ? 0.24 : -0.24); } add(0.56, a);
      const b = mixed(a, E, 0.7); set(b, 0, -0.12, 0.40, 0); set(b, 3, 0.72, 0.70, 0, 0.70, -0.72, 0); set(b, 9, 0.93, 0.37, 0, 0.36, -0.93, 0.05); set(b, 15, 0.75, 0.66, 0.1, 0.6, -0.6, 0.45); for (const i of [0, 1]) { const o = legAt(i); set(b, o, -0.66, 0.085, i ? 0.17 : -0.13, 0.6, -1, 0, 0); set(b, armAt(i), 0.56, 0.05, i ? 0.30 : -0.30, 0, 0.5, i ? 1 : -1, 0, -1, 0, 0.9, 0, 0); } add(0.86, b);
      const c = mixed(b, E, 0.85); set(c, 0, 0, 0.13, 0); set(c, 9, 0.99, 0.10, 0.05, 0.1, -0.97, 0.2); set(c, 15, 0.92, 0.30, 0.2, 0.05, -0.5, 0.85); set(c, armAt(0), 0.36, 0.05, -0.40); add(1.12, c); add(1.38, E); }
    return keys;
  }
  const last = () => down.keys.at(-1).t, go = (keys, phase) => { down.keys = keys; down.t = 0; down.phase = phase; }, from = () => ({ t: 0, p: now.slice() });
  return Object.assign(down, {
    /** They go down here. at: the boat's place under the pelvis once they lie, a: heading of the head, kind and g: fallOf() */
    fall(at3, a, { kind, g }) { down.F = { at: at3, c: Math.cos(a), s: Math.sin(a), g }; down.kind = kind; down.on = true; down.breath = 1.6; go(falls(kind), 'fall'); },
    /** They come round: over onto one side, up on the arm, and sit */
    wake() { down.breath = 1.5; if (down.kind === 'heap') { go([from(), { t: 0.9, p: unit(mixed(HEAP, RIBS, 0.35)) }, { t: 2.4, p: SIT }], 'wake'); return; } const k2 = [from()]; let t = 0; if (down.kind !== 'side') k2.push({ t: (t += 1.5), p: mixed(SIDE, PROP, 0.15) }); else k2.push({ t: (t += 1.1), p: unit(mixed(SIDE, PROP, 0.22)) }); k2.push({ t: (t += 1.5), p: PROP }, { t: (t += 1.5), p: SIT }); go(k2, 'wake'); },
    /** Sitting, the other hand goes from the head to the ribs and back */
    shift() { const to = down.ribs ? SIT : RIBS; down.ribs = !down.ribs; go([from(), { t: 1.3, p: to }], 'sit'); },
    /** And up, to where they stand from now on: me.x, me.z, me.h have been set to that place, and stay there */
    rise() { go([from(), { t: 1.3, p: KNEES }, { t: 2.4, p: KNEEL }, { t: 3.3, p: PUSH }, { t: 4.3, p: null }], 'rise'); },
    /** Where they will stand, in the boat: [x, z, heading] for a place `b` metres before the seat */
    stands(b = 0.26, a = 0) { const F = down.F; return [F.at[0] + (a * F.s - b * F.g * F.c) * me.size, F.at[2] + (-a * F.c - b * F.g * F.s) * me.size, Math.atan2(-F.g * F.c, F.g * F.s)]; },
    /** Nobody sees it: only the time goes on */
    skip(dt) { down.t += dt; if (down.phase === 'rise' && down.t >= last()) down.on = false; },
    done() { return down.on && down.t >= last(); },
    // One picture: the body has just been posed as if it stood there
    step(dt) {
      down.t += dt; down.breath += ((down.phase === 'fall' ? 1.6 : down.phase === 'wake' ? 1.8 : 1) - down.breath) * (1 - Math.exp(-dt)); const e = down.keys.at(-1); if (down.phase === 'rise') e.p = unit(seen()); way(down.keys, Math.min(down.t, e.t), now); unit(now); take(now); if (down.phase === 'rise' && down.t >= e.t) down.on = false;
    },
    TURN, seen, take,
  });
}
