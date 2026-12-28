// Puts the orbital ship in the picture. What it does comes from the rules in src/sim/orbital.js, how it all looks is in orbital.js.
import { startTide } from './water.js';
import { ORBITAL } from '../sim/constants.js';
import { sheetsAt, fallAt } from '../sim/orbital.js';
import { createOrbitalView, SHIP } from './orbital.js';
import { createAhead } from './orbitalahead.js';
import { createRise } from './orbitalrise.js';

const EXIT = SHIP.exit.map((v) => v * SHIP.scale); // where the missile leaves the ring, in metres from the middle of the ship

export function createOrbital({ scene, terrain, ocean, seabed }) {
  const view = createOrbitalView({ scene, terrain, ocean, seabed }), ahead = createAhead(scene), rise = createRise(scene), none = { ship: null, sheets: [], drop: null }; let wreck = null, out = null, pass = null;
  return {
    view,
    // `ob` as in a snapshot, `now` the time on the host
    update(dt, ob, now, time, camera, under, detail, blaze, night = 0, jm = null, ml = null) { // blaze: the light of a nuclear blast, if there is one. night: 0 by day to 1, how much of it can be seen on the sea without the ship's own dusk. jm: the jets' missiles, ml: those of the boats
      const w = ob?.w, shots = ob?.sh?.map((q) => ({ ...q, s: now - q.at })); wreck = w && now >= w.at ? { ...w, s: now - w.at } : null;
      rise.set(ob ? [...(jm ?? []), ...(ml ?? [])].filter((m) => m.sk && !m.b && !(m.f < 2)) : null, dt); ahead.set(ob && !w ? ob.nx ?? null : null, now, dt); if (!ob?.bl) out = null; else if (now >= ob.bl.at) out = ob.bl; // the news of a hit is a little ahead of the picture: until then it goes on as it was
      const early = ob?.bl && now < ob.bl.at; if (ob && !early) pass = ob.pass;
      if (!ob) { view.update(dt, time, camera, under, { ...none, blaze, night }, detail); return; }
      const f = ob.m && fallAt(ob.m, now); let drop = null;
      if (f?.k > 0) { // out of the ring, and then to the place it was sent to
        const c = Math.cos(ob.h), s = Math.sin(ob.h), left = Math.max(0, 1 - f.k * 2) ** 2; drop = { x: f.x + (c * EXIT[0] - s * EXIT[2]) * left, y: f.y + EXIT[1] * (1 - f.k), z: f.z + (s * EXIT[0] + c * EXIT[2]) * left, k: f.k };
      }
      view.update(dt, time, camera, under, { ship: wreck ? null : { x: ob.x, y: ORBITAL.high, z: ob.z, h: ob.h }, sheets: wreck ? [] : sheetsAt(pass, now), jz: ob.jz, blind: out && !wreck ? { at: out.at, s: now - out.at, left: out.to - now } : null, drop, blaze, shots, wreck }, detail);
    },
    strike(x, y, z) { if (y < 1) startTide(x, z, ORBITAL.wave); view.strikeAt(x, y, z); },
    crash(x, z) { startTide(x, z, ORBITAL.wave * ORBITAL.crash); }, // the view sets off the blast of the wreck itself
    get wing() { return view.wing; }, // how the broken wing goes in, once there is one
    clear() { view.clear(); ahead.clear(); rise.clear(); out = pass = null; }, warm(renderer, camera) { return view.warm(renderer, camera); },
  };
}
