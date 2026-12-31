// A nuclear fireball and its glare stay behind the hills that stand in front of them
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildTerrain } from '../src/sim/terrain.js';
import { seenPast } from '../src/view/insight.js';
import { createCloud } from '../src/view/nuclear.js';

const terrain = buildTerrain('medium'), eye = { x: -450, y: 12, z: -590 }; // an island of 170 m stands 440 m to the west

test('a ball of fire behind an island is not seen, one in the open is, and in between it goes step by step', () => {
  assert.equal(seenPast(terrain, eye, { x: -1700, y: 60, z: -590 }, 60), 0); assert.equal(seenPast(terrain, eye, { x: -450, y: 60, z: 900 }, 60), 1);
  const climb = Array.from({ length: 80 }, (_, i) => seenPast(terrain, eye, { x: -1700, y: 60 + i * 10, z: -590 }, 60)); assert.equal(climb[0], 0); assert.equal(climb.at(-1), 1);
  climb.forEach((k, i) => { if (i) assert.ok(k >= climb[i - 1] && k - climb[i - 1] <= 0.45, `from ${climb[i - 1]} to ${k} within 10 m`); }); assert.ok(climb.some((k) => k > 0.1 && k < 0.9));
});

test('the glare of the fireball is hidden dot by dot by what stands in front of it', () => {
  const scene = new THREE.Scene(), cloud = createCloud(scene, terrain); cloud.start(-1700, 0, -590);
  const glare = scene.children.find((o) => o.material?.blending === THREE.AdditiveBlending); assert.ok(glare); assert.equal(glare.material.depthTest, true); assert.match(glare.material.fragmentShader, /gl_FragDepth/);
  const camera = new THREE.PerspectiveCamera(), at = (x, z) => { camera.position.set(x, 12, z); glare.onBeforeRender(null, scene, camera); return glare.material.uniforms.uA.value.x; };
  cloud.update(0.2, false, 40, camera.position); assert.ok(at(-450, -590) < at(-1700, 900) * 0.5); cloud.clear();
});
