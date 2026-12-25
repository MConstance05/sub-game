// The aircraft and what goes with them: a four-engined radar plane with a turning disc on its back, a naval helicopter with a
// sonar on a cable, and the radio buoy. Noses point at -z.
import * as THREE from 'three';
import { throughWater } from './seabed.js';
import { finGeometry } from './fittings.js';
import { gather } from './traffic.js';
import { HELI } from '../sim/constants.js';

const M4 = THREE.Matrix4, place = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new M4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
// A smooth body through a row of cross-sections [z, half width, bottom, top, squareness]; 2 is round, more is boxier
function loft(rows, n = 28) {
  const pos = [], idx = [], fine = [];
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < 5; k++) { const t = k / 5, at = (j) => rows[Math.max(0, Math.min(rows.length - 1, i + j))]; fine.push(rows[0].map((_, c) => { const [a, b, d, e] = [at(-1)[c], at(0)[c], at(1)[c], at(2)[c]]; return c === 0 ? b + (d - b) * t : Math.max(c === 1 ? 0.02 : -99, 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t ** 3)); })); }
  fine.push(rows.at(-1));
  for (const [z, w, lo, hi, q] of fine) for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), p = 2 / q; pos.push(Math.sign(s) * Math.abs(s) ** p * w, (lo + hi) / 2 + (Math.sign(c) * Math.abs(c) ** p * (hi - lo)) / 2, z); }
  for (let i = 0; i < fine.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n); idx.push(a, a + n, b, b, a + n, b + n); }
  const last = (fine.length - 1) * n; for (let j = 1; j < n - 1; j++) idx.push(0, j, j + 1, last, last + j + 1, last + j);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((v, i) => (i % 3 === 2 ? [] : [v])), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const wing = (o) => finGeometry({ n: 14, ...o });
let kit;
function build() {
  const box = new THREE.BoxGeometry(1, 1, 1), tube = (r, l, r2 = r, n = 18) => new THREE.CylinderGeometry(r2, r, l, n).rotateX(-Math.PI / 2), ball = new THREE.SphereGeometry(1, 20, 14);
  const metal = throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.25, side: THREE.DoubleSide }));

  // ---- the radar plane: 46 m long, 44 m across
  const GREY = 0x9ba3a8, PALE = 0xb4babd, DARK = 0x1a2025, p = gather();
  p.add(loft([[-23, 0.12, -0.5, -0.2, 2], [-22, 0.95, -1.2, 0.45, 2], [-20, 1.6, -1.8, 1.3, 2], [-17.5, 1.85, -1.95, 1.95, 2], [-10, 1.88, -2, 2, 2], [6, 1.88, -2, 2, 2], [13, 1.55, -1.1, 1.95, 2], [19, 0.85, 0.25, 1.75, 2], [23, 0.2, 1.1, 1.5, 2]]), GREY);
  for (const [x, z, ry] of [[0.55, -20.55, 0.5], [-0.55, -20.55, -0.5], [1.25, -19.75, 1.05], [-1.25, -19.75, -1.05]]) p.add(box, DARK, place(x, 0.98, z, -0.45, -ry, 0, 0.95, 0.5, 0.12));
  for (const s of [-1, 1]) {
    p.add(wing({ chord: 9.5, tip: 2.6, thick: 1.15, span: 22, sweep: 12.5 }), PALE, place(s * 1.2, -1.1, -2.2, 0, 0, -s * (Math.PI / 2 - 0.1)));
    p.add(wing({ chord: 4.4, tip: 1.8, thick: 0.5, span: 7.6, sweep: 4.2 }), PALE, place(s * 0.6, 1.1, 18.6, 0, 0, -s * (Math.PI / 2 - 0.1)));
    for (const [x, z, y] of [[8.4, -1.6, -1.75], [14.6, 2.1, -1.1]]) { // engines hang ahead of the wing on pylons
      p.add(tube(0.95, 3.4, 0.78), GREY, place(s * x, y, z)); p.add(tube(0.78, 0.5, 0.88), PALE, place(s * x, y, z - 1.8)); p.add(tube(0.74, 0.1), 0x0c0f12, place(s * x, y, z - 2.02)); p.add(tube(0.5, 1.2, 0.72), 0x3a3f42, place(s * x, y, z + 2.2)); p.add(box, GREY, place(s * x, y + 0.85, z + 0.6, 0, 0, 0, 0.22, 1, 3));
    }
  }
  p.add(wing({ chord: 6.6, tip: 2.6, thick: 0.62, span: 7.4, sweep: 4.8 }), PALE, place(0, 1.4, 17.2));
  for (const s of [-1, 1]) p.add(wing({ chord: 2.4, tip: 1.8, thick: 0.3, span: 3.5, sweep: 0.2 }), GREY, place(s * 0.75, 1.7, 7, 0, 0, -s * 0.12));
  const dish = gather(); dish.add(new THREE.LatheGeometry([[0.01, 0.92], [2, 0.86], [3.6, 0.62], [4.45, 0.24], [4.55, 0], [4.45, -0.24], [3.6, -0.62], [2, -0.86], [0.01, -0.92]].map(([x, y]) => new THREE.Vector2(x, -y)), 40), 0x2b3035); dish.add(box, 0xc4c8c8, place(0, 0, 0, 0, 0, 0, 9, 0.5, 1.5)); dish.add(box, 0xc4c8c8, place(0, 0, 0, 0, 0, 0, 5.4, 1.62, 1.5));

  // ---- the helicopter: 15 m of body under a 16 m rotor
  const NAVY = 0x737d82, UNDER = 0x8d969a, GLASS = 0x0d151a, h = gather();
  h.add(loft([[-7.1, 0.25, -0.75, -0.2, 2.3], [-6.5, 0.75, -1.15, 0.3, 2.6], [-5.5, 1.05, -1.3, 0.95, 3], [-4.4, 1.15, -1.35, 1.25, 3.4], [-1, 1.18, -1.35, 1.3, 3.6], [1.6, 1.12, -1.3, 1.3, 3.4], [3.2, 0.72, -0.75, 1.25, 2.8], [5.4, 0.42, 0.05, 1.05, 2.4], [8.4, 0.28, 0.45, 1.0, 2.2]]), NAVY);
  h.add(loft([[-3.4, 0.2, 1.1, 1.35, 3], [-2.6, 0.85, 1.05, 1.95, 3], [0, 0.95, 1.05, 2.1, 3], [2.2, 0.8, 1.05, 1.85, 3], [3.4, 0.25, 1.05, 1.4, 3]]), NAVY); // engines and gearbox
  for (const s of [-1, 1]) {
    h.add(tube(0.3, 0.35), 0x15191b, place(s * 0.62, 1.55, -2.85)); h.add(tube(0.27, 0.6), 0x26292a, place(s * 0.85, 1.5, 2.6, 0, s * 0.5, 0));
    h.add(box, GLASS, place(s * 0.46, 0.62, -5.72, -0.78, -s * 0.12, 0, 0.82, 0.1, 1.15)); h.add(box, GLASS, place(s * 1.1, 0.45, -4.75, 0, s * 0.07, 0, 0.08, 0.72, 1.05)); h.add(box, GLASS, place(s * 1.18, 0.4, -0.6, 0, 0, 0, 0.05, 0.62, 0.8));
    h.add(box, 0x5f686d, place(s * 1.19, -0.1, -0.6, 0, 0, 0, 0.03, 1.9, 1.7));
    h.add(box, NAVY, place(s * 1.55, -1.05, -3.3, 0, 0, s * 0.35, 1, 0.16, 0.3)); h.add(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 18).rotateZ(Math.PI / 2), 0x14171a, place(s * 1.95, -1.5, -3.3)); h.add(box, NAVY, place(s * 1.95, -1.15, -3.3, 0, 0, 0, 0.1, 0.7, 0.12));
    h.add(box, NAVY, place(s * 1.75, 0.35, 0.7, 0, 0, 0, 1.3, 0.12, 0.8)); // the stub wings carry its mines
    for (const z of [0.35, 1.05]) h.add(tube(0.2, 1.7), 0x2c3338, place(s * (z < 1 ? 1.75 : 2.2), 0.08, 0.7));
    h.add(wing({ chord: 1.05, tip: 0.8, thick: 0.13, span: 2.2, sweep: 0.15, cap: 0.2 }), NAVY, place(0, 0.75, 8.1, 0, 0, -s * Math.PI / 2));
  }
  h.add(wing({ chord: 1.7, tip: 1.05, thick: 0.26, span: 3, sweep: 1.5, cap: 0.2 }), NAVY, place(0, 0.7, 8.0)); h.add(tube(0.17, 0.2), 0x14171a, place(0, -0.45, 6.9)); h.add(box, NAVY, place(0, -0.1, 6.7, 0.3, 0, 0, 0.1, 0.8, 0.12));
  h.add(ball, 0x23292d, place(0, -1.05, -6.55, 0, 0, 0, 0.32, 0.32, 0.32)); h.add(new THREE.CylinderGeometry(0.75, 0.75, 0.32, 22), UNDER, place(0, -1.42, -4.5)); h.add(new THREE.CylinderGeometry(0.2, 0.3, 0.75, 14), 0x2a3034, place(0, 2.4, -0.3)); h.add(new THREE.CylinderGeometry(0.42, 0.42, 0.22, 16), 0x2a3034, place(0, 2.75, -0.3));
  const rotor = gather(), tail = gather(), blade = wing({ chord: 0.56, tip: 0.5, thick: 0.09, span: 8, sweep: 0, cap: 0.06 }), small = wing({ chord: 0.26, tip: 0.24, thick: 0.05, span: 1.55, sweep: 0, cap: 0.1 });
  for (let k = 0; k < 4; k++) { rotor.add(blade, 0x23282b, new M4().makeRotationY((k * Math.PI) / 2).multiply(place(0.1, 0, 0, 0, 0, -Math.PI / 2 + 0.05))); tail.add(small, 0x2b3033, new M4().makeRotationX((k * Math.PI) / 2)); }
  const sonar = gather(); sonar.add(new THREE.CapsuleGeometry(0.42, 1.1, 8, 18), 0xb9742a); sonar.add(new THREE.CylinderGeometry(0.45, 0.45, 0.5, 20), 0x202427, place(0, -0.3, 0)); sonar.add(new THREE.CylinderGeometry(0.12, 0.3, 0.5, 14), 0x8b9093, place(0, 1.1, 0));

  // ---- the buoy: a float with a collar and a whip aerial
  const b = gather(); b.add(new THREE.CylinderGeometry(0.3, 0.3, 1.9, 20), 0xc9541c, place(0, -0.5, 0)); b.add(new THREE.CylinderGeometry(0.31, 0.31, 0.22, 20), 0xd9dcd8, place(0, -0.2, 0)); b.add(new THREE.TorusGeometry(0.55, 0.24, 12, 28).rotateX(Math.PI / 2), 0xd8691f, place(0, 0.15, 0)); b.add(new THREE.CylinderGeometry(0.2, 0.28, 0.3, 18), 0x2a2f33, place(0, 0.6, 0));
  const whip = gather(); whip.add(new THREE.CylinderGeometry(0.02, 0.045, 2.6, 8), 0x15191c, place(0, 1.95, 0)); whip.add(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 10), 0x15191c, place(0, 0.95, 0));
  const blur = new THREE.MeshBasicMaterial({ color: 0x20262a, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false });
  kit = { metal, plane: p.done(), dish: dish.done(), heli: h.done(), rotor: rotor.done(), tail: tail.done(), sonar: sonar.done(), buoy: b.done(), whip: whip.done(), blur, disc: new THREE.RingGeometry(0.6, 8.1, 56, 1).rotateX(-Math.PI / 2), disk: new THREE.RingGeometry(0.1, 1.6, 28, 1).rotateY(Math.PI / 2), cable: new THREE.CylinderGeometry(0.045, 0.045, 1, 6).translate(0, -0.5, 0), wire: throughWater(new THREE.MeshStandardMaterial({ color: 0x0d0f10, roughness: 0.8 })), lamp: new THREE.MeshBasicMaterial({ color: 0xffc070 }), bulb: new THREE.SphereGeometry(0.1, 10, 8) };
  return kit;
}
const body = (geo) => { const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.add(new THREE.Mesh(geo, kit.metal)); return g; };
export function createPlane() {
  kit ?? build(); const g = body(kit.plane), dish = new THREE.Mesh(kit.dish, kit.metal); dish.position.set(0, 5.5, 7.4); g.add(dish);
  g.userData.animate = (dt) => { dish.rotation.y += dt * 1.1; }; return g;
}
const haze = (geo) => { const o = new THREE.Mesh(geo, kit.blur); o.renderOrder = 6; return o; }; // drawn after the sea behind it
export function createHeli() {
  kit ?? build(); const g = body(kit.heli), top = new THREE.Group(), back = new THREE.Group(), line = new THREE.Mesh(kit.cable, kit.wire), sonar = new THREE.Mesh(kit.sonar, kit.metal);
  top.position.set(0, 2.85, -0.3); back.position.set(0.42, 3.2, 9.5); top.add(new THREE.Mesh(kit.rotor, kit.metal), haze(kit.disc)); back.add(new THREE.Mesh(kit.tail, kit.metal), haze(kit.disk)); g.add(top, back);
  const hang = new THREE.Group(); hang.add(line, sonar); g.add(hang); hang.position.set(0, -1.35, 0.4);
  g.userData.animate = (dt, out = 0, height = HELI.hover, dead = false) => {
    top.rotation.y -= dt * (dead ? 9 : 27); back.rotation.x -= dt * (dead ? 2 : 41);
    hang.visible = out > 0.005; if (!hang.visible) return;
    const long = 1 + out * (height + HELI.dip - 2); line.scale.y = long; sonar.position.y = -long - 1.2; hang.rotation.set(-g.rotation.x, 0, -g.rotation.z); // it hangs straight down however the helicopter leans
  };
  return g;
}
export function createBuoy() {
  kit ?? build(); const g = body(kit.buoy), whip = new THREE.Mesh(kit.whip, kit.metal), lamp = new THREE.Mesh(kit.bulb, kit.lamp); lamp.position.y = 0.8; g.add(whip, lamp); g.scale.setScalar(1.8); // over life size, so it can be found
  g.userData.animate = (t, up) => { whip.visible = up; lamp.visible = up && t % 1.6 < 0.25; }; return g;
}
