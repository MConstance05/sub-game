// A modern nuclear attack submarine, about 110 m long, built in code. The bow points at -Z.
import * as THREE from 'three';
import { PODS } from '../sim/pods.js';
import { shared } from './water.js';

let podMaterial;
import { throughWater } from './seabed.js';
import { HULL_RADIUS, MAX_SCARS, radiusAt, hullPoint, hullMaterial, tornPlates } from './hull.js';

const R = HULL_RADIUS;
let kit;

function hullTexture() {
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 1024; // x runs along the hull, y around it
  const g = c.getContext('2d');
  const b = document.createElement('canvas');
  b.width = c.width; b.height = c.height;
  const h = b.getContext('2d');
  let seed = 99;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#2b3034'; g.fillRect(0, 0, 2048, 1024);
  h.fillStyle = '#808080'; h.fillRect(0, 0, 2048, 1024);
  // Sound-absorbing tiles, each a slightly different shade, a few replaced or worn
  const tw = 32, th = 32;
  for (let y = 0; y < 1024; y += th) {
    for (let x = 0; x < 2048; x += tw) {
      const v = rnd();
      g.fillStyle = v > 0.985 ? 'rgba(120,128,130,0.28)' : v > 0.5 ? `rgba(255,255,255,${rnd() * 0.045})` : `rgba(0,0,0,${rnd() * 0.16})`;
      g.fillRect(x, y, tw, th);
      h.fillStyle = v > 0.985 ? '#6a6a6a' : `rgb(${126 + rnd() * 8},${126 + rnd() * 8},${126 + rnd() * 8})`;
      h.fillRect(x, y, tw, th);
    }
  }
  g.strokeStyle = 'rgba(0,0,0,0.35)'; h.strokeStyle = '#5c5c5c'; g.lineWidth = 1; h.lineWidth = 1.5;
  for (const k of [g, h]) {
    k.beginPath();
    for (let x = 0; x <= 2048; x += tw) { k.moveTo(x, 0); k.lineTo(x, 1024); }
    for (let y = 0; y <= 1024; y += th) { k.moveTo(0, y); k.lineTo(2048, y); }
    k.stroke();
  }
  // Red-brown anti-fouling paint on the lower hull; the keel is at the middle of the texture
  const red = g.createLinearGradient(0, 300, 0, 724);
  red.addColorStop(0, 'rgba(82,34,27,0)'); red.addColorStop(0.03, 'rgba(82,34,27,0.93)');
  red.addColorStop(0.97, 'rgba(82,34,27,0.93)'); red.addColorStop(1, 'rgba(82,34,27,0)');
  g.fillStyle = red; g.fillRect(0, 300, 2048, 424);
  // Salt and slime streaks running down from the waterline
  for (let i = 0; i < 900; i++) {
    const up = rnd() < 0.5, x = rnd() * 2048, len = 20 + rnd() * 130;
    const y = up ? 300 - rnd() * 60 : 724 + rnd() * 60;
    const s = g.createLinearGradient(0, y, 0, y + (up ? len : -len));
    const col = rnd() < 0.6 ? '150,160,150' : '20,22,20';
    s.addColorStop(0, `rgba(${col},${0.05 + rnd() * 0.12})`); s.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = s; g.fillRect(x, Math.min(y, y + (up ? len : -len)), 1 + rnd() * 5, len);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(b);
  for (const t of [map, bump]) { t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return { map, bump };
}

function hullGeometry() {
  const seg = 48, rows = 110, pos = [], uv = [], idx = [];
  for (let j = 0; j <= rows; j++) {
    // Pack more rows into the rounded bow
    const t = j / rows, z = t < 0.25 ? -55 + 16 * (t / 0.25) ** 2 : -39 + ((t - 0.25) / 0.75) * 89;
    const r = radiusAt(z);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2; // 0 = top, half way = keel
      let y = Math.cos(a) * r;
      y = Math.min(y, R * 0.965); // flat walking deck, running out where the hull narrows
      pos.push(Math.sin(a) * r, y, z);
      uv.push((z + 55) / 110, i / seg);
    }
  }
  const w = seg + 1;
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// A streamlined fin: rounded leading edge, sharp trailing edge, optionally tapering and swept
function finGeometry({ chord, tip = chord, thick, span, sweep = 0, cap = 0.25 }) {
  const outline = [];
  const n = 14;
  for (let i = 0; i <= n; i++) { const t = i / n; outline.push([t, (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1036 * t ** 4) * 5]); }
  const loop = [...outline.map(([t, w]) => [t, w / 2]), ...outline.slice(1, -1).reverse().map(([t, w]) => [t, -w / 2])];
  const m = loop.length, levels = [[0, 1], [0.25, 1], [0.5, 1], [0.75, 1], [1 - cap * 0.25, 1], [1 - cap * 0.08, 0.86], [1, 0.55]];
  const pos = [], uv = [], idx = [];
  for (const [h, squeeze] of levels) {
    const c = chord + (tip - chord) * h;
    for (const [t, w] of loop) {
      const tt = 0.5 + (t - 0.5) * (0.4 + 0.6 * squeeze);
      pos.push(w * thick * squeeze * (c / chord), h * span, (tt - 0.5) * c + sweep * h);
      uv.push(t * chord * 0.012, h * span * 0.022);
    }
  }
  for (let l = 0; l < levels.length - 1; l++) for (let i = 0; i < m; i++) { const a = l * m + i, b = l * m + ((i + 1) % m); idx.push(a, a + m, b, b, a + m, b + m); }
  const top = (levels.length - 1) * m;
  for (let i = 1; i < m - 1; i++) idx.push(top, top + i + 1, top + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function buildKit() {
  const { map, bump } = hullTexture();
  const m = (o) => throughWater(new THREE.MeshStandardMaterial(o));
  return {
    paint: { map, bumpMap: bump, bumpScale: 1, roughness: 0.8, metalness: 0 },
    ripped: m({ color: 0x3a3a39, roughness: 0.6, metalness: 0.5, side: THREE.DoubleSide }),
    plain: m({ color: 0x23282c, roughness: 0.78, metalness: 0, side: THREE.DoubleSide }),
    red: m({ color: 0x54251d, roughness: 0.7, side: THREE.DoubleSide }),
    dark: m({ color: 0x14171a, roughness: 0.75 }),
    metal: m({ color: 0x8a8d86, roughness: 0.35, metalness: 0.85, side: THREE.DoubleSide }),
    bronze: m({ color: 0x8a6a3a, roughness: 0.36, metalness: 0.85, side: THREE.DoubleSide }),
    glass: m({ color: 0x0c1418, roughness: 0.08, metalness: 0.6 }),
    white: m({ color: 0xb9bdb8, roughness: 0.8 }),
    hull: hullGeometry(),
    sail: finGeometry({ chord: 15, tip: 14.2, thick: 3.1, span: 7.4, sweep: 0.3, cap: 0.3 }),
    fillet: finGeometry({ chord: 18.5, tip: 15.2, thick: 5.4, span: 1.5, sweep: 0.2, cap: 0.01 }),
    plane: finGeometry({ chord: 3.6, tip: 2.6, thick: 0.62, span: 5.2, sweep: 0.7 }),
    tail: finGeometry({ chord: 5.6, tip: 3.8, thick: 0.95, span: 6.4, sweep: 1.4 }),
    end: finGeometry({ chord: 4.2, tip: 3.4, thick: 0.4, span: 3.2, sweep: 0.3 }),
  };
}

// Something fixed to the hull and sharing its material, so that holes cut through it as well
const fittings = new Map();
function fitting(make, x, y, z) {
  const key = `${x},${y},${z}`;
  if (!fittings.has(key)) {
    const g = make(), uv = g.attributes.uv;
    g.translate(x, y, z);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.1016, 0.0469); // the middle of one plain tile
    fittings.set(key, g);
  }
  return fittings.get(key);
}

export function createSubmarine() {
  kit ??= buildKit();
  const k = kit;
  const g = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); parent.add(o); return o; };
  const skin = hullMaterial(k.paint), damage = skin.userData.damage;
  add(k.hull, skin);

  const deck = R * 0.965;
  add(k.fillet, k.plain, 0, deck - 0.75, -14.5);
  add(k.sail, k.plain, 0, deck - 0.2, -14.5);
  // Bridge opening and windows at the top front of the sail
  add(new THREE.BoxGeometry(1.5, 0.2, 2.6), k.dark, 0, deck + 7.12, -17.4);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.06, 0.32, 0.9), k.glass, s * 1.17, deck + 6.15, -18.4);

  // Masts rise when near the surface
  const masts = new THREE.Group();
  [[0, -15.6, 0.24, 6.2], [0.42, -14.2, 0.16, 7.2], [-0.42, -13.9, 0.2, 5.2], [0, -12.5, 0.3, 4.2], [0.3, -11.3, 0.12, 6.4]].forEach(([x, z, r, h], i) => {
    add(new THREE.CylinderGeometry(r, r * 1.15, h, 10), k.plain, x, h / 2 - 5, z, masts);
    if (i < 3) add(new THREE.CylinderGeometry(r * 1.7, r * 1.4, 0.8, 10), i ? k.dark : k.glass, x, h - 5, z, masts);
  });
  masts.position.y = deck + 6.5;
  g.add(masts);

  // Two rows of missile hatches forward of the sail, plus deck hatches
  for (let i = 0; i < 12; i++) {
    const h = add(new THREE.CylinderGeometry(0.8, 0.8, 0.26, 28), k.plain, i % 2 ? 0.93 : -0.93, deck - 0.07, -24.6 - Math.floor(i / 2) * 1.95); // sunk far enough to meet the hull where it curves away
    add(new THREE.TorusGeometry(0.81, 0.045, 6, 32), k.dark, 0, 0.11, 0, h).rotation.x = Math.PI / 2;
  }
  for (const z of [2, 21]) {
    add(new THREE.CylinderGeometry(0.75, 0.8, 0.18, 18), k.plain, 0, deck + 0.05, z);
    add(new THREE.TorusGeometry(1.15, 0.06, 6, 28), k.white, 0, deck + 0.03, z).rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.12, 0.12, 0.35, 8), k.dark, s * 1.9, deck - 0.05, -8 + i * 5.4);
  // Flank sonar panels and the towed-array tube
  for (const s of [-1, 1]) {
    for (const z of [-26, -2, 13]) add(fitting(() => new THREE.CapsuleGeometry(1.15, 7, 4, 14).scale(0.55, 1, 1).rotateX(Math.PI / 2), s * (R - 0.42), -0.7, z), skin);
    // Torpedo tube doors
    for (const y of [0.4, -1.5]) { const d = add(new THREE.CircleGeometry(0.62, 20), k.dark, s * 4.62, y, -45.1); d.rotation.y = s * 1.12; }
  }
  add(fitting(() => new THREE.CapsuleGeometry(0.32, 44, 4, 10).rotateX(Math.PI / 2), 2.6, deck - 0.75, 2), skin);

  const bow = [];
  for (const s of [-1, 1]) { const p = add(k.plane, k.plain, s * 4.7, 1.9, -36); p.rotation.z = -s * Math.PI / 2; bow.push(p); }
  // Tail: rudders above and below, stern planes with end plates
  const rudders = [], sterns = [];
  const top = add(k.tail, k.plain, 0, 1.6, 42.5); rudders.push(top);
  const low = add(k.tail, k.red, 0, -1.6, 42.5); low.rotation.z = Math.PI; low.scale.y = 0.92; rudders.push(low);
  for (const s of [-1, 1]) {
    const p = add(k.tail, k.plain, s * 1.6, 0, 42.5); p.rotation.z = -s * Math.PI / 2; sterns.push(p);
    const e = add(k.end, k.plain, s * 7.9, -1.6, 43.9);
    e.userData.fixed = true;
  }
  // Pump-jet: a shroud around a many-bladed rotor
  const shroud = add(new THREE.CylinderGeometry(3.05, 2.55, 5, 40, 1, true), k.plain, 0, 0, 51.6); shroud.rotation.x = -Math.PI / 2;
  add(new THREE.TorusGeometry(3.05, 0.13, 8, 40), k.plain, 0, 0, 49.1);
  add(new THREE.TorusGeometry(2.55, 0.1, 8, 40), k.metal, 0, 0, 54.1);
  for (let i = 0; i < 8; i++) { const v = add(new THREE.BoxGeometry(0.1, 2.2, 1.6), k.plain); v.position.set(Math.sin((i * Math.PI) / 4) * 1.9, Math.cos((i * Math.PI) / 4) * 1.9, 50); v.rotation.z = -(i * Math.PI) / 4; }
  const prop = new THREE.Group();
  add(new THREE.ConeGeometry(0.85, 4.2, 20), k.bronze, 0, 0, 1.4, prop).rotation.x = Math.PI / 2;
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2, blade = new THREE.Group();
    const q = add(new THREE.BoxGeometry(0.85, 1.85, 0.09), k.bronze, 0, 1.45, 0, blade);
    q.rotation.y = 0.75;
    blade.rotation.z = a;
    prop.add(blade);
  }
  prop.position.z = 52.3;
  g.add(prop);

  // Hits: [distance along the hull, angle, size]. The hull shader cuts the holes, plates go round them
  let known = 0, plates = [];
  g.userData.scars = (list = []) => {
    if (list.length === known && list.at(-1)?.[0] === g.userData.newest) return;
    known = list.length; g.userData.newest = list.at(-1)?.[0];
    for (const p of plates) { g.remove(p); p.geometry.dispose(); }
    plates = list.map((q) => tornPlates(q, k.ripped));
    if (plates.length) g.add(...plates);
    for (let i = 0; i < MAX_SCARS; i++) { const q = list[i], v = damage.uScars.value[i]; if (q) { const p = hullPoint(q[0], q[1]); v.set(p.x, p.y, p.z, q[2]); } else v.set(0, 0, 0, 0); }
  };
  // 0 is whole, 1 is crushed flat; everything bolted to the hull is dragged in with it
  let rest = null;
  g.userData.crush = (c) => {
    damage.uCrush.value = c;
    rest ??= g.children.filter((o) => o.material !== skin).map((o) => ({ o, p: o.position.clone(), s: o.scale.clone(), r: o.rotation.z }));
    for (const [i, q] of rest.entries()) {
      const near = Math.min(1, Math.max(0, c * 2 - Math.abs(q.p.z + 4) / 55)), side = Math.sin(i * 12.9);
      q.o.position.set(q.p.x * (1 - 0.5 * near), q.p.y * (1 - 0.52 * near), q.p.z * (1 - 0.16 * c));
      q.o.scale.copy(q.s).multiplyScalar(1 - 0.22 * near); q.o.rotation.z = q.r + side * 0.35 * near;
    }
  };
  // Keep only the bow half (1) or the stern half (-1)
  g.userData.half = (side) => { damage.uCut.value = side; for (const o of g.children) if (o.material !== skin) o.visible = (o.position.z + 5) * side < 0; };
  g.userData.dispose = () => { skin.dispose(); for (const p of plates) p.geometry.dispose(); };

  g.rotation.order = 'YXZ';
  g.userData.animate = (dt, { speed = 0, rudder = 0, climb = 0, depth = 100 }) => {
    prop.rotation.z += dt * speed * 0.55;
    for (const r of rudders) r.rotation.y = (r === low ? 1 : -1) * rudder * 0.5;
    sterns.forEach((p) => { p.rotation.x = climb * 0.4; });
    bow.forEach((p) => { p.rotation.x = -climb * 0.35; });
    const up = depth < 17 ? 4.6 : 0;
    masts.position.y += (deck + 1.6 + up - masts.position.y) * Math.min(1, dt * 0.9);
  };
  return g;
}

// A bent scrap of plating
let scrapShape;
export function createScrap() {
  kit ??= buildKit();
  if (!scrapShape) {
    scrapShape = new THREE.PlaneGeometry(1, 1, 3, 3);
    const p = scrapShape.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (1 + 0.5 * Math.sin(i * 5.1)), p.getY(i) * (1 + 0.5 * Math.sin(i * 3.3)), 0.28 * Math.sin(i * 2.7));
    scrapShape = scrapShape.toNonIndexed(); scrapShape.computeVertexNormals();
  }
  return new THREE.Mesh(scrapShape, kit.ripped);
}

export function createTorpedo() {
  kit ??= buildKit();
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 7.4, 6, 16), kit.dark); body.rotation.x = Math.PI / 2; g.add(body);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 1.1, 16), (kit.band ??= throughWater(new THREE.MeshStandardMaterial({ color: 0xb8541f, roughness: 0.5 })))); band.rotation.x = Math.PI / 2; band.position.z = -2.6; g.add(band);
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.5, 0.9), kit.metal); f.position.z = 3.9; f.rotation.z = (i * Math.PI) / 2; f.translateY(0.55); g.add(f); }
  g.rotation.order = 'YXZ';
  return g;
}

function missileSkin() { // pale grey paint with panel lines, seams and scuffs
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; // x runs along the body
  const g = c.getContext('2d');
  g.fillStyle = '#a9b0b3'; g.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '50,58,64'},${0.02 + 0.05 * Math.abs(Math.sin(i * 7.1))})`; g.fillRect((i * 137.5) % 1024, (i * 61.7) % 128, 20 + (i * 31) % 120, 1 + (i % 5)); }
  g.fillStyle = 'rgba(35,42,48,0.75)';
  for (const x of [70, 215, 330, 560, 700, 815, 940]) g.fillRect(x, 0, 2, 128);
  for (const [x, y, w, h] of [[350, 20, 90, 34], [590, 74, 70, 30], [840, 30, 60, 26]]) { g.fillRect(x, y, w, 1.5); g.fillRect(x, y + h, w, 1.5); g.fillRect(x, y, 1.5, h); g.fillRect(x + w, y, 1.5, h); }
  g.fillStyle = '#7c2f24'; g.fillRect(945, 0, 10, 128); // warning band by the engine
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

function buildMissileKit() {
  const r = 0.5, side = (o) => throughWater(new THREE.MeshStandardMaterial(o));
  // Outline from the rounded nose to the tapered tail, turned about the long axis
  const line = [[0, -5]];
  for (let i = 1; i <= 10; i++) { const k = i / 10; line.push([r * Math.sqrt(1 - (1 - k) ** 2.1), -5 + 1.5 * k]); }
  line.push([r, 2.6], [r * 0.9, 3.1], [r * 0.7, 3.5]);
  const body = new THREE.LatheGeometry(line.map(([x, y]) => new THREE.Vector2(Math.max(0.001, x), y)), 28);
  const uv = body.attributes.uv, pos = body.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getY(i) + 5) / 8.5, uv.getX(i) * 2);
  body.rotateX(Math.PI / 2);
  const booster = new THREE.CylinderGeometry(r * 0.98, r * 0.98, 1.5, 28); booster.rotateX(Math.PI / 2);
  const nozzle = new THREE.CylinderGeometry(0.24, 0.4, 0.5, 20, 1, true); nozzle.rotateX(-Math.PI / 2);
  const plume = (radius, length) => { const g = new THREE.CylinderGeometry(radius * 0.25, radius, length, 18, 8, true); g.translate(0, -length / 2, 0); g.rotateX(-Math.PI / 2); return g; };
  const fire = (hot, cool, power) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: shared.uTime, uHot: { value: new THREE.Vector3(...hot) }, uCool: { value: new THREE.Vector3(...cool) } },
    vertexShader: 'varying float vL; varying vec3 vN, vV; uniform float uTime; void main(){ vL = 1.0 - uv.y; vec3 q = position; q.xy *= 1.0 + 0.16 * vL * sin(uTime * 71.0 + vL * 19.0) + 0.1 * vL * sin(uTime * 43.0 + vL * 31.0); vec4 p = modelViewMatrix * vec4(q, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying float vL; varying vec3 vN, vV; uniform vec3 uHot, uCool; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), ${power}) * pow(1.0 - vL, 1.5) * smoothstep(0.0, 0.03, vL); gl_FragColor = vec4(mix(uHot, uCool, smoothstep(0.0, 0.6, vL)) * f, 1.0); }`,
  });
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,250,230,1)'); grad.addColorStop(0.12, 'rgba(255,214,140,0.75)'); grad.addColorStop(0.4, 'rgba(255,130,50,0.2)'); grad.addColorStop(1, 'rgba(255,90,20,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return {
    body, booster, nozzle,
    skin: side({ map: missileSkin(), roughness: 0.55, metalness: 0.15 }),
    case: side({ color: 0x5a6165, roughness: 0.5, metalness: 0.4 }),
    burnt: side({ color: 0x1b1b1c, roughness: 0.7, metalness: 0.5, side: THREE.DoubleSide }),
    wing: finGeometry({ chord: 0.75, tip: 0.6, thick: 0.09, span: 2.3, sweep: 0.12 }),
    fin: finGeometry({ chord: 0.7, tip: 0.5, thick: 0.07, span: 0.95, sweep: 0.25 }),
    core: plume(0.5, 6), shroud: plume(1.25, 13),
    hot: fire([1.6, 1.5, 1.2], [1.3, 0.75, 0.25], '1.2'), warm: fire([1.0, 0.55, 0.2], [0.7, 0.2, 0.04], '2.0'),
    halo: new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false }),
  };
}

let missileKit;
const missilePart = () => (missileKit ??= buildMissileKit());

// The spent booster, which falls away on its own
export function createBooster() {
  const k = missilePart(), g = new THREE.Group();
  g.add(new THREE.Mesh(k.booster, k.case));
  const n = new THREE.Mesh(k.nozzle, k.burnt); n.position.z = 0.95; g.add(n);
  return g;
}

export function createMissile() {
  const k = missilePart(), g = new THREE.Group(), add = (geo, mat, x = 0, y = 0, z = 0, to = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); to.add(o); return o; };
  add(k.body, k.skin);
  const booster = createBooster(); booster.position.z = 4.2; g.add(booster);
  const hinge = (geo, z, angle) => { // folds flat along the body until it is needed
    const turn = new THREE.Group(), fold = new THREE.Group();
    turn.rotation.z = angle; fold.position.set(0, 0.42, z); turn.add(fold); g.add(turn);
    add(geo, k.case, 0, 0, 0, fold);
    return fold;
  };
  const wings = [hinge(k.wing, -0.4, Math.PI / 2), hinge(k.wing, -0.4, -Math.PI / 2)];
  const fins = [0, 1, 2, 3].map((i) => hinge(k.fin, 2.7, Math.PI / 4 + (i * Math.PI) / 2));
  const scoop = add(new THREE.BoxGeometry(0.42, 0.34, 1.1), k.burnt, 0, -0.45, 1.5);
  const flame = new THREE.Group(); flame.position.z = 5.3; g.add(flame);
  add(k.shroud, k.warm, 0, 0, 0, flame); add(k.core, k.hot, 0, 0, 0, flame);
  const halo = new THREE.Sprite(k.halo); halo.position.z = 1.2; flame.add(halo);
  g.rotation.order = 'YXZ';
  g.scale.setScalar(1.25); // a little over life size, so it reads from a distance
  let open = 0, tail = 0;
  g.userData.animate = (dt, stage) => {
    tail = Math.min(1, tail + (stage >= 1 && stage < 4 ? dt * 4 : 0));
    open = Math.min(1, open + (stage === 3 ? dt * 2.2 : 0));
    for (const f of fins) f.rotation.x = (1 - tail) * 1.5;
    for (const w of wings) { w.rotation.x = (1 - open) * 1.55; w.visible = stage < 4; }
    scoop.visible = open > 0.3;
    booster.visible = stage < 3;
    flame.visible = stage === 2;
    if (flame.visible) { const j = 0.85 + Math.random() * 0.3; flame.scale.set(j, j, 0.85 + Math.random() * 0.35); halo.scale.setScalar(11 * j); }
  };
  return g;
}

// The pods of one decoy, drawn as points of light that stay visible a long way off
export function createDecoy() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PODS * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(PODS), 1).setUsage(THREE.DynamicDrawUsage));
  const o = new THREE.Points(geo, podMaterial ??= new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: shared,
    vertexShader: `
      attribute float aGlow; varying float vGlow, vCore; uniform float uFogDensity, uScale;
      void main() {
        vec4 mv = viewMatrix * vec4(position, 1.0); float d = max(-mv.z, 1.0);
        gl_Position = projectionMatrix * mv;
        float core = max(1.1 * uScale / d, 3.6); // the pod itself, never smaller than a few pixels
        gl_PointSize = min(core * 9.0, 380.0); vCore = core / gl_PointSize;
        vGlow = aGlow * exp(-pow(d * uFogDensity * 0.62, 2.0));
      }`,
    fragmentShader: `
      varying float vGlow, vCore;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
        float core = smoothstep(vCore, vCore * 0.45, d), halo = pow(1.0 - d, 3.0);
        gl_FragColor = vec4((vec3(0.8, 0.97, 1.0) * core + vec3(0.07, 0.42, 0.55) * halo * 0.75) * vGlow, 1.0);
      }`,
  }));
  o.frustumCulled = false;
  o.renderOrder = 7;
  return o;
}
