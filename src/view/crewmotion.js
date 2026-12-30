// How the detailed people move (crewman.js draws them): recorded and posed movements that flow into each other, and on top of them what every living person does: breathing,
// blinking, eyes that jump ahead of the head, and staying upright on a deck that leans. No drawing and no three.js here, only numbers.
// The figure looks along -z, its right is +x, its feet stand at y = 0. At rest every bone stands straight, so a turn of nothing is the model as it was made
const TAU = Math.PI * 2, RAD = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t);
// ---- the skeleton and the movements, once for everybody. bones: [{ name, parent, at, axes }]; clips: { name: { n, fps, loop, v, on, q: Float32Array(n * bones * 4), hips, root } }
export function createRigOf(bones, clips) {
  const N = bones.length, B = Object.fromEntries(bones.map((b, i) => [b.name, i])), rest = new Float32Array(N * 3), off = new Float32Array(N * 3), parent = new Int16Array(N); bones.forEach((b, i) => { parent[i] = b.parent; for (let c = 0; c < 3; c++) { rest[i * 3 + c] = b.at[c]; off[i * 3 + c] = b.at[c] - (b.parent < 0 ? 0 : bones[b.parent].at[c]); } });
  const len = (i) => Math.hypot(off[i * 3], off[i * 3 + 1], off[i * 3 + 2]); return { bones, N, B, rest, off, parent, clips, len };
}
// ---- small sums on flat lists of turns [x, y, z, w]
function mul(o, i, ax, ay, az, aw, bx, by, bz, bw) { o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz; }
const pre = (q, i, x, y, z, w) => mul(q, i, x, y, z, w, q[i], q[i + 1], q[i + 2], q[i + 3]), post = (q, i, x, y, z, w) => mul(q, i, q[i], q[i + 1], q[i + 2], q[i + 3], x, y, z, w);
function nlerp(o, i, a, ai, b, bi, t) { const d = a[ai] * b[bi] + a[ai + 1] * b[bi + 1] + a[ai + 2] * b[bi + 2] + a[ai + 3] * b[bi + 3], s = d < 0 ? -t : t, r = 1 - t; let x = a[ai] * r + b[bi] * s, y = a[ai + 1] * r + b[bi + 1] * s, z = a[ai + 2] * r + b[bi + 2] * s, w = a[ai + 3] * r + b[bi + 3] * s; const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w); o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; o[i + 3] = w * l; }
function pitchYaw(q, i, yaw, pitch, roll = 0) { const a = -pitch / 2, b = -yaw / 2, c = -roll / 2, sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), sc = Math.sin(c), cc = Math.cos(c); pre(q, i, 0, 0, sc, cc); pre(q, i, sa, 0, 0, ca); pre(q, i, 0, sb, 0, cb); } // to the right, down, and leaning to the right

const A = new Float32Array(1024), P2 = new Float64Array(6);
function sample(rig, clip, t, q, hips) { // one moment of a movement. t in seconds
  const { n, fps, loop } = clip, f = loop ? ((t * fps) % n + n) % n : clamp(t * fps, 0, n - 1), i = Math.floor(f), j = loop ? (i + 1) % n : Math.min(n - 1, i + 1), k = f - i, w = rig.N * 4; for (let b = 0; b < w; b += 4) nlerp(q, b, clip.q, i * w + b, clip.q, j * w + b, k); for (let c = 0; c < 3; c++) hips[c] = clip.hips[i * 3 + c] * (1 - k) + clip.hips[j * 3 + c] * k;
}
const rootAt = (clip, t, o, at = 0) => { if (!clip.root) { o[at] = 0; o[at + 1] = clip.v ? -clip.v * t : 0; o[at + 2] = 0; return; } const f = clamp(t * clip.fps, 0, clip.n - 1), i = Math.floor(f), j = Math.min(clip.n - 1, i + 1), k = f - i; for (let c = 0; c < 3; c++) o[at + c] = clip.root[i * 3 + c] * (1 - k) + clip.root[j * 3 + c] * k; };

// The same skeleton for somebody of other proportions. form: { legs, arms, trunk, shoulders, head: how long or large, 1 as modelled; eyes: [left, right], how far each sits from where it was }.
// Everything that hangs on a bone is drawn out along it with it (grow: three times three numbers for each bone), so that nothing tears at the joints
export function formedRig(rig, { legs = 1, arms = 1, trunk = 1, shoulders = 1, head = 1, eyes = null } = {}) {
  const { N, B, bones } = rig, off = rig.off.slice(), rest = rig.rest.slice(), grow = new Float32Array(N * 9), way = [0, 0, 0]; const next = { thigh: 'calf', calf: 'foot', upperarm: 'lowerarm', lowerarm: 'hand', upperarm_twist: 'lowerarm', lowerarm_twist: 'hand' };
  for (let i = 0; i < N; i++) { const [, name, side = ''] = bones[i].name.match(/^(.*?)(_[lr])?$/), k = name === 'thigh' || name === 'calf' ? legs : /^(upperarm|lowerarm)/.test(name) ? arms : /^spine/.test(name) ? trunk : name === 'clavicle' ? shoulders : 1, all = /^(head|jaw|eye|lid)/.test(name) ? head : 1;
    if (name === 'clavicle') way.splice(0, 3, 1, 0, 0); else if (next[name]) { const a = B[name.replace('_twist', '') + side] * 3, b = B[next[name] + side] * 3; for (let c = 0; c < 3; c++) way[c] = rig.rest[b + c] - rig.rest[a + c]; } else way.splice(0, 3, 0, 1, 0); const l = Math.hypot(...way); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) grow[i * 9 + r * 3 + c] = (r === c ? all : 0) + ((k - 1) * way[r] * way[c]) / (l * l); }
  if (eyes) for (const [n, s] of ['l', 'r'].entries()) for (const b of ['eye', 'lid_upper', 'lid_lower']) for (let c = 0; c < 3; c++) { rest[B[`${b}_${s}`] * 3 + c] += eyes[n][c]; off[B[`${b}_${s}`] * 3 + c] += eyes[n][c]; }
  for (let i = 0; i < N; i++) { const p = rig.parent[i]; if (p < 0) continue; const [x, y, z] = [off[i * 3], off[i * 3 + 1], off[i * 3 + 2]]; for (let r = 0; r < 3; r++) off[i * 3 + r] = grow[p * 9 + r * 3] * x + grow[p * 9 + r * 3 + 1] * y + grow[p * 9 + r * 3 + 2] * z; }
  const ankle = rig.rest[B.foot_l * 3 + 1], len = (i) => Math.hypot(off[i * 3], off[i * 3 + 1], off[i * 3 + 2]); return { ...rig, rest, off, grow, legs, ankle, len };
}
const LID = 0.0011;
export function createBody(rig, { seed = 0.37, name = 'idle', form = null } = {}) {
  if (form) rig = formedRig(rig, form); const { N, B, off, rest, parent, grow, legs = 1, ankle = 0 } = rig, onLegs = (h) => { if (legs !== 1) { h[0] *= legs; h[1] = ankle + (h[1] - ankle) * legs; h[2] *= legs; } }, q = new Float32Array(N * 4), was = new Float32Array(N * 4), hips = [0, 1, 0], wasHips = [0, 1, 0], D = new Float64Array(N * 4), P = new Float64Array(N * 3); let clip = rig.clips[name], t = 0, prev = null, tPrev = 0, fade = 1, fadeFor = 0.3, life = seed * 97, nextBlink = 1 + seed * 3, blink = 0, rate = 1; const eye = [0, 0], head = [0, 0], dart = [0, 0]; let nextDart = 0, bulge = 0, walks = -1;
  const axis = (n) => rig.bones[B[n]].axes, about = (n, a) => { const [x, y, z, w] = axis(n), s = Math.sin(a / 2); return [(1 - 2 * (y * y + z * z)) * s, 2 * (x * y + z * w) * s, 2 * (x * z - y * w) * s, Math.cos(a / 2)]; }; // a turn about the bone's own cross axis
  const eyes = ['l', 'r'].map((s) => ({ eye: B[`eye_${s}`] * 4, up: B[`lid_upper_${s}`] * 4, low: B[`lid_lower_${s}`] * 4, upN: `lid_upper_${s}`, lowN: `lid_lower_${s}` }));
  const me = { rig, q, D, P, hips, travel: [0, 0, 0], gaze: null, near: 2.5, blink: null, breath: 1, lean: null, jaw: 0, fist: null,
    get clip() { return clip.name; }, get time() { return t; }, get done() { return !clip.loop && t >= (clip.n - 1) / clip.fps; }, get length() { return clip.loop ? clip.n / clip.fps : (clip.n - 1) / clip.fps; }, get blending() { return fade < 1; },
    // Another movement, into which the present one flows. at: where in it to begin; it can be told to run faster. steps: he takes his feet to where that movement has them, one after the other,
    // even if it never lifts them itself
    play(next, { over = 0.3, at = 0, speed = 1, steps = false } = {}) { const c = rig.clips[next]; if (!c) throw new Error(`No movement called ${next}`); rate = speed; if (c === clip && !me.done) return me; // one that has ended begins anew
      // From standing into something else: the feet stay where they stand, and come to their new place only when that movement lifts them
      const stands = clip.loop ? !clip.v : t >= (clip.n - 1) / clip.fps - 1e-6; if (stands) me.pose(false, true); LEGS.forEach(([, , b], n) => { for (let k = 0; k < 7; k++) shown[n * 7 + k] = k < 3 ? P[b * 3 + k] : D[b * 4 + k - 3]; });
      prev = clip; tPrev = t; clip = c; t = at; fade = over > 0 ? 0 : 1; fadeFor = Math.max(1e-3, over); keep[0] = keep[1] = 0; walks = steps ? 0 : -1; if (stands) { sample(rig, clip, t, q, hips); onLegs(hips); forward(); LEGS.forEach(([, , b], n) => { if (!lands(n)) return; keep[n] = 1; const o = n * 7, i = b * 4; for (let k = 0; k < 3; k++) apart[o + k] = shown[o + k] - P[b * 3 + k]; mul(apart, o + 3, shown[o + 3], shown[o + 4], shown[o + 5], shown[o + 6], -D[i], -D[i + 1], -D[i + 2], D[i + 3]); if (apart[o + 6] < 0) for (let k = 3; k < 7; k++) apart[o + k] *= -1; if (Math.hypot(apart[o], apart[o + 2]) > 0.3) keep[n] = 0; }); } return me; },
    speed(v) { rate = v; return me; }, seek(at) { t = at; return me; },
    // dt seconds on. travel: how far the figure went by itself in this step [right, back, turn to the right], as it stood at the beginning of the step
    step(dt) {
      life += dt; const t0 = t; t += dt * rate; const end = (clip.n - 1) / clip.fps; rootAt(clip, Math.min(t0, clip.loop ? 1e9 : end), P2, 0); rootAt(clip, Math.min(t, clip.loop ? 1e9 : end), P2, 3); if (!clip.loop && t > end) t = end; let dx = P2[3] - P2[0], dz = P2[4] - P2[1], dh = P2[5] - P2[2], c = Math.cos(P2[2]), s = Math.sin(P2[2]); let rx = dx * c + dz * s, rz = -dx * s + dz * c;
      if (fade < 1) { fade = Math.min(1, fade + dt / fadeFor); const w = ease(fade), o0 = tPrev; tPrev += dt; const e2 = (prev.n - 1) / prev.fps; rootAt(prev, prev.loop ? o0 : Math.min(o0, e2), P2, 0); rootAt(prev, prev.loop ? tPrev : Math.min(tPrev, e2), P2, 3); dx = P2[3] - P2[0]; dz = P2[4] - P2[1]; c = Math.cos(P2[2]); s = Math.sin(P2[2]); rx = rx * w + (dx * c + dz * s) * (1 - w); rz = rz * w + (-dx * s + dz * c) * (1 - w); dh = dh * w + (P2[5] - P2[2]) * (1 - w); }
      if (walks >= 0) walks += dt; for (const n of [0, 1]) if (keep[n] && (!lands(n) || clip.v || walks > 0.08 + n * 0.34)) keep[n] = Math.max(0, keep[n] - dt / (walks >= 0 ? 0.34 : 0.22));
      me.travel[0] = rx * legs; me.travel[1] = rz * legs; me.travel[2] = dh;
      if (life > nextBlink) { blink = 0.0001; nextBlink = life + 2 + 4.5 * ((Math.sin(life * 12.9898 + seed * 78) * 43758.5453) % 1 + 1) % 4.5; } if (blink) { blink += dt; if (blink > 0.26) blink = 0; }
      if (life > nextDart) { const r = (k) => { const v = Math.sin(life * k + seed * 31) * 9301.7; return v - Math.floor(v) - 0.5; }; dart[0] = r(7.1) * 7 * RAD; dart[1] = r(3.7) * 4 * RAD; nextDart = life + 0.5 + (r(5.3) + 0.5) * 2.2; }
      const g = me.gaze ?? [0, 0], k = 1 - Math.exp(-dt * 5), f = 1 - Math.exp(-dt * 28); const wantY = clamp(g[0], -1.35, 1.35), wantP = clamp(g[1], -0.7, 0.6); head[0] += (Math.abs(wantY) > 0.09 ? wantY * 0.82 - head[0] : -head[0]) * k; head[1] += (wantP * 0.7 - head[1]) * k; eye[0] += (clamp(wantY - head[0] + dart[0], -0.6, 0.6) - eye[0]) * f; eye[1] += (clamp(wantP - head[1] + dart[1], -0.4, 0.45) - eye[1]) * f; return me;
    },
    // Everything worked out for this moment: D and P, the turn and the place of every bone in the figure's own room
    pose(fine = true, bare = false) {
      bulge = 0;
      sample(rig, clip, t, q, hips); onLegs(hips); const kept = keep[0] || keep[1]; if (kept) { if (fade < 1) { forward(); stand(); } } if (fade < 1) { sample(rig, prev, tPrev, was, wasHips); onLegs(wasHips); const w = ease(fade); for (let i = 0; i < N * 4; i += 4) nlerp(q, i, was, i, q, i, w); for (let c = 0; c < 3; c++) hips[c] = wasHips[c] * (1 - w) + hips[c] * w; }
      if (me.edit) me.edit(q, hips);
      if (Math.abs(head[0]) + Math.abs(head[1]) > 1e-3) { pitchYaw(q, B.spine_03 * 4, head[0] * 0.14, 0); pitchYaw(q, B.neck_01 * 4, head[0] * 0.3, head[1] * 0.4); pitchYaw(q, B.head * 4, head[0] * 0.56, head[1] * 0.6, head[0] * 0.05); }
      if (fine) {
        const b = Math.sin((life * TAU) / 4.3) * me.breath; pitchYaw(q, B.spine_02 * 4, 0, -b * 0.35 * RAD); pitchYaw(q, B.spine_03 * 4, 0, -b * 0.55 * RAD); pitchYaw(q, B.neck_01 * 4, 0, b * 0.7 * RAD); pitchYaw(q, B.clavicle_r * 4, 0, 0, -b * 0.8 * RAD); pitchYaw(q, B.clavicle_l * 4, 0, 0, b * 0.8 * RAD);
        const shut = me.blink ?? (blink ? (blink < 0.07 ? ease(blink / 0.07) : blink < 0.11 ? 1 : 1 - ease((blink - 0.11) / 0.15)) : 0), down = eye[1]; bulge = shut;
        const cross = Math.atan(0.0305 / Math.max(me.near, 0.3)); // both eyes on the same thing; awake but at ease, the upper lid rests on the iris, one a little lower than the other
        for (const [i, e] of eyes.entries()) { pitchYaw(q, e.eye, eye[0] + (i ? -cross : cross), eye[1]); const idle = (i ? 2.8 : 2.2) * (1 - shut) * (1 + 0.25 * Math.sin(life * 0.37 + seed * 9)); post(q, e.up, ...about(e.upN, (-38 * shut - idle - clamp(down, -0.3, 0.5) * 38 * (1 - shut)) * RAD)); post(q, e.low, ...about(e.lowN, (8 * shut + 2.4 * (1 - shut) - clamp(down, -0.3, 0.4) * 10 * (1 - shut)) * RAD)); }
        if (me.jaw) post(q, B.jaw * 4, ...about('jaw', -me.jaw * RAD));
        if (me.fist) for (const s of ['l', 'r']) { const c = me.fist[s] ?? 0; if (c) for (const [f, a] of FIST) for (let k = 1; k < 4; k++) post(q, B[`${f}_0${k}_${s}`] * 4, ...about(`${f}_0${k}_${s}`, a[k - 1] * c * RAD)); }
      }
      forward(); if (kept) { if (fade >= 1) stand(); LEGS.forEach(([a, b, c, d], n) => { if (keep[n]) leg(a, b, c, d, n * 7); }); } if (me.lean && !bare) upright(me.lean[0], me.lean[1]);
      if (bulge && !bare) for (const [i, e] of eyes.entries()) for (const [b, k, down] of [[e.up / 4, LID, -0.0016], [e.low / 4, LID * 0.4, 0.0009], [e.eye / 4, -0.003 * bulge, 0]]) { const h = B.head * 4, x = D[h], y = D[h + 1], z = D[h + 2], w = D[h + 3], X = (i ? 0.45 : -0.45) * k * bulge, Y = down * bulge, Z = -k * bulge, a = 2 * (y * Z - z * Y), c = 2 * (z * X - x * Z), d = 2 * (x * Y - y * X); P[b * 3] += X + w * a + y * d - z * c; P[b * 3 + 1] += Y + w * c + z * a - x * d; P[b * 3 + 2] += Z + w * d + x * c - y * a; } // a lid that closes slides over the front of the eye and comes forward a little, and down, since the corner lies on its axis, and the eye behind it gives way
      return me;
    },
    // Three rows of four numbers for each bone, ready for the graphics card
    write(out, at) { for (let i = 0, o = at; i < N; i++, o += 12) { const x = D[i * 4], y = D[i * 4 + 1], z = D[i * 4 + 2], w = D[i * 4 + 3], a = rest[i * 3], b = rest[i * 3 + 1], c = rest[i * 3 + 2]; let m0 = 1 - 2 * (y * y + z * z), m1 = 2 * (x * y - z * w), m2 = 2 * (x * z + y * w), m3 = 2 * (x * y + z * w), m4 = 1 - 2 * (x * x + z * z), m5 = 2 * (y * z - x * w), m6 = 2 * (x * z - y * w), m7 = 2 * (y * z + x * w), m8 = 1 - 2 * (x * x + y * y);
      if (grow) { const g = i * 9; for (let r = 0; r < 3; r++) { const u = r ? (r > 1 ? m6 : m3) : m0, v = r ? (r > 1 ? m7 : m4) : m1, h = r ? (r > 1 ? m8 : m5) : m2, p = u * grow[g] + v * grow[g + 3] + h * grow[g + 6], s = u * grow[g + 1] + v * grow[g + 4] + h * grow[g + 7], e = u * grow[g + 2] + v * grow[g + 5] + h * grow[g + 8]; if (r === 0) { m0 = p; m1 = s; m2 = e; } else if (r === 1) { m3 = p; m4 = s; m5 = e; } else { m6 = p; m7 = s; m8 = e; } } }
      out[o] = m0; out[o + 1] = m1; out[o + 2] = m2; out[o + 3] = P[i * 3] - (m0 * a + m1 * b + m2 * c); out[o + 4] = m3; out[o + 5] = m4; out[o + 6] = m5; out[o + 7] = P[i * 3 + 1] - (m3 * a + m4 * b + m5 * c); out[o + 8] = m6; out[o + 9] = m7; out[o + 10] = m8; out[o + 11] = P[i * 3 + 2] - (m6 * a + m7 * b + m8 * c); } },
  };
  const spin = (i, x, y, z, o) => { const a = D[i * 4], b = D[i * 4 + 1], c = D[i * 4 + 2], w = D[i * 4 + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); o[0] = x + w * tx + b * tz - c * ty; o[1] = y + w * ty + c * tx - a * tz; o[2] = z + w * tz + a * ty - b * tx; return o; }, V = [0, 0, 0];
  function forward(from = 0, skip = null) { for (let i = from; i < N; i++) { const p = parent[i]; if (p < 0) { D[i * 4] = D[i * 4 + 1] = D[i * 4 + 2] = 0; D[i * 4 + 3] = 1; P[i * 3] = P[i * 3 + 1] = P[i * 3 + 2] = 0; continue; } if (skip?.has(i)) continue; mul(D, i * 4, D[p * 4], D[p * 4 + 1], D[p * 4 + 2], D[p * 4 + 3], q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]); if (i === B.pelvis) { P[i * 3] = hips[0]; P[i * 3 + 1] = hips[1]; P[i * 3 + 2] = hips[2]; } else { spin(p, off[i * 3], off[i * 3 + 1], off[i * 3 + 2], V); P[i * 3] = P[p * 3] + V[0]; P[i * 3 + 1] = P[p * 3 + 1] + V[1]; P[i * 3 + 2] = P[p * 3 + 2] + V[2]; } } }
  // The deck leans by these angles (to the right, and with the bow down, radians): the feet stay flat on it and everything above them stands towards the sky. The knees make up for it
  const LEGS = ['l', 'r'].map((s) => [B[`thigh_${s}`], B[`calf_${s}`], B[`foot_${s}`], B[`ball_${s}`]]), foot = new Float64Array(14), shown = new Float64Array(14), apart = new Float64Array(14), keep = [0, 0], lands = (n) => !!(clip.on[Math.min(clip.n - 1, Math.floor(clip.loop ? (t * clip.fps) % clip.n : t * clip.fps))] & (n + 1));
  // Where the feet of the present movement are, moved to where they were standing
  function stand() { LEGS.forEach(([, , b], n) => { const k = ease(keep[n]), o = n * 7, i = b * 4; for (let c = 0; c < 3; c++) foot[o + c] = P[b * 3 + c] + apart[o + c] * k; if (walks >= 0) foot[o + 1] += Math.sin(Math.PI * k) * Math.min(0.05, Math.hypot(apart[o], apart[o + 2]) * 0.5); const x = apart[o + 3] * k, y = apart[o + 4] * k, z = apart[o + 5] * k, w = 1 - k + apart[o + 6] * k, l = 1 / Math.hypot(x, y, z, w); mul(foot, o + 3, x * l, y * l, z * l, w * l, D[i], D[i + 1], D[i + 2], D[i + 3]); }); }
  function upright(side, bow) {
    if (Math.abs(side) + Math.abs(bow) < 2e-3) return; LEGS.forEach(([, , f, b], n) => { for (let c = 0; c < 3; c++) foot[n * 7 + c] = P[f * 3 + c]; for (let c = 0; c < 4; c++) foot[n * 7 + 3 + c] = D[f * 4 + c]; void b; }); const cx = (P[LEGS[0][2] * 3] + P[LEGS[1][2] * 3]) / 2, cz = (P[LEGS[0][2] * 3 + 2] + P[LEGS[1][2] * 3 + 2]) / 2, y0 = 0.1;
    const h = [0, 0, Math.sin(side / 2), Math.cos(side / 2)], v = [Math.sin(bow / 2), 0, 0, Math.cos(bow / 2)], r = [0, 0, 0, 0]; mul(r, 0, ...v, ...h); // all of it turns about the ankles
    pre(q, B.pelvis * 4, ...r); const x = hips[0] - cx, y = hips[1] - y0, z = hips[2] - cz; D.set(r, 0); spin(0, x, y, z, V); hips[0] = cx + V[0]; hips[1] = y0 + V[1] - Math.abs(side) * 0.09; hips[2] = cz + V[2]; forward();
    LEGS.forEach(([a, b, c, d], n) => leg(a, b, c, d, n * 7));
  }
  function leg(a, b, c, d, at) { // thigh and shin so that the foot is where it was, with the knee on the side where it is now
    const l1 = rig.len(b), l2 = rig.len(c), ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2]; let tx = foot[at] - ax, ty = foot[at + 1] - ay, tz = foot[at + 2] - az; let L = Math.hypot(tx, ty, tz); const most = (l1 + l2) * 0.9995; if (L > most) { const k = most / L; tx *= k; ty *= k; tz *= k; L = most; }
    const kx = P[b * 3] - ax, ky = P[b * 3 + 1] - ay, kz = P[b * 3 + 2] - az, ux = tx / L, uy = ty / L, uz = tz / L, k = kx * ux + ky * uy + kz * uz; let nx = kx - ux * k, ny = ky - uy * k, nz = kz - uz * k; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl; const e = (l1 * l1 - l2 * l2 + L * L) / (2 * L), g = Math.sqrt(Math.max(0, l1 * l1 - e * e)), wx = ux * e + nx * g, wy = uy * e + ny * g, wz = uz * e + nz * g;
    turnTo(a, kx, ky, kz, wx, wy, wz); P[b * 3] = ax + wx; P[b * 3 + 1] = ay + wy; P[b * 3 + 2] = az + wz; for (let i = 0; i < 4; i++) D[b * 4 + i] = 0; mul(D, b * 4, D[a * 4], D[a * 4 + 1], D[a * 4 + 2], D[a * 4 + 3], q[b * 4], q[b * 4 + 1], q[b * 4 + 2], q[b * 4 + 3]); spin(b, off[c * 3], off[c * 3 + 1], off[c * 3 + 2], V); turnTo(b, V[0], V[1], V[2], tx - wx, ty - wy, tz - wz);
    P[c * 3] = ax + tx; P[c * 3 + 1] = ay + ty; P[c * 3 + 2] = az + tz; for (let i = 0; i < 4; i++) D[c * 4 + i] = foot[at + 3 + i]; mul(D, d * 4, D[c * 4], D[c * 4 + 1], D[c * 4 + 2], D[c * 4 + 3], q[d * 4], q[d * 4 + 1], q[d * 4 + 2], q[d * 4 + 3]); spin(c, off[d * 3], off[d * 3 + 1], off[d * 3 + 2], V); for (let i = 0; i < 3; i++) P[d * 3 + i] = P[c * 3 + i] + V[i];
  }
  function turnTo(i, ax, ay, az, bx, by, bz) { const l = Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz), x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, w = l + ax * bx + ay * by + az * bz, n = 1 / Math.hypot(x, y, z, w); pre(D, i * 4, x * n, y * n, z * n, w * n); }
  return me;
}
const FIST = [['index', [61, 90, 65]], ['middle', [67, 84, 71]], ['ring', [69, 87, 65]], ['pinky', [73, 72, 57]], ['thumb', [16, 30, 28]]];

// ---- somebody who does one thing after another by themself, and goes only as far as the feet carry. plan: [[movement, seconds or null], ...]; walking takes its metres instead
export function createActor(rig, place, plan, o = {}) {
  const body = createBody(rig, o), p = { ...place, body }; let i = -1, left = 0, stage = '';
  const next = () => { i = (i + 1) % plan.length; const [what, much] = plan[i]; if (what === 'walk') { stage = 'start'; body.play('start', { over: 0.25 }); left = much; } else { stage = what; body.play(what, { over: 0.35 }); left = much ?? null; } };
  p.step = (dt) => {
    if (i < 0) next(); body.step(dt); const c = Math.cos(p.h), s = Math.sin(p.h), [r, b, h] = body.travel; p.x += r * c - b * s; p.z += r * s + b * c; p.h += h; if (left !== null) left -= stage === 'start' || stage === 'go' ? Math.hypot(r, b) : dt;
    if (stage === 'start' && body.done) { stage = 'go'; body.play('walk', { over: 0 }); } else if (stage === 'go') { const w = rig.clips.walk, e = (rig.clips.stop.enter ?? 0) / w.fps, round = w.n / w.fps, at = body.time % round; if (left < 0.9 && at >= e && at < e + dt * 1.5) { stage = 'stop'; left = null; body.play('stop', { over: 0.12 }); } } else if (stage !== 'start' && (left !== null ? left <= 0 : body.done)) next();
    return p;
  };
  return p;
}
