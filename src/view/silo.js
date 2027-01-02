// The insides of the upright weapon tubes, and what keeps the sea out of them. The model has only the hatches and the seats just under
// them. Here are the walls, pads, pipes, lamps and floors below, the cover over a loaded silo, and an invisible lid in each open mouth. The lid is
// drawn before the sea and leaves nothing but its depth, so the sea is not drawn where one looks down into a tube.
// Everything is in the hull's own coordinates and wears its paint, so it needs no material of its own.
import * as THREE from 'three';
import { refined } from './refine.js';
import { CRUISE, AIRDEFENCE, SILOS, COUNTERS, BUOYHATCH, LEAN, PLACES } from '../sim/ports.js';
import { USUAL } from '../boats/index.js';

const TAU = Math.PI * 2, INSIDE = 6; // the paint's number for the inside of a tube: grime, its own lamps, and no tint of sea water
const PAINT = [0.40, 0.42, 0.38], STEEL = [0.30, 0.31, 0.32], DARK = [0.075, 0.08, 0.085], RUBBER = [0.028, 0.028, 0.030], BRASS = [0.34, 0.25, 0.11], RED = [0.42, 0.055, 0.035], YELLOW = [0.52, 0.36, 0.04], COVER = [0.40, 0.385, 0.335], BULB = [1, 0.90, 0.72];
// Each kind of tube: where its mouths are, the radius and depth of its lining, where that starts, and the lid. Heights are measured from the mouth, up is positive
const KIND = {
  n: { at: SILOS, r: 0.995, top: -1.62, deep: 10.6, lid: [1.17, -0.035], lamps: [[-2.5, 0.6], [-5.2, 3.75], [-8.1, 0.6]], pads: 16, rows: [-3.45, -4.75, -6.55, -7.75, -9.25], seg: 48 },
  c: { at: CRUISE, r: 0.635, top: -0.46, deep: 8.2, lid: [0.70, -0.41], lamps: [[-1.9, 0.8], [-5.0, 3.9]], pads: 12, rows: [-2.8, -4.2, -6.0], seg: 32 },
  s: { at: AIRDEFENCE, r: 0.272, top: -0.36, deep: 3.8, lid: [0.31, -0.34], lamps: [[-1.0, 0.8]], pads: 8, rows: [-0.75, -2.1, -2.9], seg: 20, lean: LEAN },
  a: { at: COUNTERS, r: 0.258, top: -0.36, deep: 4.2, lid: [0.29, -0.35], lamps: [[-1.0, 0.8]], pads: 8, rows: [-0.75, -2.1, -3.1], seg: 20 },
  b: { at: [BUOYHATCH], r: 0.715, top: -0.5, deep: 5.0, lid: [0.76, -0.33], lamps: [[-1.8, 0.8]], pads: 12, rows: [-2.6, -3.8], seg: 32 },
};
// A boat whose openings are made with linings of their own measures says so (`tubes`), and where the middle of every tube leads (its parts with `for`). Then the slanted tubes for torpedoes, mines, decoys and the SeaScan have linings too
const LINES = {};
if (USUAL.tubes) {
  const MORE = { t: { lamps: [], pads: 6, rows: [-1.1, -2.6, -4.1, -5.6, -7.1], seg: 32, wet: true }, p: { lamps: [[-3.6, 1.57]], pads: 6, rows: [-2.3, -4.1, -5.9, -7.7, -9.0], seg: 32, wet: true }, m: { lamps: [], pads: 4, rows: [-0.7, -1.4], seg: 24, wet: true }, d: { lamps: [], pads: 4, rows: [], seg: 16, wet: true } };
  for (const [k, t] of Object.entries(USUAL.tubes)) { const was = KIND[k] ?? { at: PLACES[k], ...MORE[k] }; KIND[k] = { ...was, ...t, deep: t.deep, ...(was.lid ? { lid: [t.r + 0.09, t.top + 0.16] } : {}), rows: was.rows.filter((h) => h > -t.deep + 0.5) }; }
  for (const p of USUAL.parts) if (p.for && p.tube) { // from the end that lies deeper to the one at the skin
    const [x, y, z] = PLACES[p.for[0]][+p.for.slice(1)], far = (q) => Math.hypot(q[0] - x, q[1] - y, q[2] - z), [q, o] = far(p.tube[0]) > far(p.tube[1]) ? p.tube : [p.tube[1], p.tube[0]], w = [o[0] - q[0], o[1] - q[1], o[2] - q[2]], l = Math.hypot(...w); LINES[p.for] = w.map((v) => v / l);
  }
}

function builder() {
  const pos = [], nor = [], col = [], paint = [], idx = [], glow = [];
  const vert = (p, n, c, [rough, metal], lit = 0) => { pos.push(...p); nor.push(...n); col.push(...c); paint.push(rough * 255, metal * 255, INSIDE, 0); glow.push(lit); return pos.length / 3 - 1; };
  const o = {
    pos, nor, col, paint, idx, glow,
    // A shape turned round the axis from [radius, height] points. Each stretch has its own flat normal; `inward` faces the axis
    lathe(pts, seg, c, m, { inward = true, lit = 0, from = 0, to = TAU } = {}) {
      for (let i = 0; i + 1 < pts.length; i++) {
        const [r0, h0] = pts[i], [r1, h1] = pts[i + 1], l = Math.hypot(r1 - r0, h1 - h0) || 1, s = inward ? 1 : -1, nr = ((h1 - h0) / l) * s, ny = (-(r1 - r0) / l) * s, base = pos.length / 3;
        for (let k = 0; k <= seg; k++) { const a = from + ((to - from) * k) / seg, x = Math.cos(a), z = Math.sin(a); vert([x * r0, h0, z * r0], [x * nr, ny, z * nr], c, m, lit); vert([x * r1, h1, z * r1], [x * nr, ny, z * nr], c, m, lit); }
        for (let k = 0; k < seg; k++) { const q = base + k * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      }
    },
    // A block on the wall at angle `a`: `r` is how far out its back is, sizes along the wall, up and towards the axis. Its edges slope a little
    block(a, r, h, wide, high, thick, c, m, { lit = 0, slope = 0.85 } = {}) {
      const x = Math.cos(a), z = Math.sin(a), P = (u, v, w) => { const e = w ? slope : 1; const d = r - w * thick; return [x * d - z * u * wide * 0.5 * e, h + v * high * 0.5 * e, z * d + x * u * wide * 0.5 * e]; };
      const face = (q, n) => { const i = q.map((p) => vert(p, n, c, m, lit)); idx.push(i[0], i[1], i[2], i[0], i[2], i[3]); };
      face([P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], [-x, 0, -z]);
      face([P(-1, 1, 0), P(1, 1, 0), P(1, 1, 1), P(-1, 1, 1)], [0, 1, 0]); face([P(-1, -1, 0), P(1, -1, 0), P(1, -1, 1), P(-1, -1, 1)], [0, -1, 0]);
      face([P(1, -1, 0), P(1, 1, 0), P(1, 1, 1), P(1, -1, 1)], [-z, 0, x]); face([P(-1, -1, 0), P(-1, 1, 0), P(-1, 1, 1), P(-1, -1, 1)], [z, 0, -x]);
    },
    // An upright pipe or stud: `up` stands it on the floor or a flange, with a top
    post(x, z, h0, h1, r, n, c, m, lit = 0) {
      const base = pos.length / 3; for (let k = 0; k <= n; k++) { const a = (k / n) * TAU, u = Math.cos(a), v = Math.sin(a); vert([x + u * r, h0, z + v * r], [u, 0, v], c, m, lit); vert([x + u * r, h1, z + v * r], [u, 0, v], c, m, lit); }
      for (let k = 0; k < n; k++) { const q = base + k * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      const mid = vert([x, h1, z], [0, 1, 0], c, m, lit); for (let k = 0; k <= n; k++) { const a = (k / n) * TAU; vert([x + Math.cos(a) * r, h1, z + Math.sin(a) * r], [0, 1, 0], c, m, lit); } for (let k = 0; k < n; k++) idx.push(mid, mid + 1 + k, mid + 2 + k);
    },
  };
  return o;
}
const PLAIN = [0.62, 0.15], METAL = [0.38, 0.75], SOFT = [0.9, 0], GLASS = [0.3, 0];

// One tube, standing at the origin with its mouth at height 0
function buildTube(kind) {
  const { r, top, deep, lamps, pads, rows, seg } = KIND[kind], b = builder(), big = kind === 'n', S = big ? 1 : Math.max(0.3, r / 0.995), floor = -deep, flat = LINES[kind + '0'] && 'tpb'.includes(kind) ? 0.35 : 1, /* in the narrow tubes of a boat with linings of their own what rubs is thin: fins pass within 2 cm */ turn = (n, i, o = 0) => ((i + o) / n) * TAU;
  const steps = Math.round((deep + top) / (big ? 0.42 : 0.5)), wall = []; for (let i = 0; i <= steps; i++) wall.push([r, top + ((floor - top) * i) / steps]);
  b.lathe(wall.reverse(), seg, LINES[kind + '0'] && 'tpmd'.includes(kind) ? PAINT.map((v) => v * 0.42) : PAINT, PLAIN); // where the sea stands between two shots, and daylight comes in at a slant, the lining is dark
  b.lathe([[r, top - 0.10 * S], [r - 0.035 * S, top - 0.07 * S], [r - 0.035 * S, top - 0.01], [r + 0.02, top]], seg, STEEL, METAL); // the lip of the lining
  // Welded rings between the lengths of the lining, each with its bolts
  const joints = big ? [-2.9, -5.65, -8.45] : [top - (deep + top) * 0.36, top - (deep + top) * 0.70];
  for (const h of joints) { b.lathe([[r, h - 0.075 * S], [r - 0.030 * S, h - 0.055 * S], [r - 0.030 * S, h + 0.055 * S], [r, h + 0.075 * S]], seg, STEEL, METAL); if (big) for (let i = 0; i < 24; i++) b.block(turn(24, i, 0.5), r - 0.028, h, 0.045, 0.045, 0.018, DARK, METAL); }
  // Rubber pads that hold the missile, on steel backs
  for (const h of rows) for (let i = 0; i < pads; i++) { const a = turn(pads, i, 0.5), w = ((TAU * r) / pads) * 0.70; if (big) b.block(a, r, h, w * 1.08, 0.60, 0.022, STEEL, METAL); b.block(a, r - (big ? 0.02 : 0), h, w, (big ? 0.52 : 0.30 * S + 0.1), 0.048 * S * flat, RUBBER, SOFT, { slope: 0.88 }); }
  // Rails the whole way down, pipes and cable trays between them
  const long = floor - top + 0.25;
  for (let i = 0; i < 4; i++) { const a = turn(4, i, 0.5 / pads * 4), w = 0.075 * S; b.block(a, r, top + long / 2 - 0.12, w, -long, 0.060 * S * flat, STEEL, METAL); b.block(a, r - 0.055 * S * flat, top + long / 2 - 0.12, w * 0.4, -long, 0.010 * flat, BRASS, METAL); }
  for (const [a, q, c] of big ? [[0.98, 0.030, STEEL], [1.06, 0.018, BRASS], [2.55, 0.026, RED], [4.12, 0.030, STEEL], [4.20, 0.018, DARK], [5.62, 0.022, YELLOW]] : [[0.98, 0.022, STEEL], [4.12, 0.018, BRASS]]) {
    const x = Math.cos(a) * (r - q * S - 0.004), z = Math.sin(a) * (r - q * S - 0.004); b.post(x, z, floor, top - 0.12 * S, q * S, big ? 7 : 5, c, METAL);
    if (big) for (let h = top - 0.5; h > floor; h -= 1.15) b.block(a, r, h, q * 3.4, 0.05, q * 2 + 0.012, DARK, METAL);
  }
  if (big) { const wide = (l) => l.map(([q, h]) => [(q * r) / 0.995, h]); b.lathe(wide([[1.0, -1.66], [0.882, -1.63], [0.882, -1.36], [0.90, -1.34]]), seg, RUBBER, SOFT); b.lathe(wide([[0.90, -1.34], [0.884, -1.30], [0.884, -0.99], [0.945, -0.78]]), seg, STEEL, METAL); } // a round face on the model's seat, which has few corners
  if (big) { // sockets for the missile's plugs, with their hoses, and a valve
    for (const [a, h] of [[2.05, -2.35], [5.18, -2.35], [2.05, -6.75]]) { b.block(a, r, h, 0.20, 0.30, 0.075, PAINT, PLAIN); b.block(a, r - 0.07, h + 0.04, 0.12, 0.12, 0.030, DARK, METAL); b.block(a, r - 0.07, h - 0.085, 0.13, 0.035, 0.012, YELLOW, PLAIN); b.post(Math.cos(a) * (r - 0.03), Math.sin(a) * (r - 0.03), h - 1.0, h - 0.15, 0.022, 6, RUBBER, SOFT); }
    b.block(2.55, r - 0.02, -4.0, 0.13, 0.13, 0.07, RED, PLAIN);
    for (let h = -2.1; h > floor + 0.6; h -= 0.34) { b.block(3.62, r, h, 0.30, 0.028, 0.055, STEEL, METAL); } // rungs
    b.lathe([[r - 0.002, -1.99], [r - 0.002, -1.87]], seg, YELLOW, PLAIN); // the line that says how far one may lean in
  }
  // Lamps behind glass, in a cage
  for (const [h, a] of lamps) { b.block(a, r, h, 0.19 * S, 0.27 * S, 0.035 * S, DARK, METAL); b.block(a, r - 0.03 * S, h, 0.115 * S, 0.19 * S, 0.045 * S, BULB, GLASS, { lit: 1 }); for (const e of [-0.055, 0.055]) b.block(a, r - 0.03 * S, h + e * S, 0.15 * S, 0.012 * S, 0.062 * S, DARK, METAL); }
  // The floor: a ring the missile stood on, and the domed plate over the gas chamber that throws it out
  b.lathe([[r, floor + 0.02], [r * 0.86, floor + 0.02]].reverse(), seg, DARK, METAL);
  b.lathe([[r * 0.70, floor + 0.02], [r * 0.70, floor + 0.20 * S], [r * 0.86, floor + 0.20 * S], [r * 0.86, floor + 0.02]].reverse(), seg, STEEL, METAL);
  const dome = []; for (let i = 0; i <= 5; i++) { const t = i / 5; dome.push([r * 0.70 * (1 - t) + 0.10 * r * t, floor + 0.05 + 0.22 * S * Math.sin(t * Math.PI * 0.5)]); } b.lathe(dome.reverse(), seg, STEEL, METAL);
  b.lathe([[0.001, floor + 0.32 * S], [r * 0.10, floor + 0.32 * S], [r * 0.12, floor + 0.24 * S]], 12, DARK, METAL);
  for (let i = 0, n = big ? 16 : 8; i < n; i++) { const a = turn(n, i), q = r * 0.78; b.post(Math.cos(a) * q, Math.sin(a) * q, floor + 0.19 * S, floor + 0.25 * S, 0.028 * S, 6, DARK, METAL); }
  if (big) for (let i = 0; i < 8; i++) { const a = turn(8, i, 0.5); b.post(Math.cos(a) * 0.40, Math.sin(a) * 0.40, floor + 0.15, floor + 0.255, 0.05, 8, DARK, METAL); }
  shade(b, KIND[kind], true);
  return b;
}

// The cover over a loaded silo: a thin dome in eight leaves that the missile breaks through, held down by a ring of clamps
function buildCover(plan) { // plan: for a tube of another width
  const b = builder(), edge = 0.905, h0 = -0.70, up = 0.21, seg = 6, y = (q) => h0 + up * Math.sqrt(Math.max(0, 1 - (q / 0.93) ** 2));
  for (let i = 0; i < 8; i++) { // the leaves, a little apart, over a dark seam
    const a0 = (i / 8) * TAU + 0.006, a1 = ((i + 1) / 8) * TAU - 0.006, R = [0.165, 0.32, 0.48, 0.64, 0.78, edge], base = b.pos.length / 3;
    for (const q of R) for (let k = 0; k <= seg; k++) { const pad = 0.006 / q, a = a0 + pad + ((a1 - a0 - pad * 2) * k) / seg, x = Math.cos(a), z = Math.sin(a), s = (up * q) / (0.93 * 0.93 * Math.sqrt(1 - (q / 0.93) ** 2)), l = Math.hypot(s, 1); b.pos.push(x * q, y(q), z * q); b.nor.push((x * s) / l, 1 / l, (z * s) / l); b.col.push(...COVER.map((v) => v * (1 - 0.05 * ((i * 5) % 3)))); b.paint.push(150, 5, INSIDE, 0); b.glow.push(0); }
    for (let j = 0; j + 1 < R.length; j++) for (let k = 0; k < seg; k++) { const q = base + j * (seg + 1) + k; b.idx.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1); }
  }
  const under = []; for (const q of [0.02, 0.32, 0.64, edge]) under.push([q, y(q) - 0.014]); b.lathe(under, 32, DARK, SOFT);
  b.lathe([[0.155, y(0.155) - 0.01], [0.155, y(0) + 0.022], [0.12, y(0) + 0.036], [0.001, y(0) + 0.036]].reverse(), 24, STEEL, METAL); // the boss in the middle
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.post(Math.cos(a) * 0.085, Math.sin(a) * 0.085, y(0) + 0.03, y(0) + 0.055, 0.014, 6, DARK, METAL); }
  b.lathe([[0.862, y(0.862) + 0.002], [0.838, y(0.838) + 0.003]].reverse(), 48, RED, PLAIN); // a red line round the edge
  b.lathe([[edge - 0.03, h0 + 0.02], [edge - 0.03, h0 + 0.075], [1.03, h0 + 0.075]].reverse(), 48, STEEL, METAL);
  for (let i = 0; i < 24; i++) { const a = ((i + 0.5) / 24) * TAU; b.post(Math.cos(a) * 0.945, Math.sin(a) * 0.945, h0 + 0.07, h0 + 0.11, 0.021, 6, DARK, METAL); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; b.block(a, 1.02, h0 + 0.105, 0.11, 0.07, 0.15, DARK, METAL); }
  if (plan) { const k = plan.r / 0.995, at = plan.top - 0.08; for (let i = 0; i < b.pos.length; i += 3) { b.pos[i] *= k; b.pos[i + 1] = at + (b.pos[i + 1] - h0) * k; b.pos[i + 2] *= k; } }
  shade(b, null, false);
  return b;
}

// How much light reaches each corner, worked out once: daylight falls off with depth, the lamps light what is near them. Soot from the launch lies on top
function shade(b, plan, sooty) {
  const { pos, nor, col, paint, glow } = b, bulbs = (plan?.lamps ?? []).map(([h, a]) => [Math.cos(a) * plan.r * 0.80, h, Math.sin(a) * plan.r * 0.80]), S = plan ? plan.r : 1;
  for (let i = 0; i < pos.length / 3; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a = Math.atan2(z, x), d = Math.max(0, -y - 0.5) / (S * 2.4), sky = plan ? 0.05 + 0.95 / (1 + d * d) : 1; let lamp = 0;
    for (const q of bulbs) { const dx = q[0] - x, dy = q[1] - y, dz = q[2] - z, l = Math.hypot(dx, dy, dz) + 1e-4, f = Math.max(0.12, (dx * nor[i * 3] + dy * nor[i * 3 + 1] + dz * nor[i * 3 + 2]) / l); lamp += f / (1 + (l / (0.80 * S)) ** 2); }
    const streak = 0.5 + 0.5 * Math.sin(a * 7 + Math.sin(y * 1.3 + a * 2) * 1.6), soot = sooty && !glow[i] ? 1 - 0.42 * Math.min(1, Math.max(0, (-y - 1) / plan.deep) * 1.2 + 0.25) * (0.45 + 0.55 * streak) : 1;
    // The paint's colour carries the daylight, its fourth number the lamps, which do not fade with the day
    const lit = glow[i] ? 1 : Math.min(1, lamp * 1.0), k = Math.max(sky, 0.04 + lit); for (let j = 0; j < 3; j++) col[i * 3 + j] *= k * soot; paint[i * 4 + 3] = Math.round(255 * (glow[i] ? 1 : (0.95 * lit) / k)); paint[i * 4] = Math.round(paint[i * 4]); paint[i * 4 + 1] = Math.round(paint[i * 4 + 1]);
  }
}

const made = new Map();
const once = (key, make) => { let g = made.get(key); if (!g) made.set(key, (g = make())); return g; };
function geometry(b) {
  const g = new THREE.BufferGeometry(); g.setIndex(b.idx); g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
  const n = b.pos.length / 3, c = new Uint16Array(n * 4); for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) c[i * 4 + j] = Math.min(1, b.col[i * 3 + j]) * 65535; c[i * 4 + 3] = 65535; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 4, true)); // four numbers, as in the model: with three it would need a program of its own
  g.setAttribute('_paint', new THREE.Uint8BufferAttribute(b.paint, 4)); return g;
}
// The same shape in tube `n`. Only the places are its own, the rest is shared
function placed(name, kind, n, make) {
  return once(`${name}${n}`, () => {
    const from = once(name, () => geometry(make())), { at, lean = 0 } = KIND[kind], [x, y, z] = at[n], way = LINES[`${kind}${n}`], side = way ? way.join(' ') : -Math.sign(x) * lean, turn = way ? new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...way))) : new THREE.Matrix4().makeRotationZ(side), tilt = turn.clone().setPosition(x, y, z);
    const put = (all) => {
      const g = new THREE.BufferGeometry(); g.setIndex(all.index); for (const k of ['color', '_paint']) g.setAttribute(k, all.attributes[k]);
      g.setAttribute('position', all.attributes.position.clone().applyMatrix4(tilt)); g.setAttribute('normal', lean || way ? all.attributes.normal.clone().applyMatrix4(turn) : all.attributes.normal); return g;
    };
    // The same with enough corners to bend. Tubes of a kind that stand equally high are cut up alike, so that is worked out once for all of them: it takes milliseconds, and moving the result to its place hardly any
    const g = put(from), v = new THREE.Vector3(); g.userData.supple = (most) => put(once(`${name}${way ? n : y} ${side} supple`, () => refined(from, (a, b, c) => { v.set(a, b, c).applyMatrix4(tilt); return most(v.x, v.y, v.z); }))); return g;
  });
}
const buildLid = (kind) => () => { const [r, h] = KIND[kind].lid, b = builder(); b.lathe([[0.001, h], [r, h]], 32, DARK, SOFT); return b; };

export const hasTube = (kind) => kind in KIND;
export const tubeShape = (kind, n) => placed(`tube ${kind} `, kind, n, () => buildTube(kind));
export const coverShape = (n, kind = 'n') => placed(`cover ${kind === 'n' ? '' : kind}`, kind, n, () => buildCover(USUAL.tubes && KIND[kind]));
export const hasLid = (kind) => !!KIND[kind]?.lid;
export const lidShape = (kind, n) => placed(`lid ${kind} `, kind, n, buildLid(kind));
