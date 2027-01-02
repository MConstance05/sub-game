// The files of the aircraft carrier: the ship, the picture of its flight deck, and the aircraft that stand on it with their wings folded.
// To keep them small their numbers are packed (carrier/source/slim.mjs): places in 16 bits, colours as square roots in 8 (`unpack` undoes that), and squeezed with meshopt.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadDeckCars } from './deckcars.js';
import shipFile from '../assets/carrier.glb?url';
import airFile from '../assets/deckair.glb?url';
import gearFile from '../assets/jetgear.glb?url';
import deckFile from '../assets/carrier-deck.webp?url';

export function unpack(geo) {
  const q = geo.userData.q; if (!q) return geo; const [step, start] = q, P = geo.attributes.position, p = new Float32Array(P.count * 3); delete geo.userData.q;
  for (let i = 0; i < P.count; i++) { p[i * 3] = P.getX(i) * step[0] + start[0]; p[i * 3 + 1] = P.getY(i) * step[1] + start[1]; p[i * 3 + 2] = P.getZ(i) * step[2] + start[2]; }
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); const C = geo.attributes.color, S = geo.attributes._piece;
  if (C) { const c = new Float32Array(C.count * 3); for (let i = 0; i < C.count; i++) { c[i * 3] = C.getX(i) ** 2; c[i * 3 + 1] = C.getY(i) ** 2; c[i * 3 + 2] = C.getZ(i) ** 2; } geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  if (S) { const s = new Float32Array(S.count); for (let i = 0; i < S.count; i++) s[i] = S.getX(i); geo.setAttribute('_piece', new THREE.BufferAttribute(s, 1)); }
  geo.computeBoundingBox(); geo.computeBoundingSphere(); return geo;
}
async function model(url) { const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url); scene.traverse((o) => { if (o.isMesh) unpack(o.geometry); }); scene.updateMatrixWorld(true); return scene; }
// Three grey strips, one above the other, become the colours of one picture: how far it is to the edge of the white and of the yellow paint, and how worn the deck is
async function deckPicture() {
  const W = 4096, H = 1024, im = await createImageBitmap(await (await fetch(deckFile)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = new OffscreenCanvas(W, H), x = c.getContext('2d', { willReadFrequently: true }), out = new Uint8Array(W * H * 4).fill(255);
  for (let k = 0; k < 3; k++) { x.drawImage(im, 0, -k * H); const d = x.getImageData(0, 0, W, H).data; for (let i = 0; i < d.length; i += 4) out[i + k] = d[i]; }
  im.close(); const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 16; t.needsUpdate = true; return t;
}
let files = null, coming = null;
export const carrierFiles = () => files;
export const loadCarrierFiles = () => (coming ??= Promise.all([model(shipFile), model(airFile), model(gearFile), deckPicture(), loadDeckCars()]).then(([ship, air, gear, deck]) => (files = { ship, air, gear, deck })));
