// The blast deflectors of the aircraft carrier, seen from behind: the recess in the deck that a raised one uncovers, with its floor, the wells its arms fold
// into, bolts, hinges and pipes, and the twelve folding arms that push the panels up. Built here, because the model file only has a dark patch on the deck.
// All in the part's own directions: the hinge is the z axis, x goes forward, and the panels lie from x = 0 to -4.38. A raised one is turned round z by -a.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PIT = { x: [-4.4, 0.02], z: 5.53, floor: -0.55, well: -1.95 };
export const SHIELD = { long: 4.38, half: 5.5, face: 0.09 }; // the plate the flames meet: from the hinge up, to each side, and how far its face is from the hinge
const EYE = [-2.99, -0.2], FOOT = [-2.95, -0.72], UPPER = 1.8, LOWER = 1.35, ARMS = [4.09, 5.08, 2.25, 3.24, 0.42, 1.41, -1.41, -0.42, -3.24, -2.25, -5.08, -4.09]; // the eye on the panel and the foot in the well, and how long the two halves of an arm are
const CREAM = 0xa5957a, PALE = 0xb4ad9c, STEEL = 0x6d6c67, DARK = 0x17150f, OIL = 0x3a352b, YELLOW = 0xb08a1c;

// How an arm lies when the panel is raised by `a`: where its knee is, and the way each half points, as a turn round z
export function armAt(a) {
  const c = Math.cos(a), s = Math.sin(a), ex = EYE[0] * c + EYE[1] * s, ey = -EYE[0] * s + EYE[1] * c, dx = ex - FOOT[0], dy = ey - FOOT[1], d = Math.min(Math.hypot(dx, dy), UPPER + LOWER - 1e-4), way = Math.atan2(dy, dx);
  const bend = Math.acos(Math.min(1, Math.max(-1, (LOWER ** 2 + d * d - UPPER ** 2) / (2 * LOWER * d)))), low = way - bend, kx = FOOT[0] + Math.cos(low) * LOWER, ky = FOOT[1] + Math.sin(low) * LOWER; // the knee gives way towards the bow
  return { eye: [ex, ey], knee: [kx, ky], low, up: Math.atan2(ey - ky, ex - kx) };
}

// ---- the hole in the deck -------------------------------------------------------------------
// Takes the places over the recesses out of the deck, or out of what lies closely under it. holes: matrices that turn a place on the ship into one in the deflector's own directions
export function cutPits(geo, holes) {
  const names = Object.keys(geo.attributes), src = names.map((n) => geo.attributes[n]), I = geo.index, P = geo.attributes.position, iP = names.indexOf('position'), n = I ? I.count : P.count, v = new THREE.Vector3(), keep = [], more = names.map(() => []); let count = P.count;
  const vert = (i) => src.map((a) => Array.from({ length: a.itemSize }, (_, c) => a.getComponent(i, c))), mix = (a, b, t) => a.map((q, k) => q.map((w, c) => w + (b[k][c] - w) * t)), near = holes.map((m) => v.setFromMatrixPosition(m.clone().invert()).clone());
  for (let t = 0; t < n; t += 3) {
    const at3 = [0, 1, 2].map((k) => (I ? I.getX(t + k) : t + k)), xs = at3.map((i) => P.getX(i)), ys = at3.map((i) => P.getY(i)), zs = at3.map((i) => P.getZ(i));
    const over = holes.filter((_, h) => { const c = near[h]; return Math.min(...ys) > c.y + PIT.well - 0.05 && Math.max(...ys) < c.y + 0.4 && Math.min(...xs) < c.x + 7.5 && Math.max(...xs) > c.x - 7.5 && Math.min(...zs) < c.z + 7.5 && Math.max(...zs) > c.z - 7.5; }); if (!over.length) { keep.push(...at3); continue; }
    let list = [at3.map(vert)], cut = false;
    for (const m of over) {
      const next = []; for (let poly of list) {
        const at = (p) => v.set(...p[iP]).applyMatrix4(m), whole = poly, pieces = []; for (const side of [(p) => at(p).x - PIT.x[0], (p) => PIT.x[1] - at(p).x, (p) => at(p).z + PIT.z, (p) => PIT.z - at(p).z]) { // what is beyond each side stays
          const d = poly.map(side), inside = [], beyond = []; poly.forEach((p, i) => { const j = (i + 1) % poly.length; (d[i] >= 0 ? inside : beyond).push(p); if (d[i] >= 0 !== d[j] >= 0) { const c = mix(p, poly[j], d[i] / (d[i] - d[j])); inside.push(c); beyond.push(c); } });
          if (beyond.length > 2) pieces.push(beyond); poly = inside; if (poly.length < 3) break;
        }
        if (poly.length < 3) next.push(whole); else { cut = true; next.push(...pieces); }
      }
      list = next;
    }
    if (!cut) { keep.push(...at3); continue; }
    for (const poly of list) for (let i = 1; i + 1 < poly.length; i++) for (const p of [poly[0], poly[i], poly[i + 1]]) { p.forEach((q, k) => more[k].push(...q)); keep.push(count++); }
  }
  const g = new THREE.BufferGeometry(); names.forEach((name, k) => { const a = src[k], w = a.itemSize, b = new THREE.BufferAttribute(new a.array.constructor(count * w), w, a.normalized); for (let i = 0; i < P.count; i++) for (let c = 0; c < w; c++) b.setComponent(i, c, a.getComponent(i, c)); more[k].forEach((q, i) => b.setComponent(P.count + Math.floor(i / w), i % w, q)); g.setAttribute(name, b); });
  g.setIndex(keep); return g;
}
// The panels without the stiff struts of the model file, which went through the deck, and with seals in the gaps between them, through which the sky and the flames showed
export function withoutStruts(geo) {
  const P = geo.attributes.position, I = geo.index, keep = []; for (let t = 0; t < I.count; t += 3) { const q = [0, 1, 2].map((k) => I.getX(t + k)); if (Math.min(...q.map((i) => P.getY(i))) > -0.33) keep.push(...q); }
  const out = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'color']) { const a = geo.attributes[n], f = new Float32Array(keep.length * 3); keep.forEach((i, k) => { for (let c = 0; c < 3; c++) f[k * 3 + c] = a.getComponent(i, c); }); out.setAttribute(n, new THREE.BufferAttribute(f, 3)); }
  return mergeGeometries([out, ...[-2, -1, 0, 1, 2].map((k) => tinted(box(-4.3, -0.04, -0.03, 0.045, k * 1.83 - 0.04, k * 1.83 + 0.04), 0x1b1a18))]);
}

// ---- shapes ---------------------------------------------------------------------------------
// shade: how much of the sky reaches a place, from 0 to 1. No shadows fall in there, so it is painted in
function tinted(g, hex, shade = null) {
  const n = g.index ? g.toNonIndexed() : g, P = n.attributes.position, c = new THREE.Color(hex), a = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const k = shade ? shade(P.getX(i), P.getY(i), P.getZ(i)) : 1; a.set([c.r * k, c.g * k, c.b * k], i * 3); }
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal'].includes(k)) n.deleteAttribute(k); n.setAttribute('color', new THREE.BufferAttribute(a, 3)); return n;
}
const box = (x0, x1, y0, y1, z0, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
const pin = (x, y, z, r, l, sides = 12) => new THREE.CylinderGeometry(r, r, l, sides).rotateX(Math.PI / 2).translate(x, y, z); // across the ship
const bar = (x0, x1, y, z, r, sides = 12) => new THREE.CylinderGeometry(r, r, x1 - x0, sides).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, y, z); // along it
const WELL = { x: [-3.42, -1.12], half: 0.27 };
const sky = (x, y, z) => { const f = Math.min(1, Math.max(0, -x / 3.4)), e = Math.min(1, Math.min(x - PIT.x[0], PIT.z - Math.abs(z)) / 0.5 + 0.45); return (0.34 + 0.66 * f ** 0.8) * (y < PIT.floor + 0.05 ? e : 1) * (y < PIT.floor - 0.02 ? Math.max(0.10, 1 + (y - PIT.floor) * 1.5) : 1); }; // the raised panels keep the light off what is near the hinge
function floor() { // a plate with twelve openings
  const xs = [PIT.x[0], -4.0, WELL.x[0], WELL.x[1], -0.55, PIT.x[1]], zs = [-PIT.z, ...ARMS.flatMap((z) => [z - WELL.half, z + WELL.half]).sort((a, b) => a - b), PIT.z], parts = [], y = PIT.floor;
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) if (!(i === 2 && j % 2)) parts.push(new THREE.PlaneGeometry(xs[i + 1] - xs[i], zs[j + 1] - zs[j], 2, 1).rotateX(-Math.PI / 2).translate((xs[i] + xs[i + 1]) / 2, y, (zs[j] + zs[j + 1]) / 2));
  return parts;
}
const inward = (g) => { const I = g.index.array; for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; const N = g.attributes.normal.array; for (let i = 0; i < N.length; i++) N[i] = -N[i]; return g; }; // a box seen from inside
const open = (g) => { g.setIndex([...g.index.array].filter((_, i) => Math.floor(i / 6) !== 2)); return g; }; // without its lid
let made = null;
// recess: what lies still. upper, lower: the arms, each with its lower end at the origin and pointing along x
export function shieldParts() {
  if (made) return made; const still = [], put = (g, hex, shade = sky) => still.push(tinted(g, hex, shade));
  for (const g of floor()) put(g, CREAM);
  put(open(inward(box(PIT.x[0], PIT.x[1], PIT.floor, 0, -PIT.z, PIT.z))), 0x8d8571, (x, y, z) => 0.85 * sky(x, 0, z) * (0.62 + 0.38 * (y > -0.1)));
  for (const s of [-1, 1]) put(box(PIT.x[0] - 0.1, PIT.x[1], -0.02, 0.012, s > 0 ? PIT.z : -PIT.z - 0.1, s > 0 ? PIT.z + 0.1 : -PIT.z), YELLOW, () => 1); put(box(PIT.x[0] - 0.1, PIT.x[0], -0.02, 0.012, -PIT.z - 0.1, PIT.z + 0.1), YELLOW, () => 1); // the coaming
  for (const z of ARMS) {
    put(open(inward(box(...WELL.x, PIT.well, PIT.floor, z - WELL.half, z + WELL.half))), 0x6a6453, (x, y) => (y > PIT.well + 0.1 ? 0.42 : 0.05)); // the well, with a raised lip round it
    for (const s of [-1, 1]) put(box(WELL.x[0] - 0.05, WELL.x[1] + 0.05, PIT.floor, PIT.floor + 0.03, z + s * (WELL.half + 0.025) - 0.025, z + s * (WELL.half + 0.025) + 0.025), 0x8c846f); for (const x of [WELL.x[0] - 0.025, WELL.x[1] + 0.025]) put(box(x - 0.025, x + 0.025, PIT.floor, PIT.floor + 0.03, z - WELL.half, z + WELL.half), 0x8c846f);
    for (const s of [-1, 1]) put(box(FOOT[0] - 0.17, FOOT[0] + 0.17, FOOT[1] - 0.75, FOOT[1] + 0.13, z + s * 0.2 - 0.035, z + s * 0.2 + 0.035), 0x857d69); put(pin(...FOOT, z, 0.075, 0.5), STEEL); // the bearing of the foot
  }
  for (let k = 0; k < 6; k++) { // under each panel: two hinge blocks on a beam, and the pipes that cool it
    const z = 4.58 - k * 1.83; for (const s of [-0.62, 0, 0.62]) { put(box(-0.2, 0.0, PIT.floor, -0.2, z + s - 0.09, z + s + 0.09), 0x857d69, () => 0.5); put(pin(-0.1, -0.12, z + s, 0.085, 0.3), STEEL, () => 0.55); }
    put(bar(-1.0, -0.3, PIT.floor + 0.12, z + 0.3, 0.05), 0x7b5a3a, () => 0.45); put(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 10).translate(-0.3, PIT.floor + 0.28, z + 0.3), 0x7b5a3a, () => 0.5);
    if (k < 5) { const w = z - 0.915; put(bar(-3.55, -2.35, PIT.floor + 0.14, w, 0.115, 16), 0x8f8a7c); put(bar(-2.35, -1.55, PIT.floor + 0.14, w, 0.055), 0xb9b9b4, (x, y, z_) => 1.1 * sky(x, y, z_)); put(box(-3.75, -3.5, PIT.floor, PIT.floor + 0.27, w - 0.13, w + 0.13), 0x857d69); put(box(-1.62, -1.42, PIT.floor, PIT.floor + 0.25, w - 0.11, w + 0.11), 0x857d69); for (const x of [-3.3, -2.45]) put(bar(x, x + 0.07, PIT.floor + 0.14, w, 0.135, 16), STEEL); } // the cylinder that works two arms, between them
  }
  put(box(-0.24, 0.0, PIT.floor, PIT.floor + 0.12, -PIT.z, PIT.z), 0x746d5b, () => 0.42); for (const [x, y, r] of [[-0.82, 0.075, 0.06], [-4.18, 0.07, 0.045], [-4.05, 0.06, 0.03]]) put(new THREE.CylinderGeometry(r, r, PIT.z * 2, 10).rotateX(Math.PI / 2).translate(x, PIT.floor + y, 0), x > -1 ? 0x7b5a3a : 0x6f6b5e);
  for (let z = -5.2; z < 5.3; z += 0.65) for (const x of [-3.72, -0.98]) put(new THREE.CylinderGeometry(0.045, 0.05, 0.035, 6).translate(x, PIT.floor + 0.017, z), OIL); // bolts that hold the plates of the floor
  for (const [x, z, r] of [[-3.8, 1.9, 0.3], [-3.7, -3.7, 0.24], [-1.25, 3.7, 0.2], [-1.2, -1.0, 0.26], [-3.85, 4.6, 0.2]]) put(new THREE.CircleGeometry(r, 14).rotateX(-Math.PI / 2).scale(1.5, 1, 1).translate(x, PIT.floor + 0.004, z), 0x5b5340); // where oil has stood
  // The arms. The lower half is a wide forged piece, the upper one a strut with a fork at each end
  const low = [], up = []; for (const z of ARMS) {
    const l = (g, hex) => low.push(tinted(g, hex)), t = (g, hex) => up.push(tinted(g, hex)), wedge = box(0, LOWER, -0.5, 0.5, -0.5, 0.5), P = wedge.attributes.position; for (let i = 0; i < P.count; i++) { const f = P.getX(i) / LOWER; P.setY(i, P.getY(i) * (0.34 - 0.13 * f)); P.setZ(i, z + P.getZ(i) * (0.27 - 0.09 * f)); } wedge.computeVertexNormals(); l(wedge, PALE);
    l(pin(0, 0, z, 0.17, 0.27, 16), PALE); l(pin(LOWER, 0, z, 0.14, 0.17, 16), PALE); l(box(0.22, LOWER - 0.28, -0.055, 0.055, z - 0.137, z + 0.137), 0x7d776a);
    for (const s of [-1, 1]) for (const [a, b] of [[-0.12, 0.3], [UPPER - 0.3, UPPER + 0.1]]) t(box(a, b, -0.095, 0.095, z + s * 0.115 - 0.025, z + s * 0.115 + 0.025), PALE); t(box(0.24, 0.36, -0.095, 0.095, z - 0.14, z + 0.14), PALE); t(box(UPPER - 0.36, UPPER - 0.24, -0.095, 0.095, z - 0.14, z + 0.14), PALE);
    t(bar(0.34, UPPER - 0.34, 0, z, 0.085, 12), PALE); t(bar(0.62, 0.74, 0, z, 0.115, 12), STEEL); t(pin(0, 0, z, 0.06, 0.36), STEEL); t(pin(UPPER, 0, z, 0.055, 0.34), STEEL);
  }
  return (made = { recess: mergeGeometries(still), upper: mergeGeometries(up), lower: mergeGeometries(low) });
}
// One deflector's recess and arms, to be put where its hinge is. show(a, near): raised by so much
export function createRecess(mat) {
  const k = shieldParts(), g = new THREE.Group(), [recess, lower, upper] = [k.recess, k.lower, k.upper].map((geo) => { const m = new THREE.Mesh(geo, mat); g.add(m); return m; }); let was = -1; lower.position.set(FOOT[0], FOOT[1], 0); g.visible = false;
  // panel: is it still there? Where it has been blown away the arms are gone too, and the recess lies open
  g.userData.show = (a, panel = true) => { g.visible = a > 0.002 || !panel; lower.visible = upper.visible = panel; if (!g.visible || a === was) return; was = a; const q = armAt(a); lower.rotation.z = q.low; upper.position.set(q.knee[0], q.knee[1], 0); upper.rotation.z = q.up; };
  g.userData.recess = recess; return g;
}
