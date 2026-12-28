// Holes left by cannon rounds and by splinters round a bigger hit. Each one is found by following the round to the plating it
// meets, so it sits flat on whatever is there. They are worked out from what the host says and nothing else: everybody sees the same.
import * as THREE from 'three';

const CELL = 2, MOST = 240;
// The skin of the ship in cubes of two metres, each with the triangles that pass through it, for following a line through it quickly: a hit asks for hundreds of lines
export function skinOf(geo) {
  const P = geo.attributes.position, I = geo.index, piece = geo.attributes._piece, n = I.count / 3, T = new Float64Array(n * 9), ids = new Uint8Array(n), low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9];
  for (let t = 0; t < n; t++) {
    const i = I.getX(t * 3), j = I.getX(t * 3 + 1), k = I.getX(t * 3 + 2), o = t * 9; ids[t] = Math.round(piece?.getX(i) ?? 0);
    T[o] = P.getX(i); T[o + 1] = P.getY(i); T[o + 2] = P.getZ(i); T[o + 3] = P.getX(j) - T[o]; T[o + 4] = P.getY(j) - T[o + 1]; T[o + 5] = P.getZ(j) - T[o + 2]; T[o + 6] = P.getX(k) - T[o]; T[o + 7] = P.getY(k) - T[o + 1]; T[o + 8] = P.getZ(k) - T[o + 2];
    for (let e = 0; e < 3; e++) { const v = T[o + e], p = T[o + 3 + e], q = T[o + 6 + e]; low[e] = Math.min(low[e], v, v + p, v + q); high[e] = Math.max(high[e], v, v + p, v + q); }
  }
  const at = low.map((v) => v - 0.5), size = high.map((v, e) => Math.floor((v + 0.5 - at[e]) / CELL) + 1), [nx, ny] = size, many = nx * ny * size[2], start = new Uint32Array(many + 1); let list = null;
  // Twice through all of them: first to count, then to write down
  const lo = [0, 0, 0], hi = [0, 0, 0], through = (put) => {
    for (let t = 0; t < n; t++) {
      const o = t * 9; for (let e = 0; e < 3; e++) { const v = T[o + e], p = T[o + 3 + e], q = T[o + 6 + e]; lo[e] = Math.floor((v + Math.min(0, p, q) - 0.001 - at[e]) / CELL); hi[e] = Math.floor((v + Math.max(0, p, q) + 0.001 - at[e]) / CELL); }
      const x = T[o + 4] * T[o + 8] - T[o + 5] * T[o + 7], y = T[o + 5] * T[o + 6] - T[o + 3] * T[o + 8], z = T[o + 3] * T[o + 7] - T[o + 4] * T[o + 6], reach = (Math.abs(x) + Math.abs(y) + Math.abs(z)) * (CELL / 2 + 0.001); // cubes that its plane does not touch are left out
      for (let c = lo[2]; c <= hi[2]; c++) for (let b = lo[1]; b <= hi[1]; b++) for (let a = lo[0]; a <= hi[0]; a++) if (Math.abs(x * (at[0] + (a + 0.5) * CELL - T[o]) + y * (at[1] + (b + 0.5) * CELL - T[o + 1]) + z * (at[2] + (c + 0.5) * CELL - T[o + 2])) <= reach) put((c * ny + b) * nx + a, t);
    }
  };
  through((c) => start[c + 1]++); for (let c = 0; c < many; c++) start[c + 1] += start[c]; list = new Uint32Array(start[many]); const next = start.slice(); through((c, t) => { list[next[c]++] = t; });
  return { T, ids, at, size, start, list, seen: new Uint32Array(n), turn: 0 };
}
// Where a line from `o` along `d` first meets the skin, no further than `far`. `gone`: which pieces are no longer there
export function meets(skin, o, d, far, gone) {
  const { T, ids, at, size, start, list, seen } = skin, turn = ++skin.turn; let best = far, hit = -1;
  // From cube to cube along the line, until the next one lies beyond what has been met
  const c = o.map((v, e) => Math.floor((v - at[e]) / CELL)), step = d.map(Math.sign), each = d.map((v) => (v ? CELL / Math.abs(v) : Infinity)), next = d.map((v, e) => (v ? (at[e] + (c[e] + (v > 0 ? 1 : 0)) * CELL - o[e]) / v : Infinity));
  for (let here = 0; here <= best;) {
    if (c[0] >= 0 && c[1] >= 0 && c[2] >= 0 && c[0] < size[0] && c[1] < size[1] && c[2] < size[2]) {
      const k = (c[2] * size[1] + c[1]) * size[0] + c[0];
      for (let i = start[k]; i < start[k + 1]; i++) {
        const t = list[i]; if (seen[t] === turn) continue; seen[t] = turn; if ((gone >> ids[t]) & 1 && ids[t]) continue;
        const n = t * 9, ex = T[n + 3], ey = T[n + 4], ez = T[n + 5], fx = T[n + 6], fy = T[n + 7], fz = T[n + 8], px = d[1] * fz - d[2] * fy, py = d[2] * fx - d[0] * fz, pz = d[0] * fy - d[1] * fx, det = ex * px + ey * py + ez * pz; if (Math.abs(det) < 1e-7) continue;
        const x = o[0] - T[n], y = o[1] - T[n + 1], w = o[2] - T[n + 2], u = (x * px + y * py + w * pz) / det; if (u < 0 || u > 1) continue;
        const qx = y * ez - w * ey, qy = w * ex - x * ez, qz = x * ey - y * ex, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue;
        const r = (fx * qx + fy * qy + fz * qz) / det; if (r > 0.02 && (r < best || (r === best && t < hit))) { best = r; hit = t; }
      }
    }
    const e = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2; here = next[e]; next[e] += each[e]; c[e] += step[e];
  }
  if (hit < 0) return null; const h = hit * 9, n = new THREE.Vector3(T[h + 3], T[h + 4], T[h + 5]).cross(new THREE.Vector3(T[h + 6], T[h + 7], T[h + 8])).normalize(); if (n.x * d[0] + n.y * d[1] + n.z * d[2] > 0) n.negate();
  return { p: new THREE.Vector3(o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best), n, id: ids[hit] };
}
const chance = (seed) => { let a = Math.floor(seed) | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// Four kinds of hole on one sheet: a punched one, a ragged one, a graze and a long tear. Black inside, bare metal round it, soot further out
export function holeSheet() {
  const c = document.createElement('canvas'), S = 128; c.width = c.height = S * 2; const x = c.getContext('2d'), r = chance(7);
  for (let k = 0; k < 4; k++) {
    const X = (k % 2) * S + S / 2, Y = Math.floor(k / 2) * S + S / 2, flat = [1, 0.85, 0.42, 0.3][k], turn = r() * 3, R = [13, 17, 15, 26][k];
    x.save(); x.beginPath(); x.rect(X - S / 2, Y - S / 2, S, S); x.clip(); x.translate(X, Y); x.rotate(turn); x.scale(1, flat);
    const halo = x.createRadialGradient(0, 0, R * 0.7, 0, 0, 56); halo.addColorStop(0, 'rgba(16,14,13,.85)'); halo.addColorStop(0.3, 'rgba(22,19,17,.5)'); halo.addColorStop(1, 'rgba(26,22,20,0)'); x.fillStyle = halo; x.beginPath(); x.arc(0, 0, 58, 0, 7); x.fill();
    const blob = (rad, rough, fill) => { x.fillStyle = fill; x.beginPath(); for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283, q = rad * (1 + (r() - 0.5) * rough); x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); x.fill(); };
    for (let i = 0; i < 9; i++) { const a = r() * 6.283, l = R * (1.5 + r() * 1.3); x.strokeStyle = `rgba(150,146,140,${0.25 + r() * 0.4})`; x.lineWidth = 1 + r() * 2; x.beginPath(); x.moveTo(Math.cos(a) * R, Math.sin(a) * R); x.lineTo(Math.cos(a) * l, Math.sin(a) * l); x.stroke(); } // paint scraped off
    blob(R * 1.45, 0.35, 'rgb(92,58,40)'); blob(R * 1.28, 0.4, 'rgb(176,172,166)'); blob(R, 0.45, 'rgb(3,3,3)'); x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function createHoles(slabs) {
  const g = new THREE.BufferGeometry(), arr = (n) => new THREE.BufferAttribute(new Float32Array(MOST * 4 * n), n), pos = arr(3), nor = arr(3), uv = arr(2), col = arr(3), piece = arr(1), idx = []; col.array.fill(1);
  for (let i = 0; i < MOST; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  for (const [n, a] of [['position', pos], ['normal', nor], ['uv', uv], ['color', col], ['_piece', piece]]) g.setAttribute(n, a); g.setIndex(idx); g.setDrawRange(0, 0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 8, 0), 95);
  const known = new Map(), U = new THREE.Vector3(), V = new THREE.Vector3(); let mark = '';
  const mark1 = (o, d, r, size) => { const L = Math.hypot(...d) || 1, h = meets(slabs, o, d.map((v) => v / L), 34, 0); return h && { ...h, size: size * (0.75 + r() * 0.6), kind: Math.abs(h.n.dot(U.set(...d))) / L < 0.35 ? 2 + (r() < 0.4) : r() < 0.5 ? 0 : 1, turn: r() * 6.283 }; };
  // A round, two at a time out of the jet's cannon
  const round = ([x, y, z, a, p]) => { const r = chance(x * 731 + y * 1913 + z * 397 + a * 53), c = Math.cos(p), d = [Math.sin(a) * c, Math.sin(p), -Math.cos(a) * c], o = [x - d[0] * 3, y - d[1] * 3, z - d[2] * 3]; return [0, 1].map((k) => mark1(o.map((v) => v + (k ? (r() - 0.5) * 1.9 : 0)), d, r, 0.95)); };
  // Splinters thrown out by something that went off here
  const splinters = ([x, y, z, w, kind]) => {
    if (!kind) return []; const r = chance(x * 97 + y * 1301 + z * 659), out = Math.sign(x) || 1, o = [x + out * w * 1.4, y + w * 0.8, z], l = [];
    for (let i = kind === 1 ? 22 : 9; i > 0; i--) { const a = r() * 6.283, q = w * (0.75 + 1.7 * r() ** 1.4), to = [x - out * r() * 2, y + Math.sin(a) * q, z + Math.cos(a) * q]; l.push(mark1(o, to.map((v, k) => v - o[k]), r, kind === 1 ? 1.25 : 0.95)); } return l;
  };
  const find = (key, make, h) => { let l = known.get(key); if (!l) known.set(key, (l = make(h).filter(Boolean))); return l; };
  return { geo: g, show(q) {
    const now = `${q.bh?.length ?? 0}|${q.bh?.at(-1)}|${q.ht?.length ?? 0}|${q.ht?.at(-1)}`; if (now === mark) return; mark = now;
    const all = [...(q.ht ?? []).flatMap((h) => find('h' + h, splinters, h)), ...(q.bh ?? []).flatMap((h) => find('b' + h, round, h))].slice(-MOST);
    all.forEach((h, i) => {
      U.set(0, 1, 0); if (Math.abs(h.n.y) > 0.9) U.set(1, 0, 0); U.cross(h.n).normalize(); V.copy(h.n).cross(U); const c = Math.cos(h.turn) * h.size * 0.5, s = Math.sin(h.turn) * h.size * 0.5, u0 = (h.kind % 2) / 2, v0 = Math.floor(h.kind / 2) / 2;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => { const j = i * 4 + k, m = a * c - b * s, n = a * s + b * c; pos.setXYZ(j, h.p.x + h.n.x * 0.03 + U.x * m + V.x * n, h.p.y + h.n.y * 0.03 + U.y * m + V.y * n, h.p.z + h.n.z * 0.03 + U.z * m + V.z * n); nor.setXYZ(j, h.n.x, h.n.y, h.n.z); uv.setXY(j, u0 + (a + 1) / 4, 1 - v0 - (b + 1) / 4); piece.setX(j, h.id); });
    });
    for (const a of [pos, nor, uv, piece]) a.needsUpdate = true; g.setDrawRange(0, all.length * 6);
  }, dispose() { g.dispose(); } };
}
