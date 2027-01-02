// Every model file, also those of the future: faces that are inside out (drawn black, or not at all), numbers that are none and loose skin weights are easy to miss in a picture.
// It does not see a part whose faces and shading both look inwards; mode=faces in the model viewer does
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { threeColours } from '../src/view/colours.js';

const DIR = new URL('../src/assets/', import.meta.url), files = fs.readdirSync(DIR, { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => f.endsWith('.glb'));
// Only shapes are looked at. Without the pictures in it the file opens in Node without complaints
const shapes = (file) => { const b = fs.readFileSync(new URL(file, DIR)), n = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n)); for (const k of ['images', 'textures', 'materials']) delete J[k]; for (const m of J.meshes) for (const p of m.primitives) delete p.material;
  const j = Buffer.from(JSON.stringify(J)), text = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]), out = Buffer.concat([b.subarray(0, 20), text, b.subarray(20 + n)]); out.writeUInt32LE(out.length, 8); out.writeUInt32LE(text.length, 12); return out.buffer.slice(out.byteOffset, out.byteOffset + out.length); };

// The share of a surface whose faces look the other way than its shading says
export function turned({ index, attributes: { position: p, normal: n } }) {
  let all = 0, wrong = 0; const at = (a, i) => [a.getX(i), a.getY(i), a.getZ(i)], count = index?.count ?? p.count;
  for (let k = 0; k < count; k += 3) { const v = [0, 1, 2].map((j) => index?.getX(k + j) ?? k + j), [a, b, c] = v.map((i) => at(p, i)), e = b.map((x, j) => x - a[j]), f = c.map((x, j) => x - a[j]), x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], size = Math.hypot(...x); if (!size) continue; all += size;
    const s = [0, 0, 0]; for (const i of v) at(n, i).forEach((q, j) => { s[j] += q; }); if ((s[0] * x[0] + s[1] * x[1] + s[2] * x[2]) / size / 3 < -0.2) wrong += size; }
  return all ? wrong / all : 0;
}

test('no model file has parts that are inside out, broken numbers or loose skin weights', async () => {
  assert.ok(files.length > 10);
  for (const file of files) { const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(shapes(file), ''); scene.traverse((m) => { if (!m.isMesh) return; const { position: p, normal: n, skinWeight: w } = m.geometry.attributes, name = `${file}, ${m.name}`;
    for (const a of [p, n]) if (a) for (const v of a.array) if (!Number.isFinite(v)) assert.fail(`${name}: a number that is none`);
    if (n) { const share = turned(m.geometry); assert.ok(share < 0.06, `${name}: ${(share * 100).toFixed(0)}% of its surface is inside out (see it in red: look.mjs --model <id> --shots faces)`); }
    if (w) for (let i = 0; i < w.count; i++) if (Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) > 0.02) assert.fail(`${name}: skin weights that do not add up to one`); }); }
});
test('it notices a part that is inside out', () => {
  const list = (a) => ({ count: a.length / 3, getX: (i) => a[i * 3], getY: (i) => a[i * 3 + 1], getZ: (i) => a[i * 3 + 2] }), position = list([0, 0, 0, 1, 0, 0, 0, 1, 0]); assert.equal(turned({ attributes: { position, normal: list([0, 0, 1, 0, 0, 1, 0, 0, 1]) } }), 0); assert.equal(turned({ attributes: { position, normal: list([0, 0, -1, 0, 0, -1, 0, 0, -1]) } }), 1);
});

// One paint on parts whose colours are held in three numbers and in four makes three.js look up its program again at each change, dozens of times in every frame
const alike = fs.readFileSync(new URL('../src/view/airmodels.js', import.meta.url), 'utf8'); // its loader makes them alike
export const colourKinds = (json) => new Set(json.meshes.flatMap((m) => m.primitives).map((p) => p.attributes.COLOR_0).filter((i) => i !== undefined).map((i) => json.accessors[i].type));
test('no model file mixes colours of three and four numbers, unless its loader makes them alike', () => {
  for (const file of files) { const b = fs.readFileSync(new URL(file, DIR)), kinds = colourKinds(JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)))); assert.ok(kinds.size < 2 || alike.includes(`/${file}?url`), `${file}: vertex colours as ${[...kinds].join(' and ')}. Export them alike, or load the file with threeColours() of colours.js`); }
});
test('colours of four numbers become three, the same ones', () => {
  const geo = threeColours(new THREE.BufferGeometry().setAttribute('color', new THREE.BufferAttribute(new Uint8Array([255, 0, 51, 255, 0, 255, 102, 9]), 4, true))), c = geo.attributes.color;
  assert.equal(c.itemSize, 3); assert.deepEqual([...c.array].map((v) => +v.toFixed(3)), [1, 0, 0.2, 0, 1, 0.4]); assert.equal(threeColours(geo).attributes.color, c);
  assert.equal(colourKinds({ accessors: [{ type: 'VEC3' }, { type: 'VEC4' }], meshes: [{ primitives: [{ attributes: { COLOR_0: 0 } }, { attributes: { COLOR_0: 1 } }, { attributes: {} }] }] }).size, 2);
});

test('every model file is packed, so that players fetch no more than they have to', () => {
  const plain = []; for (const file of fs.readdirSync(DIR, { recursive: true }).map(String).filter((f) => /\.(glb|pack)$/.test(f))) { let b = fs.readFileSync(new URL(file.replaceAll('\\', '/'), DIR)); if (b[0] === 0x1f) b = gunzipSync(b); if (!JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))).extensionsRequired?.includes('EXT_meshopt_compression')) plain.push(file); }
  assert.deepEqual(plain, [], 'pack them: tools/models/README.md');
});
