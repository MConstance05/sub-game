// Puts the orbital ship in the picture. What it does comes from the rules in src/sim/orbital.js, how it all looks is in orbital.js.
import { startTide } from './water.js';
import { ORBITAL } from '../sim/constants.js';
import { sheetsAt, fallAt } from '../sim/orbital.js';
import { createOrbitalView, SHIP } from './orbital.js';

const EXIT = SHIP.exit.map((v) => v * SHIP.scale); // where the missile leaves the ring, in metres from the middle of the ship

export function createOrbital({ scene, terrain, ocean, seabed }) {
  const view = createOrbitalView({ scene, terrain, ocean, seabed }), none = { ship: null, sheets: [], drop: null };
  return {
    view,
    // `ob` as in a snapshot, `now` the time on the host
    update(dt, ob, now, time, camera, under, detail, blaze) { // blaze: the light of a nuclear blast, if there is one
      if (!ob) { view.update(dt, time, camera, under, none, detail); return; }
      const f = ob.m && fallAt(ob.m, now); let drop = null;
      if (f?.k > 0) { // out of the ring, and then to the place it was sent to
        const c = Math.cos(ob.h), s = Math.sin(ob.h), left = Math.max(0, 1 - f.k * 2) ** 2; drop = { x: f.x + (c * EXIT[0] - s * EXIT[2]) * left, y: f.y + EXIT[1] * (1 - f.k), z: f.z + (s * EXIT[0] + c * EXIT[2]) * left, k: f.k };
      }
      view.update(dt, time, camera, under, { ship: { x: ob.x, y: ORBITAL.high, z: ob.z, h: ob.h }, sheets: sheetsAt(ob.pass, now), drop, blaze }, detail);
    },
    strike(x, y, z) { if (y < 1) startTide(x, z, ORBITAL.wave); view.strikeAt(x, y, z); },
    clear() { view.clear(); }, warm(renderer, camera) { return view.warm(renderer, camera); },
  };
}
