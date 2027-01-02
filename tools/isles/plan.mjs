// Finds the places for everything that is built on the islands and writes them into src/sim/homes.js: node tools/isles/plan.mjs [layouts, all if none is named]
// Run it again after any change to the shape of the islands (isles.js, landform.js, layouts.js, maps.js). Worked out once here and not in the game, so that
// every player has the same villages for certain, and so that single places can be looked at and moved by hand.
import { writeFileSync, readFileSync } from 'node:fs';
import { MAPS } from '../../src/sim/maps.js';
import { LAYOUTS } from '../../src/sim/layouts.js';
import { HOMES, COVES } from '../../src/sim/homes.js';
import { PADS } from '../../src/sim/isles.js';
import { buildTerrain } from '../../src/sim/terrain.js';
import { hash } from '../../src/sim/noise.js';
import { settle } from './towns.mjs';

const WANTED = process.argv.slice(2), wanted = (layout) => !WANTED.length || WANTED.includes(layout), had = { homes: { ...HOMES }, coves: { ...COVES } };
for (const k of Object.keys(HOMES)) { delete HOMES[k]; delete COVES[k]; } // the ground without them
let terrain = buildTerrain(), H = terrain.heightAt; const R = Math.round, all = {}, saved = {}, TAU = Math.PI * 2;
const slopeAt = (x, z, e = 6) => Math.hypot(H(x + e, z) - H(x - e, z), H(x, z + e) - H(x, z - e)) / (2 * e);
const level = (x, z, r) => { let a = Infinity, b = -Infinity; for (let k = 0; k < 8; k++) { const y = H(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r); a = Math.min(a, y); b = Math.max(b, y); } return [a, b - a]; };

function isles() {
  const { data: h, n, size } = terrain, half = ((n - 1) * size) / 2, seen = new Uint8Array(n * n), out = [];
  for (let q = 0; q < h.length; q++) {
    if (seen[q] || h[q] <= 0) continue; const cells = [q]; seen[q] = 1; for (let k = 0; k < cells.length; k++) for (const d of [1, -1, n, -n]) { const o = cells[k] + d; if (h[o] > 0 && !seen[o]) { seen[o] = 1; cells.push(o); } }
    const at = cells.map((c) => [(c % n) * size - half, Math.floor(c / n) * size - half]), set = new Set(cells); out.push({ at, ha: cells.length * 0.04, x: at.reduce((s, p) => s + p[0], 0) / at.length, z: at.reduce((s, p) => s + p[1], 0) / at.length, has: (x, z) => set.has(R((z + half) / size) * n + R((x + half) / size)) });
  }
  return out.filter((q) => q.ha >= 1.5).sort((a, b) => b.ha - a.ha || a.x - b.x);
}
// Places at the edge of the water, each with the way out to sea and how much sea is round it
function coast(isle) {
  const out = []; for (const [cx, cz] of isle.at) for (const [dx, dz] of [[0, 0], [10, 0], [0, 10], [10, 10]]) {
    const x = cx + dx - 5, z = cz + dz - 5, y = H(x, z); if (y < 0.2 || y > 3) continue; let sx = 0, sz = 0, sea = 0, wide = 0;
    for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU, c = Math.cos(a), s = Math.sin(a); for (const r of [18, 36]) if (H(x + c * r, z + s * r) < 0) { sx += c; sz += s; } for (const r of [70, 140, 220]) { wide++; if (H(x + c * r, z + s * r) < 0) sea++; } }
    const l = Math.hypot(sx, sz); if (l < 3) continue; out.push({ x, z, sx: sx / l, sz: sz / l, sea: sea / wide });
  } return out;
}
// A way for a lane from one place to another that goes round steep ground. Returns [x, z, x, z, ...] or null
function lane(isle, from, to, busy = []) {
  const S = 12, key = (i, j) => i * 4096 + j, I = (v) => R(v / S) + 2048, back = (i) => (i - 2048) * S, a = [I(from[0]), I(from[1])], b = [I(to[0]), I(to[1])], cost = new Map([[key(...a), 0]]), came = new Map(), open = [[0, ...a]], done = new Set();
  while (open.length) {
    let m = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[m][0]) m = k; const [[, i, j]] = open.splice(m, 1), k0 = key(i, j); if (done.has(k0)) continue; done.add(k0);
    if (i === b[0] && j === b[1]) { const p = [[...to]]; let c = came.get(k0); while (c) { p.push([back(c[0]), back(c[1])]); c = came.get(key(...c)); } p[p.length - 1] = [...from]; let q = p.reverse();
      for (let r = 0; r < 3; r++) q = q.map((v, t) => (t && t < q.length - 1 ? [(q[t - 1][0] + 2 * v[0] + q[t + 1][0]) / 4, (q[t - 1][1] + 2 * v[1] + q[t + 1][1]) / 4] : v)); return q.filter((_, t) => t % 2 === 0 || t === q.length - 1).flatMap(([x, z]) => [R(x), R(z)]); }
    const y = H(back(i), back(j)); for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const p = i + di, q = j + dj, x = back(p), z = back(q), h = H(x, z), goal = p === b[0] && q === b[1]; if (!goal && (h < 2.4 || busy.some(([bx, bz, r]) => Math.hypot(x - bx, z - bz) < r))) continue; const l = Math.hypot(di, dj) * S, up = Math.abs(h - y) / l, side = slopeAt(x, z); if (up > 0.34) continue;
      const c = cost.get(k0) + l * (1 + (up * 8) ** 2 + (side * 2.5) ** 2), k = key(p, q); if (c < (cost.get(k) ?? Infinity)) { cost.set(k, c); came.set(k, [i, j]); open.push([c + Math.hypot(p - b[0], q - b[1]) * S, p, q]); } }
    if (done.size > 9000) return null;
  } return null;
}
const deg = (sx, sz) => R((Math.atan2(sx, -sz) * 180) / Math.PI); // the way something faces, as a compass: 0 to -z, 90 to +x
const turn = (x, z, fx, fz) => deg(fx - x, fz - z);

// How far out a jetty from here has to go to have water under its end. 0: nowhere near enough
const reach = (c) => { for (let d = 8; d <= 64; d += 4) if (H(c.x + c.sx * d, c.z + c.sz * d) < -3) return d + 2; return 0; };
function landing(c) { const l = reach(c); return ['jetty', R(c.x - c.sx * 7), R(c.z - c.sz * 7), deg(c.sx, c.sz), l + 7]; }

function village(isle, many, rnd, bay) {
  let best = null, most = -Infinity; const shore = coast(isle).filter((c) => reach(c) > 0);
  for (const c of shore) {
    if (bay && Math.hypot(c.x - bay[0], c.z - bay[1]) > 190) continue; let s = -c.sea * 25, good = 0;
    for (let d = 30; d <= 90; d += 20) for (let t = -100; t <= 100; t += 25) { const x = c.x - c.sx * d - c.sz * t, z = c.z - c.sz * d + c.sx * t, y = H(x, z), k = slopeAt(x, z); if (y > 3 && y < 22 && k < 0.24) { good++; s += 2 - k * 4; } }
    s -= reach(c) * 0.15; if (good > 9 && s > most) { most = s; best = c; }
  }
  if (!best) return null; const c = best, parts = [landing(c)], roads = [], busy = [], free = (x, z, r, far = 0) => busy.every(([a, b, q]) => Math.hypot(a - x, b - z) > q + r + far), P = (d, t) => [c.x - c.sx * d - c.sz * t, c.z - c.sz * d + c.sx * t];
  const fits = (kind, x, z, steep = 0.3) => { const r = PADS[kind][0], [low, gap] = level(x, z, r); return low > 2.3 && gap / (2 * r) < steep && isle.has(x, z) && free(x, z, r + 1.5) && roads.every((q) => { for (let i = 0; i + 3 < q.length; i += 2) for (let k = 0; k <= 6; k++) if (Math.hypot(q[i] + ((q[i + 2] - q[i]) * k) / 6 - x, q[i + 1] + ((q[i + 3] - q[i + 1]) * k) / 6 - z) < r + 1.2) return false; return true; }); };
  const add = (kind, x, z, a, v = Math.floor(rnd() * 1000)) => { parts.push([kind, R(x), R(z), R(a), v]); busy.push([x, z, PADS[kind][0]]); };
  // The lane behind the beach, along the shore
  const line = []; for (const way of [-1, 1]) { const half = []; let was = null; for (let t = way < 0 ? -18 : 0; Math.abs(t) <= 40 + many * 11; t += way * 18) { let d = 0; for (d = 22; d < 90; d += 4) if (H(...P(d, t)) > 4.2) break; if (d >= 90) break; d += 4; if (was !== null) d = was + Math.max(-7, Math.min(7, d - was)); const p = P(d, t); if (H(...p) < 2.8 || H(...p) > 17 || slopeAt(...p) > 0.3 || !isle.has(...p)) break; was = d; half.push(p); } if (way < 0) line.push(...half.reverse()); else line.push(...half); }
  if (line.length < 3) return null; const near = line.reduce((a, b) => (Math.hypot(b[0] - c.x, b[1] - c.z) < Math.hypot(a[0] - c.x, a[1] - c.z) ? b : a));
  let L = line; for (let r = 0; r < 2; r++) L = L.map((v, i) => (i && i < L.length - 1 ? [(L[i - 1][0] + 2 * v[0] + L[i + 1][0]) / 4, (L[i - 1][1] + 2 * v[1] + L[i + 1][1]) / 4] : v));
  const hub = L[line.indexOf(near)]; roads.push(L.flat().map(R)); roads.push([...P(5, 0), ...hub].map(R));
  for (const [d, t] of [[13, 13], [15, -14], [12, 24]]) { const [x, z] = P(d, t); if (d === 12 && many < 6) continue; if (H(x, z) > 0.9 && free(x, z, 5)) add(d === 15 ? 'shed' : 'boathouse', x, z, deg(c.sx, c.sz)); }
  const spots = []; for (let i = 0; i < L.length - 1; i++) { const [ax, az] = L[i], [bx, bz] = L[i + 1], l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l; for (const k of [0.25, 0.75]) for (const side of [-1, 1]) spots.push([ax + (bx - ax) * k, az + (bz - az) * k, nx * side, nz * side]); }
  spots.sort((a, b) => Math.hypot(a[0] - hub[0], a[1] - hub[1]) - Math.hypot(b[0] - hub[0], b[1] - hub[1])); let got = 0;
  for (const [x, z, nx, nz] of spots) { if (got >= many) break; const kind = got === 1 && many > 4 ? 'long' : 'house', off = PADS[kind][0] + 3.6 + rnd() * 3, px = x + nx * off, pz = z + nz * off; if (!fits(kind, px, pz) || !free(px, pz, PADS[kind][0], 3 + rnd() * 5)) continue; add(kind, px, pz, deg(-nx, -nz) + (rnd() - 0.5) * 16); got++; }
  if (got < 2) return null;
  // A second row further up, each house with its own short way down to the lane
  for (let k = 0; k < 60 && got < many; k++) { const at = L[Math.floor(rnd() * L.length)], d = 34 + rnd() * 30, x = at[0] - c.sx * d, z = at[1] - c.sz * d; if (!fits('house', x, z) || !free(x, z, 7, 6)) continue; const way = lane(isle, at, [x + c.sx * 8, z + c.sz * 8], busy.map(([a, b, r]) => [a, b, r + 2])); if (!way) continue; roads.push(way); add('house', x, z, deg(c.sx, c.sz) + (rnd() - 0.5) * 24); got++; }
  const up = (kind, from, to, tries = 90) => { for (let k = 0; k < tries; k++) { const a = rnd() * TAU, r = from + rnd() * (to - from), x = hub[0] + Math.cos(a) * r, z = hub[1] + Math.sin(a) * r; if (!fits(kind, x, z, 0.2) || !free(x, z, PADS[kind][0], 9)) continue; const fx = hub[0] - x, fz = hub[1] - z, l = Math.hypot(fx, fz), R0 = PADS[kind][0] + 1.5, way = lane(isle, hub, [x + (fx / l) * R0, z + (fz / l) * R0], busy.map(([p, q, s]) => [p, q, s + 2])); if (!way) continue; roads.push(way); add(kind, x, z, deg(fx, fz)); return [x, z]; } return null; };
  if (many >= 6) up('chapel', 45, 130);
  if (many >= 4) { const f = up('barn', 90, isle.ha > 30 ? 260 : 170); if (f) { for (let k = 0, n = 0; k < 40 && n < 3; k++) { const a = rnd() * TAU, r = 30 + rnd() * 34, x = f[0] + Math.cos(a) * r, z = f[1] + Math.sin(a) * r, w = 24 + R(rnd() * 16), d = 20 + R(rnd() * 12), q = Math.hypot(w, d) / 2; const [low, gap] = level(x, z, q); if (low < 3.5 || gap / (2 * q) > 0.26 || !free(x, z, q * 0.8) || roads.some((o) => { for (let i = 0; i < o.length; i += 2) if (Math.hypot(o[i] - x, o[i + 1] - z) < q * 0.9) return true; return false; })) continue; parts.push(['field', R(x), R(z), R(rnd() * 180), w, d]); busy.push([x, z, q * 0.8]); n++; } for (let k = 0; k < 20; k++) { const a = rnd() * TAU, x = f[0] + Math.cos(a) * 21, z = f[1] + Math.sin(a) * 21; if (fits('house', x, z)) { add('house', x, z, turn(x, z, ...f)); break; } } } }
  return { k: 'village', x: R(hub[0]), z: R(hub[1]), parts, roads, hub, busy };
}
const away = (x, z, r, others) => others.every((q) => q.parts.every((p) => Math.hypot(p[1] - x, p[2] - z) > r));
function light(isle, rnd, home, alone, others = []) {
  const c = coast(isle).filter((q) => !home || Math.hypot(q.x - home.x, q.z - home.z) > 170); let best = null, most = -Infinity;
  for (const q of c) for (const d of [16, 24, 34, 46]) { const x = q.x - q.sx * d, z = q.z - q.sz * d, [low, gap] = level(x, z, 9); if (low < 4 || gap > 4.5 || !away(x, z, 60, others)) continue; const s = q.sea * 60 + Math.min(low, 34) * 0.5 - gap * 5 - d * 0.1; if (s > most) { most = s; best = [x, z, q]; } }
  if (!best) return null; const [x, z, q] = best, parts = [['light', R(x), R(z), deg(q.sx, q.sz), Math.floor(rnd() * 1000)]], roads = [], busy = [[x, z, 9]]; let house = null;
  for (let k = 0; k < 24 && !house; k++) { const a = rnd() * TAU, px = x + Math.cos(a) * 21, pz = z + Math.sin(a) * 21, [low, gap] = level(px, pz, 7); if (low > 3 && gap < 4.5) { house = [px, pz]; parts.push(['house', R(px), R(pz), turn(px, pz, x, z), 7]); busy.push([px, pz, 7]); } }
  for (let k = 0; k < 24; k++) { const a = rnd() * TAU, px = x + Math.cos(a) * 17, pz = z + Math.sin(a) * 17, [low, gap] = level(px, pz, 4); if (low > 3 && gap < 2.5 && (!house || Math.hypot(px - house[0], pz - house[1]) > 13)) { parts.push(['hut', R(px), R(pz), turn(px, pz, x, z), 3]); busy.push([px, pz, 4]); break; } }
  const l = Math.hypot(q.sx, q.sz), door = [x - (q.sx / l) * 10.5, z - (q.sz / l) * 10.5];
  if (home) { const way = lane(isle, home.hub, door, [...home.busy, ...busy].map(([a, b, r]) => [a, b, r + 1.5])); if (way) roads.push(way); }
  else if (alone) { const land = coast(isle).filter((p) => reach(p) > 0 && slopeAt(p.x - p.sx * 14, p.z - p.sz * 14) < 0.3).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, 400); for (let k = 0; k < land.length; k += 7) { const way = lane(isle, [land[k].x - land[k].sx * 22, land[k].z - land[k].sz * 22], door, busy.map(([a, b, r]) => [a, b, r + 1.5])); if (way) { parts.push(landing(land[k])); roads.push([R(land[k].x - land[k].sx * 5), R(land[k].z - land[k].sz * 5), ...way]); break; } } }
  return { k: 'light', x: R(x), z: R(z), parts, roads, busy };
}
function mast(isle, rnd, home, others = []) {
  const top = isle.at.map(([x, z]) => { const [low, gap] = level(x, z, 12); return [x, z, low - gap * 2.2, low]; }).filter((q) => q[3] > 4).filter(([x, z]) => !home || Math.hypot(x - home.x, z - home.z) > 110).filter(([x, z]) => away(x, z, 45, others)).sort((a, b) => b[2] - a[2]);
  for (const [x, z] of top.slice(0, 60)) { const a = rnd() * TAU, hx = x + Math.cos(a) * 13, hz = z + Math.sin(a) * 13, parts = [['mast', x, z, R(rnd() * 120), Math.floor(rnd() * 1000)], ['hut', R(hx), R(hz), turn(hx, hz, x, z), 5]], way = home && lane(isle, home.hub, [x - 9, z - 9], home.busy.map(([p, q, r]) => [p, q, r + 2])); if (home && !way) continue; return { k: 'mast', x, z, parts, roads: way ? [way] : [], busy: [[x, z, 12]] }; } return null;
}

for (const map of Object.keys(MAPS)) for (const layout of Object.keys(LAYOUTS)) {
  if (!wanted(layout)) { saved[map + layout] = had.coves[map + layout] ?? []; all[map + layout] = had.homes[map + layout] ?? []; continue; }
  const { style } = LAYOUTS[layout];
  terrain.use(map, layout); const list = [], bays = LAYOUTS[layout].land[map].bays ?? [], coves = [];
  // First some gentle ground by the water for each island that is large enough for people to live on
  for (const isle of isles()) {
    if (isle.ha < 2.6) continue; const size = Math.min(0.62, 0.2 + isle.ha * 0.016), old = bays.filter((b) => isle.has(b[0], b[1])), many = isle.ha > 45 ? (old.length ? 1 : 2) : old.length ? 0 : 1, shore = coast(isle).filter((c) => reach(c) > 0);
    for (let k = 0; k < many; k++) { let best = null, least = Infinity; for (const c of shore) { const d = 75 * size + 12, x = c.x - c.sx * d, z = c.z - c.sz * d; if ([...old, ...coves].some((b) => Math.hypot(b[0] - x, b[1] - z) < 560)) continue; let s = c.sea * 40 + reach(c) * 0.3, n = 0; for (let u = 20; u <= 200 * size + 40; u += 20) for (let v = -100 * size - 20; v <= 100 * size + 20; v += 20) { const y = H(c.x - c.sx * u - c.sz * v, c.z - c.sz * u + c.sx * v); n++; s += y < 0 ? 2.2 : y * 0.045; } if (s < least) { least = s; best = [R(x), R(z), +Math.atan2(c.sx, -c.sz).toFixed(2), +size.toFixed(2)]; } } if (best) coves.push(best); }
  }
  if (coves.length) { COVES[map + layout] = coves; terrain = buildTerrain(); terrain.use(map, layout); H = terrain.heightAt; }
  for (const [i, isle] of isles().entries()) {
    const like = terrain.fine.isles.reduce((a, b) => (Math.hypot(b.x - isle.x, b.z - isle.z) < Math.hypot(a.x - isle.x, a.z - isle.z) ? b : a)).kind;
    let seed = Math.floor(hash(R(isle.x / 40), R(isle.z / 40), 5) * 2147480000) + 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), bay = bays.find((b) => isle.has(b[0], b[1])), role = (i + (map.length % 2)) % 3;
    if (style) {
      const made = settle(style, { H, level, slopeAt, coast, reach, lane, deg }, isle, like, rnd, { bay, index: i, list }); list.push(...made); const home = made[0]?.hub ? made[0] : null; if (isle.ha > 12 || role !== 2 || !made.length) { const l = light(isle, rnd, home, !home, list); if (l) list.push(l); } if (isle.ha > 40) { const m = mast(isle, rnd, home, list); if (m) list.push(m); } for (const q of list) for (const p of q.parts) p[0] = { house: style === 'south' ? 's_house3' : 'a_cape0', hut: style === 'south' ? 's_hut' : 'a_shed' }[p[0]] ?? p[0]; continue;
    }
    const many = bay || isle.ha > 40 ? 10 : isle.ha > 12 ? 7 : isle.ha > 5 ? 4 : 3; let home = null;
    if (bay || (like !== 'bare' && (like !== 'dunes' || isle.ha > 6) && (isle.ha > 10 || role !== 1))) home = village(isle, many, rnd, bay) ?? (bay && village(isle, many, rnd));
    if (home) list.push(home); if (home && isle.ha > 45) { const second = (() => { const far = { ...isle, at: isle.at.filter(([x, z]) => Math.hypot(x - home.x, z - home.z) > 480) }; return far.at.length > 300 ? village(far, 5, rnd) : null; })(); if (second) { const way = lane(isle, home.hub, second.hub, [...home.busy, ...second.busy].map(([a, b, r]) => [a, b, r + 1.5])); if (way) second.roads.push(way); list.push(second); } }
    if (isle.ha > 12 || role !== 2) { const l = light(isle, rnd, home, !home, list); if (l) list.push(l); } if (isle.ha > 40 || (isle.ha > 4 && role !== 1)) { const m = mast(isle, rnd, home, list); if (m) list.push(m); }
  }
  saved[map + layout] = coves; for (const q of list) { delete q.hub; delete q.busy; } all[map + layout] = list; console.log(map, layout, list.map((q) => `${q.k} ${q.parts.length}/${q.roads.length}`).join(', '));
}
const file = new URL('../../src/sim/homes.js', import.meta.url), head = readFileSync(file, 'utf8').split('export const COVES')[0], tail = readFileSync(file, 'utf8').split('// end of the list\n')[1];
writeFileSync(file, `${head}export const COVES = ${JSON.stringify(saved).replace(/"(\w+)":/g, '\n  $1: ').replace('}', ',\n}').replace(/,(?=[-\d[])/g, ', ')};
export const HOMES = {\n${Object.entries(all).map(([k, l]) => `  ${k}: [\n${l.map((q) => `    ${JSON.stringify(q).replace(/"(\w+)":/g, '$1:').replace(/"/g, "'")},\n`).join('')}  ],\n`).join('')}};\n// end of the list\n${tail}`);
