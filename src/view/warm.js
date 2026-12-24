// Gets everything ready that only appears in the middle of a fight. The first time the browser draws a new
// kind of surface it has to build a program for the graphics card, which can take seconds and freezes the
// game. So one of each is built while the menu is up, in the background where the browser allows it, and
// then drawn once in a single pixel so that its shapes and textures are on the card too.
import * as THREE from 'three';
import { createSubmarine, createSail, createScrap, createTorpedo, createBooster, createMissile, createDecoy } from './submarine.js';
import { createDrone } from './drone.js';

export function createWarmUp({ renderer, scene, camera, effects, echoes, survey, waterline }) {
  const spare = new THREE.Group(); // kept for good: a program is thrown away once nothing uses it
  let queue = null, ready = false;

  async function start() {
    const boat = createSubmarine();
    boat.userData.scars([[-4, 0.6, 5]]); // opens the hull, which builds the rooms inside and the torn plates
    spare.add(boat, createSail(), createScrap(), createTorpedo(), createBooster(), createMissile(), createDecoy(), ...effects.samples(), ...echoes.samples(), ...survey.samples(), createDrone());
    spare.traverse((o) => { o.visible = true; o.frustumCulled = false; });
    await Promise.all([renderer.compileAsync(spare, camera, scene), renderer.compileAsync(scene, camera), waterline.warm()]);
    const seen = new Set();
    queue = [];
    spare.traverse((o) => { if (!o.material) return; const key = o.geometry.uuid + o.material.uuid; if (!seen.has(key)) { seen.add(key); queue.push(o); } });
  }

  return {
    get ready() { return ready; },
    start: () => start().catch((e) => { console.warn('Warm-up failed', e); ready = true; }),
    // Draws the next one. Called just before a normal frame, which then covers it.
    step() {
      if (ready || !queue) return;
      const next = queue.pop();
      if (!next) { ready = true; return; }
      const hidden = scene.children.filter((o) => !o.isLight && o.visible);
      for (const o of hidden) o.visible = false;
      spare.traverse((o) => { o.layers.mask = o === next ? 1 : 0; });
      scene.add(spare);
      const size = renderer.getSize(new THREE.Vector2());
      renderer.setViewport(0, 0, 1, 1);
      renderer.render(scene, camera);
      renderer.setViewport(0, 0, size.x, size.y);
      scene.remove(spare);
      spare.traverse((o) => { o.layers.mask = 1; });
      for (const o of hidden) o.visible = true;
    },
  };
}
