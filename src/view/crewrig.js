// The skeleton, the places to hang things on and the movements, read out of a loaded crewman.glb into the plain lists crewmotion.js works with
import { Vector3 } from 'three';
import { createRigOf } from './crewmotion.js';

export function rigFrom(gltf) {
  const extras = gltf.parser.json.extras, nodes = {}, bones = [], hang = []; gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (o.isBone && !o.name.startsWith('at_')) nodes[o.name] = o; }); for (const j of gltf.parser.json.skins[0].joints) { const n = gltf.parser.json.nodes[j], o = nodes[n.name], v = o.getWorldPosition(new Vector3()); bones.push({ name: n.name, parent: bones.findIndex((b) => b.name === o.parent.name), at: [v.x, v.y, v.z], axes: n.extras.axes, end: n.extras.end }); }
  gltf.scene.traverse((o) => { if (o.name.startsWith('at_')) { const v = o.getWorldPosition(new Vector3()); hang.push({ name: o.name.slice(3), bone: bones.findIndex((b) => b.name === o.parent.name), at: [v.x, v.y, v.z] }); } });
  const N = bones.length, clips = {}; for (const c of gltf.animations) { const info = extras.moves[c.name], n = info.on.length, q = new Float32Array(n * N * 4), hips = new Float32Array(n * 3); let root = null; for (let i = 3; i < q.length; i += 4) q[i] = 1;
    for (const t of c.tracks) { const [name, what] = t.name.split('.'), b = bones.findIndex((k) => k.name === name), one = t.times.length === 1; if (what === 'quaternion' && b > 0) for (let f = 0; f < n; f++) for (let k = 0; k < 4; k++) q[(f * N + b) * 4 + k] = t.values[(one ? 0 : f * 4) + k]; else if (what === 'position' && b === 1) hips.set(t.values); else if (b === 0) { root ??= new Float32Array(n * 3); for (let f = 0; f < n; f++) { if (what === 'position') { root[f * 3] = t.values[f * 3]; root[f * 3 + 1] = t.values[f * 3 + 2]; } else root[f * 3 + 2] = -2 * Math.atan2(t.values[f * 4 + 1], t.values[f * 4 + 3]); } } }
    clips[c.name] = { name: c.name, n, fps: info.fps ?? 30, loop: info.loop, v: info.v, enter: info.enter, on: info.on, q, hips, root }; }
  return { rig: createRigOf(bones, clips), hang };
}
