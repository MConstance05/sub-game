// The crew of the new submarine at their stations: the ships' people (src/view/crewman.js) in submarine clothes, sitting at desks and at the helm or standing at the table. Their bodies come from the
// recorded movements; what a desk asks for (seat, feet, hands on the keys, the ball, the stick or the armrest) is laid over them here, for every height and build. Nobody does the same at the same time
import * as THREE from 'three';
import { createCrewmen, crewmanRig, loadCrewman, loadCrewmanClose } from '../../view/crewman.js';
import { loadShapes } from '../../view/crewshape.js';
import { createBody, mannerOf } from '../../view/crewmotion.js';
import { personOf } from '../../view/crewpeople.js';
import { personAt } from '../../view/crewcast.js';
import { ACTS, LIFE, DUTY, createProps, lieDown, routes } from './life.js';
import { ZONES } from './zones.js';

export const loadCrew = async () => { await Promise.all([loadCrewman(), loadShapes()]); await loadCrewmanClose(); };
// ---- clothes. At sea submarine crews wear one-piece overalls of dark blue poplin with a belt, name tapes and soft black shoes; no hats at the desks, no gloves, no vests
const NAVY = 0x222c41, plain = { jersey: NAVY, legs: NAVY, helmet: 0x141a28, belt: 0x101010, wear: ['hair_low', 'overall', 'names', 'slacks', 'belt', 'boots', 'hands'] };
export const CLOTHES = { watch: plain, rolled: { ...plain, wear: [...plain.wear, 'rolled', 'arms'] }, cap: { ...plain, wear: [...plain.wear, 'cap'] }, engineer: { ...plain, soil: 0.35, wear: [...plain.wear, 'rolled', 'arms'] } };

const V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), R = Math.PI / 180;
const basis = (m, a, n) => { const x = a.clone().normalize(), z = n.clone().addScaledVector(x, -n.dot(x)).normalize(), y = z.clone().cross(x); return m.makeBasis(x, y, z); };
const turnOf = (a, n, a2, n2) => { basis(M1, a, n); basis(M2, a2, n2); return Qn().setFromRotationMatrix(M2.multiply(M1.transpose())); }; // the turn that takes one pair of directions into another
const FINGERS = ['index', 'middle', 'ring', 'pinky'];

// What the hands do. Wrists in metres from the middle of the seat on the deck, x to the right, z back; tip: fingers down, turn: fingers inwards, roll: thumb up, all in degrees; curl of the fingers 0 to 1
const at = (x, y, z, o = {}) => ({ x, y, z, tip: 8, turn: 6, roll: 0, curl: 0.22, ...o }), REST = { l: at(-0.15, 0.70, -0.20, { tip: 14, curl: 0.16 }), r: at(0.15, 0.70, -0.20, { tip: 14, curl: 0.16 }) }, ARM = { l: at(-0.268, 0.715, -0.10, { turn: 2, curl: 0.3 }), r: at(0.268, 0.715, -0.10, { turn: 2, curl: 0.3 }) };
export const DO = {
  type: ({ k = 0 }) => ({ l: at(-0.135 + k, 0.838, -0.435, { taps: 1, curl: 0.40, tip: 4 }), r: at(0.055 + k, 0.838, -0.435, { taps: 1, curl: 0.42, tip: 4 }), lean: 4, look: [0, 0.10], for: [4, 11] }),
  ball: ({ k = 0 }) => ({ l: at(-0.15 + k, 0.828, -0.42, { curl: 0.42, turn: 12 }), r: at(0.165 + k, 0.838, -0.468, { turn: 2, rolls: 1, curl: 0.28 }), lean: 6, look: [0, 0.02], for: [5, 14] }),
  watch: () => ({ l: ARM.l, r: ARM.r, lean: -4, look: [0, 0.03], for: [3, 7] }), hands: () => ({ ...REST, lean: -2, look: [0, 0.04], for: [3, 6] }),
  half: ({ k = 0 }) => ({ l: ARM.l, r: at(0.165 + k, 0.838, -0.468, { turn: 2, rolls: 1 }), lean: 1, look: [0, 0.03], for: [5, 12] }),
  listen: ({ k = 0 }) => ({ l: at(-0.165, 1.165, -0.125, { tip: -66, turn: -22, roll: 78, curl: 0.24, ear: 1 }), r: at(0.165 + k, 0.838, -0.468, { turn: 2 }), lean: 9, look: [0.05, 0.02], for: [4, 9] }),
  touch: () => ({ l: at(-0.15, 0.834, -0.42), r: at(0.20, 0.985, -0.60, { tip: -22, turn: 4, curl: 0.34, points: 1 }), lean: 9, look: [0.08, 0.10], for: [2, 4] }),
};
const HELM = { p: () => ({ l: at(-0.17, 0.70, -0.20, { tip: 14 }), r: at(0.338, 0.905, -0.345, { tip: 10, turn: 9, roll: 78, curl: 1.0, steers: 1 }), lean: -2, look: [0, 0.05], for: [9, 20] }), s: () => ({ l: at(-0.338, 0.905, -0.345, { tip: 10, turn: 9, roll: 78, curl: 1.0, steers: 1 }), r: REST.r, lean: -2, look: [0, 0.05], for: [9, 20] }) };

// Lays a sitting (or leaning) posture over a body of crewmotion.js
let EAR = null; // the middle of a headset's cup, from the head bone, right side
const hangs = (rig) => { const { rest, B } = rig, e = V().fromArray(rest, B.eye_l * 3).add(V().fromArray(rest, B.eye_r * 3)).multiplyScalar(0.5); return new THREE.Vector3(0, e.y - 0.022, e.z + 0.088).sub(V().fromArray(rest, B.head * 3)); };
export function sitting(body, { hip = 0.60, back = 0.055, size = 1, stands = false, seed = 0 } = {}) { let sits = stands ? 0 : 1, sitting_ = sits, lies = null;
  const { rig, q, D, P } = body, B = rig.B, N = rig.N, { parent, off, rest } = rig, now = {}, k = 1 / size, own = body.pose; let t = seed * 50; EAR ??= hangs(rig).add(new THREE.Vector3(0.112, 0.018, 0.004));
  const pos = (i) => V().fromArray(P, i * 3), rot = (i) => Qn().fromArray(D, i * 4), offset = (i) => V().fromArray(off, i * 3), at0 = (n) => V().fromArray(rest, B[n] * 3), below = (top) => { const l = [], has = new Set([top]); for (let i = top + 1; i < N; i++) if (has.has(parent[i])) { has.add(i); l.push(i); } return l; };
  const about = (n, a) => { const [x, y, z, w] = rig.bones[B[n]].axes, s = Math.sin(a / 2); return Qn().set((1 - 2 * (y * y + z * z)) * s, 2 * (x * y + z * w) * s, 2 * (x * z - y * w) * s, Math.cos(a / 2)); };
  const limb = (names, twist, s) => { const [a, b, c, tip] = names.map((n) => B[`${n}_${s}`]), l = below(a); return { a, b, c, tip, tw: twist ? B[`${twist}_${s}`] : -1, list: l }; }, arms = { l: limb(['upperarm', 'lowerarm', 'hand', 'middle_01'], 'lowerarm_twist', 'l'), r: limb(['upperarm', 'lowerarm', 'hand', 'middle_01'], 'lowerarm_twist', 'r') }, legs = { l: limb(['thigh', 'calf', 'foot', 'ball'], null, 'l'), r: limb(['thigh', 'calf', 'foot', 'ball'], null, 'r') };
  const palm = Object.fromEntries(['l', 'r'].map((s) => [s, [at0(`middle_01_${s}`).sub(at0(`hand_${s}`)), at0(`index_01_${s}`).sub(at0(`pinky_01_${s}`))]]));
  const local = (i) => { const p = rot(parent[i]).invert().multiply(rot(i)); p.toArray(q, i * 4); };
  const reach = ({ a, b, c, tw, list }, goal, end, pole) => { // shoulder, elbow and wrist (hip, knee, ankle) so that the last lies at the goal; pole: which way the middle joint points
    const A = pos(a), Bp = pos(b), C = pos(c), u = Bp.clone().sub(A), l = C.clone().sub(Bp), n0 = u.clone().cross(l), L1 = u.length(), L2 = l.length(), way = goal.clone().sub(A); let L = way.length(); const most = (L1 + L2) * 0.997; if (L > most) { way.multiplyScalar(most / L); L = most; } way.divideScalar(L);
    const side = pole.clone().addScaledVector(way, -pole.dot(way)).normalize(), e = (L1 * L1 - L2 * L2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, L1 * L1 - e * e)), u2 = way.clone().multiplyScalar(e).addScaledVector(side, h), l2 = way.clone().multiplyScalar(L).sub(u2), n2 = u2.clone().cross(l2);
    turnOf(u, n0, u2, n2).multiply(rot(a)).toArray(D, a * 4); turnOf(l, n0, l2, n2).multiply(rot(b)).toArray(D, b * 4); (end ?? rot(c)).toArray(D, c * 4); local(a); local(b); local(c);
    if (tw >= 0) { const r = Qn().fromArray(q, c * 4), ax = offset(c).normalize(), d = r.x * ax.x + r.y * ax.y + r.z * ax.z, roll = Qn().set(ax.x * d, ax.y * d, ax.z * d, r.w).normalize(); Qn().slerp(roll, 0.62).toArray(q, tw * 4); }
    for (const i of list) { const p = parent[i]; rot(p).multiply(Qn().fromArray(q, i * 4)).normalize().toArray(D, i * 4); pos(p).add(offset(i).applyQuaternion(rot(p))).toArray(P, i * 3); }
  };
  const X = new THREE.Vector3(1, 0, 0), pitch = (n, deg) => Qn().setFromAxisAngle(X, deg * R).multiply(Qn().fromArray(q, B[n] * 4)).toArray(q, B[n] * 4);
  // Hands and back start slowly, move and settle: a damped spring, the same at 30 and at 144 pictures a second
  const speed = {}, spring = (o, v, n, aim, dt, now_) => { if (now_) { o[n] = aim; v[n] = 0; return; } const w = 6.2, x = o[n] - aim, c = (v[n] ?? 0) + w * x, d = Math.exp(-w * dt); o[n] = aim + (x + c * dt) * d; v[n] = ((v[n] ?? 0) - w * c * dt) * d; };
  const want = {}, take = (o) => { for (const s of ['l', 'r']) want[s] = o[s]; want.lean = o.lean ?? 0; want.look = o.look ?? null; };
  body.edit = (q_, hips) => {
    const l = now.lean ?? 0, s0 = full(sits), up = 1 - s0, mix = (a, b) => a * up + b * s0; // s0: how far somebody has sat down
    if (s0 > 0) { hips[0] = mix(hips[0], hips[0] * 0.15); hips[1] = mix(hips[1], hip * k); hips[2] = mix(hips[2], back * k); const was = Qn().fromArray(q, B.pelvis * 4); was.clone().slerp(Qn().slerp(was, 0.35).premultiply(Qn().setFromAxisAngle(X, (15 - l * 0.6) * R)), s0).toArray(q, B.pelvis * 4); }
    if (up > 0) { const w = Math.min(1, Math.max(0, l) / 24) * up; hips[1] -= 0.035 * w * k; hips[2] += 0.10 * w * k; pitch('pelvis', -l * 0.5 * up); } // somebody who leans on something bends at the hips and pushes them back
    pitch('spine_01', -mix(l * 0.35, 3 + l * 0.45)); pitch('spine_02', -mix(l * 0.2, 4 + l * 0.35)); pitch('spine_03', -mix(l * 0.1, 4 + l * 0.2)); pitch('neck_01', mix(l * 0.4, 1 + l * 0.35));
    for (const s of ['l', 'r']) { const h = now[s]; if (!h) continue; FINGERS.forEach((f, i) => { const tap = h.taps * Math.max(0, Math.sin(t * (7.3 + i * 1.7) + i * 2.1 + (s === 'l' ? 0 : 1.3)) - 0.55) * 26 * Math.max(0, Math.sin(t * 0.9 + (s === 'l' ? 0.4 : 0))), straight = h.points && i === 0 ? 0.1 : 1; for (let j = 1; j < 4; j++) { const was = Qn().fromArray(q, B[`${f}_0${j}_${s}`] * 4); was.clone().slerp(Qn().slerp(was, 0.35).multiply(about(`${f}_0${j}_${s}`, ([58, 66, 40][j - 1] * h.curl * straight + (j === 1 ? tap : 0)) * R)), full(h.mix)).toArray(q, B[`${f}_0${j}_${s}`] * 4); } }); }
  };
  body.pose = (fine, bare) => {
    own(fine, bare);
    if (sits > 0) for (const s of ['l', 'r']) { const g = s === 'l' ? -1 : 1, w = full(sits); reach(legs[s], pos(legs[s].c).lerp(V().set(g * (0.115 + 0.02 * Math.sin(seed * 9 + g)), 0.128, -0.40 * k + 0.05 * Math.sin(seed * 31 + g * 2)), w), rot(legs[s].c).slerp(Qn().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -g * 7 * R), w), V().set(g * 0.12, 0.5, -1)); }
    if (sits <= 0 && !lies && (now.lean ?? 0) > 0.05) { const w = Math.min(1, now.lean / 24), fore = seed * 7 % 1 > 0.5 ? 1 : -1; for (const s of ['l', 'r']) { const g = s === 'l' ? -1 : 1, near = g === fore; reach(legs[s], pos(legs[s].c).lerp(V().set(g * (near ? 0.11 : 0.15), near ? 0.1 : 0.115, near ? -0.03 : 0.30), w), rot(legs[s].c).slerp(Qn().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -g * (near ? 6 : 16) * R), w), V().set(g * 0.12, 0.2, -1)); } } // one foot goes forward, under the weight
    for (const s of ['l', 'r']) { const h = now[s]; if (!h) continue; const g = s === 'l' ? -1 : 1, e = new THREE.Euler(-h.tip * R, g * h.turn * R, 0, 'YXZ'), f = new THREE.Vector3(0, 0, -1).applyEuler(e), side = new THREE.Vector3(-g, 0, 0).applyEuler(e); side.applyAxisAngle(f, g * h.roll * R);
      const m = full(h.mix), { a, b, c } = arms[s], hand = pos(c), free = pos(b).sub(pos(a).add(hand).multiplyScalar(0.5)); // m: how far the hand has gone from what the body does by itself to what it was told
      const goal = V().set(0, 0, 0), turned = turnOf(palm[s][0], palm[s][1], f, side), pole = V().set(g * 0.42, -1, 0.25).normalize(), ear = full(h.ear ?? 0);
      const roll = h.rolls * 0.008, st = h.steers * 0.012; goal.set(h.x + roll * Math.sin(t * 1.9) + st * Math.sin(t * 0.7), h.y, h.z + roll * Math.cos(t * 1.3) + st * Math.sin(t * 0.43 + 1)).multiplyScalar(k);
      if (ear > 0) { // the fingers lie on the cup of the headset, wherever the head is turned
        const H = rot(B.head), up = V().set(-g * 0.10, 0.86, 0.50).normalize(), back = V().set(0, -0.5, 0.86); back.addScaledVector(up, -back.dot(up)).normalize(); const cup = EAR.clone(); cup.x *= g; cup.addScaledVector(up, -0.115); cup.x += g * 0.014; goal.lerp(cup.applyQuaternion(H).add(pos(B.head)), ear); turned.slerp(turnOf(palm[s][0], palm[s][1], up.applyQuaternion(H), back.applyQuaternion(H)), ear); pole.lerp(V().set(g * 0.55, -0.8, -0.3), ear); }
      reach(arms[s], goal.lerp(hand, 1 - m), rot(c).slerp(turned, m), free.normalize().lerp(pole, m)); }
    if (lies) lieDown(rig, D, P, lies, size, (s, goal, pole) => reach(legs[s], goal, null, pole)); return body;
  };
  const KEYS = ['x', 'y', 'z', 'tip', 'turn', 'roll', 'curl', 'taps', 'rolls', 'steers', 'points', 'ear'], full = (x) => { const v = Math.min(1, Math.max(0, x)); return v * v * (3 - 2 * v); };
  return { take, sit(v, now_) { sitting_ = v ? 1 : 0; if (now_) sits = sitting_; }, lie(o) { lies = o; }, get up() { return 1 - sits; }, step(dt) { t += dt; if (sits !== sitting_) sits = sitting_ > sits ? Math.min(1, sits + dt / 1.1) : Math.max(0, sits - dt / 0.9); const e = now.set ? 0 : 1; now.set = true; for (const s of ['l', 'r']) { const w = want[s]; let v = (speed[s] ??= {}); if (!w) { if (now[s]) { spring(now[s], v, 'mix', 0, dt, false); if (now[s].mix < 0.004) now[s] = null; } continue; } if (!now[s]) { now[s] = { ...Object.fromEntries(KEYS.map((n) => [n, w[n] ?? 0])), mix: e }; v = speed[s] = {}; } spring(now[s], v, 'mix', 1, dt, false); for (const n of KEYS) spring(now[s], v, n, w[n] ?? 0, dt, e === 1); } now.lean ??= 0; spring(now, speed, 'lean', want.lean ?? 0, dt, e === 1); } };
}

// ---- headsets: a padded band over the hair, two ear cushions and a small microphone before the mouth, hung on the head
function headset() {
  const parts = [], add = (g, c) => { g = g.index ? g.toNonIndexed() : g; const col = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) col.toArray(a, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); parts.push(g); };
  const W = 0.083, Y = 0.030, arc = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return new THREE.Vector3(-Math.cos(a) * (W + 0.006), Y + Math.sin(a) * 0.125, 0.004); })), band = new THREE.TubeGeometry(arc, 32, 0.0045, 8); { const p = band.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.004 + (p.getZ(i) - 0.004) * 2.6); band.computeVertexNormals(); } add(band, 0x16181a);
  for (const s of [-1, 1]) { const cup = new THREE.CylinderGeometry(0.030, 0.034, 0.022, 24), pad = new THREE.TorusGeometry(0.026, 0.0105, 10, 26); cup.rotateZ(s * Math.PI / 2 * -1); cup.scale(1, 1.18, 0.95); cup.translate(s * (W + 0.018), Y - 0.012, 0.004); add(cup, 0x1f2326); pad.rotateY(Math.PI / 2); pad.scale(1, 1.18, 0.95); pad.translate(s * (W + 0.002), Y - 0.012, 0.004); add(pad, 0x0c0d0e); }
  const boom = new THREE.CatmullRomCurve3([[-W - 0.022, Y - 0.03, -0.004], [-W - 0.018, Y - 0.062, -0.05], [-W + 0.012, Y - 0.082, -0.095], [-0.030, Y - 0.086, -0.128]].map((p) => new THREE.Vector3(...p))); add(new THREE.TubeGeometry(boom, 20, 0.0022, 6), 0x26292c); const mic = new THREE.SphereGeometry(0.0085, 12, 8); mic.scale(1.5, 1, 1); mic.translate(-0.028, Y - 0.086, -0.130); add(mic, 0x0a0a0a);
  const g = new THREE.BufferGeometry(), n = parts.reduce((a, p) => a + p.attributes.position.count, 0); for (const k of ['position', 'normal', 'color']) { const a = new Float32Array(n * 3); let o = 0; for (const p of parts) { a.set(p.attributes[k].array, o); o += p.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(a, 3)); } return g;
}

const LEFT = new Set(['sonar', 'log', 'missiles', 'damage']); // their keyboards lie 8 cm further left (desk() in tools/boat/model/control.py)
// ---- the watch: who sits where. ways: what somebody at this desk does, one after the other in no fixed order
const DESK = ['type', 'ball', 'type', 'watch', 'half', 'touch', 'ball', 'half', 'hands'], EARS = ['listen', 'ball', 'half', 'type', 'watch', 'listen'];
export const WATCH = [
  { id: 'helm', wears: 'watch', helm: 'p', ears: 1, at: 3 }, { id: 'depth', wears: 'watch', helm: 's', ears: 1, at: 9 },
  { id: 'sonar', wears: 'watch', ways: EARS, ears: 1, at: 1 }, { id: 'flank', wears: 'rolled', ways: EARS, ears: 1, at: 14 }, { id: 'tracks', wears: 'watch', ways: DESK, ears: 1, at: 5 }, { id: 'chart', wears: 'watch', ways: DESK, at: 12 },
  { id: 'torpedoes', wears: 'rolled', ways: DESK, ears: 1, at: 7 }, { id: 'missiles', wears: 'watch', ways: DESK, ears: 1, at: 16 }, { id: 'drones', wears: 'watch', ways: DESK, at: 22 }, { id: 'damage', wears: 'engineer', ways: DESK, ears: 1, at: 18 },
  { id: 'officer', wears: 'watch', stand: [0.87, -16.55, -Math.PI / 2], plan: 'table', at: 11 }, { id: 'captain', wears: 'watch', stand: [-0.87, -17.25, Math.PI / 2], plan: 'talk', at: 27 }, { id: 'chief', wears: 'cap', stand: [0.62, -19.75, 0.12], plan: 'round', at: 33 },
];
const PLAN = { table: [['idle', 6], ['lean', 14], ['point', 5], ['lean', 9], ['look', null]], talk: [['talk', 9], ['lean', 11], ['hips', 8], ['idle', 5]], round: [['hips', 9], ['look', null], ['ease', 10], ['idle', 7], ['look', null]], panel: [['idle', 5], ['touch', 6], ['hips', 7], ['touch', 4], ['look', null]] };
const TOUCH = { l: at(-0.22, 1.02, -0.34, { tip: -4, turn: 8, curl: 0.3 }), r: at(0.17, 1.10, -0.44, { tip: -14, turn: 6, curl: 0.34, points: 1 }), lean: 12, look: [0, 0.35] };
const LEAN = { l: at(-0.27, 0.982, -0.235, { tip: 9, turn: 14, curl: 0.46 }), r: at(0.25, 0.982, -0.225, { tip: 9, turn: 20, curl: 0.5 }), lean: 24, look: [0, 0.5] };

// The crew of the other rooms. zone: they are there only while somebody can see it. round: a way on one deck, [x, z, looking to the right of the bow, what they do there, seconds], over and over
const below = (zone, y, at, wears, o) => ({ id: `${zone}.${at}`, zone, y, at, wears, stand: [...(o.round ? [o.round[0][0], o.round[0][1], o.round[0][2]] : o.stand)], ...o });
export const ROOMS = [
  below('torpedo.3', -2.2, 51, 'engineer', { stand: [-0.05, -50.18, 0], plan: 'panel' }), below('torpedo.3', -2.2, 58, 'rolled', { round: [[0.25, -42.5, -1.5, 'look', 5], [0.1, -46.2, 1.5, 'hips', 6], [-0.2, -48.6, -1.2, 'look', 5], [0.2, -45.0, 1.4, 'ease', 7]] }),
  below('cruise.2', 0.35, 62, 'watch', { round: [[2.35, -36.2, 1.57, 'look', 6], [2.3, -31.4, 1.57, 'hips', 8], [2.3, -26.2, -1.57, 'look', 5]] }), below('cruise.3', -2.2, 66, 'engineer', { round: [[2.4, -36.2, 1.57, 'look', 7], [2.3, -33.2, -1.57, 'hips', 8], [1.9, -30.6, 1.57, 'look', 6]] }),
  below('silos.1', 2.9, 71, 'watch', { round: [[0.2, -5.6, 3.1, 'ease', 6], [0.25, 3.1, -1.57, 'look', 6], [-0.2, 9.2, 1.57, 'look', 6], [0.1, 16.6, 0, 'hips', 7]] }), below('silos.2', 0.35, 77, 'cap', { round: [[3.9, -5.2, 1.57, 'look', 6], [3.9, 2.2, -1.57, 'look', 7], [3.9, 11.5, 1.57, 'hips', 6]] }), below('silos.3', -2.2, 83, 'rolled', { round: [[3.75, 15.6, 1.57, 'look', 7], [3.75, 9.0, 1.57, 'hips', 6], [3.75, 1.5, 1.57, 'look', 8]] }),
  // the after end and the living quarters: life.js
];
// Up to three others who walk about by themselves, because a person moves them. Sitting down, they are the one at that station
export const OTHERS = [0, 1, 2].map((i) => ({ id: `other${i}`, at: 40 + i * 7, stand: [0, 0, 0], wears: ['rolled', 'cap', 'watch'][i], other: true }));

export function createWatch({ deck = 2.9, posts, match = 5, people = [...WATCH, ...ROOMS, ...LIFE, ...DUTY, ...OTHERS], boat = null } = {}) {
  const rig = crewmanRig(), men = createCrewmen(people.length), g = new THREE.Group(), list = [], sets = new THREE.InstancedMesh(headset(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 }), people.length); sets.frustumCulled = false; g.add(men, sets);
  // The lamps are overhead: a soft dark spot round the feet of whoever stands or walks
  const spots = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: 'varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vU; void main() { float d = length(vU); gl_FragColor = vec4(0.0, 0.0, 0.0, 0.62 * exp(-d * d * 4.5) * smoothstep(1.0, 0.7, d)); }' }), people.length); spots.frustumCulled = false; g.add(spots); const props = createProps(people.length); g.add(props.group); const ways = boat ? routes(boat, ZONES) : null;
  const dice = (s) => { let v = s * 7919 + 13; return () => { v = (v * 16807) % 2147483647; return v / 2147483647; }; };
  for (const w of people) {
    const told = personAt(match, 4, 'navy', w.at), who = personOf(told), post = posts.find((p) => p.id === w.id), seat = !w.stand, p = { ...w, x: seat ? post.at[0] : w.stand[0], y: w.y ?? deck, z: seat ? post.at[2] : w.stand[1], h: seat ? post.facing : w.stand[2], v: 0, size: who.size, wear: who.wear(CLOTHES[w.wears]), form: who.form, body: createBody(rig, { seed: told.n, form: who.form, manner: seat ? null : mannerOf(told.n, { woman: who.woman, age: told.age }) }), r: dice(w.at + 3), left: 0, n: 0 };
    p.home = [p.x, p.y, p.z, p.h]; p.lay = sitting(p.body, { size: who.size, hip: p.seat ? p.seat + 0.13 : 0.60, stands: !seat && !p.seat, seed: told.n }); if (p.does === 'sleep') { p.lies = { side: p.side ?? 0, high: p.high ?? 0.5, w: 1 }; p.lay.lie(p.lies); p.body.blink = 1; } p.gone = !!p.duty; list.push(p); choose(p); p.lay.step(1); p.left *= p.r();
  }
  function choose(p) {
    if (p.other) { p.lay.take({}); p.look = null; p.left = 1e9; return; }
    if (p.task) { p.lay.take({}); p.look = null; p.left = 1e9; return; }
    if (p.does && ACTS[p.does]) { const l = ACTS[p.does], o = l[p.n++ % l.length](p); p.lay.take(o); p.look = o.look ?? null; p.prop = o.prop ?? null; if (o.act) p.body.play(o.act, { over: 0.5 }); p.left = o.for[0] + (o.for[1] - o.for[0]) * p.r(); return; }
    if (p.round) { p.lay.take({}); p.look = null; p.left = 1e9; return; }
    if (p.helm) { const o = HELM[p.helm](); p.lay.take(o); p.look = o.look; p.left = 9 + 9 * p.r(); return; }
    if (p.plan) { const l = PLAN[p.plan], [act, time] = l[p.n++ % l.length]; if (act === 'touch') { p.body.play('idle', { over: 0.5 }); p.lay.take(TOUCH); p.look = TOUCH.look; } else if (act === 'lean') { p.body.play('idle', { over: 0.5 }); p.lay.take(LEAN); p.look = LEAN.look; } else { p.lay.take({}); p.body.play(act, { over: 0.5 }); p.look = null; } p.left = time ? time * (0.8 + 0.5 * p.r()) : p.body.length; return; }
    let w; do w = p.ways[Math.floor(p.r() * p.ways.length)]; while (w === p.was && p.ways.length > 1); p.was = w; const o = DO[w]({ k: LEFT.has(p.id) ? -0.08 : 0 }); p.lay.take(o); p.look = o.look; p.left = o.for[0] + (o.for[1] - o.for[0]) * p.r();
  }
  // ---- an emergency. Those off duty get up and leave by the nearest ladder or door, the damage parties come in by it and stand ready; afterwards everybody goes back. Where nobody looks it is done at once
  const settle = (p, hurt) => { const off = p.duty ? !hurt : p.leaves && hurt && p.exit !== null; p.task = null; p.gone = off; p.goal = null; p.v = 0; p.going = false; [p.x, p.y, p.z, p.h] = p.home; if (p.lies) { p.lies.w = 1; p.body.blink = 1; } p.lay.sit(p.seat ? 1 : 0, true); p.left = 0; p.body.speed(1); };
  const exitOf = (p) => { if (p.exit !== undefined) return p.exit; p.exit = null; const from = [p.home[0], p.home[2]], all = (ways?.exits(p.zone, p.home[1]) ?? []).sort((a, b) => Math.hypot(a[0] - from[0], a[1] - from[1]) - Math.hypot(b[0] - from[0], b[1] - from[1])); for (const q of all) { const way = ways.find(from, q, p.home[1], (x, y, z) => api.blocked?.(x, y, z)); if (way) { p.exit = way; break; } } return p.exit; };
  const order = (p, hurt) => { // somebody who can be seen is told that it has begun, or is over
    const way = exitOf(p); if (!way) { settle(p, p.duty ? hurt : false); return; } const out = p.duty ? !hurt : hurt; if (out === p.gone && !p.task) return; const all = out ? way : [...way].reverse(); let i = 0;
    if (p.task) { let best = 1e9; all.forEach((q, k) => { const d = Math.hypot(q[0] - p.x, q[1] - p.z); if (d <= best) { best = d; i = k; } }); } else if (!out) { [p.x, p.z] = all[0]; p.y = p.home[1]; p.gone = false; i = 1; }
    p.task = { way: all, i, out, fast: hurt, wait: out && !p.task ? 0.3 + 2.6 * p.r() : 0 }; p.prop = null; p.goal = { at: [p.x, p.y, p.z], yaw: p.h, v: 0 }; if (out) { p.lay.sit(0); p.body.blink = null; } choose(p); };
  const walkOut = (p, dt) => { const k = p.task, g2 = p.goal; if ((k.wait -= dt) > 0) return; if (p.lies && k.out && p.lies.w > 0) { p.lies.w = Math.max(0, p.lies.w - dt / 1.3); const q = k.way[0], f = Math.min(1, dt * 3.2); g2.at[0] = p.x += (q[0] - p.x) * f; g2.at[2] = p.z += (q[1] - p.z) * f; return; } if (p.seat && k.out && p.lay.up < 0.55) return;
    const q = k.way[k.i]; if (!q) { if (k.out) { p.gone = true; p.task = null; } else { const a = Math.atan2(Math.sin(p.home[3] - g2.yaw), Math.cos(p.home[3] - g2.yaw)); g2.v = 0; g2.yaw += a * (1 - Math.exp(-dt * 6)); if (Math.abs(a) < 0.06) { p.task = null; p.goal = null; p.v = 0; p.going = false; [p.x, p.y, p.z, p.h] = p.home; p.body.speed(1); if (p.seat) p.lay.sit(1); p.left = 0; } } return; }
    const dx = q[0] - p.x, dz = q[1] - p.z, d = Math.hypot(dx, dz), way = Math.atan2(dx, -dz), off = Math.atan2(Math.sin(way - g2.yaw), Math.cos(way - g2.yaw)), most = Math.abs(off) > 0.9 ? 0.25 : k.fast ? 2.1 : 1.15; if (d > 0.05) g2.yaw += off * (1 - Math.exp(-dt * 8)); g2.v += (most - g2.v) * (1 - Math.exp(-dt * 5)); const l = Math.min(d, g2.v * dt); if (d > 1e-4) { g2.at[0] = p.x += (dx / d) * l; g2.at[2] = p.z += (dz / d) * l; } if (d < 0.09) k.i++; };
  const H = rig.B.head, C = V().fromArray(rig.rest, H * 3), eyes = V().fromArray(rig.rest, rig.B.eye_l * 3).add(V().fromArray(rig.rest, rig.B.eye_r * 3)).multiplyScalar(0.5), hang = new THREE.Vector3(0, eyes.y - 0.022, eyes.z + 0.088).sub(C), m = new THREE.Matrix4(), one = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  // One who walks a round: goes to the next place, turns to what is there, looks at it for a while
  const stroll = (p, dt, player) => { const o = p.round, q = o[p.i ??= 0], dx = q[0] - p.x, dz = q[1] - p.z, d = Math.hypot(dx, dz); p.goal ??= { at: [p.x, p.y, p.z], yaw: p.h, v: 0 }; const g2 = p.goal, turnTo = (a, k) => { g2.yaw += Math.atan2(Math.sin(a - g2.yaw), Math.cos(a - g2.yaw)) * (1 - Math.exp(-dt * k)); };
    if (p.stay > 0) { p.stay -= dt; turnTo(q[2], 2.2); if (p.stay < p.acts && !p.acted) { p.acted = true; p.body.play(q[3], { over: 0.5 }); } if (p.stay <= 0) { p.i = (p.i + 1) % o.length; p.acted = false; p.body.play('idle', { over: 0.4 }); } return; }
    const ahead = player && Math.hypot(player[0] - p.x, player[2] - p.z) < 1.1 && Math.abs(player[1] - p.y) < 0.6 && (player[0] - p.x) * dx + (player[2] - p.z) * dz > 0, way = Math.atan2(dx, -dz), off = Math.abs(Math.atan2(Math.sin(way - g2.yaw), Math.cos(way - g2.yaw))); turnTo(way, 4); const most = ahead ? 0 : off > 0.7 ? 0 : Math.min(1.15, 0.25 + d * 1.1); g2.v += (most - g2.v) * (1 - Math.exp(-dt * 4)); const l = Math.min(d, g2.v * dt); if (d > 1e-4) { g2.at[0] = p.x + (dx / d) * (l + 0.0); g2.at[2] = p.z + (dz / d) * l; } p.x = g2.at[0]; p.z = g2.at[2]; if (d < 0.06) { g2.v = 0; p.stay = q[4] * (0.8 + 0.4 * p.r()) + 0.9; p.acts = p.stay - 0.7; } };
  const api = { group: g, men, list, props, sees: null, alarm: false, player: null, clothes: CLOTHES, away: new Set(OTHERS.map((p) => p.id)),
    // Where another person is: at (their feet), yaw as the camera has it, v metres a second. null: not to be seen
    other(i, q) { const p = list.find((o) => o.id === `other${i}`); if (!p) return; if (!q) { this.away.add(p.id); return; } this.away.delete(p.id); p.goal = q; if (p.v === undefined || Math.hypot(q.at[0] - p.x, q.at[2] - p.z) > 3) { [p.x, p.y, p.z] = q.at; p.h = q.yaw; p.v = 0; } },
    // Somebody on a round steps aside for the player, as people do in a narrow passage: across the line between both, as far as there is room
    aside(p, dt) {
      const q = this.player, o = p.dodge, dx = q ? p.x - q[0] : 9, dz = q ? p.z - q[2] : 9, d = Math.hypot(dx, dz), near = q && Math.abs(q[1] - p.y) < 0.6 ? Math.max(0, Math.min(1, (1.5 - d) / 0.7)) : 0; if (near > 0 && !p.side) { const a = p.goal.yaw, c = [Math.cos(a), Math.sin(a)], l = dx * c[0] + dz * c[1] < 0 ? -1 : 1, room = (k) => !this.blocked?.(p.x + c[0] * 0.3 * k, p.y, p.z + c[1] * 0.3 * k); p.across = c; p.side = room(l) ? l : room(-l) ? -l : 0; }
      if (near === 0) p.side = 0;
      const far = 0.3 * near * (p.side || 0), k = 1 - Math.exp(-dt * 4), c = p.across ?? [0, 0]; for (let i = 0; i < 2; i++) o[i] += (far * c[i] - o[i]) * k; p.x += o[0]; p.z += o[1]; p.goal.at = [p.x, p.y, p.z];
    },
    // away: ids of those who have left their station, to the player for one
    step(dt, camera) {
      const hurt = !!this.alarm, can = (p) => !this.sees || this.sees.has(p.zone ?? 'control'); if (hurt !== this.was) { for (const p of list) if (p.duty || p.leaves) p.told = hurt; this.was = hurt; } let told = 0;
      for (const p of list) if (p.duty || p.leaves) { if (!can(p)) { if (p.task || p.told !== undefined) { settle(p, hurt); p.told = undefined; } } else if (p.told !== undefined && told < 1) { told++; const h = p.told; p.told = undefined; order(p, h); } } // one way through a room is looked for in one picture, never all at once
      const here = list.filter((p) => !p.gone && !this.away.has(p.id) && (!this.sees || p.other || this.sees.has(p.zone ?? 'control'))); let n = 0; for (const p of here) if (p.task) walkOut(p, dt); else if (p.lies && p.lies.w < 1) { p.lies.w = Math.min(1, p.lies.w + dt / 1.6); if (p.lies.w === 1) p.body.blink = 1; } else if (p.round) { const o = p.dodge ??= [0, 0]; p.x -= o[0]; p.z -= o[1]; stroll(p, dt, this.player); this.aside(p, dt); }
      for (const p of here) if (p.goal) { const k = 1 - Math.exp(-dt * 9), q = p.goal; p.x += (q.at[0] - p.x) * k; p.y += (q.at[1] - p.y) * k; p.z += (q.at[2] - p.z) * k; p.h += Math.atan2(Math.sin(q.yaw - p.h), Math.cos(q.yaw - p.h)) * k; p.v += (q.v - p.v) * k; const go = p.v > (p.going ? 0.12 : 0.25); if (go !== p.going) { p.going = go; p.body.play(go ? 'walk' : 'idle', { over: 0.3 }); } p.body.speed(go ? Math.min(2, Math.max(0.5, p.v / (p.body.v * p.size || 1))) : 1); }
      for (const p of here) { if ((p.left -= dt) < 0) choose(p); p.lay.step(dt); if (p.look) { p.glance = (p.glance ?? 0) - dt; if (p.glance < 0) { p.glance = 1 + 3 * p.r(); p.aside = (p.r() - 0.5) * (p.ways ? 0.75 : 0.4); p.down = (p.r() - 0.5) * 0.16; } p.body.gaze = [p.look[0] + p.aside, p.look[1] + p.down]; } else p.body.gaze = null; p.body.near = 0.8; p.body.step(dt); }
      let f = 0; for (const p of here) if (p.stand && !p.sat && !(p.lies && p.lies.w > 0.5)) { m.makeRotationY(-p.h).scale(one.set(0.72, 1, 0.62)).setPosition(p.x, p.y + 0.006, p.z); spots.setMatrixAt(f++, m); } spots.count = f; spots.instanceMatrix.needsUpdate = true;
      men.userData.show(here, dt, camera); props.begin(); for (const p of here) props.put(p); props.end();
      for (const p of here) if (p.ears) { const { P, D } = p.body, a = Qn().setFromAxisAngle(UP, -p.h), d = Qn().fromArray(D, H * 4), v = V().fromArray(P, H * 3).add(hang.clone().applyQuaternion(d)).multiplyScalar(p.size).applyQuaternion(a).add(one.set(p.x, p.y, p.z)); m.compose(v, a.multiply(d), one.setScalar(p.size)); sets.setMatrixAt(n++, m); } sets.count = n; sets.instanceMatrix.needsUpdate = true;
    },
    dispose() { props.dispose(); men.userData.dispose(); spots.geometry.dispose(); spots.material.dispose(); sets.geometry.dispose(); sets.material.dispose(); } };
  return api;
}
