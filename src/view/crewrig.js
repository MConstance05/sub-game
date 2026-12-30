// The skeleton, the places to hang things on and the movements, read out of a loaded crewman.glb into the plain lists crewmotion.js works with
import { Vector3 } from 'three';
import { createRigOf } from './crewmotion.js';

export async function rigFrom(gltf) {
  const extras = gltf.parser.json.extras, nodes = {}, bones = [], hang = []; gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (o.isBone && !o.name.startsWith('at_')) nodes[o.name] = o; }); for (const j of gltf.parser.json.skins[0].joints) { const n = gltf.parser.json.nodes[j], o = nodes[n.name], v = o.getWorldPosition(new Vector3()); bones.push({ name: n.name, parent: bones.findIndex((b) => b.name === o.parent.name), at: [v.x, v.y, v.z], axes: n.extras.axes, end: n.extras.end }); }
  gltf.scene.traverse((o) => { if (o.name.startsWith('at_')) { const v = o.getWorldPosition(new Vector3()); hang.push({ name: o.name.slice(3), bone: bones.findIndex((b) => b.name === o.parent.name), at: [v.x, v.y, v.z] }); } });
  const N = bones.length, clips = {}, block = (i) => (i === undefined ? null : gltf.parser.getDependency('bufferView', i));
  for (const name in extras.moves) clips[name] = null; // in the order of the file
  await Promise.all(Object.entries(extras.moves).map(async ([name, m]) => {
    const n = m.on.length, q = new Float32Array(n * N * 4), [turns, way, went] = await Promise.all([m.turns, m.hips, m.root].map(block)), t = new Int16Array(turns), set = (f, b, at) => { for (let k = 0; k < 4; k++) q[(f * N + b) * 4 + k] = Math.max(-1, t[at + k] / 32767); }; for (let i = 3; i < q.length; i += 4) q[i] = 1;
    for (let f = 0; f < n; f++) { m.still.forEach((b, i) => set(f, b, i * 4)); m.moved.forEach((b, i) => set(f, b, (m.still.length + i * n + f) * 4)); } // a bone has the number here that it has in the list of the file
    clips[name] = { name, n, fps: m.fps ?? 30, loop: m.loop, v: m.v, enter: m.enter, on: m.on, q, hips: new Float32Array(way), root: went && new Float32Array(went) };
  }));
  return { rig: createRigOf(bones, clips), hang };
}
