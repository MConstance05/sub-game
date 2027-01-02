// The nuclear torpedo: longer than the others, with a blunt sonar nose, a banded warhead, a cooling jacket round its engine and a screw that turns
// inside a long duct. It leaves its tube with a cap over its nose and its fins folded. Once it is clear the cap splits and falls away, the fins
// swing out, and a ring of lamps round it glows amber until the warhead wakes, then beats red.
import { painted } from './squeeze.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { throughWater } from './seabed.js';
import { finGeometry, random } from './fittings.js';
import { glows } from './glow.js';

const NOSE = -5.05, TAIL = 4.55, LONG = TAIL - NOSE, R = 0.5, HEAD = [-3.86, -1.72], JACKET = [0.55, 2.35];
let kit;
const turned = (line, n = 56) => new THREE.LatheGeometry(line.map(([z, r]) => new THREE.Vector2(Math.max(0.001, r), z)), n).rotateX(Math.PI / 2);
const put = (g, x, y, z, rz = 0, rx = 0) => { if (rx) g.rotateX(rx); g.translate(x, y, z); if (rz) g.rotateZ(rz); return g; };
const merged = (list) => mergeGeometries(list.map((g) => { const q = g.index ? g.toNonIndexed() : g; for (const k in q.attributes) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; }));

// x runs along the body and y once round it. Each side of the body has half of the picture, and one of them is turned round so that both read the right way up
function skin() {
  const W = 3072, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), X = (z) => ((z - NOSE) / LONG) * W, rnd = random(61), M = W / LONG;
  const band = (a, b, col) => { g.fillStyle = col; g.fillRect(X(a), 0, X(b) - X(a), H); };
  band(NOSE, TAIL, '#2b3438'); band(NOSE, -4.32, '#0c0e10'); band(-4.32, HEAD[0], '#3a4347'); band(HEAD[0], HEAD[1], '#8d9188'); band(2.62, TAIL, '#5d5a52');
  for (let i = 0; i < 900; i++) { const v = rnd() < 0.6 ? '6,10,12' : '205,215,212'; g.fillStyle = `rgba(${v},${0.015 + 0.05 * rnd()})`; g.fillRect(rnd() * W, rnd() * H, 20 + rnd() * 260, 1 + rnd() * 5); } // handled, greased and wiped down
  for (let i = 0; i < 26; i++) { const x = rnd() * W, y = rnd() * H, q = 60 + rnd() * 170, s = g.createRadialGradient(x, y, 0, x, y, q); s.addColorStop(0, `rgba(${i % 2 ? '10,14,15' : '120,132,130'},0.13)`); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(x - q, y - q, q * 2, q * 2); }
  band(HEAD[0] + 0.06, HEAD[0] + 0.24, '#d3a21c'); band(HEAD[1] - 0.24, HEAD[1] - 0.06, '#d3a21c'); band(HEAD[0] + 0.29, HEAD[0] + 0.33, '#7a1f4a'); band(HEAD[1] - 0.33, HEAD[1] - 0.29, '#7a1f4a');
  // joints: a dark seam with a worn bright lip, and its row of screws
  for (const z of [-4.32, HEAD[0], HEAD[1], -0.55, 0.5, 2.4, 2.62, 3.5]) { band(z - 0.008, z + 0.008, 'rgba(3,5,6,0.9)'); band(z + 0.008, z + 0.016, 'rgba(215,222,218,0.32)'); for (let i = 0; i < 40; i++) { const y = ((i + 0.5) / 40) * H; g.fillStyle = 'rgba(5,8,9,0.75)'; g.beginPath(); g.arc(X(z + 0.05), y, 5, 0, 7); g.fill(); g.fillStyle = 'rgba(200,206,200,0.5)'; g.beginPath(); g.arc(X(z + 0.05) - 1, y - 1, 2.6, 0, 7); g.fill(); } }
  const trefoil = (x, y, r) => { g.save(); g.translate(x, y); g.fillStyle = '#d9a91e'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.strokeStyle = '#17120a'; g.lineWidth = r * 0.07; g.beginPath(); g.arc(0, 0, r * 0.93, 0, 7); g.stroke(); g.fillStyle = '#17120a'; for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + Math.PI / 6 + (i * 2 * Math.PI) / 3; g.beginPath(); g.arc(0, 0, r * 0.8, a, a + Math.PI / 3); g.arc(0, 0, r * 0.25, a + Math.PI / 3, a, true); g.fill(); } g.beginPath(); g.arc(0, 0, r * 0.16, 0, 7); g.fill(); g.restore(); };
  const plate = (z, y, w, h) => { g.strokeStyle = 'rgba(4,7,8,0.75)'; g.lineWidth = 3; g.strokeRect(X(z), y, w, h); g.strokeStyle = 'rgba(210,218,214,0.18)'; g.lineWidth = 1.5; g.strokeRect(X(z) + 3, y + 3, w, h); for (const [a, b] of [[9, 9], [w - 9, 9], [9, h - 9], [w - 9, h - 9]]) { g.fillStyle = 'rgba(6,9,10,0.8)'; g.beginPath(); g.arc(X(z) + a, y + b, 3.4, 0, 7); g.fill(); } };
  const word = (t, z, y, size, col = '#d8dcd4', weight = 700) => { g.font = `${weight} ${size}px "Arial Narrow", Arial, sans-serif`; g.fillStyle = col; g.textBaseline = 'middle'; g.fillText(t, X(z), y); };
  for (const side of [0, 1]) {
    const mid = H * 0.25; g.save(); g.translate(0, side * H * 0.5); // mid: the middle of this side
    const flip = (z, draw) => { if (side) { draw(); return; } g.save(); g.translate(X(z), mid); g.rotate(Math.PI); g.translate(-X(z), -mid); draw(); g.restore(); }; // everything on the left side is turned about its own middle
    flip(-2.79, () => { trefoil(X(-2.79), mid, 0.26 * M); });
    flip(-1.12, () => { word('WARNING', -1.52, mid - 34, 46, '#d9a91e'); word('NUCLEAR WARHEAD', -1.52, mid + 8, 27); word('NO STEP  NO HOOK', -1.52, mid + 40, 22, '#aeb5b0', 400); });
    flip(-0.02, () => { word('61-0' + (side ? '4' : '3'), -0.42, mid, 78, '#c9cec6'); });
    plate(-0.4, mid + 110, 180, 74); plate(-3.4, mid - 190, 120, 70); plate(2.75, mid + 70, 150, 60); plate(-1.4, mid + 120, 130, 56);
    g.restore();
  }
  for (let i = 0; i < 46; i++) { const y = rnd() * H, z = 2.62 + rnd() * 1.6; g.fillStyle = `rgba(${rnd() < 0.5 ? '96,70,34' : '30,28,26'},${0.08 + 0.12 * rnd()})`; g.fillRect(X(z), y, 40 + rnd() * 200, 2 + rnd() * 7); } // heat and exhaust on the tail
  const t = painted(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

function build() {
  const m = (o) => throughWater(new THREE.MeshStandardMaterial(o)), quarter = [0, 1, 2, 3].map((i) => (i * Math.PI) / 2);
  const body = turned([[NOSE, 0], [NOSE, 0.2], [NOSE + 0.012, 0.25], [NOSE + 0.05, 0.31], [NOSE + 0.13, 0.375], [NOSE + 0.27, 0.43], [NOSE + 0.48, 0.47], [NOSE + 0.8, 0.492], [NOSE + 1.15, R], [2.62, R], [2.95, 0.488], [3.3, 0.455], [3.7, 0.395], [4.1, 0.32], [4.4, 0.26], [TAIL, 0.235]], 72), uv = body.attributes.uv, pos = body.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getZ(i) - NOSE) / LONG, 1 - uv.getX(i));
  const hoop = (z, w, h) => turned([[z, R - 0.02], [z, R + h * 0.6], [z + w * 0.2, R + h], [z + w * 0.8, R + h], [z + w, R + h * 0.6], [z + w, R - 0.02]], 64), dot = (r, h) => new THREE.CylinderGeometry(r, r, h, 10);
  // Bare metal: clamp rings, bolts, lifting lugs, the pipes along its flanks, the ribs of the cooling jacket
  const metal = [hoop(HEAD[0] - 0.05, 0.09, 0.02), hoop(HEAD[1] - 0.045, 0.09, 0.02), hoop(JACKET[0] - 0.06, 0.07, 0.03), hoop(JACKET[1], 0.07, 0.03)];
  for (const z of [HEAD[0] - 0.005, HEAD[1]]) for (let i = 0; i < 20; i++) metal.push(put(dot(0.016, 0.024), 0, R + 0.026, z, (i / 20) * Math.PI * 2));
  for (const z of [-0.75, 0.3]) metal.push(put(new THREE.TorusGeometry(0.05, 0.016, 8, 16).rotateY(Math.PI / 2), 0, R + 0.03, z), put(new THREE.BoxGeometry(0.07, 0.02, 0.16), 0, R + 0.006, z));
  for (const a of [Math.PI / 2, -Math.PI / 2]) { metal.push(put(new THREE.CapsuleGeometry(0.036, 4.1, 5, 10), 0, R + 0.012, 0.34, a + 0.5, Math.PI / 2)); for (let z = -1.55; z < 2.4; z += 0.62) metal.push(put(new THREE.BoxGeometry(0.12, 0.034, 0.05), 0, R + 0.022, z, a + 0.5)); }
  for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2; if ([0.5 + Math.PI / 2, 0.5 + Math.PI * 1.5].some((q) => Math.abs(a - q) < 0.11)) continue; metal.push(put(new THREE.BoxGeometry(0.014, 0.05, JACKET[1] - JACKET[0]), 0, R + 0.006, (JACKET[0] + JACKET[1]) / 2, a)); }
  // Black: the windows of the sonar in its nose, the scoops that take in cooling water, the gap at the mouth of the duct
  const dark = []; for (let i = 0; i < 10; i++) dark.push(put(new THREE.CapsuleGeometry(0.045, 0.3, 4, 10).scale(1, 1, 0.35), 0, 0.482, NOSE + 0.98, (i / 10) * Math.PI * 2, Math.PI / 2));
  for (const a of quarter) dark.push(put(new THREE.CapsuleGeometry(0.07, 0.26, 4, 12).scale(1, 1, 0.3), 0, R - 0.004, 2.52, a + Math.PI / 4, Math.PI / 2));
  const scoop = quarter.map((a) => put(new THREE.SphereGeometry(0.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.9, 0.75, 2.2), 0, R - 0.02, 2.82, a + Math.PI / 4)); metal.push(...scoop);
  // The duct round the screw, with the fixed blades that hold it, and the pipe the guidance wire runs out of
  const duct = turned([[3.72, 0.5], [3.7, 0.52], [3.73, 0.545], [3.85, 0.562], [4.02, 0.567], [4.03, 0.578], [4.1, 0.578], [4.11, 0.566], [4.2, 0.566], [4.7, 0.535], [4.88, 0.508], [4.89, 0.518], [4.94, 0.51], [4.95, 0.496], [5.1, 0.47], [5.16, 0.455], [5.16, 0.442], [5.05, 0.452], [4.7, 0.48], [4.2, 0.5], [3.85, 0.492], [3.72, 0.5]], 64);
  const stay = Array.from({ length: 9 }, (_, i) => put(finGeometry({ chord: 0.36, tip: 0.3, thick: 0.03, span: 0.24, sweep: 0.03 }).rotateY(0.18), 0, 0.27, 3.98, ((i + 0.5) / 9) * Math.PI * 2)), stay2 = Array.from({ length: 11 }, (_, i) => put(finGeometry({ chord: 0.22, tip: 0.2, thick: 0.025, span: 0.3 }).rotateY(-0.3), 0, 0.17, 4.86, (i / 11) * Math.PI * 2));
  const hub = turned([[4.5, 0.236], [4.72, 0.228], [4.95, 0.2], [5.2, 0.13], [5.36, 0.085], [5.52, 0.08], [5.52, 0.05], [5.3, 0.05]], 32);
  const blades = Array.from({ length: 13 }, (_, i) => put(finGeometry({ chord: 0.24, tip: 0.3, thick: 0.03, span: 0.265, sweep: 0.06 }).rotateY(0.85), 0, 0.215, 0, (i / 13) * Math.PI * 2)); blades.push(turned([[-0.1, 0.24], [0.1, 0.236]], 32));
  // The cap over its nose, in two halves
  const cap = (from) => new THREE.LatheGeometry([[NOSE - 0.16, 0], [NOSE - 0.15, 0.16], [NOSE - 0.08, 0.32], [NOSE + 0.06, 0.43], [NOSE + 0.3, 0.495], [NOSE + 0.7, 0.528], [NOSE + 0.7, 0.512], [NOSE + 0.3, 0.475], [NOSE + 0.06, 0.41], [NOSE - 0.12, 0.14], [NOSE - 0.13, 0]].map(([z, r]) => new THREE.Vector2(Math.max(0.001, r), z)), 28, from, Math.PI).rotateX(Math.PI / 2).translate(0, 0, -NOSE);
  const lamps = Array.from({ length: 12 }, (_, i) => put(new THREE.SphereGeometry(0.024, 10, 6).scale(1.2, 0.7, 1.6), 0, R + 0.004, HEAD[1] + 0.12, ((i + 0.5) / 12) * Math.PI * 2));
  const dot2 = document.createElement('canvas'); dot2.width = dot2.height = 64; { const g = dot2.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,0.9)'); q.addColorStop(0.2, 'rgba(255,255,255,0.32)'); q.addColorStop(0.55, 'rgba(255,255,255,0.06)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }
  return {
    body, skin: m({ map: skin(), roughness: 0.46, metalness: 0.28 }), metal: merged(metal), steel: m({ color: 0x7c8583, roughness: 0.36, metalness: 0.7 }), dark: merged(dark), black: m({ color: 0x090b0c, roughness: 0.75, metalness: 0.2 }),
    duct: merged([duct, ...stay, ...stay2, hub]), hull: m({ color: 0x3b4346, roughness: 0.42, metalness: 0.55, side: THREE.DoubleSide }), rotor: merged(blades), bronze: m({ color: 0x9a7436, roughness: 0.32, metalness: 0.75, side: THREE.DoubleSide }),
    fin: merged([finGeometry({ chord: 0.95, tip: 0.55, thick: 0.075, span: 0.56, sweep: 0.24 }), put(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 10), 0, 0.0, 0, 0, Math.PI / 2)]), flap: finGeometry({ chord: 0.24, tip: 0.2, thick: 0.045, span: 0.46, sweep: 0.02 }).translate(0, 0.05, 0.12),
    caps: [cap(0), cap(Math.PI)], shell: m({ color: 0x5b2f26, roughness: 0.6, metalness: 0.15, side: THREE.DoubleSide }), lamps: merged(lamps), spots: new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 12 }, (_, i) => { const a = ((i + 0.5) / 12) * Math.PI * 2; return [-Math.sin(a) * 0.525, Math.cos(a) * 0.525, HEAD[1] + 0.12]; }).flat(), 3)), halo: new THREE.CanvasTexture(dot2),
  };
}

export function createNukeTorp() {
  const k = (kit ??= build()), g = new THREE.Group(), add = (geo, mat, to = g) => { const o = new THREE.Mesh(geo, mat); to.add(o); return o; };
  add(k.body, k.skin); add(k.metal, k.steel); add(k.dark, k.black); add(k.duct, k.hull);
  const rotor = add(k.rotor, k.bronze); rotor.position.z = 4.42;
  const fins = [0, 1, 2, 3].map((i) => { const base = new THREE.Group(), f = new THREE.Group(); base.rotation.z = Math.PI / 4 + (i * Math.PI) / 2; f.position.set(0, 0.44, 3.02); base.add(f); g.add(base); add(k.fin, k.steel, f); const flap = add(k.flap, k.bronze, f); flap.position.z = 0.5; return { f, flap }; });
  const caps = k.caps.map((c) => { const o = add(c, k.shell); o.position.z = NOSE; return o; });
  const lamp = add(k.lamps, new THREE.MeshBasicMaterial({ color: 0xffffff })), halo = new THREE.Points(k.spots, new THREE.PointsMaterial({ map: k.halo, size: 0.7, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); glows(lamp.material); glows(halo.material); halo.renderOrder = 2; g.add(halo);
  g.rotation.order = 'YXZ'; const u = g.userData, soft = (a, b, x) => { const q = Math.min(1, Math.max(0, (x - a) / (b - a))); return q * q * (3 - 2 * q); }; let beat = 0, was = null; u.age = 0; u.shed = false;
  u.animate = (dt, awake) => {
    if (u.age === 0 && awake) u.age = 99; // first seen when it is well on its way
    const before = u.age; u.age += dt; const t = u.age; if (before < 1 && t >= 1) u.shed = true;
    rotor.rotation.z -= dt * 17 * soft(0.2, 1.6, t);
    if (before < 2.2 || before > 90) fins.forEach(({ f }, i) => { const out = soft(0.9 + i * 0.07, 1.5 + i * 0.07, t); f.rotation.z = 1.32 * (1 - out); f.scale.y = 0.8 + 0.2 * out; }); // they swing out on their hinges, one just after the other
    const turn = g.rotation.y, yaw = was === null || dt <= 0 ? 0 : Math.atan2(Math.sin(turn - was), Math.cos(turn - was)) / dt; was = turn; fins.forEach(({ flap }, i) => { const want = Math.max(-0.4, Math.min(0.4, yaw * 2.2)) * (i === 0 || i === 3 ? 1 : -1); flap.rotation.y += (want - flap.rotation.y) * Math.min(1, dt * 5); }); // the rudders work as it steers
    caps.forEach((c, i) => { const q = t - 1, side = i ? -1 : 1; c.visible = q < 2.6; if (q > 0 && c.visible) { const o = 1 - Math.exp(-q * 2.4); c.position.set(side * (o * 2.2 + q * 0.9), -0.5 * q * q * 0.6, NOSE + 15 * (q - (1 - Math.exp(-q * 2)) / 2)); c.rotation.set(q * 1.9, side * (o * 1.7 + q * 0.9), side * q * 1.3); } });
    beat += dt; const p = awake ? 0.22 + 0.78 * Math.exp(-((beat % 1.1) / 0.28)) : 0.42; if (awake) { lamp.material.color.setRGB(1.6 * p, 0.10 * p, 0.05 * p); halo.material.color.setRGB(1.0 * p, 0.10 * p, 0.04 * p); } else { lamp.material.color.setRGB(1.3 * p, 0.62 * p, 0.08 * p); halo.material.color.setRGB(0.4 * p, 0.19 * p, 0.03 * p); }
  };
  u.dispose = () => { lamp.material.dispose(); halo.material.dispose(); };
  return g;
}
