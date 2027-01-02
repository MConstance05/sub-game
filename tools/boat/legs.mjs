// The legs of a body in degrees, as a doctor measures them, and how quickly each of them changes: for crewaudit.mjs (--legs). A knee is a hinge: it bends one way only, and what turns a leg turns in the hip
import * as THREE from 'three';
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), DEG = 180 / Math.PI;
export function createLegs(rig) {
  const { B, rest } = rig, at0 = (n) => V().fromArray(rest, B[n] * 3), L = Object.fromEntries(['l', 'r'].map((s) => { const a = at0(`thigh_${s}`), k = at0(`calf_${s}`), c = at0(`foot_${s}`), t = at0(`ball_${s}`); return [s, { g: s === 'l' ? -1 : 1, u: k.clone().sub(a).normalize(), f: c.clone().sub(k).normalize(), toe: t.clone().sub(c).setY(0).normalize() }]; }));
  const turnOf = (q, ax) => { const d = q.x * ax.x + q.y * ax.y + q.z * ax.z; let a = 2 * Math.atan2(d, q.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return a * DEG; };
  // knee: bend; hip: turn of the thigh about its own length, out above 0; side: thigh outwards; fore: thigh forwards; twist: foot against the shin about the length of the shin, out above 0; ankle: toes up; stretch: 1 a straight leg
  return (body, s) => { const { D, P } = body, o = L[s], p = Q().fromArray(D, B.pelvis * 4).invert(), a = V().fromArray(P, B[`thigh_${s}`] * 3), k = V().fromArray(P, B[`calf_${s}`] * 3), c = V().fromArray(P, B[`foot_${s}`] * 3), T = Q().fromArray(D, B[`thigh_${s}`] * 4), S = Q().fromArray(D, B[`calf_${s}`] * 4), F = Q().fromArray(D, B[`foot_${s}`] * 4), u = k.clone().sub(a), f = c.clone().sub(k), l = u.length() + f.length(), far = c.distanceTo(a); u.normalize(); f.normalize();
    const up = u.clone().applyQuaternion(p), th = p.clone().multiply(T), q = S.clone().invert().multiply(F), toe = o.toe.clone().applyQuaternion(F), N = u.clone().cross(f), fore = V().set(0, 0, -1).applyQuaternion(Q().fromArray(D, B.pelvis * 4)), knee = u.angleTo(f) * DEG;
    return { knee, back: knee > 4 && V().set(1, 0, 0).applyQuaternion(T).dot(N) > 0 ? knee : 0, hip: turnOf(th, o.u) * -o.g * Math.sign(-o.u.y), side: Math.asin(Math.max(-1, Math.min(1, up.x * o.g))) * DEG, fore: Math.atan2(-up.z, -up.y) * DEG, twist: turnOf(q, o.f) * -o.g * Math.sign(-o.f.y), ankle: Math.asin(Math.max(-1, Math.min(1, toe.y))) * DEG, stretch: far / l, N: void fore };
  };
}
