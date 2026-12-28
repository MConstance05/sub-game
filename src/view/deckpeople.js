// How the people on the flight deck look (deckcrew.js says where they are and what they do): one shape for all of them, bent at hips, knees, shoulders and elbows by the
// graphics card, so that two dozen cost two draws. Helmet, jersey and vest take the colour of their work
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { throughWater } from './seabed.js';
import { DECK } from '../sim/carrierplan.js';
import { JERSEY } from './deckcrew.js';

const NAVY = 0x1f2632, SKIN = 0xb98a68, BLACK = 0x15161a, PALE = 0xffffff, HIP = 0.93, KNEE = 0.5, SHOULDER = 1.43, ELBOW = 1.13;
// A rounded limb or body: rings [height, half width, half depth, forward] from bottom to top. dye: takes the colour of their work, from 0 to 1
function limb(rings, hex, dye, part, low = 0, sides = 7, at = 0) {
  const P = [], C = [], T = [], L = [], I = [], c = new THREE.Color(hex); const put = (x, y, z) => { P.push(x, y, z); C.push(c.r, c.g, c.b); T.push(dye); L.push(part, low); };
  for (const [y, w, d, f = 0] of rings) for (let i = 0; i < sides; i++) { const a = (i / sides) * Math.PI * 2; put(at + Math.cos(a) * w, y, Math.sin(a) * d - f); }
  const n = rings.length; put(at, rings[0][0], -(rings[0][3] ?? 0)); put(at, rings[n - 1][0] + 0.004, -(rings[n - 1][3] ?? 0)); const lo = n * sides, hi = lo + 1;
  for (let r = 0; r < n - 1; r++) for (let i = 0; i < sides; i++) { const a = r * sides + i, b = r * sides + ((i + 1) % sides), e = a + sides, f = b + sides; I.push(a, e, b, b, e, f); }
  for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; I.push(lo, i, j, hi, (n - 1) * sides + j, (n - 1) * sides + i); }
  const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', P, 3], ['color', C, 3], ['aDye', T, 1], ['aLimb', L, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function man() {
  const l = [
    limb([[0.88, 0.155, 0.11], [1.0, 0.16, 0.12], [1.02, 0.165, 0.125]], NAVY, 0, 0), // hips
    limb([[0.98, 0.178, 0.135], [1.06, 0.19, 0.15, 0.01], [1.24, 0.198, 0.158, 0.015], [1.38, 0.212, 0.142, 0.01], [1.46, 0.19, 0.115], [1.5, 0.12, 0.095], [1.545, 0.072, 0.075]], 0xb9b4a4, 1, 0, 0, 10), // vest
    limb([[1.05, 0.12, 0.045, 0.13], [1.15, 0.13, 0.05, 0.135], [1.16, 0.12, 0.03, 0.13]], 0x8f8b80, 1, 0, 0, 8), limb([[1.24, 0.13, 0.04, 0.135], [1.33, 0.13, 0.04, 0.13], [1.34, 0.12, 0.025, 0.125]], 0x9a9688, 1, 0, 0, 8), // its pockets
    limb([[1.17, 0.2, 0.161, 0.013], [1.205, 0.201, 0.162, 0.014]], 0xb5b8ae, 0, 0, 0, 10), // the bright band round it
    limb([[1.5, 0.062, 0.066], [1.6, 0.076, 0.09, 0.015], [1.68, 0.082, 0.095, 0.02]], SKIN, 0, 0), // face
    limb([[1.595, 0.055, 0.03, 0.095], [1.665, 0.07, 0.03, 0.098], [1.715, 0.07, 0.028, 0.098]], BLACK, 0, 0), // goggles
    limb([[1.57, 0.088, 0.07, -0.035], [1.64, 0.108, 0.1, -0.025], [1.71, 0.115, 0.124, -0.004], [1.77, 0.1, 0.108], [1.81, 0.066, 0.072], [1.83, 0.025, 0.03]], 0xe6e6e6, 1, 0, 0, 11), // helmet
  ];
  for (const s of [-1, 1]) {
    const x = s * 0.095, a = s * 0.236, leg = s < 0 ? 1 : 2, arm = s < 0 ? 3 : 4; l.push(limb([[1.575, 0.016, 0.028], [1.6, 0.028, 0.044], [1.655, 0.03, 0.048], [1.69, 0.016, 0.03]], BLACK, 0, 0, 0, 8, s * 0.108)); // over the ears
    l.push(limb([[KNEE - 0.05, 0.05, 0.055], [KNEE, 0.068, 0.074], [0.72, 0.082, 0.088], [HIP, 0.09, 0.1]], NAVY, 0, leg, 0, 7, x), limb([[0.1, 0.055, 0.06], [0.3, 0.066, 0.07], [KNEE, 0.068, 0.074], [KNEE + 0.04, 0.05, 0.055]], NAVY, 0, leg, 1, 8, x), limb([[0, 0.055, 0.135, 0.045], [0.06, 0.057, 0.13, 0.04], [0.14, 0.056, 0.066]], BLACK, 0, leg, 1, 7, x));
    l.push(limb([[ELBOW - 0.03, 0.036, 0.038], [ELBOW, 0.049, 0.052], [1.3, 0.057, 0.062], [SHOULDER, 0.064, 0.074], [SHOULDER + 0.045, 0.045, 0.055], [SHOULDER + 0.065, 0.012, 0.02]], PALE, 1, arm, 0, 8, a), limb([[0.9, 0.034, 0.036], [1.02, 0.044, 0.046], [ELBOW, 0.049, 0.052], [ELBOW + 0.035, 0.034, 0.038]], PALE, 1, arm, 1, 8, a), limb([[0.775, 0.018, 0.03], [0.81, 0.03, 0.045], [0.87, 0.032, 0.046], [0.915, 0.038, 0.042]], 0x2c302b, 0, arm, 1, 8, a));
  }
  return mergeGeometries(l);
}
// uses: aLimb (which limb: 0 body, 1 and 2 legs, 3 and 4 arms; and whether below knee or elbow), iMove (step, how fast it goes, or -1 for one who sits and steers, crouched, right arm raised)
const BEND = `
  vec2 bend(float limb, float low, vec4 m, out float at, out float joint) { // angles at hip or shoulder, and at knee or elbow
    float s = (limb < 1.5 || (limb > 2.5 && limb < 3.5)) ? 1.0 : -1.0, w = sin(m.x) * s, g = m.y; at = ${HIP}; joint = ${KNEE};
    if (limb < 0.5) return vec2(0.0);
    if (g < 0.0) return limb < 2.5 ? vec2(1.5, -1.2) : vec2(0.8, 0.55);
    if (limb < 2.5) { float a = w * (0.28 + 0.3 * g) * min(g * 2.0, 1.0), k = -max(0.0, cos(m.x) * s) * (0.35 + 0.65 * g) * min(g * 2.0, 1.0); vec2 c = s > 0.0 ? vec2(1.45, -1.5) : vec2(-0.08, -1.5); return mix(vec2(a, k), c, m.z); }
    at = ${SHOULDER}; joint = ${ELBOW}; float a = -w * (0.25 + 0.3 * g) * min(g * 2.0, 1.0), e = 0.18 + 0.75 * max(0.0, g - 0.3); vec2 c = vec2(mix(a, 0.75, m.z), mix(e, 0.7, m.z));
    return s < 0.0 ? mix(c, vec2(m.w, 0.22 + 0.25 * m.z), min(m.w * 1.4, 1.0)) : c;
  }
  void turnX(inout vec3 p, float a, float y) { float c = cos(a), s = sin(a); p.y -= y; p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); p.y += y; }
`;
const BENT = `if (aLimb.y > 0.5) turnX(transformed, bA.y, bJoint); if (aLimb.x > 0.5) turnX(transformed, bA.x, bAt); if (aLimb.x < 0.5 || aLimb.x > 2.5) turnX(transformed, -lean, ${HIP}); transformed.y -= 0.43 * iMove.z + 0.03 * iMove.y * abs(sin(iMove.x));`;
// For whatever draws them once more in another way (sunshade.js). A shape without these numbers has zeros there and stays as it is
export const BEND_HEAD = `attribute vec2 aLimb; attribute vec4 iMove;\n${BEND}`, BEND_BODY = `float bAt, bJoint; vec2 bA = bend(aLimb.x, aLimb.y, iMove, bAt, bJoint); float lean = 0.12 * iMove.y + 0.22 * iMove.z; ${BENT}`;
const SEAT = [-0.02, 0.2]; // where one sits in a tug or cart: how much higher than standing, and how far behind its middle
let kit = null;
function build() {
  const geo = man(), mat = throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })), was = mat.onBeforeCompile, key = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (s, r) => {
    was?.(s, r); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float aDye; attribute vec2 aLimb; attribute vec4 iMove; attribute vec3 iDye;\n${BEND}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n float bAt, bJoint; vec2 bA = bend(aLimb.x, aLimb.y, iMove, bAt, bJoint); float lean = 0.12 * iMove.y + 0.22 * iMove.z; if (aLimb.y > 0.5) turnX(objectNormal, bA.y, 0.0); if (aLimb.x > 0.5) turnX(objectNormal, bA.x, 0.0); if (aLimb.x < 0.5 || aLimb.x > 2.5) turnX(objectNormal, -lean, 0.0);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n ${BENT}`)
      .replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = mix(vColor.rgb, vColor.rgb * iDye, aDye);');
  };
  mat.customProgramCacheKey = () => `people-${key?.() ?? ''}`;
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 1, 16, 16, 16); g.addColorStop(0, 'rgba(0,0,0,0.62)'); g.addColorStop(0.45, 'rgba(0,0,0,0.32)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  const dark = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  return (kit = { geo, mat, dark, spot: new THREE.PlaneGeometry(1.25, 1.25).rotateX(-Math.PI / 2) });
}
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), one = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), dye = new THREE.Color();

// `count` people, to hang on a ship. show(list, seats) puts them where they are: those of `list` on the deck, and one on each of the seats that is taken. A seat is { x, z, h, taken }
export function createPeople(count) {
  const k = kit ?? build(), g = new THREE.Group(), geo = new THREE.InstancedBufferGeometry(); geo.index = k.geo.index; for (const [n, a] of Object.entries(k.geo.attributes)) geo.setAttribute(n, a);
  const move = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4), color = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3); move.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iMove', move); geo.setAttribute('iDye', color); geo.instanceCount = count;
  const men = new THREE.InstancedMesh(geo, k.mat, count), dots = new THREE.InstancedMesh(k.spot, k.dark, count); men.frustumCulled = dots.frustumCulled = false; dots.renderOrder = 0.5; g.add(men, dots); let dressed = false;
  g.userData.show = (list, seats = []) => {
    seats.forEach((p, n) => { const i = list.length + n; m4.compose(v3.set(p.x - Math.sin(p.h) * SEAT[1], DECK + SEAT[0], p.z + Math.cos(p.h) * SEAT[1]), q4.setFromAxisAngle(UP, -p.h), one.setScalar(p.taken ? 1 : 0)); men.setMatrixAt(i, m4); m4.makeScale(0, 0, 0); dots.setMatrixAt(i, m4); move.setXYZW(i, 0, -1, 0, 0); if (!dressed) { dye.setHex(JERSEY[n % 3 ? 'blue' : 'yellow']); color.setXYZ(i, dye.r, dye.g, dye.b); } });
    list.forEach((p, i) => { m4.compose(v3.set(p.x, DECK + 0.02, p.z), q4.setFromAxisAngle(UP, -p.h), one.setScalar(p.size)); men.setMatrixAt(i, m4); m4.compose(v3.set(p.x, DECK + 0.045, p.z), q4, one.setScalar(1)); dots.setMatrixAt(i, m4); move.setXYZW(i, p.phase, p.gait, p.kneel, p.arm); if (!dressed) { dye.setHex(JERSEY[p.color]); color.setXYZ(i, dye.r, dye.g, dye.b); } });
    if (!dressed) color.needsUpdate = dressed = true; move.needsUpdate = men.instanceMatrix.needsUpdate = dots.instanceMatrix.needsUpdate = true;
  };
  g.userData.dispose = () => { men.dispose(); dots.dispose(); geo.dispose(); };
  return g;
}
