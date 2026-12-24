// A modern nuclear attack submarine, about 110 m long, built in code. The bow points at -Z.
import * as THREE from 'three';
import { PODS } from '../sim/pods.js';
import { ICBM, clamp } from '../sim/constants.js';
import { shared } from './water.js';

let podMaterial;
import { throughWater } from './seabed.js';
import { MAX_SCARS, hullPoint, hullMaterial, tornPlates, bendAt } from './hull.js';
import { DECK, SAIL_Z, hullTexture, tileTexture, hullGeometry, finGeometry, buildSail, buildFittings, buildRotor, buildMasts, buildLooseEnds, buildBayDoor, buildBayTube, HUMP, HINGE } from './fittings.js';
import { createPod, createRocket } from './pod.js';
import { createPort } from './drone.js';
import { buildInterior } from './interior.js';

let kit;

function buildKit() {
  const { map, bump } = hullTexture(), tiles = tileTexture();
  const m = (o) => throughWater(new THREE.MeshStandardMaterial(o));
  return {
    paint: { map, bumpMap: bump, bumpScale: 1, roughness: 0.78, metalness: 0 },
    tiles: { map: tiles, bumpMap: tiles, bumpScale: 0.6, vertexColors: true, roughness: 0.78, metalness: 0 },
    parts: hullMaterial({ map: tiles, vertexColors: true, roughness: 0.75, metalness: 0 }, null, true), // never damaged itself
    ripped: m({ color: 0x1b1c1c, roughness: 0.7, metalness: 0.35, side: THREE.DoubleSide }),
    plain: m({ map: tiles, color: 0x24292d, roughness: 0.78, metalness: 0, side: THREE.DoubleSide }),
    hole: m({ color: 0x23292c, roughness: 0.7, metalness: 0.3, side: THREE.DoubleSide }), lip: m({ color: 0x565d60, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide }),
    capping: m({ color: 0x3c5866, roughness: 0.55, metalness: 0.1 }), // the light cover that keeps the sea off a missile
    lamp: m({ color: 0xffffff, emissive: 0xffe2b0, emissiveIntensity: 1.6, side: THREE.DoubleSide }),
    red: m({ map: tiles, color: 0x4a211a, roughness: 0.7, side: THREE.DoubleSide }),
    rooms: { vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.4 },
    hull: hullGeometry(), sail: buildSail(), fittings: buildFittings(), rotor: buildRotor(), masts: buildMasts(), bayDoor: buildBayDoor(), bayTube: buildBayTube(),
    plane: finGeometry({ chord: 3.6, tip: 2.6, thick: 0.62, span: 5.2, sweep: 0.7, n: 20 }),
    tail: finGeometry({ chord: 4.2, tip: 3.0, thick: 0.72, span: 6.4, sweep: 1.2, n: 20 }),
  };
}

// Everything drawn is shared between boats; only the damage on the skin belongs to each one
export function createSubmarine() {
  kit ??= buildKit();
  const k = kit, g = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); parent.add(o); return o; };
  const skin = hullMaterial(k.paint), damage = skin.userData.damage, plating = hullMaterial(k.tiles, damage, true);
  add(k.hull, skin); add(k.fittings, plating);
  const sail = add(k.sail, plating);

  let inside; // the rooms inside are only there once something has opened the hull
  const open = () => { if (inside) return; k.interior ??= buildInterior(); inside = add(k.interior, hullMaterial(k.rooms, damage, 'inside')); };
  const port = createPort(k.hole, k.lip, k.lamp); g.add(port);
  const masts = add(k.masts, k.parts); // they rise near the surface
  masts.position.y = DECK + 1.6;
  const prop = add(k.rotor, k.parts, 0, 0, 52.1);
  // Control surfaces that move
  const bow = [], rudders = [], sterns = [];
  for (const s of [-1, 1]) { const p = add(k.plane, k.plain, s * 4.7, 1.9, -36); p.rotation.z = -s * Math.PI / 2; bow.push(p); }
  rudders.push(add(k.tail, k.plain, 0, 1.6, 43));
  const low = add(k.tail, k.red, 0, -1.6, 43); low.rotation.z = Math.PI; low.scale.y = 0.92; rudders.push(low);
  for (const s of [-1, 1]) { const p = add(k.tail, k.plain, s * 1.6, 0, 43); p.rotation.z = -s * Math.PI / 2; sterns.push(p); }
  // Doors over the ballistic missiles, and the tubes under them, which only show when a door is open
  const bays = ICBM.bays.map((z) => ({ door: add(k.bayDoor, k.parts, HINGE, DECK + HUMP.top + 0.05, z), tube: null, cap: null }));
  const pod = createPod(k.parts); g.add(pod);
  const movers = [pod, prop, ...bow, ...rudders, ...sterns, ...bays.map((b) => b.door)], fixed = new Map(movers.map((o) => [o, o.position.clone()]));

  // Hits: [distance along the hull, angle, size]. The hull shader cuts the holes, plates go round them
  let known = 0, plates = [];
  const u = g.userData;
  u.scars = (list = []) => {
    if (list.length === known && list.at(-1)?.[0] === u.newest) return;
    known = list.length; u.newest = list.at(-1)?.[0];
    for (const p of plates) { g.remove(p); p.geometry.dispose(); }
    plates = list.map((q) => { const o = tornPlates(q, k.ripped); o.userData.z = q[0]; return o; });
    if (plates.length) { g.add(...plates); open(); }
    for (let i = 0; i < MAX_SCARS; i++) { const q = list[i], v = damage.uScars.value[i]; if (q) { const p = hullPoint(q[0], q[1]); v.set(p.x, p.y, p.z, q[2]); } else v.set(0, 0, 0, 0); }
  };
  // 0 is whole, 1 is crushed flat; everything that moves on the hull is dragged in with it
  u.crush = (c) => {
    damage.uCrush.value = c;
    for (const [i, o] of movers.entries()) {
      const p = fixed.get(o), near = Math.min(1, Math.max(0, c * 2 - Math.abs(p.z + 4) / 55));
      o.position.set(p.x * (1 - 0.5 * near), p.y * (1 - 0.52 * near), p.z * (1 - 0.16 * c));
      o.scale.setScalar(1 - 0.22 * near); if (o !== prop) o.rotation.x = Math.sin(i * 12.9) * 0.6 * near;
    }
    port.visible = c <= 0; if (c > 0.3) masts.visible = false;
  };
  // A back that is about to break: up in the middle when `amount` is above zero, sagging below it
  u.bend = (z0, amount) => {
    damage.uBend.value.set(z0, amount);
    for (const o of [...movers, ...plates, masts]) { const p = fixed.get(o); o.position.y = (p?.y ?? (o === masts ? DECK + 1.6 : 0)) + bendAt(p?.z ?? o.userData.z ?? SAIL_Z, z0, amount); }
  };
  // Keep only the part of the hull between two places, with its insides showing at the broken ends
  u.slice = (from, to, sailToo = true) => {
    damage.uCut.value.set(from, to); open();
    const has = (z) => z > from && z < to;
    for (const o of [...movers, ...plates]) o.visible = has(o.userData.z ?? o.position.z);
    port.visible = from < -54 && to > -40;
    sail.visible = masts.visible = sailToo && has(SAIL_Z);
    for (const [z, s] of [[from, -1], [to, 1]]) if (Math.abs(z) < 50) { const o = add(buildLooseEnds(z, s, Math.abs(Math.round(z)) + 1), k.parts); o.userData.own = true; }
  };
  // The SeaScan's door: 0 shut, 1 open
  u.hatch = (v) => { damage.uPort.value = v; port.userData.inside.visible = v > 0; };
  // `bay`: [which one, how far open, whether its missile has gone], or nothing when both are shut
  u.bays = (bay) => bays.forEach((b, i) => {
    const v = bay?.[0] === i ? bay[1] : 0;
    b.at = (b.at ?? 0) + clamp(v - (b.at ?? 0), -0.08, 0.08); // eases between the host's reports
    b.door.rotation.z = -1.9 * b.at * b.at * (3 - 2 * b.at);
    if (b.at > 0 && !b.tube) { b.tube = add(k.bayTube, k.parts, 0, DECK + HUMP.top, ICBM.bays[i]); b.cap = add((k.bayCap ??= new THREE.SphereGeometry(1.08, 40, 12, 0, 6.2832, 0, 1.2)), k.capping, 0, -1.75, 0, b.tube); b.cap.scale.y = 0.6; }
    if (b.tube) { b.tube.visible = b.at > 0; b.cap.visible = !(bay?.[0] === i && bay[2]) && !b.gone; if (bay?.[0] === i) b.gone = !!bay[2]; }
  });
  u.pod = pod.userData.pose;
  u.burn = (v) => { damage.uBurn.value = v; };
  u.dispose = () => { skin.dispose(); plating.dispose(); inside?.material.dispose(); for (const o of g.children) if (o.userData.own) o.geometry.dispose(); for (const p of plates) p.geometry.dispose(); };

  g.rotation.order = 'YXZ';
  u.animate = (dt, { speed = 0, rudder = 0, climb = 0, depth = 100 }) => {
    prop.rotation.z += dt * speed * 0.55;
    for (const r of rudders) r.rotation.y = (r === low ? 1 : -1) * rudder * 0.5;
    for (const p of sterns) p.rotation.x = climb * 0.4;
    for (const p of bow) p.rotation.x = -climb * 0.35;
    masts.position.y += (DECK + 1.6 + (depth < 17 ? 4.6 : 0) - masts.position.y) * Math.min(1, dt * 0.9);
  };
  return g;
}

// The sail on its own, for when it is blown off
export function createSail() {
  kit ??= buildKit();
  const g = new THREE.Group(), o = new THREE.Mesh(kit.sail, kit.parts);
  o.position.set(0, -DECK - 3.5, -SAIL_Z); g.add(o); g.rotation.order = 'YXZ';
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

// A heavyweight torpedo: flat sonar nose, green body with its joints and markings, brass afterbody,
// four fins and a ducted rotor. Drawn larger than life so that it can be seen.
function torpedoSkin() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 256; // x runs along the body
  const g = c.getContext('2d');
  g.fillStyle = '#27382c'; g.fillRect(0, 0, 2048, 256);
  for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(${i % 3 ? '10,16,12' : '170,185,170'},${0.02 + 0.05 * Math.abs(Math.sin(i * 7.3))})`; g.fillRect((i * 331.7) % 2048, (i * 67.3) % 256, 20 + ((i * 43) % 180), 1 + (i % 4)); }
  g.fillStyle = '#0b0d0e'; g.fillRect(0, 0, 150, 256); // rubber window over the seeker
  g.fillStyle = '#b8862c'; g.fillRect(190, 0, 26, 256); g.fillStyle = '#b4472a'; g.fillRect(232, 0, 14, 256);
  g.fillStyle = '#6f5630'; g.fillRect(1610, 0, 438, 256);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(50,34,14,${0.05 + 0.1 * Math.abs(Math.sin(i * 3.1))})`; g.fillRect(1610 + ((i * 97) % 420), (i * 53) % 256, 14 + (i % 40), 2 + (i % 5)); }
  for (const x of [150, 520, 555, 980, 1310, 1610, 1790]) { g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(x, 0, 4, 256); g.fillStyle = 'rgba(210,220,205,0.22)'; g.fillRect(x + 4, 0, 2, 256); for (let y = 6; y < 256; y += 16) { g.fillStyle = 'rgba(190,195,185,0.55)'; g.fillRect(x + 11, y, 4, 4); } }
  g.fillStyle = 'rgba(0,0,0,0.4)'; for (const [x, y] of [[640, 40], [1100, 150], [1420, 60]]) { g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 2; g.strokeRect(x, y, 90, 44); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
function buildTorpedoKit() {
  const m = (o) => throughWater(new THREE.MeshStandardMaterial(o)), r = 0.5;
  const line = [[0, -4.4], [0.27, -4.4], [0.33, -4.38], [0.4, -4.3], [0.45, -4.17], [0.485, -3.95], [r, -3.6], [r, 2.35], [0.485, 2.7], [0.43, 3.15], [0.34, 3.6], [0.27, 3.95], [0.23, 4.15], [0.19, 4.3], [0.13, 4.4], [0, 4.42]];
  const body = new THREE.LatheGeometry(line.map(([x, y]) => new THREE.Vector2(Math.max(0.001, x), y)), 48), uv = body.attributes.uv, pos = body.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getY(i) + 4.4) / 8.6, uv.getX(i) * 2);
  body.rotateX(Math.PI / 2);
  const duct = new THREE.LatheGeometry([[0.52, 3.75], [0.56, 3.82], [0.565, 4.0], [0.5, 4.5], [0.48, 4.5], [0.49, 4.1], [0.5, 3.8], [0.52, 3.75]].map(([x, y]) => new THREE.Vector2(x, y)), 40); duct.rotateX(Math.PI / 2);
  return {
    body, duct, skin: m({ map: torpedoSkin(), roughness: 0.42, metalness: 0.3 }), brass: m({ color: 0x5f4a2b, roughness: 0.45, metalness: 0.6, side: THREE.DoubleSide }), steel: m({ color: 0x5b6263, roughness: 0.4, metalness: 0.7 }),
    fin: finGeometry({ chord: 0.85, tip: 0.5, thick: 0.09, span: 0.5, sweep: 0.2 }), flap: finGeometry({ chord: 0.32, tip: 0.26, thick: 0.06, span: 0.42, sweep: 0.05 }), blade: new THREE.BoxGeometry(0.17, 0.27, 0.02), wire: new THREE.CylinderGeometry(0.07, 0.09, 0.5, 12),
  };
}
let torpedoKit;
export function createTorpedo() {
  const k = (torpedoKit ??= buildTorpedoKit()), g = new THREE.Group(), add = (geo, mat, x = 0, y = 0, z = 0, to = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); to.add(o); return o; };
  add(k.body, k.skin); add(k.duct, k.brass);
  add(k.wire, k.steel, 0, 0, 4.5).rotation.x = Math.PI / 2; // the guidance wire pays out here
  for (let i = 0; i < 4; i++) { const f = new THREE.Group(); f.rotation.z = (i * Math.PI) / 2; add(k.fin, k.brass, 0, 0.36, 3.35, f); add(k.flap, k.steel, 0, 0.42, 3.95, f); g.add(f); }
  const rotor = new THREE.Group(); rotor.position.z = 4.2; g.add(rotor);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28319, b = add(k.blade, k.brass, -Math.sin(a) * 0.36, Math.cos(a) * 0.36, 0, rotor); b.rotation.set(0, 0, a); b.rotateY(0.7); }
  g.userData.animate = (dt) => { rotor.rotation.z += dt * 31; };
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
    body, booster, nozzle, tail: exhaust(r * 0.7, 3.5, 0.3),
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

// The anti-missile missile: slim and white, with small fins at the tail and smaller ones to steer by
function buildDartKit() {
  const k = missilePart(), r = 0.15, line = [[0, -2.3], [r * 0.35, -2.2], [r * 0.62, -2], [r * 0.85, -1.72], [r, -1.4], [r, 1.75], [r * 0.86, 1.85]];
  const body = new THREE.LatheGeometry(line.map(([x, y]) => new THREE.Vector2(Math.max(0.001, x), y)), 24); body.rotateX(Math.PI / 2);
  const band = (len) => { const g = new THREE.CylinderGeometry(r * 1.015, r * 1.015, len, 24, 1, true); g.rotateX(Math.PI / 2); return g; };
  const paint = (color, roughness) => throughWater(new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.1 }));
  const flame = (geo, k2) => { const g = geo.clone(); g.scale(k2, k2, 1); return g; };
  const fire = k.warm.clone(); fire.uniforms = { uTime: shared.uTime, uHot: { value: new THREE.Vector3(1.0, 0.62, 0.42) }, uCool: { value: new THREE.Vector3(0.85, 0.3, 0.2) } };
  return { body, tail: exhaust(r * 0.86, 1.85, 0.12), white: paint(0xe9ecec, 0.45), dark: paint(0x3b4146, 0.55), thin: band(0.05), wide: band(0.16),
    fin: finGeometry({ chord: 0.42, tip: 0.26, thick: 0.03, span: 0.34, sweep: 0.1 }), nose: finGeometry({ chord: 0.2, tip: 0.1, thick: 0.02, span: 0.2, sweep: 0.06 }),
    core: flame(k.core, 0.42), shroud: flame(k.shroud, 0.4), fire };
}
let dartKit;
export function createDart() {
  const k = (dartKit ??= buildDartKit()), g = new THREE.Group(), add = (geo, mat, z = 0, to = g) => { const o = new THREE.Mesh(geo, mat); o.position.z = z; to.add(o); return o; };
  add(k.body, k.white); add(k.tail, missilePart().burnt); add(k.thin, k.dark, -1.1); add(k.thin, k.dark, 0.35); add(k.wide, k.dark, 1.2);
  for (let i = 0; i < 4; i++) { const f = new THREE.Group(); f.rotation.z = Math.PI / 4 + (i * Math.PI) / 2; add(k.fin, k.white, 1.4, f).position.y = 0.1; add(k.nose, k.dark, -1.35, f).position.y = 0.1; g.add(f); }
  const flame = new THREE.Group(); flame.position.z = 1.85; g.add(flame);
  add(k.shroud, k.fire, 0, flame); add(k.core, missilePart().hot, 0, flame);
  const halo = new THREE.Sprite(missilePart().halo); halo.position.z = 0.6; flame.add(halo);
  g.rotation.order = 'YXZ'; g.scale.setScalar(1.6); // over life size, so it reads from a distance
  g.userData.animate = (burning) => { flame.visible = burning; if (burning) { const j = 0.85 + Math.random() * 0.3; flame.scale.set(j, j, 0.7 + Math.random() * 0.35); halo.scale.setScalar(4.2 * j); } };
  return g;
}

// The engine's exhaust: a lip turned in at the tail, a short bore and a solid back wall
function exhaust(r, z, deep) {
  const g = new THREE.LatheGeometry([[r, z], [r * 0.97, z + 0.02], [r * 0.82, z + 0.02], [r * 0.74, z - deep], [0.001, z - deep]].map(([x, y]) => new THREE.Vector2(x, y)), 28);
  return g.rotateX(Math.PI / 2);
}

// The ballistic missile: a wide first stage that falls away, and a slimmer upper part that carries on alone
function icbmSkin(second) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; // x runs along the body, y round it
  const g = c.getContext('2d');
  g.fillStyle = '#c3c6c4'; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '60,66,68'},${0.015 + 0.045 * Math.abs(Math.sin(i * 7.1))})`; g.fillRect((i * 137.5) % 1024, (i * 61.7) % 512, 20 + ((i * 31) % 160), 1 + (i % 6)); }
  const joint = (x, w = 3) => { g.fillStyle = 'rgba(25,29,32,0.8)'; g.fillRect(x, 0, w, 512); for (let y = 8; y < 512; y += 32) { g.fillStyle = 'rgba(70,76,80,0.8)'; g.fillRect(x + 9, y, 4, 4); } };
  if (second) { g.fillStyle = '#2b3034'; g.fillRect(0, 0, 330, 512); for (const x of [330, 610, 860]) joint(x); g.fillStyle = '#2b3034'; g.fillRect(960, 0, 64, 512); } else {
    g.fillStyle = '#2b3034'; for (let i = 0; i < 4; i += 2) g.fillRect(60, i * 128, 190, 128); g.fillRect(900, 0, 124, 512); // checks that show its roll
    for (const x of [30, 270, 560, 890]) joint(x);
  }
  g.fillStyle = 'rgba(30,34,38,0.7)'; g.fillRect(second ? 340 : 280, 246, 600, 20); // the cable duct down its side
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
function buildIcbmKit() {
  const k = missilePart(), turned = (line, a, b) => { // z from a (front) to b
    const g = new THREE.LatheGeometry(line.map(([x, y]) => new THREE.Vector2(Math.max(0.001, x), y)), 48), uv = g.attributes.uv, pos = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getY(i) - a) / (b - a), uv.getX(i));
    return g.rotateX(Math.PI / 2);
  };
  const nose = [[0, -5.6]]; for (let i = 1; i <= 14; i++) { const q = i / 14; nose.push([0.86 * Math.sqrt(1 - (1 - q) ** 1.9), -5.6 + 2.5 * q]); }
  const paint = (second) => throughWater(new THREE.MeshStandardMaterial({ map: icbmSkin(second), roughness: 0.5, metalness: 0.12 }));
  const bell = new THREE.CylinderGeometry(0.3, 0.62, 0.8, 32, 1, true); bell.rotateX(-Math.PI / 2);
  const spike = new THREE.CylinderGeometry(0.1, 0.035, 1.1, 12); spike.rotateX(Math.PI / 2);
  const big = (geo, a, b) => { const g = geo.clone(); g.scale(a, a, b); return g; };
  return {
    upper: turned([...nose, [0.86, -0.9], [0.8, -0.86]], -5.6, -0.9), upperTail: exhaust(0.8, -0.86, 0.4), first: turned([[0.8, -0.84], [0.88, -0.8], [0.88, 4.3], [0.84, 4.4]], -0.84, 4.4), firstTail: exhaust(0.84, 4.4, 0.45), lid: new THREE.CircleGeometry(0.8, 32).rotateX(Math.PI).translate(0, 0, -0.84),
    white: paint(true), body: paint(false), bell, spike, core: big(k.core, 1.9, 2.1), shroud: big(k.shroud, 1.75, 2.2),
  };
}
let icbmKit;
const icbmPart = () => (icbmKit ??= buildIcbmKit());
// The spent first stage, which falls into the sea
export function createStage() {
  const k = icbmPart(), g = new THREE.Group(), add = (geo, mat, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.z = z; g.add(o); };
  add(k.first, k.body); add(k.firstTail, missilePart().burnt); add(k.lid, missilePart().burnt); add(k.bell, missilePart().burnt, 4.6);
  return g;
}
export function createIcbm() {
  const k = icbmPart(), g = new THREE.Group(), add = (geo, mat, z = 0, to = g) => { const o = new THREE.Mesh(geo, mat); o.position.z = z; to.add(o); return o; };
  add(k.upper, k.white); add(k.upperTail, missilePart().burnt); const spike = add(k.spike, missilePart().case, -6);
  const first = createStage(); g.add(first);
  const flame = new THREE.Group(); flame.position.z = 5; g.add(flame);
  add(k.shroud, missilePart().warm, 0, flame); add(k.core, missilePart().hot, 0, flame);
  const halo = new THREE.Sprite(missilePart().halo); halo.position.z = 2; flame.add(halo);
  g.rotation.order = 'YXZ'; g.scale.setScalar(1.15);
  g.userData.animate = (dt, stage) => {
    first.visible = stage < 3; spike.visible = stage > 0 && stage < 3; flame.visible = stage === 2;
    if (flame.visible) { const j = 0.88 + Math.random() * 0.24; flame.scale.set(j, j, 0.85 + Math.random() * 0.35); halo.scale.setScalar(26 * j); }
  };
  return g;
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

// The capsule that carries a Tomahawk from a torpedo tube to the surface: a plain steel tube with a rounded cap, which
// falls away in two parts, the cap and the empty tube
let capsuleKit;
const capsulePart = () => (capsuleKit ??= (() => {
  const turned = (line) => new THREE.LatheGeometry(line.map(([x, y]) => new THREE.Vector2(Math.max(0.001, x), y)), 32).rotateX(Math.PI / 2), r = 0.62;
  const cap = [[0, -4.35]]; for (let i = 1; i <= 10; i++) { const q = i / 10; cap.push([r * Math.sqrt(1 - (1 - q) ** 2), -4.35 + 0.62 * q]); }
  const hoop = (z) => new THREE.CylinderGeometry(r * 1.03, r * 1.03, 0.14, 32, 1).rotateX(Math.PI / 2).translate(0, 0, z);
  return { cap: turned([...cap, [r, -3.2], [r * 0.93, -3.2], [r * 0.93, -3.6], [0, -3.7]]), tube: turned([[r * 0.93, -2.4], [r * 0.93, -3.2], [r, -3.2], [r, 5.2], [r * 0.82, 5.55], [0, 5.55]]), well: turned([[0, -2.4], [r * 0.93, -2.4]]), hoops: [-2.6, 0.9, 4.4].map(hoop) };
})());
export function createCapsule(part) {
  const k = capsulePart(), m = missilePart(), g = new THREE.Group(), add = (geo, mat) => g.add(new THREE.Mesh(geo, mat));
  if (part !== 'tube') add(k.cap, m.case);
  if (part !== 'cap') { add(k.tube, m.case); add(k.well, m.burnt); for (const h of k.hoops) add(h, m.burnt); }
  g.rotation.order = 'YXZ'; g.scale.setScalar(1.25);
  return g;
}

// The flame of a small rocket, pointing backwards
export function rocketFlame() {
  const k = missilePart(), g = new THREE.Group(), halo = new THREE.Sprite(k.halo);
  halo.position.z = 1.2; g.add(new THREE.Mesh(k.shroud, k.warm), new THREE.Mesh(k.core, k.hot), halo); g.userData.halo = halo;
  return g;
}

export const createSeaRocket = () => createRocket(rocketFlame());

export function createMissile() {
  const k = missilePart(), g = new THREE.Group(), add = (geo, mat, x = 0, y = 0, z = 0, to = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); to.add(o); return o; };
  add(k.body, k.skin); add(k.tail, k.burnt);
  const booster = createBooster(); booster.position.z = 4.2; g.add(booster);
  const hinge = (geo, z, angle) => { // folds flat along the body until it is needed
    const turn = new THREE.Group(), fold = new THREE.Group();
    turn.rotation.z = angle; fold.position.set(0, 0.42, z); turn.add(fold); g.add(turn);
    add(geo, k.case, 0, 0, 0, fold);
    return fold;
  };
  const wings = [hinge(k.wing, -0.4, Math.PI / 2), hinge(k.wing, -0.4, -Math.PI / 2)];
  const fins = [0, 1, 2, 3].map((i) => hinge(k.fin, 2.7, Math.PI / 4 + (i * Math.PI) / 2));
  const scoop = add((k.scoop ??= new THREE.BoxGeometry(0.42, 0.34, 1.1)), k.burnt, 0, -0.45, 1.5);
  const flame = rocketFlame(), { halo } = flame.userData; flame.position.z = 5.3; g.add(flame);
  g.rotation.order = 'YXZ';
  g.scale.setScalar(1.25); // a little over life size, so it reads from a distance
  let open = 0, tail = 0;
  g.userData.animate = (dt, stage) => {
    tail = Math.min(1, tail + (stage >= 1 && stage !== 4 && stage !== 5 ? dt * 4 : 0));
    open = Math.min(1, open + (stage === 3 || stage === 6 ? dt * 2.2 : 0));
    for (const f of fins) f.rotation.x = (1 - tail) * 1.5;
    for (const w of wings) { w.rotation.x = (1 - open) * 1.55; w.visible = stage !== 4; }
    scoop.visible = open > 0.3;
    booster.visible = stage < 3 || stage === 5;
    flame.visible = stage === 2 || stage === 5 || stage === 6;
    const second = stage === 6 ? 0.55 : 1; flame.position.z = stage === 6 ? 3.45 : 5.3; // the second stage burns out of the missile's own tail, smaller and cleaner
    if (flame.visible) { const j = 0.85 + Math.random() * 0.3; flame.scale.set(j * second, j * second, (0.85 + Math.random() * 0.35) * second); halo.scale.setScalar(11 * j); }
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
