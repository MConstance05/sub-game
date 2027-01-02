// Arms and legs of the crew aboard: the hand lies where it is told to and the foot stands where it stands, with joints that only do what a living joint does. An elbow bends about its own hinge and never
// backwards, the forearm turns by as much as it can, and the wrist by as much as it can; what is still missing the hand misses, because a hand that lies a little wrong is seen less than a broken arm.
// Works on the lists of a body of src/view/crewmotion.js (D: the turn of every bone, P: its place, q: its turn from its parent), in the figure's own room: it looks along -z, its right is +x.
import * as THREE from 'three';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), DEG = Math.PI / 180;
// Degrees. turned: forearm, 0 thumb up, 90 palm down, -90 palm up. bend: wrist towards the palm. aside: towards the thumb. What is beyond `ease` costs, what is beyond the limit does not happen
export const LIMIT = { turned: [-80, 76], bend: [-58, 62], aside: [-28, 18] }, EASE = { turned: [-60, 62], bend: [-38, 40], aside: [-18, 10] };
const M = new THREE.Matrix4(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), v6 = V(), q1 = Q(), q2 = Q(), q3 = Q(), q4 = Q(), XAX = new THREE.Vector3(1, 0, 0);
// The turn whose first axis is a and whose second lies towards b
export function basis(a, b, out) { const x = v1.copy(a).normalize(), z = v2.copy(x).cross(b).normalize(), y = v3.copy(z).cross(x); return out.setFromRotationMatrix(M.makeBasis(x, y, z)); }

export function createLimbs(body) {
  const { rig, q, D, P } = body, { B, N, parent, off, rest } = rig, at0 = (n) => V().fromArray(rest, B[n] * 3), chest = B.spine_03;
  const below = (top) => { const l = [], has = new Set([top]); for (let i = top + 1; i < N; i++) if (has.has(parent[i])) { has.add(i); l.push(i); } return l; };
  const follow = (list) => { for (const i of list) { const p = parent[i]; q1.fromArray(D, p * 4).multiply(q2.fromArray(q, i * 4)).normalize().toArray(D, i * 4); v1.fromArray(off, i * 3).applyQuaternion(q3.fromArray(D, p * 4)); P[i * 3] = P[p * 3] + v1.x; P[i * 3 + 1] = P[p * 3 + 1] + v1.y; P[i * 3 + 2] = P[p * 3 + 2] + v1.z; } };
  const local = (i) => { q1.fromArray(D, parent[i] * 4).conjugate().multiply(q2.fromArray(D, i * 4)).normalize().toArray(q, i * 4); };

  // ---- legs
  // A knee is a hinge: its axis lies in the thigh, and every recorded movement bends about that very axis (N0). Bent about any other the kneecap looks past the shin
  const hingeOf = (b) => { const c = rig.clips.walk, o = V(); let most = 0; for (let f = 0; f < c.n; f++) { const i = (f * N + b) * 4, l = Math.hypot(c.q[i], c.q[i + 1], c.q[i + 2]); if (l > most) { most = l; o.set(c.q[i], c.q[i + 1], c.q[i + 2]).divideScalar(l); } } return o.x < 0 ? o.negate() : o; };
  const legs = {}; for (const s of ['l', 'r']) { const a = B[`thigh_${s}`], b = B[`calf_${s}`], c = B[`foot_${s}`], d = B[`ball_${s}`], A0 = at0(`thigh_${s}`), K0 = at0(`calf_${s}`), C0 = at0(`foot_${s}`), T0 = at0(`ball_${s}`), U0 = K0.clone().sub(A0), F0 = C0.clone().sub(K0), ahead = T0.clone().sub(C0).setY(0).normalize(), N0 = hingeOf(b); legs[s] = { a, b, c, d, N0, l1: U0.length(), l2: F0.length(), upper: basis(U0, N0, Q()).conjugate(), lower: basis(F0, N0, Q()).conjugate(), ahead, ankle: C0.y, toe: T0.clone().sub(C0) }; }
  // ---- arms
  const arms = {}; for (const s of ['l', 'r']) {
    const g = s === 'l' ? 1 : -1, a = B[`upperarm_${s}`], b = B[`lowerarm_${s}`], h = B[`hand_${s}`], A0 = at0(`upperarm_${s}`), E0 = at0(`lowerarm_${s}`), W0 = at0(`hand_${s}`), U0 = E0.clone().sub(A0), F0 = W0.clone().sub(E0), N0 = U0.clone().cross(F0).normalize(), X0 = at0(`middle_01_${s}`).sub(W0), Y0 = at0(`index_01_${s}`).sub(at0(`pinky_01_${s}`)), palm = X0.length();
    arms[s] = { s, g, c: B[`clavicle_${s}`], a, b, h, tu: B[`upperarm_twist_${s}`], tl: B[`lowerarm_twist_${s}`], list: below(a), all: [a, ...below(a)], l1: U0.length(), l2: F0.length(), palm, upper: basis(U0, N0, Q()).conjugate(), lower: basis(F0, N0, Q()).conjugate(), hand: basis(X0, Y0, Q()).conjugate(), N0, along: V().fromArray(off, h * 3).normalize(), long: V().fromArray(off, b * 3).normalize(), phi: 0, vphi: 0, set: false };
  }
  const S = V(), W = V(), way = V(), pole = V(), across = V(), E = V(), U = V(), F = V(), Nn = V(), up = V(), want = Q(), T = Q(), rel = Q(), fore = Q(), part = { turned: 0, bend: 0, aside: 0 }, mid = V(), best = { E: V(), N: V(), F: V(), U: V() };
  // The hand from the forearm: how far the forearm is turned, and where the wrist bends to
  const read = (A, lower, hand, o) => { // lower: turn with first axis along the forearm, second along thumb-up. hand: first axis fingers, second to the thumb
    rel.copy(lower).conjugate().multiply(hand); v4.copy(XAX).applyQuaternion(rel); q4.setFromUnitVectors(XAX, v4); q1.copy(q4).conjugate().multiply(rel); let t = 2 * Math.atan2(q1.x, q1.w); if (t > Math.PI) t -= Math.PI * 2; if (t < -Math.PI) t += Math.PI * 2;
    // the bend is measured in the hand's own frame: towards its palm and towards its thumb, after the turn
    v5.set(0, 1, 0).applyAxisAngle(XAX, t); v6.set(0, 0, 1).applyAxisAngle(XAX, t); const thumb = v4.dot(v5), side = v4.dot(v6); o.turned = (A.g * t) / DEG; o.aside = Math.atan2(thumb, v4.x) / DEG; o.bend = (Math.atan2(side, Math.hypot(v4.x, thumb)) * -A.g) / DEG; return o;
  };
  const over = (v, [a, b]) => (v < a ? a - v : v > b ? v - b : 0);
  const elbow = (A, phi, L, e, hh) => { E.copy(S).addScaledVector(way, e).addScaledVector(pole, hh * Math.cos(phi)).addScaledVector(across, hh * Math.sin(phi) * -A.g); U.copy(E).sub(S).normalize(); F.copy(W).sub(E).normalize(); Nn.copy(U).cross(F); if (Nn.lengthSq() < 1e-8) Nn.copy(across).multiplyScalar(-1); Nn.normalize(); up.copy(Nn).cross(F); basis(F, up, fore); void L; };
  const inv = Q(), chestAt = V();
  const costs = (A, phi, L, e, hh, calm) => {
    elbow(A, phi, L, e, hh); read(A, fore, want, part); let c = (phi - calm) ** 2 * 0.25 + 0.0016 * (over(part.turned, EASE.turned) ** 2 * 0.25 + over(part.bend, EASE.bend) ** 2 + over(part.aside, EASE.aside) ** 2 * 1.4) + 0.012 * (over(part.turned, LIMIT.turned) ** 2 * 0.3 + over(part.bend, LIMIT.bend) ** 2 + over(part.aside, LIMIT.aside) ** 2);
    mid.copy(E).sub(chestAt).applyQuaternion(inv); if (mid.y > -0.34 && mid.y < 0.15) { const d = Math.hypot(mid.x / 0.185, mid.z / 0.145); if (d < 1) c += (1 - d) * 22; } // not through the ribs
    v4.copy(U).applyQuaternion(inv); const back = Math.atan2(v4.z, Math.max(0.05, -v4.y)) / DEG, over_ = Math.asin(clamp(A.g * v4.x, -1, 1)) / DEG; if (v4.z > 0 && back > 42) c += (back - 42) ** 2 * 0.004 + Math.max(0, back - 50) ** 2 * 0.03; if (over_ > 28) c += (over_ - 28) ** 2 * 0.004; return c;
  };
  const frame = (A, goal) => { S.fromArray(P, A.a * 3); W.copy(goal); way.copy(W).sub(S); let L = way.length(); const most = (A.l1 + A.l2) * 0.985; if (L > most) { way.multiplyScalar(most / L); L = most; W.copy(S).add(way); } const least = Math.abs(A.l1 - A.l2) + 0.09; if (L < least) { way.setLength(least); L = least; W.copy(S).add(way); } way.divideScalar(L);
    pole.set(-A.g * 0.40, -1, 0.30).normalize(); const k = clamp((way.dot(pole) - 0.72) / 0.25, 0, 1); pole.set(-A.g * (0.40 - 0.1 * k), -1 + 0.6 * k, 0.30 + 0.9 * k); pole.addScaledVector(way, -pole.dot(way)).normalize(); across.copy(way).cross(pole); const e = (A.l1 ** 2 - A.l2 ** 2 + L * L) / (2 * L); return [L, e, Math.sqrt(Math.max(0, A.l1 ** 2 - e * e))]; };
  const wrist = Q(), turnedQ = Q(), swung = Q();
  const set = (A) => { // elbow() has just been asked for what is to be shown. The hand gives way where a wrist would have to break
    read(A, fore, want, part); const t = clamp(part.turned, ...LIMIT.turned), b = clamp(part.bend, ...LIMIT.bend), s = clamp(part.aside, ...LIMIT.aside), a = (A.g * t) * DEG; turnedQ.setFromAxisAngle(XAX, a); v5.set(0, 1, 0).applyQuaternion(turnedQ); v6.set(0, 0, 1).applyQuaternion(turnedQ); const sb = Math.sin(b * DEG) * -A.g, cb = Math.cos(b * DEG); v4.set(Math.cos(s * DEG) * cb, 0, 0).addScaledVector(v5, Math.sin(s * DEG) * cb).addScaledVector(v6, sb).normalize(); swung.setFromUnitVectors(XAX, v4); wrist.copy(fore).multiply(swung).multiply(turnedQ).multiply(A.hand).normalize();
    basis(U, Nn, T).multiply(A.upper).toArray(D, A.a * 4); basis(F, Nn, T).multiply(A.lower).toArray(D, A.b * 4); wrist.toArray(D, A.h * 4); local(A.a); local(A.b); local(A.h);
    twists(A); follow(A.list); return Math.abs(part.turned - t) + Math.abs(part.bend - b) + Math.abs(part.aside - s);
  };
  // The skin of the shoulder stays where it is when the upper arm turns about itself, and the forearm turns along its length up to the wrist
  function twists(A) { const roll = (from, ax, k, to) => { q1.fromArray(q, from * 4); if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w); const d = q1.x * ax.x + q1.y * ax.y + q1.z * ax.z, a = 2 * Math.atan2(d, q1.w) * k; q2.setFromAxisAngle(ax, a).toArray(q, to * 4); }; roll(A.a, A.long, -0.75, A.tu); roll(A.h, A.along, 0.7, A.tl); }
  const swivel = (A) => { v4.fromArray(P, A.b * 3).sub(S); v4.addScaledVector(way, -v4.dot(way)); return v4.lengthSq() < 4e-4 ? A.phi : Math.atan2(v4.dot(across) * -A.g, v4.dot(pole)); };
  // How much the shoulder itself comes along: forwards for what is far, up for what is high
  const shrug = (A, goal) => { S.fromArray(P, A.a * 3); v4.copy(goal).sub(S); const l = v4.length() / (A.l1 + A.l2), far = clamp((l - 0.80) / 0.25, 0, 1), high = clamp(v4.y / (A.l1 + A.l2), -0.2, 1), c = A.c, y = (far * 11 + 2) * DEG * clamp(-v4.z * 4, -0.4, 1), z = (Math.max(0, high) * 22 + far * Math.max(0, high + 0.2) * 5) * DEG; q3.setFromAxisAngle(v5.set(0, 1, 0), A.g * -y); q4.setFromAxisAngle(v5.set(0, 0, 1), A.g * -z); q1.fromArray(D, chest * 4); q2.copy(q1).multiply(q3).multiply(q4).multiply(q1.conjugate()); q3.fromArray(D, c * 4).premultiply(q2).toArray(D, c * 4); local(c); follow([A.a]); S.fromArray(P, A.a * 3); };
  return {
    arms, legs, follow, local,
    // The hand of side s with its wrist at `goal` and the turn `turn` (first axis the fingers, second the thumb: basis()). own, 0 to 1: how much the elbow keeps the side it has in the movement; little while the hand is still far from there. Returns the degrees the hand gives way
    reach(s, goal, turn, dt, { own = false, shoulder = true } = {}) {
      const A = arms[s]; if (shoulder) shrug(A, goal); want.copy(turn); inv.fromArray(D, chest * 4).conjugate(); chestAt.fromArray(P, chest * 3); const [L, e, hh] = frame(A, goal), calm = own ? 0.12 + Math.atan2(Math.sin(swivel(A) - 0.12), Math.cos(swivel(A) - 0.12)) * own : 0.12; if (A.set) A.phi -= Math.round((A.phi - calm) / (2 * Math.PI)) * 2 * Math.PI; /* never the long way round, through the trunk */ let low = Infinity, to = calm;
      for (let i = -7; i <= 9; i++) { const phi = calm + i * 0.19, c = costs(A, phi, L, e, hh, calm) + (A.set ? (phi - A.phi) ** 2 * 0.05 : 0); if (c < low) { low = c; to = phi; } }
      for (const d of [-0.095, 0.095, -0.047, 0.047]) { const c = costs(A, to + d, L, e, hh, calm) + (A.set ? (to + d - A.phi) ** 2 * 0.05 : 0); if (c < low) { low = c; to += d; } }
      if (!A.set) { A.phi = to; A.vphi = 0; A.set = true; } else { const w = 11, x = A.phi - to, v = A.vphi + w * x, k = Math.exp(-w * dt); A.phi = to + (x + v * dt) * k; A.vphi = (A.vphi - w * v * dt) * k; } elbow(A, A.phi, L, e, hh); return set(A);
    },
    // The hand at `goal` with the turn `turn`, and the elbow on the side `to`, whichever way up the body is (hurt.js)
    place(s, goal, turn, to) { const A = arms[s]; want.copy(turn); const [L, e, hh] = frame(A, goal); pole.copy(to).addScaledVector(way, -to.dot(way)).normalize(); across.copy(way).cross(pole); elbow(A, 0, L, e, hh); A.set = false; return set(A); },
    // An arm as the recorded movement has it, mended only where it asks for what no arm can do
    mend(s, dt) {
      const A = arms[s]; q1.fromArray(D, A.b * 4); Nn.copy(A.N0).applyQuaternion(q1); S.fromArray(P, A.a * 3); E.fromArray(P, A.b * 3); W.fromArray(P, A.h * 3); F.copy(W).sub(E).normalize(); up.copy(Nn).cross(F); basis(F, up, fore); q1.copy(A.hand).conjugate(); want.fromArray(D, A.h * 4).multiply(q1); read(A, fore, want, part);
      const bad = over(part.turned, LIMIT.turned) + over(part.bend, LIMIT.bend) + over(part.aside, LIMIT.aside); A.mends = clamp((A.mends ?? 0) + (bad > 0.5 ? dt * 9 : -dt * 4), 0, 1); if (A.mends <= 0) { A.set = false; return 0; }
      const w = A.mends * A.mends * (3 - 2 * A.mends), D0 = [A.a, A.b, A.h].map((i) => Q().fromArray(D, i * 4)); W.fromArray(P, A.h * 3); this.reach(s, mid2.copy(W), turn2.copy(want), dt, { own: true, shoulder: false }); if (w < 1) { [A.a, A.b, A.h].forEach((i, n) => { D0[n].slerp(q1.fromArray(D, i * 4), w).toArray(D, i * 4); }); local(A.a); q1.fromArray(D, A.a * 4).conjugate().multiply(q2.fromArray(D, A.b * 4)).toArray(q, A.b * 4); local(A.h); twists(A); follow(A.list); } return 0;
    },
    handTurn(s, out) { q1.copy(arms[s].hand).conjugate(); return out.fromArray(D, arms[s].h * 4).multiply(q1); },
    // ---- legs: hip, knee and ankle so that the ankle is at `goal` with the turn `turn` (of the foot bone), the knee towards `ahead`, or bent about the axis `hinge`
    leg(s, goal, turn, ahead, hinge = null) {
      const L = legs[s]; S.fromArray(P, L.a * 3); way.copy(goal).sub(S); let l = way.length(); const most = (L.l1 + L.l2) * 0.9985; if (l > most) { way.multiplyScalar(most / l); l = most; } const least = 0.34; if (l < least) { way.setLength(least); l = least; } W.copy(S).add(way); way.divideScalar(l); if (hinge) pole.copy(hinge).cross(way).normalize(); else pole.copy(ahead).addScaledVector(way, -ahead.dot(way)).normalize(); const e = (L.l1 ** 2 - L.l2 ** 2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, L.l1 ** 2 - e * e)); Nn.copy(way).cross(pole);
      U.copy(way).multiplyScalar(e).addScaledVector(pole, h); E.copy(S).add(U); F.copy(W).sub(E); basis(U, Nn, T).multiply(L.upper).toArray(D, L.a * 4); basis(F, Nn, T).multiply(L.lower).toArray(D, L.b * 4); turn.toArray(D, L.c * 4); local(L.a); local(L.b); local(L.c); P[L.b * 3] = E.x; P[L.b * 3 + 1] = E.y; P[L.b * 3 + 2] = E.z; P[L.c * 3] = W.x; P[L.c * 3 + 1] = W.y; P[L.c * 3 + 2] = W.z; follow([L.d]); return L;
    },
    knee(s, out) { const L = legs[s]; return out.fromArray(P, L.b * 3); },
  };
}
const mid2 = V(), turn2 = Q();
