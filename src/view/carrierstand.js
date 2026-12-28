// A plain aircraft carrier, built from the plan (sim/carrierplan.js), to see and test the rules with until the real model is here. Everything stands
// where the plan has it and the parts that move have the names agreed for the model, so that whatever works on this one works on the other.
import * as THREE from 'three';
import { gather } from './traffic.js';
import { throughWater } from './seabed.js';
import { shared } from './water.js';
import { shipMaterial, damageUniforms, breakable } from './shipdamage.js';
import { DECK, HANGAR, SIZE, EDGE, ISLAND, STRIP, CATS, ELEVATORS, SPOTS, PARKED, PARTS, STAND, stripAt, halfWide } from '../sim/carrierplan.js';

const GREY = 0x6f787c, DARK = 0x2c3032, WHITE = 0xd8dad4, YELLOW = 0xc9a43a, RED = 0x5a1f1a, box = new THREE.BoxGeometry(1, 1, 1);
const at = (x, y, z, sx, sy, sz, h = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -h), new THREE.Vector3(sx, sy, sz));
const partAt = (name) => { const [, x, y, z] = PARTS.find((p) => p[0] === name); return [x, y, z]; };
let kit;

function hull() {
  const N = 66, high = [-SIZE.draught, -9.5, -6, -2, -0.4, 0.8, 4, 8, 12, 16, DECK - 2.4], M = high.length - 1, pos = [], uv = [], col = [], idx = [], c = new THREE.Color();
  for (const side of [-1, 1]) for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    const z = -163 + (i / N) * 326, y = high[j]; pos.push(side * Math.max(0.05, halfWide(z, y) * (j ? 1 : 0.7)), y, z); uv.push(z / 26, y / 20); c.set(y < -0.3 ? RED : y < 1 ? 0x17191a : GREY).toArray(col, col.length);
  }
  const row = M + 1, off = (N + 1) * row, quad = (a, b, p, q) => idx.push(a, p, b, b, p, q);
  for (let i = 0; i < N; i++) { for (let j = 0; j < M; j++) { const a = i * row + j; quad(a, a + row, a + 1, a + row + 1); quad(a + off + row, a + off, a + off + row + 1, a + off + 1); } quad(i * row + off, (i + 1) * row + off, i * row, (i + 1) * row); }
  for (let j = 0; j < M; j++) { const a = N * row + j; quad(a, a + off, a + 1, a + off + 1); }
  const g = new THREE.BufferGeometry(); for (const [n, v, k] of [['position', pos, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(v, k)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function deck() { // with an opening for each elevator
  const s = new THREE.Shape(EDGE.map(([x, z]) => new THREE.Vector2(x, -z)));
  for (const e of ELEVATORS) { const w = e.w / 2 - 0.3, l = e.l / 2 - 0.3; s.holes.push(new THREE.Path([[-w, -l], [w, -l], [w, l], [-w, l]].map(([x, z]) => new THREE.Vector2(e.x + x, -(e.z + z))))); }
  return new THREE.ExtrudeGeometry(s, { depth: 2.4, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, DECK - 2.4, 0);
}
// A jet with its wings folded, or a helicopter with its rotor folded back: only their outline
function plane(kind) {
  const g = gather(), y = -STAND[kind] + 0.2; if (kind === 'heli') { g.add(box, GREY, at(0, 0, -1, 2.4, 2.6, 8, 0)); g.add(box, GREY, at(0, 0.6, 7, 0.7, 0.9, 9, 0)); g.add(box, DARK, at(0, 1.8, 3, 1.6, 0.2, 13, 0)); return g.done(); }
  g.add(box, GREY, at(0, 0, 0, 2.6, 1.5, 17, 0)); g.add(box, DARK, at(0, 0.9, -4.5, 1.1, 0.8, 3.4, 0)); g.add(box, GREY, at(0, 0, 2.5, 8.2, 0.3, 5, 0)); for (const s of [-1, 1]) { g.add(box, GREY, at(s * 1.7, 1.6, 6.5, 0.2, 2.8, 2.6, 0)); g.add(box, DARK, at(s * 1.6, y + 0.6, 2, 0.3, 1.6, 0.7, 0)); } g.add(box, DARK, at(0, y + 0.6, -5, 0.3, 1.6, 0.7, 0)); return g.done();
}
function build() {
  const steel = gather(), inner = gather(), line = (x, z, w, l, h, c = WHITE) => steel.add(box, c, at(x, DECK + 0.03, z, w, 0.06, l, h)), I = ISLAND, mid = [(I.x[0] + I.x[1]) / 2, (I.z[0] + I.z[1]) / 2];
  steel.add(deck(), DARK);
  const long = 236, across = [Math.cos(STRIP.hdg), Math.sin(STRIP.hdg)], strip = (s, o, w, l, c) => { const [x, z] = stripAt(s); line(x + across[0] * o, z + across[1] * o, w, l, STRIP.hdg, c); };
  for (const o of [-1, 1]) strip(long / 2, o * STRIP.wide / 2, 0.5, long); for (let s = 8; s < long; s += 12) strip(s, 0, 0.5, 6, YELLOW); for (const s of STRIP.wires) strip(s, 0, 26, 0.18, 0x0c0d0e);
  for (const c of CATS) line((c.from[0] + c.to[0]) / 2, (c.from[1] + c.to[1]) / 2, 0.5, Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1]), c.hdg, 0x0c0d0e);
  for (const s of SPOTS) line(s.x, s.z, s.kind === 'jet' ? 0.3 : 6, s.kind === 'jet' ? 12 : 0.3, s.h, YELLOW);
  steel.add(box, GREY, at(mid[0], 26, mid[1], I.x[1] - I.x[0] - 5, 14, I.z[1] - I.z[0], 0)); steel.add(box, GREY, at(mid[0], 36, mid[1] - 3, I.x[1] - I.x[0], 7, 17, 0)); steel.add(box, 0x0d151b, at(mid[0], 37.5, mid[1] - 3, I.x[1] - I.x[0] + 0.2, 1.4, 17.2, 0)); steel.add(box, GREY, at(mid[0], 42, mid[1], 10, 6, 12, 0));
  steel.add(new THREE.CylinderGeometry(0.5, 1.1, SIZE.top - 44, 10), GREY, new THREE.Matrix4().makeTranslation(mid[0], (SIZE.top + 44) / 2, mid[1])); steel.add(box, WHITE, at(mid[0], 47.5, I.z[0] + 3, 7, 5, 0.3, 0));
  // Behind a hole: the hangar floor, the deck below it and the walls between the holds
  for (const [y, k] of [[HANGAR - 0.2, 0.94], [-2, 0.9], [-7, 0.7]]) for (let z = -140; z < 150; z += 10) inner.add(box, 0x565b5a, at(0, y, z + 5, 2 * k * Math.min(halfWide(z, y), halfWide(z + 10, y)), 0.3, 10, 0));
  for (let k = 0; k <= 6; k++) { const z = -140 + k * 47; for (const [y, h] of [[-9, 4], [-4.5, 5], [3, 10]]) inner.add(box, 0x6b3f30, at(0, y, z, 1.9 * halfWide(z, y - h / 2), h, 0.4, 0)); }
  const own = (list) => { const g = gather(); for (const [c, m] of list) g.add(box, c, m); return g.done(); };
  kit = {
    hull: hull(), steel: steel.done(), inner: inner.done(), jet: plane('jet'), heli: plane('heli'),
    lift: ELEVATORS.map((e) => own([[0x3a3f42, at(0, -0.6, 0, e.w - 0.7, 1.2, e.l - 0.7)], [YELLOW, at(0, 0.02, 0, 0.3, 0.06, e.l - 2)]])), board: own([[0x4a4f52, at(0, 0, 2, 11, 0.2, 4)]]), gun: own([[WHITE, at(0, 0.6, 0, 2, 3, 2)], [DARK, at(0, 0.6, -2, 0.5, 0.5, 2.6)]]), box: own([[WHITE, at(0, 0.6, -0.4, 2.2, 2, 3)]]),
    plain: throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.1 })), burnt: throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.1, color: 0x2a2624 })), bent: throughWater(new THREE.MeshStandardMaterial({ color: 0x2b2a28, roughness: 0.7, metalness: 0.4, side: THREE.DoubleSide })),
  };
  return kit;
}

export function createCarrier() {
  const k = kit ?? build(), g = new THREE.Group(), u = g.userData, hits = damageUniforms(shared.uTime), made = [], part = {};
  const half = (cut) => {
    const own = { ...hits, uCut: { value: cut } }, o = new THREE.Group(), opt = { vertexColors: true, roughness: 0.65, metalness: 0.1, side: THREE.DoubleSide }, mats = { hull: shipMaterial(opt, 'steel', own), inner: shipMaterial(opt, 'inner', own) }, inner = new THREE.Mesh(k.inner, mats.inner);
    inner.visible = false; o.add(new THREE.Mesh(k.hull, mats.hull), new THREE.Mesh(k.steel, mats.hull), inner); o.userData = { own, inner }; made.push(...Object.values(mats)); return o;
  };
  const put = (name, geo, x, y, z, h = 0) => { const o = (part[name] = new THREE.Mesh(geo, k.plain)); o.position.set(x, y, z); o.rotation.y = -h; g.add(o); return o; };
  ELEVATORS.forEach((e, i) => put(e.name, k.lift[i], e.x, DECK, e.z)); CATS.forEach((c, i) => put(`jbd${i + 1}`, k.board, c.jbd[0], DECK, c.jbd[1], c.hdg));
  for (const n of ['ciws1', 'ciws2', 'ciws3']) put(n, k.gun, ...partAt(n)); for (const n of ['ram1', 'ram2', 'essm1', 'essm2']) put(n, k.box, ...partAt(n));
  const parked = PARKED.map((p) => { const o = new THREE.Mesh(k[p.kind], k.plain); o.position.set(p.x, DECK + STAND[p.kind], p.z); o.rotation.y = -p.h; g.add(o); return o; });
  const wing = SPOTS.map((p) => { const o = new THREE.Mesh(k[p.kind], k.plain); o.position.set(p.x, DECK + STAND[p.kind], p.z); o.rotation.y = -p.h; o.visible = false; g.add(o); return o; });
  breakable(g, hits, { half, wide: halfWide, bentMat: k.bent, moved: (aft, cut) => { for (const o of [...Object.values(part), ...parked, ...wing]) (o.position.z > cut ? aft : u.fore).add(o); } });
  u.wideAt = (z, y) => (y > DECK ? 0 : halfWide(z, y));
  u.animate = (dt, q = {}) => {
    const c = q.cvn; if (!c) return; ELEVATORS.forEach((e, i) => { part[e.name].position.y = DECK + (HANGAR - DECK) * c.el[i]; }); c.jb.forEach((on, i) => { const o = part[`jbd${i + 1}`]; o.rotation.order = 'YXZ'; o.rotation.x += ((on ? -0.9 : 0) - o.rotation.x) * Math.min(1, dt * 2); });
    parked.forEach((o, i) => { o.visible = c.pk[i] !== '-'; o.material = c.pk[i] === '0' ? k.burnt : k.plain; }); wing.forEach((o, i) => { o.visible = c.sp[i] !== '-'; o.material = c.sp[i] === 'x' ? k.burnt : k.plain; });
  };
  u.wreck = () => {}; // nothing comes off this one
  // Turns a weapon towards something, and says where it fires from
  u.aim = (name, to) => { const o = part[name]; g.updateMatrixWorld(); const l = g.worldToLocal(to.clone()).sub(o.position); o.rotation.y = Math.atan2(-l.x, -l.z); return g.localToWorld(l.setLength(3).add(o.position)); };
  u.part = part;
  u.dispose = () => { for (const m of made) m.dispose(); u.unbend(); };
  return g;
}
