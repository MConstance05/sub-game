// What a jet looks like after it has been shot at: which wounds it has, where they are, and what is seen in them.
// The snapshot says how much each region has taken and from what (`sc`, see jetparts.js). From that and the number of the jet every player works out the same
// wounds, and as the harm grows more are added while the old ones stay. Rounds leave rows of small holes, fragments a field of pits and slots, and another aircraft
// long scrapes and gashes. All of them end in torn holes with the ribs showing, panels that are gone and edges that are chewed off.
import * as THREE from 'three';

const MOST = 96, WIDE = 128, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const HOLE = 0, BURST = 1, PEPPER = 2, SCRAPE = 3; // kinds of wounds
const BOTH = 0, TOP = 1, BELOW = 2, FIN = 3, FLANK = 4; // which skin it is in: right through a wing, the upper or the lower side of the body, right through a fin, the side of the body
const chance = (seed) => { let a = Math.floor(seed) | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ---- the shape of the jet, in slices of six centimetres -----------------------------------------
const G = 0.06, X0 = -7.2, Z0 = -9.9, NX = 240, NZ = 322, Y0 = -1.2, NY = 68;
let shape = null;
export function measure(model) {
  const grid = (n) => new Float32Array(n).fill(NaN); shape = { top: grid(NX * NZ), low: grid(NX * NZ), out: grid(NY * NZ), in_: grid(NY * NZ), flank: grid(NY * NZ) };
  const lay = (a, b, c, u, v, w, nu, u0, lists) => { // marks the slices that one triangle covers. u: across, v: along the jet, w: the height that is kept
    const lu = Math.max(0, Math.floor((Math.min(a[u], b[u], c[u]) - u0) / G)), hu = Math.min(nu - 1, Math.ceil((Math.max(a[u], b[u], c[u]) - u0) / G)), lv = Math.max(0, Math.floor((Math.min(a[v], b[v], c[v]) - Z0) / G)), hv = Math.min(NZ - 1, Math.ceil((Math.max(a[v], b[v], c[v]) - Z0) / G));
    const D = (b[v] - c[v]) * (a[u] - c[u]) + (c[u] - b[u]) * (a[v] - c[v]); if (Math.abs(D) < 1e-9) return;
    for (let j = lv; j <= hv; j++) for (let i = lu; i <= hu; i++) { const U = u0 + i * G, V = Z0 + j * G, k = ((b[v] - c[v]) * (U - c[u]) + (c[u] - b[u]) * (V - c[v])) / D, l = ((c[v] - a[v]) * (U - c[u]) + (a[u] - c[u]) * (V - c[v])) / D; if (k < -0.02 || l < -0.02 || k + l > 1.02) continue;
      const h = a[w] * k + b[w] * l + c[w] * (1 - k - l), n = j * nu + i; for (const [list, up] of lists) if (!(up ? list[n] >= h : list[n] <= h)) list[n] = h; }
  };
  model.traverse((o) => { if (!o.isMesh || o.material.name !== 'skin' || /^(door|side)/.test(o.name) || /^(door|side)/.test(o.parent?.name ?? '')) return; const p = o.geometry.attributes.aIn, x = o.geometry.index, n = x ? x.count : p.count;
    for (let i = 0; i < n; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => { const v = x ? x.getX(i + k) : i + k; return [p.getX(v), p.getY(v), p.getZ(v)]; }), y = Math.max(a[1], b[1], c[1]), z = Math.min(a[2], b[2], c[2]);
      if (y > 0.8 && z > 4.2) { if (Math.min(a[0], b[0], c[0]) > 0) lay(a, b, c, 1, 2, 0, NY, Y0, [[shape.out, true], [shape.in_, false]]); continue; } lay(a, b, c, 0, 2, 1, NX, X0, [[shape.top, true], [shape.low, false]]); if (Math.min(a[0], b[0], c[0]) > 0 && Math.max(a[0], b[0], c[0]) < 2.1) lay(a, b, c, 1, 2, 0, NY, Y0, [[shape.flank, true]]); }
  });
}
const read = (list, u, z, side) => { const nu = side ? NY : NX, i = Math.round((u - (side ? Y0 : X0)) / G), j = Math.round((z - Z0) / G); return i < 0 || j < 0 || i >= nu || j >= NZ ? NaN : list[j * nu + i]; };
const top = (x, z) => read(shape.top, x, z), low = (x, z) => read(shape.low, x, z);

// ---- which wounds -------------------------------------------------------------------------------
const AREAS = 4, KINDS = 3, STEP = 4; // left wing, right wing, body, tail; guns, fragments, other aircraft; per cent of its health for each step
// What each further step of harm adds. t: a torn hole, p: a panel that is gone, e: an edge bitten off, b: a row of holes, f: fragments, s: a scrape, g: a gash. The number is its size
const GROWS = [
  [['b1.2', 't.16'], ['t.34', 'b1.2'], ['p.66', 'b1'], ['e.8', 'b1.2'], ['t.65', 'b1'], ['p.85', 't.3'], ['e.95', 'b1.2'], ['t.8', 'b1'], ['p.7', 'e.6']],
  [['f1.4', 't.22'], ['t.42', 'f1.7'], ['p.66', 'g.5'], ['e.8', 'f1.2'], ['p.85', 'f2'], ['t.8', 'g.6'], ['e1', 'f1.5'], ['t.6', 'p.6'], ['f2', 'e.7']],
  [['s1.4', 's.9'], ['g.75', 's1.6'], ['e.8', 's1'], ['p.7', 'g.5'], ['s2', 't.6'], ['e.95', 'g.8'], ['p.8', 's1.6'], ['t.7', 'e.7'], ['g.9', 's1']],
];
const RIM = { // how far out the edge of a hole is, all the way round, out of 1
  torn: (r) => { const n = 13 + Math.floor(r() * 9), p1 = r() * 6.28, p2 = r() * 6.28, p3 = r() * 6.28, k = [], at = []; for (let i = 0; i < n; i++) { at.push((i + 0.75 * (r() - 0.5)) / n); k.push(0.70 + 0.14 * Math.sin((i / n) * 6.2832 + p1) + 0.09 * Math.sin((i / n) * 12.566 + p2) + 0.05 * Math.sin((i / n) * 25.13 + p3) + (r() < 0.22 ? -0.26 * r() : 0.10 * (r() - 0.5))); } // no two tears are alike: here a tooth, there a long smooth rip
    return (a) => { a = ((a % 1) + 1) % 1; let i = n - 1; while (i >= 0 && at[i] > a) i--; const lo = i < 0 ? at[n - 1] - 1 : at[i], hi = i === n - 1 ? at[0] + 1 : at[i + 1], u = k[(i + n) % n]; return Math.min(1, u + (k[(i + 1) % n] - u) * ((a - lo) / Math.max(1e-4, hi - lo))); }; },
  panel: (r) => { const from = r(), wide = 0.10 + 0.16 * r(), bent = 0.55 + 0.3 * r(), rag = RIM.torn(r); return (a) => { const c = Math.abs(Math.cos(a * 6.2832)), s = Math.abs(Math.sin(a * 6.2832)), box = Math.min(1 / Math.max(c, 1e-3), 1 / Math.max(s, 1e-3)) / 1.4142, d = Math.abs(((a - from + 1.5) % 1) - 0.5); return box * (d < wide ? bent + 0.35 * (rag(a) - 0.5) + (1 - bent) * (d / wide) ** 3 : 0.97 + 0.03 * rag(a * 3 % 1)); }; },
};
function place(area, letter, r) { // somewhere in that region: [x, y, z, which skin]
  for (let n = 0; n < 30; n++) {
    if (area < 2) { const s = area ? 1 : -1, x = 2.35 + 3.7 * r() ** 1.25, lead = (x - 2.1) * 0.87 - 0.95, trail = 6.2 - 0.28 * (x - 2.1); let z;
      if (letter === 'e') { const back = r() < 0.62, at = back ? trail : lead; z = NaN; for (let k = -1.2; k < 1.2; k += 0.06) { const q = at + (back ? -k : k); if (top(s * x, q) === top(s * x, q)) { z = q; break; } } if (z !== z) continue; } else z = lead + 0.7 + (Math.min(trail, 5.0) - lead - 1.0) * r();
      const y = top(s * x, z); if (y === y) return [s * x, (y + (low(s * x, z) || y)) / 2, z, BOTH]; continue; }
    if (area === 2) { if (letter === 'e') letter = 't'; const where = r(); if (where < 0.70) { const x = (r() * 2 - 1) * 1.35, z = -2.6 + 8 * r(), y = top(x, z); if (y === y && y > 0.1) return [x, y, z, TOP]; } else if (where < 0.87) { const z = -7.6 + 7 * r(), y = -0.25 + 0.55 * r(), x = read(shape.flank, y, z, 1); if (x === x) return [r() < 0.5 ? x : -x, y, z, FLANK]; } else { const x = (r() * 2 - 1) * 1.2, z = -6 + 11 * r(), y = low(x, z); if (y === y) return [x, y, z, BELOW]; } continue; }
    const s = r() < 0.5 ? -1 : 1;
    if (r() < 0.5) { let z = 5.6 + 2.6 * r(), y = letter === 'e' ? 1.2 + 1.1 * r() : 0.95 + 1.2 * r(); if (letter === 'e') { const back = r() < 0.6; let at = NaN; for (let k = 0; k < 4.4; k += 0.06) { const q = back ? 8.8 - k : 4.4 + k; if (read(shape.out, y, q, 1) > 0) { at = q; break; } } z = at; } const o = read(shape.out, y, z, 1), i = read(shape.in_, y, z, 1); if (o === o && i === i) return [(s * (o + i)) / 2, y, z, FIN]; }
    else { const x = s * (2.5 + 1.7 * r()); let z = 6.9 + 1.8 * r(); if (letter === 'e') { let at = NaN; for (let k = 0; k < 4; k += 0.06) if (top(x, 9.6 - k) === top(x, 9.6 - k)) { at = 9.6 - k; break; } z = at; } const y = top(x, z); if (y === y) return [x, (y + (low(x, z) || y)) / 2, z, BOTH]; }
  }
  return null;
}
// What a jet that is nearly lost has lost besides, so that its outline shows it: a corner of a wing, of a tailplane, the top of a fin. Which come first differs from jet to jet
const LOSSES = [[0, -1, 1.25], [1, 1, 1.25], [3, -1, 1.05], [3, 1, 1.05], [4, -1, 0.95], [4, 1, 0.95]]; // where, which side, how large
function tip(area, s, q) {
  if (area < 2 || area === 3) { const x = s * (area < 2 ? 5.0 + 0.7 * q : 3.7 + 0.5 * q); for (let z = 9.6; z > 0; z -= 0.06) { const y = top(x, z); if (y === y) return [x, (y + (low(x, z) || y)) / 2, z - 0.15, BOTH]; } return null; }
  for (let y = 2.9; y > 1; y -= 0.06) { let a = NaN, b = NaN; for (let z = 4; z < 9.5; z += 0.06) if (read(shape.out, y, z, 1) > 0) { a = a === a ? a : z; b = z; } if (a === a) { const z = a + (b - a) * (0.55 + 0.6 * q), v = Math.min(b, z), o = read(shape.out, y, v, 1), i = read(shape.in_, y, v, 1); return [(s * (o + i)) / 2, y - 0.1, z, FIN]; } } return null;
}
// A jet that is nearly lost looks it all over: what flew about when it was hit has reached every part of it
export function spread(sc, id) { const all = worn(sc), least = all > 0.87 ? 4 : all > 0.77 ? 3 : all > 0.62 ? 2 : all > 0.42 ? 1 : 0, d = Array.from({ length: 12 }, (_, i) => +sc[i] || 0), k = id % 2; for (let a = 0; a < 4; a++) d[a + k * 4] = Math.max(d[a + k * 4], least); return d.join('') + (sc[15] ?? 0); }
// sc: twelve digits, the steps of harm in each region from guns, then from fragments, then from other aircraft. id: the number of the jet
export function wounds(sc, id = 1) {
  const list = [], near = new Map(), left = +(sc.length === 13 ? sc[12] : 0); let least = 9;
  for (let n = 0; n < AREAS * KINDS; n++) least = Math.max(least, +sc[n] || 0);
  LOSSES.map((l, i) => [l, chance(id * 331 + i * 17)()]).sort((a, b) => a[1] - b[1]).slice(0, left >= 9 ? 5 : left >= 8 ? 3 : left >= 7 ? 1 : 0).forEach(([[area, s, size], q]) => { const at = tip(area, s, q); if (!at) return; const r = chance(id * 57 + area * 5 + s + q * 1e5); list.push({ x: at[0], y: at[1], z: at[2], face: at[3], type: HOLE, letter: 'e', w: size * (0.85 + 0.35 * r()), aspect: 0.75 + 0.25 * r(), turn: (r() - 0.5) * 0.9, seed: r(), soot: 0.7 + 0.3 * r(), area: Math.min(3, area), kind: 1, rim: RIM.torn(r) }); });
  for (let level = 0; level < least; level++) for (let n = 0; n < AREAS * KINDS; n++) { // the first ones of every region come first, should there be too many
    if (level >= (+sc[n] || 0)) continue; const area = n % AREAS, kind = Math.floor(n / AREAS), big = near.get(n) ?? near.set(n, []).get(n); // it only keeps clear of what came before it from the same cause, so that nothing moves when more is added
    for (const [k, what] of GROWS[kind][level % 9].entries()) { if (list.length >= MOST) return list; const r = chance(id * 7919 + n * 613 + level * 97 + k * 31 + 5), letter = what[0], size = +what.slice(1) * (0.82 + 0.36 * r()) * (area > 2 ? 0.8 : area > 1 ? 0.92 : 1); let at = null;
      const wide = 'tpeg'.includes(letter); for (let t = 0; t < 8; t++) { at = place(area, letter, r); if (!at || !wide || !big.some((b) => Math.hypot(b[0] - at[0], b[1] - at[1], b[2] - at[2]) < (b[3] + size) * 0.85)) break; } if (!at) continue; if (wide) big.push([at[0], at[1], at[2], size]);
      const w = { x: at[0], y: at[1], z: at[2], face: at[3], type: { b: BURST, f: PEPPER, s: SCRAPE }[letter] ?? HOLE, letter, w: size, aspect: 1, turn: r() * 6.2832, seed: r(), soot: 0.55 + 0.45 * r(), area, kind };
      if (letter === 'p') { w.turn = (r() - 0.5) * 0.12 + (r() < 0.5 ? 0 : 1.5708); w.aspect = 0.5 + 0.4 * r(); w.w *= 1.3; w.soot *= 0.6; } if (letter === 'g') { w.aspect = 0.20 + 0.16 * r(); w.turn = kind === 2 ? 1.5708 + (r() - 0.5) * 0.9 : (r() < 0.6 ? 0 : 1.5708) + (r() - 0.5) * 0.3; }
      if (letter === 's') { w.aspect = 0.14 + 0.14 * r(); w.turn = 1.5708 + (r() - 0.5) * 0.7; w.soot *= 0.4; } if (letter === 't') w.aspect = 0.65 + 0.35 * r(); if (letter === 'e') { w.aspect = 0.7 + 0.3 * r(); w.turn = (r() - 0.5) * 0.6; } if (letter === 'b') w.turn = (r() - 0.5) * 1.6 + 0.7;
      if (w.type === HOLE) w.rim = RIM[letter === 'p' ? 'panel' : 'torn'](r); list.push(w); }
  }
  return list;
}
export function woundData() {
  const at = new THREE.DataTexture(new Float32Array(MOST * 3 * 4), 3, MOST, THREE.RGBAFormat, THREE.FloatType), rim = new THREE.DataTexture(new Uint8Array(WIDE * MOST), WIDE, MOST, THREE.RedFormat); rim.wrapS = THREE.RepeatWrapping; rim.minFilter = rim.magFilter = THREE.LinearFilter; rim.unpackAlignment = 1; at.needsUpdate = rim.needsUpdate = true;
  return { at, rim, fill(list) { list.forEach((w, i) => { const far = w.type === HOLE ? Math.min(6, w.w * 1.2 + w.w * 11 * w.soot) : w.w + 0.5; at.image.data.set([w.x, w.y, w.z, far * far, w.type, w.face, w.turn, w.seed, w.w, w.aspect, w.soot, w.letter === 'p' ? 0 : 1], i * 12); if (w.rim) for (let k = 0; k < WIDE; k++) rim.image.data[i * WIDE + k] = 255 * clamp(w.rim(k / WIDE), 0, 1); }); at.needsUpdate = rim.needsUpdate = true; }, dispose() { at.dispose(); rim.dispose(); } };
}

// ---- how they are drawn on the skin -------------------------------------------------------------
// hurt() changes the colour, and leaves in gTilt how the metal is bent there (in the jet's own directions), in gBare how bare it is, in gSoot how sooty and in gIn whether one looks inside
export const WOUNDS = `uniform highp sampler2D uWounds; uniform sampler2D uRims; uniform int uWoundN; uniform float uWorn;
  vec3 gTilt = vec3(0.0); float gBare = 0.0, gSoot = 0.0, gIn = 0.0, gNear = 1.0; // gNear: fine lines fade out where they are thinner than a pixel
  float h1(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p) { return texture(uNoise, p).r; }
  // What is seen through a hole: the edges of ribs and spars right under the skin, their walls, and the far side. rr: how far out in the hole, 0 to 1. False if one looks right through
  bool within(out vec3 c, vec3 rd, int face, float rr, vec4 A, vec4 C, float ca, float sa, float seed) {
    bool side = face >= 3; vec3 p = side ? vIn.yxz : vIn, d = side ? rd.yxz : rd; float body = face == 0 || face == 3 ? 0.0 : 1.0, T = face == 0 ? clamp(2.0 * abs(vIn.y - A.y), 0.05, 0.34) : face == 3 ? 0.10 : 0.34;
    vec2 S = body > 0.5 ? vec2(0.36, 0.42) : vec2(0.40, 0.50), k = (p.xz + (n3(p * 0.5 + seed + 0.6) - 0.5) * 0.16) / S, near = abs(fract(k + 0.5) - 0.5) * S; float n = n3(p * vec3(1.3, 0.7, 1.3) + seed), fine = n3(p * 4.1 + seed), whole = body < 0.5 && C.w > 0.5 ? step(0.62 + (n - 0.5) * 0.7, rr) : step(rr + (n - 0.5) * 1.5, 0.62 + 0.5 * step(0.5, fine)); // some of them are broken off in the middle
    vec3 primer = mix(vec3(0.125, 0.135, 0.075), vec3(0.105, 0.080, 0.052), smoothstep(0.35, 0.70, n3(p * 0.9 + seed + 0.3))) * (0.8 + 0.4 * fine); float soot = smoothstep(0.32, 0.60, n + 0.12 * rr), down = max(abs(d.y), 0.06), wide = 0.030; primer = mix(primer, vec3(0.018), soot * 0.75);
    if (whole > 0.5 && min(near.x, near.y) < wide) { float edge = min(near.x, near.y) / wide, bolt = length(vec2(fract((near.x < near.y ? p.z : p.x) * 14.0) - 0.5, (edge - 0.45) * 0.42)); c = primer * (0.95 + 0.6 * gNear * smoothstep(0.75, 1.0, edge)) * (1.0 - 0.7 * gNear * smoothstep(0.17, 0.12, bolt)); return true; }
    vec2 t2 = ((floor(k) + step(vec2(0.0), d.xz)) * S - k * S) / (abs(d.xz) + 1e-4) * sign(d.xz); float t = min(t2.x, t2.y), end = T / down;
    if (whole > 0.5 && t < end) { float deep = t * down / T; c = primer * mix(0.50, 0.07, sqrt(deep)); return true; }
    vec2 e = (p + d * end).xz - (side ? A.yz : A.xz), q = vec2(ca * e.x + sa * e.y, -sa * e.x + ca * e.y); q.y /= C.y;
    if (body < 0.5) { float R = C.x * texture(uRims, vec2(atan(q.y, q.x) / 6.28318 + 1.0, A.w)).r; if (length(q) < R * 0.86) return false; c = primer * 0.07; return true; }
    float pipe = sin((p.x + d.x * end) * 34.0 + 3.0 * n3(vec3(p.x, seed, p.z * 0.1))), row = smoothstep(0.1, 0.9, pipe); c = mix(vec3(0.010), mix(vec3(0.075, 0.066, 0.055), vec3(0.055, 0.058, 0.030), step(0.5, fract(p.x * 5.4))), row * 0.8) * (0.25 + 0.7 * fine); return true;
  }
  bool wounds(inout vec3 c, inout float soot, inout float bare, float n, float f) {
    vec3 cam = (uJet * vec4(cameraPosition, 1.0)).xyz, rd = normalize(vIn - cam), nj = normalize(cross(dFdx(vIn), dFdy(vIn))); if (dot(nj, rd) > 0.0) nj = -nj; bool inside = !gl_FrontFacing; if (inside) nj = -nj; float chip = 0.0, brown = 0.0, pep = 0.0, streak = n3(vec3(vIn.x * 2.3, vIn.y * 1.1 + 0.4, vIn.z * 0.17)), px = max(length(fwidth(vIn)) * 0.7, 0.0015); gNear = smoothstep(0.030, 0.008, px); vec2 at = vec2(0.0);
    for (int i = 0; i < ${MOST}; i++) { if (i >= uWoundN) break; vec4 A = texelFetch(uWounds, ivec2(0, i), 0); vec3 q = vIn - A.xyz; if (dot(q, q) > A.w) continue; vec4 B = texelFetch(uWounds, ivec2(1, i), 0), C = texelFetch(uWounds, ivec2(2, i), 0); int face = int(B.y + 0.5), type = int(B.x + 0.5); bool side = face >= 3;
      if (side ? abs(q.x) > 0.75 || (face == 3 && vIn.y < 0.62) || (face == 4 && abs(nj.x) < 0.25) : abs(q.y) > (face == 0 ? 0.32 : 0.75) || (face == 0 && abs(vIn.x) < 1.95) || (face == 1 && nj.y < 0.2) || (face == 2 && nj.y > -0.2)) continue;
      A.w = (float(i) + 0.5) / ${MOST}.0; vec2 e = side ? q.yz : q.xz; float ca = cos(B.z), sa = sin(B.z); vec2 p = vec2(ca * e.x + sa * e.y, -sa * e.x + ca * e.y); vec3 way = side ? vec3(0.0, e / max(length(e), 1e-3)) : vec3(e.x, 0.0, e.y) / max(length(e), 1e-3);
      if (type == ${HOLE}) { vec2 s = vec2(p.x, p.y / C.y); float l = length(s), R = C.x * texture(uRims, vec2(atan(s.y, s.x) / 6.28318 + 1.0, A.w)).r, m = (l - R) * mix(C.y, 1.0, abs(p.x) / max(length(p), 1e-3)) + (f - 0.5) * 0.045 + (n3(vIn * 1.9 + B.w) - 0.5) * 0.22 * min(1.0, C.x * 1.4);
        if (m < 0.0) { if (inside) { if (m < -0.03 || face == 0) discard; continue; } if (m > -0.007 - px * 0.5) { c = mix(vec3(0.030), vec3(0.11, 0.105, 0.095) * (0.1 + 1.6 * f * n), gNear); gBare = 0.15 * gNear; return true; } vec3 k; if (!within(k, rd, face, l / max(R, 1e-3), A, C, ca, sa, B.w)) discard; c = k * smoothstep(-0.01, -0.06, m) + k * 0.35; gIn = 1.0; return true; }
        float lip = smoothstep(0.075, 0.0, m); gTilt += way * lip * (0.55 + 0.9 * (f - 0.5)); float flake = smoothstep(0.48, 0.60, n3(vIn * 1.35 + B.w)); bare = max(bare, 0.5 * gNear * flake * smoothstep(0.030, 0.008, m + (f - 0.5) * 0.06)); chip = max(chip, (0.3 + 0.7 * gNear) * flake * smoothstep(0.10, 0.03, m + (f - 0.4) * 0.42)); brown = max(brown, smoothstep(0.55 * C.x + 0.1, 0.0, m) * 0.7);
        soot = max(soot, C.z * smoothstep(C.x * 1.7 + 0.12, 0.0, m + (n - 0.5) * C.x * 1.2) * (0.45 + 0.9 * f)); if (e.y > 0.0) { float w = C.x * C.y; soot = max(soot, C.z * exp(-abs(e.x) / (w * 0.75 + 0.13 * e.y)) * exp(-e.y / (C.x * 5.0)) * smoothstep(0.0, C.x * 0.6, e.y) * clamp(3.4 * streak - 0.75, 0.0, 1.0)); }
        if (B.w > 0.45 && e.y > 0.0) { float line = smoothstep(0.62, 0.72, n3(vec3(vIn.x * 3.1 + B.w, vIn.y * 2.0, vIn.z * 0.045))); brown = max(brown, line * smoothstep(C.x * 0.9, C.x * 0.3, abs(e.x)) * exp(-e.y / (C.x * 6.0)) * 1.2); } }
      else if (type == ${BURST}) { float gap = 0.19, k = floor(p.x / gap), a = h1(vec3(k, B.w * 91.0, 3.0)), b = h1(vec3(k, B.w * 57.0, 9.0)); if (abs((k + 0.5) * gap) > C.x || a < 0.24 || abs(side ? nj.x : nj.y) < 0.55) continue; vec2 o = p - vec2((k + 0.32 + 0.36 * a) * gap, (b - 0.5) * 0.17); float r = 0.016 + 0.034 * a * a * a, l = length(o), m = l - r * (0.8 + 0.5 * f) * (1.0 + 0.9 * (n3(vec3(o * 9.0, a)) - 0.5) + 0.25 * b * o.x / max(l, 1e-3)); if (l > 0.09) { if (m < 0.4) soot = max(soot, smoothstep(0.22, 0.05, m) * 0.28 * n); continue; }
        if (inside) continue; gTilt += (side ? vec3(0.0, o / l) : vec3(o.x, 0.0, o.y) / l) * smoothstep(0.035, 0.0, m) * 0.8; float dark = smoothstep(px, -px, m); bare = max(bare, gNear * smoothstep(0.016 + px, 0.006, m) * 0.8); chip = max(chip, (0.4 + 0.6 * gNear) * step(0.62, b) * smoothstep(0.034 + px, 0.012, m + (f - 0.5) * 0.06)); soot = max(soot, 0.5 * n * smoothstep(0.08, 0.02, m)); gIn = max(gIn, dark); }
      else if (type == ${PEPPER}) { float D = C.z * smoothstep(C.x, C.x * 0.15, length(e) + (n - 0.5) * 1.1); if (D > pep) { pep = D; at = side ? vIn.yz : vIn.xz; } }
      else { float along = smoothstep(C.x, C.x * 0.75, abs(p.x) + (n - 0.5) * 0.5), w = C.x * C.y, across = smoothstep(w, w * 0.55, abs(p.y) + (f - 0.5) * 0.10), k = along * across; if (k < 0.01) continue; float scratch = n3(vec3(p.y * 3.7, B.w, p.x * 0.10)), deep = n3(vec3(p.y * 1.3, B.w + 0.4, p.x * 0.23)); bare = max(bare, k * smoothstep(0.50, 0.60, scratch)); chip = max(chip, k * smoothstep(0.40, 0.52, scratch) * 0.8); soot = max(soot, k * smoothstep(0.55, 0.35, deep) * 0.8);
        vec2 g = vec2(n3(vIn * 0.8 + B.w) - 0.5, n3(vIn * 0.8 + B.w + 0.5) - 0.5) * 3.2 * smoothstep(C.x * 1.1, 0.0, length(e)); gTilt += side ? vec3(0.0, g) : vec3(g.x, 0.0, g.y); }
    }
    if (pep > 0.01 && !inside) for (int j = 0; j < 2; j++) { float size = j == 0 ? 0.135 : 0.058; vec2 k = floor(at / size); float a = h1(vec3(k, 1.0 + float(j))) * mix(0.25, 2.4, smoothstep(0.36, 0.62, n3(vec3(k * size * 0.42, 0.3)))), b = h1(vec3(k, 5.0)), d = h1(vec3(k, 8.0)); if (a > pep * (j == 0 ? 0.75 : 0.6)) continue; vec2 o = at - (k + 0.3 + 0.4 * vec2(b, d)) * size; o *= 1.0 - vec2(0.0, 0.68) * step(0.78, b); float r = size * (0.035 + 0.20 * d * d * d), m = length(o) - r * (0.7 + 0.6 * f); chip = max(chip, (0.12 + 0.88 * step(0.66, h1(vec3(k, 2.0)))) * smoothstep(r * 1.1 + 0.008 + px, r * 0.3, m + (f - 0.5) * 0.03)); gIn = max(gIn, smoothstep(px, -px, m)); }
    soot = max(soot, pep * smoothstep(0.36, 0.64, n) * 0.85); soot = max(soot, min(uWorn, 1.1) * smoothstep(0.46 - 0.10 * max(0.0, uWorn - 1.0) * 4.0, 0.60 - 0.07 * max(0.0, uWorn - 1.0) * 4.0, n3(vec3(vIn.x * 0.21, vIn.y * 0.3 + 0.2, vIn.z * 0.11)) * 0.62 + n3(vec3(vIn.x * 1.1, vIn.y + 0.7, vIn.z * 0.13)) * 0.26 + f * 0.12) * (0.45 + 0.55 * smoothstep(-5.0, 2.0, vIn.z)) * 0.85);
    c = mix(c, vec3(0.060, 0.040, 0.026), clamp(brown, 0.0, 1.0) * 0.55 * smoothstep(0.25, 0.6, n)); c = mix(c, vec3(0.30, 0.29, 0.245) * (0.7 + 0.6 * f), clamp(chip, 0.0, 1.0) * 0.85); return false;
  }`;

// ---- what sticks out of it ----------------------------------------------------------------------
// Strips of torn metal along the edges, sheets that still hang on at the front and beat in the wind, and loose cables. aWave: how far along it is, a number of its own, and how far it swings
const moves = (p, w) => { const x = Math.abs(p.x); return w.face === FIN ? p.z > 6.3 - 0.28 * p.y : w.area === 3 && w.face === BOTH ? true : w.area < 2 && (p.z > 5.65 - 0.2 * x || p.z < 0.95 * x - 2.6); }; // on a rudder, tailplane, flap or slat, which would turn away from under it
export function tatters(list, skip = () => false) {
  const pos = [], col = [], wave = [], nor = [], PAINT = [0.100, 0.100, 0.098], METAL = [0.17, 0.165, 0.155], PRIMER = [0.13, 0.135, 0.06], SOOT = [0.022, 0.020, 0.018], N = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const tri = (p, q, s, cols, w) => { N.crossVectors(a.subVectors(q, p), b.subVectors(s, p)).normalize(); [p, q, s].forEach((v, i) => { pos.push(v.x, v.y, v.z); nor.push(N.x, N.y, N.z); col.push(...cols[i]); wave.push(...w[i]); }); }, mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
  for (const w of list) { if (w.type !== HOLE || skip(w)) continue; const r = chance(w.seed * 1e6), ca = Math.cos(w.turn), sa = Math.sin(w.turn), side = w.face >= FIN, sx = Math.sign(w.x) || 1;
    const on = (e, up) => { // a place on the skin of the jet, beside the middle of the wound
      if (!side) { const x = w.x + e[0], z = w.z + e[1], y = up ? top(x, z) : low(x, z); return y === y ? new THREE.Vector3(x, y, z) : null; } const y = w.y + e[0], z = w.z + e[1], x = read(w.face === FLANK ? shape.flank : up ? shape.out : shape.in_, y, z, 1); return x === x ? new THREE.Vector3(x * sx, y, z) : null; };
    const kept = (p) => p && !moves(p, w) && !list.some((h) => { if (h === w || h.type !== HOLE || (h.face >= FIN) !== side || Math.sign(h.x) !== Math.sign(p.x) && side || (h.face !== w.face && h.face !== BOTH && w.face !== BOTH)) return false; const u = side ? p.y - h.y : p.x - h.x, v = p.z - h.z, c = Math.cos(h.turn), s = Math.sin(h.turn), X = c * u + s * v, Y = (-s * u + c * v) / h.aspect; return Math.hypot(X, Y) < h.w * h.rim(((Math.atan2(Y, X) / 6.2832) % 1 + 1) % 1) + 0.04; }); // another hole has not taken the metal it would hang on
    const spot = (t, k) => { const R = w.w * w.rim(((t % 1) + 1) % 1) * k, u = Math.cos(t * 6.2832) * R, v = Math.sin(t * 6.2832) * R * w.aspect; return [ca * u - sa * v, sa * u + ca * v]; };
    for (const up of w.face === BOTH || w.face === FIN ? [true, false] : [w.face !== BELOW]) { const out = side ? new THREE.Vector3(up ? sx : -sx, 0, 0) : new THREE.Vector3(0, up ? 1 : -1, 0), n = Math.round(clamp(w.w * 34, 7, 22));
      for (let i = 0; i < n; i++) { if (r() < (w.letter === 'p' ? 0.6 : 0.38)) continue; const t0 = (i + r() * 0.3) / n, t1 = (i + 0.75 + r() * 0.5) / n, e0 = spot(t0, 1.03), e1 = spot(t1, 1.03), p0 = on(e0, up), p1 = on(e1, up); if (!kept(p0) || !kept(p1) || p0.distanceTo(p1) > 0.4) continue;
        const mid = [-(e0[0] + e1[0]) / 2, -(e0[1] + e1[1]) / 2], L = Math.hypot(...mid) || 1, in_ = side ? new THREE.Vector3(0, mid[0] / L, mid[1] / L) : new THREE.Vector3(mid[0] / L, 0, mid[1] / L), long = clamp(p0.distanceTo(p1) * (0.35 + 1.1 * r() * r()), 0.02, w.w * 0.4), rise = r() < 0.72 ? 0.5 + 1.5 * r() : -0.7, lean = (r() - 0.5) * 0.5;
        const row = [[p0, p1]], shade = [mix(PAINT, SOOT, 0.2 + 0.5 * r()), mix(METAL, SOOT, 0.3 + 0.7 * r()), r() < 0.35 ? METAL : SOOT]; for (const k of [1, 2]) { const ang = rise * k * 0.62, m = p0.clone().lerp(p1, 0.5 + lean * k * 0.3).addScaledVector(in_, long * k * 0.5 * Math.cos(ang)).addScaledVector(out, long * k * 0.5 * Math.sin(ang)), half = p1.clone().sub(p0).multiplyScalar(k === 1 ? 0.30 + 0.16 * r() : 0.05 + 0.24 * r()); row.push([m.clone().sub(half), m.clone().add(half)]); }
        const still = [0, 0, 0]; for (let k = 0; k < 2; k++) { const [A, B] = row[k], [C, D] = row[k + 1], s = shade[k], e = shade[k + 1]; tri(A, B, C, [s, s, e], [still, still, still]); tri(B, D, C, [s, e, e], [still, still, still]); } }
      if (w.letter === 'p' && r() < 0.75 && w.w > 0.3 || w.letter === 'e' && r() < 0.3) { // the sheet that covered it, held by its front edge
        const wide = w.w * (0.45 + 0.4 * r()) * 0.7, long = w.w * (0.7 + 0.6 * r()), lift = 0.10 + 0.26 * r() * r(), z0 = -w.w * 0.62 * (Math.abs(sa) > 0.7 ? 1 : w.aspect), of = r() * 6.28, shift = (r() - 0.5) * w.w * 0.4, rows = 7, cols = 7, P = [], tint = [], ends = Array.from({ length: 8 }, () => 0.62 + 0.38 * r()), curl = (r() - 0.35) * 0.5; let ok = true;
        for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const u = (i / cols - 0.5) * 2 * wide * (1 - 0.3 * (j / rows)) * (i === 0 || i === cols ? 0.8 + 0.3 * r() : 1) + shift, q = on([u, z0], up); if (!kept(q)) { ok = false; break; } const v = (j / rows) * ends[i]; tint.push(mix(PAINT, SOOT, clamp(0.12 + 0.6 * v * v + 0.45 * r() * r() + (i === 0 || i === cols ? 0.2 : 0), 0, 1))); P.push(q.addScaledVector(out, 0.012 + long * lift * v * (0.7 + 0.3 * v) + long * curl * v * v * (i / cols - 0.5) ** 2).add(new THREE.Vector3(0, 0, long * v * (1 - 0.3 * lift) * 0.95))); } if (!ok) continue;
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const k = j * (cols + 1) + i, id = [k, k + 1, k + cols + 1, k + cols + 2], cc = id.map((q) => tint[q]), ww = id.map((q) => [Math.floor(q / (cols + 1)) / rows, of, long * 0.14 * (up ? 1 : -1)]); tri(P[id[0]], P[id[1]], P[id[2]], [cc[0], cc[1], cc[2]], [ww[0], ww[1], ww[2]]); tri(P[id[1]], P[id[3]], P[id[2]], [cc[1], cc[3], cc[2]], [ww[1], ww[3], ww[2]]); }
      }
      if (w.w > 0.28) for (let n = r() < 0.6 ? 2 : 1; n > 0; n--) { let e; for (let t = 0; t < 12; t++) { e = spot(r(), 1.02); if (e[1] < -0.2 * w.w) break; } const q = on(e, up); if (e[1] >= 0 || !kept(q)) continue; /* it hangs from the front edge */ const long = 0.35 + 0.6 * r(), of = r() * 6.28, C = r() < 0.4 ? [0.10, 0.03, 0.02] : r() < 0.5 ? [0.03, 0.03, 0.035] : PRIMER, h = 0.05 + 0.10 * r(); let was = q.clone().addScaledVector(out, -0.04); for (let k = 1; k <= 6; k++) { const v = k / 6, now = q.clone().addScaledVector(out, h * Math.sin(v * 2.2)).add(new THREE.Vector3(0, 0, long * v)), T = 0.0065, W = [((k - 1) / 6), of, 0.09], V = [v, of, 0.09]; for (const s of [new THREE.Vector3(T, 0, 0), new THREE.Vector3(0, T, 0)]) { tri(was.clone().sub(s), was.clone().add(s), now.clone().sub(s), [C, C, C], [W, W, V]); tri(was.clone().add(s), now.clone().add(s), now.clone().sub(s), [C, C, C], [W, V, V]); } was = now; } }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aWave', new THREE.Float32BufferAttribute(wave, 3)); return g;
}
// The worst wounds, where smoke and fire come out: the largest holes, body first. [[x, y, z, how wide, ...], ...]
export const worst = (list) => list.filter((w) => w.type === HOLE && w.w > 0.2 && w.letter !== 'e' && w.area < 3).sort((a, b) => b.w * (b.area === 2 ? 1.6 : 1) - a.w * (a.area === 2 ? 1.6 : 1)).slice(0, 3).map((w) => [w.x, w.face === BOTH ? top(w.x, w.z) : w.y, w.z, w.w, w.face === BELOW ? Math.PI : w.face === FLANK ? (w.x > 0 ? -1.35 : 1.35) : 0]); // and which way up its fire stands
// How much of it is gone altogether, 0 to 1
export const worn = (sc) => { let n = 0; for (let i = 0; i < AREAS * KINDS; i++) n += +sc[i] || 0; return clamp(Math.max((n * STEP) / 100, (+sc[15] || 0) / 10), 0, 1); };
export const fromHoles = (h = []) => [0, 1, 2, 3].map((i) => Math.min(9, Math.ceil((h[i] ?? 0) / 2))).join('') + '00000000';
