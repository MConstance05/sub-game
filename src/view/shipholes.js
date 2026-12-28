// Holes left by cannon rounds and by splinters round a bigger hit. Each one is found by following the round to the plating it
// meets, so it sits flat on whatever is there. They are worked out from what the host says and nothing else: everybody sees the same.
import * as THREE from 'three';

const SLAB = 3, MOST = 240;
// The skin of the ship in slices along its length, for following a line through it quickly
export function skinOf(geo) {
  const P = geo.attributes.position, I = geo.index, piece = geo.attributes._piece, slabs = new Map(), at = (i) => [P.getX(i), P.getY(i), P.getZ(i)];
  for (let t = 0; t < I.count; t += 3) {
    const a = at(I.getX(t)), b = at(I.getX(t + 1)), c = at(I.getX(t + 2)), tri = { a, e: b.map((v, k) => v - a[k]), f: c.map((v, k) => v - a[k]), id: Math.round(piece?.getX(I.getX(t)) ?? 0) };
    for (let s = Math.floor(Math.min(a[2], b[2], c[2]) / SLAB); s <= Math.floor(Math.max(a[2], b[2], c[2]) / SLAB); s++) { let l = slabs.get(s); if (!l) slabs.set(s, (l = [])); l.push(tri); }
  }
  return slabs;
}
// Where a line from `o` along `d` first meets the skin, no further than `far`. `gone`: which pieces are no longer there
export function meets(slabs, o, d, far, gone) {
  let best = far, hit = null; const z = [o[2], o[2] + d[2] * far].sort((a, b) => a - b), done = new Set();
  for (let s = Math.floor(z[0] / SLAB); s <= Math.floor(z[1] / SLAB); s++) for (const t of slabs.get(s) ?? []) {
    if (done.has(t) || (gone >> t.id) & 1 && t.id) continue; done.add(t);
    const { a, e, f } = t, px = d[1] * f[2] - d[2] * f[1], py = d[2] * f[0] - d[0] * f[2], pz = d[0] * f[1] - d[1] * f[0], det = e[0] * px + e[1] * py + e[2] * pz; if (Math.abs(det) < 1e-7) continue;
    const x = o[0] - a[0], y = o[1] - a[1], w = o[2] - a[2], u = (x * px + y * py + w * pz) / det; if (u < 0 || u > 1) continue;
    const qx = y * e[2] - w * e[1], qy = w * e[0] - x * e[2], qz = x * e[1] - y * e[0], v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue;
    const r = (f[0] * qx + f[1] * qy + f[2] * qz) / det; if (r > 0.02 && r < best) { best = r; hit = t; }
  }
  if (!hit) return null; const n = new THREE.Vector3(...hit.e).cross(new THREE.Vector3(...hit.f)).normalize(); if (n.x * d[0] + n.y * d[1] + n.z * d[2] > 0) n.negate();
  return { p: new THREE.Vector3(o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best), n, id: hit.id };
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
