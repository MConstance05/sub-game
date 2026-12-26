// Gets everything ready that only appears in the middle of a fight. The first time the browser draws a new
// kind of surface it has to build a program for the graphics card, which can take seconds and freezes the
// game. So one of each is built while the menu is up, in the background where the browser allows it, and
// then drawn once in a single pixel so that its shapes and textures are on the card too.
import * as THREE from 'three';
import { createNeedle } from './needle.js';
import { createSubmarine, createSail, createCanister } from './boat.js';
import { createScrap, createTorpedo, createBooster, createMissile, createCapsule, createDart, createIcbm, createStage, createSeaRocket } from './submarine.js';
import { createDrone } from './drone.js';
import { createPlane, createHeli, createBuoy, createLightTorpedo, createHellfire } from './aircraft.js';
import { createShip, createWhale, createContainer } from './traffic.js';
import { createWarship, warshipReady } from './warship.js';
import { createTowed, createBait, createTether } from './guards.js';
import { createArray } from './array.js';
import { createMine } from './mine.js';
import { createDecoy } from './decoy.js';

const hurtShip = () => { const o = createShip(); o.userData.damage({ i: 0, ht: [[14, -5, 0, 7, 0], [0, 12, 30, 5, 1]], fv: 1, br: 10, fo: 0.2 }); return o; }; // holes, the inside and both halves
const warships = () => { if (!warshipReady()) return []; const a = createWarship(), b = createWarship(); a.userData.animate(0, {}, 0); b.userData.damage({ i: 0, ht: [[10, -3, 0, 6, 0], [0, 12, 30, 5, 1]], fv: 1, br: 10, fo: 0.2 }); return [a, b]; };

export function createWarmUp({ renderer, scene, camera, effects, echoes, survey, waterline, deepNuke, orbital }) {
  const spare = new THREE.Group(); // kept for good: a program is thrown away once nothing uses it
  let queue = null, ready = false, all = 1, waiting = [];

  async function start() {
    const boat = createSubmarine();
    boat.userData.scars([[-4, 0.6, 5]]); // opens the hull, which builds the rooms inside and the torn plates
    boat.userData.ports(['c0', 's0', 'a0', 't0', 'b0', 'p0', 'd0', 'm0'], [[0, 1, 0]]); boat.userData.pod([1, 1, 0, 0.5, 0]);
    const half = createSubmarine(); half.userData.slice(-99, 0); // with the torn ends of a boat that has broken in two
    spare.add(boat, half, createSeaRocket(), createCanister(), createIcbm('regular'), createIcbm('deep'), createSail(), createScrap(), createTorpedo(), createNeedle(), createBooster(), createMissile(), createCapsule(), createDart(), createDecoy(), createArray(), hurtShip(), ...warships(), createContainer(), createTowed(), createBait(), createTether(), createPlane(), createHeli(), createLightTorpedo(), createHellfire(), createBuoy(), createWhale(), ...effects.samples(), ...echoes.samples(), ...survey.samples(), createDrone(), createMine());
    spare.traverse((o) => { o.visible = true; o.frustumCulled = false; if (o.material) waiting.push(o.material); });
    scene.traverse((o) => { if (o.material) waiting.push(o.material); });
    waiting = [...new Set(waiting.flat())];
    await Promise.all([renderer.compileAsync(spare, camera, scene), renderer.compileAsync(scene, camera), waterline.warm(), deepNuke.warm(renderer, camera), orbital.warm(renderer, camera)]);
    const seen = new Set();
    queue = [];
    spare.traverse((o) => { if (!o.material) return; const key = o.geometry.uuid + o.material.uuid; if (!seen.has(key)) { seen.add(key); queue.push(o); } });
    all = queue.length || 1;
  }

  return {
    get ready() { return ready; },
    get busy() { return !ready && !!queue; },
    // How far along it is, from 0 to 1: first the programs, then the drawing
    get progress() {
      if (ready) return 1;
      if (queue) return 0.7 + 0.3 * (1 - queue.length / all);
      const built = waiting.filter((m) => { const p = renderer.properties.get(m).currentProgram; return p && p.isReady(); }).length;
      return waiting.length ? (0.7 * built) / waiting.length : 0;
    },
    compiled: null, // settles once the scene can be drawn without a wait
    start() { this.compiled = start().catch((e) => { console.warn('Warm-up failed', e); ready = true; }); },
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
