// bvh.mjs: reads a recorded movement (BVH) and turns it into places and turns of its joints in the game's axes: right +x, up +y, forward -z, metres
import fs from 'fs';
export const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
export const qrot = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
export const qax = (ax, a) => { const l = Math.hypot(...ax), s = Math.sin(a / 2) / l; return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(a / 2)]; };
export const qnorm = (q) => { const l = Math.hypot(...q); return q.map((v) => v / l); };
export const slerp = (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d *= s; if (d > 0.9995) return qnorm(a.map((v, i) => v * (1 - t) + b[i] * s * t)); const o = Math.acos(d), n = Math.sin(o); return a.map((v, i) => (v * Math.sin((1 - t) * o) + b[i] * s * Math.sin(t * o)) / n); };
export const from2 = (a, b) => { const l = Math.hypot(...a) * Math.hypot(...b), c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; return qnorm([...c, l + a[0] * b[0] + a[1] * b[1] + a[2] * b[2]]); };
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a);
const turn = (v) => [-v[0], v[1], -v[2]];
export function readBvh(file) {
  const [head, body] = fs.readFileSync(file, 'latin1').split('MOTION'), J = [], stack = []; let last = null, end = false;
  for (const l of head.split('\n')) { const w = l.trim().split(/\s+/); if (w[0] === 'ROOT' || w[0] === 'JOINT') { last = { name: w[1], parent: stack.at(-1) ?? -1, ch: [] }; J.push(last); end = false; } else if (w[0] === 'End') end = true; else if (w[0] === '{') stack.push(end ? -2 : J.length - 1); else if (w[0] === '}') { stack.pop(); end = false; } else if (w[0] === 'OFFSET' && !end) last.off = w.slice(1, 4).map((v) => v / 100); else if (w[0] === 'CHANNELS') last.ch = w.slice(2); }
  const rows = body.split('\n').slice(3).filter((l) => l.trim()), fps = Math.round(1 / Number(body.match(/Frame Time:\s*([\d.]+)/)[1])), AX = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
  const frames = rows.map((l) => { const v = l.trim().split(/\s+/).map(Number); let i = 0; const Q = [], P = []; for (const [n, j] of J.entries()) { let q = [0, 0, 0, 1], p = [...j.off]; for (const c of j.ch) { const x = v[i++]; if (c.endsWith('position')) p['XYZ'.indexOf(c[0])] = x / 100; else q = qmul(q, qax(AX[c[0]], (x * Math.PI) / 180)); } if (j.parent >= 0) { P[n] = add(P[j.parent], qrot(Q[j.parent], p)); Q[n] = qmul(Q[j.parent], q); } else { P[n] = p; Q[n] = q; } }
    return { P: P.map(turn), Q: Q.map((q) => [-q[0], q[1], -q[2], q[3]]) }; });
  return { names: J.map((j) => j.name), at: Object.fromEntries(J.map((j, i) => [j.name, i])), off: J.map((j) => turn(j.off)), parent: J.map((j) => j.parent), fps, frames };
}
