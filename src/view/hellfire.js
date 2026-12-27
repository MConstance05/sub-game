// The Hellfire of the helicopter, life size, nose at -z and the middle of its body at the origin: a glass eye with a mirror that turns behind it, four small
// wings in front, four long ones behind with flaps to steer by, and two shoes on its back that ride the rail. The helicopter hangs up the same one it fires.
import * as THREE from 'three';
import { tools } from './missiles.js';

const { at, round, turned, body, sheet, std, kit, common, mesh } = tools, R = 0.089, NOSE = -0.768, TAIL = 0.8, HALF = Math.PI / 2;
const DARK = 0x23262a, FIN = 0x3e4239, STEEL = 0x8d9496;
// A flat fin with bevelled edges, from its outline as [along the body, out from the foot]
const plate = (line, thick) => new THREE.ExtrudeGeometry(new THREE.Shape(line.map(([z, y]) => new THREE.Vector2(z, y))), { depth: thick - 0.005, bevelThickness: 0.0025, bevelSize: 0.003, bevelSegments: 1, steps: 1 }).translate(0, 0, 0.0025 - thick / 2).rotateY(-HALF);
const rod = (r, long, n = 10) => new THREE.CylinderGeometry(r, r, long, n);

function skin() {
  const s = sheet(NOSE, TAIL, R, 2048, 512, '#484c42', 53), { g, X, Y } = s, px = X(1) - X(0);
  s.band(NOSE, 0.012, '#24272a'); s.band(-0.655, 0.04, '#c19a2e'); s.band(-0.215, 0.05, '#c19a2e'); s.band(0.225, 0.045, '#6b4a2c'); s.wear(0.8);
  const joint = (z, screws) => { // finer than those of the big missiles
    g.fillStyle = 'rgba(8,10,11,0.85)'; g.fillRect(X(z), 0, 0.0022 * px, 512); g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(X(z) + 0.0024 * px, 0, 1.4, 512);
    for (let i = 0; i < screws; i++) for (const [r, c] of [[0.0042, 'rgba(12,14,15,0.9)'], [0.0026, 'rgba(120,126,124,0.8)']]) { g.fillStyle = c; g.beginPath(); g.ellipse(X(z + 0.012), ((i + 0.5) / screws) * 512, r * px, r * px * 0.7, 0, 0, 7); g.fill(); }
  };
  for (const [z, n] of [[-0.7, 0], [-0.6, 8], [-0.385, 12], [-0.15, 12], [0.19, 12], [0.775, 16]]) joint(z, n);
  for (const v of [0.27, 0.73]) {
    g.fillStyle = '#c9ccc6'; g.fillRect(X(-0.352), Y(v) - 46, 0.1 * px, 92); g.fillStyle = 'rgba(30,33,34,0.85)'; for (let i = 0; i < 8; i++) g.fillRect(X(-0.346), Y(v) - 39 + i * 10.5, (0.05 + ((i * 7) % 5) * 0.0085) * px, 4); // its data plate
    s.words('AGM-114M', 0.02, v + (v < 0.5 ? 0.035 : -0.035), 0.028, 'rgba(206,176,72,0.92)'); s.words('GUIDED MISSILE, SURFACE ATTACK', 0.02, v - (v < 0.5 ? 0.03 : -0.03), 0.013, 'rgba(206,176,72,0.85)');
    s.words('WARNING', 0.41, v + (v < 0.5 ? 0.03 : -0.03), 0.026, 'rgba(214,180,66,0.92)'); s.words('2-MAN LIFT', 0.41, v - (v < 0.5 ? 0.018 : -0.018), 0.017, 'rgba(206,208,200,0.85)'); s.words('WT 48 kg / 106 LBS', 0.41, v - (v < 0.5 ? 0.058 : -0.058), 0.015, 'rgba(206,208,200,0.8)');
    s.panel(-0.56, v + 0.13, 0.05, 0.05, false);
  }
  for (const v of [0.12, 0.88]) s.words('LASER', -0.675, v, 0.02, 'rgba(122,134,84,0.8)');
  s.soot(0.62, TAIL, 0.75); return std({ map: s.done(), roughness: 0.55, metalness: 0.08 });
}

// What the glass of the eye throws back: little straight ahead and more towards its edge, with the bright sky on top
function shine() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'), d = g.createImageData(256, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) { // y: 0 at the rim, 127 at the tip. x runs round from the keel, and 128 is on top
    const e = 1 - y / 127, up = Math.exp(-(((x - 116) / 34) ** 2)) * Math.max(0, Math.sin(Math.min(1, Math.max(0, (e - 0.3) / 0.5)) * Math.PI)), k = y * 1024 + x * 4; d.data[k] = 70 + 150 * up; d.data[k + 1] = 84 + 146 * up; d.data[k + 2] = 88 + 152 * up; d.data[k + 3] = 255 * Math.min(0.9, 0.1 + 0.5 * e ** 4 + 0.5 * up);
  }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function build() {
  const f = gatherAll(), nose = Array.from({ length: 13 }, (_, i) => { const k = i / 12; return [NOSE + k * 0.168, 0.0655 + (R - 0.0655) * Math.sin(k * HALF) ** 0.9]; });
  return { body: body([[NOSE, 0.0615], ...nose, [TAIL, R]], NOSE, TAIL, 40), skin: skin(), fixed: f, parts: common().parts,
    dome: turned(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * HALF; return [-0.762 - 0.053 * Math.cos(a), 0.0618 * Math.sin(a)]; }), 32), glass: std({ map: shine(), transparent: true, depthWrite: false, roughness: 0.05, metalness: 0 }) };
}
function gatherAll() {
  const f = tools.gather(), wing = plate([[0.2, 0], [0.315, 0.076], [0.596, 0.076], [0.596, 0]], 0.0115), flap = plate([[0.604, 0], [0.604, 0.076], [0.7, 0.076], [0.752, 0.045], [0.752, 0]], 0.0095), front = plate([[-0.565, 0], [-0.515, 0.047], [-0.435, 0.047], [-0.42, 0]], 0.009);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * HALF, put = (geo, color, x, y, z, rx = 0) => f.add(geo, color, round(a, at(x, y, z, rx)));
    put(wing, FIN, 0, R - 0.003, 0); put(flap, 0x353a33, 0, R - 0.003, 0); put(front, FIN, 0, R - 0.003, 0); // their feet stand in the skin
    put(rod(0.0062, 0.08), DARK, 0, R + 0.037, 0.6); put(new THREE.BoxGeometry(0.021, 0.007, 0.4), FIN, 0, R, 0.4); put(new THREE.BoxGeometry(0.017, 0.006, 0.13), FIN, 0, R - 0.0005, -0.49); // the flap's hinge, and the seats the wings stand on
    f.add(rod(0.0055, 0.006, 6), STEEL, round(i * HALF + 0.4, at(0, R - 0.0025, -0.625)));
  }
  // The shoes that ride the rail, and the socket of the cable that joins it to the helicopter until it goes
  for (const [z, long] of [[-0.3, 0.075], [0.45, 0.095]]) { f.add(new THREE.BoxGeometry(0.05, 0.007, long + 0.03), DARK, at(0, R - 0.0005, z)); f.add(new THREE.BoxGeometry(0.018, 0.014, long), STEEL, at(0, R + 0.008, z)); f.add(new THREE.BoxGeometry(0.034, 0.006, long), STEEL, at(0, R + 0.0165, z)); }
  f.add(new THREE.BoxGeometry(0.032, 0.012, 0.062), 0x4a5050, at(0, R + 0.001, -0.12)); for (const x of [-0.008, 0.008]) f.add(rod(0.0045, 0.004, 8), 0xb08d45, at(x, R + 0.0085, -0.12));
  // The tail: a bevelled ring round the nozzle, which goes in to a dark throat. A place given twice keeps its edge sharp
  f.add(turned([[TAIL, R], [0.815, 0.083], [0.815, 0.083], [0.815, 0.064], [0.815, 0.064], [0.775, 0.052], [0.73, 0.027], [0.72, 0.026], [0.72, 0]], 40), 0x1d1f20); f.add(rod(0.025, 0.004, 24), 0x0a0b0c, at(0, 0, 0.721, HALF));
  // The eye: a ring that holds the glass, a dark well, and the mirror on its mount
  f.add(turned([[NOSE - 0.0035, 0.0605], [NOSE - 0.0035, 0.0655], [NOSE + 0.001, 0.0665], [NOSE + 0.004, 0.0655]], 40), 0x5c6262);
  f.add(turned([[-0.735, 0], [-0.738, 0.047], [-0.738, 0.047], [-0.767, 0.0615]], 40), 0x54451f);
  const eye = at(0, 0, -0.768, 0.16, -0.2), on = (geo, color, m = at(0, 0, 0)) => f.add(geo, color, eye.clone().multiply(m));
  on(turned([[-0.004, 0.0], [0.004, 0.026], [-0.006, 0.041], [-0.006, 0.041], [-0.006, 0.0445], [-0.006, 0.0445], [0.012, 0.0445]], 32), 0xb9c0be); on(rod(0.0105, 0.026, 16), 0x565d5d, at(0, 0, -0.012, HALF)); on(rod(0.0062, 0.003, 12), 0xc7a24a, at(0, 0, -0.026, HALF));
  for (let i = 0; i < 4; i++) on(new THREE.BoxGeometry(0.0028, 0.036, 0.003), 0x3a4040, round(i * HALF, at(0, 0.025, -0.01)));
  return f.done();
}

export function createHellfire() {
  const k = kit('hellfire', build), g = new THREE.Group(); mesh(k.body, k.skin, g); mesh(k.fixed, k.parts, g); const o = mesh(k.dome, k.glass, g); o.renderOrder = 5.2; // the sea is drawn at 5, and would cover the glass
  g.rotation.order = 'YXZ'; g.userData.animate = () => {}; return g;
}
