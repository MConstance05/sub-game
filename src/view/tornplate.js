// What a hole in a ship looks like up close: plating torn into strips and bent in or out along its very edge, the thickness of the steel, broken girders behind
// it and cables that hang down. The edge of a hole is worked out in the shader (shipdamage.js); the same sum is done here, so that every strip grows out of it.
import * as THREE from 'three';
import { meets } from './shipholes.js';

const fract = (v) => v - Math.floor(v), mix = (a, b, t) => a + (b - a) * t, smooth = (f) => f * f * (3 - 2 * f), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sh = (x, y, z) => { x = fract(x * 0.3183 + 0.1) * 17; y = fract(y * 0.3183 + 0.1) * 17; z = fract(z * 0.3183 + 0.1) * 17; return fract(x * y * z * (x + y + z)); };
function lumpy(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = smooth(x - i), b = smooth(y - j), c = smooth(z - k);
  return mix(mix(mix(sh(i, j, k), sh(i + 1, j, k), a), mix(sh(i, j + 1, k), sh(i + 1, j + 1, k), a), b), mix(mix(sh(i, j, k + 1), sh(i + 1, j, k + 1), a), mix(sh(i, j + 1, k + 1), sh(i + 1, j + 1, k + 1), a), b), c);
}
export { lumpy, sh };
export const edgeAt = (p) => 0.52 + 0.55 * (lumpy(p.x * 0.75, p.y * 0.75, p.z * 0.75) * 0.6 + lumpy(p.x * 2.1, p.y * 2.1, p.z * 2.1) * 0.4 - 0.35);
const chance = (seed) => { let a = Math.floor(seed) | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// at: the middle of the hole; w: how wide, as the shader has it. skin: the ship in slices (shipholes.js), or null; wide(z, y, side): half its width
export function tornPlate(at, w, kind, { skin = null, wide = null }) {
  const pos = [], col = [], r = chance(at[0] * 733 + at[1] * 1571 + at[2] * 389), up = (a, b) => a + (b - a) * r(), [X, Y, Z] = at, side = Math.sign(X) || 1, O = new THREE.Vector3(X, Y, Z);
  // Which way the plating faces: a deck or a side, whichever is nearest
  const down = skin && kind ? meets(skin, [X, Y + w * 0.9, Z], [0, -1, 0], w * 1.8, 0) : null, flank = skin && kind ? meets(skin, [X + side * w * 1.2, Y, Z], [-side, 0, 0], w * 2.4, 0) : null; let deck = false;
  if (kind) { if (!down && !flank) return null; deck = !!down && down.n.y > 0.7 && (!flank || down.p.distanceTo(O) <= flank.p.distanceTo(O) + 0.3 || Math.abs(flank.n.x) < 0.4); if (!deck && (!flank || Math.abs(flank.n.x) < 0.4)) return null; }
  const N = deck ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(side, 0, 0), U = deck ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1), V = deck ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), su = w / (deck ? 0.55 : 0.85), sv = w / (deck ? 0.85 : 1);
  const skinAt = (p) => { // moves a place onto the plating
    if (skin) { const h = meets(skin, [p.x + N.x * 2.5, p.y + N.y * 2.5, p.z], [-N.x, -N.y, 0], 5, 0); if (!h || (deck ? h.n.y : h.n.x * side) < 0.3) return false; p.copy(h.p); return true; }
    if (wide) { p.x = side * wide(p.z, p.y, side); return Math.abs(p.x) > 0.5; } return true;
  };
  const place = (d, a) => new THREE.Vector3(deck ? X : deck ? X : (skin ? (flank?.p.x ?? X) : X), deck ? down.p.y : Y, Z).addScaledVector(U, Math.cos(a) * d * su).addScaledVector(V, Math.sin(a) * d * sv), far = (p) => Math.hypot((p.x - X) * 0.55, p.y - Y, (p.z - Z) * 0.85) / w;
  const vert = (p, c, k = 1) => { pos.push(p.x, p.y, p.z); col.push(c[0] * k, c[1] * k, c[2] * k); }, quad = (a, b, c, d, ca, cb = ca) => { vert(a, ca); vert(b, ca); vert(c, cb); vert(b, ca); vert(d, cb); vert(c, cb); };
  const SOOT = [0.030, 0.027, 0.025], STEEL = [0.085, 0.082, 0.079], BARE = [0.21, 0.202, 0.193], RUST = [0.078, 0.047, 0.032], n = clamp(Math.round(w * 9), 26, 64), rim = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + r() * 0.5) / n) * 6.2832; let q = null; for (let d = 1.08; d > 0.24; d -= 0.02) { const p = place(d, a); if (skin && Math.abs(d * 50 - Math.round(d * 50)) < 1e-6 && Math.round(d * 50) % 4 === 0 && !skinAt(p)) continue; if (far(p) < edgeAt(p)) { q = p; break; } }
    rim.push(q && skinAt(q) ? { p: q, a, in: new THREE.Vector3().addScaledVector(U, -Math.cos(a)).addScaledVector(V, -Math.sin(a)) } : null);
  }
  const get = (i) => rim[((i % n) + n) % n], next = (i) => { const a = get(i), b = get(i + 1); return a && b && a.p.distanceTo(b.p) < w * 0.75 ? [a, b] : null; };
  // How thick the plating is, all the way round: torn bright, and soot under it
  for (let i = 0; i < n; i++) { const e = next(i); if (!e) continue; const t = deck ? 0.16 : 0.10, a = e[0].p.clone().addScaledVector(N, 0.02), b = e[1].p.clone().addScaledVector(N, 0.02); quad(a, b, a.clone().addScaledVector(N, -t).addScaledVector(e[0].in, 0.05), b.clone().addScaledVector(N, -t).addScaledVector(e[1].in, 0.05), r() < 0.5 ? BARE : STEEL, SOOT); }
  // Strips of it, no two alike: most of them bent the way the blast went, some back out
  for (let i = 0; i < n;) {
    const many = 1 + Math.floor(r() * 4), gap = r() < 0.18 ? 1 : 0; if (r() < 0.14) { i += many; continue; } const root = []; for (let k = 0; k <= many; k++) { const e = get(i + k); if (e) root.push(e); } i += many + gap; if (root.length < 2 || root.some((e, k) => k && e.p.distanceTo(root[k - 1].p) > w * 0.6)) continue;
    const width = root[0].p.distanceTo(root.at(-1).p), out = r() < (deck ? 0.42 : 0.5) ? 1 : -1, len = clamp(width * up(0.4, 1.25), 0.25, w * up(0.18, 0.4)), bend = out > 0 ? up(0.9, 2.5) : up(0.7, 1.7), first = out > 0 ? up(0.05, 0.4) : up(0.1, 0.5), rows = 5, lean = up(-0.35, 0.35), rust = r() < 0.3, tint = up(0.1, 0.6), away = root[Math.floor(root.length / 2)].in; let was = root.map((e) => e.p.clone().addScaledVector(N, 0.015)); const x = root.map(() => 0), y = root.map(() => 0), full = root.map(() => up(0.55, 1.15));
    for (let j = 1; j <= rows; j++) {
      const s = j / rows, th = first + bend * s, now = root.map((e, k) => {
        x[k] += (Math.cos(th) * len * full[k]) / rows; y[k] += (Math.sin(th) * len * full[k]) / rows; const c = (k / (root.length - 1) - 0.5) * width, narrow = 1 - 0.55 * s * s; const along = root.at(-1).p.clone().sub(root[0].p).normalize();
        return e.p.clone().addScaledVector(away, x[k]).addScaledVector(N, out * y[k] + 0.015 + up(-0.05, 0.05) * len).addScaledVector(along, -c * (1 - narrow) + lean * len * s * s + up(-0.04, 0.04) * width);
      });
      const shade = (q) => (rust ? RUST : STEEL).map((v, k) => mix(SOOT[k], v, clamp(tint + q * 0.35, 0, 1))), a = shade((j - 1) / rows), b = j === rows ? BARE.map((v) => v * 0.75) : shade(s);
      for (let k = 0; k + 1 < root.length; k++) quad(was[k], was[k + 1], now[k], now[k + 1], a, b); was = now;
    }
  }
  // The girders behind it: those that crossed the hole are broken off, and what is left of them hangs or stands out
  const across = deck ? U : V, along = deck ? V : U, sa = deck ? su : sv, sl = deck ? sv : su, mid = deck ? Z : Z, step = deck ? 2.4 : 2.1, back = deck ? 0.18 : 0.12;
  for (let g = Math.ceil((mid - 0.8 * sl) / step) * step; g < mid + 0.8 * sl; g += step) for (const e of [-1, 1]) {
    if (r() < 0.12) continue; const v = (g - mid) / sl; let d = null; for (let q = 1.02; q > 0.02; q -= 0.02) { const p = place(0, 0).addScaledVector(along, v * sl).addScaledVector(across, e * q * sa); if (Math.hypot(q, v) < edgeAt(p)) { d = q; break; } } if (d === null || d < 0.12) continue;
    const from = place(0, 0).addScaledVector(along, v * sl).addScaledVector(across, e * (d * sa + 0.5)); if (!skinAt(from)) continue; const l = Math.min(d * sa * up(0.18, 0.85), 4.2) + 0.5, sag = (deck ? 1 : 0.25) * up(0.05, 0.75) * l, twist = up(-0.5, 0.5) * l, h = up(0.35, 0.5), b = 0.13, web = [], tone = r() < 0.4 ? RUST : STEEL;
    for (let k = 0; k <= 5; k++) { const s = k / 5, p = from.clone().addScaledVector(across, -e * l * (s - 0.1 * s * s)).addScaledVector(N, -back - (deck ? sag * s * s : -sag * s * s * (r() < 0.99 ? -1 : 1))).addScaledVector(along, twist * s * s * 0.5); web.push([p, p.clone().addScaledVector(N, -h * (1 - 0.35 * s * s) * up(0.85, 1.05))]); }
    for (let k = 0; k < 5; k++) { const c = tone.map((q, i) => mix(SOOT[i], q, 0.35 + 0.12 * k)), [t0, b0] = web[k], [t1, b1] = web[k + 1], f = (p, s) => p.clone().addScaledVector(along, s * b); quad(t0, t1, b0, b1, c); quad(f(t0, -1), f(t1, -1), f(t0, 1), f(t1, 1), c); quad(f(b0, -1), f(b1, -1), f(b0, 1), f(b1, 1), c); }
    quad(web[5][0], web[5][1], web[5][0].clone().addScaledVector(across, -e * up(0.05, 0.4)), web[5][1].clone().addScaledVector(across, -e * up(0, 0.25)), BARE);
  }
  // Pipes and cables, torn off, that hang down into it
  for (let i = Math.round(w * 1.6); i > 0; i--) {
    const e = get(Math.floor(r() * n)); if (!e || (!deck && e.in.y > -0.2)) continue; const l = up(0.5, 0.42 * w), fat = r() < 0.3 ? 0.07 : 0.028, c = r() < 0.25 ? [0.10, 0.075, 0.03] : SOOT, s = new THREE.Vector3().copy(U).multiplyScalar(fat), s2 = new THREE.Vector3().copy(deck ? V : N).multiplyScalar(fat); let p = e.p.clone().addScaledVector(N, -0.25), dx = e.in.clone().multiplyScalar(up(0.1, 0.5)); if (!deck) dx.y = 0;
    for (let k = 0; k < 4; k++) { const q = p.clone().addScaledVector(dx, l / 4 * (1 - k * 0.3)); q.y -= l / 4; q.addScaledVector(U, up(-0.06, 0.06)); quad(p.clone().sub(s), p.clone().add(s), q.clone().sub(s), q.clone().add(s), c); quad(p.clone().sub(s2), p.clone().add(s2), q.clone().sub(s2), q.clone().add(s2), c); p = q; }
  }
  if (!pos.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); g.userData.rim = rim.filter(Boolean).map((e) => ({ p: e.p, n: N, w })); return g;
}
