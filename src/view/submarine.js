// A modern nuclear attack submarine, about 110 m long, built in code. The bow points at -Z.
import * as THREE from 'three';
import { PODS } from '../sim/pods.js';
import { shared } from './water.js';

let podMaterial;
import { throughWater } from './seabed.js';

const R = 5.6;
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

// Cross-section radius along the hull; z from -55 (bow) to 55 (stern)
function radiusAt(z) {
  if (z < -39) { const t = (z + 39) / 16; return R * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.3)); }
  if (z < 17) return R;
  const t = (z - 17) / 38;
  return R * (1 - 0.82 * t ** 1.75);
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
      if (y > 0 && z > -30 && z < 34) y = Math.min(y, r * 0.965); // flat walking deck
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
    hullMat: m({ map, bumpMap: bump, bumpScale: 1, roughness: 0.8, metalness: 0 }),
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

export function createSubmarine() {
  kit ??= buildKit();
  const k = kit;
  const g = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); parent.add(o); return o; };
  add(k.hull, k.hullMat);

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
    const h = add(new THREE.CylinderGeometry(0.92, 0.96, 0.14, 20), k.plain, i % 2 ? 1.15 : -1.15, deck + 0.02, -25 - Math.floor(i / 2) * 2.25);
    add(new THREE.TorusGeometry(0.98, 0.05, 6, 24), k.dark, 0, 0.05, 0, h).rotation.x = Math.PI / 2;
  }
  for (const z of [2, 21]) {
    add(new THREE.CylinderGeometry(0.75, 0.8, 0.18, 18), k.plain, 0, deck + 0.05, z);
    add(new THREE.TorusGeometry(1.15, 0.06, 6, 28), k.white, 0, deck + 0.03, z).rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.12, 0.12, 0.35, 8), k.dark, s * 1.9, deck - 0.05, -8 + i * 5.4);
  // Flank sonar panels and the towed-array tube
  for (const s of [-1, 1]) {
    for (const z of [-26, -2, 13]) { const p = add(new THREE.CapsuleGeometry(1.15, 7, 4, 14), k.plain, s * (R - 0.42), -0.7, z); p.scale.set(0.55, 1, 1); p.rotation.x = Math.PI / 2; }
    // Torpedo tube doors
    for (const y of [0.4, -1.5]) { const d = add(new THREE.CircleGeometry(0.62, 20), k.dark, s * 4.62, y, -45.1); d.rotation.y = s * 1.12; }
  }
  const tube = add(new THREE.CapsuleGeometry(0.32, 58, 4, 10), k.plain, 2.6, deck - 0.75, 9); tube.rotation.x = Math.PI / 2;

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

export function createTorpedo() {
  kit ??= buildKit();
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 7.4, 6, 16), kit.dark); body.rotation.x = Math.PI / 2; g.add(body);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 1.1, 16), new THREE.MeshStandardMaterial({ color: 0xb8541f, roughness: 0.5 })); band.rotation.x = Math.PI / 2; band.position.z = -2.6; g.add(band);
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.5, 0.9), kit.metal); f.position.z = 3.9; f.rotation.z = (i * Math.PI) / 2; f.translateY(0.55); g.add(f); }
  g.rotation.order = 'YXZ';
  return g;
}

export function createMissile() {
  kit ??= buildKit();
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 8, 16), kit.white); body.rotation.x = Math.PI / 2; g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2, 16), kit.dark); nose.rotation.x = -Math.PI / 2; nose.position.z = -5; g.add(nose);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.75, 7, 14), new THREE.MeshBasicMaterial({ color: 0xffc063, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  flame.rotation.x = Math.PI / 2; flame.position.z = 7.2; g.add(flame);
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.6, 1.3), kit.dark); f.position.z = 3.2; f.rotation.z = (i * Math.PI) / 2; f.translateY(0.8); g.add(f); }
  g.rotation.order = 'YXZ';
  g.userData.flame = flame;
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
