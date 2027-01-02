// An aircraft comes apart: in the air, on the water or on the ground. How much is left of it depends on how it arrives, as with real ones. Near the speed of sound, nose first, it
// shatters: a tall burst of water, a fire that is soon drowned, and small scraps strewn far ahead, of which only light ones stay afloat. At medium speed
// wings, tail and middle are torn apart and tumble on, the fuel burns in a ball that rolls forward, and then on the sea. A slow or flat one leaves a few
// large pieces that float for a while, settle and go down. A helicopter throws its blades, rolls over and sinks.
// Everything comes from a fixed stock: see MOST. The shapes are in airwreck.js, the water in crashwater.js, the fall itself in src/sim/fall.js.
import * as THREE from 'three';
import { waveHeight } from './water.js';
import { wreckPieces, wreckPaint, bitShapes } from './airwreck.js';
import { createSpray, createScars } from './crashwater.js';

const MOST = { pieces: 40, bits: 240 }; // large pieces, and small ones of each of the four shapes
const rand = (a, b) => a + (b - a) * Math.random(), j = (k) => (Math.random() - 0.5) * k, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), some = (n) => Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
const KIND = ['plane', 'heli', 'jet'], BULK = { jet: 1, heli: 0.75, plane: 1.7 }, USUAL = { jet: [200, 0.9], heli: [28, 1.3], plane: [95, 0.8] };
const PAINT = { jet: [0.20, 0.22, 0.235], heli: [0.23, 0.26, 0.28], plane: [0.42, 0.44, 0.45] };
// Which large pieces there are, by how hard it was. The first is the one that carries on for the host while it falls
const SETS = {
  jet: { shatter: ['finL', 'finR', 'stabL', 'stabR'], break: ['mid', 'tail', 'wingL', 'wingR', 'finL', 'finR', 'stabL', 'stabR'], soft: ['restR', 'nose', 'wingR'], air: ['mid', 'nose', 'tail', 'wingL', 'wingR', 'finL', 'finR', 'stabL', 'stabR'] },
  heli: { shatter: ['boom'], break: ['cabin', 'nose', 'boom', 'blade', 'blade', 'blade', 'blade'], soft: ['body', 'boom', 'blade', 'blade', 'blade', 'blade'], air: ['cabin', 'nose', 'boom', 'blade', 'blade', 'blade', 'blade'] },
  plane: { shatter: ['fin', 'wingLo', 'wingRo', 'dome'], break: ['mid', 'nose', 'tail', 'wingLi', 'wingLo', 'wingRi', 'wingRo', 'dome', 'fin'], soft: ['mid', 'nose', 'tail', 'wingLi', 'wingLo', 'wingRi', 'wingRo', 'dome', 'fin'], air: ['mid', 'nose', 'tail', 'wingLi', 'wingLo', 'wingRi', 'wingRo', 'dome', 'fin'] },
};
const FUELLED = /^(mid|tail|rest|wing[LR]i?$|body|cabin)/, M = new THREE.Matrix4(), E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), A = new THREE.Vector3(), W = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), HUE = new THREE.Color();
const turned = (out, x, y, z, angle) => { P.set(x, y, z); const l = P.length(); return l < 1e-6 ? out : out.premultiply(Q.setFromAxisAngle(P.multiplyScalar(1 / l), angle * l)); };

export function createAirCrash(stage) {
  const { scene, effects: fx } = stage, spray = createSpray(scene), scars = createScars(scene), pieces = [], spare = [], rides = new Map(), past = new Map(), fires = []; let bits = null, next = 0, few = 1, serial = 0;
  const sea = (x, z) => waveHeight(x, z, stage.time), ground = (x, z) => stage.terrain.heightAt(x, z), near = (x, y, z) => stage.camera.position.distanceTo(P.set(x, y, z));

  // ---- small pieces: a fixed number of each shape, drawn together ------------------------------
  function shapes() {
    if (bits) return bits; const mat = wreckPaint('jet'); bits = bitShapes().map((geo) => {
      const m = new THREE.InstancedMesh(geo, mat, MOST.bits); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, HUE.setRGB(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.visible = false; m.castShadow = false; scene.add(m); return { m, list: [] };
    }); return bits;
  }
  // light: it stays on the surface for a while. Others go straight down
  function bit(x, y, z, vx, vy, vz, size, kind, { light = Math.random() < 0.35 } = {}) {
    const which = Math.random() < 0.5 ? 0 : Math.random() < 0.5 ? 1 : Math.random() < 0.6 ? 2 : 3, B = shapes()[which]; if (B.list.length >= MOST.bits) B.list.shift(); const c = PAINT[kind], dark = Math.random() < 0.35 ? 0.16 : Math.random() < 0.3 ? 0.5 : 0.95, k = rand(0.75, 1.15) * dark;
    B.list.push({ x, y, z, vx, vy, vz, s: size, a: rand(0, 6.28), w: rand(4, 17) * (size > 0.6 ? 0.5 : 1), ax: j(2), ay: j(2), az: j(2), t: 0, in: 0, light: light && which < 3, stay: rand(9, 42), sink: rand(1, 2.6), c: which > 1 && Math.random() < 0.6 ? [0.14 * k, 0.145 * k, 0.11 * k] : [c[0] * k, c[1] * k, c[2] * k] });
  }
  function moveBits(dt) {
    if (!bits) return; const eye = stage.camera.position;
    for (const { m, list } of bits) {
      let n = 0; for (const b of list) {
        b.t += dt; const floor = ground(b.x, b.z);
        if (b.in === 0) { // through the air: light and flat, so the air soon slows it
          const k = Math.exp(-dt * (0.22 + 0.16 / (b.s + 0.25))); b.vx *= k; b.vz *= k; b.vy = b.vy * k - 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.w * dt;
          const level = floor > 0 ? floor : b.y < 4 ? sea(b.x, b.z) : -9; if (b.y < level) {
            b.y = level; b.in = floor > 0 ? 3 : b.light ? 1 : 2; const v = Math.hypot(b.vx, b.vy, b.vz); if (b.in < 3) { const f = clamp(v / 30, 0.2, 1.3) * (0.5 + b.s); if (few > 0.5 || Math.random() < 0.5) for (let i = some(3.2 * few); i > 0; i--) spray.throw(b.x + j(0.5), b.y, b.z + j(0.5), b.vx * 0.10 + j(4), rand(3, 9) * Math.sqrt(f), b.vz * 0.10 + j(4), rand(0.25, 0.6) * f, rand(0.7, 1.3), { grow: 1.3, drag: 0.5 }); if (b.s > 0.35) fx.emit('foam', b.x, 0.3, b.z, b.vx * 0.03, 0, b.vz * 0.03, rand(0.8, 1.9) * f, rand(3, 8), 1, 0.5); } else for (let i = 0; i < 2; i++) fx.emit('soot', b.x, b.y + 0.3, b.z, j(3), rand(1, 4), j(3), 0.7, 1.4, 2, 0.4); b.vx *= b.in === 3 ? 0.25 : 0.10; b.vz *= b.in === 3 ? 0.25 : 0.10; b.vy = b.in === 2 ? Math.max(b.vy * 0.25, -9) : 0; b.w *= 0.15; b.t = 0;
          }
        } else if (b.in === 1) { b.y = sea(b.x, b.z) + 0.02; b.x += (b.vx + 0.25) * dt; b.z += (b.vz + 0.1) * dt; b.vx *= Math.exp(-dt * 0.8); b.vz *= Math.exp(-dt * 0.8); if (b.t > b.stay) { b.in = 2; b.vy = 0; } }
        else if (b.in === 2) { const k = Math.exp(-dt * 1.5); b.vx *= k; b.vz *= k; b.vy += (-b.sink - b.vy) * (1 - k); b.x += b.vx * dt + Math.sin(b.t * 1.7 + b.a) * 0.5 * dt; b.y += b.vy * dt; b.z += b.vz * dt + Math.cos(b.t * 1.4 + b.a) * 0.5 * dt; b.a += (b.w + 0.9 * Math.sin(b.t * 2)) * dt; if (b.t < 3 && Math.random() < dt * 9 * few) fx.emit('bubble', b.x, b.y, b.z, j(0.4), 0.6, j(0.4), rand(0.08, 0.3), rand(1.5, 3.5), 0.5, 0.55); if (b.y < floor + 0.05) { b.y = floor + 0.05; b.in = 3; b.t = 0; } }
        const old = b.in === 3 ? clamp((34 - b.t) / 4, 0, 1) : 1; if (old <= 0 || b.y < -260 || b.t > 90) continue; list[n] = b; // at last it has sunk into the ground
        S.setScalar(b.s * (b.y < eye.y && b.in === 1 ? 1 : 1)); if (b.in === 1 || b.in === 3) { E.set(0.18 * Math.sin(stage.time * 1.3 + b.ax * 9), b.a, 0.18 * Math.cos(stage.time * 1.1 + b.az * 9)); Q.setFromEuler(E); } else Q.setFromAxisAngle(A.set(b.ax, b.ay, b.az).normalize(), b.a);
        M.compose(P.set(b.x, b.y - (1 - old) * b.s, b.z), Q, S); m.setMatrixAt(n, M); m.setColorAt(n, HUE.setRGB(...b.c)); n++;
      }
      list.length = n; m.count = n; m.visible = n > 0; if (n) { for (const a of [m.instanceMatrix, m.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }
    }
  }

  // ---- large pieces --------------------------------------------------------------------------
  function piece(kind, name, at, turn, v) {
    const def = wreckPieces(kind)?.[name]; if (!def) return null; if (pieces.length >= MOST.pieces) drop(pieces.find((p) => p.in > 1) ?? pieces[0]);
    const m = spare.pop() ?? new THREE.Mesh(); m.geometry = def.geo; m.material = wreckPaint(kind); m.frustumCulled = true; m.visible = true; m.castShadow = m.receiveShadow = false; m.scale.setScalar(1); scene.add(m); m.quaternion.copy(turn); m.position.copy(def.mid).applyQuaternion(turn).add(at);
    const p = { def, kind, name, m, v: new THREE.Vector3().copy(v), w: new THREE.Vector3(), t: 0, in: 0, wet: 0, burns: 0, full: 0, host: null, trail: {}, id: ++serial, low: 0, tip: rand(-1, 1), side: Math.random() < 0.5 ? -1 : 1, puffs: 0 }; pieces.push(p); return p;
  }
  function drop(p) { const i = pieces.indexOf(p); if (i >= 0) pieces.splice(i, 1); scene.remove(p.m); if (spare.length < MOST.pieces) spare.push(p.m); if (p.trail.plume) stage.plumes.stop(p.trail); for (const [k, r] of rides) if (r.p === p) rides.delete(k); }
  // All pieces of one way of breaking, where they are on the aircraft
  function apart(kind, set, at, turn, v, { missing = 0, skip = () => false } = {}) {
    const out = []; let blades = 0; for (const name of SETS[kind][set]) {
      if (skip(name) || (missing & 1 && /^wingL/.test(name)) || (missing & 2 && /^wingR/.test(name))) continue; const t = name === 'blade' ? turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, blades++ * 1.5708)) : turn, p = piece(kind, name, at, t, v); if (p) out.push(p);
    } return out;
  }

  // ---- water -------------------------------------------------------------------------------
  // dx, dz: the way it goes; v: metres a second; down: 0 along the sea, 1 straight into it; k: its size, a fighter is 1
  function splash(x, z, dx, dz, v, down, k, { dirty = 0, big = true } = {}) {
    const far = near(x, 0, z), much = few * clamp(1.5 - far / 2600, 0.25, 1), flat = 1 - down, hard = clamp(v / 200, 0.08, 1.25), y = sea(x, z), root = Math.sqrt(k), L = Math.min(46, v * flat * 0.20 * root); // it opens the sea along this many metres
    // The crown. It leans the way the aircraft went, the more the flatter it came
    const up = (12 + 35 * Math.sqrt(hard)) * (0.6 + 0.4 * down) * root ** 0.8; for (let i = some((big ? 780 : 150) * much * (0.35 + hard) * root); i > 0; i--) {
      const a = Math.random() * 6.283, c = Math.cos(a), s = Math.sin(a), q = Math.random(), along = q * L, ahead = 1 + 1.15 * c * flat, lift = rand(0.45, 1) * up * (c > 0.3 ? 1 - 0.45 * flat * Math.random() : 1), out = up * rand(0.22, 0.75) * (0.55 + 0.45 * flat) * Math.max(0.25, ahead), r = (1.2 + 3.2 * hard) * k * rand(0.6, 1), ox = dx * c - dz * s, oz = dz * c + dx * s, carry = v * flat * rand(0.02, 0.12);
      spray.throw(x + dx * along + ox * r, y - 0.3, z + dz * along + oz * r, ox * out + dx * carry, lift, oz * out + dz * carry, rand(0.8, 3.1) * root * (big ? 1 : 0.55), rand(1.7, 4.2) * (0.7 + 0.45 * hard), { wait: q * L / Math.max(40, v) + rand(0, 0.10), grow: rand(1.0, 2.0), drag: rand(0.25, 0.5), dirty: dirty * Math.random() });
    }
    // Sheets that shoot forward low over the water, when it slaps down or skids
    if (flat > 0.25) for (let i = some(300 * much * flat * hard * root * (big ? 1 : 0.35)); i > 0; i--) { const a = j(1.3), c = Math.cos(a), s = Math.sin(a), q = Math.random(), sp = v * rand(0.16, 0.52) * (0.6 + 0.4 * c); spray.throw(x + dx * q * L + j(3), y - 0.2, z + dz * q * L + j(3), (dx * c - dz * s) * sp, rand(3, 15) * root, (dz * c + dx * s) * sp, rand(0.6, 1.9) * root, rand(1.1, 2.4), { wait: q * L / Math.max(40, v), grow: 1.8, drag: rand(0.5, 1), dirty: dirty * 0.5 * Math.random() }); }
    // Then the hole closes and throws up a narrow column: the harder and steeper, the taller
    const tall = down * hard; if (big && tall > 0.16) for (let i = some(420 * much * tall * root); i > 0; i--) { const q = Math.random(), w = rand(0.28, 0.6), vv = (18 + 38 * tall) * root ** 0.6 * (1 - 0.7 * q * q), a = Math.random() * 6.283, o = (0.6 + 5 * q) * rand(0.3, 1); spray.throw(x + dx * L * 0.3 + Math.cos(a) * 2.2 * k * q, y - 0.5, z + dz * L * 0.3 + Math.sin(a) * 2.2 * k * q, Math.cos(a) * o + dx * v * flat * 0.05, vv * rand(0.75, 1.05), Math.sin(a) * o + dz * v * flat * 0.05, rand(1, 3.2) * root, rand(3, 5.6), { wait: w, grow: rand(0.9, 1.8), drag: 0.16, dirty: dirty * 0.8 * Math.random() }); }
    for (let i = some((big ? 90 : 14) * much * (0.3 + hard) * root); i > 0; i--) { const q = Math.random(); fx.emit('mist', x + dx * q * (L + 6) + j(9 * k), y + rand(1, 5), z + dz * q * (L + 6) + j(9 * k), dx * v * flat * 0.09 + j(8), rand(2, up * 0.55), dz * v * flat * 0.09 + j(8), rand(2.5, 6.5) * root * (big ? 1 : 0.6), rand(2.5, 6.5), 1.8, 0.34); } // and what hangs in the air after it
  }
  // Under the surface: air driven down along its way, which comes up again in clouds
  function drowned(x, z, dx, dz, v, down, k) {
    const under = stage.camera.position.y < 2, much = few * (under ? 1 : 0.22) * clamp(1.4 - near(x, -10, z) / 900, 0.15, 1), deep = (7 + 20 * clamp(v / 200, 0, 1.2) * (0.35 + 0.65 * down)) * Math.sqrt(k), fwd = v * (1 - down) * 0.16;
    for (let i = some(620 * much * Math.sqrt(k)); i > 0; i--) { const q = Math.random() ** 1.3, w = (1.2 + 4.5 * (1 - q)) * k, s = (1 - q) * 9 * clamp(v / 120, 0.2, 1.3); fx.emit('bubble', x + dx * q * fwd + j(w), -1 - q * deep, z + dz * q * fwd + j(w), j(5) + dx * s, -s * down + j(3), j(5) + dz * s, 0.15 + Math.random() ** 3 * 1.5, rand(3, 9), 0.7, 0.72); }
    for (let i = some(70 * much * k); i > 0; i--) { const q = Math.random(); fx.emit('cloud', x + dx * q * fwd + j(5 * k), -2 - q * deep, z + dz * q * fwd + j(5 * k), j(5) + dx * 4, j(3) - 2, j(5) + dz * 4, rand(2, 5) * k, rand(3, 7), 1.3, 0.3); }
    for (let i = some(9 * much * k); i > 0; i--) fx.emit('pocket', x + dx * Math.random() * fwd + j(4), -deep * rand(0.3, 0.9), z + dz * Math.random() * fwd + j(4), j(3), 2, j(3), rand(1, 2.6) * k, rand(2, 4), 0.5, 0.8);
  }

  // ---- fire -------------------------------------------------------------------------------
  // The fuel goes up as one cloud that rolls on with the wreck. strong: 0 to 1
  function fireball(x, y, z, vx, vz, k, strong, { heat = 1, smoke = 1, most = 34 } = {}) {
    const s = (7 + 9 * strong) * Math.sqrt(k), l = Math.hypot(vx, vz) || 1, go = Math.min(l, most); fx.flash(x, y + 5, z, 46000 * strong * k, 0.45, 0xffc27a); fx.emit('glow', x, y + 2, z, 0, 0, 0, 30 * strong * Math.sqrt(k), 0.12, 0.6, 0.9);
    stage.fireballs.ball(x, y + s * 0.35, z, { size: s, life: 9 * smoke, heat: 0.75 * heat, dark: 2.5, rise: 3.2, torn: 1.25, quick: 4.5, vx: (vx / l) * go * 0.55, vz: (vz / l) * go * 0.55 }); if (strong > 0.5) stage.fireballs.ball(x + (vx / l) * s * 0.9, y + s * 0.22, z + (vz / l) * s * 0.9, { size: s * 0.72, life: 7 * smoke, heat: 0.55 * heat, dark: 2.4, rise: 2.2, torn: 1.3, quick: 3.2, vx: (vx / l) * go * 0.72, vz: (vz / l) * go * 0.72 });
    stage.fireballs.sparks(x, y + 1, z, Math.round(46 * strong * few), 42, 0.9);
    for (let i = some(34 * strong * few); i > 0; i--) { const q = rand(0.15, 0.75); fx.emit('fire', x + j(s * 0.6), y + rand(0, 3), z + j(s * 0.6), vx * q * 0.5 + j(14), rand(3, 17), vz * q * 0.5 + j(14), rand(1.2, 3.4) * Math.sqrt(k), rand(0.5, 1.1), 1.4, 0.85); } // tongues that run ahead of it over the water
  }
  // Fuel that burns on the sea or the ground, in a patch that is drawn out along the way it came
  function pool(x, z, h, long, wide, life, k) { if (fires.length > 5) fires.shift(); fires.push({ x, z, s: Math.sin(h), c: -Math.cos(h), long, wide, life, k, t: 0, key: 'crash' + ++serial, spots: Array.from({ length: 5 }, (_, i) => [i / 4 + j(0.2), j(1.4), rand(0.45, 1)]) }); }
  function burnPools(dt) {
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i]; f.t += dt; const left = 1 - f.t / f.life; if (left <= 0) { fires.splice(i, 1); continue; } const k = f.k * Math.min(1, left * 1.5) * Math.min(1, 0.35 + f.t * 0.8), far = near(f.x, 0, f.z), on = (o, a, b) => { o.x = f.x + f.s * a - f.c * b; o.z = f.z + f.c * a + f.s * b; const g = ground(o.x, o.z); o.y = g > 0 ? g : sea(o.x, o.z) + 0.05; };
      const spots = f.spots.slice(0, Math.max(1, Math.ceil(5 * left))); stage.blaze?.burn(f.key, { k, wide: f.wide * (0.45 + 0.55 * left), over: f.long * 0.5 * left + 1, far, tall: 1.15, dark: 1, thick: 0.8, spot: (o) => { const q = spots[Math.floor(Math.random() * spots.length)]; on(o, q[0] * f.long, q[1] * f.wide * 0.5); }, foot: (o, heart) => { const q = spots[heart ? 0 : Math.floor(Math.random() * spots.length)], r = Math.random() * (heart ? 0.25 : 0.8), a = Math.random() * 6.283; on(o, q[0] * f.long + Math.cos(a) * r * f.wide * q[2], q[1] * f.wide * 0.5 + Math.sin(a) * r * f.wide * 0.55 * q[2]); o.n = UP; o.core = (1 - 0.8 * r) * q[2]; } });
    }
  }

  // ---- what happens -------------------------------------------------------------------------
  const pose = (q) => new THREE.Quaternion().setFromEuler(E.set(q.p ?? 0, -(q.h ?? 0), -(q.r ?? 0)));
  const scraps = (n, x, y, z, v, kind, { spread = 14, lift = 10, size = [0.18, 0.75], hot = 0, wide = 2.5, light } = {}) => { if (hot > 0) stage.fireballs.pieces(x, y + 1, z, some(Math.min(9, n * hot * 0.25) * few), 8, 16 + spread, v.x * 0.6, v.y * 0.6 + lift * 0.5, v.z * 0.6);  for (let i = some(n * few); i > 0; i--) { const q = rand(0.25, 1.05), a = Math.random() * 6.283, s = spread * Math.random(); bit(x + j(wide), y + rand(0, wide * 0.6), z + j(wide), v.x * q + Math.cos(a) * s, v.y * q + lift * Math.random() ** 1.4, v.z * q + Math.sin(a) * s, rand(...size) * (Math.random() < 0.12 ? 1.7 : 1), kind, light === undefined ? {} : { light: Math.random() < light }); } };

  // It breaks up in the air. Its largest piece goes on as the host says; the others go their own ways
  function breaksUp(q, o, v) {
    const kind = KIND[q.ak], turn = pose(q), at = new THREE.Vector3(q.x, q.y, q.z), k = BULK[kind], list = apart(kind, 'air', at, turn, v, { missing: q.wo ?? 0 }); if (!list.length) return false; rides.set(q.i, { p: list[0], seen: stage.time }); list[0].host = q.i;
    for (const p of list) { P.copy(p.def.mid).applyQuaternion(turn); const l = P.length() || 1, push = rand(7, 20) * (p === list[0] ? 0 : 1); p.v.addScaledVector(P, push / l); p.v.y += rand(-2, 7) * (p === list[0] ? 0 : 1); p.w.set(j(5), j(5), j(5)).multiplyScalar(/blade|fin|stab|nose/.test(p.name) ? 1.8 : kind === 'plane' ? 0.4 : 0.9); p.burns = FUELLED.test(p.name) ? rand(3, 12) : Math.random() < 0.3 ? rand(1, 3) : 0; }
    fireball(q.x, q.y, q.z, v.x, v.z, k, 0.85, { heat: 0.9, most: 150 }); scraps(70 * k, q.x, q.y, q.z, v, kind, { spread: 34, lift: 20, hot: 0.4, wide: 4 }); return true;
  }
  // It loses a part on its way down: a wing, the rotor, the tail rotor
  function sheds(q, o, v) {
    const kind = KIND[q.ak], turn = pose(q), at = new THREE.Vector3(q.x, q.y, q.z); if (kind === 'jet') return;
    const thrown = (p, s, spin) => { if (!p) return; P.copy(p.def.mid).applyQuaternion(turn).normalize(); p.v.addScaledVector(P, s); p.v.y += s * 0.5; p.w.set(j(spin), j(spin) + spin * 0.6 * p.side, j(spin)); };
    if (kind === 'heli') { const part = o.getObjectByName(q.fa === 3 ? 'main_rotor' : 'tail_rotor'); if (part) part.visible = false; if (q.fa === 3) for (let n = 0; n < 4; n++) thrown(piece(kind, 'blade', at, turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, n * 1.5708)), v), rand(20, 42), 14); P.set(0.3, 1.9, 9.8).applyQuaternion(turn).add(at); scraps(14, P.x, P.y, P.z, v, kind, { spread: 22, hot: 0.5, wide: 1 }); return; }
    if (q.fa === 3) { const main = piece(kind, 'restL', at, turn, v); if (!main) return; main.host = q.i; main.burns = 99; rides.set(q.i, { p: main, seen: stage.time, lost: 1 }); for (const n of ['wingLi', 'wingLo']) { const p = piece(kind, n, at, turn, v); thrown(p, rand(4, 9), 1.6); if (p) p.burns = n.endsWith('i') ? 9 : 2; } P.set(-5, 0, 1).applyQuaternion(turn).add(at); fireball(P.x, P.y, P.z, v.x, v.z, 1, 0.6, { most: 150 }); scraps(40, P.x, P.y, P.z, v, kind, { spread: 20, hot: 0.5 }); }
  }

  // Called for every aircraft that is falling, before its own model is drawn. True: that model is no longer to be seen
  function falling(q, o, dt) {
    const was = past.get(q.i), v = was?.v ?? new THREE.Vector3(Math.sin(q.h) * Math.cos(q.p) * (q.v ?? 0), Math.sin(q.p) * (q.v ?? 0), -Math.cos(q.h) * Math.cos(q.p) * (q.v ?? 0)), now = was ?? { v, x: q.x, y: q.y, z: q.z, t: stage.time, broke: false }; if (!was) past.set(q.i, now);
    if (dt > 0 && was && stage.time > was.t) { const g = 1 / (stage.time - was.t); S.set((q.x - was.x) * g, (q.y - was.y) * g, (q.z - was.z) * g); if (S.length() < 700) v.lerp(S, Math.min(1, (stage.time - was.t) * 8)); } Object.assign(now, { x: q.x, y: q.y, z: q.z, t: stage.time, h: q.h, p: q.p, r: q.r, kind: KIND[q.ak] });
    if (!now.broke) { now.broke = true; if (near(q.x, q.y, q.z) < 5000) { if (q.fa === 4) breaksUp(q, o, v); else sheds(q, o, v); } } const r = rides.get(q.i);
    if (r) { r.seen = stage.time; const p = r.p; p.m.quaternion.copy(pose(q)); p.m.position.copy(p.def.mid).applyQuaternion(p.m.quaternion); p.m.position.x += q.x; p.m.position.y += q.y; p.m.position.z += q.z; p.v.copy(v); p.m.visible = o.visible; o.visible = false; return true; }
    if (q.ak === 2 && q.fa === 1 && v.length() > 170 && Math.random() < dt * 2.5) scraps(1.5 / few, q.x, q.y, q.z, P.copy(v).multiplyScalar(0.9).clone(), 'jet', { spread: 12, lift: 4, hot: 0.2 }); // too fast for what is damaged: panels tear off
    return false;
  }

  // It meets the sea or the ground
  function crash(e) {
    const kind = Object.hasOwn(BULK, e.k) ? e.k : 'jet', k = BULK[kind], was = past.get(e.i), ride = rides.get(e.i), num = (v, d) => (Number.isFinite(v) ? v : d), v = clamp(num(e.v, USUAL[kind][0]), 3, 450), d = clamp(num(e.d, USUAL[kind][1]), 0, 1.5708), h = num(e.h, 0), down = Math.sin(d), dx = Math.sin(h), dz = -Math.cos(h), land = !e.w;
    const x = was ? was.x : e.x, z = was ? was.z : e.z, y = land ? Math.max(e.y, ground(x, z)) : sea(x, z), turn = was ? pose(was) : pose({ p: num(e.p, -d * 0.8), h: num(e.hd, h), r: num(e.r, 0) }), go = new THREE.Vector3(dx * v * Math.cos(d), 0, dz * v * Math.cos(d)), at = new THREE.Vector3(x, y + 1.5, z); past.delete(e.i);
    if (ride && e.fa === 4) { const p = ride.p; rides.delete(e.i); p.host = null; p.v.set(go.x, -v * down, go.z); p.w.set(j(3), j(3), j(3)); return; } // only its largest piece comes down here, like the others
    const missing = (num(e.wo, 0) | (ride?.lost ?? 0)) & 3; if (ride) drop(ride.p);
    // What is left: the speed at which it meets the water counts, and a flat blow spares more than a steep one
    const blow = v * (0.55 + 0.45 * down) / (kind === 'heli' ? 0.42 : kind === 'plane' ? 0.82 : 1), set = blow > 165 ? 'shatter' : blow > 68 ? 'break' : 'soft', hard = clamp(blow / 190, 0.1, 1.15), few_ = near(x, y, z) > 2600;
    if (!land) { splash(x, z, dx, dz, v, down, kind === 'plane' ? 2.6 : k, { dirty: 0.55 }); drowned(x, z, dx, dz, v, down, k); scars.mark(x, z, h, { long: (9 + v * Math.cos(d) * 0.22) * Math.sqrt(k), wide: (7 + 8 * hard) * Math.sqrt(k), wave: (0.5 + 1.1 * hard) * Math.sqrt(k), reach: 70 + 70 * hard * k, life: 52 + 16 * k, oil: kind === 'heli' ? 0.6 : 1 }); }
    // Fire. The sea soon drowns that of one which goes straight in; fuel that is thrown forward burns in a long cloud
    const fuel = e.fa === 5 ? 0 : kind === 'heli' ? (set === 'soft' ? 0 : 0.5) : set === 'soft' ? (blow > 42 ? 0.2 : 0) : land ? 1 : (0.6 + 0.4 * Math.cos(d)) * (set === 'shatter' ? 0.7 : 1); if (fuel > 0) fireball(x + dx * 3, y + 1, z + dz * 3, go.x, go.z, k, fuel, { heat: set === 'shatter' && !land ? 0.6 : 1.1, smoke: set === 'shatter' ? 0.85 : 1.1 });
    if (fuel > 0.15 && !few_) pool(x + dx * 4, z + dz * 4, h, (6 + v * Math.cos(d) * 0.16) * Math.sqrt(k), (3.2 + 2.2 * fuel) * Math.sqrt(k), (set === 'shatter' ? 11 : 24) * (land ? 2 : 1) * (0.7 + 0.3 * k), 0.35 + 0.5 * fuel);
    if (land) for (let i = some(60 * few * k); i > 0; i--) { const a = Math.random() * 6.283, s = rand(3, 26); fx.emit('soot', x + j(6), y + rand(0, 2), z + j(6), Math.cos(a) * s + go.x * 0.2, rand(5, 30), Math.sin(a) * s + go.z * 0.2, rand(0.6, 2.2), rand(1.2, 3), 2.2, 0.6); }
    // Small pieces: many and far when it was fast, a few when it was not
    const n = { shatter: 250, break: 130, soft: kind === 'heli' ? 34 : 26 }[set] * k ** 0.8; scraps(n * 0.45, x, y + 1, z, S.copy(go).multiplyScalar(land ? 0.5 : 0.62).clone(), kind, { spread: 10 + 26 * hard, lift: 8 + 24 * hard, hot: fuel * 0.35, wide: 4 * k }); scraps(n * 0.35, x, y + 1, z, S.copy(go).multiplyScalar(0.25).clone(), kind, { spread: 8 + 20 * hard, lift: 10 + 26 * hard, hot: fuel * 0.15, wide: 4 * k }); if (!land) scraps(n * 0.2, x, -2, z, S.set(dx * 4, -6 - 10 * down, dz * 4).clone(), kind, { spread: 9, lift: 1, hot: 0, wide: 7 * k, light: 0 });
    // And the large ones
    const last = (missing & 3) && kind === 'jet' && set === 'soft' ? (missing & 2 ? 'restR' : 'restL') : null, whole = kind === 'jet' && set === 'soft' && !missing ? (Math.random() < 0.5 ? 'L' : 'R') : '', list = [];
    if (last || whole) { for (const name of [last ?? 'rest' + whole, 'nose', ...(whole ? ['wing' + whole] : [])]) { const p = piece(kind, name, at, turn, go); if (p) list.push(p); } } else list.push(...apart(kind, set, at, turn, go, { missing, skip: (q) => (set === 'shatter' ? Math.random() < 0.55 : few_ && /fin|stab|blade/.test(q)) }));
    for (const p of list) {
      const keep = { shatter: rand(0.25, 0.55), break: rand(0.14, 0.46), soft: rand(0.18, 0.34) }[set] * (/rest|body|mid|cabin/.test(p.name) ? 0.8 : 1), toss = { shatter: rand(10, 24), break: rand(3, 15), soft: rand(0, 3) }[set] * (/fin|stab|blade|wing/.test(p.name) ? 1.2 : 0.7) / (kind === 'plane' ? 1.3 : 1); P.copy(p.def.mid).applyQuaternion(turn); const l = P.length() || 1; p.v.set(go.x * keep + (P.x / l) * hard * 11 + j(7 * hard), toss, go.z * keep + (P.z / l) * hard * 11 + j(7 * hard)); p.m.position.y = Math.max(p.m.position.y - 1.5 * (set === 'soft'), y - p.def.r * 0.3);
      const spin = { shatter: 9, break: 5, soft: 0.5 }[set] / (1 + p.def.r * 0.12); p.w.set(j(spin), j(spin), j(spin)).addScaledVector(W.set(-dz, 0, dx), -spin * 0.35); if (p.name === 'blade') { const a = Math.random() * 6.283, s = rand(14, 38); p.v.set(go.x * 0.3 + Math.cos(a) * s, rand(5, 19), go.z * 0.3 + Math.sin(a) * s); p.w.set(j(14), j(20), j(14)); }
      p.soft = set === 'soft'; p.burns = fuel > 0 && FUELLED.test(p.name) ? rand(5, 16) * (land ? 2.5 : 1) : Math.random() < 0.25 * fuel ? 2 : 0; if (fuel > 0.3 && FUELLED.test(p.name) && set === 'break' && Math.random() < 0.4) p.bang = rand(0.7, 3.2); if (p.soft && p.in === 0 && !land && /rest|body|mid/.test(p.name)) { p.in = 1; p.v.y = -v * down * 0.25; p.hit = true; }
    }
    if (kind === 'heli' && !land) for (let i = 0; i < 4; i++) { const a = num(e.hd, h) + i * 1.57 + rand(-0.3, 0.3), c = Math.sin(a), s = -Math.cos(a); for (let n = some(26 * few); n > 0; n--) { const r = rand(2, 8); spray.throw(x + c * r, y, z + s * r, c * rand(4, 16) - s * 9, rand(5, 17), s * rand(4, 16) + c * 9, rand(0.5, 1.2), rand(1, 2.2), { wait: i * 0.06 + rand(0, 0.05), grow: 1.5, drag: 0.6 }); } } // its blades beat the water one after another
    const far = near(x, y, z); if (far < 700) stage.shake = Math.max(stage.shake, (0.5 + 0.5 * hard) * k ** 0.5 * (1 - far / 700) * 0.9);
  }

  // A large piece in the air, on the water, under it
  function movePieces(dt) {
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i], { m, v, w, def } = p, at = m.position; p.t += dt; const floor = ground(at.x, at.z), r = def.r, sz = Math.max(def.size.x, def.size.y, def.size.z);
      if (p.host !== null) { const ride = rides.get(p.host); if (!ride || stage.time - ride.seen > 1.5) { if (ride) rides.delete(p.host); p.host = null; } }
      if (p.in === 0 && p.host === null) { // it tumbles, and broad ones catch the air
        const s = v.length(), k = Math.exp(-dt * s * clamp(0.012 / (0.35 + def.tonnes * 0.35), 0.0012, 0.02)); v.multiplyScalar(k); v.y -= 9.8 * dt; at.addScaledVector(v, dt); turned(m.quaternion, w.x, w.y, w.z, dt); w.multiplyScalar(Math.exp(-dt * 0.12));
      }
      if (p.in === 0) {
        if (p.burns > 0) { p.burns -= dt; trail(p, dt); if (p.burns <= 0 && p.trail.plume) stage.plumes.stop(p.trail); }
        if (p.host === null && at.y < (floor > 0 ? floor : at.y < 12 ? sea(at.x, at.z) : -99) + r * 0.3) hits(p, floor);
      } else if (p.in === 1) { // on the surface
        p.wet += dt; const full = clamp(p.wet / def.afloat / (p.soft ? 1.25 : 1), 0, 1.3), level = sea(at.x, at.z), thick = [def.size.x, def.size.y, def.size.z][def.flat], deep = level + thick * (p.kind === 'heli' && def.tonnes > 1 ? -0.2 : def.tonnes > 3 ? 0.06 : 0.16) - thick * 0.55 * full ** 1.5 - 0.4 * p.low, k = Math.exp(-dt * (0.5 + 2.2 / (1 + sz * 0.12)));
        v.x = 0.4 + (v.x - 0.4) * k; v.z = 0.15 + (v.z - 0.15) * k; v.y = (v.y + (deep - at.y) * 5.5 * dt) * Math.exp(-dt * 2.6); p.low *= Math.exp(-dt * 0.5); at.addScaledVector(v, dt); rest(p, dt, full); wash(p, dt, level, full);
        if (p.burns > 0) { p.burns -= dt; const on = Math.hypot(v.x, v.z) < 12 && near(at.x, at.y, at.z) < 2200; if (on) stage.blaze?.burn('wreck' + p.id, { k: 0.5 * Math.min(1, p.burns / 4) * (1 - 0.8 * full), wide: Math.min(4, sz * 0.2), far: near(at.x, at.y, at.z), tall: 0.8, dark: 1, v: [v.x, v.z], spot: (o) => { o.x = at.x + j(sz * 0.3); o.z = at.z + j(sz * 0.3); o.y = Math.max(level, at.y + thick * 0.3); }, foot: (o) => { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()); o.x = at.x + Math.cos(a) * q * sz * 0.26; o.z = at.z + Math.sin(a) * q * sz * 0.26; o.y = Math.max(level, at.y + thick * 0.22 * (1 - q)); o.n = UP; o.core = 1 - q; } }); else trail(p, dt); }
        if (p.bang !== undefined && (p.bang -= dt) < 0) { p.bang = undefined; fireball(at.x, level, at.z, v.x, v.z, 0.45 * BULK[p.kind], 0.7); scraps(16, at.x, level + 1, at.z, S.set(0, 8, 0).clone(), p.kind, { spread: 22, lift: 16, hot: 0.5 }); for (let n = some(70 * few); n > 0; n--) { const a = Math.random() * 6.283, o = rand(3, 13); spray.throw(at.x, level - 0.2, at.z, Math.cos(a) * o, rand(8, 22), Math.sin(a) * o, rand(0.6, 1.6), rand(1.3, 2.6), { grow: 1.6, dirty: 0.5 * Math.random() }); } p.burns = Math.max(p.burns, 6); v.y += 3; w.y += j(1); } // what fuel or weapons it still has go off
        if (full >= 1.25) { p.in = 2; p.t = 0; p.burns = 0; if (p.trail.plume) stage.plumes.stop(p.trail); }
      } else if (p.in === 2) { // it goes down, slowly at first, and air keeps coming out of it
        const k = Math.exp(-dt * 0.7), fall = -(1.6 + 2.2 * Math.min(1, def.tonnes / 6)) * (0.35 + 0.65 * Math.min(1, p.t / 5)); v.x *= k; v.z *= k; v.y += (fall - v.y) * (1 - k); at.addScaledVector(v, dt); nose(p, dt);
        const go = clamp(1 - p.t / 34, 0.06, 1) * few * (stage.camera.position.y < 2 ? 1 : 0.25) * clamp(1.3 - near(at.x, at.y, at.z) / 420, 0, 1); for (let n = some(dt * (14 + 7 * sz) * go); n > 0; n--) { W.set(j(def.size.x * 0.7), j(def.size.y * 0.7), j(def.size.z * 0.7)).applyQuaternion(m.quaternion).add(at); if (W.y < -0.6) fx.emit('bubble', W.x, W.y, W.z, v.x * 0.5 + j(0.8), 0.8, v.z * 0.5 + j(0.8), 0.1 + Math.random() ** 3 * 0.8, rand(3, 8), 0.6, 0.62); } if (at.y > -14 && Math.random() < dt * 9 * few) fx.emit('foam', at.x + j(sz * 0.5), 0.3, at.z + j(sz * 0.5), j(1), 0, j(1), rand(1, 2.6), rand(2, 4), 1, 0.4); // and it boils where it went down
        if (at.y < floor + Math.min(def.size.x, def.size.y, def.size.z) * 0.35) { p.in = 3; p.t = 0; v.set(0, 0, 0); if (near(at.x, at.y, at.z) < 500) stage.silt?.burst(at.x, floor, at.z, clamp(sz / 24, 0.15, 0.6)); }
      } else if (p.in === 3) { if (p.burns > 0 && floor > 0) { p.burns -= dt; stage.blaze?.burn('wreck' + p.id, { k: 0.55 * Math.min(1, p.burns / 6), wide: Math.min(4, sz * 0.2), far: near(at.x, at.y, at.z), tall: 0.9, dark: 1, spot: (o) => { o.x = at.x + j(3); o.z = at.z + j(3); o.y = at.y + 0.6; }, foot: (o) => { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()); o.x = at.x + Math.cos(a) * q * sz * 0.25; o.z = at.z + Math.sin(a) * q * sz * 0.25; o.y = Math.max(ground(o.x, o.z), at.y); o.n = UP; o.core = 1 - q; } }); } else if (p.t > 70) { at.y -= dt * 0.35; if (p.t > 84) { drop(p); continue; } } } // after a while the mud has it
      if (p.in === 2 && (p.t > 120 || at.y < -420)) drop(p);
    }
  }
  const trail = (p, dt) => { const at = p.m.position, s = p.v.length() || 1; if (s > 6) stage.plumes.lay(p.trail, at.x, at.y, at.z, p.v.x / s, p.v.y / s, p.v.z / s, p.def.tonnes > 1.5 ? 'wreck' : 'shard'); if (Math.random() < dt * 16 * few) fx.emit('fire', at.x + j(1.4), at.y + j(1), at.z + j(1.4), p.v.x * 0.75 + j(2), p.v.y * 0.75 + j(2), p.v.z * 0.75 + j(2), rand(0.7, 1.7), rand(0.25, 0.6), 1.3, 0.85); };
  function hits(p, floor) {
    const { v, w, def, m } = p, at = m.position, s = v.length(), flat = Math.hypot(v.x, v.z), dx = v.x / (flat || 1), dz = v.z / (flat || 1), size = clamp(def.r / 5, 0.1, 1.1); if (p.trail.plume) stage.plumes.stop(p.trail);
    if (floor > 0) { at.y = floor + Math.min(def.size.x, def.size.y, def.size.z) * 0.3; if (v.y < -5 && !p.hopped) { p.hopped = true; v.multiplyScalar(0.45); v.y = Math.abs(v.y) * 0.4; w.multiplyScalar(0.6); } else { p.in = 3; p.t = 0; v.set(0, 0, 0); level(p, 1); } for (let i = 0; i < 12 * few; i++) fx.emit('soot', at.x + j(3), floor + 0.5, at.z + j(3), v.x * 0.3 + j(9), rand(3, 12), v.z * 0.3 + j(9), rand(0.8, 2), rand(1.2, 2.6), 2.4, 0.5); return; }
    const y = sea(at.x, at.z); splash(at.x, at.z, dx, dz, Math.min(s, 130), clamp(-v.y / (s || 1), 0, 1), size, { big: def.r > 3.4 && s > 24, dirty: 0.2 }); if (def.r > 1.6) scars.mark(at.x, at.z, Math.atan2(v.x, -v.z), { long: (2 + flat * 0.16) + def.r, wide: 1.6 + def.r * 0.9, wave: 0.18 + 0.5 * size * clamp(s / 60, 0, 1), reach: 24 + 34 * size, life: 24 + 14 * size }); drowned(at.x, at.z, dx, dz, s, clamp(-v.y / (s || 1), 0, 1), size * 0.6);
    if (flat > 30 && flat > -v.y * 1.6 && (p.skips = (p.skips ?? 0) + 1) < 3) { at.y = y + def.r * 0.3; v.x *= 0.62; v.z *= 0.62; v.y = Math.min(9, -v.y * 0.5 + 2); w.multiplyScalar(0.8).add(W.set(dz * 1.5, 0, -dx * 1.5)); return; } // flat and fast, it skips
    const dense = def.tonnes > 1 && s > 62; p.in = dense ? 2 : 1; p.t = 0; p.low = clamp(-v.y / 9, 0, 3); v.multiplyScalar(0.2); v.y = -Math.min(7, s * 0.14); w.multiplyScalar(0.25); if (dense) p.burns = 0;
  }
  // Which way up it comes to lie: on its broad side
  function level(p, k) { A.set(0, 0, 0).setComponent(p.def.flat, 1).applyQuaternion(p.m.quaternion); if (A.y < 0) A.negate(); W.crossVectors(A, UP); const s = W.length(); if (s > 1e-3) p.m.quaternion.premultiply(Q.setFromAxisAngle(W.multiplyScalar(1 / s), Math.asin(Math.min(1, s)) * k)); }
  function rest(p, dt, full) {
    const { m, w, def } = p, heavy = p.kind === 'heli' && /body|cabin/.test(p.name);
    if (heavy) { const over = p.side * (A.set(0, 1, 0).applyQuaternion(m.quaternion).y > -0.93 ? 0.85 : 0); W.set(0, 0, 1).applyQuaternion(m.quaternion).setY(0).normalize(); w.addScaledVector(W, over * dt * 0.9 * Math.min(1, p.wet * 0.7)); } else level(p, Math.min(1, dt * 1.1) * (1 - 0.8 * Math.min(1, full)));
    const a = stage.time + p.id, t = 0.09 / (1 + def.r * 0.12); w.multiplyScalar(Math.exp(-dt * 1.5)); turned(m.quaternion, w.x + t * Math.cos(a * 1.1), w.y, w.z + t * Math.sin(a * 0.9), dt); if (full > 0.55) nose(p, dt * (full - 0.55) * 0.8); // as it fills, its heavy end goes first
  }
  function nose(p, dt) { const long = p.def.size.z >= p.def.size.x ? A.set(0, 0, -1) : A.set(p.tip < 0 ? -1 : 1, 0, 0); long.applyQuaternion(p.m.quaternion); W.crossVectors(long, UP); const s = W.length(); if (s > 0.05) p.m.quaternion.premultiply(Q.setFromAxisAngle(W.multiplyScalar(-1 / s), dt * 0.16 * (1.4 + long.y))); }
  // Water round something that floats: foam along it, bubbles out of it, spray as long as it still moves
  function wash(p, dt, level, full) {
    const { m, v, def } = p, at = m.position, far = near(at.x, at.y, at.z), go = Math.hypot(v.x - 0.4, v.z - 0.15); if (far > 1400) return; const X = def.size.x * 0.5, Z = def.size.z * 0.5;
    for (let n = some(dt * (1.2 + 0.4 * def.r + go * 2.2 + 5 * full) * few); n > 0; n--) { const s = Math.random() < 0.5 ? -1 : 1, e = Math.random() < 0.5; W.set(e ? s * X : j(2 * X), 0, e ? j(2 * Z) : s * Z).applyQuaternion(m.quaternion).add(at); fx.emit('foam', W.x, 0.3, W.z, j(0.7) + v.x * 0.3, 0, j(0.7) + v.z * 0.3, rand(0.7, 1.6) + go * 0.05, rand(2, 5), 1, 0.42); }
    if (go > 5) for (let n = some(dt * go * 7 * few); n > 0; n--) { const s = Math.random() < 0.5 ? -1 : 1, a = v.x / go, c = v.z / go; spray.throw(at.x + a * X + j(X), level, at.z + c * X + j(X), a * go * 0.9 - c * s * go * 0.4, rand(0.15, 0.5) * go + 1, c * go * 0.9 + a * s * go * 0.4, rand(0.4, 1.2), rand(0.7, 1.5), { grow: 1.5, drag: 0.7 }); } // it ploughs on
    if (full > 0.3) for (let n = some(dt * 26 * full * few * (stage.camera.position.y < 2 ? 1 : 0.3)); n > 0; n--) { W.set(j(X * 1.4), 0, j(Z * 1.4)).applyQuaternion(m.quaternion).add(at); fx.emit('bubble', W.x, Math.min(-0.5, at.y - 0.5), W.z, j(1), 0.5, j(1), rand(0.15, 0.7), rand(0.8, 2.2), 0.6, 0.6); }
  }

  return {
    // A jet's wing comes off while it is in the air: it floats and sinks like the other pieces
    wing(q, side, v) { const p = piece('jet', side ? 'wingR' : 'wingL', new THREE.Vector3(q.x, q.y, q.z), pose(q), S.set(...v)); if (!p) return false; p.w.set(rand(1, 2.4), rand(-1, 1), rand(3.5, 5.5) * (side ? -1 : 1)).applyQuaternion(p.m.quaternion); p.burns = 7; return true; },
    falling, crash, spray, scars, get pieces() { return pieces; }, get bits() { return bits?.reduce((n, b) => n + b.list.length, 0) ?? 0; }, MOST,
    update(dt) {
      few = stage.few * (pieces.length > 26 ? 0.7 : 1); if (dt > 0) { movePieces(dt); moveBits(dt); burnPools(dt); } spray.update(); scars.update(stage.camera); for (const [k, w] of past) if (stage.time - w.t > 4) past.delete(k);
    },
    clear() { while (pieces.length) drop(pieces[0]); rides.clear(); past.clear(); fires.length = 0; if (bits) for (const b of bits) { b.list.length = 0; b.m.count = 0; b.m.visible = false; } spray.clear(); scars.clear(); },
    // One of each, for the loading screen
    warm() { const out = []; for (const kind of KIND) { const all = wreckPieces(kind); if (all) for (const p of Object.values(all)) out.push(new THREE.Mesh(p.geo, wreckPaint(kind))); } for (const { m } of shapes()) { const o = new THREE.InstancedMesh(m.geometry, m.material, 1); o.setMatrixAt(0, M.identity()); o.setColorAt(0, HUE.setRGB(1, 1, 1)); out.push(o); } return out; },
  };
}
