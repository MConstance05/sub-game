// The missiles that are not nuclear: the cruise missile from the hatches, the Tomahawk with its capsule, the three missiles that go after things in the
// air, the destroyer's torpedo rocket and the small rockets of its launchers. Each is one turned body with painted skin, one mesh for all that is
// fixed to it, and its fire. Noses point at -z.
import { painted } from './squeeze.js';
import * as THREE from 'three';
import { throughWater } from './seabed.js';
import { finGeometry } from './fittings.js';
import { gather } from './traffic.js';
import { createJet } from './plumes.js';
import { glareMaterial } from './submarine.js';

const M4 = THREE.Matrix4, E = new THREE.Euler(), Q = new THREE.Quaternion(), HALF = Math.PI / 2, rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new M4().compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const round = (a, m) => new M4().makeRotationZ(a).multiply(m); // the same thing turned about the long axis. 0 is on top
const turned = (line, n = 40) => new THREE.LatheGeometry(line.map(([z, r]) => new THREE.Vector2(Math.max(0.001, r), z)), n).rotateX(HALF);
const std = (o) => throughWater(new THREE.MeshStandardMaterial(o));
// A nose from its tip to where the body has its full width. blunt: 0.5 is round, 1 a cone
const nose = (z, len, r, blunt, tip = 0, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const k = (i / n) ** 1.7; return [z + len * k, tip + (r - tip) * (1 - (1 - k) ** 2) ** blunt]; });
// A turned body whose skin runs once round it (from the keel, up the starboard side) and along it from z0 to z1
function body(line, z0, z1, n = 48) {
  const g = turned(line, n), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getZ(i) - z0) / (z1 - z0), uv.getX(i)); return g;
}

// ---- paint -----------------------------------------------------------------
// A sheet to paint a skin on, in metres along the body and in shares of the way round it: 0 keel, 0.25 starboard, 0.5 the top, 0.75 port
function sheet(z0, z1, r, W, H, base, seed) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), rand = rnd(seed), px = W / (z1 - z0), py = H / (2 * Math.PI * r), X = (z) => (z - z0) * px, Y = (v) => (1 - v) * H;
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  const s = {
    g, X, Y, band(z, len, color) { g.fillStyle = color; g.fillRect(X(z), 0, len * px, H); },
    // Handling, salt and rain: blotches, long faint streaks and small chips
    wear(k = 1) {
      for (let i = 0; i < 90; i++) { const x = rand() * W, y = rand() * H, q = (0.04 + rand() * 0.22) * W, a = g.createRadialGradient(0, 0, 0, 0, 0, q), d = rand() < 0.55 ? '20,26,30' : '255,255,250'; a.addColorStop(0, `rgba(${d},${0.055 * k})`); a.addColorStop(1, `rgba(${d},0)`); g.save(); g.translate(x, y); g.scale(1, 0.45); g.fillStyle = a; g.fillRect(-q, -q, 2 * q, 2 * q); g.restore(); }
      for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(${rand() < 0.6 ? '30,36,40' : '250,252,250'},${(0.02 + rand() * 0.06) * k})`; g.fillRect(rand() * W, rand() * H, 20 + rand() * 0.1 * W, 1 + rand() * 1.6); }
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(35,38,40,${0.35 * k})`; g.fillRect(rand() * W, rand() * H, 1 + rand() * 4, 1 + rand() * 2); }
    },
    // A joint all the way round, with a lit edge and its screws
    joint(z, screws = 0) {
      const x = X(z); g.fillStyle = 'rgba(12,15,17,0.8)'; g.fillRect(x, 0, Math.max(1.5, 0.008 * px), H); g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(x + Math.max(1.5, 0.008 * px), 0, 1.5, H);
      for (let i = 0; i < screws; i++) { const y = ((i + 0.5) / screws) * H; g.fillStyle = 'rgba(25,29,32,0.75)'; g.beginPath(); g.arc(x + 0.045 * px, y, Math.max(1.3, 0.009 * px), 0, 7); g.fill(); }
    },
    // A cover let into the skin
    panel(z, v, len, high, screws = true) {
      const x = X(z), w = len * px, h = high * py, y = Y(v) - h / 2; g.strokeStyle = 'rgba(15,19,22,0.65)'; g.lineWidth = 1.8; g.strokeRect(x, y, w, h); g.strokeStyle = 'rgba(255,255,255,0.2)'; g.lineWidth = 1; g.strokeRect(x + 1.8, y + 1.8, w, h);
      if (screws) for (let i = 0; i <= 4; i++) for (const q of [y + 5, y + h - 5]) { g.fillStyle = 'rgba(20,24,27,0.7)'; g.fillRect(x + 5 + (i / 4) * (w - 12), q - 1, 2.4, 2.4); }
    },
    slot(z, v, len, high, color = 'rgba(6,8,9,0.92)') { g.fillStyle = color; g.fillRect(X(z), Y(v) - (high * py) / 2, len * px, high * py); },
    // Stencilled words, `size` metres tall, that read the right way round on either side
    words(text, z, v, size, color = 'rgba(28,32,35,0.85)') {
      g.save(); g.translate(X(z), Y(v)); if (v < 0.5) g.scale(-px / py, 1); else g.scale(px / py, -1); g.fillStyle = color; g.font = `600 ${Math.round(size * py)}px "Arial Narrow", "Barlow Condensed", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 0); g.restore();
    },
    // Soot that thickens towards the tail
    soot(from, to, k, color = '18,16,15') { const a = g.createLinearGradient(X(from), 0, X(to), 0); a.addColorStop(0, `rgba(${color},0)`); a.addColorStop(1, `rgba(${color},${k})`); g.fillStyle = a; g.fillRect(X(from), 0, X(to) - X(from), H); },
    done() { const t = painted(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; },
  };
  return s;
}

const kits = {}, kit = (name, make) => (kits[name] ??= make());
const common = () => kit('common', () => ({ parts: std({ vertexColors: true, roughness: 0.5, metalness: 0.3 }), bare: std({ vertexColors: true, roughness: 0.6, metalness: 0.45, side: THREE.DoubleSide }) }));
const mesh = (geo, mat, to, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.z = z; to.add(o); return o; };
// The glare round a flame. It keeps a little size far away, so that a missile on the horizon is still a spark
function glare(to, z, size, least = 0.007) {
  const o = new THREE.Sprite(glareMaterial()); o.position.z = z; o.renderOrder = 6.25; to.add(o); const v = new THREE.Vector3();
  o.userData.flicker = (camera, scale, k = 1) => { const d = camera ? camera.position.distanceTo(o.getWorldPosition(v)) : 0; o.scale.setScalar(Math.max(size * k, (d * least) / scale) * (0.88 + Math.random() * 0.24)); }; return o;
}
// A nozzle with a dark throat, turned back along +z
const bell = (z, throat, mouth, len) => turned([[z - 0.02, throat * 0.9], [z, throat], [z + len * 0.4, throat + (mouth - throat) * 0.62], [z + len, mouth], [z + len, mouth * 0.93], [z + len * 0.4, throat * 0.9 + (mouth - throat) * 0.5], [z + len * 0.1, throat * 0.75], [z + len * 0.05, 0]], 28);

export const tools = { gather, at, round, turned, body, nose, bell, sheet, std, kit, common, mesh, glare }; // for the missiles that have files of their own

// ---- the cruise missile and the Tomahawk ------------------------------------
const R = 0.5, TAIL = 3.5;
function cruiseSkin(k) { // k: a Tomahawk
  const s = sheet(-5, TAIL, R, 2048, 768, k ? '#717c82' : '#b3b7b4', k ? 41 : 97), { g, X, Y } = s;
  s.band(-5, 0.72, k ? '#b9b6a8' : '#6d7376'); s.band(-4.28, 0.05, 'rgba(20,24,26,0.6)'); // the seeker's window
  if (!k) { s.band(-3.3, 0.09, '#b98f2c'); s.band(-3.16, 0.035, '#7f2f22'); } else s.band(-3.05, 0.05, '#7f2f22');
  s.wear(1);
  for (const [z, n] of [[-4.26, 24], [-3.42, 0], [-2.2, 30], [-1.0, 24], [1.62, 30], [2.42, 24], [2.98, 0]]) s.joint(z, n);
  for (const v of [0.25, 0.75]) { s.slot(-0.62, v, 2.12, 0.1); g.strokeStyle = 'rgba(230,235,236,0.25)'; g.lineWidth = 1.5; g.strokeRect(X(-0.62), Y(v) - 0.05 * 244, 2.12 * 241, 0.1 * 244); } // where its wings come out
  s.panel(-2.9, 0.34, 0.5, 0.3); s.panel(-2.9, 0.66, 0.5, 0.3); s.panel(-1.9, 0.2, 0.62, 0.34); s.panel(-1.75, 0.7, 0.42, 0.42); s.panel(1.8, 0.4, 0.4, 0.2); s.panel(1.75, 0.6, 0.5, 0.2); s.panel(-0.4, 0.5, 1.3, 0.24, false); s.panel(0.4, 0.02, 1.0, 0.42);
  for (const v of [0.31, 0.69]) { s.words(k ? 'TLAM  C-1147' : 'ASCM  A-0862', -1.55, v, 0.13); s.words('NO STEP', 0.95, v, 0.075, 'rgba(120,38,28,0.9)'); s.words('LIFT HERE', -3.75, v, 0.07); s.words('▼', -2.32, v, 0.11, 'rgba(120,38,28,0.9)'); s.words('CAUTION  FIN SPRING LOADED', 2.02, v, 0.055, 'rgba(120,38,28,0.9)'); }
  for (const z of [-2.3, 0.95]) s.slot(z, 0.5, 0.16, 0.07, 'rgba(20,24,26,0.8)'); // lugs
  s.soot(2.5, TAIL, 0.75); return s.done();
}
function buildCruise(k) {
  const line = [...nose(-5, k ? 1.35 : 1.75, R, k ? 0.5 : 0.62), [-1, R], [2.42, R], [2.75, R * 0.985], [3.1, R * 0.9], [TAIL, R * 0.74]], C = common();
  // Fixed to it: a cable duct along the back, lugs, the lip of the engine and the cone inside it
  const f = gather(), GREY = k ? 0x68737a : 0xa2a7a4, DARK = 0x1a1d1f;
  f.add(new THREE.BoxGeometry(0.11, 0.07, 2.7), GREY, at(0, R + 0.012, 0.7)); for (const [z, a] of [[-0.68, 0.5], [2.08, -0.5]]) f.add(new THREE.BoxGeometry(0.11, 0.07, 0.16), GREY, at(0, R - 0.005, z, a)); // its ends slope down
  f.add(turned([[TAIL - 0.02, R * 0.745], [TAIL + 0.03, R * 0.72], [TAIL + 0.03, R * 0.64], [TAIL - 0.5, R * 0.56], [TAIL - 0.5, 0]], 32), DARK); f.add(turned([[TAIL - 0.5, R * 0.3], [TAIL - 0.3, R * 0.28], [TAIL + 0.02, 0.02], [TAIL + 0.03, 0]], 20), 0x3a3634);
  for (let i = 0; i < 8; i++) f.add(new THREE.BoxGeometry(0.018, 0.17, 0.06), 0x2b2928, round((i / 8) * 6.2832, at(0, R * 0.43, TAIL - 0.36))); // struts
  for (let i = 0; i < 4; i++) f.add(new THREE.BoxGeometry(0.16, 0.05, 0.62), GREY, round(Math.PI / 4 + i * HALF, at(0, R * 0.965, 2.74, 0.1))); // the feet the fins turn on
  // The air intake, which drops out of the belly: a mouth with a sloping lip and a body that runs back into the skin
  const s = new THREE.BoxGeometry(0.46, 0.4, 1.25, 1, 1, 3), p = s.attributes.position; for (let i = 0; i < p.count; i++) { const q = (p.getZ(i) + 0.625) / 1.25; if (p.getY(i) < 0) p.setY(i, 0.2 - 0.4 * (1 - q ** 1.6 * 0.95)); if (q < 0.01 && p.getY(i) > 0) p.setZ(i, p.getZ(i) - 0.14); p.setX(i, p.getX(i) * (1 - 0.3 * q)); } s.computeVertexNormals();
  const i = gather(); i.add(s, GREY); i.add(new THREE.PlaneGeometry(0.38, 0.33), 0x050607, at(0, -0.015, -0.72, 0.34, Math.PI, 0));
  // Fins and wings, thin and flat, their edges darker
  const fin = gather(), wing = gather(), FIN = { chord: 0.72, tip: 0.46, thick: 0.05, span: 0.98, sweep: 0.3 }, WING = k ? { chord: 0.66, tip: 0.52, thick: 0.075, span: 2.35, sweep: 0.05 } : { chord: 0.95, tip: 0.5, thick: 0.07, span: 1.85, sweep: 0.62 };
  fin.add(finGeometry(FIN), GREY); fin.add(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 12), 0x4a5154, at(0, 0.03, 0)); wing.add(finGeometry(WING), k ? 0x6e7980 : 0xacb1ae); wing.add(new THREE.BoxGeometry(0.09, 0.13, 0.5), 0x565e62, at(0, 0.02, 0));
  return { body: body(line, -5, TAIL), skin: std({ map: cruiseSkin(k), roughness: 0.52, metalness: 0.12 }), fixed: f.done(), scoop: i.done(), fin: fin.done(), wing: wing.done(), parts: C.parts };
}
// The solid rocket that pushes it out of the sea and up, with a clamp in front, a duct along its side, four vanes and its nozzle
function boosterGeometry() {
  return kit('booster', () => {
    const b = gather(), r = R * 0.965, BODY = 0x6f777a, EDGE = 0x3b4245, DARK = 0x191b1c;
    b.add(turned([[-0.75, 0], [-0.75, r * 0.7], [-0.74, r], [0.62, r], [0.74, r * 0.9], [0.76, r * 0.5], [0.76, 0]], 40), BODY); for (const z of [-0.72, -0.1, 0.52]) b.add(turned([[z - 0.045, r - 0.01], [z - 0.04, r + 0.022], [z + 0.04, r + 0.022], [z + 0.045, r - 0.01]], 40), z < -0.5 ? 0x9aa0a0 : EDGE);
    b.add(turned([[0.3, r - 0.002], [0.3, r + 0.004], [0.37, r + 0.004], [0.37, r - 0.002]], 40), 0x8a3324); // a warning band
    for (let i = 0; i < 16; i++) b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 6), EDGE, round((i / 16) * 6.2832, at(0, r + 0.03, -0.72)));
    b.add(new THREE.BoxGeometry(0.12, 0.08, 1.2), EDGE, round(Math.PI, at(0, r + 0.02, -0.05))); for (let i = 0; i < 4; i++) b.add(finGeometry({ chord: 0.3, tip: 0.2, thick: 0.035, span: 0.2, sweep: 0.08 }), EDGE, round(i * HALF, at(0, r * 0.95, 0.52)));
    b.add(bell(0.72, 0.2, 0.37, 0.46), DARK); return b.done();
  });
}
export function createBooster() { const g = new THREE.Group(); mesh(boosterGeometry(), common().bare, g); return g; }

// kind: 'cruise' leaves by a hatch, 'tomahawk' by a torpedo tube in its capsule. stage: see drawMissile
export function createMissile(kind = 'cruise') {
  const k = kit(kind, () => buildCruise(kind === 'tomahawk')), g = new THREE.Group(); mesh(k.body, k.skin, g); mesh(k.fixed, k.parts, g);
  const booster = createBooster(); booster.position.z = 4.2; g.add(booster);
  const hinge = (geo, z, angle, out) => { const turn = new THREE.Group(), fold = new THREE.Group(); turn.rotation.z = angle; fold.position.set(0, out, z); turn.add(fold); g.add(turn); mesh(geo, k.parts, fold); return fold; }; // folds flat along the body until it is needed
  const wings = [hinge(k.wing, -0.45, HALF, 0.4), hinge(k.wing, -0.45, -HALF, 0.4)], fins = [0, 1, 2, 3].map((i) => hinge(k.fin, 2.72, Math.PI / 4 + i * HALF, 0.46)), scoop = mesh(k.scoop, k.parts, g, 1.5);
  const jet = createJet('booster', { wide: 0.36, long: 9.5, sheath: 1.15, rough: 1, mouth: 0.37 }), after = createJet('second', { wide: 0.27, long: 4.6, sheath: 0.7, rough: 0.7, shocks: 0.9, bright: 1.1, mouth: 0.37 }); jet.position.z = 5.32; after.position.z = TAIL + 0.035; g.add(jet, after);
  const shine = glare(g, 5.9, 6.5); g.rotation.order = 'YXZ'; g.scale.setScalar(1.25); // a little over life size, so it reads from a distance
  let open = 0, tail = 0;
  g.userData.animate = (dt, stage, camera) => {
    tail = Math.min(1, tail + (stage >= 1 && stage !== 4 && stage !== 5 ? dt * 4 : 0)); open = Math.min(1, open + (stage === 3 || stage === 6 ? dt * 2.2 : 0));
    for (const f of fins) { f.rotation.x = (1 - tail) * 1.5; f.visible = tail > 0; } // inside the body until it is out of its tube
    for (const w of wings) { w.rotation.x = (1 - open) * 1.55; w.visible = stage !== 4 && open > 0; }
    scoop.visible = open > 0.2 && stage !== 4; scoop.position.y = -0.3 - 0.27 * Math.min(1, Math.max(0, open * 1.6 - 0.4));
    booster.visible = stage < 3 || stage === 5; jet.visible = stage === 2 || stage === 5; after.visible = stage === 6; shine.visible = jet.visible || after.visible;
    if (shine.visible) { const j = 0.93 + Math.random() * 0.14; jet.scale.set(j, j, (0.88 + Math.random() * 0.24) * (stage === 5 ? 0.7 : 1)); /* the sea holds it short */ after.scale.copy(jet.scale); shine.position.z = stage === 6 ? TAIL + 0.4 : 5.9; shine.userData.flicker(camera, 1.25, stage === 6 ? 0.55 : 1); }
  };
  return g;
}

// ---- its capsule -------------------------------------------------------------
// A painted steel tube with a domed cap, which falls open in two parts, the cap and the empty tube
function buildCapsule() {
  const r = 0.62, C = common(), cap = [[-4.35, 0]]; for (let i = 1; i <= 12; i++) { const q = i / 12; cap.push([-4.35 + 0.62 * q, r * Math.sqrt(1 - (1 - q) ** 2)]); }
  const s = sheet(-4.35, 5.55, r, 2048, 512, '#54605f', 23); s.band(-4.35, 1.05, '#a5552a'); s.band(-3.3, 0.1, '#20262a'); s.band(4.75, 0.8, '#3c4646'); s.wear(1.4); for (const [z, n] of [[-3.2, 28], [-1.4, 0], [1.6, 24], [4.7, 28]]) s.joint(z, n);
  for (const v of [0.27, 0.73]) { s.words('CAPSULE  LAUNCHING  UGM', -0.85, v, 0.13, 'rgba(225,228,220,0.8)'); s.words('◄ FORWARD', 1.75, v, 0.1, 'rgba(225,228,220,0.75)'); s.words('DO NOT ROLL', 3.5, v, 0.11, 'rgba(215,170,60,0.85)'); s.panel(2.2, v + 0.12, 0.5, 0.3); }
  s.soot(4.4, 5.55, 0.4); const hoop = (z) => turned([[z - 0.09, r - 0.01], [z - 0.075, r + 0.028], [z + 0.075, r + 0.028], [z + 0.09, r - 0.01]], 36);
  const f = gather(), e = gather(), t = gather(); for (const z of [-2.6, 0.9, 4.4]) f.add(hoop(z), 0x2c3336); for (const z of [-1.6, 2.6]) for (const a of [0, Math.PI]) f.add(new THREE.BoxGeometry(0.14, 0.06, 0.34), 0x2c3336, round(a, at(0, r + 0.02, z)));
  f.add(turned([[5.5, 0.34], [5.62, 0.3], [5.62, 0]], 24), 0x15181a); for (let i = 0; i < 12; i++) f.add(new THREE.CylinderGeometry(0.028, 0.028, 0.04, 6), 0x8a9192, round((i / 12) * 6.2832, at(0, 0.45, 5.55, HALF)));
  e.add(turned([[-3.2, r], [-3.2, r * 0.93], [-3.6, r * 0.93], [-3.7, 0]], 36), 0x1b1f20); t.add(turned([[-3.2, r], [-3.2, r * 0.93], [4.9, r * 0.93], [4.9, 0]], 36), 0x141718); // the insides
  return { cap: body([...cap, [-3.2, r]], -4.35, 5.55), tube: body([[-3.2, r], [4.9, r], [5.4, r * 0.88], [5.55, r * 0.7], [5.55, 0]], -4.35, 5.55), skin: std({ map: s.done(), roughness: 0.5, metalness: 0.35 }), fixed: f.done(), inCap: e.done(), inTube: t.done(), bare: C.bare };
}
export function createCapsule(part) {
  const k = kit('capsule', buildCapsule), g = new THREE.Group();
  if (part !== 'tube') mesh(k.cap, k.skin, g); if (part !== 'cap') { mesh(k.tube, k.skin, g); mesh(k.fixed, k.bare, g); } if (part) mesh(part === 'cap' ? k.inCap : k.inTube, k.bare, g);
  g.rotation.order = 'YXZ'; g.scale.setScalar(1.25); let out = 0;
  g.userData.animate = part ? null : (dt) => { out += dt; g.scale.setScalar(0.88 + 0.37 * Math.min(1, Math.max(0, (out - 0.8) / 0.8))); }; // a tight fit in the torpedo tube, over life size once it is out
  return g;
}

// ---- missiles that go after things in the air ----------------------------------
// 'anti' meets other missiles: slim, with long low strakes. 'sam' goes for aircraft: a glass eye, and small wings to steer by. 'shield' is the
// destroyer's, against ballistic missiles: a slim upper part on a wide first stage. 'slim' leaves a cell of the launcher in the deck: white, with dark rings and a stepped nose
const DARTS = {
  anti: { z0: -2.3, z1: 1.85, r: 0.15, base: '#cfd3d2', nose: 1.0, blunt: 0.66, jet: { wide: 0.115, long: 3.7, shocks: 0.8, bright: 1.15, mouth: 0.13 } },
  sam: { z0: -2.3, z1: 1.85, r: 0.15, base: '#aab2b0', nose: 0.42, blunt: 0.5, jet: { wide: 0.115, long: 3.7, shocks: 0.8, bright: 1.15, mouth: 0.13 } },
  slim: { z0: -2.3, z1: 1.85, r: 0.094, base: '#e8e8e2', nose: 0.34, blunt: 0.6, start: 0.7, jet: { wide: 0.085, long: 3.6, shocks: 0.9, bright: 1.25, mouth: 0.085 } },
  shield: { z0: -2.3, z1: 1.85, r: 0.15, base: '#d9dcda', nose: 0.95, blunt: 0.7, jet: { wide: 0.15, long: 5.2, sheath: 1.2, mouth: 0.156 } },
};
function buildDart(kind) {
  const K = DARTS[kind], { r, z0, z1 } = K, C = common(), s = sheet(z0, z1, r, 1536, 256, K.base, { anti: 61, sam: 83, shield: 29, slim: 47 }[kind]), f = gather(), fin = gather(), front = gather(), PALE = kind === 'sam' ? 0x99a19f : 0xc2c7c6, DARK = 0x30363a;
  let line;
  if (kind === 'shield') {
    s.band(z0, 0.95, '#8d9597'); s.band(0.42, 1.43, '#7f888a'); s.band(-0.62, 0.07, '#b98f2c'); s.band(-0.5, 0.03, '#7f2f22');
    line = [...nose(z0, K.nose, r * 0.8, K.blunt), [-0.2, r * 0.8], [0.12, r * 0.8], [0.4, r * 1.32], [1.7, r * 1.32], [1.78, r * 1.2], [z1, r * 1.05]];
  } else if (kind === 'sam') { s.band(z0, 0.42, '#0d1114'); s.band(-1.88, 0.16, '#7a8384'); s.band(-0.92, 0.06, '#b98f2c'); s.band(0.38, 0.04, '#7f2f22'); line = [...nose(z0, K.nose, r, K.blunt), [1.7, r], [z1, r * 0.9]]; }
  else if (kind === 'slim') {
    s.band(z0, 0.4, '#30363a'); s.band(-1.86, 0.26, '#15181a'); s.band(-1.5, 0.05, '#2f5f9a'); s.band(-1.3, 0.035, '#d9b43a'); s.band(-0.55, 0.03, '#7d8586'); s.band(1.3, 0.2, '#15181a');
    line = [...nose(z0, K.nose, r * 0.62, K.blunt), [-1.9, r * 0.62], [-1.84, r * 0.9], [-1.6, r], [1.72, r], [z1, r * 0.92]];
  } else { s.band(z0, 0.95, '#e6e3d6'); s.band(-1.35, 0.03, '#33393c'); s.band(-0.72, 0.06, '#b98f2c'); s.band(-0.6, 0.03, '#7f2f22'); line = [...nose(z0, K.nose, r, K.blunt), [1.68, r], [z1, r * 0.88]]; }
  s.wear(0.7); for (const [z, n] of [[-1.3, 10], [-0.35, 10], [0.34, 0], [1.24, 12]]) s.joint(z, n); for (const v of [0.31, 0.69]) { s.words({ anti: 'ESSM  0418', sam: 'SAM-N  227', shield: 'SM  3-0092', slim: 'MD  1174' }[kind], -0.02, v, kind === 'slim' ? 0.045 : 0.07); s.words('NO HANDHOLD', 0.8, v, 0.035, 'rgba(120,38,28,0.9)'); s.panel(-1.05, v, 0.24, 0.1); }
  s.soot(1.3, z1, 0.6);
  const mouth = kind === 'shield' ? r * 1.05 : r * 0.88; f.add(turned([[z1 - 0.01, mouth * 1.005], [z1 + 0.015, mouth * 0.98], [z1 + 0.015, mouth * 0.82], [z1 - 0.1, mouth * 0.5], [z1 - 0.14, 0]], 24), 0x171819);
  if (kind === 'slim') { // two thin feelers beside the nose, and small fins that unfold
    for (const q of [1, -1]) { f.add(new THREE.CylinderGeometry(0.009, 0.013, 0.34, 7), DARK, at(q * r * 0.86, 0, -2.0, HALF)); f.add(new THREE.BoxGeometry(0.03, 0.03, 0.1), DARK, at(q * r * 0.9, 0, -1.8)); }
    for (const z of [-0.95, 0.5]) f.add(new THREE.BoxGeometry(0.03, 0.014, 0.12), 0x9aa09e, at(0, r + 0.004, z));
    fin.add(finGeometry({ chord: 0.26, tip: 0.16, thick: 0.016, span: 0.2, sweep: 0.08 }), PALE);
  } else if (kind === 'anti') { // low strakes that run on into the tail
    for (let i = 0; i < 4; i++) f.add(new THREE.BoxGeometry(0.014, 0.085, 1.75), PALE, round(Math.PI / 4 + i * HALF, at(0, r + 0.035, 0.32))); f.add(new THREE.BoxGeometry(0.035, 0.022, 2.6), PALE, at(0, r + 0.004, 0.25));
    fin.add(finGeometry({ chord: 0.36, tip: 0.2, thick: 0.026, span: 0.3, sweep: 0.12 }), PALE); fin.add(new THREE.CylinderGeometry(0.03, 0.035, 0.05, 8), DARK, at(0, 0.012, 0.02));
  } else if (kind === 'sam') {
    for (let i = 0; i < 4; i++) f.add(finGeometry({ chord: 0.85, tip: 0.5, thick: 0.02, span: 0.1, sweep: 0.2 }), PALE, round(Math.PI / 4 + i * HALF, at(0, r * 0.97, 0.45))); f.add(turned([[-1.9, r - 0.002], [-1.9, r + 0.006], [-1.86, r + 0.006], [-1.86, r - 0.002]], 24), 0x8b9395);
    fin.add(finGeometry({ chord: 0.4, tip: 0.24, thick: 0.026, span: 0.33, sweep: 0.14 }), PALE); front.add(finGeometry({ chord: 0.2, tip: 0.09, thick: 0.018, span: 0.2, sweep: 0.08 }), DARK);
  } else {
    for (let i = 0; i < 4; i++) f.add(new THREE.BoxGeometry(0.013, 0.07, 1.0), PALE, round(Math.PI / 4 + i * HALF, at(0, r * 0.8 + 0.03, -0.5))); for (const z of [0.44, 1.52]) f.add(turned([[z - 0.02, r * 1.3], [z - 0.015, r * 1.36], [z + 0.015, r * 1.36], [z + 0.02, r * 1.3]], 28), 0x4b5356); f.add(new THREE.BoxGeometry(0.04, 0.03, 1.25), 0x59615f, at(0, r * 1.33, 1));
    fin.add(finGeometry({ chord: 0.46, tip: 0.26, thick: 0.03, span: 0.36, sweep: 0.16 }), 0x8d9597);
  }
  return { body: body(line, z0, z1, 32), skin: std({ map: s.done(), roughness: 0.45, metalness: 0.12 }), fixed: f.done(), fin: fin.done(), front: kind === 'sam' ? front.done() : null, parts: C.parts, foot: kind === 'shield' ? r * 1.25 : r * 0.93 };
}
export function createDart(kind = 'anti') {
  const k = kit('dart-' + kind, () => buildDart(kind)), K = DARTS[kind], g = new THREE.Group(), fins = []; mesh(k.body, k.skin, g); mesh(k.fixed, k.parts, g);
  for (let i = 0; i < 4; i++) { const f = new THREE.Group(); f.rotation.z = Math.PI / 4 + i * HALF; fins.push(mesh(k.fin, k.parts, f, 1.44)); fins.at(-1).position.y = k.foot; if (k.front) { fins.push(mesh(k.front, k.parts, f, -1.5)); fins.at(-1).position.y = 0.135; } g.add(f); }
  const jet = createJet('dart-' + kind, K.jet), shine = glare(g, K.z1 + 0.35, 2.3); jet.position.z = K.z1 + 0.02; g.add(jet); g.rotation.order = 'YXZ'; g.scale.setScalar(1.6); let out = 0;
  g.userData.animate = (burning, dt = 0, size = 1, camera) => { // it fits its tube, and unfolds and grows to a little over life size once it is out
    out = Math.min(1, out + (burning ? dt * 2.5 : 0)); for (const f of fins) f.scale.y = 0.15 + 0.85 * out; const low = K.start ?? 0.85, scale = size > 1 || K.start ? low + (1.6 * size - low) * out : 0.9 + 0.7 * out; g.scale.setScalar(scale);
    jet.visible = shine.visible = burning; if (burning) { const j = 0.92 + Math.random() * 0.16; jet.scale.set(j, j, 0.82 + Math.random() * 0.36); shine.userData.flicker(camera, scale); }
  };
  return g;
}

// ---- the missile of the anti-air launcher in the deck -----------------------------------------------
// It is made to fit its cell: 3.4 m long and 25 cm across, with eight fins that lie folded round the body and swing out once it is clear. A pale radome, a
// grey part with its electronics, the warhead and the motor behind it
export const ROUND = { long: 3.42, r: 0.125, fold: 2.25 };
function buildRound() {
  const { long, r } = ROUND, z0 = -long / 2, z1 = long / 2, C = common(), s = sheet(z0, z1, r, 2048, 384, '#c6cac6', 91), f = gather(), wing = gather(), tail = gather(), PALE = 0xb4b9b7, DARK = 0x3a4043, STEEL = 0x8f9695;
  s.band(z0, 0.5, '#d9d5c4'); s.band(-1.21, 0.4, '#8f9899'); s.band(-0.81, 0.52, '#b9bfbc'); s.band(-0.7, 0.05, '#c9a632'); s.band(0.2, 0.045, '#6d3f22'); s.band(1.18, 0.53, '#a7adab'); s.wear(0.8); for (const [z, n] of [[-1.21, 12], [-0.81, 14], [-0.29, 14], [0.14, 12], [1.18, 12]]) s.joint(z, n);
  for (const v of [0.31, 0.69]) { s.words('GUIDED MISSILE  SURFACE TO AIR', -0.5, v, 0.026); s.words('SER 0227   LOT 12', -0.5, v - 0.06, 0.02); s.words('ROCKET MOTOR', 0.62, v, 0.034, 'rgba(110,50,26,0.9)'); s.words('NO STEP', 0.98, v + 0.08, 0.024, 'rgba(120,38,28,0.9)'); s.panel(-1.02, v, 0.2, 0.09); s.panel(-0.42, v + 0.11, 0.12, 0.06); s.panel(0.36, v - 0.12, 0.1, 0.05); } s.slot(-0.92, 0.5, 0.1, 0.05, 'rgba(40,46,49,0.9)'); s.soot(1.25, z1, 0.5);
  const line = [...nose(z0, 0.62, r, 0.6, 0.004, 18), [1.56, r], [1.62, r * 0.97], [z1 - 0.02, r * 0.93], [z1, r * 0.9]], foot = r + 0.036;
  f.add(turned([[-1.215, r + 0.0005], [-1.212, r + 0.004], [-1.192, r + 0.004], [-1.188, r + 0.0005]], 36), STEEL); f.add(turned([[z1 - 0.004, r * 0.9], [z1 + 0.004, r * 0.86], [z1 - 0.02, r * 0.76], [z1 - 0.09, r * 0.42], [z1 - 0.12, r * 0.34], [z1 - 0.13, 0]], 30), 0x1a1b1c); f.add(turned([[z1 - 0.002, r * 0.91], [z1 + 0.008, r * 0.9], [z1 + 0.008, r * 0.83], [z1 - 0.01, r * 0.8]], 30), 0x6d7473);
  for (const q of [0, Math.PI]) f.add(new THREE.BoxGeometry(0.03, 0.014, 1.75), 0xa4aaa8, round(HALF + q, at(0, r + 0.004, 0.3))); for (const z of [-0.6, 0.42, 1.24]) { f.add(new THREE.BoxGeometry(0.034, 0.02, 0.08), STEEL, at(0, r + 0.008, z)); f.add(new THREE.BoxGeometry(0.07, 0.008, 0.07), STEEL, at(0, r + 0.02, z)); } // the shoes that hang on the rail
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * HALF; for (const [z, l] of [[-0.06, 0.4], [1.42, 0.3]]) { f.add(finGeometry({ chord: l, thick: 0.02, span: 0.04, cap: 0.02, n: 4 }), PALE, round(a, at(0, r - 0.004, z))); f.add(new THREE.CylinderGeometry(0.009, 0.009, l * 0.8, 8).rotateX(HALF), DARK, round(a, at(0, foot, z))); f.add(new THREE.CylinderGeometry(0.03, 0.036, 0.012, 14), STEEL, round(a, at(0, r + 0.002, z))); } }
  wing.add(finGeometry({ chord: 0.4, tip: 0.1, thick: 0.014, span: 0.165, sweep: 0.14, cap: 0.08, n: 5 }), PALE); tail.add(finGeometry({ chord: 0.3, tip: 0.19, thick: 0.013, span: 0.15, sweep: 0.05, cap: 0.08, n: 5 }), PALE);
  const w = wing.done(), t = tail.done(), shut = gather(); for (let i = 0; i < 4; i++) for (const [g, z] of [[w, -0.06], [t, 1.42]]) shut.add(g.clone(), PALE, round(Math.PI / 4 + i * HALF, at(0, foot, z, 0, 0, ROUND.fold)));
  return { body: body(line, z0, z1, 40), skin: std({ map: s.done(), roughness: 0.42, metalness: 0.12 }), fixed: f.done(), fins: [[w, -0.06], [t, 1.42]], shut: shut.done(), parts: C.parts, foot };
}
// One that flies. out: how far its fins have swung out, size: how large it is drawn
export function createRound() {
  const k = kit('round', buildRound), g = new THREE.Group(), fins = []; mesh(k.body, k.skin, g); mesh(k.fixed, k.parts, g);
  for (let i = 0; i < 4; i++) { const a = new THREE.Group(); a.rotation.z = Math.PI / 4 + i * HALF; for (const [geo, z] of k.fins) { const o = mesh(geo, k.parts, a, z); o.position.y = k.foot; fins.push(o); } g.add(a); }
  const jet = createJet('round', { wide: 0.09, long: 3.3, sheath: 1.05, shocks: 0.8, bright: 1.3, mouth: 0.088 }), shine = glare(g, ROUND.long / 2 + 0.3, 1.7); jet.position.z = ROUND.long / 2 + 0.01; g.add(jet); g.rotation.order = 'YXZ';
  g.userData.fly = (out, size, burning, camera) => { for (const f of fins) f.rotation.z = ROUND.fold * (1 - out); g.scale.setScalar(size); jet.visible = shine.visible = burning > 0; if (jet.visible) { const j = 0.92 + Math.random() * 0.16; jet.scale.set(j, j, (0.82 + Math.random() * 0.36) * burning); shine.userData.flicker(camera, size); } };
  g.userData.fly(1, 1, 1); return g;
}
// Up to n that lie in their cells with their fins folded
export function createRounds(n) {
  const k = kit('round', buildRound), g = new THREE.Group(), m = new M4(), all = [[k.body, k.skin], [k.fixed, k.parts], [k.shut, k.parts]].map(([geo, mat]) => { const o = new THREE.InstancedMesh(geo, mat, n); o.frustumCulled = false; g.add(o); return o; });
  g.userData = { put(i, x, y, z) { m.makeTranslation(x, y, z); if (i < n) for (const o of all) o.setMatrixAt(i, m); }, show(c) { for (const o of all) { o.count = Math.min(c, n); o.visible = c > 0; o.instanceMatrix.needsUpdate = true; } }, dispose() { for (const o of all) o.dispose(); } }; return g;
}

// ---- the destroyer's rockets ----------------------------------------------------
// The rocket that carries a torpedo: the torpedo's nose under a cap, a ring that lets it go, the motor and four fins
function buildSeaRocket() {
  const r = 0.27, z0 = -1.81, z1 = 1.7, C = common(), s = sheet(z0, z1, r, 1536, 384, '#c4c9c5', 71), f = gather(), PALE = 0xa9b0ae;
  s.band(z0, 0.72, '#46534a'); s.band(-0.78, 0.09, '#b98f2c'); s.band(-0.56, 0.035, '#7f2f22'); s.band(0.62, 1.08, '#939c9b'); s.wear(1); for (const [z, n] of [[-1.09, 16], [-0.36, 20], [0.62, 20], [1.3, 0]]) s.joint(z, n);
  for (const v of [0.31, 0.69]) { s.words('RUR  5-0633', 0.15, v, 0.1); s.words('ROCKET MOTOR', 0.95, v, 0.055, 'rgba(120,38,28,0.9)'); s.panel(-0.28, v - 0.12, 0.24, 0.16); } s.soot(1.0, z1, 0.6);
  f.add(turned([[-0.4, r - 0.004], [-0.39, r + 0.014], [-0.33, r + 0.014], [-0.32, r - 0.004]], 32), 0x7a8384); for (const a of [0.6, 2.2, 3.7, 5.3]) f.add(new THREE.BoxGeometry(0.06, 0.03, 0.14), 0x4a5154, round(a, at(0, r + 0.012, -0.36))); f.add(new THREE.BoxGeometry(0.06, 0.035, 1.7), PALE, round(Math.PI, at(0, r + 0.005, 0.45)));
  for (let i = 0; i < 4; i++) { f.add(finGeometry({ chord: 0.6, tip: 0.34, thick: 0.035, span: 0.4, sweep: 0.2 }), PALE, round(Math.PI / 4 + i * HALF, at(0, 0.215, 1.38))); f.add(new THREE.BoxGeometry(0.07, 0.03, 0.5), 0x59615f, round(Math.PI / 4 + i * HALF, at(0, 0.24, 1.42))); }
  const line = [...nose(z0, 0.72, r, 0.5), [-0.37, r], [1.3, r], [1.36, 0.238], [1.66, 0.238], [z1, 0.215]];
  return { body: body(line, z0, z1), skin: std({ map: s.done(), roughness: 0.5, metalness: 0.12 }), fixed: f.done(), bell: (() => { const b = gather(); b.add(bell(1.64, 0.12, 0.205, 0.18), 0x191b1c); return b.done(); })(), parts: C.parts, bare: C.bare };
}
export function createSeaRocket() {
  const k = kit('searocket', buildSeaRocket), g = new THREE.Group(); mesh(k.body, k.skin, g); mesh(k.fixed, k.parts, g); mesh(k.bell, k.bare, g);
  const jet = createJet('searocket', { wide: 0.19, long: 5, sheath: 1.15, mouth: 0.2 }), shine = glare(g, 2.2, 3.4); jet.position.z = 1.82; g.add(jet); g.rotation.order = 'YXZ'; let size = 1;
  g.userData.animate = (dt, stage, camera) => { size = Math.min(2.1, size + dt * 1.1); g.scale.setScalar(size); jet.visible = shine.visible = stage === 0; if (jet.visible) { const j = 0.92 + Math.random() * 0.16; jet.scale.set(j, j, 0.85 + Math.random() * 0.3); shine.userData.flicker(camera, size); } };
  return g;
}
// One of the ten from a launcher on the roof of the hangar: a stubby charge on a thin motor, with a ring round its tail
export function createSalvoRocket() {
  const k = kit('salvo', () => {
    const f = gather(), O = 0x59645c; f.add(turned([...nose(-0.95, 0.3, 0.15, 0.5, 0.05), [-0.05, 0.15], [0.08, 0.085], [0.85, 0.085], [0.9, 0.06], [0.9, 0]], 24), O); f.add(turned([[-0.5, 0.149], [-0.5, 0.154], [-0.43, 0.154], [-0.43, 0.149]], 24), 0xb98f2c);
    f.add(turned([[0.55, 0.15], [0.55, 0.162], [0.88, 0.162], [0.88, 0.15], [0.55, 0.15]], 24), 0x3f4744); for (let i = 0; i < 6; i++) f.add(new THREE.BoxGeometry(0.012, 0.075, 0.3), 0x3f4744, round((i / 6) * 6.2832, at(0, 0.12, 0.71))); return { geo: f.done(), mat: common().bare };
  }), g = new THREE.Group(); mesh(k.geo, k.mat, g); const jet = createJet('salvo', { wide: 0.075, long: 2.4, shocks: 0.6, mouth: 0.15 }), shine = glare(g, 1.1, 1.5, 0.005); jet.position.z = 0.9; g.add(jet); g.rotation.order = 'YXZ'; g.scale.setScalar(1.5);
  g.userData.animate = (burning, camera) => { jet.visible = shine.visible = burning; if (burning) { jet.scale.z = 0.8 + Math.random() * 0.4; shine.userData.flicker(camera, 1.5); } }; return g;
}
// The fire of a Hellfire, whose body is in hellfire.js
export function hellfireFire(g) { const jet = createJet('hellfire', { wide: 0.058, long: 1.8, shocks: 0.8, bright: 1.1, mouth: 0.066 }), shine = glare(g, 1.0, 1.1); jet.position.z = 0.817; g.add(jet); return (camera, scale) => { jet.scale.z = 0.8 + Math.random() * 0.4; shine.userData.flicker(camera, scale); }; }
