// The names in jet.glb that the view goes by. When Blender gave the bays another name, their insides were drawn behind shut doors for weeks and nobody saw it
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('The jet has the parts and paints that the view looks for', () => {
  const b = fs.readFileSync(new URL('../src/assets/jet.glb', import.meta.url)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))), paint = (n) => j.meshes[n.mesh].primitives.map((p) => j.materials[p.material].name);
  const view = fs.readFileSync(new URL('../src/view/jetview.js', import.meta.url), 'utf8'), bay = new RegExp(view.match(/inBay = \(o\) => \/(.+?)\/\.test/)[1]);
  const doors = j.nodes.filter((n) => /^(door|side)[LR][io]$/.test(n.name)); assert.equal(doors.length, 8); for (const d of doors) { assert.ok(paint(d).includes('skin'), d.name); assert.ok(paint(d).some((m) => bay.test(m)), `${d.name} has an inside`); }
  assert.ok(paint(j.nodes.find((n) => n.name === 'bays')).every((m) => bay.test(m))); assert.ok(j.nodes.some((n) => n.name === 'lids'), 'the black sheet behind the doors');
});
