// The lamps of an aircraft carrier and what they light. The lamps and windows are found in the model itself, so they stay where the model has them; those that the
// model does not show come from the plan of the deck. How bright each place round the ship is gets worked out once, while loading, into a coarse picture of
// the room round it (ROOM in nearshader.js), which costs one look-up for each point that is drawn however many lamps there are. A lamp that is
// shot away is taken out of that picture again. The ship is wired in four parts, from the bow to the stern, which can flicker and go dark by themselves.
import * as THREE from 'three';
import { shared } from './water.js';
import { CARRIED, ROOM, ZONES } from './nearshader.js';
import { dark, shine } from './nearlight.js';
import { DECK, ISLAND, STRIP, EDGE, ELEVATORS, PARTS, stripAt, onDeck } from '../sim/carrierplan.js';

const NX = ROOM.w / ROOM.cell, NY = ROOM.h / ROOM.cell, NZ = ROOM.l / ROOM.cell, CELLS = NX * NY * NZ, WARM = [1, 0.78, 0.5], clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const linear = (hex) => new THREE.Color(hex).toArray(), hash = (v) => { const s = Math.sin(v * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

// The separate pieces of a mesh: the middle, the size and the colour of each, and the corners that belong to it
export function piecesOf(geo) {
  const P = geo.attributes.position, C = geo.attributes.color, I = geo.index, ids = new Map(), up = [], find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  const id = (i) => { const k = `${Math.round(P.getX(i) * 50)},${Math.round(P.getY(i) * 50)},${Math.round(P.getZ(i) * 50)}`; let n = ids.get(k); if (n === undefined) { ids.set(k, (n = up.length)); up.push(n); } return n; };
  const own = Array.from({ length: P.count }, (_, i) => id(i)); for (let t = 0; t < I.count; t += 3) { const a = find(own[I.getX(t)]); for (const e of [1, 2]) up[find(own[I.getX(t + e)])] = a; }
  const by = new Map(); for (let i = 0; i < P.count; i++) { const r = find(own[i]); let b = by.get(r); if (!b) by.set(r, (b = { box: new THREE.Box3(), c: C ? [C.getX(i), C.getY(i), C.getZ(i)] : [1, 1, 1], list: [] })); b.box.expandByPoint(v0.fromBufferAttribute(P, i)); b.list.push(i); }
  return [...by.values()].map((b) => ({ ...b, at: b.box.getCenter(new THREE.Vector3()).toArray(), size: b.box.getSize(new THREE.Vector3()).toArray() }));
}
const v0 = new THREE.Vector3(), I = ISLAND, onIsle = ([x, y, z]) => y > DECK + 3 && y < 44 && x > I.x[0] - 2 && x < I.x[1] + 2 && z > I.z[0] - 2 && z < I.z[1] + 3;
const outward = ([x, , z]) => { const gaps = [x - I.x[0], I.x[1] - x, z - I.z[0], I.z[1] - z], i = gaps.indexOf(Math.min(...gaps)); return [[-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1]][i]; };
const flood = (o, n) => { const a = hash(n), b = hash(n * 3.3) - 0.5, out = 0.55 + 1.1 * a; return { reach: 46, k: 1.1 + 0.5 * a, aim: unit([o[0] * out + o[2] * b * 1.5, -0.75, o[2] * out + o[0] * b * 1.5]), tight: 4, soft: 3 }; }; // each points at a place of its own
const unit = (v) => { const l = Math.hypot(...v); return v.map((a) => a / l); };

// `blind(x, y, z)`: whether something stands between it and a place, for whoever isn't a carrier.
// Each: at, c (its colour), reach in metres, k (how strong), aim (left out: it shines all round), tight (how narrow), inside (in the hangar), isle (on the island, which cannot stand in its own light)
export function sourcesOf({ lamps, glass }, points) {
  const list = [];
  for (const p of piecesOf(lamps)) {
    const [x, y, z] = p.at, white = p.c[2] > 0.3 && p.c[0] > 0.5; if (white && y < DECK) list.push({ at: [x, y - 0.4, z], c: WARM, reach: 13, k: 0.55, aim: [0, -1, 0], tight: 1, inside: true });
    else if (white && onIsle(p.at)) { const o = outward(p.at); list.push({ at: [x + o[0] * 0.6, y, z + o[2] * 0.6], c: WARM, ...flood(o, z), isle: true }); }
    else if (!white && y > DECK && hash(x * 3 + y * 7 + z) < 0.4) list.push({ at: p.at, c: p.c, reach: 6, k: 0.25, isle: true });
  }
  for (const p of piecesOf(glass)) if (onIsle(p.at)) { const o = outward(p.at), lit = paneOf(p.at); if (lit > 0.3) list.push({ at: p.at.map((v, i) => v + o[i] * 0.7), c: [1, 0.74, 0.42], reach: 8, k: 0.42 * lit, aim: unit([o[0], -0.55, o[2]]), tight: 1, isle: true }); }
  for (const p of points) if (p.pool) list.push({ at: p.pool.at ?? [p[0][0], p[0][1] + 2.4, p[0][2]], c: linear(p[1]), isle: onIsle(p[0]), ...p.pool });
  return list;
}
export const paneOf = (at) => { const h = hash(Math.round(at[0] * 1.3) + Math.round(at[1]) * 17 + Math.round(at[2] * 1.3) * 3.7); return h < 0.24 ? 0.05 : 0.35 + 0.65 * hash(h * 91); }; // some rooms are dark

let ground = null; const deckAt = (x, z) => { ground ??= Uint8Array.from({ length: 90 * 344 }, (_, i) => onDeck((i % 90) - 45, Math.floor(i / 90) - 172) ? 1 : 0); const a = Math.round(x + 45), b = Math.round(z + 172); return a >= 0 && b >= 0 && a < 90 && b < 344 && ground[b * 90 + a] === 1; };
const DOORS = ELEVATORS.map((e) => [Math.sign(e.x), e.z - e.l / 2 + 1, e.z + e.l / 2 - 1]);
function hidden(s, x, y, z) { // does something large stand between a lamp and this place?
  const [a, b, c] = s.at;
  if (s.inside) { if (y > DECK - 0.5) return true; const m = 17.5; if (Math.abs(x) > m) { const t = (Math.sign(x) * m - a) / (x - a), at = c + (z - c) * t; return !DOORS.some(([side, from, to]) => side === Math.sign(x) && at > from && at < to); } return false; }
  if (b > DECK !== y > DECK) { const t = (DECK - b) / (y - b); if (deckAt(a + (x - a) * t, c + (z - c) * t)) return true; }
  if (s.isle || (b < DECK && y < DECK)) return false; let from = 0, to = 1;
  for (const [o, d, lo, hi] of [[a, x - a, I.x[0] + 1.5, I.x[1] - 1.5], [b, y - b, DECK, 37], [c, z - c, I.z[0] + 2, I.z[1] - 1]]) { if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return false; continue; } const p = (lo - o) / d, q = (hi - o) / d; from = Math.max(from, Math.min(p, q)); to = Math.min(to, Math.max(p, q)); if (from >= to) return false; }
  return true;
}
// The cells that a lamp can reach
function roomOf({ at, reach: r }) { return [[0, 1, 2].map((i) => Math.max(0, Math.floor((at[i] - r - [ROOM.x, ROOM.y, ROOM.z][i]) / ROOM.cell))), [0, 1, 2].map((i) => Math.min([NX, NY, NZ][i] - 1, Math.ceil((at[i] + r - [ROOM.x, ROOM.y, ROOM.z][i]) / ROOM.cell)))]; }
// Adds a lamp to the sums, or takes it away again (`sign` -1), in the slices of its room from `a` up to `b`
function pour(sum, s, sign, a = 0, b = NZ) {
  const { at, reach: r, aim, k, c, tight = 1, soft = 9 } = s, [lo, hi] = roomOf(s);
  for (let n = Math.max(a, lo[2]); n <= Math.min(b - 1, hi[2]); n++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) {
    const x = ROOM.x + (i + 0.5) * ROOM.cell, y = ROOM.y + (j + 0.5) * ROOM.cell, z = ROOM.z + (n + 0.5) * ROOM.cell, dx = at[0] - x, dy = at[1] - y, dz = at[2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > r * r) continue;
    const d = Math.sqrt(d2) + 0.01, face = aim ? -(dx * aim[0] + dy * aim[1] + dz * aim[2]) / d : 1; if (face <= 0) continue; if (s.blind ? s.blind(x, y, z) : hidden(s, x, y, z)) continue;
    const q = d2 / (r * r), w = (sign * k * (1 - q) ** 2 * (aim ? face ** tight : 1)) / (1 + soft * q), o = (n * NY * NX + j * NX + i) * 7, lum = w * (c[0] + c[1] + c[2]); sum[o] += w * c[0]; sum[o + 1] += w * c[1]; sum[o + 2] += w * c[2]; sum[o + 3] += (lum * dx) / d; sum[o + 4] += (lum * dy) / d; sum[o + 5] += (lum * dz) / d; sum[o + 6] += lum;
  }
}
function paint(sum, data, a = 0, b = NZ) {
  const far = CELLS * 4, slice = NX * NY; for (let n = a * slice; n < b * slice; n++) { const o = n * 7, p = n * 4, l = Math.max(sum[o + 6], 1e-5); for (let i = 0; i < 3; i++) { data[p + i] = 255 * Math.sqrt(clamp(sum[o + i] / ROOM.most, 0, 1)); data[far + p + i] = 127.5 + 127.5 * clamp(sum[o + 3 + i] / l, -1, 1); } }
}
const picture = (data) => { const t = new THREE.Data3DTexture(data, NX, NY, NZ * 2); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
export function bake(list) { const sum = new Float32Array(CELLS * 7), data = new Uint8Array(CELLS * 8); for (const s of list) pour(sum, s, 1); paint(sum, data); return { list, sum, tex: picture(data) }; }

// ---- where its lamps are ------------------------------------------------------------
// Navigation lights show red to port, green to starboard and white ahead and astern, each only from the side it is meant for. See createLamps (lamps.js) for what stands where
const arc = (deg, half) => [Math.sin((deg * Math.PI) / 180), -Math.cos((deg * Math.PI) / 180), Math.cos((half * Math.PI) / 180)];
const PORT = arc(-56, 56), STARBOARD = arc(56, 56), AHEAD = arc(0, 112), ASTERN = arc(180, 68);
const WIDE = [0, 1, -0.2]; // seen from behind the ship, and a little from the side
export function carrierLamps(wide, lamps) {
  const y = DECK + 0.12, l = [], a = [Math.cos(STRIP.hdg), Math.sin(STRIP.hdg)], put = (at, hex, size, pool, blink, sector) => { const e = [at, hex, size, blink, sector]; e.pool = pool; l.push(e); };
  const tiny = (reach, k) => ({ reach, k });
  put([-13.1, 17.2, -160], 0xff2a1c, 2.4, { reach: 9, k: 0.7 }, 0, PORT); put([13.1, 17.2, -160], 0x2cff6a, 2.4, { reach: 9, k: 0.6 }, 0, STARBOARD); put([13.8, 33.4, 90], 0xff2a1c, 1.2, { reach: 6, k: 0.4 }, 0, PORT); put([34.2, 33, 88], 0x2cff6a, 1.6, { reach: 6, k: 0.4 }, 0, STARBOARD);
  put([23.5, 61.6, 90], 0xfff4dc, 2.2, 0, 0, AHEAD); put([0, 15.2, 166.4], 0xfff4dc, 1.8, { reach: 8, k: 0.5 }, 0, ASTERN); put([23.5, 63.2, 90], 0xff2a1c, 1.8, 0, [1.6, 0.45, 0]);
  const on = (s, o, hex, r, pool) => { const [x, z] = stripAt(s); put([x + a[0] * o, y, z + a[1] * o], hex, r, pool); };
  for (let s = 6; s < 226; s += 11) { on(s, 0, 0xfff1d2, 0.7, tiny(7, 1.1)); for (const o of [-1, 1]) on(s, (o * STRIP.wide) / 2, 0xfff1d2, 0.8, tiny(7, 1.2)); } for (let o = -10; o <= 10; o += 4) on(2, o, 0x37ff74, 0.9, tiny(7, 1)); // the strip, green where it begins
  for (let i = 0; i < EDGE.length; i++) { const [x, z] = EDGE[i], [X, Z] = EDGE[(i + 1) % EDGE.length], n = Math.max(1, Math.round(Math.hypot(X - x, Z - z) / 14)); for (let k = 0; k < n; k++) put([(x + ((X - x) * k) / n) * 0.992, y, (z + ((Z - z) * k) / n) * 0.997], 0x4f7dff, 0.65, x > 30 && X > 30 && Math.abs(z + ((Z - z) * k) / n - 90) < 24 ? 0 : tiny(8, 2.2)); }
  // What guides them down, and the line of red lamps that hangs down the stern: one for each lens that the model has there
  let n = 0; for (const p of piecesOf(lamps)) { const [x, y, z] = p.at, [r, g, b] = p.c, stern = z > 160, hue = g > 0.5 && b > 0.3 && r < 0.3 ? 0x21ffc8 : g > 0.3 && b < 0.1 ? 0xffc23a : r > 0.6 && g < 0.1 ? 0xff2412 : 0; if (!hue || !(stern || (Math.abs(z - 88) < 3 && x < -35)) || Math.max(...p.size) < 0.2) continue;
    put([x, y, z + 0.22], hue, -(hue === 0xffc23a ? 1.9 : 1.35), n++ % 4 ? 0 : stern ? { reach: 5, k: 0.3, at: [x, y, z + 1.4] } : { reach: 6, k: 0.32, at: [x, y, z + 0.8] }, 0, WIDE); }
  for (const e of ELEVATORS) for (const s of [-1, 1]) put([e.x - (Math.sign(e.x) * e.w) / 2, y, e.z + (s * e.l) / 2], 0xffa31f, -0.9, tiny(7, 1.2)); // amber where the deck can open
  // Floodlights on the ends of the island and on the mast forward, and lamps over its doors
  for (const x of [19, 24, 29]) { const y = x > 26 ? 26 : 27.4; put([x, y, I.z[0] - 0.3], 0xffd9a0, -1, { at: [x, y - 0.2, I.z[0] - 1], ...flood([0, 0, -1], x) }); put([x, 26.5, I.z[1] + 0.5], 0xffd9a0, -1, { at: [x, 26.3, I.z[1] + 1.2], ...flood([0, 0, 1], x) }); }
  for (const z of [82, 90, 98]) put([I.x[1] + 0.3, 25.5, z], 0xffd9a0, -0.8, { at: [I.x[1] + 1, 25.3, z], reach: 14, k: 0.9, aim: unit([0.4, -0.9, 0]), tight: 2 });
  put([34, 30, -71], 0xffd9a0, -1.2, { at: [33.4, 29.8, -71], reach: 60, k: 4.5, aim: unit([-0.75, -0.65, 0.2]), tight: 3, soft: 3 });
  // Under the edge of the deck, over the walkways: they light patches of the side, with the dark between them
  for (const s of [-1, 1]) for (let z = -132; z < 140; z += 27) { const x = s * (Math.max(wide(z, 12, s), wide(z, 14, s)) + 0.8); if (Math.abs(x) > 10) put([x, 14.4, z], 0xffcf90, -0.8, { at: [x + s * 1.6, 14.2, z], reach: 15, k: 1.5, aim: unit([-s * 0.45, -0.9, 0]), tight: 1.5 }); }
  // On the roofs of the island: they pick out the number and the foot of the mast
  for (const [x, z, a] of [[12.4, 85, [0.55, 0.8, 0.25]], [12.4, 93, [0.55, 0.8, -0.1]], [35, 90, [-0.6, 0.8, 0]], [24, 78, [0, 0.8, 0.6]], [24, 105, [0, 0.8, -0.5]]]) l.push(Object.assign([[x, 34, z], 0xe8efff, 0, 0, 0], { pool: { at: [x, 33.6, z], reach: 19, k: 1.5, aim: unit(a), tight: 1.6, isle: true } }));
  return l;
}

// ---- one ship ------------------------------------------------------------------------
const SHARE = 7000;
const no = (name) => PARTS.findIndex((p) => p[0] === name), zoneOf = (z) => (z < ZONES[0] ? 0 : z < ZONES[1] ? 1 : z < ZONES[2] ? 2 : 3), MID = [-120, -42, 32, 120], FEEDS = ['deck1', 'deck2', 'deck2', 'deck3'];
const aboard = []; // the ships that are drawn in this frame
// `points`: the lamps that show (createLamps). `base`: what `bake` made for a ship that nobody has touched
export function shipLights(base, points) {
  const zones = new THREE.Vector4(1, 1, 1, 1), back = new THREE.Matrix4(), v = new THREE.Vector3(), eye = new THREE.Vector3(), unseen = -1; let seed = unseen, own = null, mark = '', hits = 0, jolt = 0, sunk = 0, t = 0; let stale = false; const jobs = [], touched = new Set(), out = new Set(), charge = [1, 1, 1, 1];
  const harm = (q) => { // lamps that stood where something went off are gone, and a few farther out
    const list = q.ht ?? [], key = `${list.length}|${list.at(-1)?.[2] ?? 0}|${q.tn ?? 0}`; if (key === mark) return; mark = key;
    const broken = ([x, y, z]) => list.some(([a, b, c, r, kind]) => { const d = Math.hypot(x - a, (y - b) * (kind ? 1 : 0.6), z - c); return d < r * 1.5 + 2 || (d < r * 4 + 6 && hash(x * 1.7 + z * 3.1 + y) < 0.45); }) || ((q.tn ?? 0) & 2 && y > 40) || ((q.tn ?? 0) & 1024 && x < -35 && y > DECK + 0.3 && Math.abs(z - 88) < 3);
    points.forEach((o) => o.userData.keep((at) => !broken(at))); const gone = base.list.filter((s) => broken(s.at)); if (!gone.length && !out.size) return;
    for (const l of base.list) { const g = gone.includes(l); if (g !== out.has(l)) { jobs.push([l, g ? -1 : 1, 0]); g ? out.add(l) : out.delete(l); } }
  };
  // Taking lamps out of the picture is spread over some frames, so that a hit costs no time that shows: so many cubes of the room in each, about half a millisecond
  const work = () => {
    if (!jobs.length && !touched.size && !stale) return; if (!own) { own = { sum: new Float32Array(base.sum), data: null }; return; } if (!own.data) { own.data = new Uint8Array(base.tex.image.data); return; }
    let left = SHARE; while (jobs.length) { const l = jobs[0], [lo, hi] = roomOf(l[0]), a = Math.max(lo[2], l[2]), one = (hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1), b = Math.min(hi[2] + 1, a + Math.max(1, Math.ceil(left / one))); left -= (b - a) * one + 60; pour(own.sum, l[0], l[1], a, b); for (let n = a; n < b; n++) touched.add(n); if (b > hi[2]) jobs.shift(); else l[2] = b; if (left <= 0) return; }
    for (const n of touched) { paint(own.sum, own.data, n, n + 1); touched.delete(n); stale = true; if ((left -= NX * NY) <= 0) return; }
    if (stale) { stale = false; own.tex ??= picture(own.data); own.tex.needsUpdate = true; }
  };
  let apart = 0; const dim = new THREE.Vector4();
  return {
    zones,
    // What the state of the ship means for its lamps. Everyone gets that state from the host, so the same lamps are dark for all
    update(o, q, dt, far, camera) {
      t += dt; harm(q); work(); const n = q.ht?.length ?? 0; if (n > hits && dt > 0) jolt = 1.6; hits = n; jolt = Math.max(0, jolt - dt); const works = (name) => (q.pt ? +q.pt[no(name)] / 9 : 1), a = works('engine1') + works('engine2'), dying = q.lo || q.br !== undefined; if (seed === unseen) { seed = ((q.i ?? 0) % 97) * 9.7; t = seed; if (dying && q.y < -3) sunk = 60; } if (dying) sunk += dt; // the same parts fail first for everyone, and one that comes into sight late is dark already
     
      for (let i = 0; i < 4; i++) {
        const feed = Math.min(works(FEEDS[i]), i === 3 ? works('bridge') + 0.3 : 1); let sound = a <= 0 ? 0.3 : clamp(0.35 + 0.65 * Math.min(1, a) - 0.25 * (a < 1.3 ? 1 : 0), 0, 1) * clamp(feed * 2.2, 0, 1);
        if (dying) sound *= clamp(1.15 - sunk / (6 + 9 * hash(seed + i) + (q.br === undefined ? 5 : clamp(Math.abs(MID[i] - q.br) / 14, 0, 9))), 0, 1); // one part after another goes dark, the one by the break first
        if (jolt > 0) sound = Math.min(sound, 0.45 + 0.35 * hash(i + hits)); if (q.y < -14) sound = 0;
        const bout = Math.sin(t * 0.9 + i * 2.3 + seed) + Math.sin(t * 0.37 + i * 5.1) * 0.7, quick = hash(Math.floor(t * 13) + i * 31), off = sound > 0.97 ? 0 : quick < (1 - sound) * (bout > 0.2 || jolt > 0 ? 0.85 : 0.12) ? 1 : 0; // it flickers in bouts
        const want = sound <= 0.02 ? 0 : (0.3 + 0.7 * sound) * (off ? 0.12 : 1); charge[i] += (want - charge[i]) * Math.min(1, dt * (want < charge[i] ? 30 : 14)); zones.setComponent(i, charge[i] < 0.004 ? 0 : charge[i]);
      }
      if (q.br === undefined) apart = 0; else apart = apart || dt <= 0 ? apart + dt : (q.fo ?? 0) > 0.1 ? 9 : dt; const left = clamp(1.15 - apart / 2, 0, 1), whole = left > 0, shown = far < 3500 && whole; // the picture of the light only fits a ship in one piece. When she breaks in two it goes out within two seconds, and the windows alone flicker on for a while
      const now = left < 1 ? dim.copy(zones).multiplyScalar(left) : zones;
      for (const p of points) { p.visible = shown; p.userData.power(now, ZONES); }
      if (whole && far < 3000 && dark() > 0.02 && q.y > -10) { o.updateWorldMatrix(true, false); const from = eye.copy(camera).applyMatrix4(back.copy(o.matrixWorld).invert()); aboard.push({ far, o, zones: now, tex: own?.tex ?? base.tex });
        const sea = (x, y, z, hex, reach, k, side) => { if (side) { const a = from.x - x, b = from.z - z, turn = Math.cos((56 * Math.PI) / 180), see = clamp((((a * side) * 0.829 - b * 0.559) / Math.hypot(a, b) - turn) * 12 + 0.5, 0, 1); k *= see; if (!see) return; } const p = now.getComponent(zoneOf(z)); if (p < 0.02) return; v.set(x, y, z).applyMatrix4(o.matrixWorld); if (v.y > 0.5) shine(v.x, v.y, v.z, hex, reach, k * p, true); }; // and the water, which has no such picture
        if (far < 1400) { sea(-17, 17, -158, 0xff2a1c, 30, 2.8, -1); sea(17, 17, -158, 0x1fff5e, 30, 2, 1); sea(2, 14, 170, 0xffe0b0, 36, 4); if (out.size < 60) for (const e of ELEVATORS.slice(0, 2)) sea(37, 13, e.z, 0xffb868, 44, 5); sea(-41, 14, 90, 0xffc27a, 36, 2.1); sea(-41, 14, -20, 0xffc27a, 36, 1.9); sea(38, 24, 90, 0xffc27a, 42, 3); } }
    },
    dispose() { own?.tex?.dispose(); own = null; },
  };
}
// Something else that has such a picture of its lamps, in the same room (a harbour): for this frame. o: where it stands, zones: how well its four parts burn
export function lendLight(o, tex, zones, far) { if (dark() > 0.02 && far < 3000) aboard.push({ o, tex, zones, far }); }
// Once a frame, when every ship has been drawn: the nearest are the ones whose lamps light what is on them
export function settleCarried() {
  const u = shared, night = dark(), lift = night / Math.max(0.25, shared.uDusk.value.g); aboard.sort((a, b) => a.far - b.far); const n = Math.min(CARRIED, aboard.length); u.uCarried.value = n;
  for (let i = 0; i < n; i++) { const s = aboard[i]; s.o.updateWorldMatrix(true, false); u.uAboard.value[i].copy(s.o.matrixWorld).invert(); u.uZones.value[i].copy(s.zones).multiplyScalar(lift * clamp((3000 - s.far) / 500, 0, 1)); u[`uLamps${i}`].value = s.tex; }
  aboard.length = 0;
}
