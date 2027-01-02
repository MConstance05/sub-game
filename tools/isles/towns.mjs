// Towns of the Mediterranean and the American islands, for plan.mjs. South: a harbour with a quay, houses that climb the slope row above row, the church over them, villas, a mill and chapels
// outside. West: a straight main street with a store, a diner and a church, houses on lawns behind it, a wharf with sheds, farms, and rows of houses on posts behind the dunes.
// `k`: what plan.mjs lends: { H, level, slopeAt, coast, reach, lane, deg }. A place found here is { k, x, z, parts, roads, made, trees, hub, busy }
import { PADS, WAYS } from '../../src/sim/isles.js';

const R = Math.round, TAU = Math.PI * 2, LANE = 0, PAVED = 1, STREET = 2, ROADWAY = 3;
function place(k, isle, rnd) {
  const q = { parts: [], roads: [], made: [], trees: [], busy: [] };
  q.free = (x, z, r) => q.busy.every(([a, b, s]) => Math.hypot(a - x, b - z) > s + r);
  q.road = (line, kind) => { q.roads.push(line.map(R)); q.made.push(kind); };
  q.clear = (x, z, r) => q.roads.every((l, e) => { for (let i = 0; i + 3 < l.length; i += 2) { const dx = l[i + 2] - l[i], dz = l[i + 3] - l[i + 1], n = Math.ceil(Math.hypot(dx, dz) / 3); for (let t = 0; t <= n; t++) if (Math.hypot(l[i] + (dx * t) / n - x, l[i + 1] + (dz * t) / n - z) < r + WAYS[q.made[e]]) return false; } return true; });
  q.dry = (x, z, r, steep) => { const [low, gap] = k.level(x, z, r); return low > 2.2 && gap / (2 * r) < steep && isle.has(x, z); };
  // `r`: how much room it takes among others, where houses stand closer than their level ground
  q.put = (kind, x, z, a, { steep = 0.42, r = PADS[kind][0], near = 0.6 } = {}) => { if (!q.dry(x, z, r, steep) || !q.free(x, z, r) || !q.clear(x, z, Math.min(r, PADS[kind][0]) * 0.86 + near)) return false; q.parts.push([kind, R(x), R(z), R(a), Math.floor(rnd() * 1000)]); q.busy.push([x, z, r]); return true; };
  q.tree = (name, x, z, s) => { if (k.H(x, z) < 2.4 || !isle.has(x, z) || !q.clear(x, z, 1.2)) return; for (const p of q.parts) if (p[0] !== 'quay' && p[0] !== 'jetty' && p[0] !== 'field' && Math.hypot(p[1] - x, p[2] - z) < (PADS[p[0]]?.[0] ?? 2.5) * 0.85 + 1) return; if (q.trees.some((o) => Math.hypot(o[1] - x, o[2] - z) < 3.5)) return; q.trees.push([name, +x.toFixed(1), +z.toFixed(1), +s.toFixed(2)]); };
  q.way = (from, to, kind, own = null) => { const l = k.lane(isle, from, to, q.busy.filter((b) => b !== own).map(([a, b, r]) => [a, b, r + 2.5])); if (l) q.road(l, kind); return !!l; };
  q.car = (x, z, a, n = Math.floor(rnd() * 9)) => { if (k.H(x, z) > 1.2 && !q.parts.some((p) => p[0].startsWith('car') && Math.hypot(p[1] - x, p[2] - z) < 5)) q.parts.push([`car${n}`, +x.toFixed(1), +z.toFixed(1), R(a), 0]); };
  return q;
}
// The best place by the water: gentle ground behind it, a sheltered shore, and water for boats close by. `long`: how straight the shore has to be there
function site(k, isle, long, deep, avoid = []) {
  let best = null, most = -Infinity; const shore = k.coast(isle).filter((c) => k.reach(c) > 0);
  for (const c of shore) {
    if (avoid.some(([x, z, r]) => Math.hypot(c.x - x, c.z - z) < r)) continue; let s = -c.sea * 30 - k.reach(c) * 0.3, good = 0;
    for (let d = 20; d <= deep; d += 20) for (let t = -long; t <= long; t += 25) { const x = c.x - c.sx * d - c.sz * t, z = c.z - c.sz * d + c.sx * t, y = k.H(x, z), e = k.slopeAt(x, z); if (y > 1.6 && y < 60 && e < 0.38) { good++; s += 2 - e * 2.5; } else s -= 1; }
    for (let t = -long * 0.5; t <= long * 0.5; t += 15) { const y = k.H(c.x - c.sz * t, c.z + c.sx * t); s -= Math.abs(y - 1) * 0.8; }
    if (good > 7 && s > most) { most = s; best = c; }
  }
  return best;
}
const frame = (c) => ({ P: (d, t) => [c.x - c.sx * d - c.sz * t, c.z - c.sz * d + c.sx * t] });

// ---- Mediterranean -----------------------------------------------------------------------------
export function southTown(k, isle, many, rnd, avoid) {
  const long = many > 16 ? 86 : many > 8 ? 58 : 34, c = site(k, isle, long * 0.9, many > 16 ? 140 : 100, avoid); if (!c) return null; const q = place(k, isle, rnd), { P } = frame(c), a = k.deg(c.sx, c.sz), deep = many > 8 ? 24 : 14, edge = -5; // its edge stands a little way out, where the water begins
  const [qx, qz] = P(edge, 0); q.parts.push(['quay', R(qx), R(qz), a, long, deep]); for (let t = -long / 2; t <= long / 2; t += 6) for (let d = 3; d <= deep; d += 6) q.busy.push([...P(edge + d, t), 2.5]);
  const back = edge + deep, pick = (l) => l[Math.floor(rnd() * l.length)], rows = []; let got = 0;
  // Row above row: a paved lane along the slope, houses on its upper side that look over the roofs below them out to sea
  const HOUSES = ['s_house0', 's_house1', 's_house2', 's_house3', 's_house4'], count = many > 16 ? 5 : many > 8 ? 3 : 2;
  for (let r = 0; r < count; r++) {
    const d0 = back + (many > 8 ? (r ? -1 : -4.5) : 3.2) + r * 20.5, half = (long / 2 + 6) * (r === 0 ? 1 : 1.12 - r * 0.10) + rnd() * 8, line = []; for (let t = -half; t <= half; t += 12) { const p = P(d0 + 3.5 * Math.sin(t / 31 + r * 1.7) * Math.min(1, r), t); if (k.H(...p) > (r ? 2.4 : 0.6) && k.slopeAt(...p) < 0.55 && isle.has(...p)) line.push(p); else if (t > 0) break; else line.length = 0; } if (line.length < 3) break;
    if (r || many < 9) q.road(line.flat(), PAVED); rows.push({ d0, line }); // the first one is the square itself
  }
  if (!rows.length) return null; const hub = rows[0].line[Math.floor(rows[0].line.length / 2)];
  for (const t of many > 16 ? [-long * 0.36, 2, long * 0.38] : [long * 0.12]) { const line = []; for (let i = 0; i < rows.length; i++) line.push(...P(rows[i].d0 + (i === rows.length - 1 ? 1 : 0), t + i * 3)); if (rows.length > 1) q.road(line, PAVED); } // and ways up between them
  q.put('s_store', ...P(back - 2.6, -long / 2 - 9), a + 90, { near: 0 });
  for (const [i, row] of rows.entries()) {
    const d = row.d0 + 9.2, w = Math.hypot(row.line.at(-1)[0] - row.line[0][0], row.line.at(-1)[1] - row.line[0][1]) / 2 + 4; if (i === 0) { const tavern = (list) => many > 6 && list.some((t) => q.put('s_taverna', ...P(d + (many > 16 ? 4.4 : many > 8 ? 6.5 : 0.8), t), a, { r: 7.6, steep: many > 16 ? 0.6 : 0.3 })); tavern([-7, -11, -3, 6]); if (many > 16) tavern([19, 23, 27, 15]); }
    for (let t = -w; t <= w && got < many; t += 2) { const kind = pick(HOUSES), wob = (rnd() - 0.5) * 3; if (q.put(kind, ...P(d + wob + (i ? 3.5 * Math.sin(t / 31 + i * 1.7) : 0), t), a + (rnd() - 0.5) * 14, { r: 5.9 + rnd() * 0.5, steep: 0.5 })) { got++; if (rnd() < 0.18) t += 7; } }
  }
  if (got < 2) return null; const top = rows.at(-1).d0;
  if (many > 4) for (const t of [0, 22, -22, 44, -44]) { let done = false; for (const d of [26, 34, 44, 18]) { const p = P(top + d, t); if (q.put('s_church', ...p, a, { steep: 0.4 })) { q.way(rows.at(-1).line[Math.floor(rows.at(-1).line.length / 2)], P(top + d - 10.5, t), PAVED, q.busy.at(-1)); for (const s of [-1, 1]) for (const e of [0, 6, 12]) q.tree('cypress', ...P(top + d + e - 4, t + s * 11.5), 0.7 + rnd() * 0.25); done = true; break; } } if (done) break; }
  const out = (kind, from, to, steep, tries = 120) => { for (let i = 0; i < tries; i++) { const g = rnd() * TAU, r = from + rnd() * (to - from), x = hub[0] + Math.cos(g) * r, z = hub[1] + Math.sin(g) * r, pad = PADS[kind][0]; if (k.H(x, z) < 5 || !q.free(x, z, pad + 5) || !q.dry(x, z, pad, steep)) continue; const gx = k.H(x + 20, z) - k.H(x - 20, z), gz = k.H(x, z + 20) - k.H(x, z - 20), l = Math.hypot(gx, gz) || 1, down = k.deg(-gx / l, -gz / l), own = [x, z, pad], before = q.busy.length; q.busy.push(own); const e = [x + (gx / l) * (pad + 2), z + (gz / l) * (pad + 2)]; if (!q.way(hub, e, LANE, own)) { q.busy.length = before; continue; } q.parts.push([kind, R(x), R(z), down, Math.floor(rnd() * 1000)]); return [x, z, down]; } return null; };
  const shade = (p, n, r) => { if (p) for (let i = 0; i < n; i++) { const g = rnd() * TAU, e = r + rnd() * 7; q.tree(rnd() < 0.55 ? 'cypress' : rnd() < 0.5 ? 'umbrella' : 'olive', p[0] + Math.cos(g) * e, p[1] + Math.sin(g) * e, 0.7 + rnd() * 0.35); } };
  if (many > 16) { for (let t = long / 2 + 24; t < long / 2 + 90; t += 8) if (q.put('s_hotel', ...P(34, t), a, { steep: 0.32 })) { const [x, z] = P(34 - 17, t); q.way(rows[0].line.at(-1), [x, z], PAVED, q.busy.at(-1)); for (const s of [-15, -9, -3, 3, 9, 15]) q.tree('palm', ...P(14, t + s), 0.85 + rnd() * 0.3); break; } }
  const villas = many > 16 ? 4 : many > 8 ? 2 : 1; for (let i = 0; i < villas; i++) shade(out(i % 2 ? 's_villa1' : 's_villa0', 90, many > 16 ? 300 : 210, 0.36), 9, 13); if (many > 8) { const m = (() => { let best = null, h = 0; for (let i = 0; i < 400; i++) { const g = rnd() * TAU, r = 70 + rnd() * 170, x = hub[0] + Math.cos(g) * r, z = hub[1] + Math.sin(g) * r, y = k.H(x, z); if (y > h && y < 75 && q.free(x, z, 12) && q.dry(x, z, 7, 0.28)) { h = y; best = [x, z]; } } return best; })(); if (m) { const own = [...m, 6]; q.busy.push(own); if (q.way(hub, [m[0], m[1] + 8], LANE, own)) q.parts.push(['s_mill', R(m[0]), R(m[1]), a, 3]); } }
  for (let i = 0; i < many / 7; i++) { const t = (rnd() < 0.5 ? -1 : 1) * (long / 2 - 3 - rnd() * 16), p = P(back + 0.2, t); q.car(...p, a + 90 + (rnd() < 0.5 ? 180 : 0), rnd() < 0.3 ? 9 : rnd() < 0.7 ? 0 : 1); }
  for (let i = 0; i < many / 6; i++) out('s_hut', 70, 240, 0.4, 40);
  for (let t = -long / 2 + 5; t <= long / 2 - 4; t += 9.5) { const [x, z] = P(back - 0.9, t); q.trees.push([many > 16 ? 'palm' : 'olive', +x.toFixed(1), +z.toFixed(1), +(0.72 + rnd() * 0.2).toFixed(2)]); }
  for (let i = 0; i < many * 1.5; i++) { const d = back + rnd() * (top + 20), t = (rnd() - 0.5) * (long + 40); q.tree(rnd() < 0.5 ? 'cypress' : rnd() < 0.6 ? 'olive' : 'palm', ...P(d, t), 0.5 + rnd() * 0.4); }
  return { k: 'village', x: R(hub[0]), z: R(hub[1]), hub, ...bare(q) };
}
// A chapel or a mill by itself on a height, with a landing below
export function southAlone(k, isle, rnd, avoid) {
  const q = place(k, isle, rnd); let best = null, most = -Infinity; for (const [x, z] of isle.at) { if (avoid.some(([a, b, r]) => Math.hypot(a - x, b - z) < r)) continue; const [low, gap] = k.level(x, z, 9), s = Math.min(low, 40) - gap * 4; if (low > 4 && gap < 5 && s > most) { most = s; best = [x, z]; } } if (!best) return null;
  const shore = k.coast(isle).filter((c) => k.reach(c) > 0).sort((a, b) => Math.hypot(a.x - best[0], a.z - best[1]) - Math.hypot(b.x - best[0], b.z - best[1])), c = shore[0], a = c ? k.deg(c.sx, c.sz) : 0; q.parts.push([isle.ha > 3 ? 's_church' : 's_mill', R(best[0]), R(best[1]), a, 3]); q.busy.push([...best, 9]);
  for (let i = 0; i < 90; i += 6) { const s = shore[i]; if (!s) break; const way = k.lane(isle, [s.x - s.sx * 18, s.z - s.sz * 18], [best[0] + s.sx * 11, best[1] + s.sz * 11], q.busy); if (way) { q.parts.push(jetty(k, s)); q.road([s.x - s.sx * 5, s.z - s.sz * 5, ...way], LANE); break; } } for (let i = 0; i < 7; i++) { const g = rnd() * TAU; q.tree('cypress', best[0] + Math.cos(g) * 13, best[1] + Math.sin(g) * 13, 0.6 + rnd() * 0.3); } return { k: 'chapel', x: R(best[0]), z: R(best[1]), ...bare(q) };
}
const bare = ({ parts, roads, made, trees, busy }) => ({ parts, roads, made, trees, busy });
const jetty = (k, c, more = 0) => ['jetty', R(c.x - c.sx * 7), R(c.z - c.sz * 7), k.deg(c.sx, c.sz), k.reach(c) + 7 + more];

// ---- American ----------------------------------------------------------------------------------
// Where a straight street lies best: as level as can be, along the shore or up from it
function street(k, isle, long, c) {
  let best = null, least = Infinity; const { P } = frame(c); for (let d = 42; d <= 130; d += 8) for (let s = -60; s <= 60; s += 20) for (let g = -0.5; g <= 0.51; g += 0.125) {
    const [x, z] = P(d, s), ux = -c.sz * Math.cos(g) - c.sx * Math.sin(g), uz = c.sx * Math.cos(g) - c.sz * Math.sin(g); let cost = d * 0.12, was = null; for (let t = -long / 2; t <= long / 2 && cost < least; t += 12) for (const o of [0, -26, 26]) { const px = x + ux * t - uz * o, pz = z + uz * t + ux * o, y = k.H(px, pz); if (y < 3 || !isle.has(px, pz)) cost += o ? 14 : 400; if (!o) { if (was !== null) { const up = Math.abs(y - was) / 12; cost += up > 0.14 ? 60 : up * 60; } was = y; } cost += k.slopeAt(px, pz) * 14; }
    if (cost < least) { least = cost; best = { x, z, ux, uz, long, cost }; }
  } return best;
}
export function westTown(k, isle, many, rnd, avoid) {
  const c = site(k, isle, 80, 130, avoid); if (!c) return null; const q = place(k, isle, rnd), { P } = frame(c); let s = null; for (const l of many > 14 ? [250, 200, 150, 110] : many > 6 ? [150, 110, 80] : [80, 60]) { s = street(k, isle, l, c); if (s && s.cost < 260) break; } if (!s || s.cost > 600) return null;
  const A = (t, o) => [s.x + s.ux * t - s.uz * o, s.z + s.uz * t + s.ux * o], half = s.long / 2, sea = (() => { const p = A(0, 30), m = A(0, -30); return Math.hypot(p[0] - c.x, p[1] - c.z) < Math.hypot(m[0] - c.x, m[1] - c.z) ? 1 : -1; })(), faces = (o) => k.deg(s.uz * Math.sign(o), -s.ux * Math.sign(o)); // towards the street
  const main = many > 6 ? STREET : ROADWAY, off = WAYS[main] + 2.2, line = []; for (let t = -half; t <= half + 0.1; t += s.long / Math.round(s.long / 16)) line.push(...A(t, 0)); q.road(line, main); const hub = A(0, 0);
  // Down to the wharf
  const J = jetty(k, c, many > 6 ? 12 : 0); q.parts.push(J); for (let d = -4; d < 12; d += 5) q.busy.push([...P(d, 0), 4.5]); const foot = P(6, 0), cross = (() => { let best = 0, l = Infinity; for (let t = -half + 20; t <= half - 20; t += 5) { const e = Math.hypot(A(t, 0)[0] - foot[0], A(t, 0)[1] - foot[1]); if (e < l) { l = e; best = t; } } return best; })(); { const own = q.busy.slice(), l = k.lane(isle, A(cross, 0), P(15, 0), []); q.road(l ? [...l, ...foot] : [...A(cross, 0), ...foot], ROADWAY); q.busy = own; }
  for (const [d, t, kind] of [[11, 11, 'a_shack0'], [12, -11.5, 'a_shack1'], [13, 23, 'a_shack1'], [14, -24, 'a_shack0'], [27, 13, 'a_shed']].slice(0, many > 14 ? 5 : many > 6 ? 3 : 1)) { const p = P(d, t); if (k.H(...p) > 0.9 && q.free(...p, 4) && q.clear(...p, 4)) { q.parts.push([kind, R(p[0]), R(p[1]), k.deg(c.sx, c.sz), 1]); q.busy.push([...p, 5.5]); } }
  // The second street, and the ways between them
  const rows = [[0, off]]; if (many > 14) { const o = -sea * 62; let ok = 0; for (let t = -half * 0.8; t <= half * 0.8; t += 12) if (k.H(...A(t, o)) > 3 && k.slopeAt(...A(t, o)) < 0.3 && isle.has(...A(t, o))) ok++; if (ok > (half * 1.6) / 12 - 2) { const l = []; for (let t = -half * 0.8; t <= half * 0.8 + 0.1; t += 16) l.push(...A(t, o)); q.road(l, ROADWAY); rows.push([o, WAYS[ROADWAY] + 3]); for (const t of [-half * 0.72, half * 0.72]) q.road([...A(t, 0), ...A(t, o * 0.5), ...A(t, o)], ROADWAY); } }
  const set = (kind, t, side, o = 0, more = 0, r = PADS[kind][0]) => { const d = (o ? rows[1][1] : off) + PADS[kind][1] * 0 + { a_store: 9.2, a_diner: 9.6, a_motel: 11.8, a_church: 9, a_tower: 9 }[kind] + more; return q.put(kind, ...A(t, o + side * d), faces(side), { r, steep: 0.3, near: -1.5 }); };
  const near = (kind, side, more = 0) => { for (let e = 0; e < half; e += 6) for (const t of [cross + 20 + e, cross - 20 - e]) if (Math.abs(t) < half - 8 && set(kind, t, side, 0, more)) return t; return null; };
  if (many > 4) near('a_store', -sea); if (many > 6) near('a_diner', sea); if (many > 6) near('a_church', -sea, 4); if (many > 14) { near('a_store', sea); for (const t of [half + 8, -half - 8, half - 22, 22 - half]) if (set('a_motel', t, sea, 0, 2)) break; }
  // Houses on lawns, each a little way back from the road, with trees before them
  let got = 0; const HOMES = ['a_cape0', 'a_farm1', 'a_farm2', 'a_cape1', 'a_farm0', 'a_cape0']; for (const [o, d] of rows) for (let t = -half * (o ? 0.8 : 1) + 6; t <= half * (o ? 0.8 : 1) && got < many; t += 3) for (const side of [-1, 1]) { const kind = HOMES[Math.floor(rnd() * 6)], w = PADS[kind][0]; if (rnd() < 0.35) continue; const e = d + 11.5 + rnd() * 3; if (q.put(kind, ...A(t, o + side * e), faces(side) + (rnd() - 0.5) * 5, { r: w + 1.2 + rnd() * 2, steep: 0.3 })) { got++; const g = t + (rnd() < 0.5 ? -1 : 1) * (w + 1.9), D = A(g, o + side * (e + 1)); if (rnd() < 0.7 && q.busy.slice(0, -1).every(([a, b, r]) => Math.hypot(a - D[0], b - D[1]) > r + 1.5)) { q.road([...A(g, o + side * (d - 4)), ...A(g, o + side * (e - 4)), ...A(g, o + side * (e + 3))], LANE); q.busy.push([...D, 1.8]); if (rnd() < 0.75) q.car(...A(g, o + side * (e - rnd() * 3)), faces(side) + (rnd() < 0.6 ? 180 : 0) + (rnd() - 0.5) * 6); } for (const [u, v] of [[-w - 1, e - 9], [w + 1, e - 8.5], [-w, e + 11], [w - 2, e + 12]]) if (rnd() < 0.62) q.tree(rnd() < 0.6 ? 'maple' : rnd() < 0.5 ? 'birch' : 'conifer', ...A(t + u, o + side * v), 0.75 + rnd() * 0.5); } }
  if (main === STREET) for (let t = -half + 7; t < half; t += 17) for (const side of [-1, 1]) { const [x, z] = A(t, side * 5.95); if (Math.abs(t - cross) > 9 && q.roads.every((l, e) => e === 0 || q.made[e] === LANE || l.every((_, i) => i % 2 || Math.hypot(l[i] - x, l[i + 1] - z) > 7))) q.trees.push(['maple', +x.toFixed(1), +z.toFixed(1), +(0.5 + rnd() * 0.12).toFixed(2)]); } if (main === STREET) for (let t = -half + 9.3; t < half - 8; t += 6.2) for (const side of [-1, 1]) if (Math.abs(t - cross) > 11 && rnd() < 0.5 - Math.abs(t - cross) / s.long * 0.5) q.car(...A(t, side * 4.1), k.deg(s.ux * side, s.uz * side) + 180 * 0 + (rnd() - 0.5) * 3);
  if (many > 6) { let best = null, h = -1; for (let i = 0; i < 300; i++) { const t = (rnd() - 0.5) * s.long, o = -sea * (45 + rnd() * 90), p = A(t, o), y = k.H(...p); if (y > h && q.free(...p, 9) && q.clear(...p, 9) && q.dry(...p, 7, 0.25)) { h = y; best = p; } } if (best) { q.parts.push(['a_tower', R(best[0]), R(best[1]), 0, 1]); q.busy.push([...best, 7]); } }
  if (got < 2) return null; farm(k, isle, q, hub, rnd, many > 14 ? 2 : many > 4 ? 1 : 0); return { k: 'village', x: R(hub[0]), z: R(hub[1]), hub, ...bare(q) };
}
function farm(k, isle, q, hub, rnd, many) {
  for (let i = 0, n = 0; i < 160 && n < many; i++) {
    const g = rnd() * TAU, r = 130 + rnd() * 230, x = hub[0] + Math.cos(g) * r, z = hub[1] + Math.sin(g) * r; if (!q.free(x, z, 46) || !q.dry(x, z, 11, 0.2)) continue; const e = rnd() * TAU, hx = x + Math.cos(e) * 27, hz = z + Math.sin(e) * 27; if (!q.dry(hx, hz, 8, 0.22)) continue;
    const before = q.busy.length; q.busy.push([x, z, 11], [hx, hz, 8]); const mx = (x + hx) / 2 - Math.sin(e) * 15, mz = (z + hz) / 2 + Math.cos(e) * 15; if (!q.way(hub, [mx, mz], ROADWAY)) { q.busy.length = before; continue; } n++; q.parts.push(['a_barn', R(x), R(z), k.deg(mx - x, mz - z), 2], ['a_farm0', R(hx), R(hz), k.deg(mx - hx, mz - hz), 4]);
    for (let j = 0, f = 0; j < 60 && f < 4; j++) { const b = rnd() * TAU, d = 42 + rnd() * 50, fx = x + Math.cos(b) * d, fz = z + Math.sin(b) * d, w = 34 + R(rnd() * 22), h = 28 + R(rnd() * 16), o = Math.hypot(w, h) / 2, [low, gap] = k.level(fx, fz, o); if (low < 3.2 || gap / (2 * o) > 0.16 || !q.free(fx, fz, o * 0.82) || !q.clear(fx, fz, o * 0.8)) continue; const t = R((e * 180) / Math.PI / 90) * 90 + R((e * 180) / Math.PI); q.parts.push(['field', R(fx), R(fz), t % 180, w, h]); q.busy.push([fx, fz, o * 0.82]); f++; }
    for (let j = 0; j < 8; j++) { const b = rnd() * TAU; q.tree('maple', hx + Math.cos(b) * 13, hz + Math.sin(b) * 13, 0.8 + rnd() * 0.4); }
  }
}
// Houses on posts in a row behind the dunes, one road, and boards over the sand to each
export function westBeach(k, isle, many, rnd, avoid) {
  const all = k.coast(isle).filter((c) => !avoid.some(([x, z, r]) => Math.hypot(c.x - x, c.z - z) < r)); let best = null, most = -Infinity; const long = many > 7 ? 150 : 80;
  for (let i = 0; i < all.length; i += 3) { const c = all[i], { P } = frame(c); let s = c.sea * 10; for (let t = -long / 2; t <= long / 2; t += 15) for (const d of [38, 60]) { const p = P(d, t), y = k.H(...p); s += y > 2.8 && y < 12 && isle.has(...p) ? 2 - k.slopeAt(...p) * 6 : -3; } if (s > most) { most = s; best = c; } } if (!best || most < 8) return null;
  const q = place(k, isle, rnd), { P } = frame(best), a = k.deg(best.sx, best.sz), line = []; for (let t = -long / 2; t <= long / 2; t += 15) { const p = P(61 + 5 * Math.sin(t / 40), t); if (k.H(...p) > 2.4 && isle.has(...p)) line.push(p); else if (t > 0) break; else line.length = 0; } if (line.length < 3) return null; q.road(line.flat(), ROADWAY); let got = 0;
  for (let t = -long / 2; t <= long / 2 && got < many; t += 4) for (const [d, turn] of [[45, 0], [76, 0]]) if (got < many && (d < 50 || rnd() < 0.3) && q.put(rnd() < 0.5 ? 'a_beach0' : 'a_beach1', ...P(d + 5 * Math.sin(t / 40) + (rnd() - 0.5) * 3, t), a + turn + (rnd() - 0.5) * 8, { r: 8 + rnd() * 4, steep: 0.3 })) got++;
  if (got < 2) return null; const hub = line[Math.floor(line.length / 2)], land = k.coast(isle).filter((c) => k.reach(c) > 0).sort((u, v) => Math.hypot(u.x - hub[0], u.z - hub[1]) + k.reach(u) * 2 - Math.hypot(v.x - hub[0], v.z - hub[1]) - k.reach(v) * 2);
  for (let i = 0; i < Math.min(200, land.length); i += 8) { const c = land[i], e = frame(c).P(15, 0); if (!q.free(...e, 6) || k.H(...e) < 2) continue; if (q.way(line[0], e, ROADWAY)) { q.roads.at(-1).push(...frame(c).P(6, 0).map(R)); q.parts.push(jetty(k, c)); const b = frame(c).P(11, 11); if (k.H(...b) > 0.9 && q.free(...b, 5)) { q.parts.push(['a_shack0', R(b[0]), R(b[1]), k.deg(c.sx, c.sz), 1]); q.busy.push([...b, 5.5]); } break; } }
  return { k: 'village', x: R(hub[0]), z: R(hub[1]), hub, ...bare(q) };
}

// Everything on one island, by how large and of what kind it is
export function settle(style, k, isle, like, rnd, { bay, index, list }) {
  const avoid = bay ? [[bay[0], bay[1], 330]] : [], out = [], add = (h) => { if (h) { out.push(h); avoid.push([h.hub?.[0] ?? h.x, h.hub?.[1] ?? h.z, 420]); } return h; };
  const join = (a, b) => { if (!a?.hub || !b?.hub) return; const way = k.lane(isle, a.hub, b.hub, [...a.busy, ...b.busy].map(([x, z, r]) => [x, z, r + 2])); if (way) { b.roads.push(way); b.made.push(style === 'west' ? ROADWAY : LANE); } };
  if (style === 'south') { const main = isle.ha > 4.5 && add(southTown(k, isle, isle.ha > 26 ? 30 : isle.ha > 11 ? 13 : 6, rnd, avoid)); if (main && isle.ha > 24) join(main, add(southTown(k, isle, 7, rnd, avoid))); if (!main || isle.ha > 50) add(southAlone(k, isle, rnd, avoid)); }
  else if (like === 'sandbank') add(westBeach(k, isle, isle.ha > 12 ? 12 : 6, rnd, avoid));
  else { const main = isle.ha > 7 && add(westTown(k, isle, like === 'granite' ? 5 : isle.ha > 40 ? 22 : isle.ha > 14 ? 10 : 5, rnd, avoid)); if (main && isle.ha > 40) join(main, add(westTown(k, isle, 6, rnd, avoid))); }
  return out;
}
